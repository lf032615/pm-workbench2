# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.license.api.views import (
    InstanceEndpoint,
)

# Single-user local build: the God-Mode admin app is removed. Only the
# read-only instance endpoint remains so the web app can read build info.
urlpatterns = [
    path("", InstanceEndpoint.as_view(), name="instance"),
]
