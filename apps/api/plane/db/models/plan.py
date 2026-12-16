# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.core.exceptions import ValidationError
from django.db import IntegrityError, models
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


PLAN_KIND_INTERNAL = "internal"
PLAN_KIND_CLIENT = "client"
PLAN_KIND_GPM = "gpm"
PLAN_KIND_CUSTOM = "custom"

PLAN_KIND_CHOICES = (
    (PLAN_KIND_INTERNAL, "内部计划"),
    (PLAN_KIND_CLIENT, "客户计划"),
    (PLAN_KIND_GPM, "GPM 计划"),
    (PLAN_KIND_CUSTOM, "自定义计划"),
)

# 建项目时自动补的计划：一份项目的行总得有个家，不然甘特上什么都看不到。
DEFAULT_PLAN_NAME = "内部计划"


class ProjectPlan(ProjectBaseModel):
    """一个项目下的**一份完整计划**（内部 / 客户 / GPM 各一份）。

    计划之间是彻底隔开的：「客户计划」完全另起，行、层级、依赖、汇总、WBS 编号都自己一套，
    不靠标签或组合视图去区分——客户任务名和内部任务名本来就不一样，混在一张表里只会更乱。

    ``is_default`` 的那份是新建工作项默认落进去的计划，一个项目只有一个。
    """

    name = models.CharField(max_length=255)
    kind = models.CharField(max_length=16, choices=PLAN_KIND_CHOICES, default=PLAN_KIND_INTERNAL)
    description = models.TextField(blank=True, default="")
    is_default = models.BooleanField(default=False)
    sort_order = models.FloatField(default=65535)

    class Meta:
        verbose_name = "Project Plan"
        verbose_name_plural = "Project Plans"
        db_table = "project_plans"
        ordering = ("sort_order", "created_at")
        indexes = [
            models.Index(fields=["project", "kind"], name="idx_plan_project_kind"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["project"],
                condition=Q(is_default=True, deleted_at__isnull=True),
                name="uniq_default_plan_per_project",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.kind})"


def ensure_default_plan(project_id, workspace_id=None):
    """取这个项目的默认计划，没有就建一份「内部计划」。

    工作项落库、导入、甘特取数都靠它兜底：只要项目存在，就有一份能用的计划。
    并发建同一个默认计划会撞唯一约束，这里把冲突当成"别人已经建好了"处理。
    """

    existing = ProjectPlan.objects.filter(project_id=project_id, is_default=True).first()
    if existing is not None:
        return existing
    try:
        return ProjectPlan.objects.create(
            project_id=project_id,
            workspace_id=workspace_id,
            name=DEFAULT_PLAN_NAME,
            kind=PLAN_KIND_INTERNAL,
            is_default=True,
            sort_order=0,
        )
    except IntegrityError:
        return ProjectPlan.objects.filter(project_id=project_id, is_default=True).first()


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

    ``plan`` 把批次钉在具体某一份计划上：多计划下「变更记录」与「撤销」都只认当前计划，
    否则在客户计划里点撤销，回放掉的可能是内部计划的日期。
    """

    batch_id = models.UUIDField(db_index=True)
    kind = models.CharField(max_length=32, choices=BATCH_KIND_CHOICES)
    plan = models.ForeignKey(
        "db.ProjectPlan",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="change_batches",
    )
    payload = models.JSONField(default=dict, blank=True)
    undone_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Plan Change Batch"
        verbose_name_plural = "Plan Change Batches"
        db_table = "plan_change_batches"
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=["project", "batch_id"], name="idx_plan_batch_project"),
            models.Index(fields=["project", "plan"], name="idx_plan_batch_plan"),
        ]

    def __str__(self):
        return f"{self.kind} {self.batch_id}"


FIELD_TYPE_TEXT = "text"
FIELD_TYPE_NUMBER = "number"
FIELD_TYPE_DATE = "date"
FIELD_TYPE_SELECT = "select"
FIELD_TYPE_MEMBER = "member"

FIELD_TYPE_CHOICES = (
    (FIELD_TYPE_TEXT, "Text"),
    (FIELD_TYPE_NUMBER, "Number"),
    (FIELD_TYPE_DATE, "Date"),
    (FIELD_TYPE_SELECT, "Select"),
    (FIELD_TYPE_MEMBER, "Member"),
)

DEFAULT_FIELD_WIDTH = 120
MIN_FIELD_WIDTH = 64
MAX_FIELD_WIDTH = 480
MAX_FIELDS_PER_PROJECT = 50


class IssueCustomField(ProjectBaseModel):
    """项目级自定义字段定义（ClickUp 式“字段库”）。

    与 Plane 自带属性（状态／优先级／负责人等）并列，不替换它们：自带属性仍是列，
    这里只补充“项目想记、Plane 没有”的字段，甘特左栏按这个表渲染可配置列。
    """

    name = models.CharField(max_length=255)
    field_type = models.CharField(max_length=16, choices=FIELD_TYPE_CHOICES, default=FIELD_TYPE_TEXT)
    options = models.JSONField(default=list, blank=True, help_text="下拉字段的可选值")
    width = models.PositiveIntegerField(default=DEFAULT_FIELD_WIDTH)
    sort_order = models.FloatField(default=65535)
    show_in_gantt = models.BooleanField(default=True)

    class Meta:
        verbose_name = "Issue Custom Field"
        verbose_name_plural = "Issue Custom Fields"
        db_table = "issue_custom_fields"
        ordering = ("sort_order", "created_at")
        constraints = [
            models.UniqueConstraint(
                fields=["project", "name"],
                condition=Q(deleted_at__isnull=True),
                name="uniq_active_custom_field_name",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.field_type})"


class IssueCustomFieldValue(ProjectBaseModel):
    """一条工作项字段值。值统一存 JSON，按字段类型解释，避免为每种类型加一列。"""

    issue = models.ForeignKey("db.Issue", on_delete=models.CASCADE, related_name="custom_field_values")
    field = models.ForeignKey(IssueCustomField, on_delete=models.CASCADE, related_name="values")
    value = models.JSONField(null=True, blank=True)

    class Meta:
        verbose_name = "Issue Custom Field Value"
        verbose_name_plural = "Issue Custom Field Values"
        db_table = "issue_custom_field_values"
        constraints = [
            models.UniqueConstraint(
                fields=["issue", "field"],
                condition=Q(deleted_at__isnull=True),
                name="uniq_active_custom_field_value",
            )
        ]
        indexes = [
            models.Index(fields=["project", "field"], name="idx_custom_value_field"),
        ]

    def __str__(self):
        return f"{self.issue_id}.{self.field_id}"


class PlanColumnPreference(ProjectBaseModel):
    """某个人在某个项目甘特左栏的列布局（顺序、宽度、显隐）。

    列 key 有两种：Plane 自带列 name/predecessors/duration/assignees/dates，
    以及自定义字段列 field:<uuid>。按用户存，避免一个人调宽度影响全组。
    """

    user = models.ForeignKey("db.User", on_delete=models.CASCADE, related_name="plan_column_preferences")
    columns = models.JSONField(default=list, blank=True)

    class Meta:
        verbose_name = "Plan Column Preference"
        verbose_name_plural = "Plan Column Preferences"
        db_table = "plan_column_preferences"
        constraints = [
            models.UniqueConstraint(
                fields=["project", "user"],
                condition=Q(deleted_at__isnull=True),
                name="uniq_active_plan_column_pref",
            )
        ]

    def __str__(self):
        return f"{self.project_id}.{self.user_id}"
