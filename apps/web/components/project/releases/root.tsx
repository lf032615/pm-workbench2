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
import { ReleaseTagOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { DateSelect } from "@plane/blocks/property-select";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IRelease } from "@plane/types";
import { renderFormattedDate, renderFormattedPayloadDate } from "@plane/utils";
// components
import { FormRow } from "@/components/core/form-row";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
// services
import { ProjectReleaseService } from "@/services/project";

const releaseService = new ProjectReleaseService();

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
 * Project releases: shippable versions. A work item points at one release from its sidebar,
 * so the page is a version list with per-version progress rather than a second backlog.
 */
export const ProjectReleasesPage = observer(function ProjectReleasesPage() {
  const { workspaceSlug, projectId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString() ?? "";
  const projectIdString = projectId?.toString() ?? "";
  // plane hooks
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  // states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<IRelease | null>(null);
  const [form, setForm] = useState<TFormState>(EMPTY_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<IRelease | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const { data, mutate } = useSWR<IRelease[]>(
    workspaceSlugString && projectIdString ? `PROJECT_RELEASES_${workspaceSlugString}_${projectIdString}` : null,
    () => releaseService.getReleases(workspaceSlugString, projectIdString)
  );

  const canEdit = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.PROJECT,
    workspaceSlugString,
    projectIdString
  );

  const releases = data ?? [];

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (release: IRelease) => {
    setEditing(release);
    setForm({
      name: release.name,
      target_date: release.target_date ?? "",
      description: release.description ?? "",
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
        await releaseService.updateRelease(workspaceSlugString, projectIdString, editing.id, payload);
        setToast({ type: "success", title: t("project_releases.toasts.updated") });
      } else {
        await releaseService.createRelease(workspaceSlugString, projectIdString, payload);
        setToast({ type: "success", title: t("project_releases.toasts.created") });
      }
      await mutate();
      setDialogOpen(false);
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleReleased = async (release: IRelease) => {
    const next = release.status === "released" ? "unreleased" : "released";
    try {
      await releaseService.updateRelease(workspaceSlugString, projectIdString, release.id, { status: next });
      setToast({
        type: "success",
        title: next === "released" ? t("project_releases.toasts.released") : t("project_releases.toasts.unreleased"),
      });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      await releaseService.deleteRelease(workspaceSlugString, projectIdString, deleting.id);
      setDeleting(null);
      setToast({ type: "success", title: t("project_releases.toasts.deleted") });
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
          <h1 className="text-h4-semibold text-primary">{t("project_releases.title")}</h1>
          <p className="mt-1 text-caption-md-regular text-tertiary">{t("project_releases.subtitle")}</p>
        </div>
        {canEdit && (
          <Button variant="primary" size="sm" stretch="auto" label={t("project_releases.new")} onClick={openCreate} />
        )}
      </div>

      {releases.length === 0 ? (
        <div className="rounded-lg border border-subtle px-4 py-10 text-center">
          <ReleaseTagOutline className="mx-auto size-6 text-tertiary" />
          <div className="mt-2 text-body-sm-medium text-secondary">{t("project_releases.empty")}</div>
          <div className="mt-1 text-caption-md-regular text-tertiary">{t("project_releases.empty_hint")}</div>
        </div>
      ) : (
        <div className="flex flex-col">
          {releases.map((release) => {
            const progress = release.total_issues
              ? Math.round((release.completed_issues / release.total_issues) * 100)
              : 0;
            return (
              <div key={release.id} className="flex items-center gap-3 border-b border-subtle py-3 last:border-b-0">
                <ReleaseTagOutline className="size-4 shrink-0 text-tertiary" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-body-sm-medium text-primary">{release.name}</span>
                    <span
                      className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-caption-sm-regular ${
                        release.status === "released"
                          ? "border-transparent text-success-primary"
                          : "border-subtle text-tertiary"
                      }`}
                    >
                      {t(`project_releases.status.${release.status}`)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="text-caption-sm-regular text-placeholder">
                      {t("project_releases.progress", {
                        completed: release.completed_issues,
                        total: release.total_issues,
                      })}
                    </span>
                    <span className="text-caption-sm-regular text-placeholder">
                      {release.released_at
                        ? t("project_releases.released_on", {
                            date: renderFormattedDate(new Date(release.released_at)),
                          })
                        : release.target_date
                          ? renderFormattedDate(release.target_date)
                          : "—"}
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
                      <MenuItem label={t("project_releases.actions.edit")} onClick={() => openEdit(release)} />
                      <MenuItem
                        label={
                          release.status === "released"
                            ? t("project_releases.actions.unrelease")
                            : t("project_releases.actions.release")
                        }
                        onClick={() => void toggleReleased(release)}
                      />
                      <MenuItem label={t("project_releases.actions.delete")} onClick={() => setDeleting(release)} />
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
                <DialogTitle>{editing ? t("project_releases.actions.edit") : t("project_releases.new")}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody tabIndex={0}>
              <div className="space-y-4">
                <FormRow label={t("project_releases.fields.name")}>
                  <InputGroup size="xl">
                    <Input
                      size="xl"
                      value={form.name}
                      onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder={t("project_releases.fields.name")}
                      aria-label={t("project_releases.fields.name")}
                    />
                  </InputGroup>
                </FormRow>
                <FormRow label={t("project_releases.fields.target_date")}>
                  <DateSelect
                    value={parseLocalDate(form.target_date)}
                    onChange={(date) =>
                      setForm((prev) => ({
                        ...prev,
                        target_date: date ? (renderFormattedPayloadDate(date) ?? "") : "",
                      }))
                    }
                    placeholder={t("project_releases.fields.target_date")}
                    clearable
                    variant="select-xl"
                  />
                </FormRow>
                <FormRow label={t("project_releases.fields.description")}>
                  <TextAreaGroup resize="none">
                    <TextArea
                      size="xl"
                      surface="field"
                      value={form.description}
                      onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                      placeholder={t("project_releases.fields.description")}
                      autoResize
                      maxRows={4}
                      aria-label={t("project_releases.fields.description")}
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
              label={editing ? t("common.save_changes") : t("project_releases.new")}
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
        title={t("project_releases.actions.delete")}
        content={t("project_releases.delete.description")}
        variant="danger"
        isSubmitting={isDeleting}
        primaryButtonText={{ default: t("common.delete"), loading: t("common.deleting") }}
      />
    </div>
  );
});
