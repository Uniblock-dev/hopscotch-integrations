// Live check against Hopscotch through a real elizaOS AgentRuntime with this
// plugin registered. Needs HOPSCOTCH_API_KEY in the environment.
import { AgentRuntime, type GenerateTextResult, ModelType } from "@elizaos/core";
import hopscotchPlugin from "../src/index";

if (!process.env.HOPSCOTCH_API_KEY) throw new Error("HOPSCOTCH_API_KEY is not set");

const runtime = new AgentRuntime({
  character: { name: "LiveTest", bio: ["test"] },
  plugins: [],
});
// No database: the runtime only writes model-call logs to the adapter here,
// so every adapter method is a no-op.
const noopAdapter = new Proxy({}, { get: () => async () => undefined });
(runtime as unknown as { adapter: unknown }).adapter = noopAdapter;
await runtime.registerPlugin(hopscotchPlugin);

const chat = await runtime.useModel(ModelType.TEXT_LARGE, {
  prompt: "Reply with the single word: pong",
  maxTokens: 256,
});
console.log("chat:", JSON.stringify(chat));

const chunks: string[] = [];
const streamed = await runtime.useModel(ModelType.TEXT_SMALL, {
  prompt: "Count from 1 to 5, comma separated.",
  maxTokens: 256,
  stream: true,
  onStreamChunk: (c: string) => {
    chunks.push(c);
  },
});
console.log(`stream: ${chunks.length} chunks ->`, JSON.stringify(streamed));
if (chunks.length === 0) throw new Error("no stream chunks");

const tool = (await runtime.useModel(ModelType.TEXT_LARGE, {
  messages: [{ role: "user", content: "What is the weather in Paris? Use the tool." }],
  tools: [
    {
      name: "get_weather",
      description: "Get the weather for a city",
      parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
    },
  ],
  toolChoice: "auto",
  maxTokens: 256,
})) as unknown as GenerateTextResult;
console.log("tool calls:", JSON.stringify(tool.toolCalls), "finish:", tool.finishReason);
if (!tool.toolCalls?.length) throw new Error("no tool call returned");

const probe = await runtime.useModel(ModelType.TEXT_EMBEDDING, null);
console.log(`embedding probe: ${probe.length} dims`);

const embedding = await runtime.useModel(ModelType.TEXT_EMBEDDING, { text: "sunny day at the beach" });
console.log(`embedding: ${embedding.length} dims, first values`, embedding.slice(0, 3));
if (embedding.length !== 1024 || embedding.every((n) => n === 0)) throw new Error("bad embedding");

const batch = await runtime.useModel(ModelType.TEXT_EMBEDDING_BATCH, {
  texts: ["sunny day at the beach", "warm weather on the sand by the sea", "quarterly tax filing deadline"],
});
const cosine = (a: number[], b: number[]) => {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / Math.sqrt(na * nb);
};
const near = cosine(batch[0], batch[1]);
const far = cosine(batch[0], batch[2]);
console.log(
  `embedding batch: ${batch.length} x ${batch[0].length}, similar ${near.toFixed(3)}, unrelated ${far.toFixed(3)}`,
);
if (batch.length !== 3 || !(near > far)) throw new Error("bad embedding batch");
