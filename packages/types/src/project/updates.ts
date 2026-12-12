/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TProjectHealth = "on_track" | "at_risk" | "off_track" | "no_update";

export interface IProjectOverviewUserLite {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface IProjectUpdate {
  id: string;
  title: string;
  description_html: string;
  health: TProjectHealth;
  created_at: string;
  updated_at: string;
  created_by_detail: IProjectOverviewUserLite | null;
}

export interface IProjectOverviewUpdates {
  health: TProjectHealth;
  health_updated_at: string | null;
  total: number;
  items: IProjectUpdate[];
}

export interface IProjectLink {
  id: string;
  title: string;
  url: string;
  sort_order: number;
  created_at: string;
}

export type TProjectUpdateWritePayload = {
  title: string;
  description_html?: string;
  health?: TProjectHealth;
};

export type TProjectLinkWritePayload = {
  title: string;
  url: string;
  sort_order?: number;
};

export interface IProjectAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  created_at: string;
  created_by: { id: string | null; display_name: string | null };
  download_url: string;
}
