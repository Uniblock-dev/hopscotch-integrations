import json
import time

import httpx
import httpx2
import llm
import pytest
from click.testing import CliRunner
from llm.cli import cli

import llm_hopscotch
from llm_hopscotch import HopscotchAsyncChat, HopscotchChat

MODELS_URL = "https://api.hopscotchlabs.ai/v1/models"
CHAT_URL = "https://api.hopscotchlabs.ai/v1/chat/completions"

MODELS = {
    "object": "list",
    "data": [
        {
            "id": "z-ai/glm-5.3",
            "object": "model",
            "uniblock": {
                "display_name": "GLM-5.3",
                "context_window_tokens": 1000000,
                "endpoint_families": ["chat_completions"],
                "modalities_in": ["text"],
                "capabilities": {"tools": "unknown", "json_mode": "unknown"},
            },
        },
        {
            "id": "example/vision-model",
            "object": "model",
            "uniblock": {
                "endpoint_families": ["chat_completions", "responses"],
                "modalities_in": ["text", "image"],
                "capabilities": {"tools": "yes", "json_mode": "yes"},
            },
        },
        {
            "id": "example/no-tools",
            "object": "model",
            "uniblock": {
                "endpoint_families": ["chat_completions"],
                "capabilities": {"tools": "no"},
            },
        },
        {
            "id": "example/embedder",
            "object": "model",
            "uniblock": {"endpoint_families": ["embeddings"]},
        },
    ],
}


def chat_response(content="Hi there", tool_calls=None):
    message = {"role": "assistant", "content": content}
    if tool_calls:
        message["tool_calls"] = tool_calls
    return {
        "id": "chatcmpl-1",
        "object": "chat.completion",
        "created": 1,
        "model": "z-ai/glm-5.3",
        "choices": [
            {
                "index": 0,
                "finish_reason": "tool_calls" if tool_calls else "stop",
                "message": message,
            }
        ],
        "usage": {"prompt_tokens": 5, "completion_tokens": 3, "total_tokens": 8},
    }


def sse(chunks):
    body = "".join(f"data: {json.dumps(c)}\n\n" for c in chunks) + "data: [DONE]\n\n"
    return body.encode()


def stream_chunks():
    base = {
        "id": "c1",
        "object": "chat.completion.chunk",
        "created": 1,
        "model": "glm-5.3",
    }
    return [
        {
            **base,
            "choices": [
                {"index": 0, "delta": {"role": "assistant", "reasoning_content": "hmm"}}
            ],
        },
        {**base, "choices": [{"index": 0, "delta": {"content": "Hi"}}]},
        {**base, "choices": [{"index": 0, "delta": {"content": " there"}}]},
        {
            **base,
            "choices": [
                {"index": 0, "finish_reason": "stop", "delta": {"content": ""}}
            ],
            "usage": {"prompt_tokens": 5, "completion_tokens": 3, "total_tokens": 8},
        },
    ]


class ChatMock:
    """Records chat requests made by the openai client and replies with canned
    responses. The openai client uses httpx2, which pytest-httpx does not patch."""

    def __init__(self):
        self.requests = []
        self.responses = []

    def add_json(self, data):
        self.responses.append(httpx2.Response(200, json=data))

    def add_sse(self, body):
        self.responses.append(
            httpx2.Response(
                200, content=body, headers={"content-type": "text/event-stream"}
            )
        )

    def handler(self, request):
        self.requests.append(request)
        assert str(request.url) == CHAT_URL
        return self.responses.pop(0)

    def last_body(self):
        return json.loads(self.requests[-1].content)


@pytest.fixture(autouse=True)
def chat_mock(monkeypatch):
    import openai

    mock = ChatMock()
    real_openai = openai.OpenAI

    def fake_openai(**kwargs):
        kwargs["http_client"] = httpx2.Client(
            transport=httpx2.MockTransport(mock.handler)
        )
        return real_openai(**kwargs)

    monkeypatch.setattr(openai, "OpenAI", fake_openai)
    return mock


@pytest.fixture
def mock_models(httpx_mock):
    httpx_mock.add_response(url=MODELS_URL, json=MODELS, is_optional=True)
    return httpx_mock


def test_registers_chat_models_only(mock_models):
    ids = {m.model_id for m in llm.get_models() if isinstance(m, HopscotchChat)}
    assert ids == {
        "hopscotch/z-ai/glm-5.3",
        "hopscotch/example/vision-model",
        "hopscotch/example/no-tools",
    }
    async_model = llm.get_async_model("hopscotch/z-ai/glm-5.3")
    assert isinstance(async_model, HopscotchAsyncChat)


def test_models_request_uses_bearer_key(mock_models):
    llm.get_models()
    request = mock_models.get_request(url=MODELS_URL)
    assert request.headers["Authorization"] == "Bearer test-hopscotch-key"


def test_key_from_llm_keys(monkeypatch, user_path, mock_models):
    monkeypatch.delenv("HOPSCOTCH_API_KEY")
    (user_path / "keys.json").write_text(
        json.dumps({"hopscotch": "stored-key"}), "utf-8"
    )
    model = llm.get_model("hopscotch/z-ai/glm-5.3")
    assert model.get_key() == "stored-key"
    request = mock_models.get_request(url=MODELS_URL)
    assert request.headers["Authorization"] == "Bearer stored-key"


def test_no_key_registers_nothing(monkeypatch, httpx_mock):
    monkeypatch.delenv("HOPSCOTCH_API_KEY")
    ids = [m.model_id for m in llm.get_models()]
    assert not any(i.startswith("hopscotch/") for i in ids)
    assert httpx_mock.get_requests() == []


def test_capability_flags(mock_models):
    glm = llm.get_model("hopscotch/z-ai/glm-5.3")
    vision = llm.get_model("hopscotch/example/vision-model")
    no_tools = llm.get_model("hopscotch/example/no-tools")
    assert glm.supports_tools is True
    assert glm.supports_schema is False
    assert not glm.attachment_types
    assert vision.supports_schema is True
    assert "image/png" in vision.attachment_types
    assert no_tools.supports_tools is False
    assert glm.model_name == "z-ai/glm-5.3"
    assert glm.api_base == "https://api.hopscotchlabs.ai/v1"
    assert str(glm) == "Hopscotch: hopscotch/z-ai/glm-5.3"


def test_models_are_cached(mock_models, user_path):
    llm.get_models()
    llm.get_models()
    assert len(mock_models.get_requests(url=MODELS_URL)) == 1
    assert (user_path / "hopscotch_models.json").exists()


def test_stale_cache_used_when_download_fails(httpx_mock, user_path):
    cache = user_path / "hopscotch_models.json"
    cache.write_text(json.dumps(MODELS), "utf-8")
    old = time.time() - 2 * llm_hopscotch.CACHE_TIMEOUT
    import os

    os.utime(cache, (old, old))
    httpx_mock.add_exception(httpx.ConnectError("offline"), url=MODELS_URL)
    assert llm.get_model("hopscotch/z-ai/glm-5.3")


def test_download_failure_without_cache_registers_nothing(httpx_mock):
    httpx_mock.add_exception(httpx.ConnectError("offline"), url=MODELS_URL)
    ids = [m.model_id for m in llm.get_models()]
    assert not any(i.startswith("hopscotch/") for i in ids)


def test_prompt_non_streaming(mock_models, chat_mock):
    chat_mock.add_json(chat_response())
    model = llm.get_model("hopscotch/z-ai/glm-5.3")
    response = model.prompt("Say hi", stream=False, max_tokens=200)
    assert response.text() == "Hi there"
    request = chat_mock.requests[-1]
    body = chat_mock.last_body()
    assert body["model"] == "z-ai/glm-5.3"
    assert body["max_tokens"] == 200
    assert body["stream"] is False
    assert request.headers["Authorization"] == "Bearer test-hopscotch-key"
    assert response.usage().input == 5


def test_prompt_streaming(mock_models, chat_mock):
    chat_mock.add_sse(sse(stream_chunks()))
    model = llm.get_model("hopscotch/z-ai/glm-5.3")
    response = model.prompt("Say hi")
    assert "".join(response) == "Hi there"
    body = chat_mock.last_body()
    assert body["stream"] is True
    assert response.usage().output == 3


def test_tool_call(mock_models, chat_mock):
    chat_mock.add_json(
        chat_response(
            content=None,
            tool_calls=[
                {
                    "id": "call_1",
                    "type": "function",
                    "function": {"name": "add", "arguments": '{"a": 2, "b": 3}'},
                }
            ],
        )
    )

    def add(a: int, b: int) -> int:
        "Add two numbers"
        return a + b

    model = llm.get_model("hopscotch/z-ai/glm-5.3")
    response = model.prompt("What is 2+3?", tools=[add], stream=False)
    calls = response.tool_calls()
    assert len(calls) == 1
    assert calls[0].name == "add"
    assert calls[0].arguments == {"a": 2, "b": 3}
    body = chat_mock.last_body()
    assert body["tools"][0]["function"]["name"] == "add"


def test_cli_models_command(mock_models):
    result = CliRunner().invoke(cli, ["hopscotch", "models"])
    assert result.exit_code == 0, result.output
    assert "- id: hopscotch/z-ai/glm-5.3" in result.output
    assert "name: GLM-5.3" in result.output
    assert "example/embedder" not in result.output


def test_cli_refresh_command(httpx_mock):
    httpx_mock.add_response(url=MODELS_URL, json=MODELS)
    updated = {
        "object": "list",
        "data": MODELS["data"][:1]
        + [
            {
                "id": "example/new",
                "uniblock": {"endpoint_families": ["chat_completions"]},
            }
        ],
    }
    httpx_mock.add_response(url=MODELS_URL, json=updated)
    result = CliRunner().invoke(cli, ["hopscotch", "refresh"])
    assert result.exit_code == 0, result.output
    out = result.output
    assert "Added models: hopscotch/example/new" in out
    assert (
        "Removed models: hopscotch/example/no-tools, hopscotch/example/vision-model"
        in out
    )


EMBEDDINGS_URL = "https://api.hopscotchlabs.ai/v1/embeddings"


def embedding_response(inputs, dims=3):
    # Out of order on purpose: results must follow "index".
    data = [
        {"object": "embedding", "index": i, "embedding": [float(i)] * dims}
        for i in range(len(inputs))
    ]
    return {"object": "list", "data": list(reversed(data)), "model": "m"}


def add_embedding_responses(httpx_mock):
    def callback(request):
        body = json.loads(request.content)
        return httpx.Response(200, json=embedding_response(body["input"]))

    httpx_mock.add_callback(callback, url=EMBEDDINGS_URL, is_reusable=True)


def hopscotch_embedding_ids():
    return {
        m.model_id
        for m in llm.get_embedding_models()
        if isinstance(m, llm_hopscotch.HopscotchEmbedding)
    }


def test_registers_embedding_models_from_listing(mock_models):
    assert hopscotch_embedding_ids() == {"hopscotch/example/embedder"}
    chat_ids = {m.model_id for m in llm.get_models()}
    assert "hopscotch/example/embedder" not in chat_ids


def test_embedding_models_fallback_without_key(monkeypatch, httpx_mock):
    monkeypatch.delenv("HOPSCOTCH_API_KEY")
    assert hopscotch_embedding_ids() == {
        "hopscotch/" + name for name in llm_hopscotch.FALLBACK_EMBEDDING_MODELS
    }
    assert httpx_mock.get_requests() == []


def test_embedding_models_fallback_when_download_fails(httpx_mock):
    httpx_mock.add_exception(
        httpx.ConnectError("offline"), url=MODELS_URL, is_reusable=True
    )
    assert "hopscotch/cohere/embed-english-v3.0" in hopscotch_embedding_ids()


def test_embed_and_embed_multi(mock_models):
    add_embedding_responses(mock_models)
    model = llm.get_embedding_model("hopscotch/example/embedder")
    assert model.embed("hello") == [0.0, 0.0, 0.0]

    vectors = list(model.embed_multi(["a", "b", "c"], batch_size=2))
    assert vectors == [[0.0] * 3, [1.0] * 3, [0.0] * 3]

    requests = [r for r in mock_models.get_requests() if str(r.url) == EMBEDDINGS_URL]
    bodies = [json.loads(r.content) for r in requests]
    assert [b["input"] for b in bodies] == [["hello"], ["a", "b"], ["c"]]
    assert all(b["model"] == "example/embedder" for b in bodies)
    assert all(b["encoding_format"] == "float" for b in bodies)
    assert "dimensions" not in bodies[0]
    assert requests[0].headers["Authorization"] == "Bearer test-hopscotch-key"


def test_embedding_batch_size():
    model = llm_hopscotch.HopscotchEmbedding("hopscotch/x", "x")
    assert model.batch_size == 96


def test_embedding_dimensions(httpx_mock):
    add_embedding_responses(httpx_mock)
    model = llm_hopscotch.HopscotchEmbedding("hopscotch/x", "x", dimensions=256)
    model.embed("hi")
    body = json.loads(httpx_mock.get_requests(url=EMBEDDINGS_URL)[0].content)
    assert body["dimensions"] == 256


def test_embedding_error_is_model_error(httpx_mock):
    httpx_mock.add_response(
        url=EMBEDDINGS_URL, status_code=400, json={"error": {"message": "bad"}}
    )
    model = llm_hopscotch.HopscotchEmbedding("hopscotch/x", "x")
    with pytest.raises(llm.ModelError, match="400"):
        model.embed("hi")


def test_cli_embed(mock_models):
    add_embedding_responses(mock_models)
    result = CliRunner().invoke(
        cli, ["embed", "-m", "hopscotch/example/embedder", "-c", "hello"]
    )
    assert result.exit_code == 0, result.output
    assert json.loads(result.output) == [0.0, 0.0, 0.0]
