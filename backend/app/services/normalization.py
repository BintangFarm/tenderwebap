"""Normalization helpers for Indonesian procurement buyers, suppliers, categories, and values."""

from __future__ import annotations

import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Optional, Tuple

WHITESPACE_RE = re.compile(r"\s+")
PUNCT_NOISE_RE = re.compile(r"[.,;:'\"`()\[\]{}]+")

LEGAL_FORMS = (
    ("PT", re.compile(r"^(?:P\.?\s*T\.?)\s+(.+)$|\s+(?:P\.?\s*T\.?)$", re.IGNORECASE)),
    ("CV", re.compile(r"^(?:C\.?\s*V\.?)\s+(.+)$|\s+(?:C\.?\s*V\.?)$", re.IGNORECASE)),
    ("UD", re.compile(r"^(?:U\.?\s*D\.?)\s+(.+)$|\s+(?:U\.?\s*D\.?)$", re.IGNORECASE)),
    ("FA", re.compile(r"^(?:F\.?\s*A\.?|FIRMA)\s+(.+)$", re.IGNORECASE)),
    ("KOPERASI", re.compile(r"^(?:KOPERASI|KOP\.?)\s+(.+)$", re.IGNORECASE)),
    ("YAYASAN", re.compile(r"^(?:YAYASAN)\s+(.+)$", re.IGNORECASE)),
    ("PERUM", re.compile(r"^(?:PERUM|PERUSAHAAN UMUM)\s+(.+)$", re.IGNORECASE)),
    ("PD", re.compile(r"^(?:P\.?\s*D\.?|PERUSAHAAN DAERAH)\s+(.+)$", re.IGNORECASE)),
)

VALID_CURRENCIES = {"IDR", "USD", "EUR", "SGD", "JPY", "GBP", "AUD", "MYR"}

CATEGORY_ALIASES = {
    "works": "works",
    "work": "works",
    "pekerjaan konstruksi": "works",
    "konstruksi": "works",
    "goods": "goods",
    "good": "goods",
    "barang": "goods",
    "pengadaan barang": "goods",
    "services": "services",
    "service": "services",
    "jasa": "services",
    "jasa lainnya": "services",
    "consultingservices": "consultingServices",
    "consulting services": "consultingServices",
    "consulting": "consultingServices",
    "jasa konsultansi": "consultingServices",
    "konsultansi": "consultingServices",
}

CATEGORY_LABELS = {
    "works": "Works",
    "goods": "Goods",
    "services": "Services",
    "consultingServices": "Consulting Services",
    "unspecified": "Unspecified",
}

STATUS_ALIASES = {
    "complete": "complete",
    "completed": "complete",
    "selesai": "complete",
    "awarded": "complete",
    "planning": "planning",
    "planned": "planning",
    "perencanaan": "planning",
    "active": "active",
    "aktif": "active",
    "tender": "active",
    "cancelled": "cancelled",
    "canceled": "cancelled",
    "batal": "cancelled",
    "unsuccessful": "unsuccessful",
    "gagal": "unsuccessful",
}


def clean_text(val: object) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    if s.lower() in {"", "none", "null", "nan", "nat", "n/a", "-"}:
        return ""
    return WHITESPACE_RE.sub(" ", s)


def normalize_buyer(name: str, external_id: str = "") -> Tuple[str, str]:
    """Return (buyer_key, normalized_name) preserving distinct institutions."""
    cleaned = clean_text(name)
    ext = clean_text(external_id)
    norm = PUNCT_NOISE_RE.sub(" ", cleaned).upper()
    norm = WHITESPACE_RE.sub(" ", norm).strip()
    if ext:
        return f"ID::{ext.upper()}", norm or ext.upper()
    if not norm:
        return "UNKNOWN_BUYER", "UNKNOWN BUYER"
    return f"NAME::{norm}", norm


def normalize_supplier(name: str, external_id: str = "") -> Tuple[str, str, str]:
    """
    Normalize supplier spelling variations (punctuation/casing/spacing) while NEVER
    merging distinct legal entities (e.g., PT Maju vs CV Maju or distinct IDs).
    Returns (supplier_key, normalized_name, legal_form).
    """
    cleaned = clean_text(name)
    ext = clean_text(external_id)
    if not cleaned and not ext:
        return "UNKNOWN_SUPPLIER", "UNKNOWN SUPPLIER", "OTHER"

    legal_form = "OTHER"
    core = cleaned
    for form, pattern in LEGAL_FORMS:
        m = pattern.match(cleaned)
        if m:
            legal_form = form
            extracted = next((g for g in m.groups() if g), "")
            core = extracted.strip() if extracted else cleaned
            break

    norm_core = PUNCT_NOISE_RE.sub(" ", core).upper()
    norm_core = WHITESPACE_RE.sub(" ", norm_core).strip()
    if not norm_core:
        norm_core = PUNCT_NOISE_RE.sub(" ", cleaned).upper().strip()

    full_norm = f"{legal_form} {norm_core}".strip() if legal_form != "OTHER" else norm_core

    if ext:
        return f"ID::{ext.upper()}", full_norm or ext.upper(), legal_form
    return f"{legal_form}::{norm_core}", full_norm, legal_form


def normalize_category(raw: object) -> Tuple[str, bool]:
    """Map raw category to canonical code and report whether it was recognized."""
    s = clean_text(raw).lower()
    if not s:
        return "unspecified", False
    if s in CATEGORY_ALIASES:
        return CATEGORY_ALIASES[s], True
    compact = s.replace("_", "").replace("-", "").replace(" ", "")
    for alias, code in CATEGORY_ALIASES.items():
        if alias.replace(" ", "") == compact:
            return code, True
    return "unspecified", False


def normalize_status(raw: object) -> str:
    s = clean_text(raw).lower()
    if not s:
        return "unknown"
    return STATUS_ALIASES.get(s, s)


def normalize_currency(raw: object) -> Tuple[str, bool]:
    s = clean_text(raw).upper()
    if not s:
        return "IDR", True  # Default OCDS Indonesia currency when omitted
    if s in {"RP", "RUPIAH", "IDR."} or s.startswith("RP"):
        return "IDR", True
    if s in VALID_CURRENCIES:
        return s, True
    return s[:10], False


def parse_decimal_safe(raw: object) -> Tuple[Optional[Decimal], bool]:
    """Parse monetary strings into Decimal cleanly without float rounding."""
    s = clean_text(raw)
    if not s:
        return None, True  # Missing is handled separately from malformed
    s = re.sub(r"^(IDR|RP\.?|USD|\$|EUR)\s*", "", s, flags=re.IGNORECASE).strip()
    # Handle Indonesian vs US separators carefully
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        parts = s.split(",")
        if len(parts[-1]) == 2:
            s = s.replace(",", ".")
        else:
            s = s.replace(",", "")
    elif s.count(".") > 1:
        s = s.replace(".", "")

    try:
        val = Decimal(s)
        if not val.is_finite():
            return None, False
        return val.quantize(Decimal("0.01")), True
    except (InvalidOperation, ValueError):
        return None, False


def parse_date_safe(raw: object) -> Tuple[Optional[str], Optional[int], bool]:
    """Parse common ISO and Indonesian date formats into (YYYY-MM-DD, year, is_valid)."""
    s = clean_text(raw)
    if not s:
        return None, None, True  # Missing handled separately from malformed

    iso_prefix = s[:10]
    for fmt in ("%Y-%m-%d", "%Y/%m/%d"):
        try:
            dt = datetime.strptime(iso_prefix, fmt).date()
            if 1990 <= dt.year <= 2035:
                return dt.isoformat(), dt.year, True
            return None, None, False
        except ValueError:
            pass

    for fmt in ("%d-%m-%Y", "%d/%m/%Y", "%d %b %Y", "%d %B %Y"):
        try:
            dt = datetime.strptime(s[:20], fmt).date()
            if 1990 <= dt.year <= 2035:
                return dt.isoformat(), dt.year, True
            return None, None, False
        except ValueError:
            pass

    try:
        dt_obj = datetime.fromisoformat(s.replace("Z", "+00:00"))
        d = dt_obj.date()
        if 1990 <= d.year <= 2035:
            return d.isoformat(), d.year, True
    except ValueError:
        pass

    # Fallback: standalone 4-digit year
    if re.fullmatch(r"(19\d{2}|20\d{2})", s):
        yr = int(s)
        return date(yr, 1, 1).isoformat(), yr, True

    return None, None, False
