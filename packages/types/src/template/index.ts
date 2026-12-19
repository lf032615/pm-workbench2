/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

export type TWorkspaceTemplateType = "work_item" | "page" | "project";

export type TWorkspaceTemplateMember = {
  name: string;
  position?: string;
};

export type TWorkspaceTemplatePayload = {
  name?: string;
  description_html?: string;
  priority?: string;
  description?: string;
  features?: Record<string, boolean>;
  states?: { name: string; group: string; color: string }[];
  labels?: { name: string; color: string }[];
  pages?: { name: string; description_html?: string }[];
  members?: TWorkspaceTemplateMember[];
};

export interface IWorkspaceTemplate {
  id: string;
  template_type: TWorkspaceTemplateType;
  name: string;
  description: string;
  logo_props: Record<string, unknown>;
  payload: TWorkspaceTemplatePayload;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  created_by_detail: { id: string; display_name: string; avatar_url: string | null } | null;
  updated_by_detail: { id: string; display_name: string; avatar_url: string | null } | null;
}

export type TWorkspaceTemplateWritePayload = {
  template_type: TWorkspaceTemplateType;
  name: string;
  description?: string;
  logo_props?: Record<string, unknown>;
  payload?: TWorkspaceTemplatePayload;
  sort_order?: number;
};

export interface IWorkspaceTemplateFilters {
  type?: TWorkspaceTemplateType | "all";
  search?: string;
  archived?: boolean;
}
