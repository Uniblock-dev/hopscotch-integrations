# Hopscotch integrations

Hopscotch is a Canadian, OpenAI-compatible LLM router: 500+ models through one API key, billed at each provider's API rate card with no fees added.

This repository holds the Hopscotch plugins and provider packages for other tools and frameworks. Each package lives in its own folder under `packages/` and is built, tested and released on its own.

## Packages

| Host | Registry name | Folder | Install |
| --- | --- | --- | --- |
| Vercel AI SDK | `@hopscotchlabs/ai-sdk-provider` (npm) | [packages/ai-sdk-provider](packages/ai-sdk-provider) | `npm install @hopscotchlabs/ai-sdk-provider ai` |
| LangChain | `langchain-hopscotch` (PyPI) | [packages/langchain-hopscotch](packages/langchain-hopscotch) | `pip install -U langchain-hopscotch` |
| LLM (CLI) | `llm-hopscotch` (PyPI) | [packages/llm-hopscotch](packages/llm-hopscotch) | `llm install llm-hopscotch` |
| TruLens | `trulens-providers-hopscotch` (PyPI) | [packages/trulens-providers-hopscotch](packages/trulens-providers-hopscotch) | `pip install trulens-providers-hopscotch` |
| Hermes Agent | `hopscotch` (Hermes plugin catalog) | [packages/hermes-hopscotch](packages/hermes-hopscotch) | `hermes plugins install Uniblock-dev/hopscotch-integrations/packages/hermes-hopscotch` |
| OpenClaw | `@hopscotchlabs/openclaw-hopscotch` (npm, ClawHub) | [packages/openclaw-hopscotch](packages/openclaw-hopscotch) | `openclaw plugins install @hopscotchlabs/openclaw-hopscotch` |
| Agent Zero | `hopscotch_provider` (Agent Zero plugin) | [packages/agent-zero-hopscotch](packages/agent-zero-hopscotch) | Copy the folder to `usr/plugins/hopscotch_provider` (see its README) |
| Jan | `jan-hopscotch` (Jan extension) | [packages/jan-hopscotch](packages/jan-hopscotch) | In Jan, **Settings > Extensions > Install from file...** with the built `.tgz` |
| SillyTavern | `SillyTavern-Hopscotch` (SillyTavern extension) | [packages/SillyTavern-Hopscotch](packages/SillyTavern-Hopscotch) | Copy the folder to `data/default-user/extensions/` (see its README) |
| elizaOS | `@hopscotchlabs/plugin-hopscotch` (npm) | [packages/plugin-hopscotch](packages/plugin-hopscotch) | `eliza plugins install @hopscotchlabs/plugin-hopscotch` |
| Dify | `hopscotch` (Dify plugin) | [packages/dify-plugin-hopscotch](packages/dify-plugin-hopscotch) | Install **Hopscotch** from the Dify Marketplace, or upload the `.difypkg` |

## Get an API key

Create a key at <https://platform.hopscotchlabs.ai/keys> and set it as `HOPSCOTCH_API_KEY`:

```bash
export HOPSCOTCH_API_KEY=your_key_here
```

Every package reads `HOPSCOTCH_API_KEY` and sends requests to the Hopscotch API:

- Base URL: `https://api.hopscotchlabs.ai/v1`
- Docs: <https://docs.hopscotchlabs.ai>

## Development

Each folder keeps its own build, test and lint setup. See the README in the folder for the commands.

## Issues

Report problems at <https://github.com/Uniblock-dev/hopscotch-integrations/issues>.

## License

MIT, see [LICENSE](LICENSE). The exception is [packages/SillyTavern-Hopscotch](packages/SillyTavern-Hopscotch), which is AGPL-3.0 under its own [LICENSE](packages/SillyTavern-Hopscotch/LICENSE).
