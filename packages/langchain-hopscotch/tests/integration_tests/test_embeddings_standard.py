"""Standard LangChain embeddings tests, run against the live Hopscotch API."""

from __future__ import annotations

from langchain_core.embeddings import Embeddings
from langchain_tests.integration_tests import EmbeddingsIntegrationTests

from langchain_hopscotch import HopscotchEmbeddings

MODEL_NAME = "cohere/embed-english-v3.0"


class TestHopscotchEmbeddingsStandard(EmbeddingsIntegrationTests):
    @property
    def embeddings_class(self) -> type[Embeddings]:
        return HopscotchEmbeddings

    @property
    def embedding_model_params(self) -> dict:
        return {"model": MODEL_NAME}
