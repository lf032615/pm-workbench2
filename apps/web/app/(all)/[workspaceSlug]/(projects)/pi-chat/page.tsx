/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
// services
import { McpService, WORKSPACE_MCP_TOKENS_SWR_KEY } from "@/services/mcp.service";

const mcpService = new McpService();

const errorText = (error: unknown, fallback: string) =>
  typeof error === "object" && error !== null && "error" in error
    ? String((error as { error?: unknown }).error)
    : fallback;

const TOOL_KEYS = [
  "list_projects",
  "list_plans",
  "list_work_items",
  "create_work_item",
  "update_work_item",
  "set_dates",
  "create_dependency",
  "import_plan",
  "run_health_check",
];

/**
 * MCP 服务页：这里不放 AI 聊天。
 *
 * 工作台是数据源，读改计划交给用户自己的 AI 客户端（Claude Desktop、Cursor、脚本）；
 * 本页负责发令牌、给出接入方式、列出可用工具，是工作区唯一的 MCP 入口。
 */
function McpServicePage() {
  const { workspaceSlug } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const { t } = useTranslation();

  const [newName, setNewName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);

  const {
    data: tokens,
    isLoading,
    mutate,
  } = useSWR(workspaceSlugString ? [WORKSPACE_MCP_TOKENS_SWR_KEY, workspaceSlugString] : null, () =>
    mcpService.getTokens(workspaceSlugString!)
  );

  const rows = tokens ?? [];
  const endpoint = typeof window === "undefined" ? "/mcp/" : `${window.location.origin}/mcp/`;
  const configSnippet = JSON.stringify(
    {
      mcpServers: {
        "pm-workbench": {
          type: "http",
          url: endpoint,
          headers: { Authorization: `Bearer ${t("workspace_settings.settings.mcp.token_placeholder")}` },
        },
      },
    },
    null,
    2
  );

  const handleCreate = async () => {
    if (!workspaceSlugString) return;
    setIsSaving(true);
    try {
      const created = await mcpService.createToken(workspaceSlugString, {
        name: newName.trim() || t("workspace_settings.settings.mcp.default_token_name"),
      });
      setFreshToken(created.token ?? null);
      setNewName("");
      await mutate();
    } catch (error) {
      setToast({ type: "error", title: errorText(error, t("workspace_settings.settings.mcp.create_failed")) });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    if (!workspaceSlugString) return;
    try {
      await mcpService.revokeToken(workspaceSlugString, tokenId);
      await mutate();
      setToast({ type: "success", title: t("workspace_settings.settings.mcp.revoked_toast") });
    } catch (error) {
      setToast({ type: "error", title: errorText(error, t("workspace_settings.settings.mcp.revoke_failed")) });
    }
  };

  const handleCopy = async (text: string, title: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast({ type: "success", title });
    } catch {
      setToast({ type: "error", title: t("workspace_settings.settings.mcp.copy_failed") });
    }
  };

  return (
    <>
      <PageHead title={t("sidebar.pi_chat")} />
      <div className="flex h-full w-full flex-col gap-6 overflow-y-auto px-10 py-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-h4-semibold text-primary">{t("sidebar.pi_chat")}</h1>
          <p className="text-caption-md-regular text-tertiary">{t("workspace_settings.settings.mcp.description")}</p>
        </div>

        <section className="flex flex-col gap-2 rounded-lg border border-subtle bg-surface-1 p-4">
          <h2 className="text-body-sm-medium text-primary">{t("workspace_settings.settings.mcp.endpoint")}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-sm bg-layer-2 px-2 py-1 text-caption-sm-regular text-secondary">{endpoint}</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              stretch="auto"
              label={t("workspace_settings.settings.mcp.copy")}
              onClick={() => void handleCopy(endpoint, t("workspace_settings.settings.mcp.copied"))}
            />
          </div>
          <p className="text-caption-sm-regular text-tertiary">{t("workspace_settings.settings.mcp.transport_hint")}</p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-body-sm-medium text-primary">{t("workspace_settings.settings.mcp.tokens")}</h2>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-64">
              <InputGroup size="lg">
                <Input
                  size="lg"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder={t("workspace_settings.settings.mcp.token_name_placeholder")}
                  aria-label={t("workspace_settings.settings.mcp.token_name_label")}
                />
              </InputGroup>
            </div>
            <Button
              type="button"
              variant="primary"
              size="lg"
              stretch="auto"
              label={t("workspace_settings.settings.mcp.create_token")}
              loading={isSaving}
              onClick={() => void handleCreate()}
            />
          </div>

          {freshToken && (
            <div className="flex flex-col gap-2 rounded-lg border border-warning-strong bg-warning-subtle p-4">
              <div className="text-body-sm-medium text-primary">{t("workspace_settings.settings.mcp.fresh_title")}</div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-sm bg-surface-1 px-2 py-1 text-caption-sm-regular break-all text-secondary">
                  {freshToken}
                </code>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  stretch="auto"
                  label={t("workspace_settings.settings.mcp.copy_token")}
                  onClick={() => void handleCopy(freshToken, t("workspace_settings.settings.mcp.token_copied"))}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  stretch="auto"
                  label={t("workspace_settings.settings.mcp.saved")}
                  onClick={() => setFreshToken(null)}
                />
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="text-body-sm-regular text-tertiary">{t("common.loading")}</div>
          ) : rows.length === 0 ? (
            <div className="text-body-sm-regular text-tertiary">
              {t("workspace_settings.settings.mcp.empty_tokens")}
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
              {rows.map((token) => (
                <div key={token.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="text-body-sm-medium text-primary">{token.name}</span>
                  <code className="rounded-sm bg-layer-2 px-1.5 py-0.5 text-caption-sm-regular text-tertiary">
                    {token.prefix}…
                  </code>
                  <span className="text-caption-sm-regular text-tertiary">
                    {token.is_active
                      ? t("workspace_settings.settings.mcp.last_used", {
                          time: token.last_used_at
                            ? new Date(token.last_used_at).toLocaleString()
                            : t("workspace_settings.settings.mcp.never_used"),
                        })
                      : t("workspace_settings.settings.mcp.revoked")}
                  </span>
                  {token.is_active && (
                    <div className="ml-auto">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        stretch="auto"
                        label={t("workspace_settings.settings.mcp.revoke")}
                        onClick={() => void handleRevoke(token.id)}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-body-sm-medium text-primary">{t("workspace_settings.settings.mcp.config_title")}</h2>
          <pre className="overflow-x-auto rounded-lg border border-subtle bg-surface-2 p-3 text-caption-sm-regular text-secondary">
            {configSnippet}
          </pre>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-body-sm-medium text-primary">{t("workspace_settings.settings.mcp.tools_title")}</h2>
          <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
            {TOOL_KEYS.map((tool) => (
              <div key={tool} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <code className="text-caption-sm-medium text-secondary">{tool}</code>
                <span className="text-caption-sm-regular text-tertiary">
                  {t(`workspace_settings.settings.mcp.tools.${tool}`)}
                </span>
              </div>
            ))}
          </div>
          <p className="text-caption-sm-regular text-tertiary">{t("workspace_settings.settings.mcp.tools_note")}</p>
        </section>
      </div>
    </>
  );
}

export default observer(McpServicePage);
