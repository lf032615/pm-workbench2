# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views.mcp.base import McpTokenDetailEndpoint, McpTokenEndpoint

urlpatterns = [
    path(
        "workspaces/<str:slug>/mcp-tokens/",
        McpTokenEndpoint.as_view(),
        name="workspace-mcp-tokens",
    ),
    path(
        "workspaces/<str:slug>/mcp-tokens/<uuid:token_id>/",
        McpTokenDetailEndpoint.as_view(),
        name="workspace-mcp-token-detail",
    ),
]