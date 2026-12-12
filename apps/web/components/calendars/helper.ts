/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IProjectCalendar, TWorkingDay } from "@plane/types";

/** Shape of the i18n translator, so the helpers below stay independent of the React hook. */
export type TCalendarTranslator = (key: string, params?: Record<string, unknown>) => string;

const ISO_WEEKDAYS: TWorkingDay[] = [1, 2, 3, 4, 5, 6, 7];

/** "Monday" ... "Sunday" in the current locale. */
export const getWeekdayLabels = (t: TCalendarTranslator): string[] =>
  ISO_WEEKDAYS.map((day) => t(`project_calendars.weekday_full.${day}`));

/**
 * Weekday names in the user's own week order, so the month grid header matches the picker.
 * `weekStartsOn` follows `date-fns`: 0 = Sunday ... 6 = Saturday.
 */
export const getWeekdayHeaderLabels = (t: TCalendarTranslator, weekStartsOn: number = 1): string[] =>
  Array.from({ length: 7 }, (_, index) => {
    const day = (((weekStartsOn + index - 1 + 7) % 7) + 1) as TWorkingDay;
    return t(`project_calendars.weekday_full.${day}`);
  });

/** Single-letter weekday labels for the compact day toggles. */
export const getWeekdayShortLabels = (t: TCalendarTranslator): string[] =>
  ISO_WEEKDAYS.map((day) => t(`project_calendars.weekday_short.${day}`));

export const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** ISO weekday: 1 = Monday ... 7 = Sunday */
export const isoWeekday = (date: Date): TWorkingDay => (date.getDay() === 0 ? 7 : date.getDay()) as TWorkingDay;

export type TCalendarDayStatus = "working" | "off" | "holiday" | "makeup";

export type TMonthCell = {
  key: string;
  date: Date;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  status: TCalendarDayStatus;
  exceptionName?: string;
};

/** Returns the 6x7 grid covering the given month, starting on the user's first day of the week. */
export const buildMonthMatrix = (year: number, month: number, weekStartsOn: number = 1): TMonthCell[][] => {
  const firstOfMonth = new Date(year, month, 1);
  const offset = (firstOfMonth.getDay() - weekStartsOn + 7) % 7;
  const gridStart = new Date(year, month, 1 - offset);
  const todayKey = toDateKey(new Date());

  const weeks: TMonthCell[][] = [];
  for (let week = 0; week < 6; week += 1) {
    const days: TMonthCell[] = [];
    for (let day = 0; day < 7; day += 1) {
      const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + week * 7 + day);
      const key = toDateKey(cursor);
      days.push({
        key,
        date: cursor,
        day: cursor.getDate(),
        inMonth: cursor.getMonth() === month,
        isToday: key === todayKey,
        status: "working",
      });
    }
    weeks.push(days);
  }
  return weeks;
};

/** Resolves the visual status of one date against a calendar (exception wins over weekly rhythm). */
export const resolveDayStatus = (calendar: IProjectCalendar, date: Date) => {
  const key = toDateKey(date);
  const exception = calendar.exceptions?.find((item) => item.date === key);
  if (exception) {
    return {
      status: (exception.working ? "makeup" : "holiday") as TCalendarDayStatus,
      exceptionName: exception.name,
    };
  }
  const workingDays = calendar.working_days ?? [];
  return {
    status: (workingDays.includes(isoWeekday(date)) ? "working" : "off") as TCalendarDayStatus,
    exceptionName: undefined,
  };
};

export const formatWorkingDays = (workingDays: TWorkingDay[], t: TCalendarTranslator) => {
  const set = new Set(workingDays);
  const weekdays = [1, 2, 3, 4, 5].every((day) => set.has(day as TWorkingDay));
  if (weekdays && set.size === 5) return t("project_calendars.weekdays_mon_to_fri");
  if (weekdays && set.size === 6 && set.has(6)) return t("project_calendars.weekdays_mon_to_sat");
  const shortLabels = getWeekdayShortLabels(t);
  return [...workingDays]
    .toSorted((a, b) => a - b)
    .map((day) => shortLabels[day - 1])
    .join(t("project_calendars.weekday_separator"));
};

export const formatDateLabel = (dateKey: string) => {
  const [year, month, day] = dateKey.split("-");
  return `${year}/${month}/${day}`;
};

/** Every date key from `startKey` to `endKey` inclusive; empty when the input is invalid or reversed. */
export const enumerateDateKeys = (startKey: string, endKey: string): string[] => {
  const start = new Date(`${startKey}T00:00:00`);
  const end = new Date(`${endKey}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [];
  const dayCount = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  // A hard cap keeps a malformed input from producing an unbounded list
  return Array.from({ length: Math.min(dayCount, 5000) }, (_, index) =>
    toDateKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
  );
};

export const countRangeDays = (startKey: string, endKey: string) => enumerateDateKeys(startKey, endKey).length;
