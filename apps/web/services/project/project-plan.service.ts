/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// plane imports
import { API_BASE_URL } from "@plane/constants";
import type {
  IPlanBatchListResponse,
  IPlanChange,
  IPlanColumn,
  IPlanColumnListResponse,
  IPlanConstraintResult,
  IPlanCustomField,
  IPlanCustomFieldListResponse,
  IPlanDependencyListResponse,
  IPlanDependencyPayload,
  IPlanDependencyUpdatePayload,
  IPlanDependencyWriteResult,
  IPlanDurationResult,
  IPlanHealthResponse,
  IPlanImportPreview,
  IPlanImportResult,
  IPlanMetrics,
  IPlanMilestoneResult,
  IPlanPredecessorResult,
  IPlanResult,
  IPlanTaskModeResult,
  IProjectPlan,
  IProjectPlanListResponse,
  TCustomFieldType,
  TCustomFieldValueMap,
  TPlanConstraint,
  TPlanTaskMode,
  TProjectPlanWritePayload,
} from "@plane/types";
// services
import { APIService } from "@/services/api.service";

export class ProjectPlanService extends APIService {
  constructor() {
    super(API_BASE_URL);
  }

  private basePath(workspaceSlug: string, projectId: string) {
    return `/api/workspaces/${workspaceSlug}/projects/${projectId}/plan`;
  }

  async getDependencies(
    workspaceSlug: string,
    projectId: string,
    planId?: string
  ): Promise<IPlanDependencyListResponse> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/dependencies/`, {
      params: planId ? { plan_id: planId } : undefined,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** 计划分层：项目的计划列表（内部 / 客户 / GPM）。 */
  async getPlans(workspaceSlug: string, projectId: string): Promise<IProjectPlanListResponse> {
    return this.get(`/api/workspaces/${workspaceSlug}/projects/${projectId}/plans/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createPlan(workspaceSlug: string, projectId: string, data: TProjectPlanWritePayload): Promise<IProjectPlan> {
    return this.post(`/api/workspaces/${workspaceSlug}/projects/${projectId}/plans/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updatePlan(
    workspaceSlug: string,
    projectId: string,
    planId: string,
    data: Partial<TProjectPlanWritePayload>
  ): Promise<IProjectPlan> {
    return this.patch(`/api/workspaces/${workspaceSlug}/projects/${projectId}/plans/${planId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deletePlan(workspaceSlug: string, projectId: string, planId: string): Promise<void> {
    return this.delete(`/api/workspaces/${workspaceSlug}/projects/${projectId}/plans/${planId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createDependency(
    workspaceSlug: string,
    projectId: string,
    data: IPlanDependencyPayload
  ): Promise<IPlanDependencyWriteResult> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/dependencies/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateDependency(
    workspaceSlug: string,
    projectId: string,
    dependencyId: string,
    data: IPlanDependencyUpdatePayload
  ): Promise<IPlanDependencyWriteResult> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/dependencies/${dependencyId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteDependency(
    workspaceSlug: string,
    projectId: string,
    dependencyId: string,
    planVersion?: number
  ): Promise<{ batch_id?: string | null; version?: number }> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/dependencies/${dependencyId}/`, undefined, {
      params: { plan_version: planVersion },
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getConstraint(
    workspaceSlug: string,
    projectId: string,
    issueId: string
  ): Promise<{ constraint: TPlanConstraint; anchor: string | null }> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/constraint/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getTaskMode(workspaceSlug: string, projectId: string, issueId: string): Promise<{ task_mode: TPlanTaskMode }> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/task-mode/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getDuration(
    workspaceSlug: string,
    projectId: string,
    issueId: string
  ): Promise<{ duration_days: number | null }> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/duration/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getPredecessors(workspaceSlug: string, projectId: string, issueId: string): Promise<{ expression: string }> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/predecessors/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updatePredecessors(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    expression: string,
    planVersion?: number
  ): Promise<IPlanPredecessorResult> {
    return this.put(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/predecessors/`, {
      expression,
      plan_version: planVersion,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateConstraint(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    constraint: TPlanConstraint,
    planVersion?: number
  ): Promise<IPlanConstraintResult> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/constraint/`, {
      constraint,
      plan_version: planVersion,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** 属性面板用的只读派生值：WBS 编号与浮动时间（Total Slack）。 */
  async getMetrics(workspaceSlug: string, projectId: string, issueId: string): Promise<IPlanMetrics> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/metrics/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** 改工期（工作日整数天）：保持开始日，重算完成日并顺延后置。 */
  async updateDuration(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    durationDays: number,
    planVersion?: number
  ): Promise<IPlanDurationResult> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/duration/`, {
      duration_days: durationDays,
      plan_version: planVersion,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** 标记／取消 MS Project 里程碑（零工期）。 */
  async updateMilestone(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    isMilestone: boolean,
    planVersion?: number
  ): Promise<IPlanMilestoneResult> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/milestone/`, {
      is_milestone: isMilestone,
      plan_version: planVersion,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateTaskMode(
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    taskMode: TPlanTaskMode,
    planVersion?: number
  ): Promise<IPlanTaskModeResult> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/work-items/${issueId}/task-mode/`, {
      task_mode: taskMode,
      plan_version: planVersion,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async recalculate(
    workspaceSlug: string,
    projectId: string,
    options: { planVersion?: number; pull?: boolean; planId?: string } = {}
  ): Promise<IPlanResult & { tasks: number; links: number; pull: boolean }> {
    // 必须带 plan_id：项目可以有多份计划（内部／客户／GPM），不传就落到默认计划，
    // 会出现"看的是客户计划、改的却是内部计划"。后端支持 body 里的 plan_id。
    return this.post(`${this.basePath(workspaceSlug, projectId)}/recalculate/`, {
      plan_id: options.planId,
      plan_version: options.planVersion,
      pull: options.pull ?? false,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getBatches(workspaceSlug: string, projectId: string, planId?: string): Promise<IPlanBatchListResponse> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/batches/`, {
      params: planId ? { plan_id: planId } : undefined,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getHealth(workspaceSlug: string, projectId: string, planId?: string): Promise<IPlanHealthResponse> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/health/`, {
      params: planId ? { plan_id: planId } : undefined,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async undoBatch(
    workspaceSlug: string,
    projectId: string,
    batchId: string,
    planVersion: number,
    planId?: string
  ): Promise<{ version: number; tasks: number; links: number; changes?: IPlanChange[] }> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/batches/${batchId}/undo/`, {
      plan_id: planId,
      plan_version: planVersion,
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** 导入计划：MS Project XML（.xml）或固定模板 Excel（.xlsx），`dryRun` 只回预览不落库。 */
  async importPlan(
    workspaceSlug: string,
    projectId: string,
    file: File,
    dryRun = false,
    planId?: string
  ): Promise<IPlanImportPreview | IPlanImportResult> {
    const form = new FormData();
    form.append("file", file);
    if (dryRun) form.append("dry_run", "1");
    // 导进的是当前看着的那份计划；不带 plan_id 会落进默认的内部计划。
    if (planId) form.append("plan_id", planId);

    return this.post(`${this.basePath(workspaceSlug, projectId)}/import/`, form, {})
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  /** Excel 导入模板：表头 + 三行示例。 */
  async getImportTemplate(workspaceSlug: string, projectId: string): Promise<Blob> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/import/`, {}, { responseType: "blob" })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async exportMspdi(workspaceSlug: string, projectId: string, planId?: string): Promise<Blob> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/export/`, {
      params: planId ? { plan_id: planId } : undefined,
      responseType: "blob",
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getFields(workspaceSlug: string, projectId: string): Promise<IPlanCustomFieldListResponse> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/fields/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async createField(
    workspaceSlug: string,
    projectId: string,
    data: { name: string; field_type: TCustomFieldType; options?: string[] }
  ): Promise<IPlanCustomField> {
    return this.post(`${this.basePath(workspaceSlug, projectId)}/fields/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async updateField(
    workspaceSlug: string,
    projectId: string,
    fieldId: string,
    data: Partial<{ name: string; width: number; options: string[]; show_in_gantt: boolean }>
  ): Promise<IPlanCustomField> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/fields/${fieldId}/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async deleteField(workspaceSlug: string, projectId: string, fieldId: string): Promise<void> {
    return this.delete(`${this.basePath(workspaceSlug, projectId)}/fields/${fieldId}/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getFieldValues(
    workspaceSlug: string,
    projectId: string,
    issueIds: string[]
  ): Promise<{ values: TCustomFieldValueMap }> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/field-values/`, {
      params: { issue_ids: issueIds.join(",") },
    })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async setFieldValue(
    workspaceSlug: string,
    projectId: string,
    data: { issue_id: string; field_id: string; value: unknown }
  ): Promise<{ issue_id: string; field_id: string; value: unknown }> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/field-values/`, data)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async getColumns(workspaceSlug: string, projectId: string): Promise<IPlanColumnListResponse> {
    return this.get(`${this.basePath(workspaceSlug, projectId)}/columns/`)
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }

  async saveColumns(
    workspaceSlug: string,
    projectId: string,
    columns: IPlanColumn[]
  ): Promise<IPlanColumnListResponse> {
    return this.patch(`${this.basePath(workspaceSlug, projectId)}/columns/`, { columns })
      .then((response) => response?.data)
      .catch((error) => {
        throw error?.response?.data;
      });
  }
}
