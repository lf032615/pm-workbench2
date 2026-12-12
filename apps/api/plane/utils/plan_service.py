# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Glue between the database and the pure scheduling engine.

Everything that touches Django lives here so ``plan_schedule`` stays testable
without a database, and so the API, the export pipeline and the background jobs
all read the plan the same way.
"""

# Django imports
from django.db import transaction

# Module imports
from plane.db.models import Issue, IssueScheduleDependency, ProjectCalendar, ProjectCalendarException
from plane.utils.plan_schedule import (
    PlanLink,
    PlanTask,
    WorkingCalendar,
    reschedule,
    rollup_summaries,
)

DEFAULT_WORKING_DAYS = (1, 2, 3, 4, 5)


def build_working_calendar(project_id, calendar_id=None):
    """Project default calendar (or an explicit one) as engine input."""

    calendars = ProjectCalendar.objects.filter(project_id=project_id)
    calendar = calendars.filter(pk=calendar_id).first() if calendar_id else calendars.filter(is_default=True).first()
    if not calendar:
        return WorkingCalendar()

    exceptions = ProjectCalendarException.objects.filter(calendar=calendar)
    holidays = frozenset(item.date for item in exceptions if not item.working)
    extra = frozenset(item.date for item in exceptions if item.working)

    return WorkingCalendar(
        working_days=tuple(calendar.working_days or DEFAULT_WORKING_DAYS),
        holidays=holidays,
        extra_working_days=extra,
    )


def load_plan(project_id):
    """Read every dated work item plus the dependency edges of one project."""

    issues = list(
        Issue.objects.filter(project_id=project_id, archived_at__isnull=True)
        .select_related("parent")
        .only(
            "id",
            "sequence_id",
            "name",
            "start_date",
            "target_date",
            "parent_id",
            "plan_constraint",
            "parent__sequence_id",
        )
    )
    by_sequence = {issue.sequence_id: issue for issue in issues}
    issue_ids = {issue.id for issue in issues}
    parent_sequences = {issue.parent.sequence_id for issue in issues if issue.parent_id}

    tasks = [
        PlanTask(
            id=issue.sequence_id,
            start=issue.start_date,
            finish=issue.target_date,
            constraint=issue.plan_constraint or "ASAP",
            summary=issue.sequence_id in parent_sequences,
            parent_id=issue.parent.sequence_id if issue.parent_id else None,
            name=issue.name,
        )
        for issue in issues
    ]

    dependencies = IssueScheduleDependency.objects.filter(project_id=project_id).select_related(
        "source_issue", "target_issue"
    )
    links = [
        PlanLink(
            id=str(dependency.id),
            source=dependency.source_issue.sequence_id,
            target=dependency.target_issue.sequence_id,
            relation_type=dependency.relation_type,
            lag_days=dependency.lag_days,
        )
        for dependency in dependencies
        if dependency.source_issue_id in issue_ids and dependency.target_issue_id in issue_ids
    ]

    return tasks, links, by_sequence


def dependency_map(project_id):
    """``target sequence id -> list of predecessor expressions`` for the left column."""

    dependencies = IssueScheduleDependency.objects.filter(project_id=project_id).select_related(
        "source_issue", "target_issue"
    )
    mapping = {}
    for dependency in dependencies:
        lag = ""
        if dependency.lag_days:
            lag = f"{'+' if dependency.lag_days > 0 else '-'}{abs(dependency.lag_days)}D"
        mapping.setdefault(dependency.target_issue.sequence_id, []).append(
            f"{dependency.source_issue.sequence_id}{dependency.relation_type}{lag}"
        )
    return {key: ",".join(value) for key, value in mapping.items()}


def would_create_cycle(source_issue_id, target_issue_id, project_id):
    """True when ``source -> target`` would close a loop in the dependency graph."""

    if source_issue_id == target_issue_id:
        return True

    edges = {}
    for dependency in IssueScheduleDependency.objects.filter(project_id=project_id).values_list(
        "source_issue_id", "target_issue_id"
    ):
        edges.setdefault(dependency[0], set()).add(dependency[1])

    stack = [target_issue_id]
    visited = set()
    while stack:
        current = stack.pop()
        if current == source_issue_id:
            return True
        if current in visited:
            continue
        visited.add(current)
        stack.extend(edges.get(current, ()))
    return False


def save_expression(issue, predecessors):
    """Replace the predecessor edges of one work item with ``predecessors``."""

    IssueScheduleDependency.objects.filter(target_issue=issue).delete()
    created = []
    for predecessor in predecessors:
        source = Issue.objects.filter(project_id=issue.project_id, sequence_id=predecessor.sequence_id).first()
        if not source:
            continue
        created.append(
            IssueScheduleDependency.objects.create(
                project_id=issue.project_id,
                source_issue=source,
                target_issue=issue,
                relation_type=predecessor.relation_type,
                lag_days=predecessor.lag_days,
            )
        )
    return created


def apply_reschedule(project_id, allow_pull=False, issue_ids=None):
    """Run the engine over the project and persist the resulting dates.

    ``issue_ids`` narrows the write to the rows the caller actually touched,
    which keeps an unrelated concurrent edit from being overwritten.
    """

    tasks, links, by_sequence = load_plan(project_id)
    if issue_ids is not None:
        allowed = {by_sequence[sequence_id].id for sequence_id in issue_ids if sequence_id in by_sequence}
    else:
        allowed = None

    calendar = build_working_calendar(project_id)
    result = reschedule(tasks, links, calendar=calendar, allow_pull=allow_pull)
    rollup_summaries(result.tasks)

    with transaction.atomic():
        for change in result.changes:
            issue = by_sequence.get(change.task_id)
            if not issue or not change.new_start or not change.new_finish:
                continue
            if allowed is not None and issue.id not in allowed:
                continue
            Issue.objects.filter(pk=issue.id).update(
                start_date=change.new_start,
                target_date=change.new_finish,
            )

    return result
