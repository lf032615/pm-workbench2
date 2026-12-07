"use client";

/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useState } from "react";
import { observer } from "mobx-react";
// components
import { PageHead } from "@/components/core/page-title";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { Button } from "@makeplane/propel/components/button";
// services
import { ImporterService } from "@/services/integrations/importer.service";
// hooks
import { useProject } from "@/hooks/store/use-project";
// local imports
import type { Route } from "./+types/page";

const importerService = new ImporterService();

interface ValidationPreview {
  field_map: Record<string, string>;
  total_rows: number;
  valid_rows: number;
  errors: Array<{ row: number; errors: string[] }>;
  preview: Array<{
    title: string;
    state: string | null;
    priority: string;
    assignee: string | null;
    labels: string[];
    due_date: string | null;
    description: string;
  }>;
}

function ImportsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug, projectId } = params;
  const { currentProjectDetails } = useProject();

  const [file, setFile] = useState<File | null>(null);
  const [validation, setValidation] = useState<ValidationPreview | null>(null);
  const [validating, setValidating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<any[] | null>(null);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] ?? null);
    setValidation(null);
    setMessage(null);
  };

  const onValidate = useCallback(async () => {
    if (!workspaceSlug || !projectId || !file) return;
    setValidating(true);
    setMessage(null);
    try {
      const result = await importerService.validateFile(workspaceSlug, projectId, file);
      setValidation(result);
    } catch (e: any) {
      setMessage(e?.response?.data?.error ?? e?.message ?? "Validation failed");
    } finally {
      setValidating(false);
    }
  }, [workspaceSlug, projectId, file]);

  const onImport = useCallback(async () => {
    if (!workspaceSlug || !projectId || !validation) return;
    setImporting(true);
    setMessage(null);
    try {
      const ext = (file?.name ?? "").toLowerCase().endsWith(".json") ? "json" : "csv";
      const result = await importerService.runImport(workspaceSlug, projectId, ext, validation.preview);
      setMessage(`Import completed: ${result?.imported_data?.created ?? 0} issue(s) created.`);
      setValidation(null);
      setFile(null);
      const list = await importerService.listImports(workspaceSlug, projectId);
      setHistory(list);
    } catch (e: any) {
      setMessage(e?.response?.data?.error ?? e?.message ?? "Import failed");
    } finally {
      setImporting(false);
    }
  }, [workspaceSlug, projectId, validation, file]);

  const loadHistory = useCallback(async () => {
    if (!workspaceSlug || !projectId) return;
    try {
      const list = await importerService.listImports(workspaceSlug, projectId);
      setHistory(list);
    } catch {
      setHistory([]);
    }
  }, [workspaceSlug, projectId]);

  // load history lazily on first render
  if (history === null && workspaceSlug && projectId) {
    void loadHistory();
  }

  return (
    <SettingsContentWrapper
      title="Import issues"
      description="Bulk-create issues from a local CSV or JSON file. Headers are mapped automatically (title, state, priority, assignee, labels, due date, description); the assignee must be your own account; everything is validated before any row is written."
    >
      <div className="space-y-6">
        <PageHead title="Import issues" />
        <section className="space-y-3">
          <div className="flex items-center gap-3">
            <input
              type="file"
              accept=".csv,.json"
              onChange={onFileChange}
              className="block w-full max-w-md text-sm text-custom-text-200 file:mr-3 file:rounded-md file:border-0 file:bg-custom-background-80 file:px-3 file:py-2 file:text-sm file:text-custom-text-100 hover:file:bg-custom-background-90"
            />
            <Button variant="primary" size="sm" onClick={onValidate} disabled={!file || validating}>
              {validating ? "Validating…" : "Validate"}
            </Button>
          </div>

          {validation && (
            <div className="rounded-md border border-custom-border-200 bg-custom-background-100 p-4 text-sm">
              <p>
                <b>{validation.valid_rows}</b> of <b>{validation.total_rows}</b> rows are valid.
              </p>
              {validation.errors.length > 0 && (
                <ul className="mt-2 list-inside list-disc text-custom-text-300">
                  {validation.errors.slice(0, 10).map((e) => (
                    <li key={e.row}>
                      Row {e.row}: {e.errors.join("; ")}
                    </li>
                  ))}
                </ul>
              )}
              {validation.valid_rows > 0 && (
                <>
                  <p className="mt-3 text-custom-text-300">Preview (first 10):</p>
                  <ul className="mt-1 list-inside list-disc">
                    {validation.preview.slice(0, 10).map((p, i) => (
                      <li key={i}>
                        <b>{p.title}</b> — {p.priority}
                        {p.labels.length > 0 ? ` [${p.labels.join(", ")}]` : ""}
                        {p.due_date ? ` · due ${p.due_date}` : ""}
                      </li>
                    ))}
                  </ul>
                  <Button variant="primary" size="sm" onClick={onImport} disabled={importing} className="mt-3">
                    {importing ? "Importing…" : `Import ${validation.valid_rows} issue(s)`}
                  </Button>
                </>
              )}
            </div>
          )}

          {message && <p className="text-sm text-custom-text-200">{message}</p>}
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-medium">Import history</h3>
          {(history ?? []).length === 0 ? (
            <p className="text-sm text-custom-text-300">No imports yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {(history ?? []).map((h) => (
                <li key={h.id} className="flex items-center gap-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs ${
                    h.status === "completed" ? "bg-green-500/20 text-green-500" :
                    h.status === "failed" ? "bg-red-500/20 text-red-500" :
                    "bg-custom-background-80 text-custom-text-200"
                  }`}>{h.status}</span>
                  <span>{new Date(h.created_at).toLocaleString()}</span>
                  {h.imported_data?.created !== undefined && <span>— created {h.imported_data.created}</span>}
                  {h.metadata?.error && <span className="text-red-400">— {h.metadata.error}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(ImportsPage);
