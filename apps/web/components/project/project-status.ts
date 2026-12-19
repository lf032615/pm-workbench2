/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TProjectStatus } from "@plane/types";

export const PROJECT_STATUS_OPTIONS: { value: TProjectStatus; label: string }[] = [
  { value: "pre_evaluation", label: "前期评估" },
  { value: "in_progress", label: "进行中" },
  { value: "paused", label: "暂停" },
  { value: "completed", label: "完成" },
  { value: "terminated", label: "终止" },
];

export const PROJECT_STATUS_LABELS: Record<TProjectStatus, string> = {
  pre_evaluation: "前期评估",
  in_progress: "进行中",
  paused: "暂停",
  completed: "完成",
  terminated: "终止",
};

export const PROJECT_STATUS_DOT_CLASS: Record<TProjectStatus, string> = {
  pre_evaluation: "bg-warning-primary",
  in_progress: "bg-accent-primary",
  paused: "bg-danger-primary",
  completed: "bg-success-primary",
  terminated: "bg-placeholder",
};

export const getProjectStatusLabel = (status?: TProjectStatus | null) =>
  status ? (PROJECT_STATUS_LABELS[status] ?? status) : "进行中";

export const getProjectStatusDotClass = (status?: TProjectStatus | null) =>
  status ? (PROJECT_STATUS_DOT_CLASS[status] ?? "bg-accent-primary") : "bg-accent-primary";
