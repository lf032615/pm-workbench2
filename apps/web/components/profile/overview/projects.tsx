/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { useTranslation } from "@plane/i18n";
import type { IUserProfileProjectSegregation } from "@plane/types";
import { Logo } from "@plane/blocks/emoji-icon-picker";
// hooks
import { useProject } from "@/hooks/store/use-project";

type Props = {
  userProjectsData: IUserProfileProjectSegregation | undefined;
};

/**
 * 「我的工作」按项目汇总。
 *
 * 单人版没有"同事的个人主页"这层语义，右半边那张个人资料卡（封面/头像/加入时间/时区）已经删掉，
 * 项目维度的数字挪到这里来——一个页面看完全部项目在我这边的任务量。
 */
export function ProfileProjectBreakdown({ userProjectsData }: Props) {
  const { t } = useTranslation();
  const { getProjectById } = useProject();

  const rows = (userProjectsData?.project_data ?? [])
    .map((project) => {
      const details = getProjectById(project.id);
      const assigned = project.assigned_issues;
      const done = project.completed_issues;
      return {
        id: project.id,
        name: details?.name ?? "—",
        logo: details?.logo_props,
        created: project.created_issues,
        assigned,
        pending: project.pending_issues,
        completed: done,
        percent: assigned === 0 ? null : Math.round((done / assigned) * 100),
      };
    })
    .sort((a, b) => b.assigned - a.assigned);

  if (!rows.length) return null;

  return (
    <div className="@container space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-h6-medium">按项目</h3>
        <span className="text-caption-xs-regular text-tertiary">全部项目合并统计，按指派给我的数量排序</span>
      </div>
      <div className="overflow-hidden rounded-xl border border-subtle-1">
        <div className="grid grid-cols-[minmax(0,1fr)_repeat(4,72px)_64px] gap-2 bg-layer-1 px-3 py-2 text-caption-xs-medium text-tertiary">
          <span>项目</span>
          <span className="text-right">我创建</span>
          <span className="text-right">指派给我</span>
          <span className="text-right">即将到期</span>
          <span className="text-right">已完成</span>
          <span className="text-right">完成率</span>
        </div>
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-[minmax(0,1fr)_repeat(4,72px)_64px] items-center gap-2 border-t border-subtle-1 px-3 py-2 text-body-xs-regular"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden className="grid size-4 shrink-0 place-items-center">
                <Logo logo={row.logo} />
              </span>
              <span className="truncate">{row.name}</span>
            </span>
            <span className="text-right text-secondary">{row.created}</span>
            <span className="text-right font-medium">{row.assigned}</span>
            <span className="text-right text-secondary">{row.pending}</span>
            <span className="text-right text-secondary">{row.completed}</span>
            <span
              className={`text-right ${row.percent === null ? "text-tertiary" : row.percent <= 35 ? "text-danger-primary" : row.percent <= 70 ? "text-warning-primary" : "text-success-primary"}`}
            >
              {row.percent === null ? "—" : `${row.percent}%`}
            </span>
          </div>
        ))}
      </div>
      {/* 空数组时不渲染整块，避免"我的工作"顶部出现一张空表 */}
      <span className="sr-only">{t("issues")}</span>
    </div>
  );
}
