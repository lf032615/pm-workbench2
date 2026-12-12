/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger } from "@makeplane/propel/components/select";
import { MilestoneOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IMilestone } from "@plane/types";
// services
import { ProjectMilestoneService } from "@/services/project";
// types
import type { TIssueOperations } from "./root";

const milestoneService = new ProjectMilestoneService();

const NONE = "__none__";

type TIssueMilestoneSelectProps = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  issueOperations: TIssueOperations;
  milestoneId: string | null | undefined;
  disabled?: boolean;
};

/**
 * Work item level milestone picker. Milestones are created on the project Milestones page;
 * here a work item only chooses which one it rolls up into.
 */
export const IssueMilestoneSelect = observer(function IssueMilestoneSelect(props: TIssueMilestoneSelectProps) {
  const { workspaceSlug, projectId, issueId, issueOperations, milestoneId, disabled = false } = props;
  const { t } = useTranslation();

  const { data } = useSWR<IMilestone[]>(
    workspaceSlug && projectId ? `PROJECT_MILESTONES_${workspaceSlug}_${projectId}` : null,
    () => milestoneService.getMilestones(workspaceSlug, projectId),
    { revalidateOnFocus: true }
  );

  const options = useMemo(
    () => [
      { value: NONE, label: t("project_milestones.fields.none") },
      ...(data ?? []).map((milestone) => ({ value: milestone.id, label: milestone.name })),
    ],
    [data, t]
  );

  const selected = options.find((option) => option.value === (milestoneId ?? NONE)) ?? options[0];

  return (
    <Select<string>
      items={options}
      value={selected?.value ?? NONE}
      disabled={disabled}
      onValueChange={(value) => {
        if (!value) return;
        void issueOperations.update(workspaceSlug, projectId, issueId, {
          milestone_id: value === NONE ? null : value,
        });
      }}
    >
      <SelectTrigger
        size="md"
        variant="ghost"
        width="fit"
        disabled={disabled}
        placeholder={t("project_milestones.fields.none")}
        icon={<MilestoneOutline />}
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
