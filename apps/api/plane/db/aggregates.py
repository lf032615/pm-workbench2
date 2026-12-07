# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
from django.db.models import Aggregate, JSONField


class JSONGroupArray(Aggregate):
    """SQLite-compatible replacement for PostgreSQL ArrayAgg.

    Emits ``json_group_array`` which every modern SQLite ships (3.39+). The
    output is a JSON array, so the output_field is JSONField and callers get a
    plain Python list after serialization — same contract ArrayAgg had, minus
    the ArrayField typing.
    """

    function = "json_group_array"
    output_field = JSONField()
    allow_distinct = True
