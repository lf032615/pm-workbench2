# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import datetime

import pytest

from plane.db.models import ProjectCalendar, ProjectCalendarException
from plane.utils.project_calendar import (
    DEFAULT_WORKING_DAYS,
    ensure_default_calendar,
    promote_fallback_default,
    set_default_calendar,
)


@pytest.fixture
def project(workspace, create_user):
    from plane.db.models import Project, ProjectMember

    project = Project.objects.create(
        name="Calendar Project",
        identifier="CAL",
        workspace=workspace,
        created_by=create_user,
    )
    ProjectMember.objects.create(project=project, member=create_user, role=20)
    return project


@pytest.mark.unit
@pytest.mark.django_db
class TestProjectCalendarModel:
    def test_ensure_default_calendar_creates_monday_to_friday(self, project, create_user):
        calendar = ensure_default_calendar(project, created_by=create_user)

        assert calendar.is_default is True
        assert calendar.working_days == DEFAULT_WORKING_DAYS
        assert calendar.timezone == project.timezone

    def test_ensure_default_calendar_is_idempotent(self, project, create_user):
        first = ensure_default_calendar(project, created_by=create_user)
        second = ensure_default_calendar(project, created_by=create_user)

        assert first.id == second.id
        assert ProjectCalendar.objects.filter(project=project).count() == 1

    def test_promoting_a_calendar_keeps_a_single_default(self, project, create_user):
        first = ensure_default_calendar(project, created_by=create_user)
        second = ProjectCalendar.objects.create(
            project=project,
            workspace=project.workspace,
            name="Korean calendar",
            timezone="Asia/Seoul",
            working_days=[1, 2, 3, 4, 5, 6],
        )

        set_default_calendar(project.id, second)

        assert ProjectCalendar.objects.filter(project=project, is_default=True).count() == 1
        assert ProjectCalendar.objects.get(pk=second.pk).is_default is True
        assert ProjectCalendar.objects.get(pk=first.pk).is_default is False

    def test_deleting_the_default_promotes_a_fallback(self, project, create_user):
        ensure_default_calendar(project, created_by=create_user)
        fallback = ProjectCalendar.objects.create(
            project=project,
            workspace=project.workspace,
            name="Fallback",
            working_days=[1, 2, 3, 4, 5],
        )
        ProjectCalendar.objects.get(project=project, is_default=True).delete()

        promoted = promote_fallback_default(project.id)

        assert promoted is not None
        assert ProjectCalendar.objects.filter(project=project, is_default=True).count() == 1
        assert ProjectCalendar.objects.get(pk=fallback.pk).is_default is True

    def test_same_date_can_only_exist_once_per_calendar(self, project, create_user):
        calendar = ensure_default_calendar(project, created_by=create_user)
        ProjectCalendarException.objects.create(
            calendar=calendar,
            project=project,
            workspace=project.workspace,
            date=datetime.date(2027, 6, 9),
            working=False,
            name="Custom",
        )

        # Soft-deleting the row frees the date again, which is what the exceptions PUT relies on
        ProjectCalendarException.objects.get(calendar=calendar).delete()

        ProjectCalendarException.objects.create(
            calendar=calendar,
            project=project,
            workspace=project.workspace,
            date=datetime.date(2027, 6, 9),
            working=True,
            name="Make-up",
        )

        assert ProjectCalendarException.objects.filter(calendar=calendar).count() == 1
