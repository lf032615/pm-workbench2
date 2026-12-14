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
    check(
        "SNET returns the pinned set", (response.data.get("constraints") or {}).get("2") == "SNET", f"{response.data}"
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
