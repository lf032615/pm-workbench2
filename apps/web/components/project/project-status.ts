/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { i18nInstance } from "@plane/i18n";
import type { TProjectStatus } from "@plane/types";

/** 侧栏分组、筛选用：固定顺序，进行中永远排最前。 */
export const PROJECT_STATUS_ORDER: TProjectStatus[] = [
  "in_progress",
  "pre_evaluation",
  "paused",
  "completed",
  "terminated",
];

export const PROJECT_STATUS_OPTIONS: { value: TProjectStatus; label: string }[] = PROJECT_STATUS_ORDER.map(
  (status) => ({ value: status, label: i18nInstance.t(`project.status.${status}`) })
);

export const PROJECT_STATUS_DOT_CLASS: Record<TProjectStatus, string> = {
  pre_evaluation: "bg-warning-primary",
  in_progress: "bg-accent-primary",
  paused: "bg-danger-primary",
  completed: "bg-success-primary",
  terminated: "bg-placeholder",
};

export const getProjectStatusLabel = (status?: TProjectStatus | null) =>
  status ? i18nInstance.t(`project.status.${status}`) : i18nInstance.t("project.status.in_progress");

export const getProjectStatusDotClass = (status?: TProjectStatus | null) =>
  status ? (PROJECT_STATUS_DOT_CLASS[status] ?? "bg-accent-primary") : "bg-accent-primary";
