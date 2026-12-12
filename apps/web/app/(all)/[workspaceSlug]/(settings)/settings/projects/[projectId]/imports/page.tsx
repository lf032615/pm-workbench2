/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { observer } from "mobx-react";
import useSWR from "swr";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
import { ImportHistory, ImportIssuesPanel, type TImporterRun } from "@/components/importer/import-panel";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
// hooks
import { useProject } from "@/hooks/store/use-project";
// services
import { ImporterService } from "@/services/integrations/importer.service";
// local imports
import type { Route } from "./+types/page";
import { ImportsProjectSettingsHeader } from "./header";

const importerService = new ImporterService();

function ProjectImportsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug, projectId } = params;
  const { t } = useTranslation();
  const { getProjectById } = useProject();
  const project = getProjectById(projectId);

  const { data: history, mutate } = useSWR<TImporterRun[]>(
    workspaceSlug && projectId ? `PROJECT_IMPORTS_${workspaceSlug}_${projectId}` : null,
    () => importerService.listImports(workspaceSlug, projectId),
    { revalidateOnFocus: false }
  );

  return (
    <SettingsContentWrapper header={<ImportsProjectSettingsHeader />}>
      <PageHead title={project ? `${project.name} - ${t("workspace_settings.settings.imports.title")}` : undefined} />
      <div className="flex w-full flex-col gap-6">
        <SettingsHeading
          title={t("workspace_settings.settings.imports.title")}
          description={t("workspace_settings.settings.imports.description")}
        />
        <ImportIssuesPanel workspaceSlug={workspaceSlug} projectId={projectId} onImported={() => void mutate()} />
        <ImportHistory items={history} />
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(ProjectImportsPage);
