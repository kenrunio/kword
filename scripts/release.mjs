// Build the Windows installer: npm run release
// → <build folder>/release/Kword <version> setup.exe (NSIS, per user, no admin needed).
// It stays outside Google Drive: an installer started from a folder Drive is uploading can fail.
// The project's "release" folder is a link to it, which Drive does not sync.
import "./build.mjs";
import { build, Platform } from "electron-builder";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = process.env.AIWRITER_BUILD_DIR || "C:/dev/ai_writer_build";
const { version, description, author } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
// the built app needs nothing from node_modules: everything is bundled
const appDir = path.join(home, "app");
const release = path.join(home, "release");
fs.mkdirSync(release, { recursive: true });
const link = path.join(root, "release");
if (!fs.existsSync(link)) fs.symlinkSync(release, link, "junction");
fs.rmSync(appDir, { recursive: true, force: true });
fs.cpSync(path.join(home, "out"), appDir, { recursive: true });
fs.writeFileSync(path.join(appDir, "package.json"), JSON.stringify({ name: "kword", productName: "Kword", version, description, author, main: "main.cjs" }, null, 2));
fs.copyFileSync(path.join(root, "THIRD_PARTY.md"), path.join(appDir, "THIRD_PARTY.md"));
fs.copyFileSync(path.join(root, "LICENSE"), path.join(appDir, "LICENSE"));
const files = await build({
  targets: Platform.WINDOWS.createTarget("nsis"),
  projectDir: appDir,
  publish: "never",
  config: {
    appId: "com.duvz.aiwriter",
    productName: "Kword",
    electronVersion: createRequire(import.meta.url)("electron/package.json").version,
    electronLanguages: ["en-US", "en-GB"],
    npmRebuild: false,
    directories: { output: release, buildResources: path.join(root, "build") },
    win: { icon: path.join(root, "build/icon.ico"), signAndEditExecutable: true },
    nsis: {
      oneClick: true,
      perMachine: false,
      createDesktopShortcut: "always",
      createStartMenuShortcut: true,
      shortcutName: "Kword",
      deleteAppDataOnUninstall: false,
      include: path.join(root, "build/installer.nsh"),
      artifactName: "Kword ${version} setup.${ext}",
    },
  },
});
for (const f of files.filter((q) => q.endsWith(".exe"))) console.log(`[release] ${f} (${(fs.statSync(f).size / 1e6).toFixed(0)} MB)`);
