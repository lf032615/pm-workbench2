# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import WorkspaceTemplateViewSet

urlpatterns = [
    path(
        "workspaces/<str:slug>/templates/",
        WorkspaceTemplateViewSet.as_view({"get": "list", "post": "create"}),
        name="workspace-templates",
    ),
    path(
        "workspaces/<str:slug>/templates/<uuid:pk>/",
        WorkspaceTemplateViewSet.as_view(
            {
                "get": "retrieve",
                "patch": "partial_update",
                "put": "partial_update",
                "delete": "destroy",
            }
        ),
        name="workspace-templates",
    ),
    path(
        "workspaces/<str:slug>/templates/<uuid:pk>/duplicate/",
        WorkspaceTemplateViewSet.as_view({"post": "duplicate"}),
        name="workspace-template-duplicate",
    ),
    path(
        "workspaces/<str:slug>/templates/<uuid:pk>/archive/",
        WorkspaceTemplateViewSet.as_view({"post": "archive"}),
        name="workspace-template-archive",
    ),
    path(
        "workspaces/<str:slug>/templates/save-from-project/",
        WorkspaceTemplateViewSet.as_view({"post": "save_from_project"}),
        name="workspace-template-save-from-project",
    ),
    path(
        "workspaces/<str:slug>/templates/<uuid:pk>/create-project/",
        WorkspaceTemplateViewSet.as_view({"post": "create_project"}),
        name="workspace-template-create-project",
    ),
]
