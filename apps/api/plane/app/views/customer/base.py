# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db.models import Count, F, Q
from django.utils import timezone

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers.customer import CustomerSerializer, CustomerWriteSerializer
from plane.db.models import Customer, Issue, Page, Project, StateGroup, Workspace

# Local imports
from ..base import BaseAPIView, BaseViewSet


class CustomerViewSet(BaseViewSet):
    """Workspace level customers, used as aggregation anchors for projects and pages."""

    model = Customer
    search_fields = ["name"]

    def get_queryset(self):
        return Customer.objects.filter(workspace__slug=self.kwargs.get("slug")).annotate(
            projects_count=Count(
                "projects",
                filter=Q(projects__deleted_at__isnull=True),
                distinct=True,
            ),
            pages_count=Count(
                "pages",
                filter=Q(pages__deleted_at__isnull=True),
                distinct=True,
            ),
        )

    def _customer(self, pk):
        return self.get_queryset().filter(pk=pk).first()

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def list(self, request, slug):
        serializer = CustomerSerializer(self.get_queryset(), many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def create(self, request, slug):
        serializer = CustomerWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        workspace = Workspace.objects.get(slug=slug)
        customer = Customer.objects.create(
            workspace=workspace,
            created_by=request.user,
            **serializer.validated_data,
        )
        return Response(CustomerSerializer(customer).data, status=status.HTTP_201_CREATED)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def retrieve(self, request, slug, pk=None):
        customer = self._customer(pk)
        if not customer:
            return Response({"error": "Customer not found"}, status=status.HTTP_404_NOT_FOUND)
        return Response(CustomerSerializer(customer).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def partial_update(self, request, slug, pk=None):
        customer = self._customer(pk)
        if not customer:
            return Response({"error": "Customer not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = CustomerWriteSerializer(customer, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(CustomerSerializer(self._customer(pk)).data, status=status.HTTP_200_OK)

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def destroy(self, request, slug, pk=None):
        customer = self._customer(pk)
        if not customer:
            return Response({"error": "Customer not found"}, status=status.HTTP_404_NOT_FOUND)

        # Clear the links synchronously instead of relying on the celery soft-delete task:
        # the single-user install may run without a worker, and a dangling customer_id
        # would keep the project/page pointing at a row nobody can see.
        Project.objects.filter(customer=customer, deleted_at__isnull=True).update(customer=None)
        Page.objects.filter(customer=customer, deleted_at__isnull=True).update(customer=None)
        customer.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CustomerOverviewEndpoint(BaseAPIView):
    """Aggregate view for one customer.

    Deliberately assembled from a handful of scoped queries instead of one cross-join
    SQL: a customer owns a small amount of content, and keeping the pieces separate keeps
    the page counts honest (see appendix A.2 of the plan document).
    """

    def _pages_for_customer(self, customer, projects):
        """Pages linked explicitly, plus the ones inherited from a single owning project.

        ``Page.projects`` is a many-to-many, so inheritance only applies when a page
        belongs to exactly one project; anything else must be assigned explicitly.
        """

        explicit = list(Page.objects.filter(customer=customer).select_related("workspace"))
        inherited = []
        explicit_ids = {page.id for page in explicit}
        for project in projects:
            for page in Page.objects.filter(projects=project, customer__isnull=True).prefetch_related("projects"):
                if page.id in explicit_ids:
                    continue
                if len(page.projects.all()) != 1:
                    continue
                inherited.append(page)

        rows = []
        for page in explicit + inherited:
            project_rows = list(page.projects.all())
            project = project_rows[0] if len(project_rows) == 1 else None
            rows.append(
                {
                    "id": str(page.id),
                    "name": page.name,
                    # ``page_kind`` is the explicit classification: pages created inside a
                    # project are "project", standalone workspace pages are "wiki".
                    "type": page.page_kind,
                    "project_id": str(project.id) if project else None,
                    "project_name": project.name if project else None,
                    "updated_at": page.updated_at,
                    "archived_at": page.archived_at,
                }
            )
        rows.sort(key=lambda row: row["updated_at"], reverse=True)
        return rows

    @allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], level="WORKSPACE")
    def get(self, request, slug, pk=None):
        customer = (
            Customer.objects.filter(workspace__slug=slug, pk=pk)
            .annotate(
                projects_count=Count("projects", filter=Q(projects__deleted_at__isnull=True), distinct=True),
                pages_count=Count("pages", filter=Q(pages__deleted_at__isnull=True), distinct=True),
            )
            .first()
        )
        if not customer:
            return Response({"error": "Customer not found"}, status=status.HTTP_404_NOT_FOUND)

        projects = list(
            Project.objects.filter(workspace__slug=slug, customer=customer).order_by("-updated_at")
        )
        project_ids = [project.id for project in projects]

        issues = Issue.objects.filter(project_id__in=project_ids)
        today = timezone.now().date()
        rollup = {
            "total": issues.count(),
            "completed": issues.filter(state__group=StateGroup.COMPLETED.value).count(),
            "open": issues.exclude(state__group__in=[StateGroup.COMPLETED.value, StateGroup.CANCELLED.value]).count(),
            "overdue": issues.filter(target_date__lt=today)
            .exclude(state__group__in=[StateGroup.COMPLETED.value, StateGroup.CANCELLED.value])
            .count(),
        }

        project_rows = []
        for project in projects:
            project_issues = Issue.objects.filter(project=project)
            project_rows.append(
                {
                    "id": str(project.id),
                    "name": project.name,
                    "identifier": project.identifier,
                    "logo_props": project.logo_props,
                    "total_work_items": project_issues.count(),
                    "completed_work_items": project_issues.filter(
                        state__group=StateGroup.COMPLETED.value
                    ).count(),
                    "updated_at": project.updated_at,
                    "archived_at": project.archived_at,
                }
            )

        pages = self._pages_for_customer(customer, projects)

        # Read-only work item rollup across the customer's projects, newest deadline first
        work_items = (
            Issue.objects.filter(project_id__in=project_ids)
            .select_related("project", "state")
            .order_by(F("target_date").asc(nulls_last=True), "-created_at")[:100]
        )
        work_item_rows = []
        for issue in work_items:
            state = issue.state
            work_item_rows.append(
                {
                    "id": str(issue.id),
                    "name": issue.name,
                    "sequence_id": issue.sequence_id,
                    "project_id": str(issue.project_id),
                    "project_identifier": issue.project.identifier,
                    "project_name": issue.project.name,
                    "priority": issue.priority,
                    "target_date": issue.target_date,
                    "state": (
                        {
                            "group": state.group,
                            "name": state.name,
                            "color": state.color,
                        }
                        if state
                        else None
                    ),
                    "is_closed": bool(
                        state and state.group in [StateGroup.COMPLETED.value, StateGroup.CANCELLED.value]
                    ),
                }
            )

        return Response(
            {
                "customer": CustomerSerializer(customer).data,
                "projects": project_rows,
                "pages": pages,
                "work_items": work_item_rows,
                "rollup": rollup,
            },
            status=status.HTTP_200_OK,
        )
