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
from plane.db.models import Issue, Project, ResponsibleRole, Workspace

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


def _get_project(slug, project_id):
    if not project_id:
        return None
    return Project.objects.filter(workspace__slug=slug, pk=project_id).first()


class WorkspaceRoleEndpoint(BaseAPIView):
    """工作区责任角色列表：GET 取全部（或按项目过滤），POST 新建并关联到项目。

    角色是单人版替代「成员」的概念——只有名字和岗位，不邀请、不发信、不设权限。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug):
        roles = ResponsibleRole.objects.filter(workspace__slug=slug, deleted_at__isnull=True)
        project_id = request.query_params.get("project_id")
        if project_id:
            roles = roles.filter(projects__id=project_id, projects__workspace__slug=slug)
        roles = roles.distinct().order_by("sort_order", "name")
        return Response({"roles": [_serialise(role) for role in roles]}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        project_id = request.data.get("project_id")
        project = _get_project(slug, project_id) if project_id else None
        if project_id and not project:
            return Response({"error": "项目不存在"}, status=status.HTTP_404_NOT_FOUND)

        # 从成员库挑选已有成员加入项目：只建立项目关联，不改动成员本身。
        role_ids = request.data.get("role_ids")
        if isinstance(role_ids, list):
            if not project:
                return Response({"error": "缺少项目"}, status=status.HTTP_400_BAD_REQUEST)
            roles = list(
                ResponsibleRole.objects.filter(
                    workspace=workspace, deleted_at__isnull=True, pk__in=role_ids
                ).order_by("sort_order", "name")
            )
            for role in roles:
                role.projects.add(project)
            return Response({"roles": [_serialise(role) for role in roles]}, status=status.HTTP_200_OK)

        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"error": "名字不能为空"}, status=status.HTTP_400_BAD_REQUEST)

        # 同工作区同名角色复用同一行，再关联到本项目：词表共享，项目成员各管各的。
        role = ResponsibleRole.objects.filter(
            workspace=workspace, name=name, deleted_at__isnull=True
        ).first()
        if role:
            if not role.is_active:
                role.is_active = True
                role.save(update_fields=["is_active"])
        else:
            role = ResponsibleRole.objects.create(
                workspace=workspace,
                name=name,
                position=(request.data.get("position") or "").strip(),
                color=(request.data.get("color") or "").strip(),
                sort_order=request.data.get("sort_order") or 65535,
            )

        if project:
            role.projects.add(project)
        return Response(_serialise(role), status=status.HTTP_201_CREATED)


class WorkspaceRoleDetailEndpoint(BaseAPIView):
    """改一个角色（名字/岗位/颜色/停用）或从项目/工作区删除。"""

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
        project_id = request.query_params.get("project_id") or request.data.get("project_id")
        if project_id:
            project = _get_project(slug, project_id)
            if not project:
                return Response({"error": "项目不存在"}, status=status.HTTP_404_NOT_FOUND)
            # 只从当前项目移除成员，并解绑本项目工作项；成员库里的角色保留，供其他项目选用。
            Issue.objects.filter(project=project, responsible_role=role).update(responsible_role=None)
            role.projects.remove(project)
            return Response(status=status.HTTP_204_NO_CONTENT)
        # 从成员库彻底删除：解绑全部项目与工作项后软删。
        Issue.objects.filter(responsible_role=role).update(responsible_role=None)
        role.projects.clear()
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

        # 只能挂本工作区且已加入本项目的角色，避免从别处或别的项目混进来。
        role = get_object_or_404(
            ResponsibleRole,
            pk=raw_role_id,
            workspace__slug=slug,
            deleted_at__isnull=True,
            projects__id=project_id,
        )
        issue.responsible_role = role
        issue.save(update_fields=["responsible_role"])
        return Response({"responsible_role": _serialise(role)}, status=status.HTTP_200_OK)