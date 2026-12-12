/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/** ISO weekday number: 1 = Monday ... 7 = Sunday */
export type TWorkingDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type TCalendarExceptionSource = "custom" | "public_holiday";

/** Where a day's state came from: the weekly rhythm or an explicit exception. */
export type TCalendarDayOrigin = "working_days" | "exception";

/**
 * A run of consecutive days that share the same working state, collapsed so the
 * chart and the month grid draw one block instead of one shape per day.
 */
export type TCalendarRangeSegment = {
  /** Day index relative to the range start */
  index: number;
  /** Number of consecutive days covered */
  span: number;
  /** false = non-working (grey), true = working (no shading) */
  working: boolean;
  origin: TCalendarDayOrigin;
  /** Exception name, when the range came from an exception */
  name?: string;
};

export interface IProjectCalendarException {
  id: string;
  date: string;
  /** false = holiday (non-working), true = make-up workday */
  working: boolean;
  name: string;
  source: TCalendarExceptionSource;
}

export interface IProjectCalendar {
  id: string;
  name: string;
  timezone: string;
  working_days: TWorkingDay[];
  is_default: boolean;
  exceptions: IProjectCalendarException[];
  created_at: string;
  updated_at: string;
}

/** The calendar is date-only, so a write never carries a timezone. */
export type TProjectCalendarWritePayload = Partial<Pick<IProjectCalendar, "name" | "working_days" | "is_default">>;

export type TCalendarExceptionInput = Pick<IProjectCalendarException, "date" | "working" | "name" | "source">;

export interface IPublicHolidayCountry {
  country: string;
  name: string;
  years: number[];
}

export interface IPublicHolidayImportItem {
  date: string;
  name: string;
  working: boolean;
  existing_name?: string;
  existing_working?: boolean;
}

export interface IPublicHolidayImportResult {
  country: string;
  year: number;
  version: string;
  source: string;
  applied: boolean;
  summary: {
    add: number;
    update: number;
    skip: number;
    conflict: number;
  };
  details: {
    add: IPublicHolidayImportItem[];
    update: IPublicHolidayImportItem[];
    skip: IPublicHolidayImportItem[];
    conflict: IPublicHolidayImportItem[];
  };
}
