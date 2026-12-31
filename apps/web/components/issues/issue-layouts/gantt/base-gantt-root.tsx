/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import React, { useCallback, useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
// plane imports
import { ALL_ISSUES, EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { setToast } from "@plane/blocks/toast";
import type { EIssuesStoreType, IBlockUpdateData, TIssue } from "@plane/types";
import { EIssueLayoutTypes, GANTT_TIMELINE_TYPE } from "@plane/types";
import { renderFormattedPayloadDate } from "@plane/utils";
// components
import { TimeLineTypeContext } from "@/components/gantt-chart/contexts";
import { GanttChartRoot } from "@/components/gantt-chart/root";
import { IssueGanttSidebar } from "@/components/gantt-chart/sidebar/issues/sidebar";
// hooks
import { useIssues } from "@/hooks/store/use-issues";
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import { useUserPermissions } from "@/hooks/store/user";
import { useIssueStoreType } from "@/hooks/use-issue-layout-store";
import { useIssuesActions } from "@/hooks/use-issues-actions";
import { useTimeLineChart } from "@/hooks/use-timeline-chart";
import { useBulkOperationStatus } from "@/hooks/use-bulk-operation-status";
// local imports
import { IssueLayoutHOC } from "../issue-layout-HOC";
import { GanttQuickAddIssueButton, QuickAddIssueRoot } from "../quick-add";
import { IssueGanttBlock } from "./blocks";
import { IssueHierarchyContext } from "./hierarchy-context";
import { expandSummaryUpdate } from "./summary-drag";

interface IBaseGanttRoot {
  viewId?: string | undefined;
  isCompletedCycle?: boolean;
  isEpic?: boolean;
}

export type GanttStoreType =
  | EIssuesStoreType.PROJECT
  | EIssuesStoreType.MODULE
  | EIssuesStoreType.CYCLE
  | EIssuesStoreType.PROJECT_VIEW
  | EIssuesStoreType.EPIC;

export const BaseGanttRoot = observer(function BaseGanttRoot(props: IBaseGanttRoot) {
  const { viewId, isCompletedCycle = false, isEpic = false } = props;
  const { t } = useTranslation();
  // router
  const { workspaceSlug, projectId } = useParams();

  const storeType = useIssueStoreType() as GanttStoreType;
  const { issues, issuesFilter } = useIssues(storeType);
  const { fetchIssues, fetchNextIssues, updateIssue, quickAddIssue } = useIssuesActions(storeType);
  const { initGantt, activeBlockId } = useTimeLineChart(GANTT_TIMELINE_TYPE.ISSUE);
  // 计划层写入（建立/删除依赖、拖动工期）后服务端已重排日期，靠 version 触发本视图与列表视图重新拉取
  const { createDependency, recalculate, getTaskMode, getActivePlanId, fetchPlans, fetchPlan, isPlansLoaded } =
    useProjectPlan();
  // store hooks
  const { allowPermissions } = useUserPermissions();

  const appliedDisplayFilters = issuesFilter.issueFilters?.displayFilters;
  // plane web hooks
  const isBulkOperationsEnabled = useBulkOperationStatus();
  // derived values
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 1);
  // 甘特只显示当前这份计划（内部 / 客户 / GPM）的行
  const resolvedProjectId = projectId ? String(projectId) : undefined;
  const activePlanId = resolvedProjectId ? getActivePlanId(resolvedProjectId) : undefined;
  const plansReady = !resolvedProjectId || isPlansLoaded(resolvedProjectId);

  useEffect(() => {
    if (!workspaceSlug || !resolvedProjectId) return;
    // 头部切换器也会拉；这里再拉一次是给没有头部入口的甘特兜底，store 内部有在途去重。
    void fetchPlans(String(workspaceSlug), resolvedProjectId);
  }, [workspaceSlug, resolvedProjectId, fetchPlans]);

  useEffect(() => {
    // 等计划列表到位再取行，否则会先拉一遍"全项目"再拉"本计划"，整张甘特闪两下。
    if (!plansReady) return;
    fetchIssues("init-loader", { canGroup: false, perPageCount: 100, planId: activePlanId }, viewId);
    // 计划层的写入（拖工期、改前置、撤销）只改日期，由 project-plan store 就地写回工作项缓存；
    // 这里不能再跟着 planVersion 重取：那一套会 clear() + init-loader，整张甘特闪一次骨架屏、行区重建、滚动位置丢失。
    // 例外是换计划：行集合整张都变了，必须重取。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchIssues, storeType, viewId, activePlanId, plansReady]);

  useEffect(() => {
    initGantt();
  }, []);

  const issuesIds = (issues.groupedIssueIds?.[ALL_ISSUES] as string[]) ?? [];
  const nextPageResults = issues.getPaginationData(undefined, undefined)?.nextPageResults;

  // 子工作项在甘特里以"父行 + 可折叠子行"呈现：父项始终占一行，子项默认收纳在父项下
  const isSubIssuesExpanded = appliedDisplayFilters?.sub_issue ?? true;
  const [expandedParentIds, setExpandedParentIds] = useState<string[]>([]);

  const toggleExpandParent = useCallback((parentId: string) => {
    setExpandedParentIds((prev) =>
      prev.includes(parentId) ? prev.filter((id) => id !== parentId) : [...prev, parentId]
    );
  }, []);

  // 子工作项不在分组列表里，需要从工作项映射中补齐；读取 observable 后由 observer 负责重渲染
  const issueMap =
    (issues as unknown as { rootIssueStore?: { issues?: { issuesMap?: Record<string, TIssue> } } }).rootIssueStore
      ?.issues?.issuesMap ?? {};
  const rootIssueIds = getRootIssueIds(issuesIds, issueMap);
  const childIdsByParent = getChildIdsByParent(issuesIds, issueMap);
  const visibleIssueIds = getVisibleIssueIds(rootIssueIds, childIdsByParent, isSubIssuesExpanded, expandedParentIds);

  const { enableIssueCreation } = issues?.viewFlags || {};

  /**
   * 新建行自动接上一条 FS 依赖（MS Project 的「自动链接相邻任务」）。
   * 新行永远追加在末尾，所以"上一行"就是当前可见列表的最后一行；建链失败不回滚新建，
   * 用户仍然可以在左栏「前置任务」里手动补。
   */
  const handleQuickAddWithLink = useCallback(
    async (targetProjectId: string | null | undefined, data: TIssue) => {
      const previousId = visibleIssueIds[visibleIssueIds.length - 1];
      if (!quickAddIssue) return;
      const created = await quickAddIssue(targetProjectId, data);
      const resolvedProjectId = targetProjectId ?? created?.project_id ?? projectId;
      if (created?.id && workspaceSlug && resolvedProjectId) {
        // 新行拿到 sort_order 后 WBS 要立即按行序补上编号。
        await fetchPlan(workspaceSlug, resolvedProjectId, true).catch(() => undefined);
      }
      if (!created?.id || !previousId || previousId === created.id || !workspaceSlug || !resolvedProjectId)
        return created;
      try {
        await createDependency(workspaceSlug, resolvedProjectId, {
          source_issue_id: previousId,
          target_issue_id: created.id,
          relation_type: "FS",
          lag_days: 0,
        });
      } catch {
        // 版本过期或成环时只丢这条自动依赖，不打断新建流程。
      }
      return created;
    },
    [visibleIssueIds, quickAddIssue, createDependency, workspaceSlug, projectId, fetchPlan]
  );

  const loadMoreIssues = useCallback(() => {
    fetchNextIssues();
  }, [fetchNextIssues]);

  /**
   * 计划导入新建了工作项：按当前计划把行重新取一遍，并同步计划层的行序。
   * 不整页刷新，展开状态、时间轴位置都留着。
   */
  const handlePlanImported = useCallback(() => {
    if (!workspaceSlug || !resolvedProjectId) return;
    fetchIssues("init-loader", { canGroup: false, perPageCount: 100, planId: activePlanId }, viewId);
    void fetchPlan(String(workspaceSlug), resolvedProjectId, true).catch(() => undefined);
  }, [workspaceSlug, resolvedProjectId, activePlanId, viewId, fetchIssues, fetchPlan]);

  /**
   * 大纲缩进 / 升级（MS Project 的 Alt+Shift+→ / ←）。
   * 作用对象是当前鼠标所在行（甘特左栏或时间轴上悬停即高亮，activeBlockId 就是它）；
   * 缩进 = 挂到上一行下面，升级 = 挂回父项的父项。落在输入框里时不抢快捷键。
   */
  const handleOutlineShortcut = useCallback(
    async (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;

      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='textbox']")) return;

      const currentId = activeBlockId;
      const currentIssue = currentId ? issueMap[currentId] : undefined;
      if (!currentId || !currentIssue || !workspaceSlug || !updateIssue) return;
      event.preventDefault();

      if (event.key === "ArrowRight") {
        const index = visibleIssueIds.indexOf(currentId);
        const previousId = index > 0 ? visibleIssueIds[index - 1] : undefined;
        if (!previousId) {
          setToast({ type: "warning", title: "不能缩进", message: "下面没有可以挂靠的上一行" });
          return;
        }
        if (currentIssue.parent_id === previousId) return;
        try {
          await updateIssue(currentIssue.project_id, currentId, { parent_id: previousId });
          if (projectId) await fetchPlan(String(workspaceSlug), String(projectId), true).catch(() => undefined);
        } catch {
          setToast({ type: "error", title: "缩进失败", message: "父项没有改成上一行，请刷新后重试" });
        }
        return;
      }

      if (!currentIssue.parent_id) {
        setToast({ type: "warning", title: "已是顶层", message: "顶层任务没有可升级的层级" });
        return;
      }
      const parent = issueMap[currentIssue.parent_id];
      try {
        await updateIssue(currentIssue.project_id, currentId, { parent_id: parent?.parent_id ?? null });
        if (projectId) await fetchPlan(String(workspaceSlug), String(projectId), true).catch(() => undefined);
      } catch {
        setToast({ type: "error", title: "升级失败", message: "父项没有改回上一级，请刷新后重试" });
      }
    },
    [activeBlockId, issueMap, visibleIssueIds, workspaceSlug, updateIssue, projectId, fetchPlan]
  );

  useEffect(() => {
    const listener = (event: KeyboardEvent) => void handleOutlineShortcut(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [handleOutlineShortcut]);

  const updateIssueBlockStructure = async (issue: TIssue, data: IBlockUpdateData) => {
    if (!workspaceSlug) return;

    const payload: any = { ...data };
    if (data.sort_order) payload.sort_order = data.sort_order.newSortOrder;

    updateIssue && (await updateIssue(issue.project_id, issue.id, payload));
    // 行顺序变了，WBS 大纲号要按新的 sort_order 重排，重拉一次计划元数据。
    if (data.sort_order && projectId) {
      await fetchPlan(String(workspaceSlug), String(projectId), true).catch(() => undefined);
    }
  };

  const isAllowed = allowPermissions([EUserPermissions.ADMIN, EUserPermissions.MEMBER], EUserPermissionsLevel.PROJECT);
  const updateBlockDates = useCallback(
    (
      updates: {
        id: string;
        start_date?: string;
        target_date?: string;
      }[]
    ) => {
      // 父项（汇总行）没有自己的日期：拖它等于整组平移，位移写进叶子，父项交给服务端汇总。
      // 手动计划的父项例外，它自己的日期就是真的，拖它只挪自己。
      const isManualRow = (issueId: string) => {
        const sequenceId = issueMap[issueId]?.sequence_id;
        return sequenceId ? getTaskMode(String(projectId), sequenceId) === "MANUAL" : false;
      };
      const expandedUpdates = updates.flatMap((update) =>
        expandSummaryUpdate(update, issueMap, childIdsByParent, isManualRow)
      );
      if (!expandedUpdates.length) return Promise.resolve();
      return issues
        .updateIssueDates(workspaceSlug.toString(), expandedUpdates, projectId.toString())
        .then(async () => {
          // 拖动只允许把后继往后推（pull=false）；重算走 store，锁令牌随之更新，下一次写入不会 409
          try {
            const result = await recalculate(String(workspaceSlug), String(projectId));
            if (result.changes?.length) {
              // 新日期已由 store 就地写回缓存（applyChangesToIssues），这里不再重取列表。
              // 依赖会把别的行一起挪（FS/SS 推后继、SF 顶前置），不说一声用户会以为界面自己跳了。
              const moved = new Set(result.changes.map((change) => change.task_id));
              if (!result.conflicts?.length && moved.size) {
                setToast({
                  type: "success",
                  title: `已按依赖联动调整 ${moved.size} 项日期`,
                  message: "被前置/后继关系带动的行已同步移动",
                });
              }
            }
            // 冲突不阻断这次拖动，但要让用户知道“有依赖没落地”，否则红线是唯一的线索。
            if (result.conflicts?.length) {
              setToast({
                type: "warning",
                title: `${result.conflicts.length} 处依赖冲突`,
                message: result.conflicts[0]?.message,
              });
            }
          } catch (error) {
            const detail = error as { oscillated?: boolean; error?: string; stale?: boolean };
            if (detail?.oscillated) {
              // 引擎整体回滚，库里日期没动，界面也不用重新拉——拉一次只会让整张甘特闪一下。
              setToast({ type: "error", title: "依赖形成环，日期未改动", message: "请先断开造成循环的前置关系" });
              return;
            }
            if (detail?.stale) {
              setToast({ type: "warning", title: "计划已被他人修改，已刷新" });
              await fetchIssues("init-loader", { canGroup: false, perPageCount: 100, planId: activePlanId }, viewId);
            }
          }
        })
        .catch(() => {
          setToast({
            type: "error",
            title: t("toast.error"),
            message: "工作项日期更新失败，请稍后重试",
          });
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [issues, projectId, workspaceSlug, fetchIssues, viewId, issueMap, childIdsByParent]
  );

  const quickAdd =
    enableIssueCreation && isAllowed && !isCompletedCycle ? (
      <QuickAddIssueRoot
        layout={EIssueLayoutTypes.GANTT}
        QuickAddButton={GanttQuickAddIssueButton}
        containerClassName="sticky bottom-0 z-[1]"
        prePopulatedData={{
          start_date: renderFormattedPayloadDate(new Date()),
          target_date: renderFormattedPayloadDate(targetDate),
          // 新行落在当前这份计划里，不然会跑到默认计划去
          plan_id: activePlanId ?? null,
        }}
        quickAddCallback={handleQuickAddWithLink}
        isEpic={isEpic}
      />
    ) : undefined;

  return (
    <IssueLayoutHOC layout={EIssueLayoutTypes.GANTT}>
      <TimeLineTypeContext.Provider value={GANTT_TIMELINE_TYPE.ISSUE}>
        <IssueHierarchyContext.Provider
          value={{
            showSubIssues: isSubIssuesExpanded,
            childIdsByParent,
            expandedParentIds,
            toggleExpandParent,
          }}
        >
          <div className="h-full w-full">
            <GanttChartRoot
              border={false}
              title={isEpic ? t("epic.label", { count: 2 }) : t("issue.label", { count: 2 })}
              loaderTitle={isEpic ? t("epic.label", { count: 2 }) : t("issue.label", { count: 2 })}
              blockIds={visibleIssueIds}
              blockUpdateHandler={updateIssueBlockStructure}
              blockToRender={(data: TIssue, context) => (
                <IssueGanttBlock issueId={data.id} isEpic={isEpic} calendarSegments={context?.calendarSegments} />
              )}
              sidebarToRender={(props) => <IssueGanttSidebar {...props} showAllBlocks isEpic={isEpic} />}
              enableBlockLeftResize={isAllowed}
              enableBlockRightResize={isAllowed}
              enableBlockMove={isAllowed}
              enableReorder={isAllowed}
              enableAddBlock={isAllowed}
              enableSelection={isBulkOperationsEnabled && isAllowed}
              quickAdd={quickAdd}
              loadMoreBlocks={loadMoreIssues}
              canLoadMoreBlocks={nextPageResults}
              updateBlockDates={updateBlockDates}
              showAllBlocks
              enableDependency
              isEpic={isEpic}
              showPredecessorColumn={!isEpic}
              onPlanImported={handlePlanImported}
            />
          </div>
        </IssueHierarchyContext.Provider>
      </TimeLineTypeContext.Provider>
    </IssueLayoutHOC>
  );
});

/**
 * 名单里已经包含子工作项时（"显示子工作项"开启会一并返回），需要把子项摘出来，
 * 只把真正的顶层工作项当作行起点，否则父子会重复出现且顺序错乱
 */
const getRootIssueIds = (issueIds: string[], issueMap: Record<string, TIssue>) => {
  const issueIdSet = new Set(issueIds);
  return issueIds
    .filter((issueId) => {
      const parentId = issueMap[issueId]?.parent_id;
      return !parentId || !issueIdSet.has(parentId);
    })
    .sort((a, b) => {
      const issueA = issueMap[a];
      const issueB = issueMap[b];
      return (
        (issueA?.sort_order ?? 0) - (issueB?.sort_order ?? 0) || (issueA?.sequence_id ?? 0) - (issueB?.sequence_id ?? 0)
      );
    });
};

/**
 * 收集分组列表内每个父工作项直接下挂的子工作项 id
 */
const getChildIdsByParent = (parentIds: string[], issueMap: Record<string, TIssue>) => {
  const parentIdSet = new Set(parentIds);
  const result: Record<string, string[]> = {};

  Object.values(issueMap).forEach((issue) => {
    if (!issue?.parent_id || !parentIdSet.has(issue.parent_id)) return;
    (result[issue.parent_id] ??= []).push(issue.id);
  });

  Object.values(result).forEach((childIds) =>
    childIds.sort((a, b) => {
      const issueA = issueMap[a];
      const issueB = issueMap[b];
      return (
        (issueA?.sort_order ?? 0) - (issueB?.sort_order ?? 0) || (issueA?.sequence_id ?? 0) - (issueB?.sequence_id ?? 0)
      );
    })
  );

  return result;
};

/**
 * 计算甘特实际渲染的行：父行始终在前，展开的父项紧跟其子行
 */
const getVisibleIssueIds = (
  rootIds: string[],
  childIdsByParent: Record<string, string[]>,
  isSubIssuesExpanded: boolean,
  expandedParentIds: string[]
) =>
  rootIds.flatMap((rootId) => {
    const childIds = childIdsByParent[rootId] ?? [];
    const isExpanded = isSubIssuesExpanded || expandedParentIds.includes(rootId);
    if (!childIds.length || !isExpanded) return [rootId];
    return [rootId, ...childIds];
  });
