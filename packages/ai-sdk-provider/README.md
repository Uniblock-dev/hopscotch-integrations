# Hopscotch provider for the AI SDK

`@hopscotchlabs/ai-sdk-provider` lets you use [Hopscotch](https://hopscotchlabs.ai) chat and embedding models with the [AI SDK](https://ai-sdk.dev). Hopscotch is an OpenAI-compatible API, and this package is built on `@ai-sdk/openai-compatible`.

## Install

```bash
npm install @hopscotchlabs/ai-sdk-provider ai
```

## Setup

Get an API key at [platform.hopscotchlabs.ai/keys](https://platform.hopscotchlabs.ai/keys) and set it as an environment variable:

```bash
export HOPSCOTCH_API_KEY=...
```

## Usage

```ts
import { hopscotch } from '@hopscotchlabs/ai-sdk-provider';
import { generateText } from 'ai';

const { text } = await generateText({
  model: hopscotch('z-ai/glm-5.3'),
  prompt: 'Write a haiku about routers.',
});
```

Streaming works the same way with `streamText`. Tool calling and structured output (`Output.object`, `generateObject`) are supported.

To configure the provider, use `createHopscotch`:

```ts
import { createHopscotch } from '@hopscotchlabs/ai-sdk-provider';

const hopscotch = createHopscotch({
  apiKey: process.env.HOPSCOTCH_API_KEY, // default
  baseURL: 'https://api.hopscotchlabs.ai/v1', // default
  headers: {}, // optional extra headers
  // fetch: customFetch, // optional
});
```

Model ids use the `provider/model` form, for example `z-ai/glm-5.3`. The full list is at `GET https://api.hopscotchlabs.ai/v1/models`.

`hopscotch(modelId)`, `hopscotch.languageModel(modelId)` and `hopscotch.chatModel(modelId)` all return a chat model.

## Embeddings

`hopscotch.embeddingModel(modelId)` returns an embedding model that calls `POST /v1/embeddings`. Use it with `embed` and `embedMany`:

```ts
import { hopscotch } from '@hopscotchlabs/ai-sdk-provider';
import { embed, embedMany } from 'ai';

const { embedding } = await embed({
  model: hopscotch.embeddingModel('cohere/embed-english-v3.0'),
  value: 'sunny day at the beach',
});

const { embeddings } = await embedMany({
  model: hopscotch.embeddingModel('cohere/embed-english-v3.0'),
  values: ['sunny day at the beach', 'rainy afternoon in the city'],
});
```

Embedding models in `GET https://api.hopscotchlabs.ai/v1/models` list `embeddings` in `uniblock.endpoint_families`. Examples: `cohere/embed-english-v3.0` (1024 dimensions), `deepinfra/bge-m3` (1024 dimensions) and `google-aistudio/gemini-embedding-001` (3072 dimensions). To request a size, pass `providerOptions: { hopscotch: { dimensions: 256 } }`; models that have a fixed size, such as `google-aistudio/gemini-embedding-001`, ignore it.

`imageModel` is not supported and throws `NoSuchModelError`.

## Documentation

See [docs.hopscotchlabs.ai](https://docs.hopscotchlabs.ai).

## Development

```bash
npm install
npm run build
npm test                  # unit tests, mocked fetch
npm run test:live         # live tests, needs HOPSCOTCH_API_KEY
```

## License

MIT
