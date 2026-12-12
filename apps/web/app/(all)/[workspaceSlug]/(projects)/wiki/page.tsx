/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button as ButtonElement } from "@makeplane/propel/elements/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@makeplane/propel/components/menu";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import {
  PagesOutline,
  SortAscendingOutline,
  SortDescendingOutline,
  StarFilled,
  StarOutline,
  Wiki,
} from "@makeplane/propel/icons";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
import type { IPageLabel, TWikiFilter, TWikiSort, TWikiSortKey, TWikiSortOrder } from "@plane/types";
// components
import { PageHead } from "@/components/core/page-title";
import { WikiPageRow } from "@/components/wiki/wiki-page-row";
import { buildWikiTreeRows, groupWikiPages } from "@/components/wiki/wiki-tree";
// hooks
import { EPageStoreType, usePageStore } from "@/hooks/store";
import { useProject } from "@/hooks/store/use-project";
// services
import { WIKI_PAGES_SWR_KEY } from "@/services/wiki.service";
import { PageLabelService } from "@/services/wiki/page-label.service";

const pageLabelService = new PageLabelService();

const WIKI_FILTERS: { key: TWikiFilter; labelKey: string }[] = [
  { key: "all", labelKey: "wiki.tabs.all" },
  { key: "wiki", labelKey: "wiki.tabs.wiki" },
  { key: "project", labelKey: "wiki.tabs.project" },
  { key: "archived", labelKey: "wiki.tabs.archived" },
];

const WIKI_SORT_KEYS: { key: TWikiSortKey; labelKey: string }[] = [
  { key: "updated_at", labelKey: "wiki.toolbar.sort_updated_at" },
  { key: "created_at", labelKey: "wiki.toolbar.sort_created_at" },
  { key: "name", labelKey: "wiki.toolbar.sort_name" },
];

const storeType = EPageStoreType.WORKSPACE;

function WikiPage() {
  const { workspaceSlug } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  // plane hooks
  const { t } = useTranslation();
  // store hooks
  const { fetchPagesList } = usePageStore(storeType);
  const { workspaceProjectIds, getProjectById } = useProject();
  // states
  const [activeFilter, setActiveFilter] = useState<TWikiFilter>("all");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [labelId, setLabelId] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [groupBySource, setGroupBySource] = useState(true);
  const [sortKey, setSortKey] = useState<TWikiSortKey>("updated_at");
  const [sortOrder, setSortOrder] = useState<TWikiSortOrder>("desc");
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  // derived values
  const sort: TWikiSort = `${sortOrder === "asc" ? "" : "-"}${sortKey}`;
  const selectedProject = projectId ? getProjectById(projectId) : undefined;

  // workspace page labels drive the label filter and the row chips
  const { data: labels } = useSWR<IPageLabel[]>(
    workspaceSlugString ? `PAGE_LABELS_${workspaceSlugString}` : null,
    () => pageLabelService.getLabels(workspaceSlugString!)
  );
  const selectedLabel = (labels ?? []).find((label) => label.id === labelId);

  const { data: pages, isLoading } = useSWR(
    workspaceSlugString
      ? [WIKI_PAGES_SWR_KEY, workspaceSlugString, activeFilter, projectId, favoritesOnly, sort, labelId]
      : null,
    () =>
      fetchPagesList(workspaceSlugString!, {
        kind: activeFilter,
        projectId: projectId ?? undefined,
        favoritesOnly,
        sort,
        labelId: labelId ?? undefined,
      })
  );

  const pageRows = pages ?? [];
  const hasActiveFilters = !!projectId || favoritesOnly || !!labelId;
  const groups = groupWikiPages(pageRows);

  const toggleCollapse = (pageId: string) => {
    setCollapsedIds((current) => {
      const next = new Set(current);
      if (next.has(pageId)) next.delete(pageId);
      else next.add(pageId);
      return next;
    });
  };

  const renderRows = (rows: ReturnType<typeof buildWikiTreeRows>, showSource: boolean) =>
    rows.map((row) => (
      <WikiPageRow
        key={row.page.id}
        row={row.page}
        depth={row.depth}
        hasChildren={row.hasChildren}
        isCollapsed={row.isCollapsed}
        onToggleCollapse={() => toggleCollapse(row.page.id)}
        showSource={showSource}
      />
    ));

  const isDescending = sortOrder === "desc";
  const sortLabel = WIKI_SORT_KEYS.find((option) => option.key === sortKey);

  return (
    <>
      <PageHead title={t("wiki.title")} />
      <div className="flex h-full w-full flex-col overflow-hidden">
        <div className="flex h-11 w-full items-center justify-end gap-3 border-b border-subtle px-5 py-3">
          <div className="flex shrink-0 items-center gap-2">
            {/* favorites only */}
            <IconButton
              type="button"
              variant={favoritesOnly ? "secondary" : "ghost"}
              size="md"
              showTooltip
              aria-label={t("wiki.toolbar.favorites")}
              icon={<Icon icon={favoritesOnly ? StarFilled : StarOutline} />}
              onClick={() => setFavoritesOnly((current) => !current)}
            />

            {/* project filter */}
            <Menu>
              <MenuTrigger render={<ButtonElement variant="secondary" size="md" stretch="auto" />}>
                <PagesOutline className="size-3" />
                {selectedProject ? selectedProject.name : t("wiki.toolbar.project_filter")}
              </MenuTrigger>
              <MenuContent side="bottom" align="end">
                <MenuItem
                  label={t("wiki.toolbar.all_projects")}
                  selected={!projectId}
                  onClick={() => setProjectId(null)}
                />
                <MenuSeparator />
                {(workspaceProjectIds ?? []).map((id) => {
                  const project = getProjectById(id);
                  if (!project) return null;
                  return (
                    <MenuItem
                      key={id}
                      label={`${project.identifier} · ${project.name}`}
                      selected={projectId === id}
                      onClick={() => setProjectId(id)}
                    />
                  );
                })}
              </MenuContent>
            </Menu>

            {/* label filter */}
            {labels && labels.length > 0 && (
              <Menu>
                <MenuTrigger render={<ButtonElement variant="secondary" size="md" stretch="auto" />}>
                  <span
                    className="size-2.5 rounded-full border border-subtle"
                    style={{ backgroundColor: selectedLabel?.color ?? "transparent" }}
                  />
                  {selectedLabel ? selectedLabel.name : t("workspace_settings.settings.page_labels.filter.placeholder")}
                </MenuTrigger>
                <MenuContent side="bottom" align="end">
                  <MenuItem
                    label={t("workspace_settings.settings.page_labels.filter.all")}
                    selected={!labelId}
                    onClick={() => setLabelId(null)}
                  />
                  <MenuSeparator />
                  {labels.map((label) => (
                    <MenuItem
                      key={label.id}
                      label={label.name}
                      selected={labelId === label.id}
                      onClick={() => setLabelId(label.id)}
                    />
                  ))}
                </MenuContent>
              </Menu>
            )}

            {/* grouping */}
            <Menu>
              <MenuTrigger render={<ButtonElement variant="secondary" size="md" stretch="auto" />}>
                {groupBySource ? t("wiki.toolbar.grouped") : t("wiki.toolbar.ungrouped")}
              </MenuTrigger>
              <MenuContent side="bottom" align="end">
                <MenuCheckboxItem
                  label={t("wiki.toolbar.group_by_source")}
                  checked={groupBySource}
                  onCheckedChange={(checked) => setGroupBySource(!!checked)}
                />
              </MenuContent>
            </Menu>

            {/* sorting */}
            <Menu>
              <MenuTrigger render={<ButtonElement variant="secondary" size="md" stretch="auto" />}>
                {isDescending ? (
                  <SortDescendingOutline className="size-3" />
                ) : (
                  <SortAscendingOutline className="size-3" />
                )}
                {sortLabel && t(sortLabel.labelKey)}
              </MenuTrigger>
              <MenuContent side="bottom" align="end">
                {WIKI_SORT_KEYS.map((option) => (
                  <MenuItem
                    key={option.key}
                    label={t(option.labelKey)}
                    selected={sortKey === option.key}
                    onClick={() => setSortKey(option.key)}
                  />
                ))}
                <MenuSeparator />
                <MenuItem
                  label={t("common.sort.asc")}
                  selected={!isDescending}
                  onClick={() => setSortOrder("asc")}
                />
                <MenuItem
                  label={t("common.sort.desc")}
                  selected={isDescending}
                  onClick={() => setSortOrder("desc")}
                />
              </MenuContent>
            </Menu>
          </div>
        </div>

        <div className="flex w-full items-center gap-4 border-b border-subtle px-5">
          <Tabs variant="underline" value={activeFilter} onValueChange={(value) => setActiveFilter(value as TWikiFilter)}>
            <TabsList>
              {WIKI_FILTERS.map((filter) => (
                <Tab key={filter.key} value={filter.key} label={t(filter.labelKey)} />
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="vertical-scrollbar scrollbar-lg flex h-full w-full flex-col overflow-y-auto px-5 py-3">
          {isLoading ? (
            <div />
          ) : pageRows.length === 0 ? (
            <EmptyStateDetailed
              assetKey="page"
              title={hasActiveFilters ? t("wiki.empty.filtered_title") : t("wiki.empty.title")}
              description={hasActiveFilters ? t("wiki.empty.filtered_description") : t("wiki.empty.description")}
            />
          ) : groupBySource ? (
            <div className="flex flex-col gap-4">
              {groups.map((group) => {
                const project = group.key === "wiki" ? undefined : getProjectById(group.key);
                const groupLabel = project ? `${project.identifier} · ${project.name}` : t("wiki.source.wiki");
                return (
                  <div key={group.key} className="flex flex-col">
                    <div className="flex items-center gap-2 px-1 py-2">
                      {project ? (
                        <PagesOutline className="size-3.5 text-tertiary" />
                      ) : (
                        <Wiki className="size-3.5 text-tertiary" />
                      )}
                      <span className="text-caption-sm-medium text-secondary">{groupLabel}</span>
                      <span className="text-caption-sm-regular text-placeholder">{group.pageCount}</span>
                    </div>
                    {renderRows(buildWikiTreeRows(group.pages, collapsedIds), false)}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col">{renderRows(buildWikiTreeRows(pageRows, collapsedIds), true)}</div>
          )}
        </div>
      </div>
    </>
  );
}

export default observer(WikiPage);
