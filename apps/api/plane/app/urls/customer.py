# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.app.views import CustomerOverviewEndpoint, CustomerViewSet

urlpatterns = [
    path(
        "workspaces/<str:slug>/customers/",
        CustomerViewSet.as_view({"get": "list", "post": "create"}),
        name="customers",
    ),
    path(
        "workspaces/<str:slug>/customers/<uuid:pk>/overview/",
        CustomerOverviewEndpoint.as_view(),
        name="customer-overview",
    ),
    path(
        "workspaces/<str:slug>/customers/<uuid:pk>/",
        CustomerViewSet.as_view(
            {
                "get": "retrieve",
                "patch": "partial_update",
                "put": "partial_update",
                "delete": "destroy",
            }
        ),
        name="customers",
    ),
]
