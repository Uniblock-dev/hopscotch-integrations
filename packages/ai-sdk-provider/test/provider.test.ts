import { NoSuchModelError, LoadAPIKeyError } from '@ai-sdk/provider';
import { embed, embedMany, generateText, streamText } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHopscotch, hopscotch } from '../src';

type Captured = { url: string; headers: Headers; body: any };

function chatResponse(model: string) {
  return {
    id: 'chatcmpl-test',
    object: 'chat.completion',
    created: 1,
    model,
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: 'pong' },
        finish_reason: 'stop',
      },
    ],
    usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
  };
}

function mockFetch(captured: Captured[], mode: 'json' | 'sse' = 'json') {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    captured.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body,
    });
    if (mode === 'sse') {
      const chunks = [
        {
          id: 'c1',
          created: 1,
          model: body.model,
          choices: [
            {
              index: 0,
              delta: { role: 'assistant', content: 'po' },
              finish_reason: null,
            },
          ],
        },
        {
          id: 'c1',
          created: 1,
          model: body.model,
          choices: [
            { index: 0, delta: { content: 'ng' }, finish_reason: 'stop' },
          ],
        },
        {
          id: 'c1',
          created: 1,
          model: body.model,
          choices: [],
          usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
        },
      ];
      const text =
        chunks.map(c => `data: ${JSON.stringify(c)}\n\n`).join('') +
        'data: [DONE]\n\n';
      return new Response(text, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    }
    return new Response(JSON.stringify(chatResponse(body.model)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
}

function mockEmbeddingFetch(captured: Captured[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    captured.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body,
    });
    const inputs: string[] = Array.isArray(body.input)
      ? body.input
      : [body.input];
    return new Response(
      JSON.stringify({
        object: 'list',
        model: body.model,
        data: inputs.map((_, index) => ({
          object: 'embedding',
          index,
          embedding: [index + 0.1, index + 0.2, index + 0.3],
        })),
        usage: { prompt_tokens: inputs.length * 2, total_tokens: inputs.length * 2 },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  });
}

describe('createHopscotch', () => {
  const saved = process.env.HOPSCOTCH_API_KEY;
  beforeEach(() => {
    delete process.env.HOPSCOTCH_API_KEY;
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.HOPSCOTCH_API_KEY;
    else process.env.HOPSCOTCH_API_KEY = saved;
  });

  it('posts to the default base URL with bearer auth and passes the model id through', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({
      apiKey: 'test-key',
      fetch: mockFetch(captured),
    });

    const { text } = await generateText({
      model: provider('z-ai/glm-5.3'),
      prompt: 'ping',
      maxOutputTokens: 16,
    });

    expect(text).toBe('pong');
    expect(captured).toHaveLength(1);
    expect(captured[0].url).toBe(
      'https://api.hopscotchlabs.ai/v1/chat/completions',
    );
    expect(captured[0].headers.get('authorization')).toBe('Bearer test-key');
    expect(captured[0].body).toMatchObject({
      model: 'z-ai/glm-5.3',
      max_tokens: 16,
      messages: [{ role: 'user', content: 'ping' }],
    });
    expect(captured[0].body.stream).toBeUndefined();
  });

  it('uses a custom baseURL (trailing slash removed) and custom headers', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({
      apiKey: 'test-key',
      baseURL: 'https://example.test/v1/',
      headers: { 'X-Custom': 'yes' },
      fetch: mockFetch(captured),
    });

    await generateText({
      model: provider.chatModel('anthropic/claude-haiku-5-5'),
      prompt: 'ping',
    });

    expect(captured[0].url).toBe('https://example.test/v1/chat/completions');
    expect(captured[0].headers.get('x-custom')).toBe('yes');
    expect(captured[0].body.model).toBe('anthropic/claude-haiku-5-5');
  });

  it('reads the API key from HOPSCOTCH_API_KEY', async () => {
    process.env.HOPSCOTCH_API_KEY = 'env-key';
    const captured: Captured[] = [];
    const provider = createHopscotch({ fetch: mockFetch(captured) });

    await generateText({
      model: provider.languageModel('z-ai/glm-5.3'),
      prompt: 'ping',
    });

    expect(captured[0].headers.get('authorization')).toBe('Bearer env-key');
  });

  it('throws LoadAPIKeyError when no API key is available', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({ fetch: mockFetch(captured) });

    await expect(
      generateText({ model: provider('z-ai/glm-5.3'), prompt: 'ping' }),
    ).rejects.toSatisfy(
      (e: unknown) =>
        LoadAPIKeyError.isInstance(e) &&
        String((e as Error).message).includes('HOPSCOTCH_API_KEY'),
    );
    expect(captured).toHaveLength(0);
  });

  it('streams and requests usage in the final chunk', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({
      apiKey: 'test-key',
      fetch: mockFetch(captured, 'sse'),
    });

    const result = streamText({
      model: provider('z-ai/glm-5.3'),
      prompt: 'ping',
    });
    let text = '';
    for await (const delta of result.textStream) text += delta;

    expect(text).toBe('pong');
    expect(captured[0].body).toMatchObject({
      model: 'z-ai/glm-5.3',
      stream: true,
      stream_options: { include_usage: true },
    });
    expect((await result.usage).outputTokens).toBe(2);
  });

  it('adds a hopscotch user-agent suffix when called directly', async () => {
    const captured: Captured[] = [];
    const model = createHopscotch({
      apiKey: 'test-key',
      fetch: mockFetch(captured),
    })('z-ai/glm-5.3');

    await model.doGenerate({
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'ping' }] }],
    });

    expect(captured[0].headers.get('user-agent')).toContain(
      'ai-sdk/hopscotch/',
    );
  });

  it('reports the provider name as hopscotch.chat', () => {
    const model = createHopscotch({ apiKey: 'k' })('z-ai/glm-5.3');
    expect(model.provider).toBe('hopscotch.chat');
    expect(model.modelId).toBe('z-ai/glm-5.3');
    expect(model.specificationVersion).toBe('v4');
  });

  it('throws NoSuchModelError for image models', () => {
    const provider = createHopscotch({ apiKey: 'k' });
    expect(() => provider.imageModel('any')).toThrow(NoSuchModelError);
  });

  it('creates embedding models named hopscotch.embedding', () => {
    const provider = createHopscotch({ apiKey: 'k' });
    const model = provider.embeddingModel('cohere/embed-english-v3.0');
    expect(model.provider).toBe('hopscotch.embedding');
    expect(model.modelId).toBe('cohere/embed-english-v3.0');
    expect(model.specificationVersion).toBe('v4');
    const legacy = provider.textEmbeddingModel('deepinfra/bge-m3');
    expect(legacy.provider).toBe('hopscotch.embedding');
    expect(legacy.modelId).toBe('deepinfra/bge-m3');
  });

  it('embed posts to /embeddings with bearer auth and returns the vector', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({
      apiKey: 'test-key',
      fetch: mockEmbeddingFetch(captured),
    });

    const { embedding, usage } = await embed({
      model: provider.embeddingModel('cohere/embed-english-v3.0'),
      value: 'sunny day at the beach',
    });

    expect(embedding).toEqual([0.1, 0.2, 0.3]);
    expect(usage.tokens).toBe(2);
    expect(captured).toHaveLength(1);
    expect(captured[0].url).toBe('https://api.hopscotchlabs.ai/v1/embeddings');
    expect(captured[0].headers.get('authorization')).toBe('Bearer test-key');
    expect(captured[0].body).toEqual({
      model: 'cohere/embed-english-v3.0',
      input: ['sunny day at the beach'],
      encoding_format: 'float',
    });
  });

  it('embedMany sends all values in one request and keeps their order', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({
      apiKey: 'test-key',
      baseURL: 'https://example.test/v1/',
      fetch: mockEmbeddingFetch(captured),
    });

    const { embeddings } = await embedMany({
      model: provider.embeddingModel('deepinfra/bge-m3'),
      values: ['a', 'b', 'c'],
    });

    expect(embeddings).toEqual([
      [0.1, 0.2, 0.3],
      [1.1, 1.2, 1.3],
      [2.1, 2.2, 2.3],
    ]);
    expect(captured).toHaveLength(1);
    expect(captured[0].url).toBe('https://example.test/v1/embeddings');
    expect(captured[0].body.input).toEqual(['a', 'b', 'c']);
  });

  it('adds a hopscotch user-agent suffix to embedding calls made directly', async () => {
    const captured: Captured[] = [];
    const model = createHopscotch({
      apiKey: 'test-key',
      fetch: mockEmbeddingFetch(captured),
    }).embeddingModel('cohere/embed-english-v3.0');

    const result = await model.doEmbed({ values: ['ping'] });

    expect(result.embeddings).toHaveLength(1);
    expect(captured[0].headers.get('user-agent')).toContain(
      'ai-sdk/hopscotch/',
    );
  });

  it('passes dimensions from provider options', async () => {
    const captured: Captured[] = [];
    const provider = createHopscotch({
      apiKey: 'test-key',
      fetch: mockEmbeddingFetch(captured),
    });

    await embed({
      model: provider.embeddingModel('some/embedding-model'),
      value: 'x',
      providerOptions: { hopscotch: { dimensions: 256 } },
    });

    expect(captured[0].body.dimensions).toBe(256);
  });

  it('rejects use with the new keyword', () => {
    const provider = createHopscotch({ apiKey: 'k' });
    expect(() => new (provider as any)('z-ai/glm-5.3')).toThrow();
  });

  it('exports a default instance', () => {
    expect(typeof hopscotch).toBe('function');
    expect(hopscotch.specificationVersion).toBe('v4');
  });
});
