# trulens-providers-hopscotch

A [TruLens](https://www.trulens.org/) feedback provider that runs evaluations through [Hopscotch](https://hopscotchlabs.ai), an OpenAI-compatible LLM router.

## Installation

```bash
pip install trulens-providers-hopscotch
```

Set your API key (create one at https://platform.hopscotchlabs.ai/keys):

```bash
export HOPSCOTCH_API_KEY="your-api-key"
```

## Usage

```python
from trulens.providers.hopscotch import Hopscotch

provider = Hopscotch()  # default model: z-ai/glm-5.3
provider.relevance("What is the capital of France?", "Paris is the capital of France.")
```

Pick another model by its id from `GET https://api.hopscotchlabs.ai/v1/models`:

```python
provider = Hopscotch(model_engine="anthropic/claude-haiku-5-5")
```

| Environment variable | Purpose |
| --- | --- |
| `HOPSCOTCH_API_KEY` | API key (required) |
| `HOPSCOTCH_BASE_URL` | Override the base URL (default `https://api.hopscotchlabs.ai/v1`) |

Requests use the Chat Completions API. The `moderation_*` feedback functions are not supported.

Documentation: https://docs.hopscotchlabs.ai

## Development

```bash
uv run pytest -m "not live"   # mocked tests
uv run pytest -m live         # one live call, needs HOPSCOTCH_API_KEY
```
