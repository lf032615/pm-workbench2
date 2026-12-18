/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { observer } from "mobx-react";
// plane imports
import { CalendarOutline, CyclesOutline, LabelsOutline, MembersOutline, StateOutline } from "@makeplane/propel/icons";
import { cn } from "@plane/utils";
// components
import { CalendarRoot } from "@/components/calendars/calendar-root";
import { ProjectSettingsLabelList } from "@/components/labels";
import { ProjectStateRoot } from "@/components/project-states";
import { ResponsibleRolesManager } from "@/components/roles/roles-manager";
import { ProjectFeaturesList } from "@/components/project/settings/features-list";

type TSettingsCardProps = {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
};

function SettingsCard(props: TSettingsCardProps) {
  const { id, title, description, icon, children, className } = props;

  return (
    <section id={id} className={cn("scroll-mt-6 rounded-xl border border-subtle bg-surface-1 p-5", className)}>
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-md bg-layer-2 text-tertiary">{icon}</span>
          <h3 className="text-body-md-medium text-primary">{title}</h3>
        </div>
        <p className="mt-1 text-caption-md-regular text-tertiary">{description}</p>
      </div>
      {children}
    </section>
  );
}

type TProjectOverviewSettingsProps = {
  workspaceSlug: string;
  projectId: string;
  isAdmin: boolean;
};

/**
 * Inline project settings on the overview page so members, states, labels, calendars
 * and feature switches can be maintained without leaving the project overview.
 */
export const ProjectOverviewSettings = observer(function ProjectOverviewSettings(props: TProjectOverviewSettingsProps) {
  const { workspaceSlug, projectId, isAdmin } = props;

  return (
    <section className="mt-8 border-t border-subtle pt-6">
      <div className="mb-4">
        <h2 className="text-h5-medium text-primary">项目设置</h2>
        <p className="mt-1 text-caption-md-regular text-tertiary">
          直接在概况页维护成员、状态、标签、日历与功能开关，不用来回切换页面。
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <SettingsCard
          id="overview-members"
          title="成员"
          description="只有姓名和岗位，不绑定账号；工作项的责任角色从这张表选择。"
          icon={<MembersOutline className="size-3.5" />}
        >
          <ResponsibleRolesManager embedded />
        </SettingsCard>

        <SettingsCard
          id="overview-states"
          title="状态"
          description="按未开始、进行中、已完成等分组维护工作项状态。"
          icon={<StateOutline className="size-3.5" />}
        >
          <ProjectStateRoot workspaceSlug={workspaceSlug} projectId={projectId} />
        </SettingsCard>

        <SettingsCard
          id="overview-labels"
          title="标签"
          description="维护项目内的标签分组，可用拖拽调整层级和顺序。"
          icon={<LabelsOutline className="size-3.5" />}
        >
          <ProjectSettingsLabelList embedded />
        </SettingsCard>

        <SettingsCard
          id="overview-features"
          title="功能开关"
          description="控制周期、模块、视图、页面、日历等项目内功能是否显示。"
          icon={<CyclesOutline className="size-3.5" />}
        >
          <ProjectFeaturesList workspaceSlug={workspaceSlug} projectId={projectId} isAdmin={isAdmin} embedded />
        </SettingsCard>

        <SettingsCard
          id="overview-calendars"
          className="xl:col-span-2"
          title="日历"
          description="管理项目工作日、节假日与调休日，甘特排期会按这里的工作日计算。"
          icon={<CalendarOutline className="size-3.5" />}
        >
          <CalendarRoot embedded />
        </SettingsCard>
      </div>
    </section>
  );
});
