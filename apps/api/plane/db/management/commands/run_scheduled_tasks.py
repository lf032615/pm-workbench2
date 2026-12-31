# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Run the periodic maintenance tasks once, in-process.

The single-user build has no Celery worker/beat: everything runs inside the
one `runserver` process. This command walks the beat schedule and calls each
task synchronously. `start.bat` runs it once per start (after migrations), so
daily cleanup and the issue automations still happen — just at launch instead
of at a wall-clock time. Safe to run repeatedly; the tasks are idempotent.
"""

from importlib import import_module

from django.core.management.base import BaseCommand

from plane.celery import app


class Command(BaseCommand):
    help = "Run every scheduled (beat) task once synchronously — replaces Celery beat for the single-user build."

    def add_arguments(self, parser):
        parser.add_argument(
            "--quiet",
            action="store_true",
            default=False,
            help="Only print failures",
        )

    def handle(self, *args, **options):
        quiet = options["quiet"]
        seen = set()
        failures = 0
        for name, entry in app.conf.beat_schedule.items():
            task_name = entry["task"]
            if task_name in seen:
                continue
            seen.add(task_name)
            try:
                # Tasks register lazily; import the module and call the function
                # (a celery task object called directly runs its body inline).
                module_name, _, func_name = task_name.rpartition(".")
                task = getattr(import_module(module_name), func_name)
                task()
                if not quiet:
                    self.stdout.write(self.style.SUCCESS(f"  ok   {task_name}"))
            except Exception as exc:  # noqa: BLE001 - a failing cleanup must not block startup
                failures += 1
                self.stderr.write(self.style.WARNING(f"  FAIL {task_name}: {exc}"))
        if failures:
            self.stdout.write(self.style.WARNING(f"{failures} scheduled task(s) failed; the app still starts."))
        elif not quiet:
            self.stdout.write(self.style.SUCCESS(f"Ran {len(seen)} scheduled task(s)."))
