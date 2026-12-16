# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""给存量变更批次补上所属计划。

历史批次只有 project，没有 plan。回填顺序：
1. 批次 payload 里记的 issue → 这些行现在所属的计划（取出现最多的那份）；
2. 取不到（行已删、payload 空）→ 项目的默认计划（is_default 那份）；
3. 连默认计划都没有 → 留空，撤销时按项目级兼容处理。
"""

import uuid

from django.db import migrations, models
import django.db.models.deletion


def backfill(apps, schema_editor):
    PlanChangeBatch = apps.get_model("db", "PlanChangeBatch")
    Issue = apps.get_model("db", "Issue")
    ProjectPlan = apps.get_model("db", "ProjectPlan")

    default_plan_by_project = {}
    for plan in ProjectPlan._base_manager.filter(deleted_at__isnull=True, is_default=True).only("id", "project_id"):
        default_plan_by_project[str(plan.project_id)] = plan.id

    for batch in PlanChangeBatch._base_manager.filter(plan__isnull=True).iterator():
        payload = batch.payload or {}
        issue_ids = []
        for entry in [*(payload.get("dates") or []), *(payload.get("fields") or [])]:
            raw = (entry or {}).get("issue_id")
            if not raw:
                continue
            try:
                issue_ids.append(uuid.UUID(str(raw)))
            except (TypeError, ValueError):
                continue

        plan_id = None
        if issue_ids:
            counts = {}
            for row in Issue._base_manager.filter(pk__in=issue_ids, project_id=batch.project_id).only("plan_id"):
                if row.plan_id:
                    counts[row.plan_id] = counts.get(row.plan_id, 0) + 1
            if counts:
                plan_id = max(counts.items(), key=lambda pair: pair[1])[0]
        if plan_id is None:
            plan_id = default_plan_by_project.get(str(batch.project_id))

        if plan_id:
            PlanChangeBatch._base_manager.filter(pk=batch.pk).update(plan_id=plan_id)


def unbackfill(apps, schema_editor):
    PlanChangeBatch = apps.get_model("db", "PlanChangeBatch")
    PlanChangeBatch._base_manager.update(plan=None)


class Migration(migrations.Migration):

    dependencies = [
        ("db", "0142_localize_template_states"),
    ]

    operations = [
        migrations.AddField(
            model_name="planchangebatch",
            name="plan",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="change_batches",
                to="db.projectplan",
            ),
        ),
        migrations.AddIndex(
            model_name="planchangebatch",
            index=models.Index(fields=["project", "plan"], name="idx_plan_batch_plan"),
        ),
        migrations.RunPython(backfill, unbackfill),
    ]
