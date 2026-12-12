/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TCustomerStage = "prospect" | "active" | "paused" | "closed";

export interface ICustomer {
  id: string;
  name: string;
  description: string;
  stage: TCustomerStage;
  website: string;
  email: string;
  logo_props: Record<string, unknown>;
  projects_count: number;
  pages_count: number;
  created_at: string;
  updated_at: string;
}

export type TCustomerWritePayload = {
  name: string;
  description?: string;
  stage?: TCustomerStage;
  website?: string;
  email?: string;
};

export interface ICustomerOverviewProject {
  id: string;
  name: string;
  identifier: string;
  logo_props: Record<string, unknown>;
  total_work_items: number;
  completed_work_items: number;
  updated_at: string;
  archived_at: string | null;
}

export interface ICustomerOverviewPage {
  id: string;
  name: string;
  /** ``project`` pages are inherited from at most one project, ``wiki`` pages belong to no project. */
  type: "project" | "wiki";
  project_id: string | null;
  project_name: string | null;
  updated_at: string;
  archived_at: string | null;
}

export interface ICustomerOverviewRollup {
  total: number;
  completed: number;
  open: number;
  overdue: number;
}

export interface ICustomerOverviewWorkItemState {
  group: string;
  name: string;
  color: string;
}

/** A read-only work item row aggregated across every project that belongs to the customer. */
export interface ICustomerOverviewWorkItem {
  id: string;
  name: string;
  sequence_id: number;
  project_id: string;
  project_identifier: string;
  project_name: string;
  priority: string;
  target_date: string | null;
  state: ICustomerOverviewWorkItemState | null;
  is_closed: boolean;
}

export interface ICustomerOverview {
  customer: ICustomer;
  projects: ICustomerOverviewProject[];
  pages: ICustomerOverviewPage[];
  work_items: ICustomerOverviewWorkItem[];
  rollup: ICustomerOverviewRollup;
}
