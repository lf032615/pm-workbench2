/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type {
  IProjectLink,
  IProjectUpdate,
  TProjectLinkWritePayload,
  TProjectUpdateWritePayload,
} from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export class ProjectUpdateService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string, projectId: string) {
    return `/api/workspaces/${workspaceSlug}/projects/${projectId}`;
  }

  async getUpdates(workspaceSlug: string, projectId: string): Promise<IProjectUpdate[]> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/updates/`)
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createUpdate(
    workspaceSlug: string,
    projectId: string,
    data: TProjectUpdateWritePayload
  ): Promise<IProjectUpdate> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/updates/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateUpdate(
    workspaceSlug: string,
    projectId: string,
    updateId: string,
    data: Partial<TProjectUpdateWritePayload>
  ): Promise<IProjectUpdate> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/updates/${updateId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteUpdate(workspaceSlug: string, projectId: string, updateId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/updates/${updateId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getLinks(workspaceSlug: string, projectId: string): Promise<IProjectLink[]> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/links/`)
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createLink(workspaceSlug: string, projectId: string, data: TProjectLinkWritePayload): Promise<IProjectLink> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/links/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteLink(workspaceSlug: string, projectId: string, linkId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/links/${linkId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
