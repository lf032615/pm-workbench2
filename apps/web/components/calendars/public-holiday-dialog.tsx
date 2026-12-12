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
import { Switch } from "@makeplane/propel/components/switch";
import { Select } from "@plane/blocks/select";
import { useTranslation } from "@plane/i18n";
import type { IPublicHolidayCountry, IPublicHolidayImportResult } from "@plane/types";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  countries: IPublicHolidayCountry[];
  onPreview: (payload: { country: string; year: number; overwrite: boolean }) => Promise<IPublicHolidayImportResult>;
  onApply: (payload: { country: string; year: number; overwrite: boolean }) => Promise<IPublicHolidayImportResult>;
};

const SUMMARY_META: { key: keyof IPublicHolidayImportResult["summary"]; labelKey: string }[] = [
  { key: "add", labelKey: "project_calendars.summary_add" },
  { key: "update", labelKey: "project_calendars.summary_update" },
  { key: "skip", labelKey: "project_calendars.summary_skip" },
  { key: "conflict", labelKey: "project_calendars.summary_conflict" },
];

export const PublicHolidayDialog = function PublicHolidayDialog(props: Props) {
  const { isOpen, onClose, countries, onPreview, onApply } = props;
  const { t } = useTranslation();
  const [country, setCountry] = useState(countries[0]?.country ?? "CN");
  const [year, setYear] = useState<number>(countries[0]?.years?.[0] ?? new Date().getFullYear());
  const [overwrite, setOverwrite] = useState(false);
  const [preview, setPreview] = useState<IPublicHolidayImportResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const activeCountry = countries.find((item) => item.country === country);
  const yearOptions = (activeCountry?.years ?? []).map((item) => ({
    id: String(item),
    label: t("project_calendars.year_label", { year: item }),
  }));
  const selectedYearOption = yearOptions.find((option) => option.id === String(year)) ?? yearOptions[0];

  useEffect(() => {
    if (!isOpen) return;
    setPreview(null);
    setErrorKey(null);
    setOverwrite(false);
    if (countries[0]) {
      setCountry(countries[0].country);
      setYear(countries[0].years?.[0] ?? new Date().getFullYear());
    }
  }, [isOpen, countries]);

  const runPreview = async () => {
    setIsLoading(true);
    setErrorKey(null);
    try {
      const result = await onPreview({ country, year, overwrite });
      setPreview(result);
    } catch {
      setPreview(null);
      setErrorKey("project_calendars.no_holiday_data");
    } finally {
      setIsLoading(false);
    }
  };

  const runApply = async () => {
    setIsLoading(true);
    setErrorKey(null);
    try {
      await onApply({ country, year, overwrite });
      onClose();
    } catch {
      setErrorKey("project_calendars.import_failed");
    } finally {
      setIsLoading(false);
    }
  };

  const summary = preview?.summary;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="lg">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>{t("project_calendars.import_public_holidays")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <p className="text-body-xs-regular text-tertiary">
                {t("project_calendars.import_public_holidays_description")}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="block text-body-xs-medium text-secondary">
                    {t("project_calendars.country_region")}
                  </span>
                  <Select<IPublicHolidayCountry>
                    getValues={() => countries}
                    value={activeCountry ?? null}
                    onChange={(id) => {
                      const nextCountry = countries.find((item) => item.country === id);
                      if (!nextCountry) return;
                      setCountry(nextCountry.country);
                      setYear(nextCountry.years[0] ?? new Date().getFullYear());
                      setPreview(null);
                    }}
                    getOptionValue={(item) => item.country}
                    getOptionLabel={(item) => item.name}
                    showSearch={false}
                    pinSelected={false}
                    placeholder={t("project_calendars.country_region")}
                  >
                    <Select.Trigger variant="select-md">
                      <Select.Value />
                    </Select.Trigger>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-body-xs-medium text-secondary">{t("project_calendars.year")}</span>
                  <Select<{ id: string; label: string }>
                    getValues={() => yearOptions}
                    value={selectedYearOption}
                    onChange={(id) => {
                      setYear(Number(id));
                      setPreview(null);
                    }}
                    getOptionValue={(item) => item.id}
                    getOptionLabel={(item) => item.label}
                    showSearch={false}
                    pinSelected={false}
                    placeholder={t("project_calendars.year")}
                  >
                    <Select.Trigger variant="select-md">
                      <Select.Value />
                    </Select.Trigger>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-subtle bg-layer-2 px-3 py-2.5">
                <div>
                  <p className="text-body-xs-medium text-primary">{t("project_calendars.overwrite_exceptions")}</p>
                  <p className="text-caption-sm-regular text-tertiary">
                    {t("project_calendars.overwrite_exceptions_hint")}
                  </p>
                </div>
                <Switch
                  size="sm"
                  checked={overwrite}
                  onCheckedChange={(checked) => {
                    setOverwrite(!!checked);
                    setPreview(null);
                  }}
                />
              </div>

              {summary && (
                <div className="space-y-2 rounded-xs border border-subtle px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-body-xs-regular">
                    {SUMMARY_META.map((item) => (
                      <span key={item.key} className="text-secondary">
                        {t(item.labelKey)}
                        <span className="ml-1 font-medium text-primary">{summary[item.key]}</span>
                      </span>
                    ))}
                  </div>
                  {preview.details.conflict.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-caption-sm-medium text-danger-primary">
                        {t("project_calendars.conflicts_title")}
                      </p>
                      <ul className="max-h-24 space-y-0.5 overflow-y-auto text-caption-sm-regular text-tertiary">
                        {preview.details.conflict.map((item) => (
                          <li key={item.date}>
                            {t("project_calendars.conflict_item", {
                              date: item.date,
                              name: item.name,
                              existing: item.existing_name,
                            })}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-caption-sm-regular text-tertiary">
                    {t("project_calendars.source_version", { version: preview.version })}
                  </p>
                </div>
              )}

              {errorKey && <p className="text-body-xs-regular text-danger-primary">{t(errorKey)}</p>}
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
            variant="secondary"
            size="md"
            stretch="auto"
            label={t("project_calendars.preview")}
            loading={isLoading && !preview}
            onClick={() => void runPreview()}
          />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("project_calendars.confirm_import")}
            disabled={!preview}
            loading={isLoading && !!preview}
            onClick={() => void runApply()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
