# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Helpers that keep the "exactly one default calendar per project" invariant."""

# Django imports
from django.db import transaction

# Module imports
from plane.db.models import Project, ProjectCalendar

DEFAULT_CALENDAR_NAME = "标准工作日历"
DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5]


def get_active_calendars(project_id):
    return ProjectCalendar.objects.filter(project_id=project_id)


def ensure_default_calendar(project, created_by=None):
    """Make sure a project owns at least one calendar, and that one is the default.

    Safe to call repeatedly: it returns the current default calendar when one exists.
    """

    existing_default = get_active_calendars(project.id).filter(is_default=True).first()
    if existing_default:
        return existing_default

    with transaction.atomic():
        # Lock the project row so two concurrent creators cannot both insert a default.
        Project.objects.select_for_update().filter(pk=project.pk).first()
        existing_default = get_active_calendars(project.id).filter(is_default=True).first()
        if existing_default:
            return existing_default

        any_calendar = get_active_calendars(project.id).order_by("created_at").first()
        if any_calendar:
            any_calendar.is_default = True
            any_calendar.save(update_fields=["is_default"])
            return any_calendar

        return ProjectCalendar.objects.create(
            project=project,
            workspace=project.workspace,
            name=DEFAULT_CALENDAR_NAME,
            timezone=project.timezone or "UTC",
            working_days=list(DEFAULT_WORKING_DAYS),
            is_default=True,
            created_by=created_by,
        )


def set_default_calendar(project_id, calendar):
    """Promote ``calendar`` to be the project default inside one transaction."""

    with transaction.atomic():
        ProjectCalendar.objects.select_for_update().filter(project_id=project_id).values_list("id", flat=True)
        ProjectCalendar.objects.filter(project_id=project_id, is_default=True).exclude(pk=calendar.pk).update(
            is_default=False
        )
        if not calendar.is_default:
            calendar.is_default = True
            calendar.save(update_fields=["is_default"])
    return calendar


def promote_fallback_default(project_id):
    """After the default calendar is deleted, promote another active calendar if one exists."""

    with transaction.atomic():
        calendars = ProjectCalendar.objects.select_for_update().filter(project_id=project_id).order_by("created_at")
        if calendars.filter(is_default=True).exists():
            return
        fallback = calendars.first()
        if fallback:
            fallback.is_default = True
            fallback.save(update_fields=["is_default"])
        return fallback


def resolve_calendar_for_issue(issue):
    """Return the calendar a work item should follow, falling back to the project default."""

    if issue.calendar_id:
        return issue.calendar
    return ProjectCalendar.objects.filter(project_id=issue.project_id, is_default=True).first()
