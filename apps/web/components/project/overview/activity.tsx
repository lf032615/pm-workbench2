/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import Link from "next/link";
import { Avatar } from "@makeplane/propel/components/avatar";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverviewActivity } from "@plane/types";
import { calculateTimeAgo, getFileURL } from "@plane/utils";

// Activity rows record the raw model field; the ones a project overview surfaces
// map onto labels the rest of the app already ships.
const FIELD_LABELS: Record<string, string> = {
  name: "common.name",
  description: "common.description",
  state: "common.state",
  priority: "common.priority",
  assignees: "common.assignees",
  labels: "common.labels",
  parent: "common.parent",
  start_date: "start_date",
  target_date: "target_date",
};

type TProps = {
  workspaceSlug: string;
  activity: IProjectOverviewActivity[];
};

export function ProjectOverviewActivity({ workspaceSlug, activity }: TProps) {
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-body-sm-medium text-secondary">{t("project_overview.activity.title")}</h2>

      {activity.length === 0 ? (
        <p className="text-body-sm-regular text-tertiary">{t("project_overview.activity.empty")}</p>
      ) : (
        <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
          {activity.map((row) => {
            const fieldLabel = row.field ? FIELD_LABELS[row.field] : undefined;
            const verbLabel =
              row.verb === "created" ? t("project_overview.activity.created") : t("project_overview.activity.updated");

            return (
              <div key={row.id} className="flex min-w-0 items-center gap-2 px-4 py-2">
                <Avatar
                  alt={row.actor_name ?? ""}
                  fallback={row.actor_name?.[0]?.toUpperCase() ?? "?"}
                  src={getFileURL(row.actor_avatar ?? "")}
                  size="xs"
                />
                <span className="shrink-0 text-body-sm-medium text-primary">
                  {row.actor_name ?? t("project_overview.unassigned")}
                </span>
                <span className="shrink-0 text-body-sm-regular text-tertiary">{verbLabel}</span>
                {row.identifier && (
                  <Link
                    href={`/${workspaceSlug}/browse/${row.identifier}/`}
                    className="flex min-w-0 items-center gap-1.5 text-body-sm-regular text-secondary hover:text-primary"
                  >
                    <span className="shrink-0 text-caption-md-regular text-tertiary">{row.identifier}</span>
                    <span className="truncate">{row.issue_name}</span>
                  </Link>
                )}
                {fieldLabel && (
                  <span className="shrink-0 text-caption-md-regular text-tertiary">· {t(fieldLabel)}</span>
                )}
                <span className="ml-auto shrink-0 text-caption-md-regular text-tertiary">
                  {calculateTimeAgo(row.created_at)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
