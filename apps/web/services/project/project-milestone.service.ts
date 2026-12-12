/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type {
  IMilestone,
  IRelease,
  TMilestoneWritePayload,
  TReleaseWritePayload,
} from "@plane/types";
// services
import { APIService } from "@/services/api.service";

const basePath = (workspaceSlug: string, projectId: string) =>
  `/api/workspaces/${workspaceSlug}/projects/${projectId}`;

export class ProjectMilestoneService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getMilestones(workspaceSlug: string, projectId: string): Promise<IMilestone[]> {
    return this.get(`${basePath(workspaceSlug, projectId)}/milestones/`)
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createMilestone(
    workspaceSlug: string,
    projectId: string,
    data: TMilestoneWritePayload
  ): Promise<IMilestone> {
    return this.post(`${basePath(workspaceSlug, projectId)}/milestones/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateMilestone(
    workspaceSlug: string,
    projectId: string,
    milestoneId: string,
    data: Partial<TMilestoneWritePayload>
  ): Promise<IMilestone> {
    return this.patch(`${basePath(workspaceSlug, projectId)}/milestones/${milestoneId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteMilestone(workspaceSlug: string, projectId: string, milestoneId: string): Promise<void> {
    return this.delete(`${basePath(workspaceSlug, projectId)}/milestones/${milestoneId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}

export class ProjectReleaseService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getReleases(workspaceSlug: string, projectId: string): Promise<IRelease[]> {
    return this.get(`${basePath(workspaceSlug, projectId)}/releases/`)
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createRelease(workspaceSlug: string, projectId: string, data: TReleaseWritePayload): Promise<IRelease> {
    return this.post(`${basePath(workspaceSlug, projectId)}/releases/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateRelease(
    workspaceSlug: string,
    projectId: string,
    releaseId: string,
    data: Partial<TReleaseWritePayload>
  ): Promise<IRelease> {
    return this.patch(`${basePath(workspaceSlug, projectId)}/releases/${releaseId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteRelease(workspaceSlug: string, projectId: string, releaseId: string): Promise<void> {
    return this.delete(`${basePath(workspaceSlug, projectId)}/releases/${releaseId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
