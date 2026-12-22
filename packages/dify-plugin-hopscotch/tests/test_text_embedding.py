"""Unit tests run offline. Live tests run when HOPSCOTCH_API_KEY is set."""

import json
import math
import os
from pathlib import Path

import pytest
import requests
import yaml
from dify_plugin.core.utils.class_loader import load_multi_subclasses_from_source
from dify_plugin.entities.model import EmbeddingInputType, ModelPropertyKey, ModelType
from dify_plugin.errors.model import CredentialsValidateFailedError
from dify_plugin.interfaces.model.ai_model import AIModel
from dify_plugin.interfaces.model.large_language_model import LargeLanguageModel
from dify_plugin.interfaces.model.text_embedding_model import TextEmbeddingModel

from models.text_embedding.text_embedding import (
    DEFAULT_ENDPOINT,
    HopscotchTextEmbeddingModel,
    with_embedding_defaults,
)

ROOT = Path(__file__).resolve().parent.parent
MODEL = os.environ.get("HOPSCOTCH_TEST_EMBEDDING_MODEL", "cohere/embed-english-v3.0")
KNOWN_DIMS = {
    "cohere/embed-english-v3.0": 1024,
    "deepinfra/bge-m3": 1024,
    "google-aistudio/gemini-embedding-001": 3072,
}


def make_embedder() -> HopscotchTextEmbeddingModel:
    return HopscotchTextEmbeddingModel(model_schemas=[])


class FakeResponse:
    def __init__(self, payload: dict, status_code: int = 200):
        self.payload = payload
        self.status_code = status_code

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise requests.HTTPError(f"{self.status_code}")

    def json(self) -> dict:
        return self.payload

    def close(self) -> None:
        pass


def test_defaults():
    merged = with_embedding_defaults({"api_key": "k"})
    assert merged["endpoint_url"] == DEFAULT_ENDPOINT
    assert merged["context_size"] == "512"
    assert merged["max_chunks"] == "96"
    assert merged["api_key"] == "k"


def test_defaults_keep_user_values():
    merged = with_embedding_defaults(
        {"endpoint_url": "https://example.test/v1/", "max_chunks": "10"}
    )
    assert merged["endpoint_url"] == "https://example.test/v1"
    assert merged["max_chunks"] == "10"


def test_schema_batches():
    schema = make_embedder().get_customizable_model_schema(MODEL, {"api_key": "k"})
    assert schema.model == MODEL
    assert schema.model_type == ModelType.TEXT_EMBEDDING
    assert schema.model_properties[ModelPropertyKey.CONTEXT_SIZE] == 512
    assert schema.model_properties[ModelPropertyKey.MAX_CHUNKS] == 96


def test_invoke_batches_and_orders(monkeypatch):
    calls = []

    def fake_post(url, headers, data, timeout):
        body = json.loads(data)
        calls.append((url, headers, body))
        rows = [
            {"index": i, "embedding": [float(len(calls)), float(i)]}
            for i in range(len(body["input"]))
        ]
        return FakeResponse(
            {"data": list(reversed(rows)), "usage": {"total_tokens": 3}}
        )

    monkeypatch.setattr(requests, "post", fake_post)
    result = make_embedder().invoke(
        MODEL, {"api_key": "k", "max_chunks": "2"}, ["a", "b", "c"]
    )
    assert result.embeddings == [[1.0, 0.0], [1.0, 1.0], [2.0, 0.0]]
    assert result.usage.total_tokens == 6
    assert [c[0] for c in calls] == [DEFAULT_ENDPOINT + "/embeddings"] * 2
    assert calls[0][1]["Authorization"] == "Bearer k"
    assert [c[2]["input"] for c in calls] == [["a", "b"], ["c"]]
    assert all(c[2]["model"] == MODEL for c in calls)
    assert all(c[2]["encoding_format"] == "float" for c in calls)


def test_validate_credentials_rejects_error(monkeypatch):
    monkeypatch.setattr(
        requests,
        "post",
        lambda **kwargs: FakeResponse({"error": {"message": "bad"}}, 401),
    )
    with pytest.raises(CredentialsValidateFailedError):
        make_embedder().validate_credentials(MODEL, {"api_key": "bad"})


def test_provider_yaml_declares_embedding():
    provider = yaml.safe_load((ROOT / "provider" / "hopscotch.yaml").read_text())
    manifest = yaml.safe_load((ROOT / "manifest.yaml").read_text())
    assert "text-embedding" in provider["supported_model_types"]
    assert manifest["resource"]["permission"]["model"]["text_embedding"] is True
    embedding_fields = {
        f["variable"]
        for f in provider["model_credential_schema"]["credential_form_schemas"]
        if {"variable": "__model_type", "value": "text-embedding"}
        in (f.get("show_on") or [])
    }
    assert embedding_fields == {"context_size", "max_chunks"}


def test_model_sources_resolve_like_the_plugin_runtime():
    # Mirrors PluginRegistration._resolve_model_providers: every AIModel subclass
    # in each model source is mapped by model_type, and the last one wins.
    provider = yaml.safe_load((ROOT / "provider" / "hopscotch.yaml").read_text())
    models = {}
    for source in provider["extra"]["python"]["model_sources"]:
        classes = load_multi_subclasses_from_source(
            module_name=source.removesuffix(".py").replace("/", "."),
            script_path=str(ROOT / source),
            parent_type=AIModel,
        )
        for cls in classes:
            if cls not in (LargeLanguageModel, TextEmbeddingModel):
                models[cls.model_type] = cls
    assert models[ModelType.LLM].__name__ == "HopscotchLargeLanguageModel"
    assert models[ModelType.TEXT_EMBEDDING].__name__ == "HopscotchTextEmbeddingModel"


live = pytest.mark.skipif(
    not os.environ.get("HOPSCOTCH_API_KEY"), reason="HOPSCOTCH_API_KEY not set"
)


def creds() -> dict:
    return {"api_key": os.environ["HOPSCOTCH_API_KEY"]}


def cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))


@live
def test_live_validate_credentials():
    make_embedder().validate_credentials(MODEL, creds())


@live
def test_live_validate_credentials_rejects_bad_key():
    with pytest.raises(CredentialsValidateFailedError):
        make_embedder().validate_credentials(MODEL, {"api_key": "not-a-real-key"})


@live
def test_live_embed_documents_and_query():
    embedder = make_embedder()
    docs = embedder.invoke(
        MODEL,
        creds(),
        ["The cat sat on the mat.", "Interest rates rose by a quarter point."],
        input_type=EmbeddingInputType.DOCUMENT,
    )
    query = embedder.invoke(
        MODEL, creds(), ["Where did the cat sit?"], input_type=EmbeddingInputType.QUERY
    )
    q = query.embeddings[0]
    sims = [cosine(q, d) for d in docs.embeddings]
    print(
        f"dims {len(q)}, cos(query, cat)={sims[0]:.3f}, cos(query, rates)={sims[1]:.3f}"
    )
    assert len(docs.embeddings) == 2
    assert len(q) == KNOWN_DIMS.get(MODEL, len(q))
    assert all(len(d) == len(q) for d in docs.embeddings)
    assert sims[0] > sims[1]
    # google-aistudio/gemini-embedding-001 reports zero usage tokens.
    if MODEL.startswith("cohere/"):
        assert docs.usage.total_tokens > 0


@live
def test_live_batch_over_max_chunks():
    result = make_embedder().invoke(MODEL, creds(), [f"text {i}" for i in range(100)])
    assert len(result.embeddings) == 100
