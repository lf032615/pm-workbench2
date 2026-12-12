/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { action, makeObservable, observable, runInAction } from "mobx";
// store
import type { RootStore } from "@/store/root.store";

/**
 * Shared state for the MS Project style planning layer.
 *
 * `version` is a refresh token, not data: the gantt writes through the plan API, the API reschedules
 * server-side, and every view that shows dates (gantt, list, kanban) subscribes to `version` and
 * refetches. Keeping it here avoids the plan layer reaching into issue stores it does not own.
 */
export interface IPlanStore {
  version: number;
  bumpVersion: () => void;
  reset: () => void;
}

export class ProjectPlanStore implements IPlanStore {
  version = 0;
  rootStore: RootStore;

  constructor(_rootStore: RootStore) {
    makeObservable(this, {
      version: observable.ref,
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
    });
  };
}
