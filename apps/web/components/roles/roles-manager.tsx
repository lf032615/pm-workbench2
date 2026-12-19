/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import useSWR from "swr";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { CheckboxField } from "@makeplane/propel/components/checkbox-field";
import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogHeading,
  DialogMain,
  DialogTitle,
} from "@makeplane/propel/components/dialog";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Input, InputGroup } from "@makeplane/propel/components/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { AddOutline, MoreHorizontalOutline, UserCircleOutline } from "@makeplane/propel/icons";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { EmptyStateCompact } from "@plane/blocks/empty-state";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { IResponsibleRole } from "@plane/types";
// components
import { FormRow } from "@/components/core/form-row";
import { ListItem } from "@/components/core/list";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
import { usePlatformOS } from "@/hooks/use-platform-os";
// services
import { RoleService, WORKSPACE_ROLES_SWR_KEY } from "@/services/role.service";

const roleService = new RoleService();

const errorText = (error: unknown, fallback: string) =>
  typeof error === "object" && error !== null && "error" in error
    ? String((error as { error?: unknown }).error)
    : fallback;

type TFormState = { name: string; position: string };

const EMPTY_FORM: TFormState = { name: "", position: "" };

type TRoleRowProps = {
  role: IResponsibleRole;
  isProjectScoped: boolean;
  onEdit: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
};

/** One member row, built on the shared `ListItem` so it matches template / wiki / page lists. */
const ResponsibleRoleRow = observer(function ResponsibleRoleRow(props: TRoleRowProps) {
  const { role, isProjectScoped, onEdit, onToggleActive, onDelete } = props;
  const { t } = useTranslation();
  const { isMobile } = usePlatformOS();
  const parentRef = useRef<HTMLDivElement>(null);

  return (
    <ListItem
      title={role.name}
      itemLink="#"
      disableLink
      isMobile={isMobile}
      parentRef={parentRef}
      leftElementClassName="gap-2"
      prependTitleElement={
        <span className="grid size-6 shrink-0 place-items-center">
          <UserCircleOutline className="size-4 text-tertiary" />
        </span>
      }
      appendTitleElement={
        <span className="flex min-w-0 items-center gap-2">
          {role.position ? (
            <span className="max-w-48 truncate text-caption-sm-regular text-tertiary">{role.position}</span>
          ) : null}
          {!role.is_active && (
            <span className="shrink-0 rounded-sm border border-subtle px-1.5 py-0.5 text-caption-sm-regular text-tertiary">
              {t("workspace_settings.settings.roles.inactive")}
            </span>
          )}
        </span>
      }
      actionableItems={
        <Menu>
          <MenuTrigger
            render={
              <IconButton
                variant="ghost"
                size="sm"
                aria-label={t("aria_labels.common.more_actions")}
                icon={<Icon icon={MoreHorizontalOutline} />}
              />
            }
          />
          <MenuContent side="bottom" align="end">
            <MenuItem label={t("workspace_settings.settings.roles.edit")} onClick={onEdit} />
            {!isProjectScoped && (
              <MenuItem
                label={
                  role.is_active
                    ? t("workspace_settings.settings.roles.deactivate")
                    : t("workspace_settings.settings.roles.activate")
                }
                onClick={onToggleActive}
              />
            )}
            <MenuItem
              variant="danger"
              label={isProjectScoped ? "移出项目" : t("workspace_settings.settings.roles.delete")}
              onClick={onDelete}
            />
          </MenuContent>
        </Menu>
      }
      actionItemContainerClassName="gap-3"
    />
  );
});

export type ResponsibleRolesManagerHandle = {
  openCreate: () => void;
};

type TResponsibleRolesManagerProps = {
  embedded?: boolean;
};

/**
 * 成员库 / 项目成员管理：成员只有姓名和岗位，不绑账号。
 * - 模板库「成员库」Tab（embedded）：维护工作区全量成员，对应 Plane 的列表页布局。
 * - 项目「成员」页：从成员库选择成员加入本项目，移出只解除本项目关联。
 */
export const ResponsibleRolesManager = observer(
  forwardRef<ResponsibleRolesManagerHandle, TResponsibleRolesManagerProps>(
    function ResponsibleRolesManager(props, ref) {
      const { embedded = false } = props;
      const { workspaceSlug, projectId } = useParams();
      const workspaceSlugString = workspaceSlug?.toString();
      const projectIdString = projectId?.toString();
      const { t } = useTranslation();
      const router = useAppRouter();
      const isProjectScoped = !!projectIdString;

      // states
      const [dialogOpen, setDialogOpen] = useState(false);
      const [editing, setEditing] = useState<IResponsibleRole | null>(null);
      const [form, setForm] = useState<TFormState>(EMPTY_FORM);
      const [isSaving, setIsSaving] = useState(false);
      const [deleting, setDeleting] = useState<IResponsibleRole | null>(null);
      const [isDeleting, setIsDeleting] = useState(false);
      const [pickerOpen, setPickerOpen] = useState(false);
      const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
      const [isAdding, setIsAdding] = useState(false);

      const {
        data: roles,
        isLoading,
        mutate,
      } = useSWR<IResponsibleRole[]>(
        workspaceSlugString ? [WORKSPACE_ROLES_SWR_KEY, workspaceSlugString, projectIdString] : null,
        () => roleService.getRoles(workspaceSlugString!, projectIdString)
      );
      const { data: libraryRoles, mutate: mutateLibrary } = useSWR<IResponsibleRole[]>(
        workspaceSlugString && isProjectScoped ? [WORKSPACE_ROLES_SWR_KEY, workspaceSlugString, "library"] : null,
        () => roleService.getRoles(workspaceSlugString!)
      );

      const rows = roles ?? [];
      const availableLibraryRoles = (libraryRoles ?? []).filter(
        (role) => role.is_active && !rows.some((row) => row.id === role.id)
      );

      const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_FORM);
        setDialogOpen(true);
      };

      useImperativeHandle(ref, () => ({ openCreate }));

      const goToMemberLibrary = () => {
        if (!workspaceSlugString) return;
        setPickerOpen(false);
        router.push(`/${workspaceSlugString}/templates/?tab=members`);
      };

      const openPicker = () => {
        setSelectedRoleIds([]);
        setPickerOpen(true);
      };

      const handleAddFromLibrary = async () => {
        if (!workspaceSlugString || !projectIdString || selectedRoleIds.length === 0) return;
        setIsAdding(true);
        try {
          await roleService.addRolesToProject(workspaceSlugString, projectIdString, selectedRoleIds);
          await mutate();
          await mutateLibrary();
          setToast({ type: "success", title: `已加入 ${selectedRoleIds.length} 位成员` });
          setPickerOpen(false);
          setSelectedRoleIds([]);
        } catch (error) {
          setToast({ type: "error", title: errorText(error, "添加失败") });
        } finally {
          setIsAdding(false);
        }
      };

      const openEdit = (role: IResponsibleRole) => {
        setEditing(role);
        setForm({ name: role.name, position: role.position ?? "" });
        setDialogOpen(true);
      };

      const handleSubmit = async () => {
        if (!workspaceSlugString || !form.name.trim()) return;
        setIsSaving(true);
        try {
          if (editing) {
            await roleService.updateRole(workspaceSlugString, editing.id, {
              name: form.name.trim(),
              position: form.position.trim(),
            });
          } else {
            await roleService.createRole(workspaceSlugString, {
              name: form.name.trim(),
              position: form.position.trim(),
              project_id: projectIdString,
            });
            setToast({ type: "success", title: "已添加成员" });
          }
          await mutate();
          setDialogOpen(false);
        } catch (error) {
          setToast({ type: "error", title: errorText(error, editing ? "保存失败" : "添加失败") });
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

      const handleDelete = async () => {
        if (!workspaceSlugString || !deleting) return;
        setIsDeleting(true);
        try {
          await roleService.deleteRole(workspaceSlugString, deleting.id, projectIdString);
          setDeleting(null);
          await mutate();
          if (isProjectScoped) await mutateLibrary();
          setToast({
            type: "success",
            title: isProjectScoped ? "已从项目移除成员，并解绑本项目工作项" : "已删除成员，相关工作项已解绑",
          });
        } catch (error) {
          setToast({ type: "error", title: errorText(error, "删除失败") });
        } finally {
          setIsDeleting(false);
        }
      };

      const content = isLoading ? (
        <div className="flex flex-col">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="flex min-h-[52px] items-center gap-3 border-b border-subtle py-4 last:border-b-0"
            >
              <span className="size-6 shrink-0 animate-pulse rounded-sm bg-layer-2" />
              <span className="h-4 w-40 animate-pulse rounded-sm bg-layer-2" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="grid h-full w-full place-items-center">
          {isProjectScoped ? (
            <EmptyStateCompact
              assetKey="members"
              title="项目还没有成员"
              description="从工作区成员库勾选人员加入当前项目。"
              actions={[
                { label: "从成员库选择", onClick: openPicker },
                { label: "管理成员库", variant: "secondary", onClick: goToMemberLibrary },
              ]}
            />
          ) : (
            <EmptyStateCompact
              assetKey="members"
              title="成员库还没有成员"
              description="添加成员（姓名 + 岗位），各项目可以从成员库选择他们加入。"
              actions={[{ label: t("workspace_settings.settings.roles.add"), onClick: openCreate }]}
            />
          )}
        </div>
      ) : (
        <div className="flex flex-col">
          {rows.map((role) => (
            <ResponsibleRoleRow
              key={role.id}
              role={role}
              isProjectScoped={isProjectScoped}
              onEdit={() => openEdit(role)}
              onToggleActive={() => void handleToggleActive(role)}
              onDelete={() => setDeleting(role)}
            />
          ))}
        </div>
      );

      const dialogs = (
        <>
          <Dialog
            open={pickerOpen}
            onOpenChange={(open) => {
              if (!open) setPickerOpen(false);
            }}
          >
            <DialogContent size="md">
              <DialogMain>
                <DialogHeader>
                  <DialogHeading>
                    <DialogTitle>从成员库选择成员</DialogTitle>
                  </DialogHeading>
                </DialogHeader>
                <DialogBody tabIndex={0}>
                  {availableLibraryRoles.length === 0 ? (
                    <div className="rounded-md border border-subtle px-4 py-6 text-center">
                      <p className="text-body-sm-regular text-secondary">成员库里没有可添加的成员</p>
                      <div className="mt-3 flex justify-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          stretch="auto"
                          label="去成员库添加"
                          onClick={goToMemberLibrary}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
                      {availableLibraryRoles.map((role) => (
                        <CheckboxField
                          key={role.id}
                          size="md"
                          label={role.position ? `${role.name}（${role.position}）` : role.name}
                          checked={selectedRoleIds.includes(role.id)}
                          onCheckedChange={(checked) =>
                            setSelectedRoleIds((current) =>
                              checked ? [...current, role.id] : current.filter((id) => id !== role.id)
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </DialogBody>
              </DialogMain>
              <DialogActions>
                <Button
                  variant="secondary"
                  size="md"
                  stretch="auto"
                  label={t("common.cancel")}
                  onClick={() => setPickerOpen(false)}
                />
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  label={selectedRoleIds.length ? `加入项目（${selectedRoleIds.length}）` : "加入项目"}
                  loading={isAdding}
                  disabled={selectedRoleIds.length === 0}
                  onClick={() => void handleAddFromLibrary()}
                />
              </DialogActions>
            </DialogContent>
          </Dialog>

          <Dialog
            open={dialogOpen}
            onOpenChange={(open) => {
              if (!open) setDialogOpen(false);
            }}
          >
            <DialogContent size="md">
              <DialogMain>
                <DialogHeader>
                  <DialogHeading>
                    <DialogTitle>
                      {editing
                        ? t("workspace_settings.settings.roles.edit")
                        : t("workspace_settings.settings.roles.add")}
                    </DialogTitle>
                  </DialogHeading>
                </DialogHeader>
                <DialogBody tabIndex={0}>
                  <div className="space-y-4">
                    <FormRow label={t("workspace_settings.settings.roles.name")}>
                      <InputGroup size="xl">
                        <Input
                          size="xl"
                          value={form.name}
                          onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                          placeholder="如：李工"
                          aria-label={t("workspace_settings.settings.roles.name")}
                        />
                      </InputGroup>
                    </FormRow>
                    <FormRow label={t("workspace_settings.settings.roles.position")}>
                      <InputGroup size="xl">
                        <Input
                          size="xl"
                          value={form.position}
                          onChange={(event) => setForm((prev) => ({ ...prev, position: event.target.value }))}
                          placeholder="如：硬件工程师"
                          aria-label={t("workspace_settings.settings.roles.position")}
                        />
                      </InputGroup>
                    </FormRow>
                  </div>
                </DialogBody>
              </DialogMain>
              <DialogActions>
                <Button
                  variant="secondary"
                  size="md"
                  stretch="auto"
                  label={t("common.cancel")}
                  onClick={() => setDialogOpen(false)}
                />
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  label={editing ? t("common.save_changes") : t("workspace_settings.settings.roles.add")}
                  loading={isSaving}
                  disabled={!form.name.trim()}
                  onClick={() => void handleSubmit()}
                />
              </DialogActions>
            </DialogContent>
          </Dialog>

          <ConfirmDialog
            isOpen={!!deleting}
            handleClose={() => setDeleting(null)}
            handleSubmit={() => handleDelete()}
            title={isProjectScoped ? `移出项目成员「${deleting?.name ?? ""}」` : `删除成员「${deleting?.name ?? ""}」`}
            content={
              isProjectScoped
                ? "仅从当前项目移除，并解绑本项目工作项；成员库里的记录与其他项目不受影响。"
                : "相关的工作项会解除与该成员的绑定，并从所有项目中移除。"
            }
            variant="danger"
            isSubmitting={isDeleting}
            primaryButtonText={
              isProjectScoped ? { default: "移出项目", loading: "移出中…" } : { default: "删除", loading: "删除中…" }
            }
          />
        </>
      );

      if (embedded) {
        return (
          <>
            <div className="flex h-full w-full flex-col">{content}</div>
            {dialogs}
          </>
        );
      }

      return (
        <>
          <div className="flex h-full w-full flex-col gap-4 px-10 py-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-h4-semibold text-primary">{t("workspace_settings.settings.roles.title")}</h1>
                <p className="mt-1 text-caption-md-regular text-tertiary">
                  从成员库选择成员加入项目；成员库统一维护所有成员的姓名与岗位。
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="secondary" size="md" stretch="auto" label="管理成员库" onClick={goToMemberLibrary} />
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  label="从成员库选择"
                  icon={<Icon icon={AddOutline} />}
                  onClick={openPicker}
                />
              </div>
            </div>
            {content}
          </div>
          {dialogs}
        </>
      );
    }
  )
);
