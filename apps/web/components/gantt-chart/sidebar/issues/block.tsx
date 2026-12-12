/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
// plane imports
import type { IGanttBlock } from "@plane/types";
import { Row } from "@plane/blocks/layout";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
// components
import { MultipleSelectEntityAction } from "@/components/core/multiple-select";
import { IssueGanttSidebarBlock } from "@/components/issues/issue-layouts/gantt/blocks";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import type { TSelectionHelper } from "@/hooks/use-multiple-select";
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
// local imports
import { BLOCK_HEIGHT, GANTT_SELECT_GROUP } from "../../constants";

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
  const { getExpressionForSequence, savePredecessors, undoBatch } = useProjectPlan();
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

  const isBlockComplete = !!block?.start_date && !!block?.target_date;
  const duration = isBlockComplete ? getNumberOfDaysFromPosition(block?.position?.width) : undefined;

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
          "group flex w-full items-center gap-2 bg-layer-transparent pr-4 hover:bg-layer-transparent-hover",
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
        <div className="flex h-full flex-grow items-center justify-between gap-2 truncate">
          <div className="flex-grow truncate">
            <IssueGanttSidebarBlock issueId={block.data.id} isEpic={isEpic} />
          </div>
          {showPredecessorColumn && (
            <div className="flex w-[96px] flex-shrink-0 items-center justify-end">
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
                  title={predecessorExpression || "点击填写前置任务，如 3FS+2D,5SS"}
                  className={cn(
                    "max-w-full truncate rounded-xs px-1 py-0.5 text-right text-body-xs-regular hover:bg-layer-transparent-hover",
                    predecessorExpression ? "text-secondary" : "text-tertiary"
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
          )}
          {duration && (
            <div className="flex-shrink-0 text-body-xs-regular text-secondary">
              <span>
                {duration} day{duration > 1 ? "s" : ""}
              </span>
            </div>
          )}
        </div>
      </Row>
    </div>
  );
});
