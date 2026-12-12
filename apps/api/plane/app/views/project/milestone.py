# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db.models import Prefetch
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.release import (
    MilestoneSerializer,
    MilestoneWriteSerializer,
    ReleaseSerializer,
    ReleaseWriteSerializer,
)
from plane.db.models import Issue, Milestone, Project, Release

from ..base import BaseAPIView

# Only the two fields the progress counters need: loading whole issues for a list page is waste.
ISSUE_PROGRESS_QUERYSET = Prefetch(
    "issues",
    queryset=Issue.objects.only("id", "completed_at").filter(archived_at__isnull=True),
    to_attr="_progress_issues",
)


def attach_progress(entity):
    """Copies the prefetched work items into the two counters the read serializer exposes."""
    issues = getattr(entity, "_progress_issues", [])
    entity.total_issues = len(issues)
    entity.completed_issues = len([issue for issue in issues if issue.completed_at is not None])
    return entity


class ProjectMilestonesEndpoint(BaseAPIView):
    """Dated checkpoints inside a project; each work item may point at one milestone."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        milestones = Milestone.objects.filter(workspace__slug=slug, project_id=project_id).prefetch_related(
            ISSUE_PROGRESS_QUERYSET
        )
        data = [MilestoneSerializer(attach_progress(milestone)).data for milestone in milestones]
        return Response(data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = Project.objects.filter(workspace__slug=slug, pk=project_id).first()
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = MilestoneWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        milestone = Milestone.objects.create(project=project, created_by=request.user, **serializer.validated_data)
        return Response(MilestoneSerializer(attach_progress(milestone)).data, status=status.HTTP_201_CREATED)


class ProjectMilestoneDetailEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, milestone_id):
        milestone = Milestone.objects.filter(
            workspace__slug=slug, project_id=project_id, pk=milestone_id
        ).prefetch_related(ISSUE_PROGRESS_QUERYSET).first()
        if not milestone:
            return Response({"error": "Milestone not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = MilestoneWriteSerializer(milestone, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        milestone.refresh_from_db()
        return Response(MilestoneSerializer(attach_progress(milestone)).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, milestone_id):
        milestone = Milestone.objects.filter(workspace__slug=slug, project_id=project_id, pk=milestone_id).first()
        if not milestone:
            return Response({"error": "Milestone not found"}, status=status.HTTP_404_NOT_FOUND)
        # Work items survive their milestone (FK is SET_NULL); only the checkpoint goes.
        milestone.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectReleasesEndpoint(BaseAPIView):
    """Shippable versions of the project; each work item may point at one release."""

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
    def get(self, request, slug, project_id):
        releases = Release.objects.filter(workspace__slug=slug, project_id=project_id).prefetch_related(
            ISSUE_PROGRESS_QUERYSET
        )
        data = [ReleaseSerializer(attach_progress(release)).data for release in releases]
        return Response(data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        project = Project.objects.filter(workspace__slug=slug, pk=project_id).first()
        if not project:
            return Response({"error": "Project not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ReleaseWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        release = Release.objects.create(project=project, created_by=request.user, **serializer.validated_data)
        return Response(ReleaseSerializer(attach_progress(release)).data, status=status.HTTP_201_CREATED)


class ProjectReleaseDetailEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def patch(self, request, slug, project_id, release_id):
        release = Release.objects.filter(
            workspace__slug=slug, project_id=project_id, pk=release_id
        ).prefetch_related(ISSUE_PROGRESS_QUERYSET).first()
        if not release:
            return Response({"error": "Release not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ReleaseWriteSerializer(release, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        # `released_at` is derived, not edited: it follows the status transition.
        if "status" in serializer.validated_data:
            release.released_at = timezone.now() if release.status == Release.STATUS_CHOICES.RELEASED else None
            release.save(update_fields=["released_at"])
        release.refresh_from_db()
        return Response(ReleaseSerializer(attach_progress(release)).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def delete(self, request, slug, project_id, release_id):
        release = Release.objects.filter(workspace__slug=slug, project_id=project_id, pk=release_id).first()
        if not release:
            return Response({"error": "Release not found"}, status=status.HTTP_404_NOT_FOUND)
        release.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
