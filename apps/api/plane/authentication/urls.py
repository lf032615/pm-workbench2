# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from .views import (
    CSRFTokenEndpoint,
    # App
    EmailCheckEndpoint,
    ChangePasswordEndpoint,
    SignInAuthEndpoint,
    SignOutAuthEndpoint,
)

# Single-user local build: only e-mail + password sign-in remains.
# Removed: sign-up, magic link, OAuth (google/github/gitlab/gitea),
# forgot/reset/set password and SSO views.
urlpatterns = [
    # credentials
    path("sign-in/", SignInAuthEndpoint.as_view(), name="sign-in"),
    # signout
    path("sign-out/", SignOutAuthEndpoint.as_view(), name="sign-out"),
    # csrf token
    path("get-csrf-token/", CSRFTokenEndpoint.as_view(), name="get_csrf_token"),
    # Email Check
    path("email-check/", EmailCheckEndpoint.as_view(), name="email-check"),
    # Password
    path("change-password/", ChangePasswordEndpoint.as_view(), name="change-password"),
]
