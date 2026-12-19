/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { Button } from "@makeplane/propel/components/button";
import { CheckboxField } from "@makeplane/propel/components/checkbox-field";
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
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate } from "@plane/types";
// components
import { FormRow } from "@/components/core/form-row";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
// services
import { TemplateService } from "@/services/template.service";

const templateService = new TemplateService();

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  template: IWorkspaceTemplate | null;
  onCreated: () => void;
};

/**
 * Creates a project from a project template.
 *
 * Default states are created server-side first, then the template's states, labels and
 * pages are remapped by name; whatever already existed comes back in `skipped` and is
 * shown here before the user leaves the dialog.
 */
export const ProjectFromTemplateDialog = observer(function ProjectFromTemplateDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, template, onCreated } = props;
  // plane hooks
  const { t } = useTranslation();
  const router = useAppRouter();
  // states
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<{
    applied: { states: number; labels: number; pages: number; members: number };
    skipped: { states: string[]; labels: string[]; pages: string[]; members: string[] };
    projectId: string;
  } | null>(null);

  const templateMembers = template?.payload?.members ?? [];

  useEffect(() => {
    if (!isOpen) return;
    setName("");
    setIdentifier("");
    setSelectedMembers((template?.payload?.members ?? []).map((member) => member.name));
    setResult(null);
  }, [isOpen, template?.id]);

  const skippedItems = result
    ? [...result.skipped.states, ...result.skipped.labels, ...result.skipped.pages].filter(Boolean)
    : [];

  const handleSubmit = async () => {
    if (!template || !name.trim() || !identifier.trim()) return;
    setIsSubmitting(true);
    try {
      const created = await templateService.createProjectFromTemplate(workspaceSlug, template.id, {
        name: name.trim(),
        identifier: identifier.trim().toUpperCase(),
        members: selectedMembers,
      });
      setToast({ type: "success", title: t("templates.create_project.toast") });
      setResult({
        applied: created.applied,
        skipped: created.skipped,
        projectId: created.project.id,
      });
      onCreated();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    } finally {
      setIsSubmitting(false);
    }
  };

  const goToProject = () => {
    if (!result) return;
    router.push(`/${workspaceSlug}/projects/${result.projectId}/overview`);
    onClose();
  };

  const toggleMember = (memberName: string, checked: boolean) => {
    setSelectedMembers((current) =>
      checked ? [...current, memberName] : current.filter((name) => name !== memberName)
    );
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
              <DialogTitle>{t("templates.create_project.title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            {result ? (
              <div className="space-y-2">
                <p className="text-body-sm-regular text-secondary">
                  {t("templates.create_project.applied", {
                    states: result.applied.states,
                    labels: result.applied.labels,
                    pages: result.applied.pages,
                  })}
                  {result.applied.members > 0 ? `，已加入 ${result.applied.members} 位成员` : ""}
                </p>
                {skippedItems.length > 0 && (
                  <p className="text-caption-md-regular text-tertiary">
                    {t("templates.create_project.skipped", { items: skippedItems.join("、") })}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <FormRow label={t("templates.create_project.name")}>
                  <InputGroup size="xl">
                    <Input
                      size="xl"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder={t("templates.settings.form.project.name.placeholder")}
                      aria-label={t("templates.create_project.name")}
                    />
                  </InputGroup>
                </FormRow>
                <FormRow label={t("templates.create_project.identifier")}>
                  <InputGroup size="xl">
                    <Input
                      size="xl"
                      value={identifier}
                      maxLength={12}
                      onChange={(event) => setIdentifier(event.target.value.toUpperCase())}
                      placeholder="M071"
                      aria-label={t("templates.create_project.identifier")}
                    />
                  </InputGroup>
                </FormRow>
                {templateMembers.length > 0 && (
                  <FormRow label="成员">
                    <div className="flex flex-col gap-1.5">
                      <p className="text-caption-md-regular text-tertiary">
                        选择要加入新项目的成员；不勾选的可以稍后在项目「成员」页添加。
                      </p>
                      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-md border border-subtle p-2">
                        {templateMembers.map((member) => (
                          <CheckboxField
                            key={member.name}
                            size="md"
                            label={member.position ? `${member.name}（${member.position}）` : member.name}
                            checked={selectedMembers.includes(member.name)}
                            onCheckedChange={(checked) => toggleMember(member.name, checked)}
                          />
                        ))}
                      </div>
                    </div>
                  </FormRow>
                )}
              </div>
            )}
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button variant="secondary" size="md" stretch="auto" label={t("common.cancel")} onClick={onClose} />
          {result ? (
            <Button variant="primary" size="md" stretch="auto" label={t("common.continue")} onClick={goToProject} />
          ) : (
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              label={t("templates.create_project.submit")}
              loading={isSubmitting}
              disabled={!name.trim() || !identifier.trim()}
              onClick={() => void handleSubmit()}
            />
          )}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
});
