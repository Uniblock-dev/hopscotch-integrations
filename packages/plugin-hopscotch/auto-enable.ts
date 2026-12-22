// Auto-enable check for the Hopscotch plugin.
//
// Plugin manifest entry point, referenced by package.json's
// `elizaos.plugin.autoEnableModule`. Env reads only.
type PluginAutoEnableContext = {
  env: Record<string, string | undefined>;
};

/** Enable when a Hopscotch API key is present in the environment. */
export function shouldEnable(ctx: PluginAutoEnableContext): boolean {
  const key = ctx.env.HOPSCOTCH_API_KEY;
  return Boolean(key && key.trim() !== "");
}
