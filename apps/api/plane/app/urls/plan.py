# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import (
    IssuePlanConstraintEndpoint,
    IssuePlanMetricsEndpoint,
    IssuePlanMilestoneEndpoint,
    IssuePlanTaskModeEndpoint,
    IssuePredecessorsEndpoint,
    ProjectCustomFieldDetailEndpoint,
    ProjectCustomFieldEndpoint,
    ProjectCustomFieldValuesEndpoint,
    ProjectPlanColumnsEndpoint,
    ProjectPlanDependenciesEndpoint,
    ProjectPlanDependencyDetailEndpoint,
    ProjectPlanExportEndpoint,
    ProjectPlanRecalculateEndpoint,
    ProjectPlanUndoEndpoint,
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
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/work-items/<uuid:issue_id>/constraint/",
        IssuePlanConstraintEndpoint.as_view(),
        name="project-plan-issue-constraint",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/work-items/<uuid:issue_id>/task-mode/",
        IssuePlanTaskModeEndpoint.as_view(),
        name="project-plan-issue-task-mode",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/work-items/<uuid:issue_id>/milestone/",
        IssuePlanMilestoneEndpoint.as_view(),
        name="project-plan-issue-milestone",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/work-items/<uuid:issue_id>/metrics/",
        IssuePlanMetricsEndpoint.as_view(),
        name="project-plan-issue-metrics",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/recalculate/",
        ProjectPlanRecalculateEndpoint.as_view(),
        name="project-plan-recalculate",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/batches/<uuid:batch_id>/undo/",
        ProjectPlanUndoEndpoint.as_view(),
        name="project-plan-undo",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/export/",
        ProjectPlanExportEndpoint.as_view(),
        name="project-plan-export",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/fields/",
        ProjectCustomFieldEndpoint.as_view(),
        name="project-custom-fields",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/fields/<uuid:field_id>/",
        ProjectCustomFieldDetailEndpoint.as_view(),
        name="project-custom-field-detail",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/field-values/",
        ProjectCustomFieldValuesEndpoint.as_view(),
        name="project-custom-field-values",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/plan/columns/",
        ProjectPlanColumnsEndpoint.as_view(),
        name="project-plan-columns",
    ),
]