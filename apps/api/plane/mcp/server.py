# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""MCP 服务：把工作台的数据与排期能力暴露给外部 AI 客户端。

设计取舍（与站内 AI 聊天相反）：

* 不在这里做对话。Claude Desktop / Cursor / 脚本各自有界面，工作台只当数据源。
* 写操作不自己算日期：全部转成一次内部 HTTP 调用打到现有 ``/api/...`` 端点，
  于是并发令牌（``plan_version``）、排程引擎、撤销批次、体检口径都和人在界面上
  操作时完全一致，不会出现"外部 AI 把依赖改坏了但记录里没有"。
* 令牌只认工作区：一个 token 只能看/改它所属工作区。

协议实现的是 JSON-RPC 2.0 的 MCP "Streamable HTTP" 最小面：
``initialize`` / ``tools/list`` / ``tools/call`` / ``ping``。服务端不主动推消息，
所以不提供 SSE 流。
"""

import hashlib
import json

# Django imports
from django.http import JsonResponse
from django.urls import resolve
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

# Third party imports
from rest_framework.test import APIRequestFactory, force_authenticate

# Module imports
from plane.db.models import Issue, McpAccessToken, Project

PROTOCOL_VERSION = "2024-11-05"
SERVER_NAME = "pm-workbench"
SERVER_VERSION = "1.0.0"

# 只读工具走 ORM（少一层序列化），写工具走内部 API（保住乐观锁与排期引擎）
TOOLS = [
    {
        "name": "list_projects",
        "description": "列出当前工作区的项目（含计划版本号）。",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "list_plans",
        "description": "列出一个项目里的计划（内部 / 客户 / GPM）。三份计划的 WBS 与日期互不相干。",
        "inputSchema": {
            "type": "object",
            "properties": {"project_id": {"type": "string", "description": "项目 UUID"}},
            "required": ["project_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "list_work_items",
        "description": "列出一份计划里的工作项（含开始/完成、工期口径、里程碑、计划模式、WBS 编号、责任角色）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "string"},
                "plan_id": {"type": "string", "description": "省略则用该项目的默认计划"},
                "limit": {"type": "integer", "description": "最多返回多少行，默认 200"},
            },
            "required": ["project_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "create_work_item",
        "description": "新建工作项。可指定父项（成为子任务）、计划、开始/完成日期。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "string"},
                "name": {"type": "string"},
                "plan_id": {"type": "string"},
                "parent_id": {"type": "string"},
                "start_date": {"type": "string", "description": "YYYY-MM-DD"},
                "target_date": {"type": "string", "description": "YYYY-MM-DD"},
            },
            "required": ["project_id", "name"],
            "additionalProperties": False,
        },
    },
    {
        "name": "update_work_item",
        "description": "改工作项的名字 / 描述 / 父项。改日期请用 set_dates。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "string"},
                "issue_id": {"type": "string"},
                "name": {"type": "string"},
                "description_html": {"type": "string"},
                "parent_id": {"type": "string"},
            },
            "required": ["project_id", "issue_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "set_dates",
        "description": "改一个工作项的开始/完成日期，并按依赖把后续行推到合法位置。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "string"},
                "issue_id": {"type": "string"},
                "start_date": {"type": "string", "description": "YYYY-MM-DD"},
                "target_date": {"type": "string", "description": "YYYY-MM-DD"},
            },
            "required": ["project_id", "issue_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "create_dependency",
        "description": "在两行之间建前置关系（FS / SS / FF / SF + 滞后天数）。两行必须在同一份计划里。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "string"},
                "predecessor_id": {"type": "string", "description": "前置任务"},
                "successor_id": {"type": "string", "description": "后置任务"},
                "relation_type": {"type": "string", "enum": ["FS", "SS", "FF", "SF"], "default": "FS"},
                "lag_days": {"type": "integer", "default": 0},
            },
            "required": ["project_id", "predecessor_id", "successor_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "import_plan",
        "description": "导入一份计划（Excel 模板优先；.mpp 需先另存为 XML）。导入是追加，不清空原有行。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project_id": {"type": "string"},
                "plan_id": {"type": "string"},
                "file_name": {"type": "string", "description": ".xlsx 或 .xml"},
                "file_base64": {"type": "string"},
                "dry_run": {"type": "boolean", "default": False},
            },
            "required": ["project_id", "file_name", "file_base64"],
            "additionalProperties": False,
        },
    },
    {
        "name": "run_health_check",
        "description": "跑一遍计划体检：摘要行不一致、里程碑带工期、无日期、越过完工日、断线。",
        "inputSchema": {
            "type": "object",
            "properties": {"project_id": {"type": "string"}, "plan_id": {"type": "string"}},
            "required": ["project_id"],
            "additionalProperties": False,
        },
    },
]


class McpError(Exception):
    def __init__(self, message, code=-32602):
        super().__init__(message)
        self.message = message
        self.code = code


def _tool_error(text):
    return {"content": [{"type": "text", "text": text}], "isError": True}


def _tool_text(payload):
    return {"content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False, default=str)}]}


def _authenticate(request):
    header = request.headers.get("Authorization") or ""
    if not header.lower().startswith("bearer "):
        return None
    raw = header.split(" ", 1)[1].strip()
    if not raw:
        return None
    token = McpAccessToken.objects.filter(
        token_hash=hashlib.sha256(raw.encode("utf-8")).hexdigest(),
        revoked_at__isnull=True,
        deleted_at__isnull=True,
    ).first()
    return token


def _call_api(user, method, path, data=None, fmt="json"):
    """把一次工具调用转成内部 API 调用，复用同一套权限、乐观锁与排期引擎。"""
    factory = APIRequestFactory()
    if method == "get":
        request = factory.get(path)
    elif method == "post":
        request = factory.post(path, data or {}, format=fmt)
    elif method == "patch":
        request = factory.patch(path, data or {}, format=fmt)
    elif method == "delete":
        request = factory.delete(path, data or {}, format=fmt)
    else:
        raise McpError(f"不支持的方法 {method}")

    match = resolve(path.split("?", 1)[0])
    request.user = user
    force_authenticate(request, user=user)
    response = match.func(request, **match.kwargs)
    payload = getattr(response, "data", None)
    if payload is None:
        return response.status_code, None
    return response.status_code, payload


def _project_or_error(slug, project_id):
    project = Project.objects.filter(pk=project_id, workspace__slug=slug).first()
    if project is None:
        raise McpError(f"项目 {project_id} 不在工作区 {slug} 里", code=-32602)
    return project


def _default_plan_id(project):
    return project.project_projectplan.filter(is_default=True).values_list("id", flat=True).first()


def _resolve_plan_id(project, plan_id):
    if plan_id:
        return plan_id
    return _default_plan_id(project)


def _serialise_issue(issue):
    return {
        "id": str(issue.id),
        "sequence_id": issue.sequence_id,
        "name": issue.name,
        "parent_id": str(issue.parent_id) if issue.parent_id else None,
        "plan_id": str(issue.plan_id) if issue.plan_id else None,
        "start_date": issue.start_date,
        "target_date": issue.target_date,
        "is_milestone": issue.is_milestone,
        "plan_task_mode": issue.plan_task_mode,
        "responsible_role": issue.responsible_role.name if issue.responsible_role_id else None,
    }


def _tool_list_projects(token):
    projects = Project.objects.filter(workspace=token.workspace, archived_at__isnull=True).order_by("name")
    return _tool_text(
        {
            "workspace": token.workspace.slug,
            "projects": [
                {
                    "id": str(project.id),
                    "name": project.name,
                    "identifier": project.identifier,
                    "plan_version": project.plan_version,
                }
                for project in projects
            ],
        }
    )


def _tool_list_plans(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    plans = project.project_projectplan.filter(deleted_at__isnull=True).order_by("sort_order", "created_at")
    return _tool_text(
        {
            "plans": [
                {
                    "id": str(plan.id),
                    "name": plan.name,
                    "kind": plan.kind,
                    "is_default": plan.is_default,
                    "issue_count": Issue.objects.filter(plan=plan, archived_at__isnull=True).count(),
                }
                for plan in plans
            ]
        }
    )


def _tool_list_work_items(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    plan_id = _resolve_plan_id(project, args.get("plan_id"))
    limit = int(args.get("limit") or 200)
    queryset = (
        Issue.objects.filter(project=project, plan_id=plan_id, archived_at__isnull=True)
        .select_related("responsible_role")
        .order_by("sequence_id")[: max(1, min(limit, 1000))]
    )
    return _tool_text({"plan_id": str(plan_id) if plan_id else None, "items": [_serialise_issue(i) for i in queryset]})


def _tool_create_work_item(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    payload = {"name": args.get("name")}
    for field in ("parent_id", "start_date", "target_date"):
        if args.get(field):
            payload[field] = args[field]
    plan_id = _resolve_plan_id(project, args.get("plan_id"))
    if plan_id:
        payload["plan_id"] = str(plan_id)

    status_code, data = _call_api(
        token.user,
        "post",
        f"/api/workspaces/{token.workspace.slug}/projects/{project.id}/issues/",
        payload,
    )
    if status_code >= 400:
        return _tool_error(f"新建失败（{status_code}）：{json.dumps(data, ensure_ascii=False, default=str)}")
    created = Issue.objects.filter(pk=data.get("id")).select_related("responsible_role").first()
    return _tool_text(_serialise_issue(created) if created else data)


def _tool_update_work_item(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    issue_id = args.get("issue_id")
    payload = {field: args[field] for field in ("name", "description_html", "parent_id") if args.get(field)}
    if not payload:
        raise McpError("没有要改的字段")
    status_code, data = _call_api(
        token.user,
        "patch",
        f"/api/workspaces/{token.workspace.slug}/projects/{project.id}/issues/{issue_id}/",
        payload,
    )
    if status_code >= 400:
        return _tool_error(f"修改失败（{status_code}）：{json.dumps(data, ensure_ascii=False, default=str)}")
    issue = Issue.objects.filter(pk=issue_id).select_related("responsible_role").first()
    return _tool_text(_serialise_issue(issue) if issue else data)


def _tool_set_dates(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    issue_id = args.get("issue_id")
    payload = {}
    for field in ("start_date", "target_date"):
        if args.get(field):
            payload[field] = args[field]
    if not payload:
        raise McpError("start_date 与 target_date 至少给一个")

    base = f"/api/workspaces/{token.workspace.slug}/projects/{project.id}"
    status_code, data = _call_api(token.user, "patch", f"{base}/issues/{issue_id}/", payload)
    if status_code >= 400:
        return _tool_error(f"改日期失败（{status_code}）：{json.dumps(data, ensure_ascii=False, default=str)}")

    # 和界面拖动一致：先写日期，再让引擎按依赖把后继推到合法位置。
    # 必须带这一行所属的计划：项目有多份计划（内部/客户/GPM）时不带就会重算默认的内部计划。
    issues = list(Issue.objects.filter(pk=issue_id).select_related("responsible_role"))
    row = issues[0] if issues else None
    recalc_payload = {"pull": False}
    if row is not None and row.plan_id:
        recalc_payload["plan_id"] = str(row.plan_id)
    recalculated = _call_api(token.user, "post", f"{base}/plan/recalculate/", recalc_payload)
    # 重算可能把这一行的完成日往后推，回读一次再序列化，别把旧日期回给外部 AI。
    fresh = Issue.objects.filter(pk=issue_id).select_related("responsible_role").first()
    result = {"issue": _serialise_issue(fresh) if fresh else data}
    if recalculated[0] < 400:
        result["reschedule"] = recalculated[1]
    else:
        result["reschedule_error"] = recalculated[1]
    return _tool_text(result)


def _tool_create_dependency(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    predecessor = Issue.objects.filter(pk=args.get("predecessor_id"), project=project).first()
    successor = Issue.objects.filter(pk=args.get("successor_id"), project=project).first()
    if predecessor is None or successor is None:
        raise McpError("前置或后置任务不在这个项目里")
    if not predecessor.plan_id or predecessor.plan_id != successor.plan_id:
        raise McpError("两行不在同一份计划里，不能建依赖")

    payload = {
        "source_issue_id": str(predecessor.id),
        "target_issue_id": str(successor.id),
        "relation_type": args.get("relation_type") or "FS",
        "lag_days": int(args.get("lag_days") or 0),
        "plan_version": project.plan_version,
    }
    status_code, data = _call_api(
        token.user,
        "post",
        f"/api/workspaces/{token.workspace.slug}/projects/{project.id}/plan/dependencies/",
        payload,
    )
    if status_code >= 400:
        return _tool_error(f"建依赖失败（{status_code}）：{json.dumps(data, ensure_ascii=False, default=str)}")
    return _tool_text(data)


def _tool_import_plan(token, args):
    import base64

    from django.core.files.uploadedfile import SimpleUploadedFile

    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    file_name = args.get("file_name") or "plan.xlsx"
    try:
        content = base64.b64decode(args.get("file_base64") or "")
    except (ValueError, TypeError) as error:
        raise McpError(f"file_base64 解码失败：{error}") from error

    upload = SimpleUploadedFile(file_name, content, content_type="application/octet-stream")
    payload = {"file": upload}
    if args.get("dry_run"):
        payload["dry_run"] = "1"
    plan_id = _resolve_plan_id(project, args.get("plan_id"))
    if plan_id:
        payload["plan_id"] = str(plan_id)

    status_code, data = _call_api(
        token.user,
        "post",
        f"/api/workspaces/{token.workspace.slug}/projects/{project.id}/plan/import/",
        payload,
        fmt="multipart",
    )
    if status_code >= 400:
        return _tool_error(f"导入失败（{status_code}）：{json.dumps(data, ensure_ascii=False, default=str)}")
    return _tool_text(data)


def _tool_health_check(token, args):
    project = _project_or_error(token.workspace.slug, args.get("project_id"))
    path = f"/api/workspaces/{token.workspace.slug}/projects/{project.id}/plan/health/"
    plan_id = _resolve_plan_id(project, args.get("plan_id"))
    if plan_id:
        path = f"{path}?plan_id={plan_id}"
    status_code, data = _call_api(token.user, "get", path)
    if status_code >= 400:
        return _tool_error(f"体检失败（{status_code}）：{json.dumps(data, ensure_ascii=False, default=str)}")
    return _tool_text(data)


HANDLERS = {
    "list_projects": lambda token, args: _tool_list_projects(token),
    "list_plans": _tool_list_plans,
    "list_work_items": _tool_list_work_items,
    "create_work_item": _tool_create_work_item,
    "update_work_item": _tool_update_work_item,
    "set_dates": _tool_set_dates,
    "create_dependency": _tool_create_dependency,
    "import_plan": _tool_import_plan,
    "run_health_check": _tool_health_check,
}


def _handle_tool_call(token, params):
    name = params.get("name")
    handler = HANDLERS.get(name)
    if handler is None:
        raise McpError(f"未知工具 {name}", code=-32601)
    args = params.get("arguments") or {}
    if not isinstance(args, dict):
        raise McpError("arguments 必须是对象")
    try:
        return handler(token, args)
    except McpError:
        raise
    except Exception as error:  # noqa: BLE001 - 工具异常要回给调用方，不能让 MCP 连接挂掉
        return _tool_error(f"{type(error).__name__}: {error}")


def _dispatch(token, payload):
    method = payload.get("method")
    params = payload.get("params") or {}

    if method == "initialize":
        return {
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {
                "name": SERVER_NAME,
                "version": SERVER_VERSION,
                # 客户端读这个字段决定在哪落配置，所以带上工作区 slug
                "workspace": token.workspace.slug,
            },
        }
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": TOOLS}
    if method == "tools/call":
        return _handle_tool_call(token, params)
    raise McpError(f"不支持的方法 {method}", code=-32601)


@csrf_exempt
@require_POST
def mcp_endpoint(request):
    token = _authenticate(request)
    if token is None:
        return JsonResponse(
            {"jsonrpc": "2.0", "id": None, "error": {"code": -32001, "message": "无效或已吊销的 MCP 令牌"}},
            status=401,
        )

    try:
        payload = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        return JsonResponse(
            {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "请求不是合法 JSON"}},
            status=400,
        )

    request_id = payload.get("id")
    # 通知（没有 id）只确认不回复内容
    if request_id is None and payload.get("method", "").startswith("notifications/"):
        return JsonResponse({}, status=202)

    try:
        result = _dispatch(token, payload)
    except McpError as error:
        return JsonResponse(
            {"jsonrpc": "2.0", "id": request_id, "error": {"code": error.code, "message": error.message}},
            status=200,
        )
    except Exception as error:  # noqa: BLE001
        return JsonResponse(
            {"jsonrpc": "2.0", "id": request_id, "error": {"code": -32603, "message": str(error)}},
            status=200,
        )

    McpAccessToken.objects.filter(pk=token.pk).update(last_used_at=timezone.now())
    return JsonResponse({"jsonrpc": "2.0", "id": request_id, "result": result}, status=200)