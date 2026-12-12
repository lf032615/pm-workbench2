# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

# Module imports
from .project import ProjectBaseModel

RELATION_TYPE_FS = "FS"
RELATION_TYPE_SS = "SS"
RELATION_TYPE_FF = "FF"
RELATION_TYPE_SF = "SF"

RELATION_TYPE_CHOICES = (
    (RELATION_TYPE_FS, "Finish to start"),
    (RELATION_TYPE_SS, "Start to start"),
    (RELATION_TYPE_FF, "Finish to finish"),
    (RELATION_TYPE_SF, "Start to finish"),
)

# MS Project lag is signed and counted in working days; the gantt only accepts
# whole days so MSPDI export stays lossless (LinkLag = days * 8h * 10).
MAX_LAG_DAYS = 3650

# A successor may not point back at a row that already depends on it. The gantt
# reports this instead of writing a cycle the scheduler would spin on.
CYCLE_ERROR_MESSAGE = "依赖关系会形成循环，请先断开已有依赖"


class IssueScheduleDependency(ProjectBaseModel):
    """One predecessor → successor edge of the project plan.

    Kept separate from ``IssueRelation`` on purpose: ``IssueRelation`` answers
    "these two work items are related", while a plan dependency carries a
    direction, a relation type and a lag that the scheduler and the MSPDI export
    both depend on. Blocking relations are not converted automatically.
    """

    source_issue = models.ForeignKey(
        "db.Issue",
        on_delete=models.CASCADE,
        related_name="plan_successors",
        help_text="前置工作项",
    )
    target_issue = models.ForeignKey(
        "db.Issue",
        on_delete=models.CASCADE,
        related_name="plan_predecessors",
        help_text="后置工作项",
    )
    relation_type = models.CharField(
        max_length=2,
        choices=RELATION_TYPE_CHOICES,
        default=RELATION_TYPE_FS,
    )
    lag_days = models.IntegerField(
        default=0,
        help_text="Lag 以工作日为单位，可为负，0 表示紧邻",
    )

    class Meta:
        verbose_name = "Issue Schedule Dependency"
        verbose_name_plural = "Issue Schedule Dependencies"
        db_table = "issue_schedule_dependencies"
        ordering = ("created_at",)
        constraints = [
            models.UniqueConstraint(
                fields=["source_issue", "target_issue"],
                condition=Q(deleted_at__isnull=True),
                name="uniq_active_plan_dependency_pair",
            )
        ]
        indexes = [
            models.Index(fields=["project", "target_issue"], name="idx_plan_dep_target"),
            models.Index(fields=["project", "source_issue"], name="idx_plan_dep_source"),
        ]

    def __str__(self):
        return f"{self.source_issue_id} -> {self.target_issue_id} ({self.relation_type}{self.lag_days:+d}d)"

    def clean(self):
        if self.source_issue_id and self.source_issue_id == self.target_issue_id:
            raise ValidationError("工作项不能依赖自身")
        if abs(self.lag_days or 0) > MAX_LAG_DAYS:
            raise ValidationError(f"Lag 不能超过 {MAX_LAG_DAYS} 个工作日")

    def save(self, *args, **kwargs):
        if not self.project_id and self.target_issue_id:
            self.project_id = self.target_issue.project_id
        super().save(*args, **kwargs)

BATCH_KIND_DEPENDENCY_CREATE = "dependency_create"
BATCH_KIND_DEPENDENCY_DELETE = "dependency_delete"
BATCH_KIND_DEPENDENCY_UPDATE = "dependency_update"
BATCH_KIND_EXPRESSION = "expression"
BATCH_KIND_RESCHEDULE = "reschedule"

BATCH_KIND_CHOICES = (
    (BATCH_KIND_DEPENDENCY_CREATE, "Create dependency"),
    (BATCH_KIND_DEPENDENCY_DELETE, "Delete dependency"),
    (BATCH_KIND_DEPENDENCY_UPDATE, "Update dependency"),
    (BATCH_KIND_EXPRESSION, "Edit predecessors"),
    (BATCH_KIND_RESCHEDULE, "Reschedule"),
)


class PlanChangeBatch(ProjectBaseModel):
    """一次写入的撤销凭据。

    排期写入是"改一个格子、动一串日期"，用户需要一次撤回整批影响而不是逐条拖回去。
    因此每次写入都把"旧日期 + 依赖增删的反向操作"存成一条批次记录，撤销时照单回放。
    """

    batch_id = models.UUIDField(db_index=True)
    kind = models.CharField(max_length=32, choices=BATCH_KIND_CHOICES)
    payload = models.JSONField(default=dict, blank=True)
    undone_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Plan Change Batch"
        verbose_name_plural = "Plan Change Batches"
        db_table = "plan_change_batches"
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=["project", "batch_id"], name="idx_plan_batch_project"),
        ]

    def __str__(self):
        return f"{self.kind} {self.batch_id}"
