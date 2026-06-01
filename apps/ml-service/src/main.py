"""FastAPI entry point for the catalog ML service.

Exposes enrichment and deduplication endpoints consumed by the Node.js backend
(or callable directly). The service is designed to run fully on rule-based logic;
the LLM and transformer model are optional enhancements.
"""
from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .models.schemas import (
    EnrichRequest,
    EnrichResponse,
    EnrichmentResult,
    DedupRequest,
    DedupResponse,
    DedupCheckRequest,
    DedupCheckResponse,
)
from .enrichment.enrichment_pipeline import enrich_products
from .dedup.dedup_pipeline import find_duplicates, check_duplicate
from .dedup.embedding_matcher import model_available
from .enrichment.llm_fallback import is_enabled as llm_enabled

logging.basicConfig(level=logging.INFO)

app = FastAPI(
    title="Rubick Catalog ML Service",
    description="Rule-based enrichment + multi-stage deduplication",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/ml/enrich", response_model=EnrichResponse)
async def enrich(request: EnrichRequest) -> EnrichResponse:
    """Enrich one or many products (rule engine first, LLM fallback if needed)."""
    products = [p.model_dump() for p in request.products]
    results = await enrich_products(products)
    return EnrichResponse(results=[EnrichmentResult(**r) for r in results])


@app.post("/api/ml/dedup", response_model=DedupResponse)
async def dedup(request: DedupRequest) -> DedupResponse:
    """Find duplicate product pairs within a batch."""
    products = [p.model_dump() for p in request.products]
    matches = find_duplicates(products)
    return DedupResponse(matches=matches)


@app.post("/api/ml/dedup/check", response_model=DedupCheckResponse)
async def dedup_check(request: DedupCheckRequest) -> DedupCheckResponse:
    """Check whether two specific products are duplicates."""
    decision = check_duplicate(
        request.product_a.model_dump(), request.product_b.model_dump()
    )
    return DedupCheckResponse(
        is_match=decision["is_match"],
        confidence=decision["confidence"],
        method=decision["method"],
        fuzzy_score=decision["fuzzy_score"],
        embedding_score=decision.get("embedding_score"),
    )


@app.get("/api/ml/health")
async def health() -> dict:
    """Liveness probe + capability report (which optional models are active)."""
    return {
        "status": "healthy",
        "rule_engine": "ok",
        "embedding_model": "loaded" if model_available() else "fallback_lexical",
        "llm_fallback": "enabled" if llm_enabled() else "disabled",
    }
