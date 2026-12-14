/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import type { IGanttBlock, TPlanRelationType } from "@plane/types";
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

/** 四种关系的语义提示，只在编辑条按钮的 title 里出现，不占版面。 */
const RELATION_HINTS: Record<TPlanRelationType, string> = {
  FS: "完成 → 开始：最常见",
  SS: "开始 → 开始：同时开工",
  FF: "完成 → 完成：同时收尾",
  SF: "开始 → 完成：前置开始后，后续才能完成",
};

type TDragState = {
  sourceBlockId: string;
  sourceIssueId: string;
  end: TPortEnd;
  originX: number;
  originY: number;
  x: number;
  y: number;
};

/** 连线上的就地编辑条：改关系类型、改 Lag、删关系，不弹窗。 */
type TEdgeEditor = {
  dependencyId: string;
  relationType: TPlanRelationType;
  lagDays: number;
  x: number;
  y: number;
};

export const GanttDependencyLayer = observer(function GanttDependencyLayer() {
  const { workspaceSlug, projectId } = useParams();
  const { blockIds, getBlockById } = useTimeLineChartStore();
  const {
    fetchPlan,
    createDependency,
    updateDependency,
    removeDependency,
    undoBatch,
    getDependencies,
    getConflicts,
    isDependencyConflicted,
  } = useProjectPlan();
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
  const conflicts = currentProjectId ? getConflicts(currentProjectId) : [];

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
            title: `已建立 ${relationType} 依赖，但 ${conflictsFromWrite.length} 处冲突`,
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
          title: result?.dependency ? `已建立 ${relationType} 依赖` : "依赖已存在",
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

  // 鼠标离开连线时晚一点收，给指针留出移到编辑条上的时间
  const scheduleCloseEditor = () => {
    clearEditorTimer();
    editorHideTimer.current = setTimeout(() => {
      editorHideTimer.current = null;
      setEditor(null);
    }, 180);
  };

  const handleUpdateDependency = async (patch: { relation_type?: TPlanRelationType; lag_days?: number }) => {
    if (!slug || !currentProjectId || !editor) return;
    const current = editor;
    try {
      const result = await updateDependency(slug, currentProjectId, current.dependencyId, patch);
      const batchId = result?.batch_id;
      const relation = patch.relation_type ?? current.relationType;
      const lag = patch.lag_days ?? current.lagDays;
      const conflictsFromWrite = result?.conflicts ?? [];
      if (conflictsFromWrite.length) {
        // 关系存下了但没生效（例如目标是汇总行）：说清原因，别让用户以为日期已经动了。
        setToast({
          type: "warning",
          title: `已改为 ${relation}，但这条关系没有生效`,
          message: conflictsFromWrite[0]?.message,
          actionItems:
            batchId && slug && currentProjectId
              ? [{ label: "撤销", onClick: () => void undoBatch(slug, currentProjectId, batchId) }]
              : undefined,
        });
      } else {
        setToast({
          type: "success",
          title: `已改为 ${relation}${lag ? `${lag > 0 ? "+" : ""}${lag}D` : ""}`,
          message: result?.changes?.length ? `${result.changes.length} 项工作项日期已重排` : "日期无需调整",
          actionItems:
            batchId && slug && currentProjectId
              ? [{ label: "撤销", onClick: () => void undoBatch(slug, currentProjectId, batchId) }]
              : undefined,
        });
      }
      setEditor({
        ...current,
        relationType: patch.relation_type ?? current.relationType,
        lagDays: patch.lag_days ?? current.lagDays,
      });
    } catch (error) {
      const stale = (error as { stale?: boolean }).stale;
      setToast({
        type: stale ? "warning" : "error",
        title: stale ? "计划已被他人修改，已刷新" : ((error as { error?: string })?.error ?? "依赖关系保存失败"),
        message: stale ? "请确认最新排期后再改一次" : undefined,
      });
    }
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
        {dependencies.map((dependency) => {
          const source = boxBySequence.get(dependency.source_sequence_id);
          const target = boxBySequence.get(dependency.target_sequence_id);
          if (!source || !target) return null;

          const path = relationPath(source, target, dependency.relation_type);
          // 冲突的关系画成红色虚线：引擎没按它写日期，用户必须看得见这条约束没落地。
          const conflicted = isDependencyConflicted(currentProjectId, dependency.id);
          const chipForThis = conflicts.find((conflict) => conflict.link?.id === dependency.id);

          return (
            <g key={dependency.id}>
              <path
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeDasharray={conflicted ? "4 3" : undefined}
                className={cn("pointer-events-none", conflicted ? "text-danger-primary" : "text-accent-primary")}
              />
              <path
                d={path}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                className="pointer-events-auto cursor-pointer"
                onMouseEnter={() => {
                  // 编辑条钉在两条之间的空隙，不跟鼠标跑，避免刚要点又飘走
                  openEditor({
                    dependencyId: dependency.id,
                    relationType: dependency.relation_type,
                    lagDays: dependency.lag_days ?? 0,
                    x: ((source.left + source.right) / 2 + (target.left + target.right) / 2) / 2,
                    y: (source.centerY + target.centerY) / 2,
                  });
                }}
                onMouseLeave={scheduleCloseEditor}
              >
                <title>{chipForThis?.message ?? "悬停可改类型／Lag，× 删除这条依赖"}</title>
              </path>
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
              className="border-accent-primary pointer-events-auto absolute rounded-full border bg-surface-1"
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
          className="pointer-events-auto absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-md border-[0.5px] border-strong bg-surface-1 px-1 py-0.5 shadow-raised-200"
          style={{ left: editor.x, top: editor.y }}
          onMouseEnter={clearEditorTimer}
          onMouseLeave={scheduleCloseEditor}
        >
          {(["FS", "SS", "FF", "SF"] as TPlanRelationType[]).map((type) => (
            <button
              key={type}
              type="button"
              title={RELATION_HINTS[type]}
              className={cn(
                "h-5 rounded-xs px-1 text-[11px] leading-none transition-colors",
                editor.relationType === type
                  ? "bg-accent-primary text-white"
                  : "text-tertiary hover:bg-layer-transparent-hover hover:text-primary"
              )}
              onClick={(event) => {
                event.stopPropagation();
                if (editor.relationType === type) return;
                void handleUpdateDependency({ relation_type: type });
              }}
            >
              {type}
            </button>
          ))}
          <input
            type="number"
            step={1}
            title="Lag／Lead：正数是延后，负数是提前（工作日）"
            className="h-5 w-10 rounded-xs border-[0.5px] border-subtle bg-surface-1 px-1 text-[11px] text-primary outline-none focus:border-accent-strong"
            value={editor.lagDays}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (!Number.isFinite(next)) return;
              setEditor({ ...editor, lagDays: Math.trunc(next) });
            }}
            onBlur={(event) => {
              const next = Math.trunc(Number(event.target.value));
              if (!Number.isFinite(next) || next === editor.lagDays) return;
              void handleUpdateDependency({ lag_days: next });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                (event.target as HTMLInputElement).blur();
              }
            }}
          />
          <span className="text-[10px] text-tertiary">D</span>
          <span className="bg-subtle mx-0.5 h-3 w-px" />
          <button
            type="button"
            title="删除这条依赖"
            className="grid size-5 place-items-center rounded-xs text-[12px] leading-none text-danger-primary hover:bg-danger-subtle/20"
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
