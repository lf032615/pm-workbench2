# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.conf import settings
from django.db import models

# Module imports
from .workspace import WorkspaceBaseModel


class McpAccessToken(WorkspaceBaseModel):
    """外部 AI 工具访问本工作区用的令牌。

    计划数据是给人看的，但读改计划的最好入口不该是站内聊天，而应该是别的 AI
    客户端（Claude Desktop、Cursor、脚本）。这块数据只服务一个 MCP 端点：
    ``POST /mcp/`` 带 ``Authorization: Bearer <token>``。

    库里不存明文：只存 sha256 与末四位前缀（界面上显示成 ``mc_ab12…cd34``），
    明文在建令牌那一次返回给用户，之后再也拿不出来。
    """

    name = models.CharField(max_length=120, verbose_name="名字")
    # 令牌以签发人的身份行动：外部 AI 调用会命中同一套项目权限与「只能改自己创建的」判定。
    # 注意不能用 created_by——BaseModel.save() 会用 crum 的当前用户覆盖它，脚本/无中间件场景会变空。
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="mcp_tokens",
        verbose_name="签发人",
    )
    prefix = models.CharField(max_length=16, verbose_name="前缀")
    token_hash = models.CharField(max_length=64, unique=True, verbose_name="令牌哈希")
    last_used_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "mcp_access_tokens"
        ordering = ("-created_at",)
        verbose_name = "MCP Access Token"
        verbose_name_plural = "MCP Access Tokens"

    def __str__(self):
        return f"{self.name}（{self.prefix}…）"

    @property
    def is_active(self):
        return self.revoked_at is None and self.deleted_at is None