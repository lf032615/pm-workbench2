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

/** 去掉连续重复点：零长度的腿会让圆角退化成直角，这是「一半倒角一半直角」的根因。 */
const dedupe = (points: TPoint[]) => {
  const out: TPoint[] = [];
  points.forEach((point) => {
    const last = out[out.length - 1];
    if (!last || Math.abs(last.x - point.x) > 0.01 || Math.abs(last.y - point.y) > 0.01) out.push(point);
  });
  return out;
};

/**
 * 一条折线共用**同一个**圆角半径：取所有拐角里最紧的那个。
 * 逐拐角各算各的半径时，短腿那一头会被压成 1px 圆角，看上去就是「一头倒角、一头直角」。
 */
const uniformRadius = (points: TPoint[]) => {
  let radius = CORNER;
  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const inLength = Math.hypot(current.x - previous.x, current.y - previous.y);
    const outLength = Math.hypot(next.x - current.x, next.y - current.y);
    radius = Math.min(radius, inLength / 2, outLength / 2);
  }
  return Math.max(0, radius);
};

/**
 * Rounded orthogonal path: every corner is cut with the same quadratic radius, so a link never
 * shows one rounded end and one hard right angle. When the geometry is too tight for even a 1px
 * radius, the whole line falls back to plain corners (again uniform).
 */
export const buildPath = (rawPoints: TPoint[]) => {
  const points = dedupe(rawPoints);
  if (points.length < 2) return "";

  let path = `M ${points[0].x} ${points[0].y}`;

  if (points.length === 2) return `${path} L ${points[1].x} ${points[1].y}`;

  const radius = uniformRadius(points);
  if (radius < 1) {
    points.slice(1).forEach((point) => {
      path += ` L ${point.x} ${point.y}`;
    });
    return path;
  }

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
 * 前置取「离开条的那条边」，后置取「进入条的那条边」，所以两边都不会从条内部穿过去。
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

  // 先朝条的**外侧**走一小段，再在两条之间的空档里竖向走，最后从外侧回到后置的边——
  // 这样线永远不贴着条自己的边跑，也不会从后置条的内部穿出来。
  const stubX = startX + (fromLeft ? -1 : 1) * STUB;
  const approachX = endX + (toLeft ? -1 : 1) * STUB;

  // 两条的左右端几乎对齐时，两条竖线会落在同一个 x 上。合并成一条，避免多一段零长横线。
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
