"""OpenAI GPT-4o-mini fallback for low-confidence enrichments.

This is *optional*: if ``OPENAI_API_KEY`` is not set (or the call fails) we return
``None`` and the caller keeps the rule-based result. The LLM is only ever invoked
for products where the rule engine was not confident, and is batched to amortise
the request cost.
"""
from __future__ import annotations

import json
import logging
import os
from typing import Any, Optional

logger = logging.getLogger(__name__)

MODEL = "gpt-4o-mini"
MAX_BATCH = 20

SYSTEM_PROMPT = (
    "You are a product catalog normalisation engine. "
    "For each product, extract: standardised_title, brand, category_path "
    "(3 levels: l1, l2, l3), attributes (color as a list, material, gender, size). "
    "Respond ONLY in JSON as an array, one object per input product, in the same "
    "order. Each object: {\"standardised_title\": str, \"brand\": str, "
    "\"category\": {\"l1\": str, \"l2\": str, \"l3\": str}, \"attributes\": "
    "{\"color\": [str], \"material\": str, \"gender\": str, \"size\": str}}."
)


def is_enabled() -> bool:
    """Whether an OpenAI API key is configured."""
    return bool(os.getenv("OPENAI_API_KEY"))


async def enrich_with_llm(products: list[dict[str, Any]]) -> Optional[list[dict]]:
    """Enrich up to ``MAX_BATCH`` products with the LLM.

    Args:
        products: list of dicts each containing at least ``title``.

    Returns:
        A list of enrichment dicts (same order as input), or ``None`` if the LLM
        is disabled or the call fails (caller should fall back to rule output).
    """
    if not is_enabled():
        return None
    if not products:
        return []

    batch = products[:MAX_BATCH]
    user_payload = [
        {"index": i, "title": p.get("title", ""), "known_brand": p.get("brand")}
        for i, p in enumerate(batch)
    ]

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI()
        response = await client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": json.dumps(user_payload)},
            ],
            temperature=0,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content
        parsed = json.loads(content)
        # The model may wrap the array under a key; normalise both shapes.
        if isinstance(parsed, dict):
            for value in parsed.values():
                if isinstance(value, list):
                    return value
            return None
        return parsed if isinstance(parsed, list) else None
    except Exception as exc:  # pragma: no cover - network dependent
        logger.warning("LLM fallback failed (%s); using rule-based results", exc)
        return None
