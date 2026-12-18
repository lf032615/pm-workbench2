/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { setPromiseToast } from "@plane/blocks/toast";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import type { IProject } from "@plane/types";
import { CalendarOutline, CyclesOutline, ModuleOutline, PagesOutline, ViewsOutline } from "@makeplane/propel/icons";
// components
import { SettingsBoxedControlItem } from "@/components/settings/boxed-control-item";
import { SettingsHeading } from "@/components/settings/heading";
// hooks
import { useProject } from "@/hooks/store/use-project";
// plane web imports
import { UpgradeBadge } from "@/components/workspace/upgrade-badge";
// local imports
import { ProjectFeatureToggle } from "./helper";

type Props = {
  workspaceSlug: string;
  projectId: string;
  isAdmin: boolean;
  embedded?: boolean;
};

const PROJECT_FEATURES_LIST = {
  cycles: {
    key: "cycles",
    property: "cycle_view",
    title: "周期",
    description: "按项目设定周期长度，每个周期的频率可以不同。",
    icon: <CyclesOutline className="h-5 w-5 flex-shrink-0 rotate-180 text-tertiary" />,
    isPro: false,
    isEnabled: true,
  },
  modules: {
    key: "modules",
    property: "module_view",
    title: "模块",
    description: "把工作拆成带负责人和指派人的子项目式分组。",
    icon: <ModuleOutline width={20} height={20} className="flex-shrink-0 text-tertiary" />,
    isPro: false,
    isEnabled: true,
  },
  views: {
    key: "views",
    property: "issue_views_view",
    title: "视图",
    description: "保存排序、筛选与显示方式，方便下次使用或分享。",
    icon: <ViewsOutline className="h-5 w-5 flex-shrink-0 text-tertiary" />,
    isPro: false,
    isEnabled: true,
  },
  pages: {
    key: "pages",
    property: "page_view",
    title: "页面",
    description: "像写文档一样随手记录。",
    icon: <PagesOutline className="h-5 w-5 flex-shrink-0 text-tertiary" />,
    isPro: false,
    isEnabled: true,
  },
  calendars: {
    key: "calendars",
    property: "calendar_view",
    title: "日历",
    description: "管理项目工作日、节假日与调休日。",
    icon: <CalendarOutline className="h-5 w-5 flex-shrink-0 text-tertiary" />,
    isPro: false,
    isEnabled: true,
  },
};

export const ProjectFeaturesList = observer(function ProjectFeaturesList(props: Props) {
  const { workspaceSlug, projectId, isAdmin, embedded = false } = props;
  // store hooks
  const { t } = useTranslation();
  const { getProjectById, updateProject } = useProject();
  // derived values
  const currentProjectDetails = getProjectById(projectId);

  const handleSubmit = (_featureKey: string, featureProperty: string) => {
    if (!workspaceSlug || !projectId || !currentProjectDetails) return;

    // making the request to update the project feature
    const settingsPayload = {
      [featureProperty]: !currentProjectDetails?.[featureProperty as keyof IProject],
    };
    const updateProjectPromise = updateProject(workspaceSlug, projectId, settingsPayload);

    setPromiseToast(updateProjectPromise, {
      loading: "Updating project feature...",
      success: {
        title: "成功",
        message: () => "Project feature updated successfully.",
      },
      error: {
        title: "出错了",
        message: () => "Something went wrong while updating project feature. Please try again.",
      },
    });
  };

  if (embedded) {
    return (
      <div className="flex flex-col gap-1.5">
        {Object.entries(PROJECT_FEATURES_LIST).map(([featureItemKey, featureItem]) => (
          <div
            key={featureItemKey}
            className="flex items-center justify-between gap-2 rounded-md border border-subtle bg-layer-1 px-2.5 py-1.5"
          >
            <span className="min-w-0 truncate text-body-xs-medium text-primary">{featureItem.title}</span>
            <ProjectFeatureToggle
              workspaceSlug={workspaceSlug}
              projectId={projectId}
              featureItem={featureItem}
              value={Boolean(currentProjectDetails?.[featureItem.property as keyof IProject])}
              handleSubmit={handleSubmit}
              disabled={!isAdmin}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-y-4">
      <SettingsHeading
        title={t("projects_and_issues")}
        description={t("projects_and_issues_description")}
        variant="h5"
      />
      {Object.entries(PROJECT_FEATURES_LIST).map(([featureItemKey, featureItem]) => (
        <SettingsBoxedControlItem
          key={featureItemKey}
          title={
            <span>
              {t("common.actions.enable")} <span className="lowercase">{t(featureItem.key)}</span>
            </span>
          }
          titleAccessory={
            featureItem.isPro ? (
              <Tooltip label="Pro 功能">
                <UpgradeBadge className="rounded-sm" />
              </Tooltip>
            ) : undefined
          }
          description={t(`${featureItem.key}_description`)}
          control={
            <ProjectFeatureToggle
              workspaceSlug={workspaceSlug}
              projectId={projectId}
              featureItem={featureItem}
              value={Boolean(currentProjectDetails?.[featureItem.property as keyof IProject])}
              handleSubmit={handleSubmit}
              disabled={!isAdmin}
            />
          }
        />
      ))}
    </section>
  );
});
