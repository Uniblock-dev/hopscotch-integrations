/**
 * Hopscotch provider extension for SillyTavern.
 *
 * Adds Hopscotch to the Chat Completion source list, in the "Custom Providers" group.
 * Under the hood it is a Custom (OpenAI-compatible) connection with the Hopscotch endpoint,
 * model discovery and bearer key handling filled in. The extension only describes the connection.
 * It never connects on its own and never stores or reads a key: the user picks the provider,
 * chooses a key and clicks Connect.
 *
 * Based on https://github.com/SillyTavern/Extension-ProviderExample (AGPL-3.0).
 */

/* global SillyTavern */

// Types from SillyTavern. They resolve when this folder sits in SillyTavern's
// public/scripts/extensions/third-party/ folder and change nothing at runtime.
/** @typedef {import('../../../custom-providers.js').CustomProviderDefaults} CustomProviderDefaults */
/** @typedef {import('../../../custom-providers.js').ModelSetup} ModelSetup */
/** @typedef {import('../../../custom-providers.js').AuthPolicy} AuthPolicy */
/** @typedef {import('../../../custom-providers.js').Registration} Registration */

// ===== 1: identity ==========================================================
// Saved connections refer to this id. Do not change it after release.
export const PROVIDER_ID = 'hopscotch';
export const PROVIDER_LABEL = 'Hopscotch';

// ===== 2: connection ========================================================
/** @type {CustomProviderDefaults} */
export const CONNECTION = {
    custom_url: 'https://api.hopscotchlabs.ai/v1',
    custom_model: 'z-ai/glm-5.3',
};

// ===== 3: models, key and links =============================================
/** @type {ModelSetup} */
export const MODELS = {
    // Hopscotch lists its models at <custom_url>/models. Ids are provider/model.
    mode: 'discover',
    suggestions: [
        { id: 'z-ai/glm-5.3', label: 'GLM-5.3' },
    ],
};

/** @type {AuthPolicy} */
export const AUTH = { mode: 'bearer', required: true };

export const LINKS = {
    documentationUrl: 'https://docs.hopscotchlabs.ai',
    supportUrl: 'https://hopscotchlabs.ai',
    note: 'Create an API key at platform.hopscotchlabs.ai/keys.',
};

/** The definition passed to customProviders.register(). */
export const DEFINITION = Object.freeze({
    label: PROVIDER_LABEL,
    defaults: CONNECTION,
    models: MODELS,
    auth: AUTH,
    ...LINKS,
});

// ===== Registration =========================================================

const LOG_PREFIX = `[Provider: ${PROVIDER_LABEL}]`;
/** @type {Registration|null} */
let registration = null;

/** Runs on "activate" and "enable". Both can fire, so registering twice must be harmless. */
export function onActivate() {
    if (registration) {
        return;
    }

    const { customProviders } = SillyTavern.getContext();
    if (!customProviders || customProviders.apiVersion !== 1) {
        console.warn(`${LOG_PREFIX} This SillyTavern version does not support Custom providers (API version 1). Nothing was added.`);
        return;
    }

    try {
        registration = customProviders.register(PROVIDER_ID, DEFINITION);
    } catch (error) {
        // An invalid definition is rejected with a message that names the field.
        console.error(`${LOG_PREFIX} Could not register the provider:`, error);
    }
}

/** Runs on "disable", "delete" and "clean". Connections the user saved keep working without the extension. */
export function onDisable() {
    if (!registration) {
        return;
    }
    registration.unregister();
    registration = null;
}
