# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from .base import BaseSerializer
from plane.db.models import Customer
from plane.db.models.customer import CUSTOMER_STAGE_CHOICES

CUSTOMER_STAGE_VALUES = [value for value, _label in CUSTOMER_STAGE_CHOICES]


class CustomerSerializer(BaseSerializer):
    """Read serializer for a customer plus the two rollup counters the list view needs.

    ``projects_count`` / ``pages_count`` come from annotations added by the viewset, so the
    list never issues a per-row query.
    """

    projects_count = serializers.IntegerField(read_only=True, default=0)
    pages_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Customer
        fields = [
            "id",
            "name",
            "description",
            "stage",
            "website",
            "email",
            "logo_props",
            "projects_count",
            "pages_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Annotations are absent when a customer is serialized outside a list queryset
        data["projects_count"] = getattr(instance, "projects_count", 0) or 0
        data["pages_count"] = getattr(instance, "pages_count", 0) or 0
        return data


class CustomerWriteSerializer(BaseSerializer):
    stage = serializers.ChoiceField(choices=CUSTOMER_STAGE_VALUES, required=False)

    class Meta:
        model = Customer
        fields = ["name", "description", "stage", "website", "email", "logo_props"]

    def validate_name(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("Customer name is required")
        return value
