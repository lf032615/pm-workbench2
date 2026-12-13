# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import datetime

# Django imports
from django.db import transaction

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.calendar import (
    CalendarExceptionPayloadSerializer,
    CalendarSerializer,
    CalendarWriteSerializer,
)
from plane.db.models import ProjectCalendar, ProjectCalendarException, PublicHolidaySource
from plane.db.models.calendar import (
    CALENDAR_EXCEPTION_SOURCE_CUSTOM,
    CALENDAR_EXCEPTION_SOURCE_PUBLIC_HOLIDAY,
)
from plane.utils.project_calendar import (
    DEFAULT_WORKING_DAYS,
    promote_fallback_default,
    set_default_calendar,
)
from plane.utils.public_holidays import (
    AVAILABLE_COUNTRIES,
    flatten_dataset,
    get_public_holiday_dataset,
)
from .. import BaseAPIView, BaseViewSet


def _as_bool(raw, default=False):
    """JSON / 表单里的 `"false"` 不能被 bool() 当成真。"""

    if isinstance(raw, bool):
        return raw
    if raw is None or raw == "":
        return default
    if isinstance(raw, str):
        return raw.strip().lower() in ("1", "true", "yes", "on")
    return bool(raw)


class ProjectCalendarViewSet(BaseViewSet):
    model = ProjectCalendar

    def get_serializer_class(self):
        if self.action in ["create", "partial_update", "update"]:
            return CalendarWriteSerializer
        return CalendarSerializer

    def get_queryset(self):
        # Always scoped by workspace slug AND project: a bare UUID must not reach another project
        return (
            ProjectCalendar.objects.filter(
                workspace__slug=self.kwargs.get("slug"),
                project_id=self.kwargs.get("project_id"),
            )
            .select_related("project")
            .prefetch_related("exceptions")
        )

    def _project(self):
        from plane.db.models import Project

        return Project.objects.get(pk=self.kwargs.get("project_id"), workspace__slug=self.kwargs.get("slug"))

    def _calendar(self, pk):
        calendar = self.get_queryset().filter(pk=pk).first()
        if not calendar:
            return None
        return calendar

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def list(self, request, slug, project_id):
        # 读接口不建数据：新建项目时已经落过默认日历，老项目缺日历由引擎按默认周次回退，
        # 需要日历行就显式 POST 一条。
        queryset = self.get_queryset().order_by("-is_default", "created_at")
        serializer = CalendarSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN])
    def create(self, request, slug, project_id):
        project = self._project()
        serializer = CalendarWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        wants_default = serializer.validated_data.pop("is_default", False)
        calendar = ProjectCalendar.objects.create(
            project=project,
            workspace=project.workspace,
            name=serializer.validated_data["name"],
            timezone=serializer.validated_data.get("timezone") or project.timezone or "UTC",
            working_days=serializer.validated_data.get("working_days") or list(DEFAULT_WORKING_DAYS),
            is_default=False,
            created_by=request.user,
        )
        if wants_default or not self.get_queryset().filter(is_default=True).exists():
            set_default_calendar(project.id, calendar)

        return Response(CalendarSerializer(self._calendar(calendar.id)).data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def retrieve(self, request, slug, project_id, pk=None):
        calendar = self._calendar(pk)
        if not calendar:
            return Response({"error": "Calendar not found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(CalendarSerializer(calendar).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN])
    def partial_update(self, request, slug, project_id, pk=None):
        calendar = self._calendar(pk)
        if not calendar:
            return Response({"error": "Calendar not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = CalendarWriteSerializer(calendar, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        wants_default = serializer.validated_data.pop("is_default", None)
        for field, value in serializer.validated_data.items():
            setattr(calendar, field, value)
        calendar.save()

        if wants_default is True and not calendar.is_default:
            set_default_calendar(project_id, calendar)
        elif wants_default is False and calendar.is_default:
            # A project must keep a default; clear it explicitly only by promoting another one
            return Response(
                {"error": "Promote another calendar to default instead of unsetting this one"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(CalendarSerializer(self._calendar(calendar.id)).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN])
    def destroy(self, request, slug, project_id, pk=None):
        calendar = self._calendar(pk)
        if not calendar:
            return Response({"error": "Calendar not found"}, status=status.HTTP_404_NOT_FOUND)

        was_default = calendar.is_default
        calendar.delete()
        if was_default:
            promote_fallback_default(project_id)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def exceptions(self, request, slug, project_id, pk=None):
        """Read the full exception set for a calendar."""

        calendar = self._calendar(pk)
        if not calendar:
            return Response({"error": "Calendar not found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(CalendarSerializer(calendar).data["exceptions"], status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN])
    def update_exceptions(self, request, slug, project_id, pk=None):
        """Replace the whole exception set of a calendar atomically.

        The client sends the complete collection, so removals are expressed by omission
        instead of a separate delete endpoint.
        """

        calendar = self._calendar(pk)
        if not calendar:
            return Response({"error": "Calendar not found"}, status=status.HTTP_404_NOT_FOUND)

        payload = request.data.get("exceptions", request.data)
        if not isinstance(payload, list):
            return Response({"error": "exceptions must be a list"}, status=status.HTTP_400_BAD_REQUEST)

        parsed = []
        seen_dates = set()
        for item in payload:
            serializer = CalendarExceptionPayloadSerializer(data=item)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            if data["date"] in seen_dates:
                return Response(
                    {"error": f"Duplicate exception date: {data['date'].isoformat()}"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            seen_dates.add(data["date"])
            parsed.append(data)

        with transaction.atomic():
            existing = {
                exception.date: exception
                for exception in ProjectCalendarException.objects.select_for_update().filter(calendar=calendar)
            }
            to_create = []
            for data in parsed:
                current = existing.pop(data["date"], None)
                if current is None:
                    to_create.append(
                        ProjectCalendarException(
                            calendar=calendar,
                            project=calendar.project,
                            workspace=calendar.workspace,
                            date=data["date"],
                            working=data["working"],
                            name=data["name"],
                            source=data["source"],
                            created_by=request.user,
                        )
                    )
                elif (
                    current.working != data["working"]
                    or current.name != data["name"]
                    or current.source != data["source"]
                ):
                    current.working = data["working"]
                    current.name = data["name"]
                    current.source = data["source"]
                    current.save(update_fields=["working", "name", "source", "updated_at"])

            if to_create:
                ProjectCalendarException.objects.bulk_create(to_create)

            # Anything left in `existing` was omitted by the client: remove it
            for removed in existing.values():
                removed.delete()

        return Response(CalendarSerializer(self._calendar(calendar.id)).data, status=status.HTTP_200_OK)


class CalendarPublicHolidayPreviewEndpoint(BaseAPIView):
    """Lists the countries/years with a built-in, official public holiday dataset."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        return Response({"countries": AVAILABLE_COUNTRIES}, status=status.HTTP_200_OK)


class CalendarPublicHolidayImportEndpoint(BaseAPIView):
    """Preview or apply a public holiday import for one calendar.

    ``preview=true`` (default) only reports what would happen; ``preview=false`` writes
    the change set in one transaction. Custom exceptions are never overwritten unless
    ``overwrite=true`` is passed explicitly.
    """

    def _build_plan(self, calendar, dataset, overwrite):
        existing = {
            exception.date: exception
            for exception in ProjectCalendarException.objects.filter(calendar=calendar)
        }

        add, update, skip, conflict = [], [], [], []
        for entry in flatten_dataset(dataset):
            date = datetime.date.fromisoformat(entry["date"])
            current = existing.get(date)
            item = {
                "date": entry["date"],
                "name": entry["name"],
                "working": entry["working"],
            }
            if current is None:
                add.append(item)
                continue
            if current.source == CALENDAR_EXCEPTION_SOURCE_CUSTOM and not overwrite:
                conflict.append({**item, "existing_name": current.name, "existing_working": current.working})
                continue
            if current.working == entry["working"] and current.name == entry["name"]:
                skip.append(item)
            else:
                update.append({**item, "existing_name": current.name, "existing_working": current.working})
        return add, update, skip, conflict

    def _apply(self, calendar, dataset, add, update, overwrite, user, country, year, version):
        created_entries = []
        with transaction.atomic():
            existing = {
                exception.date: exception
                for exception in ProjectCalendarException.objects.select_for_update().filter(calendar=calendar)
            }
            for item in add:
                created_entries.append(
                    ProjectCalendarException(
                        calendar=calendar,
                        project=calendar.project,
                        workspace=calendar.workspace,
                        date=datetime.date.fromisoformat(item["date"]),
                        working=item["working"],
                        name=item["name"],
                        source=CALENDAR_EXCEPTION_SOURCE_PUBLIC_HOLIDAY,
                        created_by=user,
                    )
                )
            for item in update:
                date = datetime.date.fromisoformat(item["date"])
                current = existing.get(date)
                if current is None:
                    continue
                if current.source == CALENDAR_EXCEPTION_SOURCE_CUSTOM and not overwrite:
                    continue
                current.working = item["working"]
                current.name = item["name"]
                current.source = CALENDAR_EXCEPTION_SOURCE_PUBLIC_HOLIDAY
                current.save(update_fields=["working", "name", "source", "updated_at"])
            if created_entries:
                ProjectCalendarException.objects.bulk_create(created_entries)

            source = PublicHolidaySource.objects.filter(calendar=calendar, country=country, year=year).first()
            if source is None:
                PublicHolidaySource.objects.create(
                    calendar=calendar,
                    project=calendar.project,
                    workspace=calendar.workspace,
                    country=country,
                    year=year,
                    version=version,
                    created_by=user,
                )
            elif source.version != version:
                source.version = version
                source.save(update_fields=["version", "imported_at"])

    @allow_permission([ROLE.ADMIN])
    def post(self, request, slug, project_id, pk=None):
        calendar = ProjectCalendar.objects.filter(
            pk=pk, workspace__slug=slug, project_id=project_id
        ).first()
        if not calendar:
            return Response({"error": "Calendar not found"}, status=status.HTTP_404_NOT_FOUND)

        country = (request.data.get("country") or "").upper()
        try:
            year = int(request.data.get("year"))
        except (TypeError, ValueError):
            return Response({"error": "A valid year is required"}, status=status.HTTP_400_BAD_REQUEST)

        dataset = get_public_holiday_dataset(country, year)
        if dataset is None:
            return Response(
                {"error": f"No verified public holiday dataset for {country} {year}"},
                status=status.HTTP_404_NOT_FOUND,
            )

        overwrite = _as_bool(request.data.get("overwrite", False), default=False)
        preview = _as_bool(request.data.get("preview", True), default=True)

        add, update, skip, conflict = self._build_plan(calendar, dataset, overwrite)

        if not preview:
            self._apply(
                calendar,
                dataset,
                add,
                update,
                overwrite,
                request.user,
                country,
                year,
                dataset["version"],
            )

        return Response(
            {
                "country": country,
                "year": year,
                "version": dataset["version"],
                "source": dataset["source"],
                "applied": not preview,
                "summary": {
                    "add": len(add),
                    "update": len(update),
                    "skip": len(skip),
                    "conflict": len(conflict),
                },
                "details": {"add": add, "update": update, "skip": skip, "conflict": conflict},
            },
            status=status.HTTP_200_OK,
        )
