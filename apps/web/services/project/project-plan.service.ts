/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type {
  IPlanDependencyListResponse,
  IPlanDependencyPayload,
  IPlanDependencyUpdatePayload,
  IPlanDependencyWriteResult,
  IPlanPredecessorResult,
  IPlanResult,
} from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export class ProjectPlanService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string, projectId: string) {
    return `/api/workspaces/${workspaceSlug}/projects/${projectId}/plan`;
  }

  async getDependencies(workspaceSlug: string, projectId: string): Promise<IPlanDependencyListResponse> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/dependencies/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createDependency(
    workspaceSlug: string,
    projectId: string,
    data: IPlanDependencyPayload
  ): Promise<IPlanDependencyWriteResult> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/dependencies/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateDependency(
    workspaceSlug: string,
    projectId: string,
    dependencyId: string,
    data: IPlanDependencyUpdatePayload
  ): Promise<IPlanDependencyWriteResult> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/dependencies/${dependencyId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteDependency(workspaceSlug: string, projectId: string, dependencyId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/dependencies/${dependencyId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getPredecessors(workspaceSlug: string, projectId: string, issueId: string): Promise<{ expression: string }> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/predecessors/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updatePredecessors(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    expression: string
  ): Promise<IPlanPredecessorResult> {
    return this.put(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/predecessors/`, { expression })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async recalculate(workspaceSlug: string, projectId: string): Promise<IPlanResult & { tasks: number; links: number }> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/recalculate/`, {})
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
