/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useState } from "react";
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
import { LinkOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IProjectLink } from "@plane/types";
// components
import { FormRow } from "@/components/core/form-row";
// services
import { ProjectUpdateService } from "@/services/project";

const projectUpdateService = new ProjectUpdateService();

const isHttpUrl = (value: string) => /^https?:\/\/\S+$/i.test(value.trim());

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

type TLinkDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  projectId: string;
  onSaved: () => Promise<unknown> | void;
};

function ProjectLinkDialog(props: TLinkDialogProps) {
  const { isOpen, onClose, workspaceSlug, projectId, onSaved } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canSubmit = title.trim().length > 0 && isHttpUrl(url);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      await projectUpdateService.createLink(workspaceSlug, projectId, { title: title.trim(), url: url.trim() });
      setToast({ type: "success", title: t("project_overview.links.toasts.created") });
      await onSaved();
      setTitle("");
      setUrl("");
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
      <DialogContent size="md">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>{t("project_overview.links.new")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("project_overview.links.fields.title")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t("common.link_title_placeholder")}
                    aria-label={t("project_overview.links.fields.title")}
                  />
                </InputGroup>
              </FormRow>
              <FormRow label={t("project_overview.links.fields.url")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    placeholder={t("common.type_or_paste_a_url")}
                    aria-label={t("project_overview.links.fields.url")}
                  />
                </InputGroup>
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
            label={t("common.add_link")}
            loading={isSubmitting}
            disabled={!canSubmit}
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
  links: IProjectLink[];
  onChanged?: () => Promise<unknown> | void;
};

/** External resources pinned to the project; read-only for guests. */
export const ProjectOverviewLinks = observer(function ProjectOverviewLinks(props: TProps) {
  const { workspaceSlug, projectId, links, onChanged } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleRemove = async (link: IProjectLink) => {
    try {
      await projectUpdateService.deleteLink(workspaceSlug, projectId, link.id);
      setToast({ type: "success", title: t("project_overview.links.toasts.removed") });
      await onChanged?.();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-body-sm-medium text-secondary">{t("project_overview.links.title")}</h2>
        <Button
          variant="secondary"
          size="sm"
          stretch="auto"
          label={t("project_overview.links.new")}
          onClick={() => setIsDialogOpen(true)}
        />
      </div>

      {links.length === 0 ? (
        <div className="rounded-lg border border-subtle px-4 py-6">
          <div className="text-body-sm-medium text-secondary">{t("project_overview.links.empty")}</div>
          <div className="mt-1 text-caption-md-regular text-tertiary">{t("project_overview.links.empty_hint")}</div>
        </div>
      ) : (
        <div className="flex flex-col">
          {links.map((link) => (
            <div key={link.id} className="flex items-center gap-3 border-b border-subtle py-2.5 last:border-b-0">
              <LinkOutline className="size-4 shrink-0 text-tertiary" />
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-body-sm-medium text-primary hover:underline"
              >
                {link.title}
              </a>
              <span className="truncate text-caption-sm-regular text-placeholder">{hostOf(link.url)}</span>
              <div className="ml-auto flex shrink-0 items-center">
                <Button
                  variant="secondary"
                  size="sm"
                  stretch="auto"
                  label={t("common.remove")}
                  onClick={() => void handleRemove(link)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <ProjectLinkDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        workspaceSlug={workspaceSlug}
        projectId={projectId}
        onSaved={() => onChanged?.()}
      />
    </section>
  );
});
