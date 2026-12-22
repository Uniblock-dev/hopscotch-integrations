# openclaw-hopscotch

Hopscotch provider plugin for [OpenClaw](https://github.com/openclaw/openclaw).

Hopscotch is an OpenAI-compatible LLM router with 500+ models at provider rate-card prices.
This plugin adds it as the `hopscotch` provider. Requests go to
`https://api.hopscotchlabs.ai/v1` as OpenAI Chat Completions, with streaming and tool calling.

## Install

```bash
openclaw plugins install @hopscotchlabs/openclaw-hopscotch
```

## API key

Create a key at [platform.hopscotchlabs.ai/keys](https://platform.hopscotchlabs.ai/keys), then either set it in the
environment:

```bash
export HOPSCOTCH_API_KEY=your_key_here
```

or save it with onboarding:

```bash
openclaw onboard --hopscotch-api-key <key>
```

## Use

```bash
openclaw models list --refresh --provider hopscotch
openclaw agent --model hopscotch/z-ai/glm-5.3 -m "Reply with exactly: PING"
```

Model refs are `hopscotch/<provider>/<model>`, for example `hopscotch/z-ai/glm-5.3`.
The plugin covers chat models only: with a key set, the model list comes from
`GET /v1/models`, keeping the rows that support Chat Completions.

## What the plugin does

- Sends your prompts, tool schemas and `HOPSCOTCH_API_KEY` to `api.hopscotchlabs.ai`.
- Requests `GET /v1/models` with the key when OpenClaw refreshes the model list.
- Registers one model provider. No tools, hooks, file access or background processes.

## Development

```bash
npm install
npm test
npx clawhub package validate .
```

## Docs

[docs.hopscotchlabs.ai](https://docs.hopscotchlabs.ai)

## License

MIT
