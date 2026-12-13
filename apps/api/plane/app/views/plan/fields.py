# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""项目级自定义字段、字段值与甘特左栏列布局。

这三张表补的是 ClickUp 那类"字段库"能力：Plane 自带属性（状态／优先级／负责人／
日期／工期）仍是固定列，这里只允许项目自己加列，并把每个人在甘特左栏的列顺序、
列宽、显隐按用户存下来。写字段值不动计划版本号——它不改日期、不触发重排。
"""

# Django imports
from django.db import transaction
from django.shortcuts import get_object_or_404

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.db.models import Issue, IssueCustomField, IssueCustomFieldValue, PlanColumnPreference
from plane.db.models.plan import (
    DEFAULT_FIELD_WIDTH,
    FIELD_TYPE_CHOICES,
    FIELD_TYPE_DATE,
    FIELD_TYPE_MEMBER,
    FIELD_TYPE_NUMBER,
    FIELD_TYPE_SELECT,
    FIELD_TYPE_TEXT,
    MAX_FIELD_WIDTH,
    MAX_FIELDS_PER_PROJECT,
    MIN_FIELD_WIDTH,
)

from ..base import BaseAPIView

VALID_FIELD_TYPES = {choice[0] for choice in FIELD_TYPE_CHOICES}

# 左栏自带列的默认布局：名称始终存在，其余可按用户增删。
# 列 key 与前端 plan-columns.ts 的字典一一对应；新增内置列两边都要登记。
BUILTIN_COLUMN_KEYS = (
    "name",
    "wbs",
    "start_date",
    "target_date",
    "assignees",
    "state",
    "priority",
    "predecessors",
    "duration",
    "dates",
    "constraint",
)
DEFAULT_COLUMNS = [
    {"key": "name", "width": 200, "visible": True},
    {"key": "predecessors", "width": 96, "visible": True},
    {"key": "duration", "width": 80, "visible": True},
]


def _field_payload(field, value=None):
    return {
        "id": str(field.id),
        "name": field.name,
        "field_type": field.field_type,
        "options": field.options or [],
        "width": field.width,
        "sort_order": field.sort_order,
        "show_in_gantt": field.show_in_gantt,
        "value": value,
    }


def _clean_value(field, raw):
    """按字段类型把入参收敛成可存的值，格式不对直接报错而不是静默丢弃。"""

    if raw in (None, "", []):
        return None

    if field.field_type == FIELD_TYPE_NUMBER:
        try:
            return float(raw)
        except (TypeError, ValueError) as exc:
            raise ValueError("该字段需要数字") from exc

    if field.field_type == FIELD_TYPE_DATE:
        text = str(raw)[:10]
        try:
            from datetime import date as date_cls

            date_cls.fromisoformat(text)
        except ValueError as exc:
            raise ValueError("该字段需要 YYYY-MM-DD 日期") from exc
        return text

    if field.field_type == FIELD_TYPE_SELECT:
        if raw not in (field.options or []):
            raise ValueError("该值不在下拉选项内")
        return raw

    if field.field_type == FIELD_TYPE_MEMBER:
        return str(raw)

    return str(raw)[:2000]


def _clean_columns(columns):
    """只接受已知形状的列，宽度夹在 64–480，key 去重。"""

    if not isinstance(columns, list):
        raise ValueError("columns 必须是数组")

    cleaned, seen = [], set()
    for entry in columns:
        if not isinstance(entry, dict):
            continue
        key = str(entry.get("key", "")).strip()
        if not key or key in seen:
            continue
        if key not in BUILTIN_COLUMN_KEYS and not key.startswith("field:"):
            continue
        seen.add(key)
        width = entry.get("width", DEFAULT_FIELD_WIDTH)
        try:
            width = int(width)
        except (TypeError, ValueError):
            width = DEFAULT_FIELD_WIDTH
        cleaned.append(
            {
                "key": key,
                "width": max(MIN_FIELD_WIDTH, min(MAX_FIELD_WIDTH, width)),
                "visible": bool(entry.get("visible", True)),
            }
        )
    return cleaned


class ProjectCustomFieldEndpoint(BaseAPIView):
    """GET 列出项目自定义字段；POST 新建一个字段。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        fields = IssueCustomField.objects.filter(project_id=project_id)
        return Response(
            {"fields": [_field_payload(field) for field in fields], "types": sorted(VALID_FIELD_TYPES)},
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        name = str(request.data.get("name", "")).strip()
        field_type = request.data.get("field_type", FIELD_TYPE_TEXT)
        options = request.data.get("options") or []

        if not name:
            return Response({"error": "字段名不能为空"}, status=status.HTTP_400_BAD_REQUEST)
        if field_type not in VALID_FIELD_TYPES:
            return Response({"error": "不支持的字段类型"}, status=status.HTTP_400_BAD_REQUEST)
        if field_type == FIELD_TYPE_SELECT and not options:
            return Response({"error": "下拉字段至少需要一个选项"}, status=status.HTTP_400_BAD_REQUEST)
        if IssueCustomField.objects.filter(project_id=project_id, name=name).exists():
            return Response({"error": "同名字段已存在"}, status=status.HTTP_400_BAD_REQUEST)
        if IssueCustomField.objects.filter(project_id=project_id).count() >= MAX_FIELDS_PER_PROJECT:
            return Response(
                {"error": f"单个项目最多 {MAX_FIELDS_PER_PROJECT} 个自定义字段"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        field = IssueCustomField.objects.create(
            project_id=project_id,
            name=name,
            field_type=field_type,
            options=options if isinstance(options, list) else [],
            width=int(request.data.get("width") or DEFAULT_FIELD_WIDTH),
            sort_order=float(request.data.get("sort_order") or 65535),
        )
        return Response(_field_payload(field), status=status.HTTP_201_CREATED)


class ProjectCustomFieldDetailEndpoint(BaseAPIView):
    """PATCH 改名／改宽／改选项／改顺序；DELETE 连同字段值一并软删。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, field_id):
        field = get_object_or_404(IssueCustomField, pk=field_id, project_id=project_id)

        name = request.data.get("name")
        if name is not None:
            name = str(name).strip()
            if not name:
                return Response({"error": "字段名不能为空"}, status=status.HTTP_400_BAD_REQUEST)
            if IssueCustomField.objects.filter(project_id=project_id, name=name).exclude(pk=field.pk).exists():
                return Response({"error": "同名字段已存在"}, status=status.HTTP_400_BAD_REQUEST)
            field.name = name

        if "width" in request.data:
            field.width = max(MIN_FIELD_WIDTH, min(MAX_FIELD_WIDTH, int(request.data["width"])))
        if "sort_order" in request.data:
            field.sort_order = float(request.data["sort_order"])
        if "show_in_gantt" in request.data:
            field.show_in_gantt = bool(request.data["show_in_gantt"])
        if "options" in request.data:
            options = request.data.get("options") or []
            if field.field_type == FIELD_TYPE_SELECT and not options:
                return Response({"error": "下拉字段至少需要一个选项"}, status=status.HTTP_400_BAD_REQUEST)
            field.options = options if isinstance(options, list) else []

        field.save()
        return Response(_field_payload(field), status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, field_id):
        field = get_object_or_404(IssueCustomField, pk=field_id, project_id=project_id)
        with transaction.atomic():
            IssueCustomFieldValue.objects.filter(field=field).delete()
            field.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectCustomFieldValuesEndpoint(BaseAPIView):
    """GET 批量取某批工作项的字段值；PATCH 写一个格子。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        issue_ids = [item for item in (request.query_params.get("issue_ids") or "").split(",") if item]
        values = IssueCustomFieldValue.objects.filter(project_id=project_id)
        if issue_ids:
            values = values.filter(issue_id__in=issue_ids)

        payload = {}
        for row in values.select_related("field"):
            payload.setdefault(str(row.issue_id), {})[str(row.field_id)] = row.value
        return Response({"values": payload}, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id):
        issue_id = request.data.get("issue_id")
        field_id = request.data.get("field_id")
        if not issue_id or not field_id:
            return Response({"error": "需要 issue_id 与 field_id"}, status=status.HTTP_400_BAD_REQUEST)

        field = get_object_or_404(IssueCustomField, pk=field_id, project_id=project_id)
        issue = get_object_or_404(Issue, pk=issue_id, project_id=project_id)

        try:
            value = _clean_value(field, request.data.get("value"))
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if value is None:
            IssueCustomFieldValue.objects.filter(issue=issue, field=field).delete()
            return Response({"issue_id": str(issue.id), "field_id": str(field.id), "value": None})

        row, _ = IssueCustomFieldValue.objects.update_or_create(
            issue=issue,
            field=field,
            defaults={"value": value, "project_id": project_id},
        )
        return Response(
            {"issue_id": str(issue.id), "field_id": str(field.id), "value": row.value},
            status=status.HTTP_200_OK,
        )


class ProjectPlanColumnsEndpoint(BaseAPIView):
    """甘特左栏列布局：按"项目 + 用户"存一份，没存过就回默认。"""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        preference = PlanColumnPreference.objects.filter(project_id=project_id, user=request.user).first()
        return Response(
            {
                "columns": preference.columns if preference and preference.columns else DEFAULT_COLUMNS,
                "builtin_keys": list(BUILTIN_COLUMN_KEYS),
            },
            status=status.HTTP_200_OK,
        )

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id):
        try:
            columns = _clean_columns(request.data.get("columns"))
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        preference, _ = PlanColumnPreference.objects.get_or_create(
            project_id=project_id, user=request.user, defaults={"columns": columns}
        )
        preference.columns = columns
        preference.save(update_fields=["columns", "updated_at"])

        # 列宽也回写字段定义，别的用户第一次打开时拿到的是同一个宽度。
        for entry in columns:
            if not entry["key"].startswith("field:"):
                continue
            IssueCustomField.objects.filter(project_id=project_id, pk=entry["key"].split(":", 1)[1]).update(
                width=entry["width"]
            )

        return Response({"columns": columns}, status=status.HTTP_200_OK)
