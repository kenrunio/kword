// Install the dependencies outside Google Drive and link them here, so Drive does not sync them.
// npm replaces a linked node_modules, so it runs in the build folder and the link points there.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = process.env.AIWRITER_BUILD_DIR || "C:/dev/ai_writer_build";
const deps = path.join(home, "deps");
fs.mkdirSync(deps, { recursive: true });
fs.copyFileSync(path.join(root, "package.json"), path.join(deps, "package.json"));
const lock = path.join(root, "package-lock.json");
if (fs.existsSync(lock)) fs.copyFileSync(lock, path.join(deps, "package-lock.json"));
const r = spawnSync("npm", ["install", "--no-audit", "--no-fund"], { cwd: deps, stdio: "inherit", shell: true });
if (r.status) process.exit(r.status);
fs.copyFileSync(path.join(deps, "package-lock.json"), lock);
// Electron fetches its program in a step of its own, which some npm settings skip
if (!fs.existsSync(path.join(deps, "node_modules/electron/path.txt"))) {
  const e = spawnSync(process.execPath, ["install.js"], { cwd: path.join(deps, "node_modules/electron"), stdio: "inherit" });
  if (e.status) process.exit(e.status);
}
const link = path.join(root, "node_modules");
if (!fs.existsSync(link)) fs.symlinkSync(path.join(deps, "node_modules"), link, "junction");
console.log(`[setup] dependencies in ${deps}`);
