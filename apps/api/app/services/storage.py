"""Pluggable file storage service (local disk today, S3-ready for later).

Configured by ``settings.STORAGE_PROVIDER``:
- ``"local"`` (default): stores files under ``settings.STORAGE_LOCAL_PATH``
  (e.g. ``./var/uploads/complaints/<file>.jpg``) and serves them from
  ``settings.STORAGE_PUBLIC_BASE_URL`` (``/static/uploads/...``).
- ``"s3"``: reserved adapter point so switching to Amazon S3 / Cloudflare R2 /
  GCS later only requires implementing ``_save_s3`` / ``_delete_s3`` and
  flipping environment variables — no route or UI changes required.
"""

from __future__ import annotations

import base64
import binascii
import uuid
from pathlib import Path

from app.core.config import get_settings
from app.core.errors import ValidationError

ALLOWED_IMAGE_EXTS = frozenset({".png", ".jpg", ".jpeg", ".webp"})
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def decode_base64_image(raw_b64: str, filename: str | None = None) -> tuple[bytes, str]:
    """Decode a raw or data-URL base64 image string and return ``(bytes, ext)``."""
    payload = raw_b64.strip()
    ext = Path(filename or "").suffix.lower()

    if payload.startswith("data:") and "," in payload:
        header, payload = payload.split(",", 1)
        if not ext:
            if "png" in header:
                ext = ".png"
            elif "webp" in header:
                ext = ".webp"
            elif "jpeg" in header or "jpg" in header:
                ext = ".jpg"

    if not ext:
        ext = ".jpg"
    if ext not in ALLOWED_IMAGE_EXTS:
        raise ValidationError("Photo must be a PNG, JPG, JPEG, or WEBP image.")

    try:
        data = base64.b64decode(payload, validate=False)
    except (binascii.Error, ValueError) as exc:
        raise ValidationError("Could not decode the uploaded image.") from exc

    if not data:
        raise ValidationError("Uploaded photo is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValidationError("Photo must be 5 MB or smaller.")

    return data, ext


class StorageService:
    """Saves and removes uploaded media files cleanly."""

    @staticmethod
    def save_image(
        *,
        folder: str,
        prefix: str,
        data: bytes,
        ext: str,
    ) -> str:
        ext = ext.lower()
        if ext not in ALLOWED_IMAGE_EXTS:
            raise ValidationError("Photo must be a PNG, JPG, JPEG, or WEBP image.")
        if not data:
            raise ValidationError("Uploaded photo is empty.")
        if len(data) > MAX_IMAGE_BYTES:
            raise ValidationError("Photo must be 5 MB or smaller.")

        settings = get_settings()
        safe_folder = folder.strip("/").replace("..", "")
        filename = f"{prefix}-{uuid.uuid4().hex[:8]}{ext}"

        if settings.STORAGE_PROVIDER == "s3":
            raise ValidationError(
                "S3 storage is not yet configured on this server. "
                "Set STORAGE_PROVIDER=local to store files on disk."
            )

        target_dir = Path(settings.STORAGE_LOCAL_PATH) / safe_folder
        target_dir.mkdir(parents=True, exist_ok=True)
        (target_dir / filename).write_bytes(data)

        return f"{settings.STORAGE_PUBLIC_BASE_URL.rstrip('/')}/{safe_folder}/{filename}"

    @staticmethod
    def delete_file(public_url: str | None) -> bool:
        """Delete a stored file by its public URL (best-effort for local disk)."""
        if not public_url:
            return False

        settings = get_settings()
        if settings.STORAGE_PROVIDER == "s3":
            return False

        base_url = settings.STORAGE_PUBLIC_BASE_URL.rstrip("/")
        if not public_url.startswith(base_url + "/"):
            return False

        rel = public_url[len(base_url) + 1 :].replace("\\", "/")
        if ".." in rel.split("/"):
            return False

        root = Path(settings.STORAGE_LOCAL_PATH).resolve()
        candidate = (root / rel).resolve()
        if root not in candidate.parents:
            return False
        if candidate.is_file():
            candidate.unlink()
            return True
        return False
