/**
 * Hopscotch provider plugin for OpenClaw.
 *
 * Hopscotch is an OpenAI-compatible router at https://api.hopscotchlabs.ai/v1.
 * With a key configured, the model list comes from GET /v1/models. Only rows
 * whose endpoint_families include chat_completions are offered: the plugin
 * covers chat models only. Without a key, or when discovery fails, the seed
 * row below keeps the default model resolvable.
 */
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { createProviderApiKeyAuthMethod } from "openclaw/plugin-sdk/provider-auth";
import {
  buildOpenAICompatibleLiveModels,
  buildOpenAICompatibleProviderCatalog,
} from "openclaw/plugin-sdk/provider-catalog-live-runtime";

export const PROVIDER_ID = "hopscotch";
export const BASE_URL = "https://api.hopscotchlabs.ai/v1";
export const DEFAULT_MODEL_ID = "z-ai/glm-5.3";
export const DEFAULT_MODEL_REF = `${PROVIDER_ID}/${DEFAULT_MODEL_ID}`;

// The GLM-5.3 routes accept reasoning_effort "low" and "high" only; other values
// are refused with HTTP 400. Map every OpenClaw thinking level onto those two.
const GLM_THINKING_LEVEL_MAP = {
  off: "low",
  minimal: "low",
  low: "low",
  medium: "high",
  high: "high",
  xhigh: "high",
  max: "high",
};
const TWO_LEVEL_EFFORT_MODELS = new Set(["z-ai/glm-5.3", "z-ai/glm-5.3-flash"]);

export function applyModelQuirks(model) {
  if (!TWO_LEVEL_EFFORT_MODELS.has(model.id)) return model;
  return { ...model, thinkingLevelMap: { ...GLM_THINKING_LEVEL_MAP } };
}

const SEED_MODELS = [
  {
    id: DEFAULT_MODEL_ID,
    name: "GLM-5.3",
    reasoning: true,
    input: ["text"],
    contextWindow: 1000000,
    maxTokens: 131072,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  },
];

function cloneModel(model) {
  return applyModelQuirks({ ...model, input: [...model.input], cost: { ...model.cost } });
}

export function buildStaticProvider() {
  return { baseUrl: BASE_URL, api: "openai-completions", models: SEED_MODELS.map(cloneModel) };
}

function vendorBlock(record) {
  const block = record?.uniblock;
  return block && typeof block === "object" ? block : {};
}

/** True for catalog rows Hopscotch serves over Chat Completions. */
export function isChatRow(record) {
  const families = vendorBlock(record).endpoint_families;
  return !Array.isArray(families) || families.includes("chat_completions");
}

function positiveInt(value) {
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

/**
 * Drops non-chat rows and copies the display name and token limits from the
 * vendor block into the fields the generic projector reads.
 */
export function projectRows(rows, fallback) {
  const chatRows = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== "object" || !isChatRow(row)) continue;
    const meta = vendorBlock(row);
    const contextLength = positiveInt(meta.context_window_tokens);
    const maxOutput = positiveInt(meta.max_output_tokens);
    chatRows.push({
      ...row,
      ...(typeof meta.display_name === "string" && meta.display_name ? { name: meta.display_name } : {}),
      ...(contextLength ? { context_length: contextLength } : {}),
      ...(maxOutput ? { max_completion_tokens: maxOutput } : {}),
    });
  }
  return buildOpenAICompatibleLiveModels(chatRows, fallback).map(applyModelQuirks);
}

export async function runCatalog(ctx) {
  return await buildOpenAICompatibleProviderCatalog({
    ctx,
    providerId: PROVIDER_ID,
    buildProvider: buildStaticProvider,
    allowExplicitBaseUrl: true,
    modelDiscovery: { endpointPath: "models", projectRows },
  });
}

export default definePluginEntry({
  id: PROVIDER_ID,
  name: "Hopscotch",
  description: "OpenAI-compatible LLM router with 500+ models at provider rate-card prices.",
  register(api) {
    api.registerProvider({
      id: PROVIDER_ID,
      label: "Hopscotch",
      envVars: ["HOPSCOTCH_API_KEY"],
      auth: [
        createProviderApiKeyAuthMethod({
          providerId: PROVIDER_ID,
          methodId: "api-key",
          label: "Hopscotch API key",
          hint: "API key from platform.hopscotchlabs.ai/keys",
          optionKey: "hopscotchApiKey",
          flagName: "--hopscotch-api-key",
          envVar: "HOPSCOTCH_API_KEY",
          promptMessage: "Enter your Hopscotch API key",
          defaultModel: DEFAULT_MODEL_REF,
          preserveExistingPrimary: true,
        }),
      ],
      catalog: { order: "simple", run: runCatalog },
      staticCatalog: { order: "simple", run: async () => ({ provider: buildStaticProvider() }) },
    });
  },
});
