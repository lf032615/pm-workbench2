/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { ArchiveOutline, EditOutline, LinkOutline, ProjectsOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverview } from "@plane/types";
import { getFileURL } from "@plane/utils";
// components
import { SwitcherIcon } from "@/components/common/switcher-label";
import { PageHead } from "@/components/core/page-title";
import { ProjectDetailsForm } from "@/components/project/form";
import { ProjectOverviewActivity } from "@/components/project/overview/activity";
import { ProjectOverviewAttachments } from "@/components/project/overview/attachments";
import { ProjectOverviewAttention } from "@/components/project/overview/attention";
import { ProjectOverviewLinks } from "@/components/project/overview/links";
import { ProjectOverviewPlanHealth } from "@/components/project/overview/plan-health";
import { ProjectOverviewProperties } from "@/components/project/overview/properties";
import { ProjectOverviewStatus } from "@/components/project/overview/status";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { useAppRouter } from "@/hooks/use-app-router";
// services
import { ProjectOverviewService } from "@/services/project";

const projectOverviewService = new ProjectOverviewService();

export const ProjectOverviewRoot = observer(function ProjectOverviewRoot() {
  const { workspaceSlug, projectId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const projectIdString = projectId?.toString();
  // plane hooks
  const { t } = useTranslation();
  const router = useAppRouter();
  // states
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  // store hooks
  const { allowPermissions } = useUserPermissions();
  const { getProjectById } = useProject();
  // derived values
  const canEditAttachments = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.PROJECT,
    workspaceSlugString,
    projectIdString
  );
  const isAdmin = allowPermissions(
    [EUserPermissions.ADMIN],
    EUserPermissionsLevel.PROJECT,
    workspaceSlugString,
    projectIdString
  );
  const projectDetails = getProjectById(projectIdString);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setToast({ type: "success", title: "链接已复制" });
    } catch {
      setToast({ type: "error", title: "复制失败，请手动复制地址栏链接" });
    }
  };

  const {
    data: overview,
    isLoading,
    mutate,
  } = useSWR<IProjectOverview>(
    workspaceSlugString && projectIdString ? `PROJECT_OVERVIEW_${workspaceSlugString}_${projectIdString}` : null,
    () => projectOverviewService.getOverview(workspaceSlugString!, projectIdString!)
  );

  const project = overview?.project;

  if (!project) {
    return (
      <div className="flex h-full w-full items-center justify-center text-body-sm-regular text-tertiary">
        {isLoading ? t("common.loading") : t("common.no_data_yet")}
      </div>
    );
  }

  return (
    <>
      <PageHead title={project.name} />
      <div className="px-10 py-6">
        {project.cover_image_url && (
          <div
            className="mb-5 h-32 w-full rounded-lg border border-subtle bg-cover bg-center"
            style={{ backgroundImage: `url(${getFileURL(project.cover_image_url)})` }}
          />
        )}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border border-subtle bg-surface-1">
              <SwitcherIcon logo_props={project.logo_props} LabelIcon={ProjectsOutline} size={16} type="material" />
            </div>
            <div className="min-w-0">
              <div className="text-caption-md-regular text-tertiary">{project.identifier}</div>
              <h1 className="text-h3-semibold text-primary">{project.name}</h1>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              stretch="auto"
              icon={<Icon icon={LinkOutline} />}
              label="复制链接"
              onClick={() => void handleCopyLink()}
            />
            {isAdmin && projectDetails && workspaceSlugString && (
              <Button
                variant="secondary"
                size="sm"
                stretch="auto"
                icon={<Icon icon={EditOutline} />}
                label={isEditingInfo ? "收起项目信息" : "项目信息"}
                onClick={() => setIsEditingInfo((prev) => !prev)}
              />
            )}
            <Button
              variant="secondary"
              size="sm"
              stretch="auto"
              icon={<Icon icon={ArchiveOutline} />}
              label="归档"
              onClick={() => router.push(`/${workspaceSlugString}/projects/${project.id}/archives/issues`)}
            />
          </div>
        </div>

        {project.description && !isEditingInfo && (
          <p className="mt-2 text-body-sm-regular whitespace-pre-line text-secondary">{project.description}</p>
        )}

        {isEditingInfo && projectDetails && workspaceSlugString && (
          <div className="mt-4 rounded-xl border border-subtle bg-surface-1 p-5">
            <ProjectDetailsForm
              project={projectDetails}
              workspaceSlug={workspaceSlugString}
              projectId={project.id}
              isAdmin={isAdmin}
              onSaved={() => {
                void mutate();
                setIsEditingInfo(false);
              }}
            />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-6 xl:flex-row xl:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <ProjectOverviewStatus
              workspaceSlug={workspaceSlugString!}
              projectId={project.id}
              week={overview.week}
              activeCycle={overview.active_cycle}
            />
            <ProjectOverviewAttention workspaceSlug={workspaceSlugString!} attention={overview.attention} />
            <ProjectOverviewPlanHealth workspaceSlug={workspaceSlugString!} projectId={project.id} />
            <ProjectOverviewActivity workspaceSlug={workspaceSlugString!} activity={overview.activity} />
            <ProjectOverviewLinks
              workspaceSlug={workspaceSlugString!}
              projectId={project.id}
              links={overview.links}
              onChanged={() => mutate()}
            />
            <ProjectOverviewAttachments
              workspaceSlug={workspaceSlugString!}
              projectId={project.id}
              canEdit={canEditAttachments}
            />
          </div>

          <ProjectOverviewProperties
            workspaceSlug={workspaceSlugString!}
            projectId={project.id}
            project={project}
            counts={overview.counts}
          />
        </div>
      </div>
    </>
  );
});
