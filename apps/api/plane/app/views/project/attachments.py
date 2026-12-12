# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Standard library imports
import uuid

# Django imports
from django.conf import settings
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.db.models import FileAsset, Project
from plane.settings.storage import get_storage
from plane.utils.path_validator import sanitize_filename

from ..base import BaseAPIView

# Project attachments carry design docs, test reports and archives, not just images, so
# the extension decides. Anything outside this list is refused; the storage layer never
# serves a non-image inline, so an unexpected type can only ever download.
ATTACHMENT_EXTENSIONS = {
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "csv",
    "txt",
    "md",
    "json",
    "zip",
    "rar",
    "7z",
    "png",
    "jpg",
    "jpeg",
    "webp",
    "gif",
    "svg",
}

ATTACHMENT_PAGE_SIZE = 50


def _extension(name: str) -> str:
    return name.rsplit(".", 1)[-1].lower() if "." in name else ""


def serialize_attachment(asset: FileAsset):
    attributes = asset.attributes or {}
    return {
        "id": str(asset.id),
        "name": attributes.get("name") or asset.asset.name,
        "size": asset.size or attributes.get("size") or 0,
        "type": attributes.get("type") or "",
        "created_at": asset.created_at,
        "created_by": {
            "id": str(asset.created_by_id) if asset.created_by_id else None,
            "display_name": asset.created_by.display_name if asset.created_by_id else None,
        },
        # Download goes through the existing project asset endpoint: it re-checks project
        # membership and emits a short-lived signed URL with content-disposition=attachment.
        "download_url": (
            f"/api/assets/v2/workspaces/{asset.workspace.slug}/projects/{asset.project_id}/download/{asset.id}/"
        ),
    }


class ProjectAttachmentsEndpoint(BaseAPIView):
    """Files pinned to a project overview (design docs, reports, archives)."""

    def queryset(self, slug, project_id):
        return FileAsset.objects.filter(
            workspace__slug=slug,
            project_id=project_id,
            entity_type=FileAsset.EntityTypeContext.PROJECT_ATTACHMENT,
            is_deleted=False,
        ).select_related("created_by", "workspace")

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        assets = self.queryset(slug, project_id).order_by("-created_at")[:ATTACHMENT_PAGE_SIZE]
        return Response([serialize_attachment(asset) for asset in assets], status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = Project.objects.filter(workspace__slug=slug, pk=project_id).first()
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        upload = request.FILES.get("file")
        if not upload:
            return Response({"error": "No file provided"}, status=status.HTTP_400_BAD_REQUEST)

        name = sanitize_filename(upload.name) or f"attachment-{uuid.uuid4().hex}"
        extension = _extension(name)
        if extension not in ATTACHMENT_EXTENSIONS:
            return Response(
                {"error": f"Unsupported file type: {extension or 'unknown'}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if upload.size > settings.FILE_SIZE_LIMIT:
            return Response(
                {"error": f"File too large. Maximum size is {settings.FILE_SIZE_LIMIT} bytes."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        asset_key = f"{project.workspace_id}/{uuid.uuid4().hex}-{name}"
        storage = get_storage(request=request)
        if not storage.upload_file(upload, asset_key, content_type=upload.content_type):
            return Response({"error": "Failed to store the file"}, status=status.HTTP_400_BAD_REQUEST)

        asset = FileAsset.objects.create(
            attributes={"name": name, "type": upload.content_type or "", "size": upload.size},
            asset=asset_key,
            size=upload.size,
            workspace=project.workspace,
            project=project,
            created_by=request.user,
            entity_type=FileAsset.EntityTypeContext.PROJECT_ATTACHMENT,
            is_uploaded=True,
        )
        return Response(serialize_attachment(asset), status=status.HTTP_201_CREATED)


class ProjectAttachmentDetailEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, attachment_id):
        asset = FileAsset.objects.filter(
            workspace__slug=slug,
            project_id=project_id,
            entity_type=FileAsset.EntityTypeContext.PROJECT_ATTACHMENT,
            is_deleted=False,
            pk=attachment_id,
        ).first()
        if not asset:
            return Response({"error": "Attachment not found"}, status=status.HTTP_404_NOT_FOUND)

        # The row stays for the audit trail; the bytes are removed so the disk does not grow.
        get_storage(request=request).delete_files([asset.asset.name])
        asset.is_deleted = True
        asset.deleted_at = timezone.now()
        asset.save(update_fields=["is_deleted", "deleted_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)
