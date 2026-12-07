# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import os

from django.core.asgi import get_asgi_application

# Single-user local build: no Channels consumers exist anymore, so this is a
# plain Django ASGI application (channels.ProtocolTypeRouter removed).

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "plane.settings.single_user")

application = get_asgi_application()
