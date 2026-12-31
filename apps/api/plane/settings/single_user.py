# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Single-user local settings backed by SQLite (plan P5).

Everything inherits from the local (dev) settings — file cache, DB sessions,
console email — only the database engine switches to SQLite, plus the
connection pragmas WAL / foreign_keys / busy_timeout required for a
pleasant single-user experience.

A portable distribution carries no `.env` file: the defaults below make this
module run with an empty environment, and every one of them can still be
overridden from the process environment.
"""

import os
import secrets

# Same value as the common settings (apps/api/plane); needed before the
# star import because the data root and the secret key derive from it.
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---- Data root --------------------------------------------------------------
# Everything a user produces (plane.sqlite3, uploads, broker, cache, secret
# key) lives here, so "back up" means "copy this one folder". Keep it off
# FUSE/network mounts: SQLite needs working POSIX locks (see P4 notes).
# `.env` files frequently carry an empty `DATA_ROOT=` placeholder; treat an
# empty string as "unset" instead of crashing on makedirs("").
DATA_ROOT = os.environ.get("DATA_ROOT") or os.path.join(os.path.dirname(BASE_DIR), "data")
os.makedirs(DATA_ROOT, exist_ok=True)

# ---- Defaults for a portable install (no .env required) ----------------------
# Only fill what is missing: an explicit env var always wins.
_default_origin = f"http://localhost:{os.environ.get('PORT', '8000')}"
os.environ.setdefault("WEB_URL", _default_origin)
os.environ.setdefault("APP_BASE_URL", _default_origin)
os.environ.setdefault("CORS_ALLOWED_ORIGINS", _default_origin)
os.environ.setdefault("CSRF_TRUSTED_ORIGINS", _default_origin)
os.environ.setdefault("ENABLE_SIGNUP", "0")
os.environ.setdefault("ENABLE_EMAIL_PASSWORD", "1")
os.environ.setdefault("ENABLE_MAGIC_LINK_LOGIN", "0")
os.environ.setdefault("EMAIL_BACKEND", "django.core.mail.backends.dummy.EmailBackend")

# A stable SECRET_KEY keeps sessions and signed links valid across restarts.
# Persist one under DATA_ROOT the first time, instead of the random key the
# common settings would otherwise mint per process.
if not os.environ.get("SECRET_KEY"):
    _key_file = os.path.join(DATA_ROOT, "secret.key")
    try:
        with open(_key_file, "r", encoding="utf-8") as fh:
            _secret = fh.read().strip()
    except OSError:
        _secret = ""
    if not _secret:
        _secret = secrets.token_urlsafe(48)
        with open(_key_file, "w", encoding="utf-8") as fh:
            fh.write(_secret)
    os.environ["SECRET_KEY"] = _secret

from .local import *  # noqa

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": os.path.join(DATA_ROOT, "plane.sqlite3"),
        "OPTIONS": {
            "timeout": 20,
        },
    }
}

# No read replicas on SQLite.
DATABASE_ROUTERS = []
MIDDLEWARE = [m for m in MIDDLEWARE if "ReadReplicaRoutingMiddleware" not in m]  # noqa: F405

# ---- Auto-login ---------------------------------------------------------------
# One person, one account, their own machine: the sign-in page is a step the
# user cannot skip today. When on, the first request without a session is
# signed in as the single human account and gets its session cookie, so the
# web app never sees an anonymous /users/me and never redirects to sign-in.
# Set SINGLE_USER_AUTO_LOGIN=0 to keep the password prompt.
AUTO_LOGIN = os.environ.get("SINGLE_USER_AUTO_LOGIN", "1") == "1"
if AUTO_LOGIN:
    MIDDLEWARE.append("plane.authentication.middleware.auto_login.SingleUserAutoLoginMiddleware")

# LocalStorage writes uploads under MEDIA_ROOT; a single-user install must keep
# every runtime artifact inside DATA_ROOT (plane.sqlite3, celery broker, beat
# schedule, cache, uploads), so MEDIA_ROOT moves with DATA_ROOT.
MEDIA_ROOT = os.path.join(DATA_ROOT, "uploads")
os.makedirs(MEDIA_ROOT, exist_ok=True)

# Single-port mode: Django serves the prebuilt web bundle (react-router build
# with ssr: false) from the same origin as the API, so the browser only talks
# to :8000 and there is no Vite dev server / CORS / proxy in the loop.
# apps/web/build/client is produced by `pnpm --filter web build`; the portable
# distribution points WEB_BUILD_DIR at its own copy of that folder.
WEB_BUILD_DIR = os.environ.get(
    "WEB_BUILD_DIR",
    # BASE_DIR is apps/api/plane here, so go up to apps/api then into apps/web.
    os.path.abspath(os.path.join(BASE_DIR, "..", "..", "web", "build", "client")),
)


# Background jobs run inline in the web process. This build is one local user
# and `start.bat` only runs `manage.py runserver`: nothing consumes the celery
# queue (celery-broker.sqlite), so every `.delay()` call — recent visits, issue
# activities, webhooks — silently never executes. Eager mode runs them
# synchronously inside the request instead. Set CELERY_TASK_ALWAYS_EAGER=0 to
# opt back into a real worker (start-full.bat).
CELERY_TASK_ALWAYS_EAGER = os.environ.get("CELERY_TASK_ALWAYS_EAGER", "1") == "1"
CELERY_TASK_EAGER_PROPAGATES = False

# Notifications (in-app inbox + email) target collaborators. A single user is
# always the actor of their own changes, and the notification fan-out excludes
# the actor, so it can only ever produce noise. Off by default.
NOTIFICATIONS_ENABLED = os.environ.get("NOTIFICATIONS_ENABLED", "0") == "1"


def _setup_sqlite_pragmas(sender, connection, **kwargs):
    """Connection-created signal handler: tune pragmas per new connection.

    - WAL: readers don't block the writer (matters for runserver + worker).
    - foreign_keys: keep PostgreSQL referential semantics on SQLite.
    - busy_timeout: wait instead of erroring when the file is briefly locked.
    """
    if connection.vendor != "sqlite":
        return
    cursor = connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA busy_timeout=20000")
    cursor.close()


from django.db.backends.signals import connection_created  # noqa: E402

connection_created.connect(_setup_sqlite_pragmas)
