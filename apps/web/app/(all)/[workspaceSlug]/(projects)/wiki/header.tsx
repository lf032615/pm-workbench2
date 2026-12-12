/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { useParams } from "next/navigation";
import { observer } from "mobx-react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Wiki } from "@makeplane/propel/icons";
import { Breadcrumbs } from "@plane/blocks/breadcrumb";
import { Header } from "@plane/blocks/layout";
import { useTranslation } from "@plane/i18n";
import type { IWikiPage } from "@plane/types";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
import { PageHeaderActions } from "@/components/pages/header/actions";
import { PageSyncingBadge } from "@/components/pages/header/syncing-badge";
import { CreateWikiPageDialog } from "@/components/wiki/create-wiki-page-dialog";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
import { EPageStoreType, usePage } from "@/hooks/store";

/**
 * Page name in the breadcrumb. Reads the page the detail view already put in the
 * workspace page store, so it never fires a request of its own.
 */
const WikiPageBreadcrumb = observer(function WikiPageBreadcrumb(props: { pageId: string }) {
  const { pageId } = props;
  const page = usePage({ pageId, storeType: EPageStoreType.WORKSPACE });
  if (!page?.name) return null;
  return <Breadcrumbs.Item component={<BreadcrumbLink label={page.name} />} />;
});

/**
 * Same actions as a project page: sync badge, lock / favorite / copy link and
 * the options menu (archive, duplicate, visibility, version history, export).
 */
const WikiPageActions = observer(function WikiPageActions(props: { pageId: string }) {
  const { pageId } = props;
  const page = usePage({ pageId, storeType: EPageStoreType.WORKSPACE });
  if (!page?.id) return null;
  return (
    <>
      <PageSyncingBadge syncStatus={page.isSyncingWithServer} />
      <PageHeaderActions page={page} storeType={EPageStoreType.WORKSPACE} />
    </>
  );
});

export const WikiHeader = observer(function WikiHeader() {
  const { workspaceSlug, pageId } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const pageIdString = pageId?.toString();
  // plane hooks
  const { t } = useTranslation();
  // router
  const router = useAppRouter();
  // states
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const handleCreated = (created: IWikiPage) => {
    if (workspaceSlugString) router.push(`/${workspaceSlugString}/wiki/${created.id}/`);
  };

  return (
    <>
      <Header>
        <Header.LeftItem>
          <div className="flex items-center gap-2.5">
            <Breadcrumbs>
              <Breadcrumbs.Item
                component={
                  <BreadcrumbLink
                    label={t("wiki.title")}
                    icon={<Wiki className="size-4 text-tertiary" />}
                    href={`/${workspaceSlugString}/wiki/`}
                  />
                }
              />
              {pageIdString && <WikiPageBreadcrumb pageId={pageIdString} />}
            </Breadcrumbs>
          </div>
        </Header.LeftItem>
        {pageIdString ? (
          <Header.RightItem>
            <WikiPageActions pageId={pageIdString} />
          </Header.RightItem>
        ) : (
          <Header.RightItem>
            <Button
              variant="primary"
              size="md"
              stretch="auto"
              label={t("wiki.create.button")}
              onClick={() => setIsCreateOpen(true)}
            />
          </Header.RightItem>
        )}
      </Header>
      {workspaceSlugString && (
        <CreateWikiPageDialog
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          workspaceSlug={workspaceSlugString}
          onCreated={handleCreated}
        />
      )}
    </>
  );
});
