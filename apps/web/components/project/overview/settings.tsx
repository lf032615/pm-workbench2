/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { observer } from "mobx-react";
// plane imports
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { cn } from "@plane/utils";
// components
import { ProjectSettingsLabelList } from "@/components/labels";
import { ProjectStateRoot } from "@/components/project-states";
import { ProjectFeaturesList } from "@/components/project/settings/features-list";
// hooks
import { useUserPermissions } from "@/hooks/store/user";

type TCompactSettingBlockProps = {
  title: string;
  children: ReactNode;
  scrollable?: boolean;
  maxHeightClassName?: string;
};

function CompactSettingBlock(props: TCompactSettingBlockProps) {
  const { title, children, scrollable = false, maxHeightClassName } = props;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-caption-md-medium text-secondary">{title}</span>
      <div
        className={cn(
          scrollable && "overflow-y-auto pr-1",
          scrollable ? (maxHeightClassName ?? "max-h-[280px]") : undefined
        )}
      >
        {children}
      </div>
    </div>
  );
}

type TProjectOverviewSettingsProps = {
  workspaceSlug: string;
  projectId: string;
};

/**
 * 项目设置（状态 / 标签 / 功能开关）直接放在概览里，不再跳到设置页。
 *
 * 成员和日历已经有独立页面，这里不重复。三块并排铺满整行，
 * 比塞在右侧窄栏里更容易看全状态组和功能开关。
 */
export const ProjectOverviewSettings = observer(function ProjectOverviewSettings(props: TProjectOverviewSettingsProps) {
  const { workspaceSlug, projectId } = props;
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.PROJECT, workspaceSlug, projectId);

  return (
    <section className="mt-6 rounded-xl border border-subtle bg-surface-1 p-5">
      <h2 className="mb-4 text-body-md-semibold text-primary">{t("project_overview.settings.title")}</h2>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <CompactSettingBlock
          title={t("project_overview.settings.states")}
          scrollable
          maxHeightClassName="max-h-[320px]"
        >
          <ProjectStateRoot workspaceSlug={workspaceSlug} projectId={projectId} compact />
        </CompactSettingBlock>

        <CompactSettingBlock
          title={t("project_overview.settings.labels")}
          scrollable
          maxHeightClassName="max-h-[320px]"
        >
          <ProjectSettingsLabelList embedded />
        </CompactSettingBlock>

        <CompactSettingBlock title={t("project_overview.settings.features")}>
          <ProjectFeaturesList workspaceSlug={workspaceSlug} projectId={projectId} isAdmin={isAdmin} embedded />
        </CompactSettingBlock>
      </div>
    </section>
  );
});
