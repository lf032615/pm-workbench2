/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import { renderFormattedDate } from "@plane/utils";
// services
import {
  ImporterService,
  type TImporterRun,
  type TImportValidation,
} from "@/services/integrations/importer.service";

const importerService = new ImporterService();

export type { TImporterRun, TImportValidation };

type TImportIssuesPanelProps = {
  workspaceSlug: string;
  projectId: string | null;
  onImported?: () => void;
};

/**
 * Local CSV/JSON import: pick a file, validate it server-side, then write.
 * Lives in both the workspace Imports page and the project Imports page so the
 * flow (and its wording) only exists once.
 */
export const ImportIssuesPanel = observer(function ImportIssuesPanel(props: TImportIssuesPanelProps) {
  const { workspaceSlug, projectId, onImported } = props;
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<TImportValidation | null>(null);
  const [validating, setValidating] = useState(false);
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setFile(null);
    setValidation(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onValidate = async () => {
    if (!projectId || !file) return;
    setValidating(true);
    try {
      const result = await importerService.validateFile(workspaceSlug, projectId, file);
      setValidation(result);
    } catch (error: any) {
      setToast({
        type: "error",
        title: t("workspace_settings.settings.imports.toasts.failed"),
        message: error?.response?.data?.error ?? error?.message,
      });
    } finally {
      setValidating(false);
    }
  };

  const onImport = async () => {
    if (!projectId || !validation || !file) return;
    setImporting(true);
    try {
      const service = file.name.toLowerCase().endsWith(".json") ? "json" : "csv";
      const result = await importerService.runImport(workspaceSlug, projectId, service, validation.preview);
      const created = result?.imported_data?.created ?? 0;
      setToast({
        type: "success",
        title: t("workspace_settings.settings.imports.toasts.completed"),
        message: t("workspace_settings.settings.imports.history.created", { count: created }),
      });
      reset();
      onImported?.();
    } catch (error: any) {
      setToast({
        type: "error",
        title: t("workspace_settings.settings.imports.toasts.failed"),
        message: error?.response?.data?.error ?? error?.message,
      });
    } finally {
      setImporting(false);
    }
  };

  const disabled = !projectId;

  return (
    <section className="rounded-lg border border-subtle bg-surface-2 p-4">
      <h3 className="text-body-sm-medium text-primary">{t("workspace_settings.settings.imports.form.title")}</h3>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json"
          className="hidden"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setValidation(null);
          }}
        />
        <Button
          variant="secondary"
          size="md"
          stretch="auto"
          disabled={disabled}
          label={t("workspace_settings.settings.imports.form.choose_file")}
          onClick={() => fileInputRef.current?.click()}
        />
        <span className="text-caption-md-regular text-secondary">
          {file ? `${file.name} · ${(file.size / 1024).toFixed(1)} KB` : t("workspace_settings.settings.imports.form.no_file")}
        </span>
        <Button
          variant="primary"
          size="md"
          stretch="auto"
          disabled={disabled || !file || validating}
          loading={validating}
          label={
            validating
              ? t("workspace_settings.settings.imports.form.validating")
              : t("workspace_settings.settings.imports.form.validate")
          }
          onClick={() => void onValidate()}
        />
      </div>

      {disabled && (
        <p className="mt-2 text-caption-md-regular text-tertiary">
          {t("workspace_settings.settings.imports.form.locked_hint")}
        </p>
      )}

      {validation && (
        <div className="mt-4 rounded-md border border-subtle bg-surface-1 p-3">
          <p className="text-body-sm-medium text-primary">
            {t("workspace_settings.settings.imports.form.valid_rows", {
              valid: validation.valid_rows,
              total: validation.total_rows,
            })}
          </p>
          {validation.errors.length > 0 && (
            <div className="mt-2">
              <p className="text-caption-md-medium text-danger-primary">
                {t("workspace_settings.settings.imports.form.errors_title")}
              </p>
              <ul className="mt-1 space-y-1">
                {validation.errors.slice(0, 10).map((row) => (
                  <li key={row.row} className="text-caption-sm-regular text-secondary">
                    #{row.row}: {row.errors.join("; ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {validation.valid_rows > 0 && (
            <div className="mt-3">
              <p className="text-caption-md-medium text-secondary">
                {t("workspace_settings.settings.imports.form.preview")}
              </p>
              <ul className="mt-1 space-y-1">
                {validation.preview.map((row, index) => (
                  <li key={index} className="text-caption-sm-regular text-tertiary">
                    {row.title} · {row.priority}
                    {row.due_date ? ` · ${renderFormattedDate(row.due_date)}` : ""}
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  disabled={importing}
                  loading={importing}
                  label={
                    importing
                      ? t("workspace_settings.settings.imports.form.importing")
                      : t("workspace_settings.settings.imports.form.import")
                  }
                  onClick={() => void onImport()}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
});

type TImportHistoryProps = {
  items: TImporterRun[] | undefined;
  showProject?: boolean;
};

export const ImportHistory = observer(function ImportHistory(props: TImportHistoryProps) {
  const { items, showProject = false } = props;
  const { t } = useTranslation();

  const statusClass = (status: TImporterRun["status"]) => {
    if (status === "completed") return "text-success-primary";
    if (status === "failed") return "text-danger-primary";
    return "text-tertiary";
  };

  return (
    <section>
      <h3 className="text-body-sm-medium text-primary">{t("workspace_settings.settings.imports.history.title")}</h3>
      {!items || items.length === 0 ? (
        <p className="mt-2 text-caption-md-regular text-tertiary">
          {t("workspace_settings.settings.imports.history.empty")}
        </p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-3 border-b border-subtle py-2 last:border-b-0"
            >
              <span className={`text-caption-sm-regular uppercase ${statusClass(item.status)}`}>
                {t(`workspace_settings.settings.imports.history.status.${item.status}`)}
              </span>
              <span className="text-caption-md-regular text-secondary">{item.service.toUpperCase()}</span>
              {showProject && item.project_detail && (
                <span className="text-caption-md-regular text-secondary">
                  {t("workspace_settings.settings.imports.history.project")} · {item.project_detail.name}
                </span>
              )}
              <span className="text-caption-sm-regular text-placeholder">
                {renderFormattedDate(new Date(item.created_at), "MMM dd, yyyy HH:mm")}
              </span>
              {item.imported_data?.created !== undefined && (
                <span className="text-caption-sm-regular text-tertiary">
                  {t("workspace_settings.settings.imports.history.created", { count: item.imported_data.created })}
                </span>
              )}
              {item.metadata?.error && (
                <span className="text-caption-sm-regular text-danger-primary">{item.metadata.error}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
