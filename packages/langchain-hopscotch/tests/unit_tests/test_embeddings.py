"""Unit tests for `HopscotchEmbeddings`."""

from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from openai.types import CreateEmbeddingResponse, Embedding
from openai.types.create_embedding_response import Usage

from langchain_hopscotch import HopscotchEmbeddings
from langchain_hopscotch.chat_models import DEFAULT_API_BASE
from langchain_hopscotch.embeddings import DEFAULT_EMBEDDING_MODEL


@pytest.fixture(autouse=True)
def _clear_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HOPSCOTCH_API_BASE", raising=False)


def _response(inputs: list[str], dims: int = 3) -> CreateEmbeddingResponse:
    # Return items out of order to check that results follow `index`.
    items = [
        Embedding(index=i, embedding=[float(i)] * dims, object="embedding")
        for i in range(len(inputs))
    ]
    return CreateEmbeddingResponse(
        data=list(reversed(items)),
        model=DEFAULT_EMBEDDING_MODEL,
        object="list",
        usage=Usage(prompt_tokens=1, total_tokens=1),
    )


def _fake_create(**kwargs: Any) -> CreateEmbeddingResponse:
    return _response(kwargs["input"])


def test_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")
    emb = HopscotchEmbeddings()
    assert emb.model == DEFAULT_EMBEDDING_MODEL == "cohere/embed-english-v3.0"
    assert emb.api_base == DEFAULT_API_BASE
    assert emb.chunk_size == 96
    assert emb.dimensions is None


def test_missing_key_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HOPSCOTCH_API_KEY", raising=False)
    with pytest.raises(ValueError, match="HOPSCOTCH_API_KEY must be set"):
        HopscotchEmbeddings()


def test_base_url_alias() -> None:
    emb = HopscotchEmbeddings(api_key="k", base_url="http://localhost:8080/v1")  # type: ignore[arg-type]
    assert emb.api_base == "http://localhost:8080/v1"


def test_bad_chunk_size() -> None:
    with pytest.raises(ValueError, match="chunk_size"):
        HopscotchEmbeddings(api_key="k", chunk_size=0)  # type: ignore[arg-type]


def test_api_key_is_secret() -> None:
    emb = HopscotchEmbeddings(api_key="secret-value")  # type: ignore[arg-type]
    assert "secret-value" not in repr(emb)
    assert "secret-value" not in str(emb.model_dump())


def test_embed_documents_batches_and_orders() -> None:
    emb = HopscotchEmbeddings(api_key="k", chunk_size=2)  # type: ignore[arg-type]
    create = MagicMock(side_effect=_fake_create)
    emb.client = MagicMock(create=create)

    vectors = emb.embed_documents(["a", "b", "c"])

    assert vectors == [[0.0] * 3, [1.0] * 3, [0.0] * 3]
    assert [c.kwargs["input"] for c in create.call_args_list] == [["a", "b"], ["c"]]
    for call in create.call_args_list:
        assert call.kwargs["model"] == DEFAULT_EMBEDDING_MODEL
        assert "dimensions" not in call.kwargs


def test_embed_documents_empty() -> None:
    emb = HopscotchEmbeddings(api_key="k")  # type: ignore[arg-type]
    emb.client = MagicMock()
    assert emb.embed_documents([]) == []
    emb.client.create.assert_not_called()


def test_embed_query_sends_dimensions_and_kwargs() -> None:
    emb = HopscotchEmbeddings(
        api_key="k",  # type: ignore[arg-type]
        model="deepinfra/bge-m3",
        dimensions=256,
        model_kwargs={"user": "u1"},
    )
    create = MagicMock(side_effect=_fake_create)
    emb.client = MagicMock(create=create)

    assert emb.embed_query("hello") == [0.0] * 3
    create.assert_called_once_with(
        input=["hello"], model="deepinfra/bge-m3", dimensions=256, user="u1"
    )


async def test_async_embed() -> None:
    emb = HopscotchEmbeddings(api_key="k", chunk_size=1)  # type: ignore[arg-type]
    create = AsyncMock(side_effect=_fake_create)
    emb.async_client = MagicMock(create=create)

    assert await emb.aembed_documents(["a", "b"]) == [[0.0] * 3, [0.0] * 3]
    assert await emb.aembed_query("q") == [0.0] * 3
    assert create.await_count == 3


def test_clients_use_base_url() -> None:
    emb = HopscotchEmbeddings(api_key="k", base_url="https://base.example.com/v1")  # type: ignore[arg-type]
    assert str(emb.client._client.base_url).rstrip("/") == "https://base.example.com/v1"
