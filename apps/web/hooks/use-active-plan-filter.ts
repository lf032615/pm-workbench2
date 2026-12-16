/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import { useParams } from "next/navigation";
// plane imports
import { EIssuesStoreType } from "@plane/types";
// hooks
import { useProjectPlan } from "@/hooks/store/use-project-plan";

/**
 * 项目级视图（列表 / 看板 / 日历 / 表格）跟随甘特顶部选中的那份计划取数。
 *
 * 多计划下每一份计划的行是彻底隔开的：列表看内部计划、日历却把客户计划的行也混进来，
 * 同一项目两个页面数字对不上。这里统一给项目级视图带上 `planId`；
 * 工作区级视图（全部工作项 / 我的工作 / 团队视图）不接入，保持全量。
 */
export const useActivePlanFilter = (storeType: EIssuesStoreType) => {
  const { workspaceSlug, projectId } = useParams();
  const { getActivePlanId, fetchPlans, isPlansLoaded } = useProjectPlan();

  const isProjectScoped = storeType === EIssuesStoreType.PROJECT || storeType === EIssuesStoreType.PROJECT_VIEW;
  const scopedProjectId = isProjectScoped && projectId ? String(projectId) : undefined;

  useEffect(() => {
    if (!workspaceSlug || !scopedProjectId) return;
    // 直接打开看板/日历而没有先经过甘特时，计划列表还没拉过；store 内部有在途去重。
    void fetchPlans(String(workspaceSlug), scopedProjectId);
  }, [workspaceSlug, scopedProjectId, fetchPlans]);

  if (!scopedProjectId) {
    return { planId: undefined as string | undefined, plansReady: true };
  }

  return {
    planId: getActivePlanId(scopedProjectId),
    plansReady: isPlansLoaded(scopedProjectId),
  };
};
