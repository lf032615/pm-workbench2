# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db.models import Exists, OuterRef, Q

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.wiki import WikiPageSerializer
from plane.db.models import Page, Project, ProjectMember, UserFavorite, Workspace

from ..base import BaseAPIView

# Allowed values for the `sort` query param; anything else falls back to the default.
WIKI_SORT_ALLOWLIST = {
    "-updated_at": "-updated_at",
    "updated_at": "updated_at",
    "-created_at": "-created_at",
    "created_at": "created_at",
    "name": "name",
    "-name": "-name",
}


def _clean_access(raw):
    """`access` 只接受 0（公开）或 1（私有）；其它值以前会被 int() 硬转后落库。"""

    if raw in (None, ""):
        return 0
    try:
        value = int(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("access 只能是 0 或 1") from exc
    if value not in (0, 1):
        raise ValueError("access 只能是 0 或 1")
    return value


def _restricted_project_ids(workspace, user):
    """Projects where the user is a guest without full feature access.

    Pages of those projects are only visible when the user owns them, mirroring
    the per-project page list permission.
    """
    guest_project_ids = list(
        ProjectMember.objects.filter(
            workspace=workspace,
            member=user,
            role=ROLE.GUEST.value,
            is_active=True,
        ).values_list("project_id", flat=True)
    )
    if not guest_project_ids:
        return []
    return list(
        Project.objects.filter(id__in=guest_project_ids, guest_view_all_features=False).values_list("id", flat=True)
    )


class WorkspaceWikiPageEndpoint(BaseAPIView):
    """Workspace-level aggregation of standalone wiki pages and project pages."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug):
        workspace = Workspace.objects.filter(slug=slug).first()
        if not workspace:
            return Response({"error": "Workspace not found"}, status=status.HTTP_404_NOT_FOUND)

        kind = request.GET.get("kind", "all")
        search = (request.GET.get("search") or "").strip()
        project_id = request.GET.get("project_id")
        only_favorites = request.GET.get("favorites", "false").lower() == "true"
        sort = WIKI_SORT_ALLOWLIST.get(request.GET.get("sort") or "", "-updated_at")

        favorites_subquery = UserFavorite.objects.filter(
            user=request.user,
            entity_type="page",
            entity_identifier=OuterRef("pk"),
            workspace__slug=slug,
        )

        pages = (
            Page.objects.filter(workspace=workspace, deleted_at__isnull=True)
            .select_related("owned_by")
            .select_related("updated_by")
            .prefetch_related("projects")
            .prefetch_related("labels")
            .annotate(is_favorite=Exists(favorites_subquery))
        )

        if kind == "wiki":
            pages = pages.filter(page_kind="wiki")
        elif kind == "project":
            pages = pages.filter(page_kind="project")
        else:
            pages = pages.filter(Q(page_kind="wiki") | Q(page_kind="project"))

        if project_id:
            pages = pages.filter(projects__id=project_id)

        # workspace-level page label filter (`?label_id=`)
        label_id = request.GET.get("label_id")
        if label_id:
            pages = pages.filter(labels__id=label_id)

        # "archived" selects the archive view; the default view hides archived pages.
        # Project archiving is a property of the project, so an archived page of an
        # active project stays in the main list and is flagged by the serializer.
        if request.GET.get("archived", "false").lower() == "true":
            pages = pages.filter(archived_at__isnull=False)
        else:
            pages = pages.filter(archived_at__isnull=True)

        if search:
            pages = pages.filter(name__icontains=search)

        if only_favorites:
            pages = pages.filter(is_favorite=True)

        # Project pages follow the project permission: guests of a restricted
        # project only see the pages they own. Standalone wiki pages are not
        # tied to a project, so they are filtered by access/ownership instead.
        restricted_ids = _restricted_project_ids(workspace, request.user)
        if restricted_ids:
            pages = pages.exclude(Q(projects__id__in=restricted_ids) & ~Q(owned_by=request.user))
        pages = pages.exclude(Q(page_kind="wiki") & Q(access=1) & ~Q(owned_by=request.user))

        # Favourites first, matching the project page list, then the requested sort
        # with `id` as a stable tiebreak.
        pages = pages.distinct().order_by("-is_favorite", sort, "id")[:300]

        return Response(WikiPageSerializer(pages, many=True).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        workspace = Workspace.objects.filter(slug=slug).first()
        if not workspace:
            return Response({"error": "Workspace not found"}, status=status.HTTP_404_NOT_FOUND)

        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"name": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)

        # A page template seeds the body at creation time; the editor takes over
        # from there, so the HTML is stored as-is rather than through the editor chain.
        description_html = request.data.get("description_html")
        try:
            access = _clean_access(request.data.get("access"))
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        page = Page.objects.create(
            workspace=workspace,
            owned_by=request.user,
            name=name,
            page_kind="wiki",
            access=access,
            parent_id=request.data.get("parent") or None,
            **({"description_html": description_html} if isinstance(description_html, str) and description_html else {}),
        )
        # `is_favorite` is annotated by the list query; a brand new page is never
        # a favourite, so set it explicitly for the serializer.
        page.is_favorite = False

        return Response(WikiPageSerializer(page).data, status=status.HTTP_201_CREATED)
