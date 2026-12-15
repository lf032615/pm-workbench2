# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from plane.db.models import IssueScheduleDependency, ProjectPlan
from plane.utils.plan_expression import PlanExpressionError, parse_expression

from .base import BaseSerializer


class PlanDependencySerializer(BaseSerializer):
    """Read shape for one dependency edge (used by the gantt to draw the line)."""

    source_sequence_id = serializers.IntegerField(source="source_issue.sequence_id", read_only=True)
    target_sequence_id = serializers.IntegerField(source="target_issue.sequence_id", read_only=True)

    class Meta:
        model = IssueScheduleDependency
        fields = [
            "id",
            "source_issue",
            "target_issue",
            "source_sequence_id",
            "target_sequence_id",
            "relation_type",
            "lag_days",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class PlanDependencyWriteSerializer(serializers.Serializer):
    """Create / update payload; project and endpoints are validated by the view."""

    source_issue_id = serializers.UUIDField()
    target_issue_id = serializers.UUIDField()
    relation_type = serializers.ChoiceField(choices=["FS", "SS", "FF", "SF"], default="FS")
    lag_days = serializers.IntegerField(default=0)

    def validate_lag_days(self, value):
        if abs(value) > 3650:
            raise serializers.ValidationError("Lag 不能超过 3650 个工作日")
        return value


class PredecessorExpressionSerializer(serializers.Serializer):
    """The left-column cell: ``"3FS+2D,5SS"``."""

    expression = serializers.CharField(allow_blank=True, required=True)

    def validate_expression(self, value):
        try:
            return parse_expression(value)
        except PlanExpressionError as error:
            raise serializers.ValidationError(str(error))


class ProjectPlanSerializer(BaseSerializer):
    """一份计划（内部 / 客户 / GPM），甘特顶部的切换器读这里。"""

    issue_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProjectPlan
        fields = [
            "id",
            "name",
            "kind",
            "description",
            "is_default",
            "sort_order",
            "issue_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_default", "created_at", "updated_at"]


class ProjectPlanWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    kind = serializers.ChoiceField(choices=["internal", "client", "gpm", "custom"], default="custom")
    description = serializers.CharField(required=False, allow_blank=True, default="")
    sort_order = serializers.FloatField(required=False)
