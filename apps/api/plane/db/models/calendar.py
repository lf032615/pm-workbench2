# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import models
from django.db.models import Q

# Module imports
from .project import ProjectBaseModel

# ISO weekday numbers: 1 = Monday ... 7 = Sunday
DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5]

CALENDAR_EXCEPTION_SOURCE_CUSTOM = "custom"
CALENDAR_EXCEPTION_SOURCE_PUBLIC_HOLIDAY = "public_holiday"
CALENDAR_EXCEPTION_SOURCES = (
    (CALENDAR_EXCEPTION_SOURCE_CUSTOM, "Custom"),
    (CALENDAR_EXCEPTION_SOURCE_PUBLIC_HOLIDAY, "Public holiday"),
)


class ProjectCalendar(ProjectBaseModel):
    """A named working calendar owned by a project.

    A project can hold several calendars (for example one per region), and exactly one of
    them may be marked as default at a time. Work items without an explicit calendar fall
    back to the project default.
    """

    name = models.CharField(max_length=255)
    timezone = models.CharField(max_length=64, default="UTC")
    # ISO weekday numbers, 1=Monday ... 7=Sunday
    working_days = models.JSONField(default=list)
    is_default = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Project Calendar"
        verbose_name_plural = "Project Calendars"
        db_table = "project_calendars"
        ordering = ("-is_default", "created_at")
        constraints = [
            models.UniqueConstraint(
                fields=["project"],
                condition=Q(is_default=True, deleted_at__isnull=True),
                name="uniq_active_default_calendar_per_project",
            )
        ]

    def __str__(self):
        return f"{self.name} <{self.project_id}>"


class ProjectCalendarException(ProjectBaseModel):
    """A single date that overrides the weekly rhythm of a calendar.

    ``working=False`` makes the date a holiday; ``working=True`` turns a normally
    non-working date into a working one (make-up workday).
    """

    calendar = models.ForeignKey(
        "db.ProjectCalendar",
        on_delete=models.CASCADE,
        related_name="exceptions",
    )
    date = models.DateField()
    working = models.BooleanField(default=False)
    name = models.CharField(max_length=255)
    source = models.CharField(
        max_length=32,
        choices=CALENDAR_EXCEPTION_SOURCES,
        default=CALENDAR_EXCEPTION_SOURCE_CUSTOM,
    )

    class Meta:
        verbose_name = "Project Calendar Exception"
        verbose_name_plural = "Project Calendar Exceptions"
        db_table = "project_calendar_exceptions"
        ordering = ("date",)
        constraints = [
            models.UniqueConstraint(
                fields=["calendar", "date"],
                condition=Q(deleted_at__isnull=True),
                name="uniq_active_calendar_exception_date",
            )
        ]

    def __str__(self):
        return f"{self.date} <{self.calendar_id}>"


class PublicHolidaySource(ProjectBaseModel):
    """Import metadata for public holiday data seeded into a calendar.

    Keeping the country/year/version lets an import be traced back and re-run idempotently.
    """

    calendar = models.ForeignKey(
        "db.ProjectCalendar",
        on_delete=models.CASCADE,
        related_name="holiday_sources",
    )
    country = models.CharField(max_length=16)
    year = models.IntegerField()
    version = models.CharField(max_length=64, default="v1")
    imported_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Public Holiday Source"
        verbose_name_plural = "Public Holiday Sources"
        db_table = "project_calendar_holiday_sources"
        ordering = ("-imported_at",)
        constraints = [
            models.UniqueConstraint(
                fields=["calendar", "country", "year"],
                condition=Q(deleted_at__isnull=True),
                name="uniq_active_holiday_source_per_calendar",
            )
        ]

    def __str__(self):
        return f"{self.country}-{self.year} <{self.calendar_id}>"
