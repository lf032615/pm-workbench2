/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
// components
import { NotAuthorizedView } from "@/components/auth-screens/not-authorized-view";
import { PageHead } from "@/components/core/page-title";
import { ImportHistory, ImportIssuesPanel, type TImporterRun } from "@/components/importer/import-panel";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useUserPermissions } from "@/hooks/store/user";
import { useWorkspace } from "@/hooks/store/use-workspace";
// services
import { ImporterService } from "@/services/integrations/importer.service";
// local imports
import type { Route } from "./+types/page";
import { ImportsWorkspaceSettingsHeader } from "./header";

const importerService = new ImporterService();

const PROVIDERS = [
  { key: "csv", available: true },
  { key: "json", available: true },
  { key: "github", available: false },
  { key: "jira", available: false },
] as const;

function ImportsWorkspaceSettingsPage({ params }: Route.ComponentProps) {
  const { workspaceSlug } = params;
  const { t } = useTranslation();
  // store
  const { workspaceProjectIds, getProjectById, fetchProjects } = useProject();
  const { currentWorkspace } = useWorkspace();
  const { workspaceUserInfo, allowPermissions } = useUserPermissions();
  // state
  const [projectId, setProjectId] = useState<string>("");

  const canManage = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.WORKSPACE
  );

  const { data: history, mutate } = useSWR<TImporterRun[]>(
    workspaceSlug && canManage ? `WORKSPACE_IMPORTS_${workspaceSlug}` : null,
    () => importerService.listWorkspaceImports(workspaceSlug),
    { revalidateOnFocus: false }
  );

  useEffect(() => {
    if (workspaceSlug && !workspaceProjectIds) void fetchProjects(workspaceSlug);
  }, [workspaceSlug, workspaceProjectIds, fetchProjects]);

  const projectItems = useMemo(
    () =>
      (workspaceProjectIds ?? [])
        .map((id) => {
          const project = getProjectById(id);
          return project ? { value: project.id, label: `${project.identifier} · ${project.name}` } : null;
        })
        .filter((item): item is { value: string; label: string } => item !== null),
    [workspaceProjectIds, getProjectById]
  );

  if (workspaceUserInfo && !canManage) {
    return <NotAuthorizedView section="settings" className="h-auto" />;
  }

  const pageTitle = currentWorkspace?.name
    ? `${currentWorkspace.name} - ${t("workspace_settings.settings.imports.title")}`
    : undefined;

  return (
    <SettingsContentWrapper header={<ImportsWorkspaceSettingsHeader />}>
      <PageHead title={pageTitle} />
      <div className="w-full">
        <SettingsHeading
          title={t("workspace_settings.settings.imports.title")}
          description={t("workspace_settings.settings.imports.description")}
        />

        <div className="mt-6 flex flex-col gap-6">
          <section>
            <h3 className="text-body-sm-medium text-primary">
              {t("workspace_settings.settings.imports.providers.title")}
            </h3>
            <ul className="mt-2 flex flex-col">
              {PROVIDERS.map((provider) => (
                <li
                  key={provider.key}
                  className="flex items-center justify-between border-b border-subtle py-2 last:border-b-0"
                >
                  <span className="text-body-sm-regular text-primary">
                    {t(`workspace_settings.settings.imports.providers.${provider.key}`)}
                  </span>
                  <span
                    className={`text-caption-sm-regular ${
                      provider.available ? "text-success-primary" : "text-tertiary"
                    }`}
                  >
                    {provider.available
                      ? t("workspace_settings.settings.imports.providers.available")
                      : t("workspace_settings.settings.imports.providers.unavailable")}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-caption-sm-regular text-tertiary">
              {t("workspace_settings.settings.imports.providers.unsupported_hint")}
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-body-sm-medium text-primary">
              {t("workspace_settings.settings.imports.form.select_project")}
            </h3>
            <Select<string>
              items={projectItems}
              value={projectId}
              onValueChange={(value) => {
                if (!value) return;
                setProjectId(value);
              }}
            >
              <SelectTrigger
                size="md"
                variant="secondary"
                width="auto"
                placeholder={t("workspace_settings.settings.imports.form.select_project")}
              />
              <SelectContent side="bottom" align="start">
                <SelectList>
                  {projectItems.map((item) => (
                    <SelectItem key={item.value} value={item.value} label={item.label} />
                  ))}
                </SelectList>
              </SelectContent>
            </Select>
          </section>

          <ImportIssuesPanel workspaceSlug={workspaceSlug} projectId={projectId || null} onImported={() => void mutate()} />

          <div>
            <ImportHistory items={history} showProject />
          </div>
        </div>
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(ImportsWorkspaceSettingsPage);
