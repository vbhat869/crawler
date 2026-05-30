"""Fuzzy title matching via rapidfuzz."""
from __future__ import annotations

from rapidfuzz import fuzz

from .normalizer import normalize_title, strip_size_tokens


def _prepare(title: str) -> str:
    """Normalise and strip size tokens prior to scoring."""
    return strip_size_tokens(normalize_title(title))


def fuzzy_match(title_a: str, title_b: str) -> float:
    """Return the rapidfuzz ``token_sort_ratio`` (0-100) of two titles.

    Both titles are normalised (lowercased, abbreviations expanded, stopwords and
    size tokens removed) before scoring so that platform-specific noise does not
    deflate the score.
    """
    return fuzz.token_sort_ratio(_prepare(title_a), _prepare(title_b))


def best_fuzzy_score(title_a: str, title_b: str) -> float:
    """Return the strongest of several rapidfuzz ratios (0-100).

    ``token_sort_ratio`` handles word reordering; ``token_set_ratio`` handles
    differing token counts (e.g. one title carries extra descriptor words). We
    take the max so the most forgiving signal wins for genuine duplicates.
    """
    a, b = _prepare(title_a), _prepare(title_b)
    return max(fuzz.token_sort_ratio(a, b), fuzz.token_set_ratio(a, b))
