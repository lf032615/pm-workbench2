# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import (
    ProjectLinkSerializer,
    ProjectLinkWriteSerializer,
    ProjectUpdateSerializer,
    ProjectUpdateWriteSerializer,
)
from plane.db.models import Project, ProjectLink, ProjectUpdate

from ..base import BaseAPIView

# The overview teases the newest updates; the full history stays available here.
UPDATE_PAGE_SIZE = 50


class ProjectUpdatesEndpoint(BaseAPIView):
    """Project updates: the append-only status notes behind the health signal."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        updates = (
            ProjectUpdate.objects.filter(workspace__slug=slug, project_id=project_id)
            .select_related("created_by")
            .order_by("-created_at")[:UPDATE_PAGE_SIZE]
        )
        return Response(ProjectUpdateSerializer(updates, many=True).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = Project.objects.filter(workspace__slug=slug, pk=project_id).first()
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ProjectUpdateWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        update = ProjectUpdate.objects.create(
            project=project,
            created_by=request.user,
            **serializer.validated_data,
        )
        return Response(ProjectUpdateSerializer(update).data, status=status.HTTP_201_CREATED)


class ProjectUpdateDetailEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, update_id):
        update = ProjectUpdate.objects.filter(
            workspace__slug=slug, project_id=project_id, pk=update_id
        ).first()
        if not update:
            return Response({"error": "Update not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ProjectUpdateWriteSerializer(update, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        update.refresh_from_db()
        return Response(ProjectUpdateSerializer(update).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, update_id):
        update = ProjectUpdate.objects.filter(
            workspace__slug=slug, project_id=project_id, pk=update_id
        ).first()
        if not update:
            return Response({"error": "Update not found"}, status=status.HTTP_404_NOT_FOUND)
        update.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectLinksEndpoint(BaseAPIView):
    """External resources pinned to the project (specs, sheets, dashboards)."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        links = ProjectLink.objects.filter(workspace__slug=slug, project_id=project_id).order_by(
            "sort_order", "-created_at"
        )
        return Response(ProjectLinkSerializer(links, many=True).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = Project.objects.filter(workspace__slug=slug, pk=project_id).first()
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ProjectLinkWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        link = ProjectLink.objects.create(
            project=project,
            created_by=request.user,
            **serializer.validated_data,
        )
        return Response(ProjectLinkSerializer(link).data, status=status.HTTP_201_CREATED)


class ProjectLinkDetailEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, link_id):
        link = ProjectLink.objects.filter(workspace__slug=slug, project_id=project_id, pk=link_id).first()
        if not link:
            return Response({"error": "Link not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ProjectLinkWriteSerializer(link, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        link.refresh_from_db()
        return Response(ProjectLinkSerializer(link).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, link_id):
        link = ProjectLink.objects.filter(workspace__slug=slug, project_id=project_id, pk=link_id).first()
        if not link:
            return Response({"error": "Link not found"}, status=status.HTTP_404_NOT_FOUND)
        link.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
