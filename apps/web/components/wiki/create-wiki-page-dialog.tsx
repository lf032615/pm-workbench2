/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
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
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IWikiPage, IWorkspaceTemplate } from "@plane/types";
// components
import { TemplatePicker } from "@/components/template/template-picker";
// local imports
import { WikiService } from "@/services/wiki.service";

const wikiService = new WikiService();

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  onCreated: (page: IWikiPage) => void;
};

export const CreateWikiPageDialog = function CreateWikiPageDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, onCreated } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [name, setName] = useState("");
  const [access, setAccess] = useState<"public" | "private">("public");
  const [template, setTemplate] = useState<IWorkspaceTemplate | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const accessOptions = [
    { label: t("wiki.create.access_public"), value: "public" as const },
    { label: t("wiki.create.access_private"), value: "private" as const },
  ];
  const accessLabel = accessOptions.find((option) => option.value === access)?.label ?? "";

  const handleClose = () => {
    setName("");
    setAccess("public");
    setTemplate(null);
    setErrorKey(null);
    onClose();
  };

  /** Picking a template prefills the title (and the body is sent on submit), the user can rename it. */
  const handleSelectTemplate = (selected: IWorkspaceTemplate) => {
    setTemplate(selected);
    const suggestedName = selected.payload?.name?.trim() || selected.name;
    if (suggestedName) setName(suggestedName);
  };

  const handleSubmit = async () => {
    if (!name.trim()) return setErrorKey("wiki.create.name_required");
    setIsSubmitting(true);
    try {
      const page = await wikiService.createWikiPage(workspaceSlug, {
        name: name.trim(),
        access: access === "private" ? 1 : 0,
        ...(template?.payload?.description_html ? { description_html: template.payload.description_html } : {}),
      });
      onCreated(page);
      setToast({ type: "success", title: t("wiki.create.created") });
      handleClose();
    } catch {
      setErrorKey("wiki.create.create_failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent size="md">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>{t("wiki.create.title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-body-xs-medium block text-secondary">{t("common.templates")}</span>
                <TemplatePicker
                  workspaceSlug={workspaceSlug}
                  templateType="page"
                  onSelect={handleSelectTemplate}
                  placeholder={t("templates.dropdown.label.page")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-body-xs-medium block text-secondary" htmlFor="wiki-page-name">
                  {t("wiki.create.name")}
                </label>
                <InputGroup size="xl">
                  <Input
                    id="wiki-page-name"
                    size="xl"
                    type="text"
                    autoFocus
                    placeholder={t("wiki.create.name_placeholder")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t("wiki.create.name")}
                  />
                </InputGroup>
              </div>

              <div className="space-y-1.5">
                <label className="text-body-xs-medium block text-secondary">{t("wiki.create.access")}</label>
                <Select<"public" | "private">
                  items={accessOptions}
                  value={access}
                  onValueChange={(value) => setAccess(value ?? "public")}
                >
                  <SelectTrigger size="md" variant="ghost" placeholder={accessLabel} />
                  <SelectContent side="bottom" align="start">
                    <SelectList>
                      {accessOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
                      ))}
                    </SelectList>
                  </SelectContent>
                </Select>
              </div>

              {errorKey && (
                <div className="rounded-md bg-danger-subtle px-3 py-2 text-body-xs-regular text-danger-primary">
                  {t(errorKey)}
                </div>
              )}
            </div>
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button variant="secondary" size="md" stretch="auto" label={t("wiki.create.cancel")} onClick={handleClose} />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("wiki.create.submit")}
            loading={isSubmitting}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
