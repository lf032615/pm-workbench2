/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { APIService } from "@/services/api.service";

/**
 * Local CSV/JSON issue importer (plan P2.5.3).
 * Server endpoints (under project scope):
 *   POST /api/workspaces/{slug}/projects/{project_id}/imports/validate/  (multipart file)
 *   POST /api/workspaces/{slug}/projects/{project_id}/imports/            (run import)
 *   GET  /api/workspaces/{slug}/projects/{project_id}/imports/list/       (history)
 */
export class ImporterService extends APIService {
  constructor() {
    super();
  }

  async validateFile(workspaceSlug: string, projectId: string, file: File): Promise<any> {
    const formData = new FormData();
    formData.append("file", file);
    return this.post(
      `/api/workspaces/${workspaceSlug}/projects/${projectId}/imports/validate/`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
  }

  async runImport(workspaceSlug: string, projectId: string, service: "csv" | "json", validated: any[]): Promise<any> {
    return this.post(
      `/api/workspaces/${workspaceSlug}/projects/${projectId}/imports/`,
      { service, validated }
    );
  }

  async listImports(workspaceSlug: string, projectId: string): Promise<any[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/projects/${projectId}/imports/list/`);
  }
}
