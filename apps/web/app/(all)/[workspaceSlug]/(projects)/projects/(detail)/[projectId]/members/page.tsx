/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// components
import { ProjectMemberList } from "@/components/project/member-list";

const ProjectMembersPage = observer(function ProjectMembersPage() {
  const { workspaceSlug, projectId } = useParams();

  if (!workspaceSlug || !projectId) return null;

  return (
    <div className="flex h-full flex-col px-10 py-6">
      <ProjectMemberList workspaceSlug={workspaceSlug.toString()} projectId={projectId.toString()} />
    </div>
  );
});

export default ProjectMembersPage;
