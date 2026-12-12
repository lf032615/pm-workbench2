# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import json

# Django imports
from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import Exists, JSONField, OuterRef, Q, Value
from django.db.models.functions import Coalesce
from django.http import StreamingHttpResponse
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import (
    PageBinaryUpdateSerializer,
    PageDetailSerializer,
    PageVersionDetailSerializer,
    PageVersionSerializer,
)
from plane.bgtasks.copy_s3_object import copy_s3_objects_of_description_and_assets
from plane.bgtasks.page_transaction_task import page_transaction
from plane.bgtasks.page_version_task import track_page_version
from plane.db.aggregates import JSONGroupArray
from plane.db.models import Page, PageVersion, UserFavorite, WorkspaceMember
from plane.utils.error_codes import ERROR_CODES

# Local imports
from ..base import BaseAPIView, BaseViewSet
from .base import unarchive_archive_page_and_descendants


def workspace_pages(slug, user):
    """Standalone wiki pages of a workspace that the user is allowed to read.

    Mirrors the project page rule: a public page is visible to every member, a
    private one only to its owner. Only ``page_kind="wiki"`` rows qualify, so a
    page that lives inside a project can never be reached through this resource.
    """
    return (
        Page.objects.filter(
            workspace__slug=slug,
            page_kind="wiki",
            deleted_at__isnull=True,
        )
        .filter(Q(owned_by=user) | Q(access=Page.PUBLIC_ACCESS))
        .select_related("owned_by")
        .annotate(
            is_favorite=Exists(
                UserFavorite.objects.filter(
                    user=user,
                    entity_type="page",
                    entity_identifier=OuterRef("pk"),
                    workspace__slug=slug,
                )
            ),
            label_ids=Coalesce(
                JSONGroupArray(
                    "page_labels__label_id",
                    distinct=True,
                    filter=~Q(page_labels__label_id__isnull=True),
                ),
                Value([], output_field=JSONField()),
            ),
            project_ids=Coalesce(
                JSONGroupArray("projects__id", distinct=True, filter=Q(projects__id__isnull=False)),
                Value([], output_field=JSONField()),
            ),
        )
    )


def _workspace_admin(slug, user):
    return WorkspaceMember.objects.filter(
        workspace__slug=slug,
        member=user,
        role=ROLE.ADMIN.value,
        is_active=True,
    ).exists()


def _editable_or_denied(page, request):
    """Return an error response when the page cannot be written to, else None."""
    if page.is_locked:
        return Response(
            {"error_code": ERROR_CODES["PAGE_LOCKED"], "error_message": "PAGE_LOCKED"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if page.archived_at:
        return Response(
            {"error_code": ERROR_CODES["PAGE_ARCHIVED"], "error_message": "PAGE_ARCHIVED"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if page.owned_by_id != request.user.id and page.access != Page.PUBLIC_ACCESS:
        return Response({"error": "Permission denied"}, status=status.HTTP_403_FORBIDDEN)
    return None


class WorkspacePageViewSet(BaseViewSet):
    """Workspace-level page resource for standalone wiki pages.

    Deliberately shaped like the project page endpoints so the page editor can
    be reused unchanged: the only difference is that the scope is the workspace
    and ``page_kind`` instead of a project.
    """

    model = Page
    serializer_class = PageDetailSerializer

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def retrieve(self, request, slug, page_id=None):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(PageDetailSerializer(page).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def partial_update(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

        denied = _editable_or_denied(page, request)
        if denied:
            return denied

        # Only the owner may hand a page to someone else's visibility scope.
        if page.access != request.data.get("access", page.access) and page.owned_by_id != request.user.id:
            return Response(
                {"error": "Access cannot be updated since this page is owned by someone else"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PageDetailSerializer(page, data=request.data, partial=True)
        previous_html = page.description_html
        if serializer.is_valid():
            serializer.save()
            if request.data.get("description_html"):
                page_transaction.delay(
                    new_description_html=request.data.get("description_html", "<p></p>"),
                    old_description_html=previous_html,
                    page_id=page.id,
                )
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def destroy(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

        # Deleting is destructive: the page has to be archived first, exactly like
        # a project page, so an accidental click cannot lose content.
        if page.archived_at is None:
            return Response(
                {"error": "The page should be archived before deleting"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if page.owned_by_id != request.user.id and not _workspace_admin(slug, request.user):
            return Response(
                {"error": "Only the owner or an admin can delete the page"},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Promote the children instead of deleting them with the parent.
        Page.objects.filter(parent_id=page_id, workspace__slug=slug).update(parent=None)
        page.delete()
        UserFavorite.objects.filter(
            workspace__slug=slug,
            entity_type="page",
            entity_identifier=page_id,
        ).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def archive(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.owned_by_id != request.user.id and not _workspace_admin(slug, request.user):
            return Response({"error": "Only the owner or an admin can archive the page"}, status=400)

        UserFavorite.objects.filter(
            workspace__slug=slug,
            entity_type="page",
            entity_identifier=page_id,
        ).delete()
        archived_at = timezone.now().date()
        unarchive_archive_page_and_descendants(page_id, archived_at)
        return Response({"archived_at": str(archived_at)}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def unarchive(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.owned_by_id != request.user.id and not _workspace_admin(slug, request.user):
            return Response({"error": "Only the owner or an admin can un archive the page"}, status=400)

        # an archived parent would leave the restored child unreachable
        if page.parent_id and page.parent.archived_at:
            page.parent = None
            page.save(update_fields=["parent"])

        unarchive_archive_page_and_descendants(page_id, None)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def lock(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.owned_by_id != request.user.id and not _workspace_admin(slug, request.user):
            return Response({"error": "Only the owner or an admin can lock the page"}, status=status.HTTP_403_FORBIDDEN)

        page.is_locked = True
        page.save(update_fields=["is_locked"])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def unlock(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.owned_by_id != request.user.id and not _workspace_admin(slug, request.user):
            return Response(
                {"error": "Only the owner or an admin can unlock the page"},
                status=status.HTTP_403_FORBIDDEN,
            )

        page.is_locked = False
        page.save(update_fields=["is_locked"])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def access(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.owned_by_id != request.user.id:
            return Response(
                {"error": "Access cannot be updated since this page is owned by someone else"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        page.access = int(request.data.get("access") or 0)
        page.save(update_fields=["access"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class WorkspacePageDescriptionViewSet(BaseViewSet):
    """Binary/HTML description of a standalone wiki page."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def retrieve(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

        binary_data = page.description_binary

        def stream_data():
            if binary_data:
                yield binary_data
            else:
                yield b""

        response = StreamingHttpResponse(stream_data(), content_type="application/octet-stream")
        response["Content-Disposition"] = 'attachment; filename="page_description.bin"'
        return response

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def partial_update(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

        denied = _editable_or_denied(page, request)
        if denied:
            return denied

        old_description_html = page.description_html
        existing_instance = json.dumps({"description_html": old_description_html}, cls=DjangoJSONEncoder)

        serializer = PageBinaryUpdateSerializer(page, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            if request.data.get("description_html"):
                page_transaction.delay(
                    new_description_html=request.data.get("description_html", "<p></p>"),
                    old_description_html=old_description_html,
                    page_id=page.id,
                )
            track_page_version.delay(
                page_id=page.id,
                existing_instance=existing_instance,
                user_id=request.user.id,
            )
            return Response({"message": "Updated successfully"})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class WorkspacePageVersionEndpoint(BaseAPIView):
    """Version history of a standalone wiki page."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug, page_id, pk=None):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)

        if pk:
            page_version = PageVersion.objects.filter(workspace__slug=slug, page_id=page_id, pk=pk).first()
            if page_version is None:
                return Response({"error": "Version not found"}, status=status.HTTP_404_NOT_FOUND)
            return Response(PageVersionDetailSerializer(page_version).data, status=status.HTTP_200_OK)

        page_versions = PageVersion.objects.filter(workspace__slug=slug, page_id=page_id)
        return Response(PageVersionSerializer(page_versions, many=True).data, status=status.HTTP_200_OK)


class WorkspacePageDuplicateEndpoint(BaseAPIView):
    """Copy a standalone wiki page inside the same workspace."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug, page_id):
        page = workspace_pages(slug, request.user).filter(pk=page_id).first()
        if page is None:
            return Response({"error": "Page not found"}, status=status.HTTP_404_NOT_FOUND)
        if page.access == Page.PRIVATE_ACCESS and page.owned_by_id != request.user.id:
            return Response({"error": "Permission denied"}, status=status.HTTP_403_FORBIDDEN)

        # Keep the copy standalone: no ProjectPage link, no inherited project list.
        page.pk = None
        page.name = f"{page.name} (Copy)"
        page.description_binary = None
        page.owned_by = request.user
        page.created_by = request.user
        page.updated_by = request.user
        page.page_kind = "wiki"
        page.parent = None
        page.archived_at = None
        page.save()

        page_transaction.delay(
            new_description_html=page.description_html,
            old_description_html=None,
            page_id=page.id,
        )
        # Workspace-level assets carry no project, so ``project_id=None`` scopes the
        # copy to the very assets this page can reference.
        copy_s3_objects_of_description_and_assets.delay(
            entity_name="PAGE",
            entity_identifier=page.id,
            project_id=None,
            slug=slug,
            user_id=request.user.id,
        )

        duplicate = workspace_pages(slug, request.user).filter(pk=page.id).first()
        return Response(PageDetailSerializer(duplicate).data, status=status.HTTP_201_CREATED)
