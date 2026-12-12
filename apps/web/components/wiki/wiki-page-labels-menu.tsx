/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import useSWR, { useSWRConfig } from "swr";
// plane imports
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@makeplane/propel/components/menu";
import { LabelsOutline } from "@makeplane/propel/icons";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IPageLabel } from "@plane/types";
// services
import { PageLabelService } from "@/services/wiki/page-label.service";
import { WIKI_PAGES_SWR_KEY } from "@/services/wiki.service";

const pageLabelService = new PageLabelService();

type Props = {
  workspaceSlug: string;
  pageId: string;
  labelIds: string[];
};

/**
 * Row-level label menu for Wiki pages. Toggling a label writes immediately and
 * revalidates the list, so the chips next to the title stay in sync without a
 * full reload.
 */
export const WikiPageLabelsMenu = observer(function WikiPageLabelsMenu(props: Props) {
  const { workspaceSlug, pageId, labelIds } = props;
  const { t } = useTranslation();
  const { mutate } = useSWRConfig();

  const { data: labels } = useSWR<IPageLabel[]>(
    workspaceSlug ? `PAGE_LABELS_${workspaceSlug}` : null,
    () => pageLabelService.getLabels(workspaceSlug)
  );

  const refresh = async () => {
    await mutate(
      (key) => Array.isArray(key) && key[0] === WIKI_PAGES_SWR_KEY,
      undefined,
      { revalidate: true }
    );
  };

  const toggle = async (labelId: string, checked: boolean) => {
    const next = checked ? [...labelIds, labelId] : labelIds.filter((id) => id !== labelId);
    try {
      await pageLabelService.setPageLabels(workspaceSlug, pageId, next);
      await refresh();
    } catch {
      setToast({ type: "error", title: t("common.something_went_wrong") });
    }
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            showTooltip
            aria-label={t("workspace_settings.settings.page_labels.page_selector.title")}
            icon={<Icon icon={LabelsOutline} />}
          />
        }
      />
      <MenuContent side="bottom" align="end">
        {!labels || labels.length === 0 ? (
          <MenuItem label={t("workspace_settings.settings.page_labels.page_selector.empty")} disabled />
        ) : (
          labels.map((label) => (
            <MenuCheckboxItem
              key={label.id}
              label={label.name}
              checked={labelIds.includes(label.id)}
              onCheckedChange={(checked) => void toggle(label.id, !!checked)}
            />
          ))
        )}
        <MenuSeparator />
        <MenuItem
          label={t("workspace_settings.settings.page_labels.page_selector.manage")}
          onClick={() => {
            window.open(`/${workspaceSlug}/settings/page-labels/`, "_blank", "noopener");
          }}
        />
      </MenuContent>
    </Menu>
  );
});
