import {
  OpenAICompatibleChatLanguageModel,
  OpenAICompatibleEmbeddingModel,
} from '@ai-sdk/openai-compatible';
import {
  NoSuchModelError,
  type EmbeddingModelV4,
  type LanguageModelV4,
  type ProviderV4,
} from '@ai-sdk/provider';
import {
  loadApiKey,
  withoutTrailingSlash,
  withUserAgentSuffix,
  type FetchFunction,
} from '@ai-sdk/provider-utils';
import type { HopscotchChatModelId } from './hopscotch-chat-settings';
import type { HopscotchEmbeddingModelId } from './hopscotch-embedding-settings';
import { VERSION } from './version';

export interface HopscotchProviderSettings {
  /**
   * Hopscotch API key. Defaults to the `HOPSCOTCH_API_KEY` environment variable.
   */
  apiKey?: string;
  /**
   * Base URL for the API calls. Defaults to `https://api.hopscotchlabs.ai/v1`.
   */
  baseURL?: string;
  /**
   * Custom headers to include in the requests.
   */
  headers?: Record<string, string>;
  /**
   * Custom fetch implementation. You can use it as a middleware to intercept
   * requests, or to provide a custom fetch implementation for e.g. testing.
   */
  fetch?: FetchFunction;
}

export interface HopscotchProvider extends ProviderV4 {
  /**
   * Creates a Hopscotch chat model for text generation.
   */
  (modelId: HopscotchChatModelId): LanguageModelV4;

  /**
   * Creates a Hopscotch chat model for text generation.
   */
  languageModel(modelId: HopscotchChatModelId): LanguageModelV4;

  /**
   * Creates a Hopscotch chat model for text generation.
   */
  chatModel(modelId: HopscotchChatModelId): LanguageModelV4;

  /**
   * Creates a Hopscotch embedding model. Calls `POST /v1/embeddings`.
   */
  embeddingModel(modelId: HopscotchEmbeddingModelId): EmbeddingModelV4;

  /**
   * @deprecated Use `embeddingModel` instead.
   */
  textEmbeddingModel(modelId: HopscotchEmbeddingModelId): EmbeddingModelV4;

  /**
   * Not supported by this package. Always throws `NoSuchModelError`.
   */
  imageModel(modelId: string): never;
}

export const DEFAULT_HOPSCOTCH_BASE_URL = 'https://api.hopscotchlabs.ai/v1';

export function createHopscotch(
  options: HopscotchProviderSettings = {},
): HopscotchProvider {
  const baseURL =
    withoutTrailingSlash(options.baseURL) ?? DEFAULT_HOPSCOTCH_BASE_URL;

  const getHeaders = () =>
    withUserAgentSuffix(
      {
        Authorization: `Bearer ${loadApiKey({
          apiKey: options.apiKey,
          environmentVariableName: 'HOPSCOTCH_API_KEY',
          description: 'Hopscotch',
        })}`,
        ...options.headers,
      },
      `ai-sdk/hopscotch/${VERSION}`,
    );

  const createChatModel = (modelId: HopscotchChatModelId) =>
    new OpenAICompatibleChatLanguageModel(modelId, {
      provider: 'hopscotch.chat',
      url: ({ path }) => `${baseURL}${path}`,
      headers: getHeaders,
      fetch: options.fetch,
      includeUsage: true,
      supportsStructuredOutputs: true,
    });

  const createEmbeddingModel = (modelId: HopscotchEmbeddingModelId) =>
    new OpenAICompatibleEmbeddingModel(modelId, {
      provider: 'hopscotch.embedding',
      url: ({ path }) => `${baseURL}${path}`,
      headers: getHeaders,
      fetch: options.fetch,
    });

  const provider = function (modelId: HopscotchChatModelId) {
    if (new.target) {
      throw new Error(
        'The Hopscotch model function cannot be called with the new keyword.',
      );
    }
    return createChatModel(modelId);
  };

  provider.specificationVersion = 'v4' as const;
  provider.languageModel = createChatModel;
  provider.chatModel = createChatModel;
  provider.embeddingModel = createEmbeddingModel;
  provider.textEmbeddingModel = createEmbeddingModel;
  provider.imageModel = (modelId: string): never => {
    throw new NoSuchModelError({ modelId, modelType: 'imageModel' });
  };

  return provider as HopscotchProvider;
}

/**
 * Default Hopscotch provider instance. Reads the API key from `HOPSCOTCH_API_KEY`.
 */
export const hopscotch = createHopscotch();
