/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import { useEffect } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useProjectPlan } from "@/hooks/store/use-project-plan";

type TProps = {
  workspaceSlug: string;
  projectId: string;
};

/**
 * 项目概览的「计划健康」卡片：与甘特「计划体检」抽屉读同一个接口，
 * 只在这里露前 5 条，点标题进甘特看全量。
 */
export const ProjectOverviewPlanHealth = observer(function ProjectOverviewPlanHealth({
  workspaceSlug,
  projectId,
}: TProps) {
  const { getHealth, fetchHealth } = useProjectPlan();
  const health = getHealth(projectId);

  useEffect(() => {
    void fetchHealth(workspaceSlug, projectId).catch(() => {});
  }, [workspaceSlug, projectId, fetchHealth]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-body-sm-medium text-secondary">计划健康</h2>
        {health && (
          <span className="text-caption-md-regular text-tertiary tabular-nums">
            {health.summary.errors} 错 / {health.summary.warnings} 提醒 · 关键路径 {health.summary.critical} 行
          </span>
        )}
        <Link
          href={`/${workspaceSlug}/projects/${projectId}/issues/`}
          className="ml-auto text-caption-md-regular text-accent-primary hover:underline"
        >
          去甘特图看全景
        </Link>
      </div>

      {!health ? (
        <p className="text-body-sm-regular text-tertiary">检查中…</p>
      ) : health.issues.length === 0 ? (
        <p className="text-body-sm-regular text-tertiary">
          没查出问题：{health.summary.tasks} 行任务、{health.summary.links} 条连线。
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
          {health.issues.slice(0, 5).map((issue) => (
            <div
              key={`${issue.code}-${issue.sequence_id ?? 0}-${issue.message}`}
              className="flex items-start gap-3 px-4 py-3"
            >
              <span
                className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  issue.level === "error" ? "bg-danger-primary" : "bg-warning-primary"
                }`}
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-body-sm-regular text-secondary">
                  {issue.wbs ? `${issue.wbs} ` : ""}
                  {issue.name || "计划整体"}
                </span>
                <span className="text-caption-md-regular text-tertiary">{issue.message}</span>
              </div>
            </div>
          ))}
          {health.issues.length > 5 && (
            <div className="px-4 py-2 text-caption-md-regular text-tertiary">
              另有 {health.issues.length - 5} 条，去甘特图「计划体检」看全景
            </div>
          )}
        </div>
      )}
    </section>
  );
});
