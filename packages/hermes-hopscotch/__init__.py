"""Hopscotch provider profile for Hermes Agent, declared through hermes_sdk.

Sends OpenAI Chat Completions requests to https://api.hopscotchlabs.ai/v1 with the
HOPSCOTCH_API_KEY bearer key. The model list comes from GET /v1/models; only rows whose
endpoint_families include chat_completions are offered: the plugin covers chat models only.
"""

from __future__ import annotations

import json
import threading
import urllib.request
from typing import Any

from hermes_sdk import ModelServices, Plugin
from hermes_sdk.providers import ProviderProfile

DEFAULT_BASE_URL = "https://api.hopscotchlabs.ai/v1"
DEFAULT_MODEL = "z-ai/glm-5.3"

# Catalog rows from the last successful fetch, read for context windows.
_lock = threading.Lock()
_models: dict[str, dict[str, Any]] = {}


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Refuse every redirect, so the bearer key never follows one to another origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _open(request: urllib.request.Request, *, timeout: float):
    return urllib.request.build_opener(_NoRedirect).open(request, timeout=timeout)


def chat_models(items: Any) -> dict[str, dict[str, Any]]:
    """Chat-capable rows of a /v1/models payload, keyed by model id."""
    out: dict[str, dict[str, Any]] = {}
    if not isinstance(items, list):
        return out
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str):
            continue
        meta = item.get("uniblock") if isinstance(item.get("uniblock"), dict) else {}
        families = meta.get("endpoint_families")
        if isinstance(families, list) and "chat_completions" not in families:
            continue
        out[item["id"]] = meta
    return out


class HopscotchProfile(ProviderProfile):
    """Live chat-model list and context windows from the Hopscotch catalog."""

    # Set from ModelServices.version when Hermes builds the profile. The API refuses
    # urllib's default Python-urllib User-Agent with a 403.
    user_agent = "HermesAgent"

    def fetch_models(
        self,
        *,
        api_key: str | None = None,
        base_url: str | None = None,
        timeout: float = 8.0,
    ) -> list[str] | None:
        url = (base_url or self.base_url).rstrip("/") + "/models"
        headers = {"Accept": "application/json", "User-Agent": self.user_agent}
        request = urllib.request.Request(url, headers=headers)
        if api_key:
            request.add_header("Authorization", f"Bearer {api_key}")
        try:
            with _open(request, timeout=timeout) as response:
                payload = json.loads(response.read().decode())
        except Exception:
            return None
        items = payload.get("data") if isinstance(payload, dict) else payload
        models = chat_models(items)
        if not models:
            return None
        with _lock:
            _models.clear()
            _models.update(models)
        return sorted(models)

    def get_model_context_length(self, model: str) -> int | None:
        with _lock:
            length = _models.get(model, {}).get("context_window_tokens")
        return length if isinstance(length, int) and length > 0 else None


hopscotch = HopscotchProfile(
    name="hopscotch",
    display_name="Hopscotch",
    description="OpenAI-compatible LLM router with 500+ models at provider rate-card prices.",
    signup_url="https://platform.hopscotchlabs.ai/keys",
    env_vars=("HOPSCOTCH_API_KEY", "HOPSCOTCH_BASE_URL"),
    base_url=DEFAULT_BASE_URL,
    auth_type="api_key",
    default_aux_model="z-ai/glm-5.3-flash",
    fallback_models=(DEFAULT_MODEL, "z-ai/glm-5.3-flash", "anthropic/claude-haiku-5-5", "anthropic/claude-sonnet-5-5"),
)


def build_profile(services: ModelServices) -> HopscotchProfile:
    """The profile Hermes registers, identified as ``HermesAgent/<release>`` to the catalog."""
    hopscotch.user_agent = f"HermesAgent/{services.version}"
    return hopscotch


plugin = Plugin()
plugin.model_provider(build_profile)
