import { rmSync } from "node:fs";
import { build } from "esbuild";

const out = new URL("./.test-build.cjs", import.meta.url);
await build({ entryPoints: ["diff.test.js"], bundle: true, platform: "node", jsx: "automatic", outfile: ".test-build.cjs", logLevel: "warning" });
try { await import(out); } finally { rmSync(out, { force: true }); }
