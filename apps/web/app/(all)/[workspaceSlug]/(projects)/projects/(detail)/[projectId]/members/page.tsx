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
 * 与工作区的责任角色共用同一张表。
 */
const ProjectMembersPage = observer(function ProjectMembersPage() {
  return <ResponsibleRolesManager />;
});

export default ProjectMembersPage;
