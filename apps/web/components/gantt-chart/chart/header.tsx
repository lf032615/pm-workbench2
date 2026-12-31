/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { Button } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@makeplane/propel/components/menu";
import { Tab, Tabs, TabsList } from "@makeplane/propel/components/tabs";
import {
  ActivityOutline,
  ArrowCollapseOutline,
  ArrowExpandOutline,
  ExportOutline,
  HistoryOutline,
  ImportsOutline,
  MoreHorizontalOutline,
} from "@makeplane/propel/icons";
import { useTranslation } from "@plane/i18n";
// plane
import { ConfirmDialog } from "@plane/blocks/dialog";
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
  onPlanImported?: () => void;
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
    onPlanImported,
  } = props;
  // router
  const { workspaceSlug, projectId } = useParams();
  // states
  const [isExporting, setIsExporting] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isHealthOpen, setIsHealthOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  // chart hook
  const { currentView } = useTimeLineChartStore();
  // 导出只导当前这份计划，不然客户计划会把内部计划的行一起带出去
  const { getActivePlanId, recalculate, undoBatch } = useProjectPlan();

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
      setToast({ type: "success", title: t("plan.header.toasts.exported") });
    } catch {
      setToast({ type: "error", title: t("plan.header.toasts.export_failed") });
    } finally {
      setIsExporting(false);
      setIsExportOpen(false);
    }
  };

  /**
   * 整项目重算 = MS Project 的 F9：自动计划的行按依赖重新对齐，**既往下推也往上拉**。
   *
   * 拖动只推不拉（拖动是"我把它挪到这里"），所以一次拖动不会把下游的空档压扁；
   * 但反过来说，任何比前置排得更晚的行（导入进来的、外部改过的）平时都没有机会被拉回来，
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
          ? t("plan.header.toasts.recalculated_with_conflicts", { count: conflicts.length })
          : changed
            ? t("plan.header.toasts.recalculated", { count: changed })
            : t("plan.header.toasts.recalculated_no_change"),
        message: conflicts[0]?.message,
        actionItems:
          changed && batchId
            ? [
                {
                  label: t("plan.header.undo"),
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
          ? t("plan.header.toasts.recalculate_cycle")
          : detail?.stale
            ? t("plan.header.toasts.recalculate_stale")
            : (detail?.error ?? t("plan.header.toasts.recalculate_failed")),
      });
    } finally {
      setIsRecalculating(false);
    }
  };

  return (
    <div className="relative flex w-full flex-shrink-0 flex-col gap-1.5 border-b border-subtle bg-surface-1 px-3 py-2 whitespace-nowrap">
      {/* 第一行：左边只显示工作项数量，右边是计划切换 */}
      <div className="flex w-full items-center justify-between gap-3">
        <div className="shrink-0 text-caption-sm-medium text-tertiary">
          {blockIds ? t("plan.header.row_count", { count: blockIds.length, title: loaderTitle }) : t("common.loading")}
        </div>
        <div className="flex shrink-0 items-center gap-2">{showPlanActions && <PlanSwitcher />}</div>
      </div>

      {/* 第二行：周/月/季度靠右，后面只留重算和低频操作菜单 */}
      <div className="flex w-full items-center justify-end gap-3">
        <div className="flex min-w-0 items-center justify-end gap-2 overflow-x-auto">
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

          {showPlanActions && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="md"
                stretch="auto"
                label={isRecalculating ? t("plan.header.recalculating") : t("plan.header.recalculate")}
                disabled={isRecalculating}
                onClick={() => void handleRecalculate()}
              />
              <Menu>
                <MenuTrigger
                  render={
                    <IconButton
                      variant="secondary"
                      size="md"
                      aria-label={t("aria_labels.common.more_actions")}
                      icon={<Icon icon={MoreHorizontalOutline} />}
                    />
                  }
                />
                <MenuContent side="bottom" align="end">
                  <MenuItem
                    icon={<Icon icon={HistoryOutline} />}
                    label={t("plan.header.history")}
                    onClick={() => setIsHistoryOpen(true)}
                  />
                  <MenuItem
                    icon={<Icon icon={ActivityOutline} />}
                    label={t("plan.header.health")}
                    onClick={() => setIsHealthOpen(true)}
                  />
                  <MenuItem
                    icon={<Icon icon={ImportsOutline} />}
                    label={t("plan.header.import")}
                    onClick={() => setIsImportOpen(true)}
                  />
                  <MenuItem
                    icon={<Icon icon={ExportOutline} />}
                    label={isExporting ? t("plan.header.exporting") : t("plan.header.export")}
                    disabled={isExporting}
                    onClick={() => setIsExportOpen(true)}
                  />
                </MenuContent>
              </Menu>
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

      {showPlanActions && (
        <>
          <PlanHistoryDrawer open={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} />
          <PlanHealthDrawer open={isHealthOpen} onClose={() => setIsHealthOpen(false)} />
          <PlanImportDialog
            open={isImportOpen}
            onClose={() => setIsImportOpen(false)}
            onImported={() => {
              // 导入新建了工作项，行集合变了：页面就地重取，保留当前视图和滚动位置。
              if (onPlanImported) onPlanImported();
              else window.location.reload();
            }}
          />
          <ConfirmDialog
            isOpen={isExportOpen}
            handleClose={() => setIsExportOpen(false)}
            handleSubmit={() => void handleExportPlan()}
            isSubmitting={isExporting}
            primaryButtonText={{ loading: t("plan.header.exporting"), default: t("plan.header.export_confirm") }}
            secondaryButtonText={t("common.cancel")}
            variant="primary"
            title={t("plan.header.export_title")}
            content={t("plan.header.export_description")}
          />
        </>
      )}
    </div>
  );
});
