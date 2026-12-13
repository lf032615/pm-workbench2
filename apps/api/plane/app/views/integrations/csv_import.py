# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""
Local CSV/JSON issue import (plan P2.5.3).

Flow: parse → validate fully (no partial writes) → preview → user confirm →
transactional import. Supported fields: title, state, priority, assignee,
labels, due_date, description.

Limits (per file): 5 MB, 5,000 rows, 64 columns. CSV formula injection is
neutralised on write. Only the current user is a legal assignee; unknown
states/priorities/dates are reported per-row.
"""

import csv
import io
import json
from datetime import datetime

from django.db import transaction

from plane.db.models import Issue, IssueAssignee, IssueLabel, Label, Project, State

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_ROWS = 5000
MAX_COLS = 64

# canonical column -> accepted aliases
FIELD_ALIASES = {
    "title": ["title", "name", "summary"],
    "state": ["state", "status"],
    "priority": ["priority"],
    "assignee": ["assignee", "assignee_email", "owner", "owner_email"],
    "labels": ["labels", "label"],
    "due_date": ["due_date", "due date", "duedate", "due", "deadline"],
    "description": ["description", "desc", "details", "body"],
}

VALID_PRIORITIES = {"urgent", "high", "medium", "low", "none"}
CSV_NEUTRALISER = {"+", "-", "=", "@", "\t", "\r"}


class RowError(Exception):
    def __init__(self, row: int, message: str):
        self.row = row
        self.message = message
        super().__init__(f"row {row}: {message}")


def _neutralise(value: str) -> str:
    """Defang CSV formula injection by prefixing an apostrophe."""
    if value.startswith(tuple(CSV_NEUTRALISER)):
        return "'" + value
    return value


def _split_labels(raw) -> list:
    if raw is None:
        return []
    if isinstance(raw, (list, tuple)):
        return [str(x).strip() for x in raw if str(x).strip()]
    return [p.strip() for p in str(raw).replace(";", ",").split(",") if p.strip()]


def parse_file(filename: str, content: bytes) -> tuple[dict, list[dict]]:
    """Return (field_map, raw_rows). Raises ValueError on bad input."""
    if len(content) > MAX_FILE_BYTES:
        raise ValueError(f"File too large: {len(content)} bytes (max {MAX_FILE_BYTES})")

    name = (filename or "").lower()
    if name.endswith(".json") or content.lstrip()[:1] in (b"{", b"["):
        try:
            data = json.loads(content.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as e:
            raise ValueError(f"Invalid JSON: {e}") from e
        if isinstance(data, dict) and isinstance(data.get("issues"), list):
            data = data["issues"]
        if not isinstance(data, list):
            raise ValueError("JSON must be an array of issue objects (or {'issues': [...]})")
        raw_rows = data
    else:
        text = content.decode("utf-8-sig", errors="strict")
        reader = csv.reader(io.StringIO(text))
        rows = list(reader)
        if not rows:
            raise ValueError("Empty CSV file")
        header = [h.strip().lower() for h in rows[0]]
        if len(header) > MAX_COLS:
            raise ValueError(f"Too many columns: {len(header)} (max {MAX_COLS})")
        raw_rows = [dict(zip(header, r)) for r in rows[1:]]

    if len(raw_rows) > MAX_ROWS:
        raise ValueError(f"Too many rows: {len(raw_rows)} (max {MAX_ROWS})")

    # build canonical field map from the first row's keys
    first = raw_rows[0] if raw_rows else {}
    keys = {str(k).strip().lower() for k in first.keys()} if isinstance(first, dict) else set()
    if not keys:
        raise ValueError("No columns detected")
    field_map: dict[str, str] = {}
    for canonical, aliases in FIELD_ALIASES.items():
        for a in aliases:
            if a in keys:
                field_map[canonical] = a
                break
    if "title" not in field_map:
        raise ValueError("A 'title' column is required")

    return field_map, raw_rows


def _get(row, field_map, canonical, raw_index: int = 0):
    col = field_map.get(canonical)
    if col is None:
        # canonical fields pass through (validated payloads are already canonical)
        if isinstance(row, dict) and canonical in row:
            return row[canonical]
        return None
    if isinstance(row, dict):
        v = row.get(col)
        return v if v is not None else row.get(canonical)
    return None


def project_state_names(project) -> set:
    """项目里真实存在的状态名（小写），用于校验导入行。"""

    return {state.name.strip().lower() for state in State.objects.filter(project=project)}


def validate_rows(field_map: dict, raw_rows: list, current_user, known_states=None) -> tuple[list[dict], list[dict]]:
    """Validate every row; return (valid_issues, errors[{row, errors}]).

    ``known_states`` 是项目里真实存在的状态名（小写）；给了就把未知状态当行错误，
    不再静默落进第一个状态（之前 `In Progres` 会被悄悄写成 Backlog）。
    """
    errors = []
    valid = []
    for i, row in enumerate(raw_rows, start=1):
        row_errors = []

        title = (_get(row, field_map, "title") or "").strip() if isinstance(_get(row, field_map, "title"), str) else _get(row, field_map, "title")
        if not title:
            row_errors.append("title is required")

        priority = _get(row, field_map, "priority")
        if priority is not None:
            priority = str(priority).strip().lower()
            if priority and priority not in VALID_PRIORITIES:
                row_errors.append(f"priority must be one of {sorted(VALID_PRIORITIES)}")

        assignee = _get(row, field_map, "assignee")
        if assignee:
            assignee = str(assignee).strip().lower()
            if assignee != current_user.email.lower():
                row_errors.append(f"assignee must be {current_user.email} (only the local user is importable)")

        raw_state = _get(row, field_map, "state")
        raw_state = str(raw_state).strip() if raw_state not in (None, "") else None
        if raw_state and known_states is not None and raw_state.lower() not in known_states:
            row_errors.append(f"state '{raw_state}' does not exist in this project")

        due_date = _get(row, field_map, "due_date")
        parsed_date = None
        if due_date:
            for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d", "%m/%d/%Y"):
                try:
                    parsed_date = datetime.strptime(str(due_date).strip(), fmt).date()
                    break
                except ValueError:
                    continue
            if parsed_date is None:
                row_errors.append("due_date must be a valid date (YYYY-MM-DD preferred)")

        if row_errors:
            errors.append({"row": i, "errors": row_errors})
            continue

        valid.append(
            {
                "title": _neutralise(str(title))[:255],
                "state": (str(_get(row, field_map, "state") or "").strip() or None),
                "priority": priority or "none",
                "assignee": assignee,
                "labels": _split_labels(_get(row, field_map, "labels")),
                "due_date": str(parsed_date) if parsed_date else None,
                "description": _neutralise(str(_get(row, field_map, "description") or "")) or "",
            }
        )
    return valid, errors


def import_issues(project: Project, user, validated: list[dict]) -> int:
    """Create issues in one transaction; returns count created.

    Labels named in the payload are created on demand; states map by name to
    the project's states and default to the first state.
    """
    states = {s.name.strip().lower(): s for s in State.objects.filter(project=project)}
    default_state = next(iter(states.values()), None) if states else None

    created = 0
    with transaction.atomic():
        for item in validated:
            state = states.get((item["state"] or "").lower()) if item["state"] else None
            # Issue model contract: `name` (not title), `assignees` is a M2M
            # through IssueAssignee, description lives in description_html* fields.
            description_html = (
                f"<p>{item['description']}</p>" if item["description"] else "<p></p>"
            )
            issue = Issue.objects.create(
                project=project,
                state=state or default_state,
                name=item["title"],
                description_html=description_html,
                priority=item["priority"],
                created_by=user,
                target_date=item["due_date"],
            )
            if item["assignee"]:
                IssueAssignee.objects.get_or_create(
                    issue=issue,
                    assignee=user,
                    project_id=project.id,
                    workspace_id=project.workspace_id,
                    defaults={"created_by": user, "updated_by": user},
                )
            for label_name in item["labels"]:
                label, _ = Label.objects.get_or_create(
                    project=project,
                    name=label_name,
                    defaults={
                        "created_by": user,
                        "workspace_id": project.workspace_id,
                    },
                )
                IssueLabel.objects.get_or_create(
                    issue=issue,
                    label=label,
                    project_id=project.id,
                    workspace_id=project.workspace_id,
                    defaults={"created_by": user, "updated_by": user},
                )
            created += 1
    return created
