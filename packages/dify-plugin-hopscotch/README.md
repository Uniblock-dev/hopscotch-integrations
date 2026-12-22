# Hopscotch plugin for Dify

A model-provider plugin that connects Dify to Hopscotch, an OpenAI-compatible
LLM router, at `https://api.hopscotchlabs.ai/v1`. It covers chat models (LLM)
with streaming and tool calls. It does not provide embeddings or other model
types.

Source repository: https://github.com/Uniblock-dev/hopscotch-integrations/tree/main/packages/dify-plugin-hopscotch

## Setup

1. Get an API key at https://platform.hopscotchlabs.ai/keys.
2. In Dify, open **Settings > Model Provider**, find **Hopscotch** and click
   **Add Model**.
3. Enter:
   - **Model Name**: a model id from the Hopscotch catalog, as
     `provider/model`, for example `z-ai/glm-5.3`. The live list is at
     `https://api.hopscotchlabs.ai/v1/models`.
   - **API Key**: your Hopscotch API key.
   - Leave **API Base URL** at `https://api.hopscotchlabs.ai/v1`.
4. Optional: set the model context size, the max tokens bound, whether the
   model takes tool calls (default on) and whether it accepts images.

Add one entry per model you want to use.

## Requirements

- Dify 1.0.0 or newer.
- Network access from the plugin to `api.hopscotchlabs.ai`.

## Development

```bash
uv venv -p 3.12 .venv
uv pip install -p .venv -r requirements.txt pytest pyyaml
.venv/bin/python -m pytest tests           # unit tests
HOPSCOTCH_API_KEY=... .venv/bin/python -m pytest -s tests   # adds live tests
dify plugin package .                      # builds hopscotch.difypkg
```

## Docs

https://docs.hopscotchlabs.ai

## License

MIT
