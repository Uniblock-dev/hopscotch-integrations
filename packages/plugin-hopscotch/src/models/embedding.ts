import {
  type BatchTextEmbeddingParams,
  type IAgentRuntime,
  logger,
  ModelType,
  type TextEmbeddingParams,
  VECTOR_DIMS,
} from "@elizaos/core";
import { embed, embedMany } from "ai";
import { createHopscotchClient } from "../providers/openai-compatible";
import { getEmbeddingDimensions, getEmbeddingModel } from "../utils/config";
import { emitModelUsageEvent } from "../utils/events";

function checkDimensions(dimensions: number): void {
  const allowed = Object.values(VECTOR_DIMS) as number[];
  if (!allowed.includes(dimensions)) {
    throw new Error(
      `HOPSCOTCH_EMBEDDING_DIMENSIONS is ${dimensions}; it must be one of ${allowed.join(", ")} and match the model's output size`,
    );
  }
}

function checkLength(embedding: number[], dimensions: number, model: string): void {
  if (embedding.length !== dimensions) {
    throw new Error(
      `Hopscotch model ${model} returned ${embedding.length} dimensions, but HOPSCOTCH_EMBEDDING_DIMENSIONS is ${dimensions}. Set it to ${embedding.length}.`,
    );
  }
}

function emitUsage(runtime: IAgentRuntime, type: string, tokens: number | undefined): void {
  if (tokens === undefined) return;
  emitModelUsageEvent(runtime, type, { promptTokens: tokens, completionTokens: 0, totalTokens: tokens });
}

/**
 * TEXT_EMBEDDING handler. Calls `POST /v1/embeddings` with HOPSCOTCH_EMBEDDING_MODEL.
 * A null input is the runtime's dimension probe: it returns a zero vector of
 * HOPSCOTCH_EMBEDDING_DIMENSIONS without a network call.
 */
export async function handleTextEmbedding(
  runtime: IAgentRuntime,
  params: TextEmbeddingParams | string | null,
): Promise<number[]> {
  const dimensions = getEmbeddingDimensions(runtime);
  checkDimensions(dimensions);
  if (params === null) return new Array<number>(dimensions).fill(0);

  const text = typeof params === "string" ? params : params?.text;
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new Error("TEXT_EMBEDDING needs non-empty text");
  }
  const signal = typeof params === "string" ? undefined : params.signal;
  const model = getEmbeddingModel(runtime);
  const { embedding, usage } = await embed({
    model: createHopscotchClient(runtime).embeddingModel(model),
    value: text,
    ...(signal ? { abortSignal: signal } : {}),
  });
  checkLength(embedding, dimensions, model);
  emitUsage(runtime, ModelType.TEXT_EMBEDDING, usage?.tokens);
  logger.debug(`[Hopscotch] embedded ${text.length} chars with ${model}`);
  return embedding;
}

/** TEXT_EMBEDDING_BATCH handler. Sends all texts in one `POST /v1/embeddings` call. */
export async function handleTextEmbeddingBatch(
  runtime: IAgentRuntime,
  params: BatchTextEmbeddingParams,
): Promise<number[][]> {
  const dimensions = getEmbeddingDimensions(runtime);
  checkDimensions(dimensions);
  const texts = params?.texts ?? [];
  if (texts.length === 0) return [];
  if (texts.some((t) => typeof t !== "string" || t.trim().length === 0)) {
    throw new Error("TEXT_EMBEDDING_BATCH needs non-empty texts");
  }
  const model = getEmbeddingModel(runtime);
  const { embeddings, usage } = await embedMany({
    model: createHopscotchClient(runtime).embeddingModel(model),
    values: texts,
  });
  for (const embedding of embeddings) checkLength(embedding, dimensions, model);
  emitUsage(runtime, ModelType.TEXT_EMBEDDING_BATCH, usage?.tokens);
  return embeddings;
}
