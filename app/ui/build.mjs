import { build } from "esbuild";

await build({ entryPoints: ["main.jsx"], bundle: true, minify: true, jsx: "automatic", loader: { ".css": "text" }, target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, outfile: "../static/app.js", logLevel: "info" });
