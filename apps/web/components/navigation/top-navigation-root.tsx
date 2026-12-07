/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// components
import { observer } from "mobx-react";
import { cn } from "@plane/utils";
import { TopNavPowerK } from "@/components/navigation";
import { WorkspaceMenuRoot } from "@/components/workspace/sidebar/workspace-menu-root";
import { useAppRailPreferences } from "@/hooks/use-navigation-preferences";
import { IconButton } from "@makeplane/propel/elements/icon-button";

export const TopNavigationRoot = observer(function TopNavigationRoot() {
  // store hooks
  const { preferences } = useAppRailPreferences();

  const showLabel = preferences.displayMode === "icon_with_label";

  return (
    <div
      className={cn(
        "desktop-header z-27 flex min-h-10 w-full items-center gap-2 bg-canvas px-3.5 transition-all duration-300 md:gap-0",
        {
          "px-2": !showLabel,
        }
      )}
    >
      <div className="flex shrink-0 items-center gap-1.5 md:flex-1">
        {/* Workspace Menu */}
        <div className="shrink-0">
          <WorkspaceMenuRoot variant="top-navigation" />
        </div>
      </div>
      {/* Power K Search */}
      <div className="desktop-header-actions flex min-w-0 flex-1 justify-center md:flex-none">
        <TopNavPowerK />
      </div>
      {/* Mirror spacer: keeps the search centred now that the right-hand
          actions (help + user menu) are gone. Same flex-1 as the left block. */}
      <div className="desktop-header-actions hidden shrink-0 items-center justify-end gap-1 md:flex md:flex-1" />
    </div>
  );
});
