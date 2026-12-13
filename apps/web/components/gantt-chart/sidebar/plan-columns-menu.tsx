/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
// plane imports
import type { IPlanColumn, TCustomFieldType } from "@plane/types";
import { setToast } from "@plane/blocks/toast";
import { cn } from "@plane/utils";
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";
// local imports
import { PLAN_BUILTIN_COLUMNS } from "./plan-columns";

const FIELD_TYPES: { value: TCustomFieldType; label: string }[] = [
  { value: "text", label: "文本" },
  { value: "number", label: "数字" },
  { value: "date", label: "日期" },
  { value: "select", label: "下拉" },
  { value: "member", label: "成员" },
];

/** 可以开关的内置列（WBS 尚未上线，先不列出来，避免点了没有结果）。 */
const TOGGLEABLE_BUILTIN_COLUMNS = PLAN_BUILTIN_COLUMNS.filter((column) => column.key !== "wbs");

/**
 * ClickUp 式的“＋”加列菜单：贴着表头最后一块展开，分“内置字段 / 自定义字段”两段。
 * 配色、圆角、阴影、字号全部走 Plane 的 token，不另造一套视觉。
 */
export const PlanColumnsMenu = observer(function PlanColumnsMenu() {
  const { workspaceSlug, projectId } = useParams();
  const { getFields, getColumns, fetchFieldLibrary, createField, deleteField, saveColumns } = useProjectPlan();

  const [isOpen, setIsOpen] = useState(false);
  const [newFieldName, setNewFieldName] = useState("");
  const [newFieldType, setNewFieldType] = useState<TCustomFieldType>("text");
  const containerRef = useRef<HTMLDivElement>(null);

  const slug = workspaceSlug ? String(workspaceSlug) : "";
  const currentProjectId = projectId ? String(projectId) : "";
  const fields = getFields(currentProjectId);
  const columns = getColumns(currentProjectId);

  useEffect(() => {
    if (!slug || !currentProjectId) return;
    void fetchFieldLibrary(slug, currentProjectId).catch(() => undefined);
  }, [slug, currentProjectId, fetchFieldLibrary]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const persist = async (nextColumns: IPlanColumn[]) => {
    try {
      await saveColumns(slug, currentProjectId, nextColumns);
    } catch {
      setToast({ type: "error", title: "列布局保存失败" });
    }
  };

  const toggleKey = (key: string, width: number) =>
    persist(
      columns.some((column) => column.key === key)
        ? columns.filter((column) => column.key !== key)
        : [...columns, { key, width, visible: true }]
    );

  const handleCreateField = async () => {
    const name = newFieldName.trim();
    if (!name) return;
    if (newFieldType === "select") {
      // 下拉字段后端要求先给选项，选项编辑器排在下一批，这里先挡住，避免建一个必然 400 的字段。
      setToast({ type: "warning", title: "下拉字段要先配选项，下一批开放" });
      return;
    }
    try {
      const field = await createField(slug, currentProjectId, { name, field_type: newFieldType });
      await saveColumns(slug, currentProjectId, [
        ...getColumns(currentProjectId),
        { key: `field:${field.id}`, width: field.width, visible: true },
      ]);
      setNewFieldName("");
      setNewFieldType("text");
      setToast({ type: "success", title: `已新增字段「${name}」` });
    } catch (error) {
      setToast({ type: "error", title: (error as { error?: string })?.error ?? "字段创建失败" });
    }
  };

  const handleDeleteField = async (fieldId: string, name: string) => {
    try {
      await deleteField(slug, currentProjectId, fieldId);
      setToast({ type: "success", title: `已删除字段「${name}」` });
    } catch {
      setToast({ type: "error", title: "字段删除失败" });
    }
  };

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        title="添加列"
        className={cn(
          "flex size-5 items-center justify-center rounded-xs text-tertiary transition-colors",
          "hover:bg-layer-transparent-hover hover:text-primary",
          isOpen && "bg-layer-transparent-hover text-primary"
        )}
        onClick={() => setIsOpen((open) => !open)}
      >
        +
      </button>

      {isOpen && (
        <div className="shadow-lg absolute top-6 right-0 z-30 w-[248px] rounded-md border border-subtle bg-surface-1 py-1">
          <div className="px-3 py-1.5 text-body-xs-medium text-tertiary">内置字段</div>
          <div className="max-h-[168px] overflow-y-auto">
            {TOGGLEABLE_BUILTIN_COLUMNS.map((column) => {
              const isVisible = columns.some((item) => item.key === column.key);
              return (
                <label
                  key={column.key}
                  className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-body-xs-regular text-primary hover:bg-layer-transparent-hover"
                >
                  <input
                    type="checkbox"
                    className="accent-accent-primary size-3.5 rounded-xs"
                    checked={isVisible}
                    onChange={() => void toggleKey(column.key, column.width)}
                  />
                  <span className="truncate">{column.label}</span>
                </label>
              );
            })}
          </div>

          <div className="my-1 border-t border-subtle" />
          <div className="px-3 py-1.5 text-body-xs-medium text-tertiary">自定义字段</div>
          <div className="max-h-[140px] overflow-y-auto">
            {fields.length === 0 && <div className="px-3 py-1 text-body-xs-regular text-tertiary">暂无字段</div>}
            {fields.map((field) => {
              const isVisible = columns.some((column) => column.key === `field:${field.id}`);
              return (
                <div
                  key={field.id}
                  className="group/field flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-layer-transparent-hover"
                >
                  <label className="flex flex-1 cursor-pointer items-center gap-2 truncate text-body-xs-regular text-primary">
                    <input
                      type="checkbox"
                      className="accent-accent-primary size-3.5 rounded-xs"
                      checked={isVisible}
                      onChange={() => void toggleKey(`field:${field.id}`, field.width)}
                    />
                    <span className="truncate">{field.name}</span>
                  </label>
                  <button
                    type="button"
                    title="删除字段"
                    className="px-0.5 text-tertiary opacity-0 transition-opacity group-hover/field:opacity-100 hover:text-danger-primary"
                    onClick={() => void handleDeleteField(field.id, field.name)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <div className="my-1 border-t border-subtle" />
          <div className="space-y-1 px-3 pb-1.5">
            <div className="text-body-xs-medium text-tertiary">新建字段</div>
            <div className="flex items-center gap-1">
              <input
                className="h-6 min-w-0 flex-1 rounded-xs border border-subtle bg-surface-1 px-1.5 text-body-xs-regular text-primary outline-none placeholder:text-placeholder focus:border-accent-strong"
                placeholder="字段名"
                value={newFieldName}
                onChange={(event) => setNewFieldName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleCreateField();
                  }
                }}
              />
              <select
                className="h-6 rounded-xs border border-subtle bg-surface-1 px-1 text-body-xs-regular text-primary outline-none"
                value={newFieldType}
                onChange={(event) => setNewFieldType(event.target.value as TCustomFieldType)}
              >
                {FIELD_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className={cn(
                "h-6 w-full rounded-xs bg-accent-primary text-body-xs-medium text-white transition-opacity",
                !newFieldName.trim() && "cursor-not-allowed opacity-50"
              )}
              onClick={() => void handleCreateField()}
            >
              创建并显示
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
