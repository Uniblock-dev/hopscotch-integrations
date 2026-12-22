"""Hopscotch text embedding on top of Dify's OpenAI-compatible implementation."""

from __future__ import annotations

from typing import Any

from dify_plugin.entities.model import (
    AIModelEntity,
    EmbeddingInputType,
    ModelPropertyKey,
)
from dify_plugin.entities.model.text_embedding import TextEmbeddingResult
from dify_plugin.interfaces.model.openai_compatible.text_embedding import (
    OAICompatEmbeddingModel,
)

DEFAULT_ENDPOINT = "https://api.hopscotchlabs.ai/v1"
# Cohere v3 embedding models take up to 512 tokens per text and 96 texts per request.
DEFAULT_CONTEXT_SIZE = "512"
DEFAULT_MAX_CHUNKS = "96"


def with_embedding_defaults(credentials: dict | None) -> dict[str, Any]:
    """Fill in what the OpenAI-compatible base class expects but the form may leave empty."""
    merged: dict[str, Any] = dict(credentials or {})
    merged["endpoint_url"] = str(merged.get("endpoint_url") or DEFAULT_ENDPOINT).rstrip(
        "/"
    )
    merged["context_size"] = str(merged.get("context_size") or DEFAULT_CONTEXT_SIZE)
    merged["max_chunks"] = str(merged.get("max_chunks") or DEFAULT_MAX_CHUNKS)
    return merged


class HopscotchTextEmbeddingModel(OAICompatEmbeddingModel):
    def _invoke(
        self,
        model: str,
        credentials: dict,
        texts: list[str],
        user: str | None = None,
        input_type: EmbeddingInputType = EmbeddingInputType.DOCUMENT,
    ) -> TextEmbeddingResult:
        return super()._invoke(
            model, with_embedding_defaults(credentials), texts, user, input_type
        )

    def validate_credentials(self, model: str, credentials: dict) -> None:
        super().validate_credentials(model, with_embedding_defaults(credentials))

    def get_customizable_model_schema(
        self, model: str, credentials: dict
    ) -> AIModelEntity:
        merged = with_embedding_defaults(credentials)
        entity = super().get_customizable_model_schema(model, merged)
        # The base class sends one text per request; Hopscotch takes batches.
        entity.model_properties[ModelPropertyKey.MAX_CHUNKS] = int(merged["max_chunks"])
        return entity

    def get_num_tokens(
        self, model: str, credentials: dict, texts: list[str]
    ) -> list[int]:
        return super().get_num_tokens(
            model, with_embedding_defaults(credentials), texts
        )
