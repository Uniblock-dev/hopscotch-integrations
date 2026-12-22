import type { IAgentRuntime } from "@elizaos/core";

export const DEFAULT_BASE_URL = "https://api.hopscotchlabs.ai/v1";
export const DEFAULT_SMALL_MODEL = "z-ai/glm-5.3";
export const DEFAULT_LARGE_MODEL = "z-ai/glm-5.3";
export const DEFAULT_EMBEDDING_MODEL = "cohere/embed-english-v3.0";
export const DEFAULT_EMBEDDING_DIMENSIONS = 1024;

export function isBrowser(): boolean {
  return typeof globalThis !== "undefined" && typeof (globalThis as { document?: unknown }).document !== "undefined";
}

function getEnvValue(key: string): string | undefined {
  if (typeof process === "undefined") return undefined;
  const value = process.env[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** A runtime setting, else the environment variable of the same name. */
export function getRawSetting(runtime: IAgentRuntime, key: string): string | undefined {
  const value = runtime.getSetting(key);
  if (typeof value === "string" && value.length > 0) return value;
  return getEnvValue(key);
}

export function getApiKeyOptional(runtime: IAgentRuntime): string | null {
  const apiKey = getRawSetting(runtime, "HOPSCOTCH_API_KEY");
  return apiKey && apiKey.trim().length > 0 ? apiKey.trim() : null;
}

export function normalizeBaseURL(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export function getBaseURL(runtime: IAgentRuntime): string {
  if (isBrowser()) {
    const browserURL = getRawSetting(runtime, "HOPSCOTCH_BROWSER_BASE_URL");
    if (browserURL) return normalizeBaseURL(browserURL);
  }
  return normalizeBaseURL(getRawSetting(runtime, "HOPSCOTCH_BASE_URL") ?? DEFAULT_BASE_URL);
}

function modelName(value: string): string {
  if (value.trim().length === 0) throw new Error("Model name cannot be empty");
  return value.trim();
}

export function getSmallModel(runtime: IAgentRuntime): string {
  return modelName(getRawSetting(runtime, "HOPSCOTCH_SMALL_MODEL") ?? DEFAULT_SMALL_MODEL);
}

export function getLargeModel(runtime: IAgentRuntime): string {
  return modelName(getRawSetting(runtime, "HOPSCOTCH_LARGE_MODEL") ?? DEFAULT_LARGE_MODEL);
}

export function getExperimentalTelemetry(runtime: IAgentRuntime): boolean {
  return getRawSetting(runtime, "HOPSCOTCH_EXPERIMENTAL_TELEMETRY")?.toLowerCase() === "true";
}

export function getEmbeddingModel(runtime: IAgentRuntime): string {
  return modelName(getRawSetting(runtime, "HOPSCOTCH_EMBEDDING_MODEL") ?? DEFAULT_EMBEDDING_MODEL);
}

/** Output size of HOPSCOTCH_EMBEDDING_MODEL. Sizes the runtime's vector column. */
export function getEmbeddingDimensions(runtime: IAgentRuntime): number {
  const raw = getRawSetting(runtime, "HOPSCOTCH_EMBEDDING_DIMENSIONS");
  if (raw === undefined) return DEFAULT_EMBEDDING_DIMENSIONS;
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(value) || String(value) !== raw.trim()) {
    throw new Error(`HOPSCOTCH_EMBEDDING_DIMENSIONS must be a whole number, got ${JSON.stringify(raw)}`);
  }
  return value;
}
