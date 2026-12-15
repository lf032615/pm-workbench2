# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""把历史项目里由默认模板创建的英文状态名改成中文。

只改 name+group 与模板完全一致的行：用户自己改过名字的不动，不会覆盖人工命名。
改名会重算 slug（中文 slug 为空），代码里没有任何地方按 state.slug 取值，可安全留空。
"""

from django.db import migrations

# (英文原名, group, 中文名)
RENAMES = [
    ("Backlog", "backlog", "待办池"),
    ("Todo", "unstarted", "待办"),
    ("In Progress", "started", "进行中"),
    ("Done", "completed", "已完成"),
    ("Cancelled", "cancelled", "已取消"),
    ("Triage", "triage", "待分流"),
]


def forwards(apps, schema_editor):
    State = apps.get_model("db", "State")
    for old_name, group, new_name in RENAMES:
        rows = State.objects.filter(name=old_name, group=group, deleted_at__isnull=True)
        for state in rows:
            # 目标名字已被这个项目占用时跳过，避免撞 unique(name, project)
            if State.objects.filter(
                project_id=state.project_id, name=new_name, deleted_at__isnull=True
            ).exists():
                continue
            state.name = new_name
            state.slug = ""
            state.save(update_fields=["name", "slug", "updated_at"])


def backwards(apps, schema_editor):
    State = apps.get_model("db", "State")
    for old_name, group, new_name in RENAMES:
        rows = State.objects.filter(name=new_name, group=group, deleted_at__isnull=True)
        for state in rows:
            if State.objects.filter(
                project_id=state.project_id, name=old_name, deleted_at__isnull=True
            ).exists():
                continue
            state.name = old_name
            state.slug = ""
            state.save(update_fields=["name", "slug", "updated_at"])


class Migration(migrations.Migration):

    dependencies = [
        ("db", "0140_mcp_access_tokens"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
