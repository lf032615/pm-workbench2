/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
// plane imports
import type { IGanttBlock, TIssue } from "@plane/types";
import { Row } from "@plane/blocks/layout";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
// components
import { MultipleSelectEntityAction } from "@/components/core/multiple-select";
import { IssueGanttSidebarBlock } from "@/components/issues/issue-layouts/gantt/blocks";
import { useIssueHierarchy } from "@/components/issues/issue-layouts/gantt/hierarchy-context";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useIssueStoreType } from "@/hooks/use-issue-layout-store";
import { useIssuesActions } from "@/hooks/use-issues-actions";
import { useMember } from "@/hooks/store/use-member";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import { useProjectState } from "@/hooks/store/use-project-state";
import type { TSelectionHelper } from "@/hooks/use-multiple-select";
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
// local imports
import { BLOCK_HEIGHT, GANTT_SELECT_GROUP } from "../../constants";
import { getPlanColumnAlign } from "../plan-columns";

// 左栏就地编辑：非日期字段直接打工作项接口；日期字段还要在写完后触发一次重排。
// 写完必须就地更新工作项缓存，否则时间轴上的条不会跟着动（过去是靠整页重取来"刷"出来的，代价是整张甘特闪一下）。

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
  const storeType = useIssueStoreType();
  const { updateIssue } = useIssuesActions(storeType);
  // store hooks
  const { updateActiveBlockId, isBlockActive, getNumberOfDaysFromPosition } = useTimeLineChartStore();
  const { childIdsByParent } = useIssueHierarchy();
  const { getIsIssuePeeked } = useIssueDetail();
  const { getStateById, getProjectStates, fetchProjectStates } = useProjectState();
  const { getUserDetails, getMemberIds, project: projectMemberStore } = useMember();
  const {
    getExpressionForSequence,
    getOutline,
    getConstraint,
    setConstraint,
    getTaskMode,
    setTaskMode,
    getMilestone,
    getDuration,
    setDuration,
    getConflictForSequence,
    savePredecessors,
    undoBatch,
    getColumns,
    getFields,
    getFieldValue,
    setFieldValue,
    fetchFieldLibrary,
    recalculate,
  } = useProjectPlan();
  // states
  const [isEditingPredecessors, setIsEditingPredecessors] = useState(false);
  const [predecessorDraft, setPredecessorDraft] = useState("");
  // 内联编辑先本地生效，等接口回来再以服务端数据为准，避免下拉框闪回旧值
  const [draftOverride, setDraftOverride] = useState<Partial<TIssue>>({});
  // 工期单元格：正在输入的天数，null 表示不在编辑态
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  const predecessorInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditingPredecessors) return;
    predecessorInputRef.current?.focus();
    predecessorInputRef.current?.select();
  }, [isEditingPredecessors]);

  const projectId = (block?.data as { project_id?: string } | undefined)?.project_id;
  const sequenceId = (block?.data as { sequence_id?: number } | undefined)?.sequence_id ?? 0;
  // 有子项 = 汇总行：日期由子项汇总、不能锁开始日（MS Project 自动计划口径）。
  const isSummaryRow = (childIdsByParent[block?.id ?? ""]?.length ?? 0) > 0;
  const planTaskMode = projectId ? getTaskMode(projectId, sequenceId) : "AUTO";
  // 手动计划的汇总行自己就有日期，日期格照旧可编辑。
  const isDerivedSummary = isSummaryRow && planTaskMode === "AUTO";

  const handleToggleTaskMode = async () => {
    if (!projectId || !workspaceSlug) return;
    const next = planTaskMode === "MANUAL" ? "AUTO" : "MANUAL";
    try {
      await setTaskMode(String(workspaceSlug), projectId, block.id, next);
      setToast({
        type: "success",
        title: next === "MANUAL" ? "已改为手动计划" : "已改回自动计划",
        message:
          next === "MANUAL" ? "这行的日期不再被依赖推动，父项也不按子项汇总" : "这行重新交给引擎排期，父项按子项汇总",
      });
    } catch (error) {
      setToast({
        type: "error",
        title: "计划模式未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    }
  };
  const predecessorExpression = projectId ? getExpressionForSequence(projectId, sequenceId) : "";
  const planConstraint = projectId ? getConstraint(projectId, sequenceId) : "ASAP";

  /** 工期单元格提交：开始日不动，完成日与后置由服务端按日历重算。 */
  const commitDuration = async () => {
    const next = durationDraft;
    setDurationDraft(null);
    if (!next || !projectId || !workspaceSlug) return;
    const days = Number.parseInt(next, 10);
    if (!Number.isFinite(days) || days < 1) {
      setToast({ type: "warning", title: "工期要是正整数天", message: "例如 3 表示 3 个工作日" });
      return;
    }
    if (days === duration) return;
    try {
      const result = await setDuration(String(workspaceSlug), projectId, block.id, days);
      const moved = new Set((result?.changes ?? []).map((change: { task_id: number }) => change.task_id));
      if (result?.conflicts?.length) {
        setToast({
          type: "warning",
          title: `${result.conflicts.length} 处依赖冲突`,
          message: result.conflicts[0]?.message,
        });
      } else if (moved.size > 1) {
        setToast({ type: "success", title: `已改为 ${days} 个工作日`, message: `连带调整了 ${moved.size - 1} 行日期` });
      }
    } catch (error) {
      setToast({
        type: "error",
        title: "工期未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    }
  };
  const rowConflict = projectId ? getConflictForSequence(projectId, sequenceId) : null;

  const handleToggleConstraint = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!projectId || !workspaceSlug) return;
    if (isDerivedSummary) {
      setToast({
        type: "warning",
        title: "汇总行不能锁定开始日",
        message: "它的日期由子项汇总，请锁具体的子项",
      });
      return;
    }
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

  // 左栏状态列要能就地改，先把项目状态列表拉齐。
  useEffect(() => {
    if (!projectId || !workspaceSlug || !showPredecessorColumn) return;
    if (getProjectStates(projectId)?.length) return;
    void fetchProjectStates(String(workspaceSlug), projectId).catch(() => undefined);
  }, [projectId, workspaceSlug, showPredecessorColumn, fetchProjectStates, getProjectStates]);

  // 责任人只列项目成员：后端会按 ProjectMember 过滤，非成员选了会被静默丢掉。
  useEffect(() => {
    if (!projectId || !workspaceSlug || !showPredecessorColumn) return;
    if (projectMemberStore.getProjectMemberFetchStatus(projectId)) return;
    void projectMemberStore.fetchProjectMembers(String(workspaceSlug), projectId).catch(() => undefined);
  }, [projectId, workspaceSlug, showPredecessorColumn, projectMemberStore]);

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

  /**
   * 左栏内联字段统一走这里：写接口的同时更新工作项缓存，时间轴上的条立刻跟着动；
   * 日期类再触发一次重排，重排结果由计划 store 就地写回，不再整页重取。
   */
  const handleInlinePatch = async (payload: Partial<TIssue>, fieldLabel: string, isDate = false) => {
    if (!projectId || !workspaceSlug) return;
    const snapshot = draftOverride;
    setDraftOverride((prev) => ({ ...prev, ...payload }));
    try {
      if (updateIssue) await updateIssue(projectId, block.id, payload);
      if (isDate) {
        await recalculate(String(workspaceSlug), projectId).catch(() => undefined);
      }
    } catch (error) {
      setDraftOverride(snapshot);
      setToast({
        type: "error",
        title: `「${fieldLabel}」保存失败`,
        message: (error as { error?: string })?.error ?? undefined,
      });
    }
  };

  const isBlockComplete = !!block?.start_date && !!block?.target_date;
  // 工期优先取服务端按这行日历算出的工作日数；条宽折算（24 小时一天）在有假期或任务日历时会偏，
  // 输入框按它当前值改天数就会"多一天/少一天"。
  const serverSequenceId = (block?.data as Partial<TIssue> | undefined)?.sequence_id;
  const serverDuration = projectId && serverSequenceId ? getDuration(projectId, serverSequenceId) : null;
  const widthDuration = isBlockComplete ? getNumberOfDaysFromPosition(block?.position?.width) : undefined;
  const duration = serverDuration ?? widthDuration;

  const issue = { ...(block.data as Partial<TIssue> & { id: string }), ...draftOverride };
  const issueState = issue.state_id ? getStateById(issue.state_id) : undefined;
  const assigneeNames = (issue.assignee_ids ?? [])
    .map((memberId) => getUserDetails(memberId)?.display_name)
    .filter((name): name is string => Boolean(name));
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
        <div className="flex h-full min-w-0 flex-grow items-center gap-0 truncate">
          <div className="min-w-0 flex-grow truncate pr-2 pl-1">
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
              const fieldLabel = column.key === "start_date" ? "开始日期" : "截止日期";
              if (isDerivedSummary) {
                return (
                  <div key={column.key} className={cellClass} style={widthStyle}>
                    <span
                      className={cn(
                        "h-6 w-full truncate px-1 text-body-xs-regular tabular-nums",
                        getPlanColumnAlign(column.key) === "right" ? "text-right" : "text-left",
                        raw ? "text-tertiary" : "text-placeholder"
                      )}
                      title={
                        raw
                          ? "汇总行：由子项汇总（最早开始 / 最晚完成），改子项的日期"
                          : "汇总行：子项都还没排日期，这里等子项排出来"
                      }
                    >
                      {raw ? String(raw).slice(0, 10) : "由子项汇总"}
                    </span>
                  </div>
                );
              }
              return (
                <div key={column.key} className={cellClass} style={widthStyle}>
                  <PlanDateCell
                    value={raw ? String(raw).slice(0, 10) : ""}
                    align={getPlanColumnAlign(column.key)}
                    onCommit={(next) =>
                      void handleInlinePatch({ [column.key]: next || null } as Partial<TIssue>, fieldLabel, true)
                    }
                  />
                </div>
              );
            }

            if (column.key === "assignees") {
              const projectMemberIds = projectId ? projectMemberStore.getProjectMemberIds(projectId, true) : null;
              const memberIds = projectMemberIds?.length ? projectMemberIds : getMemberIds();
              const first = assigneeNames[0];
              return (
                <div key={column.key} className={cellClass} style={widthStyle}>
                  <select
                    className={cn(
                      "h-6 w-full appearance-none truncate rounded-xs border border-transparent bg-transparent px-1 text-body-xs-regular outline-none hover:border-subtle focus:border-accent-strong",
                      first ? "text-secondary" : "text-tertiary"
                    )}
                    value={issue.assignee_ids?.[0] ?? ""}
                    title={assigneeNames.join("、")}
                    onChange={(event) =>
                      void handleInlinePatch(
                        { assignee_ids: event.target.value ? [event.target.value] : [] } as Partial<TIssue>,
                        "责任人"
                      )
                    }
                    onClick={(event) => event.stopPropagation()}
                  >
                    <option value="">—</option>
                    {memberIds.map((memberId) => (
                      <option key={memberId} value={memberId}>
                        {getUserDetails(memberId)?.display_name ?? memberId}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            if (column.key === "state") {
              const states = (projectId ? getProjectStates(projectId) : undefined) ?? [];
              return (
                <div key={column.key} className={cn(cellClass, "relative")} style={widthStyle}>
                  {issueState && (
                    <span
                      className="pointer-events-none absolute left-1 z-10 size-2 flex-shrink-0 rounded-full"
                      style={{ backgroundColor: issueState.color }}
                    />
                  )}
                  <select
                    className={cn(
                      "h-6 w-full appearance-none truncate rounded-xs border border-transparent bg-transparent pr-1 pl-4 text-body-xs-regular outline-none hover:border-subtle focus:border-accent-strong",
                      issueState ? "text-secondary" : "text-tertiary"
                    )}
                    value={issue.state_id ?? ""}
                    onChange={(event) =>
                      void handleInlinePatch({ state_id: event.target.value || null } as Partial<TIssue>, "状态")
                    }
                    onClick={(event) => event.stopPropagation()}
                  >
                    <option value="">—</option>
                    {states.map((state) => (
                      <option key={state.id} value={state.id}>
                        {state.name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            if (column.key === "priority") {
              return (
                <div key={column.key} className={cellClass} style={widthStyle}>
                  <select
                    className={cn(
                      "h-6 w-full appearance-none truncate rounded-xs border border-transparent bg-transparent px-1 text-body-xs-regular outline-none hover:border-subtle focus:border-accent-strong",
                      issue.priority && issue.priority !== "none" ? "text-secondary" : "text-tertiary"
                    )}
                    value={issue.priority ?? "none"}
                    onChange={(event) =>
                      void handleInlinePatch({ priority: event.target.value as TIssue["priority"] }, "优先级")
                    }
                    onClick={(event) => event.stopPropagation()}
                  >
                    {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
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
                      title={
                        rowConflict ? rowConflict.message : predecessorExpression || "点击填写前置任务，如 3FS+2D,5SS"
                      }
                      className={cn(
                        "max-w-full truncate rounded-xs px-1 py-0.5 text-right text-body-xs-regular hover:bg-layer-transparent-hover",
                        rowConflict ? "text-danger-primary" : predecessorExpression ? "text-secondary" : "text-tertiary"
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

            if (column.key === "task_mode") {
              const manual = planTaskMode === "MANUAL";
              return (
                <div key={column.key} className={cellClass} style={widthStyle}>
                  <button
                    type="button"
                    title={
                      manual
                        ? "手动计划：日期由人填，依赖只提示不推动；父项不按子项汇总。点击改回自动"
                        : "自动计划：日期由引擎按依赖排，父项按子项汇总。点击改为手动"
                    }
                    className={cn(
                      "max-w-full truncate rounded-xs px-1 py-0.5 text-body-xs-regular hover:bg-layer-transparent-hover",
                      manual ? "text-warning-primary" : "text-tertiary"
                    )}
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleToggleTaskMode();
                    }}
                  >
                    {manual ? "🖐 手动" : "⚙ 自动"}
                  </button>
                </div>
              );
            }

            if (column.key === "constraint") {
              const locked = planConstraint === "SNET";
              if (isDerivedSummary) {
                // 自动计划汇总行的开始日由子项汇总，锁它没有锚点可锁，写进去也不会生效。
                return (
                  <div key={column.key} className={cellClass} style={widthStyle}>
                    <span
                      className="flex max-w-full cursor-not-allowed items-center gap-1 truncate px-1 py-0.5 text-body-xs-regular text-placeholder"
                      title="汇总行的开始日由子项汇总，不能锁定；要锁请锁具体的子项"
                    >
                      <span aria-hidden>—</span>
                      <span className="truncate">自动</span>
                    </span>
                  </div>
                );
              }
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
              // 里程碑是零工期，写 0 天比按"一天宽的条"算 1 天更贴近 MS Project。
              const isMilestone = projectId ? getMilestone(projectId, sequenceId) : false;
              // 汇总行（自动计划）的工期由子项汇总，不接受输入；手动汇总行可以改。
              const durationEditable = !isMilestone && !isDerivedSummary && !!projectId && !!issue.start_date;
              return (
                <div key={column.key} className={cn(cellClass, "justify-end text-secondary")} style={widthStyle}>
                  {isMilestone ? (
                    <span>0 天</span>
                  ) : durationEditable ? (
                    <input
                      value={durationDraft ?? String(duration ?? "")}
                      onFocus={() => setDurationDraft(String(duration ?? ""))}
                      onChange={(event) => setDurationDraft(event.target.value.replace(/[^\d]/g, ""))}
                      onBlur={() => void commitDuration()}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void commitDuration();
                        }
                        if (event.key === "Escape") {
                          event.preventDefault();
                          setDurationDraft(null);
                        }
                      }}
                      onClick={(event) => event.stopPropagation()}
                      className="w-10 rounded-sm bg-transparent text-right tabular-nums outline-none hover:bg-layer-2 focus:bg-layer-2 focus:outline-none"
                      inputMode="numeric"
                      title="输入工作日天数后回车：开始日不动，完成日按日历重算"
                      aria-label="工期（工作日）"
                    />
                  ) : duration ? (
                    <span>{duration} 天</span>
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
 * 日期单元格：点开就是原生日期输入，选完即写，Esc 放弃。
 * 用 input 包住而不是自己拼弹层，滚动容器里也不会被裁掉。
 */
function PlanDateCell(props: { value: string; align?: string; onCommit: (next: string) => void }) {
  const { value, align = "left", onCommit } = props;
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) return;
    inputRef.current?.focus();
    // 原生日期控件支持 showPicker 时直接弹出日历
    try {
      inputRef.current?.showPicker?.();
    } catch {
      // 部分浏览器要求真实用户手势，忽略即可
    }
  }, [isEditing]);

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="date"
        className="h-6 w-full rounded-xs border border-subtle bg-surface-1 px-1 text-body-xs-regular text-primary outline-none focus:border-accent-strong"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setIsEditing(false);
          if (event.target.value !== value) onCommit(event.target.value);
        }}
        onBlur={() => setIsEditing(false)}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            setIsEditing(false);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setIsEditing(false);
          }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      title={value || "点击填写日期"}
      className={cn(
        "h-6 w-full truncate rounded-xs px-1 text-body-xs-regular tabular-nums hover:bg-layer-transparent-hover",
        align === "right" ? "text-right" : "text-left",
        value ? "text-secondary" : "text-tertiary"
      )}
      onClick={(event) => {
        event.stopPropagation();
        setDraft(value);
        setIsEditing(true);
      }}
    >
      {value || "—"}
    </button>
  );
}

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
