"""Title and size normalisation used across the dedup pipeline."""
from __future__ import annotations

import re

from ..utils.size_converter import (
    to_canonical_footwear,
    clothing_to_canonical,
    CLOTHING_SIZE_MAP,
)

STOPWORDS = {
    "shoes", "shoe", "buy", "online", "india", "new", "best",
    "original", "genuine", "latest", "premium", "for", "the", "and",
    "with", "set", "pack", "of", "combo",
}

ABBREVIATIONS = {
    "sz": "size", "blk": "black", "wht": "white", "nvy": "navy",
    "gry": "gray", "grey": "gray", "brn": "brown", "pnk": "pink",
    "grn": "green", "org": "orange", "prpl": "purple", "sm": "small",
    "md": "medium", "lg": "large", "xl": "extra large", "blu": "blue",
    "rd": "red", "slvr": "silver", "gld": "gold",
}

# Tokens that look like sizes and should not drive title matching.
_SIZE_TOKEN_RE = re.compile(
    r"^(?:size|sz)?\s*"
    r"(?:eu|us|uk)?\s*\d{1,3}(?:\.\d)?$",
    re.IGNORECASE,
)
_ALPHA_SIZE_RE = re.compile(r"^(xs|s|m|l|xl|xxl|2xl|3xl|4xl|5xl)$", re.IGNORECASE)
_UNIT_RE = re.compile(r"^\d+(?:\.\d+)?(ml|g|gm|kg|l)$", re.IGNORECASE)


def _expand_token(token: str) -> str:
    """Expand a single abbreviation token if known."""
    return ABBREVIATIONS.get(token, token)


def normalize_title(title: str) -> str:
    """Lowercase, expand abbreviations, drop stopwords, strip special chars.

    Args:
        title: Raw product title.

    Returns:
        A cleaned, space-collapsed title string.
    """
    lowered = title.lower()
    # Replace any non-alphanumeric (keep spaces) with a space.
    cleaned = re.sub(r"[^a-z0-9\s]", " ", lowered)
    tokens = cleaned.split()

    expanded: list[str] = []
    for tok in tokens:
        replacement = _expand_token(tok)
        expanded.extend(replacement.split())

    kept = [t for t in expanded if t not in STOPWORDS]
    return " ".join(kept).strip()


def strip_size_tokens(title: str) -> str:
    """Remove size-like tokens (numbers, "size 8", "42", "M", "200ml").

    Sizes differ across platforms for the same product (EU 42 vs US 8.5), so we
    drop them before fuzzy matching to avoid penalising true duplicates.
    """
    tokens = title.split()
    kept = []
    skip_next = False
    for idx, tok in enumerate(tokens):
        if skip_next:
            skip_next = False
            continue
        # "size"/"sz" followed by a number -> drop both.
        if tok in {"size", "sz"} and idx + 1 < len(tokens) and re.match(r"^\d", tokens[idx + 1]):
            skip_next = True
            continue
        if _SIZE_TOKEN_RE.match(tok) or _ALPHA_SIZE_RE.match(tok) or _UNIT_RE.match(tok):
            continue
        if re.fullmatch(r"\d{1,3}(?:\.\d)?", tok):
            continue
        kept.append(tok)
    return " ".join(kept).strip()


def normalize_size(size_str: str, category: str) -> dict:
    """Convert a size string into canonical systems.

    Args:
        size_str: e.g. ``"EU 42"``, ``"8.5"``, ``"L"``, ``"200ml"``.
        category: The l1 category (``"Footwear"``, ``"Clothing"``, ...).

    Returns:
        For footwear: ``{"eu": 42, "us": 8.5, "uk": 8}``.
        For clothing: ``{"eu": 42, "alpha": "L"}``.
        Otherwise: ``{"raw": <size_str>}``.
    """
    s = size_str.strip().lower()

    if category and category.lower() == "footwear":
        system = "eu"
        if "us" in s:
            system = "us"
        elif "uk" in s:
            system = "uk"
        match = re.search(r"\d{1,3}(?:\.\d)?", s)
        if not match:
            return {"eu": None, "us": None, "uk": None}
        return to_canonical_footwear(float(match.group()), system)

    if category and category.lower() == "clothing":
        alpha = s.upper().strip()
        if alpha in CLOTHING_SIZE_MAP:
            return {"eu": clothing_to_canonical(alpha), "alpha": alpha}
        match = re.search(r"\d{1,3}", s)
        return {"eu": int(match.group()) if match else None, "alpha": None}

    return {"raw": size_str.strip()}
