/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { action, makeObservable, observable, runInAction } from "mobx";
// plane imports
import type {
  IPlanChange,
  IPlanColumn,
  IPlanBatch,
  IPlanConflict,
  IPlanConstraintResult,
  IPlanCustomField,
  IPlanDependency,
  IPlanDependencyPayload,
  IPlanDependencyUpdatePayload,
  IPlanDependencyWriteResult,
  IPlanDurationResult,
  IPlanHealthResponse,
  IPlanMilestoneResult,
  IPlanPredecessorResult,
  IPlanResult,
  IPlanTaskModeResult,
  IProjectPlan,
  TCustomFieldType,
  TCustomFieldValueMap,
  TPlanConstraint,
  TPlanFloatMap,
  TPlanTaskMode,
  TProjectPlanKind,
  TProjectPlanWritePayload,
} from "@plane/types";
import { ProjectPlanService } from "@/services/project/project-plan.service";
// store
import type { RootStore } from "@/store/root.store";

const planService = new ProjectPlanService();

type TProjectPlanState = {
  dependencies: IPlanDependency[];
  /** `target sequence id -> "3FS+2D"`, the text the gantt left column shows and edits. */
  expressions: Record<string, string>;
  /** `sequence id -> "1.2.3"`，后端派生的大纲号，界面 WBS 列与 MSPDI 导出同源。 */
  outline: Record<string, string>;
  /** `sequence id -> "SNET"`：只有锁了开始日的工作项才在这张表里。 */
  constraints: Record<string, string>;
  /** `sequence id -> "MANUAL"`：只有手动计划的行才在这张表里，缺省即自动。 */
  modes: Record<string, string>;
  /** `sequence id -> true`：只有被标记成里程碑的行才在这张表里，缺省即普通任务。 */
  milestones: Record<string, boolean>;
  /** `sequence id -> 浮动`：关键路径标红与属性面板共用同一份，随依赖接口一起下发。 */
  metrics: TPlanFloatMap;
  /** 最近一次写入产生的冲突：左栏红字与红色虚线都读这里。 */
  conflicts: IPlanConflict[];
  /** 变更记录抽屉：最近 30 批写入，倒序。 */
  batches: IPlanBatch[];
  batchesLoaded: boolean;
  /** 计划体检：甘特抽屉与项目概览卡片共用这份结果。 */
  health: IPlanHealthResponse | null;
  /** Optimistic-lock token: every write is checked against the version the client last saw. */
  version: number;
  /** ClickUp 式字段库：项目自定义字段定义。 */
  fields: IPlanCustomField[];
  /** `issue_id -> field_id -> value`，甘特左栏自定义列直接读这里。 */
  fieldValues: TCustomFieldValueMap;
  /** 每个用户在本项目左栏的列顺序／宽度／显隐。 */
  columns: IPlanColumn[];
  loaded: boolean;
  loading: boolean;
};

const emptyState = (): TProjectPlanState => ({
  dependencies: [],
  expressions: {},
  outline: {},
  constraints: {},
  modes: {},
  milestones: {},
  metrics: {},
  conflicts: [],
  version: 0,
  batches: [],
  batchesLoaded: false,
  health: null,
  fields: [],
  fieldValues: {},
  columns: [],
  loaded: false,
  loading: false,
});

/** A write rejected because somebody else moved the plan first (a cycle is not a stale token). */
export type TStalePlanError = { error: string; version: number; stale: true };

const isStale = (error: unknown): error is { error: string; version: number } =>
  typeof error === "object" &&
  error !== null &&
  typeof (error as { version?: unknown }).version === "number" &&
  !(error as { oscillated?: boolean }).oscillated;

/**
 * Shared state for the MS Project style planning layer.
 *
 * `version` is both the refresh token and the lock token: the gantt writes through the plan API,
 * the API reschedules and bumps the version, and every view that shows dates subscribes to it.
 */
export interface IPlanStore {
  version: number;
  planByProject: Record<string, TProjectPlanState>;
  /** 项目有哪些计划（内部 / 客户 / GPM），甘特顶部切换器读这里。 */
  plansByProject: Record<string, IProjectPlan[]>;
  /** 当前正在看哪一份计划；没设过就取默认计划。 */
  activePlanByProject: Record<string, string>;
  getPlans: (projectId: string) => IProjectPlan[];
  /** 计划列表是否已经拉过一次（甘特要等它，否则会先拉全项目再拉本计划，闪两下）。 */
  isPlansLoaded: (projectId: string) => boolean;
  getActivePlanId: (projectId: string) => string | undefined;
  fetchPlans: (workspaceSlug: string, projectId: string, force?: boolean) => Promise<void>;
  setActivePlan: (workspaceSlug: string, projectId: string, planId: string) => Promise<void>;
  createPlan: (workspaceSlug: string, projectId: string, data: TProjectPlanWritePayload) => Promise<IProjectPlan>;
  renamePlan: (workspaceSlug: string, projectId: string, planId: string, name: string) => Promise<void>;
  deletePlan: (workspaceSlug: string, projectId: string, planId: string) => Promise<void>;
  bumpVersion: () => void;
  getDependencies: (projectId: string) => IPlanDependency[];
  getExpressions: (projectId: string) => Record<string, string>;
  getOutline: (projectId: string, sequenceId: number) => string;
  getConstraint: (projectId: string, sequenceId: number) => TPlanConstraint;
  getTaskMode: (projectId: string, sequenceId: number) => TPlanTaskMode;
  getMilestone: (projectId: string, sequenceId: number) => boolean;
  /** 关键任务（浮动 0 天），甘特条标红用。 */
  isCritical: (projectId: string, sequenceId: number) => boolean;
  /** 浮动天数；不适用（汇总/手动/无日期）时为 null。 */
  getTotalSlack: (projectId: string, sequenceId: number) => number | null;
  /** 工作日工期；左栏输入框的初值，避免按条宽折算在有假期时对不上。 */
  getDuration: (projectId: string, sequenceId: number) => number | null;
  setMilestone: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    isMilestone: boolean
  ) => Promise<IPlanMilestoneResult>;
  setDuration: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    durationDays: number
  ) => Promise<IPlanDurationResult>;
  setTaskMode: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    taskMode: TPlanTaskMode
  ) => Promise<IPlanTaskModeResult>;
  getConflicts: (projectId: string) => IPlanConflict[];
  getConflictForSequence: (projectId: string, sequenceId: number) => IPlanConflict | null;
  isDependencyConflicted: (projectId: string, dependencyId: string) => boolean;
  setConstraint: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    constraint: TPlanConstraint
  ) => Promise<IPlanConstraintResult>;
  getExpressionForSequence: (projectId: string, sequenceId: number) => string;
  getPlanVersion: (projectId: string) => number;
  fetchPlan: (workspaceSlug: string, projectId: string, force?: boolean) => Promise<void>;
  createDependency: (
    workspaceSlug: string,
    projectId: string,
    payload: IPlanDependencyPayload
  ) => Promise<IPlanDependencyWriteResult>;
  updateDependency: (
    workspaceSlug: string,
    projectId: string,
    dependencyId: string,
    payload: IPlanDependencyUpdatePayload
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
  setPlanVersion: (projectId: string, version: number) => void;
  recalculate: (workspaceSlug: string, projectId: string, pull?: boolean) => Promise<IPlanResult>;
  undoBatch: (workspaceSlug: string, projectId: string, batchId: string) => Promise<void>;
  getBatches: (projectId: string) => IPlanBatch[];
  fetchBatches: (workspaceSlug: string, projectId: string, force?: boolean) => Promise<void>;
  getHealth: (projectId: string) => IPlanHealthResponse | null;
  fetchHealth: (workspaceSlug: string, projectId: string) => Promise<void>;
  getFields: (projectId: string) => IPlanCustomField[];
  getColumns: (projectId: string) => IPlanColumn[];
  getFieldValue: (projectId: string, issueId: string, fieldId: string) => unknown;
  fetchFieldLibrary: (workspaceSlug: string, projectId: string, force?: boolean) => Promise<void>;
  fetchFieldValues: (workspaceSlug: string, projectId: string, issueIds: string[]) => Promise<void>;
  createField: (
    workspaceSlug: string,
    projectId: string,
    data: { name: string; field_type: TCustomFieldType; options?: string[] }
  ) => Promise<IPlanCustomField>;
  updateField: (
    workspaceSlug: string,
    projectId: string,
    fieldId: string,
    data: Partial<{ name: string; width: number; options: string[]; show_in_gantt: boolean }>
  ) => Promise<void>;
  deleteField: (workspaceSlug: string, projectId: string, fieldId: string) => Promise<void>;
  setFieldValue: (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    fieldId: string,
    value: unknown
  ) => Promise<void>;
  saveColumns: (workspaceSlug: string, projectId: string, columns: IPlanColumn[]) => Promise<void>;
  /** 拖拽调宽时先本地生效（表头与行同步），松手才落库。 */
  patchColumnWidth: (projectId: string, key: string, width: number) => void;
  reset: () => void;
}

export class ProjectPlanStore implements IPlanStore {
  version = 0;
  planByProject: Record<string, TProjectPlanState> = {};
  plansByProject: Record<string, IProjectPlan[]> = {};
  activePlanByProject: Record<string, string> = {};
  rootStore: RootStore;
  // 每行的 useEffect 都会请求字段库，首屏 N 行并发时会打出 2N 个请求；
  // 这里按项目记住在途 Promise，后来者复用同一份结果。
  private fieldLibraryInFlight: Record<string, Promise<void>> = {};
  private plansInFlight: Record<string, Promise<void>> = {};
  /** 已拉过计划列表的项目（映射本身是 observable，供 @computed/observer 依赖）。 */
  plansLoadedByProject: Record<string, boolean> = {};

  constructor(_rootStore: RootStore) {
    makeObservable(this, {
      version: observable.ref,
      planByProject: observable,
      plansByProject: observable,
      activePlanByProject: observable,
      plansLoadedByProject: observable,
      setActivePlan: action.bound,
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
      this.plansByProject = {};
      this.activePlanByProject = {};
      this.plansLoadedByProject = {};
    });
    this.fieldLibraryInFlight = {};
    this.plansInFlight = {};
  };

  getPlans = (projectId: string): IProjectPlan[] => this.plansByProject[projectId] ?? [];

  isPlansLoaded = (projectId: string): boolean => Boolean(this.plansLoadedByProject[projectId]);

  /**
   * 当前计划：优先用用户上次选的（按项目记在本地），否则用默认计划。
   * 这里只读不写——在渲染期改 observable 会触发额外的重渲染。
   * 兜底对齐由 fetchPlans / setActivePlan / deletePlan 负责。
   */
  getActivePlanId = (projectId: string): string | undefined => {
    const plans = this.getPlans(projectId);
    const remembered = this.activePlanByProject[projectId];
    if (remembered && plans.some((plan) => plan.id === remembered)) return remembered;
    return plans.find((plan) => plan.is_default)?.id ?? plans[0]?.id;
  };

  fetchPlans = async (workspaceSlug: string, projectId: string, force = false) => {
    if (!force && this.isPlansLoaded(projectId)) return;
    const inFlight = this.plansInFlight[projectId];
    if (inFlight && !force) return inFlight;

    const request = (async () => {
      const response = await planService.getPlans(workspaceSlug, projectId);
      runInAction(() => {
        const plans = response?.plans ?? [];
        this.plansByProject[projectId] = plans;
        this.plansLoadedByProject[projectId] = true;
        // 上次选的计划可能已经被删了，这里校正一次。
        const current = this.activePlanByProject[projectId];
        if (!current || !plans.some((plan) => plan.id === current)) {
          const fallback = plans.find((plan) => plan.is_default)?.id ?? plans[0]?.id;
          if (fallback) this.activePlanByProject[projectId] = fallback;
        }
      });
    })();

    this.plansInFlight[projectId] = request;
    try {
      await request;
    } finally {
      delete this.plansInFlight[projectId];
    }
  };

  /** 切计划 = 换一张表：清掉旧计划的派生数据，重新拉这一份的依赖与浮动。 */
  setActivePlan = async (workspaceSlug: string, projectId: string, planId: string) => {
    if (this.getActivePlanId(projectId) === planId) return;
    runInAction(() => {
      this.activePlanByProject[projectId] = planId;
      this.planByProject[projectId] = emptyState();
    });
    await this.fetchPlan(workspaceSlug, projectId, true);
    // 行集合也变了：让甘特按新的 plan 重新取工作项。
    this.bumpVersion();
  };

  createPlan = async (workspaceSlug: string, projectId: string, data: TProjectPlanWritePayload) => {
    const plan = await planService.createPlan(workspaceSlug, projectId, data);
    await this.fetchPlans(workspaceSlug, projectId, true);
    if (plan?.id) {
      await this.setActivePlan(workspaceSlug, projectId, plan.id);
    }
    return plan;
  };

  renamePlan = async (workspaceSlug: string, projectId: string, planId: string, name: string) => {
    await planService.updatePlan(workspaceSlug, projectId, planId, { name });
    await this.fetchPlans(workspaceSlug, projectId, true);
  };

  deletePlan = async (workspaceSlug: string, projectId: string, planId: string) => {
    await planService.deletePlan(workspaceSlug, projectId, planId);
    const remaining = this.getPlans(projectId).filter((plan) => plan.id !== planId);
    runInAction(() => {
      if (this.activePlanByProject[projectId] === planId) {
        const fallback = remaining.find((plan) => plan.is_default)?.id ?? remaining[0]?.id;
        if (fallback) this.activePlanByProject[projectId] = fallback;
      }
      this.planByProject[projectId] = emptyState();
    });
    await this.fetchPlans(workspaceSlug, projectId, true);
    await this.fetchPlan(workspaceSlug, projectId, true);
    this.bumpVersion();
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

  getOutline = (projectId: string, sequenceId: number) =>
    this.planByProject[projectId]?.outline?.[String(sequenceId)] ?? "";

  getConstraint = (projectId: string, sequenceId: number): TPlanConstraint =>
    this.planByProject[projectId]?.constraints?.[String(sequenceId)] === "SNET" ? "SNET" : "ASAP";

  getTaskMode = (projectId: string, sequenceId: number): TPlanTaskMode =>
    this.planByProject[projectId]?.modes?.[String(sequenceId)] === "MANUAL" ? "MANUAL" : "AUTO";

  getMilestone = (projectId: string, sequenceId: number): boolean =>
    this.planByProject[projectId]?.milestones?.[String(sequenceId)] === true;

  /** 关键任务（浮动 0 天）：甘特条标红读这里；汇总行、手动行、无日期的行恒为 false。 */
  isCritical = (projectId: string, sequenceId: number): boolean =>
    this.planByProject[projectId]?.metrics?.[String(sequenceId)]?.critical === true;

  getTotalSlack = (projectId: string, sequenceId: number): number | null =>
    this.planByProject[projectId]?.metrics?.[String(sequenceId)]?.total_slack_days ?? null;

  getDuration = (projectId: string, sequenceId: number): number | null =>
    this.planByProject[projectId]?.metrics?.[String(sequenceId)]?.duration_days ?? null;

  setMilestone = (workspaceSlug: string, projectId: string, issueId: string, isMilestone: boolean) =>
    this.write<IPlanMilestoneResult>(workspaceSlug, projectId, (planVersion) =>
      planService.updateMilestone(workspaceSlug, projectId, issueId, isMilestone, planVersion)
    ).then((result) => {
      runInAction(() => {
        this.ensureState(projectId).milestones = result?.milestones ?? {};
      });
      return result;
    });

  /** 改工期：服务端保持开始日、重算完成日并顺延后置，返回的 changes 由 write 通道写回缓存。 */
  setDuration = (workspaceSlug: string, projectId: string, issueId: string, durationDays: number) =>
    this.write<IPlanDurationResult>(workspaceSlug, projectId, (planVersion) =>
      planService.updateDuration(workspaceSlug, projectId, issueId, durationDays, planVersion)
    );

  getConflicts = (projectId: string) => this.planByProject[projectId]?.conflicts ?? [];

  getConflictForSequence = (projectId: string, sequenceId: number) =>
    this.getConflicts(projectId).find((conflict) => conflict.task_id === sequenceId) ?? null;

  isDependencyConflicted = (projectId: string, dependencyId: string) =>
    this.getConflicts(projectId).some((conflict) => conflict.link?.id === dependencyId);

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
      const response = await planService.getDependencies(workspaceSlug, projectId, this.getActivePlanId(projectId));
      runInAction(() => {
        state.dependencies = response.dependencies ?? [];
        state.expressions = response.expressions ?? {};
        state.outline = response.outline ?? {};
        state.constraints = response.constraints ?? {};
        state.modes = response.modes ?? {};
        state.milestones = response.milestones ?? {};
        state.metrics = response.metrics ?? {};
        state.version = response.version ?? state.version;
        state.loaded = true;
        state.loading = false;
      });
    } catch {
      // 拉取失败不能把已有计划清空：网络抖一下不该让连线、前置任务和 WBS 全部消失。
      // 首次加载失败才标记 loaded（空计划是合法状态），之后保持上一份数据。
      runInAction(() => {
        if (!state.loaded) {
          state.loaded = true;
        }
        state.loading = false;
      });
    }
  };

  /**
   * 服务端重排的结果直接写回工作项缓存。
   *
   * 这里刻意不重取列表：`fetchIssues` 的第一步就是 `clear()` + `loader = "init-loader"`，
   * 整张甘特会掉进骨架屏、行区重建、滚动位置和展开状态一起丢——观感就是拖完一下"闪一下、画面被切换"。
   * 重排只改日期，逐条 patch 缓存比重新拉整页便宜得多，也不会打断用户的视线。
   */
  private applyChangesToIssues(changes: IPlanChange[] | undefined | null) {
    if (!changes?.length) return;
    const issueStore = this.rootStore.issue?.issues;
    if (!issueStore) return;

    // 引擎只认 sequence_id（后端的主键编号），前端缓存按 issue.id 存，先翻一张表。
    const issueIdBySequence: Record<number, string> = {};
    Object.values(issueStore.issuesMap ?? {}).forEach((issue) => {
      if (issue?.sequence_id === undefined || issue?.sequence_id === null) return;
      issueIdBySequence[issue.sequence_id] = issue.id;
    });

    runInAction(() => {
      changes.forEach((change) => {
        const issueId = issueIdBySequence[change.task_id];
        if (!issueId) return;
        issueStore.updateIssue(issueId, {
          start_date: change.new_start,
          target_date: change.new_finish,
        } as Parameters<typeof issueStore.updateIssue>[1]);
      });
    });
  }

  /** Shared write path: send the lock token, refresh on success, resync on a stale token. */
  private async write<T extends { version?: number; changes?: unknown[]; conflicts?: IPlanConflict[] }>(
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
      runInAction(() => {
        // 冲突只在本次写入内有效：红线、左栏红字和 toast 都读这一份。
        state.conflicts = result?.conflicts ?? [];
      });
      if (result?.changes?.length) {
        this.applyChangesToIssues(result.changes as IPlanChange[]);
        this.bumpVersion();
      }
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

  updateDependency = (
    workspaceSlug: string,
    projectId: string,
    dependencyId: string,
    payload: IPlanDependencyUpdatePayload
  ) =>
    this.write<IPlanDependencyWriteResult>(workspaceSlug, projectId, (planVersion) =>
      planService.updateDependency(workspaceSlug, projectId, dependencyId, {
        ...payload,
        plan_version: planVersion,
      } as IPlanDependencyUpdatePayload)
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

  setPlanVersion = (projectId: string, version: number) => {
    runInAction(() => {
      this.ensureState(projectId).version = version;
    });
  };

  /** 锁／解锁一个工作项的开始日：SNET 的锚点就是它当前的开始日期。 */
  setConstraint = (workspaceSlug: string, projectId: string, issueId: string, constraint: TPlanConstraint) =>
    this.write<IPlanConstraintResult>(workspaceSlug, projectId, (planVersion) =>
      planService.updateConstraint(workspaceSlug, projectId, issueId, constraint, planVersion)
    ).then((result) => {
      runInAction(() => {
        this.ensureState(projectId).constraints = result?.constraints ?? {};
      });
      return result;
    });

  /**
   * 切一行的计划模式（AUTO｜MANUAL）：手动计划的行保留人填的日期，引擎只提示不推动。
   */
  setTaskMode = (workspaceSlug: string, projectId: string, issueId: string, taskMode: TPlanTaskMode) =>
    this.write<IPlanTaskModeResult>(workspaceSlug, projectId, (planVersion) =>
      planService.updateTaskMode(workspaceSlug, projectId, issueId, taskMode, planVersion)
    ).then((result) => {
      runInAction(() => {
        this.ensureState(projectId).modes = result?.modes ?? {};
      });
      return result;
    });

  /**
   * 拖工期后的重算：走同一条 write 通道，带上锁令牌并采纳返回版本。
   * 默认不拉早（与 §26.5 一致），整项目重排才传 pull=true。
   * 必须带上当前激活计划：项目有多份计划时，不带 plan_id 会重算默认的内部计划。
   */
  recalculate = (workspaceSlug: string, projectId: string, pull = false) =>
    this.write<IPlanResult>(workspaceSlug, projectId, (planVersion) =>
      planService.recalculate(workspaceSlug, projectId, {
        planVersion,
        pull,
        planId: this.getActivePlanId(projectId),
      })
    );

  undoBatch = async (workspaceSlug: string, projectId: string, batchId: string) => {
    // 带上锁令牌：批次之后如果有人改过日期，后端返回 409 + 冲突清单，不会把编辑悄悄盖掉。
    const planVersion = this.planByProject[projectId]?.version ?? 0;
    const result = await planService.undoBatch(
      workspaceSlug,
      projectId,
      batchId,
      planVersion,
      this.getActivePlanId(projectId)
    );
    runInAction(() => {
      this.ensureState(projectId).version = result.version;
    });
    // 撤销回滚的日期由后端随响应带回，就地改缓存，别为了几个日期把整页列表重取一遍。
    this.applyChangesToIssues(result.changes as IPlanChange[] | undefined);
    await this.fetchPlan(workspaceSlug, projectId, true);
    await this.fetchBatches(workspaceSlug, projectId, true);
    this.bumpVersion();
  };

  getBatches = (projectId: string) => this.planByProject[projectId]?.batches ?? [];

  /** 抽屉打开时才拉：不打开「变更记录」的项目不该多一次请求。 */
  fetchBatches = async (workspaceSlug: string, projectId: string, force = false) => {
    const state = this.ensureState(projectId);
    if (!force && state.batchesLoaded) return;
    const response = await planService.getBatches(workspaceSlug, projectId, this.getActivePlanId(projectId));
    runInAction(() => {
      const next = this.ensureState(projectId);
      next.batches = response?.batches ?? [];
      next.batchesLoaded = true;
    });
  };

  getHealth = (projectId: string) => this.planByProject[projectId]?.health ?? null;

  /** 体检不缓存：它读的是当前库里的日期，缓存一份旧的没有意义。 */
  fetchHealth = async (workspaceSlug: string, projectId: string) => {
    const response = await planService.getHealth(workspaceSlug, projectId, this.getActivePlanId(projectId));
    runInAction(() => {
      this.ensureState(projectId).health = response ?? null;
    });
  };

  getFields = (projectId: string) => this.planByProject[projectId]?.fields ?? [];

  getColumns = (projectId: string) => this.planByProject[projectId]?.columns ?? [];

  getFieldValue = (projectId: string, issueId: string, fieldId: string) =>
    this.planByProject[projectId]?.fieldValues?.[issueId]?.[fieldId] ?? null;

  /** 字段定义 + 列布局一次拉齐：左栏表头与行都依赖这两份数据。 */
  fetchFieldLibrary = async (workspaceSlug: string, projectId: string, force = false) => {
    const state = this.ensureState(projectId);
    if (!force && state.fields.length > 0 && state.columns.length > 0) return;
    const inFlight = this.fieldLibraryInFlight[projectId];
    if (inFlight) return inFlight;

    const request = (async () => {
      const [fieldResponse, columnResponse] = await Promise.all([
        planService.getFields(workspaceSlug, projectId),
        planService.getColumns(workspaceSlug, projectId),
      ]);

      runInAction(() => {
        state.fields = fieldResponse.fields ?? [];
        state.columns = columnResponse.columns ?? [];
      });
    })();

    this.fieldLibraryInFlight[projectId] = request;
    try {
      await request;
    } finally {
      delete this.fieldLibraryInFlight[projectId];
    }
  };

  fetchFieldValues = async (workspaceSlug: string, projectId: string, issueIds: string[]) => {
    if (!issueIds.length) return;
    const state = this.ensureState(projectId);
    const response = await planService.getFieldValues(workspaceSlug, projectId, issueIds);
    runInAction(() => {
      state.fieldValues = { ...state.fieldValues, ...(response.values ?? {}) };
    });
  };

  createField = async (
    workspaceSlug: string,
    projectId: string,
    data: { name: string; field_type: TCustomFieldType; options?: string[] }
  ) => {
    const field = await planService.createField(workspaceSlug, projectId, data);
    await this.fetchFieldLibrary(workspaceSlug, projectId, true);
    return field;
  };

  updateField = async (
    workspaceSlug: string,
    projectId: string,
    fieldId: string,
    data: Partial<{ name: string; width: number; options: string[]; show_in_gantt: boolean }>
  ) => {
    await planService.updateField(workspaceSlug, projectId, fieldId, data);
    await this.fetchFieldLibrary(workspaceSlug, projectId, true);
  };

  deleteField = async (workspaceSlug: string, projectId: string, fieldId: string) => {
    const state = this.ensureState(projectId);
    await planService.deleteField(workspaceSlug, projectId, fieldId);
    const remaining = state.columns.filter((column) => column.key !== `field:${fieldId}`);
    if (remaining.length !== state.columns.length) {
      await planService.saveColumns(workspaceSlug, projectId, remaining);
    }
    await this.fetchFieldLibrary(workspaceSlug, projectId, true);
  };

  setFieldValue = async (
    workspaceSlug: string,
    projectId: string,
    issueId: string,
    fieldId: string,
    value: unknown
  ) => {
    const state = this.ensureState(projectId);
    const previous = state.fieldValues?.[issueId]?.[fieldId] ?? null;

    // 乐观写入：输入即生效，失败回滚并抛给调用方提示。
    runInAction(() => {
      state.fieldValues = {
        ...state.fieldValues,
        [issueId]: { ...(state.fieldValues?.[issueId] ?? {}), [fieldId]: value },
      };
    });

    try {
      const response = await planService.setFieldValue(workspaceSlug, projectId, {
        issue_id: issueId,
        field_id: fieldId,
        value,
      });
      runInAction(() => {
        state.fieldValues = {
          ...state.fieldValues,
          [issueId]: { ...(state.fieldValues?.[issueId] ?? {}), [fieldId]: response.value },
        };
      });
    } catch (error) {
      runInAction(() => {
        state.fieldValues = {
          ...state.fieldValues,
          [issueId]: { ...(state.fieldValues?.[issueId] ?? {}), [fieldId]: previous },
        };
      });
      throw error;
    }
  };

  patchColumnWidth = (projectId: string, key: string, width: number) => {
    const state = this.ensureState(projectId);
    runInAction(() => {
      state.columns = state.columns.map((column) => (column.key === key ? { ...column, width } : column));
    });
  };

  saveColumns = async (workspaceSlug: string, projectId: string, columns: IPlanColumn[]) => {
    const state = this.ensureState(projectId);
    const previous = state.columns;
    runInAction(() => {
      state.columns = columns;
    });
    try {
      const response = await planService.saveColumns(workspaceSlug, projectId, columns);
      runInAction(() => {
        state.columns = response.columns ?? columns;
      });
    } catch (error) {
      runInAction(() => {
        state.columns = previous;
      });
      throw error;
    }
  };
}
