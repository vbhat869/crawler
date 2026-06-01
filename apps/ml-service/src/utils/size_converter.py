"""Size conversion tables and helpers.

Footwear sizes vary wildly across platforms (EU vs US vs UK), and clothing uses
alpha sizing (S/M/L). To deduplicate the same physical product we normalise every
size into a canonical EU footwear number (or its clothing equivalent).
"""
from __future__ import annotations

from typing import Optional

# EU -> US (men's) footwear conversion.
FOOTWEAR_EU_TO_US_MEN = {
    36: 4, 37: 5, 38: 5.5, 39: 6.5, 40: 7, 41: 8, 42: 8.5,
    43: 9.5, 44: 10, 45: 11, 46: 12, 47: 13, 48: 14,
}

# EU -> UK footwear conversion.
FOOTWEAR_EU_TO_UK = {
    36: 3, 37: 4, 38: 4.5, 39: 5.5, 40: 6, 41: 7, 42: 8,
    43: 8.5, 44: 9.5, 45: 10.5, 46: 11.5, 47: 12, 48: 13,
}

# Reverse lookups (US/UK -> EU) built from the forward tables.
US_MEN_TO_EU = {v: k for k, v in FOOTWEAR_EU_TO_US_MEN.items()}
UK_TO_EU = {v: k for k, v in FOOTWEAR_EU_TO_UK.items()}

# Alpha clothing sizes mapped to an EU-style numeric scale for comparison.
CLOTHING_SIZE_MAP = {
    "XS": 36, "S": 38, "M": 40, "L": 42, "XL": 44, "XXL": 46, "2XL": 46, "3XL": 48,
}


def _nearest(value: float, table: dict) -> Optional[int]:
    """Return the EU size whose mapped value is closest to ``value``."""
    if not table:
        return None
    best_key, best_diff = None, float("inf")
    for eu, mapped in table.items():
        diff = abs(mapped - value)
        if diff < best_diff:
            best_key, best_diff = eu, diff
    return best_key


def to_canonical_footwear(size: float, system: str) -> dict:
    """Convert a footwear size in a given system into all three systems.

    Args:
        size: The numeric size value.
        system: One of ``"eu"``, ``"us"``, ``"uk"``.

    Returns:
        ``{"eu": int, "us": float, "uk": float}`` (values may be ``None`` if
        unmappable).
    """
    system = system.lower()
    if system == "eu":
        eu = int(round(size))
    elif system == "us":
        eu = US_MEN_TO_EU.get(size) or _nearest(size, US_MEN_TO_EU)
    elif system == "uk":
        eu = UK_TO_EU.get(size) or _nearest(size, UK_TO_EU)
    else:
        eu = int(round(size))

    if eu is None:
        return {"eu": None, "us": None, "uk": None}
    return {
        "eu": eu,
        "us": FOOTWEAR_EU_TO_US_MEN.get(eu),
        "uk": FOOTWEAR_EU_TO_UK.get(eu),
    }


def clothing_to_canonical(alpha: str) -> Optional[int]:
    """Map an alpha clothing size (e.g. ``"L"``) to its canonical numeric scale."""
    return CLOTHING_SIZE_MAP.get(alpha.strip().upper())
