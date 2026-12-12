# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import models

# Module imports
from .base import BaseModel

TEMPLATE_TYPE_WORK_ITEM = "work_item"
TEMPLATE_TYPE_PAGE = "page"
TEMPLATE_TYPE_PROJECT = "project"

TEMPLATE_TYPE_CHOICES = (
    (TEMPLATE_TYPE_WORK_ITEM, "Work item"),
    (TEMPLATE_TYPE_PAGE, "Page"),
    (TEMPLATE_TYPE_PROJECT, "Project"),
)

# Types a member can actually use. Project templates are consumed by the
# `create-project` endpoint on the template viewset.
TEMPLATE_TYPES_ENABLED = (TEMPLATE_TYPE_WORK_ITEM, TEMPLATE_TYPE_PAGE, TEMPLATE_TYPE_PROJECT)


class WorkspaceTemplate(BaseModel):
    """A workspace level template that pre-fills a new work item or page.

    ``payload`` holds only the fields the template is allowed to carry, and the
    serializer normalises it per ``template_type`` — records never store IDs that
    belong to another project, so a template stays usable in any project.
    """

    workspace = models.ForeignKey("db.Workspace", on_delete=models.CASCADE, related_name="templates")
    template_type = models.CharField(max_length=16, choices=TEMPLATE_TYPE_CHOICES, default=TEMPLATE_TYPE_WORK_ITEM)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    logo_props = models.JSONField(default=dict)
    payload = models.JSONField(default=dict)
    sort_order = models.IntegerField(default=0)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Workspace Template"
        verbose_name_plural = "Workspace Templates"
        db_table = "workspace_templates"
        ordering = ("sort_order", "-created_at")
        indexes = [models.Index(fields=["workspace", "template_type"], name="template_workspace_type_idx")]

    def __str__(self):
        return f"{self.name} <{self.template_type}>"
