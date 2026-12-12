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

const FIELD_TYPES: { value: TCustomFieldType; label: string }[] = [
  { value: "text", label: "文本" },
  { value: "number", label: "数字" },
  { value: "date", label: "日期" },
  { value: "select", label: "下拉" },
  { value: "member", label: "成员" },
];

/**
 * ClickUp 式的“＋”加列菜单：贴着表头最后一块，点开就是字段清单 + 新建字段。
 * 不弹窗、不跳页，勾选即改左栏列（按用户存布局）。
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

  const toggleField = async (fieldId: string, width: number) => {
    const key = `field:${fieldId}`;
    const nextColumns: IPlanColumn[] = columns.some((column) => column.key === key)
      ? columns.filter((column) => column.key !== key)
      : [...columns, { key, width, visible: true }];
    try {
      await saveColumns(slug, currentProjectId, nextColumns);
    } catch {
      setToast({ type: "error", title: "列布局保存失败" });
    }
  };

  const handleCreateField = async () => {
    const name = newFieldName.trim();
    if (!name) return;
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
        className="flex size-6 items-center justify-center rounded-xs border border-transparent text-tertiary hover:border-subtle hover:bg-layer-transparent-hover hover:text-primary"
        onClick={() => setIsOpen((open) => !open)}
      >
        +
      </button>

      {isOpen && (
        <div className="shadow-lg absolute top-7 right-0 z-30 w-[260px] rounded-sm border border-subtle bg-surface-1 p-2 text-body-xs-regular">
          <div className="mb-1 px-1 text-body-xs-medium text-tertiary">字段</div>
          <div className="max-h-[220px] overflow-y-auto">
            {fields.length === 0 && <div className="px-1 py-1 text-tertiary">还没有自定义字段</div>}
            {fields.map((field) => {
              const isVisible = columns.some((column) => column.key === `field:${field.id}`);
              return (
                <div
                  key={field.id}
                  className="group/field flex items-center justify-between rounded-xs px-1 py-1 hover:bg-layer-transparent-hover"
                >
                  <label className="flex flex-grow cursor-pointer items-center gap-2 text-primary">
                    <input
                      type="checkbox"
                      className="size-3"
                      checked={isVisible}
                      onChange={() => void toggleField(field.id, field.width)}
                    />
                    <span className="truncate">{field.name}</span>
                  </label>
                  <button
                    type="button"
                    title="删除字段"
                    className="pointer-events-none px-1 text-tertiary opacity-0 group-hover/field:pointer-events-auto group-hover/field:opacity-100 hover:text-danger-primary"
                    onClick={() => void handleDeleteField(field.id, field.name)}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-2 border-t border-subtle pt-2">
            <div className="mb-1 px-1 text-body-xs-medium text-tertiary">新建字段</div>
            <div className="flex items-center gap-1">
              <input
                className="min-w-0 flex-grow rounded-xs border border-subtle bg-surface-1 px-1 py-0.5 text-body-xs-regular text-primary outline-none focus:border-accent-strong"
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
                className="rounded-xs border border-subtle bg-surface-1 px-1 py-0.5 text-body-xs-regular text-primary outline-none"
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
                "mt-1 w-full rounded-xs bg-accent-primary px-1 py-1 text-body-xs-medium text-white",
                !newFieldName.trim() && "opacity-60"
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
