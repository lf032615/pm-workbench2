# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Local signed upload/download endpoints backing LocalStorage
# (single-user build, replaces S3 presigned POST/GET traffic).

# Python imports
import os
import tempfile

# Django imports
from django.conf import settings
from django.http import HttpResponse
from django.utils import timezone
from django.views.decorators.http import require_http_methods

# Third party imports
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

# Module imports
from plane.db.models import ExporterHistory, FileAsset
from plane.settings.storage import LocalStorage
from plane.utils.exception_logger import log_exception


class LocalAssetUploadEndpoint(APIView):
    """The local counterpart of the S3 presigned-POST target.

    The browser POSTs the exact FormData it built from
    ``generate_presigned_post``'s ``fields`` (key, Content-Type, token) plus
    the file itself. Authentication is the signed token itself — the token is
    issued only to the request that created the FileAsset — so this one view
    is CSRF-exempt (S3 never saw a Django CSRF token either). Session is still
    honoured when present but NOT required: the token is the credential.

    Replay/expiry: tokens are single-purpose and expiring; the object key and
    declared size/content-type are signed into the token, so a modified form
    field is a signature mismatch.
    """

    authentication_classes = []
    permission_classes = []

    def post(self, request):
        token = request.POST.get("token") or request.headers.get("X-Upload-Token") or ""
        key = request.POST.get("key") or request.headers.get("X-Upload-Key") or ""
        file_obj = request.FILES.get("file")

        if file_obj is None:
            return Response({"error": "Missing file."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            claims = LocalStorage.verify_token(token, expected_op="up")
        except ValueError as e:
            # Expired, malformed or bad-signature tokens are all "not allowed".
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)

        # The key in the form must match the key signed into the token.
        if key != claims["object_name"]:
            return Response({"error": "Key does not match token."}, status=status.HTTP_403_FORBIDDEN)

        # Enforce the signed size policy (413 like S3's content-length-range).
        try:
            max_size = int(claims["size"] or 0)
        except ValueError:
            max_size = 0
        if max_size and file_obj.size > max_size:
            return Response({"error": "File exceeds the signed size limit."}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)

        # Absolute ceiling from settings, even for tokens signed elsewhere.
        if file_obj.size > settings.FILE_SIZE_LIMIT:
            return Response({"error": "File exceeds the instance size limit."}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)

        storage = LocalStorage()
        try:
            target = storage._safe_path(key)
        except ValueError:
            return Response({"error": "Invalid storage key."}, status=status.HTTP_400_BAD_REQUEST)

        # Type agreement: the declared Content-Type field signed into the
        # token must match the multipart's part content type when one is
        # available. Mismatched claims are rejected, mirroring S3 POST
        # policy conditions.
        declared_ct = (claims["ct"] or "").split(";")[0].strip().lower()
        actual_ct = (file_obj.content_type or "").split(";")[0].strip().lower()
        if declared_ct and actual_ct and actual_ct not in (declared_ct, "application/octet-stream", ""):
            return Response(
                {"error": "Content-Type does not match the signed upload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            os.makedirs(os.path.dirname(target), exist_ok=True)
            # Write to a temp file next to the target, then atomically rename:
            # an interrupted upload never leaves a half-written object that a
            # later is_uploaded=True PATCH would vouch for.
            fd, tmp_path = tempfile.mkstemp(prefix=".upload-", dir=os.path.dirname(target))
            try:
                with os.fdopen(fd, "wb") as out:
                    for chunk in file_obj.chunks():
                        out.write(chunk)
                os.replace(tmp_path, target)
            finally:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
        except Exception as e:
            log_exception(e)
            return Response({"error": "Upload failed."}, status=status.HTTP_400_BAD_REQUEST)

        return HttpResponse(status=status.HTTP_204_NO_CONTENT)


class LocalAssetDownloadEndpoint(APIView):
    """Serves bytes for LocalStorage's signed download URLs.

    The token (HMAC, expiring, object-bound) is the only credential, exactly
    like an S3 presigned GET URL — that URL was also anonymous, anyone with
    the link could fetch it. Disposition is recomputed server-side from the
    request parameters and the same INLINE_SAFE_MIME_TYPES rule, so a
    reader cannot upgrade a downloaded SVG/HTML to inline rendering.
    """

    authentication_classes = []
    permission_classes = []

    def get(self, request):
        token = request.GET.get("token", "")
        try:
            claims = LocalStorage.verify_token(token, expected_op="dn")
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)

        object_name = claims["object_name"]
        filename = request.GET.get("filename") or object_name.rsplit("/", 1)[-1]
        requested_type = request.GET.get("content_type") or ""
        disposition = request.GET.get("disposition") or "inline"

        storage = LocalStorage()
        try:
            path = storage._safe_path(object_name)
        except ValueError:
            return Response({"error": "Invalid storage key."}, status=status.HTTP_400_BAD_REQUEST)

        if not os.path.isfile(path):
            return Response({"error": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        # Recompute disposition with the same allow-list as the signer: inline
        # only for allow-listed image types, everything else attachment.
        content_type = requested_type.split(";")[0].strip().lower() or storage._guess_content_type(object_name)
        if disposition == "inline" and content_type not in settings.INLINE_SAFE_MIME_TYPES:
            disposition = "attachment"
        header_value = storage._get_content_disposition(disposition, filename)

        with open(path, "rb") as fh:
            data = fh.read()
        response = HttpResponse(data, content_type=content_type or "application/octet-stream")
        response["Content-Disposition"] = header_value
        response["Content-Length"] = str(len(data))
        return response



class LocalExportDownloadEndpoint(APIView):
    """Download a generated export ZIP (issue exports, analytics exports).

    Requires authentication and only the user who initiated the export (or a
    workspace admin) may download it. The stored key is resolved through the
    safe-path LocalStorage, so a tampered ExporterHistory.key cannot reach
    outside MEDIA_ROOT.
    """

    from rest_framework.permissions import IsAuthenticated  # local import keeps module top clean

    permission_classes = [IsAuthenticated]

    def get(self, request, token_id):
        exporter = (
            ExporterHistory.objects.filter(token=token_id)
            .select_related("workspace", "initiated_by")
            .first()
        )
        if exporter is None:
            return Response({"error": "Export not found."}, status=status.HTTP_404_NOT_FOUND)

        if exporter.status != "completed" or not exporter.key:
            return Response(
                {"error": f"Export is not ready (status: {exporter.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Only the initiator (single-user build: the owner) may download.
        if exporter.initiated_by_id != request.user.id:
            return Response({"error": "You don't have access to this export."}, status=status.HTTP_403_FORBIDDEN)

        storage = LocalStorage()
        try:
            path = storage._safe_path(exporter.key)
        except ValueError:
            return Response({"error": "Invalid export key."}, status=status.HTTP_400_BAD_REQUEST)

        if not os.path.isfile(path):
            return Response({"error": "Export file missing."}, status=status.HTTP_404_NOT_FOUND)

        filename = os.path.basename(path)
        response = HttpResponse(content_type="application/zip")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["Content-Length"] = str(os.path.getsize(path))
        with open(path, "rb") as fh:
            response.content = fh.read()
        return response
