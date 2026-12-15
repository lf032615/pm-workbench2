# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""plane URL Configuration"""

from django.apps import apps
from django.conf import settings
from django.urls import include, path, re_path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)
from plane.mcp.server import mcp_endpoint
from plane.web.views import serve_web_app

handler404 = "plane.app.views.error_404.custom_404_view"

urlpatterns = [
    path("api/", include("plane.app.urls")),
    # 外部 AI 客户端（Claude Desktop / Cursor / 脚本）的唯一入口，用 Bearer 令牌鉴权，
    # 不走会话中间件，所以挂在 /api/ 之外。
    path("mcp/", mcp_endpoint, name="mcp"),
    path("api/instances/", include("plane.license.urls")),
    path("api/v1/", include("plane.api.urls")),
    path("auth/", include("plane.authentication.urls")),
    path("", include("plane.web.urls")),
]

if settings.ENABLE_DRF_SPECTACULAR:
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
        path(
            "api/schema/swagger-ui/",
            SpectacularSwaggerView.as_view(url_name="schema"),
            name="swagger-ui",
        ),
        path(
            "api/schema/redoc/",
            SpectacularRedocView.as_view(url_name="schema"),
            name="redoc",
        ),
    ]

if settings.DEBUG and apps.is_installed("debug_toolbar"):
    try:
        import debug_toolbar

        urlpatterns = [re_path(r"^__debug__/", include(debug_toolbar.urls))] + urlpatterns
    except ImportError:
        pass

# Single-port mode: the prebuilt web bundle (apps/web/build/client) is served
# by Django itself, so the browser only ever talks to :8000. Mounted last so
# every real route above wins; the view itself 404s on api/ auth/ static/.
if getattr(settings, "WEB_BUILD_DIR", ""):
    urlpatterns += [re_path(r"^(?P<path>.*)$", serve_web_app, name="web-app")]
