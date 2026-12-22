"""Hopscotch LLM on top of Dify's OpenAI-compatible implementation."""

from __future__ import annotations

from collections.abc import Generator
from typing import Any

from dify_plugin.entities.model import AIModelEntity
from dify_plugin.entities.model.llm import LLMResult
from dify_plugin.entities.model.message import PromptMessage, PromptMessageTool
from dify_plugin.interfaces.model.openai_compatible.llm import (
    OAICompatLargeLanguageModel,
)

DEFAULT_ENDPOINT = "https://api.hopscotchlabs.ai/v1"


def with_defaults(credentials: dict | None) -> dict[str, Any]:
    """Fill in what the OpenAI-compatible base class expects but the form may leave empty."""
    merged: dict[str, Any] = dict(credentials or {})
    merged["endpoint_url"] = str(merged.get("endpoint_url") or DEFAULT_ENDPOINT).rstrip(
        "/"
    )
    merged["mode"] = "chat"
    merged["context_size"] = str(merged.get("context_size") or "128000")
    merged["max_tokens_to_sample"] = str(merged.get("max_tokens_to_sample") or "8192")
    merged["function_calling_type"] = merged.get("function_calling_type") or "tool_call"
    merged["stream_function_calling"] = (
        "supported"
        if merged["function_calling_type"] == "tool_call"
        else "not_supported"
    )
    merged["vision_support"] = merged.get("vision_support") or "not_support"
    # Some models reason before answering; leave room for a short reply when validating.
    merged.setdefault("validate_credentials_max_tokens", 256)
    return merged


class HopscotchLargeLanguageModel(OAICompatLargeLanguageModel):
    def _invoke(
        self,
        model: str,
        credentials: dict,
        prompt_messages: list[PromptMessage],
        model_parameters: dict,
        tools: list[PromptMessageTool] | None = None,
        stop: list[str] | None = None,
        stream: bool = True,
        user: str | None = None,
    ) -> LLMResult | Generator:
        return super()._invoke(
            model,
            with_defaults(credentials),
            prompt_messages,
            model_parameters,
            tools,
            stop,
            stream,
            user,
        )

    def validate_credentials(self, model: str, credentials: dict) -> None:
        super().validate_credentials(model, with_defaults(credentials))

    def get_customizable_model_schema(
        self, model: str, credentials: dict
    ) -> AIModelEntity:
        return super().get_customizable_model_schema(model, with_defaults(credentials))

    def get_num_tokens(
        self,
        model: str,
        credentials: dict,
        prompt_messages: list[PromptMessage],
        tools: list[PromptMessageTool] | None = None,
    ) -> int:
        return super().get_num_tokens(
            model, with_defaults(credentials), prompt_messages, tools
        )
