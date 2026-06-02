import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

mkdirSync(join(root, "docs"), { recursive: true });

await build({
  entryPoints: [join(root, "src/client.ts")],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020"],
  outfile: join(root, "docs/bundle.js"),
  platform: "browser",
});

copyFileSync(join(root, "public/index.html"), join(root, "docs/index.html"));

console.log("Static site built to docs/");
