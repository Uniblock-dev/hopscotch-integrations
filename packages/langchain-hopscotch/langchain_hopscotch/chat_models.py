"""Hopscotch chat models."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Self

import openai
from langchain_core.messages import AIMessageChunk
from langchain_core.utils import from_env, secret_from_env
from langchain_openai.chat_models.base import BaseChatOpenAI
from pydantic import ConfigDict, Field, SecretStr, model_validator

from langchain_hopscotch._version import __version__

if TYPE_CHECKING:
    from langchain_core.language_models.chat_models import LangSmithParams
    from langchain_core.outputs import ChatGenerationChunk, ChatResult

DEFAULT_API_BASE = "https://api.hopscotchlabs.ai/v1"
DEFAULT_MODEL = "z-ai/glm-5.3"


class ChatHopscotch(BaseChatOpenAI):
    r"""Hopscotch chat model integration.

    Hopscotch exposes an OpenAI-compatible Chat Completions API. Model ids use
    the `provider/model` form returned by `GET /v1/models`, for example
    `z-ai/glm-5.3`.

    Setup:
        Install `langchain-hopscotch` and set the `HOPSCOTCH_API_KEY`
        environment variable.

        ```bash
        pip install -U langchain-hopscotch
        export HOPSCOTCH_API_KEY="your-api-key"
        ```

    Key init args (completion params):
        model:
            Name of the model to use, e.g. `"z-ai/glm-5.3"`.
        temperature:
            Sampling temperature.
        max_tokens:
            Max number of tokens to generate.

    Key init args (client params):
        timeout:
            Timeout for requests.
        max_retries:
            Max number of retries.
        api_key:
            Hopscotch API key. If not passed in, read from env var
            `HOPSCOTCH_API_KEY`.
        base_url:
            Base URL for API requests. Defaults to `HOPSCOTCH_API_BASE` if set,
            otherwise `https://api.hopscotchlabs.ai/v1`.

    Instantiate:
        ```python
        from langchain_hopscotch import ChatHopscotch

        model = ChatHopscotch(model="z-ai/glm-5.3", max_tokens=256)
        ```

    Invoke:
        ```python
        model.invoke("Say hi.")
        ```

    Stream:
        ```python
        for chunk in model.stream("Say hi."):
            print(chunk.text, end="")
        ```

    Tool calling:
        ```python
        from pydantic import BaseModel, Field


        class GetWeather(BaseModel):
            '''Get the current weather in a given location.'''

            location: str = Field(..., description="City and state, e.g. Boston, MA")


        model_with_tools = model.bind_tools([GetWeather])
        model_with_tools.invoke("What is the weather in Boston?").tool_calls
        ```

    Structured output:
        ```python
        class Joke(BaseModel):
            '''A joke.'''

            setup: str
            punchline: str


        model.with_structured_output(Joke).invoke("Tell me a joke about cats")
        ```

        The default method is `"function_calling"`, which works with any model
        that supports tool calling.

    Reasoning:
        Models that return `reasoning_content` (for example GLM models) have it
        surfaced in `AIMessage.additional_kwargs["reasoning_content"]`.
    """

    model_name: str = Field(default=DEFAULT_MODEL, alias="model")
    """Model id, in `provider/model` form."""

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

    # Redeclared without aliases so `api_key` and `base_url` only populate the
    # Hopscotch fields above.
    openai_api_key: SecretStr | None = None
    openai_api_base: str | None = None

    model_config = ConfigDict(populate_by_name=True)

    @property
    def lc_secrets(self) -> dict[str, str]:
        """A map of constructor argument names to secret ids."""
        return {"api_key": "HOPSCOTCH_API_KEY"}

    @classmethod
    def get_lc_namespace(cls) -> list[str]:
        """Get the namespace of the LangChain object."""
        return ["langchain_hopscotch", "chat_models"]

    @property
    def lc_attributes(self) -> dict[str, Any]:
        """List of attribute names that should be included in the serialized kwargs."""
        attributes: dict[str, Any] = {}
        if self.api_base != DEFAULT_API_BASE:
            attributes["api_base"] = self.api_base
        return attributes

    @classmethod
    def is_lc_serializable(cls) -> bool:
        """Return whether this model can be serialized by LangChain."""
        return True

    @property
    def _llm_type(self) -> str:
        """Return type of chat model."""
        return "hopscotch-chat"

    def _get_ls_params(
        self,
        stop: list[str] | None = None,
        **kwargs: Any,
    ) -> LangSmithParams:
        ls_params = super()._get_ls_params(stop=stop, **kwargs)
        ls_params["ls_provider"] = "hopscotch"
        return ls_params

    @model_validator(mode="after")
    def _set_hopscotch_version(self) -> Self:
        """Record the package version in metadata.

        Named uniquely so it does not replace the parent class validator.
        """
        self._add_version("langchain-hopscotch", __version__)
        return self

    @model_validator(mode="after")
    def validate_environment(self) -> Self:
        """Validate the API key and build the OpenAI clients."""
        if self.n is not None and self.n < 1:
            msg = "n must be at least 1."
            raise ValueError(msg)
        if self.n is not None and self.n > 1 and self.streaming:
            msg = "n must be 1 when streaming."
            raise ValueError(msg)
        if self.api_base == DEFAULT_API_BASE and not (
            self.api_key and self.api_key.get_secret_value()
        ):
            msg = "If using the default api base, HOPSCOTCH_API_KEY must be set."
            raise ValueError(msg)

        # Hopscotch reports token usage on streamed responses when asked.
        if self.stream_usage is None:
            self.stream_usage = True

        client_params: dict = {
            k: v
            for k, v in {
                "api_key": self.api_key.get_secret_value() if self.api_key else None,
                "base_url": self.api_base,
                "timeout": self.request_timeout,
                "max_retries": self.max_retries,
                "default_headers": self.default_headers,
                "default_query": self.default_query,
            }.items()
            if v is not None
        }

        if not self.client:
            sync_specific: dict = {"http_client": self.http_client}
            self.root_client = openai.OpenAI(**client_params, **sync_specific)
            self.client = self.root_client.chat.completions
        if not self.async_client:
            async_specific: dict = {"http_client": self.http_async_client}
            self.root_async_client = openai.AsyncOpenAI(
                **client_params, **async_specific
            )
            self.async_client = self.root_async_client.chat.completions
        return self

    def _use_responses_api(self, payload: dict) -> bool:
        """Always use Chat Completions; it is the endpoint every model supports."""
        return False

    def _create_chat_result(
        self,
        response: dict | openai.BaseModel,
        generation_info: dict | None = None,
    ) -> ChatResult:
        rtn = super()._create_chat_result(response, generation_info)

        if isinstance(response, openai.BaseModel):
            choices = getattr(response, "choices", None)
            reasoning = None
            if choices:
                message = choices[0].message
                reasoning = getattr(message, "reasoning_content", None)
                if reasoning is None and isinstance(message.model_extra, dict):
                    reasoning = message.model_extra.get("reasoning_content")
            if reasoning:
                rtn.generations[0].message.additional_kwargs["reasoning_content"] = (
                    reasoning
                )
        return rtn

    def _convert_chunk_to_generation_chunk(
        self,
        chunk: dict,
        default_chunk_class: type,
        base_generation_info: dict | None,
    ) -> ChatGenerationChunk | None:
        generation_chunk = super()._convert_chunk_to_generation_chunk(
            chunk,
            default_chunk_class,
            base_generation_info,
        )
        if (
            generation_chunk
            and isinstance(generation_chunk.message, AIMessageChunk)
            and (choices := chunk.get("choices"))
        ):
            reasoning = (choices[0].get("delta") or {}).get("reasoning_content")
            if reasoning:
                generation_chunk.message.additional_kwargs["reasoning_content"] = (
                    reasoning
                )
        return generation_chunk
