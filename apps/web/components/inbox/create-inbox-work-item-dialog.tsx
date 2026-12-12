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
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { TextArea, TextAreaGroup } from "@makeplane/propel/components/text-area";
import { useTranslation } from "@plane/i18n";
// components
import { FormRow } from "@/components/core/form-row";
// hooks
import { useProjectInbox } from "@/hooks/store/use-project-inbox";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain text from the composer into the HTML body Plane stores for descriptions. */
const toDescriptionHtml = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "<p></p>";
  return `<p>${escapeHtml(trimmed).replace(/\n/g, "<br/>")}</p>`;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  projectId: string;
};

/**
 * Creates an in-app Intake request, mirroring the project "create work item" flow:
 * the request lands in the triage state and shows up in the open tab.
 */
export const CreateInboxWorkItemDialog = function CreateInboxWorkItemDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, projectId } = props;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const projectInbox = useProjectInbox();
  // states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName("");
    setDescription("");
  }, [isOpen]);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setIsSubmitting(true);
    try {
      await projectInbox.createInboxIssue(workspaceSlug, projectId, {
        name: name.trim(),
        description_html: toDescriptionHtml(description),
      });
      await projectInbox.fetchInboxIssues(workspaceSlug, projectId, "mutation-loading");
      onClose();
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
              <DialogTitle>{t("inbox_issue.modal.title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("common.title")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="text"
                    placeholder={t("common.title")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t("common.title")}
                  />
                </InputGroup>
              </FormRow>

              <FormRow label={t("common.description")}>
                <TextAreaGroup resize="none">
                  <TextArea
                    size="xl"
                    surface="field"
                    autoResize
                    maxRows={6}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t("common.description")}
                    aria-label={t("common.description")}
                  />
                </TextAreaGroup>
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
            label={t("create_work_item")}
            loading={isSubmitting}
            disabled={!name.trim()}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
