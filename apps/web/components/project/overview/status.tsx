/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import Link from "next/link";
import { CyclesOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverviewWeek } from "@plane/types";

type TProps = {
  workspaceSlug: string;
  projectId: string;
  week: IProjectOverviewWeek;
  activeCycle: { id: string; name: string } | null;
};

export function ProjectOverviewStatus({ workspaceSlug, projectId, week, activeCycle }: TProps) {
  const { t } = useTranslation();

  const cards = [
    { key: "completed_this_week", label: t("project_overview.status.completed_this_week"), value: week.completed },
    { key: "created_this_week", label: t("project_overview.status.created_this_week"), value: week.created },
    { key: "open", label: t("project_overview.status.open"), value: week.open },
    { key: "overdue", label: t("project_overview.status.overdue"), value: week.overdue },
  ];

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-body-sm-medium text-secondary">{t("project_overview.status.title")}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map((card) => (
          <div key={card.key} className="rounded-lg border border-subtle px-4 py-3">
            <div className="text-caption-sm-regular text-tertiary">{card.label}</div>
            <div className="mt-1 text-h5-semibold text-primary">{card.value}</div>
          </div>
        ))}
      </div>
      <div className="flex h-8 items-center gap-2 text-caption-md-regular text-tertiary">
        <CyclesOutline className="size-4 flex-shrink-0" />
        <span className="flex-shrink-0">{t("project_overview.status.active_cycle")}</span>
        {activeCycle ? (
          <Link
            href={`/${workspaceSlug}/projects/${projectId}/cycles/${activeCycle.id}`}
            className="truncate text-secondary hover:text-primary"
          >
            {activeCycle.name}
          </Link>
        ) : (
          <span className="truncate">{t("project_overview.status.no_active_cycle")}</span>
        )}
      </div>
    </section>
  );
}
