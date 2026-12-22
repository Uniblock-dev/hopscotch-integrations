import { type IAgentRuntime, logger, ModelType, type Plugin } from "@elizaos/core";
import { initializeHopscotch } from "./init";
import { handleTextEmbedding, handleTextEmbeddingBatch } from "./models/embedding";
import { handleTextLarge, handleTextSmall } from "./models/text";
import { DEFAULT_EMBEDDING_MODEL, DEFAULT_LARGE_MODEL, DEFAULT_SMALL_MODEL, getApiKeyOptional } from "./utils/config";

export * from "./models/embedding";
export * from "./models/text";
export * from "./utils/config";

const pluginTests = [
  {
    name: "hopscotch_plugin_tests",
    tests: [
      {
        name: "hopscotch_test_api_key_validation",
        fn: async (runtime: IAgentRuntime) => {
          if (!getApiKeyOptional(runtime)) throw new Error("HOPSCOTCH_API_KEY is not configured");
          logger.log("Hopscotch API key is configured");
        },
      },
      {
        name: "hopscotch_test_text_small",
        fn: async (runtime: IAgentRuntime) => {
          const text = await runtime.useModel(ModelType.TEXT_SMALL, { prompt: "Say hello in five words." });
          if (typeof text !== "string" || text.length === 0) throw new Error("Empty response");
        },
      },
      {
        name: "hopscotch_test_text_large",
        fn: async (runtime: IAgentRuntime) => {
          const text = await runtime.useModel(ModelType.TEXT_LARGE, { prompt: "Say hello in five words." });
          if (typeof text !== "string" || text.length === 0) throw new Error("Empty response");
        },
      },
      {
        name: "hopscotch_test_text_embedding",
        fn: async (runtime: IAgentRuntime) => {
          const embedding = await runtime.useModel(ModelType.TEXT_EMBEDDING, { text: "Hello, world." });
          if (!Array.isArray(embedding) || embedding.length === 0) throw new Error("Empty embedding");
        },
      },
    ],
  },
];

function getProcessEnv(): Record<string, string | undefined> {
  return typeof process === "undefined" ? {} : process.env;
}

const env = getProcessEnv();

type TextHandler = NonNullable<NonNullable<Plugin["models"]>[typeof ModelType.TEXT_SMALL]>;

export const hopscotchPlugin: Plugin = {
  name: "hopscotch",
  description:
    "Hopscotch LLM router plugin (OpenAI-compatible API; text generation with streaming and tool calls, and text embeddings)",
  config: {
    HOPSCOTCH_API_KEY: env.HOPSCOTCH_API_KEY ?? null,
    HOPSCOTCH_BASE_URL: env.HOPSCOTCH_BASE_URL ?? null,
    HOPSCOTCH_BROWSER_BASE_URL: env.HOPSCOTCH_BROWSER_BASE_URL ?? null,
    HOPSCOTCH_SMALL_MODEL: env.HOPSCOTCH_SMALL_MODEL ?? null,
    HOPSCOTCH_LARGE_MODEL: env.HOPSCOTCH_LARGE_MODEL ?? null,
    HOPSCOTCH_EMBEDDING_MODEL: env.HOPSCOTCH_EMBEDDING_MODEL ?? null,
    HOPSCOTCH_EMBEDDING_DIMENSIONS: env.HOPSCOTCH_EMBEDDING_DIMENSIONS ?? null,
    HOPSCOTCH_EXPERIMENTAL_TELEMETRY: env.HOPSCOTCH_EXPERIMENTAL_TELEMETRY ?? null,
  },
  async init(config, runtime) {
    initializeHopscotch(config, runtime);
  },
  // Native callers (messages, tools) get a GenerateTextResult, which the
  // runtime accepts from text handlers; the Plugin type only names string.
  models: {
    [ModelType.TEXT_SMALL]: handleTextSmall as TextHandler,
    [ModelType.TEXT_LARGE]: handleTextLarge as TextHandler,
    [ModelType.TEXT_EMBEDDING]: handleTextEmbedding,
    [ModelType.TEXT_EMBEDDING_BATCH]: handleTextEmbeddingBatch,
  },
  // streamable: the handlers call onStreamChunk themselves as tokens arrive.
  modelMetadata: {
    [ModelType.TEXT_SMALL]: {
      streamable: true,
      displayModelSettings: ["HOPSCOTCH_SMALL_MODEL"],
      displayModelDefault: DEFAULT_SMALL_MODEL,
    },
    [ModelType.TEXT_LARGE]: {
      streamable: true,
      displayModelSettings: ["HOPSCOTCH_LARGE_MODEL"],
      displayModelDefault: DEFAULT_LARGE_MODEL,
    },
    [ModelType.TEXT_EMBEDDING]: {
      displayModelSettings: ["HOPSCOTCH_EMBEDDING_MODEL"],
      displayModelDefault: DEFAULT_EMBEDDING_MODEL,
    },
  },
  tests: pluginTests,
};

export default hopscotchPlugin;
