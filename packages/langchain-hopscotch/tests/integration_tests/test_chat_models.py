"""Live tests for `ChatHopscotch`. Require HOPSCOTCH_API_KEY."""

from __future__ import annotations

from langchain_core.messages import AIMessage, AIMessageChunk
from pydantic import BaseModel, Field

from langchain_hopscotch import ChatHopscotch

MODEL_NAME = "z-ai/glm-5.3"
# GLM spends tokens on reasoning before answering, so leave room for both.
MAX_TOKENS = 256


def _model() -> ChatHopscotch:
    return ChatHopscotch(model=MODEL_NAME, max_tokens=MAX_TOKENS, temperature=0)


class GetWeather(BaseModel):
    """Get the current weather in a given location."""

    location: str = Field(..., description="City name, e.g. Boston")


class Answer(BaseModel):
    """An answer to an arithmetic question."""

    value: int = Field(..., description="The numeric answer")


def test_invoke() -> None:
    result = _model().invoke("Say hi in one word.")
    assert isinstance(result, AIMessage)
    assert isinstance(result.content, str)
    assert result.content
    assert result.usage_metadata is not None
    assert result.usage_metadata["total_tokens"] > 0
    assert result.additional_kwargs.get("reasoning_content")


def test_stream() -> None:
    full: AIMessageChunk | None = None
    for chunk in _model().stream("Say hi in one word."):
        assert isinstance(chunk, AIMessageChunk)
        full = chunk if full is None else full + chunk
    assert full is not None
    assert full.text
    assert full.usage_metadata is not None
    assert full.usage_metadata["total_tokens"] > 0


def test_bind_tools() -> None:
    llm = _model().bind_tools([GetWeather], tool_choice="GetWeather")
    result = llm.invoke("What is the weather in Boston?")
    assert isinstance(result, AIMessage)
    assert len(result.tool_calls) == 1
    call = result.tool_calls[0]
    assert call["name"] == "GetWeather"
    assert "boston" in call["args"]["location"].lower()


def test_with_structured_output() -> None:
    structured = _model().with_structured_output(Answer)
    result = structured.invoke("What is 2 + 3?")
    assert isinstance(result, Answer)
    assert result.value == 5
