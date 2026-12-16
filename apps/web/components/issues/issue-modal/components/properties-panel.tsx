/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import type { Control } from "react-hook-form";
import { Controller } from "react-hook-form";
import {
  ChevronDownOutline,
  CyclesOutline,
  DueDateOutline,
  EstimateOutline,
  LabelsOutline,
  ModuleOutline,
  ParentOutline,
  PriorityOutline,
  StartDateOutline,
  StateOutline,
  TemplatesOutline,
  UserOutline,
} from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceTemplate, ISearchIssueResponse, TIssue } from "@plane/types";
import { DateSelect } from "@plane/blocks/property-select";
import { cn, getDate, renderFormattedPayloadDate } from "@plane/utils";
// components
import { SidebarPropertyListItem } from "@/components/common/layout/sidebar/property-list-item";
import { CycleSelect } from "@/components/dropdowns/cycle/cycle-select";
import { EstimateSelect } from "@/components/dropdowns/estimate/estimate-select";
import { LabelSelect } from "@/components/dropdowns/label/label-select";
import { MemberSelect } from "@/components/dropdowns/member/member-select";
import { ModuleSelect } from "@/components/dropdowns/module/module-select";
import { PrioritySelect } from "@/components/dropdowns/priority/priority-select";
import { StateSelect } from "@/components/dropdowns/state/state-select";
import { IssueIdentifier } from "@/components/issues/issue-detail/issue-identifier";
import { ParentIssuesListModal } from "@/components/issues/parent-issues-list-modal";
import { TemplatePicker } from "@/components/template/template-picker";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUserProfile } from "@/hooks/store/user";

export type TIssuePropertiesPanelProps = {
  control: Control<TIssue>;
  id: string | undefined;
  projectId: string | null;
  workspaceSlug: string;
  selectedParentIssue: ISearchIssueResponse | null;
  startDate: string | null;
  targetDate: string | null;
  parentId: string | null;
  isDraft: boolean;
  handleFormChange: () => void;
  setSelectedParentIssue: (issue: ISearchIssueResponse) => void;
  /** Copies a workspace work item template into the form. Only offered while creating. */
  onApplyTemplate?: (template: IWorkspaceTemplate) => void;
};

/**
 * The "Properties" card of the create / update work item dialog: one compact row per property,
 * label on the inline-start and the value control right after it, mirroring the work item detail
 * sidebar so both surfaces read the same.
 */
export const IssuePropertiesPanel = observer(function IssuePropertiesPanel(props: TIssuePropertiesPanelProps) {
  const {
    control,
    id,
    projectId,
    workspaceSlug,
    selectedParentIssue,
    startDate,
    targetDate,
    parentId,
    isDraft,
    handleFormChange,
    setSelectedParentIssue,
    onApplyTemplate,
  } = props;
  // states
  const [isExpanded, setIsExpanded] = useState(true);
  const [parentIssueListModalOpen, setParentIssueListModalOpen] = useState(false);
  // store hooks
  const { t } = useTranslation();
  const { areEstimateEnabledByProjectId } = useProjectEstimates();
  const { getProjectById } = useProject();
  const { getProjectDefaultStateId } = useProjectState();
  const { data: userProfile } = useUserProfile();
  const {
    issue: { getIssueById },
  } = useIssueDetail();
  // derived values
  const projectDetails = getProjectById(projectId);
  const issueDetails = id ? getIssueById(id) : undefined;
  // 自动计划的汇总行日期由子项汇总，编辑弹窗里也不能直接改
  const isDerivedSummary =
    (issueDetails?.sub_issues_count ?? 0) > 0 && (issueDetails?.plan_task_mode ?? "AUTO") !== "MANUAL";

  const minDate = getDate(startDate);
  const maxDate = getDate(targetDate);

  return (
    <div className="flex flex-col gap-4 self-start rounded-xl border border-subtle bg-layer-1 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-body-sm-medium text-primary">{t("common.properties")}</span>
        <button
          type="button"
          className="grid size-5 place-items-center rounded-sm text-tertiary hover:bg-layer-2-hover hover:text-primary"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-label={t("common.properties")}
          aria-expanded={isExpanded}
        >
          <ChevronDownOutline className={cn("size-3.5 transition-transform", !isExpanded && "-rotate-90")} />
        </button>
      </div>
      {isExpanded && (
        <div className="flex flex-col gap-2">
          {!id && onApplyTemplate && workspaceSlug && (
            <SidebarPropertyListItem labelWidthClassName="w-32" icon={TemplatesOutline} label={t("common.templates")}>
              <TemplatePicker
                workspaceSlug={workspaceSlug}
                templateType="work_item"
                onSelect={onApplyTemplate}
                placeholder={t("templates.dropdown.tooltip.work_item")}
              />
            </SidebarPropertyListItem>
          )}

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={StateOutline} label={t("common.state")}>
            <Controller
              control={control}
              name="state_id"
              render={({ field: { value, onChange } }) => (
                <StateSelect
                  testId="create-work-item-state-select"
                  // an empty state shows the project's default state, as the legacy dropdown did
                  value={value || getProjectDefaultStateId(projectId)}
                  onChange={(stateId) => {
                    onChange(stateId);
                    handleFormChange();
                  }}
                  projectId={projectId ?? undefined}
                  variant="select-ghost-md"
                  className="h-8"
                />
              )}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={PriorityOutline} label={t("common.priority")}>
            <Controller
              control={control}
              name="priority"
              render={({ field: { value, onChange } }) => (
                <PrioritySelect
                  testId="create-work-item-priority-select"
                  value={value}
                  onChange={(priority) => {
                    onChange(priority);
                    handleFormChange();
                  }}
                  variant="select-ghost-md"
                  className="h-8"
                />
              )}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={UserOutline} label={t("common.assignees")}>
            <Controller
              control={control}
              name="assignee_ids"
              render={({ field: { value, onChange } }) => (
                <MemberSelect
                  testId="create-work-item-assignee-select"
                  projectId={projectId ?? undefined}
                  value={value}
                  onChange={(assigneeIds) => {
                    onChange(assigneeIds);
                    handleFormChange();
                  }}
                  placeholder={t("common.assign")}
                  multiple
                  variant="select-ghost-md"
                  className="h-8"
                />
              )}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={StartDateOutline} label={t("start_date")}>
            <Controller
              control={control}
              name="start_date"
              render={({ field: { value, onChange } }) => (
                <DateSelect
                  value={getDate(value) ?? null}
                  onChange={(date) => {
                    onChange(date ? renderFormattedPayloadDate(date) : null);
                    handleFormChange();
                  }}
                  maxDate={maxDate ?? undefined}
                  disabled={isDerivedSummary}
                  placeholder={t("common.add_start_date")}
                  weekStartsOn={userProfile?.start_of_the_week}
                  clearable
                  variant="select-ghost-md"
                  className="h-8"
                  testId="create-work-item-start-date-select"
                />
              )}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={DueDateOutline} label={t("due_date")}>
            <Controller
              control={control}
              name="target_date"
              render={({ field: { value, onChange } }) => (
                <DateSelect
                  value={getDate(value) ?? null}
                  onChange={(date) => {
                    onChange(date ? renderFormattedPayloadDate(date) : null);
                    handleFormChange();
                  }}
                  minDate={minDate ?? undefined}
                  disabled={isDerivedSummary}
                  placeholder={t("common.add_due_date")}
                  weekStartsOn={userProfile?.start_of_the_week}
                  clearable
                  variant="select-ghost-md"
                  className="h-8"
                  testId="create-work-item-due-date-select"
                />
              )}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={LabelsOutline} label={t("common.labels")}>
            <Controller
              control={control}
              name="label_ids"
              render={({ field: { value, onChange } }) => (
                <LabelSelect
                  testId="create-work-item-label-select"
                  projectId={projectId ?? undefined}
                  value={value ?? []}
                  onChange={(labelIds) => {
                    onChange(labelIds);
                    handleFormChange();
                  }}
                  variant="select-ghost-md"
                  className="h-8"
                  placeholder={t("common.add_label")}
                />
              )}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem labelWidthClassName="w-32" icon={ParentOutline} label={t("common.parent")}>
            <Controller
              control={control}
              name="parent_id"
              render={({ field: { onChange } }) => (
                <button
                  type="button"
                  onClick={() => setParentIssueListModalOpen(true)}
                  className="flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-start text-body-xs-regular text-secondary transition-colors hover:bg-layer-transparent-hover hover:text-primary"
                >
                  {parentId && selectedParentIssue?.project_id ? (
                    <IssueIdentifier
                      projectId={selectedParentIssue.project_id}
                      issueTypeId={selectedParentIssue.type_id}
                      projectIdentifier={selectedParentIssue.project__identifier}
                      issueSequenceId={selectedParentIssue.sequence_id}
                      size="xs"
                    />
                  ) : (
                    <span className="truncate">{t("add_parent")}</span>
                  )}
                  {parentId && <ChevronDownOutline className="size-3.5 shrink-0 text-tertiary" />}
                  <ParentIssuesListModal
                    isOpen={parentIssueListModalOpen}
                    handleClose={() => setParentIssueListModalOpen(false)}
                    onChange={(issue) => {
                      onChange(issue.id);
                      handleFormChange();
                      setSelectedParentIssue(issue);
                    }}
                    projectId={projectId ?? undefined}
                    issueId={isDraft ? undefined : id}
                  />
                </button>
              )}
            />
          </SidebarPropertyListItem>

          {projectDetails?.cycle_view && projectId && (
            <SidebarPropertyListItem labelWidthClassName="w-32" icon={CyclesOutline} label={t("common.cycle")}>
              <Controller
                control={control}
                name="cycle_id"
                render={({ field: { value, onChange } }) => (
                  <CycleSelect
                    projectId={projectId}
                    onChange={(cycleId) => {
                      onChange(cycleId);
                      handleFormChange();
                    }}
                    placeholder={t("common.add_to_cycle")}
                    value={value ?? null}
                    variant="select-ghost-md"
                    className="h-8"
                    clearable
                  />
                )}
              />
            </SidebarPropertyListItem>
          )}

          {projectDetails?.module_view && workspaceSlug && projectId && (
            <SidebarPropertyListItem labelWidthClassName="w-32" icon={ModuleOutline} label={t("common.modules")}>
              <Controller
                control={control}
                name="module_ids"
                render={({ field: { value, onChange } }) => (
                  <ModuleSelect
                    multiple
                    projectId={projectId}
                    value={value ?? []}
                    onChange={(moduleIds) => {
                      onChange(moduleIds);
                      handleFormChange();
                    }}
                    placeholder={t("common.add_to_modules")}
                    variant="select-ghost-md"
                    className="h-8"
                  />
                )}
              />
            </SidebarPropertyListItem>
          )}

          {projectId && areEstimateEnabledByProjectId(projectId) && (
            <SidebarPropertyListItem labelWidthClassName="w-32" icon={EstimateOutline} label={t("common.estimate")}>
              <Controller
                control={control}
                name="estimate_point"
                render={({ field: { value, onChange } }) => (
                  <EstimateSelect
                    value={value || undefined}
                    onChange={(estimatePoint) => {
                      onChange(estimatePoint);
                      handleFormChange();
                    }}
                    projectId={projectId}
                    variant="select-ghost-md"
                    className="h-8"
                    placeholder={t("common.none")}
                  />
                )}
              />
            </SidebarPropertyListItem>
          )}
        </div>
      )}
    </div>
  );
});
