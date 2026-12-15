/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Input } from "@makeplane/propel/components/input";
import { useTranslation } from "@plane/i18n";
import type { IResponsibleRole } from "@plane/types";
import { setToast } from "@plane/blocks/toast";
// components
import { PageHead } from "@/components/core/page-title";
import { SettingsContentWrapper } from "@/components/settings/content-wrapper";
import { SettingsHeading } from "@/components/settings/heading";
// services
import { RoleService, WORKSPACE_ROLES_SWR_KEY } from "@/services/role.service";
// local imports
import { RolesWorkspaceSettingsHeader } from "./header";

const roleService = new RoleService();

const errorText = (error: unknown, fallback: string) =>
  typeof error === "object" && error !== null && "error" in error
    ? String((error as { error?: unknown }).error)
    : fallback;

/**
 * 责任角色设置页：一张平坦列表，只有名字和岗位。
 * 单人版没有邀请、没有权限矩阵——那些东西在有且只有一个账号时没有意义。
 */
function WorkspaceRolesSettingsPage() {
  const { workspaceSlug } = useParams();
  const workspaceSlugString = workspaceSlug?.toString();
  const { t } = useTranslation();

  const [newName, setNewName] = useState("");
  const [newPosition, setNewPosition] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPosition, setEditPosition] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const {
    data: roles,
    isLoading,
    mutate,
  } = useSWR<IResponsibleRole[]>(workspaceSlugString ? [WORKSPACE_ROLES_SWR_KEY, workspaceSlugString] : null, () =>
    roleService.getRoles(workspaceSlugString!)
  );

  const rows = roles ?? [];

  const handleCreate = async () => {
    if (!workspaceSlugString || !newName.trim()) return;
    setIsSaving(true);
    try {
      await roleService.createRole(workspaceSlugString, { name: newName.trim(), position: newPosition.trim() });
      setNewName("");
      setNewPosition("");
      await mutate();
      setToast({ type: "success", title: "已新增角色" });
    } catch (error) {
      setToast({ type: "error", title: errorText(error, "新增失败") });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = async (role: IResponsibleRole) => {
    if (!workspaceSlugString || !editName.trim()) return;
    setIsSaving(true);
    try {
      await roleService.updateRole(workspaceSlugString, role.id, {
        name: editName.trim(),
        position: editPosition.trim(),
      });
      setEditingId(null);
      await mutate();
    } catch (error) {
      setToast({ type: "error", title: errorText(error, "保存失败") });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (role: IResponsibleRole) => {
    if (!workspaceSlugString) return;
    try {
      await roleService.updateRole(workspaceSlugString, role.id, { is_active: !role.is_active });
      await mutate();
    } catch (error) {
      setToast({ type: "error", title: errorText(error, "操作失败") });
    }
  };

  const handleDelete = async (role: IResponsibleRole) => {
    if (!workspaceSlugString) return;
    try {
      await roleService.deleteRole(workspaceSlugString, role.id);
      await mutate();
      setToast({ type: "success", title: "已删除角色，相关行已解绑" });
    } catch (error) {
      setToast({ type: "error", title: errorText(error, "删除失败") });
    }
  };

  return (
    <SettingsContentWrapper header={<RolesWorkspaceSettingsHeader />} hugging>
      <PageHead title={t("workspace_settings.settings.roles.title")} />
      <div className="flex h-full flex-col gap-6">
        <SettingsHeading
          title={t("workspace_settings.settings.roles.title")}
          description={t("workspace_settings.settings.roles.description")}
        />

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-48">
            <label className="mb-1 block text-caption-sm-regular text-tertiary" htmlFor="role-name">
              {t("workspace_settings.settings.roles.name")}
            </label>
            <Input
              id="role-name"
              size="md"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="如：李工"
            />
          </div>
          <div className="w-48">
            <label className="mb-1 block text-caption-sm-regular text-tertiary" htmlFor="role-position">
              {t("workspace_settings.settings.roles.position")}
            </label>
            <Input
              id="role-position"
              size="md"
              value={newPosition}
              onChange={(event) => setNewPosition(event.target.value)}
              placeholder="如：硬件工程师"
            />
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            stretch="auto"
            label={t("workspace_settings.settings.roles.add")}
            disabled={isSaving || !newName.trim()}
            onClick={() => void handleCreate()}
          />
        </div>

        {isLoading ? (
          <div className="text-body-sm-regular text-tertiary">{t("common.loading")}</div>
        ) : rows.length === 0 ? (
          <div className="text-body-sm-regular text-tertiary">{t("workspace_settings.settings.roles.empty")}</div>
        ) : (
          <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
            {rows.map((role) => (
              <div key={role.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {editingId === role.id ? (
                  <>
                    <div className="w-40">
                      <Input size="md" value={editName} onChange={(event) => setEditName(event.target.value)} />
                    </div>
                    <div className="w-40">
                      <Input
                        size="md"
                        value={editPosition}
                        onChange={(event) => setEditPosition(event.target.value)}
                        placeholder={t("workspace_settings.settings.roles.position")}
                      />
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        stretch="auto"
                        label={t("workspace_settings.settings.roles.save")}
                        disabled={isSaving}
                        onClick={() => void handleUpdate(role)}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        stretch="auto"
                        label={t("workspace_settings.settings.roles.cancel")}
                        onClick={() => setEditingId(null)}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <span className="text-body-sm-medium text-primary">{role.name}</span>
                    <span className="text-body-sm-regular text-tertiary">{role.position || "—"}</span>
                    {!role.is_active && (
                      <span className="rounded-sm bg-layer-2 px-1.5 py-0.5 text-caption-sm-regular text-tertiary">
                        {t("workspace_settings.settings.roles.inactive")}
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        stretch="auto"
                        label={t("workspace_settings.settings.roles.edit")}
                        onClick={() => {
                          setEditingId(role.id);
                          setEditName(role.name);
                          setEditPosition(role.position);
                        }}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        stretch="auto"
                        label={
                          role.is_active
                            ? t("workspace_settings.settings.roles.deactivate")
                            : t("workspace_settings.settings.roles.activate")
                        }
                        onClick={() => void handleToggleActive(role)}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        stretch="auto"
                        label={t("workspace_settings.settings.roles.delete")}
                        onClick={() => void handleDelete(role)}
                      />
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </SettingsContentWrapper>
  );
}

export default observer(WorkspaceRolesSettingsPage);
