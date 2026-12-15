# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.plan import ProjectPlanSerializer, ProjectPlanWriteSerializer
from plane.app.views.base import BaseAPIView
from plane.db.models import IssueScheduleDependency, Project, ProjectPlan
from plane.db.models.plan import ensure_default_plan

MAX_PLANS_PER_PROJECT = 8


class ProjectPlansEndpoint(BaseAPIView):
    """项目的计划列表与新建。

    内部 / 客户 / GPM 各是一份独立计划：行、层级、依赖、编号都不共用，
    所以切换计划就是切换一张完全不同的表，而不是给同一张表加筛选条件。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        # 老项目可能还没默认计划（理论上迁移已补），这里兜一次底，保证界面至少有一个可选。
        ensure_default_plan(project_id, get_object_or_404(_project_queryset(slug), pk=project_id).workspace_id)
        plans = (
            ProjectPlan.objects.filter(project_id=project_id)
            .annotate(
                # 反向关系走的是默认管理器，已删除的行也会被算进来，两个都要排除
                issue_count=Count(
                    "issues",
                    filter=Q(issues__archived_at__isnull=True, issues__deleted_at__isnull=True),
                )
            )
            .order_by("sort_order", "created_at")
        )
        return Response({"plans": ProjectPlanSerializer(plans, many=True).data}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = get_object_or_404(_project_queryset(slug), pk=project_id)
        if ProjectPlan.objects.filter(project_id=project_id).count() >= MAX_PLANS_PER_PROJECT:
            return Response(
                {"error": f"一个项目最多 {MAX_PLANS_PER_PROJECT} 份计划"}, status=status.HTTP_400_BAD_REQUEST
            )

        serializer = ProjectPlanWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        kind = data["kind"]
        # 同一种计划只留一份：客户计划和 GPM 计划本来就是"那一份"，重复建只会让人分不清。
        if kind != "custom" and ProjectPlan.objects.filter(project_id=project_id, kind=kind).exists():
            return Response({"error": "这个项目已经有同类型的计划了"}, status=status.HTTP_400_BAD_REQUEST)

        plan = ProjectPlan.objects.create(
            project=project,
            workspace=project.workspace,
            name=data["name"],
            kind=kind,
            description=data.get("description") or "",
            sort_order=data.get("sort_order", 65535),
            created_by=request.user,
        )
        plan.issue_count = 0
        return Response(ProjectPlanSerializer(plan).data, status=status.HTTP_201_CREATED)


class ProjectPlanDetailEndpoint(BaseAPIView):
    """改名 / 改类型 / 删计划。

    删除会把这份计划下的行一起删掉（行是这份计划的私有数据，留着没有归属）。
    默认计划不能删也不能取消默认：项目总得有个地方放新建的行。
    """

    def _get_plan(self, slug, project_id, plan_id):
        return get_object_or_404(ProjectPlan, pk=plan_id, project_id=project_id, workspace__slug=slug)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, plan_id):
        plan = self._get_plan(slug, project_id, plan_id)
        serializer = ProjectPlanWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if "name" in data:
            plan.name = data["name"]
        if "description" in data:
            plan.description = data["description"]
        if "sort_order" in data:
            plan.sort_order = data["sort_order"]
        if "kind" in data and data["kind"] != plan.kind:
            if plan.is_default:
                return Response({"error": "默认计划不能改类型"}, status=status.HTTP_400_BAD_REQUEST)
            if ProjectPlan.objects.filter(project_id=project_id, kind=data["kind"]).exclude(pk=plan.pk).exists():
                return Response({"error": "这个项目已经有同类型的计划了"}, status=status.HTTP_400_BAD_REQUEST)
            plan.kind = data["kind"]
        plan.save()
        plan.issue_count = plan.issues.filter(archived_at__isnull=True, deleted_at__isnull=True).count()
        return Response(ProjectPlanSerializer(plan).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, plan_id):
        plan = self._get_plan(slug, project_id, plan_id)
        if plan.is_default:
            return Response(
                {"error": "默认计划不能删除；可以先把它改成别的计划再删"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            issue_ids = list(plan.issues.values_list("id", flat=True))
            IssueScheduleDependency.objects.filter(
                Q(source_issue_id__in=issue_ids) | Q(target_issue_id__in=issue_ids)
            ).delete()
            plan.issues.all().delete()
            plan.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)


def _project_queryset(slug):
    return Project.objects.filter(workspace__slug=slug)