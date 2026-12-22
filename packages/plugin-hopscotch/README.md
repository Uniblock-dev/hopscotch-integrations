# @hopscotchlabs/plugin-hopscotch

An [elizaOS](https://github.com/elizaOS/eliza) plugin for Hopscotch, an
OpenAI-compatible LLM router. It registers `TEXT_SMALL` and `TEXT_LARGE`
handlers with streaming and native tool calls, and `TEXT_EMBEDDING` and
`TEXT_EMBEDDING_BATCH` handlers that call Hopscotch's `/v1/embeddings`.

## Install

```bash
eliza plugins install @hopscotchlabs/plugin-hopscotch
```

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `HOPSCOTCH_API_KEY` | Yes | - | Hopscotch API key, from https://platform.hopscotchlabs.ai/keys |
| `HOPSCOTCH_BASE_URL` | No | `https://api.hopscotchlabs.ai/v1` | API base URL |
| `HOPSCOTCH_SMALL_MODEL` | No | `z-ai/glm-5.3` | Model id for `TEXT_SMALL` |
| `HOPSCOTCH_LARGE_MODEL` | No | `z-ai/glm-5.3` | Model id for `TEXT_LARGE` |
| `HOPSCOTCH_EMBEDDING_MODEL` | No | `cohere/embed-english-v3.0` | Model id for `TEXT_EMBEDDING` and `TEXT_EMBEDDING_BATCH` |
| `HOPSCOTCH_EMBEDDING_DIMENSIONS` | No | `1024` | Output size of the embedding model; must match it |
| `HOPSCOTCH_BROWSER_BASE_URL` | No | - | Proxy base URL for browser builds (no key in the browser) |
| `HOPSCOTCH_EXPERIMENTAL_TELEMETRY` | No | `false` | Set `true` to enable AI SDK telemetry |

Model ids are `provider/model`. The live list is at
`https://api.hopscotchlabs.ai/v1/models`. The plugin auto-enables when
`HOPSCOTCH_API_KEY` is set.

## Embeddings

The embedding handlers send text to `POST /v1/embeddings` with
`HOPSCOTCH_EMBEDDING_MODEL`. Embedding models in the models list have
`embeddings` in `uniblock.endpoint_families`, for example
`cohere/embed-english-v3.0` (1024 dimensions), `deepinfra/bge-m3` (1024)
and `google-aistudio/gemini-embedding-001` (3072).

`HOPSCOTCH_EMBEDDING_DIMENSIONS` sizes the agent's vector store, so set it
to the output size of the model you pick. It must be one of 384, 512, 768,
1024, 1536, 2048 or 3072. A response of a different size throws an error
that names the size to use. Changing the model or size on an existing
agent needs a fresh vector store.

If another plugin also registers `TEXT_EMBEDDING`, set
`ELIZA_EMBEDDING_PROVIDER=hopscotch` to use this one.

## Usage

```ts
import { AgentRuntime, ModelType } from "@elizaos/core";
import hopscotchPlugin from "@hopscotchlabs/plugin-hopscotch";

const runtime = new AgentRuntime({ character, plugins: [hopscotchPlugin] });

const text = await runtime.useModel(ModelType.TEXT_LARGE, {
  prompt: "Write a haiku about routers.",
});

const embedding = await runtime.useModel(ModelType.TEXT_EMBEDDING, {
  text: "sunny day at the beach",
});
```

## Development

```bash
bun install
bun run build
bun run test        # unit tests, no network
bun run lint:check
bun run test:live   # real AgentRuntime against the live API, needs HOPSCOTCH_API_KEY
```

## Docs

https://docs.hopscotchlabs.ai
