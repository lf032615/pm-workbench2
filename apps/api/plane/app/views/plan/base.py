# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from types import SimpleNamespace

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.plan import (
    PlanDependencySerializer,
    PlanDependencyWriteSerializer,
    PredecessorExpressionSerializer,
)
from plane.db.models import Issue, IssueScheduleDependency, PlanChangeBatch, Project, ResponsibleRole
from plane.utils.plan_expression import PlanExpressionError, ensure_no_self_reference, format_expression
from plane.utils.plan_excel_import import build_template as build_excel_template
from plane.utils.plan_excel_import import parse_excel
from plane.utils.plan_mspdi import build_mspdi
from plane.utils.plan_mspdi_import import MspdiImportError, build_tree, parse_mspdi, summarise
from plane.utils.plan_schedule import PlanChange, PlanOscillationError, rollup_summaries
from plane.utils.plan_service import (
    apply_reschedule,
    build_batch_payload,
    build_calendar_map,
    build_working_calendar,
    bump_plan_version,
    constraint_map,
    custom_field_export,
    dependency_map,
    dependency_snapshot,
    load_plan,
    milestone_map,
    outline_map,
    plan_version,
    project_float_map,
    record_batch,
    resolve_plan,
    rollup_parent_chain,
    schedule_metrics,
    save_expression,
    task_mode_map,
    undo_batch,
    would_create_cycle,
)

from ..base import BaseAPIView

CYCLE_ERROR_MESSAGE = "依赖关系会形成循环，请先断开已有依赖"
STALE_VERSION_MESSAGE = "计划已被他人修改，请刷新后再试"


def _empty_result():
    """Stand-in result for writes that move no dates (e.g. deleting an edge)."""

    return SimpleNamespace(changes=[], violations=[], oscillated=False, rounds=0)


def _oscillation_response(project_id):
    """环导致日期来回翻转：整批不落库，回 409 让客户端刷新后重来。"""

    return Response(
        {"error": CYCLE_ERROR_MESSAGE, "version": plan_version(project_id), "oscillated": True},
        status=status.HTTP_409_CONFLICT,
    )


def _plan_id_from(request):
    """请求里带的 ``plan_id``：GET 读 query，写请求也允许放 body。

    没传就留给服务层用默认计划兜底；传了一个不属于本项目的 id 也会落到默认计划上。
    """

    raw = None
    if hasattr(request, "query_params"):
        raw = request.query_params.get("plan_id")
    if not raw and hasattr(request, "data") and hasattr(request.data, "get"):
        raw = request.data.get("plan_id")
    return raw or None


def _guard_version(request, project_id):
    """Optimistic lock: reject a write drafted against an older plan version."""

    expected = None
    if hasattr(request, "data") and hasattr(request.data, "get"):
        expected = request.data.get("plan_version")
    if expected in (None, "") and hasattr(request, "query_params"):
        expected = request.query_params.get("plan_version")
    if expected in (None, ""):
        return None

    try:
        expected = int(expected)
    except (TypeError, ValueError):
        return Response({"error": "plan_version 必须为整数"}, status=status.HTTP_400_BAD_REQUEST)

    current = plan_version(project_id)
    if expected != current:
        return Response(
            {"error": STALE_VERSION_MESSAGE, "version": current},
            status=status.HTTP_409_CONFLICT,
        )
    return None


def _version_payload(project_id, batch_id=None):
    payload = {"version": plan_version(project_id)}
    if batch_id:
        payload["batch_id"] = str(batch_id)
    return payload


def _issue_map(project_id):
    """``sequence id -> issue id`` for undo receipts (no full row load)."""

    return dict(Issue.objects.filter(project_id=project_id, archived_at__isnull=True).values_list("sequence_id", "id"))


def _serialise_result(result):
    """Shape a PlanResult the way the gantt expects it back."""

    return {
        "changes": [
            {
                "task_id": change.task_id,
                "old_start": change.old_start.isoformat() if change.old_start else None,
                "old_finish": change.old_finish.isoformat() if change.old_finish else None,
                "new_start": change.new_start.isoformat() if change.new_start else None,
                "new_finish": change.new_finish.isoformat() if change.new_finish else None,
                "reason": change.reason,
            }
            for change in result.changes
        ],
        "conflicts": [
            {
                "task_id": violation.task_id,
                "message": violation.message,
                # 前端要按关系把连线画成红色虚线，所以带上这条关系的两端与类型。
                "link": (
                    {
                        "id": violation.link.id,
                        "source": violation.link.source,
                        "target": violation.link.target,
                        "relation_type": violation.link.relation_type,
                    }
                    if violation.link
                    else None
                ),
            }
            for violation in result.violations
        ],
        "oscillated": result.oscillated,
        "rounds": result.rounds,
    }


class ProjectPlanDependenciesEndpoint(BaseAPIView):
    """List and create the dependency edges of one plan."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        plan_id = _plan_id_from(request)
        dependencies = IssueScheduleDependency.objects.filter(
            workspace__slug=slug,
            project_id=project_id,
            source_issue__plan_id=plan_id,
            target_issue__plan_id=plan_id,
        ).select_related("source_issue", "target_issue")
        return Response(
            {
                "dependencies": PlanDependencySerializer(dependencies, many=True).data,
                "expressions": dependency_map(project_id, plan_id),
                "outline": outline_map(project_id, plan_id),
                "constraints": constraint_map(project_id, plan_id),
                "modes": task_mode_map(project_id, plan_id),
                "milestones": milestone_map(project_id, plan_id),
                # 关键路径标红：一次给全计划的浮动时间，前端不再逐行请求。
                "metrics": project_float_map(project_id, plan_id),
                "version": plan_version(project_id),
            },
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        serializer = PlanDependencyWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        source = get_object_or_404(Issue, pk=data["source_issue_id"], project_id=project_id, archived_at__isnull=True)
        target = get_object_or_404(Issue, pk=data["target_issue_id"], project_id=project_id, archived_at__isnull=True)

        if source.id == target.id:
            return Response({"error": "工作项不能依赖自身"}, status=status.HTTP_400_BAD_REQUEST)
        # 计划之间彻底隔开：客户计划的行不能被内部计划的行牵着走。
        if source.plan_id != target.plan_id:
            return Response({"error": "不能跨计划建立依赖"}, status=status.HTTP_400_BAD_REQUEST)
        if would_create_cycle(source.id, target.id, project_id, source.plan_id):
            return Response({"error": CYCLE_ERROR_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

        existing = IssueScheduleDependency.objects.filter(
            project_id=project_id, source_issue=source, target_issue=target, deleted_at__isnull=True
        ).first()

        try:
            with transaction.atomic():
                dependency, created = IssueScheduleDependency.objects.update_or_create(
                    project_id=project_id,
                    source_issue=source,
                    target_issue=target,
                    deleted_at__isnull=True,
                    defaults={
                        "relation_type": data["relation_type"],
                        "lag_days": data["lag_days"],
                        "created_by": request.user,
                    },
                )
                # 自动计划模式下，刚连上的这一行要按关系“对齐”到前置：既允许往后推，也允许往前拉到
                # 约束点（MS Project 的自动排期就是这个行为）。范围只限这条边的后置，
                # 否则一次建链会把项目里所有能提前的行一起往前压。
                result = apply_reschedule(project_id, target.plan_id, pull_issue_ids=[target.sequence_id])
                batch_id = record_batch(
                    project_id,
                    "dependency_create",
                    build_batch_payload(
                        result,
                        _issue_map(project_id),
                        delete_ids=[dependency.id] if created else [],
                        restore=[dependency_snapshot(existing)] if existing else [],
                    ),
                    user=request.user,
                    plan_id=target.plan_id,
                )
                version = bump_plan_version(project_id)
        except PlanOscillationError:
            return _oscillation_response(project_id)

        return Response(
            {
                "dependency": PlanDependencySerializer(dependency).data,
                "created": created,
                "batch_id": str(batch_id),
                "version": version,
                **_serialise_result(result),
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ProjectPlanDependencyDetailEndpoint(BaseAPIView):
    """Edit the relation type / lag of one edge, or delete it."""

    def _get_dependency(self, slug, project_id, dependency_id):
        return get_object_or_404(
            IssueScheduleDependency,
            pk=dependency_id,
            workspace__slug=slug,
            project_id=project_id,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, dependency_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        dependency = self._get_dependency(slug, project_id, dependency_id)
        serializer = PlanDependencyWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        relation_type = data.get("relation_type", dependency.relation_type)
        lag_days = data.get("lag_days", dependency.lag_days)
        before = dependency_snapshot(dependency)

        try:
            with transaction.atomic():
                dependency.relation_type = relation_type
                dependency.lag_days = lag_days
                dependency.save(update_fields=["relation_type", "lag_days", "updated_at"])
                result = apply_reschedule(
                    project_id, dependency.target_issue.plan_id, pull_issue_ids=[dependency.target_issue.sequence_id]
                )
                batch_id = record_batch(
                    project_id,
                    "dependency_update",
                    build_batch_payload(result, _issue_map(project_id), restore=[before]),
                    user=request.user,
                    plan_id=dependency.target_issue.plan_id,
                )
                version = bump_plan_version(project_id)
        except PlanOscillationError:
            return _oscillation_response(project_id)

        return Response(
            {
                "dependency": PlanDependencySerializer(dependency).data,
                "batch_id": str(batch_id),
                "version": version,
                **_serialise_result(result),
            },
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, dependency_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        dependency = self._get_dependency(slug, project_id, dependency_id)
        before = dependency_snapshot(dependency)
        edge_plan_id = dependency.target_issue.plan_id

        with transaction.atomic():
            # Deleting an edge keeps dates where they are: the user asked to drop the
            # constraint, not to move rows back to some earlier state.
            dependency.delete()
            batch_id = record_batch(
                project_id,
                "dependency_delete",
                build_batch_payload(_empty_result(), {}, restore=[before]),
                user=request.user,
                plan_id=edge_plan_id,
            )
            version = bump_plan_version(project_id)

        return Response(
            {"batch_id": str(batch_id), "version": version},
            status=status.HTTP_200_OK,
        )


class IssuePredecessorsEndpoint(BaseAPIView):
    """Read and write the ``3FS+2D`` cell for one work item."""

    def _get_issue(self, slug, project_id, issue_id):
        return get_object_or_404(
            Issue,
            pk=issue_id,
            workspace__slug=slug,
            project_id=project_id,
            archived_at__isnull=True,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id, issue_id):
        issue = self._get_issue(slug, project_id, issue_id)
        expressions = dependency_map(project_id, issue.plan_id)
        return Response({"expression": expressions.get(issue.sequence_id, "")}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def put(self, request, slug, project_id, issue_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        issue = self._get_issue(slug, project_id, issue_id)
        serializer = PredecessorExpressionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        predecessors = serializer.validated_data["expression"]

        try:
            ensure_no_self_reference(predecessors, issue.sequence_id)
        except PlanExpressionError as error:
            return Response({"error": str(error)}, status=status.HTTP_400_BAD_REQUEST)

        sequence_ids = {predecessor.sequence_id for predecessor in predecessors}
        sources = {
            source.sequence_id: source
            for source in Issue.objects.filter(
                project_id=project_id,
                plan_id=issue.plan_id,
                sequence_id__in=sequence_ids,
                archived_at__isnull=True,
            )
        }
        missing = sequence_ids - set(sources)
        if missing:
            return Response(
                {"error": f"工作项 {sorted(missing)} 不在当前计划中"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for predecessor in predecessors:
            if would_create_cycle(sources[predecessor.sequence_id].id, issue.id, project_id, issue.plan_id):
                return Response({"error": CYCLE_ERROR_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

        previous = [
            dependency_snapshot(item)
            for item in IssueScheduleDependency.objects.filter(
                project_id=project_id, target_issue=issue, deleted_at__isnull=True
            ).select_related("source_issue", "target_issue")
        ]

        try:
            with transaction.atomic():
                created = save_expression(issue, predecessors)
                result = apply_reschedule(
                    project_id,
                    issue.plan_id,
                    # 左栏写下的前置关系同样是「连上就对齐」：只允许拉早这一行（后置），别把全计划一起压。
                    pull_issue_ids=[issue.sequence_id],
                )
                batch_id = record_batch(
                    project_id,
                    "expression",
                    build_batch_payload(
                        result,
                        _issue_map(project_id),
                        delete_ids=[item.id for item in created],
                        restore=previous,
                    ),
                    user=request.user,
                    plan_id=issue.plan_id,
                )
                version = bump_plan_version(project_id)
        except PlanOscillationError:
            return _oscillation_response(project_id)

        return Response(
            {
                "expression": format_expression(predecessors),
                "batch_id": str(batch_id),
                "version": version,
                **_serialise_result(result),
            },
            status=status.HTTP_200_OK,
        )


class IssuePlanConstraintEndpoint(BaseAPIView):
    """Read / write the ASAP｜SNET constraint of one work item.

    SNET 的锚点就是它当前的开始日期：锁定后依赖只能把它往后推，不会被拉早。
    """

    def _get_issue(self, slug, project_id, issue_id):
        return get_object_or_404(
            Issue,
            pk=issue_id,
            workspace__slug=slug,
            project_id=project_id,
            archived_at__isnull=True,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id, issue_id):
        issue = self._get_issue(slug, project_id, issue_id)
        return Response(
            {
                "constraint": issue.plan_constraint or "ASAP",
                "anchor": issue.start_date.isoformat() if issue.start_date else None,
            },
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, issue_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        constraint = str(request.data.get("constraint") or "").upper()
        if constraint not in ("ASAP", "SNET"):
            return Response({"error": "只支持 ASAP 或 SNET"}, status=status.HTTP_400_BAD_REQUEST)

        issue = self._get_issue(slug, project_id, issue_id)
        if constraint == "SNET" and not issue.start_date:
            return Response({"error": "先给这个工作项填上开始日期，再锁定"}, status=status.HTTP_400_BAD_REQUEST)
        is_manual = (issue.plan_task_mode or "AUTO") == "MANUAL"
        if (
            constraint == "SNET"
            and not is_manual
            and Issue.objects.filter(parent=issue, archived_at__isnull=True).exists()
        ):
            # 自动计划的汇总行起始日由子项汇总，锁它没有锚点可锁，写进去也永远不生效。
            return Response(
                {"error": "这是汇总行，开始日由子项汇总，不能锁定；请锁具体的子项，或把它改成手动计划"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            previous = issue.plan_constraint or "ASAP"
            issue.plan_constraint = constraint
            issue.save(update_fields=["plan_constraint", "updated_at"])
            batch_id = record_batch(
                project_id,
                "constraint",
                build_batch_payload(
                    None,
                    _issue_map(project_id),
                    fields=[
                        {
                            "issue_id": str(issue.id),
                            "field": "plan_constraint",
                            "before": previous,
                            "after": constraint,
                        }
                    ],
                ),
                user=request.user,
                plan_id=issue.plan_id,
            )
            version = bump_plan_version(project_id)

        return Response(
            {
                "constraint": constraint,
                "anchor": issue.start_date.isoformat() if issue.start_date else None,
                "constraints": constraint_map(project_id, issue.plan_id),
                "batch_id": str(batch_id),
                "version": version,
            },
            status=status.HTTP_200_OK,
        )


class IssuePlanTaskModeEndpoint(BaseAPIView):
    """Read / write the AUTO｜MANUAL task mode of one work item.

    MS Project 的 Task Mode：自动计划的行由引擎按依赖排；手动计划的行保留人填的日期，
    依赖只提示不推动，父项也不再由子项汇总。
    """

    def _get_issue(self, slug, project_id, issue_id):
        return get_object_or_404(
            Issue,
            pk=issue_id,
            workspace__slug=slug,
            project_id=project_id,
            archived_at__isnull=True,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id, issue_id):
        issue = self._get_issue(slug, project_id, issue_id)
        return Response(
            {"task_mode": issue.plan_task_mode or "AUTO"},
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, issue_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        mode = str(request.data.get("task_mode") or "").upper()
        if mode not in ("AUTO", "MANUAL"):
            return Response({"error": "只支持 AUTO 或 MANUAL"}, status=status.HTTP_400_BAD_REQUEST)

        issue = self._get_issue(slug, project_id, issue_id)
        # 转成手动却没有日期的话，这一行会从甘特上消失；先挡住，让人把日期填上再切。
        if mode == "MANUAL" and not (issue.start_date and issue.target_date):
            return Response({"error": "先填上开始和截止日期，再改成手动计划"}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            previous_mode = issue.plan_task_mode or "AUTO"
            issue.plan_task_mode = mode
            issue.save(update_fields=["plan_task_mode", "updated_at"])
            batch_id = record_batch(
                project_id,
                "task_mode",
                build_batch_payload(
                    None,
                    _issue_map(project_id),
                    fields=[
                        {
                            "issue_id": str(issue.id),
                            "field": "plan_task_mode",
                            "before": previous_mode,
                            "after": mode,
                        }
                    ],
                ),
                user=request.user,
                plan_id=issue.plan_id,
            )
            version = bump_plan_version(project_id)

        return Response(
            {
                "task_mode": mode,
                "modes": task_mode_map(project_id, issue.plan_id),
                "batch_id": str(batch_id),
                "version": version,
            },
            status=status.HTTP_200_OK,
        )


class IssuePlanMilestoneEndpoint(BaseAPIView):
    """把工作项标记成 MS Project 的里程碑（零工期），或取消标记。

    里程碑是「一个时间点」而不是「一段时间」：开始日即完成日，甘特画菱形，导出写
    ``<Milestone>1</Milestone>`` 与 ``PT0H0M0S``。取消标记时保留日期，只是恢复成普通任务，
    这样不会因为一次误点把工期吃掉。
    """

    def _get_issue(self, slug, project_id, issue_id):
        return get_object_or_404(
            Issue,
            pk=issue_id,
            workspace__slug=slug,
            project_id=project_id,
            archived_at__isnull=True,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id, issue_id):
        issue = self._get_issue(slug, project_id, issue_id)
        return Response({"is_milestone": bool(issue.is_milestone)}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, issue_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        raw = request.data.get("is_milestone")
        if not isinstance(raw, bool):
            return Response({"error": "is_milestone 必须是 true 或 false"}, status=status.HTTP_400_BAD_REQUEST)

        issue = self._get_issue(slug, project_id, issue_id)
        # 汇总行的日期由子项汇总，不可能是一个时间点。
        if raw and issue.plan_task_mode != "MANUAL" and Issue.objects.filter(parent_id=issue.id).exists():
            return Response({"error": "汇总行不能标记为里程碑，请在子项上标记"}, status=status.HTTP_400_BAD_REQUEST)
        if raw and not issue.start_date:
            return Response({"error": "先填开始日期，再标记成里程碑"}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            update_fields = ["is_milestone", "updated_at"]
            previous_milestone = bool(issue.is_milestone)
            previous_finish = issue.target_date
            issue.is_milestone = raw
            if raw:
                # 零工期：完成日跟开始日对齐。
                issue.target_date = issue.start_date
                update_fields.append("target_date")
            issue.save(update_fields=update_fields)
            rollup_parent_chain(issue)
            batch_id = record_batch(
                project_id,
                "milestone",
                build_batch_payload(
                    None,
                    _issue_map(project_id),
                    # 标记里程碑会顺手把完成日压到开始日，所以这里要带一条日期记录，
                    # 否则撤销之后完成日还停在被压过的值上。
                    dates=[
                        {
                            "issue_id": str(issue.id),
                            "start": issue.start_date.isoformat() if issue.start_date else None,
                            "finish": previous_finish.isoformat() if previous_finish else None,
                            "after_start": issue.start_date.isoformat() if issue.start_date else None,
                            "after_finish": issue.target_date.isoformat() if issue.target_date else None,
                        }
                    ],
                    fields=[
                        {
                            "issue_id": str(issue.id),
                            "field": "is_milestone",
                            "before": previous_milestone,
                            "after": raw,
                        }
                    ],
                ),
                user=request.user,
                plan_id=issue.plan_id,
            )
            version = bump_plan_version(project_id)

        return Response(
            {
                "is_milestone": raw,
                "milestones": milestone_map(project_id, issue.plan_id),
                "batch_id": str(batch_id),
                "version": version,
            },
            status=status.HTTP_200_OK,
        )


class IssuePlanDurationEndpoint(BaseAPIView):
    """改工期（工作日整数天）：保持开始日不动，重算完成日，再按依赖把后置顺延。

    MS Project 里「Duration」就是这层语义——改它等于挪完成日，不是改一个数字；
    工作日换算走这一行自己的日历，所以跨周末、跨假期、跨任务日历都对。
    """

    def _get_issue(self, slug, project_id, issue_id):
        return get_object_or_404(
            Issue,
            pk=issue_id,
            workspace__slug=slug,
            project_id=project_id,
            archived_at__isnull=True,
        )

    def _calendar(self, project_id, issue):
        _, by_id = build_calendar_map(project_id)
        return by_id.get(issue.calendar_id) or build_working_calendar(project_id)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id, issue_id):
        issue = self._get_issue(slug, project_id, issue_id)
        calendar = self._calendar(project_id, issue)
        days = (
            calendar.working_days_between(issue.start_date, issue.target_date)
            if issue.start_date and issue.target_date
            else None
        )
        return Response({"duration_days": days}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, issue_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        try:
            days = int(request.data.get("duration_days"))
        except (TypeError, ValueError):
            return Response({"error": "duration_days 必须是整数天"}, status=status.HTTP_400_BAD_REQUEST)
        if days < 1 or days > 3650:
            return Response({"error": "工期要在 1 到 3650 个工作日之间"}, status=status.HTTP_400_BAD_REQUEST)

        issue = self._get_issue(slug, project_id, issue_id)
        if issue.is_milestone:
            return Response({"error": "里程碑是零工期，先取消里程碑再改工期"}, status=status.HTTP_400_BAD_REQUEST)
        if issue.plan_task_mode != "MANUAL" and Issue.objects.filter(
            parent_id=issue.id, archived_at__isnull=True
        ).exists():
            return Response({"error": "汇总行的工期由子项汇总，请改子项的工期"}, status=status.HTTP_400_BAD_REQUEST)
        if not issue.start_date:
            return Response({"error": "先填开始日期，工期才有起点"}, status=status.HTTP_400_BAD_REQUEST)

        finish = self._calendar(project_id, issue).finish_from_start(issue.start_date, days)
        # 这一行是自己改的：先记下旧完成日，撤销才收得回来。
        # 因为下面直接 save 了 target_date，引擎读到的"改前值"已经是新值，不会出现在 result.changes 里。
        previous_start, previous_finish = issue.start_date, issue.target_date

        try:
            with transaction.atomic():
                issue.target_date = finish
                issue.save(update_fields=["target_date", "updated_at"])
                rollup_parent_chain(issue)
                result = apply_reschedule(project_id, issue.plan_id)
                result.changes.insert(
                    0,
                    PlanChange(
                        task_id=issue.sequence_id,
                        old_start=previous_start,
                        old_finish=previous_finish,
                        new_start=issue.start_date,
                        new_finish=finish,
                        reason="工期变更",
                    ),
                )
                batch_id = record_batch(
                    project_id,
                    "duration_update",
                    build_batch_payload(result, _issue_map(project_id)),
                    user=request.user,
                    plan_id=issue.plan_id,
                )
                version = bump_plan_version(project_id)
        except PlanOscillationError:
            return _oscillation_response(project_id)

        return Response(
            {
                "duration_days": days,
                "batch_id": str(batch_id),
                "version": version,
                **_serialise_result(result),
            },
            status=status.HTTP_200_OK,
        )


class IssuePlanMetricsEndpoint(BaseAPIView):
    """工作项属性面板要的两个只读派生值：WBS 编号与浮动时间（Total Slack）。

    浮动只用于显示，不改日期；汇总行、手动计划行按 MS Project 的口径不单独计浮动，
    响应里的 ``reason`` 会说明为什么是空值。
    """

    def _get_issue(self, slug, project_id, issue_id):
        return get_object_or_404(
            Issue,
            pk=issue_id,
            workspace__slug=slug,
            project_id=project_id,
            archived_at__isnull=True,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id, issue_id):
        issue = self._get_issue(slug, project_id, issue_id)
        return Response(schedule_metrics(issue), status=status.HTTP_200_OK)


class ProjectPlanUndoEndpoint(BaseAPIView):
    """Roll one write back: dates, added edges and removed edges, as one batch."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id, batch_id):
        raw_version = request.data.get("plan_version")
        expected_version = int(raw_version) if raw_version is not None else None
        # 撤销只在当前计划内生效：带错计划的批次不存在的，批次属于别的计划也不允许回放。
        plan_id = _plan_id_from(request)
        result = undo_batch(project_id, batch_id, expected_version, plan_id=plan_id)

        if result["status"] == "missing":
            return Response(
                {"error": "该批次不存在或已撤销", "version": plan_version(project_id)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if result["status"] == "wrong_plan":
            return Response(
                {"error": "这批变更属于另一份计划，请先切到对应计划再撤销", "version": plan_version(project_id)},
                status=status.HTTP_409_CONFLICT,
            )
        if result["status"] == "stale":
            return Response(
                {"error": "计划已被他人修改，请刷新后再撤销", "version": result["version"], "stale": True},
                status=status.HTTP_409_CONFLICT,
            )
        if result["status"] == "conflict":
            # 撤销会把当年那批日期盖回来；其中任何一条已经被人改过，就必须先问过用户。
            return Response(
                {
                    "error": "部分工作项在批次之后被改过，撤销会覆盖这些修改",
                    "version": result["version"],
                    "conflicts": result["conflicts"],
                },
                status=status.HTTP_409_CONFLICT,
            )

        tasks, links, _ = load_plan(project_id, request.data.get("plan_id"))
        return Response(
            {
                "batch_id": str(batch_id),
                "version": result["version"],
                "tasks": len(tasks),
                "links": len(links),
                "changes": result.get("changes", []),
            },
            status=status.HTTP_200_OK,
        )


class ProjectPlanImportEndpoint(BaseAPIView):
    """导入计划：MS Project XML（MSPDI）或固定模板 Excel（.xlsx）。

    先 ``dry_run=1`` 回一份规模摘要让用户确认，再正式写入。写入分三遍：
    建行 → 补父项/日期/里程碑/计划模式/约束 → 建前置关系，最后跑一次重算把摘要行补齐。
    正式导入是「追加」，不会删已有行；重复导入同一份文件会出现同名行，这是有意的安全取舍。
    两种格式解析出来的行完全同形，所以写入这一段是共用的。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        """下载 Excel 导入模板：表头 + 三行示例，用户照着填就不会对不上列。"""

        response = HttpResponse(
            build_excel_template(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = 'attachment; filename="plan-import-template.xlsx"'
        return response

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"error": "请先选择要导入的文件"}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > 8 * 1024 * 1024:
            return Response({"error": "文件超过 8MB，请先精简计划"}, status=status.HTTP_400_BAD_REQUEST)

        suffix = str(upload.name or "").rsplit(".", 1)[-1].lower()
        try:
            if suffix in ("xlsx", "xlsm"):
                rows = parse_excel(upload.read())
            elif suffix in ("xml", "mspdi"):
                rows = parse_mspdi(upload.read())
            else:
                return Response(
                    {
                        "error": "只支持 MS Project XML（.xml）或计划模板 Excel（.xlsx）；"
                        ".mpp 请先在 Project 里另存为 XML"
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except MspdiImportError as exception:
            return Response({"error": str(exception)}, status=status.HTTP_400_BAD_REQUEST)

        raw_dry_run = request.data.get("dry_run")
        if str(raw_dry_run).lower() in ("1", "true", "yes", "on"):
            return Response({"dry_run": True, **summarise(rows)}, status=status.HTTP_200_OK)

        project = get_object_or_404(Project, pk=project_id, workspace__slug=slug)
        # 导入写在当前这一份计划里：客户计划与内部计划各导各的，行不会串。
        plan = resolve_plan(project_id, _plan_id_from(request))
        parents = build_tree(rows)
        # 责任角色按名字认：Excel 里写了「项目经理」就挂到同名词条上，没这个词条就留空，不新建。
        roles = {
            role.name.strip(): role
            for role in ResponsibleRole.objects.filter(
                workspace=project.workspace, is_active=True, projects=project
            ).distinct()
        }

        with transaction.atomic():
            created = {}
            for row in rows:
                role_name = str(row.get("role") or "").strip()
                issue = Issue(
                    name=row["name"][:255],
                    project=project,
                    workspace=project.workspace,
                    plan=plan,
                    plan_task_mode="MANUAL" if row["manual"] else "AUTO",
                    plan_constraint=row["constraint"],
                    is_milestone=row["milestone"],
                    responsible_role=roles.get(role_name) if role_name else None,
                )
                issue.save()
                created[row["uid"]] = issue

            for row in rows:
                issue = created[row["uid"]]
                parent_uid = parents.get(row["uid"])
                parent = created.get(parent_uid) if parent_uid else None
                if parent is not None:
                    issue.parent = parent
                # 摘要行的日期交给引擎汇总；明细行照抄 MS Project 的起止日。
                if not row["summary"]:
                    if row["start"]:
                        issue.start_date = row["start"]
                    if row["finish"]:
                        issue.target_date = row["finish"]
                issue.save()

            links_created = 0
            for row in rows:
                target = created[row["uid"]]
                for predecessor in row["predecessors"]:
                    source = created.get(predecessor["uid"])
                    if source is None or source.pk == target.pk:
                        continue
                    IssueScheduleDependency.objects.create(
                        project=project,
                        workspace=project.workspace,
                        source_issue=source,
                        target_issue=target,
                        relation_type=predecessor["relation_type"],
                        lag_days=predecessor["lag_days"],
                    )
                    links_created += 1
            bump_plan_version(project_id)

        # 导入后立刻重算一次：摘要行与手动行之外的日期要按依赖重新对齐。
        result = apply_reschedule(project_id, plan.id if plan else None)
        version = bump_plan_version(project_id)

        return Response(
            {
                "imported": len(rows),
                "links": links_created,
                "version": version,
                **_serialise_result(result),
            },
            status=status.HTTP_201_CREATED,
        )


class ProjectPlanBatchesEndpoint(BaseAPIView):
    """计划变更记录：最近 30 批写入，供甘特「变更记录」抽屉展示与一键撤销。

    撤销凭据本来就是按键批次存的（``PlanChangeBatch.payload``），这里只把它读成人能看的形状：
    谁、什么时候、动了哪几行、从什么日期到什么日期、改的是哪个开关。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        # 多计划彻底隔离：变更记录只列当前计划的批次，别的计划的写入不在这里出现。
        plan_id = _plan_id_from(request)
        queryset = PlanChangeBatch.objects.filter(project_id=project_id).select_related("created_by", "plan")
        if plan_id:
            queryset = queryset.filter(plan_id=plan_id)
        batches = list(queryset.order_by("-created_at")[:30])

        # 批次里存的是 issue id，界面要编号和名称，一次查完，别按条查。
        issue_ids = set()
        for batch in batches:
            payload = batch.payload or {}
            for entry in [*(payload.get("dates") or []), *(payload.get("fields") or [])]:
                if entry.get("issue_id"):
                    issue_ids.add(entry["issue_id"])
        issues = {
            str(issue.pk): issue
            for issue in Issue.objects.filter(pk__in=list(issue_ids), project_id=project_id).only(
                "id", "sequence_id", "name"
            )
        } if issue_ids else {}

        rows = []
        for batch in batches:
            payload = batch.payload or {}
            entries = []
            for entry in payload.get("dates") or []:
                issue = issues.get(str(entry.get("issue_id")))
                entries.append(
                    {
                        "kind": "dates",
                        "sequence_id": getattr(issue, "sequence_id", None),
                        "name": getattr(issue, "name", "") or "",
                        "old_start": entry.get("start"),
                        "old_finish": entry.get("finish"),
                        "new_start": entry.get("after_start"),
                        "new_finish": entry.get("after_finish"),
                    }
                )
            for entry in payload.get("fields") or []:
                issue = issues.get(str(entry.get("issue_id")))
                entries.append(
                    {
                        "kind": "field",
                        "sequence_id": getattr(issue, "sequence_id", None),
                        "name": getattr(issue, "name", "") or "",
                        "field": entry.get("field"),
                        "before": entry.get("before"),
                        "after": entry.get("after"),
                    }
                )
            # 连线的新增/删除单独计数：日期条目为空时这批也必须有摘要，否则用户看到一条空白记录。
            added_edges = [item for item in (payload.get("restore_dependencies") or []) if item]
            removed_edges = payload.get("delete_dependencies") or []

            rows.append(
                {
                    "batch_id": str(batch.batch_id),
                    "kind": batch.kind,
                    "plan_id": str(batch.plan_id) if batch.plan_id else None,
                    "plan_name": getattr(batch.plan, "name", None),
                    "created_at": batch.created_at.isoformat() if batch.created_at else None,
                    "created_by": getattr(batch.created_by, "display_name", None),
                    "undone": batch.undone_at is not None,
                    "entries": entries,
                    "added_edges": len(added_edges),
                    "removed_edges": len(removed_edges),
                }
            )

        return Response({"batches": rows, "version": plan_version(project_id)}, status=status.HTTP_200_OK)


class ProjectPlanHealthEndpoint(BaseAPIView):
    """计划体检：把散在各处的几类排期病一次算完，甘特抽屉与项目概览共用这一份结果。

    规则都是可枚举的硬事实，不做"健康分"这类模糊打分：
    摘要行日期与子项不一致、里程碑却带工期、有工期却没日期、手动行被依赖卡住、
    完成日晚于项目完工日、浮动为 0 的链过长。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        tasks, links, _ = load_plan(project_id, _plan_id_from(request))
        rollup_summaries(tasks)
        metrics = project_float_map(project_id, _plan_id_from(request))
        outline = outline_map(project_id, _plan_id_from(request))

        issues = []
        project_finish = max((task.finish for task in tasks if task.finish), default=None)

        for task in tasks:
            sequence = task.id
            metric = metrics.get(str(sequence), {})
            base = {"sequence_id": sequence, "name": task.name, "wbs": outline.get(str(sequence), "")}

            if task.summary and task.start and task.finish:
                child_dates = [
                    (child.start, child.finish)
                    for child in tasks
                    if child.parent_id == sequence and child.start
                ]
                if child_dates:
                    expected_start = min(item[0] for item in child_dates)
                    expected_finish = max((item[1] for item in child_dates if item[1]), default=None)
                    if expected_start != task.start or expected_finish != task.finish:
                        issues.append(
                            {
                                **base,
                                "level": "error",
                                "code": "summary_mismatch",
                                "message": "摘要行日期与子项不一致，父行应按子项重新汇总",
                            }
                        )

            if metric.get("critical") and not task.milestone and not task.summary and not task.duration:
                issues.append(
                    {
                        **base,
                        "level": "warning",
                        "code": "zero_duration",
                        "message": "关键任务工时为 0，检查是否漏填工期",
                    }
                )

            if task.milestone and task.start and task.finish and task.start != task.finish:
                issues.append({**base, "level": "error", "code": "milestone_duration", "message": "里程碑不应有工期"})

            if not task.start and not task.summary:
                issues.append(
                    {**base, "level": "warning", "code": "missing_dates", "message": "这一行没有开始日，不会进关键路径"}
                )

            if project_finish and task.finish and task.finish > project_finish:
                issues.append({**base, "level": "error", "code": "beyond_finish", "message": "完成日晚于项目完工日"})

        # 依赖指向了不存在的行：连线会静默失效，必须报出来。
        known = {task.id for task in tasks}
        for link in links:
            if link.source not in known or link.target not in known:
                issues.append(
                    {
                        "sequence_id": link.target,
                        "name": "",
                        "wbs": "",
                        "level": "error",
                        "code": "dangling_link",
                        "message": "有连线指向已被删除或归档的工作项",
                    }
                )

        critical_count = sum(1 for item in metrics.values() if item.get("critical"))
        return Response(
            {
                "issues": issues,
                "summary": {
                    "tasks": len(tasks),
                    "links": len(links),
                    "critical": critical_count,
                    "errors": sum(1 for item in issues if item["level"] == "error"),
                    "warnings": sum(1 for item in issues if item["level"] == "warning"),
                },
                "version": plan_version(project_id),
            },
            status=status.HTTP_200_OK,
        )


class ProjectPlanExportEndpoint(BaseAPIView):
    """Download the plan as MSPDI (Microsoft Project XML), dates 08:00 → 17:00."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def get(self, request, slug, project_id):
        project = get_object_or_404(Project, pk=project_id, workspace__slug=slug)
        tasks, links, _ = load_plan(project_id, _plan_id_from(request))
        calendar = build_working_calendar(project_id)
        # 导出前按子项重算摘要行：父行日期不能停在旧值上（P2-4）。
        rollup_summaries(tasks)
        fields, field_values = custom_field_export(project_id)
        document = build_mspdi(
            tasks,
            links,
            calendar=calendar,
            project_name=project.name,
            fields=fields,
            field_values=field_values,
        )

        response = HttpResponse(document, content_type="application/xml; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="project-{project_id}.xml"'
        response["X-Plan-Version"] = str(plan_version(project_id))
        return response


class ProjectPlanRecalculateEndpoint(BaseAPIView):
    """重算整项目计划。默认只往后推；显式传 ``pull=true`` 才允许压实浮时（整项目重排）。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        stale = _guard_version(request, project_id)
        if stale:
            return stale

        # bool("false") 是 True：字符串形式的开关必须显式解析，不能直接 bool()。
        pull_value = request.data.get("pull", False)
        if isinstance(pull_value, str):
            allow_pull = pull_value.strip().lower() in ("1", "true", "yes", "on")
        else:
            allow_pull = bool(pull_value)
        plan_id = _plan_id_from(request)
        tasks, links, _ = load_plan(project_id, plan_id)

        batch_id = None
        try:
            with transaction.atomic():
                result = apply_reschedule(project_id, plan_id, allow_pull=allow_pull)
                if result.changes:
                    batch_id = record_batch(
                        project_id,
                        "reschedule",
                        build_batch_payload(result, _issue_map(project_id)),
                        user=request.user,
                        plan_id=plan_id,
                    )
                version = bump_plan_version(project_id) if batch_id else plan_version(project_id)
        except PlanOscillationError:
            return _oscillation_response(project_id)

        return Response(
            {
                "tasks": len(tasks),
                "links": len(links),
                "batch_id": str(batch_id) if batch_id else None,
                "version": version,
                "pull": allow_pull,
                **_serialise_result(result),
            },
            status=status.HTTP_200_OK,
        )
