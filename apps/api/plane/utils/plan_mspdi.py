# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""MSPDI (Microsoft Project XML) writer for the planning layer.

The engine works in whole working days; Microsoft Project needs timestamps, so
every day is exported as 08:00 → 17:00 exactly like the plan documents state.
Nothing here touches the ORM, which keeps the writer unit-testable.
"""

from datetime import date, datetime, time, timedelta
from xml.sax.saxutils import escape

from plane.utils.plan_schedule import WorkingCalendar

# MSPDI ``Type`` codes on PredecessorLink: FF=0, FS=1, SF=2, SS=3.
RELATION_TYPE_CODES = {"FF": 0, "FS": 1, "SF": 2, "SS": 3}

START_TIME = time(8, 0, 0)
FINISH_TIME = time(17, 0, 0)
MINUTES_PER_DAY = 480
LINK_LAG_UNITS_PER_DAY = MINUTES_PER_DAY * 10
DURATION_FORMAT_DAYS = 7


def _stamp(day, at):
    if isinstance(day, datetime):
        day = day.date()
    return f"{day.isoformat()}T{at.strftime('%H:%M:%S')}"


def _as_date(value):
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return datetime.fromisoformat(str(value)[:10]).date()


def working_days_between(start, finish, calendar):
    """Inclusive count of working days, never below one."""

    if not start or not finish or finish < start:
        return 1

    total = 0
    cursor = start
    guard = 0
    while cursor <= finish and guard < 4000:
        if calendar.works(cursor):
            total += 1
        cursor += timedelta(days=1)
        guard += 1
    return max(total, 1)


def _duration(days):
    return f"PT{days * 8}H0M0S"


def _outline(tasks):
    """``sequence id -> (outline level, outline number)`` using the parent links."""

    by_id = {task.id: task for task in tasks}
    children = {}
    roots = []
    for task in tasks:
        parent_id = task.parent_id if task.parent_id in by_id else None
        if parent_id is None:
            roots.append(task.id)
        else:
            children.setdefault(parent_id, []).append(task.id)

    for bucket in children.values():
        bucket.sort()

    outline = {}

    def walk(task_id, level, prefix):
        outline[task_id] = (level, ".".join(prefix))
        for index, child_id in enumerate(children.get(task_id, []), start=1):
            walk(child_id, level + 1, prefix + [str(index)])

    for index, root_id in enumerate(sorted(roots), start=1):
        walk(root_id, 1, [str(index)])

    return outline


def outline_numbers(tasks):
    """Public wrapper: ``sequence id -> (outline level, "1.2.3")``, shared with the Plan API."""

    return _outline(tasks)


def build_mspdi(tasks, links, calendar=None, project_name="项目计划"):
    """Render ``tasks``/``links`` as an MSPDI document (Project 2003 schema)."""

    calendar = calendar or WorkingCalendar()
    ordered = sorted(tasks, key=lambda task: task.id)
    uid_by_id = {task.id: index for index, task in enumerate(ordered, start=1)}
    outline = _outline(ordered)
    predecessors = {}
    for link in links:
        if link.source in uid_by_id and link.target in uid_by_id:
            predecessors.setdefault(link.target, []).append(link)

    starts = [_as_date(task.start) for task in ordered if task.start]
    finishes = [_as_date(task.finish) for task in ordered if task.finish]
    project_start = min(starts) if starts else date.today()
    project_finish = max(finishes) if finishes else project_start
    created = datetime.now().strftime("%Y-%m-%dT%H:%M:%S")

    lines = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Project xmlns="http://schemas.microsoft.com/project">',
        f"  <Name>{escape(project_name)}</Name>",
        f"  <Title>{escape(project_name)}</Title>",
        f"  <CreationDate>{created}</CreationDate>",
        "  <ScheduleFromStart>1</ScheduleFromStart>",
        f"  <StartDate>{_stamp(project_start, START_TIME)}</StartDate>",
        f"  <FinishDate>{_stamp(project_finish, FINISH_TIME)}</FinishDate>",
        f"  <MinutesPerDay>{MINUTES_PER_DAY}</MinutesPerDay>",
        f"  <MinutesPerWeek>{MINUTES_PER_DAY * 5}</MinutesPerWeek>",
        "  <DaysPerMonth>20</DaysPerMonth>",
        "  <DefaultStartTime>08:00:00</DefaultStartTime>",
        "  <DefaultFinishTime>17:00:00</DefaultFinishTime>",
        "  <Tasks>",
    ]

    for task in ordered:
        start = _as_date(task.start)
        finish = _as_date(task.finish) or start
        level, number = outline.get(task.id, (1, str(uid_by_id[task.id])))
        days = working_days_between(start, finish, calendar)
        # 只认显式里程碑标记：开始=截止是一天任务，不是零工期里程碑。
        milestone = bool(getattr(task, "milestone", False))
        summary = any(other.parent_id == task.id for other in ordered)
        uid = uid_by_id[task.id]

        lines.extend(
            [
                "    <Task>",
                f"      <UID>{uid}</UID>",
                f"      <ID>{uid}</ID>",
                f"      <Name>{escape(task.name or f'任务 {task.id}')}</Name>",
                "      <Type>1</Type>",
                "      <IsNull>0</IsNull>",
                f"      <CreateDate>{created}</CreateDate>",
                f"      <WBS>{number}</WBS>",
                f"      <OutlineNumber>{number}</OutlineNumber>",
                f"      <OutlineLevel>{level}</OutlineLevel>",
                f"      <Start>{_stamp(start, START_TIME) if start else ''}</Start>",
                f"      <Finish>{_stamp(finish, FINISH_TIME) if finish else ''}</Finish>",
                f"      <Duration>{'PT0H0M0S' if milestone else _duration(days)}</Duration>",
                f"      <DurationFormat>{DURATION_FORMAT_DAYS}</DurationFormat>",
                f"      <Work>{'PT0H0M0S' if milestone else _duration(days)}</Work>",
                "      <ResumeValid>0</ResumeValid>",
                "      <EffortDriven>0</EffortDriven>",
                "      <Recurring>0</Recurring>",
                "      <OverAllocated>0</OverAllocated>",
                "      <Estimated>0</Estimated>",
                f"      <Milestone>{1 if milestone else 0}</Milestone>",
                f"      <Summary>{1 if summary else 0}</Summary>",
                "      <Critical>0</Critical>",
                "      <IsSubproject>0</IsSubproject>",
                "      <ExternalTask>0</ExternalTask>",
            ]
        )

        for link in predecessors.get(task.id, []):
            lag = int(link.lag_days or 0) * LINK_LAG_UNITS_PER_DAY
            lines.extend(
                [
                    "      <PredecessorLink>",
                    f"        <PredecessorUID>{uid_by_id[link.source]}</PredecessorUID>",
                    f"        <Type>{RELATION_TYPE_CODES.get(link.relation_type, 1)}</Type>",
                    "        <CrossProject>0</CrossProject>",
                    f"        <LinkLag>{lag}</LinkLag>",
                    f"        <LagFormat>{DURATION_FORMAT_DAYS}</LagFormat>",
                    "      </PredecessorLink>",
                ]
            )

        lines.append("    </Task>")

    lines.extend(["  </Tasks>", "</Project>"])
    return "\n".join(lines)
