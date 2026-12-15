"""Runtime smoke test for the plan API against the local SQLite database.

Run from apps/api:
    python scripts_plan_smoke.py
Deletable: it only exists to prove the endpoints work against a real database.
"""

import os
import sys

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "plane.settings.single_user")
os.environ.setdefault("SECRET_KEY", "local-dev-key")
# 建工作项的接口会拼回跳地址，缺这个变量会 500（真实服务由 .env 提供）
os.environ.setdefault("WEB_URL", "http://127.0.0.1:3000")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import django  # noqa: E402

django.setup()

from datetime import date, timedelta  # noqa: E402

from django.contrib.auth import get_user_model  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

from plane.db.models import (  # noqa: E402
    Issue,
    IssueCustomField,
    IssueScheduleDependency,
    PlanColumnPreference,
    Project,
    ProjectMember,
    Workspace,
    WorkspaceMember,
)

FAILURES = []


def dependencies_qs(project):
    """只数没软删的边：撤销会软删，直接用 objects.all() 会把历史算进来。"""

    return IssueScheduleDependency.objects.filter(project_id=project.id, deleted_at__isnull=True)


def check(label, condition, detail=""):
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {label}" + (f" — {detail}" if detail and not condition else ""))
    if not condition:
        FAILURES.append(label)


def plan_version_now(client, base):
    """写接口都要带 ``plan_version``；读一次当前版本，别把断言绑死在某个固定数字上。"""

    return (client.get(f"{base}/dependencies/").data or {}).get("version", 0)


def main():
    User = get_user_model()
    import time

    slug = f"smoke-{int(time.time())}"
    user, _ = User.objects.get_or_create(email="smoke@example.com")
    workspace = Workspace.objects.create(name="Smoke", slug=slug, owner=user)
    WorkspaceMember.objects.create(workspace=workspace, member=user, role=20)
    project = Project.objects.create(name="Smoke Project", identifier="SMK", workspace=workspace, created_by=user)
    ProjectMember.objects.create(project=project, member=user, workspace=workspace, role=20)

    today = date.today()
    issues = []
    for index in range(3):
        issues.append(
            Issue.objects.create(
                name=f"任务 {index + 1}",
                project=project,
                workspace=workspace,
                sequence_id=index + 1,
                start_date=today + timedelta(days=index * 3),
                target_date=today + timedelta(days=index * 3 + 2),
                created_by=user,
            )
        )

    client = APIClient()
    client.force_authenticate(user=user)
    base = f"/api/workspaces/{slug}/projects/{project.id}/plan"

    # --- custom fields -------------------------------------------------
    response = client.post(f"{base}/fields/", {"name": "备注", "field_type": "text"}, format="json")
    check("POST fields (text)", response.status_code == 201, f"{response.status_code} {response.content[:200]}")

    response = client.post(f"{base}/fields/", {"name": "预算", "field_type": "number"}, format="json")
    check("POST fields (number)", response.status_code == 201, f"{response.status_code}")

    response = client.post(f"{base}/fields/", {"name": "空下拉", "field_type": "select"}, format="json")
    check("POST fields rejects select without options", response.status_code == 400, f"{response.status_code}")

    response = client.post(f"{base}/fields/", {"name": "备注", "field_type": "text"}, format="json")
    check("POST fields rejects duplicate name", response.status_code == 400, f"{response.status_code}")

    response = client.get(f"{base}/fields/")
    fields = response.data.get("fields", [])
    check("GET fields lists 2", response.status_code == 200 and len(fields) == 2, f"{len(fields)}")

    memo_field = next(field for field in fields if field["name"] == "备注")
    budget_field = next(field for field in fields if field["name"] == "预算")

    # --- field values --------------------------------------------------
    response = client.patch(
        f"{base}/field-values/",
        {"issue_id": str(issues[0].id), "field_id": memo_field["id"], "value": "初稿"},
        format="json",
    )
    check(
        "PATCH field value text",
        response.status_code == 200 and response.data["value"] == "初稿",
        f"{response.status_code}",
    )

    response = client.patch(
        f"{base}/field-values/",
        {"issue_id": str(issues[0].id), "field_id": budget_field["id"], "value": "abc"},
        format="json",
    )
    check("PATCH field value rejects non-number", response.status_code == 400, f"{response.status_code}")

    response = client.patch(
        f"{base}/field-values/",
        {"issue_id": str(issues[0].id), "field_id": budget_field["id"], "value": 12.5},
        format="json",
    )
    check(
        "PATCH field value number",
        response.status_code == 200 and response.data["value"] == 12.5,
        f"{response.status_code}",
    )

    response = client.get(f"{base}/field-values/", {"issue_ids": str(issues[0].id)})
    stored = response.data.get("values", {}).get(str(issues[0].id), {})
    check("GET field values bulk", response.status_code == 200 and len(stored) == 2, f"{stored}")

    # --- column layout -------------------------------------------------
    response = client.get(f"{base}/columns/")
    default_keys = [column["key"] for column in response.data.get("columns", [])]
    check(
        "GET columns default",
        response.status_code == 200 and default_keys == ["name", "predecessors", "duration", "task_mode"],
        f"{default_keys}",
    )

    reordered = [
        {"key": "duration", "width": 80, "visible": True},
        {"key": f"field:{memo_field['id']}", "width": 200, "visible": True},
        {"key": "predecessors", "width": 96, "visible": True},
        {"key": "name", "width": 200, "visible": True},
    ]
    response = client.patch(f"{base}/columns/", {"columns": reordered}, format="json")
    saved_keys = [column["key"] for column in response.data.get("columns", [])]
    check(
        "PATCH columns keeps drag order",
        response.status_code == 200 and saved_keys == ["duration", f"field:{memo_field['id']}", "predecessors", "name"],
        f"{saved_keys}",
    )

    field_row = IssueCustomField.objects.get(pk=memo_field["id"])
    check("PATCH columns writes width back to field", field_row.width == 200, f"{field_row.width}")

    response = client.get(f"{base}/columns/")
    reread = [column["key"] for column in response.data.get("columns", [])]
    check("GET columns returns persisted order", reread == saved_keys, f"{reread}")

    preference = PlanColumnPreference.objects.filter(project=project, user=user).first()
    check("column layout stored per user", preference is not None)

    # --- dependencies / scheduling / lock -------------------------------
    before = Issue.objects.get(pk=issues[1].id).start_date
    response = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(issues[0].id),
            "target_issue_id": str(issues[1].id),
            "relation_type": "FS",
            "lag_days": 2,
            "plan_version": 0,
        },
        format="json",
    )
    check(
        "POST dependency FS+2", response.status_code in (200, 201), f"{response.status_code} {response.content[:300]}"
    )
    dependency = response.data.get("dependency") or {}
    version = response.data.get("version")
    batch_id = response.data.get("batch_id")
    after = Issue.objects.get(pk=issues[1].id).start_date
    check("FS+2 pushed successor", after > before, f"{before} -> {after}")
    check(
        "dependency returns version and batch", version is not None and batch_id, f"version={version} batch={batch_id}"
    )

    response = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(issues[0].id),
            "target_issue_id": str(issues[2].id),
            "relation_type": "SS",
            "lag_days": 0,
            "plan_version": 0,
        },
        format="json",
    )
    check("stale plan_version is rejected with 409", response.status_code == 409, f"{response.status_code}")
    check("409 carries current version", isinstance(response.data.get("version"), int), f"{response.data}")

    # --- dependency read model -----------------------------------------
    response = client.get(f"{base}/dependencies/")
    outline = response.data.get("outline") or {}
    constraints = response.data.get("constraints") or {}
    # JSON 里的键会被 DRF 当字符串处理，这里兼容两种写法。
    outline_of_first = outline.get("1", outline.get(1))
    check(
        "GET dependencies returns outline numbers", response.status_code == 200 and bool(outline_of_first), f"{outline}"
    )
    check("GET dependencies lists only pinned rows", constraints == {}, f"{constraints}")

    # --- start constraint (ASAP | SNET) ---------------------------------
    response = client.patch(
        f"{base}/work-items/{issues[1].id}/constraint/",
        {"constraint": "SNET", "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check("PATCH constraint SNET", response.status_code == 200, f"{response.status_code} {response.content[:200]}")
    constraint_batch = response.data.get("batch_id")
    check(
        "SNET returns the pinned set", (response.data.get("constraints") or {}).get("2") == "SNET", f"{response.data}"
    )

    # 开关也要能撤销：约束本身不在日期变更里，靠批次里的 fields 记录。
    response = client.post(
        f"{base}/batches/{constraint_batch}/undo/",
        {"plan_version": plan_version_now(client, base)},
        format="json",
    )
    constraint_after_undo = Issue.objects.get(pk=issues[1].id).plan_constraint
    check(
        "undo rolls the constraint back to ASAP",
        response.status_code == 200 and constraint_after_undo == "ASAP",
        f"{response.status_code} {constraint_after_undo}",
    )

    response = client.patch(
        f"{base}/work-items/{issues[1].id}/constraint/",
        {"constraint": "ASAP", "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check(
        "PATCH constraint back to ASAP",
        response.status_code == 200 and not response.data.get("constraints"),
        f"{response.data}",
    )

    unpinned = Issue.objects.create(
        name="无开始日",
        project=project,
        workspace=workspace,
        sequence_id=99,
        start_date=None,
        target_date=None,
        created_by=user,
    )
    response = client.patch(
        f"{base}/work-items/{unpinned.id}/constraint/",
        {"constraint": "SNET", "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check("SNET without start date is rejected", response.status_code == 400, f"{response.status_code}")

    # --- export ---------------------------------------------------------
    response = client.get(f"{base}/export/")
    body = response.content.decode("utf-8")
    check(
        "GET export returns XML",
        response.status_code == 200 and response["Content-Type"].startswith("application/xml"),
        f"{response.status_code}",
    )
    check("export contains MSPDI project element", "<Project" in body and "<Tasks>" in body, body[:200])
    check("export uses 08:00/17:00 default times", "08:00:00" in body and "17:00:00" in body)
    check(
        "export writes LinkLag in tenths of a minute", "<Lag>9600</Lag>" in body or "LinkLag>9600" in body, body[-600:]
    )
    check("export carries the working calendar", "<Calendars>" in body and body.count("<WeekDay>") == 7, "")
    check(
        "export carries custom fields as extended attributes",
        "<ExtendedAttributes>" in body and "<Alias>备注</Alias>" in body and "<FieldID>188743731</FieldID>" in body,
        "",
    )
    check("export writes the text field value", "<Value>初稿</Value>" in body, "")

    # --- undo -----------------------------------------------------------
    # 撤销是乐观锁：要撤的那批必须是最后一笔写。这里单独造一条 FF 边，紧接着撤销它。
    ff_before = (
        Issue.objects.get(pk=issues[2].id).start_date,
        Issue.objects.get(pk=issues[2].id).target_date,
    )
    response = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(issues[0].id),
            "target_issue_id": str(issues[2].id),
            "relation_type": "FF",
            "lag_days": 1,
            "plan_version": plan_version_now(client, base),
        },
        format="json",
    )
    ff_batch = response.data.get("batch_id")
    check("POST dependency FF+1 for undo", response.status_code in (200, 201), f"{response.status_code}")

    stale = client.post(f"{base}/batches/{ff_batch}/undo/", {"plan_version": 0}, format="json")
    check("undo rejects a stale plan version", stale.status_code == 409, f"{stale.status_code}")

    response = client.post(
        f"{base}/batches/{ff_batch}/undo/",
        {"plan_version": plan_version_now(client, base)},
        format="json",
    )
    restored = (
        Issue.objects.get(pk=issues[2].id).start_date,
        Issue.objects.get(pk=issues[2].id).target_date,
    )
    check("undo restore dates", response.status_code == 200 and restored == ff_before, f"{restored} vs {ff_before}")
    # 撤销回滚的日期要随响应带回：前端靠它就地改缓存，不然只能整页重取（甘特会闪一下）。
    batch_dates = (
        __import__("plane.db.models", fromlist=["PlanChangeBatch"])
        .PlanChangeBatch.objects.get(batch_id=ff_batch)
        .payload.get("dates", [])
    )
    undo_changes = response.data.get("changes") or []
    check(
        "undo returns one rollback change per recorded date",
        len(undo_changes) == len(batch_dates)
        and all({"task_id", "new_start", "new_finish"} <= set(item) for item in undo_changes),
        f"{undo_changes} vs {len(batch_dates)} entries",
    )
    check(
        "undo removes the created edge",
        not __import__("plane.db.models", fromlist=["IssueScheduleDependency"])
        .IssueScheduleDependency.objects.filter(
            project_id=project.id,
            source_issue=issues[0],
            target_issue=issues[2],
            relation_type="FF",
            deleted_at__isnull=True,
        )
        .exists(),
    )

    # --- undo 真的带回日期 ----------------------------------------------
    # 上面那条 FF 只加了边，没挪日期，日期表是空的；这里造一组会挪日期的：后置项早于前置项完成日。
    early = Issue.objects.create(
        name="撤销用前置",
        project=project,
        workspace=workspace,
        sequence_id=201,
        start_date=today + timedelta(days=10),
        target_date=today + timedelta(days=12),
        created_by=user,
    )
    late = Issue.objects.create(
        name="撤销用后置",
        project=project,
        workspace=workspace,
        sequence_id=202,
        start_date=today + timedelta(days=1),
        target_date=today + timedelta(days=2),
        created_by=user,
    )
    late_before = (late.start_date, late.target_date)

    response = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(early.id),
            "target_issue_id": str(late.id),
            "relation_type": "FS",
            "lag_days": 0,
            "plan_version": plan_version_now(client, base),
        },
        format="json",
    )
    push_batch = response.data.get("batch_id")
    pushed = (
        Issue.objects.get(pk=late.id).start_date,
        Issue.objects.get(pk=late.id).target_date,
    )
    check(
        "FS pushes the successor and records a date batch",
        bool(push_batch) and pushed != late_before,
        f"{pushed} vs {late_before}",
    )

    response = client.post(
        f"{base}/batches/{push_batch}/undo/",
        {"plan_version": plan_version_now(client, base)},
        format="json",
    )
    undo_changes = response.data.get("changes") or []
    by_sequence = {item.get("task_id"): item for item in undo_changes}
    late_sequence = Issue.objects.get(pk=late.id).sequence_id
    rollback = by_sequence.get(late_sequence)
    check(
        "undo returns the successor's restored dates",
        rollback is not None
        and rollback.get("new_start") == late_before[0].isoformat()
        and rollback.get("new_finish") == late_before[1].isoformat(),
        f"{rollback}",
    )
    check(
        "undo put the successor back",
        (Issue.objects.get(pk=late.id).start_date, Issue.objects.get(pk=late.id).target_date) == late_before,
        "",
    )

    # --- select field: create with options, then edit them ---------------
    response = client.post(
        f"{base}/fields/",
        {"name": "优先级档位", "field_type": "select", "options": ["高", "中"]},
        format="json",
    )
    check(
        "POST select field with options",
        response.status_code == 201 and response.data.get("options") == ["高", "中"],
        f"{response.status_code} {response.content[:200]}",
    )
    select_field = response.data
    response = client.patch(
        f"{base}/fields/{select_field['id']}/", {"options": ["高", "中", "低"]}, format="json"
    )
    check(
        "PATCH select field options",
        response.status_code == 200 and response.data.get("options") == ["高", "中", "低"],
        f"{response.status_code} {response.content[:200]}",
    )
    response = client.patch(f"{base}/fields/{select_field['id']}/", {"options": []}, format="json")
    check("PATCH select field rejects empty options", response.status_code == 400, f"{response.status_code}")

    # --- edit an existing edge: relation type and lag --------------------
    edge = dependencies_qs(project).filter(relation_type="FS", deleted_at__isnull=True).first()
    check("an FS edge exists to edit", edge is not None)
    response = client.patch(
        f"{base}/dependencies/{edge.id}/",
        {"relation_type": "FS", "lag_days": 4, "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check(
        "PATCH dependency lag",
        response.status_code == 200 and response.data.get("dependency", {}).get("lag_days") == 4,
        f"{response.status_code} {response.content[:200]}",
    )
    response = client.patch(
        f"{base}/dependencies/{edge.id}/",
        {"relation_type": "SS", "lag_days": 0, "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check(
        "PATCH dependency relation type",
        response.status_code == 200 and response.data.get("dependency", {}).get("relation_type") == "SS",
        f"{response.status_code} {response.content[:200]}",
    )

    # --- delete field ---------------------------------------------------
    response = client.delete(f"{base}/fields/{memo_field['id']}/")
    check("DELETE field", response.status_code == 204, f"{response.status_code}")
    response = client.get(f"{base}/fields/")
    check("deleted field disappears", all(field["name"] != "备注" for field in response.data.get("fields", [])))

    # --- summary rows: parent dates are derived --------------------------
    parent_issue = Issue.objects.create(
        name="汇总父项",
        project=project,
        workspace=workspace,
        created_by=user,
        start_date=today,
        target_date=today + timedelta(days=1),
    )
    response = client.post(
        f"/api/workspaces/{slug}/projects/{project.id}/issues/",
        {
            "name": "汇总子项",
            "parent_id": str(parent_issue.id),
            "start_date": str(today + timedelta(days=10)),
            "target_date": str(today + timedelta(days=12)),
        },
        format="json",
    )
    check("POST child issue", response.status_code == 201, f"{response.status_code} {response.content[:200]}")
    child_id = response.data.get("id")
    parent_issue.refresh_from_db()
    check(
        "parent rolls up when a child is created",
        parent_issue.target_date == today + timedelta(days=12) and parent_issue.start_date == today + timedelta(days=10),
        f"{parent_issue.start_date}..{parent_issue.target_date}",
    )

    response = client.patch(
        f"/api/workspaces/{slug}/projects/{project.id}/issues/{parent_issue.id}/",
        {"start_date": str(today + timedelta(days=3))},
        format="json",
    )
    check("PATCH summary row date is rejected", response.status_code == 400, f"{response.status_code}")

    response = client.patch(
        f"{base}/work-items/{parent_issue.id}/constraint/",
        {"constraint": "SNET", "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check("PATCH summary row SNET is rejected", response.status_code == 400, f"{response.status_code}")

    response = client.delete(f"/api/workspaces/{slug}/projects/{project.id}/issues/{child_id}/")
    check("DELETE child issue", response.status_code == 204, f"{response.status_code}")
    parent_issue.refresh_from_db()
    check(
        "parent goes back to unscheduled when its last child is gone",
        parent_issue.start_date is None and parent_issue.target_date is None,
        f"{parent_issue.start_date}..{parent_issue.target_date}",
    )

    # --- task mode: manual rows keep their own dates ---------------------
    manual_issue = Issue.objects.create(
        name="手动目标",
        project=project,
        workspace=workspace,
        created_by=user,
        start_date=today + timedelta(days=20),
        target_date=today + timedelta(days=22),
    )
    driver_issue = Issue.objects.create(
        name="手动驱动",
        project=project,
        workspace=workspace,
        created_by=user,
        start_date=today + timedelta(days=30),
        target_date=today + timedelta(days=34),
    )
    response = client.patch(
        f"{base}/work-items/{manual_issue.id}/task-mode/",
        {"task_mode": "MANUAL", "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check(
        "PATCH task mode MANUAL",
        response.status_code == 200 and response.data.get("modes", {}).get(str(manual_issue.sequence_id)) == "MANUAL",
        f"{response.status_code} {response.content[:200]}",
    )

    response = client.get(f"{base}/dependencies/")
    check(
        "GET dependencies carries modes",
        response.data.get("modes", {}).get(str(manual_issue.sequence_id)) == "MANUAL",
        f"{response.data.get('modes')}",
    )

    response = client.get(f"{base}/export/")
    check(
        "export marks the manual row",
        b"<Manual>1</Manual>" in response.content,
        response.content[:200],
    )

    response = client.get(f"{base}/work-items/{manual_issue.id}/metrics/")
    check(
        "GET metrics explains a manual row",
        response.status_code == 200 and response.data.get("reason") == "manual",
        f"{response.status_code} {response.content[:200]}",
    )

    response = client.get(f"{base}/work-items/{driver_issue.id}/metrics/")
    check(
        "GET metrics returns wbs and slack",
        response.status_code == 200
        and isinstance(response.data.get("wbs"), str)
        and isinstance(response.data.get("total_slack_days"), int),
        f"{response.status_code} {response.content[:200]}",
    )

    manual_start = Issue.objects.get(pk=manual_issue.id).start_date
    response = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(driver_issue.id),
            "target_issue_id": str(manual_issue.id),
            "relation_type": "FS",
            "lag_days": 0,
            "plan_version": plan_version_now(client, base),
        },
        format="json",
    )
    conflicts = (response.data or {}).get("conflicts", [])
    check(
        "FS into a manual row reports a conflict instead of moving it",
        response.status_code in (200, 201)
        and any("手动计划" in (item.get("message") or "") for item in conflicts)
        and Issue.objects.get(pk=manual_issue.id).start_date == manual_start,
        f"{response.status_code} conflicts={conflicts}",
    )

    response = client.patch(
        f"{base}/work-items/{manual_issue.id}/task-mode/",
        {"task_mode": "AUTO", "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check(
        "PATCH task mode back to AUTO",
        response.status_code == 200
        and str(manual_issue.sequence_id) not in (response.data.get("modes") or {}),
        f"{response.status_code} {response.data.get('modes') if response.status_code == 200 else response.content[:200]}",
    )

    # --- milestone ------------------------------------------------------
    response = client.patch(
        f"{base}/work-items/{driver_issue.id}/milestone/",
        {"is_milestone": True, "plan_version": plan_version_now(client, base)},
        format="json",
    )
    driver_now = Issue.objects.get(pk=driver_issue.id)
    check(
        "PATCH milestone collapses the finish onto the start",
        response.status_code == 200
        and response.data.get("is_milestone") is True
        and driver_now.is_milestone is True
        and driver_now.target_date == driver_now.start_date,
        f"{response.status_code} {driver_now.start_date}..{driver_now.target_date}",
    )

    response = client.get(f"{base}/export/")
    check(
        "export flags the milestone row",
        b"<Milestone>1</Milestone>" in response.content,
        response.content[:200],
    )

    response = client.get(f"{base}/dependencies/")
    check(
        "GET dependencies carries milestones",
        str(driver_issue.sequence_id) in (response.data.get("milestones") or {}),
        f"{response.data.get('milestones')}",
    )

    response = client.patch(
        f"{base}/work-items/{driver_issue.id}/milestone/",
        {"is_milestone": False, "plan_version": plan_version_now(client, base)},
        format="json",
    )
    check(
        "PATCH milestone off",
        response.status_code == 200 and response.data.get("is_milestone") is False,
        f"{response.status_code} {response.content[:200]}",
    )

    # --- 工期（工作日整数天） ---------------------------------------------
    response = client.get(f"{base}/work-items/{driver_issue.id}/duration/")
    check(
        "GET duration",
        response.status_code == 200 and isinstance(response.data.get("duration_days"), int),
        f"{response.status_code} {response.content[:200]}",
    )

    driver_before = Issue.objects.get(pk=driver_issue.id)
    response = client.patch(
        f"{base}/work-items/{driver_issue.id}/duration/",
        {"duration_days": 5, "plan_version": plan_version_now(client, base)},
        format="json",
    )
    driver_batch = response.data.get("batch_id")
    driver_after = Issue.objects.get(pk=driver_issue.id)
    check(
        "PATCH duration moves the finish date",
        response.status_code == 200
        and response.data.get("duration_days") == 5
        and driver_after.target_date > driver_after.start_date,
        f"{response.status_code} {driver_after.start_date}..{driver_after.target_date}",
    )

    response = client.get(f"{base}/work-items/{driver_issue.id}/duration/")
    check(
        "duration reads back as 5 working days",
        response.data.get("duration_days") == 5,
        f"{response.data}",
    )

    # 改工期自己也进撤销批次：不然"改完再撤销"会留下改过的工期。
    response = client.post(
        f"{base}/batches/{driver_batch}/undo/",
        {"plan_version": plan_version_now(client, base)},
        format="json",
    )
    undone = Issue.objects.get(pk=driver_issue.id)
    check(
        "undo restores the finish date changed by duration",
        response.status_code == 200 and undone.target_date == driver_before.target_date,
        f"{response.status_code} {undone.target_date} vs {driver_before.target_date}",
    )

    # --- 删摘要提子 -------------------------------------------------------
    grand = Issue.objects.create(name="上级任务", project=project, workspace=workspace, created_by=user)
    middle = Issue.objects.create(
        name="中间摘要", project=project, workspace=workspace, created_by=user, parent=grand
    )
    leaf = Issue.objects.create(name="子项", project=project, workspace=workspace, created_by=user, parent=middle)

    response = client.delete(
        f"/api/workspaces/{workspace.slug}/projects/{project.id}/issues/{middle.id}/"
    )
    leaf_after = Issue.objects.filter(pk=leaf.id).first()
    check(
        "deleting a summary promotes its children one level",
        response.status_code == 204 and leaf_after is not None and leaf_after.parent_id == grand.id,
        f"{response.status_code} child_parent={getattr(leaf_after, 'parent_id', None)}",
    )

    # --- 关键路径标红：dependencies 回包带 metrics ------------------------
    response = client.get(f"{base}/dependencies/")
    metrics = response.data.get("metrics") or {}
    check(
        "GET dependencies carries float metrics",
        response.status_code == 200 and len(metrics) > 0 and "critical" in next(iter(metrics.values())),
        f"{list(metrics.items())[:3]}",
    )
    first_metric = next(iter(metrics.values())) if metrics else {}
    check(
        "float metrics carry the working-day duration",
        isinstance(first_metric.get("duration_days"), int) and first_metric["duration_days"] >= 1,
        f"{first_metric}",
    )

    # --- 连摘要行 = 推整组 -----------------------------------------------
    summary_parent = Issue.objects.create(
        name="整组摘要",
        project=project,
        workspace=workspace,
        created_by=user,
        start_date=today + timedelta(days=20),
        target_date=today + timedelta(days=24),
    )
    group_child = Issue.objects.create(
        name="整组子项",
        project=project,
        workspace=workspace,
        created_by=user,
        parent=summary_parent,
        start_date=today + timedelta(days=20),
        target_date=today + timedelta(days=22),
    )
    blocker = Issue.objects.create(
        name="阻塞前置",
        project=project,
        workspace=workspace,
        created_by=user,
        start_date=today + timedelta(days=40),
        target_date=today + timedelta(days=44),
    )

    response = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(blocker.id),
            "target_issue_id": str(summary_parent.id),
            "relation_type": "FS",
            "lag_days": 0,
            "plan_version": plan_version_now(client, base),
        },
        format="json",
    )
    child_after = Issue.objects.get(pk=group_child.id)
    check(
        "FS into a summary pushes the whole group",
        response.status_code in (200, 201) and child_after.start_date >= blocker.target_date,
        f"{response.status_code} child_start={child_after.start_date} blocker_finish={blocker.target_date}",
    )

    # --- Excel 导入 ------------------------------------------------------
    template = client.get(f"{base}/import/")
    check(
        "GET import template returns an xlsx",
        template.status_code == 200
        and template["Content-Type"].startswith("application/vnd.openxmlformats")
        and template.content[:2] == b"PK",
        f"{template.status_code} {template.get('Content-Type')}",
    )

    import io  # noqa: E402

    from django.core.files.uploadedfile import SimpleUploadedFile  # noqa: E402
    from openpyxl import Workbook  # noqa: E402

    from plane.db.models import ResponsibleRole  # noqa: E402

    ResponsibleRole.objects.create(workspace=workspace, name="结构工程师", position="研发")

    workbook = Workbook()
    sheet = workbook.active
    sheet.append(("WBS 编号", "名称", "开始", "完成", "工期", "前置", "里程碑", "计划模式", "责任人", "约束"))
    sheet.append(("1", "Excel 设计阶段", None, None, None, None, None, None, None, None))
    sheet.append(("1.1", "Excel 结构设计", "2026-03-02", "2026-03-06", "5", None, None, None, "结构工程师", None))
    sheet.append(("1.2", "Excel 固件", "2026-03-04", "2026-03-06", None, None, None, "手动", None, None))
    sheet.append(("2", "Excel 样机评审", "2026-03-10", "2026-03-10", None, "1.1FS+2,1.2SS", "是", None, None, None))
    buffer = io.BytesIO()
    workbook.save(buffer)
    workbook.close()

    def xlsx_upload():
        return SimpleUploadedFile(
            "plan.xlsx",
            buffer.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

    preview = client.post(f"{base}/import/", {"file": xlsx_upload(), "dry_run": "1"}, format="multipart")
    check(
        "POST import dry-run summarises the sheet",
        preview.status_code == 200
        and preview.data.get("tasks") == 4
        and preview.data.get("summaries") == 1
        and preview.data.get("milestones") == 1
        and preview.data.get("links") == 2,
        f"{preview.status_code} {preview.data}",
    )
    check(
        "dry-run writes nothing",
        not Issue.objects.filter(project=project, name="Excel 结构设计").exists(),
        "",
    )

    imported = client.post(f"{base}/import/", {"file": xlsx_upload()}, format="multipart")
    check(
        "POST import writes rows and links",
        imported.status_code == 201 and imported.data.get("imported") == 4 and imported.data.get("links") == 2,
        f"{imported.status_code} {imported.content[:300]}",
    )

    excel_parent = Issue.objects.filter(project=project, name="Excel 设计阶段").first()
    excel_child = Issue.objects.filter(project=project, name="Excel 结构设计").first()
    excel_milestone = Issue.objects.filter(project=project, name="Excel 样机评审").first()
    excel_manual = Issue.objects.filter(project=project, name="Excel 固件").first()
    check(
        "import restores the outline from WBS",
        excel_parent is not None and excel_child is not None and excel_child.parent_id == excel_parent.id,
        f"{getattr(excel_child, 'parent_id', None)} vs {getattr(excel_parent, 'id', None)}",
    )
    check(
        "summary row dates come from its children",
        excel_parent is not None and excel_parent.start_date == date(2026, 3, 2),
        f"{getattr(excel_parent, 'start_date', None)}",
    )
    check(
        "import keeps manual rows out of the engine",
        excel_manual is not None and excel_manual.plan_task_mode == "MANUAL",
        f"{getattr(excel_manual, 'plan_task_mode', None)}",
    )
    check(
        "import turns the milestone column into a zero-length row",
        excel_milestone is not None
        and excel_milestone.is_milestone is True
        and excel_milestone.start_date == excel_milestone.target_date,
        f"{getattr(excel_milestone, 'start_date', None)}..{getattr(excel_milestone, 'target_date', None)}",
    )
    check(
        "import binds the responsible role by name",
        excel_child is not None and excel_child.responsible_role_id is not None,
        f"{getattr(excel_child, 'responsible_role_id', None)}",
    )

    broken = client.post(
        f"{base}/import/",
        {
            "file": SimpleUploadedFile(
                "plan.xlsx", b"not really a workbook", content_type="application/octet-stream"
            )
        },
        format="multipart",
    )
    check("import rejects a broken workbook with 400", broken.status_code == 400, f"{broken.status_code}")

    unsupported = client.post(
        f"{base}/import/",
        {"file": SimpleUploadedFile("plan.mpp", b"\x00\x01", content_type="application/octet-stream")},
        format="multipart",
    )
    check("import tells .mpp users to save as XML", unsupported.status_code == 400, f"{unsupported.status_code}")

    # --- 计划分层（内部 / 客户 / GPM）-----------------------------------
    plans_url = f"/api/workspaces/{slug}/projects/{project.id}/plans/"
    seeded = client.get(plans_url)
    internal_plans = seeded.data.get("plans", [])
    check(
        "GET plans seeds an internal plan",
        seeded.status_code == 200
        and len(internal_plans) == 1
        and internal_plans[0]["kind"] == "internal"
        and internal_plans[0]["is_default"] is True,
        f"{seeded.status_code} {seeded.data}",
    )
    internal_id = internal_plans[0]["id"] if internal_plans else None
    live_rows = Issue.objects.filter(project=project, archived_at__isnull=True).count()
    check(
        "internal plan already holds the seeded rows",
        bool(internal_id) and seeded.data["plans"][0]["issue_count"] == live_rows,
        f"{seeded.data['plans'][0]['issue_count'] if internal_plans else None} vs {live_rows}",
    )

    duplicate_internal = client.post(plans_url, {"name": "内部计划2", "kind": "internal"}, format="json")
    check(
        "POST plans rejects a second internal plan",
        duplicate_internal.status_code == 400,
        f"{duplicate_internal.status_code}",
    )

    client_plan = client.post(plans_url, {"name": "客户计划", "kind": "client"}, format="json")
    check(
        "POST plans creates the client plan",
        client_plan.status_code == 201,
        f"{client_plan.status_code} {client_plan.content[:200]}",
    )
    client_plan_id = client_plan.data.get("id")

    # 客户计划完全另起：里面的行独立，不和内部计划混
    client_row = client.post(
        f"/api/workspaces/{slug}/projects/{project.id}/issues/",
        {"name": "客户版任务", "plan_id": client_plan_id},
        format="json",
    )
    check(
        "POST issue lands in the client plan",
        client_row.status_code == 201,
        f"{client_row.status_code} {client_row.content[:200]}",
    )
    check(
        "new row is invisible to the internal plan",
        not Issue.objects.filter(project=project, plan_id=internal_id, name="客户版任务").exists(),
        "",
    )

    scoped = client.get(f"/api/workspaces/{slug}/projects/{project.id}/issues/?plan={client_plan_id}")
    scoped_names = [row["name"] for row in (scoped.data.get("results") or scoped.data)]
    check(
        "GET issues?plan filters to that plan",
        scoped.status_code == 200 and scoped_names == ["客户版任务"],
        f"{scoped.status_code} {scoped_names}",
    )

    cross_plan = client.post(
        f"{base}/dependencies/",
        {
            "source_issue_id": str(client_row.data.get("id")),
            "target_issue_id": str(issues[0].id),
            "relation_type": "FS",
            "lag_days": 0,
            "plan_version": plan_version_now(client, base),
        },
        format="json",
    )
    check(
        "dependencies cannot cross plans",
        cross_plan.status_code == 400,
        f"{cross_plan.status_code} {cross_plan.content[:200]}",
    )

    renamed = client.patch(f"{plans_url}{client_plan_id}/", {"name": "客户计划 V2"}, format="json")
    check(
        "PATCH plan renames",
        renamed.status_code == 200 and renamed.data.get("name") == "客户计划 V2",
        f"{renamed.status_code}",
    )

    default_delete = client.delete(f"{plans_url}{internal_id}/")
    check("DELETE rejects the default plan", default_delete.status_code == 400, f"{default_delete.status_code}")

    dropped = client.delete(f"{plans_url}{client_plan_id}/")
    check(
        "DELETE plan drops its rows",
        dropped.status_code == 204 and not Issue.objects.filter(name="客户版任务").exists(),
        f"{dropped.status_code}",
    )

    # --- MCP 服务 --------------------------------------------------------
    import hashlib  # noqa: E402
    import json  # noqa: E402

    from django.test import Client as DjangoClient  # noqa: E402

    from plane.db.models import McpAccessToken  # noqa: E402

    # 令牌按工作区 slug 区分：脚本崩在中途时残留的旧令牌不会撞唯一约束
    raw_token = f"mc_smoke_{slug}"
    McpAccessToken.objects.create(
        workspace=workspace,
        name="smoke",
        prefix=raw_token[:10],
        token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        user=user,
    )
    mcp = DjangoClient()

    def rpc(body, token=raw_token):
        response = mcp.post(
            "/mcp/",
            data=json.dumps(body),
            content_type="application/json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        return response.status_code, response.json()

    status_code, init = rpc({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
    check(
        "MCP initialize returns server info",
        status_code == 200 and init["result"]["serverInfo"]["workspace"] == slug,
        f"{status_code} {init}",
    )

    listed = rpc({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})[1]["result"]["tools"]
    check(
        "MCP exposes the 9 plan tools",
        len(listed) == 9 and {tool["name"] for tool in listed} >= {"set_dates", "import_plan"},
        f"{[tool['name'] for tool in listed]}",
    )

    created = rpc(
        {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {"name": "create_work_item", "arguments": {"project_id": str(project.id), "name": "MCP 新建行"}},
        }
    )[1]["result"]["content"][0]["text"]
    created_row = json.loads(created)
    check(
        "MCP create_work_item lands in the default plan",
        created_row.get("plan_id") == str(internal_id),
        f"{created}",
    )

    moved = rpc(
        {
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {
                "name": "set_dates",
                "arguments": {
                    "project_id": str(project.id),
                    "issue_id": created_row.get("id"),
                    "start_date": "2027-05-04",
                    "target_date": "2027-05-07",
                },
            },
        }
    )[1]["result"]["content"][0]["text"]
    moved_row = json.loads(moved)["issue"]
    check(
        "MCP set_dates writes and reschedules",
        moved_row.get("start_date") == "2027-05-04",
        f"{moved[:200]}",
    )

    linked = rpc(
        {
            "jsonrpc": "2.0",
            "id": 5,
            "method": "tools/call",
            "params": {
                "name": "create_dependency",
                "arguments": {
                    "project_id": str(project.id),
                    "predecessor_id": str(issues[0].id),
                    "successor_id": created_row.get("id"),
                    "relation_type": "FS",
                    "lag_days": 0,
                },
            },
        }
    )[1]
    check("MCP create_dependency goes through the plan engine", "result" in linked, f"{str(linked)[:200]}")

    health = rpc(
        {
            "jsonrpc": "2.0",
            "id": 6,
            "method": "tools/call",
            "params": {"name": "run_health_check", "arguments": {"project_id": str(project.id)}},
        }
    )[1]["result"]["content"][0]["text"]
    check("MCP run_health_check returns a report", "issues" in json.loads(health), f"{health[:200]}")

    check("MCP rejects a bad token", rpc({"jsonrpc": "2.0", "id": 7, "method": "ping"}, token="mc_wrong")[0] == 401)

    # --- teardown -------------------------------------------------------
    # 每次跑都建一个临时工作区；不收拾的话本地库里会堆一堆 smoke-* 项目。
    workspace.delete(soft=False)

    print("\n=== summary ===")
    if FAILURES:
        print(f"{len(FAILURES)} failure(s): {FAILURES}")
        return 1
    print("all smoke checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
