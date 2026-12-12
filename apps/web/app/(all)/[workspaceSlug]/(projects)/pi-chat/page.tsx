/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// plane imports
import { PiChatLogo } from "@plane/blocks/icons";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { useTranslation } from "@plane/i18n";
// components
import { PageHead } from "@/components/core/page-title";

/**
 * Plane AI placeholder.
 *
 * §8.1 deliberately stops at the shell: an entry, a titled page and one honest sentence about what
 * is planned. No composer, no message history, no "upgrade to use AI" prompt — anything a user can
 * click here would have to do something, and nothing is built yet.
 */
function AiChatPage() {
  // plane hooks
  const { t } = useTranslation();

  return (
    <>
      <PageHead title={t("sidebar.pi_chat")} />
      <div className="flex h-full w-full items-center justify-center px-5 py-10">
        <EmptyStateDetailed
          asset={<PiChatLogo className="size-16 text-tertiary" />}
          title={t("sidebar.pi_chat")}
          description={t("common.ai_placeholder_description")}
          align="center"
        />
      </div>
    </>
  );
}

export default observer(AiChatPage);
