/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { Popover, PopoverContent, PopoverTrigger } from "@makeplane/propel/components/popover";
import { Tooltip } from "@makeplane/propel/components/tooltip";
import { ControlLink } from "@plane/blocks/layout";
import type { IGanttBarCalendarSegment } from "@plane/types";
import { generateWorkItemLink } from "@plane/utils";
// components
import { GanttBarCalendarSegments } from "@/components/gantt-chart/blocks/bar-calendar-segments";
import { IssueIdentifier } from "@/components/issues/issue-detail/issue-identifier";
// hooks
import { useIssueDetail } from "@/hooks/store/use-issue-detail";
import { useIssues } from "@/hooks/store/use-issues";
import { useProject } from "@/hooks/store/use-project";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useIssueStoreType } from "@/hooks/use-issue-layout-store";
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
import useIssuePeekOverviewRedirection from "@/hooks/use-issue-peek-overview-redirection";
import { usePlatformOS } from "@/hooks/use-platform-os";
// local imports
import { WorkItemPreviewCard } from "../../preview-card";
import { getBlockViewDetails } from "../utils";
import type { GanttStoreType } from "./base-gantt-root";
import { useIssueHierarchy } from "./hierarchy-context";

type Props = {
  issueId: string;
  isEpic?: boolean;
  /** Calendar segments already clipped to this bar by the gantt block shell */
  calendarSegments?: IGanttBarCalendarSegment[];
};

export const IssueGanttBlock = observer(function IssueGanttBlock(props: Props) {
  const { issueId, isEpic, calendarSegments = [] } = props;
  // router
  const { workspaceSlug: routerWorkspaceSlug } = useParams();
  const workspaceSlug = routerWorkspaceSlug?.toString();
  // store hooks
  const { getProjectStates } = useProjectState();
  const {
    issue: { getIssueById },
  } = useIssueDetail();
  // hooks
  const { isMobile } = usePlatformOS();
  const { handleRedirection } = useIssuePeekOverviewRedirection(isEpic);
  const { sidebarWidth } = useTimeLineChartStore();
  const { childIdsByParent } = useIssueHierarchy();
  const { getTaskMode, getMilestone, isCritical, getTotalSlack } = useProjectPlan();

  // derived values
  const issueDetails = getIssueById(issueId);
  const isSummaryRow = (childIdsByParent[issueId]?.length ?? 0) > 0;
  const planTaskMode =
    issueDetails?.project_id && issueDetails.sequence_id
      ? getTaskMode(issueDetails.project_id, issueDetails.sequence_id)
      : "AUTO";
  const isMilestone =
    issueDetails?.project_id && issueDetails.sequence_id
      ? getMilestone(issueDetails.project_id, issueDetails.sequence_id)
      : false;
  const stateDetails =
    issueDetails && getProjectStates(issueDetails?.project_id)?.find((state) => state?.id == issueDetails?.state_id);

  const { blockStyle } = getBlockViewDetails(issueDetails, stateDetails?.color ?? "");

  // 关键路径：MS Project 把关键任务（浮动 0 天）的条整根画红。这里保留条本身的形状与文字，
  // 只换填充色并加一圈红描边——状态色是 Plane 的既有语义，完全覆盖掉会让人认不出状态。
  const critical =
    !!issueDetails?.project_id && !!issueDetails.sequence_id && !isSummaryRow
      ? isCritical(issueDetails.project_id, issueDetails.sequence_id)
      : false;
  const slackDays =
    issueDetails?.project_id && issueDetails.sequence_id
      ? getTotalSlack(issueDetails.project_id, issueDetails.sequence_id)
      : null;
  const barStyle = critical
    ? { ...blockStyle, backgroundColor: "rgb(220 38 38)", boxShadow: "inset 0 0 0 1px rgb(153 27 27)" }
    : blockStyle;
  const criticalTitle = critical ? `关键任务${slackDays !== null ? `（浮动 ${slackDays} 天）` : ""}` : undefined;

  const handleIssuePeekOverview = () => handleRedirection(workspaceSlug, issueDetails, isMobile);

  // 汇总行画成 MS Project 的托架：一条横线 + 两端下垂的短竖，跟普通任务条一眼区分开。
  if (isSummaryRow) {
    return (
      // oxlint-disable-next-line jsx_a11y/click-events-have-key-events oxlint-disable-next-line jsx_a11y/no-static-element-interactions
      <div
        id={`issue-${issueId}`}
        className="relative flex h-full w-full cursor-pointer items-center gap-2 text-secondary"
        onClick={handleIssuePeekOverview}
      >
        <div className="relative h-2 w-full flex-shrink-0">
          <div className="absolute inset-x-0 top-0 h-[3px] rounded-[1px] bg-current" />
          <div className="absolute top-0 left-0 h-2 w-[3px] rounded-[1px] bg-current" />
          <div className="absolute top-0 right-0 h-2 w-[3px] rounded-[1px] bg-current" />
        </div>
        <span className="flex-shrink-0 truncate text-body-xs-medium text-tertiary" title={issueDetails?.name ?? ""}>
          {issueDetails?.name}
          {planTaskMode === "MANUAL" ? "（手动）" : ""}
        </span>
      </div>
    );
  }

  // 里程碑是"一个时间点"：画成菱形贴在起始日上，后面跟名称，不画成一根条。
  if (isMilestone) {
    return (
      // oxlint-disable-next-line jsx_a11y/click-events-have-key-events oxlint-disable-next-line jsx_a11y/no-static-element-interactions
      <div
        id={`issue-${issueId}`}
        className="relative flex h-full w-full cursor-pointer items-center gap-1.5 overflow-hidden"
        onClick={handleIssuePeekOverview}
      >
        <span
          className="size-3 shrink-0 rotate-45 rounded-[1px]"
          style={barStyle}
          title={criticalTitle ?? issueDetails?.name ?? ""}
        />
        <span className="truncate text-body-xs-regular text-primary" title={issueDetails?.name ?? ""}>
          {issueDetails?.name}
        </span>
      </div>
    );
  }

  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={100}
        render={
          // oxlint-disable-next-line jsx_a11y/click-events-have-key-events oxlint-disable-next-line jsx_a11y/no-static-element-interactions
          <div
            id={`issue-${issueId}`}
            className="space-between relative flex h-full w-full cursor-pointer items-center rounded-sm"
            style={barStyle}
            title={criticalTitle}
            onClick={handleIssuePeekOverview}
          >
            <div className="absolute top-0 left-0 h-full w-full bg-surface-1/50" />
            <GanttBarCalendarSegments segments={calendarSegments} />
            <div
              className="sticky z-[2] w-auto flex-1 truncate overflow-hidden px-2.5 py-1 text-body-xs-regular text-primary"
              style={{ left: `${sidebarWidth}px` }}
            >
              {issueDetails?.name}
            </div>
          </div>
        }
      />
      <PopoverContent side="bottom" align="start" sideOffset={8}>
        {issueDetails && issueDetails?.project_id && (
          <WorkItemPreviewCard
            projectId={issueDetails.project_id}
            stateDetails={{
              id: issueDetails.state_id ?? undefined,
            }}
            workItem={issueDetails}
          />
        )}
      </PopoverContent>
    </Popover>
  );
});

// rendering issues on gantt sidebar
export const IssueGanttSidebarBlock = observer(function IssueGanttSidebarBlock(props: Props) {
  const { issueId, isEpic = false } = props;
  // router
  const { workspaceSlug: routerWorkspaceSlug } = useParams();
  const workspaceSlug = routerWorkspaceSlug?.toString();
  // store hooks
  const {
    issue: { getIssueById },
  } = useIssueDetail();
  const { isMobile } = usePlatformOS();
  const storeType = useIssueStoreType() as GanttStoreType;
  const { issuesFilter } = useIssues(storeType);
  const { getProjectIdentifierById } = useProject();

  // handlers
  const { handleRedirection } = useIssuePeekOverviewRedirection(isEpic);

  // derived values
  const issueDetails = getIssueById(issueId);
  const projectIdentifier = getProjectIdentifierById(issueDetails?.project_id);

  const handleIssuePeekOverview = (e: any) => {
    e.stopPropagation(true);
    e.preventDefault();
    handleRedirection(workspaceSlug, issueDetails, isMobile);
  };

  const workItemLink = generateWorkItemLink({
    workspaceSlug,
    projectId: issueDetails?.project_id,
    issueId,
    projectIdentifier,
    sequenceId: issueDetails?.sequence_id,
    isEpic,
  });

  return (
    <ControlLink
      id={`issue-${issueId}`}
      href={workItemLink}
      onClick={handleIssuePeekOverview}
      className="line-clamp-1 w-full cursor-pointer text-body-xs-regular text-primary"
      disabled={!!issueDetails?.tempId}
    >
      <div className="relative flex h-full w-full cursor-pointer items-center gap-2">
        {issueDetails?.project_id && (
          <IssueIdentifier
            issueId={issueDetails.id}
            projectId={issueDetails.project_id}
            size="xs"
            variant="tertiary"
            displayProperties={issuesFilter?.issueFilters?.displayProperties}
          />
        )}
        <Tooltip label={issueDetails?.name ?? ""} layout="stacked" disabled={isMobile}>
          <span className="flex-grow truncate text-body-xs-medium">{issueDetails?.name}</span>
        </Tooltip>
      </div>
    </ControlLink>
  );
});
