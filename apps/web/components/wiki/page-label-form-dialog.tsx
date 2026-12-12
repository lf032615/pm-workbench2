/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
// plane imports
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
import { useTranslation } from "@plane/i18n";
import type { IPageLabel } from "@plane/types";
// components
import { FormRow } from "@/components/core/form-row";

const DEFAULT_COLOR = "#60646C";
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

type TPageLabelFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label?: IPageLabel | null;
  onSubmit: (payload: { name: string; color: string; description?: string }) => Promise<void>;
};

export const PageLabelFormDialog = observer(function PageLabelFormDialog(props: TPageLabelFormDialogProps) {
  const { open, onOpenChange, label, onSubmit } = props;
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(label?.name ?? "");
    setColor(label?.color || DEFAULT_COLOR);
    setDescription(label?.description ?? "");
  }, [open, label]);

  const valid = name.trim().length > 0 && HEX_COLOR.test(color);

  const handleSubmit = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), color, description });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <DialogContent size="md">
        <DialogMain>
          <DialogHeader>
            <DialogHeading>
              <DialogTitle>
                {label
                  ? t("workspace_settings.settings.page_labels.actions.edit")
                  : t("workspace_settings.settings.page_labels.new")}
              </DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("workspace_settings.settings.page_labels.fields.name")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("workspace_settings.settings.page_labels.fields.name")}
                    aria-label={t("workspace_settings.settings.page_labels.fields.name")}
                  />
                </InputGroup>
              </FormRow>
              <FormRow label={t("workspace_settings.settings.page_labels.fields.color")}>
                <div className="flex items-center gap-2">
                  <span className="size-6 shrink-0 rounded-full border border-subtle" style={{ backgroundColor: color }} />
                  <div className="min-w-0 flex-1">
                    <InputGroup size="xl">
                      <Input
                        size="xl"
                        value={color}
                        onChange={(event) => setColor(event.target.value)}
                        placeholder={DEFAULT_COLOR}
                        aria-label={t("workspace_settings.settings.page_labels.fields.color")}
                      />
                    </InputGroup>
                  </div>
                </div>
              </FormRow>
              <FormRow label={t("workspace_settings.settings.page_labels.fields.description")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t("workspace_settings.settings.page_labels.fields.description")}
                    aria-label={t("workspace_settings.settings.page_labels.fields.description")}
                  />
                </InputGroup>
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
            onClick={() => onOpenChange(false)}
          />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("common.save_changes")}
            disabled={!valid}
            loading={saving}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
});
