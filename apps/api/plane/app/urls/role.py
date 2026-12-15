# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views.role.base import (
    IssueResponsibleRoleEndpoint,
    WorkspaceRoleDetailEndpoint,
    WorkspaceRoleEndpoint,
)

urlpatterns = [
    path(
        "workspaces/<str:slug>/roles/",
        WorkspaceRoleEndpoint.as_view(),
        name="workspace-roles",
    ),
    path(
        "workspaces/<str:slug>/roles/<uuid:role_id>/",
        WorkspaceRoleDetailEndpoint.as_view(),
        name="workspace-role-detail",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/issues/<uuid:issue_id>/responsible-role/",
        IssueResponsibleRoleEndpoint.as_view(),
        name="issue-responsible-role",
    ),
]