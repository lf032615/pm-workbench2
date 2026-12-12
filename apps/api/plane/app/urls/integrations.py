# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views.integrations import AppIntegrationsEndpoint, IntegrationActionEndpoint
from plane.app.views.integrations import (
    ImporterValidateEndpoint,
    ImporterRunEndpoint,
    ImporterListEndpoint,
    ImporterDetailEndpoint,
    WorkspaceImporterListEndpoint,
)

urlpatterns = [
    # Available connectors (registered adapters only — no dead cards)
    path(
        "integrations/",
        AppIntegrationsEndpoint.as_view(),
        name="integrations",
    ),
    path(
        "integrations/<str:slug>/",
        IntegrationActionEndpoint.as_view(),
        name="integration-detail",
    ),
    # Local CSV/JSON issue import (plan P2.5.3)
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/imports/validate/",
        ImporterValidateEndpoint.as_view(),
        name="import-validate",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/imports/",
        ImporterRunEndpoint.as_view(),
        name="import-run",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/imports/list/",
        ImporterListEndpoint.as_view(),
        name="import-list",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/imports/<uuid:pk>/",
        ImporterDetailEndpoint.as_view(),
        name="import-detail",
    ),
    # Workspace-wide import history (workspace settings > Imports)
    path(
        "workspaces/<str:slug>/imports/",
        WorkspaceImporterListEndpoint.as_view(),
        name="workspace-import-list",
    ),
]
