"""Pydantic models for the ML service request/response contracts."""
from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class ProductInput(BaseModel):
    """A raw product as received from a crawler / the backend."""

    product_id: Optional[str] = Field(default=None, description="Stable product id")
    title: str = Field(..., description="Raw, possibly messy product title")
    brand: Optional[str] = Field(default=None, description="Known brand, if any")
    raw_attributes: dict[str, Any] = Field(default_factory=dict)
    category: Optional[dict[str, str]] = None


class CategoryPath(BaseModel):
    """Three-level category path."""

    l1: str
    l2: str = ""
    l3: str = ""


class EnrichedAttributes(BaseModel):
    """Structured attributes extracted from a title."""

    color: list[str] = Field(default_factory=list)
    material: Optional[str] = None
    gender: Optional[str] = None
    size: Optional[str] = None
    size_type: Optional[str] = None


class EnrichmentResult(BaseModel):
    """Output of the enrichment pipeline for one product."""

    product_id: Optional[str] = None
    brand: Optional[str] = None
    standardised_title: str
    category: CategoryPath
    attributes: EnrichedAttributes
    confidence: dict[str, float] = Field(default_factory=dict)
    enrichment_method: str = Field(
        default="rule", description="rule | rule+llm"
    )


class EnrichRequest(BaseModel):
    """Batch enrichment request."""

    products: list[ProductInput]


class EnrichResponse(BaseModel):
    results: list[EnrichmentResult]


class DedupRequest(BaseModel):
    """Find duplicate clusters within a batch of products."""

    products: list[ProductInput]


class DedupMatch(BaseModel):
    """A single detected duplicate relationship."""

    master_id: Optional[str] = None
    duplicate_id: Optional[str] = None
    master_title: str
    duplicate_title: str
    confidence: float
    method: str = Field(description="fuzzy | embedding")


class DedupResponse(BaseModel):
    matches: list[DedupMatch]


class DedupCheckRequest(BaseModel):
    """Check whether two specific products are the same item."""

    product_a: ProductInput
    product_b: ProductInput


class DedupCheckResponse(BaseModel):
    is_match: bool
    confidence: float
    method: str
    fuzzy_score: float
    embedding_score: Optional[float] = None
