# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Single-user auto-login.

A one-person install has exactly one human login account, so asking that
person to type a password into their own machine adds nothing. When a request
arrives without a session and that single account exists, this middleware
signs the request in as that account; the session cookie set on the response
then carries every later request, so the middleware is a no-op after the first
hit. Only wired in `plane.settings.single_user`.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth import login
from django.utils.deprecation import MiddlewareMixin

User = get_user_model()


def _single_human_user():
    """The one active, non-bot, password-owning account, or None when ambiguous/absent."""
    users = list(
        User.objects.filter(is_active=True, is_password_autoset=False, is_bot=False).values_list("pk", flat=True)[:2]
    )
    return User.objects.get(pk=users[0]) if len(users) == 1 else None


class SingleUserAutoLoginMiddleware(MiddlewareMixin):
    def process_request(self, request):
        if request.user.is_authenticated:
            return None
        # The instance admin console keeps its own auth; never auto-sign-in there.
        if "instances" in request.path or "/api/instances" in request.path:
            return None
        user = _single_human_user()
        if user is None:
            return None
        login(request, user)
        return None
