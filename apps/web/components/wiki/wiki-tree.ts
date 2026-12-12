/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IWikiPage } from "@plane/types";

export type TWikiTreeRow = {
  page: IWikiPage;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
};

const ROOT_KEY = "__root__";

/**
 * Flatten the collection into display rows, nesting a page under its parent.
 *
 * A page whose parent is not part of the current result (filtered out, archived,
 * or living in another group) is treated as a root, so the list never shows an
 * orphan row indented under nothing.
 */
export const buildWikiTreeRows = (pages: IWikiPage[], collapsedIds: Set<string>): TWikiTreeRow[] => {
  const pageIds = new Set(pages.map((page) => page.id));
  const childrenByParent = new Map<string, IWikiPage[]>();

  pages.forEach((page) => {
    const parentKey = page.parent && pageIds.has(page.parent) ? page.parent : ROOT_KEY;
    const siblings = childrenByParent.get(parentKey);
    if (siblings) siblings.push(page);
    else childrenByParent.set(parentKey, [page]);
  });

  const rows: TWikiTreeRow[] = [];

  const walk = (parentKey: string, depth: number) => {
    const siblings = childrenByParent.get(parentKey) ?? [];
    siblings.forEach((page) => {
      const children = childrenByParent.get(page.id) ?? [];
      const isCollapsed = collapsedIds.has(page.id);
      rows.push({ page, depth, hasChildren: children.length > 0, isCollapsed });
      if (!isCollapsed) walk(page.id, depth + 1);
    });
  };

  walk(ROOT_KEY, 0);
  return rows;
};

export type TWikiGroup = {
  /** `project id`, or `"wiki"` for standalone pages. */
  key: string;
  pageCount: number;
  pages: IWikiPage[];
};

/**
 * Split the collection by source: standalone pages first, then one group per
 * project ordered by identifier, matching how projects are listed elsewhere.
 */
export const groupWikiPages = (pages: IWikiPage[]): TWikiGroup[] => {
  const groups = new Map<string, TWikiGroup>();

  pages.forEach((page) => {
    const project = page.page_kind === "project" ? page.projects?.[0] : undefined;
    const key = project ? project.id : "wiki";
    const group = groups.get(key);
    if (group) {
      group.pages.push(page);
      group.pageCount += 1;
    } else {
      groups.set(key, { key, pageCount: 1, pages: [page] });
    }
  });

  return Array.from(groups.values()).toSorted((a, b) => {
    if (a.key === "wiki") return -1;
    if (b.key === "wiki") return 1;
    const aIdentifier = a.pages[0]?.projects?.[0]?.identifier ?? "";
    const bIdentifier = b.pages[0]?.projects?.[0]?.identifier ?? "";
    return aIdentifier.localeCompare(bIdentifier);
  });
};
