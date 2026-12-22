# Hopscotch for SillyTavern

Adds **Hopscotch** to SillyTavern's Chat Completion sources. Hopscotch is an
OpenAI-compatible LLM router. The extension sets up a Custom
(OpenAI-compatible) connection to `https://api.hopscotchlabs.ai/v1` with model
discovery and bearer key handling.

## Requirements

- SillyTavern 1.20.0 or newer (until that release is out, the `staging` branch).
- A Hopscotch API key: <https://platform.hopscotchlabs.ai/keys>

## Install

The extension lives in a subfolder of
<https://github.com/Uniblock-dev/hopscotch-integrations/tree/main/packages/SillyTavern-Hopscotch>,
so copy that folder into your SillyTavern user extensions folder:

```bash
git clone --depth 1 https://github.com/Uniblock-dev/hopscotch-integrations.git /tmp/hopscotch-integrations
cp -R /tmp/hopscotch-integrations/packages/SillyTavern-Hopscotch \
  SillyTavern/data/default-user/extensions/SillyTavern-Hopscotch
```

Then restart SillyTavern.

## Connect

1. Open **API Connections** and set **API** to **Chat Completion**.
2. Under **Chat Completion Source**, pick **Hopscotch** in the **Custom Providers** group.
3. Enter your Hopscotch API key, or pick one you saved before.
4. Click **Connect**, then choose a model. Model ids are `provider/model`, for
   example `z-ai/glm-5.3`.

## Good to know

- The extension never sees or stores your key. SillyTavern keeps it with your
  other Chat Completion keys.
- Saved connections keep working if the extension is disabled later.

## Development

`npm run vendor` fetches SillyTavern's provider registry module at a pinned
commit, `npm test` registers the provider through it, and `npm run test:live`
calls the live API (needs `HOPSCOTCH_API_KEY` in the environment).

## Support

- Documentation: <https://docs.hopscotchlabs.ai>
- Problems with SillyTavern itself belong in the [SillyTavern issue tracker](https://github.com/SillyTavern/SillyTavern/issues).

## License

AGPL-3.0. This extension is based on the SillyTavern provider extension
example, which is AGPL-3.0.
