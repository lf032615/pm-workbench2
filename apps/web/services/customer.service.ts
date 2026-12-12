/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type { ICustomer, ICustomerOverview, TCustomerWritePayload } from "@plane/types";
import { APIService } from "@/services/api.service";

export class CustomerService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string) {
    return `/api/workspaces/${workspaceSlug}/customers`;
  }

  async getCustomers(workspaceSlug: string): Promise<ICustomer[]> {
    return this.get(`${this.basePath(workspaceSlug)}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createCustomer(workspaceSlug: string, data: TCustomerWritePayload): Promise<ICustomer> {
    return this.post(`${this.basePath(workspaceSlug)}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async retrieveCustomer(workspaceSlug: string, customerId: string): Promise<ICustomer> {
    return this.get(`${this.basePath(workspaceSlug)}/${customerId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateCustomer(
    workspaceSlug: string,
    customerId: string,
    data: Partial<TCustomerWritePayload>
  ): Promise<ICustomer> {
    return this.patch(`${this.basePath(workspaceSlug)}/${customerId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteCustomer(workspaceSlug: string, customerId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug)}/${customerId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getCustomerOverview(workspaceSlug: string, customerId: string): Promise<ICustomerOverview> {
    return this.get(`${this.basePath(workspaceSlug)}/${customerId}/overview/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
