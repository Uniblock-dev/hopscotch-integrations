// activate() and the model mapping against an in-memory context.
import { describe, expect, it, vi } from 'vitest'
import {
  DisposableStore,
  Emitter,
  type ExtensionContext,
  type HttpRequestInit,
  type HttpResponse,
  type ProviderHandlers,
  type SettingValue,
} from '@janhq/extension-api'
import { activate, toProviderModel } from '../index.js'

const unused = () => {
  throw new Error('not used')
}

const MODELS = {
  data: [
    {
      id: 'z-ai/glm-5.3',
      uniblock: {
        display_name: 'GLM-5.3',
        endpoint_families: ['chat_completions'],
        modalities_in: ['text'],
        capabilities: { tools: 'unknown', vision: 'no' },
      },
    },
    {
      id: 'google/gemini-3.8-flash',
      uniblock: {
        display_name: 'Gemini 3.8 Flash',
        endpoint_families: ['chat_completions'],
        modalities_in: ['text', 'image'],
        capabilities: { tools: 'yes', vision: 'yes' },
      },
    },
    {
      id: 'acme/no-tools',
      uniblock: {
        endpoint_families: ['chat_completions'],
        capabilities: { tools: 'no' },
      },
    },
    {
      id: 'acme/image-gen',
      uniblock: { endpoint_families: ['image_generations'] },
    },
    { id: 'acme/plain' },
    { nope: true },
  ],
}

function fakeContext(apiKey: string, reply: HttpResponse) {
  const providers = new Map<string, ProviderHandlers>()
  const fetch = vi.fn(
    async (url: string, init?: HttpRequestInit): Promise<HttpResponse> => {
      void url
      void init
      return reply
    }
  )
  const ctx: ExtensionContext = {
    extension: {
      id: 'hopscotchlabs.hopscotch',
      version: '0.1.0',
      displayName: 'Hopscotch',
    },
    subscriptions: new DisposableStore(),
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: {
      get: async <T extends SettingValue>(key: string) =>
        (key === 'apiKey' ? apiKey : undefined) as T | undefined,
      set: unused,
      onDidChange: new Emitter<{ key: string; value: SettingValue }>().event,
    },
    storage: { get: unused, set: unused, delete: unused, keys: unused },
    commands: { registerCommand: unused, execute: unused },
    ui: { notify: unused, setStatusItem: unused },
    conversations: {
      listThreads: unused,
      getThread: unused,
      listMessages: unused,
      createThread: unused,
      appendMessage: unused,
      onDidCreateMessage: unused,
      onDidDeleteThread: unused,
    },
    tools: { registerTool: unused },
    providers: {
      registerProvider: (id, handlers) => {
        providers.set(id, handlers)
        return { dispose: () => void providers.delete(id) }
      },
    },
    http: { fetch },
    proposed: {},
  }
  return { ctx, providers, fetch }
}

const ok = (body: unknown): HttpResponse => ({
  status: 200,
  headers: {},
  body: JSON.stringify(body),
})

describe('hopscotch activate', () => {
  it('registers the declared provider and nothing else', async () => {
    const f = fakeContext('', ok(MODELS))
    await activate(f.ctx)
    expect([...f.providers.keys()]).toEqual(['hopscotch'])
    expect(f.fetch).not.toHaveBeenCalled()
  })

  it('lists chat models with their capabilities', async () => {
    const f = fakeContext(' test-key ', ok(MODELS))
    await activate(f.ctx)
    const models = await f.providers.get('hopscotch')!.listModels!()
    expect(models).toEqual([
      {
        id: 'z-ai/glm-5.3',
        displayName: 'GLM-5.3',
        capabilities: ['completion', 'tools'],
      },
      {
        id: 'google/gemini-3.8-flash',
        displayName: 'Gemini 3.8 Flash',
        capabilities: ['completion', 'tools', 'vision'],
      },
      { id: 'acme/no-tools', capabilities: ['completion'] },
      { id: 'acme/plain', capabilities: ['completion', 'tools'] },
    ])
    expect(f.fetch).toHaveBeenCalledWith(
      'https://api.hopscotchlabs.ai/v1/models',
      {
        headers: {
          Accept: 'application/json',
          Authorization: 'Bearer test-key',
        },
      }
    )
  })

  it('sends no Authorization header without a key', async () => {
    const f = fakeContext('', ok({ data: [] }))
    await activate(f.ctx)
    await f.providers.get('hopscotch')!.listModels!()
    expect(f.fetch.mock.calls[0][1]).toEqual({
      headers: { Accept: 'application/json' },
    })
  })

  it('fails the listing on an HTTP error', async () => {
    const f = fakeContext('bad', { status: 401, headers: {}, body: '{}' })
    await activate(f.ctx)
    await expect(f.providers.get('hopscotch')!.listModels!()).rejects.toThrow(
      'HTTP 401'
    )
  })

  it('stops serving once its subscriptions are disposed', async () => {
    const f = fakeContext('', ok(MODELS))
    await activate(f.ctx)
    f.ctx.subscriptions.dispose()
    expect(f.providers.size).toBe(0)
  })
})

describe('toProviderModel', () => {
  it('skips entries without an id and non-chat models', () => {
    expect(toProviderModel({ id: '' })).toBeUndefined()
    expect(
      toProviderModel({
        id: 'x/emb',
        uniblock: { endpoint_families: ['embeddings'] },
      })
    ).toBeUndefined()
  })
})
