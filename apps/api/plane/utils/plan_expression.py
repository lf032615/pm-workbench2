# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Parse the predecessor expression shown in the gantt left column.

The left column uses the same shorthand MS Project users type into the
"Predecessors" cell, restricted to day precision:

    expression := term (separator term)*
    term       := <issue sequence id><relation type>[<sign><working days>"D"]
    separator  := ","  ";"  "，"  "；"  whitespace
    type       := FS | SS | FF | SF   (a bare id means FS with no lag)

Examples::

    "3FS+2D"        -> [Predecessor(3, "FS", 2)]
    "12SS-1D"       -> [Predecessor(12, "SS", -1)]
    "3FS+2D,5SS"    -> [Predecessor(3, "FS", 2), Predecessor(5, "SS", 0)]
    "7"             -> [Predecessor(7, "FS", 0)]

Only integer working days are accepted: hour based lags and elapsed-day lags
are intentionally rejected so the value round-trips through MSPDI as
``LinkLag = lag_days * 480 * 10`` without loss.
"""

# Python imports
import re
from dataclasses import dataclass

RELATION_TYPES = ("FS", "SS", "FF", "SF")
DEFAULT_RELATION_TYPE = "FS"
DEFAULT_LAG_DAYS = 0

TERM_PATTERN = re.compile(
    r"^(?P<sequence>\d+)\s*(?P<relation>FS|SS|FF|SF)?\s*(?:(?P<sign>[+-])\s*(?P<lag>\d+)\s*[Dd])?$",
    re.IGNORECASE,
)
# Same grammar, but allows spaces inside a clause so "3fs + 2d" stays one term.
TERM_SCAN = re.compile(
    r"\d+\s*(?:FS|SS|FF|SF)?\s*(?:[+-]\s*\d+\s*[Dd])?",
    re.IGNORECASE,
)
SEPARATORS = " \t\r\n,;，；"


class PlanExpressionError(ValueError):
    """Raised when a predecessor expression cannot be understood."""


@dataclass(frozen=True)
class Predecessor:
    """One predecessor clause: which work item, which relation, which lag."""

    sequence_id: int
    relation_type: str = DEFAULT_RELATION_TYPE
    lag_days: int = DEFAULT_LAG_DAYS

    def format(self):
        lag = ""
        if self.lag_days:
            lag = f"{'+' if self.lag_days > 0 else '-'}{abs(self.lag_days)}D"
        return f"{self.sequence_id}{self.relation_type}{lag}"


def parse_expression(expression, allowed_sequence_ids=None):
    """Turn ``"3FS+2D,5SS"`` into a list of :class:`Predecessor`.

    ``allowed_sequence_ids`` is an optional iterable used to reject references to
    work items that are not part of the project being edited. A work item that
    appears twice keeps the last clause, mirroring "typing over" a value.
    """

    if expression is None:
        return []

    text = str(expression).strip()
    if not text:
        return []

    allowed = set(allowed_sequence_ids) if allowed_sequence_ids is not None else None
    parsed = {}

    terms = []
    cursor = 0
    for match in TERM_SCAN.finditer(text):
        if text[cursor : match.start()].strip(SEPARATORS):
            raise PlanExpressionError(f"无法识别的前置条件：{text[cursor:].strip(SEPARATORS)}（示例：3FS+2D）")
        terms.append(match.group())
        cursor = match.end()

    leftover = text[cursor:].strip(SEPARATORS)
    if leftover:
        raise PlanExpressionError(f"无法识别的前置条件：{leftover}（示例：3FS+2D）")

    for raw_term in terms:
        match = TERM_PATTERN.match(raw_term.strip())
        if not match:
            raise PlanExpressionError(f"无法识别的前置条件：{raw_term}（示例：3FS+2D）")

        sequence_id = int(match.group("sequence"))
        if sequence_id <= 0:
            raise PlanExpressionError(f"工作项编号必须为正整数：{raw_term}")

        relation_type = (match.group("relation") or DEFAULT_RELATION_TYPE).upper()
        if relation_type not in RELATION_TYPES:
            raise PlanExpressionError(f"不支持的依赖类型：{relation_type}（可用 FS／SS／FF／SF）")

        lag_days = int(match.group("lag") or 0)
        if (match.group("sign") or "+") == "-":
            lag_days = -lag_days

        if allowed is not None and sequence_id not in allowed:
            raise PlanExpressionError(f"工作项 {sequence_id} 不在当前项目中")

        parsed[sequence_id] = Predecessor(sequence_id, relation_type, lag_days)

    return list(parsed.values())


def format_expression(predecessors):
    """Render predecessors back into the shorthand used by the left column."""

    return ",".join(predecessor.format() for predecessor in predecessors)


def ensure_no_self_reference(predecessors, sequence_id):
    """Reject an expression that makes a work item depend on itself."""

    for predecessor in predecessors:
        if predecessor.sequence_id == sequence_id:
            raise PlanExpressionError("工作项不能依赖自身")
    return predecessors
