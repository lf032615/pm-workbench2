# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from .base import BaseSerializer
from plane.db.models import ProjectLink, ProjectUpdate, ProjectUpdateHealth

HEALTH_VALUES = tuple(choice[0] for choice in ProjectUpdateHealth.choices)


def _person(user):
    if not user:
        return None
    return {"id": str(user.id), "display_name": user.display_name, "avatar_url": user.avatar_url}


class ProjectUpdateSerializer(BaseSerializer):
    created_by_detail = serializers.SerializerMethodField()

    class Meta:
        model = ProjectUpdate
        fields = [
            "id",
            "title",
            "description_html",
            "health",
            "created_at",
            "updated_at",
            "created_by_detail",
        ]
        read_only_fields = fields

    def get_created_by_detail(self, obj):
        return _person(obj.created_by)


class ProjectUpdateWriteSerializer(BaseSerializer):
    class Meta:
        model = ProjectUpdate
        fields = ["title", "description_html", "health"]

    def validate_title(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Update title is required")
        return value[:255]

    def validate_health(self, value):
        if value not in HEALTH_VALUES:
            raise serializers.ValidationError("Health is not a valid value")
        return value


class ProjectLinkSerializer(BaseSerializer):
    class Meta:
        model = ProjectLink
        fields = ["id", "title", "url", "sort_order", "created_at"]
        read_only_fields = fields


class ProjectLinkWriteSerializer(BaseSerializer):
    class Meta:
        model = ProjectLink
        fields = ["title", "url", "sort_order"]

    def validate_title(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Link title is required")
        return value[:255]

    def validate_url(self, value):
        value = (value or "").strip()
        if not value.lower().startswith(("http://", "https://")):
            raise serializers.ValidationError("Link URL must start with http:// or https://")
        return value[:2048]
