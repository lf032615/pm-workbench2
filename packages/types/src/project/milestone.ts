/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TMilestoneStatus = "backlog" | "planned" | "in_progress" | "completed" | "cancelled";

export type TReleaseStatus = "unreleased" | "released";

export interface IMilestoneProgress {
  total_issues: number;
  completed_issues: number;
}

export interface IMilestone extends IMilestoneProgress {
  id: string;
  name: string;
  description: string;
  target_date: string | null;
  status: TMilestoneStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface IRelease extends IMilestoneProgress {
  id: string;
  name: string;
  description: string;
  target_date: string | null;
  status: TReleaseStatus;
  released_at: string | null;
  created_at: string;
  updated_at: string;
}

export type TMilestoneWritePayload = {
  name: string;
  description?: string;
  target_date?: string | null;
  status?: TMilestoneStatus;
  sort_order?: number;
};

export type TReleaseWritePayload = {
  name: string;
  description?: string;
  target_date?: string | null;
  status?: TReleaseStatus;
};
