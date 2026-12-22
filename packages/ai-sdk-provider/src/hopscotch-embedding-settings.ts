/**
 * Hopscotch embedding model ids use the `provider/model` form, for example
 * `cohere/embed-english-v3.0`. Models that serve embeddings list `embeddings`
 * in `uniblock.endpoint_families` in `GET https://api.hopscotchlabs.ai/v1/models`.
 */
export type HopscotchEmbeddingModelId =
  | 'cohere/embed-english-v3.0'
  | 'deepinfra/bge-m3'
  | 'google-aistudio/gemini-embedding-001'
  | (string & {});
