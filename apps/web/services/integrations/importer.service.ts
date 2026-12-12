/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import { APIService } from "@/services/api.service";

/** Parsed + validated upload preview, as returned by the validate endpoint. */
export type TImportValidation = {
  field_map: Record<string, string>;
  total_rows: number;
  valid_rows: number;
  errors: Array<{ row: number; errors: string[] }>;
  preview: Array<{
    title: string;
    state: string | null;
    priority: string;
    assignee: string | null;
    labels: string[];
    due_date: string | null;
    description: string;
  }>;
};

/** One import run, as returned by the workspace and project history endpoints. */
export type TImporterRun = {
  id: string;
  service: string;
  status: "queued" | "processing" | "completed" | "failed";
  created_at: string;
  imported_data?: { created?: number } | null;
  metadata?: { error?: string } | null;
  project_detail?: { id: string; name: string; identifier: string } | null;
};

/**
 * Local CSV/JSON issue importer (plan P2.5.3).
 * Server endpoints (under project scope):
 *   POST /api/workspaces/{slug}/projects/{project_id}/imports/validate/  (multipart file)
 *   POST /api/workspaces/{slug}/projects/{project_id}/imports/            (run import)
 *   GET  /api/workspaces/{slug}/projects/{project_id}/imports/list/       (history)
 */
export class ImporterService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  async validateFile(workspaceSlug: string, projectId: string, file: File): Promise<TImportValidation> {
    const formData = new FormData();
    formData.append("file", file);
    return this.post(
      `/api/workspaces/${workspaceSlug}/projects/${projectId}/imports/validate/`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    ).then((response) => response?.data);
  }

  async runImport(
    workspaceSlug: string,
    projectId: string,
    service: "csv" | "json",
    validated: TImportValidation["preview"]
  ): Promise<{ imported_data?: { created?: number } }> {
    return this.post(`/api/workspaces/${workspaceSlug}/projects/${projectId}/imports/`, {
      service,
      validated,
    }).then((response) => response?.data);
  }

  async listImports(workspaceSlug: string, projectId: string): Promise<TImporterRun[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/projects/${projectId}/imports/list/`).then(
      (response) => response?.data ?? []
    );
  }

  /** Workspace-wide history for the workspace settings > Imports page. */
  async listWorkspaceImports(workspaceSlug: string): Promise<TImporterRun[]> {
    return this.get(`/api/workspaces/${workspaceSlug}/imports/`).then((response) => response?.data ?? []);
  }
}
