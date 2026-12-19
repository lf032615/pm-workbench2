# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Standard library imports
import re

# Third party imports
from rest_framework import serializers

# Module imports
from .base import BaseSerializer
from plane.db.models import WorkspaceTemplate
from plane.db.models.template import (
    TEMPLATE_TYPE_PAGE,
    TEMPLATE_TYPE_PROJECT,
    TEMPLATE_TYPE_WORK_ITEM,
    TEMPLATE_TYPES_ENABLED,
)

# The only keys a template payload may carry, per type. Anything else is dropped
# rather than stored, so a template can never smuggle a foreign project's state or
# member id into a new record.
PAYLOAD_ALLOWED_KEYS = {
    TEMPLATE_TYPE_WORK_ITEM: ("name", "description_html", "priority"),
    TEMPLATE_TYPE_PAGE: ("name", "description_html"),
    # A project template carries no IDs at all: states, labels and pages are
    # remapped by name against the new project, which is what keeps a template
    # usable across projects.
    TEMPLATE_TYPE_PROJECT: ("description", "features", "states", "labels", "pages", "members"),
}

PAYLOAD_TEXT_KEYS = ("name", "description_html", "description")
PRIORITY_VALUES = ("urgent", "high", "medium", "low", "none")

# Project template limits: a template is a seed, not a data migration.
PROJECT_FEATURE_KEYS = (
    "cycle_view",
    "module_view",
    "issue_views_view",
    "page_view",
    "calendar_view",
    "intake_view",
    "guest_view_all_features",
)
PROJECT_STATE_GROUPS = ("backlog", "unstarted", "started", "completed", "cancelled", "triage")
PROJECT_ITEM_LIMITS = {"states": 30, "labels": 30, "pages": 20, "members": 50}
MAX_PROJECT_DESCRIPTION = 5000
MAX_PAGE_HTML = 20000
HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


def _clean_name(value, field):
    if not isinstance(value, str) or not value.strip():
        raise serializers.ValidationError(f"{field} name is required")
    return value.strip()[:255]


def clean_project_payload(value):
    """Normalise a project template payload, rejecting shapes the apply step cannot honour."""

    cleaned = {}

    description = value.get("description")
    if isinstance(description, str) and description.strip():
        cleaned["description"] = description.strip()[:MAX_PROJECT_DESCRIPTION]

    features = value.get("features")
    if features is not None:
        if not isinstance(features, dict):
            raise serializers.ValidationError("features must be an object")
        cleaned["features"] = {key: bool(features[key]) for key in PROJECT_FEATURE_KEYS if key in features}

    states = value.get("states")
    if states is not None:
        if not isinstance(states, list):
            raise serializers.ValidationError("states must be a list")
        if len(states) > PROJECT_ITEM_LIMITS["states"]:
            raise serializers.ValidationError("Too many states in the template")
        rows = []
        for state in states:
            if not isinstance(state, dict):
                raise serializers.ValidationError("Each state must be an object")
            group = state.get("group")
            if group not in PROJECT_STATE_GROUPS:
                raise serializers.ValidationError("State group is not valid")
            color = state.get("color") or "#6B7280"
            if not isinstance(color, str) or not HEX_COLOR.match(color):
                raise serializers.ValidationError("State color must be a hex value")
            rows.append({"name": _clean_name(state.get("name"), "State"), "group": group, "color": color})
        cleaned["states"] = rows

    labels = value.get("labels")
    if labels is not None:
        if not isinstance(labels, list):
            raise serializers.ValidationError("labels must be a list")
        if len(labels) > PROJECT_ITEM_LIMITS["labels"]:
            raise serializers.ValidationError("Too many labels in the template")
        rows = []
        for label in labels:
            if not isinstance(label, dict):
                raise serializers.ValidationError("Each label must be an object")
            color = label.get("color") or "#6B7280"
            if not isinstance(color, str) or not HEX_COLOR.match(color):
                raise serializers.ValidationError("Label color must be a hex value")
            rows.append({"name": _clean_name(label.get("name"), "Label"), "color": color})
        cleaned["labels"] = rows

    pages = value.get("pages")
    if pages is not None:
        if not isinstance(pages, list):
            raise serializers.ValidationError("pages must be a list")
        if len(pages) > PROJECT_ITEM_LIMITS["pages"]:
            raise serializers.ValidationError("Too many pages in the template")
        rows = []
        for page in pages:
            if not isinstance(page, dict):
                raise serializers.ValidationError("Each page must be an object")
            html = page.get("description_html") or "<p></p>"
            if not isinstance(html, str):
                raise serializers.ValidationError("Page body must be HTML")
            rows.append({"name": _clean_name(page.get("name"), "Page"), "description_html": html[:MAX_PAGE_HTML]})
        cleaned["pages"] = rows

    members = value.get("members")
    if members is not None:
        if not isinstance(members, list):
            raise serializers.ValidationError("members must be a list")
        if len(members) > PROJECT_ITEM_LIMITS["members"]:
            raise serializers.ValidationError("Too many members in the template")
        rows = []
        seen = set()
        for member in members:
            if not isinstance(member, dict):
                raise serializers.ValidationError("Each member must be an object")
            member_name = _clean_name(member.get("name"), "Member")[:120]
            if member_name.lower() in seen:
                continue
            seen.add(member_name.lower())
            position = member.get("position") or ""
            if not isinstance(position, str):
                position = ""
            rows.append({"name": member_name, "position": position.strip()[:120]})
        cleaned["members"] = rows

    return cleaned


class WorkspaceTemplateSerializer(BaseSerializer):
    """Read serializer: adds the two display fields the list needs."""

    created_by_detail = serializers.SerializerMethodField()
    updated_by_detail = serializers.SerializerMethodField()

    class Meta:
        model = WorkspaceTemplate
        fields = [
            "id",
            "template_type",
            "name",
            "description",
            "logo_props",
            "payload",
            "sort_order",
            "archived_at",
            "created_at",
            "updated_at",
            "created_by_detail",
            "updated_by_detail",
        ]
        read_only_fields = fields

    def _person(self, user):
        if not user:
            return None
        return {"id": str(user.id), "display_name": user.display_name, "avatar_url": user.avatar_url}

    def get_created_by_detail(self, obj):
        return self._person(obj.created_by)

    def get_updated_by_detail(self, obj):
        return self._person(obj.updated_by)


class WorkspaceTemplateWriteSerializer(BaseSerializer):
    class Meta:
        model = WorkspaceTemplate
        fields = ["template_type", "name", "description", "logo_props", "payload", "sort_order", "archived_at"]

    def validate_template_type(self, value):
        if value not in TEMPLATE_TYPES_ENABLED:
            raise serializers.ValidationError("This template type is not available yet")
        return value

    def validate_name(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Template name is required")
        return value

    def validate_payload(self, value):
        template_type = self.initial_data.get("template_type") or getattr(self.instance, "template_type", None)
        if not isinstance(value, dict):
            raise serializers.ValidationError("Payload must be an object")

        if template_type == TEMPLATE_TYPE_PROJECT:
            return clean_project_payload(value)

        allowed = PAYLOAD_ALLOWED_KEYS.get(template_type, ())
        cleaned = {}
        for key in allowed:
            if key not in value:
                continue
            item = value[key]
            if item in (None, ""):
                continue
            if key in PAYLOAD_TEXT_KEYS:
                if not isinstance(item, str):
                    raise serializers.ValidationError(f"{key} must be a string")
                cleaned[key] = item.strip()
            elif key == "priority":
                if item not in PRIORITY_VALUES:
                    raise serializers.ValidationError("Priority is not a valid value")
                cleaned[key] = item
        return cleaned
