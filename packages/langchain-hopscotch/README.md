# langchain-hopscotch

LangChain chat model integration for [Hopscotch](https://hopscotchlabs.ai), an OpenAI-compatible LLM router.

## Installation

```bash
pip install -U langchain-hopscotch
```

Set your API key (create one at https://platform.hopscotchlabs.ai/keys):

```bash
export HOPSCOTCH_API_KEY="your-api-key"
```

## Chat models

`ChatHopscotch` wraps the Hopscotch Chat Completions API. Model ids use the
`provider/model` form returned by `GET https://api.hopscotchlabs.ai/v1/models`.

```python
from langchain_hopscotch import ChatHopscotch

llm = ChatHopscotch(model="z-ai/glm-5.3")
llm.invoke("Say hi.")
```

Streaming, tool calling (`bind_tools`) and `with_structured_output` work as with
other LangChain chat models.

| Environment variable | Purpose |
| --- | --- |
| `HOPSCOTCH_API_KEY` | API key (required) |
| `HOPSCOTCH_API_BASE` | Override the base URL (default `https://api.hopscotchlabs.ai/v1`) |

Documentation: https://docs.hopscotchlabs.ai
