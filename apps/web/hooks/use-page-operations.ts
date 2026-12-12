/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { mutate } from "swr";
// plane imports
import { IS_FAVORITE_MENU_OPEN } from "@plane/constants";
import { setToast } from "@plane/blocks/toast";
import { EPageAccess } from "@plane/types";
import { copyUrlToClipboard } from "@plane/utils";
// hooks
// store types
import type { TPageInstance } from "@/store/pages/base-page";
// services
import { WIKI_PAGES_SWR_KEY } from "@/services/wiki.service";
// local storage
import useLocalStorage from "./use-local-storage";

export type TPageOperations = {
  toggleLock: () => void;
  toggleAccess: () => void;
  toggleFavorite: () => void;
  openInNewTab: () => void;
  copyLink: () => void;
  duplicate: () => void;
  toggleArchive: () => void;
};

type Props = {
  page: TPageInstance;
};

export const usePageOperations = (
  props: Props
): {
  pageOperations: TPageOperations;
} => {
  const { page } = props;
  // derived values
  const {
    access,
    addToFavorites,
    archived_at,
    duplicate,
    id: pageId,
    is_favorite,
    is_locked,
    getRedirectionLink,
    removePageFromFavorites,
    makePublic,
    makePrivate,
    lock,
    unlock,
    archive,
    restore,
  } = page;
  // local storage
  const { setValue: toggleFavoriteMenu, storedValue: isFavoriteMenuOpen } = useLocalStorage<boolean>(
    IS_FAVORITE_MENU_OPEN,
    false
  );
  // page operations
  const pageOperations: TPageOperations = useMemo(() => {
    const pageLink = getRedirectionLink();

    /**
     * Re-read the page after a server-side state change.
     *
     * Archive / restore / lock / visibility are written through their own
     * endpoints, but the page detail is also revalidated on window focus. A fetch
     * that started before the write can land after it and push the previous
     * `archived_at` / `is_locked` / `access` back into the store, leaving the
     * header badge and the editor's read-only state out of sync until reload.
     * Revalidating once the write resolved makes the last read authoritative.
     */
    const revalidatePageDetails = () =>
      mutate((key) => typeof key === "string" && key.endsWith(`_${pageId}`), undefined, { revalidate: true });

    /**
     * Archive / restore change *which* rows a list should contain, and the wiki
     * list is served by its own read key, so it has to be re-read as well.
     */
    const revalidatePageLists = () =>
      mutate(
        (key) => Array.isArray(key) && key[0] === WIKI_PAGES_SWR_KEY,
        undefined,
        { revalidate: true }
      );

    return {
      copyLink: async () => {
        await copyUrlToClipboard(pageLink);
        setToast({
          type: "success",
          title: "Link Copied!",
          message: "Page link copied to clipboard.",
        });
      },
      duplicate: async () => {
        try {
          await duplicate();
          setToast({
            type: "success",
            title: "Success!",
            message: "Page duplicated successfully.",
          });
        } catch (_error) {
          setToast({
            type: "error",
            title: "Error!",
            message: "Page could not be duplicated. Please try again later.",
          });
        }
      },
      move: async () => {},
      openInNewTab: () => window.open(pageLink, "_blank"),
      toggleAccess: async () => {
        const changedPageType = access === EPageAccess.PUBLIC ? "private" : "public";
        try {
          if (access === EPageAccess.PUBLIC)
            await makePrivate({});
          else await makePublic({});
          await revalidatePageDetails();
          setToast({
            type: "success",
            title: "Success!",
            message: `The page has been marked ${changedPageType} and moved to the ${changedPageType} section.`,
          });
        } catch (_error) {
          setToast({
            type: "error",
            title: "Error!",
            message: `The page couldn't be marked ${changedPageType}. Please try again.`,
          });
        }
      },
      toggleArchive: async () => {
        if (archived_at) {
          try {
            await restore({});
            await revalidatePageDetails();
            await revalidatePageLists();
            setToast({
              type: "success",
              title: "Success!",
              message: "Page restored successfully.",
            });
          } catch (_error) {
            setToast({
              type: "error",
              title: "Error!",
              message: "Page could not be restored. Please try again later.",
            });
          }
        } else {
          try {
            await archive({});
            await revalidatePageDetails();
            await revalidatePageLists();
            setToast({
              type: "success",
              title: "Success!",
              message: "Page archived successfully.",
            });
          } catch (_error) {
            setToast({
              type: "error",
              title: "Error!",
              message: "Page could not be archived. Please try again later.",
            });
          }
        }
      },
      toggleFavorite: async () => {
        if (is_favorite) {
          try {
            await removePageFromFavorites();
            await revalidatePageLists();
            setToast({
              type: "success",
              title: "Success!",
              message: "Page removed from favorites.",
            });
          } catch (_error) {
            setToast({
              type: "error",
              title: "Error!",
              message: "Page could not be removed from favorites. Please try again later.",
            });
          }
        } else {
          try {
            await addToFavorites();
            await revalidatePageLists();
            if (!isFavoriteMenuOpen) toggleFavoriteMenu(true);
            setToast({
              type: "success",
              title: "Success!",
              message: "Page added to favorites.",
            });
          } catch (_error) {
            setToast({
              type: "error",
              title: "Error!",
              message: "Page could not be added to favorites. Please try again later.",
            });
          }
        }
      },
      toggleLock: async () => {
        if (is_locked) {
          try {
            await unlock({});
            await revalidatePageDetails();
            setToast({
              type: "success",
              title: "Success!",
              message: "Page unlocked successfully.",
            });
          } catch (_error) {
            setToast({
              type: "error",
              title: "Error!",
              message: "Page could not be unlocked. Please try again later.",
            });
          }
        } else {
          try {
            await lock({});
            await revalidatePageDetails();
            setToast({
              type: "success",
              title: "Success!",
              message: "Page locked successfully.",
            });
          } catch (_error) {
            setToast({
              type: "error",
              title: "Error!",
              message: "Page could not be locked. Please try again later.",
            });
          }
        }
      },
    };
  }, [
    access,
    addToFavorites,
    archived_at,
    archive,
    restore,
    duplicate,
    getRedirectionLink,
    is_favorite,
    is_locked,
    isFavoriteMenuOpen,
    lock,
    makePrivate,
    makePublic,
    pageId,
    removePageFromFavorites,
    toggleFavoriteMenu,
    unlock,
  ]);
  return {
    pageOperations,
  };
};
