# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import transaction
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import ProjectSerializer
from plane.app.serializers.template import (
    PROJECT_FEATURE_KEYS,
    WorkspaceTemplateSerializer,
    WorkspaceTemplateWriteSerializer,
)
from plane.db.models import (
    DEFAULT_STATES,
    Label,
    Page,
    Project,
    ProjectMember,
    ProjectPage,
    ResponsibleRole,
    State,
    Workspace,
    WorkspaceTemplate,
)
from plane.db.models.template import TEMPLATE_TYPE_PROJECT
from plane.utils.exception_logger import log_exception
from plane.utils.project_calendar import ensure_default_calendar

# Local imports
from ..base import BaseViewSet

# 旧模板的 payload.states 里存的是英文默认状态名（默认模板改中文之前生成的）。
# 应用模板时先按这张表归一，否则英文名比不中中文默认行，会额外多建 5 个英文状态。
LEGACY_STATE_ALIASES = {
    "backlog": "待办池",
    "todo": "待办",
    "unstarted": "待办",
    "in progress": "进行中",
    "started": "进行中",
    "done": "已完成",
    "completed": "已完成",
    "cancelled": "已取消",
    "canceled": "已取消",
    "triage": "待分流",
}


class WorkspaceTemplateViewSet(BaseViewSet):
    """Workspace level templates. Any member reads them; only admins write them."""

    model = WorkspaceTemplate
    search_fields = ["name"]

    def get_queryset(self):
        queryset = WorkspaceTemplate.objects.filter(workspace__slug=self.kwargs.get("slug"))
        template_type = self.request.query_params.get("type")
        if template_type and template_type != "all":
            queryset = queryset.filter(template_type=template_type)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            queryset = queryset.filter(name__icontains=search)

        # Archived templates are an explicit view, never mixed into the default list.
        if (self.request.query_params.get("archived") or "false").lower() == "true":
            queryset = queryset.filter(archived_at__isnull=False)
        else:
            queryset = queryset.filter(archived_at__isnull=True)

        return queryset.order_by("sort_order", "-created_at")

    def _template(self, pk):
        return self.get_queryset().filter(pk=pk).first()

    def _not_found(self):
        return Response({"error": "Template not found"}, status=status.HTTP_404_NOT_FOUND)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def list(self, request, slug):
        serializer = WorkspaceTemplateSerializer(self.get_queryset(), many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def retrieve(self, request, slug, pk=None):
        template = self._template(pk)
        if not template:
            return self._not_found()
        return Response(WorkspaceTemplateSerializer(template).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def create(self, request, slug):
        serializer = WorkspaceTemplateWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        workspace = Workspace.objects.get(slug=slug)
        template = WorkspaceTemplate.objects.create(
            workspace=workspace,
            created_by=request.user,
            **serializer.validated_data,
        )
        return Response(WorkspaceTemplateSerializer(template).data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def partial_update(self, request, slug, pk=None):
        template = WorkspaceTemplate.objects.filter(workspace__slug=slug, pk=pk).first()
        if not template:
            return self._not_found()

        serializer = WorkspaceTemplateWriteSerializer(template, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        template.refresh_from_db()
        return Response(WorkspaceTemplateSerializer(template).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def destroy(self, request, slug, pk=None):
        template = WorkspaceTemplate.objects.filter(workspace__slug=slug, pk=pk).first()
        if not template:
            return self._not_found()
        template.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def duplicate(self, request, slug, pk=None):
        source = WorkspaceTemplate.objects.filter(workspace__slug=slug, pk=pk).first()
        if not source:
            return self._not_found()

        # The client sends the localised "<name> copy" label; fall back to the raw name.
        copy = WorkspaceTemplate.objects.create(
            workspace=source.workspace,
            template_type=source.template_type,
            name=(request.data.get("name") or source.name)[:255],
            description=source.description,
            logo_props=source.logo_props,
            payload=source.payload,
            sort_order=source.sort_order,
            created_by=request.user,
        )
        return Response(WorkspaceTemplateSerializer(copy).data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def archive(self, request, slug, pk=None):
        """Toggle `archived_at` — archived templates stay readable, just out of the way."""
        template = WorkspaceTemplate.objects.filter(workspace__slug=slug, pk=pk).first()
        if not template:
            return self._not_found()

        template.archived_at = None if template.archived_at else timezone.now()
        template.save()
        return Response(WorkspaceTemplateSerializer(template).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN], level="WORKSPACE")
    def save_from_project(self, request, slug):
        """Snapshot an existing project into a project template.

        Only the seedable slices are copied — description, feature switches, states,
        labels, pages and project members — and always by value, never by ID, so the
        template stays usable in a workspace that never saw the source project.
        """
        project = (
            Project.objects.filter(workspace__slug=slug, pk=request.data.get("project_id"), archived_at__isnull=True)
            .select_related("workspace")
            .first()
        )
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        name = (request.data.get("name") or "").strip() or f"{project.name} 模板"
        payload = {
            "description": project.description_text or "",
            "features": {key: bool(getattr(project, key, False)) for key in PROJECT_FEATURE_KEYS},
            "states": [
                {"name": state.name, "group": state.group, "color": state.color}
                for state in State.objects.filter(project=project, deleted_at__isnull=True).order_by("sequence")
            ],
            "labels": [
                {"name": label.name, "color": label.color}
                for label in Label.objects.filter(project=project, deleted_at__isnull=True).order_by("created_at")
            ],
            "pages": [
                {"name": page.name, "description_html": page.description_html or "<p></p>"}
                for page in Page.objects.filter(
                    project_pages__project_id=project.id,
                    project_pages__deleted_at__isnull=True,
                    deleted_at__isnull=True,
                )
                .distinct()
                .order_by("created_at")[:20]
            ],
            "members": [
                {"name": role.name, "position": role.position}
                for role in project.responsible_roles.filter(deleted_at__isnull=True).order_by("sort_order", "name")
            ],
        }

        serializer = WorkspaceTemplateWriteSerializer(
            data={
                "template_type": TEMPLATE_TYPE_PROJECT,
                "name": name[:255],
                "description": (request.data.get("description") or project.description_text or "")[:5000],
                "payload": payload,
            }
        )
        serializer.is_valid(raise_exception=True)
        template = WorkspaceTemplate.objects.create(
            workspace=project.workspace,
            created_by=request.user,
            **serializer.validated_data,
        )
        return Response(WorkspaceTemplateSerializer(template).data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def create_project(self, request, slug, pk=None):
        """Create a new project from a project template.

        Default states are created first so the project is immediately usable; the
        template's states are then layered on by name, and anything that already
        exists (or cannot be created) is reported back instead of being dropped
        silently.
        """
        template = self._template(pk)
        if not template:
            return self._not_found()
        if template.template_type != TEMPLATE_TYPE_PROJECT:
            return Response({"error": "Not a project template"}, status=status.HTTP_400_BAD_REQUEST)

        workspace = Workspace.objects.filter(slug=slug).first()
        if not workspace:
            return Response({"error": "Workspace not found"}, status=status.HTTP_404_NOT_FOUND)

        name = (request.data.get("name") or "").strip()
        identifier = (request.data.get("identifier") or "").strip().upper()
        if not name or not identifier:
            return Response(
                {"error": "Project name and identifier are required"}, status=status.HTTP_400_BAD_REQUEST
            )

        payload = template.payload or {}
        serializer = ProjectSerializer(
            data={
                "name": name[:255],
                "identifier": identifier,
                "description": payload.get("description", "") or "",
            },
            context={"workspace_id": workspace.id},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            serializer.save()
            project = serializer.instance

            try:
                ensure_default_calendar(project, created_by=request.user)
            except Exception as error:  # noqa: BLE001 - calendar bootstrap must never fail creation
                log_exception(error)

            ProjectMember.objects.create(project=project, member=request.user, role=ROLE.ADMIN.value)
            State.objects.bulk_create(
                [
                    State(
                        name=state["name"],
                        color=state["color"],
                        project=project,
                        sequence=state["sequence"],
                        workspace=workspace,
                        group=state["group"],
                        default=state.get("default", False),
                        created_by=request.user,
                    )
                    for state in DEFAULT_STATES
                ]
            )

            applied = {"states": 0, "labels": 0, "pages": 0, "members": 0}
            skipped = {"states": [], "labels": [], "pages": [], "members": []}

            # Feature switches first: they only touch flags on the new project.
            features = payload.get("features") or {}
            feature_updates = {key: value for key, value in features.items() if key in PROJECT_FEATURE_KEYS}
            if feature_updates:
                for key, value in feature_updates.items():
                    setattr(project, key, value)
                project.save()

            # States: remap by name, append the extras after the defaults' sequence range.
            existing_state_names = {state["name"].lower() for state in DEFAULT_STATES}
            next_sequence = 70000
            for row in payload.get("states") or []:
                raw_name = str(row.get("name") or "").strip()
                if not raw_name:
                    continue
                # 旧模板的英文名先归一成中文，再与默认行比对
                name = LEGACY_STATE_ALIASES.get(raw_name.lower(), raw_name)
                if name.lower() in existing_state_names:
                    skipped["states"].append(name)
                    continue
                State.objects.create(
                    name=name,
                    color=row["color"],
                    group=row["group"],
                    project=project,
                    workspace=workspace,
                    sequence=next_sequence,
                    created_by=request.user,
                )
                existing_state_names.add(name.lower())
                next_sequence += 500
                applied["states"] += 1

            existing_label_names = set()
            for row in payload.get("labels") or []:
                if row["name"].lower() in existing_label_names:
                    skipped["labels"].append(row["name"])
                    continue
                Label.objects.create(
                    name=row["name"],
                    color=row["color"],
                    project=project,
                    workspace=workspace,
                    created_by=request.user,
                )
                existing_label_names.add(row["name"].lower())
                applied["labels"] += 1

            for row in payload.get("pages") or []:
                page = Page.objects.create(
                    name=row["name"],
                    workspace=workspace,
                    owned_by=request.user,
                    page_kind="project",
                    description_html=row.get("description_html") or "<p></p>",
                )
                ProjectPage.objects.create(project=project, page=page, workspace=workspace, created_by=request.user)
                applied["pages"] += 1

            # Members: only the ticked template members join the new project. They reuse
            # the workspace role vocabulary by name, creating a role only when it's new.
            template_members = {
                str(row.get("name") or "").strip().lower(): row
                for row in (payload.get("members") or [])
                if isinstance(row, dict) and str(row.get("name") or "").strip()
            }
            requested_members = request.data.get("members")
            if isinstance(requested_members, list):
                selected_names = [str(item).strip() for item in requested_members if str(item).strip()]
            else:
                selected_names = [row["name"] for row in template_members.values()]

            for member_name in selected_names:
                row = template_members.get(member_name.lower())
                if not row:
                    skipped["members"].append(member_name)
                    continue
                role = ResponsibleRole.objects.filter(
                    workspace=workspace, name=row["name"], deleted_at__isnull=True
                ).first()
                if role:
                    if not role.is_active:
                        role.is_active = True
                        role.save(update_fields=["is_active"])
                else:
                    role = ResponsibleRole.objects.create(
                        workspace=workspace,
                        name=row["name"],
                        position=(row.get("position") or "").strip(),
                        created_by=request.user,
                    )
                role.projects.add(project)
                applied["members"] += 1

        return Response(
            {
                "project": {"id": str(project.id), "name": project.name, "identifier": project.identifier},
                "applied": applied,
                "skipped": skipped,
            },
            status=status.HTTP_201_CREATED,
        )
