/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

"use client";

import Link from "next/link";
import { useTranslation } from "@plane/i18n";
import type { IProjectOverviewAttention, TProjectOverviewAttentionKey } from "@plane/types";

const BUCKET_LABELS: Record<TProjectOverviewAttentionKey, string> = {
  blocked: "project_overview.attention.blocked",
  overdue: "project_overview.attention.overdue",
  unassigned_high: "project_overview.attention.unassigned_high",
  stale: "project_overview.attention.stale",
};

type TProps = {
  workspaceSlug: string;
  attention: IProjectOverviewAttention[];
};

export function ProjectOverviewAttention({ workspaceSlug, attention }: TProps) {
  const { t } = useTranslation();
  const total = attention.reduce((sum, bucket) => sum + bucket.count, 0);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-body-sm-medium text-secondary">{t("project_overview.attention.title")}</h2>

      {total === 0 ? (
        <p className="text-body-sm-regular text-tertiary">{t("project_overview.attention.clear")}</p>
      ) : (
        <div className="flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
          {attention.map((bucket) => (
            <div key={bucket.key} className="flex items-start gap-4 px-4 py-3">
              <div className="flex w-44 shrink-0 items-center justify-between gap-2">
                <span className="text-body-sm-regular text-secondary">{t(BUCKET_LABELS[bucket.key])}</span>
                <span className="text-caption-md-regular text-tertiary tabular-nums">{bucket.count}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {bucket.items.length === 0 ? (
                  <span className="text-caption-md-regular text-tertiary">—</span>
                ) : (
                  bucket.items.map((item) => (
                    <Link
                      key={item.id}
                      href={`/${workspaceSlug}/browse/${item.identifier}/`}
                      className="flex min-w-0 items-center gap-2 text-body-sm-regular text-secondary hover:text-primary"
                    >
                      <span className="shrink-0 text-caption-md-regular text-tertiary">{item.identifier}</span>
                      <span className="truncate">{item.name}</span>
                      {item.target_date && (
                        <span className="shrink-0 text-caption-md-regular text-tertiary">{item.target_date}</span>
                      )}
                    </Link>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
