"""The full 6-stage deduplication pipeline.

Stage 1: Block by (brand, category.l1) — only compare within the same group.
Stage 2: Normalise sizes to canonical form (sizes do not drive matching).
Stage 3: Clean titles (lowercase, expand abbreviations, drop stopwords).
Stage 4: rapidfuzz scoring. >= 85 = match, 65-84 = candidate.
Stage 5: For candidates, confirm with embedding cosine similarity (>= 0.88 = match).
Stage 6: Emit matches with confidence + the method that decided them.
"""
from __future__ import annotations

from itertools import combinations
from typing import Any, Optional

from .fuzzy_matcher import best_fuzzy_score
from .embedding_matcher import embedding_similarity
from .normalizer import normalize_title, strip_size_tokens

FUZZY_MATCH_THRESHOLD = 85.0
FUZZY_CANDIDATE_LOW = 65.0
EMBEDDING_MATCH_THRESHOLD = 0.88


def _group_key(product: dict[str, Any]) -> tuple[str, str]:
    """Blocking key: (lowercased brand, l1 category)."""
    brand = (product.get("brand") or "").strip().lower()
    category = product.get("category") or {}
    l1 = (category.get("l1") if isinstance(category, dict) else "") or ""
    return brand, l1.lower()


def check_duplicate(product_a: dict[str, Any], product_b: dict[str, Any]) -> dict:
    """Decide whether two products are the same item.

    Returns a dict with ``is_match``, ``confidence``, ``method``, ``fuzzy_score``
    and (optionally) ``embedding_score``.
    """
    title_a, title_b = product_a.get("title", ""), product_b.get("title", "")

    # Stage 1: hard brand guard — different brands are never the same product.
    brand_a = (product_a.get("brand") or "").strip().lower()
    brand_b = (product_b.get("brand") or "").strip().lower()
    if brand_a and brand_b and brand_a != brand_b:
        return {
            "is_match": False,
            "confidence": 0.0,
            "method": "brand_mismatch",
            "fuzzy_score": 0.0,
            "embedding_score": None,
        }

    # Stage 3/4: normalise + fuzzy score.
    fuzzy = best_fuzzy_score(title_a, title_b)

    if fuzzy >= FUZZY_MATCH_THRESHOLD:
        return {
            "is_match": True,
            "confidence": round(fuzzy / 100.0, 3),
            "method": "fuzzy",
            "fuzzy_score": round(fuzzy, 1),
            "embedding_score": None,
        }

    # Stage 5: candidate band — confirm with embeddings.
    if fuzzy >= FUZZY_CANDIDATE_LOW:
        norm_a = strip_size_tokens(normalize_title(title_a))
        norm_b = strip_size_tokens(normalize_title(title_b))
        embed = embedding_similarity(norm_a, norm_b)
        is_match = embed >= EMBEDDING_MATCH_THRESHOLD
        return {
            "is_match": is_match,
            "confidence": round(embed, 3),
            "method": "embedding",
            "fuzzy_score": round(fuzzy, 1),
            "embedding_score": round(embed, 3),
        }

    return {
        "is_match": False,
        "confidence": round(fuzzy / 100.0, 3),
        "method": "fuzzy",
        "fuzzy_score": round(fuzzy, 1),
        "embedding_score": None,
    }


def find_duplicates(products: list[dict[str, Any]]) -> list[dict]:
    """Find all duplicate pairs within a batch of products.

    Args:
        products: list of dicts with at least ``title`` (and optionally
            ``product_id``, ``brand``, ``category``).

    Returns:
        A list of match dicts: ``{master_id, duplicate_id, master_title,
        duplicate_title, confidence, method}``.
    """
    # Stage 1: blocking.
    groups: dict[tuple[str, str], list[dict]] = {}
    for product in products:
        groups.setdefault(_group_key(product), []).append(product)

    matches: list[dict] = []
    for group in groups.values():
        if len(group) < 2:
            continue
        for a, b in combinations(group, 2):
            decision = check_duplicate(a, b)
            if decision["is_match"]:
                matches.append(
                    {
                        "master_id": a.get("product_id"),
                        "duplicate_id": b.get("product_id"),
                        "master_title": a.get("title", ""),
                        "duplicate_title": b.get("title", ""),
                        "confidence": decision["confidence"],
                        "method": decision["method"],
                    }
                )
    return matches
