/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { differenceInCalendarDays } from "date-fns";
// plane imports
import type { TIssue } from "@plane/types";
import { addDaysToDate, renderFormattedPayloadDate } from "@plane/utils";

export type TDateUpdate = { id: string; start_date?: string; target_date?: string };

const toDate = (value: string | Date | null | undefined): Date | undefined => {
  if (!value) return undefined;
  const text = String(value).slice(0, 10);
  const parsed = new Date(`${text}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

/** 所有后代 id（含多层），深度上限只是防脏数据里的环。 */
export const collectDescendantIds = (
  parentId: string,
  childIdsByParent: Record<string, string[] | undefined>,
  depth = 0
): string[] => {
  if (depth > 16) return [];
  const direct = childIdsByParent[parentId] ?? [];
  return direct.reduce<string[]>(
    (acc, childId) => acc.concat(childId, collectDescendantIds(childId, childIdsByParent, depth + 1)),
    []
  );
};

/** 这次拖动的位移（自然日）。先看开始日，再退到截止日，都为 0 说明没动。 */
export const getShiftInDays = (issue: Partial<TIssue> | undefined, update: TDateUpdate): number => {
  const pairs: [string | null | undefined, string | undefined][] = [
    [issue?.start_date, update.start_date],
    [issue?.target_date, update.target_date],
  ];
  for (const [from, to] of pairs) {
    const before = toDate(from);
    const after = toDate(to);
    if (before && after) {
      const delta = differenceInCalendarDays(after, before);
      if (delta !== 0) return delta;
    }
  }
  return 0;
};

/**
 * 汇总行（有子项的行）被拖动时，MS Project 的语义是**整组平移**：
 * 位移量加到每个叶子上，父项自己的日期交给服务端按子项重新汇总。
 * 这里只算叶子，是因为中间层同样会被服务端的父链重算覆盖，写进去也是白写。
 *
 * 手动计划的父项例外：它自己就有日期，拖它就是挪自己，子项不动。
 */
export const expandSummaryUpdate = (
  update: TDateUpdate,
  issueMap: Record<string, TIssue | undefined>,
  childIdsByParent: Record<string, string[] | undefined>,
  isManual: (issueId: string) => boolean = () => false
): TDateUpdate[] => {
  const descendants = collectDescendantIds(update.id, childIdsByParent);
  if (!descendants.length || isManual(update.id)) return [update];

  const delta = getShiftInDays(issueMap[update.id], update);
  if (!delta) return [];

  return descendants.reduce<TDateUpdate[]>((acc, childId) => {
    const isParentItself = (childIdsByParent[childId]?.length ?? 0) > 0;
    const child = issueMap[childId];
    if (isParentItself || !child) return acc;
    const startDate = toDate(child.start_date);
    const targetDate = toDate(child.target_date);
    const nextStart = startDate ? renderFormattedPayloadDate(addDaysToDate(startDate, delta)) : undefined;
    const nextTarget = targetDate ? renderFormattedPayloadDate(addDaysToDate(targetDate, delta)) : undefined;
    if (!nextStart && !nextTarget) return acc;
    acc.push({ id: childId, start_date: nextStart, target_date: nextTarget });
    return acc;
  }, []);
};
