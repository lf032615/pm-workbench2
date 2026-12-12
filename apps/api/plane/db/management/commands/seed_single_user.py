# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import logging
import secrets

# Django imports
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

# Module imports
from plane.db.models import (
    Workspace,
    WorkspaceMember,
    Project,
    ProjectMember,
    State,
    Profile,
)
from plane.db.models.state import DEFAULT_STATES
from plane.license.models import Instance
from plane.utils.project_calendar import ensure_default_calendar

User = get_user_model()
logger = logging.getLogger("plane.console")


class Command(BaseCommand):
    help = "Idempotent seed for the single-user local Plane instance: one login user, one instance record, one workspace and one default project."

    def add_arguments(self, parser):
        parser.add_argument("--email", type=str, required=True, help="Login email of the single user")
        parser.add_argument("--password", type=str, required=True, help="Login password of the single user")
        parser.add_argument("--name", type=str, default="Local User", help="Display name of the single user")
        parser.add_argument("--username", type=str, default="local-user", help="Username of the single user")
        parser.add_argument("--workspace", type=str, default="personal", help="Slug of the default workspace")
        parser.add_argument("--project", type=str, default="Personal", help="Name of the default project")
        parser.add_argument(
            "--reset-password",
            action="store_true",
            default=False,
            help="Force update the password even if the user already exists",
        )

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        password = options["password"]
        name = options["name"]
        username = options["username"]
        workspace_slug = options["workspace"].strip().lower()
        project_name = options["project"].strip()

        # --- single-account invariant: no second human login account allowed ---
        human_accounts = User.objects.filter(is_active=True, is_password_autoset=False).exclude(
            is_bot=True
        )
        existing = User.objects.filter(email=email).first()

        for user in human_accounts:
            if existing is None or user.id != existing.id:
                raise CommandError(
                    "Single-user invariant violated: another login account "
                    f"'{user.email}' already exists. Only one human login account is allowed."
                )

        # --- user ---
        if existing:
            user = existing
            if not user.is_email_verified or user.username != username or user.display_name != name:
                user.is_email_verified = True
                user.username = username
                user.display_name = name
                user.save(update_fields=["is_email_verified", "username", "display_name"])
            if options["reset_password"]:
                user.set_password(password)
                user.save(update_fields=["password"])
                self.stdout.write(self.style.WARNING("Password was reset by --reset-password."))
        else:
            user = User.objects.create(
                email=email,
                username=username,
                display_name=name,
                is_email_verified=True,
                is_password_autoset=False,
                is_active=True,
            )
            user.set_password(password)
            user.save(update_fields=["password"])

        # --- profile onboarded ---
        profile, _ = Profile.objects.get_or_create(user=user)
        profile.is_onboarded = True
        profile.is_tour_completed = True
        profile.onboarding_step = {
            "workspace_create": True,
            "workspace_invite": True,
            "workspace_join": True,
            "profile_complete": True,
        }
        profile.save()

        # --- instance ---
        instance = Instance.objects.first()
        if instance is None:
            instance = Instance.objects.create(
                instance_name="Plane Local",
                instance_id=secrets.token_hex(12),
                current_version="v1.5.1",
                latest_version="v1.5.1",
                last_checked_at=timezone.now(),
                is_test=True,
            )
            self.stdout.write(self.style.SUCCESS("Created instance record"))
        instance.is_setup_done = True
        instance.is_signup_screen_visited = True
        instance.is_telemetry_enabled = False
        instance.is_support_required = False
        instance.save()

        # --- workspace + membership ---
        workspace = Workspace.objects.filter(slug=workspace_slug).first()
        if workspace is None:
            workspace = Workspace.objects.create(
                name=project_name if project_name else "Personal",
                slug=workspace_slug,
                owner=user,
                created_by=user,
            )
            self.stdout.write(self.style.SUCCESS(f"Created workspace '{workspace.slug}'"))
        WorkspaceMember.objects.get_or_create(
            workspace=workspace,
            member=user,
            defaults={"role": 20, "is_active": True},
        )

        # --- default project ---
        project = Project.objects.filter(workspace=workspace, name=project_name).first()
        if project is None:
            project = Project.objects.create(
                name=project_name,
                identifier="PER",
                workspace=workspace,
                created_by=user,
                cycle_view=True,
                module_view=True,
                issue_views_view=True,
                page_view=True,
                intake_view=False,
            )
            self.stdout.write(self.style.SUCCESS(f"Created project '{project.name}'"))
            ensure_default_calendar(project, created_by=user)
            ProjectMember.objects.get_or_create(
                project=project,
                member=user,
                defaults={"role": 20, "is_active": True},
            )
            State.objects.bulk_create(
                [
                    State(
                        name=state["name"],
                        color=state["color"],
                        project=project,
                        sequence=state["sequence"],
                        workspace=workspace,
                        group=state["group"],
                        default=state.get("default", False),
                        created_by=user,
                    )
                    for state in DEFAULT_STATES
                ]
            )

        self.stdout.write(self.style.SUCCESS("Single-user seed complete."))
        self.stdout.write(f"  user      : {user.email}")
        self.stdout.write(f"  workspace : {workspace.slug}")
        self.stdout.write(f"  project   : {project.name}")
