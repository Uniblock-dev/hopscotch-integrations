import type { IAgentRuntime } from "@elizaos/core";

export interface Captured {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** A runtime with only what the plugin touches: settings, events, character and fetch. */
export function fakeRuntime(
  settings: Record<string, string>,
  respond?: (req: Captured) => Response,
): { runtime: IAgentRuntime; requests: Captured[]; events: unknown[] } {
  const requests: Captured[] = [];
  const events: unknown[] = [];
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      headers[k] = v;
    });
    const req = { url: String(input), headers, body: JSON.parse(String(init?.body ?? "{}")) };
    requests.push(req);
    if (!respond) throw new Error("no network in this test");
    return respond(req);
  };
  const runtime = {
    getSetting: (key: string) => settings[key] ?? null,
    emitEvent: async (_type: string, payload: unknown) => {
      events.push(payload);
    },
    character: { name: "test", system: undefined },
    fetch: fetchImpl,
  } as unknown as IAgentRuntime;
  return { runtime, requests, events };
}

export function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

export function sseResponse(events: unknown[]): Response {
  const text = `${events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("")}data: [DONE]\n\n`;
  return new Response(text, { status: 200, headers: { "content-type": "text/event-stream" } });
}

export function completion(message: Record<string, unknown>, finish = "stop") {
  return {
    id: "c1",
    object: "chat.completion",
    created: 0,
    model: "z-ai/glm-5.3",
    choices: [{ index: 0, message: { role: "assistant", ...message }, finish_reason: finish }],
    usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
  };
}
