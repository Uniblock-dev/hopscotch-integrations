# llm-hopscotch

[LLM](https://llm.datasette.io/) plugin for chat and embedding models served by [Hopscotch](https://hopscotchlabs.ai), an OpenAI-compatible LLM router.

## Installation

Install this plugin in the same environment as LLM:

```bash
llm install llm-hopscotch
```

## Configuration

You need an API key from https://platform.hopscotchlabs.ai/keys. Store it with:

```bash
llm keys set hopscotch
```

or set the `HOPSCOTCH_API_KEY` environment variable.

## Usage

Models are registered with a `hopscotch/` prefix followed by the Hopscotch model id:

```bash
llm -m hopscotch/z-ai/glm-5.3 "Say hi"
```

List the available chat models:

```bash
llm hopscotch models
llm models -q hopscotch
```

The model list is fetched from `https://api.hopscotchlabs.ai/v1/models` and cached for one hour.
To fetch it again now:

```bash
llm hopscotch refresh
```

Streaming is on by default. Tools work with models that support tool calling:

```bash
llm -m hopscotch/z-ai/glm-5.3 -T llm_version "What version of LLM is this?" --td
```

Some models, such as GLM, reason before they answer and use part of the token budget doing so.
If you set `-o max_tokens`, leave room for that (200 or more).

## Embeddings

Embedding models are registered with the same `hopscotch/` prefix. They are the entries in
`/v1/models` whose `uniblock.endpoint_families` contains `embeddings`. List them with:

```bash
llm embed-models | grep hopscotch
```

Embed a string, or a collection of files:

```bash
llm embed -m hopscotch/cohere/embed-english-v3.0 -c "Say hi"
llm embed-multi docs --files docs '*.md' -m hopscotch/cohere/embed-english-v3.0 --store
llm similar docs -c "how do I set an API key"
```

Without a key, or if the model list cannot be fetched, a short built-in list is registered instead:
`cohere/embed-english-v3.0`, `cohere/embed-multilingual-v3.0`, `deepinfra/bge-m3`,
`deepinfra/Qwen3-Embedding-8B` and `google-aistudio/gemini-embedding-001`. Texts are sent
96 at a time.

Documentation: https://docs.hopscotchlabs.ai

## Development

```bash
cd llm-hopscotch
uv run pytest
```
