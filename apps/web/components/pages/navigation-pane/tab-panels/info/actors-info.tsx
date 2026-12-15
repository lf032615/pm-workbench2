/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import Link from "next/link";
import { useParams } from "next/navigation";
// plane imports
import { Avatar } from "@makeplane/propel/components/avatar";
import { useTranslation } from "@plane/i18n";
import { calculateTimeAgoShort, getFileURL, renderFormattedDate } from "@plane/utils";
// hooks
import { useMember } from "@/hooks/store/use-member";
// lib
import { getProfileLink } from "@/lib/profile-link";
// store
import type { TPageInstance } from "@/store/pages/base-page";

type Props = {
  page: TPageInstance;
};

export const PageNavigationPaneInfoTabActorsInfo = observer(function PageNavigationPaneInfoTabActorsInfo(props: Props) {
  const { page } = props;
  const { workspaceSlug } = useParams();
  // store hooks
  const { getUserDetails } = useMember();
  // derived values
  const { owned_by, updated_by } = page;
  const editorInformation = updated_by ? getUserDetails(updated_by) : undefined;
  const creatorInformation = owned_by ? getUserDetails(owned_by) : undefined;
  const editorLink = getProfileLink(workspaceSlug?.toString(), updated_by);
  const creatorLink = getProfileLink(workspaceSlug?.toString(), owned_by);
  // translation
  const { t } = useTranslation();

  return (
    <div className="mt-4 space-y-3">
      <div>
        <p className="text-body-xs-medium text-tertiary">{t("page_navigation_pane.tabs.info.actors_info.edited_by")}</p>
        <div className="mt-2 flex items-center justify-between gap-2 text-body-xs-medium">
          <ActorName href={editorLink} user={editorInformation} fallback={t("common.deactivated_user")} />
          <span className="flex-shrink-0 text-tertiary">{calculateTimeAgoShort(page.updated_at ?? "")} 前</span>
        </div>
      </div>
      <div>
        <p className="text-body-xs-medium text-tertiary">
          {t("page_navigation_pane.tabs.info.actors_info.created_by")}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2 text-body-xs-medium">
          <ActorName href={creatorLink} user={creatorInformation} fallback={t("common.deactivated_user")} />
          <span className="flex-shrink-0 text-tertiary">{renderFormattedDate(page.created_at)}</span>
        </div>
      </div>
    </div>
  );
});

type ActorNameProps = {
  href: string | undefined;
  user: { display_name?: string | null; avatar_url?: string | null } | undefined;
  fallback: string;
};

/** 头像 + 名字：拿得到用户 id 才是链接，否则纯文本（单人版没有 /settings/profile 这套路由）。 */
function ActorName({ href, user, fallback }: ActorNameProps) {
  const content = (
    <>
      <Avatar
        alt={user?.display_name ?? undefined}
        fallback={user?.display_name?.[0]?.toUpperCase()}
        src={getFileURL(user?.avatar_url ?? "")}
        size="2xs"
      />
      <span>{user?.display_name ?? fallback}</span>
    </>
  );

  if (!href) return <span className="flex items-center gap-1">{content}</span>;

  return (
    <Link href={href} className="flex items-center gap-1">
      {content}
    </Link>
  );
}
