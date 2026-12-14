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
}

export interface IPlanChange {
  task_id: number;
  old_start: string | null;
  old_finish: string | null;
  new_start: string | null;
  new_finish: string | null;
  reason: string;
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
