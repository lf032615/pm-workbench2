/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import { Toggle } from "@makeplane/propel/components/toggle";
import { useTranslation } from "@plane/i18n";
import type { TWorkingDay } from "@plane/types";
// local imports
import { formatWorkingDays, getWeekdayShortLabels } from "./helper";

type Props = {
  workingDays: TWorkingDay[];
  onChange: (workingDays: TWorkingDay[]) => void;
  disabled?: boolean;
};

const PRESET_DAYS: { key: string; days: TWorkingDay[] }[] = [
  { key: "project_calendars.preset_5_days", days: [1, 2, 3, 4, 5] },
  { key: "project_calendars.preset_6_days", days: [1, 2, 3, 4, 5, 6] },
  { key: "project_calendars.preset_7_days", days: [1, 2, 3, 4, 5, 6, 7] },
];

export const WorkingDaysEditor = observer(function WorkingDaysEditor({ workingDays, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const shortLabels = getWeekdayShortLabels(t);

  const toggle = (day: TWorkingDay) => {
    const next = workingDays.includes(day) ? workingDays.filter((item) => item !== day) : [...workingDays, day];
    // A calendar without any working day makes every plan date a holiday, so the last one is sticky
    if (next.length === 0) return;
    onChange(next.toSorted((a, b) => a - b));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1.5">
          {shortLabels.map((label, index) => {
            const day = (index + 1) as TWorkingDay;
            const active = workingDays.includes(day);
            return (
              <Toggle
                key={day}
                size="md"
                label={label}
                pressed={active}
                disabled={disabled}
                onPressedChange={() => toggle(day)}
                aria-label={t("project_calendars.weekday_toggle_aria", {
                  day: t(`project_calendars.weekday_full.${day}`),
                })}
              />
            );
          })}
        </div>
        <span className="text-body-xs-regular text-tertiary">{formatWorkingDays(workingDays, t)}</span>
      </div>
      {!disabled && (
        <div className="flex items-center gap-1">
          {PRESET_DAYS.map((preset) => (
            <Button
              key={preset.key}
              variant="ghost"
              size="xs"
              stretch="auto"
              label={t(preset.key)}
              onClick={() => onChange(preset.days)}
            />
          ))}
        </div>
      )}
    </div>
  );
});
