/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { AddOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import type { TProjectPlanKind } from "@plane/types";
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";

const KIND_LABEL: Record<TProjectPlanKind, string> = {
  internal: "内部计划",
  client: "客户计划",
  gpm: "GPM 计划",
  custom: "自定义计划",
};

/**
 * 计划切换器：内部 / 客户 / GPM 各是一份独立计划，点一下换的就是整张表。
 *
 * 客户计划的任务名和内部本来就不一样，所以这里不做标签或组合视图，只做切换。
 */
export const PlanSwitcher = observer(function PlanSwitcher() {
  const { workspaceSlug, projectId } = useParams();
  const { getPlans, getActivePlanId, fetchPlans, setActivePlan, createPlan, renamePlan, deletePlan } = useProjectPlan();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!workspaceSlug || !projectId) return;
    void fetchPlans(String(workspaceSlug), String(projectId));
  }, [workspaceSlug, projectId, fetchPlans]);

  if (!workspaceSlug || !projectId) return null;

  const projectsPlans = getPlans(String(projectId));
  const activePlanId = getActivePlanId(String(projectId));
  const activePlan = projectsPlans.find((plan) => plan.id === activePlanId);

  const handleSelect = (planId: string) => {
    void setActivePlan(String(workspaceSlug), String(projectId), planId);
  };

  // 新增就是一份全新的空白计划：不预设「客户 / GPM」类型，也不复制任何行。
  // 建完立刻切过去并进入改名状态，用户马上能命名并往里加工作项。
  const handleCreate = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const existingNames = new Set(projectsPlans.map((plan) => plan.name));
      let index = projectsPlans.length + 1;
      let name = `新计划 ${index}`;
      while (existingNames.has(name)) {
        index += 1;
        name = `新计划 ${index}`;
      }
      const plan = await createPlan(String(workspaceSlug), String(projectId), { name, kind: "custom" });
      setToast({ type: "success", title: `已新建「${name}」` });
      if (plan?.id) {
        setDraftName(plan.name ?? name);
        setRenamingId(plan.id);
      }
    } catch (error) {
      setToast({
        type: "error",
        title: (error as { error?: string })?.error ?? "新建计划失败",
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
    try {
      await renamePlan(String(workspaceSlug), String(projectId), target, name);
    } catch {
      setToast({ type: "error", title: "改名失败" });
    }
  };

  const handleDelete = async (planId: string) => {
    try {
      await deletePlan(String(workspaceSlug), String(projectId), planId);
      setToast({ type: "success", title: "计划已删除" });
    } catch (error) {
      setToast({ type: "error", title: (error as { error?: string })?.error ?? "删除计划失败" });
    }
  };

  return (
    <div className="flex items-center gap-1 rounded-md border border-subtle bg-surface-2 p-0.5">
      {projectsPlans.map((plan) => {
        const isActive = plan.id === activePlanId;
        if (renamingId === plan.id) {
          return (
            <input
              key={plan.id}
              autoFocus
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(event) => {
                if (event.key === "Enter") void commitRename();
                if (event.key === "Escape") setRenamingId(null);
              }}
              className="w-24 rounded-sm border border-subtle bg-surface-1 px-2 py-1 text-caption-sm-regular text-primary outline-none"
            />
          );
        }
        return (
          <button
            key={plan.id}
            type="button"
            onClick={() => handleSelect(plan.id)}
            title={`${KIND_LABEL[plan.kind]} · ${plan.issue_count} 行`}
            className={`rounded-sm px-2 py-1 text-caption-sm-medium transition-colors ${
              isActive
                ? "bg-accent-primary/10 text-accent-primary"
                : "text-tertiary hover:bg-layer-1 hover:text-secondary"
            }`}
          >
            {plan.name}
          </button>
        );
      })}

      {activePlan && (
        <Menu>
          <MenuTrigger
            render={
              <button
                type="button"
                className="rounded-sm px-1.5 py-1 text-caption-sm-medium text-tertiary hover:bg-layer-1 hover:text-secondary"
                aria-label="计划操作"
              >
                ⋯
              </button>
            }
          />
          <MenuContent side="bottom" align="start">
            <MenuItem
              label="重命名"
              onClick={() => {
                setDraftName(activePlan.name);
                setRenamingId(activePlan.id);
              }}
            />
            {activePlan.is_default ? (
              <MenuItem label="默认计划不可删除" onClick={() => {}} />
            ) : (
              <MenuItem label={`删除「${activePlan.name}」及其行`} onClick={() => void handleDelete(activePlan.id)} />
            )}
          </MenuContent>
        </Menu>
      )}

      <button
        type="button"
        disabled={isCreating}
        onClick={() => void handleCreate()}
        title="新建计划"
        aria-label="新建计划"
        className="flex items-center rounded-sm px-1.5 py-1 text-tertiary transition-colors hover:bg-layer-1 hover:text-secondary disabled:cursor-not-allowed disabled:opacity-50"
      >
        <AddOutline className="size-3.5" />
      </button>
    </div>
  );
});
