/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/elements/button";
import { useTranslation } from "@plane/i18n";
import { EFileAssetType } from "@plane/types";
import type { TSearchEntityRequestPayload } from "@plane/types";
// components
import { LogoSpinner } from "@/components/common/logo-spinner";
import { PageHead } from "@/components/core/page-title";
import type { TPageRootConfig, TPageRootHandlers } from "@/components/pages/editor/page-root";
import { PageRoot } from "@/components/pages/editor/page-root";
// hooks
import { useEditorConfig } from "@/hooks/editor";
import { useEditorAsset } from "@/hooks/store/use-editor-asset";
import { useWorkspace } from "@/hooks/store/use-workspace";
import { useAppRouter } from "@/hooks/use-app-router";
// plane web hooks
import { EPageStoreType, usePage, usePageStore } from "@/hooks/store";
// services
import { WorkspacePageService, WorkspacePageVersionService } from "@/services/page";
import { WorkspaceService } from "@/services/workspace.service";

const workspaceService = new WorkspaceService();
const workspacePageService = new WorkspacePageService();
const workspacePageVersionService = new WorkspacePageVersionService();

const storeType = EPageStoreType.WORKSPACE;

/**
 * Standalone wiki page detail.
 *
 * Renders the same `PageRoot` the project page uses, so a wiki page is a real
 * editable document instead of read-only HTML. Everything project specific is
 * supplied by the workspace page store; the editor itself is untouched.
 */
function WikiPageDetail() {
  const { workspaceSlug, pageId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString() ?? "";
  const pageIdString = pageId?.toString() ?? "";
  // plane hooks
  const { t } = useTranslation();
  // router
  const router = useAppRouter();
  // store hooks
  const { createPage, fetchPageDetails } = usePageStore(storeType);
  const page = usePage({ pageId: pageIdString, storeType });
  const { getWorkspaceBySlug } = useWorkspace();
  const { uploadEditorAsset, duplicateEditorAsset } = useEditorAsset();
  // derived values
  const workspaceId = workspaceSlugString ? (getWorkspaceBySlug(workspaceSlugString)?.id ?? "") : "";
  const { canCurrentUserAccessPage, id, name, updateDescription } = page ?? {};
  // editor config
  const { getEditorFileHandlers } = useEditorConfig();

  // fetch page details
  const { error: pageDetailsError } = useSWR(
    pageIdString ? `WIKI_PAGE_DETAILS_${pageIdString}` : null,
    () => fetchPageDetails(workspaceSlugString, pageIdString),
    {
      revalidateIfStale: true,
      revalidateOnFocus: true,
      revalidateOnReconnect: true,
    }
  );

  // entity search handler — workspace level, a wiki page belongs to no project
  const fetchEntityCallback = useCallback(
    async (payload: TSearchEntityRequestPayload) => await workspaceService.searchEntity(workspaceSlugString, payload),
    [workspaceSlugString]
  );

  // page root handlers
  const pageRootHandlers: TPageRootHandlers = useMemo(
    () => ({
      create: createPage,
      fetchAllVersions: async (pageId) => await workspacePageVersionService.fetchAllVersions(workspaceSlugString, pageId),
      fetchDescriptionBinary: async () => {
        if (!id) throw new Error("Missing page id");
        return await workspacePageService.fetchDescriptionBinary(workspaceSlugString, id);
      },
      fetchEntity: fetchEntityCallback,
      fetchVersionDetails: async (pageId, versionId) =>
        await workspacePageVersionService.fetchVersionById(workspaceSlugString, pageId, versionId),
      getRedirectionLink: (pageId) => {
        if (pageId) return `/${workspaceSlugString}/wiki/${pageId}/`;
        return `/${workspaceSlugString}/wiki/`;
      },
      updateDescription: updateDescription ?? (async () => {}),
    }),
    [createPage, fetchEntityCallback, id, updateDescription, workspaceSlugString]
  );

  // page root config
  const pageRootConfig: TPageRootConfig = useMemo(
    () => ({
      fileHandler: getEditorFileHandlers({
        // no project: assets are stored against the workspace only
        projectId: undefined,
        uploadFile: async (blockId, file) => {
          const { asset_id } = await uploadEditorAsset({
            blockId,
            data: {
              entity_identifier: id ?? "",
              entity_type: EFileAssetType.PAGE_DESCRIPTION,
            },
            file,
            projectId: undefined,
            workspaceSlug: workspaceSlugString,
          });
          return asset_id;
        },
        duplicateFile: async (assetId: string) => {
          const { asset_id } = await duplicateEditorAsset({
            assetId,
            entityId: id,
            entityType: EFileAssetType.PAGE_DESCRIPTION,
            projectId: undefined,
            workspaceSlug: workspaceSlugString,
          });
          return asset_id;
        },
        workspaceId,
        workspaceSlug: workspaceSlugString,
      }),
    }),
    [getEditorFileHandlers, workspaceId, workspaceSlugString, uploadEditorAsset, id, duplicateEditorAsset]
  );

  useEffect(() => {
    if (page?.deleted_at && page?.id) router.push(pageRootHandlers.getRedirectionLink());
  }, [page?.deleted_at, page?.id, router, pageRootHandlers]);

  if ((!page || !id) && !pageDetailsError)
    return (
      <div className="grid size-full place-items-center">
        <LogoSpinner />
      </div>
    );

  if (pageDetailsError || !canCurrentUserAccessPage)
    return (
      <div className="flex h-full w-full flex-col items-center justify-center">
        <h3 className="text-center text-body-md-semibold">{t("wiki.empty.page_not_found")}</h3>
        <p className="mt-3 text-center text-body-xs-regular text-secondary">{t("wiki.empty.page_not_found_hint")}</p>
        <Button
          variant="secondary"
          size="sm"
          stretch="auto"
          render={<Link href={`/${workspaceSlugString}/wiki/`} className="mt-5" />}
        >
          {t("wiki.title")}
        </Button>
      </div>
    );

  if (!page) return null;

  return (
    <>
      <PageHead title={name} />
      <PageRoot
        config={pageRootConfig}
        handlers={pageRootHandlers}
        storeType={storeType}
        page={page}
        workspaceSlug={workspaceSlugString}
      />
    </>
  );
}

export default observer(WikiPageDetail);
