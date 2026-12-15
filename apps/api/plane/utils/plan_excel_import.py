# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Excel 计划导入：读固定模板的 .xlsx，产出与 MSPDI 解析器完全同形的行。

形状对齐 `plan_mspdi_import.parse_mspdi`，所以写入逻辑、试算预览、层级恢复、重算
都能一行不改地共用（`build_tree` / `summarise` 直接复用）。

模板列（表头按名字认，顺序随意，缺列按空处理）：

| 列 | 别名 | 说明 |
| --- | --- | --- |
| WBS 编号 | WBS / 编号 | `1` / `1.2` / `1.2.3`，点数即层级 |
| 名称 | 任务名称 / Name | 必填 |
| 开始 | 开始日期 / Start | 日期或 Excel 日期序列 |
| 完成 | 完成日期 / Finish | 同上 |
| 工期 | 持续时间 / Duration | `5` / `5 天` / `5d`，只在缺一侧日期时用来推另一侧 |
| 前置 | 前置任务 / Predecessors | `3`、`3SS`、`3SS+2`、`2FS,4SS-1` |
| 里程碑 | Milestone | 是/1/true/√ |
| 计划模式 | 模式 / Manual | 手动 / 自动 |
| 约束 | 约束类型 | 「不得早于」= SNET，其余 ASAP |
| 责任人 | 责任角色 / Owner | 按名称匹配已有责任角色，匹配不到就留空 |

刻意不做的事：读公式结果以外的样式、按颜色判定、跨 sheet 合并——那些靠猜，猜错比不做更糟。
"""

import re
from datetime import date, datetime, timedelta
from io import BytesIO

from openpyxl import Workbook, load_workbook

from plane.utils.plan_mspdi_import import MspdiImportError

# 表头别名表：key 是内部字段，value 是可能出现在第一行里的写法（比较前统一小写、去空格）。
HEADERS = {
    "wbs": ("wbs", "wbs编号", "编号", "大纲号", "任务编号"),
    "name": ("名称", "任务名称", "工作项", "工作项名称", "任务", "name", "task"),
    "start": ("开始", "开始日期", "start", "开始时间"),
    "finish": ("完成", "完成日期", "结束", "结束日期", "finish", "end"),
    "duration": ("工期", "持续时间", "duration", "天数"),
    "predecessors": ("前置", "前置任务", "前置关系", "predecessors", "predecessor"),
    "milestone": ("里程碑", "milestone"),
    "mode": ("计划模式", "模式", "manual", "排程模式"),
    "constraint": ("约束", "约束类型", "constraint"),
    "role": ("责任人", "责任角色", "责任岗位", "owner", "role"),
    "level": ("大纲级别", "级别", "层级", "level", "outlinelevel"),
}

# 前置关系文本：`1.2 SS + 3` / `4FS-1` / `7`
_PREDECESSOR = re.compile(r"^\s*(\d+(?:\.\d+)*)\s*(SS|FS|SF|FF)?\s*([+-]?\d+)?\s*$", re.IGNORECASE)
_TRUE_WORDS = {"1", "true", "yes", "y", "是", "√", "✓", "有", "里程碑"}
_MANUAL_WORDS = {"手动", "手动计划", "manual", "m", "fixed"}
_SNET_WORDS = {"不得早于", "snet", "startnoearlierthan", "不早于"}
_DURATION_DAYS = re.compile(r"([\d.]+)")


class ExcelImportError(MspdiImportError):
    """表格形状不对，或者不是计划模板。继承 MSPDI 的异常，视图用一个 except 就能兜住。"""


def build_template():
    """生成一份空模板（表头 + 三行示例），供「下载模板」直接落盘。"""

    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    header = ["WBS 编号", "名称", "开始", "完成", "工期", "前置", "里程碑", "计划模式", "责任人", "约束"]
    sample = [
        ["1", "设计阶段", None, None, None, None, None, None, None, None],
        ["1.1", "结构设计", "2026-01-05", "2026-01-09", "5", None, None, "自动", "结构工程师", None],
        ["1.2", "样机评审", "2026-01-12", "2026-01-12", None, "1.1FS", "是", "自动", "项目经理", None],
    ]

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "计划"
    sheet.append(header)
    for row in sample:
        sheet.append(row)

    for cell in sheet[1]:
        cell.font = Font(bold=True)
        cell.fill = PatternFill("solid", fgColor="F2F2F2")
    for index, _ in enumerate(header, start=1):
        sheet.column_dimensions[get_column_letter(index)].width = 14
    sheet.freeze_panes = "A2"

    buffer = BytesIO()
    workbook.save(buffer)
    workbook.close()
    return buffer.getvalue()


def _normalise(value):
    return re.sub(r"[\s\-_/()（）]", "", str(value or "")).lower()


def _cell_text(value):
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _cell_day(value):
    """日期单元格 / `2026-01-05` / `2026/1/5` → ``date``；认不出就 None。"""

    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value).strip()
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(text[: len(fmt) + 2].strip(), fmt).date()
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(text).date()
    except ValueError:
        return None


def _duration_days(value):
    if value is None or value == "":
        return None
    matched = _DURATION_DAYS.search(str(value))
    if not matched:
        return None
    try:
        days = int(round(float(matched.group(1))))
    except ValueError:
        return None
    return days if days >= 0 else None


def _shift(start, days):
    """从 ``start`` 起数 ``days`` 个工作日（含首日），跳过周末。只做日历无关的粗算。"""

    if days <= 0:
        return start
    cursor = start
    remaining = days - 1
    while remaining > 0:
        cursor += timedelta(days=1)
        if cursor.weekday() < 5:
            remaining -= 1
    return cursor


def _back_shift(finish, days):
    """从 ``finish`` 往回数 ``days`` 个工作日（含末日）。"""

    if days <= 0:
        return finish
    cursor = finish
    remaining = days - 1
    while remaining > 0:
        cursor -= timedelta(days=1)
        if cursor.weekday() < 5:
            remaining -= 1
    return cursor


def _locate_columns(header_row):
    mapping = {}
    for index, cell in enumerate(header_row):
        key = _normalise(cell)
        if not key:
            continue
        for field, aliases in HEADERS.items():
            if field in mapping:
                continue
            if key in {_normalise(alias) for alias in aliases}:
                mapping[field] = index
                break
    return mapping


def _parse_predecessors(text, wbs_to_uid, fallback_uid):
    """把前置列拆成 ``[{uid, relation_type, lag_days}]``；认不出的条目跳过。"""

    raw = str(text or "").strip()
    if not raw:
        return []
    links = []
    for token in re.split(r"[,，;；、\n]", raw):
        token = token.strip()
        if not token:
            continue
        matched = _PREDECESSOR.match(token)
        if not matched:
            continue
        reference, relation, lag = matched.groups()
        uid = wbs_to_uid.get(reference)
        if uid is None and "." not in reference:
            # 纯数字既可能是 WBS「3」也可能是第 3 行；WBS 优先，落不到就按行号兜。
            try:
                uid = int(reference) if int(reference) != fallback_uid else None
            except ValueError:
                uid = None
        if uid is None or uid == fallback_uid:
            continue
        links.append(
            {
                "uid": uid,
                "relation_type": (relation or "FS").upper(),
                "lag_days": int(lag) if lag else 0,
            }
        )
    return links


def parse_excel(payload):
    """读 .xlsx 字节流，返回与 ``parse_mspdi`` 同形的行列表。"""

    # openpyxl 只吃路径或文件对象。视图传进来的是 bytes，包一层 BytesIO（.mpp 之类会在这里炸）。
    stream = payload if hasattr(payload, "read") else BytesIO(payload)
    try:
        workbook = load_workbook(filename=stream, data_only=True)
    except Exception as exception:  # noqa: BLE001 - 任何解析失败都转成用户能读的提示
        raise ExcelImportError(
            "文件打不开，请确认是 .xlsx 格式的 Excel（.mpp 请先另存为 XML 或导出 Excel）"
        ) from exception

    try:
        sheet = workbook[workbook.sheetnames[0]]
        grid = list(sheet.iter_rows(values_only=True))
    finally:
        workbook.close()

    if not grid:
        raise ExcelImportError("这张表是空的")

    header_index = None
    columns = {}
    for index, row in enumerate(grid[:10]):
        candidate = _locate_columns(row)
        if "name" in candidate:
            header_index, columns = index, candidate
            break
    if header_index is None:
        raise ExcelImportError("前 10 行里没有找到「名称」列，请用计划模板（WBS 编号 / 名称 / 开始 / 完成…）")

    records = []
    for row in grid[header_index + 1 :]:
        record = {}
        for field, position in columns.items():
            record[field] = row[position] if position < len(row) else None
        if not _cell_text(record.get("name")):
            continue
        records.append(record)

    if not records:
        raise ExcelImportError("除了表头没有数据行")

    # 第一遍：定层级、编 uid、建 WBS 索引。
    rows = []
    wbs_to_uid = {}
    for index, record in enumerate(records, start=1):
        name = _cell_text(record.get("name"))[:255]
        wbs = _cell_text(record.get("wbs"))
        explicit_level = _cell_text(record.get("level"))
        if wbs and re.fullmatch(r"[\d.]+", wbs):
            level = len([part for part in wbs.split(".") if part]) or 1
        elif explicit_level and explicit_level.isdigit():
            level = max(int(explicit_level), 1)
        else:
            # 没有 WBS 也没有级别：按名称前的缩进（空格 / 全角空格）猜层级。
            raw_name = str(record.get("name") or "")
            indent = len(raw_name) - len(raw_name.lstrip(" \u3000"))
            level = 1 + max(indent // 2, 0)
        if wbs:
            wbs_to_uid[wbs] = index
        rows.append(
            {
                "uid": index,
                "name": name,
                "wbs": wbs,
                "level": max(level, 1),
                "summary": False,
                "milestone": _cell_text(record.get("milestone")).lower() in _TRUE_WORDS,
                "manual": _cell_text(record.get("mode")).lower() in _MANUAL_WORDS,
                "start": None,
                "finish": None,
                "constraint": "SNET" if _cell_text(record.get("constraint")).lower() in _SNET_WORDS else "ASAP",
                "predecessors": [],
                "role": _cell_text(record.get("role")),
            }
        )

    # 第二遍：判汇总行（有更深的下一行，或有以自己 WBS 为前缀的后代）。
    for position, row in enumerate(rows):
        has_child = False
        if row["wbs"]:
            prefix = f"{row['wbs']}."
            has_child = any(other["wbs"].startswith(prefix) for other in rows if other["wbs"])
        elif position + 1 < len(rows):
            has_child = rows[position + 1]["level"] > row["level"]
        row["summary"] = has_child

    # 第三遍：日期、工期补齐、前置解析。汇总行不写日期，交给引擎汇总。
    for position, row in enumerate(rows):
        record = records[position]
        if row["summary"]:
            continue
        start = _cell_day(record.get("start"))
        finish = _cell_day(record.get("finish"))
        days = _duration_days(record.get("duration"))
        if start and not finish and days:
            finish = _shift(start, days)
        elif finish and not start and days:
            start = _back_shift(finish, days)
        row["start"] = start
        row["finish"] = finish
        row["predecessors"] = _parse_predecessors(record.get("predecessors"), wbs_to_uid, row["uid"])
        # 里程碑一律零工期：给个同日期的起止，前端才不会画成一条有长度的条。
        if row["milestone"]:
            anchor = start or finish
            row["start"] = anchor
            row["finish"] = anchor

    return rows