# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Workspace-level page labels used to group and filter Wiki pages.

They live in the shared `Label` table with `project = NULL` (the model already
enforces a unique name per workspace in that case), and are attached to pages
through the existing `PageLabel` join table.
"""

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.issue import LabelSerializer
from plane.db.models import Label, Page, PageLabel, Workspace
from plane.utils.color import HEX_COLOR

from ..base import BaseAPIView


class WorkspacePageLabelEndpoint(BaseAPIView):
    """List / create workspace-level page labels."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug):
        labels = Label.objects.filter(
            workspace__slug=slug,
            project__isnull=True,
            deleted_at__isnull=True,
        ).order_by("sort_order", "name")
        return Response(LabelSerializer(labels, many=True).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        workspace = Workspace.objects.filter(slug=slug).first()
        if not workspace:
            return Response({"error": "Workspace not found"}, status=status.HTTP_404_NOT_FOUND)

        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"name": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)

        color = request.data.get("color") or "#60646C"
        if not HEX_COLOR.match(color):
            return Response({"color": ["Enter a valid color."]}, status=status.HTTP_400_BAD_REQUEST)

        serializer = LabelSerializer(data={**request.data, "name": name}, context={"project_id": None})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        label = serializer.save(workspace=workspace, project=None)
        return Response(LabelSerializer(label).data, status=status.HTTP_201_CREATED)


class WorkspacePageLabelDetailEndpoint(BaseAPIView):
    """Rename / recolor / delete a workspace-level page label."""

    def _get_label(self, slug, pk):
        return Label.objects.filter(
            pk=pk,
            workspace__slug=slug,
            project__isnull=True,
            deleted_at__isnull=True,
        ).first()

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def patch(self, request, slug, pk):
        label = self._get_label(slug, pk)
        if label is None:
            return Response({"error": "Label not found"}, status=status.HTTP_404_NOT_FOUND)

        color = request.data.get("color")
        if color is not None and not HEX_COLOR.match(color):
            return Response({"color": ["Enter a valid color."]}, status=status.HTTP_400_BAD_REQUEST)

        serializer = LabelSerializer(
            label,
            data=request.data,
            partial=True,
            context={"project_id": None},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(LabelSerializer(label).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def delete(self, request, slug, pk):
        label = self._get_label(slug, pk)
        if label is None:
            return Response({"error": "Label not found"}, status=status.HTTP_404_NOT_FOUND)
        # detach from pages first so the page rows survive with their other labels
        PageLabel.objects.filter(label=label).delete()
        label.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WorkspacePageLabelsEndpoint(BaseAPIView):
    """Replace the labels attached to one Wiki page."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug, page_id):
        page = Page.objects.filter(pk=page_id, workspace__slug=slug, deleted_at__isnull=True).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

        label_ids = request.data.get("label_ids") or []
        labels = list(
            Label.objects.filter(
                id__in=label_ids,
                workspace__slug=slug,
                project__isnull=True,
                deleted_at__isnull=True,
            )
        )
        if len(labels) != len(set(label_ids)):
            return Response({"label_ids": ["Some labels are not page labels of this workspace."]}, status=status.HTTP_400_BAD_REQUEST)

        PageLabel.objects.filter(page=page).delete()
        PageLabel.objects.bulk_create(
            [PageLabel(label_id=label.id, page_id=page.id, workspace_id=page.workspace_id) for label in labels],
            ignore_conflicts=True,
        )
        return Response(
            {"label_ids": [str(label.id) for label in labels]},
            status=status.HTTP_200_OK,
        )
