"""Profile tests. Run inside a Hermes Agent environment that ships hermes_sdk."""

from __future__ import annotations

import importlib.util
import io
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]

pytest.importorskip("hermes_sdk", reason="this Hermes Agent does not ship hermes_sdk")


@pytest.fixture(scope="module")
def plugin():
    spec = importlib.util.spec_from_file_location("hopscotch_plugin", ROOT / "__init__.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules["hopscotch_plugin"] = module
    spec.loader.exec_module(module)
    return module


CATALOG = {
    "object": "list",
    "data": [
        {"id": "z-ai/glm-5.3", "uniblock": {"endpoint_families": ["chat_completions"], "context_window_tokens": 1000000}},
        {"id": "acme/chat-and-responses", "uniblock": {"endpoint_families": ["chat_completions", "responses"]}},
        {"id": "acme/embed", "uniblock": {"endpoint_families": ["embeddings"]}},
        {"id": "acme/image", "uniblock": {"endpoint_families": ["image_generations"]}},
        {"id": "acme/no-metadata"},
        {"not": "a model"},
    ],
}


class _Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_declares_sdk_plugin(plugin):
    from hermes_sdk import Plugin
    from hermes_sdk.providers import ProviderProfile

    assert isinstance(plugin.plugin, Plugin)
    assert plugin.plugin.model_factories == (plugin.build_profile,)
    assert isinstance(plugin.hopscotch, ProviderProfile)


def test_build_profile(plugin):
    profile = plugin.build_profile(SimpleNamespace(version="1.2.3"))
    assert profile is plugin.hopscotch
    assert profile.name == "hopscotch"
    assert profile.display_name == "Hopscotch"
    assert profile.base_url == "https://api.hopscotchlabs.ai/v1"
    assert profile.api_mode == "chat_completions"
    assert profile.auth_type == "api_key"
    assert profile.env_vars == ("HOPSCOTCH_API_KEY", "HOPSCOTCH_BASE_URL")
    assert profile.fallback_models[0] == "z-ai/glm-5.3"
    assert profile.user_agent == "HermesAgent/1.2.3"


def test_hermes_publishes_the_profile(plugin, tmp_path, monkeypatch):
    model_publish = pytest.importorskip("hermes_cli.plugin_sdk.model_publish")
    monkeypatch.setenv("HERMES_HOME", str(tmp_path))
    published = []
    model_publish.publish_profiles(plugin, published.append, read_secret=lambda name: None)
    assert published == [plugin.hopscotch]
    assert plugin.hopscotch.user_agent.startswith("HermesAgent/")


def test_chat_models_filters_non_chat_rows(plugin):
    models = plugin.chat_models(CATALOG["data"])
    assert sorted(models) == ["acme/chat-and-responses", "acme/no-metadata", "z-ai/glm-5.3"]
    assert plugin.chat_models(None) == {}


def test_fetch_models_sends_bearer_and_caches_context(plugin, monkeypatch):
    seen = {}

    def fake_open(request, *, timeout):
        seen["url"] = request.full_url
        seen["auth"] = request.get_header("Authorization")
        seen["ua"] = request.get_header("User-agent")
        return _Response(json.dumps(CATALOG).encode())

    monkeypatch.setattr(plugin, "_open", fake_open)
    plugin.build_profile(SimpleNamespace(version="1.2.3"))
    ids = plugin.hopscotch.fetch_models(api_key="test-key")
    assert ids == ["acme/chat-and-responses", "acme/no-metadata", "z-ai/glm-5.3"]
    assert seen["url"] == "https://api.hopscotchlabs.ai/v1/models"
    assert seen["auth"] == "Bearer test-key"
    assert seen["ua"] == "HermesAgent/1.2.3"
    assert plugin.hopscotch.get_model_context_length("z-ai/glm-5.3") == 1000000
    assert plugin.hopscotch.get_model_context_length("acme/no-metadata") is None


def test_fetch_models_honours_custom_base_url(plugin, monkeypatch):
    seen = {}

    def fake_open(request, *, timeout):
        seen["url"] = request.full_url
        return _Response(json.dumps(CATALOG).encode())

    monkeypatch.setattr(plugin, "_open", fake_open)
    plugin.hopscotch.fetch_models(api_key="k", base_url="https://proxy.example/v1/")
    assert seen["url"] == "https://proxy.example/v1/models"


def test_fetch_models_failure_returns_none(plugin, monkeypatch):
    def boom(request, *, timeout):
        raise OSError("offline")

    monkeypatch.setattr(plugin, "_open", boom)
    assert plugin.hopscotch.fetch_models(api_key="k") is None


def test_redirects_are_refused(plugin):
    handler = plugin._NoRedirect()
    assert handler.redirect_request(None, None, 302, "Found", {}, "https://elsewhere.example/") is None
