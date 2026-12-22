// Registers the provider through SillyTavern's own registerCustomProvider()
// (vendored by scripts/vendor-st.sh) and checks what it normalizes to.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
    getCustomProvider,
    listCustomProviders,
    registerCustomProvider,
} from '../vendor/sillytavern/public/scripts/custom-providers.js';

const OWNER = 'third-party/SillyTavern-Hopscotch';
const calls = [];
globalThis.SillyTavern = {
    getContext: () => ({
        customProviders: {
            apiVersion: 1,
            // SillyTavern fills in the calling extension; the test names it.
            register: (id, definition) => {
                calls.push(id);
                return registerCustomProvider(OWNER, id, definition);
            },
        },
    }),
};

const ext = await import('../index.js');

afterEach(() => {
    ext.onDisable();
    calls.length = 0;
});

test('registers one provider that the host validator accepts', () => {
    ext.onActivate();
    assert.deepEqual(calls, ['hopscotch']);
    const provider = getCustomProvider(`${OWNER}:hopscotch`);
    assert.equal(provider.label, 'Hopscotch');
    assert.equal(provider.defaults.custom_url, 'https://api.hopscotchlabs.ai/v1');
    assert.equal(provider.defaults.custom_model, 'z-ai/glm-5.3');
    assert.equal(provider.defaults.custom_include_headers, '');
    assert.equal(provider.defaults.custom_exclude_body, '');
    assert.deepEqual(provider.models, { mode: 'discover', suggestions: [{ id: 'z-ai/glm-5.3', label: 'GLM-5.3' }] });
    assert.deepEqual(provider.auth, { mode: 'bearer', required: true });
    assert.equal(provider.documentationUrl, 'https://docs.hopscotchlabs.ai/');
    assert.equal(provider.supportUrl, 'https://hopscotchlabs.ai/');
});

test('activating twice registers once', () => {
    ext.onActivate();
    ext.onActivate();
    assert.deepEqual(calls, ['hopscotch']);
    assert.equal(listCustomProviders().length, 1);
});

test('disabling removes the provider and is idempotent', () => {
    ext.onActivate();
    ext.onDisable();
    ext.onDisable();
    assert.equal(listCustomProviders().length, 0);
});

test('does nothing on a SillyTavern without the Custom provider API', () => {
    const saved = globalThis.SillyTavern;
    const warn = console.warn;
    console.warn = () => {};
    try {
        globalThis.SillyTavern = { getContext: () => ({}) };
        ext.onActivate();
        assert.equal(listCustomProviders().length, 0);
    } finally {
        globalThis.SillyTavern = saved;
        console.warn = warn;
    }
});

test('the manifest wires the hooks to exported functions', async () => {
    const { readFile } = await import('node:fs/promises');
    const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
    assert.equal(manifest.js, 'index.js');
    for (const fn of Object.values(manifest.hooks)) assert.equal(typeof ext[fn], 'function');
});
