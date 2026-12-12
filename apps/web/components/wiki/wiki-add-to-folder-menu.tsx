/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Button } from "@makeplane/propel/components/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IFavorite } from "@plane/types";
// services
import { FavoriteService } from "@/services/favorite";

const favoriteService = new FavoriteService();

type Props = {
  workspaceSlug: string;
  pageId: string;
  /** Project pages can only be favourited inside their project; workspace pages leave it empty. */
  projectId?: string | null;
  entityType?: "page" | "project_page";
};

/**
 * Adds a Wiki page to one of the user's favourite folders ("collections").
 *
 * Folders are plain favourites with `is_folder`, so a collection is the same
 * object the sidebar already lists — no parallel data model, no second sync.
 */
export const WikiAddToFolderMenu = observer(function WikiAddToFolderMenu(props: Props) {
  const { workspaceSlug, pageId, projectId = null, entityType = "page" } = props;
  // plane hooks
  const { t } = useTranslation();
  // states
  const [isSaving, setIsSaving] = useState(false);

  const { data: favorites, mutate } = useSWR<IFavorite[]>(
    workspaceSlug ? `WORKSPACE_FAVORITE_FOLDERS_${workspaceSlug}` : null,
    () => favoriteService.getFavorites(workspaceSlug)
  );

  const folders = (favorites ?? []).filter((favorite) => favorite.is_folder && !favorite.parent);

  const handleAdd = async (folder: IFavorite) => {
    setIsSaving(true);
    try {
      await favoriteService.addFavorite(workspaceSlug, {
        entity_type: entityType,
        entity_identifier: pageId,
        is_folder: false,
        parent: folder.id,
        name: folder.name,
        // fallback to the folder's own project when a page row did not carry one
        project_id: projectId ?? folder.project_id ?? undefined,
      } as Partial<IFavorite>);
      setToast({ type: "success", title: t("wiki.toolbar.folder_toast", { name: folder.name }) });
      await mutate();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="secondary"
            size="sm"
            stretch="auto"
            label={t("wiki.toolbar.add_to_folder")}
            loading={isSaving}
          />
        }
      />
      <MenuContent side="bottom" align="end">
        {folders.length === 0 ? (
          <div className="px-3 py-2 text-caption-sm-regular text-tertiary">{t("wiki.toolbar.no_folders")}</div>
        ) : (
          folders.map((folder) => (
            <MenuItem
              key={folder.id}
              label={folder.name}
              onClick={() => {
                void handleAdd(folder);
              }}
            />
          ))
        )}
      </MenuContent>
    </Menu>
  );
});
