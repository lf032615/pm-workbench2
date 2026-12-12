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
import { Switch } from "@makeplane/propel/components/switch";
import { useTranslation } from "@plane/i18n";
import type { TProjectCalendarWritePayload, TWorkingDay } from "@plane/types";
// local imports
import { CalendarFormRow } from "./form-row";
import { WorkingDaysEditor } from "./working-days-editor";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: TProjectCalendarWritePayload) => Promise<void> | void;
  isFirstCalendar: boolean;
};

export const CreateCalendarDialog = function CreateCalendarDialog(props: Props) {
  const { isOpen, onClose, onSubmit, isFirstCalendar } = props;
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [workingDays, setWorkingDays] = useState<TWorkingDay[]>([1, 2, 3, 4, 5]);
  const [isDefault, setIsDefault] = useState(isFirstCalendar);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName("");
    setWorkingDays([1, 2, 3, 4, 5]);
    setIsDefault(isFirstCalendar);
    setErrorKey(null);
  }, [isOpen, isFirstCalendar]);

  const handleSubmit = async () => {
    if (!name.trim()) return setErrorKey("project_calendars.calendar_name_required");
    setIsSubmitting(true);
    try {
      // The calendar works on dates only: no time of day, so nothing to send a timezone for
      await onSubmit({ name: name.trim(), working_days: workingDays, is_default: isDefault });
      onClose();
    } catch {
      setErrorKey("project_calendars.create_failed");
    } finally {
      setIsSubmitting(false);
    }
  };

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
              <DialogTitle>{t("project_calendars.create_calendar_title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <CalendarFormRow label={t("project_calendars.name")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="text"
                    placeholder={t("project_calendars.name_placeholder_calendar")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t("project_calendars.name")}
                  />
                </InputGroup>
              </CalendarFormRow>

              <CalendarFormRow label={t("project_calendars.weekly_working_days")}>
                <WorkingDaysEditor workingDays={workingDays} onChange={setWorkingDays} />
              </CalendarFormRow>

              <CalendarFormRow
                label={t("project_calendars.set_as_project_default")}
                hint={t("project_calendars.default_calendar_hint")}
              >
                <div className="flex h-9 items-center">
                  <Switch size="sm" checked={isDefault} onCheckedChange={(checked) => setIsDefault(!!checked)} />
                </div>
              </CalendarFormRow>

              {errorKey && (
                <div className="rounded-md bg-danger-subtle px-3 py-2 text-body-xs-regular text-danger-primary">
                  {t(errorKey)}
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
            label={t("project_calendars.create")}
            loading={isSubmitting}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
