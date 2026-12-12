# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from plane.db.models import Milestone, Release

from .base import BaseSerializer


class MilestoneSerializer(BaseSerializer):
    """Read shape: the milestone plus its work-item progress, which the list page shows."""

    total_issues = serializers.IntegerField(read_only=True, default=0)
    completed_issues = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Milestone
        fields = [
            "id",
            "name",
            "description",
            "target_date",
            "status",
            "sort_order",
            "total_issues",
            "completed_issues",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]


class MilestoneWriteSerializer(BaseSerializer):
    class Meta:
        model = Milestone
        fields = ["name", "description", "target_date", "status", "sort_order"]

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("The milestone name cannot be empty.")
        return value.strip()


class ReleaseSerializer(BaseSerializer):
    total_issues = serializers.IntegerField(read_only=True, default=0)
    completed_issues = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Release
        fields = [
            "id",
            "name",
            "description",
            "target_date",
            "status",
            "released_at",
            "total_issues",
            "completed_issues",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at", "released_at"]


class ReleaseWriteSerializer(BaseSerializer):
    class Meta:
        model = Release
        fields = ["name", "description", "target_date", "status"]

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("The release name cannot be empty.")
        return value.strip()
