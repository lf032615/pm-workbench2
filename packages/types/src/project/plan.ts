/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TPlanRelationType = "FS" | "SS" | "FF" | "SF";

export type TPlanConstraint = "ASAP" | "SNET";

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
}

export interface IPlanChange {
  task_id: number;
  old_start: string | null;
  old_finish: string | null;
  new_start: string | null;
  new_finish: string | null;
  reason: string;
}

export interface IPlanConflict {
  task_id: number;
  message: string;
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
