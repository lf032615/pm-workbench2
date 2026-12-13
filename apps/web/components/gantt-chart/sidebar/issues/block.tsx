/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
// plane imports
import type { IGanttBlock, TIssue } from "@plane/types";
import { Row } from "@plane/blocks/layout";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
// components
import { MultipleSelectEntityAction } from "@/components/core/multiple-select";
import { IssueGanttSidebarBlock } from "@/components/issues/issue-layouts/gantt/blocks";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useMember } from "@/hooks/store/use-member";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import { useProjectState } from "@/hooks/store/use-project-state";
import type { TSelectionHelper } from "@/hooks/use-multiple-select";
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
// local imports
import { BLOCK_HEIGHT, GANTT_SELECT_GROUP } from "../../constants";
import { getPlanColumnAlign } from "../plan-columns";

const PRIORITY_LABELS: Record<string, string> = {
  urgent: "紧急",
  high: "高",
  medium: "中",
  low: "低",
  none: "无",
};

type Props = {
  block: IGanttBlock;
  enableSelection: boolean;
  isDragging: boolean;
  selectionHelpers?: TSelectionHelper;
  isEpic?: boolean;
  workspaceSlug?: string;
  showPredecessorColumn?: boolean;
};

export const IssuesSidebarBlock = observer(function IssuesSidebarBlock(props: Props) {
  const { block, enableSelection, isDragging, selectionHelpers, isEpic = false, showPredecessorColumn = false } = props;
  const { workspaceSlug } = useParams();
  // store hooks
  const { updateActiveBlockId, isBlockActive, getNumberOfDaysFromPosition } = useTimeLineChartStore();
  const { getIsIssuePeeked } = useIssueDetail();
  const { getStateById } = useProjectState();
  const { getUserDetails } = useMember();
  const {
    getExpressionForSequence,
    getOutline,
    getConstraint,
    setConstraint,
    getConflictForSequence,
    savePredecessors,
    undoBatch,
    getColumns,
    getFields,
    getFieldValue,
    setFieldValue,
    fetchFieldLibrary,
  } = useProjectPlan();
  // states
  const [isEditingPredecessors, setIsEditingPredecessors] = useState(false);
  const [predecessorDraft, setPredecessorDraft] = useState("");
  const predecessorInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditingPredecessors) return;
    predecessorInputRef.current?.focus();
    predecessorInputRef.current?.select();
  }, [isEditingPredecessors]);

  const projectId = (block?.data as { project_id?: string } | undefined)?.project_id;
  const sequenceId = (block?.data as { sequence_id?: number } | undefined)?.sequence_id ?? 0;
  const predecessorExpression = projectId ? getExpressionForSequence(projectId, sequenceId) : "";
  const planConstraint = projectId ? getConstraint(projectId, sequenceId) : "ASAP";
  const rowConflict = projectId ? getConflictForSequence(projectId, sequenceId) : null;

  const handleToggleConstraint = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!projectId || !workspaceSlug) return;
    const next = planConstraint === "SNET" ? "ASAP" : "SNET";
    if (next === "SNET" && !issue.start_date) {
      setToast({ type: "warning", title: "先填开始日期", message: "没有开始日期就没有可锁的锚点" });
      return;
    }
    try {
      await setConstraint(String(workspaceSlug), projectId, block.id, next);
      setToast({
        type: "success",
        title: next === "SNET" ? "已锁定开始日" : "已解除锁定",
        message: next === "SNET" ? "依赖只能把它往后推，不会被拉早" : undefined,
      });
    } catch (error) {
      setToast({
        type: "error",
        title: "开始约束未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    }
  };

  useEffect(() => {
    if (!projectId || !workspaceSlug || !showPredecessorColumn) return;
    void fetchFieldLibrary(String(workspaceSlug), projectId).catch(() => undefined);
  }, [projectId, workspaceSlug, showPredecessorColumn, fetchFieldLibrary]);

  const orderedCells =
    showPredecessorColumn && projectId
      ? getColumns(projectId).filter((column) => column.key !== "name" && column.visible)
      : [];
  const fieldList = projectId ? getFields(projectId) : [];
  const fieldById: Record<string, (typeof fieldList)[number]> = {};
  fieldList.forEach((field) => {
    fieldById[field.id] = field;
  });

  const handleFieldCommit = async (fieldId: string, fieldName: string, next: unknown) => {
    if (!projectId || !workspaceSlug) return;
    try {
      await setFieldValue(String(workspaceSlug), projectId, block.id, fieldId, next);
    } catch (error) {
      setToast({
        type: "error",
        title: `「${fieldName}」保存失败`,
        message: (error as { error?: string })?.error ?? undefined,
      });
    }
  };

  const isBlockComplete = !!block?.start_date && !!block?.target_date;
  const duration = isBlockComplete ? getNumberOfDaysFromPosition(block?.position?.width) : undefined;

  const issue = block.data as Partial<TIssue> & { id: string };
  const issueState = issue.state_id ? getStateById(issue.state_id) : undefined;
  const assigneeNames = (issue.assignee_ids ?? [])
    .map((memberId) => getUserDetails(memberId)?.display_name)
    .filter((name): name is string => Boolean(name));
  const priorityLabel = PRIORITY_LABELS[issue.priority ?? ""] ?? "—";

  const handleSavePredecessors = async () => {
    const nextExpression = predecessorDraft.trim();
    setIsEditingPredecessors(false);

    if (!projectId || nextExpression === predecessorExpression) return;

    try {
      const result = await savePredecessors(String(workspaceSlug), projectId, block.id, nextExpression);
      const batchId = result.batch_id;
      setToast({
        type: "success",
        title: nextExpression ? "前置任务已更新" : "已清空前置任务",
        message: result.changes?.length ? `${result.changes.length} 项工作项日期已自动重排` : undefined,
        actionItems:
          batchId && workspaceSlug
            ? [{ label: "撤销", onClick: () => void undoBatch(String(workspaceSlug), projectId, batchId) }]
            : undefined,
      });
    } catch (error) {
      const detail = error as { error?: string; expression?: string[]; stale?: boolean };
      if (detail?.stale) {
        setToast({
          type: "warning",
          title: "计划已被他人修改，已刷新",
          message: "请确认最新排期后再改一次",
        });
        return;
      }
      setToast({
        type: "error",
        title: "前置任务格式有误",
        message: detail?.expression?.[0] ?? detail?.error ?? "示例：3FS+2D,5SS",
      });
    }
  };

  if (!block?.data) return null;

  const isIssueSelected = selectionHelpers?.getIsEntitySelected(block.id);
  const isIssueFocused = selectionHelpers?.getIsEntityActive(block.id);
  const isBlockHoveredOn = isBlockActive(block.id);

  return (
    <div
      className={cn("group/list-block", {
        "rounded-sm bg-layer-1": isDragging,
        "rounded-l-sm border border-r-0 border-accent-strong": getIsIssuePeeked(block.data.id),
        "border border-r-0 border-strong-1": isIssueFocused,
      })}
      onMouseEnter={() => updateActiveBlockId(block.id)}
      onMouseLeave={() => updateActiveBlockId(null)}
    >
      <Row
        className={cn(
          "group flex w-full items-center gap-2 bg-layer-transparent pr-7 hover:bg-layer-transparent-hover",
          {
            "bg-layer-transparent-hover": isBlockHoveredOn,
            "bg-accent-primary/5 hover:bg-accent-primary/10": isIssueSelected,
            "bg-accent-primary/10": isIssueSelected && isBlockHoveredOn,
          }
        )}
        style={{
          height: `${BLOCK_HEIGHT}px`,
        }}
      >
        {enableSelection && selectionHelpers && (
          <div className="absolute left-1 flex items-center gap-2">
            <MultipleSelectEntityAction
              className={cn(
                "pointer-events-none opacity-0 transition-opacity group-hover/list-block:pointer-events-auto group-hover/list-block:opacity-100",
                {
                  "pointer-events-auto opacity-100": isIssueSelected,
                }
              )}
              groupId={GANTT_SELECT_GROUP}
              id={block.id}
              selectionHelpers={selectionHelpers}
            />
          </div>
        )}
        <div className="flex h-full flex-grow items-center gap-0 truncate">
          <div className="flex-grow truncate pr-2">
            <IssueGanttSidebarBlock issueId={block.data.id} isEpic={isEpic} />
          </div>
          {orderedCells.map((column) => {
            const widthStyle = { width: `${column.width}px` };
            const cellClass = cn(
              "flex flex-shrink-0 items-center px-1 text-body-xs-regular",
              getPlanColumnAlign(column.key) === "right" ? "justify-end text-right" : "justify-start text-left"
            );

            if (column.key === "start_date" || column.key === "target_date") {
              const raw = column.key === "start_date" ? issue.start_date : issue.target_date;
              const text = raw ? String(raw).slice(0, 10) : "—";
              return (
                <div
                  key={column.key}
                  className={cn(cellClass, text === "—" ? "text-tertiary" : "text-secondary")}
                  style={widthStyle}
                >
                  <span className="truncate">{text}</span>
                </div>
              );
            }

            if (column.key === "assignees") {
              const first = assigneeNames[0];
              const label = first ? (assigneeNames.length > 1 ? `${first} +${assigneeNames.length - 1}` : first) : "—";
              return (
                <div
                  key={column.key}
                  className={cn(cellClass, first ? "text-secondary" : "text-tertiary")}
                  style={widthStyle}
                >
                  <span className="truncate" title={assigneeNames.join("、")}>
                    {label}
                  </span>
                </div>
              );
            }

            if (column.key === "state") {
              return (
                <div key={column.key} className={cellClass} style={widthStyle}>
                  {issueState ? (
                    <span className="flex min-w-0 items-center gap-1.5 text-secondary">
                      <span
                        className="size-2 flex-shrink-0 rounded-full"
                        style={{ backgroundColor: issueState.color }}
                      />
                      <span className="truncate" title={issueState.name}>
                        {issueState.name}
                      </span>
                    </span>
                  ) : (
                    <span className="text-tertiary">—</span>
                  )}
                </div>
              );
            }

            if (column.key === "priority") {
              return (
                <div
                  key={column.key}
                  className={cn(
                    cellClass,
                    issue.priority && issue.priority !== "none" ? "text-secondary" : "text-tertiary"
                  )}
                  style={widthStyle}
                >
                  <span className="truncate">{priorityLabel}</span>
                </div>
              );
            }

            if (column.key === "wbs") {
              const outlineNumber = projectId ? getOutline(projectId, sequenceId) : "";
              return (
                <div
                  key={column.key}
                  className={cn(cellClass, outlineNumber ? "text-tertiary tabular-nums" : "text-tertiary")}
                  style={widthStyle}
                  title={outlineNumber ? `WBS ${outlineNumber}` : "尚无大纲级别"}
                >
                  <span className="truncate">{outlineNumber || "—"}</span>
                </div>
              );
            }

            if (column.key === "predecessors") {
              return (
                <div key={column.key} className={cn(cellClass, "justify-end")} style={widthStyle}>
                  {isEditingPredecessors ? (
                    <input
                      ref={predecessorInputRef}
                      className="w-full rounded-xs border border-subtle bg-surface-1 px-1 py-0.5 text-right text-body-xs-regular text-primary outline-none focus:border-accent-strong"
                      value={predecessorDraft}
                      placeholder="3FS+2D"
                      onChange={(event) => setPredecessorDraft(event.target.value)}
                      onBlur={() => void handleSavePredecessors()}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleSavePredecessors();
                        }
                        if (event.key === "Escape") {
                          event.preventDefault();
                          setIsEditingPredecessors(false);
                        }
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      title={rowConflict ? rowConflict.message : predecessorExpression || "点击填写前置任务，如 3FS+2D,5SS"}
                      className={cn(
                        "max-w-full truncate rounded-xs px-1 py-0.5 text-right text-body-xs-regular hover:bg-layer-transparent-hover",
                        rowConflict
                          ? "text-danger-primary"
                          : predecessorExpression
                            ? "text-secondary"
                            : "text-tertiary"
                      )}
                      onClick={(event) => {
                        event.stopPropagation();
                        setPredecessorDraft(predecessorExpression);
                        setIsEditingPredecessors(true);
                      }}
                    >
                      {predecessorExpression || "—"}
                    </button>
                  )}
                </div>
              );
            }

            if (column.key === "constraint") {
              const locked = planConstraint === "SNET";
              return (
                <div key={column.key} className={cellClass} style={widthStyle}>
                  <button
                    type="button"
                    title={locked ? `开始日已锁定在 ${issue.start_date ?? ""}，点击解除` : "点击锁定当前开始日"}
                    className={cn(
                      "flex max-w-full items-center gap-1 truncate rounded-xs px-1 py-0.5 text-body-xs-regular hover:bg-layer-transparent-hover",
                      locked ? "text-warning-primary" : "text-tertiary"
                    )}
                    onClick={(event) => void handleToggleConstraint(event)}
                  >
                    <span aria-hidden>{locked ? "🔒" : "↔"}</span>
                    <span className="truncate">{locked ? "锁定" : "尽快"}</span>
                  </button>
                </div>
              );
            }

            if (column.key === "duration") {
              return (
                <div key={column.key} className={cn(cellClass, "justify-end text-secondary")} style={widthStyle}>
                  {duration ? (
                    <span>
                      {duration} day{duration > 1 ? "s" : ""}
                    </span>
                  ) : null}
                </div>
              );
            }

            if (!column.key.startsWith("field:") || !projectId) return null;
            const field = fieldById[column.key.split(":")[1]];
            if (!field) return null;

            return (
              <div key={column.key} className={cellClass} style={widthStyle}>
                <PlanFieldCell
                  type={field.field_type}
                  options={field.options}
                  value={getFieldValue(projectId, block.data.id, field.id)}
                  onCommit={(next) => handleFieldCommit(field.id, field.name, next)}
                />
              </div>
            );
          })}
        </div>
      </Row>
    </div>
  );
});

/**
 * 自定义字段单元格：点一下就地编辑，回车／失焦提交，Esc 放弃。
 * 下拉字段直接用原生 select，选中即写；都是图形内操作，不弹窗。
 */
function PlanFieldCell(props: {
  type: string;
  options: string[];
  value: unknown;
  onCommit: (next: unknown) => void | Promise<void>;
}) {
  const { type, options, value, onCommit } = props;
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [isEditing]);

  const commit = () => {
    setIsEditing(false);
    const trimmed = draft.trim();
    if (String(value ?? "") === trimmed) return;
    void onCommit(trimmed === "" ? null : trimmed);
  };

  if (type === "select") {
    return (
      <select
        className="h-6 w-full truncate rounded-xs border border-transparent bg-transparent px-1 text-body-xs-regular text-secondary outline-none hover:border-subtle focus:border-accent-strong"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => void onCommit(event.target.value || null)}
        onClick={(event) => event.stopPropagation()}
      >
        <option value="">—</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type={type === "number" ? "number" : type === "date" ? "date" : "text"}
        className="h-6 w-full rounded-xs border border-subtle bg-surface-1 px-1 text-body-xs-regular text-primary outline-none focus:border-accent-strong"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setIsEditing(false);
          }
        }}
      />
    );
  }

  const display = value === null || value === undefined || value === "" ? "—" : String(value);

  return (
    <button
      type="button"
      title={display}
      className={cn(
        "h-6 w-full truncate rounded-xs px-1 text-left text-body-xs-regular hover:bg-layer-transparent-hover",
        display === "—" ? "text-tertiary" : "text-secondary"
      )}
      onClick={(event) => {
        event.stopPropagation();
        setDraft(display === "—" ? "" : display);
        setIsEditing(true);
      }}
    >
      {display}
    </button>
  );
}
