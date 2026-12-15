/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/** 一份计划的类型：内部 / 客户 / GPM 各是一份独立计划，行与依赖都不共用。 */
export type TProjectPlanKind = "internal" | "client" | "gpm" | "custom";

export interface IProjectPlan {
  id: string;
  name: string;
  kind: TProjectPlanKind;
  description: string;
  /** 新建工作项默认落到哪一份；每个项目只有一份。 */
  is_default: boolean;
  sort_order: number;
  issue_count: number;
  created_at: string;
  updated_at: string;
}

export interface IProjectPlanListResponse {
  plans: IProjectPlan[];
}

export type TProjectPlanWritePayload = {
  name: string;
  kind?: TProjectPlanKind;
  description?: string;
  sort_order?: number;
};
