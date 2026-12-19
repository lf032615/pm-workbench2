/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Button } from "@makeplane/propel/components/button";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { CloseOutline } from "@makeplane/propel/icons";
import type { IPlanBatch, IPlanBatchDateEntry, IPlanBatchFieldEntry } from "@plane/types";
import { setToast } from "@plane/blocks/toast";
import { useProjectPlan } from "@/hooks/store/use-project-plan";

/** 批次类型 → 人话。后端 kind 是写入路径的名字，不该直接摊给用户。 */
const KIND_LABELS: Record<string, string> = {
  dependency: "改依赖",
  dependency_create: "新增连线",
  dependency_delete: "删除连线",
  duration_update: "改工期",
  constraint: "改开始日约束",
  task_mode: "改计划模式",
  milestone: "改里程碑",
  expression: "改前置任务",
  recalculate: "整项目重算",
};

const FIELD_LABELS: Record<string, string> = {
  plan_constraint: "开始日约束",
  plan_task_mode: "计划模式",
  is_milestone: "里程碑",
};

const CONSTRAINT_LABELS: Record<string, string> = {
  ASAP: "越早越好",
  SNET: "不得早于",
};

const MODE_LABELS: Record<string, string> = {
  AUTO: "自动",
  MANUAL: "手动",
};

const formatDay = (value?: string | null) => {
  if (!value) return "空";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatTime = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(
    date.getHours()
  ).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

const fieldValueText = (field: string, value: unknown) => {
  if (field === "plan_constraint") return CONSTRAINT_LABELS[String(value)] ?? String(value ?? "空");
  if (field === "plan_task_mode") return MODE_LABELS[String(value)] ?? String(value ?? "空");
  if (field === "is_milestone") return value ? "是" : "否";
  return String(value ?? "空");
};

const dateEntryLine = (entry: IPlanBatchDateEntry) => {
  const movedStart = entry.old_start !== entry.new_start;
  const movedFinish = entry.old_finish !== entry.new_finish;
  const parts: string[] = [];
  if (movedStart) parts.push(`开始 ${formatDay(entry.old_start)} → ${formatDay(entry.new_start)}`);
  if (movedFinish) parts.push(`完成 ${formatDay(entry.old_finish)} → ${formatDay(entry.new_finish)}`);
  return parts.length > 0 ? parts.join("，") : "日期未变";
};

const fieldEntryLine = (entry: IPlanBatchFieldEntry) =>
  `${FIELD_LABELS[entry.field] ?? entry.field}：${fieldValueText(entry.field, entry.before)} → ${fieldValueText(
    entry.field,
    entry.after
  )}`;

const BatchRow = observer(function BatchRow(props: {
  batch: IPlanBatch;
  onUndo: (batch: IPlanBatch) => Promise<void>;
  undoing: boolean;
}) {
  const { batch, onUndo, undoing } = props;
  const visible = batch.entries.slice(0, 6);
  const hidden = batch.entries.length - visible.length;

  return (
    <div className="flex flex-col gap-2 border-b border-subtle px-4 py-3">
      <div className="flex items-center gap-2">
        <span className="text-body-xs-medium text-primary">{KIND_LABELS[batch.kind] ?? batch.kind}</span>
        <span className="text-caption-sm-regular text-tertiary">{formatTime(batch.created_at)}</span>
        {batch.created_by && <span className="text-caption-sm-regular text-tertiary">· {batch.created_by}</span>}
        <div className="ml-auto flex items-center gap-2">
          {batch.undone ? (
            <span className="text-caption-sm-regular text-tertiary">已撤销</span>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              stretch="auto"
              label={undoing ? "撤销中…" : "撤销"}
              disabled={undoing}
              onClick={() => void onUndo(batch)}
            />
          )}
        </div>
      </div>

      {visible.map((entry) => (
        <div key={`${entry.kind}-${entry.sequence_id ?? 0}-${entry.name}`} className="flex flex-col gap-0.5">
          <span className="text-caption-sm-regular text-secondary">
            {entry.sequence_id ? `#${entry.sequence_id}` : "#—"} {entry.name}
          </span>
          <span className="text-caption-sm-regular text-tertiary">
            {entry.kind === "dates" ? dateEntryLine(entry) : fieldEntryLine(entry)}
          </span>
        </div>
      ))}

      {hidden > 0 && <span className="text-caption-sm-regular text-tertiary">另有 {hidden} 行改动未展开</span>}

      {(batch.added_edges > 0 || batch.removed_edges > 0) && (
        <span className="text-caption-sm-regular text-tertiary">
          {batch.added_edges > 0 && `新增 ${batch.added_edges} 条连线`}
          {batch.added_edges > 0 && batch.removed_edges > 0 && "，"}
          {batch.removed_edges > 0 && `删除 ${batch.removed_edges} 条连线`}
        </span>
      )}

      {batch.entries.length === 0 && batch.added_edges === 0 && batch.removed_edges === 0 && (
        <span className="text-caption-sm-regular text-tertiary">这批没有留下可对比的改动</span>
      )}
    </div>
  );
});

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * 计划变更记录：右侧抽屉，倒序列出最近 30 批写入，可单批撤销。
 * 放在项目计划视图里而不是工作区级——它读的是这一个项目的排期写入。
 */
export const PlanHistoryDrawer = observer(function PlanHistoryDrawer({ open, onClose }: Props) {
  const { workspaceSlug, projectId } = useParams();
  const { getBatches, fetchBatches, undoBatch, getPlans, getActivePlanId } = useProjectPlan();
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const batches = projectId ? getBatches(String(projectId)) : [];
  const activePlanId = projectId ? getActivePlanId(String(projectId)) : undefined;
  const activePlanName = projectId
    ? getPlans(String(projectId)).find((plan) => plan.id === activePlanId)?.name
    : undefined;

  useEffect(() => {
    if (!open || !workspaceSlug || !projectId) return;
    void fetchBatches(String(workspaceSlug), String(projectId), true).catch(() => {
      setToast({ type: "error", title: "读取变更记录失败" });
    });
  }, [open, workspaceSlug, projectId, activePlanId, fetchBatches]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleUndo = async (batch: IPlanBatch) => {
    if (!workspaceSlug || !projectId) return;
    setUndoingId(batch.batch_id);
    try {
      await undoBatch(String(workspaceSlug), String(projectId), batch.batch_id);
      setToast({ type: "success", title: "已撤销这批改动" });
    } catch (error) {
      const message =
        typeof error === "object" && error !== null && "error" in error
          ? String((error as { error?: unknown }).error)
          : "撤销失败";
      setToast({ type: "error", title: message });
    } finally {
      setUndoingId(null);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="flex h-full w-[420px] max-w-[92vw] flex-col border-l border-subtle bg-surface-1 shadow-raised-200"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-subtle px-4 py-3">
          <span className="text-body-sm-medium text-primary">计划变更记录</span>
          <span className="text-caption-sm-regular text-tertiary">
            {activePlanName ? `${activePlanName} · ` : ""}最近 30 批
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
          {batches.length === 0 ? (
            <div className="px-4 py-6 text-caption-sm-regular text-tertiary">
              还没有变更记录。拖日期、改工期、连依赖都会记一批。
            </div>
          ) : (
            batches.map((batch) => (
              <BatchRow key={batch.batch_id} batch={batch} onUndo={handleUndo} undoing={undoingId === batch.batch_id} />
            ))
          )}
        </div>
      </div>
    </div>
  );
});
