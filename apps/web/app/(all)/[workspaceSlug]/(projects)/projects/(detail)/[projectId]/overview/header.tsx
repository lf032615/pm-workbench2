/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { OverviewOutline } from "@makeplane/propel/icons";
import { Breadcrumbs } from "@plane/blocks/breadcrumb";
import { Header } from "@plane/blocks/layout";
import { useTranslation } from "@plane/i18n";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
import { CommonProjectBreadcrumbs } from "@/components/breadcrumbs/common";
import { useProjectCrumbProps } from "@/components/breadcrumbs/use-project-crumb-props";

export const ProjectOverviewHeader = observer(function ProjectOverviewHeader() {
  const { workspaceSlug, projectId } = useParams();
  // plane hooks
  const { t } = useTranslation();
  const projectCrumb = useProjectCrumbProps(workspaceSlug?.toString(), projectId?.toString());

  return (
    <Header>
      <Header.LeftItem>
        <div>
          <Breadcrumbs>
            <CommonProjectBreadcrumbs
              workspaceSlug={workspaceSlug?.toString()}
              projectId={projectId?.toString()}
              {...projectCrumb}
            />
            <Breadcrumbs.Item
              component={
                <BreadcrumbLink
                  label={t("project_overview.title")}
                  href={`/${workspaceSlug}/projects/${projectId}/overview/`}
                  icon={<OverviewOutline className="size-4 text-tertiary" />}
                  isLast
                />
              }
              isLast
            />
          </Breadcrumbs>
        </div>
      </Header.LeftItem>
    </Header>
  );
});
