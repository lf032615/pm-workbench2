/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { unset, set } from "lodash-es";
import { makeObservable, observable, runInAction, action } from "mobx";
import { computedFn } from "mobx-utils";
// types
import type { IWikiPage, IWikiPageFilters, TPage } from "@plane/types";
// store
import type { CoreRootStore } from "../root.store";
import type { TWorkspacePage } from "./workspace-page";
import { WorkspacePage } from "./workspace-page";
// services
import { WorkspacePageService } from "@/services/page";
import { WikiService } from "@/services/wiki.service";

type TLoader = "init-loader" | "mutation-loader" | undefined;

type TError = { title: string; description: string };

export interface IWorkspacePageStore {
  // observables
  loader: TLoader;
  data: Record<string, TWorkspacePage>; // pageId => Page
  error: TError | undefined;
  // helper actions
  getPageById: (pageId: string) => TWorkspacePage | undefined;
  // actions
  fetchPagesList: (workspaceSlug: string, filters: IWikiPageFilters) => Promise<IWikiPage[] | undefined>;
  fetchPageDetails: (workspaceSlug: string, pageId: string) => Promise<TPage | undefined>;
  createPage: (pageData: Partial<TPage>) => Promise<TPage | undefined>;
  removePage: (params: { pageId: string; shouldSync?: boolean }) => Promise<void>;
}

/**
 * Store for standalone wiki pages.
 *
 * Kept deliberately close to `ProjectPageStore` so `usePageStore(storeType)`
 * can hand the page editor either store without any conditional logic: the
 * editor only ever asks for `getPageById`, and the page instance carries the
 * rest of the behaviour.
 */
export class WorkspacePageStore implements IWorkspacePageStore {
  // observables
  loader: TLoader = "init-loader";
  data: Record<string, TWorkspacePage> = {}; // pageId => Page
  error: TError | undefined = undefined;
  // service
  service: WorkspacePageService;
  wikiService: WikiService;
  rootStore: CoreRootStore;

  constructor(private store: CoreRootStore) {
    makeObservable(this, {
      // observables
      loader: observable.ref,
      data: observable,
      error: observable,
      // actions
      fetchPagesList: action,
      fetchPageDetails: action,
      createPage: action,
      removePage: action,
    });
    this.rootStore = store;
    this.service = new WorkspacePageService();
    this.wikiService = new WikiService();
  }

  /**
   * @description get the page instance by id
   * @param {string} pageId
   */
  getPageById = computedFn((pageId: string) => this.data?.[pageId] || undefined);

  /**
   * @description fetch the aggregated wiki collection and hydrate the page instances
   *
   * The list row reuses the shared page row chrome (favorite star, access icon,
   * actions menu, right-click menu), which all read a page *instance* — so every
   * row that comes back has to exist in this store.
   * @param {string} workspaceSlug
   * @param {IWikiPageFilters} filters
   */
  fetchPagesList = async (workspaceSlug: string, filters: IWikiPageFilters) => {
    try {
      if (!workspaceSlug) return undefined;

      runInAction(() => {
        this.loader = "init-loader";
        this.error = undefined;
      });

      const rows = await this.wikiService.getWikiPages(workspaceSlug, filters);

      runInAction(() => {
        rows.forEach((row) => {
          const existingPage = this.getPageById(row.id);
          if (existingPage) {
            // Only the list-level fields are synced: the row payload carries a
            // snapshot of `description_html`, which must not overwrite a document
            // that is still being edited. Structural fields (`page_kind`,
            // `parent`) stay as hydrated, since the tree is built from the raw
            // list rows, not from these instances.
            existingPage.mutateProperties(
              {
                name: row.name,
                access: row.access,
                archived_at: row.archived_at,
                is_locked: row.is_locked,
                logo_props: row.logo_props as TPage["logo_props"],
                owned_by: row.owned_by,
                updated_by: row.updated_by ?? undefined,
                project_ids: row.projects?.map((project) => project.id) ?? [],
                is_favorite: row.is_favorite,
                updated_at: new Date(row.updated_at),
              },
              false
            );
          } else {
            set(this.data, [row.id], new WorkspacePage(this.store, row as unknown as TPage));
          }
        });
        this.loader = undefined;
      });

      return rows;
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to fetch the page, Please try again later.",
        };
      });
      throw error;
    }
  };

  /**
   * @description fetch the details of a standalone wiki page
   * @param {string} workspaceSlug
   * @param {string} pageId
   */
  fetchPageDetails = async (workspaceSlug: string, pageId: string) => {
    try {
      if (!workspaceSlug || !pageId) return undefined;

      const currentPage = this.getPageById(pageId);
      runInAction(() => {
        this.loader = currentPage ? `mutation-loader` : `init-loader`;
        this.error = undefined;
      });

      const page = await this.service.fetchById(workspaceSlug, pageId);

      runInAction(() => {
        if (page?.id) {
          const pageInstance = this.getPageById(page.id);
          if (pageInstance) {
            // A pending debounced save is flushed on editor unmount. If this fetch
            // was issued before that PATCH landed, its payload is stale and would
            // roll the document back to the old content. Keep the local HTML while
            // the page is still syncing.
            const payload =
              pageInstance.isSyncingWithServer === "syncing"
                ? { ...page, description_html: pageInstance.description_html }
                : page;
            pageInstance.mutateProperties(payload, false);
          } else {
            set(this.data, [page.id], new WorkspacePage(this.store, page));
          }
        }
        this.loader = undefined;
      });

      return page;
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to fetch the page, Please try again later.",
        };
      });
      throw error;
    }
  };

  /**
   * @description create a standalone wiki page
   * @param {Partial<TPage>} pageData
   */
  createPage = async (pageData: Partial<TPage>) => {
    try {
      const { workspaceSlug } = this.store.router;
      if (!workspaceSlug) return undefined;

      runInAction(() => {
        this.loader = "mutation-loader";
        this.error = undefined;
      });

      // Creation goes through the aggregated wiki endpoint, which is the only
      // place that stamps `page_kind="wiki"` on a new page. Its payload is the
      // wiki row, not a full page, so the detail is fetched before the store
      // instance is built.
      const created = await this.wikiService.createWikiPage(workspaceSlug, {
        name: pageData.name ?? "",
        access: pageData.access ?? 0,
      });
      const page = created?.id ? await this.service.fetchById(workspaceSlug, created.id) : undefined;
      runInAction(() => {
        if (page?.id) set(this.data, [page.id], new WorkspacePage(this.store, page));
        this.loader = undefined;
      });

      return page;
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to create a page, Please try again later.",
        };
      });
      throw error;
    }
  };

  /**
   * @description delete a standalone wiki page
   * @param {string} pageId
   */
  // oxlint-disable-next-line no-unused-vars
  removePage = async ({ pageId, shouldSync: _shouldSync = true }: { pageId: string; shouldSync?: boolean }) => {
    try {
      const { workspaceSlug } = this.store.router;
      if (!workspaceSlug || !pageId) return undefined;

      await this.service.remove(workspaceSlug, pageId);
      runInAction(() => {
        unset(this.data, [pageId]);
        if (this.rootStore.favorite.entityMap[pageId]) this.rootStore.favorite.removeFavoriteFromStore(pageId);
      });
    } catch (error) {
      runInAction(() => {
        this.loader = undefined;
        this.error = {
          title: "Failed",
          description: "Failed to delete a page, Please try again later.",
        };
      });
      throw error;
    }
  };
}
