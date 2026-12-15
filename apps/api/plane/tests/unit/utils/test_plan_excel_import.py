# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from datetime import date
from io import BytesIO

import pytest
from openpyxl import Workbook

from plane.utils.plan_excel_import import ExcelImportError, parse_excel


def build_sheet(rows):
    """按「表头 + 数据行」搭一份 xlsx，回字节流。"""
    workbook = Workbook()
    sheet = workbook.active
    for row in rows:
        sheet.append(list(row))
    buffer = BytesIO()
    workbook.save(buffer)
    workbook.close()
    return buffer.getvalue()


HEADER = ("WBS 编号", "名称", "开始", "完成", "工期", "前置", "里程碑", "计划模式", "责任人", "约束")


def test_wbs_depth_sets_outline_level():
    payload = build_sheet(
        [
            HEADER,
            ("1", "设计阶段", None, None, None, None, None, None, None, None),
            ("1.1", "结构设计", date(2027, 1, 4), date(2027, 1, 8), None, None, None, None, None, None),
            ("1.1.1", "壳体建模", date(2027, 1, 4), date(2027, 1, 6), None, None, None, None, None, None),
        ]
    )

    rows = parse_excel(payload)

    assert [row["level"] for row in rows] == [1, 2, 3]
    assert [row["uid"] for row in rows] == [1, 2, 3]


def test_rows_with_children_become_summaries_and_lose_dates():
    payload = build_sheet(
        [
            HEADER,
            ("1", "设计阶段", date(2027, 1, 4), date(2027, 1, 8), None, None, None, None, None, None),
            ("1.1", "结构设计", date(2027, 1, 4), date(2027, 1, 8), None, None, None, None, None, None),
        ]
    )

    rows = parse_excel(payload)

    assert rows[0]["summary"] is True
    # 汇总行的日期交给排程引擎汇总，不吃表格里的值
    assert rows[0]["start"] is None
    assert rows[0]["finish"] is None
    assert rows[1]["summary"] is False
    assert rows[1]["start"] == date(2027, 1, 4)


def test_predecessors_resolve_by_wbs_and_keep_relation_and_lag():
    payload = build_sheet(
        [
            HEADER,
            ("1", "结构设计", date(2027, 1, 4), date(2027, 1, 8), None, None, None, None, None, None),
            ("2", "样机评审", date(2027, 1, 11), date(2027, 1, 11), None, "1FS+2", "是", None, None, None),
            ("3", "固件开工", date(2027, 1, 11), date(2027, 1, 15), None, "1SS", None, None, None, None),
        ]
    )

    rows = parse_excel(payload)

    assert rows[1]["predecessors"] == [{"uid": 1, "relation_type": "FS", "lag_days": 2}]
    assert rows[2]["predecessors"] == [{"uid": 1, "relation_type": "SS", "lag_days": 0}]


def test_self_referencing_predecessor_is_dropped():
    payload = build_sheet(
        [
            HEADER,
            ("1", "结构设计", date(2027, 1, 4), date(2027, 1, 8), None, "1", None, None, None, None),
        ]
    )

    assert parse_excel(payload)[0]["predecessors"] == []


def test_duration_fills_the_missing_side_skipping_weekends():
    # 2027-01-08 是周五；4 个工作日 → 01-08(五) 01-11(一) 01-12(二) 01-13(三)
    payload = build_sheet(
        [
            HEADER,
            ("1", "打样", date(2027, 1, 8), None, "4 天", None, None, None, None, None),
            ("2", "试产", None, date(2027, 1, 13), "4", None, None, None, None, None),
        ]
    )

    rows = parse_excel(payload)

    assert rows[0]["finish"] == date(2027, 1, 13)
    assert rows[1]["start"] == date(2027, 1, 8)


def test_milestone_gets_zero_length_and_manual_flag_is_kept():
    payload = build_sheet(
        [
            HEADER,
            ("1", "阶段评审", date(2027, 1, 11), date(2027, 1, 15), None, None, "√", "手动", "项目经理", None),
        ]
    )

    row = parse_excel(payload)[0]

    assert row["milestone"] is True
    assert row["start"] == row["finish"] == date(2027, 1, 11)
    assert row["manual"] is True
    assert row["role"] == "项目经理"


def test_snet_constraint_is_recognised():
    payload = build_sheet(
        [
            HEADER,
            ("1", "冻结", date(2027, 1, 11), date(2027, 1, 11), None, None, None, None, None, "不得早于"),
            ("2", "排期", date(2027, 1, 11), date(2027, 1, 11), None, None, None, None, None, None),
        ]
    )

    rows = parse_excel(payload)

    assert rows[0]["constraint"] == "SNET"
    assert rows[1]["constraint"] == "ASAP"


def test_header_order_does_not_matter():
    payload = build_sheet(
        [
            ("名称", "WBS 编号", "开始"),
            ("结构设计", "1", date(2027, 1, 4)),
        ]
    )

    rows = parse_excel(payload)

    assert rows[0]["name"] == "结构设计"
    assert rows[0]["start"] == date(2027, 1, 4)


def test_missing_name_column_is_reported():
    payload = build_sheet([("随便", "写点"), ("a", "b")])

    with pytest.raises(ExcelImportError):
        parse_excel(payload)


def test_empty_sheet_is_reported():
    payload = build_sheet([HEADER])

    with pytest.raises(ExcelImportError):
        parse_excel(payload)


def test_non_excel_bytes_are_reported():
    with pytest.raises(ExcelImportError):
        parse_excel(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")