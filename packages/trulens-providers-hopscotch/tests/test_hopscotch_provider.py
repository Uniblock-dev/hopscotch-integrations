# pyright: reportMissingImports=false, reportMissingModuleSource=false
import types

import pytest


@pytest.fixture(autouse=True)
def _reset_model_capabilities_cache():
    # Ensure each test starts with a clean capability cache
    from trulens.providers.openai import OpenAI

    OpenAI.clear_model_capabilities_cache()
    yield
    # And leave no residue for other modules
    OpenAI.clear_model_capabilities_cache()


@pytest.fixture
def _no_env(monkeypatch):
    monkeypatch.delenv("HOPSCOTCH_BASE_URL", raising=False)


@pytest.mark.optional
def test_defaults_to_hopscotch(monkeypatch, _no_env):
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")

    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch()

    assert provider.model_engine == "z-ai/glm-5.3"
    assert str(provider.endpoint.client.client.base_url) == (
        "https://api.hopscotchlabs.ai/v1/"
    )
    assert provider.endpoint.client.client.api_key == "test-key"


@pytest.mark.optional
def test_requires_api_key(monkeypatch, _no_env):
    monkeypatch.delenv("HOPSCOTCH_API_KEY", raising=False)

    from trulens.providers.hopscotch import Hopscotch

    with pytest.raises(ValueError, match="HOPSCOTCH_API_KEY"):
        Hopscotch()


@pytest.mark.optional
def test_explicit_api_key(monkeypatch, _no_env):
    monkeypatch.delenv("HOPSCOTCH_API_KEY", raising=False)

    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch(api_key="explicit-key")
    assert provider.endpoint.client.client.api_key == "explicit-key"


@pytest.mark.optional
def test_respects_env_var_base_url(monkeypatch):
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")
    monkeypatch.setenv("HOPSCOTCH_BASE_URL", "https://my-gateway.example/v1")

    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch(model_engine="anthropic/claude-haiku-5-5")

    assert provider.model_engine == "anthropic/claude-haiku-5-5"
    assert str(provider.endpoint.client.client.base_url) == (
        "https://my-gateway.example/v1/"
    )


@pytest.mark.optional
def test_explicit_base_url_overrides_env(monkeypatch):
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")
    monkeypatch.setenv("HOPSCOTCH_BASE_URL", "https://env-gateway.example/v1")

    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch(base_url="https://explicit-gateway.example/v1")

    assert str(provider.endpoint.client.client.base_url) == (
        "https://explicit-gateway.example/v1/"
    )


@pytest.mark.optional
def test_is_openai_provider_with_responses_paths_off(monkeypatch, _no_env):
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")

    from trulens.providers.hopscotch import Hopscotch
    from trulens.providers.openai import OpenAI

    provider = Hopscotch()

    assert isinstance(provider, OpenAI)
    caps = provider._get_capabilities()
    assert caps["responses_api"] is False
    assert caps["structured_outputs"] is False
    assert caps["cfg"] is False


class _DummyChatCompletions:
    def __init__(self, content='{"score": 3, "reason": "matches"}'):
        self.content = content
        self.create_calls: list[dict] = []

    class _Choices:
        def __init__(self, content: str):
            self.message = types.SimpleNamespace(content=content)

    class _Completion:
        def __init__(self, content: str):
            self.choices = [_DummyChatCompletions._Choices(content=content)]

    def create(self, *, messages, **kwargs):  # noqa: ANN001
        self.create_calls.append(dict(kwargs, messages=messages))
        return _DummyChatCompletions._Completion(content=self.content)


class _FailingResponses:
    """Hopscotch must never be sent to the Responses API."""

    def parse(self, **kwargs):  # noqa: ANN003
        raise AssertionError("responses.parse should not be called")

    def create(self, **kwargs):  # noqa: ANN003
        raise AssertionError("responses.create should not be called")


class _DummyChat:
    def __init__(self, completions: _DummyChatCompletions):
        self.completions = completions


class _DummyClient:
    def __init__(self, completions: _DummyChatCompletions):
        self.responses = _FailingResponses()
        self.chat = _DummyChat(completions)


@pytest.mark.optional
def test_relevance_smoke_test(monkeypatch, _no_env):
    """`relevance` -> `generate_score` -> Chat Completions, mocked."""
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")

    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch()

    completions = _DummyChatCompletions()
    provider.endpoint.client = _DummyClient(completions)

    score = provider.relevance("what is a cow?", "A cow is an animal.")

    assert score == pytest.approx(1.0)
    assert len(completions.create_calls) == 1
    assert completions.create_calls[0]["model"] == "z-ai/glm-5.3"


@pytest.mark.optional
def test_relevance_with_cot_reasons_mocked(monkeypatch, _no_env):
    monkeypatch.setenv("HOPSCOTCH_API_KEY", "test-key")

    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch(model_engine="anthropic/claude-haiku-5-5")
    completions = _DummyChatCompletions(
        content='{"score": 0, "criteria": "c", "supporting_evidence": "unrelated"}'
    )
    provider.endpoint.client = _DummyClient(completions)

    score, meta = provider.relevance_with_cot_reasons(
        "what is a cow?", "Bananas are yellow."
    )

    assert score == pytest.approx(0.0)
    assert "reason" in meta
    assert completions.create_calls[0]["model"] == "anthropic/claude-haiku-5-5"
