import { ModelType } from "@elizaos/core";
import { afterEach, describe, expect, it } from "vitest";
import { shouldEnable } from "../../auto-enable";
import plugin, {
  DEFAULT_BASE_URL,
  getBaseURL,
  getEmbeddingDimensions,
  getEmbeddingModel,
  getLargeModel,
  getSmallModel,
  handleTextEmbedding,
  handleTextEmbeddingBatch,
  handleTextLarge,
  handleTextSmall,
  toModelMessages,
  toToolChoice,
} from "../index";
import { completion, fakeRuntime, jsonResponse, sseResponse } from "./helpers";

const KEY = { HOPSCOTCH_API_KEY: "test-key" };
const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("plugin shape", () => {
  it("registers text and embedding models", () => {
    expect(plugin.name).toBe("hopscotch");
    expect(Object.keys(plugin.models ?? {}).sort()).toEqual(
      [ModelType.TEXT_LARGE, ModelType.TEXT_SMALL, ModelType.TEXT_EMBEDDING, ModelType.TEXT_EMBEDDING_BATCH].sort(),
    );
    expect(plugin.modelMetadata?.[ModelType.TEXT_LARGE]).toMatchObject({ streamable: true });
  });

  it("auto-enables only with a key", () => {
    expect(shouldEnable({ env: { HOPSCOTCH_API_KEY: "k" } })).toBe(true);
    expect(shouldEnable({ env: { HOPSCOTCH_API_KEY: " " } })).toBe(false);
    expect(shouldEnable({ env: {} })).toBe(false);
  });
});

describe("config", () => {
  it("defaults to the Hopscotch endpoint and z-ai/glm-5.3", () => {
    delete process.env.HOPSCOTCH_BASE_URL;
    delete process.env.HOPSCOTCH_SMALL_MODEL;
    delete process.env.HOPSCOTCH_LARGE_MODEL;
    const { runtime } = fakeRuntime({});
    expect(getBaseURL(runtime)).toBe(DEFAULT_BASE_URL);
    expect(getSmallModel(runtime)).toBe("z-ai/glm-5.3");
    expect(getLargeModel(runtime)).toBe("z-ai/glm-5.3");
  });

  it("prefers runtime settings and trims the base URL", () => {
    const { runtime } = fakeRuntime({
      HOPSCOTCH_BASE_URL: "https://example.test/v1///",
      HOPSCOTCH_LARGE_MODEL: "anthropic/claude-haiku-5-5",
    });
    expect(getBaseURL(runtime)).toBe("https://example.test/v1");
    expect(getLargeModel(runtime)).toBe("anthropic/claude-haiku-5-5");
  });
});

describe("text generation", () => {
  it("returns a string for prompt-only calls and sends a bearer key", async () => {
    const { runtime, requests, events } = fakeRuntime(KEY, () => jsonResponse(completion({ content: "pong" })));
    const text = await handleTextSmall(runtime, { prompt: "ping", maxTokens: 32 });
    expect(text).toBe("pong");
    expect(requests[0].url).toBe("https://api.hopscotchlabs.ai/v1/chat/completions");
    expect(requests[0].headers.authorization).toBe("Bearer test-key");
    expect(requests[0].body).toMatchObject({ model: "z-ai/glm-5.3", max_tokens: 32 });
    expect(events[0]).toMatchObject({ source: "hopscotch", tokens: { prompt: 5, completion: 3, total: 8 } });
  });

  it("uses the per-call model when given", async () => {
    const { runtime, requests } = fakeRuntime(KEY, () => jsonResponse(completion({ content: "ok" })));
    await handleTextLarge(runtime, { prompt: "hi", model: "z-ai/glm-5.3-flash" });
    expect(requests[0].body.model).toBe("z-ai/glm-5.3-flash");
  });

  it("returns native tool calls for messages with tools", async () => {
    const { runtime, requests } = fakeRuntime(KEY, () =>
      jsonResponse(
        completion(
          {
            content: null,
            tool_calls: [
              { id: "call_1", type: "function", function: { name: "get_weather", arguments: '{"city":"Paris"}' } },
            ],
          },
          "tool_calls",
        ),
      ),
    );
    const result = await handleTextLarge(runtime, {
      messages: [{ role: "user", content: "Weather in Paris?" }],
      tools: [
        {
          name: "get_weather",
          description: "Get the weather",
          parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
        },
      ],
      toolChoice: "auto",
    });
    expect(result).toMatchObject({
      toolCalls: [{ id: "call_1", name: "get_weather", arguments: { city: "Paris" } }],
      finishReason: "tool-calls",
    });
    expect(requests[0].body.tools).toEqual([
      {
        type: "function",
        function: {
          name: "get_weather",
          description: "Get the weather",
          parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
        },
      },
    ]);
    expect(requests[0].body.tool_choice).toBe("auto");
  });

  it("streams chunks to onStreamChunk", async () => {
    const chunk = (delta: Record<string, unknown>, finish: string | null = null) => ({
      id: "c1",
      object: "chat.completion.chunk",
      created: 0,
      model: "z-ai/glm-5.3",
      choices: [{ index: 0, delta, finish_reason: finish }],
    });
    const { runtime, requests } = fakeRuntime(KEY, () =>
      sseResponse([chunk({ role: "assistant", content: "1, 2" }), chunk({ content: ", 3" }), chunk({}, "stop")]),
    );
    const chunks: string[] = [];
    const text = await handleTextSmall(runtime, {
      prompt: "count",
      stream: true,
      onStreamChunk: (c) => void chunks.push(c),
    });
    expect(text).toBe("1, 2, 3");
    expect(chunks).toEqual(["1, 2", ", 3"]);
    expect(requests[0].body.stream).toBe(true);
  });
});

function embeddingResponse(req: { body: Record<string, unknown> }, dims = 1024) {
  const inputs = Array.isArray(req.body.input) ? req.body.input : [req.body.input];
  return jsonResponse({
    object: "list",
    model: req.body.model,
    data: inputs.map((_, index) => ({
      object: "embedding",
      index,
      embedding: Array.from({ length: dims }, (_, i) => (i === 0 ? index + 1 : 0)),
    })),
    usage: { prompt_tokens: 4 * inputs.length, total_tokens: 4 * inputs.length },
  });
}

describe("embeddings", () => {
  it("defaults to cohere/embed-english-v3.0 at 1024 dimensions", () => {
    delete process.env.HOPSCOTCH_EMBEDDING_MODEL;
    delete process.env.HOPSCOTCH_EMBEDDING_DIMENSIONS;
    const { runtime } = fakeRuntime({});
    expect(getEmbeddingModel(runtime)).toBe("cohere/embed-english-v3.0");
    expect(getEmbeddingDimensions(runtime)).toBe(1024);
  });

  it("answers the null dimension probe without a network call", async () => {
    const { runtime, requests } = fakeRuntime({ ...KEY, HOPSCOTCH_EMBEDDING_DIMENSIONS: "3072" });
    const vector = await handleTextEmbedding(runtime, null);
    expect(vector).toHaveLength(3072);
    expect(vector.every((n) => n === 0)).toBe(true);
    expect(requests).toHaveLength(0);
  });

  it("posts text to /embeddings and returns the vector", async () => {
    const { runtime, requests, events } = fakeRuntime(KEY, (req) => embeddingResponse(req));
    const vector = await handleTextEmbedding(runtime, { text: "hello" });
    expect(vector).toHaveLength(1024);
    expect(vector[0]).toBe(1);
    expect(requests[0].url).toBe("https://api.hopscotchlabs.ai/v1/embeddings");
    expect(requests[0].headers.authorization).toBe("Bearer test-key");
    expect(requests[0].body).toMatchObject({ model: "cohere/embed-english-v3.0", input: ["hello"] });
    expect(events[0]).toMatchObject({ source: "hopscotch", type: ModelType.TEXT_EMBEDDING, tokens: { prompt: 4 } });
  });

  it("accepts a plain string and uses the configured model", async () => {
    const { runtime, requests } = fakeRuntime(
      {
        ...KEY,
        HOPSCOTCH_EMBEDDING_MODEL: "google-aistudio/gemini-embedding-001",
        HOPSCOTCH_EMBEDDING_DIMENSIONS: "3072",
      },
      (req) => embeddingResponse(req, 3072),
    );
    const vector = await handleTextEmbedding(runtime, "hello");
    expect(vector).toHaveLength(3072);
    expect(requests[0].body.model).toBe("google-aistudio/gemini-embedding-001");
  });

  it("throws when the model's size does not match the configured dimensions", async () => {
    const { runtime } = fakeRuntime(KEY, (req) => embeddingResponse(req, 768));
    await expect(handleTextEmbedding(runtime, "hello")).rejects.toThrow(/returned 768 dimensions/);
  });

  it("rejects a dimension the runtime cannot store", async () => {
    const { runtime } = fakeRuntime({ ...KEY, HOPSCOTCH_EMBEDDING_DIMENSIONS: "1000" });
    await expect(handleTextEmbedding(runtime, null)).rejects.toThrow(/must be one of/);
  });

  it("rejects empty text", async () => {
    const { runtime, requests } = fakeRuntime(KEY, (req) => embeddingResponse(req));
    await expect(handleTextEmbedding(runtime, { text: "  " })).rejects.toThrow(/non-empty/);
    expect(requests).toHaveLength(0);
  });

  it("embeds a batch in one request, in order", async () => {
    const { runtime, requests, events } = fakeRuntime(KEY, (req) => embeddingResponse(req));
    const vectors = await handleTextEmbeddingBatch(runtime, { texts: ["a", "b", "c"] });
    expect(vectors.map((v) => v[0])).toEqual([1, 2, 3]);
    expect(requests).toHaveLength(1);
    expect(requests[0].body.input).toEqual(["a", "b", "c"]);
    expect(events[0]).toMatchObject({ type: ModelType.TEXT_EMBEDDING_BATCH, tokens: { prompt: 12 } });
  });

  it("returns an empty batch without a network call", async () => {
    const { runtime, requests } = fakeRuntime(KEY);
    expect(await handleTextEmbeddingBatch(runtime, { texts: [] })).toEqual([]);
    expect(requests).toHaveLength(0);
  });
});

describe("message conversion", () => {
  it("maps roles, tool calls and tool results", () => {
    expect(
      toModelMessages([
        { role: "developer", content: "be brief" },
        { role: "user", content: [{ type: "text", text: "hi" }] },
        { role: "assistant", content: "", toolCalls: [{ id: "c1", name: "f", arguments: '{"a":1}' }] },
        { role: "tool", toolCallId: "c1", content: "42" },
      ]),
    ).toEqual([
      { role: "system", content: "be brief" },
      { role: "user", content: "hi" },
      { role: "assistant", content: [{ type: "tool-call", toolCallId: "c1", toolName: "f", input: { a: 1 } }] },
      {
        role: "tool",
        content: [{ type: "tool-result", toolCallId: "c1", toolName: "f", output: { type: "text", value: "42" } }],
      },
    ]);
  });

  it("maps tool choices", () => {
    expect(toToolChoice("required")).toBe("required");
    expect(toToolChoice({ type: "function", function: { name: "f" } })).toEqual({ type: "tool", toolName: "f" });
    expect(toToolChoice({ type: "tool", name: "g" })).toEqual({ type: "tool", toolName: "g" });
    expect(toToolChoice(undefined)).toBeUndefined();
  });
});
