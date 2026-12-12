/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observable, action, makeObservable, runInAction } from "mobx";
import { computedFn } from "mobx-utils";
// types
import type {
  IProjectCalendar,
  IProjectCalendarException,
  IPublicHolidayCountry,
  IPublicHolidayImportResult,
  TCalendarExceptionInput,
  TCalendarRangeSegment,
  TProjectCalendarWritePayload,
  TWorkingDay,
} from "@plane/types";
// services
import { ProjectCalendarService } from "@/services/project-calendar.service";
// store
import type { CoreRootStore } from "./root.store";

export interface IProjectCalendarStore {
  loader: boolean;
  error: string | null;
  calendarMap: Record<string, IProjectCalendar>;
  projectCalendarIds: Record<string, string[]>;
  fetchedMap: Record<string, boolean>;
  publicHolidayCountries: IPublicHolidayCountry[];
  // computed
  getCalendarIdsByProjectId: (projectId: string) => string[];
  getCalendarsByProjectId: (projectId: string) => IProjectCalendar[];
  getCalendarById: (calendarId: string) => IProjectCalendar | null;
  getDefaultCalendar: (projectId: string) => IProjectCalendar | null;
  resolveCalendar: (projectId: string, calendarId?: string | null) => IProjectCalendar | null;
  isNonWorkingDate: (projectId: string, calendarId: string | null | undefined, date: Date) => boolean;
  getCalendarRanges: (
    projectId: string,
    calendarId: string | null | undefined,
    startDate: Date,
    dayCount: number
  ) => TCalendarRangeSegment[];
  getNonWorkingDaysInRange: (
    projectId: string,
    calendarId: string | null | undefined,
    startDate: Date,
    dayCount: number
  ) => Set<number>;
  getNonWorkingRanges: (
    projectId: string,
    calendarId: string | null | undefined,
    startDate: Date,
    dayCount: number
  ) => { index: number; span: number }[];
  // actions
  fetchCalendars: (workspaceSlug: string, projectId: string) => Promise<IProjectCalendar[] | undefined>;
  createCalendar: (
    workspaceSlug: string,
    projectId: string,
    data: TProjectCalendarWritePayload
  ) => Promise<IProjectCalendar>;
  updateCalendar: (
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    data: TProjectCalendarWritePayload
  ) => Promise<IProjectCalendar>;
  deleteCalendar: (workspaceSlug: string, projectId: string, calendarId: string) => Promise<void>;
  saveExceptions: (
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    exceptions: TCalendarExceptionInput[]
  ) => Promise<IProjectCalendar>;
  fetchPublicHolidayCountries: (workspaceSlug: string, projectId: string) => Promise<IPublicHolidayCountry[]>;
  seedPublicHolidays: (
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    payload: { country: string; year: number; preview?: boolean; overwrite?: boolean }
  ) => Promise<IPublicHolidayImportResult>;
}

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const isoWeekday = (date: Date) => (date.getDay() === 0 ? 7 : date.getDay()) as TWorkingDay;

export class ProjectCalendarStore implements IProjectCalendarStore {
  loader = false;
  error: string | null = null;
  calendarMap: Record<string, IProjectCalendar> = {};
  projectCalendarIds: Record<string, string[]> = {};
  fetchedMap: Record<string, boolean> = {};
  publicHolidayCountries: IPublicHolidayCountry[] = [];
  // Projects whose calendar list is being fetched right now, so N chart rows issue one request
  private inFlight: Record<string, boolean> = {};
  // Range memo: key = calendarId|startKey|dayCount -> resolved calendar ranges (working and non-working).
  // Not observable: it is a pure cache, invalidated whenever a calendar changes.
  private rangeCache: Record<string, TCalendarRangeSegment[]> = {};
  // root store
  rootStore;
  calendarService;

  constructor(_rootStore: CoreRootStore) {
    makeObservable(this, {
      loader: observable.ref,
      error: observable.ref,
      calendarMap: observable,
      projectCalendarIds: observable,
      fetchedMap: observable,
      publicHolidayCountries: observable.ref,
      fetchCalendars: action,
      createCalendar: action,
      updateCalendar: action,
      deleteCalendar: action,
      saveExceptions: action,
      fetchPublicHolidayCountries: action,
      seedPublicHolidays: action,
    });
    this.rootStore = _rootStore;
    this.calendarService = new ProjectCalendarService();
  }

  private getSortedProjectCalendars = (projectId: string): IProjectCalendar[] => {
    const ids = this.projectCalendarIds[projectId] ?? [];
    return ids
      .map((id) => this.calendarMap[id])
      .filter((calendar): calendar is IProjectCalendar => !!calendar)
      .toSorted((a, b) => Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name));
  };

  getCalendarIdsByProjectId = computedFn((projectId: string): string[] =>
    this.getSortedProjectCalendars(projectId).map((calendar) => calendar.id)
  );

  getCalendarsByProjectId = computedFn((projectId: string): IProjectCalendar[] =>
    this.getSortedProjectCalendars(projectId)
  );

  getCalendarById = computedFn((calendarId: string): IProjectCalendar | null => this.calendarMap[calendarId] ?? null);

  getDefaultCalendar = computedFn((projectId: string): IProjectCalendar | null => {
    const calendars = this.getSortedProjectCalendars(projectId);
    return calendars.find((calendar) => calendar.is_default) ?? calendars[0] ?? null;
  });

  resolveCalendar = computedFn((projectId: string, calendarId?: string | null): IProjectCalendar | null => {
    if (calendarId) {
      const calendar = this.calendarMap[calendarId];
      if (calendar) return calendar;
    }
    return this.getDefaultCalendar(projectId);
  });

  isNonWorkingDate = computedFn((projectId: string, calendarId: string | null | undefined, date: Date): boolean => {
    const calendar = this.resolveCalendar(projectId, calendarId);
    if (!calendar) return false;
    const key = toDateKey(date);
    const exception = calendar.exceptions?.find((item) => item.date === key);
    if (exception) return !exception.working;
    const workingDays: TWorkingDay[] = calendar.working_days ?? [];
    return !workingDays.includes(isoWeekday(date));
  });

  /**
   * The full calendar state over a window, as merged runs: exceptions win over the weekly rhythm,
   * so a make-up Saturday comes back as `working: true, origin: "exception"` instead of a gap.
   */
  getCalendarRanges = computedFn(
    (
      projectId: string,
      calendarId: string | null | undefined,
      startDate: Date,
      dayCount: number
    ): TCalendarRangeSegment[] => {
      const calendar = this.resolveCalendar(projectId, calendarId);
      if (!calendar || dayCount <= 0) return [];

      const cacheKey = `${calendar.id}|${toDateKey(startDate)}|${dayCount}`;
      const cached = this.rangeCache[cacheKey];
      if (cached) return cached;

      const exceptionMap = new Map<string, IProjectCalendarException>();
      (calendar.exceptions ?? []).forEach((exception) => exceptionMap.set(exception.date, exception));

      const workingDays: TWorkingDay[] = calendar.working_days ?? [];
      const ranges: TCalendarRangeSegment[] = [];
      const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

      for (let index = 0; index < dayCount; index += 1) {
        const exception = exceptionMap.get(toDateKey(cursor));
        const working = exception ? exception.working : workingDays.includes(isoWeekday(cursor));
        const origin = exception ? "exception" : "working_days";
        const name = exception?.name;
        const previous = ranges[ranges.length - 1];

        // Merge only when the visual outcome is identical, name included
        if (
          previous &&
          previous.index + previous.span === index &&
          previous.working === working &&
          previous.origin === origin &&
          previous.name === name
        ) {
          previous.span += 1;
        } else {
          ranges.push({ index, span: 1, working, origin, name });
        }
        cursor.setDate(cursor.getDate() + 1);
      }

      this.rangeCache[cacheKey] = ranges;
      return ranges;
    }
  );

  getNonWorkingDaysInRange = computedFn(
    (projectId: string, calendarId: string | null | undefined, startDate: Date, dayCount: number): Set<number> => {
      const days = new Set<number>();
      this.getCalendarRanges(projectId, calendarId, startDate, dayCount).forEach((range) => {
        if (range.working) return;
        for (let offset = 0; offset < range.span; offset += 1) days.add(range.index + offset);
      });
      return days;
    }
  );

  /** Consecutive non-working days collapsed into ranges, so the chart draws a handful of blocks per row. */
  getNonWorkingRanges = computedFn(
    (projectId: string, calendarId: string | null | undefined, startDate: Date, dayCount: number) => {
      const ranges: { index: number; span: number }[] = [];
      this.getCalendarRanges(projectId, calendarId, startDate, dayCount).forEach((range) => {
        if (range.working) return;
        const previous = ranges[ranges.length - 1];
        if (previous && previous.index + previous.span === range.index) previous.span += range.span;
        else ranges.push({ index: range.index, span: range.span });
      });
      return ranges;
    }
  );

  private upsertCalendar = (projectId: string, calendar: IProjectCalendar) => {
    this.calendarMap[calendar.id] = calendar;
    const ids = this.projectCalendarIds[projectId] ?? [];
    if (!ids.includes(calendar.id)) this.projectCalendarIds[projectId] = [...ids, calendar.id];
    // Any default switch or exception edit invalidates cached non-working ranges
    this.rangeCache = {};
  };

  fetchCalendars = async (workspaceSlug: string, projectId: string) => {
    if (this.inFlight[projectId]) return undefined;
    this.inFlight[projectId] = true;
    try {
      this.loader = true;
      const response = await this.calendarService.getCalendars(workspaceSlug, projectId);
      runInAction(() => {
        const ids: string[] = [];
        response.forEach((calendar) => {
          this.calendarMap[calendar.id] = { ...calendar, exceptions: calendar.exceptions ?? [] };
          ids.push(calendar.id);
        });
        this.projectCalendarIds[projectId] = ids;
        this.fetchedMap[projectId] = true;
        this.rangeCache = {};
        this.loader = false;
        this.error = null;
      });
      return response;
    } catch {
      runInAction(() => {
        this.loader = false;
        this.error = "calendar_fetch_failed";
      });
      return undefined;
    } finally {
      this.inFlight[projectId] = false;
    }
  };

  createCalendar = async (workspaceSlug: string, projectId: string, data: TProjectCalendarWritePayload) => {
    const calendar = await this.calendarService.createCalendar(workspaceSlug, projectId, data);
    runInAction(() => {
      this.upsertCalendar(projectId, { ...calendar, exceptions: calendar.exceptions ?? [] });
    });
    // A new default replaces the previous one server-side: refetch to stay in sync
    if (calendar.is_default) await this.fetchCalendars(workspaceSlug, projectId);
    return calendar;
  };

  updateCalendar = async (
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    data: TProjectCalendarWritePayload
  ) => {
    const calendar = await this.calendarService.updateCalendar(workspaceSlug, projectId, calendarId, data);
    runInAction(() => {
      this.upsertCalendar(projectId, { ...calendar, exceptions: calendar.exceptions ?? [] });
    });
    if (data.is_default) await this.fetchCalendars(workspaceSlug, projectId);
    return calendar;
  };

  deleteCalendar = async (workspaceSlug: string, projectId: string, calendarId: string) => {
    await this.calendarService.deleteCalendar(workspaceSlug, projectId, calendarId);
    runInAction(() => {
      delete this.calendarMap[calendarId];
      this.projectCalendarIds[projectId] = (this.projectCalendarIds[projectId] ?? []).filter((id) => id !== calendarId);
      this.rangeCache = {};
    });
    // The server may promote a fallback default, so re-read the authoritative list
    await this.fetchCalendars(workspaceSlug, projectId);
  };

  saveExceptions = async (
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    exceptions: TCalendarExceptionInput[]
  ) => {
    const calendar = await this.calendarService.saveExceptions(workspaceSlug, projectId, calendarId, exceptions);
    runInAction(() => {
      this.upsertCalendar(projectId, { ...calendar, exceptions: calendar.exceptions ?? [] });
    });
    return calendar;
  };

  fetchPublicHolidayCountries = async (workspaceSlug: string, projectId: string) => {
    const countries = await this.calendarService.getPublicHolidayCountries(workspaceSlug, projectId);
    runInAction(() => {
      this.publicHolidayCountries = countries;
    });
    return countries;
  };

  seedPublicHolidays = async (
    workspaceSlug: string,
    projectId: string,
    calendarId: string,
    payload: { country: string; year: number; preview?: boolean; overwrite?: boolean }
  ) => {
    const result = await this.calendarService.seedPublicHolidays(workspaceSlug, projectId, calendarId, payload);
    if (!result.applied) return result;
    await this.fetchCalendars(workspaceSlug, projectId);
    return result;
  };
}
