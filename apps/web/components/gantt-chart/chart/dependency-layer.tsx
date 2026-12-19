/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import type { IGanttBlock } from "@plane/types";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
// local imports
import { BLOCK_HEIGHT } from "../constants";
import {
  buildPath,
  PORT_OFFSET,
  PORT_RADIUS,
  relationFromDrop,
  relationPath,
  STUB,
  type TBarBox,
  type TPortEnd,
} from "./dependency-path";

type TDragState = {
  sourceBlockId: string;
  sourceIssueId: string;
  end: TPortEnd;
  originX: number;
  originY: number;
  x: number;
  y: number;
};

/** 连线上的就地编辑条：只留一个删除按钮，改关系类型／Lag 走左栏「前置任务」单元格。 */
type TEdgeEditor = {
  dependencyId: string;
  x: number;
  y: number;
};

export const GanttDependencyLayer = observer(function GanttDependencyLayer() {
  const { workspaceSlug, projectId } = useParams();
  const { blockIds, getBlockById } = useTimeLineChartStore();
  const { fetchPlan, createDependency, removeDependency, undoBatch, getDependencies, isDependencyConflicted } =
    useProjectPlan();
  // refs
  const layerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<TDragState | null>(null);
  const editorHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // states
  const [editor, setEditor] = useState<TEdgeEditor | null>(null);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);
  const [drag, setDrag] = useState<TDragState | null>(null);

  const slug = workspaceSlug?.toString();
  const currentProjectId = projectId?.toString();
  const dependencies = currentProjectId ? getDependencies(currentProjectId) : [];

  // 每次渲染按当前 position 重算，不做 memo：拖动后 block.position 变了，
  // 依赖 memo 依赖项（blockIds/getBlockById）却不变，端口和连线就会留在旧坐标。
  const boxes = new Map<string, TBarBox>();
  (blockIds ?? []).forEach((blockId, index) => {
    const block: IGanttBlock | undefined = getBlockById(blockId);
    const position = block?.position;
    if (!block?.data || !position) return;

    boxes.set(blockId, {
      blockId,
      issueId: block.id,
      sequenceId: (block.data as { sequence_id?: number }).sequence_id ?? 0,
      left: position.marginLeft,
      right: position.marginLeft + position.width,
      centerY: index * BLOCK_HEIGHT + BLOCK_HEIGHT / 2,
    });
  });

  const boxBySequence = new Map<number, TBarBox>();
  boxes.forEach((box) => boxBySequence.set(box.sequenceId, box));

  // 监听器只注册一次，通过 ref 读最新几何，避免每帧重挂 document 事件
  const boxesRef = useRef(boxes);
  boxesRef.current = boxes;

  useEffect(() => {
    if (!slug || !currentProjectId) return;
    void fetchPlan(slug, currentProjectId);
  }, [fetchPlan, slug, currentProjectId, blockIds]);

  // Track which bar the pointer sits on so both ports can be revealed without touching the bar component.
  useEffect(() => {
    const handleMove = (event: MouseEvent) => {
      const layer = layerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      let hit: string | null = null;
      boxesRef.current.forEach((box) => {
        if (hit) return;
        if (y >= box.centerY - BLOCK_HEIGHT / 2 && y <= box.centerY + BLOCK_HEIGHT / 2) {
          if (x >= box.left - PORT_OFFSET && x <= box.right + PORT_OFFSET) hit = box.blockId;
        }
      });

      setHoveredBlockId((current) => (current === hit ? current : hit));

      const previous = dragRef.current;
      if (previous) {
        const nextDrag = { ...previous, x, y };
        dragRef.current = nextDrag;
        setDrag(nextDrag);
      }
    };

    document.addEventListener("mousemove", handleMove);
    return () => document.removeEventListener("mousemove", handleMove);
  }, []);

  const resolveTarget = (x: number, y: number) => {
    const index = Math.floor(y / BLOCK_HEIGHT);
    const blockId = blockIds?.[index];
    const box = blockId ? boxesRef.current.get(blockId) : undefined;
    if (!box) return null;
    if (x < box.left - STUB * 2 || x > box.right + STUB * 2) return null;
    return box;
  };

  const finishDrag = useCallback(
    async (event: MouseEvent) => {
      const layer = layerRef.current;
      const source = dragRef.current;
      if (!layer || !source) return;
      const rect = layer.getBoundingClientRect();
      const target = resolveTarget(event.clientX - rect.left, event.clientY - rect.top);

      dragRef.current = null;
      setDrag(null);
      setEditor(null);

      if (!target || target.blockId === source.sourceBlockId || !slug || !currentProjectId) return;

      // The drop half decides the relation type, exactly like the validated model:
      // from the finish port → left half FS, right half FF; from the start port → left half SS, right half SF.
      const droppedOnLeftHalf = event.clientX - rect.left < (target.left + target.right) / 2;
      const relationType = relationFromDrop(source.end, droppedOnLeftHalf);
      // 前置／后置的编号写进提示里：连线方向看起来"反了"时，一眼能看出是谁连到谁。
      const sourceBox = boxesRef.current.get(source.sourceBlockId);
      const edgeLabel = `${sourceBox?.sequenceId ?? "?"} → ${target.sequenceId} ${relationType}`;

      try {
        const result = await createDependency(slug, currentProjectId, {
          source_issue_id: source.sourceIssueId,
          target_issue_id: target.issueId,
          relation_type: relationType,
          lag_days: 0,
        });
        const batchId = result?.batch_id;
        const conflictsFromWrite = result?.conflicts ?? [];
        if (conflictsFromWrite.length) {
          // 冲突不阻断保存，但必须说清楚“这条关系没落地”，而不是回一句「已重排」。
          setToast({
            type: "warning",
            title: `已建立 ${edgeLabel} 依赖，但 ${conflictsFromWrite.length} 处冲突`,
            message: conflictsFromWrite[0]?.message,
            actionItems:
              batchId && slug && currentProjectId
                ? [{ label: "撤销", onClick: () => void undoBatch(slug, currentProjectId, batchId) }]
                : undefined,
          });
          return;
        }
        setToast({
          type: "success",
          title: result?.dependency ? `已建立 ${edgeLabel} 依赖` : `依赖已存在：${edgeLabel}`,
          message: result?.changes?.length
            ? `${result.changes.length} 项工作项日期已按依赖自动重排`
            : "后续任务日期无需调整",
          actionItems:
            batchId && slug && currentProjectId
              ? [{ label: "撤销", onClick: () => void undoBatch(slug, currentProjectId, batchId) }]
              : undefined,
        });
      } catch (error) {
        const stale = (error as { stale?: boolean }).stale;
        setToast({
          type: stale ? "warning" : "error",
          title: stale ? "计划已被他人修改，已刷新" : ((error as { error?: string })?.error ?? "无法创建依赖关系"),
          message: stale ? "请确认最新排期后再拖一次" : undefined,
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blockIds, slug, currentProjectId]
  );

  const isDraggingDependency = drag !== null;

  useEffect(() => {
    if (!isDraggingDependency) return;

    const handleUp = (event: MouseEvent) => void finishDrag(event);
    document.addEventListener("mouseup", handleUp);
    return () => document.removeEventListener("mouseup", handleUp);
  }, [isDraggingDependency, finishDrag]);

  const clearEditorTimer = () => {
    if (editorHideTimer.current) {
      clearTimeout(editorHideTimer.current);
      editorHideTimer.current = null;
    }
  };

  const openEditor = (link: TEdgeEditor) => {
    clearEditorTimer();
    setEditor(link);
  };

  // 小圆点是拖出连线的端口，优先级高于连线上的删除标识；靠近端口时不显示 ×，避免挡住圆点。
  const isNearPort = (x: number, y: number) => {
    for (const box of boxesRef.current.values()) {
      if (Math.abs(y - box.centerY) > PORT_RADIUS + 6) continue;
      const portXs = [box.left - PORT_OFFSET, box.right + PORT_OFFSET];
      if (portXs.some((portX) => Math.abs(x - portX) <= PORT_RADIUS + 6)) return true;
    }
    return false;
  };

  // 鼠标离开连线时晚一点收，给指针留出移到编辑条上的时间
  const scheduleCloseEditor = () => {
    clearEditorTimer();
    editorHideTimer.current = setTimeout(() => {
      editorHideTimer.current = null;
      setEditor(null);
    }, 180);
  };

  const handleDelete = async (dependencyId: string) => {
    if (!slug || !currentProjectId) return;
    setEditor(null);
    try {
      const result = await removeDependency(slug, currentProjectId, dependencyId);
      const batchId = result?.batch_id;
      setToast({
        type: "success",
        title: "已删除依赖关系",
        message: "日期保持不变",
        actionItems:
          batchId && slug && currentProjectId
            ? [{ label: "撤销", onClick: () => void undoBatch(slug, currentProjectId, batchId) }]
            : undefined,
      });
    } catch (error) {
      const stale = (error as { stale?: boolean }).stale;
      setToast({
        type: stale ? "warning" : "error",
        title: stale ? "计划已被他人修改，已刷新" : "删除依赖失败",
      });
    }
  };

  if (!slug || !currentProjectId || boxes.size === 0) return null;

  const hoveredBox = hoveredBlockId ? boxes.get(hoveredBlockId) : undefined;

  return (
    <div ref={layerRef} className="pointer-events-none absolute inset-0 z-[6]">
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        {/* 箭头画在**后置**那一端：连线方向看起来"反了"时，箭头是唯一不会误读的示意。
            context-stroke 让箭头跟随线的颜色（关键/冲突两条色都能用）。 */}
        <defs>
          <marker
            id="gantt-dependency-arrow"
            viewBox="0 0 8 8"
            refX="7.2"
            refY="4"
            markerWidth="8"
            markerHeight="8"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M 0 0.6 L 7.2 4 L 0 7.4 Z" fill="context-stroke" />
          </marker>
        </defs>
        {dependencies.map((dependency) => {
          const source = boxBySequence.get(dependency.source_sequence_id);
          const target = boxBySequence.get(dependency.target_sequence_id);
          if (!source || !target) return null;

          const path = relationPath(source, target, dependency.relation_type);
          // 冲突的关系画成红色虚线：引擎没按它写日期，用户必须看得见这条约束没落地。
          const conflicted = isDependencyConflicted(currentProjectId, dependency.id);

          return (
            <g key={dependency.id}>
              <path
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeDasharray={conflicted ? "4 3" : undefined}
                markerEnd="url(#gantt-dependency-arrow)"
                className={cn("pointer-events-none", conflicted ? "text-danger-primary" : "text-accent-primary")}
              />
              <path
                d={path}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                className="pointer-events-auto cursor-pointer"
                onMouseEnter={(event) => {
                  // 悬停只出这一个 ×，并且跟着鼠标沿连线走，点 × 就删除。
                  const rect = layerRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  const x = event.clientX - rect.left;
                  const y = event.clientY - rect.top;
                  if (isNearPort(x, y)) {
                    setEditor(null);
                    return;
                  }
                  openEditor({ dependencyId: dependency.id, x, y });
                }}
                onMouseMove={(event) => {
                  const rect = layerRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  const x = event.clientX - rect.left;
                  const y = event.clientY - rect.top;
                  if (isNearPort(x, y)) {
                    setEditor(null);
                    return;
                  }
                  openEditor({ dependencyId: dependency.id, x, y });
                }}
                onMouseLeave={scheduleCloseEditor}
              />
            </g>
          );
        })}

        {drag && (
          <path
            d={buildPath([
              { x: drag.originX, y: drag.originY },
              { x: drag.x, y: drag.y },
            ])}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            className="pointer-events-none text-accent-primary"
          />
        )}
      </svg>

      {hoveredBox && (
        <>
          {(["start", "end"] as TPortEnd[]).map((end) => (
            <button
              key={end}
              type="button"
              aria-label={end === "start" ? "拖出建立依赖（开始端）" : "拖出建立依赖（完成端）"}
              className="border-accent-primary pointer-events-auto absolute z-30 rounded-full border bg-surface-1"
              style={{
                width: PORT_RADIUS * 2,
                height: PORT_RADIUS * 2,
                left:
                  (end === "start" ? hoveredBox.left : hoveredBox.right) -
                  PORT_RADIUS +
                  (end === "start" ? -PORT_OFFSET : PORT_OFFSET),
                top: hoveredBox.centerY - PORT_RADIUS,
              }}
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                const rect = layerRef.current?.getBoundingClientRect();
                if (!rect) return;
                const nextDrag: TDragState = {
                  sourceBlockId: hoveredBox.blockId,
                  sourceIssueId: hoveredBox.issueId,
                  end,
                  originX:
                    (end === "start" ? hoveredBox.left : hoveredBox.right) +
                    (end === "start" ? -PORT_OFFSET : PORT_OFFSET),
                  originY: hoveredBox.centerY,
                  x: event.clientX - rect.left,
                  y: event.clientY - rect.top,
                };
                dragRef.current = nextDrag;
                setDrag(nextDrag);
              }}
            />
          ))}
        </>
      )}

      {editor && (
        <div
          className="pointer-events-auto absolute z-20 -translate-x-1/2 -translate-y-1/2"
          style={{ left: editor.x, top: editor.y }}
          onMouseEnter={clearEditorTimer}
          onMouseMove={(event) => {
            // 指针落在 × 上时也继续跟着鼠标走，不会因为盖住连线而停在原地。
            const rect = layerRef.current?.getBoundingClientRect();
            if (!rect) return;
            const x = event.clientX - rect.left;
            const y = event.clientY - rect.top;
            if (isNearPort(x, y)) {
              setEditor(null);
              return;
            }
            setEditor((current) => (current ? { ...current, x, y } : current));
          }}
          onMouseLeave={scheduleCloseEditor}
        >
          <button
            type="button"
            aria-label="删除依赖"
            className="shadow-sm grid size-3.5 place-items-center rounded-full border border-strong bg-surface-1 text-[10px] leading-none text-danger-primary hover:bg-danger-subtle/30"
            onClick={(event) => {
              event.stopPropagation();
              void handleDelete(editor.dependencyId);
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
});
