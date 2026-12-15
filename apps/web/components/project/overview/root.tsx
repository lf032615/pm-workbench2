/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
import { ProjectsOutline } from "@makeplane/propel/icons";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverview } from "@plane/types";
import { getFileURL } from "@plane/utils";
// components
import { SwitcherIcon } from "@/components/common/switcher-label";
import { PageHead } from "@/components/core/page-title";
import { ProjectOverviewActivity } from "@/components/project/overview/activity";
import { ProjectOverviewAttachments } from "@/components/project/overview/attachments";
import { ProjectOverviewAttention } from "@/components/project/overview/attention";
import { ProjectOverviewLinks } from "@/components/project/overview/links";
import { ProjectOverviewPlanHealth } from "@/components/project/overview/plan-health";
import { ProjectOverviewProperties } from "@/components/project/overview/properties";
import { ProjectOverviewStatus } from "@/components/project/overview/status";
import { ProjectOverviewUpdates } from "@/components/project/overview/updates";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
// services
import { ProjectOverviewService } from "@/services/project";

const projectOverviewService = new ProjectOverviewService();

export const ProjectOverviewRoot = observer(function ProjectOverviewRoot() {
  const { workspaceSlug, projectId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const projectIdString = projectId?.toString();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { allowPermissions } = useUserPermissions();
  // derived values
  const canEditAttachments = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.PROJECT,
    workspaceSlugString,
    projectIdString
  );

  const { data: overview, isLoading, mutate } = useSWR<IProjectOverview>(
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

        <div className="flex items-start gap-3">
          <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border border-subtle bg-surface-1">
            <SwitcherIcon logo_props={project.logo_props} LabelIcon={ProjectsOutline} size={16} type="material" />
          </div>
          <div className="min-w-0">
            <div className="text-caption-md-regular text-tertiary">{project.identifier}</div>
            <h1 className="text-h3-semibold text-primary">{project.name}</h1>
          </div>
        </div>

        {project.description && (
          <p className="mt-2 text-body-sm-regular whitespace-pre-line text-secondary">{project.description}</p>
        )}

        <div className="mt-6 flex flex-col gap-6 xl:flex-row xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-3 xl:max-w-[713px]">
            <ProjectOverviewStatus
              workspaceSlug={workspaceSlugString!}
              projectId={project.id}
              week={overview.week}
              activeCycle={overview.active_cycle}
            />
            <ProjectOverviewUpdates
              workspaceSlug={workspaceSlugString!}
              projectId={project.id}
              updates={overview.updates}
              onChanged={() => mutate()}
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
            members={overview.members}
          />
        </div>
      </div>
    </>
  );
});
