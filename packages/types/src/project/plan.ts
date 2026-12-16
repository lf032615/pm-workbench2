/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TPlanRelationType = "FS" | "SS" | "FF" | "SF";

export type TPlanConstraint = "ASAP" | "SNET";

/** MS Project 的 Task Mode：自动计划的行由引擎排，手动计划的行保留人填的日期。 */
export type TPlanTaskMode = "AUTO" | "MANUAL";

export interface IPlanDependency {
  id: string;
  source_issue: string;
  target_issue: string;
  source_sequence_id: number;
  target_sequence_id: number;
  relation_type: TPlanRelationType;
  lag_days: number;
  created_at: string;
  updated_at: string;
}

export interface IPlanDependencyListResponse {
  dependencies: IPlanDependency[];
  version?: number;
  /** `target sequence id -> "3FS+2D,5SS"` for the gantt left column. */
  expressions: Record<string, string>;
  /** `sequence id -> "1.2.3"` WBS 大纲号，与 MSPDI 导出同一套编号。 */
  outline?: Record<string, string>;
  /** `sequence id -> "SNET"`，只有锁了开始日的工作项才出现，未出现即 ASAP。 */
  constraints?: Record<string, string>;
  /** `sequence id -> "MANUAL"`，只有手动计划的行才出现，未出现即 AUTO。 */
  modes?: Record<string, string>;
  /** `sequence id -> true`，只有被标记成里程碑（零工期）的行才出现。 */
  milestones?: Record<string, boolean>;
  /** `sequence id -> 浮动`，关键任务（浮动 0 天）在甘特条上标红。 */
  metrics?: TPlanFloatMap;
}

export interface IPlanChange {
  task_id: number;
  old_start: string | null;
  old_finish: string | null;
  new_start: string | null;
  new_finish: string | null;
  reason: string;
}

/** 批次里的一条日期改动，供「变更记录」抽屉按行展示。 */
export interface IPlanBatchDateEntry {
  kind: "dates";
  sequence_id: number | null;
  name: string;
  old_start: string | null;
  old_finish: string | null;
  new_start: string | null;
  new_finish: string | null;
}

/** 批次里的一条开关改动（约束 / 计划模式 / 里程碑）。 */
export interface IPlanBatchFieldEntry {
  kind: "field";
  sequence_id: number | null;
  name: string;
  field: string;
  before: string | boolean | null;
  after: string | boolean | null;
}

export interface IPlanBatch {
  batch_id: string;
  kind: string;
  /** 这批写入落在哪份计划上（多计划隔离；老数据可为空）。 */
  plan_id?: string | null;
  plan_name?: string | null;
  created_at: string | null;
  created_by: string | null;
  undone: boolean;
  entries: (IPlanBatchDateEntry | IPlanBatchFieldEntry)[];
  added_edges: number;
  removed_edges: number;
}

export interface IPlanBatchListResponse {
  batches: IPlanBatch[];
  version: number;
}

/** 计划体检的一条：哪一行、多严重、什么病、怎么修。 */
export interface IPlanHealthIssue {
  sequence_id: number | null;
  name: string;
  wbs: string;
  level: "error" | "warning";
  code: string;
  message: string;
}

export interface IPlanHealthResponse {
  issues: IPlanHealthIssue[];
  summary: {
    tasks: number;
    links: number;
    critical: number;
    errors: number;
    warnings: number;
  };
  version: number;
}

/** MS Project XML 导入的试算结果：只回规模与前 20 行，不落库。 */
export interface IPlanImportPreview {
  dry_run: true;
  tasks: number;
  summaries: number;
  milestones: number;
  manual: number;
  links: number;
  preview: {
    name: string;
    level: number;
    summary: boolean;
    milestone: boolean;
    start: string | null;
    finish: string | null;
  }[];
}

/** 正式导入的落库结果。 */
export interface IPlanImportResult extends IPlanResult {
  imported: number;
  links: number;
  version: number;
}

/** 一条关系冲突：哪一行、为什么、以及要标红的哪条连线。 */
export interface IPlanConflict {
  task_id: number;
  message: string;
  link?: {
    id: string;
    source: number;
    target: number;
    relation_type: TPlanRelationType;
  } | null;
}

/** What every write endpoint returns after the engine ran: the changes to show as a toast. */
export interface IPlanResult {
  /** Monotonic plan version after the write; used as the optimistic-lock token. */
  version?: number;
  /** Undo receipt of this write, when the server recorded one. */
  batch_id?: string | null;
  changes: IPlanChange[];
  conflicts: IPlanConflict[];
  oscillated: boolean;
  rounds: number;
}

export interface IPlanDependencyWriteResult extends IPlanResult {
  dependency: IPlanDependency;
  created?: boolean;
}

export interface IPlanPredecessorResult extends IPlanResult {
  expression: string;
}

/** PATCH 开始约束（ASAP｜SNET）的回包。 */
export interface IPlanConstraintResult {
  constraint: TPlanConstraint;
  anchor: string | null;
  constraints: Record<string, string>;
  version?: number;
}

/** PATCH 计划模式的回包。 */
export interface IPlanTaskModeResult {
  task_mode: TPlanTaskMode;
  modes: Record<string, string>;
  version?: number;
}

/** PATCH 里程碑标记的回包：返回整张表，前端直接替换。 */
export interface IPlanMilestoneResult {
  is_milestone: boolean;
  milestones: Record<string, boolean>;
  version?: number;
}

/** PATCH 工期（工作日整数天）的回包：改工期等于挪完成日，再按依赖顺延。 */
export interface IPlanDurationResult extends IPlanResult {
  duration_days: number;
}

/** 工作项属性面板的只读排程派生值：WBS 编号与浮动时间。 */
export interface IPlanMetrics {
  /** WBS 编号（如 "1.2.3"），不在计划里时为 null。 */
  wbs: string | null;
  /** 大纲层级，0 表示顶层。 */
  wbs_level: number;
  /** 浮动时间（工作日整数天），null 表示不适用（汇总行/手动行/无日期）。 */
  total_slack_days: number | null;
  /** 浮动时间是否为零（关键路径上）。 */
  critical: boolean;
  /** 不适用时的原因码，前端据此决定提示文案。 */
  reason: "not_scheduled" | "summary" | "manual" | "no_dates" | null;
}

/** 一行浮动时间的紧凑形态：甘特条标红只读这两个值。 */
export interface IPlanFloatEntry {
  total_slack_days: number;
  critical: boolean;
  /** 工作日工期：左栏输入框的初值与它同源，条宽折算的天数在假期场景会偏。 */
  duration_days?: number | null;
}

/** `sequence id -> 浮动`，随 dependencies 一起下发，避免逐行请求。 */
export type TPlanFloatMap = Record<string, IPlanFloatEntry>;

export interface IPlanDependencyPayload {
  /** Optimistic-lock token; omitted for the first write of a session. */
  plan_version?: number;
  source_issue_id: string;
  target_issue_id: string;
  relation_type?: TPlanRelationType;
  lag_days?: number;
}

export interface IPlanDependencyUpdatePayload {
  plan_version?: number;
  relation_type?: TPlanRelationType;
  lag_days?: number;
}

/** ClickUp 式字段库：项目自定义字段 + 每人的左栏列布局。 */
export type TCustomFieldType = "text" | "number" | "date" | "select" | "member";

export interface IPlanCustomField {
  id: string;
  name: string;
  field_type: TCustomFieldType;
  options: string[];
  width: number;
  sort_order: number;
  show_in_gantt: boolean;
  value?: unknown;
}

export interface IPlanCustomFieldListResponse {
  fields: IPlanCustomField[];
  types: TCustomFieldType[];
}

export interface IPlanColumn {
  /** `name` / `predecessors` / `duration` / `assignees` / `dates` / `field:<uuid>` */
  key: string;
  width: number;
  visible: boolean;
}

export interface IPlanColumnListResponse {
  columns: IPlanColumn[];
  builtin_keys: string[];
}

/** `issue_id -> field_id -> value` */
export type TCustomFieldValueMap = Record<string, Record<string, unknown>>;
