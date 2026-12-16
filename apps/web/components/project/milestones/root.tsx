/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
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
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { TextArea, TextAreaGroup } from "@makeplane/propel/components/text-area";
import { MilestoneOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { DateSelect } from "@plane/blocks/property-select";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IMilestone, TMilestoneStatus } from "@plane/types";
import { renderFormattedDate, renderFormattedPayloadDate } from "@plane/utils";
// components
import { FormRow } from "@/components/core/form-row";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
// services
import { ProjectMilestoneService } from "@/services/project";

const milestoneService = new ProjectMilestoneService();

const isOverdue = (milestone: IMilestone) =>
  !!milestone.target_date &&
  milestone.status !== "completed" &&
  milestone.status !== "cancelled" &&
  new Date(milestone.target_date) < new Date(new Date().toDateString());

type TFormState = { name: string; target_date: string; description: string };

const EMPTY_FORM: TFormState = { name: "", target_date: "", description: "" };

/** Parses a `yyyy-MM-dd` payload date as a local day (no UTC shift) for the shared date picker. */
const parseLocalDate = (value: string): Date | null => {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};

/**
 * Project milestones: dated checkpoints, each work item may point at one from its sidebar.
 *
 * Progress comes from the API (total/completed work items) rather than being derived here,
 * so the list stays one request.
 */
export const ProjectMilestonesPage = observer(function ProjectMilestonesPage() {
  const { workspaceSlug, projectId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString() ?? "";
  const projectIdString = projectId?.toString() ?? "";
  // plane hooks
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  // states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<IMilestone | null>(null);
  const [form, setForm] = useState<TFormState>(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<IMilestone | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data, mutate } = useSWR<IMilestone[]>(
    workspaceSlugString && projectIdString ? `PROJECT_MILESTONES_${workspaceSlugString}_${projectIdString}` : null,
    () => milestoneService.getMilestones(workspaceSlugString, projectIdString)
  );

  const canEdit = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.PROJECT,
    workspaceSlugString,
    projectIdString
  );

  const milestones = data ?? [];

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (milestone: IMilestone) => {
    setEditing(milestone);
    setForm({
      name: milestone.name,
      target_date: milestone.target_date ?? "",
      description: milestone.description ?? "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    setIsSubmitting(true);
    const payload = {
      name: form.name.trim(),
      description: form.description,
      target_date: form.target_date || null,
    };
    try {
      if (editing) {
        await milestoneService.updateMilestone(workspaceSlugString, projectIdString, editing.id, payload);
        setToast({ type: "success", title: t("project_milestones.toasts.updated") });
      } else {
        await milestoneService.createMilestone(workspaceSlugString, projectIdString, payload);
        setToast({ type: "success", title: t("project_milestones.toasts.created") });
      }
      await mutate();
      setDialogOpen(false);
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    } finally {
      setIsSubmitting(false);
    }
  };

  const changeStatus = async (milestone: IMilestone, status: TMilestoneStatus) => {
    try {
      await milestoneService.updateMilestone(workspaceSlugString, projectIdString, milestone.id, { status });
      setToast({ type: "success", title: t("project_milestones.toasts.updated") });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      await milestoneService.deleteMilestone(workspaceSlugString, projectIdString, deleting.id);
      setDeleting(null);
      setToast({ type: "success", title: t("project_milestones.toasts.deleted") });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col gap-4 px-10 py-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-h4-semibold text-primary">{t("project_milestones.title")}</h1>
          <p className="mt-1 text-caption-md-regular text-tertiary">{t("project_milestones.subtitle")}</p>
        </div>
        {canEdit && (
          <Button variant="primary" size="sm" stretch="auto" label={t("project_milestones.new")} onClick={openCreate} />
        )}
      </div>

      {milestones.length === 0 ? (
        <div className="rounded-lg border border-subtle px-4 py-10 text-center">
          <MilestoneOutline className="mx-auto size-6 text-tertiary" />
          <div className="mt-2 text-body-sm-medium text-secondary">{t("project_milestones.empty")}</div>
          <div className="mt-1 text-caption-md-regular text-tertiary">{t("project_milestones.empty_hint")}</div>
        </div>
      ) : (
        <div className="flex flex-col">
          {milestones.map((milestone) => {
            const progress = milestone.total_issues
              ? Math.round((milestone.completed_issues / milestone.total_issues) * 100)
              : 0;
            return (
              <div key={milestone.id} className="flex items-center gap-3 border-b border-subtle py-3 last:border-b-0">
                <MilestoneOutline className="size-4 shrink-0 text-tertiary" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-body-sm-medium text-primary">{milestone.name}</span>
                    <span className="shrink-0 rounded-sm border border-subtle px-1.5 py-0.5 text-caption-sm-regular text-tertiary">
                      {t(`project_milestones.status.${milestone.status}`)}
                    </span>
                    {isOverdue(milestone) && (
                      <span className="shrink-0 text-caption-sm-regular text-danger-primary">
                        {t("project_milestones.overdue")}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="text-caption-sm-regular text-placeholder">
                      {t("project_milestones.progress", {
                        completed: milestone.completed_issues,
                        total: milestone.total_issues,
                      })}
                    </span>
                    <span className="text-caption-sm-regular text-placeholder">
                      {milestone.target_date ? renderFormattedDate(milestone.target_date) : "—"}
                    </span>
                    <div className="h-1 w-24 overflow-hidden rounded-full bg-layer-2">
                      <div className="h-full rounded-full bg-success-primary" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                </div>
                {canEdit && (
                  <Menu>
                    <MenuTrigger
                      render={<Button variant="secondary" size="sm" stretch="auto" label={t("common.edit")} />}
                    />
                    <MenuContent side="bottom" align="end">
                      <MenuItem label={t("project_milestones.actions.edit")} onClick={() => openEdit(milestone)} />
                      {milestone.status !== "in_progress" && (
                        <MenuItem
                          label={t("project_milestones.actions.start")}
                          onClick={() => void changeStatus(milestone, "in_progress")}
                        />
                      )}
                      {milestone.status !== "completed" && (
                        <MenuItem
                          label={t("project_milestones.actions.complete")}
                          onClick={() => void changeStatus(milestone, "completed")}
                        />
                      )}
                      <MenuItem label={t("project_milestones.actions.delete")} onClick={() => setDeleting(milestone)} />
                    </MenuContent>
                  </Menu>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) setDialogOpen(false);
        }}
      >
        <DialogContent size="md">
          <DialogMain>
            <DialogHeader>
              <DialogHeading>
                <DialogTitle>
                  {editing ? t("project_milestones.actions.edit") : t("project_milestones.new")}
                </DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody tabIndex={0}>
              <div className="space-y-4">
                <FormRow label={t("project_milestones.fields.name")}>
                  <InputGroup size="xl">
                    <Input
                      size="xl"
                      value={form.name}
                      onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder={t("project_milestones.fields.name")}
                      aria-label={t("project_milestones.fields.name")}
                    />
                  </InputGroup>
                </FormRow>
                <FormRow label={t("project_milestones.fields.target_date")}>
                  <DateSelect
                    value={parseLocalDate(form.target_date)}
                    onChange={(date) =>
                      setForm((prev) => ({
                        ...prev,
                        target_date: date ? (renderFormattedPayloadDate(date) ?? "") : "",
                      }))
                    }
                    placeholder={t("project_milestones.fields.target_date")}
                    clearable
                    variant="select-xl"
                  />
                </FormRow>
                <FormRow label={t("project_milestones.fields.description")}>
                  <TextAreaGroup resize="none">
                    <TextArea
                      size="xl"
                      surface="field"
                      value={form.description}
                      onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                      placeholder={t("project_milestones.fields.description")}
                      autoResize
                      maxRows={4}
                      aria-label={t("project_milestones.fields.description")}
                    />
                  </TextAreaGroup>
                </FormRow>
              </div>
            </DialogBody>
          </DialogMain>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              stretch="auto"
              label={t("common.cancel")}
              onClick={() => setDialogOpen(false)}
            />
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              label={editing ? t("common.save_changes") : t("project_milestones.new")}
              loading={isSubmitting}
              disabled={!form.name.trim()}
              onClick={() => void handleSubmit()}
            />
          </DialogActions>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        isOpen={!!deleting}
        handleClose={() => setDeleting(null)}
        handleSubmit={() => handleDelete()}
        title={t("project_milestones.actions.delete")}
        content={t("project_milestones.delete.description")}
        variant="danger"
        isSubmitting={isDeleting}
        primaryButtonText={{ default: t("common.delete"), loading: t("common.deleting") }}
      />
    </div>
  );
});
