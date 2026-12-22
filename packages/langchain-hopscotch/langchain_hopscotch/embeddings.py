"""Hopscotch embedding models."""

from __future__ import annotations

from typing import Any, Self

import openai
from langchain_core.embeddings import Embeddings
from langchain_core.utils import from_env, secret_from_env
from pydantic import BaseModel, ConfigDict, Field, SecretStr, model_validator

from langchain_hopscotch.chat_models import DEFAULT_API_BASE

DEFAULT_EMBEDDING_MODEL = "cohere/embed-english-v3.0"


class HopscotchEmbeddings(BaseModel, Embeddings):
    """Hopscotch embedding model integration.

    Calls the OpenAI-compatible `POST /v1/embeddings` endpoint. Embedding
    models are the entries of `GET /v1/models` whose
    `uniblock.endpoint_families` contains `embeddings`, for example
    `cohere/embed-english-v3.0` (1024 dimensions), `deepinfra/bge-m3`
    (1024 dimensions) and `google-aistudio/gemini-embedding-001`
    (3072 dimensions).

    Setup:
        Install `langchain-hopscotch` and set the `HOPSCOTCH_API_KEY`
        environment variable.

        ```bash
        pip install -U langchain-hopscotch
        export HOPSCOTCH_API_KEY="your-api-key"
        ```

    Key init args:
        model:
            Embedding model id, e.g. `"cohere/embed-english-v3.0"`.
        dimensions:
            Output size, for models that accept one. Models with a fixed
            size, such as `google-aistudio/gemini-embedding-001`, ignore it.
        chunk_size:
            Maximum number of texts sent in one request. Defaults to 96, the
            largest batch every embedding model accepts.
        api_key:
            Hopscotch API key. If not passed in, read from env var
            `HOPSCOTCH_API_KEY`.
        base_url:
            Base URL for API requests. Defaults to `HOPSCOTCH_API_BASE` if set,
            otherwise `https://api.hopscotchlabs.ai/v1`.

    Instantiate:
        ```python
        from langchain_hopscotch import HopscotchEmbeddings

        embeddings = HopscotchEmbeddings(model="cohere/embed-english-v3.0")
        ```

    Embed documents and a query:
        ```python
        vectors = embeddings.embed_documents(["first text", "second text"])
        query_vector = embeddings.embed_query("a question")
        ```

    Async:
        ```python
        vectors = await embeddings.aembed_documents(["first text"])
        query_vector = await embeddings.aembed_query("a question")
        ```
    """

    client: Any = Field(default=None, exclude=True)
    async_client: Any = Field(default=None, exclude=True)

    model: str = DEFAULT_EMBEDDING_MODEL
    """Embedding model id, in `provider/model` form."""

    dimensions: int | None = None
    """Output size, for models that accept one."""

    chunk_size: int = 96
    """Maximum number of texts sent in one request."""

    api_key: SecretStr | None = Field(
        default_factory=secret_from_env("HOPSCOTCH_API_KEY", default=None),
    )
    """Hopscotch API key.

    Automatically read from env variable `HOPSCOTCH_API_KEY` if not provided.
    """

    api_base: str = Field(
        alias="base_url",
        default_factory=from_env("HOPSCOTCH_API_BASE", default=DEFAULT_API_BASE),
    )
    """Base URL for API requests.

    Automatically read from env variable `HOPSCOTCH_API_BASE` if not provided.
    """

    request_timeout: float | None = Field(default=None, alias="timeout")
    """Timeout for requests, in seconds."""

    max_retries: int = 2
    """Maximum number of retries."""

    default_headers: dict[str, str] | None = None
    """Extra headers sent with every request."""

    model_kwargs: dict[str, Any] = Field(default_factory=dict)
    """Extra parameters passed to the embeddings request body."""

    model_config = ConfigDict(
        extra="forbid",
        populate_by_name=True,
        protected_namespaces=(),
    )

    @model_validator(mode="after")
    def validate_environment(self) -> Self:
        """Validate the API key and build the OpenAI clients."""
        if self.chunk_size < 1:
            msg = "chunk_size must be at least 1."
            raise ValueError(msg)
        if self.api_base == DEFAULT_API_BASE and not (
            self.api_key and self.api_key.get_secret_value()
        ):
            msg = "If using the default api base, HOPSCOTCH_API_KEY must be set."
            raise ValueError(msg)

        client_params: dict[str, Any] = {
            k: v
            for k, v in {
                "api_key": self.api_key.get_secret_value() if self.api_key else None,
                "base_url": self.api_base,
                "timeout": self.request_timeout,
                "max_retries": self.max_retries,
                "default_headers": self.default_headers,
            }.items()
            if v is not None
        }
        if not self.client:
            self.client = openai.OpenAI(**client_params).embeddings
        if not self.async_client:
            self.async_client = openai.AsyncOpenAI(**client_params).embeddings
        return self

    def _request_params(self) -> dict[str, Any]:
        params: dict[str, Any] = {"model": self.model, **self.model_kwargs}
        if self.dimensions is not None:
            params["dimensions"] = self.dimensions
        return params

    def _batches(self, texts: list[str]) -> list[list[str]]:
        return [
            texts[i : i + self.chunk_size]
            for i in range(0, len(texts), self.chunk_size)
        ]

    @staticmethod
    def _vectors(response: Any) -> list[list[float]]:
        data = sorted(response.data, key=lambda item: item.index)
        return [list(item.embedding) for item in data]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        """Embed a list of documents.

        Args:
            texts: The texts to embed.

        Returns:
            One embedding per text, in input order.
        """
        vectors: list[list[float]] = []
        for batch in self._batches(texts):
            response = self.client.create(input=batch, **self._request_params())
            vectors.extend(self._vectors(response))
        return vectors

    def embed_query(self, text: str) -> list[float]:
        """Embed a single query text.

        Args:
            text: The text to embed.

        Returns:
            The embedding.
        """
        return self.embed_documents([text])[0]

    async def aembed_documents(self, texts: list[str]) -> list[list[float]]:
        """Embed a list of documents asynchronously.

        Args:
            texts: The texts to embed.

        Returns:
            One embedding per text, in input order.
        """
        vectors: list[list[float]] = []
        for batch in self._batches(texts):
            response = await self.async_client.create(
                input=batch, **self._request_params()
            )
            vectors.extend(self._vectors(response))
        return vectors

    async def aembed_query(self, text: str) -> list[float]:
        """Embed a single query text asynchronously.

        Args:
            text: The text to embed.

        Returns:
            The embedding.
        """
        return (await self.aembed_documents([text]))[0]
