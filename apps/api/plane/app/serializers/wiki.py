# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Third party imports
from rest_framework import serializers

# Module imports
from plane.app.serializers.user import UserLiteSerializer
from plane.db.models import Page, Project

from .base import BaseSerializer


class WikiProjectSummarySerializer(serializers.ModelSerializer):
    """Lightweight project summary attached to a page row inside the Wiki list."""

    class Meta:
        model = Project
        fields = ["id", "name", "identifier", "archived_at", "logo_props"]
        read_only_fields = fields


class WikiPageSerializer(BaseSerializer):
    """Page row returned by the workspace-level Wiki endpoints.

    `parent` carries the hierarchy, `updated_by_detail` feeds the "updated by"
    column, and `is_favorite` is annotated by the view (it is not a column on
    `Page`).
    """

    projects = WikiProjectSummarySerializer(many=True, read_only=True)
    updated_by_detail = UserLiteSerializer(read_only=True, source="updated_by")
    # annotated by the list view, so it is a plain attribute rather than a column
    is_favorite = serializers.BooleanField(read_only=True, default=False)
    label_ids = serializers.SerializerMethodField()
    label_details = serializers.SerializerMethodField()

    def get_label_ids(self, obj):
        return [str(label.id) for label in obj.labels.all()]

    def get_label_details(self, obj):
        return [{"id": str(label.id), "name": label.name, "color": label.color} for label in obj.labels.all()]

    class Meta:
        model = Page
        fields = [
            "id",
            "name",
            "page_kind",
            "parent",
            "access",
            "archived_at",
            "is_locked",
            "logo_props",
            "owned_by",
            "updated_by",
            "updated_by_detail",
            "projects",
            "is_favorite",
            "label_ids",
            "label_details",
            "description_html",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields
