"""Standard LangChain interface tests."""

import pytest
from langchain_core.language_models import BaseChatModel
from langchain_tests.unit_tests import ChatModelUnitTests
from syrupy.assertion import SnapshotAssertion
from typing_extensions import override

from langchain_hopscotch import ChatHopscotch

MODEL_NAME = "z-ai/glm-5.3"


class TestChatHopscotchStandard(ChatModelUnitTests):
    @property
    def chat_model_class(self) -> type[BaseChatModel]:
        return ChatHopscotch

    @property
    def chat_model_params(self) -> dict:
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

    @pytest.mark.xfail(
        strict=True,
        reason=(
            "langchain_core.load only deserializes classes on its built-in "
            "allowlist (langchain_core.load.mapping); third-party packages are "
            "not on it, so load() rejects ChatHopscotch. dumpd() works and the "
            "serialized form is covered by the snapshot."
        ),
    )
    @override
    def test_serdes(self, model: BaseChatModel, snapshot: SnapshotAssertion) -> None:
        super().test_serdes(model, snapshot)
