/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { RefObject } from "react";
import { useState, useRef } from "react";
import { useEffect } from "react";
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
// hooks
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
// constants
import { GANTT_SELECT_GROUP, HEADER_HEIGHT, SIDEBAR_WIDTH } from "../constants";
import { getPlanColumnAlign, getPlanColumnLabel, getPlanSidebarWidth } from "./plan-columns";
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
  const { getFields, getColumns, saveColumns, patchColumnWidth, fetchFieldValues } = useProjectPlan();
  const { setSidebarWidth } = useTimeLineChartStore();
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
          name: getPlanColumnLabel(column.key, t, fieldById[column.key.split(":")[1]]?.name),
        }))
    : [];

  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  // 列宽拖拽：按下右缘 → 本地即时改宽（表头与行共用 store，一起动）→ 松手才落库。
  const [resizingKey, setResizingKey] = useState<string | null>(null);
  const resizeRef = useRef<{ key: string; startX: number; startWidth: number } | null>(null);

  const handleResizeStart = (event: React.MouseEvent, key: string, startWidth: number) => {
    event.preventDefault();
    event.stopPropagation();
    if (!currentProjectId) return;

    resizeRef.current = { key, startX: event.clientX, startWidth };
    setResizingKey(key);

    const handleMove = (moveEvent: MouseEvent) => {
      const state = resizeRef.current;
      if (!state) return;
      const next = Math.min(480, Math.max(48, state.startWidth + (moveEvent.clientX - state.startX)));
      patchColumnWidth(currentProjectId, state.key, next);
    };

    const handleUp = () => {
      document.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseup", handleUp);
      resizeRef.current = null;
      setResizingKey(null);
      const columns = currentProjectId ? getColumns(currentProjectId) : [];
      if (!currentProjectId || !workspaceSlug || !columns.length) return;
      void saveColumns(String(workspaceSlug), currentProjectId, columns).catch(() =>
        setToast({ type: "error", title: "列宽保存失败" })
      );
    };

    document.addEventListener("mousemove", handleMove);
    document.addEventListener("mouseup", handleUp);
  };

  // 容器宽度：左栏最多占到它的 55%，再多就得让出时间轴。
  const [containerWidth, setContainerWidth] = useState(0);
  useEffect(() => {
    const element = ganttContainerRef?.current;
    if (!element) return;
    const update = () => setContainerWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ganttContainerRef]);

  // 左栏宽度跟着开启的列走：列多了整体加宽，而不是把内容画到右侧时间轴上；
  // 超过容器 55% 就不再变宽，改由左栏内部横向滚动，保证时间轴始终够用。
  const desiredWidth = showPredecessorColumn ? getPlanSidebarWidth(orderedColumns, SIDEBAR_WIDTH) : SIDEBAR_WIDTH;
  const maxWidth = containerWidth ? Math.max(SIDEBAR_WIDTH, Math.floor(containerWidth * 0.55)) : desiredWidth;
  const sidebarWidth = Math.min(desiredWidth, maxWidth);
  const isColumnAreaScrollable = desiredWidth > sidebarWidth;

  useEffect(() => {
    setSidebarWidth(sidebarWidth);
  }, [sidebarWidth, setSidebarWidth]);

  // 一次把本屏工作项的字段值拉齐：单元格只读缓存，避免每行各发一次请求。
  const issueIdsKey = blockIds.join(",");
  useEffect(() => {
    if (!showPredecessorColumn || !workspaceSlug || !currentProjectId || !issueIdsKey) return;
    void fetchFieldValues(String(workspaceSlug), currentProjectId, issueIdsKey.split(",")).catch(() => undefined);
  }, [issueIdsKey, showPredecessorColumn, workspaceSlug, currentProjectId, fetchFieldValues]);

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
      className="sticky left-0 z-10 h-max min-h-full flex-shrink-0 overflow-hidden border-r border-subtle-1 bg-surface-1"
      style={{
        width: `${sidebarWidth}px`,
      }}
      variant={ERowVariant.HUGGING}
    >
      {/* 列多到超过容器 55% 时，在栏内横向滚动，而不是画到时间轴上。
          overflow-y: clip 让这一层不成为纵向滚动容器，表头 sticky 仍然相对 #gantt-container 生效。 */}
      <div
        className={cn(
          "h-max min-h-full w-full",
          isColumnAreaScrollable && "horizontal-scrollbar overflow-x-auto overflow-y-clip"
        )}
      >
        <div className="h-max min-h-full bg-surface-1" style={{ minWidth: `${desiredWidth}px` }}>
          <Row
            className="group/list-header sticky top-0 z-20 box-border flex flex-shrink-0 items-end justify-between gap-2 border-b border-subtle-1 bg-surface-1 pb-2 text-body-xs-medium text-tertiary"
            style={{
              height: `${HEADER_HEIGHT}px`,
            }}
          >
            <div className={cn("flex min-w-0 flex-1 items-center gap-2")}>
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
              <h6 className="min-w-0 truncate">{title}</h6>
            </div>
            <div className="flex flex-shrink-0 items-center gap-0">
              {orderedColumns.map((column) => (
                <div
                  key={column.key}
                  draggable={resizingKey !== column.key}
                  title={`${column.name}（拖拽调整列顺序，拖右缘调宽）`}
                  className={cn(
                    "relative flex cursor-grab items-center gap-1 overflow-hidden rounded-xs px-1 hover:bg-layer-transparent-hover active:cursor-grabbing",
                    getPlanColumnAlign(column.key) === "right" ? "justify-end text-right" : "justify-start text-left",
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
                  {/* 右缘调宽手柄：与列换位的拖拽分开，按下时阻止父级开始拖动 */}
                  <span
                    role="separator"
                    aria-label={`调整「${column.name}」列宽`}
                    className={cn(
                      "absolute -right-1 top-0 h-full w-2 cursor-col-resize select-none",
                      resizingKey === column.key && "bg-accent-primary/40"
                    )}
                    onMouseDown={(event) => handleResizeStart(event, column.key, column.width)}
                    onDragStart={(event) => event.preventDefault()}
                  />
                </div>
              ))}
            </div>
            {/* “＋”贴在可视右缘（横向滚动时也不跑走）：底色不透明，避免和滑到下面的列标题叠字 */}
            <div className="sticky right-1 z-30 flex w-7 flex-shrink-0 items-center justify-center bg-surface-1">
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
        </div>
      </div>
    </Row>
  );
});
