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

const CREATE_OPTIONS: { kind: TProjectPlanKind; label: string }[] = [
  { kind: "internal", label: "内部计划" },
  { kind: "client", label: "客户计划" },
  { kind: "gpm", label: "GPM 计划" },
  { kind: "custom", label: "自定义计划" },
];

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

  const handleCreate = async (kind: TProjectPlanKind) => {
    try {
      await createPlan(String(workspaceSlug), String(projectId), {
        name: KIND_LABEL[kind],
        kind,
      });
      setToast({ type: "success", title: `已新建「${KIND_LABEL[kind]}」` });
    } catch (error) {
      setToast({
        type: "error",
        title: (error as { error?: string })?.error ?? "新建计划失败",
      });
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

      <Menu>
        <MenuTrigger
          render={
            <button
              type="button"
              className="flex items-center rounded-sm px-1.5 py-1 text-tertiary hover:bg-layer-1 hover:text-secondary"
              aria-label="新建计划"
            >
              <AddOutline className="size-3.5" />
            </button>
          }
        />
        <MenuContent side="bottom" align="end">
          {CREATE_OPTIONS.map((option) => {
            const exists = projectsPlans.some((plan) => plan.kind === option.kind);
            // 内部/客户/GPM 各只留一份：重复建会让人分不清哪份是"正式那份"。
            if (exists && option.kind !== "custom") {
              return <MenuItem key={option.kind} label={`${option.label}（已有）`} onClick={() => {}} />;
            }
            return <MenuItem key={option.kind} label={option.label} onClick={() => void handleCreate(option.kind)} />;
          })}
        </MenuContent>
      </Menu>
    </div>
  );
});
