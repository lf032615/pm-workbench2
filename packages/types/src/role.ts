/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * 单人版的责任角色：只有名字和岗位，不绑账号，也不带权限。
 * 工作项上的 `responsible_role_id` 指向它。
 */
export interface IResponsibleRole {
  id: string;
  name: string;
  position: string;
  color: string;
  is_active: boolean;
  sort_order: number;
}

export interface IResponsibleRoleListResponse {
  roles: IResponsibleRole[];
}

export type TResponsibleRoleWritePayload = {
  name: string;
  position?: string;
  color?: string;
  sort_order?: number;
  project_id?: string;
};
