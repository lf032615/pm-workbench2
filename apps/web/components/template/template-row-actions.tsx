/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { Avatar } from "@makeplane/propel/components/avatar";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@makeplane/propel/components/menu";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { setToast } from "@plane/blocks/toast";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import {
  ArchiveOutline,
  CopyOutline,
  DeleteOutline,
  EditOutline,
  MoreHorizontalOutline,
  RestoreOutline,
} from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate } from "@plane/types";
import { getFileURL, renderFormattedDate } from "@plane/utils";
// hooks
import { useUserPermissions } from "@/hooks/store/user";
// services
import { TemplateService } from "@/services/template.service";

const templateService = new TemplateService();

type Props = {
  template: IWorkspaceTemplate;
  workspaceSlug: string;
  onEdit: () => void;
  onMutated: () => void;
};

/**
 * The right-hand cluster of a template row: "updated by" + timestamp, then the actions menu.
 * Write actions are admin-only on the API, so they are hidden for members and guests.
 */
export const TemplateRowActions = observer(function TemplateRowActions(props: Props) {
  const { template, workspaceSlug, onEdit, onMutated } = props;
  // plane hooks
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  // derived values
  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.WORKSPACE);
  const updatedByName = template.updated_by_detail?.display_name ?? template.created_by_detail?.display_name;
  const updatedByAvatar = template.updated_by_detail?.avatar_url ?? template.created_by_detail?.avatar_url;
  const updatedAt = template.updated_at ?? template.created_at;
  const isArchived = !!template.archived_at;
  // states
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDuplicate = async () => {
    try {
      await templateService.duplicateTemplate(
        workspaceSlug,
        template.id,
        t("templates.list.copy_name", { name: template.name })
      );
      onMutated();
      setToast({ type: "success", title: t("templates.list.toasts.duplicated") });
    } catch {
      setToast({ type: "error", title: t("templates.list.errors.action_failed") });
    }
  };

  const handleArchiveToggle = async () => {
    try {
      await templateService.archiveTemplate(workspaceSlug, template.id);
      onMutated();
      setToast({
        type: "success",
        title: isArchived ? t("templates.list.toasts.restored") : t("templates.list.toasts.archived"),
      });
    } catch {
      setToast({ type: "error", title: t("templates.list.errors.action_failed") });
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await templateService.deleteTemplate(workspaceSlug, template.id);
      onMutated();
      setIsDeleteOpen(false);
      setToast({ type: "success", title: t("templates.toasts.delete.success.title") });
    } catch {
      setToast({ type: "error", title: t("templates.list.errors.action_failed") });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      {/* updated by */}
      <div className="grid w-6 shrink-0 cursor-default place-items-center">
        <Tooltip
          label={
            updatedByName
              ? t("templates.list.updated_by", { name: updatedByName })
              : t("templates.list.updated_by_unknown")
          }
        >
          <Avatar
            alt={updatedByName}
            fallback={updatedByName?.[0]?.toUpperCase()}
            src={getFileURL(updatedByAvatar ?? "")}
            size="2xs"
          />
        </Tooltip>
      </div>
      {/* updated at */}
      <div className="flex w-28 shrink-0 cursor-default items-center justify-end">
        <Tooltip
          label={updatedAt ? t("templates.list.updated_at", { date: renderFormattedDate(updatedAt) ?? "" }) : ""}
        >
          <span className="truncate text-caption-sm-regular text-tertiary">
            {updatedAt ? renderFormattedDate(updatedAt) : ""}
          </span>
        </Tooltip>
      </div>
      {/* row actions */}
      {isAdmin ? (
        <Menu>
          <MenuTrigger
            render={
              <IconButton
                variant="ghost"
                size="sm"
                aria-label={t("templates.list.more")}
                icon={<Icon icon={MoreHorizontalOutline} />}
              />
            }
          />
          <MenuContent side="bottom" align="end">
            <MenuItem icon={<Icon icon={EditOutline} />} label={t("common.edit")} onClick={onEdit} />
            <MenuItem
              icon={<Icon icon={CopyOutline} />}
              label={t("templates.list.duplicate")}
              onClick={() => void handleDuplicate()}
            />
            <MenuItem
              icon={<Icon icon={isArchived ? RestoreOutline : ArchiveOutline} />}
              label={isArchived ? t("common.restore") : t("common.archive")}
              onClick={() => void handleArchiveToggle()}
            />
            <MenuSeparator />
            <MenuItem
              variant="danger"
              icon={<Icon icon={DeleteOutline} />}
              label={t("common.delete")}
              onClick={() => setIsDeleteOpen(true)}
            />
          </MenuContent>
        </Menu>
      ) : (
        <span className="size-6" />
      )}
      <ConfirmDialog
        isOpen={isDeleteOpen}
        handleClose={() => setIsDeleteOpen(false)}
        handleSubmit={() => handleDelete()}
        title={`删除模板「${template.name}」`}
        content="删除后无法恢复；已用该模板创建的项目不受影响。"
        variant="danger"
        isSubmitting={isDeleting}
        primaryButtonText={{ default: t("common.delete"), loading: t("common.deleting") }}
      />
    </>
  );
});
