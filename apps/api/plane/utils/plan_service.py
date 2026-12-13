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
    IssueAssignee,
    IssueCustomField,
    IssueCustomFieldValue,
    IssueScheduleDependency,
    PlanChangeBatch,
    Project,
    ProjectCalendar,
    ProjectCalendarException,
)
from plane.utils.plan_mspdi import outline_numbers
from plane.utils.plan_schedule import (
    PlanLink,
    PlanOscillationError,
    PlanTask,
    WorkingCalendar,
    collect_summary_changes,
    reschedule,
    rollup_summaries,
)

DEFAULT_WORKING_DAYS = (1, 2, 3, 4, 5)

CYCLE_ERROR_MESSAGE = "依赖关系会形成循环，请先断开已有依赖"


def build_working_calendar(project_id, calendar_id=None):
    """Project default calendar (or an explicit one) as engine input."""

    calendars = ProjectCalendar.objects.filter(project_id=project_id)
    calendar = calendars.filter(pk=calendar_id).first() if calendar_id else calendars.filter(is_default=True).first()
    if not calendar:
        return WorkingCalendar()

    exceptions = ProjectCalendarException.objects.filter(calendar=calendar)
    holidays = frozenset(item.date for item in exceptions if not item.working)
    extra = frozenset(item.date for item in exceptions if item.working)

    return WorkingCalendar(
        working_days=tuple(calendar.working_days or DEFAULT_WORKING_DAYS),
        holidays=holidays,
        extra_working_days=extra,
    )


def load_plan(project_id):
    """Read every dated work item plus the dependency edges of one project."""

    issues = list(
        Issue.objects.filter(project_id=project_id, archived_at__isnull=True)
        .select_related("parent")
        .only(
            "id",
            "sequence_id",
            "name",
            "start_date",
            "target_date",
            "parent_id",
            "plan_constraint",
            "parent__sequence_id",
        )
    )
    by_sequence = {issue.sequence_id: issue for issue in issues}
    issue_ids = {issue.id for issue in issues}
    parent_sequences = {issue.parent.sequence_id for issue in issues if issue.parent_id}

    tasks = [
        PlanTask(
            id=issue.sequence_id,
            start=issue.start_date,
            finish=issue.target_date,
            constraint=issue.plan_constraint or "ASAP",
            summary=issue.sequence_id in parent_sequences,
            parent_id=issue.parent.sequence_id if issue.parent_id else None,
            name=issue.name,
        )
        for issue in issues
    ]

    dependencies = IssueScheduleDependency.objects.filter(project_id=project_id).select_related(
        "source_issue", "target_issue"
    )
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


def dependency_map(project_id):
    """``target sequence id -> list of predecessor expressions`` for the left column."""

    dependencies = IssueScheduleDependency.objects.filter(project_id=project_id).select_related(
        "source_issue", "target_issue"
    )
    mapping = {}
    for dependency in dependencies:
        lag = ""
        if dependency.lag_days:
            lag = f"{'+' if dependency.lag_days > 0 else '-'}{abs(dependency.lag_days)}D"
        mapping.setdefault(dependency.target_issue.sequence_id, []).append(
            f"{dependency.source_issue.sequence_id}{dependency.relation_type}{lag}"
        )
    return {key: ",".join(value) for key, value in mapping.items()}


def assignee_export(project_id):
    """导出用的人员表：``{sequence id: [{"id", "name", "email"}]}``。

    口径就是工作项上的负责人（工作区成员），不另设“资源池”——导出的 Resources
    名单与界面上看到的责任人一一对应，用户不会在 Project 里见到陌生的人。
    """

    rows = (
        IssueAssignee.objects.filter(project_id=project_id, deleted_at__isnull=True, issue__deleted_at__isnull=True)
        .values_list("issue__sequence_id", "assignee_id", "assignee__display_name", "assignee__email")
    )
    assignees = {}
    for sequence_id, user_id, display_name, email in rows:
        if not user_id:
            continue
        bucket = assignees.setdefault(sequence_id, [])
        if any(person["id"] == str(user_id) for person in bucket):
            continue
        bucket.append({"id": str(user_id), "name": display_name or email or str(user_id), "email": email or ""})
    return assignees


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


def constraint_map(project_id):
    """``sequence id -> "ASAP"|"SNET"``，左栏「开始约束」列读这里，避免每行各查一次。

    SNET 的锚点就是该工作项当前的开始日期：锁住之后依赖只能把它往后推，不能往前拉。
    """

    rows = Issue.objects.filter(project_id=project_id, archived_at__isnull=True, plan_constraint="SNET").values_list(
        "sequence_id", "plan_constraint"
    )
    return {str(sequence_id): constraint for sequence_id, constraint in rows}


def outline_map(project_id):
    """``sequence id -> "1.2.3"`` WBS 大纲号，与 MSPDI 导出用的是同一套编号。

    界面上的 WBS 列和导出文件必须一致，否则用户拿导出的计划对不上界面，
    所以两边都走 ``plan_mspdi.outline_numbers``，不各算一份。
    """

    rows = (
        Issue.objects.filter(project_id=project_id, archived_at__isnull=True)
        .select_related("parent")
        .only("id", "sequence_id", "parent_id", "parent__sequence_id")
    )
    tasks = [PlanTask(id=row.sequence_id, parent_id=row.parent.sequence_id if row.parent_id else None) for row in rows]
    return {task_id: number for task_id, (_, number) in outline_numbers(tasks).items()}


def would_create_cycle(source_issue_id, target_issue_id, project_id):
    """True when ``source -> target`` would close a loop in the dependency graph."""

    if source_issue_id == target_issue_id:
        return True

    edges = {}
    for dependency in IssueScheduleDependency.objects.filter(project_id=project_id).values_list(
        "source_issue_id", "target_issue_id"
    ):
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
    """Replace the predecessor edges of one work item with ``predecessors``."""

    IssueScheduleDependency.objects.filter(target_issue=issue).delete()
    created = []
    for predecessor in predecessors:
        source = Issue.objects.filter(project_id=issue.project_id, sequence_id=predecessor.sequence_id).first()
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


def apply_reschedule(project_id, allow_pull=False, issue_ids=None):
    """Run the engine over the project and persist the resulting dates.

    ``issue_ids`` narrows the write to the rows the caller actually touched,
    which keeps an unrelated concurrent edit from being overwritten.
    """

    tasks, links, by_sequence = load_plan(project_id)
    if issue_ids is not None:
        allowed = _with_ancestors([by_sequence[item] for item in issue_ids if item in by_sequence], by_sequence)
    else:
        allowed = None

    calendar = build_working_calendar(project_id)
    # 项目计划起点：允许 pull 把任务提前，但不能把整份计划拉到早于现有最早开始日，
    # 否则一次拖动就能把项目开工日改到历史里去。
    starts = [task.start for task in tasks if task.start]
    min_start = min(starts) if starts else None
    result = reschedule(tasks, links, calendar=calendar, allow_pull=allow_pull, min_start=min_start)
    if result.oscillated:
        # 引擎已把内存里的日期回滚到进入前，这里不再写库，交给视图转成冲突响应。
        raise PlanOscillationError(CYCLE_ERROR_MESSAGE)

    summary_before = {task.id: (task.start, task.finish) for task in result.tasks if task.summary}
    rollup_summaries(result.tasks)
    result.changes.extend(collect_summary_changes(result.tasks, summary_before))

    with transaction.atomic():
        for change in result.changes:
            issue = by_sequence.get(change.task_id)
            if not issue or not change.new_start or not change.new_finish:
                continue
            if allowed is not None and issue.id not in allowed:
                continue
            Issue.objects.filter(pk=issue.id).update(
                start_date=change.new_start,
                target_date=change.new_finish,
            )

    return result


def plan_version(project_id):
    """Current version of the project plan (0 for a project nobody scheduled yet)."""

    return Project.objects.filter(pk=project_id).values_list("plan_version", flat=True).first() or 0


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


def build_batch_payload(result, by_sequence, delete_ids=None, restore=None):
    """Everything needed to put the plan back exactly where it was."""

    dates = []
    for change in result.changes:
        issue = by_sequence.get(change.task_id)
        if not issue:
            continue
        dates.append(
            {
                "issue_id": str(getattr(issue, "id", issue)),
                "start": change.old_start.isoformat() if change.old_start else None,
                "finish": change.old_finish.isoformat() if change.old_finish else None,
            }
        )

    return {
        "dates": dates,
        "delete_dependencies": [str(item) for item in (delete_ids or [])],
        "restore_dependencies": list(restore or []),
    }


def record_batch(project_id, kind, payload, user=None, batch_id=None):
    """Persist the undo receipt of one write and return its id."""

    batch_id = batch_id or uuid.uuid4()
    PlanChangeBatch.objects.create(
        project_id=project_id,
        batch_id=batch_id,
        kind=kind,
        payload=payload,
        created_by=user if getattr(user, "is_authenticated", False) else None,
    )
    return batch_id


def undo_batch(project_id, batch_id):
    """Replay a batch backwards: restore dates, drop added edges, rebuild removed ones."""

    try:
        batch_uuid = uuid.UUID(str(batch_id))
    except (TypeError, ValueError):
        return None

    batch = (
        PlanChangeBatch.objects.filter(project_id=project_id, batch_id=batch_uuid, undone_at__isnull=True)
        .order_by("-created_at")
        .first()
    )
    if not batch:
        return None

    payload = batch.payload or {}

    with transaction.atomic():
        for entry in payload.get("dates", []):
            Issue.objects.filter(pk=entry.get("issue_id"), project_id=project_id).update(
                start_date=entry.get("start"),
                target_date=entry.get("finish"),
            )

        for dependency_id in payload.get("delete_dependencies", []):
            IssueScheduleDependency.objects.filter(pk=dependency_id, project_id=project_id).delete()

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

    return bump_plan_version(project_id)
