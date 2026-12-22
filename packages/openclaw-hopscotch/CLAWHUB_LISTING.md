# ClawHub listing draft (not submitted)

ClawHub has no separate listing form or PR: the listing is built from the published
package (`package.json`, `openclaw.plugin.json`, README) plus the flags below.

| Field | Value |
| --- | --- |
| Package name | `@hopscotchlabs/openclaw-hopscotch` |
| Family | `code-plugin` |
| Owner / publisher handle | `hopscotchlabs` (TODO: create on clawhub.ai) |
| Display name | Hopscotch |
| Runtime id | `hopscotch` |
| Summary | OpenClaw provider plugin for Hopscotch, an OpenAI-compatible LLM router with 500+ models at provider rate-card prices. |
| Category | `models` (from `openclaw.plugin.json`) |
| Topics | `llm`, `provider`, `openai-compatible` |
| Source repo | `Uniblock-dev/hopscotch-integrations`, folder `packages/openclaw-hopscotch` |
| Required env | `HOPSCOTCH_API_KEY` |
| External service | api.hopscotchlabs.ai |
| Compatibility | pluginApi `>=2026.12.14`, built with 2026.12.14 |
| License | MIT |

Publish command, run from the monorepo root once the repo is public and the release commit is tagged:

```bash
clawhub login
clawhub package publish ./packages/openclaw-hopscotch \
  --family code-plugin \
  --owner hopscotchlabs \
  --display-name "Hopscotch" \
  --topics llm,provider,openai-compatible \
  --wait
```

Run `clawhub package publish ... --dry-run` first; it needs the public source repo and commit.
