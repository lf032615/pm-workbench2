/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type { IProjectOverview } from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export class ProjectOverviewService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async getOverview(workspaceSlug: string, projectId: string): Promise<IProjectOverview> {
    return this.get(`/api/workspaces/${workspaceSlug}/projects/${projectId}/overview/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
