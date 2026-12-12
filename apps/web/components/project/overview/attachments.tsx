/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Button } from "@makeplane/propel/components/button";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { CloseCircleFilled, LinkOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IProjectAttachment } from "@plane/types";
// services
import { ProjectAttachmentService } from "@/services/project";

const attachmentService = new ProjectAttachmentService();

const formatSize = (bytes: number) => {
  if (!bytes || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

type TProps = {
  workspaceSlug: string;
  projectId: string;
  canEdit: boolean;
};

/**
 * Files pinned to the project overview.
 *
 * The bytes stay on the server side (local storage backend), so a row is only a name,
 * a size and a signed download link — no client-side object lifecycle to babysit.
 */
export const ProjectOverviewAttachments = observer(function ProjectOverviewAttachments(props: TProps) {
  const { workspaceSlug, projectId, canEdit } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data, mutate } = useSWR<IProjectAttachment[]>(
    workspaceSlug && projectId ? `PROJECT_ATTACHMENTS_${workspaceSlug}_${projectId}` : null,
    () => attachmentService.getAttachments(workspaceSlug, projectId)
  );

  const attachments = data ?? [];

  const handlePick = () => inputRef.current?.click();

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setIsUploading(true);
    try {
      await attachmentService.uploadAttachment(workspaceSlug, projectId, file);
      setToast({ type: "success", title: t("project_overview.attachments.toasts.uploaded", { name: file.name }) });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleRemove = async (attachment: IProjectAttachment) => {
    try {
      await attachmentService.removeAttachment(workspaceSlug, projectId, attachment.id);
      setToast({ type: "success", title: t("project_overview.attachments.toasts.removed") });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-body-sm-medium text-secondary">{t("project_overview.attachments.title")}</h2>
        {canEdit && (
          <Button
            variant="secondary"
            size="sm"
            stretch="auto"
            label={t("project_overview.attachments.new")}
            loading={isUploading}
            onClick={handlePick}
          />
        )}
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={(event) => void handleUpload(event.target.files?.[0])}
        />
      </div>

      {attachments.length === 0 ? (
        <div className="rounded-lg border border-subtle px-4 py-6">
          <div className="text-body-sm-medium text-secondary">{t("project_overview.attachments.empty")}</div>
          <div className="mt-1 text-caption-md-regular text-tertiary">{t("project_overview.attachments.empty_hint")}</div>
        </div>
      ) : (
        <div className="flex flex-col">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="flex items-center gap-3 border-b border-subtle py-2.5 last:border-b-0"
            >
              <LinkOutline className="size-4 shrink-0 text-tertiary" />
              <a
                href={attachment.download_url}
                className="truncate text-body-sm-medium text-primary hover:underline"
                title={attachment.name}
              >
                {attachment.name}
              </a>
              <Tooltip label={formatSize(attachment.size)}>
                <span className="shrink-0 text-caption-sm-regular text-placeholder">{formatSize(attachment.size)}</span>
              </Tooltip>
              <span className="truncate text-caption-sm-regular text-placeholder">
                {attachment.created_by?.display_name ?? ""}
              </span>
              {canEdit && (
                <div className="ml-auto flex shrink-0 items-center">
                  <Tooltip label={t("project_overview.links.remove.title")}>
                    <button
                      type="button"
                      className="grid size-6 place-items-center rounded-sm text-tertiary hover:bg-layer-transparent-hover"
                      onClick={() => void handleRemove(attachment)}
                      aria-label={t("common.remove")}
                    >
                      <CloseCircleFilled className="size-3.5" />
                    </button>
                  </Tooltip>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
});
