/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TCustomerStage } from "@plane/types";

export type TCustomerStageOption = {
  key: TCustomerStage;
  labelTranslationKey: string;
};

export const CUSTOMER_STAGE_OPTIONS: TCustomerStageOption[] = [
  { key: "prospect", labelTranslationKey: "customer.stage.prospect" },
  { key: "active", labelTranslationKey: "customer.stage.active" },
  { key: "paused", labelTranslationKey: "customer.stage.paused" },
  { key: "closed", labelTranslationKey: "customer.stage.closed" },
];

export const CUSTOMER_STAGE_LABELS: Record<TCustomerStage, string> = {
  prospect: "customer.stage.prospect",
  active: "customer.stage.active",
  paused: "customer.stage.paused",
  closed: "customer.stage.closed",
};

export const CUSTOMER_TABS = ["overview", "work_items", "projects", "pages", "wiki"] as const;
export type TCustomerTab = (typeof CUSTOMER_TABS)[number];
