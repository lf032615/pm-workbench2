/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TLogoProps } from "../common";
import type { TProjectStatus } from "./projects";
import type { IProjectLink, IProjectOverviewUpdates } from "./updates";

export type TProjectOverviewAttentionKey = "blocked" | "overdue" | "unassigned_high" | "stale";

export interface IProjectOverviewUser {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

export interface IProjectOverviewMeta {
  id: string;
  name: string;
  identifier: string;
  status: TProjectStatus;
  description: string;
  logo_props: TLogoProps;
  cover_image_url: string | null;
  timezone: string;
  start_date: string | null;
  target_date: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  created_by_name: string | null;
  lead: IProjectOverviewUser | null;
}

export interface IProjectOverviewCounts {
  work_items: number;
  cycles: number;
  modules: number;
  views: number;
  pages: number;
  calendars: number;
  members: number;
}

export interface IProjectOverviewWeek {
  completed: number;
  created: number;
  open: number;
  overdue: number;
}

export interface IProjectOverviewIssueRow {
  id: string;
  name: string;
  identifier: string;
  priority: string;
  state_group: string | null;
  target_date: string | null;
  updated_at: string;
}

export interface IProjectOverviewAttention {
  key: TProjectOverviewAttentionKey;
  count: number;
  items: IProjectOverviewIssueRow[];
}

export interface IProjectOverviewActivity {
  id: string;
  issue_id: string | null;
  issue_name: string | null;
  identifier: string | null;
  actor_id: string | null;
  actor_name: string | null;
  actor_avatar: string | null;
  verb: string;
  field: string | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export interface IProjectOverview {
  project: IProjectOverviewMeta;
  counts: IProjectOverviewCounts;
  week: IProjectOverviewWeek;
  active_cycle: { id: string; name: string } | null;
  attention: IProjectOverviewAttention[];
  activity: IProjectOverviewActivity[];
  members: IProjectOverviewUser[];
  updates: IProjectOverviewUpdates;
  links: IProjectLink[];
}
