/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IWikiPage, IWikiPageFilters } from "@plane/types";
import { API_BASE_URL } from "@plane/constants";
import { APIService } from "./api.service";

/**
 * SWR key prefix of the aggregated wiki list. The list is revalidated from the
 * page operations hook (archive / restore change what the list should contain).
 */
export const WIKI_PAGES_SWR_KEY = "WIKI_PAGES";

/**
 * Aggregated wiki listing plus creation.
 *
 * Reading and updating a single page is *not* here: a standalone page is served
 * by the workspace page resource (`WorkspacePageService`) and a project page by
 * the project page resource, so the editor can talk to one resource regardless
 * of where the page came from.
 */
export class WikiService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getWikiPages(workspaceSlug: string, filters: IWikiPageFilters): Promise<IWikiPage[]> {
    const params: Record<string, string> = {};
    if (filters.kind === "archived") {
      params.archived = "true";
    } else if (filters.kind !== "all") {
      params.kind = filters.kind;
    }
    if (filters.search?.trim()) params.search = filters.search.trim();
    if (filters.projectId) params.project_id = filters.projectId;
    if (filters.favoritesOnly) params.favorites = "true";
    if (filters.sort) params.sort = filters.sort;
    if (filters.labelId) params.label_id = filters.labelId;

    return this.get(`/api/workspaces/${workspaceSlug}/wiki/pages/`, { params })
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createWikiPage(
    workspaceSlug: string,
    payload: { name: string; access: number; description_html?: string }
  ): Promise<IWikiPage> {
    return this.post(`/api/workspaces/${workspaceSlug}/wiki/pages/`, { ...payload, page_kind: "wiki" })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
