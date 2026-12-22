# hermes-hopscotch

Hopscotch model-provider plugin for [Hermes Agent](https://github.com/NousResearch/hermes-agent).

Hopscotch is an OpenAI-compatible LLM router with 500+ models at provider rate-card prices.
This plugin adds it as the `hopscotch` provider. Requests go to
`https://api.hopscotchlabs.ai/v1` as OpenAI Chat Completions, with streaming and tool calling.

The plugin is built on `hermes_sdk`, the public Python plugin API, so it needs a Hermes Agent
release that ships it (`requires_hermes: ">=1.0.9"`). Older releases skip the plugin.

## Install

From the Hermes plugin catalog:

```bash
hermes plugins install hopscotch
```

Or from the repository:

```bash
hermes plugins install Uniblock-dev/hopscotch-integrations/packages/hermes-hopscotch
```

## API key

Create a key at [platform.hopscotchlabs.ai/keys](https://platform.hopscotchlabs.ai/keys) and add it to `$HERMES_HOME/.env`:

```bash
HOPSCOTCH_API_KEY=your_key_here
```

`HOPSCOTCH_BASE_URL` overrides the endpoint if you need to.

## Use

```bash
hermes chat -q "Reply with exactly: PING" --provider hopscotch -m z-ai/glm-5.3
```

Or in `config.yaml`:

```yaml
model:
  provider: hopscotch
  default: z-ai/glm-5.3
```

Model ids are `provider/model`, for example `z-ai/glm-5.3`. The plugin covers chat models
only: the model picker lists the rows of `GET /v1/models` that support Chat Completions.
If that request fails, the picker shows a short built-in list instead.

## What the plugin does

- Sends your prompts, tool schemas and `HOPSCOTCH_API_KEY` to `api.hopscotchlabs.ai`
  (or to `HOPSCOTCH_BASE_URL` when set).
- Makes one authenticated `GET /v1/models` request when Hermes asks for the model list,
  and refuses redirects so the key stays with that host.
- Registers no tools, hooks or middleware, reads no files, and starts no background processes.

## Tests

From a Hermes Agent checkout that ships `hermes_sdk`, with its virtualenv active:

```bash
python -m pytest tests
hermes plugins validate /path/to/hermes-hopscotch --install-deps --require-sdk
```

## Docs

[docs.hopscotchlabs.ai](https://docs.hopscotchlabs.ai)

## License

MIT
