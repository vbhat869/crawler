"""Tests for the rule-based enrichment engine."""
import pytest

from src.enrichment.rule_engine import extract_attributes


def test_flagship_extraction():
    result = extract_attributes("Nike Air Max 270 React Blk Mesh Unisex Sz 42 Running")
    assert result["brand"] == "Nike"
    assert "Black" in result["attributes"]["color"]
    assert result["attributes"]["material"] == "Mesh"
    assert result["attributes"]["gender"] == "Unisex"
    assert result["attributes"]["size"] == "42"
    assert result["category"]["l1"] == "Footwear"
    assert result["category"]["l3"] == "Running Shoes"
    # The standardised title should be clean and free of size/gender noise.
    assert result["standardised_title"] == "Nike Air Max 270 React Black Mesh"


@pytest.mark.parametrize(
    "title,brand,color",
    [
        ("Adidas Ultraboost 22 Wht Mesh Mens", "Adidas", "White"),
        ("Puma Suede Classic Nvy Leather", "Puma", "Navy"),
        ("Samsung Galaxy S23 Phone Blk", "Samsung", "Black"),
        ("Apple AirPods Pro 2 Earbuds Wht", "Apple", "White"),
        ("Levi's 511 Slim Jeans Blue Denim Men", "Levi's", "Blue"),
        ("Zara Bomber Jacket Grn Polyester", "Zara", "Green"),
        ("Maybelline SuperStay Lipstick Red", "Maybelline", "Red"),
        ("OnePlus 11 5G Mobile Green Glass", "OnePlus", "Green"),
        ("Nike Revolution 6 Running Pnk Women", "Nike", "Pink"),
    ],
)
def test_brand_and_color_extraction(title, brand, color):
    result = extract_attributes(title)
    assert result["brand"] == brand
    assert color in result["attributes"]["color"]


def test_material_extraction():
    assert extract_attributes("Puma Suede Classic Black").get("attributes")["material"] == "Suede"
    assert extract_attributes("H&M Cotton Hoodie Gray")["attributes"]["material"] == "Cotton"


def test_category_classification():
    assert extract_attributes("Apple iPhone 14 Black")["category"]["l1"] == "Electronics"
    assert extract_attributes("Levi's 511 Slim Jeans Blue")["category"]["l1"] == "Clothing"
    assert extract_attributes("Lakme 9to5 Lipstick Red")["category"]["l1"] == "Beauty"


def test_gender_mapping():
    assert extract_attributes("Nike Pegasus Mens Running")["attributes"]["gender"] == "Men"
    assert extract_attributes("Adidas Galaxy Womens Shoes")["attributes"]["gender"] == "Women"


def test_beauty_volume_size():
    result = extract_attributes("Lakme Peach Milk Moisturiser 200ml")
    assert result["attributes"]["size"] == "200ml"
    assert result["attributes"]["size_type"] == "volume"


def test_confidence_scores_present():
    result = extract_attributes("Nike Air Max Black")
    for field in ("brand", "category", "color", "material"):
        assert field in result["confidence"]
        assert 0.0 <= result["confidence"][field] <= 1.0
