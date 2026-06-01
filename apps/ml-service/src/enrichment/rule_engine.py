"""Rule-based attribute extraction — the PRIMARY enrichment engine.

Runs on every product at zero API cost. Uses lookup tables + regex for color,
material, gender, size and category, and a known-brand list (with spaCy NER as a
backup) for brand detection.
"""
from __future__ import annotations

import logging
import re
from typing import Any, Optional

from ..utils.color_map import extract_colors, canonical_color

logger = logging.getLogger(__name__)

# --- Lookup tables -----------------------------------------------------------

MATERIALS = [
    "gore-tex", "leather", "suede", "cotton", "polyester", "nylon", "rubber",
    "canvas", "denim", "silk", "wool", "synthetic", "mesh", "foam", "eva",
    "aluminium", "aluminum", "glass", "plastic", "titanium", "knit",
]

GENDER_MAP = {
    "men": "Men", "mens": "Men", "male": "Men", "man": "Men", "gents": "Men",
    "women": "Women", "womens": "Women", "female": "Women", "ladies": "Women",
    "woman": "Women",
    "unisex": "Unisex", "both": "Unisex",
    "kids": "Kids", "boys": "Kids", "girls": "Kids", "children": "Kids",
    "boy": "Kids", "girl": "Kids", "infant": "Kids",
}

# Known retail brands (normalised variant -> canonical display name).
KNOWN_BRANDS = {
    "nike": "Nike", "adidas": "Adidas", "puma": "Puma", "reebok": "Reebok",
    "samsung": "Samsung", "apple": "Apple", "oneplus": "OnePlus",
    "xiaomi": "Xiaomi", "realme": "Realme", "sony": "Sony", "boat": "boAt",
    "levis": "Levi's", "levi's": "Levi's", "h&m": "H&M", "hm": "H&M",
    "zara": "Zara", "uniqlo": "Uniqlo",
    "loreal": "L'Oreal", "l'oreal": "L'Oreal", "maybelline": "Maybelline",
    "lakme": "Lakme", "nykaa": "Nykaa",
}

# Category keyword decision tree: keyword -> l1.
CATEGORY_KEYWORDS = {
    "Footwear": ["shoes", "shoe", "sneakers", "sneaker", "boots", "boot",
                 "sandals", "sandal", "heels", "loafers", "trainers", "footwear",
                 "running", "airmax"],
    "Electronics": ["phone", "mobile", "smartphone", "charger", "earbuds",
                    "earbud", "headphone", "headphones", "buds", "smartwatch",
                    "watch", "laptop", "tablet", "speaker"],
    "Clothing": ["jeans", "shirt", "tshirt", "t-shirt", "jacket", "dress",
                 "top", "hoodie", "sweater", "trousers", "pants", "shorts",
                 "kurta", "sweatshirt"],
    "Beauty": ["lipstick", "foundation", "mascara", "serum", "moisturiser",
               "moisturizer", "kajal", "eyeliner", "concealer", "compact",
               "cream", "lotion", "shampoo"],
}

# Sub-category hints for footwear (most demo data is footwear-heavy).
FOOTWEAR_L3 = {
    "running": ("Sneakers", "Running Shoes"),
    "casual": ("Sneakers", "Casual"),
    "boots": ("Boots", "Boots"),
    "sandals": ("Sandals", "Sandals"),
    "heels": ("Heels", "Heels"),
}

# Words removed when building the standardised title.
_CATEGORY_HINT_WORDS = {"running", "casual", "sports", "sport", "lifestyle",
                        "shoes", "shoe"}

_SIZE_EU_RE = re.compile(r"\b(?:eu)?\s*(3[6-9]|4[0-8])\b", re.IGNORECASE)
_SIZE_US_RE = re.compile(r"\bus\s*(\d{1,2}(?:\.\d)?)\b", re.IGNORECASE)
_SIZE_UK_RE = re.compile(r"\buk\s*(\d{1,2}(?:\.\d)?)\b", re.IGNORECASE)
_SIZE_ALPHA_RE = re.compile(r"\b(XS|S|M|L|XL|XXL|2XL|3XL|4XL|5XL)\b")
_SIZE_VOLUME_RE = re.compile(r"\b(\d+(?:\.\d+)?)\s*(ml|g|gm|kg)\b", re.IGNORECASE)

# --- spaCy backup (lazy + optional) ------------------------------------------

_nlp = None
_nlp_loaded = False


def _ensure_nlp():
    """Lazy-load spaCy's small English model; tolerate its absence."""
    global _nlp, _nlp_loaded
    if _nlp_loaded:
        return _nlp
    _nlp_loaded = True
    try:
        import spacy

        _nlp = spacy.load("en_core_web_sm")
        logger.info("Loaded spaCy en_core_web_sm")
    except Exception as exc:  # pragma: no cover - environment dependent
        _nlp = None
        logger.warning("spaCy model unavailable (%s); brand NER backup disabled", exc)
    return _nlp


# --- Field extractors --------------------------------------------------------

def _extract_brand(title: str) -> tuple[Optional[str], float]:
    """Return (brand, confidence). Known list first, spaCy ORG NER as backup."""
    lowered = title.lower()
    for variant, canonical in KNOWN_BRANDS.items():
        if re.search(rf"\b{re.escape(variant)}\b", lowered):
            return canonical, 0.95

    nlp = _ensure_nlp()
    if nlp is not None:
        doc = nlp(title)
        for ent in doc.ents:
            if ent.label_ in {"ORG", "PRODUCT", "PERSON"}:
                return ent.text.title(), 0.75

    # Fallback: assume the first capitalised token is the brand.
    tokens = title.split()
    if tokens:
        return tokens[0].title(), 0.5
    return None, 0.0


def _extract_material(title: str) -> tuple[Optional[str], float]:
    lowered = title.lower()
    for material in MATERIALS:
        if material in lowered:
            return material.title(), 0.85
    return None, 0.4


def _extract_gender(title: str) -> tuple[Optional[str], float]:
    for tok in re.findall(r"[a-zA-Z']+", title.lower()):
        if tok in GENDER_MAP:
            return GENDER_MAP[tok], 0.9
    return None, 0.4


def _extract_size(title: str) -> tuple[Optional[str], Optional[str]]:
    """Return (size, size_type)."""
    vol = _SIZE_VOLUME_RE.search(title)
    if vol:
        return f"{vol.group(1)}{vol.group(2).lower()}", "volume"
    us = _SIZE_US_RE.search(title)
    if us:
        return us.group(1), "US"
    uk = _SIZE_UK_RE.search(title)
    if uk:
        return uk.group(1), "UK"
    eu = _SIZE_EU_RE.search(title)
    if eu:
        return eu.group(1), "EU"
    alpha = _SIZE_ALPHA_RE.search(title)
    if alpha:
        return alpha.group(1), "alpha"
    return None, None


def _classify_category(title: str) -> tuple[dict, float]:
    """Keyword decision tree -> {l1, l2, l3} + confidence."""
    lowered = title.lower()
    for l1, keywords in CATEGORY_KEYWORDS.items():
        for kw in keywords:
            if kw in lowered:
                if l1 == "Footwear":
                    for hint, (l2, l3) in FOOTWEAR_L3.items():
                        if hint in lowered:
                            return {"l1": l1, "l2": l2, "l3": l3}, 0.88
                    return {"l1": l1, "l2": "Sneakers", "l3": "Lifestyle"}, 0.8
                return {"l1": l1, "l2": "", "l3": ""}, 0.82
    return {"l1": "Uncategorised", "l2": "", "l3": ""}, 0.3


def _standardise_title(title: str, brand: Optional[str], colors: list[str],
                       material: Optional[str]) -> str:
    """Rebuild a clean canonical title: Brand + model + color + material."""
    tokens = re.findall(r"[a-zA-Z0-9'&-]+", title)
    model_tokens: list[str] = []
    color_token_set = set()
    for c in colors:
        color_token_set.add(c.lower())

    brand_tokens = set((brand or "").lower().split())
    size_indicators = {"sz", "size", "eu", "us", "uk"}

    prev_low = ""
    for tok in tokens:
        low = tok.lower()
        if low in brand_tokens:
            prev_low = low
            continue
        if low in GENDER_MAP:
            prev_low = low
            continue
        if low in _CATEGORY_HINT_WORDS:
            prev_low = low
            continue
        if canonical_color(low):  # drop raw color tokens; canonical re-added below
            prev_low = low
            continue
        if low in {m.lower() for m in MATERIALS}:
            prev_low = low
            continue
        if low in size_indicators:
            prev_low = low
            continue
        # Drop a bare number only when it follows a size indicator (e.g. "Sz 42").
        # Model numbers like "270" or "511" are preserved.
        if re.fullmatch(r"\d{1,3}(?:\.\d)?", low) and prev_low in size_indicators:
            prev_low = low
            continue
        model_tokens.append(tok if tok[0].isupper() else tok.title())
        prev_low = low

    parts: list[str] = []
    if brand:
        parts.append(brand)
    parts.extend(model_tokens)
    parts.extend(colors)
    if material:
        parts.append(material)
    return " ".join(parts).strip()


def extract_attributes(title: str, raw_attributes: dict[str, Any] | None = None) -> dict:
    """Extract structured attributes from a messy product title.

    Args:
        title: Raw product title.
        raw_attributes: Any attributes already known (used as fallbacks).

    Returns:
        A dict with brand, standardised_title, category, attributes and a
        per-field confidence map (see module docstring example).
    """
    raw_attributes = raw_attributes or {}

    brand, brand_conf = _extract_brand(title)
    if not brand and raw_attributes.get("brand"):
        brand, brand_conf = raw_attributes["brand"], 0.7

    colors = extract_colors(title)
    color_conf = 0.92 if colors else 0.3
    if not colors and raw_attributes.get("color"):
        raw_color = raw_attributes["color"]
        colors = raw_color if isinstance(raw_color, list) else [raw_color]
        color_conf = 0.6

    material, material_conf = _extract_material(title)
    if not material and raw_attributes.get("material"):
        material, material_conf = str(raw_attributes["material"]).title(), 0.6

    gender, gender_conf = _extract_gender(title)
    if not gender and raw_attributes.get("gender"):
        gender, gender_conf = raw_attributes["gender"], 0.6

    size, size_type = _extract_size(title)
    category, category_conf = _classify_category(title)

    standardised = _standardise_title(title, brand, colors, material)

    return {
        "brand": brand,
        "standardised_title": standardised,
        "category": category,
        "attributes": {
            "color": colors,
            "material": material,
            "gender": gender,
            "size": size,
            "size_type": size_type or raw_attributes.get("size_type"),
        },
        "confidence": {
            "brand": round(brand_conf, 2),
            "category": round(category_conf, 2),
            "color": round(color_conf, 2),
            "material": round(material_conf, 2),
            "gender": round(gender_conf, 2),
        },
    }
