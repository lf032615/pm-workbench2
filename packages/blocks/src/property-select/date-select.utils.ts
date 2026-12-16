/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { Locale } from "date-fns";
import { zhCN, zhTW } from "date-fns/locale";

/** The default trigger label format — a short, unambiguous day. Overridden by `formatToken`. */
export const DEFAULT_DATE_FORMAT_TOKEN = "MMM dd, yyyy";

/**
 * Maps the app language (from `@plane/i18n`) to a date-fns locale so formatted labels and the
 * calendar grid (month names, weekday headers, aria labels) follow the UI language. English is the
 * date-fns default, so only non-English languages need an explicit locale.
 */
export function getDateFnsLocale(language?: string): Locale | undefined {
  const normalized = (language ?? "").toLowerCase();
  if (normalized.startsWith("zh-tw") || normalized.startsWith("zh-hk") || normalized.startsWith("zh-hant")) {
    return zhTW;
  }
  if (normalized.startsWith("zh")) return zhCN;
  return undefined;
}

/**
 * Pick the display token: callers that leave the default English-style token get a localized
 * Chinese date label, while an explicit custom token is respected as-is.
 */
export function resolveDateFormatToken(formatToken: string, language?: string): string {
  if (formatToken !== DEFAULT_DATE_FORMAT_TOKEN) return formatToken;
  const normalized = (language ?? "").toLowerCase();
  if (!normalized.startsWith("zh")) return formatToken;
  return normalized.startsWith("zh-tw") || normalized.startsWith("zh-hk") || normalized.startsWith("zh-hant")
    ? "yyyy年M月d日"
    : "yyyy年M月d日";
}

/** Chinese text for the calendar's own view-switch labels (month/year chooser, prev/next nav). */
export function getCalendarLabels(language?: string) {
  const normalized = (language ?? "").toLowerCase();
  if (!normalized.startsWith("zh")) return undefined;
  const traditional =
    normalized.startsWith("zh-tw") || normalized.startsWith("zh-hk") || normalized.startsWith("zh-hant");
  return {
    labelPrevious: () => (traditional ? "上個月" : "上个月"),
    labelNext: () => (traditional ? "下個月" : "下个月"),
    labelMonthDropdown: () => (traditional ? "選擇月份" : "选择月份"),
    labelYearDropdown: () => (traditional ? "選擇年份" : "选择年份"),
    labelPreviousYear: () => (traditional ? "上一年" : "上一年"),
    labelNextYear: () => (traditional ? "下一年" : "下一年"),
    labelPreviousYearPage: () => (traditional ? "往前 12 年" : "往前 12 年"),
    labelNextYearPage: () => (traditional ? "往後 12 年" : "往后 12 年"),
    labelMonthView: (year: string) => (traditional ? `選擇 ${year} 的月份` : `选择 ${year} 的月份`),
    labelYearView: (firstYear: string, lastYear: string) =>
      traditional ? `選擇 ${firstYear} 到 ${lastYear} 的年份` : `选择 ${firstYear} 到 ${lastYear} 的年份`,
  };
}

/**
 * Turns a `minDate` / `maxDate` pair into propel `Calendar` day matchers. Both bounds are
 * inclusive, so they become "before min" / "after max" exclusions rather than the bounds
 * themselves. Typed structurally — react-day-picker's `Matcher` reaches this package only through
 * propel, so it is not imported here.
 */
export function buildDisabledMatchers(
  minDate?: Date,
  maxDate?: Date
): ({ before: Date } | { after: Date })[] | undefined {
  if (!minDate && !maxDate) return undefined;
  const matchers: ({ before: Date } | { after: Date })[] = [];
  if (minDate) matchers.push({ before: minDate });
  if (maxDate) matchers.push({ after: maxDate });
  return matchers;
}
