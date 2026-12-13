# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""
Importer endpoints for local CSV/JSON issue import (plan P2.5.3).

POST /api/workspaces/<slug>/projects/<project_id>/imports/validate/
     multipart file → parsed field map + row-by-row errors (no writes)
POST /api/workspaces/<slug>/projects/<project_id>/imports/
     {importer_id} or {validated payload} → transactional import; records the
     Importer run as completed/failed
GET  /api/workspaces/<slug>/projects/<project_id>/imports/
     import history with status and failure detail
GET  /api/workspaces/<slug>/projects/<project_id>/imports/<pk>/
     single import status

Remote GitHub/Jira importers are intentionally not exposed here — they are a
separate adapter gate and are not part of "CSV import done".
"""

import json

from rest_framework import status
from rest_framework.response import Response

from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import ImporterSerializer
from plane.app.views.base import BaseAPIView
from plane.db.models import Importer, Project

from .csv_import import import_issues, parse_file, project_state_names, validate_rows


class ImporterValidateEndpoint(BaseAPIView):
    """Parse + validate an uploaded CSV/JSON file; never writes issues."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        file = request.FILES.get("file")
        if file is None:
            return Response({"error": "A file upload is required (field 'file')."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            content = file.read()
            field_map, raw_rows = parse_file(file.name, content)
        except ValueError as e:
            return Response({"error": str(e), "code": "INVALID_FILE"}, status=status.HTTP_400_BAD_REQUEST)

        project = Project.objects.get(pk=project_id)
        valid, errors = validate_rows(
            field_map, raw_rows, request.user, known_states=project_state_names(project)
        )

        return Response(
            {
                "field_map": field_map,
                "total_rows": len(raw_rows),
                "valid_rows": len(valid),
                "errors": errors,
                # a compact preview of the first rows
                "preview": valid[:10],
            },
            status=status.HTTP_200_OK,
        )


class ImporterRunEndpoint(BaseAPIView):
    """Create an importer run and (for CSV/JSON) execute it synchronously."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = Project.objects.get(pk=project_id)
        service = request.data.get("service", "csv")
        if service not in ("csv", "json"):
            return Response(
                {"error": "Only local CSV/JSON import is available on this instance.", "code": "NOT_IMPLEMENTED"},
                status=status.HTTP_404_NOT_FOUND,
            )

        importer = Importer.objects.create(
            service=service,
            status="processing",
            initiated_by=request.user,
            project=project,
            workspace=project.workspace,
            metadata={"source": "local-upload"},
            config={},
        )

        # Payload: the validated rows from the validate step (client sends back
        # exactly what it previewed).
        validated = request.data.get("validated")
        if not validated:
            importer.status = "failed"
            importer.metadata["error"] = "No validated rows supplied"
            importer.save()
            return Response(
                {"error": "No validated rows supplied. Run /validate/ first and pass its rows."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            valid, errors = validate_rows(
                {"title": "title"}, validated, request.user, known_states=project_state_names(project)
            )
            # re-validate everything server-side; refuse on any error
            if errors:
                importer.status = "failed"
                importer.metadata["error"] = "Validation failed at import time"
                importer.save()
                return Response(
                    {"error": "Payload no longer valid.", "errors": errors},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            created = import_issues(project, request.user, valid)
        except Exception as e:  # noqa: BLE001 — surface as failed run
            importer.status = "failed"
            importer.metadata["error"] = str(e)
            importer.save()
            return Response(
                {"error": "Import failed; no partial rows were written.", "detail": str(e)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        importer.status = "completed"
        importer.imported_data = {"created": created}
        importer.save()
        return Response(
            ImporterSerializer(importer).data,
            status=status.HTTP_201_CREATED,
        )


class ImporterListEndpoint(BaseAPIView):
    """Import history for a project."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def get(self, request, slug, project_id):
        importers = (
            Importer.objects.filter(project_id=project_id)
            .select_related("initiated_by", "project", "workspace")
            .order_by("-created_at")
        )
        return Response(ImporterSerializer(importers, many=True).data, status=status.HTTP_200_OK)


class ImporterDetailEndpoint(BaseAPIView):
    """Single import run status (incl. failure reason)."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def get(self, request, slug, project_id, pk):
        importer = Importer.objects.filter(pk=pk, project_id=project_id).first()
        if importer is None:
            return Response({"error": "Import not found"}, status=status.HTTP_404_NOT_FOUND)
        data = ImporterSerializer(importer).data
        data["status_detail"] = importer.metadata.get("error")
        return Response(data, status=status.HTTP_200_OK)


class WorkspaceImporterListEndpoint(BaseAPIView):
    """Workspace-wide import history for the workspace settings > Imports page.

    Imports still run inside a project (labels/states are project scoped), so this
    endpoint only aggregates history; the run stays on the project endpoint and the
    client passes the project the user picked.
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def get(self, request, slug):
        importers = (
            Importer.objects.filter(workspace__slug=slug, deleted_at__isnull=True)
            .select_related("initiated_by", "project", "workspace")
            .order_by("-created_at")[:100]
        )
        return Response(ImporterSerializer(importers, many=True).data, status=status.HTTP_200_OK)

