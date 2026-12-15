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
import { Input } from "@makeplane/propel/components/input";
import { useTranslation } from "@plane/i18n";
import { setToast } from "@plane/blocks/toast";
// components
import { PageHead } from "@/components/core/page-title";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
// services
import { McpService, WORKSPACE_MCP_TOKENS_SWR_KEY } from "@/services/mcp.service";
// local imports
import { McpWorkspaceSettingsHeader } from "./header";

const mcpService = new McpService();

const errorText = (error: unknown, fallback: string) =>
  typeof error === "object" && error !== null && "error" in error
    ? String((error as { error?: unknown }).error)
    : fallback;

const TOOL_ROWS = [
  ["list_projects", "列出项目"],
  ["list_plans", "列出一份项目的内部/客户/GPM 计划"],
  ["list_work_items", "列出一份计划里的行（含日期、里程碑、WBS、责任角色）"],
  ["create_work_item", "新建工作项"],
  ["update_work_item", "改名字 / 描述 / 父项"],
  ["set_dates", "改日期并按依赖重排后续行"],
  ["create_dependency", "建 FS / SS / FF / SF 前置关系"],
  ["import_plan", "导入 Excel / MSPDI"],
  ["run_health_check", "跑计划体检"],
];

/**
 * MCP 服务页：这里不放 AI 聊天。
 *
 * 工作台是数据源，读改计划交给用户自己的 AI 客户端（Claude Desktop、Cursor、脚本），
 * 本页只负责发令牌、给出接入方式、列出可用工具。
 */
function WorkspaceMcpSettingsPage() {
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

  const handleCreate = async () => {
    if (!workspaceSlugString) return;
    setIsSaving(true);
    try {
      const created = await mcpService.createToken(workspaceSlugString, {
        name: newName.trim() || "外部 AI 工具",
      });
      setFreshToken(created.token ?? null);
      setNewName("");
      await mutate();
    } catch (error) {
      setToast({ type: "error", title: errorText(error, "生成令牌失败") });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    if (!workspaceSlugString) return;
    try {
      await mcpService.revokeToken(workspaceSlugString, tokenId);
      await mutate();
      setToast({ type: "success", title: "令牌已吊销" });
    } catch (error) {
      setToast({ type: "error", title: errorText(error, "吊销失败") });
    }
  };

  const handleCopy = async (text: string, title: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast({ type: "success", title });
    } catch {
      setToast({ type: "error", title: "复制失败，请手动选中复制" });
    }
  };

  return (
    <SettingsContentWrapper header={<McpWorkspaceSettingsHeader />} hugging>
      <PageHead title={t("workspace_settings.settings.mcp.title")} />
      <div className="flex h-full flex-col gap-6">
        <SettingsHeading
          title={t("workspace_settings.settings.mcp.title")}
          description={t("workspace_settings.settings.mcp.description")}
        />

        <div className="flex flex-col gap-2 rounded-lg border border-subtle p-4">
          <div className="text-body-sm-medium text-primary">接入地址</div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-sm bg-layer-2 px-2 py-1 text-caption-sm-regular text-secondary">{endpoint}</code>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              stretch="auto"
              label="复制"
              onClick={() => void handleCopy(endpoint, "已复制接入地址")}
            />
          </div>
          <div className="text-caption-sm-regular text-tertiary">
            客户端里填 HTTP 传输 + 请求头 <code>Authorization: Bearer &lt;令牌&gt;</code>
            。服务端不主动推消息，所以不需要 SSE。
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-56">
            <label className="mb-1 block text-caption-sm-regular text-tertiary" htmlFor="mcp-token-name">
              令牌备注
            </label>
            <Input
              id="mcp-token-name"
              size="md"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="如：Claude Desktop"
            />
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            stretch="auto"
            label="生成令牌"
            disabled={isSaving}
            onClick={() => void handleCreate()}
          />
        </div>

        {freshToken && (
          <div className="flex flex-col gap-2 rounded-lg border border-warning-strong bg-warning-subtle p-4">
            <div className="text-body-sm-medium text-primary">令牌只显示这一次，请立刻复制保存</div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-sm bg-surface-1 px-2 py-1 text-caption-sm-regular break-all text-secondary">
                {freshToken}
              </code>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                stretch="auto"
                label="复制令牌"
                onClick={() => void handleCopy(freshToken, "令牌已复制")}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                stretch="auto"
                label="我已保存"
                onClick={() => setFreshToken(null)}
              />
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="text-body-sm-regular text-tertiary">{t("common.loading")}</div>
        ) : rows.length === 0 ? (
          <div className="text-body-sm-regular text-tertiary">还没有令牌。生成一个后填到你的 AI 客户端里。</div>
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
                    ? `最近使用：${token.last_used_at ? new Date(token.last_used_at).toLocaleString() : "从未"}`
                    : "已吊销"}
                </span>
                {token.is_active && (
                  <div className="ml-auto">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      stretch="auto"
                      label="吊销"
                      onClick={() => void handleRevoke(token.id)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="text-body-sm-medium text-primary">可用工具</div>
          <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
            {TOOL_ROWS.map(([name, description]) => (
              <div key={name} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <code className="text-caption-sm-medium text-secondary">{name}</code>
                <span className="text-caption-sm-regular text-tertiary">{description}</span>
              </div>
            ))}
          </div>
          <div className="text-caption-sm-regular text-tertiary">
            写操作走的是和界面同一条接口：同样的权限判断、同样的并发令牌（plan_version）、同样的排期引擎，外部 AI
            改坏了也能在「变更记录」里看到并撤销。
          </div>
        </div>
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(WorkspaceMcpSettingsPage);
