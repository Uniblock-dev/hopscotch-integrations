import { type IAgentRuntime, logger } from "@elizaos/core";
import { getApiKeyOptional, isBrowser } from "./utils/config";

export function initializeHopscotch(_config: Record<string, string>, runtime: IAgentRuntime): void {
  const apiKey = getApiKeyOptional(runtime);
  if (!apiKey && !isBrowser()) {
    logger.warn(
      "HOPSCOTCH_API_KEY is not set - Hopscotch functionality will be limited. " +
        "Set HOPSCOTCH_API_KEY in your environment variables or runtime settings.",
    );
    return;
  }
  if (apiKey) logger.log("Hopscotch API key configured");
}
