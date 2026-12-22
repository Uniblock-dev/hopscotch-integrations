import logging
import os
from typing import ClassVar, Optional

from trulens.providers.openai import provider as openai_provider

logger = logging.getLogger(__name__)

_DEFAULT_BASE_URL = "https://api.hopscotchlabs.ai/v1"

# Hopscotch serves every chat model on Chat Completions; only some models are
# also offered on the Responses API. Pin the Responses-based paths off so the
# OpenAI provider goes straight to Chat Completions instead of probing.
_CHAT_COMPLETIONS_ONLY = {
    "responses_api": False,
    "structured_outputs": False,
    "cfg": False,
}


class Hopscotch(openai_provider.OpenAI):
    """Out of the box feedback functions calling models through
    [Hopscotch](https://hopscotchlabs.ai).

    Hopscotch is an OpenAI-compatible LLM router. Models use a
    provider-prefixed id (e.g. `z-ai/glm-5.3`) behind a single base URL, so one
    feedback provider can evaluate with many models. This provider wires the
    Hopscotch endpoint and API key (`HOPSCOTCH_API_KEY`) into the OpenAI
    provider, which is reused.

    All requests go through the Chat Completions API, which every Hopscotch
    chat model supports. The Responses API paths the OpenAI provider would
    otherwise probe (structured outputs, grammar-constrained generation) are
    turned off; scores are parsed from the chat reply as with other
    Chat Completions providers.

    !!! warning
        _Hopscotch_ does not expose the _OpenAI_ moderation endpoint, so the
        `moderation_*` feedback functions will not work through this provider.

    Create a Hopscotch Provider with out of the box feedback functions.

    Example:
        ```python
        from trulens.providers.hopscotch import Hopscotch

        # Uses HOPSCOTCH_API_KEY and the default model z-ai/glm-5.3.
        provider = Hopscotch()
        ```

        Pick a different model by its provider-prefixed id, as listed by
        `GET https://api.hopscotchlabs.ai/v1/models`:

        ```python
        provider = Hopscotch(model_engine="anthropic/claude-haiku-5-5")
        ```

    Args:
        model_engine: The Hopscotch model id to use, e.g. `z-ai/glm-5.3`.
            Defaults to `z-ai/glm-5.3`.

        base_url: The Hopscotch OpenAI-compatible base URL. Defaults to the
            `HOPSCOTCH_BASE_URL` environment variable if set, otherwise
            `https://api.hopscotchlabs.ai/v1`.

        api_key: The Hopscotch API key. Defaults to the `HOPSCOTCH_API_KEY`
            environment variable. Must be set either here or in the
            environment.

        **kwargs: Additional arguments to pass to the
            [OpenAIEndpoint][trulens.providers.openai.endpoint.OpenAIEndpoint]
            which are then passed to
            [OpenAIClient][trulens.providers.openai.endpoint.OpenAIClient]
            and finally to the OpenAI client.
    """

    DEFAULT_MODEL_ENGINE: ClassVar[str] = "z-ai/glm-5.3"

    def __init__(
        self,
        *args,
        model_engine: Optional[str] = None,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
        **kwargs: dict,
    ):
        if model_engine is None:
            model_engine = self.DEFAULT_MODEL_ENGINE

        if base_url is None:
            base_url = os.environ.get("HOPSCOTCH_BASE_URL", _DEFAULT_BASE_URL)

        if api_key is None:
            api_key = os.environ.get("HOPSCOTCH_API_KEY")
            if not api_key:
                raise ValueError(
                    "HOPSCOTCH_API_KEY must be set in the environment or "
                    "passed as `api_key` to the Hopscotch provider."
                )

        super().__init__(
            *args,
            model_engine=model_engine,
            base_url=base_url,
            api_key=api_key,
            **kwargs,
        )

    def _get_capabilities(self):
        return {**super()._get_capabilities(), **_CHAT_COMPLETIONS_ONLY}
