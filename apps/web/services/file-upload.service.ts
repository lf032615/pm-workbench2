/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { AxiosRequestConfig } from "axios";
import axios from "axios";
// constants
import { API_BASE_URL } from "@plane/constants";
// services
import { APIService } from "@/services/api.service";

export class FileUploadService extends APIService {
  private cancelSource: any;

  constructor() {
    super("");
  }

  /**
   * Storage hands back a path (e.g. `/api/assets/local-upload/`) that belongs to
   * the API origin, not the web origin. Uploading with an empty baseURL posts it
   * to whichever host rendered the page: same-origin deployments are fine, but a
   * split deployment (web on :3000, API on :8000) answers 405/404 and the asset
   * never lands. Resolve such paths against API_BASE_URL instead.
   */
  private resolveUploadURL(url: string): string {
    if (!url.startsWith("/")) return url;
    if (!API_BASE_URL) return url;
    return `${API_BASE_URL.replace(/\/$/, "")}${url}`;
  }

  async uploadFile(
    url: string,
    data: FormData,
    uploadProgressHandler?: AxiosRequestConfig["onUploadProgress"]
  ): Promise<void> {
    // oxlint-disable-next-line import/no-named-as-default-member -- CancelToken is accessed via the default export at runtime
    this.cancelSource = axios.CancelToken.source();
    return this.post(this.resolveUploadURL(url), data, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      cancelToken: this.cancelSource.token,
      withCredentials: false,
      onUploadProgress: uploadProgressHandler,
    })
      .then((response) => response?.data)
      .catch((error) => {
        // oxlint-disable-next-line import/no-named-as-default-member -- isCancel is accessed via the default export at runtime
        if (axios.isCancel(error)) {
          console.log(error.message);
        } else {
          throw error?.response?.data;
        }
      });
  }

  cancelUpload() {
    this.cancelSource.cancel("Upload canceled");
  }
}
