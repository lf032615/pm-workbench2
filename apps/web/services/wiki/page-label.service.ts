/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IPageLabel } from "@plane/types";
import { API_BASE_URL } from "@plane/constants";
import { APIService } from "../api.service";

/**
 * Workspace-level page labels (Wiki). Labels live in the shared label table with
 * `project = null`, so they are shared by standalone pages and project pages.
 */
export class PageLabelService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getLabels(workspaceSlug: string): Promise<IPageLabel[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/page-labels/`)
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createLabel(
    workspaceSlug: string,
    payload: { name: string; color: string; description?: string }
  ): Promise<IPageLabel> {
    return this.post(`/api/workspaces/${workspaceSlug}/page-labels/`, payload)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateLabel(
    workspaceSlug: string,
    labelId: string,
    payload: Partial<Pick<IPageLabel, "name" | "color" | "description">>
  ): Promise<IPageLabel> {
    return this.patch(`/api/workspaces/${workspaceSlug}/page-labels/${labelId}/`, payload)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteLabel(workspaceSlug: string, labelId: string): Promise<void> {
    return this.delete(`/api/workspaces/${workspaceSlug}/page-labels/${labelId}/`)
      .then(() => undefined)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Replace the labels of one page (empty array clears them). */
  async setPageLabels(workspaceSlug: string, pageId: string, labelIds: string[]): Promise<string[]> {
    return this.post(`/api/workspaces/${workspaceSlug}/pages/${pageId}/labels/`, { label_ids: labelIds })
      .then((response) => response?.data?.label_ids ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
