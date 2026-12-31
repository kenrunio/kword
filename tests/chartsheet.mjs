// Every designed chart on one page, to look at: node tests/chartsheet.mjs <folder> [page.json]
import { build } from "esbuild";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const dir = path.resolve(process.argv[2]);
await build({ entryPoints: ["src/engine/designs.ts"], bundle: true, format: "esm", outfile: path.join(dir, "d.mjs"), external: ["react", "@docx-editor.dev/*"], logLevel: "error", plugins: [{ name: "stub", setup: (b) => b.onLoad({ filter: /state\.ts$/ }, () => ({ contents: "export const ed=()=>null", loader: "js" })) }] });
const m = await import(pathToFileURL(path.join(dir, "d.mjs")) + "?" + Date.now());
const own = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")).map((s) => m.clean(s)) : null;
const list = own ?? m.DESIGNS.map((d) => ({ ...m.sampleOf(d), title: d.name, subtitle: "A line under the title says what is measured", source: "Source: example figures" }));
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1890, height: 900 } });
const per = 9;
await page.setContent("<body></body>");
const fn = fs.readFileSync(path.join(dir, "d.mjs"), "utf8").replace(/export\s*\{[\s\S]*\};?\s*$/, "window.D={DESIGNS,draw,heightOf,PALETTES};");
for (let k = 0; k * per < list.length; k++) {
  await page.setContent(`<body style="margin:8px;background:#ccd;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:start"></body>`);
  await page.addScriptTag({ content: `(()=>{${fn}})()` });
  await page.evaluate((specs) => {
    const c = document.createElement("canvas").getContext("2d");
    const font = "Calibri, Carlito, 'Segoe UI', sans-serif";
    const measure = (s, z, b) => ((c.font = `${b ? 700 : 400} ${z}px ${font}`), c.measureText(s).width);
    for (const s of specs) {
      const e = document.createElement("div");
      e.innerHTML = s ? window.D.draw(s, { colors: window.D.PALETTES.modern.colors, font, measure }, 605, window.D.heightOf(s, 605)) : "null spec";
      document.body.append(e);
    }
  }, list.slice(k * per, k * per + per));
  await page.screenshot({ path: path.join(dir, `sheet${k}.png`), fullPage: true });
}
// nothing may run off the edge, at any width a column can have, with figures and names longer than the examples
const off = await page.evaluate(() => {
  const c = document.createElement("canvas").getContext("2d");
  const font = "Calibri, Carlito, 'Segoe UI', sans-serif";
  const measure = (s, z, b) => ((c.font = `${b ? 700 : 400} ${z}px ${font}`), c.measureText(s).width);
  const out = new Set();
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  for (const d of window.D.DESIGNS)
    for (const w of [280, 400, 605, 760])
      for (const [big, names] of [[1, 0], [1000, 0], [1, 1]]) {
        const s = { type: d.id, title: "Title", subtitle: "", source: "", labels: true, colors: "auto", prefix: d.sample.prefix ?? "", suffix: d.sample.suffix ?? "", categories: d.sample.categories.map((n) => (names ? n + " and a longer name" : n)), series: d.sample.series.map(([name, v], j) => ({ name, values: v.map((q) => (q === null || (d.dates && j < 2) ? q : q * big)) })) };
        const h = window.D.heightOf(s, w);
        host.innerHTML = window.D.draw(s, { colors: window.D.PALETTES.modern.colors, font, measure }, w, h);
        for (const t of host.querySelectorAll("text")) {
          if (t.hasAttribute("transform")) continue;
          const b = t.getBBox();
          if (b.x < -1 || b.x + b.width > w + 1 || b.y < -2 || b.y + b.height > h + 3) out.add(`${d.id} w${w} x${big}${names ? " long names" : ""}: "${t.textContent}" ${Math.round(b.x)}..${Math.round(b.x + b.width)} y${Math.round(b.y + b.height)}/${h}`);
        }
      }
  return [...out];
});
console.log(off.length ? `Off the edge:\n${off.join("\n")}` : "Every word is inside its chart.");
await browser.close();
process.exitCode = off.length ? 1 : 0;
