/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { SearchOutline } from "@makeplane/propel/icons";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
// components
import { NotAuthorizedView } from "@/components/auth-screens/not-authorized-view";
import { PageHead } from "@/components/core/page-title";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
import { WorkspaceMembersList } from "@/components/workspace/settings/members-list";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
import { useWorkspace } from "@/hooks/store/use-workspace";
// local imports
import { MembersWorkspaceSettingsHeader } from "./header";

function WorkspaceMembersSettingsPage() {
  // states
  const [searchQuery, setSearchQuery] = useState("");
  // store hooks
  const { workspaceUserInfo, allowPermissions } = useUserPermissions();
  const { currentWorkspace } = useWorkspace();
  const { t } = useTranslation();
  // derived values
  const canViewMembers = allowPermissions(
    [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
    EUserPermissionsLevel.WORKSPACE
  );
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE);
  const pageTitle = currentWorkspace?.name
    ? `${currentWorkspace.name} - ${t("workspace_settings.settings.members.title")}`
    : undefined;

  // if user is not authorized to view this page
  if (workspaceUserInfo && !canViewMembers) {
    return <NotAuthorizedView section="settings" className="h-auto" />;
  }

  return (
    <SettingsContentWrapper header={<MembersWorkspaceSettingsHeader />} hugging>
      <PageHead title={pageTitle} />
      <div className="flex h-full flex-col gap-6">
        <SettingsHeading
          title={t("workspace_settings.settings.members.title")}
          description={t("workspace_settings.settings.members.description")}
          control={
            <div className="w-full shrink-0 md:w-64">
              <InputGroup size="2xl">
                <SearchOutline className="text-secondary" width={14} height={14} />
                <Input
                  size="2xl"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t("search")}
                  aria-label={t("search")}
                />
              </InputGroup>
            </div>
          }
        />
        <WorkspaceMembersList searchQuery={searchQuery} isAdmin={isAdmin} />
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(WorkspaceMembersSettingsPage);
