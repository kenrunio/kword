// Build the app into out/ (the main process with esbuild, the interface with Vite).
import { build as esbuild } from "esbuild";
import { build as vite } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = process.env.AIWRITER_BUILD_DIR || "C:/dev/ai_writer_build";
export const out = path.join(home, "out");
fs.mkdirSync(out, { recursive: true });
const link = path.join(root, "out");
if (!fs.existsSync(link)) fs.symlinkSync(out, link, "junction");
await Promise.all([
  esbuild({ entryPoints: { main: path.join(root, "electron/main.ts"), preload: path.join(root, "electron/preload.ts") }, outdir: out, outExtension: { ".js": ".cjs" }, bundle: true, platform: "node", format: "cjs", target: "node22", external: ["electron"], logLevel: "warning" }),
  vite({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "warn", build: { outDir: path.join(out, "ui"), emptyOutDir: true } }),
]);
// what the PDF reader fetches when a page needs it: Asian character maps, stand-in fonts, picture decoders
for (const d of ["cmaps", "standard_fonts", "wasm"]) fs.cpSync(path.join(root, "node_modules/pdfjs-dist", d), path.join(out, "ui/pdfjs", d), { recursive: true, dereference: true });
if (fs.existsSync(path.join(root, "build/icon.png"))) fs.copyFileSync(path.join(root, "build/icon.png"), path.join(out, "icon.png"));
fs.copyFileSync(path.join(root, "package.json"), path.join(out, "package.json"));
console.log("[build] done");
