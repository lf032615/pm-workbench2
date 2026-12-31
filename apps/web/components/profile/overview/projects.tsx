/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import Link from "next/link";
import type { ComponentProps } from "react";
import { useParams } from "next/navigation";
import { useTranslation } from "@plane/i18n";
import type { TProjectStatus, IUserProfileProjectSegregation } from "@plane/types";
import { Logo } from "@plane/blocks/emoji-icon-picker";
// components
import { DataTable } from "@/components/common/data-table";
import { getProjectStatusDotClass, getProjectStatusLabel } from "@/components/project/project-status";
// hooks
import { useProject } from "@/hooks/store/use-project";

type Props = {
  userProjectsData: IUserProfileProjectSegregation | undefined;
};

type TRow = {
  id: string;
  name: string;
  logo: ComponentProps<typeof Logo>["logo"];
  status: TProjectStatus | undefined;
  total: number;
  pending: number;
  overdue: number;
  completed: number;
  percent: number | null;
};

/**
 * 「我的工作」按项目汇总。
 *
 * 单人版没有"同事的个人主页"这层语义，右半边那张个人资料卡（封面/头像/加入时间/时区）已经删掉。
 * 口径也换成**项目维度**：工作项改用责任角色指派后，"指派给我"永远是 0，
 * 所以这里看的是每个项目的全部 / 进行中 / 已逾期 / 已完成 / 完成率。
 */
export function ProfileProjectBreakdown({ userProjectsData }: Props) {
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const { getProjectById } = useProject();

  const rows: TRow[] = (userProjectsData?.project_data ?? [])
    .map((project) => {
      const details = getProjectById(project.id);
      const total = project.total_issues ?? 0;
      const done = project.completed_issues;
      return {
        id: project.id,
        name: project.name ?? details?.name ?? "—",
        logo: details?.logo_props,
        status: (project.status ?? details?.status) as TProjectStatus | undefined,
        total,
        pending: project.pending_issues,
        overdue: project.overdue_issues ?? 0,
        completed: done,
        percent: total === 0 ? null : Math.round((done / total) * 100),
      };
    })
    .toSorted((a, b) => b.total - a.total);

  if (!rows.length) return null;

  const numberCell = (value: number, className?: string) => (
    <span className={className ?? "text-secondary"}>{value}</span>
  );

  return (
    <div className="@container space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-h6-medium">{t("profile.projects.title")}</h3>
        <span className="text-caption-xs-regular text-tertiary">{t("profile.projects.description")}</span>
      </div>
      <DataTable
        columns={[
          {
            key: "name",
            content: t("projects"),
            tdRender: (row) => (
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="grid size-4 shrink-0 place-items-center">
                  <Logo logo={row.logo} size={16} />
                </span>
                {workspaceSlugString ? (
                  <Link
                    href={`/${workspaceSlugString}/projects/${row.id}/overview`}
                    className="truncate text-body-xs-medium text-primary hover:underline"
                  >
                    {row.name}
                  </Link>
                ) : (
                  <span className="truncate text-body-xs-medium text-primary">{row.name}</span>
                )}
              </span>
            ),
          },
          {
            key: "status",
            content: t("profile.projects.status"),
            tdRender: (row) => (
              <span className="inline-flex items-center gap-1 text-caption-sm-regular whitespace-nowrap text-tertiary">
                <span className={`size-1.5 shrink-0 rounded-full ${getProjectStatusDotClass(row.status)}`} />
                {getProjectStatusLabel(row.status)}
              </span>
            ),
          },
          { key: "total", content: t("profile.projects.total"), tdRender: (row) => numberCell(row.total) },
          {
            key: "pending",
            content: t("profile.projects.pending"),
            tdRender: (row) => numberCell(row.pending, "font-medium text-primary"),
          },
          {
            key: "overdue",
            content: t("profile.projects.overdue"),
            tdRender: (row) => numberCell(row.overdue, row.overdue > 0 ? "text-danger-primary" : undefined),
          },
          { key: "completed", content: t("profile.projects.completed"), tdRender: (row) => numberCell(row.completed) },
          {
            key: "percent",
            content: t("profile.projects.percent"),
            tdRender: (row) =>
              row.percent === null ? (
                <span className="text-tertiary">—</span>
              ) : (
                numberCell(
                  row.percent,
                  row.percent <= 35
                    ? "text-danger-primary"
                    : row.percent <= 70
                      ? "text-warning-primary"
                      : "text-success-primary"
                )
              ),
          },
        ]}
        data={rows}
        keyExtractor={(row) => row.id}
      />
    </div>
  );
}
