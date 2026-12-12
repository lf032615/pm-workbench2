/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Icon } from "@makeplane/propel/components/icon";
import { ChevronLeftOutline, ChevronRightOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
import type { IProjectCalendar } from "@plane/types";
// local imports
import { buildMonthMatrix, getWeekdayHeaderLabels, resolveDayStatus } from "./helper";

type Props = {
  calendar: IProjectCalendar;
  year: number;
  month: number;
  onMonthChange: (year: number, month: number) => void;
  /** Called with an inclusive date range: the user picks the start, then the end. */
  onSelectRange: (startKey: string, endKey: string) => void;
  /** The user's first day of the week, `date-fns` numbering (0 = Sunday). */
  weekStartsOn?: number;
  readOnly?: boolean;
};

export const CalendarMonthGrid = observer(function CalendarMonthGrid(props: Props) {
  const { calendar, year, month, onMonthChange, onSelectRange, weekStartsOn = 1, readOnly = false } = props;
  const { t } = useTranslation();
  // First click of a range selection; the second click closes it
  const [pendingStart, setPendingStart] = useState<string | null>(null);

  const weeks = useMemo(() => {
    const matrix = buildMonthMatrix(year, month, weekStartsOn);
    return matrix.map((week) =>
      week.map((cell) => {
        const resolved = resolveDayStatus(calendar, cell.date);
        return { ...cell, ...resolved };
      })
    );
  }, [year, month, calendar, weekStartsOn]);

  const weekdayLabels = getWeekdayHeaderLabels(t, weekStartsOn);

  const shiftMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setPendingStart(null);
    onMonthChange(next.getFullYear(), next.getMonth());
  };

  const goToday = () => {
    const today = new Date();
    setPendingStart(null);
    onMonthChange(today.getFullYear(), today.getMonth());
  };

  const handleSelect = (dateKey: string) => {
    if (readOnly) return;
    if (!pendingStart) {
      setPendingStart(dateKey);
      return;
    }
    // A second click before the start restarts the selection instead of creating a reversed range
    if (dateKey < pendingStart) {
      setPendingStart(dateKey);
      return;
    }
    setPendingStart(null);
    onSelectRange(pendingStart, dateKey);
  };

  return (
    <section className="flex flex-col rounded-lg border border-subtle bg-layer-2">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h3 className="text-body-sm-medium text-primary">
          {t("project_calendars.month_title", { year, month: month + 1 })}
        </h3>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" stretch="auto" label={t("project_calendars.today")} onClick={goToday} />
          <IconButton
            variant="ghost"
            size="sm"
            aria-label={t("project_calendars.previous_month")}
            icon={<Icon icon={ChevronLeftOutline} />}
            onClick={() => shiftMonth(-1)}
          />
          <IconButton
            variant="ghost"
            size="sm"
            aria-label={t("project_calendars.next_month")}
            icon={<Icon icon={ChevronRightOutline} />}
            onClick={() => shiftMonth(1)}
          />
        </div>
      </div>

      <div className="grid grid-cols-7 border-t border-b border-subtle">
        {weekdayLabels.map((label) => (
          <div key={label} className="px-2 py-1.5 text-center text-caption-sm-medium text-tertiary">
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {weeks.flat().map((cell) => (
          <button
            key={cell.key}
            type="button"
            disabled={readOnly}
            onClick={() => handleSelect(cell.key)}
            aria-label={`${cell.key}${cell.exceptionName ? ` ${cell.exceptionName}` : ""}`}
            aria-pressed={cell.key === pendingStart}
            className={cn(
              "relative flex h-16 flex-col items-start gap-1 border-r border-b border-subtle p-2 text-left transition-colors last:border-r-0",
              cell.status === "working" || cell.status === "makeup" ? "bg-layer-transparent" : "bg-layer-1",
              !cell.inMonth && "opacity-40",
              readOnly ? "cursor-default" : "hover:bg-layer-transparent-hover",
              cell.key === pendingStart && "bg-layer-transparent-selected"
            )}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full text-body-xs-medium",
                cell.isToday ? "bg-accent-primary text-on-color" : "text-secondary"
              )}
            >
              {cell.day}
            </span>
            {cell.exceptionName && (
              <span
                className={cn(
                  "line-clamp-2 text-caption-sm-regular leading-4",
                  cell.status === "makeup" ? "text-accent-primary" : "text-tertiary"
                )}
              >
                {cell.exceptionName}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-subtle px-4 py-2.5 text-caption-sm-regular text-tertiary">
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-xs border border-subtle bg-layer-1" />
          {t("project_calendars.legend_non_working")}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-xs bg-accent-primary" />
          {t("project_calendars.today")}
        </span>
        <span className="ml-auto text-right">
          {pendingStart
            ? t("project_calendars.range_end_hint", { start: pendingStart })
            : t("project_calendars.click_date_hint")}
        </span>
      </div>
    </section>
  );
});
