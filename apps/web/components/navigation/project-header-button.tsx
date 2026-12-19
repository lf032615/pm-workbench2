/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPartialProject } from "@plane/types";
// plane propel imports
import { Logo } from "@plane/blocks/emoji-icon-picker";
import { Tooltip } from "@makeplane/propel/components/tooltip";
// components
import { getProjectStatusDotClass, getProjectStatusLabel } from "@/components/project/project-status";

type TProjectHeaderButtonProps = {
  project: TPartialProject;
};

export function ProjectHeaderButton({ project }: TProjectHeaderButtonProps) {
  return (
    <Tooltip label={project.name} layout="stacked" side="bottom">
      <div className="relative flex w-full max-w-60 items-center pr-1 text-left select-none">
        <div className="flex size-7 flex-shrink-0 items-center justify-center rounded-md bg-layer-1">
          <Logo logo={project.logo_props} size={16} />
        </div>
        {/* No chevron here: the enclosing `Select.Trigger` (`select-ghost-*`) already draws one, and two on
            the same trigger read as a duplicate. */}
        <div className="relative flex min-w-0 flex-1 items-center gap-1.5 hover:rounded">
          <p className="truncate px-2 text-body-sm-medium text-primary">{project.name}</p>
          <span className="hidden shrink-0 items-center gap-1 text-caption-xs-regular text-tertiary sm:inline-flex">
            <span className={`size-1.5 rounded-full ${getProjectStatusDotClass(project.status)}`} />
            {getProjectStatusLabel(project.status)}
          </span>
        </div>
      </div>
    </Tooltip>
  );
}
