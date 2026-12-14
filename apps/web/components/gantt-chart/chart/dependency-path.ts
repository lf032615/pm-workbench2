/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TPlanRelationType } from "@plane/types";

export const STUB = 14;
export const CORNER = 7;
export const PORT_OFFSET = 9;
export const PORT_RADIUS = 4;
export const CHIP_SIZE = 18;

export type TPortEnd = "start" | "end";

export type TBarBox = {
  blockId: string;
  issueId: string;
  sequenceId: number;
  left: number;
  right: number;
  centerY: number;
};

export type TPoint = { x: number; y: number };

/**
 * Rounded orthogonal path: every corner is cut with a quadratic curve, so links never turn at a
 * hard right angle. Degenerate corners (shorter than the radius) fall back to a straight line.
 */
export const buildPath = (points: TPoint[]) => {
  if (points.length < 2) return "";

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];

    if (index === points.length - 1) {
      path += ` L ${current.x} ${current.y}`;
      continue;
    }

    const next = points[index + 1];
    const inLength = Math.hypot(current.x - previous.x, current.y - previous.y);
    const outLength = Math.hypot(next.x - current.x, next.y - current.y);

    if (inLength === 0 || outLength === 0) {
      path += ` L ${current.x} ${current.y}`;
      continue;
    }

    const radius = Math.min(CORNER, inLength / 2, outLength / 2);
    const before = {
      x: current.x - ((current.x - previous.x) / inLength) * radius,
      y: current.y - ((current.y - previous.y) / inLength) * radius,
    };
    const after = {
      x: current.x + ((next.x - current.x) / outLength) * radius,
      y: current.y + ((next.y - current.y) / outLength) * radius,
    };

    path += ` L ${before.x} ${before.y} Q ${current.x} ${current.y} ${after.x} ${after.y}`;
  }

  return path;
};

/**
 * Anchor points follow the relation type, which is what keeps SS/SF from hanging off the wrong edge:
 * FS finish → start, SS start → start, FF finish → finish, SF start → finish.
 */
export const relationAnchors = (source: TBarBox, target: TBarBox, relation: TPlanRelationType) => {
  const fromLeft = relation === "SS" || relation === "SF";
  const toLeft = relation === "FS" || relation === "SS";

  return {
    startX: fromLeft ? source.left : source.right,
    endX: toLeft ? target.left : target.right,
    fromLeft,
    toLeft,
  };
};

export const relationPath = (source: TBarBox, target: TBarBox, relation: TPlanRelationType) => {
  const { startX, endX, fromLeft, toLeft } = relationAnchors(source, target, relation);

  // Stub outward from both bars first, then travel vertically in the gutter, so the line never
  // runs along a bar's own edge.
  const stubX = startX + (fromLeft ? -1 : 1) * STUB;
  const approachX = endX + (toLeft ? -1 : 1) * STUB;

  // 两条条的左右端几乎对齐时，stub 与 approach 会落在同一个 x 上。保留两个点会生成一段零长横线，
  // buildPath 拿 outLength = 0 会把圆角退化成直角——这正是「一半倒角一半直角」的来源。合并成一条竖线。
  const points =
    Math.abs(stubX - approachX) < 1
      ? [
          { x: startX, y: source.centerY },
          { x: stubX, y: source.centerY },
          { x: stubX, y: target.centerY },
          { x: endX, y: target.centerY },
        ]
      : [
          { x: startX, y: source.centerY },
          { x: stubX, y: source.centerY },
          { x: stubX, y: target.centerY },
          { x: approachX, y: target.centerY },
          { x: endX, y: target.centerY },
        ];

  return buildPath(points);
};

/** Which relation a drop produces, given the port it started from and the half of the target bar it landed on. */
export const relationFromDrop = (port: TPortEnd, droppedOnLeftHalf: boolean): TPlanRelationType => {
  if (port === "end") return droppedOnLeftHalf ? "FS" : "FF";
  return droppedOnLeftHalf ? "SS" : "SF";
};
