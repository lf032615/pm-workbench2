/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { observer } from "mobx-react";
// components
import { ResponsibleRolesManager } from "@/components/roles/roles-manager";

/**
 * 项目「成员」页：单人版成员就是责任角色（姓名 + 岗位，不绑账号），
 * 与工作区设置的「责任角色」共用同一张表。
 */
const ProjectMembersPage = observer(function ProjectMembersPage() {
  return (
    <div className="flex h-full flex-col gap-4 px-10 py-6">
      <div className="flex flex-col gap-1">
        <div className="text-body-md-semibold text-primary">成员</div>
        <div className="text-body-sm-regular text-tertiary">
          填写姓名和岗位即可添加，不绑定账号；工作项的责任人从这份列表里选。
        </div>
      </div>
      <ResponsibleRolesManager />
    </div>
  );
});

export default ProjectMembersPage;
