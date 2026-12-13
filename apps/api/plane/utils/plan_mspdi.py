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


# MSPDI ``DayType``: 1 = Sunday … 7 = Saturday；引擎用的是 ISO 星期（1 = 周一 … 7 = 周日）。
ISO_TO_DAY_TYPE = {1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 1}
# Project 的 Text1…Text30 字段号从 188743731 起，自定义字段按顺序占用一列。
TEXT_FIELD_ID_BASE = 188743731
MAX_TEXT_FIELDS = 30


def _calendar_block(calendar):
    """把引擎的「每周哪几天上班」原样写成 Project 的标准日历（08:00-12:00 / 13:00-17:00）。"""

    working = {ISO_TO_DAY_TYPE[iso] for iso in calendar.working_days}
    lines = [
        "  <Calendars>",
        "    <Calendar>",
        "      <UID>1</UID>",
        "      <Name>标准</Name>",
        "      <IsBaseCalendar>1</IsBaseCalendar>",
        "      <BaseCalendarUID>-1</BaseCalendarUID>",
        "      <WeekDays>",
    ]
    for day_type in range(1, 8):
        lines.append("        <WeekDay>")
        lines.append(f"          <DayType>{day_type}</DayType>")
        lines.append(f"          <DayWorking>{1 if day_type in working else 0}</DayWorking>")
        if day_type in working:
            lines.extend(
                [
                    "          <WorkingTimes>",
                    "            <WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime>",
                    "            <WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime>",
                    "          </WorkingTimes>",
                ]
            )
        lines.append("        </WeekDay>")
    lines.extend(["      </WeekDays>"])

    # 项目日历里的假期与调休日也得带过去，否则 Project 打开后按周一至周五重算，
    # 跨节假日的任务工期会和这里算出来的差几天。
    holidays = sorted(getattr(calendar, "holidays", ()) or ())
    extra_days = sorted(getattr(calendar, "extra_working_days", ()) or ())
    if holidays or extra_days:
        lines.append("      <Exceptions>")
        for day in holidays:
            lines.extend(
                [
                    "        <Exception>",
                    f"          <Name>休息 {day.isoformat()}</Name>",
                    "          <Type>1</Type>",
                    "          <EnteredByOccurrences>0</EnteredByOccurrences>",
                    "          <TimePeriod>",
                    f"            <FromDate>{day.isoformat()}T00:00:00</FromDate>",
                    f"            <ToDate>{day.isoformat()}T23:59:00</ToDate>",
                    "          </TimePeriod>",
                    "          <DayWorking>0</DayWorking>",
                    "        </Exception>",
                ]
            )
        for day in extra_days:
            lines.extend(
                [
                    "        <Exception>",
                    f"          <Name>上班 {day.isoformat()}</Name>",
                    "          <Type>1</Type>",
                    "          <EnteredByOccurrences>0</EnteredByOccurrences>",
                    "          <TimePeriod>",
                    f"            <FromDate>{day.isoformat()}T00:00:00</FromDate>",
                    f"            <ToDate>{day.isoformat()}T23:59:00</ToDate>",
                    "          </TimePeriod>",
                    "          <DayWorking>1</DayWorking>",
                    "          <WorkingTimes>",
                    "            <WorkingTime><FromTime>08:0:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime>",
                    "            <WorkingTime><FromTime>13:0:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime>",
                    "          </WorkingTimes>",
                    "        </Exception>",
                ]
            )
        lines.append("      </Exceptions>")

    lines.extend(["    </Calendar>", "  </Calendars>"])
    return lines


def _extended_attribute_block(fields):
    """自定义字段的定义段：一列一个 Text 字段，Alias 用字段本名，Project 里直接按名字显示。"""

    if not fields:
        return []

    lines = ["  <ExtendedAttributes>"]
    for index, field in enumerate(fields[:MAX_TEXT_FIELDS]):
        field_id = TEXT_FIELD_ID_BASE + index
        name = f"Text{index + 1}"
        lines.extend(
            [
                "    <ExtendedAttribute>",
                f"      <FieldID>{field_id}</FieldID>",
                f"      <FieldName>{name}</FieldName>",
                f"      <Alias>{escape(str(field.get('name') or name))}</Alias>",
                "      <UserDef>1</UserDef>",
                "      <ElemType>20</ElemType>",  # 20 = Text
                "      <MaxMultiValues>1</MaxMultiValues>",
                "    </ExtendedAttribute>",
            ]
        )
    lines.append("  </ExtendedAttributes>")
    return lines


def _format_field_value(value):
    if isinstance(value, (list, tuple)):
        return "、".join(str(item) for item in value if item not in (None, ""))
    if isinstance(value, dict):
        return str(value.get("name") or value.get("value") or "")
    return "" if value is None else str(value)


def _collect_resources(ordered, assignees):
    """按出现顺序给每个人编号：同一个人在所有任务里共用同一个 Resource UID。

    返回 ``(resources, assignments)``，``assignments`` 是
    ``[(task sequence id, 人的 key)]``，保持任务顺序。
    """

    resources = {}
    assignments = []
    for task in ordered:
        for person in assignees.get(task.id) or ():
            key = str(person.get("id") or person.get("name") or "")
            if not key:
                continue
            if key not in resources:
                resources[key] = {
                    "uid": len(resources) + 1,
                    "name": person.get("name") or person.get("email") or key,
                    "email": person.get("email") or "",
                }
            assignments.append((task.id, key))
    return resources, assignments


def _resource_block(resources):
    if not resources:
        return []

    lines = ["  <Resources>"]
    for resource in resources.values():
        lines.extend(
            [
                "    <Resource>",
                f"      <UID>{resource['uid']}</UID>",
                f"      <ID>{resource['uid']}</ID>",
                f"      <Name>{escape(str(resource['name']))}</Name>",
                "      <Type>1</Type>",
                "      <IsNull>0</IsNull>",
            ]
        )
        if resource["email"]:
            lines.append(f"      <EmailAddress>{escape(str(resource['email']))}</EmailAddress>")
        lines.extend(
            [
                "      <MaxUnits>1</MaxUnits>",
                "      <CalendarUID>1</CalendarUID>",
                "    </Resource>",
            ]
        )
    lines.append("  </Resources>")
    return lines


def _assignment_block(assignments, resources, work_by_task, uid_by_task):
    """一条分工＝任务×人；Work 按人各算一份，任务 Work 是这些人的合计。"""

    if not assignments:
        return []

    lines = ["  <Assignments>"]
    for index, (task_id, key) in enumerate(assignments, start=1):
        lines.extend(
            [
                "    <Assignment>",
                f"      <UID>{index}</UID>",
                f"      <TaskUID>{uid_by_task[task_id]}</TaskUID>",
                f"      <ResourceUID>{resources[key]['uid']}</ResourceUID>",
                "      <Units>1</Units>",
                f"      <Work>{work_by_task.get(task_id, 'PT0H0M0S')}</Work>",
                "    </Assignment>",
            ]
        )
    lines.append("  </Assignments>")
    return lines


def build_mspdi(
    tasks,
    links,
    calendar=None,
    project_name="项目计划",
    fields=None,
    field_values=None,
    assignees=None,
):
    """Render ``tasks``/``links`` as an MSPDI document (Project 2003 schema).

    ``fields`` 是自定义字段定义（``[{"id", "name"}]``），``field_values`` 是
    ``{(task sequence id, field id): 值}``：两者一起写成 ExtendedAttribute，
    否则导出到 Project 里这部分列是空的。

    ``assignees`` 是 ``{task sequence id: [{"id", "name", "email"}]}``：写成
    Resources + Assignments，Project 打开后才有“谁做这件事”，也才有资源视图。
    """

    calendar = calendar or WorkingCalendar()
    fields = list(fields or [])[:MAX_TEXT_FIELDS]
    field_values = field_values or {}
    assignees = assignees or {}
    field_id_by_key = {field.get("id"): TEXT_FIELD_ID_BASE + index for index, field in enumerate(fields)}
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
        "  <CalendarUID>1</CalendarUID>",
        *_calendar_block(calendar),
        *_extended_attribute_block(fields),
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
        # 有负责人时任务工时是他/她们的总和，与下面 Assignments 的 Work 一致；
        # 没负责人沿用“一个人从头做到尾”的口径。
        headcount = max(
            1,
            len(
                {str(person.get("id") or person.get("name") or "") for person in (assignees.get(task.id) or ())} - {""}
            ),
        )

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
                f"      <Work>{'PT0H0M0S' if milestone else _duration(days * headcount)}</Work>",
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
                "      <CalendarUID>1</CalendarUID>",
            ]
        )

        # 自定义字段值：一行内按字段顺序写出，空值不写，Project 里显示为空白。
        for field in fields:
            field_id = field_id_by_key.get(field.get("id"))
            if field_id is None:
                continue
            value = _format_field_value(field_values.get((task.id, field.get("id"))))
            if not value:
                continue
            lines.extend(
                [
                    "      <ExtendedAttribute>",
                    f"        <FieldID>{field_id}</FieldID>",
                    f"        <Value>{escape(value)}</Value>",
                    "      </ExtendedAttribute>",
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

    lines.extend(["  </Tasks>"])
    resources, assignment_rows = _collect_resources(ordered, assignees)
    if assignment_rows:
        # 每人的工作量＝该任务一个人做满同一段工期，任务上的 Work 已按人数放大。
        per_person_work = {
            task.id: "PT0H0M0S"
            if getattr(task, "milestone", False)
            else _duration(
                working_days_between(_as_date(task.start), _as_date(task.finish) or _as_date(task.start), calendar)
            )
            for task in ordered
        }
        lines.extend(_resource_block(resources))
        lines.extend(_assignment_block(assignment_rows, resources, per_person_work, uid_by_id))
    lines.append("</Project>")
    return "\n".join(lines)
