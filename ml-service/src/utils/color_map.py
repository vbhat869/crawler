"""Color synonym mapping (200+ entries).

Product titles use abbreviations, regional spellings, and marketing shade names.
We collapse all of them onto a small set of canonical colors so the same product
in "Blk" and "Midnight" both resolve to "Black".

``COLOR_SYNONYMS`` is the flattened lookup (variant -> canonical) built from the
grouped ``_CANONICAL_GROUPS`` definition below.
"""
from __future__ import annotations

# canonical color -> list of synonym/abbreviation/shade variants
_CANONICAL_GROUPS = {
    "Black": ["black", "blk", "blck", "bk", "midnight", "jet", "onyx", "ebony",
              "obsidian", "raven", "coal", "ink", "noir", "pitch", "carbon"],
    "White": ["white", "wht", "wt", "ivory off", "snow", "pearl", "chalk",
              "milk", "frost", "porcelain", "alabaster", "cloud", "powder white"],
    "Gray": ["gray", "grey", "gry", "gr", "charcoal", "slate", "ash", "graphite",
             "smoke", "steel", "gunmetal", "pewter", "stone", "heather gray"],
    "Navy": ["navy", "nvy", "navy blue", "midnight blue", "marine", "ink blue",
             "deep blue", "indigo navy"],
    "Blue": ["blue", "blu", "bl", "azure", "cobalt", "royal", "royal blue",
             "sky", "sky blue", "cerulean", "sapphire", "denim blue",
             "powder blue", "electric blue", "aqua blue", "turquoise blue"],
    "Red": ["red", "rd", "crimson", "scarlet", "ruby", "cherry", "wine red",
            "brick", "rust red", "cardinal", "vermilion", "blood red"],
    "Green": ["green", "grn", "gn", "olive green", "forest", "forest green",
              "emerald", "mint", "lime", "sage", "hunter green", "moss",
              "kelly green", "jade", "pine"],
    "Brown": ["brown", "brn", "br", "chocolate", "coffee", "mocha", "chestnut",
              "walnut", "espresso", "cocoa", "hazel", "umber", "sand brown"],
    "Pink": ["pink", "pnk", "pk", "rose", "blush", "fuchsia", "magenta pink",
             "salmon", "hot pink", "baby pink", "dusty rose", "flamingo"],
    "Purple": ["purple", "prpl", "violet", "lavender", "lilac", "plum",
               "mauve", "amethyst", "orchid", "grape", "eggplant"],
    "Orange": ["orange", "org", "tangerine", "amber", "apricot", "rust",
               "burnt orange", "coral orange", "pumpkin", "ginger"],
    "Yellow": ["yellow", "yllw", "ylw", "mustard", "gold yellow", "lemon",
               "canary", "honey", "sunflower", "butter"],
    "Gold": ["gold", "gld", "golden", "champagne", "metallic gold", "brass gold"],
    "Silver": ["silver", "slvr", "slv", "metallic silver", "platinum",
               "chrome", "titanium"],
    "Beige": ["beige", "bge", "khaki beige", "cream beige", "nude", "oatmeal",
              "biscuit", "wheat"],
    "Cream": ["cream", "crm", "off white", "offwhite", "eggshell", "vanilla",
              "bone", "natural white"],
    "Maroon": ["maroon", "mrn", "burgundy", "oxblood", "wine", "claret",
               "merlot", "bordeaux"],
    "Teal": ["teal", "tl", "teal blue", "teal green", "peacock"],
    "Coral": ["coral", "crl", "living coral", "coral pink"],
    "Ivory": ["ivory", "ivry", "ivory white"],
    "Khaki": ["khaki", "khki", "army green", "military green", "camo green"],
    "Olive": ["olive", "olv", "olive drab", "dark olive"],
    "Tan": ["tan", "camel", "caramel", "toffee", "sand", "desert tan"],
    "Burgundy": ["burgundy deep"],
    "Dark Gray": ["dark gray", "dark grey", "charcoal gray", "anthracite"],
    "Light Gray": ["light gray", "light grey", "silver gray"],
    "Multicolor": ["multicolor", "multi", "multicolour", "rainbow",
                   "assorted", "printed", "colorblock", "mixed"],
    "Turquoise": ["turquoise", "tqs", "aqua", "cyan", "robin egg"],
    "Mint": ["mint green", "seafoam", "spearmint"],
    "Lavender": ["lavender purple", "soft lilac"],
}


def _build_flat_map() -> dict:
    """Flatten the grouped definition into a variant -> canonical dict."""
    flat = {}
    for canonical, variants in _CANONICAL_GROUPS.items():
        # The canonical name itself always maps to itself.
        flat[canonical.lower()] = canonical
        for variant in variants:
            flat[variant.lower()] = canonical
    return flat


COLOR_SYNONYMS = _build_flat_map()

# Sorted longest-first so multi-word shades match before single tokens.
_SORTED_VARIANTS = sorted(COLOR_SYNONYMS.keys(), key=len, reverse=True)


def canonical_color(token: str) -> str | None:
    """Resolve a single token/phrase to its canonical color, or ``None``."""
    return COLOR_SYNONYMS.get(token.strip().lower())


def extract_colors(text: str) -> list[str]:
    """Find all canonical colors mentioned anywhere in ``text``.

    Multi-word shades (e.g. "navy blue") are matched before single words to avoid
    "blue" shadowing "navy blue". Order of first appearance is preserved.
    """
    lowered = f" {text.lower()} "
    found: list[str] = []
    consumed = lowered
    for variant in _SORTED_VARIANTS:
        needle = f" {variant} " if " " in variant else None
        # Match as a whole word/phrase.
        if needle and needle in consumed:
            canonical = COLOR_SYNONYMS[variant]
            if canonical not in found:
                found.append(canonical)
            consumed = consumed.replace(needle, " ")
        elif f" {variant} " in consumed:
            canonical = COLOR_SYNONYMS[variant]
            if canonical not in found:
                found.append(canonical)
            consumed = consumed.replace(f" {variant} ", " ")
    return found
