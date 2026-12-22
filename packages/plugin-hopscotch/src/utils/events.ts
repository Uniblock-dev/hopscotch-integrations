import { EventType, type IAgentRuntime, type TokenUsage } from "@elizaos/core";

interface SdkUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  reasoningTokens?: number;
}

export function convertUsage(usage: SdkUsage | undefined): TokenUsage | undefined {
  if (!usage) return undefined;
  const promptTokens = usage.inputTokens ?? 0;
  const completionTokens = usage.outputTokens ?? 0;
  return {
    promptTokens,
    completionTokens,
    totalTokens: usage.totalTokens ?? promptTokens + completionTokens,
    ...(usage.reasoningTokens !== undefined ? { reasoningTokens: usage.reasoningTokens } : {}),
  };
}

export function emitModelUsageEvent(runtime: IAgentRuntime, type: string, usage: TokenUsage): void {
  runtime.emitEvent(EventType.MODEL_USED, {
    runtime,
    source: "hopscotch",
    type,
    tokens: {
      prompt: usage.promptTokens,
      completion: usage.completionTokens,
      total: usage.totalTokens,
    },
  } as never);
}
