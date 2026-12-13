# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from datetime import date

from plane.utils.plan_mspdi import build_mspdi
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
