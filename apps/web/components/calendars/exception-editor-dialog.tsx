/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { Button } from "@makeplane/propel/components/button";
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { Toggle } from "@makeplane/propel/components/toggle";
import { DateSelect } from "@plane/blocks/property-select";
import { useTranslation } from "@plane/i18n";
import { getDate, renderFormattedPayloadDate } from "@plane/utils";
import type { TCalendarExceptionSource } from "@plane/types";
// components
import { useUserProfile } from "@/hooks/store/user";
// local imports
import { countRangeDays } from "./helper";
import { CalendarFormRow } from "./form-row";

export type TExceptionDraft = {
  date: string;
  /** Inclusive end of the range. Empty or equal to `date` means a single day. */
  endDate: string;
  name: string;
  working: boolean;
  source: TCalendarExceptionSource;
};

/** Guards a range selection: one action may not paint more than this many days. */
export const MAX_RANGE_DAYS = 366;

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (draft: TExceptionDraft) => Promise<void> | void;
  initial?: TExceptionDraft | null;
  /** Prefilled range start for a new exception opened from a day cell. */
  defaultDate?: string;
  /** Prefilled range end, when the user picked two dates on the month grid. */
  defaultEndDate?: string;
  /** Dates already used by other exceptions, kept one row per date. */
  takenDates: Set<string>;
};

export const ExceptionEditorDialog = function ExceptionEditorDialog(props: Props) {
  const { isOpen, onClose, onSubmit, initial, defaultDate, defaultEndDate, takenDates } = props;
  const { t } = useTranslation();
  const { data: userProfile } = useUserProfile();
  const weekStartsOn = userProfile?.start_of_the_week;
  const [date, setDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [name, setName] = useState("");
  const [working, setWorking] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [errorParams, setErrorParams] = useState<Record<string, unknown>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDate(initial?.date ?? defaultDate ?? "");
    setEndDate(initial?.endDate ?? defaultEndDate ?? "");
    setName(initial?.name ?? "");
    setWorking(initial?.working ?? false);
    setErrorKey(null);
    setErrorParams({});
  }, [isOpen, initial, defaultDate, defaultEndDate]);

  const setError = (key: string, params: Record<string, unknown> = {}) => {
    setErrorKey(key);
    setErrorParams(params);
  };

  const handleSubmit = async () => {
    if (!date) return setError("project_calendars.required_date");
    const effectiveEnd = endDate && endDate >= date ? endDate : date;
    if (endDate && endDate < date) return setError("project_calendars.invalid_date_range");
    if (!name.trim()) return setError("project_calendars.required_name");
    const dayCount = countRangeDays(date, effectiveEnd);
    if (dayCount > MAX_RANGE_DAYS) {
      return setError("project_calendars.date_range_too_long", { count: MAX_RANGE_DAYS });
    }
    // A new single-day exception may not silently replace a row that already exists
    if (!initial && takenDates.has(date) && dayCount === 1) {
      return setError("project_calendars.date_already_exists");
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        date,
        endDate: effectiveEnd,
        name: name.trim(),
        working,
        // A hand-edited row becomes the project's own exception, so a later holiday import
        // cannot silently revert the change
        source: "custom",
      });
      onClose();
    } catch {
      setError("project_calendars.save_failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const rangeDays = date ? countRangeDays(date, endDate && endDate >= date ? endDate : date) : 0;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="md">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>
                {initial ? t("project_calendars.edit_exception_title") : t("project_calendars.add_exception_title")}
              </DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <CalendarFormRow label={t("project_calendars.name")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="text"
                    placeholder={t("project_calendars.name_placeholder_exception")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t("project_calendars.name")}
                  />
                </InputGroup>
              </CalendarFormRow>

              <CalendarFormRow label={t("project_calendars.date_range")}>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <DateSelect
                      value={getDate(date) ?? null}
                      onChange={(value) => {
                        const nextKey = value ? (renderFormattedPayloadDate(value) ?? "") : "";
                        setDate(nextKey);
                        // Keep the range ordered: a start past the end drags the end along
                        if (nextKey && endDate && nextKey > endDate) setEndDate(nextKey);
                      }}
                      maxDate={getDate(endDate) ?? undefined}
                      placeholder={t("project_calendars.exception_start_date")}
                      weekStartsOn={weekStartsOn}
                      variant="select-xl"
                      testId="calendar-exception-start-date"
                    />
                  </div>
                  <span className="shrink-0 text-body-xs-regular text-tertiary">—</span>
                  <div className="min-w-0 flex-1">
                    <DateSelect
                      value={getDate(endDate) ?? null}
                      onChange={(value) => setEndDate(value ? (renderFormattedPayloadDate(value) ?? "") : "")}
                      minDate={getDate(date) ?? undefined}
                      placeholder={t("project_calendars.exception_end_date")}
                      weekStartsOn={weekStartsOn}
                      variant="select-xl"
                      testId="calendar-exception-end-date"
                    />
                  </div>
                </div>
                <div className="mt-1.5 space-y-1">
                  <p className="text-caption-sm-regular text-tertiary">
                    {t("project_calendars.exception_end_date_hint")}
                  </p>
                  {rangeDays > 1 && (
                    <p className="text-caption-sm-regular text-primary">
                      {t("project_calendars.range_summary", {
                        count: rangeDays,
                        range: `${date} → ${endDate}`,
                      })}
                    </p>
                  )}
                </div>
              </CalendarFormRow>

              <CalendarFormRow label={t("project_calendars.type")}>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { value: false, label: t("project_calendars.badge_holiday") },
                    { value: true, label: t("project_calendars.badge_makeup") },
                  ].map((option) => (
                    <Toggle
                      key={String(option.value)}
                      size="md"
                      label={option.label}
                      pressed={working === option.value}
                      onPressedChange={() => setWorking(option.value)}
                    />
                  ))}
                  <span className="text-caption-sm-regular text-tertiary">
                    {working
                      ? t("project_calendars.exception_type_makeup")
                      : t("project_calendars.exception_type_holiday")}
                  </span>
                </div>
              </CalendarFormRow>

              {errorKey && (
                <div className="rounded-md bg-danger-subtle px-3 py-2 text-body-xs-regular text-danger-primary">
                  {t(errorKey, errorParams)}
                </div>
              )}
            </div>
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button
            variant="secondary"
            size="md"
            stretch="auto"
            label={t("project_calendars.cancel")}
            onClick={onClose}
          />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("project_calendars.save")}
            loading={isSubmitting}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
