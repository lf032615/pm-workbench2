/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";
import { ResponsibleRolesManager } from "@/components/roles/roles-manager";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
// local imports
import { RolesWorkspaceSettingsHeader } from "./header";

/**
 * 责任角色设置页：一张平坦列表，只有名字和岗位。
 * 单人版没有邀请、没有权限矩阵——那些东西在有且只有一个账号时没有意义。
 */
function WorkspaceRolesSettingsPage() {
  const { t } = useTranslation();

  return (
    <SettingsContentWrapper header={<RolesWorkspaceSettingsHeader />} hugging>
      <PageHead title={t("workspace_settings.settings.roles.title")} />
      <div className="flex h-full flex-col gap-6">
        <SettingsHeading
          title={t("workspace_settings.settings.roles.title")}
          description={t("workspace_settings.settings.roles.description")}
        />
        <ResponsibleRolesManager />
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(WorkspaceRolesSettingsPage);
