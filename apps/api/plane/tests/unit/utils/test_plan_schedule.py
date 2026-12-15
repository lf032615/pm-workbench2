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
    collect_summary_changes,
    compute_float,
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
        # 前驱 1/13–1/15（周三–周五）；FS+2 从"完成日之后第一个工作日"1/18（周一）起算 +2 → 1/20（周三）
        tasks = build_tasks(
            (3, date(2027, 1, 13), date(2027, 1, 15)),
            (4, date(2027, 1, 11), date(2027, 1, 12)),
        )
        links = [PlanLink(3, 4, "FS", 2)]
        result = reschedule(tasks, links)

        assert tasks[1].start == date(2027, 1, 20)
        assert tasks[1].finish == date(2027, 1, 21)
        assert [change.task_id for change in result.changes] == [4]
        assert result.oscillated is False

    def test_fs_one_day_lag_is_not_zero_lag(self):
        # FS+1 必须严格晚于 FS+0 一个工作日（旧实现里两者相等）
        zero = build_tasks((1, MON, FRI), (2, MON, MON))
        reschedule(zero, [PlanLink(1, 2, "FS", 0)], allow_pull=True)
        one = build_tasks((1, MON, FRI), (2, MON, MON))
        reschedule(one, [PlanLink(1, 2, "FS", 1)], allow_pull=True)

        assert zero[1].start == NEXT_MON
        assert one[1].start == date(2027, 1, 12)

    def test_fs_two_day_lag_equals_three_working_days_after_finish(self):
        tasks = build_tasks((1, MON, FRI), (2, MON, MON))
        reschedule(tasks, [PlanLink(1, 2, "FS", 2)], allow_pull=True)
        assert tasks[1].start == date(2027, 1, 13)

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
        # SF+0：后置完成日 = 前置开始日的前一个工作日（旧实现晚一天）
        tasks = build_tasks((1, date(2027, 1, 20), date(2027, 1, 22)), (2, MON, date(2027, 1, 6)))
        reschedule(tasks, [PlanLink(1, 2, "SF", 0)])
        assert tasks[1].finish == date(2027, 1, 19)

    def test_sf_lag_follows_working_days(self):
        zero = build_tasks((1, date(2027, 1, 20), date(2027, 1, 22)), (2, MON, date(2027, 1, 6)))
        reschedule(zero, [PlanLink(1, 2, "SF", 0)])
        later = build_tasks((1, date(2027, 1, 20), date(2027, 1, 22)), (2, MON, date(2027, 1, 6)))
        reschedule(later, [PlanLink(1, 2, "SF", 1)])
        earlier = build_tasks((1, date(2027, 1, 20), date(2027, 1, 22)), (2, MON, date(2027, 1, 6)))
        reschedule(earlier, [PlanLink(1, 2, "SF", -1)])

        assert zero[1].finish == date(2027, 1, 19)
        assert later[1].finish == date(2027, 1, 20)
        assert earlier[1].finish == date(2027, 1, 18)

    def test_sf_pushes_predecessor_start_when_successor_finish_goes_late(self):
        # 后置完成被拖到 01-14（晚于前置开始 01-11 前一个工作日），SF 约束的是“前置的开始”，
        # 所以前置开始应被顶到 01-15，且边界与后置完成严格对齐。
        tasks = build_tasks(
            (1, NEXT_MON, date(2027, 1, 13)),
            (2, MON, date(2027, 1, 14)),
        )
        result = reschedule(tasks, [PlanLink(1, 2, "SF", 0)])

        assert tasks[0].start == date(2027, 1, 15)
        assert tasks[0].finish == date(2027, 1, 19)  # 3 天工期按工作日顺延
        assert tasks[1].finish == date(2027, 1, 14)
        assert result.oscillated is False
        assert {(change.task_id) for change in result.changes} == {1}

    def test_sf_recalculate_pulls_successor_instead_of_pushing_predecessor(self):
        # 显式重算优先把后置拉回边界，不动前置。
        tasks = build_tasks(
            (1, NEXT_MON, date(2027, 1, 13)),
            (2, MON, date(2027, 1, 14)),
        )
        reschedule(tasks, [PlanLink(1, 2, "SF", 0)], allow_pull=True)

        assert tasks[0].start == NEXT_MON
        assert tasks[1].finish == date(2027, 1, 8)

    def test_sf_link_write_aligns_even_before_project_start(self):
        # 用户刚画／刚改这条 SF，那一行被明确允许拉早：后置就该落在前置之前，
        # 这里再夹回项目开始日，SF 永远不可能生效。
        tasks = build_tasks(
            (1, NEXT_MON, date(2027, 1, 13)),
            (2, MON, date(2027, 1, 14)),
        )
        result = reschedule(tasks, [PlanLink(1, 2, "SF", 0)], min_start=NEXT_MON, pull_ids=[2])

        assert tasks[1].finish < NEXT_MON
        assert result.violations == []
        assert len(result.changes) == 1

    def test_converged_plan_is_not_flagged_as_oscillation(self):
        tasks = build_tasks(
            (1, date(2027, 1, 13), date(2027, 1, 15)),
            (2, date(2027, 1, 11), date(2027, 1, 12)),
            (3, date(2027, 1, 11), date(2027, 1, 12)),
        )
        result = reschedule(tasks, [PlanLink(1, 2, "FS", 2), PlanLink(2, 3, "FS", 0)])

        assert result.oscillated is False
        assert result.violations == []
        assert tasks[2].start >= tasks[1].finish

    def test_drag_only_pushes_by_default(self):
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, NEXT_MON, date(2027, 1, 12)))
        result = reschedule(tasks, [PlanLink(1, 2, "FS", 0)])

        assert tasks[1].start == NEXT_MON
        assert result.changes == []

    def test_recalculate_everything_may_pull(self):
        tasks = build_tasks((1, MON, date(2027, 1, 6)), (2, NEXT_MON, date(2027, 1, 12)))
        reschedule(tasks, [PlanLink(1, 2, "FS", 0)], allow_pull=True)
        assert tasks[1].start == date(2027, 1, 7)

    def test_pull_ids_only_aligns_the_link_target(self):
        """P1-3：画 SF 时只允许动这条边的后置，无关行不能被一起拉早。"""

        tasks = build_tasks(
            (1, MON, date(2027, 1, 6)),  # 前置 A
            (2, date(2027, 1, 7), date(2027, 1, 8)),  # 后置 B，被 SF 拉早
            (3, date(2027, 1, 20), date(2027, 1, 21)),  # 无关 C，挂在 B 后面且排得很晚
        )
        links = [PlanLink(1, 2, "SF", 0), PlanLink(2, 3, "FS", 0)]

        reschedule(tasks, links, pull_ids=[2])

        assert tasks[1].finish == date(2027, 1, 1)  # B 被拉回到 A 开始日之前的工作日
        assert tasks[2].start == date(2027, 1, 20)  # C 原地不动
        assert tasks[2].finish == date(2027, 1, 21)

    def test_pull_cascades_along_a_tight_chain(self):
        """前置被拉早后，链条上紧贴它的后置必须跟着走（2222-3 SS 2222-2 不跳的那个缺陷）。"""

        tasks = build_tasks(
            (1, date(2027, 1, 18), date(2027, 1, 20)),  # C：新连上去的前置，很早
            (2, NEXT_MON, date(2027, 1, 13)),  # A：这条边的后置，会被拉到 C 的开始日
            (3, NEXT_MON, date(2027, 1, 15)),  # B：与 A 紧贴（SS），应当跟着一起提前
        )
        links = [PlanLink(1, 2, "SS", 0), PlanLink(2, 3, "SS", 0)]

        reschedule(tasks, links, pull_ids=[2])

        assert tasks[1].start == date(2027, 1, 18)
        assert tasks[2].start == date(2027, 1, 18)  # 紧贴的后置跟着走

    def test_pull_does_not_collapse_a_deliberate_gap(self):
        """留了余量的后置保持余量：一次建链不能把别人排晚的空档一起压扁。"""

        tasks = build_tasks(
            (1, date(2027, 1, 18), date(2027, 1, 20)),
            (2, NEXT_MON, date(2027, 1, 13)),
            (3, date(2027, 2, 1), date(2027, 2, 3)),  # B 故意排得很晚
        )
        links = [PlanLink(1, 2, "SS", 0), PlanLink(2, 3, "SS", 0)]

        reschedule(tasks, links, pull_ids=[2])

        assert tasks[1].start == date(2027, 1, 18)
        assert tasks[2].start == date(2027, 2, 1)  # 空档保留

    def test_pull_ids_keeps_the_old_project_wide_behaviour_when_allow_pull_is_set(self):
        tasks = build_tasks(
            (1, MON, date(2027, 1, 6)),
            (2, date(2027, 1, 7), date(2027, 1, 8)),
            (3, date(2027, 1, 20), date(2027, 1, 21)),
        )
        links = [PlanLink(1, 2, "SF", 0), PlanLink(2, 3, "FS", 0)]

        reschedule(tasks, links, allow_pull=True)

        assert tasks[2].start == date(2027, 1, 4)  # 全项目允许 pull 时 C 也被拽到 B 之后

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
        # 真环：不写半成品，内存里的日期也回到进入引擎前的状态
        assert [task.start for task in tasks] == [MON, MON]
        assert [task.finish for task in tasks] == [MON, MON]
        assert result.changes == []

    def test_summary_rows_are_not_scheduled(self):
        tasks = [
            PlanTask(id=1, summary=True),
            PlanTask(id=2, parent_id=1, start=MON, finish=date(2027, 1, 6)),
            PlanTask(id=3, parent_id=1, start=date(2027, 1, 11), finish=date(2027, 1, 12)),
        ]
        rollup_summaries(tasks)

        assert tasks[0].start == MON
        assert tasks[0].finish == date(2027, 1, 12)

    def test_link_targeting_a_summary_reports_a_conflict(self):
        # 汇总行日期由子项回滚而来，依赖排不动它；静默跳过会让人以为「SS 没生效」，必须报冲突。
        tasks = [
            PlanTask(id=1, start=date(2027, 1, 18), finish=date(2027, 1, 22)),
            PlanTask(id=2, summary=True, start=MON, finish=date(2027, 1, 5)),
            PlanTask(id=3, parent_id=1, start=MON, finish=date(2027, 1, 5)),
        ]
        result = reschedule(tasks, [PlanLink(1, 2, "SS", 0)])

        assert tasks[1].start == MON
        assert len(result.violations) == 1
        assert result.violations[0].task_id == 2
        assert "汇总行" in result.violations[0].message

    def test_manual_task_is_not_pushed(self):
        # 手动计划的行日期是人填的：依赖只记录不推动，但要报冲突说明为什么没动。
        tasks = [
            PlanTask(id=1, start=date(2027, 1, 4), finish=date(2027, 1, 8)),
            PlanTask(id=2, start=date(2027, 1, 11), finish=date(2027, 1, 12), manual=True),
        ]
        result = reschedule(tasks, [PlanLink(1, 2, "FS", 0)], allow_pull=True)

        assert tasks[1].start == date(2027, 1, 11)
        assert result.changes == []
        assert len(result.violations) == 1
        assert "手动计划" in result.violations[0].message

    def test_manual_task_still_drives_its_successors(self):
        # 手动行自己是固定锚点：它的日期不动，但后继照样按它算。
        tasks = [
            PlanTask(id=1, start=date(2027, 1, 4), finish=date(2027, 1, 8), manual=True),
            PlanTask(id=2, start=date(2027, 1, 4), finish=date(2027, 1, 5)),
        ]
        reschedule(tasks, [PlanLink(1, 2, "FS", 0)])

        assert tasks[0].start == date(2027, 1, 4)
        assert tasks[1].start == date(2027, 1, 11)


@pytest.mark.unit
class TestSummaryPersistence:
    def test_rollup_produces_a_change_for_the_parent(self):
        parent = PlanTask(id=1, start=MON, finish=date(2027, 1, 6))
        child_a = PlanTask(id=2, parent_id=1, start=MON, finish=date(2027, 1, 6))
        child_b = PlanTask(id=3, parent_id=1, start=date(2027, 1, 11), finish=date(2027, 1, 12))
        tasks = [parent, child_a, child_b]
        before = {task.id: (task.start, task.finish) for task in tasks}

        rollup_summaries(tasks)
        changes = collect_summary_changes(tasks, before)

        assert [change.task_id for change in changes] == [1]
        assert changes[0].old_finish == date(2027, 1, 6)
        assert changes[0].new_finish == date(2027, 1, 12)
        assert changes[0].reason == "摘要汇总"

    def test_unchanged_parent_produces_no_change(self):
        parent = PlanTask(id=1, start=MON, finish=date(2027, 1, 12))
        child = PlanTask(id=2, parent_id=1, start=MON, finish=date(2027, 1, 12))
        tasks = [parent, child]
        before = {task.id: (task.start, task.finish) for task in tasks}

        rollup_summaries(tasks)

        assert collect_summary_changes(tasks, before) == []

    def test_parent_of_undated_children_goes_back_to_unscheduled(self):
        # 子项一个日期都没有时，父项不能留着上一轮汇总出来的旧区间（MS Project 的口径是回到待排）。
        parent = PlanTask(id=1, start=MON, finish=date(2027, 1, 12))
        child = PlanTask(id=2, parent_id=1)
        tasks = [parent, child]
        before = {task.id: (task.start, task.finish) for task in tasks}

        rollup_summaries(tasks)
        changes = collect_summary_changes(tasks, before)

        assert parent.start is None
        assert parent.finish is None
        assert [change.task_id for change in changes] == [1]
        assert changes[0].new_start is None
        assert changes[0].new_finish is None

    def test_parent_rolls_up_partially_undated_children(self):
        # 一个子项没排、一个子项有日期：父项按排出来的那部分汇总，不能被空值整段跳过。
        parent = PlanTask(id=1, start=MON, finish=MON)
        child_a = PlanTask(id=2, parent_id=1)
        child_b = PlanTask(id=3, parent_id=1, start=date(2027, 1, 11), finish=date(2027, 1, 12))
        tasks = [parent, child_a, child_b]

        rollup_summaries(tasks)

        assert parent.start == date(2027, 1, 11)
        assert parent.finish == date(2027, 1, 12)

    def test_manual_parent_keeps_its_own_dates(self):
        # 手动计划的父项不进汇总：MS Project 里手动摘要任务就是可以自己填日期。
        parent = PlanTask(id=1, start=MON, finish=date(2027, 1, 2), manual=True)
        child = PlanTask(id=2, parent_id=1, start=date(2027, 1, 11), finish=date(2027, 1, 20))
        tasks = [parent, child]
        before = {task.id: (task.start, task.finish) for task in tasks}

        rollup_summaries(tasks)
        changes = collect_summary_changes(tasks, before)

        assert parent.summary is True
        assert parent.start == MON
        assert parent.finish == date(2027, 1, 2)
        assert changes == []

@pytest.mark.unit
class TestTaskCalendar:
    """任务日历（MS Project 第二层日历）必须真的进排期，而不只是一个存下来的属性。"""

    def test_seven_day_calendar_ignores_the_weekend(self):
        seven_day = WorkingCalendar(working_days=(1, 2, 3, 4, 5, 6, 7))
        # 周五开始、工期 2 天：项目日历会跳到下周一，24h 日历直接落在周六。
        tasks = [PlanTask(id=1, start=FRI, duration=2, calendar=seven_day)]
        reschedule(tasks, [], calendar=CAL)

        assert tasks[0].finish == date(2027, 1, 9)

    def test_task_calendar_overrides_the_project_calendar(self):
        seven_day = WorkingCalendar(working_days=(1, 2, 3, 4, 5, 6, 7))
        tasks = [PlanTask(id=1, start=FRI, duration=2, calendar=seven_day)]
        reschedule(tasks, [], calendar=CAL)

        # 同一份数据换成项目日历，就要跳过周末。
        plain = [PlanTask(id=1, start=FRI, duration=2)]
        reschedule(plain, [], calendar=CAL)

        assert tasks[0].finish == date(2027, 1, 9)
        assert plain[0].finish == NEXT_MON

    def test_successor_is_computed_on_its_own_calendar(self):
        seven_day = WorkingCalendar(working_days=(1, 2, 3, 4, 5, 6, 7))
        tasks = [
            PlanTask(id=1, start=FRI, finish=FRI),
            PlanTask(id=2, start=MON, finish=MON, duration=1, calendar=seven_day),
        ]
        result = reschedule(tasks, [PlanLink(1, 2, "FS", 0)], calendar=CAL, pull_ids=[2])

        # FS 边界是周六（24h 日历的前置完成后紧邻日），后置就该排在周六。
        assert tasks[1].start == date(2027, 1, 9)
        assert len(result.changes) == 1

@pytest.mark.unit
class TestFloat:
    """浮动时间（Total Slack）：只读分析，不改日期。"""

    def test_every_row_of_a_single_chain_is_critical(self):
        tasks = [
            PlanTask(id=1, start=MON, finish=date(2027, 1, 5)),
            PlanTask(id=2, start=date(2027, 1, 6), finish=FRI),
        ]
        links = [PlanLink(1, 2, "FS", 0)]
        floats = compute_float(tasks, links)

        assert floats[1].total_slack == 0
        assert floats[2].total_slack == 0
        assert floats[1].critical is True

    def test_parallel_branch_carries_the_gap_as_float(self):
        # 1→3 收在 1/8（项目完成日），2→4 收在 1/6：这条支线离完工日还有 2 个工作日。
        tasks = [
            PlanTask(id=1, start=MON, finish=date(2027, 1, 5)),
            PlanTask(id=2, start=MON, finish=MON),
            PlanTask(id=3, start=date(2027, 1, 6), finish=FRI),
            PlanTask(id=4, start=date(2027, 1, 5), finish=date(2027, 1, 6)),
        ]
        links = [PlanLink(1, 3, "FS", 0), PlanLink(2, 4, "FS", 0)]
        floats = compute_float(tasks, links)

        assert floats[1].total_slack == 0
        assert floats[3].total_slack == 0
        # 2 的后继 4 自己有 2 天尾部余量，边余量 0，所以整条支线 2 天，不是 0。
        assert floats[2].total_slack == 2
        assert floats[4].total_slack == 2
        assert floats[2].critical is False

    def test_lag_eats_the_float(self):
        tasks = [
            PlanTask(id=1, start=MON, finish=MON),
            PlanTask(id=2, start=date(2027, 1, 7), finish=FRI),
        ]
        floats = compute_float(tasks, [PlanLink(1, 2, "FS", 2)])

        # 周一完成 → 隔 2 个工作日才是周四，正好顶到后置，浮动 0。
        assert floats[1].total_slack == 0

    def test_summary_and_manual_rows_are_not_computed(self):
        tasks = [
            PlanTask(id=1, start=MON, finish=FRI, summary=True),
            PlanTask(id=2, start=MON, finish=FRI, manual=True),
        ]

        assert compute_float(tasks, []) == {}


@pytest.mark.unit
class TestMilestone:
    """里程碑 = 零工期：开始日即完成日，不接受一段跨度。"""

    def test_start_only_collapses_finish_onto_it(self):
        tasks = [PlanTask(id=1, start=MON, milestone=True)]
        reschedule(tasks, [], calendar=CAL)

        assert tasks[0].start == MON
        assert tasks[0].finish == MON
        assert tasks[0].duration == 1

    def test_a_span_collapses_back_to_the_start(self):
        tasks = [PlanTask(id=1, start=MON, finish=FRI, milestone=True)]
        reschedule(tasks, [], calendar=CAL)

        assert tasks[0].finish == MON

    def test_weekend_start_snaps_to_the_next_working_day(self):
        tasks = [PlanTask(id=1, start=date(2027, 1, 9), milestone=True)]
        reschedule(tasks, [], calendar=CAL)

        assert tasks[0].start == NEXT_MON
        assert tasks[0].finish == NEXT_MON

    def test_fs_from_a_milestone_starts_the_next_working_day(self):
        tasks = [
            PlanTask(id=1, start=MON, milestone=True),
            PlanTask(id=2, start=MON, finish=MON),
        ]
        reschedule(tasks, [PlanLink(1, 2, "FS", 0)], calendar=CAL, pull_ids=[2])

        assert tasks[1].start == date(2027, 1, 5)


@pytest.mark.unit
class TestSummaryLinkPush:
    """连到汇总行 = 连整组：MS Project 会推整组的日期，只报冲突等于连线不生效。"""

    def _tree(self):
        # 1 是汇总，2/3 是它的两个子项（2 在先）；4 是无关的前置任务，压在 1/13–1/15。
        parent = PlanTask(id=1, start=MON, finish=date(2027, 1, 6))
        child_a = PlanTask(id=2, parent_id=1, start=MON, finish=date(2027, 1, 6))
        child_b = PlanTask(id=3, parent_id=1, start=date(2027, 1, 6), finish=date(2027, 1, 6))
        blocker = PlanTask(id=4, start=date(2027, 1, 13), finish=date(2027, 1, 15))
        return [parent, child_a, child_b, blocker]

    def test_fs_into_a_summary_shifts_the_whole_group(self):
        tasks = self._tree()
        result = reschedule(tasks, [PlanLink(4, 1, "FS", 0)], calendar=CAL)

        parent, child_a, child_b, _ = tasks
        # 前置 1/15 完成 → FS 边界是 1/18；整组从 1/4 挪到 1/18，共 10 个工作日。
        assert child_a.start == date(2027, 1, 18)
        assert child_b.start == date(2027, 1, 20)
        assert parent.start == date(2027, 1, 18)
        assert parent.finish == date(2027, 1, 20)
        assert result.violations == []
        assert sorted(change.task_id for change in result.changes) == [2, 3]

    def test_lines_into_a_summary_no_longer_report_a_conflict(self):
        tasks = self._tree()
        result = reschedule(tasks, [PlanLink(4, 1, "FS", 0)], calendar=CAL)

        assert not any("汇总行" in violation.message for violation in result.violations)

    def test_manual_child_stays_put_while_the_rest_shifts(self):
        tasks = self._tree()
        tasks[2].manual = True  # child_b 是手动计划：人填的日期引擎不动
        reschedule(tasks, [PlanLink(4, 1, "FS", 0)], calendar=CAL)

        assert tasks[1].start == date(2027, 1, 18)
        assert tasks[2].start == date(2027, 1, 6)

    def test_empty_group_reports_why_nothing_moved(self):
        parent = PlanTask(id=1, start=MON, finish=MON)
        undated_child = PlanTask(id=2, parent_id=1)
        blocker = PlanTask(id=4, start=date(2027, 1, 13), finish=date(2027, 1, 15))
        result = reschedule([parent, undated_child, blocker], [PlanLink(4, 1, "FS", 0)], calendar=CAL)

        assert result.violations
        assert "没有可自动排期的子项" in result.violations[0].message

    def test_pinned_child_blocks_the_group_and_says_why(self):
        tasks = self._tree()
        tasks[1].constraint = "SNET"  # child_a 锁了开始日
        result = reschedule(tasks, [PlanLink(4, 1, "FS", 0)], calendar=CAL)

        assert tasks[1].start == MON
        assert any("锁定了开始日" in violation.message for violation in result.violations)
