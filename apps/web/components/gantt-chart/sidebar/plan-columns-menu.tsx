/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Input } from "@makeplane/propel/components/input";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from "@makeplane/propel/components/menu";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { PlusCircleOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import type { IPlanColumn, TCustomFieldType } from "@plane/types";
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";
// local imports
import { PLAN_BUILTIN_COLUMNS } from "./plan-columns";

const FIELD_TYPE_OPTIONS: { value: TCustomFieldType; label: string }[] = [
  { value: "text", label: "文本" },
  { value: "number", label: "数字" },
  { value: "date", label: "日期" },
  { value: "select", label: "下拉" },
  { value: "member", label: "成员" },
];

/** 可以开关的内置列：WBS 也已上线（后端随计划接口派生大纲号）。 */
const TOGGLEABLE_BUILTIN_COLUMNS = PLAN_BUILTIN_COLUMNS;

/** 选项串按中英文逗号／换行切开，两种逗号都认，避免用户粘贴后建出空字段。 */
const splitOptions = (raw: string) =>
  raw
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * 表头的“＋”加列菜单。
 *
 * 整块交给 Plane 自己的 `Menu`：面板、行、勾选、分组长相与编辑器里其它菜单一致，不再自绘一套。
 * `positionMethod="fixed"` 是为了从 `#gantt-sidebar` 的 `overflow-hidden` 里逃出来——列开多时左栏
 * 会横向滚动，绝对定位的面板会被裁掉半截。
 */
export const PlanColumnsMenu = observer(function PlanColumnsMenu() {
  const { workspaceSlug, projectId } = useParams();
  const { getFields, getColumns, fetchFieldLibrary, createField, updateField, deleteField, saveColumns } =
    useProjectPlan();

  const [newFieldName, setNewFieldName] = useState("");
  const [newFieldType, setNewFieldType] = useState<TCustomFieldType>("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  // 已有下拉字段的选项编辑：在菜单 footer 里改，避开菜单内的键盘导航
  const [optionsTarget, setOptionsTarget] = useState<{ id: string; name: string; draft: string } | null>(null);

  const slug = workspaceSlug ? String(workspaceSlug) : "";
  const currentProjectId = projectId ? String(projectId) : "";
  const fields = getFields(currentProjectId);
  const columns = getColumns(currentProjectId);

  useEffect(() => {
    if (!slug || !currentProjectId) return;
    void fetchFieldLibrary(slug, currentProjectId).catch(() => undefined);
  }, [slug, currentProjectId, fetchFieldLibrary]);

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
    const options = splitOptions(newFieldOptions);
    if (newFieldType === "select" && options.length === 0) {
      setToast({ type: "warning", title: "下拉字段至少要有一个选项" });
      return;
    }
    try {
      const field = await createField(slug, currentProjectId, {
        name,
        field_type: newFieldType,
        options: newFieldType === "select" ? options : undefined,
      });
      await saveColumns(slug, currentProjectId, [
        ...getColumns(currentProjectId),
        { key: `field:${field.id}`, width: field.width, visible: true },
      ]);
      setNewFieldName("");
      setNewFieldType("text");
      setNewFieldOptions("");
      setToast({ type: "success", title: `已新增字段「${name}」` });
    } catch (error) {
      setToast({ type: "error", title: (error as { error?: string })?.error ?? "字段创建失败" });
    }
  };

  const handleSaveOptions = async () => {
    if (!optionsTarget) return;
    const options = splitOptions(optionsTarget.draft);
    if (!options.length) {
      setToast({ type: "warning", title: "下拉字段至少要有一个选项" });
      return;
    }
    try {
      await updateField(slug, currentProjectId, optionsTarget.id, { options });
      setToast({ type: "success", title: `「${optionsTarget.name}」选项已更新` });
      setOptionsTarget(null);
    } catch (error) {
      setToast({ type: "error", title: (error as { error?: string })?.error ?? "选项保存失败" });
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

  const footer = optionsTarget ? (
    <div className="space-y-2 p-2">
      <div className="text-caption-xs-medium text-tertiary">「{optionsTarget.name}」的下拉选项</div>
      <Input
        size="md"
        placeholder="用逗号分隔，如 高，中，低"
        value={optionsTarget.draft}
        onChange={(event) => setOptionsTarget({ ...optionsTarget, draft: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void handleSaveOptions();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setOptionsTarget(null);
          }
        }}
      />
      <div className="flex items-center justify-end gap-2">
        <Button variant="secondary" size="md" stretch="auto" label="取消" onClick={() => setOptionsTarget(null)} />
        <Button variant="primary" size="md" stretch="auto" label="保存选项" onClick={() => void handleSaveOptions()} />
      </div>
    </div>
  ) : (
    <div className="space-y-2 p-2">
      <div className="text-caption-xs-medium text-tertiary">新建字段</div>
      <Input
        size="md"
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
      {newFieldType === "select" && (
        <Input
          size="md"
          placeholder="选项用逗号分隔，如 高，中，低"
          value={newFieldOptions}
          onChange={(event) => setNewFieldOptions(event.target.value)}
        />
      )}
      <div className="flex items-center gap-2">
        <Select<TCustomFieldType>
          items={FIELD_TYPE_OPTIONS}
          value={newFieldType}
          onValueChange={(value) => setNewFieldType(value ?? "text")}
        >
          <SelectTrigger size="md" variant="ghost" width="fit" placeholder="类型" />
          <SelectContent side="bottom" align="start">
            <SelectList>
              {FIELD_TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value} size="md" label={option.label} />
              ))}
            </SelectList>
          </SelectContent>
        </Select>
        <Button
          variant="primary"
          size="md"
          stretch="auto"
          label="创建并显示"
          disabled={!newFieldName.trim() || (newFieldType === "select" && !newFieldOptions.trim())}
          onClick={() => void handleCreateField()}
        />
      </div>
    </div>
  );

  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            title="添加列"
            aria-label="添加列"
            className="flex size-5 items-center justify-center rounded-xs text-tertiary transition-colors hover:bg-layer-transparent-hover hover:text-primary"
          >
            <PlusCircleOutline className="size-3.5" />
          </button>
        }
      />
      <MenuContent side="bottom" align="end" positionMethod="fixed" sizing="auto" footer={footer}>
        {/* Plane 的 MenuLabel 是 Base UI 的 GroupLabel，必须待在 MenuGroup 里，否则打开菜单直接抛错。 */}
        <MenuGroup>
          <MenuLabel>内置字段</MenuLabel>
          {TOGGLEABLE_BUILTIN_COLUMNS.map((column) => (
            <MenuCheckboxItem
              key={column.key}
              label={column.label}
              checked={columns.some((item) => item.key === column.key)}
              closeOnClick={false}
              onCheckedChange={() => void toggleKey(column.key, column.width)}
            />
          ))}
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuLabel>自定义字段</MenuLabel>
          {fields.length === 0 && <MenuLabel>还没有自定义字段</MenuLabel>}
          {fields.map((field) => {
            const isSelect = field.field_type === "select";
            return (
              <MenuCheckboxItem
                key={field.id}
                label={field.name}
                checked={columns.some((item) => item.key === `field:${field.id}`)}
                closeOnClick={false}
                onCheckedChange={() => void toggleKey(`field:${field.id}`, field.width)}
                trailing={
                  <span className="flex items-center gap-1">
                    {isSelect && (
                      <button
                        type="button"
                        title="编辑下拉选项"
                        className="rounded-xs px-1 text-caption-xs-regular text-tertiary hover:bg-layer-transparent-hover hover:text-primary"
                        onClick={(event) => {
                          event.stopPropagation();
                          setOptionsTarget({
                            id: field.id,
                            name: field.name,
                            draft: (field.options ?? []).join("，"),
                          });
                        }}
                      >
                        选项
                      </button>
                    )}
                    <button
                      type="button"
                      title="删除字段"
                      className="grid size-4 place-items-center rounded-xs text-caption-xs-regular text-tertiary hover:bg-layer-transparent-hover hover:text-danger-primary"
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleDeleteField(field.id, field.name);
                      }}
                    >
                      ×
                    </button>
                  </span>
                }
              />
            );
          })}
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
});
