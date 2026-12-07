# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python imports
import hashlib
import hmac
import os
import shutil
import time
import uuid
from datetime import datetime, timezone as dt_timezone
from urllib.parse import quote, urlencode

# Django imports
from django.conf import settings
from django.core.files.storage import FileSystemStorage

# Module imports
from plane.utils.exception_logger import log_exception


# Derive a stable HMAC key from the Django SECRET_KEY. Signed upload/download
# tokens are only valid within this instance, and rotating SECRET_KEY
# invalidates every outstanding token, exactly like an S3 credential rotation.
def _signing_key():
    secret = str(settings.SECRET_KEY)
    return hashlib.sha256(("local-storage:" + secret).encode()).digest()


def _hmac_signature(message: str) -> str:
    return hmac.new(_signing_key(), message.encode(), hashlib.sha256).hexdigest()


def _now() -> int:
    return int(time.time())


class LocalStorage(FileSystemStorage):
    """Local filesystem storage replacing S3 for the single-user build.

    It keeps the same public surface the old S3 storage exposed (presigned POST for
    uploads, presigned GET URLs for downloads, metadata/copy/delete), but the
    "presigning" is HMAC-signed tokens validated by the dedicated local
    upload/download endpoints. MEDIA_ROOT is never exposed as an anonymous
    static directory; every byte is served through authenticated or
    token-verified views.
    """

    def __init__(self, request=None):
        # FileSystemStorage wants the location at construction time. The
        # settings MEDIA_ROOT is authoritative.
        super().__init__(location=str(settings.MEDIA_ROOT), base_url=settings.MEDIA_URL)
        # Kept for API-compatibility with the old storage call sites.
        self.request = request
        self.signed_url_expiration = int(os.environ.get("SIGNED_URL_EXPIRATION", "3600"))

    # ------------------------------------------------------------------
    # Path safety
    # ------------------------------------------------------------------

    def _safe_path(self, name) -> str:
        """Resolve a storage key to an absolute filesystem path inside
        MEDIA_ROOT. Rejects anything that escapes it: ``..`` segments,
        absolute-looking keys, Windows drives, NUL bytes, or symlink escapes.
        """
        name = str(name or "")
        if not name or "\x00" in name:
            raise ValueError("Invalid storage key")
        if name.startswith("/") or name.startswith("\\") or ":" in name.split("/")[0]:
            raise ValueError("Invalid storage key")
        parts = []
        for segment in name.split("/"):
            if segment in ("", "."):
                continue
            # Reject any segment containing ".." outright: neither a bare
            # traversal segment nor a name smuggling dots ("x..", "..y").
            if ".." in segment:
                raise ValueError("Invalid storage key")
            parts.append(segment)
        if not parts:
            raise ValueError("Invalid storage key")
        # Containment on the canonical filesystem location, resolving symlinks
        # on both sides, so a symlink planted inside MEDIA_ROOT cannot point
        # out.
        root = os.path.realpath(self.location)
        target = os.path.realpath(os.path.join(root, *parts))
        if target != root and not target.startswith(root + os.sep):
            raise ValueError("Invalid storage key")
        return target

    # ------------------------------------------------------------------
    # Signing helpers (token = policy + HMAC)
    # ------------------------------------------------------------------

    @staticmethod
    def _local_upload_url():
        return "/api/assets/local-upload/"

    def _token(self, object_name: str, policy: dict) -> str:
        """Compact token: ``payload.sig``. HMAC covers the whole payload.
        The object name is URL-quoted so it can never inject the ``|``
        delimiter or a stray ``.`` into the payload structure."""
        from urllib.parse import quote as _quote

        quoted_name = _quote(str(object_name), safe="")
        payload = "|".join(
            [
                policy.get("op", ""),
                quoted_name,
                str(policy.get("exp", "")),
                str(policy.get("size", "")),
                str(policy.get("ct", "")),
            ]
        )
        sig = _hmac_signature(payload)
        return f"{payload}.{sig}"

    def _sign_upload_token(self, object_name, content_type, max_size, expiration):
        exp = _now() + int(expiration)
        return self._token(object_name, {"op": "up", "exp": exp, "size": int(max_size or 0), "ct": (content_type or "")})

    def _sign_download_token(self, object_name, expiration):
        exp = _now() + int(expiration)
        return self._token(object_name, {"op": "dn", "exp": exp, "size": "", "ct": ""})

    @staticmethod
    def verify_token(token, expected_op: str):
        """Validate a signed token for the local endpoints. Returns a dict
        {object_name, exp, size, ct} on success, raises ValueError otherwise.
        Expiry is enforced here (expired tokens are rejected)."""
        if not isinstance(token, str) or "." not in token:
            raise ValueError("Malformed token")
        payload, _, sig = token.rpartition(".")
        expected = _hmac_signature(payload)
        if not hmac.compare_digest(sig, expected):
            raise ValueError("Invalid signature")
        fields = payload.split("|")
        if len(fields) != 5:
            raise ValueError("Malformed token")
        op, quoted_name, exp, size, ct = fields
        if op != expected_op:
            raise ValueError("Token not valid for this operation")
        from urllib.parse import unquote as _unquote

        object_name = _unquote(quoted_name)
        try:
            exp_int = int(exp)
        except ValueError:
            raise ValueError("Malformed token")
        if _now() >= exp_int:
            raise ValueError("Token expired")
        return {"object_name": object_name, "exp": exp_int, "size": size, "ct": ct}

    # ------------------------------------------------------------------
    # Presigned-compatible surface
    # ------------------------------------------------------------------

    def url(self, name, parameters=None, expire=None, http_method=None):
        """Never a public URL: a short-lived signed download URL served by the
        local download view."""
        expiration = expire if expire is not None else self.signed_url_expiration
        return self.generate_presigned_url(object_name=name, expiration=expiration, http_method=http_method or "GET")

    def generate_presigned_post(self, object_name, file_type, file_size, expiration=None):
        """Emulate an S3 presigned POST for the frontend protocol: the browser
        builds a FormData from ``fields`` and POSTs it to ``url`` verbatim
        (packages/services/src/file/helper.ts:generateFileUploadPayload).
        """
        if expiration is None:
            expiration = self.signed_url_expiration
        # Validate the key early so callers get the same "None" signal S3 gave.
        try:
            self._safe_path(object_name)
        except ValueError:
            log_exception(ValueError(f"Invalid object name: {object_name!r}"))
            return None
        token = self._sign_upload_token(
            object_name=object_name, content_type=file_type, max_size=file_size, expiration=expiration
        )
        return {
            "url": self._local_upload_url(),
            "fields": {
                "key": str(object_name),
                "Content-Type": str(file_type or "application/octet-stream"),
                "token": token,
            },
        }

    def _get_content_disposition(self, disposition, filename=None):
        """Same helper as before: asset names are client-editable, so use a
        random name for anything that is not a non-empty string."""
        if not isinstance(filename, str) or not filename:
            filename = uuid.uuid4().hex
        encoded_filename = quote(filename)
        return f"{disposition}; filename*=UTF-8''{encoded_filename}"

    def generate_presigned_url(
        self,
        object_name,
        expiration=None,
        http_method="GET",
        disposition="inline",
        filename=None,
        content_type=None,
    ):
        """Signed local download URL. Inline is honoured only for the
        allow-listed image types; anything else (SVG, HTML, PDF, unknown) is
        served as an attachment. Disposition/filename/content-type travel in
        the query string: they are validated and pinned by the download view.
        """
        if expiration is None:
            expiration = self.signed_url_expiration
        content_type = content_type.split(";")[0].strip().lower() if isinstance(content_type, str) else ""
        if disposition == "inline" and content_type not in settings.INLINE_SAFE_MIME_TYPES:
            disposition = "attachment"
        token = self._sign_download_token(object_name, expiration)
        params = {"token": token, "disposition": disposition}
        if filename:
            params["filename"] = filename
        if content_type:
            params["content_type"] = content_type
        return "/api/assets/local-download/?" + urlencode(params)

    def get_object_metadata(self, object_name):
        """Local equivalent of S3 head_object: stat the file."""
        try:
            path = self._safe_path(object_name)
            if not os.path.isfile(path):
                return None
            stat = os.stat(path)
            with open(path, "rb") as fh:
                etag = hashlib.md5()
                for chunk in iter(lambda: fh.read(1024 * 1024), b""):
                    etag.update(chunk)
            return {
                "ContentType": self._guess_content_type(object_name),
                "ContentLength": stat.st_size,
                "LastModified": datetime.fromtimestamp(stat.st_mtime, tz=dt_timezone.utc).isoformat(),
                "ETag": f'"{etag.hexdigest()}"',
                "Metadata": {},
            }
        except ValueError:
            return None
        except Exception as e:
            log_exception(e)
            return None

    def _guess_content_type(self, object_name):
        name = str(object_name).lower()
        mapping = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".gif": "image/gif",
            ".webp": "image/webp",
            ".svg": "image/svg+xml",
            ".pdf": "application/pdf",
            ".txt": "text/plain",
            ".md": "text/markdown",
            ".csv": "text/csv",
            ".json": "application/json",
            ".zip": "application/zip",
            ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }
        for ext, mime in mapping.items():
            if name.endswith(ext):
                return mime
        return "application/octet-stream"

    def copy_object(self, object_name, new_object_name):
        """Copy a stored object locally."""
        try:
            src = self._safe_path(object_name)
            dst = self._safe_path(new_object_name)
            if not os.path.isfile(src):
                return None
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
            return {"Key": str(new_object_name)}
        except ValueError as e:
            log_exception(e)
            return None
        except Exception as e:
            log_exception(e)
            return None

    def upload_file(
        self,
        file_obj,
        object_name: str,
        content_type: str = None,
        extra_args: dict = None,
    ) -> bool:
        """Server-side direct upload (avatars, exports) — no token needed;
        the caller is already authenticated code."""
        try:
            path = self._safe_path(object_name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as out:
                if hasattr(file_obj, "read"):
                    file_obj.seek(0)
                    for chunk in iter(lambda: file_obj.read(1024 * 1024), b""):
                        out.write(chunk)
                else:
                    out.write(file_obj)
            return True
        except ValueError as e:
            log_exception(e)
            return False
        except Exception as e:
            log_exception(e)
            return False

    def delete_files(self, object_names):
        """Delete objects from local storage; missing files are not errors
        (same semantics as S3 delete_objects)."""
        try:
            for object_name in object_names or []:
                try:
                    path = self._safe_path(object_name)
                except ValueError:
                    continue
                if os.path.isfile(path):
                    os.remove(path)
            return True
        except Exception as e:
            log_exception(e)
            return False

    # ------------------------------------------------------------------
    # FileField storage duties (default STORAGES backend)
    # ------------------------------------------------------------------

    def _save(self, name, content):
        """FileField saves go through the safe path check too."""
        path = self._safe_path(name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as out:
            for chunk in content.chunks():
                out.write(chunk)
        return str(name)

    def path(self, name):
        # FileSystemStorage.path() would happily resolve outside MEDIA_ROOT for
        # keys like "../x"; enforce containment here for every caller.
        return self._safe_path(name)

    def exists(self, name):
        try:
            return os.path.isfile(self._safe_path(name))
        except ValueError:
            return False

    def size(self, name):
        return os.path.getsize(self._safe_path(name))

    def open(self, name, mode="rb"):
        return open(self._safe_path(name), mode)

    def delete(self, name):
        try:
            path = self._safe_path(name)
        except ValueError:
            return
        if os.path.isfile(path):
            os.remove(path)


def get_storage(request=None):
    """Factory for every former the old storage constructor call site."""
    return LocalStorage(request=request)
