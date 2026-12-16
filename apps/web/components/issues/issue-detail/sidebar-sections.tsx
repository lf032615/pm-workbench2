/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { observer } from "mobx-react";
// plane imports
import {
  CalendarOutline,
  ClockOutline,
  CompletedAtOutline,
  CreatedAtOutline,
  CyclesOutline,
  EstimateOutline,
  FlagOutline,
  HierarchyOutline,
  LabelsOutline,
  LinkOutline,
  MilestoneOutline,
  ModuleOutline,
  ParentOutline,
  ReleaseTagOutline,
  StartDateOutline,
  UpdatedAtOutline,
  UserOutline,
} from "@makeplane/propel/icons";
import { Select } from "@plane/blocks/select";
import type { SelectVariant } from "@plane/blocks/select";
import { Switch } from "@makeplane/propel/components/switch";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import { calculateTimeAgo, cn, renderFormattedDate } from "@plane/utils";
import type { IPlanMetrics, IProjectCalendar, TIssue, TPlanConstraint, TPlanTaskMode } from "@plane/types";
// components
import { SidebarPropertyListItem } from "@/components/common/layout/sidebar/property-list-item";
import { EstimateSelect } from "@/components/dropdowns/estimate/estimate-select";
import { IssueParentSelectRoot } from "@/components/issues/parent-select-root";
// hooks
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useMember } from "@/hooks/store/use-member";
import { useProject } from "@/hooks/store/use-project";
import { useProjectCalendar } from "@/hooks/store/use-project-calendar";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
// services
import { ProjectPlanService } from "@/services/project/project-plan.service";
// local imports
import { IssueCycleSelect } from "./cycle-select";
import { IssueLabel } from "./label";
import { IssueMilestoneSelect } from "./milestone-select";
import { IssueModuleSelect } from "./module-select";
import { IssueReleaseSelect } from "./release-select";
import type { TIssueOperations } from "./root";
import { IssueDetailSidebarGroup } from "./sidebar-group";

type Props = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  issueOperations: TIssueOperations;
  disabled: boolean;
  /** Show "Updated <time ago>" beside the Properties title (detail page). */
  showUpdatedMeta?: boolean;
};

const AUDIT_DATE_FORMAT = "MMM d, yyyy h:mma";

const formatAuditDate = (date: string | null | undefined) =>
  date ? renderFormattedDate(new Date(date), AUDIT_DATE_FORMAT) : undefined;

/** Sentinel option row: clearing the pick makes the work item follow the project default calendar. */
const PROJECT_DEFAULT_CALENDAR_ID = "__project_default_calendar__";

type TCalendarOption = { id: string; name: string };

type TIssueCalendarSelectProps = {
  workspaceSlug: string;
  projectId: string;
  issueId: string;
  issueOperations: TIssueOperations;
  calendarId: string | null | undefined;
  disabled?: boolean;
  variant: SelectVariant;
  className?: string;
};

/**
 * Work item level working calendar picker. Only work items may change their own calendar here;
 * the calendar's definition (working days, exceptions) is owned by the project Calendar page.
 */
const IssueCalendarSelect = observer(function IssueCalendarSelect(props: TIssueCalendarSelectProps) {
  const {
    workspaceSlug,
    projectId,
    issueId,
    issueOperations,
    calendarId,
    disabled = false,
    variant,
    className,
  } = props;
  // store hooks
  const { t } = useTranslation();
  const { getCalendarsByProjectId, fetchedMap, fetchCalendars } = useProjectCalendar();

  useEffect(() => {
    if (!projectId || fetchedMap[projectId]) return;
    void fetchCalendars(workspaceSlug, projectId);
  }, [workspaceSlug, projectId, fetchedMap, fetchCalendars]);

  const calendars = getCalendarsByProjectId(projectId);
  const defaultCalendar: IProjectCalendar | undefined = calendars.find((item) => item.is_default) ?? calendars[0];

  const options: TCalendarOption[] = useMemo(
    () => [
      {
        id: PROJECT_DEFAULT_CALENDAR_ID,
        name: defaultCalendar
          ? t("project_calendars.project_default_named", { name: defaultCalendar.name })
          : t("project_calendars.project_default"),
      },
      ...calendars.map((calendar) => ({ id: calendar.id, name: calendar.name })),
    ],
    [calendars, defaultCalendar, t]
  );

  const getValues = useCallback(() => options, [options]);

  const selected =
    options.find((option) => option.id === (calendarId ?? PROJECT_DEFAULT_CALENDAR_ID)) ?? options[0] ?? null;

  return (
    <Select<TCalendarOption>
      getValues={getValues}
      value={selected}
      onChange={(nextId) => {
        void issueOperations.update(workspaceSlug, projectId, issueId, {
          calendar_id: nextId === PROJECT_DEFAULT_CALENDAR_ID ? null : nextId,
        });
      }}
      disabled={disabled}
      getOptionValue={(option) => option.id}
      getOptionLabel={(option) => option.name}
      getOptionIcon={() => <CalendarOutline className="size-4 shrink-0 text-primary" />}
      placeholder={t("project_calendars.project_default")}
      emptyMessage={t("project_calendars.no_calendars_title")}
      pinSelected={false}
    >
      <Select.Trigger<TCalendarOption>
        variant={variant}
        disabled={disabled}
        className={className}
        prependIcon={<CalendarOutline />}
        label={(selectedOptions) => selectedOptions[0]?.name ?? t("project_calendars.project_default")}
      >
        {(selectedOptions) => (
          <span className="min-w-0 grow truncate text-left">
            {selectedOptions[0]?.name ?? t("project_calendars.project_default")}
          </span>
        )}
      </Select.Trigger>
    </Select>
  );
});

/** 浮动时间不适用时，用原因码换一句可读的说明。 */
const SLACK_REASON_KEYS: Record<NonNullable<IPlanMetrics["reason"]>, string> = {
  not_scheduled: "plan_metrics.not_scheduled",
  summary: "plan_metrics.summary",
  manual: "plan_metrics.manual",
  no_dates: "plan_metrics.no_dates",
};

const planService = new ProjectPlanService();

type TIssueMilestoneRowProps = {
  workspaceSlug: string;
  projectId: string;
  issue: TIssue;
  disabled?: boolean;
};

/**
 * MS Project 的里程碑开关：零工期、开始日即完成日，甘特画菱形。
 * 与"交付里程碑"（milestone_id 分组）是两件事，这里只改任务类型。
 */
const IssueMilestoneRow = observer(function IssueMilestoneRow(props: TIssueMilestoneRowProps) {
  const { workspaceSlug, projectId, issue, disabled = false } = props;
  const { t } = useTranslation();
  const { getMilestone, setMilestone } = useProjectPlan();
  const [busy, setBusy] = useState(false);

  const isMilestone = issue.sequence_id ? getMilestone(projectId, issue.sequence_id) : false;

  const handleChange = async (checked: boolean) => {
    if (!workspaceSlug || !projectId || busy) return;
    setBusy(true);
    try {
      await setMilestone(workspaceSlug, projectId, issue.id, checked);
      setToast({
        type: "success",
        title: checked ? "已标记为里程碑" : "已改回普通任务",
        message: checked ? "零工期，开始日即完成日" : "工期回到按日期计算",
      });
    } catch (error) {
      setToast({
        type: "error",
        title: "里程碑未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidebarPropertyListItem icon={FlagOutline} label={t("plan_metrics.milestone_label")}>
      <div className="flex min-w-0 items-center gap-2">
        <Switch
          size="sm"
          checked={isMilestone}
          disabled={disabled || busy}
          onCheckedChange={(checked) => void handleChange(!!checked)}
        />
        <span className="truncate text-body-xs-regular text-tertiary">
          {isMilestone ? t("plan_metrics.milestone_on") : t("plan_metrics.milestone_off")}
        </span>
      </div>
    </SidebarPropertyListItem>
  );
});

type TPlanMetricsRowsProps = {
  workspaceSlug: string;
  projectId: string;
  issue: TIssue;
};

/**
 * Read-only derived scheduling values: the outline WBS number and the total slack (float).
 * Both are computed by the backend from the whole project plan, so they follow every change to
 * dates, dependencies, parent links or the task mode — hence the dependency list below.
 */
const IssuePlanMetricsRows = observer(function IssuePlanMetricsRows(props: TPlanMetricsRowsProps) {
  const { workspaceSlug, projectId, issue } = props;
  const { t } = useTranslation();
  const [metrics, setMetrics] = useState<IPlanMetrics | null>(null);

  const { id: issueId, parent_id, start_date, target_date, calendar_id, updated_at } = issue;

  useEffect(() => {
    if (!workspaceSlug || !projectId || !issueId) return;
    let cancelled = false;
    void planService
      .getMetrics(workspaceSlug, projectId, issueId)
      .then((data) => {
        if (!cancelled) setMetrics(data);
      })
      .catch(() => {
        if (!cancelled) setMetrics(null);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectId, issueId, parent_id, start_date, target_date, calendar_id, updated_at]);

  const slackDays = metrics?.total_slack_days ?? null;
  const slackText =
    slackDays !== null
      ? t("plan_metrics.days", { days: slackDays })
      : metrics?.reason
        ? t(SLACK_REASON_KEYS[metrics.reason])
        : t("common.none");

  return (
    <>
      <SidebarPropertyListItem icon={HierarchyOutline} label={t("plan_metrics.wbs_label")}>
        <span className="truncate text-body-xs-regular text-secondary" title={t("plan_metrics.wbs_hint")}>
          {metrics?.wbs ?? t("common.none")}
        </span>
      </SidebarPropertyListItem>

      <SidebarPropertyListItem icon={ClockOutline} label={t("plan_metrics.total_slack_label")}>
        <div className="flex min-w-0 items-center gap-1.5" title={t("plan_metrics.slack_hint")}>
          <span
            className={cn("truncate text-body-xs-regular", {
              "text-secondary": slackDays === null || slackDays > 0,
              "text-danger-primary": slackDays === 0,
            })}
          >
            {slackText}
          </span>
          {metrics?.critical && (
            <span className="shrink-0 rounded bg-danger-subtle px-1.5 py-0.5 text-caption-sm-medium text-danger-primary">
              {t("plan_metrics.critical_badge")}
            </span>
          )}
        </div>
      </SidebarPropertyListItem>
    </>
  );
});

type TIssuePlanSettingsRowsProps = {
  workspaceSlug: string;
  projectId: string;
  issue: TIssue;
  issueOperations: TIssueOperations;
  disabled?: boolean;
};

type TPlanOption = { id: string; name: string };

const PLAN_MODE_OPTIONS: TPlanOption[] = [
  { id: "AUTO", name: "自动计划" },
  { id: "MANUAL", name: "手动计划" },
];

const PLAN_CONSTRAINT_OPTIONS: TPlanOption[] = [
  { id: "ASAP", name: "尽快开始" },
  { id: "SNET", name: "锁定开始日" },
];

/**
 * MS Project-style scheduling properties on the work item detail panel:
 * task mode, start constraint, working-day duration and predecessor expression.
 */
const IssuePlanSettingsRows = observer(function IssuePlanSettingsRows(props: TIssuePlanSettingsRowsProps) {
  const { workspaceSlug, projectId, issue, issueOperations, disabled = false } = props;
  const { t } = useTranslation();
  const issueId = issue.id;
  const [taskMode, setTaskMode] = useState<TPlanTaskMode>(issue.plan_task_mode ?? "AUTO");
  const [constraint, setConstraint] = useState<TPlanConstraint>(issue.plan_constraint ?? "ASAP");
  const [duration, setDuration] = useState<number | null>(null);
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  const [predecessors, setPredecessors] = useState("");
  const [predecessorDraft, setPredecessorDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const predecessorGuard = useRef(false);

  const isDerivedSummary = (issue.sub_issues_count ?? 0) > 0 && taskMode === "AUTO";

  useEffect(() => {
    if (!issueId) return;
    let cancelled = false;
    void Promise.all([
      planService.getTaskMode(workspaceSlug, projectId, issueId).catch(() => null),
      planService.getConstraint(workspaceSlug, projectId, issueId).catch(() => null),
      planService.getDuration(workspaceSlug, projectId, issueId).catch(() => null),
      planService.getPredecessors(workspaceSlug, projectId, issueId).catch(() => null),
    ]).then(([mode, constraintResult, durationResult, predecessorResult]) => {
      if (cancelled) return;
      if (mode?.task_mode) setTaskMode(mode.task_mode);
      if (constraintResult?.constraint) setConstraint(constraintResult.constraint);
      setDuration(durationResult?.duration_days ?? null);
      setDurationDraft(null);
      setPredecessors(predecessorResult?.expression ?? "");
      setPredecessorDraft(predecessorResult?.expression ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceSlug, projectId, issueId, issue.start_date, issue.target_date, issue.updated_at]);

  const handleModeChange = async (next: TPlanTaskMode) => {
    if (!next || next === taskMode || busy) return;
    setBusy("mode");
    try {
      const result = await planService.updateTaskMode(workspaceSlug, projectId, issueId, next);
      setTaskMode(result?.task_mode ?? next);
      await issueOperations.fetch(workspaceSlug, projectId, issueId);
    } catch (error) {
      setToast({
        type: "error",
        title: "计划模式未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleConstraintChange = async (next: TPlanConstraint) => {
    if (!next || next === constraint || busy || isDerivedSummary) return;
    setBusy("constraint");
    try {
      const result = await planService.updateConstraint(workspaceSlug, projectId, issueId, next);
      setConstraint(result?.constraint ?? next);
      await issueOperations.fetch(workspaceSlug, projectId, issueId);
      setToast({
        type: "success",
        title: next === "SNET" ? "已锁定开始日" : "已解除开始日锁定",
        message: next === "SNET" ? "依赖只能把它往后推，不会被拉早" : undefined,
      });
    } catch (error) {
      setToast({
        type: "error",
        title: "开始约束未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  const commitDuration = async () => {
    const raw = durationDraft;
    setDurationDraft(null);
    if (raw === null || busy) return;
    const days = Number.parseInt(raw, 10);
    if (!Number.isFinite(days) || days < 1) {
      setToast({ type: "warning", title: "工期要是正整数天", message: "例如 3 表示 3 个工作日" });
      return;
    }
    if (days === duration) return;
    setBusy("duration");
    try {
      const result = await planService.updateDuration(workspaceSlug, projectId, issueId, days);
      setDuration(result?.duration_days ?? days);
      await issueOperations.fetch(workspaceSlug, projectId, issueId);
      setToast({ type: "success", title: `工期已改为 ${days} 个工作日` });
    } catch (error) {
      setToast({
        type: "error",
        title: "工期未保存",
        message: (error as { error?: string })?.error ?? undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  const commitPredecessors = async () => {
    if (predecessorGuard.current || busy) return;
    const next = predecessorDraft.trim();
    if (next === predecessors) return;
    predecessorGuard.current = true;
    setBusy("predecessors");
    try {
      const result = await planService.updatePredecessors(workspaceSlug, projectId, issueId, next);
      const expression = result?.expression ?? next;
      setPredecessors(expression);
      setPredecessorDraft(expression);
      await issueOperations.fetch(workspaceSlug, projectId, issueId);
      setToast({
        type: "success",
        title: expression ? "前置任务已更新" : "已清空前置任务",
      });
    } catch (error) {
      setPredecessorDraft(predecessors);
      setToast({
        type: "error",
        title: "前置任务未保存",
        message: (error as { error?: string })?.error ?? "示例：3FS+2D,5SS",
      });
    } finally {
      predecessorGuard.current = false;
      setBusy(null);
    }
  };

  const getModeValues = useCallback(() => PLAN_MODE_OPTIONS, []);
  const getConstraintValues = useCallback(() => PLAN_CONSTRAINT_OPTIONS, []);
  const modeValue = PLAN_MODE_OPTIONS.find((option) => option.id === taskMode) ?? null;
  const constraintValue = PLAN_CONSTRAINT_OPTIONS.find((option) => option.id === constraint) ?? null;
  const durationEditable = !disabled && !isDerivedSummary && !!issue.start_date && busy !== "duration";

  return (
    <>
      <SidebarPropertyListItem icon={CalendarOutline} label={t("gantt_column.task_mode")}>
        <Select<TPlanOption>
          getValues={getModeValues}
          value={modeValue}
          onChange={(nextId) => void handleModeChange((nextId || "AUTO") as TPlanTaskMode)}
          disabled={disabled || busy === "mode"}
          getOptionValue={(option) => option.id}
          getOptionLabel={(option) => option.name}
          placeholder="自动计划"
          emptyMessage=""
          pinSelected={false}
        >
          <Select.Trigger<TPlanOption>
            variant="select-ghost-md"
            disabled={disabled || busy === "mode"}
            className="h-8"
            prependIcon={<CalendarOutline />}
            label={(selectedOptions) => selectedOptions[0]?.name ?? "自动计划"}
          >
            {(selectedOptions) => (
              <span className="min-w-0 grow truncate text-left">{selectedOptions[0]?.name ?? "自动计划"}</span>
            )}
          </Select.Trigger>
        </Select>
      </SidebarPropertyListItem>

      <SidebarPropertyListItem icon={StartDateOutline} label={t("gantt_column.constraint")}>
        <Select<TPlanOption>
          getValues={getConstraintValues}
          value={constraintValue}
          onChange={(nextId) => void handleConstraintChange((nextId || "ASAP") as TPlanConstraint)}
          disabled={disabled || isDerivedSummary || busy === "constraint"}
          getOptionValue={(option) => option.id}
          getOptionLabel={(option) => option.name}
          placeholder="尽快开始"
          emptyMessage=""
          pinSelected={false}
        >
          <Select.Trigger<TPlanOption>
            variant="select-ghost-md"
            disabled={disabled || isDerivedSummary || busy === "constraint"}
            className="h-8"
            prependIcon={<StartDateOutline />}
            label={(selectedOptions) => selectedOptions[0]?.name ?? "尽快开始"}
          >
            {(selectedOptions) => (
              <span className="min-w-0 grow truncate text-left">{selectedOptions[0]?.name ?? "尽快开始"}</span>
            )}
          </Select.Trigger>
        </Select>
      </SidebarPropertyListItem>

      <SidebarPropertyListItem icon={ClockOutline} label={t("gantt_column.duration")}>
        {durationEditable ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <input
              value={durationDraft ?? (duration !== null ? String(duration) : "")}
              onFocus={() => setDurationDraft(duration !== null ? String(duration) : "")}
              onChange={(event) => setDurationDraft(event.target.value.replace(/[^\d]/g, ""))}
              onBlur={() => void commitDuration()}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void commitDuration();
                }
                if (event.key === "Escape") setDurationDraft(null);
              }}
              inputMode="numeric"
              placeholder="—"
              aria-label="工期（工作日）"
              className="h-8 w-20 rounded-md border border-subtle bg-surface-1 px-2 text-body-xs-regular text-primary outline-none focus:border-accent-strong"
            />
            <span className="text-body-xs-regular text-tertiary">天</span>
          </div>
        ) : (
          <span className="truncate text-body-xs-regular text-secondary">
            {duration !== null ? `${duration} 天` : "—"}
          </span>
        )}
      </SidebarPropertyListItem>

      <SidebarPropertyListItem icon={LinkOutline} label={t("gantt_column.predecessors")}>
        <input
          value={predecessorDraft}
          onChange={(event) => setPredecessorDraft(event.target.value)}
          onBlur={() => void commitPredecessors()}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void commitPredecessors();
            }
            if (event.key === "Escape") setPredecessorDraft(predecessors);
          }}
          disabled={disabled || busy === "predecessors"}
          placeholder="如 3FS+2D"
          aria-label={t("gantt_column.predecessors")}
          className="h-8 w-full min-w-0 rounded-md border border-subtle bg-surface-1 px-2 text-body-xs-regular text-primary outline-none placeholder:text-placeholder focus:border-accent-strong disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-tertiary"
        />
      </SidebarPropertyListItem>
    </>
  );
});

/**
 * Work item properties shared by the detail page sidebar and the peek overview: grouped into
 * collapsible "Details" and "Project structure" sections, followed by created/updated metadata.
 */
export const IssueDetailSidebarSections = observer(function IssueDetailSidebarSections(props: Props) {
  const { workspaceSlug, projectId, issueId, issueOperations, disabled, showUpdatedMeta = false } = props;
  // hooks
  const { t } = useTranslation();
  const { getProjectById } = useProject();
  const { areEstimateEnabledByProjectId } = useProjectEstimates();
  const {
    issue: { getIssueById },
  } = useIssueDetail();
  const { getUserDetails } = useMember();
  // derived values
  const issue = getIssueById(issueId);
  if (!issue) return null;

  const projectDetails = getProjectById(issue.project_id);
  const createdByDetails = getUserDetails(issue.created_by);
  const createdByName = createdByDetails?.display_name?.includes("-intake") ? "Plane" : createdByDetails?.display_name;
  // milestones/releases always exist for a project, so the group no longer depends on cycle/module views
  const hasProjectStructureProperties = !!projectDetails;

  const auditRows = [
    createdByName ? { key: "created_by", icon: UserOutline, text: `${t("common.created_by")} ${createdByName}` } : null,
    formatAuditDate(issue.created_at)
      ? {
          key: "created_on",
          icon: CreatedAtOutline,
          text: `${t("common.created_on")} ${formatAuditDate(issue.created_at)}`,
        }
      : null,
    formatAuditDate(issue.updated_at)
      ? {
          key: "updated_on",
          icon: UpdatedAtOutline,
          text: `${t("common.updated_on")} ${formatAuditDate(issue.updated_at)}`,
        }
      : null,
    formatAuditDate(issue.completed_at)
      ? {
          key: "completed_on",
          icon: CompletedAtOutline,
          text: `${t("common.completed_on")} ${formatAuditDate(issue.completed_at)}`,
        }
      : null,
  ].filter((row) => row !== null);

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="flex w-full items-center justify-between gap-2">
        <h5 className="text-body-sm-semibold text-primary">{t("common.properties")}</h5>
        {showUpdatedMeta && issue.updated_at && (
          <span className="truncate text-caption-sm-regular text-tertiary">
            {t("issue.updated_time_ago", { time: calculateTimeAgo(issue.updated_at) })}
          </span>
        )}
      </div>

      <div className={cn("flex flex-col gap-5", { "opacity-60": disabled })}>
        <IssueDetailSidebarGroup label={t("common.details")}>
          <SidebarPropertyListItem icon={ParentOutline} label={t("common.parent")}>
            <IssueParentSelectRoot
              className="w-full grow"
              workspaceSlug={workspaceSlug}
              projectId={projectId}
              issueId={issueId}
              issueOperations={issueOperations}
              disabled={disabled}
            />
          </SidebarPropertyListItem>

          <SidebarPropertyListItem icon={LabelsOutline} label={t("common.labels")}>
            <IssueLabel workspaceSlug={workspaceSlug} projectId={projectId} issueId={issueId} disabled={disabled} />
          </SidebarPropertyListItem>

          {projectDetails?.calendar_view !== false && (
            <SidebarPropertyListItem icon={CalendarOutline} label={t("project_calendars.property_label")}>
              <IssueCalendarSelect
                workspaceSlug={workspaceSlug}
                projectId={projectId}
                issueId={issueId}
                issueOperations={issueOperations}
                calendarId={issue.calendar_id}
                disabled={disabled}
                variant="select-ghost-md"
                className="h-8"
              />
            </SidebarPropertyListItem>
          )}

          <IssueMilestoneRow workspaceSlug={workspaceSlug} projectId={projectId} issue={issue} disabled={disabled} />

          <IssuePlanMetricsRows workspaceSlug={workspaceSlug} projectId={projectId} issue={issue} />

          <IssuePlanSettingsRows
            workspaceSlug={workspaceSlug}
            projectId={projectId}
            issue={issue}
            issueOperations={issueOperations}
            disabled={disabled}
          />

          {projectId && areEstimateEnabledByProjectId(projectId) && (
            <SidebarPropertyListItem icon={EstimateOutline} label={t("common.estimate")}>
              <EstimateSelect
                value={issue.estimate_point ?? undefined}
                onChange={(val: string | null) =>
                  issueOperations.update(workspaceSlug, projectId, issueId, { estimate_point: val })
                }
                projectId={projectId}
                disabled={disabled}
                variant="select-ghost-md"
                className="h-8"
                placeholder={t("common.none")}
                tooltip
              />
            </SidebarPropertyListItem>
          )}
        </IssueDetailSidebarGroup>

        {hasProjectStructureProperties && (
          <>
            <div className="w-full border-t border-subtle" />

            <IssueDetailSidebarGroup label={t("common.project_structure")}>
              {projectDetails?.cycle_view && (
                <SidebarPropertyListItem icon={CyclesOutline} label={t("common.cycle")}>
                  <IssueCycleSelect
                    className="h-8 w-full grow"
                    workspaceSlug={workspaceSlug}
                    projectId={projectId}
                    issueId={issueId}
                    issueOperations={issueOperations}
                    disabled={disabled}
                  />
                </SidebarPropertyListItem>
              )}

              {projectDetails?.module_view && (
                <SidebarPropertyListItem icon={ModuleOutline} label={t("common.modules")}>
                  <IssueModuleSelect
                    className="w-full grow"
                    workspaceSlug={workspaceSlug}
                    projectId={projectId}
                    issueId={issueId}
                    issueOperations={issueOperations}
                    disabled={disabled}
                  />
                </SidebarPropertyListItem>
              )}

              <SidebarPropertyListItem icon={MilestoneOutline} label={t("sidebar.milestones")}>
                <IssueMilestoneSelect
                  workspaceSlug={workspaceSlug}
                  projectId={projectId}
                  issueId={issueId}
                  issueOperations={issueOperations}
                  milestoneId={issue.milestone_id}
                  disabled={disabled}
                />
              </SidebarPropertyListItem>

              <SidebarPropertyListItem icon={ReleaseTagOutline} label={t("sidebar.releases")}>
                <IssueReleaseSelect
                  workspaceSlug={workspaceSlug}
                  projectId={projectId}
                  issueId={issueId}
                  issueOperations={issueOperations}
                  releaseId={issue.release_id}
                  disabled={disabled}
                />
              </SidebarPropertyListItem>
            </IssueDetailSidebarGroup>
          </>
        )}
      </div>

      {auditRows.length > 0 && (
        <div className={cn("flex flex-col gap-1 py-6", { "opacity-60": disabled })}>
          {auditRows.map((row) => (
            <div key={row.key} className="flex items-center gap-2 rounded-sm py-1">
              <row.icon className="size-3.5 shrink-0 text-placeholder" />
              <span className="text-caption-md-regular text-placeholder">{row.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
