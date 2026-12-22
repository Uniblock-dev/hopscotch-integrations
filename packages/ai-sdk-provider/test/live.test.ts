import {
  cosineSimilarity,
  embed,
  embedMany,
  generateObject,
  generateText,
  isStepCount,
  Output,
  streamText,
  tool,
} from 'ai';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHopscotch } from '../src';

// Live tests call the real Hopscotch API and spend a few tokens.
// Run with HOPSCOTCH_API_KEY set: npm run test:live
// z-ai/glm-5.3 spends output tokens on reasoning, so the token limits below
// leave room for a short visible answer.
const live =
  process.env.HOPSCOTCH_LIVE === '1' && !!process.env.HOPSCOTCH_API_KEY;

const MODEL = 'z-ai/glm-5.3';
const EMBEDDING_MODEL =
  process.env.HOPSCOTCH_EMBEDDING_MODEL ?? 'cohere/embed-english-v3.0';
const OTHER_MODEL =
  process.env.HOPSCOTCH_OTHER_MODEL ?? 'anthropic/claude-haiku-5-5';

describe.skipIf(!live)('Hopscotch live', () => {
  const hopscotch = createHopscotch();

  it('generateText', async () => {
    const { text, usage } = await generateText({
      model: hopscotch(MODEL),
      prompt: 'Reply with the single word: pong',
      maxOutputTokens: 200,
    });
    console.log('[generateText]', JSON.stringify(text), usage);
    expect(text.length).toBeGreaterThan(0);
  });

  it('streamText', async () => {
    const result = streamText({
      model: hopscotch(MODEL),
      prompt: 'Count from 1 to 5, separated by spaces.',
      maxOutputTokens: 200,
    });
    let text = '';
    let chunks = 0;
    for await (const delta of result.textStream) {
      text += delta;
      chunks++;
    }
    console.log(
      '[streamText]',
      chunks,
      'chunks',
      JSON.stringify(text),
      await result.usage,
    );
    expect(text.length).toBeGreaterThan(0);
  });

  it('tool call with generateText', async () => {
    let called: { city?: string } | undefined;
    const result = await generateText({
      model: hopscotch(MODEL),
      prompt: 'What is the weather in Paris? Use the tool.',
      maxOutputTokens: 256,
      tools: {
        getWeather: tool({
          description: 'Get the current weather for a city',
          inputSchema: z.object({ city: z.string() }),
          execute: async ({ city }) => {
            called = { city };
            return { city, tempC: 18, condition: 'cloudy' };
          },
        }),
      },
      stopWhen: isStepCount(2),
    });
    const calls = result.steps.flatMap(s => s.toolCalls);
    console.log(
      '[tool]',
      calls.map(c => [c.toolName, c.input]),
      JSON.stringify(result.text),
    );
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[0].toolName).toBe('getWeather');
    expect(called?.city?.toLowerCase()).toContain('paris');
  });

  it('generateObject with a zod schema', async () => {
    const { object } = await generateObject({
      model: hopscotch(MODEL),
      schema: z.object({
        name: z.string(),
        capital: z.string(),
      }),
      prompt: 'Give the name and capital of France.',
      maxOutputTokens: 256,
    });
    console.log('[generateObject]', object);
    expect(object.capital.toLowerCase()).toContain('paris');
  });

  it('generateText with Output.object', async () => {
    const { output } = await generateText({
      model: hopscotch(MODEL),
      output: Output.object({
        schema: z.object({ name: z.string(), capital: z.string() }),
      }),
      prompt: 'Give the name and capital of Japan.',
      maxOutputTokens: 256,
    });
    console.log('[Output.object]', output);
    expect(output.capital.toLowerCase()).toContain('tokyo');
  });

  it(`generateText on a second model (${OTHER_MODEL})`, async () => {
    const { text } = await generateText({
      model: hopscotch.chatModel(OTHER_MODEL),
      prompt: 'Reply with the single word: pong',
      maxOutputTokens: 16,
    });
    console.log('[other model]', OTHER_MODEL, JSON.stringify(text));
    expect(text.length).toBeGreaterThan(0);
  });

  it(`embed (${EMBEDDING_MODEL})`, async () => {
    const { embedding, usage } = await embed({
      model: hopscotch.embeddingModel(EMBEDDING_MODEL),
      value: 'sunny day at the beach',
    });
    console.log('[embed]', EMBEDDING_MODEL, embedding.length, 'dims', usage);
    expect(embedding.length).toBeGreaterThan(0);
    expect(embedding.every(n => typeof n === 'number')).toBe(true);
  });

  it(`embedMany (${EMBEDDING_MODEL})`, async () => {
    const values = [
      'sunny day at the beach',
      'warm weather on the sand by the sea',
      'quarterly tax filing deadline',
    ];
    const { embeddings, usage } = await embedMany({
      model: hopscotch.embeddingModel(EMBEDDING_MODEL),
      values,
    });
    const near = cosineSimilarity(embeddings[0], embeddings[1]);
    const far = cosineSimilarity(embeddings[0], embeddings[2]);
    console.log(
      '[embedMany]',
      embeddings.length,
      'vectors of',
      embeddings[0].length,
      'dims, similar',
      near.toFixed(3),
      'unrelated',
      far.toFixed(3),
      usage,
    );
    expect(embeddings).toHaveLength(values.length);
    expect(new Set(embeddings.map(e => e.length)).size).toBe(1);
    expect(near).toBeGreaterThan(far);
  });
});
