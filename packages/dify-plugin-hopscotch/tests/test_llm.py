"""Unit tests run offline. Live tests run when HOPSCOTCH_API_KEY is set."""

import os
from pathlib import Path

import pytest
import yaml
from dify_plugin.entities.model import ModelFeature
from dify_plugin.entities.model.llm import LLMResultChunk
from dify_plugin.entities.model.message import (
    PromptMessageTool,
    SystemPromptMessage,
    UserPromptMessage,
)

from models.llm.llm import DEFAULT_ENDPOINT, HopscotchLargeLanguageModel, with_defaults

ROOT = Path(__file__).resolve().parent.parent
MODEL = os.environ.get("HOPSCOTCH_TEST_MODEL", "z-ai/glm-5.3")


def make_llm() -> HopscotchLargeLanguageModel:
    return HopscotchLargeLanguageModel(model_schemas=[])


def test_defaults_fill_endpoint_mode_and_tools():
    merged = with_defaults({"api_key": "k"})
    assert merged["endpoint_url"] == DEFAULT_ENDPOINT
    assert merged["mode"] == "chat"
    assert merged["function_calling_type"] == "tool_call"
    assert merged["stream_function_calling"] == "supported"
    assert merged["api_key"] == "k"


def test_defaults_keep_user_values():
    merged = with_defaults(
        {
            "endpoint_url": "https://example.test/v1/",
            "context_size": "32000",
            "function_calling_type": "no_call",
        }
    )
    assert merged["endpoint_url"] == "https://example.test/v1"
    assert merged["context_size"] == "32000"
    assert merged["stream_function_calling"] == "not_supported"


def test_schema_declares_tool_calls():
    schema = make_llm().get_customizable_model_schema(MODEL, {"api_key": "k"})
    assert schema.model == MODEL
    assert ModelFeature.MULTI_TOOL_CALL in (schema.features or [])
    assert ModelFeature.STREAM_TOOL_CALL in (schema.features or [])
    assert ModelFeature.VISION not in (schema.features or [])


def test_yaml_files_reference_each_other():
    manifest = yaml.safe_load((ROOT / "manifest.yaml").read_text())
    provider = yaml.safe_load((ROOT / manifest["plugins"]["models"][0]).read_text())
    assert manifest["network"]["domains"] == ["api.hopscotchlabs.ai"]
    assert provider["provider"] == manifest["name"]
    for source in [
        provider["extra"]["python"]["provider_source"],
        *provider["extra"]["python"]["model_sources"],
    ]:
        assert (ROOT / source).is_file()
    assert (ROOT / "_assets" / manifest["icon"]).is_file()
    assert (ROOT / manifest["privacy"]).is_file()


live = pytest.mark.skipif(
    not os.environ.get("HOPSCOTCH_API_KEY"), reason="HOPSCOTCH_API_KEY not set"
)


def creds() -> dict:
    return {"api_key": os.environ["HOPSCOTCH_API_KEY"]}


@live
def test_live_validate_credentials():
    make_llm().validate_credentials(MODEL, creds())


@live
def test_live_chat():
    chunks = list(
        make_llm().invoke(
            MODEL,
            creds(),
            [UserPromptMessage(content="Reply with the single word: pong")],
            {"max_tokens": 256},
            stream=False,
        )
    )
    text = "".join(
        c.delta.message.content or "" for c in chunks if isinstance(c, LLMResultChunk)
    )
    print("chat:", repr(text))
    assert "pong" in text.lower()


@live
def test_live_stream():
    chunks = list(
        make_llm().invoke(
            MODEL,
            creds(),
            [
                SystemPromptMessage(content="Answer briefly."),
                UserPromptMessage(content="Count from 1 to 5, comma separated."),
            ],
            {"max_tokens": 256},
            stream=True,
        )
    )
    text = "".join(
        c.delta.message.content or "" for c in chunks if isinstance(c, LLMResultChunk)
    )
    print(f"stream: {len(chunks)} chunks ->", repr(text))
    assert len(chunks) > 1
    assert "5" in text


@live
def test_live_tool_call():
    tool = PromptMessageTool(
        name="get_weather",
        description="Get the weather for a city",
        parameters={
            "type": "object",
            "properties": {"city": {"type": "string"}},
            "required": ["city"],
        },
    )
    chunks = list(
        make_llm().invoke(
            MODEL,
            creds(),
            [UserPromptMessage(content="What is the weather in Paris? Use the tool.")],
            {"max_tokens": 256},
            tools=[tool],
            stream=True,
        )
    )
    calls = [call for c in chunks for call in (c.delta.message.tool_calls or [])]
    print("tool calls:", [(c.function.name, c.function.arguments) for c in calls])
    assert calls and calls[0].function.name == "get_weather"
    assert "Paris" in calls[0].function.arguments
