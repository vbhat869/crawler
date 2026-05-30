"""Tests for the size conversion tables and helpers."""
from src.utils.size_converter import (
    to_canonical_footwear,
    clothing_to_canonical,
    FOOTWEAR_EU_TO_US_MEN,
    FOOTWEAR_EU_TO_UK,
)


def test_eu_to_us_conversion():
    result = to_canonical_footwear(42, "eu")
    assert result["eu"] == 42
    assert result["us"] == FOOTWEAR_EU_TO_US_MEN[42] == 8.5


def test_eu_to_uk_conversion():
    result = to_canonical_footwear(42, "eu")
    assert result["uk"] == FOOTWEAR_EU_TO_UK[42] == 8


def test_us_back_to_eu():
    # US 8.5 men's corresponds to EU 42.
    result = to_canonical_footwear(8.5, "us")
    assert result["eu"] == 42
    assert result["uk"] == 8


def test_uk_back_to_eu():
    # UK 8 corresponds to EU 42.
    result = to_canonical_footwear(8, "uk")
    assert result["eu"] == 42
    assert result["us"] == 8.5


def test_nearest_match_for_unlisted_us_size():
    # US 7 (men's) maps cleanly to EU 40.
    result = to_canonical_footwear(7, "us")
    assert result["eu"] == 40


def test_clothing_alpha_to_numeric():
    assert clothing_to_canonical("M") == 40
    assert clothing_to_canonical("xl") == 44
    assert clothing_to_canonical("XS") == 36
    assert clothing_to_canonical("unknown") is None
