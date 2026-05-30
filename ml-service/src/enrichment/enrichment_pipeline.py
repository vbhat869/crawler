"""Orchestrates rule-based enrichment with an optional LLM fallback.

Flow per product:
  1. Run the rule engine (always).
  2. Check confidence on critical fields (brand, category, color).
  3. If any critical field < 0.7 AND the LLM is enabled, queue for the LLM.
  4. Merge: LLM overrides only the low-confidence fields.
  5. Return the enriched product, tagged with the method used.
"""
from __future__ import annotations

from typing import Any

from .rule_engine import extract_attributes
from .llm_fallback import enrich_with_llm, is_enabled

CRITICAL_FIELDS = ("brand", "category", "color")
CONFIDENCE_THRESHOLD = 0.7


def _is_low_confidence(rule_result: dict) -> bool:
    """True if any critical field's confidence is below the threshold."""
    conf = rule_result.get("confidence", {})
    return any(conf.get(field, 0.0) < CONFIDENCE_THRESHOLD for field in CRITICAL_FIELDS)


def _merge_llm(rule_result: dict, llm_result: dict) -> dict:
    """Overlay LLM fields onto the rule result for low-confidence fields only."""
    conf = rule_result.get("confidence", {})
    merged = {**rule_result}

    if conf.get("brand", 0.0) < CONFIDENCE_THRESHOLD and llm_result.get("brand"):
        merged["brand"] = llm_result["brand"]
        conf["brand"] = 0.9
    if conf.get("category", 0.0) < CONFIDENCE_THRESHOLD and llm_result.get("category"):
        merged["category"] = {
            "l1": llm_result["category"].get("l1", ""),
            "l2": llm_result["category"].get("l2", ""),
            "l3": llm_result["category"].get("l3", ""),
        }
        conf["category"] = 0.9

    llm_attrs = llm_result.get("attributes", {})
    if conf.get("color", 0.0) < CONFIDENCE_THRESHOLD and llm_attrs.get("color"):
        color = llm_attrs["color"]
        merged["attributes"]["color"] = color if isinstance(color, list) else [color]
        conf["color"] = 0.9

    if llm_result.get("standardised_title"):
        merged["standardised_title"] = llm_result["standardised_title"]

    merged["confidence"] = conf
    merged["enrichment_method"] = "rule+llm"
    return merged


async def enrich_products(products: list[dict[str, Any]]) -> list[dict]:
    """Enrich a batch of products (rule engine, then LLM for low-confidence ones)."""
    rule_results: list[dict] = []
    for product in products:
        result = extract_attributes(product.get("title", ""), product.get("raw_attributes"))
        result["product_id"] = product.get("product_id")
        result["enrichment_method"] = "rule"
        rule_results.append(result)

    # Identify low-confidence products to send to the LLM (if enabled).
    low_idx = [i for i, r in enumerate(rule_results) if _is_low_confidence(r)]
    if low_idx and is_enabled():
        llm_inputs = [
            {"title": products[i].get("title", ""), "brand": rule_results[i].get("brand")}
            for i in low_idx
        ]
        llm_outputs = await enrich_with_llm(llm_inputs)
        if llm_outputs:
            for slot, i in enumerate(low_idx):
                if slot < len(llm_outputs) and isinstance(llm_outputs[slot], dict):
                    rule_results[i] = _merge_llm(rule_results[i], llm_outputs[slot])

    return rule_results


async def enrich_product(product: dict[str, Any]) -> dict:
    """Convenience wrapper to enrich a single product."""
    results = await enrich_products([product])
    return results[0]
