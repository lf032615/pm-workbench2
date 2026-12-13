/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

/**
 * 甘特左栏的列字典：内置列（Plane 自带属性 + 计划列）与自定义字段共用一套宽度／对齐规则。
 * 表头和行都从这里取宽度与对齐，避免两边各写一份导致错位。
 */
export type TPlanColumnAlign = "left" | "right";

export type TPlanColumnMeta = {
  key: string;
  label: string;
  width: number;
  align: TPlanColumnAlign;
};

export const PLAN_BUILTIN_COLUMNS: TPlanColumnMeta[] = [
  { key: "wbs", label: "WBS", width: 64, align: "left" },
  { key: "start_date", label: "开始日期", width: 92, align: "left" },
  { key: "target_date", label: "截止日期", width: 92, align: "left" },
  { key: "assignees", label: "责任人", width: 92, align: "left" },
  { key: "state", label: "状态", width: 88, align: "left" },
  { key: "priority", label: "优先级", width: 72, align: "left" },
  { key: "predecessors", label: "前置任务", width: 96, align: "right" },
  { key: "duration", label: "持续时间", width: 80, align: "right" },
];

export const PLAN_BUILTIN_COLUMN_MAP: Record<string, TPlanColumnMeta> = PLAN_BUILTIN_COLUMNS.reduce(
  (acc, column) => ({ ...acc, [column.key]: column }),
  {}
);

/** 名称列钉在最左，不参与拖拽与配置。 */
export const PLAN_NAME_COLUMN_WIDTH = 200;

/** 表头“＋”按钮占的宽度：行尾留同样空白，列才和表头对齐。 */
export const PLAN_HEADER_ACTION_WIDTH = 28;

export const getPlanColumnLabel = (key: string, fieldName?: string) =>
  PLAN_BUILTIN_COLUMN_MAP[key]?.label ?? fieldName ?? "字段";

export const getPlanColumnAlign = (key: string): TPlanColumnAlign => PLAN_BUILTIN_COLUMN_MAP[key]?.align ?? "left";
