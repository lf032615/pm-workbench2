# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""MS Project XML（MSPDI）导入：解析 → 落到 Issue / IssueScheduleDependency。

只做「读进来」这一半，规则与导出严格对称：

* 层级按 ``OutlineLevel`` 恢复，父行（``Summary=1``）不写日期，交给引擎汇总；
* ``Milestone=1`` 转成本项目的里程碑任务类型（零工期菱形），不是 Milestone 外键；
* ``Manual=1`` 转成手动计划，日期原样保留，引擎不推；
* 前置关系按 ``Type``（FF=0/FS=1/SF=2/SS=3）与 ``LinkLag``（单位 1/10 分钟、480 分钟/天）还原；
* 日期只取到日：MS Project 的 08:00/17:00 时刻在日精度模型里没有意义。

解析器不碰数据库，写入由视图负责，这样 `dry_run` 能只回预览。
"""

from datetime import datetime
from xml.etree import ElementTree

NS = "{http://schemas.microsoft.com/project}"
RELATION_BY_CODE = {0: "FF", 1: "FS", 2: "SF", 3: "SS"}
MINUTES_PER_DAY = 480
LINK_LAG_UNITS_PER_DAY = MINUTES_PER_DAY * 10
# MSPDI 的 ConstraintType：只有「越早越好」和「不得早于」进我们的模型，其余按不锁处理。
CONSTRAINT_ASAP_CODE = 0
CONSTRAINT_SNET_CODE = 4


class MspdiImportError(Exception):
    """XML 形状不对，或者不是 MS Project 导出的文件。"""


def _text(node, tag, default=None):
    if node is None:
        return default
    found = node.find(f"{NS}{tag}")
    if found is None or found.text is None:
        return default
    return found.text.strip()


def _flag(node, tag):
    return _text(node, tag, "0") in ("1", "true", "True")


def _int(node, tag, default=0):
    raw = _text(node, tag)
    if raw is None:
        return default
    try:
        return int(float(raw))
    except ValueError:
        return default


def _day(value):
    """``2026-01-05T08:00:00`` → ``date(2026, 1, 5)``；没有值就 None。"""

    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "")[:19]).date()
    except ValueError:
        try:
            return datetime.fromisoformat(value[:10]).date()
        except ValueError:
            return None


def _lag_days(link):
    units = _int(link, "LinkLag")
    if units == 0:
        return 0
    # LagFormat 7 = 天；其余（3=分钟、5=小时…）按分钟折算，保证至少不失真。
    lag_format = _int(link, "LagFormat", 7)
    if lag_format == 7:
        return int(units / LINK_LAG_UNITS_PER_DAY) or (1 if units > 0 else -1)
    return int(units / MINUTES_PER_DAY) or (1 if units > 0 else -1)


def parse_mspdi(payload):
    """把 MSPDI 的 ``<Tasks>`` 读成一张平坦的表，保留层级与前置关系。"""

    if isinstance(payload, str):
        payload = payload.encode("utf-8")

    try:
        root = ElementTree.fromstring(payload)
    except ElementTree.ParseError as exception:
        raise MspdiImportError("文件不是合法的 XML") from exception

    tasks_node = root.find(f"{NS}Tasks") or root.find("Tasks")
    if tasks_node is None:
        raise MspdiImportError("这个 XML 里没有 <Tasks>，看起来不是 MS Project 导出的计划")

    rows = []
    for task in tasks_node.findall(f"{NS}Task") or tasks_node.findall("Task"):
        uid = _int(task, "UID")
        # 项目摘要行（ID=0 / IsNull=1）不是任务
        if uid == 0 or _flag(task, "IsNull"):
            continue
        name = _text(task, "Name", "") or "(未命名)"
        summary = _flag(task, "Summary")
        milestone = _flag(task, "Milestone")

        predecessors = []
        for link in task.findall(f"{NS}PredecessorLink") or task.findall("PredecessorLink"):
            predecessor_uid = _int(link, "PredecessorUID")
            if not predecessor_uid:
                continue
            predecessors.append(
                {
                    "uid": predecessor_uid,
                    "relation_type": RELATION_BY_CODE.get(_int(link, "Type", 1), "FS"),
                    "lag_days": _lag_days(link),
                }
            )

        rows.append(
            {
                "uid": uid,
                "name": name,
                "level": max(_int(task, "OutlineLevel", 1), 1),
                "summary": summary,
                "milestone": milestone,
                "manual": _flag(task, "Manual"),
                "start": None if summary else _day(_text(task, "Start")),
                "finish": None if summary else _day(_text(task, "Finish")),
                "constraint": "SNET" if _int(task, "ConstraintType") == CONSTRAINT_SNET_CODE else "ASAP",
                "predecessors": predecessors,
            }
        )

    if not rows:
        raise MspdiImportError("这个 XML 里没有可导入的任务行")
    return rows


def build_tree(rows):
    """按 ``OutlineLevel`` 恢复父子关系，返回 ``uid -> parent_uid``。"""

    parents = {}
    stack = []
    for row in rows:
        level = row["level"]
        while stack and stack[-1][0] >= level:
            stack.pop()
        parents[row["uid"]] = stack[-1][1] if stack else None
        stack.append((level, row["uid"]))
    return parents


def summarise(rows):
    """给 ``dry_run`` 用的规模摘要：多少行、多少汇总、多少里程碑、多少连线。"""

    return {
        "tasks": len(rows),
        "summaries": sum(1 for row in rows if row["summary"]),
        "milestones": sum(1 for row in rows if row["milestone"]),
        "manual": sum(1 for row in rows if row["manual"]),
        "links": sum(len(row["predecessors"]) for row in rows),
        "preview": [
            {
                "name": row["name"],
                "level": row["level"],
                "summary": row["summary"],
                "milestone": row["milestone"],
                "start": row["start"].isoformat() if row["start"] else None,
                "finish": row["finish"].isoformat() if row["finish"] else None,
            }
            for row in rows[:20]
        ],
    }