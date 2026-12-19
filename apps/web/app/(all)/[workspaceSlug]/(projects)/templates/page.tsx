/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams, useSearchParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import { AddOutline, PagesOutline, ProjectsOutline, WorkItemsOutline } from "@makeplane/propel/icons";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate, TWorkspaceTemplateType } from "@plane/types";
// components
import { PageHead } from "@/components/core/page-title";
import type { ResponsibleRolesManagerHandle } from "@/components/roles/roles-manager";
import { ResponsibleRolesManager } from "@/components/roles/roles-manager";
import { ProjectFromTemplateDialog } from "@/components/template/project-from-template-dialog";
import { SaveProjectTemplateDialog } from "@/components/template/save-project-template-dialog";
import { TemplateFormDialog } from "@/components/template/template-form-dialog";
import { TemplateRow } from "@/components/template/template-row";
// services
import { TemplateService, WORKSPACE_TEMPLATES_SWR_KEY } from "@/services/template.service";

const templateService = new TemplateService();

type TTemplateTab = "all" | "work_item" | "page" | "project" | "archived" | "members";

const TEMPLATE_TABS: { key: TTemplateTab; labelKey: string }[] = [
  { key: "all", labelKey: "templates.list.tabs.all" },
  { key: "work_item", labelKey: "templates.list.tabs.work_item" },
  { key: "page", labelKey: "templates.list.tabs.page" },
  { key: "project", labelKey: "templates.list.tabs.project" },
  { key: "members", labelKey: "templates.list.tabs.members" },
  { key: "archived", labelKey: "templates.list.tabs.archived" },
];

/**
 * Workspace template library.
 *
 * Listing, creating, duplicating, archiving and deleting live here; the templates are *used* from
 * the work item dialog (work item templates) and from a page template row (page templates), so this
 * page never needs a "new work item" style flow of its own. Search is not repeated here: the
 * workspace command palette (⌘K) covers templates like every other entity.
 */
function TemplatesPage() {
  const { workspaceSlug } = useParams();
  const searchParams = useSearchParams();
  const workspaceSlugString = workspaceSlug?.toString();
  // plane hooks
  const { t } = useTranslation();
  // states
  const [activeTab, setActiveTab] = useState<TTemplateTab>(() =>
    searchParams.get("tab") === "members" ? "members" : "all"
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<IWorkspaceTemplate | null>(null);
  const [formType, setFormType] = useState<TWorkspaceTemplateType>("work_item");
  const [isSaveFromProjectOpen, setIsSaveFromProjectOpen] = useState(false);
  const [usingTemplate, setUsingTemplate] = useState<IWorkspaceTemplate | null>(null);
  const membersManagerRef = useRef<ResponsibleRolesManagerHandle>(null);

  const isArchivedTab = activeTab === "archived";
  const isMembersTab = activeTab === "members";
  const typeFilter = activeTab === "all" || isArchivedTab || isMembersTab ? "all" : activeTab;

  const {
    data: templates,
    isLoading,
    mutate,
  } = useSWR(
    workspaceSlugString && !isMembersTab
      ? [WORKSPACE_TEMPLATES_SWR_KEY, workspaceSlugString, typeFilter, isArchivedTab]
      : null,
    () => templateService.getTemplates(workspaceSlugString!, { type: typeFilter, archived: isArchivedTab })
  );

  const rows = templates ?? [];

  const openCreate = (type: TWorkspaceTemplateType) => {
    setEditingTemplate(null);
    setFormType(type);
    setIsFormOpen(true);
  };

  const openEdit = (template: IWorkspaceTemplate) => {
    setEditingTemplate(template);
    setFormType(template.template_type);
    setIsFormOpen(true);
  };

  return (
    <>
      <PageHead title={t("templates.settings.title")} />
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex h-11 w-full items-center justify-end gap-3 border-b border-subtle px-5 py-3">
          {isMembersTab ? (
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              label={t("workspace_settings.settings.roles.add")}
              icon={<Icon icon={AddOutline} />}
              onClick={() => membersManagerRef.current?.openCreate()}
            />
          ) : (
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    variant="primary"
                    size="md"
                    stretch="auto"
                    label={t("templates.settings.create_template.label")}
                    icon={<Icon icon={AddOutline} />}
                  />
                }
              />
              <MenuContent side="bottom" align="end">
                <MenuItem
                  icon={<Icon icon={WorkItemsOutline} />}
                  label={t("templates.settings.new_work_item_template")}
                  onClick={() => openCreate("work_item")}
                />
                <MenuItem
                  icon={<Icon icon={PagesOutline} />}
                  label={t("templates.settings.new_page_template")}
                  onClick={() => openCreate("page")}
                />
                <MenuItem
                  icon={<Icon icon={ProjectsOutline} />}
                  label={t("templates.list.actions.create_from_project")}
                  onClick={() => setIsSaveFromProjectOpen(true)}
                />
              </MenuContent>
            </Menu>
          )}
        </div>

        <div className="flex w-full items-center gap-4 border-b border-subtle px-5">
          <Tabs variant="underline" value={activeTab} onValueChange={(value) => setActiveTab(value as TTemplateTab)}>
            <TabsList>
              {TEMPLATE_TABS.map((tab) => (
                <Tab key={tab.key} value={tab.key} label={t(tab.labelKey)} />
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="vertical-scrollbar scrollbar-lg flex h-full w-full flex-col overflow-y-auto px-5 py-3">
          {isMembersTab ? (
            <ResponsibleRolesManager ref={membersManagerRef} embedded />
          ) : isLoading ? (
            <div />
          ) : rows.length === 0 ? (
            <EmptyStateDetailed
              title={
                isArchivedTab
                  ? t("templates.empty_state.page.no_templates.title")
                  : activeTab === "all"
                    ? t("templates.empty_state.page.no_templates.title")
                    : t("templates.empty_state.page.no_results.title")
              }
              description={
                isArchivedTab
                  ? t("templates.list.empty.archived")
                  : activeTab === "all"
                    ? t("templates.empty_state.page.no_templates.description")
                    : t("templates.empty_state.page.no_results.description")
              }
              actions={
                isArchivedTab
                  ? undefined
                  : [
                      {
                        label:
                          activeTab === "project"
                            ? t("templates.list.actions.create_from_project")
                            : t("templates.empty_state.no_templates.button"),
                        onClick:
                          activeTab === "project"
                            ? () => setIsSaveFromProjectOpen(true)
                            : () => openCreate("work_item"),
                      },
                    ]
              }
            />
          ) : (
            <div className="flex flex-col">
              {rows.map((template) => (
                <TemplateRow
                  key={template.id}
                  template={template}
                  workspaceSlug={workspaceSlugString!}
                  onEdit={() => openEdit(template)}
                  onMutated={() => void mutate()}
                  onUseProjectTemplate={(selected) => setUsingTemplate(selected)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <TemplateFormDialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        workspaceSlug={workspaceSlugString!}
        template={editingTemplate}
        templateType={formType}
        onSaved={() => void mutate()}
      />

      <SaveProjectTemplateDialog
        isOpen={isSaveFromProjectOpen}
        onClose={() => setIsSaveFromProjectOpen(false)}
        workspaceSlug={workspaceSlugString!}
        onSaved={() => void mutate()}
      />

      <ProjectFromTemplateDialog
        isOpen={!!usingTemplate}
        onClose={() => setUsingTemplate(null)}
        workspaceSlug={workspaceSlugString!}
        template={usingTemplate}
        onCreated={() => void mutate()}
      />
    </>
  );
}

export default observer(TemplatesPage);
