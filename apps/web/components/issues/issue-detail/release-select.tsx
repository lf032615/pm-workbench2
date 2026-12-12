/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { ReleaseTagOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IRelease } from "@plane/types";
// services
import { ProjectReleaseService } from "@/services/project";
// types
import type { TIssueOperations } from "./root";

const ReleaseService = new ProjectReleaseService();

const NONE = "__none__";

type TIssueReleaseSelectProps = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  issueOperations: TIssueOperations;
  releaseId: string | null | undefined;
  disabled?: boolean;
};

/**
 * Work item level release picker. Releases are created on the project Releases page;
 * here a work item only chooses which one it rolls up into.
 */
export const IssueReleaseSelect = observer(function IssueReleaseSelect(props: TIssueReleaseSelectProps) {
  const { workspaceSlug, projectId, issueId, issueOperations, releaseId, disabled = false } = props;
  const { t } = useTranslation();

  const { data } = useSWR<IRelease[]>(
    workspaceSlug && projectId ? `PROJECT_RELEASES_${workspaceSlug}_${projectId}` : null,
    () => ReleaseService.getReleases(workspaceSlug, projectId),
    { revalidateOnFocus: true }
  );

  const options = useMemo(
    () => [
      { value: NONE, label: t("project_releases.fields.none") },
      ...(data ?? []).map((release) => ({ value: release.id, label: release.name })),
    ],
    [data, t]
  );

  const selected = options.find((option) => option.value === (releaseId ?? NONE)) ?? options[0];

  return (
    <Select<string>
      items={options}
      value={selected?.value ?? NONE}
      disabled={disabled}
      onValueChange={(value) => {
        if (!value) return;
        void issueOperations.update(workspaceSlug, projectId, issueId, {
          release_id: value === NONE ? null : value,
        });
      }}
    >
      <SelectTrigger
        size="md"
        variant="ghost"
        width="fit"
        disabled={disabled}
        placeholder={t("project_releases.fields.none")}
        icon={<ReleaseTagOutline />}
      />
      <SelectContent side="bottom" align="start">
        <SelectList>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} label={option.label} />
          ))}
        </SelectList>
      </SelectContent>
    </Select>
  );
});
