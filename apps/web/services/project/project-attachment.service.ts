/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { API_BASE_URL } from "@plane/constants";
import type { IProjectAttachment } from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export class ProjectAttachmentService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string, projectId: string) {
    return `/api/workspaces/${workspaceSlug}/projects/${projectId}/attachments`;
  }

  async getAttachments(workspaceSlug: string, projectId: string): Promise<IProjectAttachment[]> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/`)
      .then((response) => response?.data ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /**
   * Uploads to our own endpoint rather than through a presigned policy: the server writes
   * the file with the local storage backend, so one request both stores and records it.
   */
  async uploadAttachment(workspaceSlug: string, projectId: string, file: File): Promise<IProjectAttachment> {
    const formData = new FormData();
    formData.append("file", file);
    // No explicit Content-Type: axios adds the multipart boundary itself.
    return this.post(`${this.basePath(workspaceSlug, projectId)}/`, formData)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async removeAttachment(workspaceSlug: string, projectId: string, attachmentId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/${attachmentId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
