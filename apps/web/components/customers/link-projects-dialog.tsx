/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { mutate as globalMutate } from "swr";
// plane imports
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
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
// hooks
import { useProject } from "@/hooks/store/use-project";
// services
import { ProjectService } from "@/services/project/project.service";

const projectService = new ProjectService();

type Props = {
  isOpen: boolean;
  onClose: () => void;
  workspaceSlug: string;
  customerId: string;
  /** Projects currently rolled up into this customer. */
  linkedProjectIds: string[];
  onSaved: () => void;
};

export const LinkProjectsDialog = observer(function LinkProjectsDialog(props: Props) {
  const { isOpen, onClose, workspaceSlug, customerId, linkedProjectIds, onSaved } = props;
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { workspaceProjectIds, getProjectById } = useProject();
  // states
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(linkedProjectIds);
  }, [isOpen, linkedProjectIds]);

  const toggleProject = (projectId: string, checked: boolean) => {
    setSelectedIds((current) => (checked ? [...current, projectId] : current.filter((id) => id !== projectId)));
  };

  const handleSubmit = async () => {
    const changedProjectIds = (workspaceProjectIds ?? []).filter(
      (projectId) => linkedProjectIds.includes(projectId) !== selectedIds.includes(projectId)
    );
    if (changedProjectIds.length === 0) return onClose();

    setIsSubmitting(true);
    try {
      await Promise.all(
        changedProjectIds.map((projectId) =>
          projectService.updateProject(workspaceSlug, projectId, {
            customer: selectedIds.includes(projectId) ? customerId : null,
          })
        )
      );
      // 关联/解绑会改变客户列表上的项目计数，跨页失效该缓存
      void globalMutate((key) => typeof key === "string" && key.startsWith(`CUSTOMERS_${workspaceSlug}`));
      onSaved();
      onClose();
    } catch {
      setToast({ type: "error", title: t("customer.errors.link_failed") });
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
              <DialogTitle>{t("customer.link_projects_title")}</DialogTitle>
            </DialogHeading>
          </DialogHeader>
          <DialogBody tabIndex={0}>
            {(workspaceProjectIds ?? []).length === 0 ? (
              <p className="text-body-sm-regular text-tertiary">{t("customer.empty.no_projects_to_link")}</p>
            ) : (
              <div className="flex flex-col gap-1">
                {(workspaceProjectIds ?? []).map((projectId) => {
                  const project = getProjectById(projectId);
                  if (!project) return null;
                  return (
                    <CheckboxField
                      key={projectId}
                      size="md"
                      label={project.name}
                      checked={selectedIds.includes(projectId)}
                      onCheckedChange={(checked) => toggleProject(projectId, checked)}
                    />
                  );
                })}
              </div>
            )}
          </DialogBody>
        </DialogMain>
        <DialogActions>
          <Button variant="secondary" size="md" stretch="auto" label={t("customer.actions.cancel")} onClick={onClose} />
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("customer.actions.save")}
            loading={isSubmitting}
            onClick={() => void handleSubmit()}
          />
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
});
