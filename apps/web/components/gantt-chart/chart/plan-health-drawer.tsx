/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { CloseOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useProjectPlan } from "@/hooks/store/use-project-plan";

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * 计划体检抽屉：把摘要行不一致、里程碑带工期、无日期、越过完工日、断线一次列全。
 * 和项目概览的「计划健康」卡片读同一个接口，两处结果必须一致。
 */
export const PlanHealthDrawer = observer(function PlanHealthDrawer({ open, onClose }: Props) {
  const { workspaceSlug, projectId } = useParams();
  const { getHealth, fetchHealth } = useProjectPlan();
  const health = projectId ? getHealth(String(projectId)) : null;

  useEffect(() => {
    if (!open || !workspaceSlug || !projectId) return;
    void fetchHealth(String(workspaceSlug), String(projectId)).catch(() => {
      setToast({ type: "error", title: "体检失败，请稍后再试" });
    });
  }, [open, workspaceSlug, projectId, fetchHealth]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const errors = health?.issues.filter((issue) => issue.level === "error") ?? [];
  const warnings = health?.issues.filter((issue) => issue.level === "warning") ?? [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="flex h-full w-[420px] max-w-[92vw] flex-col border-l border-subtle bg-surface-1 shadow-raised-200"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-subtle px-4 py-3">
          <span className="text-body-sm-medium text-primary">计划体检</span>
          <span className="text-caption-sm-regular text-tertiary">
            {health ? `${health.summary.errors} 处错误，${health.summary.warnings} 处提醒` : "检查中…"}
          </span>
          <div className="ml-auto">
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              aria-label="关闭"
              onClick={onClose}
              icon={<CloseOutline />}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {health && health.issues.length === 0 && (
            <div className="px-4 py-6 text-caption-sm-regular text-tertiary">
              没查出问题：{health.summary.tasks} 行任务、{health.summary.links} 条连线，其中 {health.summary.critical}{" "}
              行在关键路径上。
            </div>
          )}

          {[...errors, ...warnings].map((issue) => (
            <div
              key={`${issue.code}-${issue.sequence_id ?? 0}-${issue.message}`}
              className="flex flex-col gap-1 border-b border-subtle px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${issue.level === "error" ? "bg-danger-primary" : "bg-warning-primary"}`}
                />
                <span className="text-body-xs-medium text-primary">
                  {issue.wbs ? `${issue.wbs} ` : ""}
                  {issue.name || "计划整体"}
                </span>
                {issue.sequence_id && (
                  <span className="text-caption-sm-regular text-tertiary">#{issue.sequence_id}</span>
                )}
              </div>
              <span className="text-caption-sm-regular text-secondary">{issue.message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
