# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""把历史模板 payload.states 里的英文默认状态名改成中文。

0141 只改了 State 表；模板是 JSON 快照，得单独洗一遍，否则应用旧模板会在新项目里
多建 5 个英文状态（6 个中文默认 + 5 个英文 = 11 个）。
"""

from django.db import migrations

ALIASES = {
    "backlog": "待办池",
    "todo": "待办",
    "unstarted": "待办",
    "in progress": "进行中",
    "started": "进行中",
    "done": "已完成",
    "completed": "已完成",
    "cancelled": "已取消",
    "canceled": "已取消",
    "triage": "待分流",
}

REVERSE = {
    "待办池": "Backlog",
    "待办": "Todo",
    "进行中": "In Progress",
    "已完成": "Done",
    "已取消": "Cancelled",
    "待分流": "Triage",
}


def _remap(apps, mapping):
    # 传一个非空 dict 就表示"前向"；反向由调用方给 REVERSE
    WorkspaceTemplate = apps.get_model("db", "WorkspaceTemplate")
    for template in WorkspaceTemplate.objects.all():
        payload = template.payload or {}
        states = payload.get("states") or []
        if not states:
            continue
        changed = False
        updated = []
        for row in states:
            name = str((row or {}).get("name") or "").strip()
            target = mapping.get(name.lower()) or mapping.get(name)
            if target and target != name:
                row = {**row, "name": target}
                changed = True
            updated.append(row)
        if changed:
            payload["states"] = updated
            template.payload = payload
            template.save(update_fields=["payload"])


def forwards(apps, schema_editor):
    _remap(apps, ALIASES)


def backwards(apps, schema_editor):
    _remap(apps, REVERSE)


class Migration(migrations.Migration):

    dependencies = [
        ("db", "0141_localize_default_states"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]