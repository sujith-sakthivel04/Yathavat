import { build } from "esbuild";

await build({ entryPoints: ["main.jsx"], bundle: true, minify: true, jsx: "automatic", loader: { ".css": "text" }, target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, outfile: "../static/app.js", logLevel: "info" });

/* The reader that works in the browser is its own file, fetched only when somebody brings a page. */
await build({ entryPoints: ["src/own/worker.js"], bundle: true, minify: true, format: "iife", target: "es2022", define: { "import.meta.url": "self.location.href" }, external: ["module", "node:*"], outfile: "../static/own/worker.js", logLevel: "info" });
