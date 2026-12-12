# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import (
    IssuePredecessorsEndpoint,
    ProjectPlanDependenciesEndpoint,
    ProjectPlanDependencyDetailEndpoint,
    ProjectPlanRecalculateEndpoint,
)

urlpatterns = [
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/dependencies/",
        ProjectPlanDependenciesEndpoint.as_view(),
        name="project-plan-dependencies",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/dependencies/<uuid:dependency_id>/",
        ProjectPlanDependencyDetailEndpoint.as_view(),
        name="project-plan-dependency-detail",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/work-items/<uuid:issue_id>/predecessors/",
        IssuePredecessorsEndpoint.as_view(),
        name="project-plan-issue-predecessors",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/recalculate/",
        ProjectPlanRecalculateEndpoint.as_view(),
        name="project-plan-recalculate",
    ),
]
