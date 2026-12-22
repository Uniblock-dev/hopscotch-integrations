import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import entry, {
  BASE_URL,
  DEFAULT_MODEL_REF,
  applyModelQuirks,
  buildStaticProvider,
  isChatRow,
  projectRows,
  runCatalog,
} from "../index.js";

const manifest = JSON.parse(readFileSync(new URL("../openclaw.plugin.json", import.meta.url), "utf8"));
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

function captureRegistrations() {
  const calls = {};
  const base = { id: "hopscotch", config: {}, pluginConfig: {}, logger: console, registrationMode: "full" };
  const api = new Proxy(base, {
    get(target, key) {
      if (key in target) return target[key];
      return (...args) => {
        (calls[key] ??= []).push(args);
      };
    },
  });
  entry.register(api);
  return calls;
}

test("manifest declares the provider, env var and auth choice", () => {
  assert.equal(manifest.id, "hopscotch");
  assert.deepEqual(manifest.providers, ["hopscotch"]);
  assert.deepEqual(manifest.setup.providers[0], { id: "hopscotch", envVars: ["HOPSCOTCH_API_KEY"] });
  assert.equal(manifest.providerAuthChoices[0].provider, "hopscotch");
  assert.equal(manifest.providerAuthChoices[0].method, "api-key");
  assert.deepEqual(manifest.modelCatalog.discovery, { hopscotch: "runtime" });
});

test("package has the ClawHub-required metadata", () => {
  assert.deepEqual(pkg.openclaw.extensions, ["./index.js"]);
  assert.ok(pkg.openclaw.compat.pluginApi);
  assert.ok(pkg.openclaw.build.openclawVersion);
  assert.ok(pkg.files.includes("openclaw.plugin.json"));
});

test("registers one provider with API-key auth and a static catalog", async () => {
  const calls = captureRegistrations();
  assert.equal(calls.registerProvider.length, 1);
  const provider = calls.registerProvider[0][0];
  assert.equal(provider.id, "hopscotch");
  assert.equal(provider.label, "Hopscotch");
  assert.deepEqual(provider.envVars, ["HOPSCOTCH_API_KEY"]);
  assert.deepEqual(provider.auth.map((a) => [a.id, a.kind]), [["api-key", "api_key"]]);
  const result = await provider.staticCatalog.run({});
  assert.equal(result.provider.baseUrl, BASE_URL);
  assert.equal(result.provider.api, "openai-completions");
  assert.equal(`hopscotch/${result.provider.models[0].id}`, DEFAULT_MODEL_REF);
});

test("static provider seeds the default model", () => {
  const ids = buildStaticProvider().models.map((m) => m.id);
  assert.deepEqual(ids, ["z-ai/glm-5.3"]);
});

test("isChatRow keeps chat rows and rows without metadata", () => {
  assert.equal(isChatRow({ id: "a", uniblock: { endpoint_families: ["chat_completions"] } }), true);
  assert.equal(isChatRow({ id: "b", uniblock: { endpoint_families: ["chat_completions", "responses"] } }), true);
  assert.equal(isChatRow({ id: "c", uniblock: { endpoint_families: ["embeddings"] } }), false);
  assert.equal(isChatRow({ id: "d", uniblock: { endpoint_families: ["image_generations"] } }), false);
  assert.equal(isChatRow({ id: "e" }), true);
});

test("projectRows drops non-chat rows and reads vendor limits", () => {
  const rows = [
    {
      id: "acme/chat",
      uniblock: {
        endpoint_families: ["chat_completions"],
        display_name: "Acme Chat",
        context_window_tokens: 200000,
        max_output_tokens: 32000,
      },
    },
    { id: "acme/embed", uniblock: { endpoint_families: ["embeddings"] } },
    null,
  ];
  const models = projectRows(rows, buildStaticProvider());
  assert.deepEqual(models.map((m) => m.id), ["acme/chat"]);
  assert.equal(models[0].name, "Acme Chat");
  assert.equal(models[0].contextWindow, 200000);
  assert.equal(models[0].maxTokens, 32000);
});

test("GLM-5.3 rows map every thinking level onto low or high", () => {
  const glm = applyModelQuirks({ id: "z-ai/glm-5.3" });
  assert.deepEqual(new Set(Object.values(glm.thinkingLevelMap)), new Set(["low", "high"]));
  assert.equal(applyModelQuirks({ id: "acme/chat" }).thinkingLevelMap, undefined);
  assert.ok(buildStaticProvider().models[0].thinkingLevelMap);
});

test("catalog returns null without a key and makes no request", async () => {
  const result = await runCatalog({ config: {}, resolveProviderApiKey: () => ({ apiKey: undefined }) });
  assert.equal(result, null);
});
