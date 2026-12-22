"""Standard LangChain interface tests, run against the live Hopscotch API."""

from __future__ import annotations

from langchain_core.language_models import BaseChatModel
from langchain_tests.integration_tests import ChatModelIntegrationTests

from langchain_hopscotch import ChatHopscotch

MODEL_NAME = "z-ai/glm-5.3"


class TestChatHopscotchStandard(ChatModelIntegrationTests):
    @property
    def chat_model_class(self) -> type[BaseChatModel]:
        return ChatHopscotch

    @property
    def chat_model_params(self) -> dict:
        return {"model": MODEL_NAME, "temperature": 0}
