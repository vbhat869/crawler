"""Semantic similarity via sentence-transformers, with a lexical fallback.

The transformer model (and its download) is heavy and may be unavailable in a
constrained environment. We therefore lazy-load it on first use and gracefully
fall back to a rapidfuzz-based lexical similarity so the dedup pipeline always
returns a usable signal.
"""
from __future__ import annotations

import logging

import numpy as np

from .fuzzy_matcher import best_fuzzy_score

logger = logging.getLogger(__name__)

_MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"
_model = None
_model_loaded = False
_model_available = False


def _ensure_model():
    """Attempt to load the sentence-transformer model exactly once."""
    global _model, _model_loaded, _model_available
    if _model_loaded:
        return _model
    _model_loaded = True
    try:
        from sentence_transformers import SentenceTransformer

        _model = SentenceTransformer(_MODEL_NAME)
        _model_available = True
        logger.info("Loaded embedding model %s", _MODEL_NAME)
    except Exception as exc:  # pragma: no cover - environment dependent
        _model = None
        _model_available = False
        logger.warning(
            "Embedding model unavailable (%s); falling back to lexical similarity",
            exc,
        )
    return _model


def model_available() -> bool:
    """Whether the transformer model is loaded and usable."""
    _ensure_model()
    return _model_available


def embedding_similarity(text_a: str, text_b: str) -> float:
    """Cosine similarity between two texts in the range 0.0-1.0.

    Uses sentence-transformer embeddings when available; otherwise returns a
    normalised lexical similarity so callers always get a meaningful score.
    """
    model = _ensure_model()
    if model is None:
        return best_fuzzy_score(text_a, text_b) / 100.0

    embeddings = model.encode([text_a, text_b])
    a, b = embeddings[0], embeddings[1]
    denom = np.linalg.norm(a) * np.linalg.norm(b)
    if denom == 0:
        return 0.0
    return float(np.dot(a, b) / denom)
