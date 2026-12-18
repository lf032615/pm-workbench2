/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { observer } from "mobx-react";
// plane imports
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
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
    <div className="flex flex-col gap-1.5">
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
 * Compact project settings under the overview right sidebar:
 * states, labels and feature switches can be maintained inline. Members and calendars
 * already have dedicated project pages and are intentionally not repeated here.
 */
export const ProjectOverviewSettings = observer(function ProjectOverviewSettings(props: TProjectOverviewSettingsProps) {
  const { workspaceSlug, projectId } = props;
  const { allowPermissions } = useUserPermissions();
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.PROJECT, workspaceSlug, projectId);

  return (
    <div className="flex flex-col gap-4 border-t border-subtle pt-3">
      <span className="text-caption-md-medium text-tertiary">项目设置</span>

      <CompactSettingBlock title="状态" scrollable maxHeightClassName="max-h-[300px]">
        <ProjectStateRoot workspaceSlug={workspaceSlug} projectId={projectId} compact />
      </CompactSettingBlock>

      <CompactSettingBlock title="标签" scrollable maxHeightClassName="max-h-[260px]">
        <ProjectSettingsLabelList embedded />
      </CompactSettingBlock>

      <CompactSettingBlock title="功能开关">
        <ProjectFeaturesList workspaceSlug={workspaceSlug} projectId={projectId} isAdmin={isAdmin} embedded />
      </CompactSettingBlock>
    </div>
  );
});
