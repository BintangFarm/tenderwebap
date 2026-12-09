"""Security utilities: Argon2 password hashing, upload sanitization, admin access."""

from __future__ import annotations

import hmac
import re
from pathlib import Path
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Header, HTTPException, status

from app.core.config import settings

_hasher = PasswordHasher()

ALLOWED_EXTENSIONS = (".csv", ".csv.gz", ".gz", ".zip", ".tar.gz", ".tgz")
SAFE_FILENAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def hash_password(password: str) -> str:
    """Hash plaintext password using Argon2."""
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify plaintext password against Argon2 hash."""
    if not password_hash:
        return False
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def sanitize_upload_filename(filename: str) -> str:
    """Prevent path traversal and validate file extension."""
    base = Path(filename).name.strip()
    if not base or base in {".", ".."}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid filename.",
        )
    cleaned = SAFE_FILENAME_RE.sub("_", base)
    lower = cleaned.lower()
    if not any(lower.endswith(ext) for ext in ALLOWED_EXTENSIONS):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format. Allowed: {', '.join(ALLOWED_EXTENSIONS)}",
        )
    return cleaned


def detect_archive_format(filename: str) -> str:
    """Return canonical archive format label."""
    lower = filename.lower()
    if lower.endswith(".tar.gz") or lower.endswith(".tgz"):
        return "tar.gz"
    if lower.endswith(".csv.gz") or lower.endswith(".gz"):
        return "csv.gz"
    if lower.endswith(".zip"):
        return "zip"
    if lower.endswith(".csv"):
        return "csv"
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported file format.",
    )


def require_admin_access(
    x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
) -> None:
    """Validate X-Admin-Key header when ADMIN_API_KEY is configured."""
    configured = settings.admin_api_key.strip()
    if not configured:
        return
    if not x_admin_key or not hmac.compare_digest(x_admin_key, configured):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Admin-Key header.",
        )
