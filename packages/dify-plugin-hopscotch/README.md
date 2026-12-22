# Hopscotch plugin for Dify

A model-provider plugin that connects Dify to Hopscotch, an OpenAI-compatible
LLM router, at `https://api.hopscotchlabs.ai/v1`. It covers chat models (LLM)
with streaming and tool calls, and text embedding models through
`/v1/embeddings`. It does not provide rerank, speech or other model types.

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

### Text embedding models

Choose **Text Embedding** as the model type when you add the model, and enter
an embedding model id, for example `cohere/embed-english-v3.0` (1024
dimensions), `deepinfra/bge-m3` (1024) or
`google-aistudio/gemini-embedding-001` (3072). Embedding models are the
entries in `/v1/models` whose `uniblock.endpoint_families` contains
`embeddings`.

- **Max tokens per text** (default 512): longer texts are cut to this length
  before they are sent. 512 matches the Cohere v3 models; raise it for models
  with a longer input, such as `deepinfra/bge-m3`.
- **Max texts per request** (default 96): Dify sends texts in batches of this
  size. 96 is the most the Cohere models accept.

## Requirements

- Dify 1.0.0 or newer.
- Network access from the plugin to `api.hopscotchlabs.ai`.

## Development

```bash
uv venv -p 3.12 .venv
uv pip install -p .venv -r requirements.txt pytest pyyaml
.venv/bin/python -m pytest tests           # unit tests
HOPSCOTCH_API_KEY=... .venv/bin/python -m pytest -s tests   # adds live tests
# live embedding tests use cohere/embed-english-v3.0; set
# HOPSCOTCH_TEST_EMBEDDING_MODEL to try another model
dify plugin package .                      # builds hopscotch.difypkg
```

## Docs

https://docs.hopscotchlabs.ai

## License

MIT
