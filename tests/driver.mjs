// Starts the built app with a data folder of its own and hands back its windows.
import { _electron } from "playwright-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export async function launch({ args = [], data = fs.mkdtempSync(path.join(os.tmpdir(), "aiw-test-")), settings } = {}) {
  if (settings) fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify(settings));
  const app = await _electron.launch({
    executablePath: require("electron"),
    args: [path.join(root, "out/main.cjs"), ...args],
    env: { ...process.env, AIWRITER_DATA_DIR: data, AIWRITER_TEST: "1" },
  });
  const page = await app.firstWindow();
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(`[page ${m.type()}]`, m.text().slice(0, 400)));
  page.on("pageerror", (e) => console.log("[pageerror]", String(e.stack ?? e).slice(0, 800)));
  return { app, page, data };
}
