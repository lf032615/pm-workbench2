/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IPageLabel } from "@plane/types";
import { setToast } from "@plane/blocks/toast";
// components
import { NotAuthorizedView } from "@/components/auth-screens/not-authorized-view";
import { PageHead } from "@/components/core/page-title";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
import { PageLabelFormDialog } from "@/components/wiki/page-label-form-dialog";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
import { useWorkspace } from "@/hooks/store/use-workspace";
// services
import { PageLabelService } from "@/services/wiki/page-label.service";
// local imports
import type { Route } from "./+types/page";
import { PageLabelsWorkspaceSettingsHeader } from "./header";

const pageLabelService = new PageLabelService();

function PageLabelsSettingsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug } = params;
  const { t } = useTranslation();
  const { currentWorkspace } = useWorkspace();
  const { workspaceUserInfo, allowPermissions } = useUserPermissions();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<IPageLabel | null>(null);

  const canManage = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.WORKSPACE
  );

  const { data: labels, mutate } = useSWR<IPageLabel[]>(
    workspaceSlug ? `PAGE_LABELS_${workspaceSlug}` : null,
    () => pageLabelService.getLabels(workspaceSlug)
  );

  if (workspaceUserInfo && !canManage) {
    return <NotAuthorizedView section="settings" className="h-auto" />;
  }

  const handleSubmit = async (payload: { name: string; color: string; description?: string }) => {
    try {
      if (editing) {
        await pageLabelService.updateLabel(workspaceSlug, editing.id, payload);
        setToast({ type: "success", title: t("workspace_settings.settings.page_labels.toasts.updated") });
      } else {
        await pageLabelService.createLabel(workspaceSlug, payload);
        setToast({ type: "success", title: t("workspace_settings.settings.page_labels.toasts.created") });
      }
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
      throw new Error("save failed");
    }
  };

  const handleDelete = async (label: IPageLabel) => {
    if (!window.confirm(t("workspace_settings.settings.page_labels.delete.description"))) return;
    try {
      await pageLabelService.deleteLabel(workspaceSlug, label.id);
      setToast({ type: "success", title: t("workspace_settings.settings.page_labels.toasts.deleted") });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    }
  };

  const pageTitle = currentWorkspace?.name
    ? `${currentWorkspace.name} - ${t("workspace_settings.settings.page_labels.title")}`
    : undefined;

  return (
    <SettingsContentWrapper header={<PageLabelsWorkspaceSettingsHeader />}>
      <PageHead title={pageTitle} />
      <div className="w-full">
        <SettingsHeading
          title={t("workspace_settings.settings.page_labels.title")}
          description={t("workspace_settings.settings.page_labels.description")}
          control={
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              label={t("workspace_settings.settings.page_labels.new")}
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            />
          }
        />

        {!labels || labels.length === 0 ? (
          <p className="mt-6 text-caption-md-regular text-tertiary">
            {t("workspace_settings.settings.page_labels.empty")}
          </p>
        ) : (
          <ul className="mt-4 flex flex-col">
            {labels.map((label) => (
              <li
                key={label.id}
                className="flex items-center gap-3 border-b border-subtle py-3 last:border-b-0"
              >
                <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: label.color }} />
                <div className="min-w-0 flex-1">
                  <div className="text-body-sm-medium text-primary">{label.name}</div>
                  {label.description && (
                    <div className="mt-0.5 truncate text-caption-sm-regular text-tertiary">{label.description}</div>
                  )}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  stretch="auto"
                  label={t("workspace_settings.settings.page_labels.actions.edit")}
                  onClick={() => {
                    setEditing(label);
                    setDialogOpen(true);
                  }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  stretch="auto"
                  label={t("workspace_settings.settings.page_labels.actions.delete")}
                  onClick={() => void handleDelete(label)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <PageLabelFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        label={editing}
        onSubmit={handleSubmit}
      />
    </SettingsContentWrapper>
  );
}

export default observer(PageLabelsSettingsPage);
