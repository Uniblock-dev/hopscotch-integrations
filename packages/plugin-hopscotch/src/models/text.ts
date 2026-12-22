import {
  type ChatMessage,
  type GenerateTextParams,
  type GenerateTextResult,
  type IAgentRuntime,
  logger,
  ModelType,
  type ToolCall,
  type ToolChoice,
  type ToolDefinition,
} from "@elizaos/core";
import { generateText, jsonSchema, type ModelMessage, streamText, type ToolSet, tool } from "ai";
import { createHopscotchClient } from "../providers/openai-compatible";
import { getExperimentalTelemetry, getLargeModel, getSmallModel } from "../utils/config";
import { convertUsage, emitModelUsageEvent } from "../utils/events";

type JsonObject = Record<string, unknown>;

/** Native callers (messages, tools, schema) get a GenerateTextResult; prompt-only callers get a string. */
export function usesNativeTextResult(params: GenerateTextParams): boolean {
  return Boolean(params.messages || params.tools || params.toolChoice || params.responseSchema);
}

function textOf(content: ChatMessage["content"]): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((part) => (part.type === "text" && typeof part.text === "string" ? part.text : "")).join("");
}

function parseArguments(args: ToolCall["arguments"]): unknown {
  if (typeof args !== "string") return args ?? {};
  try {
    return JSON.parse(args);
  } catch {
    return args;
  }
}

/** Converts elizaOS chat messages to AI SDK model messages. */
export function toModelMessages(messages: ChatMessage[]): ModelMessage[] {
  const toolNames = new Map<string, string>();
  const out: ModelMessage[] = [];
  for (const message of messages) {
    switch (message.role) {
      case "system":
      case "developer":
        out.push({ role: "system", content: textOf(message.content) });
        break;
      case "assistant": {
        const calls = message.toolCalls ?? [];
        if (calls.length === 0) {
          out.push({ role: "assistant", content: textOf(message.content) });
          break;
        }
        const text = textOf(message.content);
        out.push({
          role: "assistant",
          content: [
            ...(text ? [{ type: "text" as const, text }] : []),
            ...calls.map((call) => {
              toolNames.set(call.id, call.name);
              return {
                type: "tool-call" as const,
                toolCallId: call.id,
                toolName: call.name,
                input: parseArguments(call.arguments),
              };
            }),
          ],
        });
        break;
      }
      case "tool": {
        const toolCallId = message.toolCallId ?? "tool-call";
        const value = textOf(message.content);
        out.push({
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId,
              toolName: message.name ?? toolNames.get(toolCallId) ?? "tool",
              output: { type: "text", value },
            },
          ],
        });
        break;
      }
      default: {
        const content = message.content;
        if (Array.isArray(content) && content.some((part) => part.type === "image")) {
          out.push({
            role: "user",
            content: content.flatMap(
              (
                part,
              ): Array<
                { type: "text"; text: string } | { type: "image"; image: string | URL | Uint8Array; mediaType?: string }
              > => {
                if (part.type === "text" && typeof part.text === "string") return [{ type: "text", text: part.text }];
                if (part.type === "image" && part.image !== undefined) {
                  const image = part.image as string | URL | Uint8Array;
                  return [
                    {
                      type: "image",
                      image,
                      ...(typeof part.mediaType === "string" ? { mediaType: part.mediaType } : {}),
                    },
                  ];
                }
                return [];
              },
            ),
          });
        } else {
          out.push({ role: "user", content: textOf(content) });
        }
      }
    }
  }
  return out;
}

/** Converts elizaOS tool definitions to AI SDK tools without execute functions. */
export function toToolSet(tools: ToolDefinition[] | undefined): ToolSet | undefined {
  if (!tools || tools.length === 0) return undefined;
  const set: ToolSet = {};
  for (const def of tools) {
    set[def.name] = tool({
      ...(def.description ? { description: def.description } : {}),
      inputSchema: jsonSchema((def.parameters ?? { type: "object", properties: {} }) as JsonObject),
    });
  }
  return set;
}

type SdkToolChoice = "auto" | "none" | "required" | { type: "tool"; toolName: string };

export function toToolChoice(choice: ToolChoice | undefined): SdkToolChoice | undefined {
  if (!choice) return undefined;
  if (typeof choice === "string") return choice;
  if ("function" in choice && choice.function?.name) return { type: "tool", toolName: choice.function.name };
  if ("name" in choice && typeof choice.name === "string") return { type: "tool", toolName: choice.name };
  return undefined;
}

interface SdkToolCall {
  toolCallId: string;
  toolName: string;
  input: unknown;
}

function toToolCalls(calls: SdkToolCall[] | undefined): ToolCall[] {
  return (calls ?? []).map((call) => ({
    id: call.toolCallId,
    name: call.toolName,
    arguments: (call.input ?? {}) as ToolCall["arguments"],
  }));
}

export async function generateTextWithModel(
  runtime: IAgentRuntime,
  params: GenerateTextParams,
  modelName: string,
  modelType: string,
): Promise<string | GenerateTextResult> {
  const hopscotch = createHopscotchClient(runtime);
  const model = params.model?.trim() || modelName;
  logger.log(`[Hopscotch] Using ${modelType} model: ${model}`);

  const providerOptions = (params.providerOptions?.hopscotch ?? {}) as JsonObject;
  const agentName = typeof providerOptions.agentName === "string" ? providerOptions.agentName : undefined;
  const tools = toToolSet(params.tools);
  const toolChoice = toToolChoice(params.toolChoice);
  const system = params.system ?? runtime.character?.system ?? undefined;
  const input = params.messages ? { messages: toModelMessages(params.messages) } : { prompt: params.prompt ?? "" };

  const request = {
    model: hopscotch(model),
    ...input,
    ...(system ? { system } : {}),
    ...(tools ? { tools } : {}),
    ...(tools && toolChoice ? { toolChoice } : {}),
    temperature: params.temperature,
    topP: params.topP,
    frequencyPenalty: params.frequencyPenalty,
    presencePenalty: params.presencePenalty,
    seed: params.seed,
    stopSequences: params.stopSequences,
    ...(params.omitMaxTokens ? {} : { maxOutputTokens: params.maxTokens ?? 8192 }),
    abortSignal: params.signal,
    experimental_telemetry: {
      isEnabled: getExperimentalTelemetry(runtime),
      ...(agentName ? { functionId: `agent:${agentName}`, metadata: { agentName } } : {}),
    },
  };

  let text: string;
  let toolCalls: ToolCall[];
  let finishReason: string | undefined;
  let sdkUsage: Parameters<typeof convertUsage>[0];

  if (params.stream || params.onStreamChunk) {
    let streamError: unknown;
    const result = streamText({
      ...request,
      onError: ({ error }) => {
        streamError = error;
      },
    });
    text = "";
    for await (const chunk of result.textStream) {
      text += chunk;
      if (chunk) await params.onStreamChunk?.(chunk);
    }
    if (streamError) throw streamError;
    toolCalls = toToolCalls((await result.toolCalls) as SdkToolCall[]);
    finishReason = await result.finishReason;
    sdkUsage = await result.usage;
  } else {
    const result = await generateText(request);
    text = result.text;
    toolCalls = toToolCalls(result.toolCalls as SdkToolCall[]);
    finishReason = result.finishReason;
    sdkUsage = result.usage;
  }

  const usage = convertUsage(sdkUsage);
  if (usage) emitModelUsageEvent(runtime, modelType, usage);

  if (!usesNativeTextResult(params)) return text;
  return {
    text,
    toolCalls,
    ...(finishReason ? { finishReason } : {}),
    ...(usage ? { usage } : {}),
    providerMetadata: { modelName: model, provider: "hopscotch" },
  };
}

export async function handleTextSmall(runtime: IAgentRuntime, params: GenerateTextParams) {
  return generateTextWithModel(runtime, params, getSmallModel(runtime), ModelType.TEXT_SMALL);
}

export async function handleTextLarge(runtime: IAgentRuntime, params: GenerateTextParams) {
  return generateTextWithModel(runtime, params, getLargeModel(runtime), ModelType.TEXT_LARGE);
}
