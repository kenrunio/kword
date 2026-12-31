// Start the built app: npm start
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
spawn(createRequire(import.meta.url)("electron"), [path.join(root, "out/main.cjs"), ...process.argv.slice(2)], { stdio: "inherit" }).on("exit", (c) => process.exit(c ?? 0));
