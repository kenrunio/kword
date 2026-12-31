# Kword: notes for Claude

Electron + React + TypeScript. `docs/design.md` says how it works; read it first.

- **Build folder:** `C:/dev/ai_writer_build` (dependencies, output, installer). `node_modules`, `out`
  and `release` (the installer) here are links to it. `AIWRITER_BUILD_DIR` moves it. Do not build a release while tests run: both use `out`.
- **Before a commit:** `npx tsc --noEmit`, `npm test`, `npm run e2e`.
- **Engine licence:** only `@docx-editor.dev/{core,react,fonts,i18n}` (Apache-2.0). Never install or copy from
  `pro`, `editor-api`, `docx-to-pdf` or `telemetry`, which are commercial. Never call `googleFonts()`.
- **Word stays the default for .docx.** The installer only adds "Open with".
- **Dictionaries:** only English is shipped. Never bundle the others: several are GPL or AGPL.
- **The AI runs as the signed-in command-line program.** Never ask for or store a key.

## Design standard: deliberate exceptions

The interface follows `design_system/DESIGN.md` except where the owner asked for Word 2007 (December 2026):

- Office 2007's look (Blue, Silver and Black themes, ribbon, round button) replaces the standard's tokens and
  dark mode. The page is always paper.
- Ribbon and dialog labels use Word's own names and capitals ("Format Painter").
- Charts in a document follow Word's look and the document's theme colours. They are pictures on a page: no tooltip.
- A desktop window, 760 px at the narrowest. No phone layout.
