/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useContext } from "react";
// mobx store
import { StoreContext } from "@/lib/store-context";
// types
import type { IProjectCalendarStore } from "@/store/project-calendar.store";

export const useProjectCalendar = (): IProjectCalendarStore => {
  const context = useContext(StoreContext);
  if (context === undefined) throw new Error("useProjectCalendar must be used within StoreProvider");
  return context.projectCalendars;
};
