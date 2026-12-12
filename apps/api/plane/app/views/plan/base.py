# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import transaction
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
from plane.db.models import Issue, IssueScheduleDependency
from plane.utils.plan_expression import PlanExpressionError, ensure_no_self_reference, format_expression
from plane.utils.plan_service import (
    apply_reschedule,
    dependency_map,
    load_plan,
    save_expression,
    would_create_cycle,
)

from ..base import BaseAPIView

CYCLE_ERROR_MESSAGE = "依赖关系会形成循环，请先断开已有依赖"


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
            {"task_id": violation.task_id, "message": violation.message} for violation in result.violations
        ],
        "oscillated": result.oscillated,
        "rounds": result.rounds,
    }


class ProjectPlanDependenciesEndpoint(BaseAPIView):
    """List and create the dependency edges of one project."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        dependencies = IssueScheduleDependency.objects.filter(
            workspace__slug=slug, project_id=project_id
        ).select_related("source_issue", "target_issue")
        return Response(
            {
                "dependencies": PlanDependencySerializer(dependencies, many=True).data,
                "expressions": dependency_map(project_id),
            },
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        serializer = PlanDependencyWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        source = get_object_or_404(Issue, pk=data["source_issue_id"], project_id=project_id, archived_at__isnull=True)
        target = get_object_or_404(Issue, pk=data["target_issue_id"], project_id=project_id, archived_at__isnull=True)

        if source.id == target.id:
            return Response({"error": "工作项不能依赖自身"}, status=status.HTTP_400_BAD_REQUEST)
        if would_create_cycle(source.id, target.id, project_id):
            return Response({"error": CYCLE_ERROR_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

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
            result = apply_reschedule(project_id, allow_pull=data["relation_type"] == "SF")

        return Response(
            {
                "dependency": PlanDependencySerializer(dependency).data,
                "created": created,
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
        dependency = self._get_dependency(slug, project_id, dependency_id)
        serializer = PlanDependencyWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        relation_type = data.get("relation_type", dependency.relation_type)
        lag_days = data.get("lag_days", dependency.lag_days)

        with transaction.atomic():
            dependency.relation_type = relation_type
            dependency.lag_days = lag_days
            dependency.save(update_fields=["relation_type", "lag_days", "updated_at"])
            result = apply_reschedule(project_id, allow_pull=relation_type == "SF")

        return Response(
            {"dependency": PlanDependencySerializer(dependency).data, **_serialise_result(result)},
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, dependency_id):
        dependency = self._get_dependency(slug, project_id, dependency_id)
        # Deleting an edge keeps dates where they are: the user asked to drop the
        # constraint, not to move rows back to some earlier state.
        dependency.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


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
        expressions = dependency_map(project_id)
        return Response({"expression": expressions.get(issue.sequence_id, "")}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def put(self, request, slug, project_id, issue_id):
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
                project_id=project_id, sequence_id__in=sequence_ids, archived_at__isnull=True
            )
        }
        missing = sequence_ids - set(sources)
        if missing:
            return Response(
                {"error": f"工作项 {sorted(missing)} 不在当前项目中"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for predecessor in predecessors:
            if would_create_cycle(sources[predecessor.sequence_id].id, issue.id, project_id):
                return Response({"error": CYCLE_ERROR_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            save_expression(issue, predecessors)
            result = apply_reschedule(project_id, allow_pull="SF" in {item.relation_type for item in predecessors})

        return Response(
            {
                "expression": format_expression(predecessors),
                **_serialise_result(result),
            },
            status=status.HTTP_200_OK,
        )


class ProjectPlanRecalculateEndpoint(BaseAPIView):
    """Recompute the whole project plan (the only path allowed to pull rows earlier)."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        tasks, links, _ = load_plan(project_id)
        result = apply_reschedule(project_id, allow_pull=True)
        return Response(
            {"tasks": len(tasks), "links": len(links), **_serialise_result(result)},
            status=status.HTTP_200_OK,
        )
