# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
from datetime import date

# Third party imports
import pytest

# Module imports
from plane.utils.plan_schedule import (
    CONSTRAINT_SNET,
    PlanLink,
    PlanTask,
    WorkingCalendar,
    reschedule,
    rollup_summaries,
)

# 2027-01-04 is a Monday; 2027-01-08 Friday; 2027-01-09/10 weekend; 2027-01-11 Monday.
MON = date(2027, 1, 4)
FRI = date(2027, 1, 8)
NEXT_MON = date(2027, 1, 11)
CAL = WorkingCalendar()


def build_tasks(*specs):
    return [PlanTask(id=task_id, start=start, finish=finish) for task_id, start, finish in specs]


@pytest.mark.unit
class TestWorkingCalendar:
    def test_weekend_is_skipped(self):
        assert CAL.next_working(FRI) == FRI
        assert CAL.next_working(date(2027, 1, 9)) == NEXT_MON

    def test_lag_counts_working_days(self):
        # Friday + 2 working days lands on Tuesday.
        assert CAL.shift(FRI, 2) == date(2027, 1, 12)

    def test_finish_is_inclusive(self):
        assert CAL.finish_from_start(MON, 3) == date(2027, 1, 6)

    def test_finish_skips_weekend(self):
        assert CAL.finish_from_start(FRI, 2) == NEXT_MON

    def test_start_from_finish(self):
        assert CAL.start_from_finish(NEXT_MON, 2) == FRI

    def test_holiday_exception_is_respected(self):
        calendar = WorkingCalendar(holidays=frozenset({date(2027, 1, 7)}))
        assert calendar.next_working(date(2027, 1, 7)) == FRI

    def test_make_up_workday_exception(self):
        calendar = WorkingCalendar(extra_working_days=frozenset({date(2027, 1, 9)}))
        assert calendar.works(date(2027, 1, 9))

    def test_working_days_between_is_inclusive(self):
        assert CAL.working_days_between(MON, date(2027, 1, 6)) == 3


@pytest.mark.unit
class TestCascade:
    def test_fs_with_lag_pushes_successor(self):
        tasks = build_tasks(
            (3, date(2027, 1, 13), date(2027, 1, 15)),
            (4, date(2027, 1, 11), date(2027, 1, 12)),
        )
        links = [PlanLink(3, 4, "FS", 2)]
        result = reschedule(tasks, links)

        assert tasks[1].start == date(2027, 1, 19)
        assert tasks[1].finish == date(2027, 1, 20)
        assert [change.task_id for change in result.changes] == [4]

    def test_fs_zero_lag_crosses_weekend(self):
        tasks = build_tasks((1, MON, FRI), (2, MON, MON))
        reschedule(tasks, [PlanLink(1, 2, "FS", 0)])
        assert tasks[1].start == NEXT_MON

    def test_ss_lag_moves_start(self):
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, MON, date(2027, 1, 5)))
        reschedule(tasks, [PlanLink(1, 2, "SS", 2)])
        assert tasks[1].start == date(2027, 1, 6)

    def test_ff_lag_moves_finish(self):
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, MON, date(2027, 1, 6)))
        reschedule(tasks, [PlanLink(1, 2, "FF", 1)])
        assert tasks[1].finish == date(2027, 1, 7)

    def test_sf_pulls_successor_finish(self):
        tasks = build_tasks((1, date(2027, 1, 20), date(2027, 1, 22)), (2, MON, date(2027, 1, 6)))
        reschedule(tasks, [PlanLink(1, 2, "SF", 0)])
        assert tasks[1].finish == date(2027, 1, 20)

    def test_drag_only_pushes_by_default(self):
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, NEXT_MON, date(2027, 1, 12)))
        result = reschedule(tasks, [PlanLink(1, 2, "FS", 0)])

        assert tasks[1].start == NEXT_MON
        assert result.changes == []

    def test_recalculate_everything_may_pull(self):
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, NEXT_MON, date(2027, 1, 12)))
        reschedule(tasks, [PlanLink(1, 2, "FS", 0)], allow_pull=True)
        assert tasks[1].start == date(2027, 1, 7)

    def test_snet_anchor_blocks_pull_and_reports_violation(self):
        tasks = [
            PlanTask(id=1, start=MON, finish=date(2027, 1, 6)),
            PlanTask(id=2, start=NEXT_MON, finish=date(2027, 1, 12), constraint=CONSTRAINT_SNET),
        ]
        result = reschedule(tasks, [PlanLink(1, 2, "FS", 0)], allow_pull=True)

        assert tasks[1].start == NEXT_MON
        assert result.violations
        assert result.violations[0].task_id == 2

    def test_holiday_shifts_successor(self):
        calendar = WorkingCalendar(holidays=frozenset({date(2027, 1, 7)}))
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, MON, date(2027, 1, 6)))
        reschedule(tasks, [PlanLink(1, 2, "FS", 0)], calendar=calendar)
        assert tasks[1].start == FRI

    def test_dependency_loop_is_reported_not_looped_forever(self):
        tasks = build_tasks((1, MON, MON), (2, MON, MON))
        links = [PlanLink(1, 2, "FS", 0), PlanLink(2, 1, "FS", 0)]
        result = reschedule(tasks, links)

        assert result.oscillated is True
        assert result.rounds < 500

    def test_summary_rows_are_not_scheduled(self):
        tasks = [
            PlanTask(id=1, summary=True),
            PlanTask(id=2, parent_id=1, start=MON, finish=date(2027, 1, 6)),
            PlanTask(id=3, parent_id=1, start=date(2027, 1, 11), finish=date(2027, 1, 12)),
        ]
        rollup_summaries(tasks)

        assert tasks[0].start == MON
        assert tasks[0].finish == date(2027, 1, 12)
