/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { ReactNode } from "react";
import { cn } from "@plane/utils";

type Props = {
  label: ReactNode;
  /** Muted line under the control. */
  hint?: ReactNode;
  children: ReactNode;
  /** Applied to the label column, e.g. a wider box for a two-line label. */
  labelClassName?: string;
};

/**
 * One form row in the calendar dialogs: a fixed-width label column and the control beside it,
 * mirroring the work item property rows instead of stacking label above input.
 */
export function CalendarFormRow(props: Props) {
  const { label, hint, children, labelClassName } = props;

  return (
    <div className="flex items-start gap-3">
      <span className={cn("w-32 shrink-0 pt-2 text-body-xs-medium text-secondary", labelClassName)}>{label}</span>
      <div className="min-w-0 flex-1">
        {children}
        {hint && <div className="mt-1.5 text-caption-sm-regular text-tertiary">{hint}</div>}
      </div>
    </div>
  );
}
