/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo, useState } from "react";
import { observer } from "mobx-react";
import { Badge } from "@makeplane/propel/components/badge";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { DeleteOutline, EditOutline, PlusSquareOutline, SearchOutline } from "@makeplane/propel/icons";
import { Select } from "@plane/blocks/select";
import { useTranslation } from "@plane/i18n";
import type { IProjectCalendar, IProjectCalendarException } from "@plane/types";
// local imports
import { countRangeDays, formatDateLabel, getWeekdayLabels, isoWeekday } from "./helper";

type Props = {
  calendar: IProjectCalendar;
  onAdd: () => void;
  /** A grouped row edits as one range, from its first to its last date. */
  onEdit: (exceptions: IProjectCalendarException[]) => void;
  /** A range row deletes every date it covers. */
  onDelete: (exceptions: IProjectCalendarException[]) => void;
  readOnly?: boolean;
  pending?: boolean;
};

type TYearOption = { id: string; label: string };

type TExceptionRow = {
  key: string;
  items: IProjectCalendarException[];
  start: string;
  end: string;
};

export const CalendarExceptionsPanel = observer(function CalendarExceptionsPanel(props: Props) {
  const { calendar, onAdd, onEdit, onDelete, readOnly = false, pending = false } = props;
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [year, setYear] = useState<string>("all");

  const exceptionsSource = calendar.exceptions;
  const exceptions = useMemo(() => exceptionsSource ?? [], [exceptionsSource]);

  const years = useMemo(() => {
    const set = new Set(exceptions.map((exception) => exception.date.slice(0, 4)));
    return [...set].toSorted((a, b) => Number(b) - Number(a));
  }, [exceptions]);

  const yearOptions = useMemo<TYearOption[]>(
    () => [
      { id: "all", label: t("project_calendars.all_years") },
      ...years.map((item) => ({ id: item, label: t("project_calendars.year_label", { year: item }) })),
    ],
    [years, t]
  );
  const selectedYearOption = yearOptions.find((option) => option.id === year) ?? yearOptions[0];

  // Rows are grouped so a holiday typed as one range stays one row instead of one row per day
  const rows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = exceptions
      .filter((exception) => (year === "all" ? true : exception.date.startsWith(year)))
      .filter((exception) => !normalized || exception.name.toLowerCase().includes(normalized))
      .toSorted((a, b) => a.date.localeCompare(b.date));

    const grouped: TExceptionRow[] = [];
    filtered.forEach((exception) => {
      const last = grouped.at(-1);
      const lastItem = last?.items[0];
      const isSameKind =
        !!lastItem &&
        lastItem.name === exception.name &&
        lastItem.working === exception.working &&
        lastItem.source === exception.source;
      if (last && isSameKind && countRangeDays(last.end, exception.date) === 2) {
        last.end = exception.date;
        last.items.push(exception);
        return;
      }
      grouped.push({ key: exception.id, items: [exception], start: exception.date, end: exception.date });
    });
    return grouped;
  }, [exceptions, query, year]);

  const weekdayLabels = getWeekdayLabels(t);

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-subtle bg-layer-2">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-body-sm-medium text-primary">{t("project_calendars.exceptions")}</h3>
          <Badge size="xs" variant="neutral" label={String(exceptions.length)} />
        </div>
        <Button
          variant="ghost"
          size="sm"
          stretch="auto"
          icon={<Icon icon={PlusSquareOutline} />}
          label={t("project_calendars.add")}
          disabled={readOnly}
          onClick={onAdd}
        />
      </div>

      <div className="flex items-center gap-2 border-t border-b border-subtle px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <InputGroup size="md">
            <Input
              size="md"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("project_calendars.search_name")}
              aria-label={t("project_calendars.search_exceptions_aria")}
            />
          </InputGroup>
        </div>
        <div className="w-28 shrink-0">
          <Select<TYearOption>
            getValues={() => yearOptions}
            value={selectedYearOption}
            onChange={(id) => setYear(id)}
            getOptionValue={(option) => option.id}
            getOptionLabel={(option) => option.label}
            showSearch={false}
            pinSelected={false}
          >
            <Select.Trigger variant="select-md">
              <Select.Value />
            </Select.Trigger>
          </Select>
        </div>
      </div>

      <div className="max-h-[560px] min-h-0 flex-1 overflow-y-auto xl:max-h-none">
        {pending ? (
          <div className="space-y-2 px-4 py-3">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="h-9 animate-pulse rounded-xs bg-surface-2" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <SearchOutline className="size-5 text-tertiary" />
            <p className="text-body-xs-regular text-secondary">{t("project_calendars.no_matching_exceptions")}</p>
            <p className="text-caption-sm-regular text-tertiary">
              {t("project_calendars.no_matching_exceptions_hint")}
            </p>
            {!readOnly && (
              <Button
                variant="secondary"
                size="sm"
                stretch="auto"
                label={t("project_calendars.add_exception")}
                onClick={onAdd}
              />
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-[1] bg-layer-2">
              <tr className="border-b border-subtle text-caption-sm-medium text-tertiary">
                <th className="px-4 py-2 font-medium">{t("project_calendars.date")}</th>
                <th className="px-2 py-2 font-medium">{t("project_calendars.name_and_type")}</th>
                <th className="w-20 px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const exception = row.items[0];
                const firstDate = new Date(`${row.start}T00:00:00`);
                const dayCount = row.items.length;
                return (
                  <tr
                    key={row.key}
                    className="group border-b border-subtle last:border-b-0 hover:bg-layer-transparent-hover"
                  >
                    <td className="px-4 py-2 text-body-xs-regular whitespace-nowrap text-secondary">
                      {formatDateLabel(row.start)}
                      <span className="ml-1.5 text-tertiary">{weekdayLabels[isoWeekday(firstDate) - 1]}</span>
                      {dayCount > 1 && (
                        <div className="mt-0.5 text-caption-sm-regular text-tertiary">
                          {t("project_calendars.range_rows", {
                            range: `${formatDateLabel(row.start)} → ${formatDateLabel(row.end)}`,
                            count: dayCount,
                          })}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-body-xs-regular text-primary">{exception.name}</span>
                        <Badge
                          size="xs"
                          variant={exception.working ? "success" : "danger"}
                          label={
                            exception.working
                              ? t("project_calendars.badge_makeup")
                              : t("project_calendars.badge_holiday")
                          }
                        />
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <IconButton
                          variant="ghost"
                          size="sm"
                          aria-label={t("project_calendars.edit_exception_aria")}
                          disabled={readOnly}
                          icon={<Icon icon={EditOutline} />}
                          onClick={() => onEdit(row.items)}
                        />
                        <IconButton
                          variant="ghost"
                          size="sm"
                          aria-label={t("project_calendars.delete_exception_aria")}
                          disabled={readOnly}
                          icon={<Icon icon={DeleteOutline} />}
                          onClick={() => onDelete(row.items)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <p className="border-t border-subtle px-4 py-2 text-caption-sm-regular text-tertiary">
        {t("project_calendars.exceptions_priority_hint")}
      </p>
    </section>
  );
});
