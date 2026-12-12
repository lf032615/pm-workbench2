/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import {
  BuildingOutline,
  CyclesOutline,
  DocumentationOutline,
  GridOutline,
  ModuleOutline,
  ProjectsOutline,
  TemplatesOutline,
  WorkItemsOutline,
} from "@makeplane/propel/icons";
// plane imports
import type {
  IWorkspaceCustomerSearchResult,
  IWorkspaceDefaultSearchResult,
  IWorkspaceIssueSearchResult,
  IWorkspacePageSearchResult,
  IWorkspaceProjectSearchResult,
  IWorkspaceSearchResult,
  IWorkspaceTemplateSearchResult,
} from "@plane/types";
import { generateWorkItemLink } from "@plane/utils";
// components
import type { TPowerKSearchResultsKeys } from "@/components/power-k/core/types";
import { IssueIdentifier } from "@/components/issues/issue-detail/issue-identifier";

export type TPowerKSearchResultGroupDetails = {
  icon?: React.ComponentType<{ className?: string }>;
  /** Rendered before the name and kept out of its truncation, e.g. a work item identifier. */
  iconNode?: (item: any) => React.ReactNode;
  itemName: (item: any) => React.ReactNode;
  path: (item: any, projectId: string | undefined) => string;
  /** i18n key for the group heading. */
  titleKey: string;
};

export const POWER_K_SEARCH_RESULTS_GROUPS_MAP: Record<TPowerKSearchResultsKeys, TPowerKSearchResultGroupDetails> = {
  cycle: {
    icon: CyclesOutline,
    itemName: (cycle: IWorkspaceDefaultSearchResult) => (
      <p className="flex min-w-0 items-center gap-1">
        <span className="shrink-0 text-caption-sm-regular text-tertiary">{cycle.project__identifier}</span>
        <span className="truncate">{cycle.name}</span>
      </p>
    ),
    path: (cycle: IWorkspaceDefaultSearchResult) =>
      `/${cycle?.workspace__slug}/projects/${cycle?.project_id}/cycles/${cycle?.id}`,
    titleKey: "common.cycles",
  },
  issue: {
    iconNode: (workItem: IWorkspaceIssueSearchResult) => (
      <IssueIdentifier
        projectId={workItem.project_id}
        issueTypeId={workItem.type_id}
        projectIdentifier={workItem.project__identifier}
        issueSequenceId={workItem.sequence_id}
        size="xs"
      />
    ),
    itemName: (workItem: IWorkspaceIssueSearchResult) => workItem.name,
    path: (workItem: IWorkspaceIssueSearchResult) =>
      generateWorkItemLink({
        workspaceSlug: workItem?.workspace__slug,
        projectId: workItem?.project_id,
        issueId: workItem?.id,
        projectIdentifier: workItem.project__identifier,
        sequenceId: workItem?.sequence_id,
      }),
    titleKey: "common.work_items",
  },
  issue_view: {
    icon: WorkItemsOutline,
    itemName: (view: IWorkspaceDefaultSearchResult) => (
      <p className="flex min-w-0 items-center gap-1">
        <span className="shrink-0 text-caption-sm-regular text-tertiary">{view.project__identifier}</span>
        <span className="truncate">{view.name}</span>
      </p>
    ),
    path: (view: IWorkspaceDefaultSearchResult) =>
      `/${view?.workspace__slug}/projects/${view?.project_id}/views/${view?.id}`,
    titleKey: "common.views",
  },
  module: {
    icon: ModuleOutline,
    itemName: (module: IWorkspaceDefaultSearchResult) => (
      <p className="flex min-w-0 items-center gap-1">
        <span className="shrink-0 text-caption-sm-regular text-tertiary">{module.project__identifier}</span>
        <span className="truncate">{module.name}</span>
      </p>
    ),
    path: (module: IWorkspaceDefaultSearchResult) =>
      `/${module?.workspace__slug}/projects/${module?.project_id}/modules/${module?.id}`,
    titleKey: "common.modules",
  },
  page: {
    icon: DocumentationOutline,
    itemName: (page: IWorkspacePageSearchResult) => (
      <p className="flex min-w-0 items-center gap-1">
        <span className="shrink-0 text-caption-sm-regular text-tertiary">{page.project__identifiers?.[0]}</span>
        <span className="truncate">{page.name}</span>
      </p>
    ),
    path: (page: IWorkspacePageSearchResult, projectId: string | undefined) => {
      let redirectProjectId = page?.project_ids?.[0];
      if (!!projectId && page?.project_ids?.includes(projectId)) redirectProjectId = projectId;
      return redirectProjectId
        ? `/${page?.workspace__slug}/projects/${redirectProjectId}/pages/${page?.id}`
        : `/${page?.workspace__slug}/wiki/${page?.id}`;
    },
    titleKey: "common.pages",
  },
  project: {
    icon: ProjectsOutline,
    itemName: (project: IWorkspaceProjectSearchResult) => project?.name,
    path: (project: IWorkspaceProjectSearchResult) => `/${project?.workspace__slug}/projects/${project?.id}/issues/`,
    titleKey: "common.projects",
  },
  workspace: {
    icon: GridOutline,
    itemName: (workspace: IWorkspaceSearchResult) => workspace?.name,
    path: (workspace: IWorkspaceSearchResult) => `/${workspace?.slug}/`,
    titleKey: "common.workspaces",
  },
  customer: {
    icon: BuildingOutline,
    itemName: (customer: IWorkspaceCustomerSearchResult) => customer?.name,
    path: (customer: IWorkspaceCustomerSearchResult) => `/${customer?.workspace__slug}/customers/${customer?.id}`,
    titleKey: "customer.title",
  },
  template: {
    icon: TemplatesOutline,
    itemName: (template: IWorkspaceTemplateSearchResult) => template?.name,
    path: (template: IWorkspaceTemplateSearchResult) => `/${template?.workspace__slug}/templates/`,
    titleKey: "templates.settings.title",
  },
};
