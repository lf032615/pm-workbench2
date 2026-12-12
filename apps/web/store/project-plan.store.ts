/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { action, makeObservable, observable, runInAction } from "mobx";
// plane imports
import type {
  IPlanDependency,
  IPlanDependencyPayload,
  IPlanDependencyWriteResult,
  IPlanPredecessorResult,
} from "@plane/types";
import { ProjectPlanService } from "@/services/project/project-plan.service";
// store
import type { RootStore } from "@/store/root.store";

const planService = new ProjectPlanService();

type TProjectPlanState = {
  dependencies: IPlanDependency[];
  /** `target sequence id -> "3FS+2D"`, the text the gantt left column shows and edits. */
  expressions: Record<string, string>;
  /** Optimistic-lock token: every write is checked against the version the client last saw. */
  version: number;
  loaded: boolean;
  loading: boolean;
};

const emptyState = (): TProjectPlanState => ({
  dependencies: [],
  expressions: {},
  version: 0,
  loaded: false,
  loading: false,
});

/** A write rejected because somebody else moved the plan first. */
export type TStalePlanError = { error: string; version: number; stale: true };

const isStale = (error: unknown): error is { error: string; version: number } =>
  typeof error === "object" && error !== null && typeof (error as { version?: unknown }).version === "number";

/**
 * Shared state for the MS Project style planning layer.
 *
 * `version` is both the refresh token and the lock token: the gantt writes through the plan API,
 * the API reschedules and bumps the version, and every view that shows dates subscribes to it.
 */
export interface IPlanStore {
  version: number;
  planByProject: Record<string, TProjectPlanState>;
  bumpVersion: () => void;
  getDependencies: (projectId: string) => IPlanDependency[];
  getExpressions: (projectId: string) => Record<string, string>;
  getExpressionForSequence: (projectId: string, sequenceId: number) => string;
  getPlanVersion: (projectId: string) => number;
  fetchPlan: (workspaceSlug: string, projectId: string, force?: boolean) => Promise<void>;
  createDependency: (
    workspaceSlug: string,
    projectId: string,
    payload: IPlanDependencyPayload
  ) => Promise<IPlanDependencyWriteResult>;
  removeDependency: (
    workspaceSlug: string,
    projectId: string,
    dependencyId: string
  ) => Promise<{ batch_id?: string | null; version?: number }>;
  savePredecessors: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    expression: string
  ) => Promise<IPlanPredecessorResult>;
  undoBatch: (workspaceSlug: string, projectId: string, batchId: string) => Promise<void>;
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

  getPlanVersion = (projectId: string) => this.planByProject[projectId]?.version ?? 0;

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
        state.version = response.version ?? state.version;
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

  /** Shared write path: send the lock token, refresh on success, resync on a stale token. */
  private async write<T extends { version?: number; changes?: unknown[] }>(
    workspaceSlug: string,
    projectId: string,
    request: (planVersion: number) => Promise<T>
  ): Promise<T> {
    const state = this.ensureState(projectId);

    try {
      const result = await request(state.version);
      if (typeof result?.version === "number") {
        runInAction(() => {
          state.version = result.version as number;
        });
      }
      await this.fetchPlan(workspaceSlug, projectId, true);
      if (result?.changes?.length) this.bumpVersion();
      return result;
    } catch (error) {
      if (isStale(error)) {
        // Someone else moved the plan: adopt their version, refresh, and let the caller explain.
        runInAction(() => {
          state.version = error.version;
        });
        await this.fetchPlan(workspaceSlug, projectId, true);
        this.bumpVersion();
        throw { ...error, stale: true } satisfies TStalePlanError;
      }
      throw error;
    }
  }

  createDependency = (workspaceSlug: string, projectId: string, payload: IPlanDependencyPayload) =>
    this.write<IPlanDependencyWriteResult>(workspaceSlug, projectId, (planVersion) =>
      planService.createDependency(workspaceSlug, projectId, {
        ...payload,
        plan_version: planVersion,
      } as IPlanDependencyPayload)
    );

  removeDependency = async (workspaceSlug: string, projectId: string, dependencyId: string) => {
    const result = await this.write<{ batch_id?: string | null; version?: number }>(
      workspaceSlug,
      projectId,
      (planVersion) => planService.deleteDependency(workspaceSlug, projectId, dependencyId, planVersion)
    );
    return result ?? {};
  };

  savePredecessors = (workspaceSlug: string, projectId: string, issueId: string, expression: string) =>
    this.write<IPlanPredecessorResult>(workspaceSlug, projectId, (planVersion) =>
      planService.updatePredecessors(workspaceSlug, projectId, issueId, expression, planVersion)
    );

  undoBatch = async (workspaceSlug: string, projectId: string, batchId: string) => {
    const result = await planService.undoBatch(workspaceSlug, projectId, batchId);
    runInAction(() => {
      this.ensureState(projectId).version = result.version;
    });
    await this.fetchPlan(workspaceSlug, projectId, true);
    this.bumpVersion();
  };
}
