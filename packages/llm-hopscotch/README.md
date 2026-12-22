# llm-hopscotch

[LLM](https://llm.datasette.io/) plugin for chat models served by [Hopscotch](https://hopscotchlabs.ai), an OpenAI-compatible LLM router.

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

Documentation: https://docs.hopscotchlabs.ai

## Development

```bash
cd llm-hopscotch
uv run pytest
```
