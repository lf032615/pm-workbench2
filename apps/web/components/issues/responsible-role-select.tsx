/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import useSWR from "swr";
// plane imports
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { AssigneeOutline } from "@makeplane/propel/icons";
import type { IResponsibleRole } from "@plane/types";
// services
import { RoleService, WORKSPACE_ROLES_SWR_KEY } from "@/services/role.service";

const roleService = new RoleService();

type Props = {
  workspaceSlug: string;
  projectId?: string;
  value: string | null | undefined;
  disabled?: boolean;
  onChange: (roleId: string | null) => void;
};

/**
 * 责任角色选择器：单人版用它顶替原来的「成员」选择。
 * 选项来自工作区角色表（名字 + 岗位），选中后写回工作项的 `responsible_role_id`。
 */
export const ResponsibleRoleSelect = observer(function ResponsibleRoleSelect({
  workspaceSlug,
  projectId,
  value,
  disabled,
  onChange,
}: Props) {
  const { data: roles } = useSWR<IResponsibleRole[]>([WORKSPACE_ROLES_SWR_KEY, workspaceSlug, projectId], () =>
    roleService.getRoles(workspaceSlug, projectId)
  );

  const activeRoles = (roles ?? []).filter((role) => role.is_active);
  const selected = (roles ?? []).find((role) => role.id === value);

  return (
    <Menu>
      <MenuTrigger
        disabled={disabled}
        render={
          <button
            type="button"
            disabled={disabled}
            className="flex w-full items-center gap-1.5 rounded-sm px-1 py-1 text-left text-body-sm-regular text-secondary hover:bg-layer-1 disabled:cursor-not-allowed"
          >
            <AssigneeOutline className="size-3.5 flex-shrink-0 text-tertiary" />
            {selected ? (
              <span className="truncate">
                {selected.name}
                {selected.position ? `（${selected.position}）` : ""}
              </span>
            ) : (
              <span className="truncate text-tertiary">责任角色</span>
            )}
          </button>
        }
      />
      <MenuContent side="bottom" align="start">
        <MenuItem label={value ? "不指定" : "✔ 不指定"} onClick={() => onChange(null)} />
        {activeRoles.length === 0 ? (
          <MenuItem label="还没有成员，去项目「成员」页添加" onClick={() => {}} />
        ) : (
          activeRoles.map((role) => (
            <MenuItem
              key={role.id}
              label={`${role.id === value ? "✔ " : ""}${role.name}${role.position ? `（${role.position}）` : ""}`}
              onClick={() => onChange(role.id)}
            />
          ))
        )}
      </MenuContent>
    </Menu>
  );
});
