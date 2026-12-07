/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { useTranslation } from "@plane/i18n";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
// components
import { MembersSettingsLoader } from "@/components/ui/loader/settings/members";
// hooks
import { useMember } from "@/hooks/store/use-member";
// local imports
import { WorkspaceMembersListItem } from "./members-list-item";

/**
 * Workspace member table.
 *
 * Single-user build: workspace invitations are not part of the product, so
 * there is no "pending invites" section and no `isAdmin` prop here.
 */
export const WorkspaceMembersList = observer(function WorkspaceMembersList(props: { searchQuery: string }) {
  const { searchQuery } = props;

  // router
  const { workspaceSlug } = useParams();
  // store hooks
  const {
    workspace: {
      fetchWorkspaceMembers,
      workspaceMemberIds,
      getFilteredWorkspaceMemberIds,
      getSearchedWorkspaceMemberIds,
      getWorkspaceMemberDetails,
    },
  } = useMember();
  const { t } = useTranslation();
  // fetching workspace members
  useSWR(
    workspaceSlug ? `WORKSPACE_MEMBERS_${workspaceSlug.toString()}` : null,
    workspaceSlug ? async () => await fetchWorkspaceMembers(workspaceSlug.toString()) : null
  );

  if (!workspaceMemberIds) return <MembersSettingsLoader />;

  // derived values
  const filteredMemberIds = workspaceSlug ? getFilteredWorkspaceMemberIds(workspaceSlug.toString()) : [];
  const searchedMemberIds = searchQuery ? getSearchedWorkspaceMemberIds(searchQuery) : filteredMemberIds;
  const memberDetails = searchedMemberIds
    ?.map((memberId) => getWorkspaceMemberDetails(memberId))
    .sort((a, b) => {
      if (a?.is_active && !b?.is_active) return -1;
      if (!a?.is_active && b?.is_active) return 1;
      return 0;
    });

  return (
    <div className="flex min-h-[50vh] grow flex-col overflow-hidden">
      {searchedMemberIds?.length !== 0 ? (
        <WorkspaceMembersListItem memberDetails={memberDetails ?? []} />
      ) : (
        <EmptyStateCompact
          assetKey="search-compact"
          title={t("no_matching_members")}
          rootClassName="grow rounded-lg border border-subtle py-10"
        />
      )}
    </div>
  );
});
