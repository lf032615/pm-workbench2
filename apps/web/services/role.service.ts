/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type { IResponsibleRole, TResponsibleRoleWritePayload } from "@plane/types";
import { APIService } from "@/services/api.service";

export const WORKSPACE_ROLES_SWR_KEY = "WORKSPACE_ROLES";

/**
 * 责任角色：工作区一级的一张平坦列表。
 * 单人版不需要邀请、权限矩阵、成员分组，只需要「这行归哪类人干」。
 */
export class RoleService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getRoles(workspaceSlug: string, projectId?: string): Promise<IResponsibleRole[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/roles/`, {
      params: projectId ? { project_id: projectId } : undefined,
    })
      .then((response) => response?.data?.roles ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createRole(workspaceSlug: string, data: TResponsibleRoleWritePayload): Promise<IResponsibleRole> {
    return this.post(`/api/workspaces/${workspaceSlug}/roles/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** 从工作区成员库挑选已有成员加入项目。 */
  async addRolesToProject(workspaceSlug: string, projectId: string, roleIds: string[]): Promise<IResponsibleRole[]> {
    return this.post(`/api/workspaces/${workspaceSlug}/roles/`, {
      project_id: projectId,
      role_ids: roleIds,
    })
      .then((response) => response?.data?.roles ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateRole(
    workspaceSlug: string,
    roleId: string,
    data: Partial<TResponsibleRoleWritePayload> & { is_active?: boolean }
  ): Promise<IResponsibleRole> {
    return this.patch(`/api/workspaces/${workspaceSlug}/roles/${roleId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteRole(workspaceSlug: string, roleId: string, projectId?: string): Promise<void> {
    return this.delete(
      `/api/workspaces/${workspaceSlug}/roles/${roleId}/`,
      {},
      projectId ? { params: { project_id: projectId } } : undefined
    )
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async setIssueRole(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    roleId: string | null
  ): Promise<{ responsible_role: IResponsibleRole | null }> {
    return this.post(`/api/workspaces/${workspaceSlug}/projects/${projectId}/issues/${issueId}/responsible-role/`, {
      role_id: roleId,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
