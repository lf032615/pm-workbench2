/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type { IWorkspaceTemplate, IWorkspaceTemplateFilters, TWorkspaceTemplateWritePayload } from "@plane/types";
import { APIService } from "@/services/api.service";

export const WORKSPACE_TEMPLATES_SWR_KEY = "WORKSPACE_TEMPLATES";

export class TemplateService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string) {
    return `/api/workspaces/${workspaceSlug}/templates`;
  }

  async getTemplates(workspaceSlug: string, filters: IWorkspaceTemplateFilters = {}): Promise<IWorkspaceTemplate[]> {
    const params: Record<string, string> = {};
    if (filters.type && filters.type !== "all") params.type = filters.type;
    if (filters.search?.trim()) params.search = filters.search.trim();
    if (filters.archived) params.archived = "true";

    return this.get(`${this.basePath(workspaceSlug)}/`, { params })
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createTemplate(workspaceSlug: string, data: TWorkspaceTemplateWritePayload): Promise<IWorkspaceTemplate> {
    return this.post(`${this.basePath(workspaceSlug)}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateTemplate(
    workspaceSlug: string,
    templateId: string,
    data: Partial<TWorkspaceTemplateWritePayload>
  ): Promise<IWorkspaceTemplate> {
    return this.patch(`${this.basePath(workspaceSlug)}/${templateId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteTemplate(workspaceSlug: string, templateId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug)}/${templateId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async duplicateTemplate(workspaceSlug: string, templateId: string, name: string): Promise<IWorkspaceTemplate> {
    return this.post(`${this.basePath(workspaceSlug)}/${templateId}/duplicate/`, { name })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async archiveTemplate(workspaceSlug: string, templateId: string): Promise<IWorkspaceTemplate> {
    return this.post(`${this.basePath(workspaceSlug)}/${templateId}/archive/`, {})
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Snapshot an existing project into a reusable project template. */
  async saveTemplateFromProject(
    workspaceSlug: string,
    data: { project_id: string; name: string; description?: string }
  ): Promise<IWorkspaceTemplate> {
    return this.post(`${this.basePath(workspaceSlug)}/save-from-project/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Create a project from a project template, reporting what was applied or skipped. */
  async createProjectFromTemplate(
    workspaceSlug: string,
    templateId: string,
    data: { name: string; identifier: string; members?: string[] }
  ): Promise<{
    project: { id: string; name: string; identifier: string };
    applied: { states: number; labels: number; pages: number; members: number };
    skipped: { states: string[]; labels: string[]; pages: string[]; members: string[] };
  }> {
    return this.post(`${this.basePath(workspaceSlug)}/${templateId}/create-project/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
