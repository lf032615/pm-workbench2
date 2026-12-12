/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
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
import { TextArea, TextAreaGroup } from "@makeplane/propel/components/text-area";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverviewUpdates, IProjectUpdate, TProjectHealth } from "@plane/types";
import { renderFormattedDate } from "@plane/utils";
// components
import { FormRow } from "@/components/core/form-row";
// services
import { ProjectUpdateService } from "@/services/project";

const projectUpdateService = new ProjectUpdateService();

export const HEALTH_META: Record<TProjectHealth, { labelKey: string; className: string; dot: string }> = {
  on_track: {
    labelKey: "common.on_track",
    className: "text-success-primary",
    dot: "bg-success-primary",
  },
  at_risk: {
    labelKey: "common.at_risk",
    className: "text-warning-primary",
    dot: "bg-warning-primary",
  },
  off_track: {
    labelKey: "common.off_track",
    className: "text-danger-primary",
    dot: "bg-danger-primary",
  },
  no_update: {
    labelKey: "project_overview.updates.empty",
    className: "text-tertiary",
    dot: "bg-tertiary",
  },
};

const HEALTH_ORDER: TProjectHealth[] = ["on_track", "at_risk", "off_track"];

/** The update body is rich text; the card only needs a one-line gist of it. */
const toSummary = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

type THealthChipProps = { health: TProjectHealth };

export function ProjectHealthChip({ health }: THealthChipProps) {
  const { t } = useTranslation();
  const meta = HEALTH_META[health] ?? HEALTH_META.no_update;

  return (
    <span className={`inline-flex items-center gap-1.5 text-caption-sm-medium ${meta.className}`}>
      <span className={`size-1.5 rounded-full ${meta.dot}`} />
      {t(meta.labelKey)}
    </span>
  );
}

type TUpdateDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  projectId: string;
  update?: IProjectUpdate | null;
  onSaved: () => Promise<unknown> | void;
};

function ProjectUpdateDialog(props: TUpdateDialogProps) {
  const { isOpen, onClose, workspaceSlug, projectId, update, onSaved } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [health, setHealth] = useState<TProjectHealth>("on_track");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(update?.title ?? "");
    setSummary(update ? toSummary(update.description_html) : "");
    setHealth(update?.health && update.health !== "no_update" ? update.health : "on_track");
  }, [isOpen, update]);

  const handleSubmit = async () => {
    if (!title.trim()) return;
    setIsSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description_html: summary.trim() ? `<p>${summary.trim().replace(/</g, "&lt;")}</p>` : "<p></p>",
        health,
      };
      if (update) {
        await projectUpdateService.updateUpdate(workspaceSlug, projectId, update.id, payload);
        setToast({ type: "success", title: t("project_overview.updates.toasts.updated") });
      } else {
        await projectUpdateService.createUpdate(workspaceSlug, projectId, payload);
        setToast({ type: "success", title: t("project_overview.updates.toasts.created") });
      }
      await onSaved();
      onClose();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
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
      <DialogContent size="lg">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>
                {t(
                  update ? "project_overview.updates.dialog.edit_title" : "project_overview.updates.dialog.create_title"
                )}
              </DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("project_overview.updates.fields.title")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t("project_overview.updates.fields.title")}
                    aria-label={t("project_overview.updates.fields.title")}
                  />
                </InputGroup>
              </FormRow>
              <FormRow label={t("project_overview.updates.fields.summary")}>
                <TextAreaGroup resize="none">
                  <TextArea
                    size="xl"
                    surface="field"
                    autoResize
                    maxRows={8}
                    value={summary}
                    onChange={(event) => setSummary(event.target.value)}
                    placeholder={t("project_overview.updates.fields.summary")}
                    aria-label={t("project_overview.updates.fields.summary")}
                  />
                </TextAreaGroup>
              </FormRow>
              <FormRow label={t("project_overview.updates.fields.health")}>
                <div className="flex flex-wrap items-center gap-2">
                  {HEALTH_ORDER.map((value) => (
                    <Button
                      key={value}
                      variant={health === value ? "primary" : "secondary"}
                      size="sm"
                      stretch="auto"
                      label={t(HEALTH_META[value].labelKey)}
                      onClick={() => setHealth(value)}
                    />
                  ))}
                </div>
              </FormRow>
            </div>
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button variant="secondary" size="md" stretch="auto" label={t("common.cancel")} onClick={onClose} />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t(update ? "project_overview.updates.dialog.submit_edit" : "project_overview.updates.dialog.submit_create")}
            loading={isSubmitting}
            disabled={!title.trim()}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

type TProps = {
  workspaceSlug: string;
  projectId: string;
  updates: IProjectOverviewUpdates;
  onChanged?: () => Promise<unknown> | void;
};

/**
 * Project updates: the newest notes plus the health they imply.
 *
 * Health is read from the newest update only — the badge and the list share one
 * source, so editing the latest update is the single way to move the signal.
 */
export const ProjectOverviewUpdates = observer(function ProjectOverviewUpdates(props: TProps) {
  const { workspaceSlug, projectId, updates, onChanged } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editing, setEditing] = useState<IProjectUpdate | null>(null);

  const openCreate = () => {
    setEditing(null);
    setIsDialogOpen(true);
  };

  const openEdit = (update: IProjectUpdate) => {
    setEditing(update);
    setIsDialogOpen(true);
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-body-sm-medium text-secondary">{t("project_overview.updates.title")}</h2>
          {updates.health !== "no_update" && <ProjectHealthChip health={updates.health} />}
        </div>
        <Button variant="secondary" size="sm" stretch="auto" label={t("project_overview.updates.new")} onClick={openCreate} />
      </div>

      {updates.items.length === 0 ? (
        <div className="rounded-lg border border-subtle px-4 py-6">
          <div className="text-body-sm-medium text-secondary">{t("project_overview.updates.empty")}</div>
          <div className="mt-1 text-caption-md-regular text-tertiary">
            {t("project_overview.updates.empty_hint")}
          </div>
        </div>
      ) : (
        <div className="flex flex-col">
          {updates.items.map((update) => {
            const summary = toSummary(update.description_html);
            return (
              <div
                key={update.id}
                className="group flex items-start gap-3 border-b border-subtle py-3 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="truncate text-body-sm-medium text-primary hover:underline"
                      onClick={() => openEdit(update)}
                    >
                      {update.title}
                    </button>
                    <ProjectHealthChip health={update.health} />
                  </div>
                  {summary && <p className="mt-0.5 truncate text-caption-md-regular text-tertiary">{summary}</p>}
                  <div className="mt-1 text-caption-sm-regular text-placeholder">
                    {update.created_by_detail?.display_name ?? ""}
                    {update.created_by_detail?.display_name && update.created_at ? " · " : ""}
                    {update.created_at ? renderFormattedDate(update.created_at) : ""}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  stretch="auto"
                  label={t("project_overview.updates.actions.edit")}
                  onClick={() => openEdit(update)}
                />
              </div>
            );
          })}
        </div>
      )}

      <ProjectUpdateDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        update={editing}
        onSaved={() => onChanged?.()}
      />
    </section>
  );
});
