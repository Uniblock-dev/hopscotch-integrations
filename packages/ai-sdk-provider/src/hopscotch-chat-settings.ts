/**
 * Hopscotch model ids use the `provider/model` form, for example `z-ai/glm-5.3`.
 * The full list is returned by `GET https://api.hopscotchlabs.ai/v1/models`.
 */
export type HopscotchChatModelId = 'z-ai/glm-5.3' | (string & {});
