/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Avatar } from "@makeplane/propel/components/avatar";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverviewCounts, IProjectOverviewMeta } from "@plane/types";
import { renderFormattedDate } from "@plane/utils";

type TProps = {
  workspaceSlug: string;
  projectId: string;
  project: IProjectOverviewMeta;
  counts: IProjectOverviewCounts;
};

function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex h-8 items-center justify-between gap-3">
      <span className="shrink-0 text-caption-md-regular text-tertiary">{label}</span>
      <div className="flex min-w-0 items-center justify-end gap-2 text-body-sm-regular text-primary">{children}</div>
    </div>
  );
}

export function ProjectOverviewProperties({ workspaceSlug, projectId, project, counts }: TProps) {
  const { t } = useTranslation();

  const countRows: { key: keyof IProjectOverviewCounts; labelKey: string; href: string }[] = [
    { key: "work_items", labelKey: "common.work_items", href: `/${workspaceSlug}/projects/${projectId}/issues` },
    { key: "cycles", labelKey: "sidebar.cycles", href: `/${workspaceSlug}/projects/${projectId}/cycles` },
    { key: "modules", labelKey: "sidebar.modules", href: `/${workspaceSlug}/projects/${projectId}/modules` },
    { key: "views", labelKey: "sidebar.views", href: `/${workspaceSlug}/projects/${projectId}/views` },
    { key: "pages", labelKey: "sidebar.pages", href: `/${workspaceSlug}/projects/${projectId}/pages` },
    { key: "calendars", labelKey: "sidebar.calendars", href: `/${workspaceSlug}/projects/${projectId}/calendars` },
  ];

  const span =
    project.start_date || project.target_date
      ? `${renderFormattedDate(project.start_date) ?? "—"} → ${renderFormattedDate(project.target_date) ?? "—"}`
      : "—";

  return (
    <aside className="flex w-full shrink-0 flex-col gap-4 xl:w-[320px]">
      <div className="flex flex-col">
        <PropertyRow label={t("lead")}>
          {project.lead ? (
            <>
              <Avatar
                alt={project.lead.display_name}
                fallback={project.lead.display_name?.[0]?.toUpperCase()}
                src={project.lead.avatar_url ?? undefined}
                size="xs"
              />
              <span className="truncate">{project.lead.display_name}</span>
            </>
          ) : (
            <span className="text-tertiary">{t("project_overview.unassigned")}</span>
          )}
        </PropertyRow>

        <PropertyRow label={t("common.members")}>
          {counts.members === 0 ? (
            <span className="text-tertiary">—</span>
          ) : (
            <span className="tabular-nums">{counts.members}</span>
          )}
        </PropertyRow>

        <PropertyRow label={t("project_overview.properties.range")}>
          <span className="truncate text-caption-md-regular text-secondary">{span}</span>
        </PropertyRow>
      </div>

      <div className="flex flex-col">
        {countRows.map((row) => (
          <Link
            key={row.key}
            href={row.href}
            className="-mx-2 flex h-8 items-center justify-between gap-3 rounded-md px-2 hover:bg-surface-2"
          >
            <span className="text-caption-md-regular text-tertiary">{t(row.labelKey)}</span>
            <span className="text-body-sm-regular text-primary tabular-nums">{counts[row.key]}</span>
          </Link>
        ))}
      </div>

      <div className="flex flex-col">
        <PropertyRow label={t("common.created_by")}>
          <span className="truncate">{project.created_by_name ?? "—"}</span>
        </PropertyRow>
        <PropertyRow label={t("common.created_at")}>
          <span className="truncate text-caption-md-regular text-secondary">
            {renderFormattedDate(project.created_at) ?? "—"}
          </span>
        </PropertyRow>
        <PropertyRow label={t("common.updated_at")}>
          <span className="truncate text-caption-md-regular text-secondary">
            {renderFormattedDate(project.updated_at) ?? "—"}
          </span>
        </PropertyRow>
      </div>

      <div className="flex flex-col border-t border-subtle pt-3">
        <span className="mb-1 px-2 text-caption-md-medium text-tertiary">项目设置</span>
        {[
          { id: "overview-members", label: "成员" },
          { id: "overview-states", label: "状态" },
          { id: "overview-labels", label: "标签" },
          { id: "overview-calendars", label: "日历" },
          { id: "overview-features", label: "功能开关" },
        ].map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="-mx-2 flex h-8 items-center rounded-md px-2 text-caption-md-regular text-secondary hover:bg-surface-2 hover:text-primary"
          >
            {section.label}
          </a>
        ))}
      </div>
    </aside>
  );
}
