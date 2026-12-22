import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { IAgentRuntime } from "@elizaos/core";
import { getApiKeyOptional, getBaseURL } from "../utils/config";

/** An AI SDK provider for the Hopscotch OpenAI-compatible API. */
export function createHopscotchClient(runtime: IAgentRuntime) {
  const apiKey = getApiKeyOptional(runtime) ?? undefined;
  const runtimeFetch = (runtime as { fetch?: typeof fetch }).fetch;
  return createOpenAICompatible({
    name: "hopscotch",
    baseURL: getBaseURL(runtime),
    ...(apiKey ? { apiKey } : {}),
    ...(runtimeFetch ? { fetch: runtimeFetch } : {}),
    includeUsage: true,
  });
}
