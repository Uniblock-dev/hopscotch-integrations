# langchain-hopscotch

LangChain chat model and embeddings integration for [Hopscotch](https://hopscotchlabs.ai), an OpenAI-compatible LLM router.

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

## Embeddings

`HopscotchEmbeddings` calls `POST /v1/embeddings` and implements LangChain's
`Embeddings` interface (`embed_documents`, `embed_query` and their async forms).
The default model is `cohere/embed-english-v3.0` (1024 dimensions).

```python
from langchain_hopscotch import HopscotchEmbeddings

embeddings = HopscotchEmbeddings(model="cohere/embed-english-v3.0")
vectors = embeddings.embed_documents(["first text", "second text"])
query_vector = embeddings.embed_query("a question")
```

Embedding models are the entries in `GET /v1/models` whose
`uniblock.endpoint_families` contains `embeddings`, for example
`deepinfra/bge-m3` (1024 dimensions) and `google-aistudio/gemini-embedding-001`
(3072 dimensions). `dimensions=` requests an output size from models that accept
one; models with a fixed size, such as `google-aistudio/gemini-embedding-001`,
ignore it. Texts are sent in batches of `chunk_size` (default 96).

`HopscotchEmbeddings` reads the same `HOPSCOTCH_API_KEY` and `HOPSCOTCH_API_BASE`
variables as `ChatHopscotch`.

Documentation: https://docs.hopscotchlabs.ai
