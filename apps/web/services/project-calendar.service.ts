/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type {
  IProjectCalendar,
  IPublicHolidayCountry,
  IPublicHolidayImportResult,
  TCalendarExceptionInput,
  TProjectCalendarWritePayload,
} from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export class ProjectCalendarService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string, projectId: string) {
    return `/api/workspaces/${workspaceSlug}/projects/${projectId}/calendars`;
  }

  async getCalendars(workspaceSlug: string, projectId: string): Promise<IProjectCalendar[]> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createCalendar(
    workspaceSlug: string,
    projectId: string,
    data: TProjectCalendarWritePayload
  ): Promise<IProjectCalendar> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateCalendar(
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    data: TProjectCalendarWritePayload
  ): Promise<IProjectCalendar> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/${calendarId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteCalendar(workspaceSlug: string, projectId: string, calendarId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/${calendarId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async saveExceptions(
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    exceptions: TCalendarExceptionInput[]
  ): Promise<IProjectCalendar> {
    return this.put(`${this.basePath(workspaceSlug, projectId)}/${calendarId}/exceptions/`, { exceptions })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getPublicHolidayCountries(workspaceSlug: string, projectId: string): Promise<IPublicHolidayCountry[]> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/public-holidays/`)
      .then((response) => response?.data?.countries ?? [])
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async seedPublicHolidays(
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    payload: { country: string; year: number; preview?: boolean; overwrite?: boolean }
  ): Promise<IPublicHolidayImportResult> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/${calendarId}/seed/`, payload)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
