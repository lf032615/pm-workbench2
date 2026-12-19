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
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { AddOutline, DeleteOutline } from "@makeplane/propel/icons";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { TextArea, TextAreaGroup } from "@makeplane/propel/components/text-area";
import { setToast } from "@plane/blocks/toast";
import { ISSUE_PRIORITY_FILTERS } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate, TWorkspaceTemplateType, TWorkspaceTemplateWritePayload } from "@plane/types";
// components
import { FormRow } from "@/components/core/form-row";
// services
import { TemplateService } from "@/services/template.service";

const templateService = new TemplateService();

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  /** Present when editing; absent when creating. */
  template?: IWorkspaceTemplate | null;
  /** Type of the template being created. */
  templateType?: TWorkspaceTemplateType;
  onSaved: (template: IWorkspaceTemplate) => void;
};

/**
 * Create / edit dialog for workspace templates.
 *
 * The type is decided by the entry point (the "create" menu picks work item or page), so it is not
 * a form field: a template never changes type after creation.
 */
export const TemplateFormDialog = function TemplateFormDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, template, templateType = "work_item", onSaved } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [defaultTitle, setDefaultTitle] = useState("");
  const [defaultContent, setDefaultContent] = useState("");
  const [priority, setPriority] = useState("none");
  const [projectMembers, setProjectMembers] = useState<{ name: string; position: string }[]>([]);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = !!template;
  const type = template?.template_type ?? templateType;
  const isWorkItem = type === "work_item";
  const isProject = type === "project";

  useEffect(() => {
    if (!isOpen) return;
    setName(template?.name ?? "");
    setDescription(template?.description ?? "");
    setDefaultTitle(template?.payload?.name ?? "");
    setDefaultContent(template?.payload?.description_html ?? "");
    setPriority(template?.payload?.priority ?? "none");
    setProjectMembers(
      (template?.payload?.members ?? []).map((member) => ({
        name: member.name ?? "",
        position: member.position ?? "",
      }))
    );
    setErrorKey(null);
  }, [isOpen, template]);

  const priorityOptions = ISSUE_PRIORITY_FILTERS.map((item) => ({
    value: item.key,
    label: t(item.titleTranslationKey),
  }));
  const priorityLabel = priorityOptions.find((option) => option.value === priority)?.label ?? "";

  const handleSubmit = async () => {
    if (!name.trim()) return setErrorKey(`templates.settings.form.${type}.template.name.validation.required`);

    setIsSubmitting(true);
    try {
      const body: TWorkspaceTemplateWritePayload = {
        template_type: type,
        name: name.trim(),
        description: description.trim(),
        payload: isProject
          ? {
              ...(template?.payload ?? {}),
              members: projectMembers
                .map((member) => ({ name: member.name.trim(), position: member.position.trim() }))
                .filter((member) => member.name),
            }
          : {
              name: defaultTitle.trim(),
              description_html: defaultContent,
              ...(isWorkItem ? { priority } : {}),
            },
      };
      const saved = isEditing
        ? await templateService.updateTemplate(workspaceSlug, template.id, body)
        : await templateService.createTemplate(workspaceSlug, body);
      onSaved(saved);
      setToast({
        type: "success",
        title: isEditing ? t("templates.toasts.update.success.title") : t("templates.toasts.create.success.title"),
      });
      onClose();
    } catch {
      setErrorKey("templates.list.errors.save_failed");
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
              <DialogTitle>
                {t(`templates.settings.form.${type}.button.${isEditing ? "update" : "create"}`)}
              </DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("common.name")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    type="text"
                    autoFocus
                    placeholder={t(`templates.settings.form.${type}.template.name.placeholder`)}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-label={t("common.name")}
                  />
                </InputGroup>
              </FormRow>

              <FormRow label={t("common.description")}>
                <TextAreaGroup resize="none">
                  <TextArea
                    size="xl"
                    surface="field"
                    autoResize
                    maxRows={4}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder={t(`templates.settings.form.${type}.template.description.placeholder`)}
                    aria-label={t("common.description")}
                  />
                </TextAreaGroup>
              </FormRow>

              {isProject ? (
                <FormRow label="模板成员" hint="从模板创建项目时可以勾选这里列出的成员加入新项目。">
                  <div className="flex flex-col gap-2">
                    {projectMembers.length === 0 ? (
                      <p className="text-caption-md-regular text-tertiary">还没有成员，点击下方按钮添加。</p>
                    ) : (
                      projectMembers.map((member, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <InputGroup size="xl">
                              <Input
                                size="xl"
                                value={member.name}
                                placeholder="姓名"
                                aria-label="成员姓名"
                                onChange={(event) =>
                                  setProjectMembers((rows) =>
                                    rows.map((row, rowIndex) =>
                                      rowIndex === index ? { ...row, name: event.target.value } : row
                                    )
                                  )
                                }
                              />
                            </InputGroup>
                          </div>
                          <div className="min-w-0 flex-1">
                            <InputGroup size="xl">
                              <Input
                                size="xl"
                                value={member.position}
                                placeholder="岗位"
                                aria-label="成员岗位"
                                onChange={(event) =>
                                  setProjectMembers((rows) =>
                                    rows.map((row, rowIndex) =>
                                      rowIndex === index ? { ...row, position: event.target.value } : row
                                    )
                                  )
                                }
                              />
                            </InputGroup>
                          </div>
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            icon={<Icon icon={DeleteOutline} />}
                            aria-label="移除成员"
                            onClick={() =>
                              setProjectMembers((rows) => rows.filter((_, rowIndex) => rowIndex !== index))
                            }
                          />
                        </div>
                      ))
                    )}
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        stretch="auto"
                        label="添加成员"
                        icon={<Icon icon={AddOutline} />}
                        onClick={() => setProjectMembers((rows) => [...rows, { name: "", position: "" }])}
                      />
                    </div>
                  </div>
                </FormRow>
              ) : (
                <>
                  <FormRow label={t("templates.list.fields.default_title")}>
                    <InputGroup size="xl">
                      <Input
                        size="xl"
                        type="text"
                        placeholder={t(`templates.settings.form.${type}.name.placeholder`)}
                        value={defaultTitle}
                        onChange={(event) => setDefaultTitle(event.target.value)}
                        aria-label={t("templates.list.fields.default_title")}
                      />
                    </InputGroup>
                  </FormRow>

                  {isWorkItem && (
                    <FormRow label={t("common.priority")}>
                      <Select<string>
                        items={priorityOptions}
                        value={priority}
                        onValueChange={(value) => setPriority(value ?? "none")}
                      >
                        <SelectTrigger size="md" variant="ghost" placeholder={priorityLabel} />
                        <SelectContent side="bottom" align="start">
                          <SelectList>
                            {priorityOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
                            ))}
                          </SelectList>
                        </SelectContent>
                      </Select>
                    </FormRow>
                  )}

                  <FormRow label={t("templates.list.fields.default_content")}>
                    <TextAreaGroup resize="none">
                      <TextArea
                        size="xl"
                        surface="field"
                        autoResize
                        maxRows={10}
                        value={defaultContent}
                        onChange={(event) => setDefaultContent(event.target.value)}
                        placeholder={t("templates.list.fields.default_content")}
                        aria-label={t("templates.list.fields.default_content")}
                      />
                    </TextAreaGroup>
                  </FormRow>
                </>
              )}

              {errorKey && (
                <div className="rounded-md bg-danger-subtle px-3 py-2 text-body-xs-regular text-danger-primary">
                  {t(errorKey)}
                </div>
              )}
            </div>
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button variant="secondary" size="md" stretch="auto" label={t("common.cancel")} onClick={onClose} />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={isEditing ? t("common.save") : t("templates.settings.create_template.label")}
            loading={isSubmitting}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
};
