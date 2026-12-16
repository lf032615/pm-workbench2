# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from datetime import date

from plane.utils.plan_mspdi import build_mspdi, outline_numbers
from plane.utils.plan_schedule import PlanLink, PlanTask, WorkingCalendar


def build_tasks():
    return [
        PlanTask(id=1, start=date(2027, 1, 4), finish=date(2027, 1, 6), name="设计", summary=True),
        PlanTask(id=2, start=date(2027, 1, 4), finish=date(2027, 1, 8), name="打样", parent_id=1),
        PlanTask(id=3, start=date(2027, 1, 11), finish=date(2027, 1, 11), name="评审"),
    ]


def test_dates_are_exported_at_working_hours():
    document = build_mspdi(build_tasks(), [])

    assert "<Start>2027-01-04T08:00:00</Start>" in document
    assert "<Finish>2027-01-06T17:00:00</Finish>" in document
    assert "<DefaultStartTime>08:00:00</DefaultStartTime>" in document
    assert "<DefaultFinishTime>17:00:00</DefaultFinishTime>" in document


def test_relation_types_follow_mspdi_codes():
    links = [
        PlanLink(id="1", source=1, target=3, relation_type="FS", lag_days=0),
    ]
    document = build_mspdi(build_tasks(), links)

    assert "<Type>1</Type>" in document
    assert "<PredecessorUID>1</PredecessorUID>" in document


def test_sf_is_type_two():
    links = [PlanLink(id="1", source=1, target=3, relation_type="SF", lag_days=0)]
    document = build_mspdi(build_tasks(), links)

    assert "<Type>2</Type>" in document


def test_lag_is_exported_in_tenths_of_a_minute():
    links = [PlanLink(id="1", source=1, target=3, relation_type="SS", lag_days=2)]
    document = build_mspdi(build_tasks(), links)

    assert "<Type>3</Type>" in document
    assert "<LinkLag>9600</LinkLag>" in document


def test_outline_numbers_follow_the_parent_chain():
    document = build_mspdi(build_tasks(), [])

    assert "<OutlineNumber>1</OutlineNumber>" in document
    assert "<OutlineNumber>1.1</OutlineNumber>" in document
    assert "<OutlineLevel>2</OutlineLevel>" in document
    assert "<Summary>1</Summary>" in document


def test_outline_numbers_follow_manual_row_order():
    # 行被拖到前面后，WBS 跟着 sort_order 重排，而不是死按 sequence_id 递增。
    tasks = [
        PlanTask(id=1, sort_order=300, name="后移的"),
        PlanTask(id=2, sort_order=100, name="第一行"),
        PlanTask(id=3, sort_order=200, name="中间行"),
    ]
    outline = outline_numbers(tasks)
    assert outline[2][1] == "1"
    assert outline[3][1] == "2"
    assert outline[1][1] == "3"


def test_manual_task_mode_is_exported_next_to_the_name():
    # MSPDI 的 <Task> 是严格顺序：<Manual> 必须紧跟 <Name>、在 <Type> 之前，否则 Project 拒收。
    document = build_mspdi(
        [PlanTask(id=9, start=date(2027, 1, 11), finish=date(2027, 1, 12), name="手工", manual=True)],
        [],
    )

    assert "<Manual>1</Manual>" in document
    assert document.index("<Name>手工</Name>") < document.index("<Manual>1</Manual>") < document.index("<Type>")


def test_auto_task_mode_is_exported_as_zero():
    document = build_mspdi([PlanTask(id=9, start=date(2027, 1, 11), finish=date(2027, 1, 12), name="自动")], [])

    assert "<Manual>0</Manual>" in document


def test_one_day_task_is_not_a_milestone():
    # 开始=截止 在 Plane 里就是一天的任务：8 小时工期、Milestone=0。
    document = build_mspdi([PlanTask(id=9, start=date(2027, 1, 11), finish=date(2027, 1, 11), name="发布")], [])

    assert "<Milestone>0</Milestone>" in document
    assert "<Duration>PT8H0M0S</Duration>" in document


def test_explicit_milestone_flag_is_exported_as_zero_duration():
    document = build_mspdi(
        [PlanTask(id=9, start=date(2027, 1, 11), finish=date(2027, 1, 11), name="发布", milestone=True)],
        [],
    )

    assert "<Milestone>1</Milestone>" in document
    assert "<Duration>PT0H0M0S</Duration>" in document


def test_duration_counts_working_days_around_a_holiday():
    calendar = WorkingCalendar(holidays=frozenset({date(2027, 1, 15)}))
    tasks = [PlanTask(id=1, start=date(2027, 1, 14), finish=date(2027, 1, 18), name="跨假日")]

    document = build_mspdi(tasks, [], calendar=calendar)

    # 14, 18 work; 15 is a holiday and 16/17 are the weekend.
    assert "<Duration>PT16H0M0S</Duration>" in document


def test_document_is_well_formed():
    from xml.etree import ElementTree

    document = build_mspdi(build_tasks(), [])
    root = ElementTree.fromstring(document)
    namespace = "{http://schemas.microsoft.com/project}"

    assert root.tag == f"{namespace}Project"
    assert len(root.findall(f"{namespace}Tasks/{namespace}Task")) == 3


def test_undated_task_does_not_break_the_writer():
    document = build_mspdi([PlanTask(id=1, start=None, finish=None, name="未排期")], [])

    assert "<Start></Start>" in document
    assert "<Finish></Finish>" in document


def test_task_without_finish_borrows_its_start():
    document = build_mspdi([PlanTask(id=1, start=date(2027, 1, 12), finish=None, name="只有开始")], [])

    assert "<Start>2027-01-12T08:00:00</Start>" in document
    assert "<Finish>2027-01-12T17:00:00</Finish>" in document


def test_calendar_block_follows_the_working_week():
    from xml.etree import ElementTree

    document = build_mspdi(build_tasks(), [])
    root = ElementTree.fromstring(document)
    namespace = "{http://schemas.microsoft.com/project}"

    week_days = root.findall(f"{namespace}Calendars/{namespace}Calendar/{namespace}WeekDays/{namespace}WeekDay")
    assert len(week_days) == 7
    working = {
        int(day.find(f"{namespace}DayType").text): int(day.find(f"{namespace}DayWorking").text) for day in week_days
    }
    # DayType: 1 = 周日 … 7 = 周六；默认周一至周五上班。
    assert working == {1: 0, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 0}
    assert root.find(f"{namespace}CalendarUID").text == "1"


def test_calendar_exceptions_carry_holidays_and_make_up_days():
    from xml.etree import ElementTree

    calendar = WorkingCalendar(holidays=frozenset({date(2027, 1, 1)}), extra_working_days=frozenset({date(2027, 1, 9)}))
    document = build_mspdi(build_tasks(), [], calendar=calendar)
    root = ElementTree.fromstring(document)
    namespace = "{http://schemas.microsoft.com/project}"

    exceptions = root.findall(f"{namespace}Calendars/{namespace}Calendar/{namespace}Exceptions/{namespace}Exception")
    assert [item.find(f"{namespace}DayWorking").text for item in exceptions] == ["0", "1"]
    assert exceptions[0].find(f"{namespace}TimePeriod/{namespace}FromDate").text == "2027-01-01T00:00:00"


def test_make_up_day_working_times_are_valid_clock_times():
    """调休日的工时必须是 HH:MM:SS；写成 08:0:00 时 Project 会拒收整条例外。"""

    import re

    calendar = WorkingCalendar(extra_working_days=frozenset({date(2027, 1, 9)}))
    document = build_mspdi(build_tasks(), [], calendar=calendar)

    times = re.findall(r"<FromTime>([^<]+)</FromTime>|<ToTime>([^<]+)</ToTime>", document)
    clock = [value for pair in times for value in pair if value]
    assert clock, "调休日应当写出工时"
    assert all(re.fullmatch(r"\d{2}:\d{2}:\d{2}", value) for value in clock), clock
    assert "08:00:00" in clock and "13:00:00" in clock


def test_custom_fields_are_exported_as_extended_attributes():
    from xml.etree import ElementTree

    fields = [{"id": "f1", "name": "阶段"}, {"id": "f2", "name": "客户"}]
    values = {(1, "f1"): "EVT", (1, "f2"): ["立达信", "Acme"], (2, "f1"): ""}
    document = build_mspdi(build_tasks(), [], fields=fields, field_values=values)
    root = ElementTree.fromstring(document)
    namespace = "{http://schemas.microsoft.com/project}"

    aliases = [item.find(f"{namespace}Alias").text for item in root.findall(f"{namespace}ExtendedAttributes/*")]
    assert aliases == ["阶段", "客户"]

    first_task = root.findall(f"{namespace}Tasks/{namespace}Task")[0]
    exported = {
        item.find(f"{namespace}FieldID").text: item.find(f"{namespace}Value").text
        for item in first_task.findall(f"{namespace}ExtendedAttribute")
    }
    assert exported == {"188743731": "EVT", "188743732": "立达信、Acme"}

    second_task = root.findall(f"{namespace}Tasks/{namespace}Task")[1]
    assert second_task.findall(f"{namespace}ExtendedAttribute") == []

def test_task_calendar_gets_its_own_block_and_uid():
    seven_day = WorkingCalendar(working_days=(1, 2, 3, 4, 5, 6, 7))
    tasks = build_tasks()
    tasks[1].calendar = seven_day

    document = build_mspdi(tasks, [])

    # 项目默认日历 1 + 任务日历 2，且那一行指向 2。
    assert document.count("<Calendar>") == 2
    assert "<UID>2</UID>" in document
    assert "<CalendarUID>2</CalendarUID>" in document
    # 7 天全上班：第 7 个 WeekDay 也必须是 DayWorking=1。
    import xml.etree.ElementTree as ET

    namespace = "{http://schemas.microsoft.com/project}"
    root = ET.fromstring(document)
    calendars = root.findall(f"{namespace}Calendars/{namespace}Calendar")
    seven = next(item for item in calendars if item.find(f"{namespace}UID").text == "2")
    days = seven.findall(f"{namespace}WeekDays/{namespace}WeekDay")
    assert [day.find(f"{namespace}DayWorking").text for day in days] == ["1"] * 7


def test_manual_flag_is_written_once_per_task():
    tasks = [PlanTask(id=7, start=date(2027, 1, 4), finish=date(2027, 1, 5), name="手工", manual=True)]

    document = build_mspdi(tasks, [])

    assert document.count("<Manual>1</Manual>") == 1


def test_milestone_is_zero_duration_and_flagged():
    tasks = [PlanTask(id=9, start=date(2027, 1, 5), finish=date(2027, 1, 5), name="上线点", milestone=True)]

    document = build_mspdi(tasks, [])

    assert "<Milestone>1</Milestone>" in document
    assert "<Duration>PT0H0M0S</Duration>" in document
    assert "<Work>PT0H0M0S</Work>" in document
    # 一个时间点：开始与完成同日、同小时。
    assert "<Start>2027-01-05T08:00:00</Start>" in document
    assert "<Finish>2027-01-05T08:00:00</Finish>" in document


def test_ordinary_task_is_not_marked_as_milestone():
    document = build_mspdi(build_tasks(), [])

    assert "<Milestone>1</Milestone>" not in document
