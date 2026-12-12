# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import models

# Module imports
from .base import BaseModel

CUSTOMER_STAGE_PROSPECT = "prospect"
CUSTOMER_STAGE_ACTIVE = "active"
CUSTOMER_STAGE_PAUSED = "paused"
CUSTOMER_STAGE_CLOSED = "closed"

CUSTOMER_STAGE_CHOICES = (
    (CUSTOMER_STAGE_PROSPECT, "Prospect"),
    (CUSTOMER_STAGE_ACTIVE, "Active"),
    (CUSTOMER_STAGE_PAUSED, "Paused"),
    (CUSTOMER_STAGE_CLOSED, "Closed"),
)


class Customer(BaseModel):
    """A workspace level customer, used as an aggregation anchor.

    A customer does not hold its own copies of work: projects and pages point back at it
    (``Project.customer`` / ``Page.customer``) and the customer detail view aggregates the
    projects, pages and wiki pages that belong to it. Keeping the model narrow is
    intentional; anything richer belongs to the attached content, not to the customer row.
    """

    workspace = models.ForeignKey("db.Workspace", on_delete=models.CASCADE, related_name="customers")
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    stage = models.CharField(max_length=32, choices=CUSTOMER_STAGE_CHOICES, default=CUSTOMER_STAGE_PROSPECT)
    website = models.CharField(max_length=255, blank=True, default="")
    email = models.CharField(max_length=255, blank=True, default="")
    logo_props = models.JSONField(default=dict)

    class Meta:
        verbose_name = "Customer"
        verbose_name_plural = "Customers"
        db_table = "customers"
        ordering = ("-created_at",)
        indexes = [models.Index(fields=["workspace", "name"], name="customer_workspace_name_idx")]

    def __str__(self):
        return f"{self.name} <{self.workspace_id}>"
