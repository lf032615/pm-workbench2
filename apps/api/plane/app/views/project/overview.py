# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from datetime import timedelta

from django.db.models import Max, Min
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import ProjectLinkSerializer, ProjectUpdateSerializer
from plane.db.models import (
    Cycle,
    Issue,
    IssueActivity,
    IssueView,
    Module,
    Page,
    Project,
    ProjectCalendar,
    ProjectLink,
    ProjectMember,
    ProjectUpdate,
    ProjectUpdateHealth,
    StateGroup,
)

from ..base import BaseAPIView

# Work items that still need to be finished, i.e. not completed or cancelled.
OPEN_GROUPS = [StateGroup.COMPLETED.value, StateGroup.CANCELLED.value]
# "Needs attention" rows are only a teaser: the full list lives in the work item views.
ATTENTION_LIMIT = 5
ACTIVITY_LIMIT = 20
STALE_DAYS = 14


def _issue_row(issue, project_identifier):
    """Minimal row the overview lists need; mirrors what the work item list shows."""
    return {
        "id": str(issue.id),
        "name": issue.name,
        "identifier": f"{project_identifier}-{issue.sequence_id}",
        "priority": issue.priority,
        "state_group": issue.state.group if issue.state_id else None,
        "target_date": issue.target_date,
        "updated_at": issue.updated_at,
    }


class ProjectOverviewEndpoint(BaseAPIView):
    """Aggregated read model behind the project overview page.

    One request carries everything the page renders: project meta, the counters,
    the "needs attention" teasers and the recent activity, so the page has a single
    loading state instead of a waterfall of small calls.
    """

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        project = (
            Project.objects.filter(workspace__slug=slug, pk=project_id)
            .select_related("project_lead", "created_by", "customer")
            .first()
        )
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        now = timezone.now()
        local_now = timezone.localtime(now)
        today = local_now.date()
        # Monday of the current week, as an aware datetime so the datetime columns
        # are compared without a naive-datetime warning.
        week_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=today.weekday())
        stale_before = now - timedelta(days=STALE_DAYS)

        issues = Issue.issue_objects.filter(project=project)
        open_issues = issues.exclude(state__group__in=OPEN_GROUPS)

        # ---- counters -----------------------------------------------------
        counts = {
            "work_items": issues.count(),
            "cycles": Cycle.objects.filter(project=project, deleted_at__isnull=True).count(),
            "modules": Module.objects.filter(project=project, deleted_at__isnull=True).count(),
            "views": IssueView.objects.filter(project=project, deleted_at__isnull=True).count(),
            "pages": Page.objects.filter(
                project_pages__project_id=project.id, project_pages__deleted_at__isnull=True, deleted_at__isnull=True
            )
            .distinct()
            .count(),
            "calendars": ProjectCalendar.objects.filter(project=project, deleted_at__isnull=True).count(),
            "members": ProjectMember.objects.filter(project=project, is_active=True).count(),
        }

        week = {
            "completed": issues.filter(completed_at__gte=week_start).count(),
            "created": issues.filter(created_at__gte=week_start).count(),
            "open": open_issues.count(),
            "overdue": open_issues.filter(target_date__lt=today).count(),
        }
        # The cycle the project is running right now, if its dates cover today.
        # `__date` keeps the comparison in the workspace's local day and avoids
        # handing a naive datetime to a tz-aware field.
        active_cycle = (
            Cycle.objects.filter(
                project=project, deleted_at__isnull=True, start_date__date__lte=today, end_date__date__gte=today
            )
            .order_by("-start_date")
            .first()
        )

        # ---- needs attention ----------------------------------------------
        blocked_issues = Issue.objects.filter(
            project=project, deleted_at__isnull=True, blocker_issues__isnull=False
        ).exclude(state__group__in=OPEN_GROUPS)
        overdue_issues = open_issues.filter(target_date__lt=today)
        unassigned_high = open_issues.filter(
            priority__in=["urgent", "high"], assignees__isnull=True
        )
        stale_issues = open_issues.filter(updated_at__lt=stale_before)

        # A work item can sit in several buckets; report it under the first one that
        # matches so the teaser never repeats the same row twice.
        seen = set()
        attention = []
        for key, queryset in (
            ("blocked", blocked_issues),
            ("overdue", overdue_issues),
            ("unassigned_high", unassigned_high),
            ("stale", stale_issues),
        ):
            rows = []
            for issue in queryset.select_related("state").distinct().order_by("-updated_at"):
                if issue.id in seen:
                    continue
                seen.add(issue.id)
                rows.append(_issue_row(issue, project.identifier))
                if len(rows) >= ATTENTION_LIMIT:
                    break
            attention.append({"key": key, "count": queryset.distinct().count(), "items": rows})

        # ---- recent activity ---------------------------------------------
        activities = (
            IssueActivity.objects.filter(project=project, issue__isnull=False)
            .select_related("actor", "issue")
            .order_by("-created_at")[:ACTIVITY_LIMIT]
        )
        activity_rows = [
            {
                "id": str(activity.id),
                "issue_id": str(activity.issue_id),
                "issue_name": activity.issue.name if activity.issue else None,
                "identifier": (
                    f"{project.identifier}-{activity.issue.sequence_id}" if activity.issue else None
                ),
                "actor_id": str(activity.actor_id) if activity.actor_id else None,
                "actor_name": activity.actor.display_name if activity.actor else None,
                "actor_avatar": activity.actor.avatar_url if activity.actor else None,
                "verb": activity.verb,
                "field": activity.field,
                "old_value": activity.old_value,
                "new_value": activity.new_value,
                "created_at": activity.created_at,
            }
            for activity in activities
        ]

        lead = project.project_lead
        # The project itself carries no schedule of its own, so the span is read off
        # its work items: the earliest start and the latest deadline.
        span = issues.aggregate(start_date=Min("start_date"), target_date=Max("target_date"))
        members = [
            {
                "id": str(member.member_id),
                "display_name": member.member.display_name,
                "avatar_url": member.member.avatar_url,
            }
            for member in ProjectMember.objects.filter(project=project, is_active=True).select_related("member")[:30]
        ]

        # ---- project updates, health and links ---------------------------
        # Health is derived from the newest update so the badge and the list can
        # never disagree; a project that never posted one reads `no_update`.
        updates = list(
            ProjectUpdate.objects.filter(project=project).select_related("created_by").order_by("-created_at")[:3]
        )
        update_count = ProjectUpdate.objects.filter(project=project).count()
        health = updates[0].health if updates else ProjectUpdateHealth.NO_UPDATE.value
        health_updated_at = updates[0].created_at if updates else None
        links = ProjectLink.objects.filter(project=project).order_by("sort_order", "-created_at")

        return Response(
            {
                "project": {
                    "id": str(project.id),
                    "name": project.name,
                    "identifier": project.identifier,
                    "status": project.status,
                    "description": project.description_text or "",
                    "logo_props": project.logo_props,
                    "cover_image_url": project.cover_image_url,
                    "timezone": project.timezone,
                    "start_date": span["start_date"],
                    "target_date": span["target_date"],
                    "archived_at": project.archived_at,
                    "created_at": project.created_at,
                    "updated_at": project.updated_at,
                    "created_by_name": project.created_by.display_name if project.created_by else None,
                    "lead": (
                        {
                            "id": str(lead.id),
                            "display_name": lead.display_name,
                            "avatar_url": lead.avatar_url,
                        }
                        if lead
                        else None
                    ),
                },
                "counts": counts,
                "week": week,
                "active_cycle": (
                    {"id": str(active_cycle.id), "name": active_cycle.name} if active_cycle else None
                ),
                "attention": attention,
                "activity": activity_rows,
                "members": members,
                "updates": {
                    "health": health,
                    "health_updated_at": health_updated_at,
                    "total": update_count,
                    "items": ProjectUpdateSerializer(updates, many=True).data,
                },
                "links": ProjectLinkSerializer(links, many=True).data,
            },
            status=status.HTTP_200_OK,
        )
