# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import models

# Module imports
from .workspace import WorkspaceBaseModel


class ResponsibleRole(WorkspaceBaseModel):
    """单人版的责任角色：只有名字和岗位，不绑账号。

    原来的成员体系回答"是谁在用这个系统"，而单人工作台上真正要回答的是
    "这一行归哪类人干"——硬件工程师、固件工程师、结构工程师、测试。角色是
    标签而不是账号，所以既不邀请、也不发通知、也不做权限矩阵。

    名字仍建在工作区一级：同一个人名下的多个项目共用同一份角色词表，
    免得每个项目各建一套导致"硬件工程师／硬件"两行并存；角色通过
    `projects` 多对多关联到参与的项目，项目「成员」页只展示本项目关联的角色。
    """

    name = models.CharField(max_length=120, verbose_name="名字")
    position = models.CharField(max_length=120, blank=True, default="", verbose_name="岗位")
    color = models.CharField(max_length=20, blank=True, default="", verbose_name="颜色")
    # 停用而不是删除：已经挂在工作项上的角色要能继续显示名字。
    is_active = models.BooleanField(default=True)
    sort_order = models.FloatField(default=65535)
    projects = models.ManyToManyField(
        "db.Project",
        related_name="responsible_roles",
        blank=True,
        db_table="responsible_role_projects",
    )

    class Meta:
        db_table = "responsible_roles"
        ordering = ("sort_order", "name")
        constraints = [
            models.UniqueConstraint(
                fields=["workspace", "name"],
                condition=models.Q(deleted_at__isnull=True),
                name="responsible_role_unique_name_per_workspace",
            )
        ]
        verbose_name = "Responsible Role"
        verbose_name_plural = "Responsible Roles"

    def __str__(self):
        return f"{self.name}{f'（{self.position}）' if self.position else ''}"