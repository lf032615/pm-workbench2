# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path
from plane.web.views import robots_txt, health_check

# The app shell is served by the catch-all at the end of plane/urls.py, so no
# view may own "/" here any more.
urlpatterns = [path("robots.txt", robots_txt), path("health/", health_check)]
