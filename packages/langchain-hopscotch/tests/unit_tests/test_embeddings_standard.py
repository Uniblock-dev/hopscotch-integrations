"""Standard LangChain embeddings interface tests."""

from langchain_core.embeddings import Embeddings
from langchain_tests.unit_tests import EmbeddingsUnitTests

from langchain_hopscotch import HopscotchEmbeddings

MODEL_NAME = "cohere/embed-english-v3.0"


class TestHopscotchEmbeddingsStandard(EmbeddingsUnitTests):
    @property
    def embeddings_class(self) -> type[Embeddings]:
        return HopscotchEmbeddings

    @property
    def embedding_model_params(self) -> dict:
        return {"model": MODEL_NAME, "api_key": "test-api-key"}

    @property
    def init_from_env_params(self) -> tuple[dict, dict, dict]:
        return (
            {
                "HOPSCOTCH_API_KEY": "api_key",
                "HOPSCOTCH_API_BASE": "https://base.example.com/v1",
            },
            {"model": MODEL_NAME},
            {
                "api_key": "api_key",
                "api_base": "https://base.example.com/v1",
            },
        )
