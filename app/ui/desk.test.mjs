import { rmSync } from "node:fs";
import { build } from "esbuild";

const out = new URL("./.desk-build.cjs", import.meta.url);
await build({ entryPoints: ["desk.test.js"], bundle: true, platform: "node", outfile: ".desk-build.cjs", logLevel: "warning" });
try { await import(out); } finally { rmSync(out, { force: true }); }
