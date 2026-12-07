# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""
Integration endpoints (plan P2.5.1).

GET  /api/integrations/                     — available connectors (registered
                                               adapters only; no fake cards)
POST /api/integrations/<slug>/configure/     — store credentials server-side
GET  /api/integrations/<slug>/status/       — configured/operational state
POST /api/integrations/<slug>/test/          — live round-trip
POST /api/integrations/<slug>/disable/       — drop credentials

The registry starts empty: no connector ships enabled in v1. GitHub/Slack
become available only after their adapters are implemented and registered.
"""

from rest_framework import status
from rest_framework.response import Response

from plane.app.views.base import BaseAPIView

from .registry import REGISTRY, IntegrationAdapter  # noqa: F401 (re-export)


class AppIntegrationsEndpoint(BaseAPIView):
    """List connectors that are actually implemented (no dead cards)."""

    def get(self, request):
        integrations = []
        for adapter in REGISTRY.all():
            integrations.append(
                {
                    "id": adapter.slug,
                    "title": adapter.title,
                    "description": adapter.description,
                    "local_note": adapter.local_note,
                    **adapter.get_status(),
                }
            )
        return Response(integrations, status=status.HTTP_200_OK)


class IntegrationActionEndpoint(BaseAPIView):
    """configure / get_status / test / disable for a single connector."""

    def _adapter(self, slug: str) -> IntegrationAdapter:
        if not REGISTRY.is_registered(slug):
            raise LookupError(slug)
        return REGISTRY.get(slug)

    def get(self, request, slug):
        try:
            adapter = self._adapter(slug)
        except LookupError:
            return Response(
                {"error": "This integration is not available on this instance.", "code": "NOT_IMPLEMENTED"},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(adapter.get_status(), status=status.HTTP_200_OK)

    def post(self, request, slug):
        try:
            adapter = self._adapter(slug)
        except LookupError:
            return Response(
                {"error": "This integration is not available on this instance.", "code": "NOT_IMPLEMENTED"},
                status=status.HTTP_404_NOT_FOUND,
            )
        action = request.data.get("action")
        if action == "configure":
            result = adapter.configure(request.data.get("credentials", {}))
            return Response(result, status=status.HTTP_200_OK)
        if action == "test":
            return Response(adapter.test(), status=status.HTTP_200_OK)
        if action == "disable":
            adapter.disable()
            return Response(status=status.HTTP_204_NO_CONTENT)
        return Response(
            {"error": "Unknown action. Use configure / test / disable."},
            status=status.HTTP_400_BAD_REQUEST,
        )
