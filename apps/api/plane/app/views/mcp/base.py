# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Standard library
import hashlib
import secrets

# Django imports
from django.shortcuts import get_object_or_404
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.db.models import McpAccessToken, Workspace

from ..base import BaseAPIView


def _new_token():
    # mc_ 前缀纯粹为了肉眼可辨认，长度给足 32 字节熵
    return f"mc_{secrets.token_urlsafe(32)}"


def _serialise(token):
    return {
        "id": str(token.id),
        "name": token.name,
        "prefix": token.prefix,
        "created_at": token.created_at,
        "last_used_at": token.last_used_at,
        "revoked_at": token.revoked_at,
        "is_active": token.is_active,
    }


class McpTokenEndpoint(BaseAPIView):
    """MCP 令牌列表 / 新建。

    明文只在新建时返回一次，库里只留 sha256；忘了就吊销重发。
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug):
        tokens = McpAccessToken.objects.filter(workspace__slug=slug, deleted_at__isnull=True).order_by(
            "-created_at"
        )
        return Response({"tokens": [_serialise(token) for token in tokens]}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        workspace = get_object_or_404(Workspace, slug=slug)
        name = (request.data.get("name") or "").strip() or "外部 AI 工具"
        raw = _new_token()
        token = McpAccessToken.objects.create(
            workspace=workspace,
            name=name,
            user=request.user,
            prefix=raw[:10],
            token_hash=hashlib.sha256(raw.encode("utf-8")).hexdigest(),
        )
        payload = _serialise(token)
        # 只此一次：此后接口只回前缀
        payload["token"] = raw
        return Response(payload, status=status.HTTP_201_CREATED)


class McpTokenDetailEndpoint(BaseAPIView):
    """吊销一个令牌（保留记录，便于回看谁在什么时候用过）。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def delete(self, request, slug, token_id):
        token = get_object_or_404(McpAccessToken, pk=token_id, workspace__slug=slug, deleted_at__isnull=True)
        token.revoked_at = timezone.now()
        token.save(update_fields=["revoked_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)