# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import (
    CalendarPublicHolidayImportEndpoint,
    CalendarPublicHolidayPreviewEndpoint,
    ProjectCalendarViewSet,
)

urlpatterns = [
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/calendars/",
        ProjectCalendarViewSet.as_view({"get": "list", "post": "create"}),
        name="project-calendars",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/calendars/public-holidays/",
        CalendarPublicHolidayPreviewEndpoint.as_view(),
        name="project-calendar-public-holidays",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/calendars/<uuid:pk>/",
        ProjectCalendarViewSet.as_view(
            {
                "get": "retrieve",
                "patch": "partial_update",
                "put": "partial_update",
                "delete": "destroy",
            }
        ),
        name="project-calendars",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/calendars/<uuid:pk>/exceptions/",
        ProjectCalendarViewSet.as_view({"get": "exceptions", "put": "update_exceptions"}),
        name="project-calendar-exceptions",
    ),
    path(
        "workspaces/<str:slug>/projects/<uuid:project_id>/calendars/<uuid:pk>/seed/",
        CalendarPublicHolidayImportEndpoint.as_view(),
        name="project-calendar-seed",
    ),
]
