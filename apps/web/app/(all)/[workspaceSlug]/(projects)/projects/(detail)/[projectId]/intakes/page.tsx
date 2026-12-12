/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
import { EInboxIssueCurrentTab } from "@plane/types";
// components
import { PageHead } from "@/components/core/page-title";
import { CreateInboxWorkItemDialog } from "@/components/inbox/create-inbox-work-item-dialog";
import { InboxWorkItemRow } from "@/components/inbox/inbox-work-item-row";
// hooks
import { useProject } from "@/hooks/store/use-project";
import { useProjectInbox } from "@/hooks/store/use-project-inbox";

const INTAKE_TABS: { key: EInboxIssueCurrentTab; labelKey: string }[] = [
  { key: EInboxIssueCurrentTab.OPEN, labelKey: "inbox_issue.tabs.open" },
  { key: EInboxIssueCurrentTab.CLOSED, labelKey: "inbox_issue.tabs.closed" },
];

function ProjectIntakesPage() {
  const { workspaceSlug, projectId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const projectIdString = projectId?.toString();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const projectInbox = useProjectInbox();
  const { getProjectById } = useProject();
  // states
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // derived values
  const currentTab = projectInbox.currentTab;
  const issueIds = projectInbox.filteredInboxIssueIds;
  const isLoading = projectInbox.loader === "init-loading";
  const project = projectIdString ? getProjectById(projectIdString) : undefined;
  const isOpenTab = currentTab === EInboxIssueCurrentTab.OPEN;

  useEffect(() => {
    if (!workspaceSlugString || !projectIdString) return;
    void projectInbox.handleCurrentTab(workspaceSlugString, projectIdString, EInboxIssueCurrentTab.OPEN);
    // only re-seed when the project changes; tab switches are handled by the tabs below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceSlugString, projectIdString]);

  const handleTabChange = (tab: EInboxIssueCurrentTab) => {
    if (!workspaceSlugString || !projectIdString) return;
    void projectInbox.handleCurrentTab(workspaceSlugString, projectIdString, tab);
  };

  return (
    <>
      <PageHead title={t("inbox_issue.label")} />
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex h-11 w-full items-center justify-between gap-3 border-b border-subtle px-5 py-3">
          <Tabs
            variant="underline"
            value={currentTab}
            onValueChange={(value) => handleTabChange(value as EInboxIssueCurrentTab)}
          >
            <TabsList>
              {INTAKE_TABS.map((tab) => (
                <Tab key={tab.key} value={tab.key} label={t(tab.labelKey)} />
              ))}
            </TabsList>
          </Tabs>
          <Button
            variant="primary"
            size="md"
            stretch="auto"
            label={t("inbox_issue.modal.title")}
            onClick={() => setIsCreateOpen(true)}
          />
        </div>

        <div className="vertical-scrollbar scrollbar-lg flex h-full w-full flex-col overflow-y-auto px-5 py-3">
          {isLoading ? (
            <div />
          ) : issueIds.length === 0 ? (
            <div className="grid h-full w-full place-items-center">
              <EmptyStateDetailed
                assetKey="inbox"
                title={t(
                  isOpenTab
                    ? "inbox_issue.empty_state.sidebar_open_tab.title"
                    : "inbox_issue.empty_state.sidebar_closed_tab.title"
                )}
                description={t(
                  isOpenTab
                    ? "inbox_issue.empty_state.sidebar_open_tab.description"
                    : "inbox_issue.empty_state.sidebar_closed_tab.description"
                )}
              />
            </div>
          ) : (
            <div className="flex flex-col">
              {issueIds.map((issueId) => (
                <InboxWorkItemRow
                  key={issueId}
                  issueId={issueId}
                  workspaceSlug={workspaceSlugString!}
                  projectId={projectIdString!}
                  projectIdentifier={project?.identifier}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {workspaceSlugString && projectIdString && (
        <CreateInboxWorkItemDialog
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          workspaceSlug={workspaceSlugString}
          projectId={projectIdString}
        />
      )}
    </>
  );
}

export default observer(ProjectIntakesPage);
