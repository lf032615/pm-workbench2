/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Avatar } from "@makeplane/propel/components/avatar";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { FavoriteStar } from "@plane/blocks/common";
import { useTranslation } from "@plane/i18n";
import { getFileURL, renderFormattedDate } from "@plane/utils";
// components
import { PageActions } from "@/components/pages/dropdowns";
import { WikiAddToFolderMenu } from "@/components/wiki/wiki-add-to-folder-menu";
import { WikiPageLabelsMenu } from "@/components/wiki/wiki-page-labels-menu";
// hooks
import { EPageStoreType } from "@/hooks/store";
import { usePageOperations } from "@/hooks/use-page-operations";
// store
import type { TPageInstance } from "@/store/pages/base-page";

type Props = {
  page: TPageInstance;
  parentRef: React.RefObject<HTMLElement | null>;
  updatedByName?: string;
  updatedByAvatar?: string | null;
  updatedAt?: string;
  statusLabel: string | null;
  labelIds?: string[];
};

/**
 * The right-hand cluster of a Wiki row.
 *
 * Same shape as the project page list row (`BlockItemAction`): read-only chips
 * first, then the favourite star, then the shared actions menu — which already
 * stops propagation so it can live inside a row that is a link.
 */
export const WikiPageRowActions = observer(function WikiPageRowActions(props: Props) {
  const { page, parentRef, updatedByName, updatedByAvatar, updatedAt, statusLabel, labelIds = [] } = props;
  // plane hooks
  const { t } = useTranslation();
  const { workspaceSlug } = useParams();
  // page operations
  const { pageOperations } = usePageOperations({ page });
  // derived values
  const { canCurrentUserFavoritePage, is_favorite } = page;

  return (
    <>
      {/* updated by */}
      <div className="grid w-6 shrink-0 cursor-default place-items-center">
        <Tooltip
          label={updatedByName ? t("wiki.toolbar.updated_by", { name: updatedByName }) : t("wiki.toolbar.updated_by_unknown")}
        >
          <Avatar
            alt={updatedByName}
            fallback={updatedByName?.[0]?.toUpperCase()}
            src={getFileURL(updatedByAvatar ?? "")}
            size="2xs"
          />
        </Tooltip>
      </div>
      {/* updated at */}
      <div className="flex w-28 shrink-0 cursor-default items-center justify-end">
        <Tooltip label={updatedAt ? t("wiki.toolbar.updated_at", { date: renderFormattedDate(updatedAt) ?? "" }) : ""}>
          <span className="text-caption-sm-regular truncate text-tertiary">
            {updatedAt ? renderFormattedDate(updatedAt) : ""}
          </span>
        </Tooltip>
      </div>
      {/* status */}
      <div className="flex w-24 shrink-0 items-center justify-end">
        {statusLabel && (
          <span className="text-caption-sm-regular rounded-sm border border-subtle px-1.5 py-0.5 whitespace-nowrap text-tertiary">
            {statusLabel}
          </span>
        )}
      </div>
      {/* page labels */}
      {workspaceSlug && page.id && (
        <div className="flex shrink-0 items-center">
          <WikiPageLabelsMenu workspaceSlug={workspaceSlug} pageId={page.id} labelIds={labelIds} />
        </div>
      )}
      {/* add to favourite folder (collection) */}
      {workspaceSlug && page.id && (
        <div className="flex shrink-0 items-center">
          <WikiAddToFolderMenu workspaceSlug={workspaceSlug} pageId={page.id} projectId={page.project_ids?.[0]} />
        </div>
      )}
      {/* favorite/unfavorite */}
      {canCurrentUserFavoritePage ? (
        <FavoriteStar
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            pageOperations.toggleFavorite();
          }}
          selected={is_favorite}
        />
      ) : (
        <span className="size-6" />
      )}
      {/* row actions */}
      <PageActions
        optionsOrder={["open-in-new-tab", "copy-link", "archive-restore", "delete"]}
        page={page}
        parentRef={parentRef}
        storeType={EPageStoreType.WORKSPACE}
      />
    </>
  );
});
