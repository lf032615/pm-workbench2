/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { IGanttBarCalendarSegment, TCalendarRangeSegment } from "@plane/types";

/**
 * Below this day width a single day is too narrow to read as a day (quarter view is 5px, month 20px,
 * week 60px), so the calendar is left out of the bar instead of turning it into confetti.
 */
export const MIN_CALENDAR_DAY_WIDTH = 12;

type ClipParams = {
  /** Width of one day in chart pixels */
  dayWidth: number;
  /** Bar left edge, in chart pixels */
  blockLeft: number;
  /** Bar width, in chart pixels */
  blockWidth: number;
};

/**
 * Cuts the calendar ranges down to the part that falls inside one bar and converts them to bar-local
 * pixels, so a segment can never spill over the rounded ends or onto a neighbouring date.
 */
export const getBarCalendarSegments = (
  ranges: TCalendarRangeSegment[],
  { dayWidth, blockLeft, blockWidth }: ClipParams
): IGanttBarCalendarSegment[] => {
  if (!dayWidth || dayWidth < MIN_CALENDAR_DAY_WIDTH || blockWidth <= 0) return [];

  const blockRight = blockLeft + blockWidth;
  const segments: IGanttBarCalendarSegment[] = [];

  ranges.forEach((range) => {
    // Plain working days keep the bar's own state colour, so there is nothing to draw
    if (range.working && range.origin === "working_days") return;

    const rangeLeft = range.index * dayWidth;
    const rangeRight = (range.index + range.span) * dayWidth;
    const left = Math.max(rangeLeft, blockLeft);
    const right = Math.min(rangeRight, blockRight);
    // Sub-pixel slivers read as an artefact, not as a day
    if (right - left < 0.5) return;

    segments.push({
      key: `${range.index}-${range.span}-${range.origin}-${range.name ?? ""}`,
      left: left - blockLeft,
      width: right - left,
      working: range.working,
      origin: range.origin,
      name: range.name,
    });
  });

  return segments;
};

type Props = {
  /** Segments already clipped to the bar, in bar-local pixels */
  segments: IGanttBarCalendarSegment[];
};

/**
 * Draws the calendar inside a bar. It is a background layer only: the bar shell keeps handling
 * clicks, the popover and the resize handles, so nothing here takes pointer events.
 */
export const GanttBarCalendarSegments = ({ segments }: Props) => {
  if (!segments.length) return null;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[1] overflow-hidden rounded-sm">
      {/* Non-working runs replace the bar colour with Plane's weekend token, so the gap is unambiguous on every theme */}
      {segments
        .filter((segment) => !segment.working)
        .map((segment) => (
          <div
            key={`off-${segment.key}`}
            className="absolute inset-y-0 bg-layer-1"
            style={{ left: `${segment.left}px`, width: `${segment.width}px` }}
          />
        ))}
      {/* Make-up days stay working; a thin marker is enough to read them */}
      {segments
        .filter((segment) => segment.working && segment.origin === "exception")
        .map((segment) => (
          <div
            key={`makeup-${segment.key}`}
            className="absolute bottom-0 h-0.5 bg-info-primary"
            style={{ left: `${segment.left}px`, width: `${segment.width}px` }}
          />
        ))}
    </div>
  );
};
