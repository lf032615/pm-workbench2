/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { action, makeObservable, observable, runInAction } from "mobx";
// plane imports
import type { IPlanDependency, IPlanDependencyPayload, IPlanPredecessorResult } from "@plane/types";
import { ProjectPlanService } from "@/services/project/project-plan.service";
// store
import type { RootStore } from "@/store/root.store";

const planService = new ProjectPlanService();

type TProjectPlanState = {
  dependencies: IPlanDependency[];
  /** `target sequence id -> "3FS+2D"`, the text the gantt left column shows and edits. */
  expressions: Record<string, string>;
  loaded: boolean;
  loading: boolean;
};

const emptyState = (): TProjectPlanState => ({ dependencies: [], expressions: {}, loaded: false, loading: false });

/**
 * Shared state for the MS Project style planning layer.
 *
 * `version` is a refresh token, not data: the gantt writes through the plan API, the API reschedules
 * server-side, and every view that shows dates subscribes to `version` and refetches.
 */
export interface IPlanStore {
  version: number;
  planByProject: Record<string, TProjectPlanState>;
  bumpVersion: () => void;
  getDependencies: (projectId: string) => IPlanDependency[];
  getExpressions: (projectId: string) => Record<string, string>;
  getExpressionForSequence: (projectId: string, sequenceId: number) => string;
  fetchPlan: (workspaceSlug: string, projectId: string, force?: boolean) => Promise<void>;
  createDependency: (
    workspaceSlug: string,
    projectId: string,
    payload: IPlanDependencyPayload
  ) => Promise<IPlanDependency | null>;
  removeDependency: (workspaceSlug: string, projectId: string, dependencyId: string) => Promise<boolean>;
  savePredecessors: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    expression: string
  ) => Promise<IPlanPredecessorResult>;
  reset: () => void;
}

export class ProjectPlanStore implements IPlanStore {
  version = 0;
  planByProject: Record<string, TProjectPlanState> = {};
  rootStore: RootStore;

  constructor(_rootStore: RootStore) {
    makeObservable(this, {
      version: observable.ref,
      planByProject: observable,
      bumpVersion: action.bound,
      reset: action.bound,
    });
    this.rootStore = _rootStore;
  }

  bumpVersion = () => {
    runInAction(() => {
      this.version += 1;
    });
  };

  reset = () => {
    runInAction(() => {
      this.version = 0;
      this.planByProject = {};
    });
  };

  private ensureState(projectId: string) {
    if (!this.planByProject[projectId]) {
      runInAction(() => {
        this.planByProject[projectId] = emptyState();
      });
    }
    return this.planByProject[projectId];
  }

  getDependencies = (projectId: string) => this.planByProject[projectId]?.dependencies ?? [];

  getExpressions = (projectId: string) => this.planByProject[projectId]?.expressions ?? {};

  getExpressionForSequence = (projectId: string, sequenceId: number) =>
    this.planByProject[projectId]?.expressions?.[String(sequenceId)] ?? "";

  fetchPlan = async (workspaceSlug: string, projectId: string, force = false) => {
    const state = this.ensureState(projectId);
    if (state.loading || (state.loaded && !force)) return;

    runInAction(() => {
      state.loading = true;
    });

    try {
      const response = await planService.getDependencies(workspaceSlug, projectId);
      runInAction(() => {
        state.dependencies = response.dependencies ?? [];
        state.expressions = response.expressions ?? {};
        state.loaded = true;
        state.loading = false;
      });
    } catch {
      // A project without plan data is a normal state, not an error worth a toast.
      runInAction(() => {
        state.dependencies = [];
        state.expressions = {};
        state.loaded = true;
        state.loading = false;
      });
    }
  };

  createDependency = async (workspaceSlug: string, projectId: string, payload: IPlanDependencyPayload) => {
    const result = await planService.createDependency(workspaceSlug, projectId, payload);
    await this.fetchPlan(workspaceSlug, projectId, true);
    if (result.changes?.length) this.bumpVersion();
    return result.dependency ?? null;
  };

  removeDependency = async (workspaceSlug: string, projectId: string, dependencyId: string) => {
    await planService.deleteDependency(workspaceSlug, projectId, dependencyId);
    // 删除关系保留日期（§28.3），因此不 bump version
    await this.fetchPlan(workspaceSlug, projectId, true);
    return true;
  };

  savePredecessors = async (workspaceSlug: string, projectId: string, issueId: string, expression: string) => {
    const result = await planService.updatePredecessors(workspaceSlug, projectId, issueId, expression);
    await this.fetchPlan(workspaceSlug, projectId, true);
    if (result.changes?.length) this.bumpVersion();
    return result;
  };
}
