/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// types
import type { WeekMonthDataType, ChartDataType, TGanttViews } from "@plane/types";
import { EStartOfTheWeek } from "@plane/types";
// i18n
import { i18nInstance } from "@plane/i18n";

// 时间轴的月份 / 星期 / 季度文案不写死英文，一律按当前界面语言用 Intl 生成，
// 这样切到中文后表头显示「2026年12月」「周一」「第一季度」，而不是「December 2026」「Sun」「Jan - Mar」。

type TWeekLabel = { short: string; long: string; narrow: string };
type TMonthLabel = { short: string; long: string };
type TLabelSet = {
  weeks: TWeekLabel[];
  months: TMonthLabel[];
  quarters: TQuarterLabel[];
};
type TQuarterLabel = { short: string; long: string };

const currentLanguage = () => {
  const language = (i18nInstance as { language?: string } | undefined)?.language;
  return language && language.length > 0 ? language : "en";
};

const isChinese = (language: string) => language.toLowerCase().startsWith("zh");

const CHINESE_NUMERALS = ["一", "二", "三", "四"];

const buildLabels = (): TLabelSet => {
  const language = currentLanguage();
  // 2024-01-07 是周日，往后七天正好覆盖周日到周六
  const weekdays = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, 7 + index));
  const monthsOfYear = Array.from({ length: 12 }, (_, index) => new Date(2024, index, 1));

  const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, options).format(date);

  return {
    weeks: weekdays.map((date) => ({
      // 中文的 weekday short 是「周日」，塞进 20px 的月视图格里太挤，用窄体「日」
      short: isChinese(language) ? format(date, { weekday: "narrow" }) : format(date, { weekday: "short" }),
      long: format(date, { weekday: "long" }),
      narrow: format(date, { weekday: "narrow" }),
    })),
    months: monthsOfYear.map((date) => ({
      short: format(date, { month: "short" }),
      long: format(date, { month: "long" }),
    })),
    quarters: Array.from({ length: 4 }, (_, index) => {
      const first = monthsOfYear[index * 3];
      const last = monthsOfYear[index * 3 + 2];
      return {
        short: `Q${index + 1}`,
        long: isChinese(language)
          ? `第${CHINESE_NUMERALS[index]}季度`
          : `${format(first, { month: "short" })} - ${format(last, { month: "short" })}`,
      };
    }),
  };
};

let cachedLanguage = "";
let cachedLabels: TLabelSet = buildLabels();

const labels = (): TLabelSet => {
  const language = currentLanguage();
  if (language !== cachedLanguage) {
    cachedLanguage = language;
    cachedLabels = buildLabels();
  }
  return cachedLabels;
};

/** 月份标题，中文形如「2026年12月」，英文形如「December 2026」 */
export const formatMonthTitle = (month: number, year: number) =>
  new Intl.DateTimeFormat(currentLanguage(), { year: "numeric", month: "long" }).format(new Date(year, month, 1));

const weekEntry = (key: number) => ({
  key,
  get shortTitle() {
    return labels().weeks[key].short;
  },
  get title() {
    return labels().weeks[key].long;
  },
  get abbreviation() {
    return labels().weeks[key].narrow;
  },
});

const monthEntry = (key: number) => ({
  key,
  get shortTitle() {
    return labels().months[key].short;
  },
  get title() {
    return labels().months[key].long;
  },
  get abbreviation() {
    return labels().months[key].short;
  },
});

const quarterEntry = (key: number) => ({
  key,
  get shortTitle() {
    return labels().quarters[key].short;
  },
  get title() {
    return labels().quarters[key].long;
  },
  get abbreviation() {
    return labels().quarters[key].short;
  },
});

export const weeks: WeekMonthDataType[] = Array.from({ length: 7 }, (_, index) => weekEntry(index));

export const months: WeekMonthDataType[] = Array.from({ length: 12 }, (_, index) => monthEntry(index));

export const quarters: WeekMonthDataType[] = Array.from({ length: 4 }, (_, index) => quarterEntry(index));

export const generateWeeks = (startOfWeek: EStartOfTheWeek = EStartOfTheWeek.SUNDAY): WeekMonthDataType[] => [
  ...weeks.slice(startOfWeek),
  ...weeks.slice(0, startOfWeek),
];

export const charCapitalize = (word: string) => `${word.charAt(0).toUpperCase()}${word.substring(1)}`;

export const bindZero = (value: number) => (value > 9 ? `${value}` : `0${value}`);

export const timePreview = (date: Date) =>
  new Intl.DateTimeFormat(currentLanguage(), { hour: "2-digit", minute: "2-digit" }).format(date);

export const datePreview = (date: Date, includeTime: boolean = false) => {
  const formatted = new Intl.DateTimeFormat(currentLanguage(), {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);

  return includeTime ? `${formatted} ${timePreview(date)}` : formatted;
};

// context data
export const VIEWS_LIST: ChartDataType[] = [
  {
    key: "week",
    i18n_title: "common.week",
    data: {
      startDate: new Date(),
      currentDate: new Date(),
      endDate: new Date(),
      approxFilterRange: 4, // it will preview week dates with weekends highlighted with 1 week limitations ex: title (Wed 1, Thu 2, Fri 3)
      dayWidth: 60,
    },
  },
  {
    key: "month",
    i18n_title: "common.month",
    data: {
      startDate: new Date(),
      currentDate: new Date(),
      endDate: new Date(),
      approxFilterRange: 6, // it will preview monthly all dates with weekends highlighted with no limitations ex: title (1, 2, 3)
      dayWidth: 20,
    },
  },
  {
    key: "quarter",
    i18n_title: "common.quarter",
    data: {
      startDate: new Date(),
      currentDate: new Date(),
      endDate: new Date(),
      approxFilterRange: 24, // it will preview week starting dates all months data and there is 3 months limitation for preview ex: title (2, 9, 16, 23, 30)
      dayWidth: 5,
    },
  },
];

export const currentViewDataWithView = (view: TGanttViews = "month") =>
  VIEWS_LIST.find((_viewData) => _viewData.key === view);