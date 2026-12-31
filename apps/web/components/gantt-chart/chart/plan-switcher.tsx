/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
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
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { AddOutline, MoreHorizontalOutline } from "@makeplane/propel/icons";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";

/**
 * 计划切换器：内部 / 客户 / GPM 各是一份独立计划，点一下换的就是整张表。
 *
 * 客户计划的任务名和内部本来就不一样，所以这里不做标签或组合视图，只做切换。
 */
export const PlanSwitcher = observer(function PlanSwitcher() {
  const { workspaceSlug, projectId } = useParams();
  const { t } = useTranslation();
  const { getPlans, getActivePlanId, fetchPlans, setActivePlan, createPlan, renamePlan, deletePlan } = useProjectPlan();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!workspaceSlug || !projectId) return;
    void fetchPlans(String(workspaceSlug), String(projectId));
  }, [workspaceSlug, projectId, fetchPlans]);

  if (!workspaceSlug || !projectId) return null;

  const projectsPlans = getPlans(String(projectId));
  const activePlanId = getActivePlanId(String(projectId));
  const activePlan = projectsPlans.find((plan) => plan.id === activePlanId);
  const deletingPlan = projectsPlans.find((plan) => plan.id === deletingId) ?? null;

  const handleSelect = (planId: string) => {
    void setActivePlan(String(workspaceSlug), String(projectId), planId);
  };

  // 新增就是一份全新的空白计划：不预设「客户 / GPM」类型，也不复制任何行。
  // 建完立刻切过去并打开改名弹窗，用户马上能命名并往里加工作项。
  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const existingNames = new Set(projectsPlans.map((plan) => plan.name));
      let index = projectsPlans.length + 1;
      let name = t("plan.switcher.new_plan_name", { index });
      while (existingNames.has(name)) {
        index += 1;
        name = t("plan.switcher.new_plan_name", { index });
      }
      const plan = await createPlan(String(workspaceSlug), String(projectId), { name, kind: "custom" });
      setToast({ type: "success", title: t("plan.switcher.toasts.created", { name }) });
      if (plan?.id) {
        setDraftName(plan.name ?? name);
        setRenamingId(plan.id);
      }
    } catch (error) {
      setToast({
        type: "error",
        title: (error as { error?: string })?.error ?? t("plan.switcher.toasts.create_failed"),
      });
    } finally {
      setIsCreating(false);
    }
  };

  const commitRename = async () => {
    const name = draftName.trim();
    const target = renamingId;
    setRenamingId(null);
    if (!target || !name) return;
    setIsRenaming(true);
    try {
      await renamePlan(String(workspaceSlug), String(projectId), target, name);
    } catch {
      setToast({ type: "error", title: t("plan.switcher.toasts.rename_failed") });
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setIsDeleting(true);
    try {
      await deletePlan(String(workspaceSlug), String(projectId), deletingId);
      setDeletingId(null);
      setToast({ type: "success", title: t("plan.switcher.toasts.deleted") });
    } catch (error) {
      setToast({
        type: "error",
        title: (error as { error?: string })?.error ?? t("plan.switcher.toasts.delete_failed"),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex items-center gap-1">
      <Tabs value={activePlanId ?? ""} variant="contained" stretch="auto">
        <TabsList aria-label={t("plan.switcher.label")}>
          {projectsPlans.map((plan) => (
            <Tab key={plan.id} value={plan.id} label={plan.name} onClick={() => handleSelect(plan.id)} />
          ))}
        </TabsList>
      </Tabs>

      {activePlan && (
        <Menu>
          <MenuTrigger
            render={
              <IconButton
                variant="ghost"
                size="sm"
                aria-label={t("plan.switcher.actions")}
                icon={<Icon icon={MoreHorizontalOutline} />}
              />
            }
          />
          <MenuContent side="bottom" align="end">
            <MenuItem
              label={t("plan.switcher.rename")}
              onClick={() => {
                setDraftName(activePlan.name);
                setRenamingId(activePlan.id);
              }}
            />
            {!activePlan.is_default && (
              <MenuItem
                variant="danger"
                label={t("plan.switcher.delete", { name: activePlan.name })}
                onClick={() => setDeletingId(activePlan.id)}
              />
            )}
          </MenuContent>
        </Menu>
      )}

      <Tooltip label={t("plan.switcher.create")}>
        <IconButton
          variant="ghost"
          size="sm"
          aria-label={t("plan.switcher.create")}
          disabled={isCreating}
          icon={<Icon icon={AddOutline} />}
          onClick={() => void handleCreate()}
        />
      </Tooltip>

      <Dialog
        open={!!renamingId}
        onOpenChange={(open) => {
          if (!open) setRenamingId(null);
        }}
      >
        <DialogContent size="sm">
          <DialogMain>
            <DialogHeader>
              <DialogHeading>
                <DialogTitle>{t("plan.switcher.rename_title")}</DialogTitle>
              </DialogHeading>
            </DialogHeader>
            <DialogBody tabIndex={0}>
              <InputGroup size="xl">
                <Input
                  autoFocus
                  size="xl"
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void commitRename();
                  }}
                  placeholder={t("plan.switcher.name_placeholder")}
                  aria-label={t("plan.switcher.name_placeholder")}
                />
              </InputGroup>
            </DialogBody>
          </DialogMain>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              stretch="auto"
              label={t("common.cancel")}
              onClick={() => setRenamingId(null)}
            />
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              label={t("common.save_changes")}
              loading={isRenaming}
              disabled={!draftName.trim()}
              onClick={() => void commitRename()}
            />
          </DialogActions>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        isOpen={!!deletingPlan}
        handleClose={() => setDeletingId(null)}
        handleSubmit={() => handleDelete()}
        title={t("plan.switcher.delete_title", { name: deletingPlan?.name ?? "" })}
        content={t("plan.switcher.delete_description", { count: deletingPlan?.issue_count ?? 0 })}
        variant="danger"
        isSubmitting={isDeleting}
        primaryButtonText={{ default: t("common.delete"), loading: t("common.deleting") }}
      />
    </div>
  );
});
