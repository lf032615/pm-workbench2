# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Single-user build: exports live in local storage; this task deletes the
# stored files for exports older than 8 days and clears their download URLs.

# Python imports
from datetime import timedelta

# Django imports
from django.utils import timezone
from django.db.models import Q

# Third party imports
from celery import shared_task

# Module imports
from plane.db.models import ExporterHistory
from plane.settings.storage import get_storage


@shared_task
def delete_old_s3_link():
    # Get a list of keys and IDs to process
    expired_exporter_history = ExporterHistory.objects.filter(
        Q(url__isnull=False) & Q(created_at__lte=timezone.now() - timedelta(days=8))
    ).values_list("key", "id")
    storage = get_storage()

    for file_name, exporter_id in expired_exporter_history:
        # Delete the stored file from local storage
        if file_name:
            storage.delete_files(object_names=[file_name])

        ExporterHistory.objects.filter(id=exporter_id).update(url=None)
