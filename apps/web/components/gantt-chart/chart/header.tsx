/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Button } from "@makeplane/propel/components/button";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import { ArrowCollapseOutline, ArrowExpandOutline } from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// plane
import type { TGanttViews } from "@plane/types";
import { setToast } from "@plane/blocks/toast";
// components
import { VIEWS_LIST } from "@/components/gantt-chart/data";
import { ProjectPlanService } from "@/services/project/project-plan.service";
// helpers
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";
import { useTimeLineChartStore } from "@/hooks/use-timeline-chart";
//
import { MIN_CALENDAR_DAY_WIDTH } from "../blocks/bar-calendar-segments";
import { PlanHistoryDrawer } from "./plan-history-drawer";
import { PlanHealthDrawer } from "./plan-health-drawer";
import { PlanImportDialog } from "./plan-import-dialog";
import { PlanSwitcher } from "./plan-switcher";

type Props = {
  blockIds: string[];
  fullScreenMode: boolean;
  handleChartView: (view: TGanttViews) => void;
  handleToday: () => void;
  loaderTitle: string;
  toggleFullScreenMode: () => void;
  showToday: boolean;
  /** Only the work-item gantt owns a project plan, so only it gets the MSPDI export. */
  showPlanActions?: boolean;
};

const planService = new ProjectPlanService();

export const GanttChartHeader = observer(function GanttChartHeader(props: Props) {
  const { t } = useTranslation();
  const {
    blockIds,
    fullScreenMode,
    handleChartView,
    handleToday,
    loaderTitle,
    toggleFullScreenMode,
    showToday,
    showPlanActions = false,
  } = props;
  // router
  const { workspaceSlug, projectId } = useParams();
  // states
  const [isExporting, setIsExporting] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isHealthOpen, setIsHealthOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  // chart hook
  const { currentView, currentViewData } = useTimeLineChartStore();
  // 导出只导当前这份计划，不然客户计划会把内部计划的行一起带出去
  const { getActivePlanId, recalculate, undoBatch } = useProjectPlan();
  // day-level shading only reads as days from the month view up, so the key follows the same rule
  const showCalendarKey = (currentViewData?.data.dayWidth ?? 0) >= MIN_CALENDAR_DAY_WIDTH;

  const handleExportPlan = async () => {
    if (!workspaceSlug || !projectId) return;

    setIsExporting(true);
    try {
      const blob = await planService.exportMspdi(
        String(workspaceSlug),
        String(projectId),
        getActivePlanId(String(projectId))
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `project-${projectId}.xml`;
      link.click();
      URL.revokeObjectURL(url);
      setToast({ type: "success", title: "已导出 MS Project 文件" });
    } catch {
      setToast({ type: "error", title: "导出失败，请确认排期数据完整" });
    } finally {
      setIsExporting(false);
    }
  };

  /**
   * 整项目重算 = MS Project 的 F9：自动计划的行按依赖重新对齐，**既往下推也往上拉**。
   *
   * 拖动只推不拉（拖动是"我把它挪到这里"），所以一次拖动不会把下游的空档压扁；
   * 但反过来说，任何比前置排得更晚的行（导入进来的、外部改过的）平时都没机会被拉回来，
   * 必须有一个显式入口。这里就是那个入口，结果照例可以一键撤销。
   */
  const handleRecalculate = async () => {
    if (!workspaceSlug || !projectId) return;
    setIsRecalculating(true);
    try {
      const result = await recalculate(String(workspaceSlug), String(projectId), true);
      const changed = result?.changes?.length ?? 0;
      const conflicts = result?.conflicts ?? [];
      const batchId = result?.batch_id;
      setToast({
        type: conflicts.length ? "warning" : "success",
        title: conflicts.length
          ? `已重算，仍有 ${conflicts.length} 处依赖无法落地`
          : changed
            ? `已按依赖对齐 ${changed} 项日期`
            : "依赖已满足，无需调整",
        message: conflicts[0]?.message,
        actionItems:
          changed && batchId
            ? [
                {
                  label: "撤销",
                  onClick: () => void undoBatch(String(workspaceSlug), String(projectId), batchId),
                },
              ]
            : undefined,
      });
    } catch (error) {
      const detail = error as { oscillated?: boolean; stale?: boolean; error?: string };
      setToast({
        type: detail?.stale ? "warning" : "error",
        title: detail?.oscillated
          ? "依赖形成环，日期未改动"
          : detail?.stale
            ? "计划已被他人修改，已刷新"
            : (detail?.error ?? "重算失败"),
      });
    } finally {
      setIsRecalculating(false);
    }
  };

  return (
    <div className="relative flex w-full flex-shrink-0 flex-col gap-1.5 border-b border-subtle bg-surface-1 px-3 py-2 whitespace-nowrap">
      {/* 第一行：左边图例与行数，右边计划切换（内部 / 客户 / GPM 直接并列成页签） */}
      <div className="flex w-full items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 overflow-hidden text-caption-sm-regular text-tertiary">
          {/* Calendar key: the grey gap is a non-working day, the blue rule marks a make-up day that still counts */}
          {showCalendarKey && (
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-subtle bg-layer-1" />
                {t("project_calendars.legend_non_working")}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-info-primary" />
                {t("project_calendars.legend_makeup_note")}
              </span>
            </div>
          )}
          <div className="shrink-0 text-caption-sm-medium text-tertiary">
            {blockIds ? `${blockIds.length} ${loaderTitle}` : t("common.loading")}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">{showPlanActions && <PlanSwitcher />}</div>
      </div>

      {/* 第二行：左边视图粒度，右边操作按钮；空间不够时只在操作区横向滚动，不再上下错位换行 */}
      <div className="flex w-full items-center justify-between gap-3">
        <Tabs value={currentView} variant="contained" stretch="auto">
          <TabsList aria-label={t("common.view")}>
            {VIEWS_LIST.map((chartView) => (
              <Tab
                key={chartView.key}
                value={chartView.key}
                label={t(chartView.i18n_title)}
                onClick={() => handleChartView(chartView.key as TGanttViews)}
              />
            ))}
          </TabsList>
        </Tabs>

        <div className="flex min-w-0 items-center justify-end gap-1.5 overflow-x-auto">
          {showPlanActions && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="md"
                stretch="auto"
                label="变更记录"
                onClick={() => setIsHistoryOpen(true)}
              />
              <PlanHistoryDrawer open={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} />
              <Button
                type="button"
                variant="secondary"
                size="md"
                stretch="auto"
                label={isRecalculating ? "重算中…" : "重算"}
                disabled={isRecalculating}
                onClick={() => void handleRecalculate()}
              />
              <Button
                type="button"
                variant="secondary"
                size="md"
                stretch="auto"
                label="计划体检"
                onClick={() => setIsHealthOpen(true)}
              />
              <PlanHealthDrawer open={isHealthOpen} onClose={() => setIsHealthOpen(false)} />
              <Button
                type="button"
                variant="secondary"
                size="md"
                stretch="auto"
                label="导入"
                onClick={() => setIsImportOpen(true)}
              />
              <PlanImportDialog
                open={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                onImported={() => {
                  if (!workspaceSlug || !projectId) return;
                  // 导入新建了工作项，行集合也变了：整页重取一次最稳。
                  window.location.reload();
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="md"
                stretch="auto"
                label={isExporting ? "导出中…" : "导出 MS Project"}
                disabled={isExporting}
                onClick={() => void handleExportPlan()}
              />
            </>
          )}

          {showToday && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              stretch="auto"
              label={t("common.today")}
              onClick={handleToday}
            />
          )}

          <IconButton
            type="button"
            variant="secondary"
            size="md"
            aria-label={t("common.full_screen")}
            aria-pressed={fullScreenMode}
            onClick={toggleFullScreenMode}
            icon={fullScreenMode ? <ArrowCollapseOutline /> : <ArrowExpandOutline />}
          />
        </div>
      </div>
    </div>
  );
});
