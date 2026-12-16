# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Glue between the database and the pure scheduling engine.

Everything that touches Django lives here so ``plan_schedule`` stays testable
without a database, and so the API, the export pipeline and the background jobs
all read the plan the same way.
"""

# Django imports
import uuid

from django.db import transaction
from django.db.models import F
from django.utils import timezone

# Module imports
from plane.db.models import (
    Issue,
    IssueCustomField,
    IssueCustomFieldValue,
    IssueScheduleDependency,
    PlanChangeBatch,
    Project,
    ProjectCalendar,
    ProjectCalendarException,
    ProjectPlan,
)
from plane.db.models.plan import ensure_default_plan
from plane.utils.plan_mspdi import outline_numbers
from plane.utils.plan_schedule import (
    PlanLink,
    PlanOscillationError,
    PlanTask,
    WorkingCalendar,
    collect_summary_changes,
    compute_float,
    reschedule,
    rollup_summaries,
)

DEFAULT_WORKING_DAYS = (1, 2, 3, 4, 5)

CYCLE_ERROR_MESSAGE = "依赖关系会形成循环，请先断开已有依赖"


def resolve_plan(project_id, plan_id=None):
    """把请求里的 ``plan_id`` 落到这个项目上的一份计划；没传就用默认计划。

    传了一个不属于本项目的 id，按"没传"处理——比回 404 更不容易让甘特整页空白。
    """

    if plan_id:
        plan = ProjectPlan.objects.filter(project_id=project_id, pk=plan_id).first()
        if plan is not None:
            return plan
    return ensure_default_plan(project_id)


def resolved_plan_id(project_id, plan_id=None):
    """只要 id 的场景（服务层内部互相调用）：省掉一个对象的传递。"""

    plan = resolve_plan(project_id, plan_id)
    return plan.id if plan else None


def _calendar_payload(calendar):
    exceptions = ProjectCalendarException.objects.filter(calendar=calendar)
    holidays = frozenset(item.date for item in exceptions if not item.working)
    extra = frozenset(item.date for item in exceptions if item.working)

    return WorkingCalendar(
        working_days=tuple(calendar.working_days or DEFAULT_WORKING_DAYS),
        holidays=holidays,
        extra_working_days=extra,
    )


def build_working_calendar(project_id, calendar_id=None):
    """Project default calendar (or an explicit one) as engine input."""

    calendars = ProjectCalendar.objects.filter(project_id=project_id)
    calendar = calendars.filter(pk=calendar_id).first() if calendar_id else calendars.filter(is_default=True).first()
    if not calendar:
        return WorkingCalendar()

    return _calendar_payload(calendar)


def build_calendar_map(project_id):
    """每一项日历 ID 对应的引擎日历，外加项目默认日历。

    任务日历是 MS Project 三层日历的第二层：某行选了日历，它自己的工期折算、
    跳过非工作日、Lag 全按那张日历算；没选就跟项目默认日历。
    """

    default_calendar = build_working_calendar(project_id)
    by_id = {}
    for calendar in ProjectCalendar.objects.filter(project_id=project_id).prefetch_related("exceptions"):
        if calendar.is_default:
            by_id[calendar.id] = default_calendar
            continue
        by_id[calendar.id] = _calendar_payload(calendar)

    return default_calendar, by_id


def load_plan(project_id, plan_id=None):
    """Read every dated work item plus the dependency edges of **one plan**.

    计划之间互不可见：这份计划的行、边、编号都只属于自己的计划。
    """

    plan_id = resolved_plan_id(project_id, plan_id)
    issues = list(
        Issue.objects.filter(project_id=project_id, plan_id=plan_id, archived_at__isnull=True)
        .select_related("parent")
        .only(
            "id",
            "sequence_id",
            "sort_order",
            "name",
            "start_date",
            "target_date",
            "parent_id",
            "plan_constraint",
            "plan_task_mode",
            "is_milestone",
            "calendar_id",
            "parent__sequence_id",
        )
    )
    by_sequence = {issue.sequence_id: issue for issue in issues}
    issue_ids = {issue.id for issue in issues}
    parent_sequences = {issue.parent.sequence_id for issue in issues if issue.parent_id}
    default_calendar, calendar_by_id = build_calendar_map(project_id)

    tasks = [
        PlanTask(
            id=issue.sequence_id,
            sort_order=issue.sort_order,
            start=issue.start_date,
            finish=issue.target_date,
            constraint=issue.plan_constraint or "ASAP",
            summary=issue.sequence_id in parent_sequences,
            manual=(issue.plan_task_mode or "AUTO") == "MANUAL",
            milestone=bool(issue.is_milestone),
            parent_id=issue.parent.sequence_id if issue.parent_id else None,
            name=issue.name,
            calendar=calendar_by_id.get(issue.calendar_id),
        )
        for issue in issues
    ]

    dependencies = IssueScheduleDependency.objects.filter(
        project_id=project_id, source_issue__plan_id=plan_id, target_issue__plan_id=plan_id
    ).select_related("source_issue", "target_issue")
    links = [
        PlanLink(
            id=str(dependency.id),
            source=dependency.source_issue.sequence_id,
            target=dependency.target_issue.sequence_id,
            relation_type=dependency.relation_type,
            lag_days=dependency.lag_days,
        )
        for dependency in dependencies
        if dependency.source_issue_id in issue_ids and dependency.target_issue_id in issue_ids
    ]

    return tasks, links, by_sequence


def dependency_map(project_id, plan_id=None):
    """``target sequence id -> list of predecessor expressions`` for the left column."""

    plan_id = resolved_plan_id(project_id, plan_id)
    dependencies = IssueScheduleDependency.objects.filter(
        project_id=project_id, source_issue__plan_id=plan_id, target_issue__plan_id=plan_id
    ).select_related("source_issue", "target_issue")
    mapping = {}
    for dependency in dependencies:
        lag = ""
        if dependency.lag_days:
            lag = f"{'+' if dependency.lag_days > 0 else '-'}{abs(dependency.lag_days)}D"
        mapping.setdefault(dependency.target_issue.sequence_id, []).append(
            f"{dependency.source_issue.sequence_id}{dependency.relation_type}{lag}"
        )
    return {key: ",".join(value) for key, value in mapping.items()}


def custom_field_export(project_id):
    """自定义字段的导出口径：``(field definitions, {(sequence id, field id): value})``。

    导出到 Project 时如果不带这两份数据，字段列在 XML 里就是空白，用户会以为丢了。
    """

    fields = list(
        IssueCustomField.objects.filter(project_id=project_id, deleted_at__isnull=True).order_by("sort_order", "id")
    )
    definitions = [{"id": str(field.id), "name": field.name} for field in fields]
    if not definitions:
        return [], {}

    rows = (
        IssueCustomFieldValue.objects.filter(project_id=project_id, field__in=fields, deleted_at__isnull=True)
        .select_related("issue")
        .values_list("issue__sequence_id", "field_id", "value")
    )
    values = {
        (sequence_id, str(field_id)): value for sequence_id, field_id, value in rows if value not in (None, "", [], {})
    }
    return definitions, values


def constraint_map(project_id, plan_id=None):
    """``sequence id -> "ASAP"|"SNET"``，左栏「开始约束」列读这里，避免每行各查一次。

    SNET 的锚点就是该工作项当前的开始日期：锁住之后依赖只能把它往后推，不能往前拉。
    """

    plan_id = resolved_plan_id(project_id, plan_id)
    rows = Issue.objects.filter(
        project_id=project_id, plan_id=plan_id, archived_at__isnull=True, plan_constraint="SNET"
    ).values_list("sequence_id", "plan_constraint")
    return {str(sequence_id): constraint for sequence_id, constraint in rows}


def task_mode_map(project_id, plan_id=None):
    """``sequence id -> "MANUAL"``，只有手动计划的行才在这张表里。

    与 ``constraint_map`` 同一个口径：前端默认按"自动"渲染，只有偏离默认的行才下行，
    省得每个项目都把全量行传一遍。
    """

    plan_id = resolved_plan_id(project_id, plan_id)
    rows = Issue.objects.filter(
        project_id=project_id, plan_id=plan_id, archived_at__isnull=True, plan_task_mode="MANUAL"
    ).values_list("sequence_id", flat=True)
    return {str(sequence_id): "MANUAL" for sequence_id in rows}


def milestone_map(project_id, plan_id=None):
    """``sequence id -> True``，只有被标记成里程碑的行才在这张表里。

    与 ``task_mode_map`` 同一个口径：默认不是里程碑，只有命中的行才下行，前端据此画菱形。
    """

    plan_id = resolved_plan_id(project_id, plan_id)
    rows = Issue.objects.filter(
        project_id=project_id, plan_id=plan_id, archived_at__isnull=True, is_milestone=True
    ).values_list("sequence_id", flat=True)
    return {str(sequence_id): True for sequence_id in rows}


def outline_map(project_id, plan_id=None):
    """``sequence id -> "1.2.3"`` WBS 大纲号，与 MSPDI 导出用的是同一套编号。

    界面上的 WBS 列和导出文件必须一致，否则用户拿导出的计划对不上界面，
    所以两边都走 ``plan_mspdi.outline_numbers``，不各算一份。
    """

    plan_id = resolved_plan_id(project_id, plan_id)
    rows = (
        Issue.objects.filter(project_id=project_id, plan_id=plan_id, archived_at__isnull=True)
        .select_related("parent")
        .only("id", "sequence_id", "sort_order", "parent_id", "parent__sequence_id")
    )
    tasks = [
        PlanTask(
            id=row.sequence_id,
            sort_order=row.sort_order,
            parent_id=row.parent.sequence_id if row.parent_id else None,
        )
        for row in rows
    ]
    return {task_id: number for task_id, (_, number) in outline_numbers(tasks).items()}


def would_create_cycle(source_issue_id, target_issue_id, project_id, plan_id=None):
    """True when ``source -> target`` would close a loop in the dependency graph."""

    if source_issue_id == target_issue_id:
        return True

    plan_id = resolved_plan_id(project_id, plan_id)
    edges = {}
    for dependency in IssueScheduleDependency.objects.filter(
        project_id=project_id, source_issue__plan_id=plan_id, target_issue__plan_id=plan_id
    ).values_list("source_issue_id", "target_issue_id"):
        edges.setdefault(dependency[0], set()).add(dependency[1])

    stack = [target_issue_id]
    visited = set()
    while stack:
        current = stack.pop()
        if current == source_issue_id:
            return True
        if current in visited:
            continue
        visited.add(current)
        stack.extend(edges.get(current, ()))
    return False


def save_expression(issue, predecessors):
    """Replace the predecessor edges of one work item with ``predecessors``.

    前置只能从**同一份计划**里选：跨计划的日期互相牵动是没有意义的。
    """

    IssueScheduleDependency.objects.filter(target_issue=issue).delete()
    created = []
    for predecessor in predecessors:
        source = Issue.objects.filter(
            project_id=issue.project_id, plan_id=issue.plan_id, sequence_id=predecessor.sequence_id
        ).first()
        if not source:
            continue
        created.append(
            IssueScheduleDependency.objects.create(
                project_id=issue.project_id,
                source_issue=source,
                target_issue=issue,
                relation_type=predecessor.relation_type,
                lag_days=predecessor.lag_days,
            )
        )
    return created


def _with_ancestors(issues, by_sequence):
    """被拖动的工作项连同它的所有祖先一起允许写：父项是摘要行，必须一起更新。"""

    allowed = {issue.id for issue in issues}
    for issue in list(issues):
        cursor = issue
        for _ in range(32):
            parent = getattr(cursor, "parent", None)
            if parent is None or cursor.parent_id is None:
                break
            allowed.add(parent.id)
            cursor = parent
    return allowed


def apply_reschedule(project_id, plan_id=None, allow_pull=False, issue_ids=None, pull_issue_ids=None):
    """Run the engine over one plan and persist the resulting dates.

    ``issue_ids`` narrows the write to the rows the caller actually touched,
    which keeps an unrelated concurrent edit from being overwritten.

    ``pull_issue_ids`` 只允许这些行被拉早（画 SF 时传这条边的后置），其余行仍只后推。
    """

    tasks, links, by_sequence = load_plan(project_id, plan_id)
    if issue_ids is not None:
        allowed = _with_ancestors([by_sequence[item] for item in issue_ids if item in by_sequence], by_sequence)
    else:
        allowed = None

    calendar = build_working_calendar(project_id)
    # 汇总行日期是派生值：先记下库里的旧值，不然「连到汇总行整组平移」之后
    # 新旧一样，汇总行的新日期就写不回库了。
    summary_before = {task.id: (task.start, task.finish) for task in tasks if task.summary}
    # 项目计划起点：允许 pull 把任务提前，但不能把整份计划拉到早于现有最早开始日，
    # 否则一次拖动就能把项目开工日改到历史里去。
    starts = [task.start for task in tasks if task.start]
    min_start = min(starts) if starts else None
    result = reschedule(
        tasks,
        links,
        calendar=calendar,
        allow_pull=allow_pull,
        min_start=min_start,
        pull_ids=pull_issue_ids,
    )
    if result.oscillated:
        # 引擎已把内存里的日期回滚到进入前，这里不再写库，交给视图转成冲突响应。
        raise PlanOscillationError(CYCLE_ERROR_MESSAGE)

    rollup_summaries(result.tasks)
    result.changes.extend(collect_summary_changes(result.tasks, summary_before))

    with transaction.atomic():
        summary_sequences = {task.id for task in result.tasks if task.summary}
        for change in result.changes:
            issue = by_sequence.get(change.task_id)
            if not issue:
                continue
            # 汇总行允许写空（子项都没日期 = 父项回到待排），普通行必须有完整区间。
            if not (change.new_start and change.new_finish) and change.task_id not in summary_sequences:
                continue
            if allowed is not None and issue.id not in allowed:
                continue
            Issue.objects.filter(pk=issue.id).update(
                start_date=change.new_start,
                target_date=change.new_finish,
            )

    return result


def schedule_metrics(issue):
    """浮动时间与 WBS：属性面板要的两个只读派生值。

    浮动（Total Slack）按「总浮动 = min(后继浮动 + 本条边余量)」算，纯读、不改日期；
    汇总行与手动计划的行不参与，MS Project 同口径。``reason`` 给的是原因码（不是文案），
    文案由前端按语言渲染：``not_scheduled`` / ``summary`` / ``manual`` / ``no_dates``。
    """

    tasks, links, _ = load_plan(issue.project_id, issue.plan_id)
    calendar = build_working_calendar(issue.project_id)
    level, number = outline_numbers(tasks).get(issue.sequence_id, (None, None))
    task = next((item for item in tasks if item.id == issue.sequence_id), None)
    floats = compute_float(tasks, links, calendar)
    metrics = floats.get(issue.sequence_id)

    reason = None
    if task is None:
        reason = "not_scheduled"
    elif task.summary:
        reason = "summary"
    elif task.manual:
        reason = "manual"
    elif metrics is None:
        reason = "no_dates"

    return {
        "wbs": number,
        "wbs_level": level,
        "total_slack_days": metrics.total_slack if metrics else None,
        "critical": metrics.critical if metrics else None,
        "reason": reason,
    }


def project_float_map(project_id, plan_id=None):
    """整份计划的浮动时间表：``sequence id -> {total_slack_days, critical, duration_days}``。

    甘特条要靠它把关键任务标红；``duration_days`` 是**工作日**工期，与左栏输入框同源——
    从条宽按 24 小时折算出来的天数在有假期／任务日历时会跟真实工作日不一致。
    汇总行、手动计划行、没日期的行都不在表里（MS Project 同口径）。
    """

    tasks, links, _ = load_plan(project_id, plan_id)
    calendar = build_working_calendar(project_id)
    # 只算不写：resolve 在内存里补出工期（load_plan 不填 duration），库里日期一个字都不动。
    for task in tasks:
        task.resolve(calendar)
    durations = {task.id: task.duration for task in tasks if not task.summary}
    return {
        str(task_id): {
            "total_slack_days": value.total_slack,
            "critical": value.critical,
            "duration_days": durations.get(task_id),
        }
        for task_id, value in compute_float(tasks, links, calendar).items()
    }


def plan_version(project_id):
    """Current version of the project plan (0 for a project nobody scheduled yet)."""

    return Project.objects.filter(pk=project_id).values_list("plan_version", flat=True).first() or 0


def rollup_summary_from(parent, max_depth=32):
    """从给定父项开始，沿父链把摘要日期重算并落库。

    父项日期是**纯派生值**（MS Project 自动计划口径）：等于未归档子项的最小开始 /
    最大完成。子项一个日期都没有时父项回到"待排"，不能留着上一轮的旧区间。
    """

    current = parent
    for _ in range(max_depth):
        if not current:
            return
        if (current.plan_task_mode or "AUTO") != "MANUAL":
            children = list(
                Issue.objects.filter(
                    parent=current,
                    archived_at__isnull=True,
                ).values_list("start_date", "target_date")
            )
            starts = [start for start, _ in children if start]
            finishes = [finish for _, finish in children if finish]
            new_start = min(starts) if starts else None
            new_finish = max(finishes) if finishes else None
            if current.start_date == new_start and current.target_date == new_finish:
                # 这一层没变，祖先也不会有变化。
                return
            Issue.objects.filter(pk=current.pk).update(start_date=new_start, target_date=new_finish)
            current.start_date, current.target_date = new_start, new_finish
        # 手动计划的父项保留自己填的日期，但它自己的父项仍要按它现在的位置汇总。
        current = Issue.objects.filter(pk=current.parent_id).first() if current.parent_id else None


def rollup_parent_chain(issue, max_depth=32):
    """子项日期直接改（例如走工作项 PATCH）后，把父项的摘要日期重算并落库。

    MS Project 里父行日期永远是子项的最小开始 / 最大完成；之前只有重排接口会汇总，
    直接改一个子项会留下父项旧日期，导出也跟着错。
    """

    if not issue.parent_id:
        return
    rollup_summary_from(Issue.objects.filter(pk=issue.parent_id).first(), max_depth)


def rollup_after_child_change(parent_ids, max_depth=32):
    """子项被新建 / 删除 / 归档 / 移走之后，把它仍然存在的父项重算一遍。

    参数就是**父项**的 id（或 Issue 本身）：少一个子项，父项的区间可能整体缩回去，
    多一个子项则可能撑开；不重算父项就会一直显示一个已经不成立的跨度。
    """

    seen = set()
    for raw in parent_ids or []:
        if not raw:
            continue
        if hasattr(raw, "pk"):
            parent_id = raw.pk
        else:
            parent_id = raw
        if parent_id in seen:
            continue
        seen.add(parent_id)
        rollup_summary_from(Issue.objects.filter(pk=parent_id).first(), max_depth)


def promote_children_of(issues):
    """删摘要行不带走子项：把子项提升到被删行的上一级（MS Project 同口径）。

    ``Issue.parent`` 是 CASCADE，直接删父项会把整棵子树一起删掉。这里在删之前把子项
    挂到「最近的没被一起删掉的祖先」上，返回值就是要重算摘要的那些父项 id。
    批量删除里父子同选也能收敛：沿删除集往外爬，直到遇到一个不会被删的父项。
    """

    doomed = [issue for issue in issues if issue is not None]
    if not doomed:
        return []

    doomed_ids = {issue.id for issue in doomed}
    parent_of = {issue.id: issue.parent_id for issue in doomed}
    # 批量删除里可能有子项也选了，但它们未必在同一个 QuerySet 上取过 parent_id，缺的补查一次。
    missing = [
        issue_id
        for issue_id, parent in parent_of.items()
        if parent and parent in doomed_ids and parent not in parent_of
    ]
    if missing:
        parent_of.update(dict(Issue.objects.filter(pk__in=missing).values_list("id", "parent_id")))

    moved_parents = set()
    for issue in doomed:
        target_parent_id = issue.parent_id
        guard = 0
        while target_parent_id in doomed_ids and guard < 128:
            target_parent_id = parent_of.get(target_parent_id)
            guard += 1
        children = Issue.objects.filter(parent_id=issue.id)
        if not children.exists():
            continue
        children.update(parent_id=target_parent_id)
        if target_parent_id:
            moved_parents.add(target_parent_id)
        # 被删行的父项少了这一支，摘要也要收紧。
        if issue.parent_id:
            moved_parents.add(issue.parent_id)

    return [parent_id for parent_id in moved_parents if parent_id not in doomed_ids]


def bump_plan_version(project_id):
    """Monotonic increment; returns the new value."""

    Project.objects.filter(pk=project_id).update(plan_version=F("plan_version") + 1)
    return plan_version(project_id)


def dependency_snapshot(dependency):
    """The minimum needed to put one edge back exactly as it was."""

    return {
        "source_issue_id": str(dependency.source_issue_id),
        "target_issue_id": str(dependency.target_issue_id),
        "relation_type": dependency.relation_type,
        "lag_days": dependency.lag_days,
    }


def build_batch_payload(result, by_sequence, delete_ids=None, restore=None, fields=None, dates=None):
    """Everything needed to put the plan back exactly where it was.

    每条记录同时存两套日期：``start``/``finish`` 是写之前的（撤销时写回这两个），
    ``after_start``/``after_finish`` 是写之后的（撤销前拿它跟库里的现值比对，
    不一致说明这批之后有人改过，不能直接盖）。

    ``fields`` 记标量开关（计划约束、任务模式、里程碑标记）：``{issue_id, field, before, after}``。
    没有它，撤销只回滚日期，把这些开关留在改过的状态。
    ``dates`` 给那些自己直接写了日期、引擎看不到的接口（例如标记里程碑把完成日压到开始日）。
    """

    entries = list(dates or [])
    for change in result.changes if result is not None else []:
        issue = by_sequence.get(change.task_id)
        if not issue:
            continue
        entries.append(
            {
                "issue_id": str(getattr(issue, "id", issue)),
                "start": change.old_start.isoformat() if change.old_start else None,
                "finish": change.old_finish.isoformat() if change.old_finish else None,
                "after_start": change.new_start.isoformat() if change.new_start else None,
                "after_finish": change.new_finish.isoformat() if change.new_finish else None,
            }
        )

    return {
        "dates": entries,
        "delete_dependencies": [str(item) for item in (delete_ids or [])],
        "restore_dependencies": list(restore or []),
        "fields": list(fields or []),
    }


def record_batch(project_id, kind, payload, user=None, batch_id=None, plan_id=None):
    """Persist the undo receipt of one write and return its id.

    ``plan_id`` 把批次钉在发生这次写入的计划上；调用方没给时从 payload 记的工作项反查，
    再取不到就留空（老数据兼容，撤销时不做计划归属校验）。
    """

    batch_id = batch_id or uuid.uuid4()
    if plan_id is None:
        issue_ids = []
        for entry in [*((payload or {}).get("dates") or []), *((payload or {}).get("fields") or [])]:
            raw = (entry or {}).get("issue_id")
            if raw:
                issue_ids.append(raw)
        if issue_ids:
            plan_id = (
                Issue.objects.filter(pk__in=issue_ids, project_id=project_id)
                .exclude(plan_id__isnull=True)
                .values_list("plan_id", flat=True)
                .first()
            )
    PlanChangeBatch.objects.create(
        project_id=project_id,
        batch_id=batch_id,
        kind=kind,
        plan_id=plan_id,
        payload=payload,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )
    return batch_id


def undo_batch(project_id, batch_id, expected_version=None, plan_id=None):
    """Replay a batch backwards: restore dates, drop added edges, rebuild removed ones.

    撤销是“把库改回旧样子”，必须先确认库还停在批次写完之后的状态：
    版本号过期，或某条工作项的日期已被别人改过，都返回冲突而不是静默覆盖。
    给了 ``plan_id`` 时还要求批次就是这份计划写下的——多计划是彻底隔离的，
    在 A 计划里点撤销绝不能回放 B 计划的日期。

    返回 ``{"status": "ok"|"missing"|"wrong_plan"|"stale"|"conflict", ...}``。
    """

    try:
        batch_uuid = uuid.UUID(str(batch_id))
    except (TypeError, ValueError):
        return {"status": "missing"}

    batch = (
        PlanChangeBatch.objects.filter(project_id=project_id, batch_id=batch_uuid, undone_at__isnull=True)
        .order_by("-created_at")
        .first()
    )
    if not batch:
        return {"status": "missing"}

    if plan_id is not None and batch.plan_id is not None and str(batch.plan_id) != str(plan_id):
        return {"status": "wrong_plan", "plan_id": str(batch.plan_id)}

    current_version = plan_version(project_id)
    if expected_version is not None and int(expected_version) != current_version:
        return {"status": "stale", "version": current_version}

    payload = batch.payload or {}
    date_entries = payload.get("dates", [])

    # 逐条比对：批次记的是“写完后的日期”，库里现在应该就是它。
    rows = {
        str(issue.pk): issue
        for issue in Issue.objects.filter(
            pk__in=[entry.get("issue_id") for entry in date_entries if entry.get("issue_id")],
            project_id=project_id,
        )
    }
    conflicts = []
    # 标量开关（约束/任务模式/里程碑）单独比对：日期没漂，开关漂了也一样不能覆盖。
    field_entries = [entry for entry in payload.get("fields", []) if entry.get("issue_id") and entry.get("field")]
    if field_entries:
        for entry in field_entries:
            issue = Issue.objects.filter(pk=entry["issue_id"], project_id=project_id).first()
            if issue is None:
                continue
            current = getattr(issue, entry["field"], None)
            if current != entry.get("after"):
                conflicts.append(
                    {
                        "issue_id": str(issue.pk),
                        "sequence_id": issue.sequence_id,
                        "field": entry["field"],
                        "expected": entry.get("after"),
                        "current": current,
                    }
                )
    # 撤销后每一行最终停在哪个日期：前端据此就地改缓存，不必重取整页列表（重取会让甘特闪一下）。
    restored = []
    for entry in date_entries:
        issue = rows.get(str(entry.get("issue_id")))
        if issue is None:
            continue
        # 库里的现值应该停在“这批写完”的样子；老批次没存 after_*，退回用写之前的日期比对。
        expected_start = entry.get("after_start", entry.get("start"))
        expected_finish = entry.get("after_finish", entry.get("finish"))
        restore_start = entry.get("start")
        restore_finish = entry.get("finish")
        current_start = issue.start_date.isoformat() if issue.start_date else None
        current_finish = issue.target_date.isoformat() if issue.target_date else None
        if current_start != expected_start or current_finish != expected_finish:
            conflicts.append(
                {
                    "issue_id": str(issue.pk),
                    "sequence_id": issue.sequence_id,
                    "expected_start": expected_start,
                    "expected_finish": expected_finish,
                    "current_start": current_start,
                    "current_finish": current_finish,
                }
            )
        restored.append(
            {
                "task_id": issue.sequence_id,
                "old_start": current_start,
                "old_finish": current_finish,
                "new_start": restore_start,
                "new_finish": restore_finish,
                "reason": "undo",
            }
        )
    if conflicts:
        return {"status": "conflict", "version": current_version, "conflicts": conflicts}

    with transaction.atomic():
        for entry in date_entries:
            Issue.objects.filter(pk=entry.get("issue_id"), project_id=project_id).update(
                start_date=entry.get("start"),
                target_date=entry.get("finish"),
            )

        for dependency_id in payload.get("delete_dependencies", []):
            IssueScheduleDependency.objects.filter(pk=dependency_id, project_id=project_id).delete()

        for entry in field_entries:
            # 只回滚计划域自己的开关（约束/模式/里程碑），白名单挡住任意字段写入。
            if entry["field"] not in ("plan_constraint", "plan_task_mode", "is_milestone"):
                continue
            Issue.objects.filter(pk=entry["issue_id"], project_id=project_id).update(
                **{entry["field"]: entry.get("before")}
            )

        for item in payload.get("restore_dependencies", []):
            source_id = item.get("source_issue_id")
            target_id = item.get("target_issue_id")
            if not source_id or not target_id:
                continue
            IssueScheduleDependency.objects.update_or_create(
                project_id=project_id,
                source_issue_id=source_id,
                target_issue_id=target_id,
                deleted_at__isnull=True,
                defaults={
                    "relation_type": item.get("relation_type", "FS"),
                    "lag_days": item.get("lag_days", 0),
                },
            )

        batch.undone_at = timezone.now()
        batch.save(update_fields=["undone_at", "updated_at"])

    return {"status": "ok", "version": bump_plan_version(project_id), "changes": restored}
