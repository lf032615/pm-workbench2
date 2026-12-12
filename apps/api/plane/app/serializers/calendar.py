# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from .base import BaseSerializer
from plane.db.models import ProjectCalendar, ProjectCalendarException
from plane.db.models.calendar import CALENDAR_EXCEPTION_SOURCE_CUSTOM, CALENDAR_EXCEPTION_SOURCES
from plane.utils.project_calendar import DEFAULT_WORKING_DAYS


def normalize_working_days(value):
    """Validate a ISO weekday list: integers 1-7, no duplicates, no gaps in meaning."""

    if not isinstance(value, (list, tuple)):
        raise serializers.ValidationError("working_days must be a list of ISO weekday numbers (1-7)")

    normalized = []
    for day in value:
        if isinstance(day, bool) or not isinstance(day, int):
            raise serializers.ValidationError("working_days must contain integers between 1 and 7")
        if day < 1 or day > 7:
            raise serializers.ValidationError("working_days must contain integers between 1 and 7")
        normalized.append(day)

    # Duplicates are dropped rather than rejected: the set is what matters
    normalized = sorted(set(normalized))
    if not normalized:
        raise serializers.ValidationError("At least one working day is required")
    return normalized


class CalendarExceptionSerializer(BaseSerializer):
    class Meta:
        model = ProjectCalendarException
        fields = ["id", "date", "working", "name", "source"]
        read_only_fields = ["id"]


class CalendarSerializer(BaseSerializer):
    exceptions = CalendarExceptionSerializer(many=True, read_only=True)

    class Meta:
        model = ProjectCalendar
        fields = [
            "id",
            "name",
            "timezone",
            "working_days",
            "is_default",
            "exceptions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_working_days(self, value):
        return normalize_working_days(value)


class CalendarWriteSerializer(BaseSerializer):
    class Meta:
        model = ProjectCalendar
        fields = ["name", "timezone", "working_days", "is_default"]

    def validate_working_days(self, value):
        return normalize_working_days(value)

    def validate_name(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Calendar name is required")
        return value

    def validate_timezone(self, value):
        # Keep the column honest: an unknown zone would break working-day rendering
        import zoneinfo

        try:
            zoneinfo.ZoneInfo(value)
        except Exception:
            raise serializers.ValidationError("Unknown timezone")
        return value

    def create(self, validated_data):
        validated_data.setdefault("working_days", list(DEFAULT_WORKING_DAYS))
        return super().create(validated_data)


class CalendarExceptionPayloadSerializer(serializers.Serializer):
    """Validates the whole exception collection sent to ``PUT .../exceptions/``."""

    date = serializers.DateField()
    name = serializers.CharField(max_length=255, allow_blank=False, trim_whitespace=True)
    working = serializers.BooleanField(default=False)
    source = serializers.ChoiceField(
        choices=[value for value, _label in CALENDAR_EXCEPTION_SOURCES],
        default=CALENDAR_EXCEPTION_SOURCE_CUSTOM,
    )

    class Meta:
        ref_name = "CalendarExceptionPayload"
