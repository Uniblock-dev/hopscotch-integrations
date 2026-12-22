// Live check against Hopscotch with the values the extension registers.
//
// SillyTavern's server makes the upstream calls for a Custom connection: it
// discovers models with GET <custom_url>/models and sends chat completions to
// <custom_url>/chat/completions with "Authorization: Bearer <key>", after
// applying custom_include_body / custom_exclude_body (both empty here). This
// script repeats those calls with the registered definition. It does not run
// SillyTavern itself, which would need the key stored in its secrets.json.
import { DEFINITION } from '../index.js';

const key = process.env.HOPSCOTCH_API_KEY;
if (!key) throw new Error('HOPSCOTCH_API_KEY is not set');
const { custom_url: root, custom_model: model } = DEFINITION.defaults;
const auth = { Authorization: `Bearer ${key}` };

const list = await fetch(`${root}/models`, { headers: auth });
if (!list.ok) throw new Error(`models HTTP ${list.status}`);
const ids = (await list.json()).data.map((m) => m.id);
if (!ids.includes(model)) throw new Error(`${model} not in /models`);
for (const s of DEFINITION.models.suggestions) if (!ids.includes(s.id)) throw new Error(`suggestion ${s.id} not in /models`);
console.log(`discover: ${ids.length} models, ${model} present`);

// Fields SillyTavern sends for a Custom Chat Completion request.
const base = { model, temperature: 1, frequency_penalty: 0, presence_penalty: 0, top_p: 1 };
const post = (body) => fetch(`${root}/chat/completions`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...base, ...body }),
});

const chat = await post({ messages: [{ role: 'user', content: 'Reply with the single word: pong' }], max_tokens: 256, stream: false });
if (!chat.ok) throw new Error(`chat HTTP ${chat.status}`);
console.log('chat:', JSON.stringify((await chat.json()).choices[0].message.content));

const stream = await post({ messages: [{ role: 'user', content: 'Count from 1 to 5, comma separated.' }], max_tokens: 256, stream: true });
if (!stream.ok) throw new Error(`stream HTTP ${stream.status}`);
let text = '';
let chunks = 0;
let buf = '';
const decoder = new TextDecoder();
for await (const part of stream.body) {
    buf += decoder.decode(part, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('data:') || line === 'data: [DONE]') continue;
        const delta = JSON.parse(line.slice(5)).choices?.[0]?.delta;
        if (delta?.content) text += delta.content;
        chunks++;
    }
}
console.log(`stream: ${chunks} chunks ->`, JSON.stringify(text));

const tool = await post({
    messages: [{ role: 'user', content: 'What is the weather in Paris? Use the tool.' }],
    tools: [{ type: 'function', function: { name: 'get_weather', description: 'Get the weather for a city', parameters: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } } }],
    tool_choice: 'auto',
    max_tokens: 256,
    stream: false,
});
if (!tool.ok) throw new Error(`tool HTTP ${tool.status}`);
const call = (await tool.json()).choices[0].message.tool_calls?.[0];
if (!call) throw new Error('no tool call returned');
console.log('tool call:', call.function.name, call.function.arguments);
