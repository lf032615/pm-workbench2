/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import Link from "next/link";
import { useParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { PiChatLogo } from "@plane/blocks/icons";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";

const TOOLS = [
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
 * MCP 接入页（原「AI 聊天」占位）。
 *
 * 站内不做对话：工作台是数据源，对话发生在用户自己的 AI 客户端里。
 * 这里只讲清楚三件事——地址是什么、令牌在哪发、客户端配置长什么样。
 */
function McpGuidePage() {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const slug = workspaceSlug?.toString() ?? "";
  const endpoint = typeof window === "undefined" ? "/mcp/" : `${window.location.origin}/mcp/`;

  const configSnippet = JSON.stringify(
    {
      mcpServers: {
        "pm-workbench": {
          type: "http",
          url: endpoint,
          headers: { Authorization: "Bearer <在设置 → MCP 服务里生成的令牌>" },
        },
      },
    },
    null,
    2
  );

  return (
    <>
      <PageHead title={t("sidebar.pi_chat")} />
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-6 px-5 py-10">
        <div className="flex items-center gap-3">
          <PiChatLogo className="size-8 text-tertiary" />
          <div className="flex flex-col">
            <span className="text-h5-semibold text-primary">{t("sidebar.pi_chat")}</span>
            <span className="text-body-sm-regular text-tertiary">{t("common.ai_placeholder_description")}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-sm bg-layer-2 px-2 py-1 text-caption-sm-regular text-secondary">{endpoint}</code>
          <Link href={`/${slug}/settings/mcp/`}>
            <Button type="button" variant="primary" size="md" stretch="auto" label="去生成令牌" />
          </Link>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-body-sm-medium text-primary">客户端配置（示例）</span>
          <pre className="overflow-x-auto rounded-lg border border-subtle bg-surface-2 p-3 text-caption-sm-regular text-secondary">
            {configSnippet}
          </pre>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-body-sm-medium text-primary">可用工具</span>
          <div className="flex flex-wrap gap-2">
            {TOOLS.map((tool) => (
              <code key={tool} className="rounded-sm bg-layer-2 px-2 py-1 text-caption-sm-regular text-secondary">
                {tool}
              </code>
            ))}
          </div>
        </div>

        <div className="text-caption-sm-regular text-tertiary">
          写操作和界面走同一条接口：同样的权限、同样的并发令牌、同样的排期引擎。外部 AI
          改过的计划，在这里的「变更记录」里能看到并撤销。
        </div>
      </div>
    </>
  );
}

export default observer(McpGuidePage);
