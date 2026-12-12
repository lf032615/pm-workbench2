/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { createContext, useContext } from "react";

export type TIssueHierarchyContext = {
  /** "显示子工作项" 开启时，子工作项一并以独立行铺开；关闭时父项行可逐个展开 */
  showSubIssues: boolean;
  /** 父工作项 id -> 直接子工作项 id 列表 */
  childIdsByParent: Record<string, string[]>;
  /** 在"显示子工作项"关闭时，被手动展开的父工作项 id */
  expandedParentIds: string[];
  toggleExpandParent: (parentId: string) => void;
};

export const IssueHierarchyContext = createContext<TIssueHierarchyContext>({
  showSubIssues: true,
  childIdsByParent: {},
  expandedParentIds: [],
  toggleExpandParent: () => {},
});

export const useIssueHierarchy = () => useContext(IssueHierarchyContext);
