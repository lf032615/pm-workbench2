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
  /** i18n key under the `common` namespace；切语言时表头跟着变。 */
  labelKey: string;
  /** 兜底文案：i18n 尚未加载出对应 key 时用它，避免显示成 key 本身。 */
  label: string;
  width: number;
  align: TPlanColumnAlign;
};

export const PLAN_BUILTIN_COLUMNS: TPlanColumnMeta[] = [
  { key: "wbs", labelKey: "gantt_column.wbs", label: "WBS", width: 64, align: "left" },
  { key: "start_date", labelKey: "gantt_column.start_date", label: "开始日期", width: 92, align: "left" },
  { key: "target_date", labelKey: "gantt_column.target_date", label: "截止日期", width: 92, align: "left" },
  { key: "assignees", labelKey: "gantt_column.assignees", label: "责任人", width: 92, align: "left" },
  { key: "state", labelKey: "gantt_column.state", label: "状态", width: 88, align: "left" },
  { key: "priority", labelKey: "gantt_column.priority", label: "优先级", width: 72, align: "left" },
  { key: "predecessors", labelKey: "gantt_column.predecessors", label: "前置任务", width: 96, align: "right" },
  { key: "duration", labelKey: "gantt_column.duration", label: "持续时间", width: 80, align: "right" },
  { key: "constraint", labelKey: "gantt_column.constraint", label: "开始约束", width: 88, align: "left" },
  { key: "task_mode", labelKey: "gantt_column.task_mode", label: "计划模式", width: 76, align: "left" },
];

export const PLAN_BUILTIN_COLUMN_MAP: Record<string, TPlanColumnMeta> = PLAN_BUILTIN_COLUMNS.reduce(
  (acc, column) => ({ ...acc, [column.key]: column }),
  {}
);

/** 名称列钉在最左，不参与拖拽与配置。 */
export const PLAN_NAME_COLUMN_WIDTH = 200;

/** 名称列可被压缩到的下限：列越开越多时先挤名称列，再考虑整体加宽。 */
export const PLAN_NAME_COLUMN_MIN_WIDTH = 160;

/** 表头“＋”按钮占的宽度：行尾留同样空白，列才和表头对齐。 */
export const PLAN_HEADER_ACTION_WIDTH = 28;

/**
 * 左栏所需宽度 = 动作区 + 名称列下限 + 各开启列的固定宽度。
 * 之前这里是写死的 360，列一多就横向溢出、盖到右侧时间轴上（用户截图里的“跑出去”）。
 */
export const getPlanSidebarWidth = (columns: { width: number }[], minimum: number) =>
  Math.max(
    minimum,
    PLAN_HEADER_ACTION_WIDTH +
      PLAN_NAME_COLUMN_MIN_WIDTH +
      columns.reduce((total, column) => total + (column.width ?? 0), 0)
  );

export const getPlanColumnLabel = (key: string, translate?: (key: string) => string, fieldName?: string) => {
  const meta = PLAN_BUILTIN_COLUMN_MAP[key];
  if (!meta) return fieldName ?? "字段";
  if (!translate) return meta.label;
  const translated = translate(meta.labelKey);
  // i18next 找不到 key 时会原样返回 key，这时退回中文兜底文案。
  return translated && translated !== meta.labelKey ? translated : meta.label;
};

export const getPlanColumnAlign = (key: string): TPlanColumnAlign => PLAN_BUILTIN_COLUMN_MAP[key]?.align ?? "left";
