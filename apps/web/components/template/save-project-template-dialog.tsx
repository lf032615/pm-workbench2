/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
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
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
// components
import { FormRow } from "@/components/core/form-row";
// hooks
import { useProject } from "@/hooks/store/use-project";
// services
import { TemplateService } from "@/services/template.service";

const templateService = new TemplateService();

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  onSaved: () => void;
};

/**
 * Snapshots one of the workspace projects into a project template.
 *
 * The picker is a plain menu over the joined projects — the template only needs a
 * source project, everything else is derived server-side.
 */
export const SaveProjectTemplateDialog = observer(function SaveProjectTemplateDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, onSaved } = props;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { joinedProjectIds, getProjectById } = useProject();
  // states
  const [projectId, setProjectId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const projects = (joinedProjectIds ?? []).map((id) => getProjectById(id)).filter((project) => !!project);
  const selectedProject = projectId ? getProjectById(projectId) : undefined;

  useEffect(() => {
    if (!isOpen) return;
    setProjectId(null);
    setName("");
  }, [isOpen]);

  const handleSubmit = async () => {
    if (!projectId) return;
    setIsSubmitting(true);
    try {
      await templateService.saveTemplateFromProject(workspaceSlug, {
        project_id: projectId,
        name: name.trim() || `${selectedProject?.name ?? ""} 模板`,
      });
      setToast({ type: "success", title: t("templates.save_from_project.toast") });
      onSaved();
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
              <DialogTitle>{t("templates.save_from_project.title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            <div className="space-y-4">
              <FormRow label={t("templates.save_from_project.project")}>
                <Menu>
                  <MenuTrigger
                    render={
                      <Button
                        variant="secondary"
                        size="md"
                        stretch="full"
                        label={selectedProject?.name ?? t("templates.save_from_project.project")}
                      />
                    }
                  />
                  <MenuContent side="bottom" align="start">
                    {projects.map((project) => (
                      <MenuItem
                        key={project!.id}
                        label={project!.name}
                        selected={project!.id === projectId}
                        onClick={() => setProjectId(project!.id)}
                      />
                    ))}
                  </MenuContent>
                </Menu>
              </FormRow>
              <FormRow label={t("common.name")} hint={t("templates.save_from_project.description")}>
                <InputGroup size="xl">
                  <Input
                    size="xl"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("templates.settings.form.project.template.name.placeholder")}
                    aria-label={t("common.name")}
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
            label={t("templates.save_from_project.submit")}
            loading={isSubmitting}
            disabled={!projectId}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
});
