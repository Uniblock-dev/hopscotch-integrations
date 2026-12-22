import json
import time
from pathlib import Path

import click
import httpx
import llm
from llm.default_plugins.openai_models import AsyncChat, Chat

API_BASE = "https://api.hopscotchlabs.ai/v1"
MODELS_URL = API_BASE + "/models"
EMBEDDINGS_URL = API_BASE + "/embeddings"
KEY_ALIAS = "hopscotch"
KEY_ENV_VAR = "HOPSCOTCH_API_KEY"
CACHE_TIMEOUT = 3600
# Texts per /v1/embeddings request. Cohere models accept at most 96.
EMBEDDING_BATCH_SIZE = 96
# Registered when there is no key, or the model list cannot be fetched.
FALLBACK_EMBEDDING_MODELS = [
    "cohere/embed-english-v3.0",
    "cohere/embed-multilingual-v3.0",
    "deepinfra/bge-m3",
    "deepinfra/Qwen3-Embedding-8B",
    "google-aistudio/gemini-embedding-001",
]


class DownloadError(Exception):
    pass


def _cache_path():
    return llm.user_dir() / "hopscotch_models.json"


def fetch_cached_json(url, path, cache_timeout, key):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)

    if path.is_file() and time.time() - path.stat().st_mtime < cache_timeout:
        with open(path) as file:
            return json.load(file)

    try:
        response = httpx.get(
            url,
            headers={"Authorization": f"Bearer {key}"},
            follow_redirects=True,
            timeout=30,
        )
        response.raise_for_status()
        data = response.json()
        with open(path, "w") as file:
            json.dump(data, file)
        return data
    except httpx.HTTPError:
        if path.is_file():
            with open(path) as file:
                return json.load(file)
        raise DownloadError(
            f"Failed to download data and no cache is available at {path}"
        )


def _get_model_listing(key, skip_cache=False):
    data = fetch_cached_json(
        url=MODELS_URL,
        path=_cache_path(),
        cache_timeout=0 if skip_cache else CACHE_TIMEOUT,
        key=key,
    )
    return data["data"]


def get_hopscotch_models(key, skip_cache=False):
    return [m for m in _get_model_listing(key, skip_cache) if _is_chat_model(m)]


def get_hopscotch_embedding_models(key, skip_cache=False):
    return [m for m in _get_model_listing(key, skip_cache) if _is_embedding_model(m)]


def _details(model_definition):
    return model_definition.get("uniblock") or {}


def _capability(model_definition, name):
    return (_details(model_definition).get("capabilities") or {}).get(name)


def _is_chat_model(model_definition):
    families = _details(model_definition).get("endpoint_families")
    if families is None:
        # Minimal listings without endpoint metadata: assume chat.
        return True
    return "chat_completions" in families


def _is_embedding_model(model_definition):
    return "embeddings" in (_details(model_definition).get("endpoint_families") or [])


def get_supports_images(model_definition):
    if _capability(model_definition, "vision") == "yes":
        return True
    return "image" in (_details(model_definition).get("modalities_in") or [])


def get_supports_tools(model_definition):
    # Most models report "unknown"; only rule tools out when explicitly "no".
    return _capability(model_definition, "tools") != "no"


def get_supports_schema(model_definition):
    return _capability(model_definition, "json_mode") == "yes"


class HopscotchChat(Chat):
    needs_key = KEY_ALIAS
    key_env_var = KEY_ENV_VAR

    def __str__(self):
        return f"Hopscotch: {self.model_id}"


class HopscotchAsyncChat(AsyncChat):
    needs_key = KEY_ALIAS
    key_env_var = KEY_ENV_VAR

    def __str__(self):
        return f"Hopscotch: {self.model_id}"


class HopscotchEmbedding(llm.EmbeddingModel):
    needs_key = KEY_ALIAS
    key_env_var = KEY_ENV_VAR
    batch_size = EMBEDDING_BATCH_SIZE

    def __init__(self, model_id, model_name, dimensions=None):
        self.model_id = model_id
        self.model_name = model_name
        self.dimensions = dimensions

    def embed_batch(self, items, *, key=None):
        # Older LLM releases call embed_batch(items) and set self.key instead.
        key = key or self.get_key()
        body = {
            "model": self.model_name,
            "input": list(items),
            "encoding_format": "float",
        }
        if self.dimensions:
            body["dimensions"] = self.dimensions
        response = httpx.post(
            EMBEDDINGS_URL,
            json=body,
            headers={"Authorization": f"Bearer {key}"},
            timeout=60,
        )
        if response.is_error:
            raise llm.ModelError(
                f"Hopscotch embeddings request failed ({response.status_code}): "
                f"{response.text}"
            )
        data = sorted(response.json()["data"], key=lambda item: item["index"])
        return ([float(x) for x in item["embedding"]] for item in data)

    def __str__(self):
        return f"Hopscotch: {self.model_id}"


@llm.hookimpl
def register_embedding_models(register):
    names = FALLBACK_EMBEDDING_MODELS
    key = llm.get_key("", KEY_ALIAS, KEY_ENV_VAR)
    if key:
        try:
            names = [m["id"] for m in get_hopscotch_embedding_models(key)] or names
        except DownloadError:
            pass
    for name in names:
        register(HopscotchEmbedding(f"hopscotch/{name}", name))


@llm.hookimpl
def register_models(register):
    # Only do this if the Hopscotch key is set
    key = llm.get_key("", KEY_ALIAS, KEY_ENV_VAR)
    if not key:
        return
    try:
        models = get_hopscotch_models(key)
    except DownloadError:
        return
    for model_definition in models:
        kwargs = dict(
            model_id="hopscotch/{}".format(model_definition["id"]),
            model_name=model_definition["id"],
            vision=get_supports_images(model_definition),
            supports_schema=get_supports_schema(model_definition),
            supports_tools=get_supports_tools(model_definition),
            api_base=API_BASE,
        )
        register(HopscotchChat(**kwargs), HopscotchAsyncChat(**kwargs))


@llm.hookimpl
def register_commands(cli):
    @cli.group()
    def hopscotch():
        "Commands relating to the llm-hopscotch plugin"

    @hopscotch.command()
    @click.option("json_", "--json", is_flag=True, help="Output as JSON")
    @click.option("--key", help="API key to use")
    def models(json_, key):
        "List Hopscotch chat models"
        key = llm.get_key(key, KEY_ALIAS, KEY_ENV_VAR)
        all_models = get_hopscotch_models(key)
        if json_:
            click.echo(json.dumps(all_models, indent=2))
            return
        for model in all_models:
            details = _details(model)
            bits = [f"- id: hopscotch/{model['id']}"]
            if details.get("display_name"):
                bits.append(f"  name: {details['display_name']}")
            if details.get("context_window_tokens"):
                bits.append(f"  context_length: {details['context_window_tokens']:,}")
            bits.append(f"  supports_tools: {get_supports_tools(model)}")
            bits.append(f"  supports_schema: {get_supports_schema(model)}")
            bits.append(f"  vision: {get_supports_images(model)}")
            click.echo("\n".join(bits) + "\n")

    @hopscotch.command()
    @click.option("--key", help="API key to use")
    def refresh(key):
        "Refresh the cached list of Hopscotch models"
        key = llm.get_key(key, KEY_ALIAS, KEY_ENV_VAR)
        before = {m["id"] for m in get_hopscotch_models(key)}
        after = {m["id"] for m in get_hopscotch_models(key, skip_cache=True)}
        added = after - before
        removed = before - after
        if added:
            click.echo(
                "Added models: " + ", ".join("hopscotch/" + m for m in sorted(added)),
                err=True,
            )
        if removed:
            click.echo(
                "Removed models: "
                + ", ".join("hopscotch/" + m for m in sorted(removed)),
                err=True,
            )
        if not added and not removed:
            click.echo("No changes", err=True)
