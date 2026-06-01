"""Tests for the deduplication pipeline."""
from src.dedup.dedup_pipeline import check_duplicate, find_duplicates
from src.dedup.normalizer import normalize_title, strip_size_tokens
from src.dedup.fuzzy_matcher import best_fuzzy_score


def test_normalize_expands_and_strips():
    out = normalize_title("Nike Airmax Shoes Sz 42 Blk Online India")
    # "shoes", "online", "india" are stopwords; "sz"->"size", "blk"->"black".
    assert "shoes" not in out
    assert "online" not in out
    assert "black" in out
    assert "size" in out


def test_strip_size_tokens_removes_sizes():
    assert strip_size_tokens("nike air max black 42") == "nike air max black"
    assert strip_size_tokens("nike airmax size 8 black") == "nike airmax black"


def test_canonical_duplicate_pair_matches():
    """The flagship demo case must be detected as a duplicate."""
    a = {"product_id": "A", "title": "Nike Air Max Black 42", "brand": "Nike",
         "category": {"l1": "Footwear"}}
    b = {"product_id": "B", "title": "Nike Airmax Shoes Size 8 Black", "brand": "Nike",
         "category": {"l1": "Footwear"}}

    decision = check_duplicate(a, b)
    assert decision["is_match"] is True
    assert decision["confidence"] >= 0.8


def test_different_brands_never_match():
    a = {"title": "Nike Air Max Black 42", "brand": "Nike", "category": {"l1": "Footwear"}}
    b = {"title": "Adidas Air Max Black 42", "brand": "Adidas", "category": {"l1": "Footwear"}}
    decision = check_duplicate(a, b)
    assert decision["is_match"] is False
    assert decision["method"] == "brand_mismatch"


def test_distinct_products_do_not_match():
    a = {"title": "Nike Air Force 1 White", "brand": "Nike", "category": {"l1": "Footwear"}}
    b = {"title": "Nike Pegasus 40 Running Black", "brand": "Nike", "category": {"l1": "Footwear"}}
    decision = check_duplicate(a, b)
    assert decision["is_match"] is False


def test_find_duplicates_blocks_by_group():
    products = [
        {"product_id": "A", "title": "Nike Air Max Black 42", "brand": "Nike",
         "category": {"l1": "Footwear"}},
        {"product_id": "B", "title": "Nike Airmax Shoes Size 8 Black", "brand": "Nike",
         "category": {"l1": "Footwear"}},
        {"product_id": "C", "title": "Apple iPhone 14 Black", "brand": "Apple",
         "category": {"l1": "Electronics"}},
    ]
    matches = find_duplicates(products)
    # A and B match; C is in a different block and has no pair.
    assert any(
        {m["master_id"], m["duplicate_id"]} == {"A", "B"} for m in matches
    )
    assert all("C" not in {m["master_id"], m["duplicate_id"]} for m in matches)


def test_best_fuzzy_score_is_high_for_duplicates():
    score = best_fuzzy_score("Nike Air Max Black 42", "Nike Airmax Shoes Size 8 Black")
    assert score >= 80
