/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { RefObject } from "react";
import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useTranslation } from "@plane/i18n";
// components
import type { IBlockUpdateData } from "@plane/types";
import { Row, ERowVariant } from "@plane/blocks/layout";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
import { MultipleSelectGroupAction } from "@/components/core/multiple-select";
// helpers
// hooks
import type { TSelectionHelper } from "@/hooks/use-multiple-select";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
// constants
import { GANTT_SELECT_GROUP, HEADER_HEIGHT, SIDEBAR_WIDTH } from "../constants";
import { PlanColumnsMenu } from "./plan-columns-menu";

type Props = {
  blockIds: string[];
  blockUpdateHandler: (block: any, payload: IBlockUpdateData) => void;
  canLoadMoreBlocks?: boolean;
  loadMoreBlocks?: () => void;
  ganttContainerRef: RefObject<HTMLDivElement | null>;
  enableReorder: boolean | ((blockId: string) => boolean);
  enableSelection: boolean | ((blockId: string) => boolean);
  sidebarToRender: (props: any) => React.ReactNode;
  title: string;
  selectionHelpers: TSelectionHelper;
  showAllBlocks?: boolean;
  isEpic?: boolean;
  showPredecessorColumn?: boolean;
};

export const GanttChartSidebar = observer(function GanttChartSidebar(props: Props) {
  const { t } = useTranslation();
  const {
    blockIds,
    blockUpdateHandler,
    enableReorder,
    enableSelection,
    sidebarToRender,
    loadMoreBlocks,
    canLoadMoreBlocks,
    ganttContainerRef,
    title,
    selectionHelpers,
    showAllBlocks = false,
    isEpic = false,
    showPredecessorColumn = false,
  } = props;

  const isGroupSelectionEmpty = selectionHelpers.isGroupSelected(GANTT_SELECT_GROUP) === "empty";
  const { workspaceSlug, projectId } = useParams();
  const { getFields, getColumns, saveColumns } = useProjectPlan();
  const currentProjectId = projectId ? String(projectId) : "";
  const fieldById: Record<string, { name: string }> = {};
  getFields(currentProjectId).forEach((field) => {
    fieldById[field.id] = field;
  });
  /** 名称列钉在最左（与 ClickUp 一致），其余列可拖拽换位。 */
  const orderedColumns = showPredecessorColumn
    ? getColumns(currentProjectId)
        .filter((column) => column.key !== "name" && column.visible)
        .map((column) => ({
          ...column,
          name:
            column.key === "predecessors"
              ? "前置任务"
              : column.key === "duration"
                ? t("common.duration")
                : (fieldById[column.key.split(":")[1]]?.name ?? "字段"),
        }))
    : [];

  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  const handleDropOn = async (targetKey: string) => {
    const sourceKey = draggingKey;
    setDraggingKey(null);
    if (!sourceKey || sourceKey === targetKey || !currentProjectId || !workspaceSlug) return;

    const columns = [...getColumns(currentProjectId)];
    const sourceIndex = columns.findIndex((column) => column.key === sourceKey);
    const targetIndex = columns.findIndex((column) => column.key === targetKey);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const [moved] = columns.splice(sourceIndex, 1);
    columns.splice(targetIndex, 0, moved);

    try {
      await saveColumns(String(workspaceSlug), currentProjectId, columns);
    } catch {
      setToast({ type: "error", title: "列顺序保存失败" });
    }
  };

  return (
    <Row
      // DO NOT REMOVE THE ID
      id="gantt-sidebar"
      className="sticky left-0 z-10 h-max min-h-full flex-shrink-0 border-r border-subtle-1 bg-surface-1"
      style={{
        width: `${SIDEBAR_WIDTH}px`,
      }}
      variant={ERowVariant.HUGGING}
    >
      <Row
        className="group/list-header sticky top-0 z-10 box-border flex flex-shrink-0 items-end justify-between gap-2 border-b border-subtle-1 bg-surface-1 pr-4 pb-2 text-body-xs-medium text-tertiary"
        style={{
          height: `${HEADER_HEIGHT}px`,
        }}
      >
        <div className={cn("flex items-center gap-2")}>
          {enableSelection && (
            <div className="absolute left-0.5 flex w-4 flex-shrink-0 items-center">
              <MultipleSelectGroupAction
                className={cn(
                  "pointer-events-none size-3.5 opacity-0 !outline-none group-hover/list-header:pointer-events-auto group-hover/list-header:opacity-100",
                  {
                    "pointer-events-auto opacity-100": !isGroupSelectionEmpty,
                  }
                )}
                groupID={GANTT_SELECT_GROUP}
                selectionHelpers={selectionHelpers}
              />
            </div>
          )}
          <h6>{title}</h6>
        </div>
        <div className="flex flex-shrink-0 items-center gap-2">
          {orderedColumns.map((column) => (
            <div
              key={column.key}
              draggable
              title={`${column.name}（拖拽调整列顺序）`}
              className={cn(
                "flex cursor-grab items-center overflow-hidden rounded-xs px-1 hover:bg-layer-transparent-hover active:cursor-grabbing",
                draggingKey === column.key && "opacity-50"
              )}
              style={{ width: `${column.width}px` }}
              onDragStart={(event) => {
                setDraggingKey(column.key);
                event.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDragEnd={() => setDraggingKey(null)}
              onDrop={(event) => {
                event.preventDefault();
                void handleDropOn(column.key);
              }}
            >
              <h6 className="truncate">{column.name}</h6>
            </div>
          ))}
          {showPredecessorColumn && <PlanColumnsMenu />}
        </div>
      </Row>

      <Row variant={ERowVariant.HUGGING} className="h-max min-h-full bg-surface-1">
        {sidebarToRender &&
          sidebarToRender({
            title,
            blockUpdateHandler,
            blockIds,
            enableReorder,
            enableSelection,
            canLoadMoreBlocks,
            ganttContainerRef,
            loadMoreBlocks,
            selectionHelpers,
            showAllBlocks,
            isEpic,
            showPredecessorColumn,
          })}
      </Row>
    </Row>
  );
});
