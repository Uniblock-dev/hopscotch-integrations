// Live check against Hopscotch. Needs HOPSCOTCH_API_KEY and a built dist/.
//
// 1. Runs the built bundle's listModels through a ctx whose http.fetch is the
//    real fetch (in Jan it is the host's checked fetch).
// 2. Does what Jan's host does with the manifest's provider declaration:
//    OpenAI-compatible chat completions against baseUrl with the key as a
//    Bearer token, plain, streaming and with a tool. Jan runs inference
//    itself, so this part exercises the manifest values, not bundle code.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const MODEL = process.env.HOPSCOTCH_TEST_MODEL ?? 'z-ai/glm-5.3'
const key = process.env.HOPSCOTCH_API_KEY
if (!key) throw new Error('HOPSCOTCH_API_KEY is not set')

const root = new URL('../', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
const provider = pkg.jan.contributes.providers[0]
const bundle = readFileSync(new URL('dist/index.js', root), 'utf8')
const sandbox = {}
vm.runInNewContext(`${bundle}\nthis.JanExtension = JanExtension`, sandbox)
const ext = sandbox.JanExtension

let handlers
const ctx = {
  subscriptions: { add: (d) => d },
  settings: { get: async (k) => (k === provider.apiKeySetting ? key : undefined) },
  providers: { registerProvider: (_id, h) => ((handlers = h), { dispose() {} }) },
  http: {
    fetch: async (url, init) => {
      const r = await fetch(url, init)
      return { status: r.status, headers: {}, body: await r.text() }
    },
  },
}
await ext.activate(ctx)
const models = await handlers.listModels()
const glm = models.find((m) => m.id === MODEL)
if (!glm) throw new Error(`${MODEL} missing from listModels`)
console.log(`listModels: ${models.length} chat models; ${MODEL} ->`, JSON.stringify(glm))

const post = (body) =>
  fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, ...body }),
  })

const chat = await post({
  messages: [{ role: 'user', content: 'Reply with the single word: pong' }],
  max_tokens: 256,
})
if (!chat.ok) throw new Error(`chat HTTP ${chat.status}`)
const chatJson = await chat.json()
console.log('chat:', JSON.stringify(chatJson.choices[0].message.content), chatJson.usage)

const stream = await post({
  messages: [{ role: 'user', content: 'Count from 1 to 5, comma separated.' }],
  max_tokens: 256,
  stream: true,
})
if (!stream.ok) throw new Error(`stream HTTP ${stream.status}`)
let text = ''
let chunks = 0
const decoder = new TextDecoder()
let buf = ''
for await (const part of stream.body) {
  buf += decoder.decode(part, { stream: true })
  let i
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim()
    buf = buf.slice(i + 1)
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (data === '[DONE]') continue
    const delta = JSON.parse(data).choices?.[0]?.delta
    if (delta?.content) text += delta.content
    chunks++
  }
}
console.log(`stream: ${chunks} chunks ->`, JSON.stringify(text))

const tool = await post({
  messages: [{ role: 'user', content: 'What is the weather in Paris? Use the tool.' }],
  tools: [
    {
      type: 'function',
      function: {
        name: 'get_weather',
        description: 'Get the weather for a city',
        parameters: {
          type: 'object',
          properties: { city: { type: 'string' } },
          required: ['city'],
        },
      },
    },
  ],
  max_tokens: 256,
})
if (!tool.ok) throw new Error(`tool HTTP ${tool.status}`)
const call = (await tool.json()).choices[0].message.tool_calls?.[0]
if (!call) throw new Error('no tool call returned')
console.log('tool call:', call.function.name, call.function.arguments)
