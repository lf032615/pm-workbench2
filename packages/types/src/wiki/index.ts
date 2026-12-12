/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IUserLite } from "../users";

export type TPageKind = "wiki" | "project";

/** Workspace-level page label used to group and filter Wiki pages. */
export interface IPageLabel {
  id: string;
  name: string;
  color: string;
  description?: string;
  sort_order?: number;
}

export interface IPageLabelBrief {
  id: string;
  name: string;
  color: string;
}

export interface IWikiProjectSummary {
  id: string;
  name: string;
  identifier: string;
  archived_at: string | null;
  logo_props: Record<string, unknown>;
}

export interface IWikiPage {
  id: string;
  name: string;
  page_kind: TPageKind;
  parent: string | null;
  access: number;
  archived_at: string | null;
  is_locked: boolean;
  logo_props: Record<string, unknown>;
  owned_by: string;
  updated_by: string | null;
  updated_by_detail: IUserLite | null;
  projects: IWikiProjectSummary[];
  is_favorite: boolean;
  label_ids?: string[];
  label_details?: IPageLabelBrief[];
  description_html: string;
  created_at: string;
  updated_at: string;
}

export type TWikiFilter = "all" | "wiki" | "project" | "archived";

export type TWikiSortKey = "updated_at" | "created_at" | "name";

export type TWikiSortOrder = "asc" | "desc";

export type TWikiSort = `${"" | "-"}${TWikiSortKey}`;

export interface IWikiPageFilters {
  kind: TWikiFilter;
  search?: string;
  projectId?: string;
  favoritesOnly?: boolean;
  sort?: TWikiSort;
  labelId?: string;
}

