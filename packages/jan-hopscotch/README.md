# jan-hopscotch

A [Jan](https://jan.ai) desktop extension that adds Hopscotch as a model
provider. Hopscotch is an OpenAI-compatible LLM router.

The extension declares an OpenAI-compatible provider at
`https://api.hopscotchlabs.ai/v1` and lists the chat models Hopscotch serves,
with tool and vision support per model. Jan runs the chat requests itself.

## Install

In Jan, open **Settings > Extensions**, choose **Install from file...** and pick
`jan-hopscotch-<version>.tgz`, or add the Hopscotch extension index as a source
under **Settings > Extensions > Catalog**.

Jan asks to grant two permissions: `providers` and
`network:api.hopscotchlabs.ai`.

## Usage

1. Get an API key at https://platform.hopscotchlabs.ai/keys.
2. In **Settings > Extensions > Hopscotch**, paste it into **API key**. Jan
   stores it in the OS keyring.
3. Pick a Hopscotch model, such as `z-ai/glm-5.3`, in the model picker.

## Build

Jan's extension API packages are not on npm, so the build fetches them from
`janhq/jan` at a pinned commit (`scripts/vendor-jan.sh`).

```bash
bun run vendor
bun install
bun run build:deps
bun run build      # type-check + dist/index.js
bun run test       # unit, manifest and bundle tests
npm pack           # jan-hopscotch-<version>.tgz
```

`bun run test:live` calls the live API and needs `HOPSCOTCH_API_KEY` in the
environment.

## Docs

https://docs.hopscotchlabs.ai
