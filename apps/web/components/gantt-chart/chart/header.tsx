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
import { Row } from "@plane/blocks/layout";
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
import { GANTT_BREADCRUMBS_HEIGHT } from "../constants";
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
  // chart hook
  const { currentView, currentViewData } = useTimeLineChartStore();
  // 导出只导当前这份计划，不然客户计划会把内部计划的行一起带出去
  const { getActivePlanId } = useProjectPlan();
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

  return (
    <Row
      className="relative flex w-full flex-shrink-0 flex-wrap items-center gap-2 bg-surface-1 py-2 whitespace-nowrap"
      style={{ height: `${GANTT_BREADCRUMBS_HEIGHT}px` }}
    >
      <div className="ml-auto flex items-center gap-3 text-caption-sm-regular text-tertiary">
        {/* Calendar key: the grey gap is a non-working day, the blue rule marks a make-up day that still counts */}
        {showCalendarKey && (
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-subtle bg-layer-1" />
              {t("project_calendars.legend_non_working")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-info-primary" />
              {t("project_calendars.legend_makeup_note")}
            </span>
          </div>
        )}
      </div>

      <div className="ml-auto">
        <div className="ml-auto text-caption-sm-medium text-tertiary">
          {blockIds ? `${blockIds.length} ${loaderTitle}` : t("common.loading")}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {showPlanActions && <PlanSwitcher />}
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
      </div>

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
        </>
      )}

      {showPlanActions && (
        <Button
          type="button"
          variant="secondary"
          size="md"
          stretch="auto"
          label={isExporting ? "导出中…" : "导出 MS Project"}
          disabled={isExporting}
          onClick={() => void handleExportPlan()}
        />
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
    </Row>
  );
});
