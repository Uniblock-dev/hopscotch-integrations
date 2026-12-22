// Builds dist/node and dist/browser ESM bundles plus type declarations.
import { $ } from "bun";

await $`rm -rf dist`;
const external = ["@elizaos/core", "@ai-sdk/openai-compatible", "ai"];
for (const [target, dir, name] of [
  ["node", "dist/node", "index.node.js"],
  ["browser", "dist/browser", "index.browser.js"],
] as const) {
  const result = await Bun.build({
    entrypoints: ["src/index.ts"],
    outdir: dir,
    naming: name,
    target,
    format: "esm",
    external,
    sourcemap: "external",
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    process.exit(1);
  }
}
await $`tsc -p tsconfig.build.json`;
