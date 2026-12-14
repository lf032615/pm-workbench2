# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Day-precision scheduling engine for gantt dependencies.

The engine is deliberately free of Django imports so it can be unit tested
without a database and reused by both the Plan API and the export pipeline.

Rules implemented here (see the design document, chapters 24–28):

* dates are day precision; the 08:00–17:00 window only matters when exporting;
* durations are counted in **working days**, inclusive of the start day;
* ``FS``/``SS``/``FF``/``SF`` all support integer working-day lag;
* a single user gesture only pushes successors later; pulling a successor
  earlier happens either through an explicitly drawn ``SF`` link or through an
  explicit "recalculate everything" request (``allow_pull=True``);
* rows pinned with ``SNET`` never move before their pinned start date; when a
  dependency demands an earlier date the row stays put and a violation is
  reported instead of silently breaking the constraint;
* dependency cycles that keep flipping dates stop after a bounded number of
  rounds and are reported as ``oscillated`` instead of writing a half result.
"""

# Python imports
from dataclasses import dataclass, field
from datetime import timedelta

RELATION_TYPES = ("FS", "SS", "FF", "SF")
CONSTRAINT_ASAP = "ASAP"
CONSTRAINT_SNET = "SNET"

# A dependency chain can be long; the guard only exists to stop pathological cycles.
MAX_ROUNDS = 500
CALENDAR_SEARCH_LIMIT = 4000
ONE_DAY = timedelta(days=1)


def _search_window(offset):
    """偏移 N 个工作日最多跨多少个自然日：按 7/5 折算，再留一年冗余给连续假期。

    之前所有搜索都卡在固定的 4000 天窗口上，合法最大 Lag（3650 个工作日 ≈ 5110
    自然日）会直接抛 ValueError 变成 500。
    """

    return int(abs(offset) * 7 / 5) + 400


@dataclass(frozen=True)
class WorkingCalendar:
    """Weekly rhythm plus explicit exceptions, expressed in ISO weekday numbers."""

    working_days: tuple = (1, 2, 3, 4, 5)
    holidays: frozenset = frozenset()
    extra_working_days: frozenset = frozenset()

    def __post_init__(self):
        normalised = tuple(sorted(set(self.working_days or (1, 2, 3, 4, 5))))
        object.__setattr__(self, "working_days", normalised)

    def works(self, day):
        if day in self.holidays:
            return False
        if day in self.extra_working_days:
            return True
        return day.isoweekday() in self.working_days

    def next_working(self, day):
        cursor = day
        for _ in range(CALENDAR_SEARCH_LIMIT):
            if self.works(cursor):
                return cursor
            cursor += ONE_DAY
        raise ValueError("工作日历没有可用工作日，请检查工作日与例外设置")

    def prev_working(self, day):
        cursor = day
        for _ in range(CALENDAR_SEARCH_LIMIT):
            if self.works(cursor):
                return cursor
            cursor -= ONE_DAY
        raise ValueError("工作日历没有可用工作日，请检查工作日与例外设置")

    def shift(self, day, offset):
        """Move ``offset`` working days away from ``day`` (``0`` aligns forward)."""

        if offset == 0:
            return self.next_working(day)

        cursor = day
        remaining = abs(offset)
        step = ONE_DAY if offset > 0 else -ONE_DAY
        for _ in range(max(CALENDAR_SEARCH_LIMIT, _search_window(offset))):
            cursor += step
            if self.works(cursor):
                remaining -= 1
                if remaining == 0:
                    return cursor
        raise ValueError("Lag 超出工作日历可计算范围")

    def working_days_between(self, start, finish):
        """Inclusive count of working days from ``start`` to ``finish``."""

        if not start or not finish or finish < start:
            return 0

        total = 0
        cursor = start
        for _ in range((finish - start).days + 1):
            if self.works(cursor):
                total += 1
            cursor += ONE_DAY
        return total

    def finish_from_start(self, start, duration):
        return self.shift(self.next_working(start), max(1, int(duration)) - 1)

    def start_from_finish(self, finish, duration):
        return self.shift(self.prev_working(finish), -(max(1, int(duration)) - 1))


@dataclass
class PlanTask:
    """One schedulable row. Summaries are read-only aggregates."""

    id: int
    start: object = None
    finish: object = None
    duration: int = None
    constraint: str = CONSTRAINT_ASAP
    summary: bool = False
    # 里程碑只在明确标记时成立：Plane 里“开始=截止”是**一天**的任务，
    # 不是零工期里程碑（导出成 0 工期会让人在 Project 里看到错的任务类型）。
    milestone: bool = False
    # 手动计划（MS Project 的 Task Mode = Manually Scheduled）：日期由人填，引擎不推不拉，
    # 父项也不再由子项汇总。
    manual: bool = False
    parent_id: int = None
    name: str = ""
    # 任务日历（MS Project 的第二层日历）：有值时覆盖项目日历，
    # 该行的工期折算、跳过非工作日、Lag 全都按它算；None 表示跟随项目默认日历。
    calendar: object = None

    @property
    def anchor(self):
        """Earliest allowed start for a pinned row (``SNET``)."""

        if self.constraint == CONSTRAINT_SNET and self.start:
            return self.start
        return None

    def resolve(self, calendar):
        """Fill in whichever of duration / start / finish is missing."""

        if self.summary:
            return

        calendar = self.calendar or calendar

        if self.milestone:
            # 零工期：开始日即完成日。两端都有但不等时以开始日为准（拖动的就是左缘），
            # 落在非工作日则顺延到下一个工作日。
            self.duration = 1
            anchor = self.start or self.finish
            if anchor is None:
                return
            self.start = calendar.next_working(anchor)
            self.finish = self.start
            return

        if self.duration is None:
            if self.start and self.finish:
                self.duration = max(1, calendar.working_days_between(self.start, self.finish))
            else:
                self.duration = 1

        if self.start and not self.finish:
            self.finish = calendar.finish_from_start(self.start, self.duration)
        elif self.finish and not self.start:
            self.start = calendar.start_from_finish(self.finish, self.duration)
        elif self.start and self.finish:
            # Dates are what the user sees, so they win over a stale duration.
            self.duration = max(1, calendar.working_days_between(self.start, self.finish))


@dataclass(frozen=True)
class PlanLink:
    source: int
    target: int
    relation_type: str = "FS"
    lag_days: int = 0
    id: str = ""


@dataclass(frozen=True)
class PlanChange:
    task_id: int
    old_start: object
    old_finish: object
    new_start: object
    new_finish: object
    reason: str = ""


@dataclass(frozen=True)
class PlanViolation:
    task_id: int
    message: str
    link: PlanLink = None


class PlanOscillationError(Exception):
    """依赖形成环，日期会来回翻转。调用方必须整批放弃，不能写半成品。"""


@dataclass
class PlanResult:
    tasks: list = field(default_factory=list)
    changes: list = field(default_factory=list)
    violations: list = field(default_factory=list)
    oscillated: bool = False
    rounds: int = 0

    @property
    def has_conflict(self):
        return bool(self.violations) or self.oscillated


def _boundary(link, source, calendar):
    """Return the boundary the link imposes: ``("start"|"finish", date)``."""

    lag = link.lag_days

    if link.relation_type == "FS":
        # MS Project: FS 的 Lag 从"完成日的下一个工作日"起算，0 天也跨过周末。
        base = calendar.next_working(source.finish + ONE_DAY)
        return "start", base if lag == 0 else calendar.next_working(calendar.shift(base, lag))

    if link.relation_type == "SS":
        return "start", calendar.next_working(calendar.shift(source.start, lag))

    if link.relation_type == "FF":
        return "finish", calendar.prev_working(calendar.shift(source.finish, lag))

    if link.relation_type == "SF":
        # 后置完成日必须早于前置开始日；Lag 从"严格的前一个工作日"起算。
        base = calendar.prev_working(source.start - ONE_DAY)
        return "finish", base if lag == 0 else calendar.prev_working(calendar.shift(base, lag))

    raise ValueError(f"不支持的依赖类型：{link.relation_type}")


def reschedule(tasks, links, calendar=None, allow_pull=False, min_start=None, pull_ids=None):
    """Push (and optionally pull) successors until every link is satisfied.

    ``tasks`` is mutated in place and returned inside :class:`PlanResult` together
    with the list of changes and violations.

    ``pull_ids`` 把“允许把后置拉早”收窄到指定行：画 SF 时只允许动这条边的后置，
    否则一次建链会把整个项目里所有能提前的行一起往前压。
    """

    calendar = calendar or WorkingCalendar()
    by_id = {task.id: task for task in tasks}
    allowed_to_pull = frozenset(pull_ids or ())

    def can_pull(task_id):
        return allow_pull or task_id in allowed_to_pull

    for task in tasks:
        task.resolve(calendar)

    original = {task.id: (task.start, task.finish) for task in tasks}
    violations = []

    # 指向汇总行的关系永远排不动它（汇总日期由子项回滚而来），但静默跳过会让人以为"SS 没生效"。
    # 这里先统一报一次冲突，让画布和 toast 能说清原因，而不是悄悄不动。
    # 手动计划的行同理：日期是人填的，引擎只提示不动手。
    for link in links:
        target = by_id.get(link.target)
        if target is None:
            continue
        if target.summary and not target.manual:
            violations.append(
                PlanViolation(
                    task_id=target.id,
                    link=link,
                    message=(
                        f"Task {target.id} 是汇总行，日期由子项汇总，{link.relation_type} 不会移动它；"
                        "请在子项上建关系，或直接拖动子项"
                    ),
                )
            )
        elif target.manual:
            violations.append(
                PlanViolation(
                    task_id=target.id,
                    link=link,
                    message=(
                        f"Task {target.id} 是手动计划，日期不会被自动调整，{link.relation_type} 只记录不推动；"
                        "改成自动计划或手工挪它"
                    ),
                )
            )

    def signature():
        return tuple(
            (task.id, task.start, task.finish)
            for task in sorted(tasks, key=lambda item: item.id)
            if not task.summary
        )

    # 入场状态也算一帧：否则 A→B→A 的两轮环会被当成"从未见过"而多跑一轮。
    seen_signatures = {signature()}
    touch_count = {}
    change_budget = max(8, 4 * max(1, len(links)))
    oscillated = False
    rounds = 0

    for rounds in range(1, MAX_ROUNDS + 1):
        changed = False

        for link in links:
            source = by_id.get(link.source)
            target = by_id.get(link.target)
            if not source or not target or target.summary or target.manual:
                continue
            if not source.start or not source.finish:
                continue
            if not target.start or not target.finish:
                # A row without dates cannot be scheduled automatically; the caller
                # decides whether to seed it from the project start date.
                continue

            kind, boundary = _boundary(link, source, target.calendar or calendar)
            # 后置自己的日历决定它怎么跳非工作日、怎么由工期反推日期；
            # 前置只贡献边界日期，所以这条边一律用后置日历算。
            target_calendar = target.calendar or calendar

            # SF 反向传导：SF 约束的是「前置的开始」，所以后置完成日晚于边界时，MS Project 的做法是
            # 把前置的开始（连带完成）顶到后置完成之后，而不是让 SF 静默失效。
            # 只在拖动通道（allow_pull=False）生效：显式重算优先把后置拉回边界，符合「重算拉、拖动推」。
            if (
                link.relation_type == "SF"
                and kind == "finish"
                and boundary < target.finish
                and not can_pull(target.id)
            ):
                if source.summary or source.manual:
                    reason = "汇总行" if source.summary else "手动计划"
                    violations.append(
                        PlanViolation(
                            task_id=source.id,
                            link=link,
                            message=f"Task {source.id} 是{reason}，日期不会被自动调整，SF 无法把它的开始日往后顶",
                        )
                    )
                    continue
                required_start = (source.calendar or calendar).next_working(target.finish + ONE_DAY)
                if required_start > source.start:
                    source.start = required_start
                    source.finish = (source.calendar or calendar).finish_from_start(
                        required_start, source.duration
                    )
                    changed = True
                    touch_count[source.id] = touch_count.get(source.id, 0) + 1
                    if touch_count[source.id] > change_budget:
                        oscillated = True
                        break
                    continue

            if kind == "start":
                if boundary == target.start:
                    continue
                if boundary < target.start and not can_pull(target.id):
                    # §26.5: a drag only pushes successors; pulling earlier needs an explicit
                    # recalculation. (SF never lands here — its boundary is a finish.)
                    continue
                new_start = target_calendar.next_working(boundary)
                new_finish = target_calendar.finish_from_start(new_start, target.duration)
            else:
                if boundary == target.finish:
                    continue
                if boundary < target.finish and not can_pull(target.id):
                    continue
                new_finish = target_calendar.prev_working(boundary)
                new_start = target_calendar.start_from_finish(new_finish, target.duration)

            if not can_pull(target.id) and link.relation_type != "SF":
                if new_start < target.start or new_finish < target.finish:
                    continue

            if min_start and new_start < min_start and link.relation_type != "SF":
                # 其它关系不许把计划拉到项目最早开始日之前；SF 例外——它表达的就是
                # 「后置在前置开始之前收尾」，夹回项目开始日等于让 SF 永远不生效（§27.6 已调整）。
                new_start = target_calendar.next_working(min_start)
                new_finish = target_calendar.finish_from_start(new_start, target.duration)

            anchor = target.anchor
            if anchor and new_start < anchor:
                violations.append(
                    PlanViolation(
                        task_id=target.id,
                        link=link,
                        message=(
                            f"Task {target.id} 固定开始日 {anchor.isoformat()}，"
                            "依赖要求更早开始，已保持不动"
                        ),
                    )
                )
                new_start = anchor
                new_finish = target_calendar.finish_from_start(new_start, target.duration)

            if new_start == target.start and new_finish == target.finish:
                continue

            target.start = new_start
            target.finish = new_finish
            changed = True

            touch_count[target.id] = touch_count.get(target.id, 0) + 1
            if touch_count[target.id] > change_budget:
                # A dependency loop keeps pushing the same rows; stop instead of
                # writing thousands of rounds of drift.
                oscillated = True
                break

        if oscillated:
            break

        if not changed:
            break

        current = signature()
        if current in seen_signatures:
            oscillated = True
            break
        seen_signatures.add(current)

    else:
        # 跑满 MAX_ROUNDS 时最后一轮仍在改动，说明没收敛：不能把半成品当结果写库。
        if changed:
            oscillated = True

    if oscillated:
        # 真环：日期会来回翻转。整批回滚到进入引擎前的状态，绝不写半成品。
        for task in tasks:
            previous = original.get(task.id)
            if previous is not None:
                task.start, task.finish = previous

    changes = []
    for task in tasks:
        if task.summary or task.manual:
            continue
        old_start, old_finish = original.get(task.id, (None, None))
        if old_start == task.start and old_finish == task.finish:
            continue
        reason = "依赖约束 · 推移"
        if old_start and task.start and task.start < old_start:
            reason = "自动排期 · 提前"
        changes.append(
            PlanChange(
                task_id=task.id,
                old_start=old_start,
                old_finish=old_finish,
                new_start=task.start,
                new_finish=task.finish,
                reason=reason,
            )
        )

    return PlanResult(tasks=tasks, changes=changes, violations=violations, oscillated=oscillated, rounds=rounds)


def collect_summary_changes(tasks, before):
    """Changes for summary rows whose rolled-up dates moved.

    ``before`` is ``{task id: (start, finish)}`` captured before the rollup;
    the caller appends these to its change list so parents get persisted too.
    """

    changes = []
    for task in tasks:
        if not task.summary or task.manual:
            continue
        old = before.get(task.id)
        if old is None or old == (task.start, task.finish):
            continue
        # 汇总结果可能是"待排"（子项全都没有日期），这时也要落库成空，
        # 否则父项会一直挂着已经不成立的旧区间。
        changes.append(
            PlanChange(
                task_id=task.id,
                old_start=old[0],
                old_finish=old[1],
                new_start=task.start,
                new_finish=task.finish,
                reason="摘要汇总",
            )
        )
    return changes


def rollup_summaries(tasks):
    """Recompute start / finish of summary rows from their children.

    汇总行是**纯派生值**（MS Project 自动计划口径）：子项都没有日期时父项也回到
    "待排"，而不是留着上一轮汇总出来的旧日期——旧值会让导出和界面都显示一个
    已经不存在的区间。
    """

    children_by_parent = {}
    for task in tasks:
        if task.parent_id:
            children_by_parent.setdefault(task.parent_id, []).append(task)

    def rollup(task, depth=0):
        children = children_by_parent.get(task.id, [])
        if not children or depth > 32:
            return
        for child in children:
            rollup(child, depth + 1)
        if task.manual:
            # 手动计划的父项保留自己填的日期（MS Project 里手动摘要任务就是这样）。
            return
        starts = [child.start for child in children if child.start]
        finishes = [child.finish for child in children if child.finish]
        task.start = min(starts) if starts else None
        task.finish = max(finishes) if finishes else None

    for task in tasks:
        if task.summary or task.id in children_by_parent:
            task.summary = True
            rollup(task)

    return tasks


@dataclass(frozen=True)
class PlanFloat:
    """浮动时间（MS Project 的 Total Slack）。

    排程本身仍然只前推；这里再按「总浮动 = min(后继浮动 + 本条边余量)」倒着收敛一次，
    纯读不改日期——MS Project 也是先排程再算 float，两者不是同一件事。
    """

    task_id: int
    total_slack: int
    critical: bool


def _gap_days(link, source, target, calendar):
    """source 沿这条边还能往后挪多少个工作日而不顶到 target（按各自日历折算）。"""

    if not (source.start and source.finish and target.start and target.finish):
        return None

    if link.relation_type == "FS":
        span = calendar.working_days_between(source.finish, target.start)
    elif link.relation_type == "SS":
        span = calendar.working_days_between(source.start, target.start)
    elif link.relation_type == "FF":
        span = calendar.working_days_between(source.finish, target.finish)
    elif link.relation_type == "SF":
        span = calendar.working_days_between(source.start, target.finish)
    else:
        return None

    # working_days_between 是含端点的：两端都不算可用，再扣掉 Lag。
    return span - 2 - int(link.lag_days or 0)


def compute_float(tasks, links, calendar=None):
    """``sequence id -> PlanFloat``；汇总行与手动计划的行不参与（MS Project 同口径）。"""

    calendar = calendar or WorkingCalendar()
    schedulable = {
        task.id: task
        for task in tasks
        if not task.summary and not task.manual and task.start and task.finish
    }
    if not schedulable:
        return {}

    project_finish = max(task.finish for task in schedulable.values())

    slack = {}
    for task_id, task in schedulable.items():
        task_calendar = task.calendar or calendar
        # 尾部余量：这条链走完到项目完工日之间还剩多少工作日。
        slack[task_id] = max(0, task_calendar.working_days_between(task.finish, project_finish) - 1)

    # 反向收敛：源行的浮动不能超过「后继浮动 + 这条边的余量」。
    for _ in range(MAX_ROUNDS):
        changed = False
        for link in links:
            source = schedulable.get(link.source)
            target = schedulable.get(link.target)
            if source is None or target is None:
                continue
            gap = _gap_days(link, source, target, target.calendar or calendar)
            if gap is None:
                continue
            candidate = slack[target.id] + gap
            if candidate < slack[source.id]:
                slack[source.id] = candidate
                changed = True
        if not changed:
            break

    return {
        task_id: PlanFloat(task_id=task_id, total_slack=value, critical=value <= 0)
        for task_id, value in slack.items()
    }
