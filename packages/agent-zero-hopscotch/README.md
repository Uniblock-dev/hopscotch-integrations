# Hopscotch Provider for Agent Zero

Adds [Hopscotch](https://hopscotchlabs.ai) as a chat provider in Agent Zero. Hopscotch is an
OpenAI-compatible LLM router with 500+ models at provider rate-card prices. Requests go to
`https://api.hopscotchlabs.ai/v1` as OpenAI Chat Completions.

## Install

Install from the Agent Zero plugin index, or manually:

```bash
git clone --depth 1 https://github.com/Uniblock-dev/hopscotch-integrations.git /tmp/hopscotch-integrations
cp -R /tmp/hopscotch-integrations/packages/agent-zero-hopscotch usr/plugins/hopscotch_provider
```

Then set your key. Create one at [platform.hopscotchlabs.ai/keys](https://platform.hopscotchlabs.ai/keys):

```bash
HOPSCOTCH_API_KEY=your_key_here
```

Provider ID `hopscotch` maps to `HOPSCOTCH_API_KEY` automatically.

## Use

**Settings > Model Configuration > Chat Provider > Hopscotch**, then pick a model.

Model ids are `provider/model`, for example `z-ai/glm-5.3` or `anthropic/claude-haiku-5-5`.
The model list comes from `GET /v1/models`.

The plugin covers chat models only. Hopscotch also serves embeddings at `/v1/embeddings`
(for example `cohere/embed-english-v3.0`), but this plugin does not route embeddings to it
yet, so keep another provider selected as the embedding model.

## Remove

Delete `usr/plugins/hopscotch_provider` and restart Agent Zero.

## Docs

[docs.hopscotchlabs.ai](https://docs.hopscotchlabs.ai)

## License

MIT
