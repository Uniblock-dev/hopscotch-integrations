"""Live checks for `HopscotchEmbeddings` beyond the standard suite."""

from __future__ import annotations

import math

from langchain_hopscotch import HopscotchEmbeddings


def _cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))


def test_dimensions_and_similarity() -> None:
    emb = HopscotchEmbeddings(model="cohere/embed-english-v3.0")
    docs = emb.embed_documents(
        ["The cat sat on the mat.", "Interest rates rose by a quarter point."]
    )
    query = emb.embed_query("Where did the cat sit?")
    assert len(docs) == 2
    assert all(len(v) == 1024 for v in [*docs, query])
    assert _cosine(query, docs[0]) > _cosine(query, docs[1])


def test_batches_over_chunk_size() -> None:
    emb = HopscotchEmbeddings(model="cohere/embed-english-v3.0", chunk_size=96)
    vectors = emb.embed_documents([f"text {i}" for i in range(100)])
    assert len(vectors) == 100
