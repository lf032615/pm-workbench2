# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import os
from mimetypes import guess_type

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse, JsonResponse

# Prefixes that must never fall back to index.html. The API, auth and static
# routers own these: answering with the app shell would turn an honest 404
# into a broken page (and break clients that expect JSON).
RESERVED_PREFIXES = ("api/", "auth/", "static/", "__debug__/")


def health_check(request):
    return JsonResponse({"status": "OK"})


def robots_txt(request):
    return HttpResponse("User-agent: *\nDisallow: /", content_type="text/plain")


def serve_web_app(request, path=""):
    """Serve the prebuilt web bundle with client-side routing fallback.

    apps/web is a static client build (react-router `ssr: false`), so the
    server's only job is: return the file when it exists, otherwise return
    index.html and let the client router resolve the route.
    """
    build_dir = getattr(settings, "WEB_BUILD_DIR", "")
    if not build_dir:
        raise Http404
    if request.method not in ("GET", "HEAD"):
        raise Http404
    if path.startswith(RESERVED_PREFIXES):
        raise Http404

    root = os.path.realpath(build_dir)
    index_path = os.path.join(root, "index.html")
    if not os.path.isfile(index_path):
        return HttpResponse(
            "Web bundle missing. Build it with: pnpm --filter web build",
            status=503,
            content_type="text/plain",
        )

    # path traversal guard: the resolved target must stay inside the bundle
    candidate = os.path.realpath(os.path.join(root, path)) if path else root
    if candidate != root and not candidate.startswith(root + os.sep):
        raise Http404

    if os.path.isfile(candidate):
        return _file_response(candidate, path)
    # client-side route (e.g. /personal/projects/) -> app shell
    return _file_response(index_path, "index.html")


def _file_response(full_path, path):
    content_type, _ = guess_type(full_path)
    response = FileResponse(open(full_path, "rb"), content_type=content_type or "application/octet-stream")
    # Hashed asset names are immutable; the shell and sw.js must stay fresh so
    # a rebuild is visible on the next reload.
    if path.startswith("assets/"):
        response["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        response["Cache-Control"] = "no-cache"
    return response
