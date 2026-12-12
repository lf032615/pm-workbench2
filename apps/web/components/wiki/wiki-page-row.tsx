/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef } from "react";
import { observer } from "mobx-react";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { ChevronDownOutline, ChevronRightOutline, PagesOutline, Wiki } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IWikiPage } from "@plane/types";
import { cn, getPageName } from "@plane/utils";
// components
import { ListItem } from "@/components/core/list";
import { WikiPageRowActions } from "@/components/wiki/wiki-page-row-actions";
// hooks
import { EPageStoreType, usePage } from "@/hooks/store";
import { usePlatformOS } from "@/hooks/use-platform-os";

/** Depth indentation, following the same 4px steps as the rest of the list chrome. */
const DEPTH_CLASSES = ["", "pl-4", "pl-8", "pl-12"];

type Props = {
  row: IWikiPage;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  showSource: boolean;
};

/**
 * One Wiki row.
 *
 * Built on the shared `ListItem` rather than a bespoke grid, so height, hover,
 * radius and link behaviour stay identical to the project page list; the page
 * instance comes from the workspace page store, which the row actions menu and
 * favourite star both operate on.
 */
export const WikiPageRow = observer(function WikiPageRow(props: Props) {
  const { row, depth, hasChildren, isCollapsed, onToggleCollapse, showSource } = props;
  // refs
  const parentRef = useRef<HTMLDivElement>(null);
  // plane hooks
  const { t } = useTranslation();
  const { isMobile } = usePlatformOS();
  // store
  const page = usePage({ pageId: row.id, storeType: EPageStoreType.WORKSPACE });

  if (!page) return null;

  // derived values
  const project = row.page_kind === "project" ? row.projects?.[0] : undefined;
  const sourceLabel = project?.identifier ?? t("wiki.source.wiki");
  const statusLabel = row.archived_at
    ? t("wiki.badges.page_archived")
    : project?.archived_at
      ? t("wiki.badges.project_archived")
      : null;
  const indentClassName = DEPTH_CLASSES[Math.min(depth, DEPTH_CLASSES.length - 1)];

  return (
    <ListItem
      title={getPageName(row.name)}
      itemLink={page.getRedirectionLink()}
      isMobile={isMobile}
      parentRef={parentRef}
      leftElementClassName="gap-2"
      prependTitleElement={
        <span className={cn("flex items-center gap-1", indentClassName)}>
          {hasChildren ? (
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              aria-label={isCollapsed ? t("wiki.toolbar.expand") : t("wiki.toolbar.collapse")}
              icon={<Icon icon={isCollapsed ? ChevronRightOutline : ChevronDownOutline} />}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleCollapse();
              }}
            />
          ) : (
            <span className="size-6 shrink-0" />
          )}
          <span className="grid size-6 shrink-0 place-items-center">
            {project ? (
              <PagesOutline className="size-4 text-tertiary" />
            ) : (
              <Wiki className="size-4 text-tertiary" />
            )}
          </span>
        </span>
      }
      appendTitleElement={
        <span className="flex min-w-0 items-center gap-2">
          {(row.label_details ?? []).slice(0, 2).map((label) => (
            <span
              key={label.id}
              className="flex shrink-0 items-center gap-1 text-caption-sm-regular text-tertiary"
              title={label.name}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
              <span className="max-w-20 truncate">{label.name}</span>
            </span>
          ))}
          {showSource ? (
            <span className="text-caption-sm-regular shrink-0 text-tertiary">{sourceLabel}</span>
          ) : null}
        </span>
      }
      actionableItems={
        <WikiPageRowActions
          page={page}
          parentRef={parentRef}
          updatedByName={row.updated_by_detail?.display_name}
          updatedByAvatar={row.updated_by_detail?.avatar_url}
          updatedAt={row.updated_at}
          statusLabel={statusLabel}
          labelIds={row.label_ids ?? []}
        />
      }
      actionItemContainerClassName="gap-3"
    />
  );
});
