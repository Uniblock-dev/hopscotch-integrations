"""Unit tests for `ChatHopscotch`."""

from __future__ import annotations

import pytest
from langchain_core.load import dumpd
from openai.types import CompletionUsage
from openai.types.chat import ChatCompletion, ChatCompletionMessage
from openai.types.chat.chat_completion import Choice

from langchain_hopscotch import ChatHopscotch
from langchain_hopscotch.chat_models import DEFAULT_API_BASE, DEFAULT_MODEL


@pytest.fixture(autouse=True)
def _clear_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HOPSCOTCH_API_BASE", raising=False)


def test_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")
    llm = ChatHopscotch()
    assert llm.model_name == DEFAULT_MODEL
    assert llm.api_base == DEFAULT_API_BASE
    assert llm._llm_type == "hopscotch-chat"
    assert str(llm.root_client.base_url).rstrip("/") == DEFAULT_API_BASE
    assert llm.stream_usage is True


def test_missing_key_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("HOPSCOTCH_API_KEY", raising=False)
    with pytest.raises(ValueError, match="HOPSCOTCH_API_KEY"):
        ChatHopscotch()


def test_base_url_alias() -> None:
    llm = ChatHopscotch(api_key="k", base_url="http://localhost:9999/v1")  # type: ignore[arg-type]
    assert llm.api_base == "http://localhost:9999/v1"


def test_lc_secrets_and_serialization() -> None:
    llm = ChatHopscotch(api_key="secret-value")  # type: ignore[arg-type]
    assert llm.lc_secrets == {"api_key": "HOPSCOTCH_API_KEY"}
    dumped = dumpd(llm)
    assert dumped["kwargs"]["api_key"] == {
        "lc": 1,
        "type": "secret",
        "id": ["HOPSCOTCH_API_KEY"],
    }
    assert "secret-value" not in str(dumped)


def test_ls_params() -> None:
    llm = ChatHopscotch(api_key="k")  # type: ignore[arg-type]
    params = llm._get_ls_params()
    assert params["ls_provider"] == "hopscotch"
    assert params["ls_model_name"] == DEFAULT_MODEL


def test_never_uses_responses_api() -> None:
    llm = ChatHopscotch(api_key="k", use_responses_api=True)  # type: ignore[arg-type]
    assert llm._use_responses_api({"reasoning": {"effort": "low"}}) is False


def test_reasoning_content_in_result() -> None:
    llm = ChatHopscotch(api_key="k")  # type: ignore[arg-type]
    message = ChatCompletionMessage(role="assistant", content="Hi")
    message.reasoning_content = "thinking"  # type: ignore[attr-defined]
    response = ChatCompletion(
        id="1",
        created=0,
        model=DEFAULT_MODEL,
        object="chat.completion",
        choices=[Choice(index=0, finish_reason="stop", message=message)],
        usage=CompletionUsage(prompt_tokens=3, completion_tokens=2, total_tokens=5),
    )
    result = llm._create_chat_result(response)
    msg = result.generations[0].message
    assert msg.content == "Hi"
    assert msg.additional_kwargs["reasoning_content"] == "thinking"


def test_reasoning_content_in_stream_chunk() -> None:
    from langchain_core.messages import AIMessageChunk

    llm = ChatHopscotch(api_key="k")  # type: ignore[arg-type]
    chunk = {
        "id": "1",
        "model": DEFAULT_MODEL,
        "choices": [
            {"index": 0, "delta": {"role": "assistant", "reasoning_content": "hmm"}}
        ],
    }
    gen = llm._convert_chunk_to_generation_chunk(chunk, AIMessageChunk, {})
    assert gen is not None
    assert gen.message.additional_kwargs["reasoning_content"] == "hmm"
