/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import { APIService } from "@/services/api.service";

export type IMcpToken = {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  is_active: boolean;
  /** 只在刚建出来那一次返回 */
  token?: string;
};

export type TMcpTokenListResponse = { tokens: IMcpToken[] };

export const WORKSPACE_MCP_TOKENS_SWR_KEY = "WORKSPACE_MCP_TOKENS";

/**
 * MCP 令牌：给外部 AI 客户端（Claude Desktop / Cursor / 脚本）用的访问凭据。
 * 一个令牌只对应一个工作区，明文只在新建时返回一次。
 */
export class McpService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getTokens(workspaceSlug: string): Promise<IMcpToken[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/mcp-tokens/`)
      .then((response) => (response?.data?.tokens ?? []) as IMcpToken[])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createToken(workspaceSlug: string, data: { name: string }): Promise<IMcpToken> {
    return this.post(`/api/workspaces/${workspaceSlug}/mcp-tokens/`, data)
      .then((response) => response?.data as IMcpToken)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async revokeToken(workspaceSlug: string, tokenId: string): Promise<void> {
    return this.delete(`/api/workspaces/${workspaceSlug}/mcp-tokens/${tokenId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
