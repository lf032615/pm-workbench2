# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import IntegrityError
from django.shortcuts import get_object_or_404

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.db.models import Issue, ResponsibleRole, Workspace

from ..base import BaseAPIView


def _serialise(role):
    return {
        "id": str(role.id),
        "name": role.name,
        "position": role.position,
        "color": role.color,
        "is_active": role.is_active,
        "sort_order": role.sort_order,
    }


class WorkspaceRoleEndpoint(BaseAPIView):
    """工作区责任角色列表：GET 取全部，POST 新建。

    角色是单人版替代「成员」的概念——只有名字和岗位，不邀请、不发信、不设权限。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug):
        roles = ResponsibleRole.objects.filter(workspace__slug=slug, deleted_at__isnull=True).order_by(
            "sort_order", "name"
        )
        return Response({"roles": [_serialise(role) for role in roles]}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"error": "名字不能为空"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            role = ResponsibleRole.objects.create(
                workspace=workspace,
                name=name,
                position=(request.data.get("position") or "").strip(),
                color=(request.data.get("color") or "").strip(),
                sort_order=request.data.get("sort_order") or 65535,
            )
        except IntegrityError:
            # 同一工作区里名字重复只会让人挑错行，直接拦下并说清楚。
            return Response({"error": "已有同名角色"}, status=status.HTTP_400_BAD_REQUEST)

        return Response(_serialise(role), status=status.HTTP_201_CREATED)


class WorkspaceRoleDetailEndpoint(BaseAPIView):
    """改一个角色（名字/岗位/颜色/停用）或删掉它。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def patch(self, request, slug, role_id):
        role = get_object_or_404(ResponsibleRole, pk=role_id, workspace__slug=slug, deleted_at__isnull=True)

        if "name" in request.data:
            name = (request.data.get("name") or "").strip()
            if not name:
                return Response({"error": "名字不能为空"}, status=status.HTTP_400_BAD_REQUEST)
            role.name = name
        if "position" in request.data:
            role.position = (request.data.get("position") or "").strip()
        if "color" in request.data:
            role.color = (request.data.get("color") or "").strip()
        if "is_active" in request.data:
            role.is_active = bool(request.data.get("is_active"))
        if "sort_order" in request.data:
            role.sort_order = request.data.get("sort_order")

        try:
            role.save()
        except IntegrityError:
            return Response({"error": "已有同名角色"}, status=status.HTTP_400_BAD_REQUEST)

        return Response(_serialise(role), status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def delete(self, request, slug, role_id):
        role = get_object_or_404(ResponsibleRole, pk=role_id, workspace__slug=slug, deleted_at__isnull=True)
        # 软删：工作项上的 responsible_role 会 SET_NULL 需要真删表记录，所以先解绑再删。
        Issue.objects.filter(responsible_role=role).update(responsible_role=None)
        role.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class IssueResponsibleRoleEndpoint(BaseAPIView):
    """给一个工作项挂上/摘掉责任角色。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def post(self, request, slug, project_id, issue_id):
        issue = get_object_or_404(
            Issue,
            pk=issue_id,
            project_id=project_id,
            workspace__slug=slug,
            archived_at__isnull=True,
        )
        raw_role_id = request.data.get("role_id")

        if raw_role_id in (None, ""):
            issue.responsible_role = None
            issue.save(update_fields=["responsible_role"])
            return Response({"responsible_role": None}, status=status.HTTP_200_OK)

        # 只能挂本工作区的角色，避免从别处的 id 混进来。
        role = get_object_or_404(ResponsibleRole, pk=raw_role_id, workspace__slug=slug, deleted_at__isnull=True)
        issue.responsible_role = role
        issue.save(update_fields=["responsible_role"])
        return Response({"responsible_role": _serialise(role)}, status=status.HTTP_200_OK)