// The built app, driven like a person would. `node tests/e2e.mjs` runs every part, ten at a time;
// name parts to run only those: `node tests/e2e.mjs ai files`.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync, strFromU8 } from "fflate";
import { launch } from "./driver.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(os.tmpdir(), "aiw-shots");
fs.mkdirSync(shots, { recursive: true });
let bad = 0;
let good = 0;

async function start(o = {}) {
  const { app, page, data } = await launch(o);
  await page.waitForFunction(() => window.ed && document.querySelector(".docx-page"), null, { timeout: 30000 });
  page.setDefaultTimeout(6000);
  await page.waitForTimeout(700);
  const t = {
    app, page, data,
    dir: fs.mkdtempSync(path.join(os.tmpdir(), "aiw-files-")),
    key: async (...k) => { for (const q of k) await page.keyboard.press(q); await page.waitForTimeout(60); },
    type: async (s, delay = 4) => { await page.keyboard.type(s, { delay }); await page.waitForTimeout(80); },
    ev: (f, a) => page.evaluate(f, a),
    texts: () => page.evaluate(() => window.ed.getParagraphs().map((p) => p.text)),
    snap: (f) => page.evaluate(`(${f})(window.ed.snapshot())`),
    fmt: () => page.evaluate(() => window.ed.snapshot().formatting ?? {}),
    tab: async (id) => { await page.locator(`[data-tab="${id}"]`).click(); await page.waitForTimeout(80); },
    rb: async (label, n = 0) => { await page.locator(`.ribbon-body .rb[aria-label="${label}"], .ribbon-body .rb:has-text("${label}")`).nth(n).click(); await page.waitForTimeout(150); },
    menu: async (label) => { await page.locator(`.popup .menu-item:has-text("${label}")`).first().click(); await page.waitForTimeout(250); },
    clear: async () => { await t.ev(() => { window.ed.focus(); window.ed.exec({ type: "selectAll" }); }); await t.key("Delete"); await t.ev(() => window.ed.exec({ type: "clearFormatting" })); },
    shot: (n) => page.screenshot({ path: path.join(shots, `${n}.png`) }),
    xml: async (part = "word/document.xml") => {
      const b = await page.evaluate(async () => Array.from(new Uint8Array(await window.ed.save())));
      return strFromU8(unzipSync(new Uint8Array(b))[part] ?? new Uint8Array());
    },
    // answer the system's file windows without showing them
    saveTo: (p) => app.evaluate(({ dialog }, q) => { dialog.showSaveDialog = async () => ({ canceled: !q, filePath: q }); }, p),
    openFrom: (p) => app.evaluate(({ dialog }, q) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [q] }); }, p),
  };
  return t;
}
const check = (part) => (name, ok, got) => {
  if (ok) good++;
  else (bad++, console.log(`FAIL [${part}] ${name}`, got === undefined ? "" : JSON.stringify(got).slice(0, 300)));
};
const parts = {
  async typing(t, is) {
    await t.type("teh cat sat. it said \"hi\" ");
    is("autocorrect, capitals, quotes", (await t.texts())[0] === "The cat sat. It said “hi” ", await t.texts());
    await t.key("Control+z");
    await t.clear();
    await t.type("* first");
    await t.key("Enter");
    await t.type("second");
    is("typed bullet list", /<w:numPr>/.test(await t.xml()) && /^first,second$/i.test((await t.texts()).join()), await t.texts());
    await t.key("Enter", "Enter");
    await t.type("see www.example.com now");
    is("typed link", (await t.xml()).includes("w:hyperlink"));
    await t.clear();
    await t.type("Plain ");
    await t.key("Control+b");
    await t.type("strong");
    is("Ctrl+B", (await t.fmt()).bold === true);
    await t.key("Control+b", "Control+e");
    is("Ctrl+E", (await t.fmt()).alignment === "center", await t.fmt());
    await t.key("Control+l", "Control+Alt+1");
    is("Ctrl+Alt+1", (await t.fmt()).styleId === "Heading1", await t.fmt());
    await t.key("Control+Shift+n", "Control+2");
    is("Ctrl+2", (await t.fmt()).lineSpacing?.value === 2, (await t.fmt()).lineSpacing);
    await t.key("Control+a", "Control+BracketRight");
    is("Ctrl+]", (await t.fmt()).fontSizePt === 12, await t.fmt());
    await t.key("Shift+F3");
    await t.page.waitForTimeout(400);
    is("Shift+F3", /PLAIN|plain/.test((await t.texts())[0]), await t.texts());
    await t.key("Control+Shift+k");
    await t.page.waitForTimeout(300);
    is("Ctrl+Shift+K", /w:smallCaps/.test(await t.xml()));
    await t.key("Control+Space");
    // KeyTips
    await t.key("Alt");
    await t.page.waitForTimeout(150);
    is("Alt shows key tips", (await t.page.locator(".keytip").count()) >= 8, await t.page.locator(".keytip").count());
    await t.shot("keytips");
    await t.key("n");
    await t.page.waitForTimeout(150);
    is("tab by letter", (await t.page.locator(".tab.on").textContent()) === "Insert", await t.page.locator(".tab.on").textContent());
    await t.key("Escape", "Escape");
    // context menu with spelling
    await t.clear();
    await t.type("A recieved letter and a mistaek here");
    await t.page.waitForTimeout(1200);
    const at = await t.ev(() => { const w = document.createTreeWalker(document.querySelector(".docx-page"), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const i = w.currentNode.data.indexOf("mistaek"); if (i >= 0) { const r = document.createRange(); r.setStart(w.currentNode, i + 2); r.setEnd(w.currentNode, i + 3); const b = r.getBoundingClientRect(); return { x: b.x + 2, y: b.y + b.height / 2 }; } } });
    await t.page.mouse.click(at.x, at.y, { button: "right" });
    await t.page.waitForTimeout(500);
    await t.shot("spelling");
    is("spelling menu", (await t.page.locator(".popup .menu-item").first().textContent()) === "mistake", await t.page.locator(".popup .menu-item").allTextContents());
    await t.menu("mistake");
    is("spelling fixed", (await t.texts())[0].endsWith("mistake here"), await t.texts());
    // find and replace
    await t.key("Control+h");
    await t.page.locator('.dlg input').first().fill("letter");
    await t.page.locator('.dlg input').nth(1).fill("parcel");
    await t.page.locator('.dlg .btn:has-text("Replace all")').click();
    await t.page.waitForTimeout(200);
    is("replace all", (await t.texts())[0].includes("parcel"), await t.texts());
    await t.shot("replace");
    await t.key("Escape");
    is("Escape closes and the document has the keys", (await t.page.locator(".dlg").count()) === 0 && (await t.ev(() => !!document.activeElement?.closest(".desk-view"))));
    // cut and paste
    await t.key("Control+a", "Control+x");
    await t.page.waitForTimeout(200);
    is("cut", (await t.texts()).join("") === "", await t.texts());
    await t.key("Control+v");
    await t.page.waitForTimeout(400);
    is("paste", (await t.texts()).join("").includes("parcel"), await t.texts());
  },

  async charts(t, is) {
    const wait = (n = 700) => t.page.waitForTimeout(n);
    const media = async () => t.ev(async () => { const p = await window.aiwTest.readPkg(); const f = Object.keys(p.files).filter((n) => /media\/.*png$/.test(n)); return f.map((n) => window.aiwTest.charts.getSpec(p.files[n])).filter(Boolean); });
    const picked = () => t.ev(() => window.aiwTest.app().picked?.spec ?? null);
    const cell = (n) => t.page.locator(`.popup .pic-cell[aria-label="${n}"]`).click();
    const done = async () => { await t.page.locator(".dlg .btn.primary").click(); await wait(1100); };
    const at = async (sel, twice) => { const b = await t.page.locator(sel).last().boundingBox(); await t.page.mouse[twice ? "dblclick" : "click"](b.x + b.width / 2, b.y + b.height / 2); };
    const drawn = (twice) => at(".desk-view .docx-page img", twice);
    await t.type("Before the chart");
    await t.key("Enter");
    await t.tab("insert");
    await t.rb("Chart"); await wait(300);
    is("the menu", (await t.page.locator(".popup .pic-cell").count()) === 46 && (await t.page.locator(".popup .chart-pic svg").count()) === 46, await t.page.locator(".popup .pic-cell").count());
    await t.shot("chart-menu");
    await cell("Waterfall (bridge)"); await wait(300);
    await t.page.locator(".dlg .field input").first().fill("From 2025 to 2026");
    await t.shot("chart-dialog");
    await done();
    is("a designed chart in the file", (await media()).at(-1)?.title === "From 2025 to 2026" && /descr="From 2025 to 2026/.test(await t.xml()), await media());
    await drawn(); await wait();
    is("clicking it brings its figures", (await picked())?.type === "waterfall", await picked());
    is("and its tab", (await t.page.locator('[data-tab="design-chart"].on').count()) === 1);
    await t.shot("chart-designed");
    // edit by double click; one Ctrl+Z takes the edit back
    await drawn(true); await wait(400);
    await t.page.locator('.dlg input[aria-label="Profit, Volume"]').fill("50"); await done();
    is("figures changed", (await media()).some((s) => s.series[0].values[1] === 50), await media());
    is("still selected", (await picked())?.series[0].values[1] === 50, await picked());
    await t.key("Control+z"); await wait();
    is("one undo", JSON.stringify((await media()).map((s) => s.series[0].values[1])) === "[34]" || (await t.ev(() => document.querySelectorAll(".desk-view .docx-page img").length)) === 1 && !/160: 50/.test(await t.xml()) && /Volume: 34/.test(await t.xml()), await media());
    // bad cells and missing columns are said, and stop it
    await drawn(); await wait();
    await t.rb("Edit Data"); await wait(300);
    await t.page.locator('.dlg input[aria-label="Profit, Volume"]').fill("abc");
    is("a bad cell stops it", await t.page.locator(".dlg .btn.primary").isDisabled());
    await t.page.locator('.dlg input[aria-label="Profit, Volume"]').fill("34");
    await t.page.locator(".dlg select").first().selectOption("target");
    is("missing columns are said", /needs 2 columns/.test(await t.page.locator(".design-eg").textContent()), await t.page.locator(".design-eg").textContent());
    await t.key("Escape"); await wait(200);
    // to another kind, to a Word chart, and back
    await t.rb("Colours"); await t.menu("Forest"); await wait(900);
    is("colours", (await picked())?.colors === "forest", await picked());
    await t.rb("Change Chart Type"); await cell("Ranked bars"); await wait(300); await done();
    is("changed kind keeps the figures", (await picked())?.type === "ranked" && (await picked()).series[0].values[0] === 120, await picked());
    await t.rb("Change Chart Type"); await cell("Column"); await wait(300); await done();
    const x1 = await t.xml();
    is("into a Word chart", /drawingml\/2006\/chart/.test(x1) && !/a:blip/.test(x1) && (await t.texts())[0] === "Before the chart", x1.slice(-600));
    await at(".desk-view .aiw-chart"); await wait();
    await t.rb("Change Chart Type"); await cell("Lollipop"); await wait(300); await done();
    const x2 = await t.xml();
    is("and back", !/drawingml\/2006\/chart/.test(x2) && /a:blip/.test(x2), x2.slice(-600));
    // saved, opened again, still a chart
    const p = path.join(t.dir, "c.docx");
    await t.saveTo(p); await t.ev(() => window.aiwTest.files.saveAs("docx")); await wait();
    await t.ev((q) => window.aiwTest.files.openHere(q), p); await wait(1200);
    await drawn(); await wait();
    is("still a chart after opening", (await picked())?.type === "lollipop", await picked());
    const md = await t.ev(() => window.aiwTest.files.toMarkdown());
    is("a table in Markdown", md.text.includes("| Volume | $34M |".replace("$", "").replace("M", "")) && md.lost.charts === 1 && md.lost.pictures === 0, md);
    // from the AI
    await t.clear(); await t.type("{add a bridge}"); await wait(2500);
    is("the AI's chart", (await media()).some((s) => s.title === "Profit" && s.series[0].values[1] === 30), await media());
    await t.shot("chart-ai");
    // every kind becomes a picture that can be read back
    const all = await t.ev(async () => { const c = window.aiwTest.charts; const out = []; for (const d of c.DESIGNS) { const p = await c.ready(c.sampleOf(d)); if (c.getSpec(p.bytes)?.type !== d.id || p.bytes.length < 9000) out.push([d.id, p.bytes.length]); } return out; });
    is("every kind becomes a picture", all.length === 0, all);
  },

  async ribbon(t, is) {
    await t.type("Heading line");
    await t.page.locator(".style-tile", { hasText: "Heading 1" }).click();
    is("style tile", (await t.fmt()).styleId === "Heading1", await t.fmt());
    await t.key("End", "Enter");
    await t.type("Body text here");
    await t.rb("Bullets");
    is("bullets", /numPr/.test(await t.xml()));
    await t.rb("Bullets");
    await t.key("Shift+Home");
    await t.page.locator('.combo input[aria-label="Font"]').fill("Georgia");
    await t.key("Enter");
    is("font box", (await t.fmt()).fontFamily === "Georgia", await t.fmt());
    await t.page.locator('.combo input[aria-label="Font size"]').fill("14");
    await t.key("Enter");
    is("size box", (await t.fmt()).fontSizePt === 14, await t.fmt());
    await t.key("End", "Enter");
    await t.rb("Clear Formatting");
    // table
    await t.tab("insert");
    await t.rb("Table");
    await t.page.locator(".grid-cells button").nth(22).click();
    await t.page.waitForTimeout(400);
    is("table 3 by 3", JSON.stringify(await t.snap((s) => [s.table?.rows, s.table?.columns])) === "[3,3]", await t.snap((s) => s.table));
    is("table tabs appear", (await t.page.locator('[data-tab="tdesign"]').count()) === 1);
    await t.type("Name");
    await t.key("Tab");
    await t.type("Sales");
    await t.tab("tdesign");
    await t.page.locator(".gallery.tbl button, .gallery .pic-cell").nth(2).click();
    await t.page.waitForTimeout(400);
    await t.shot("table");
    is("table style", /w:tblStyle|w:shd/.test(await t.xml()));
    await t.tab("tlayout");
    await t.rb("Insert Below");
    is("row added", (await t.snap((s) => s.table?.rows)) === 4, await t.snap((s) => s.table));
    // out of the table
    await t.ev(() => { const p = window.ed.getParagraphs().at(-1); const q = { blockId: p.blockId, offset: p.text.length }; window.ed.exec({ type: "setSelection", range: { anchor: q, head: q } }); window.ed.focus(); });
    await t.page.waitForTimeout(150);
    is("table tabs leave", (await t.page.locator('[data-tab="tdesign"]').count()) === 0);
    // chart
    await t.tab("insert");
    await t.rb("Chart");
    await t.page.locator('.popup .pic-cell[aria-label="Column"]').click();
    await t.page.waitForTimeout(300);
    await t.page.locator('.dlg .btn:has-text("Insert")').click();
    await t.page.waitForTimeout(900);
    is("chart drawn", (await t.page.locator(".aiw-chart svg").count()) >= 1);
    is("chart in file", /c:chart|drawingml\/2006\/chart/.test(await t.xml()));
    await t.shot("chart");
    // shapes, header, page number, notes, toc
    await t.ev(() => { const p = window.ed.getParagraphs().at(-1); const q = { blockId: p.blockId, offset: p.text.length }; window.ed.exec({ type: "setSelection", range: { anchor: q, head: q } }); window.ed.focus(); });
    await t.type(" Tail");
    await t.tab("refs");
    await t.rb("Insert Footnote");
    await t.type("A note");
    await t.page.waitForTimeout(200);
    is("footnote", (await t.xml("word/footnotes.xml")).includes("A note"));
    await t.ev(() => { const p = window.ed.getParagraphs()[0]; const q = { blockId: p.blockId, offset: 0 }; window.ed.exec({ type: "setSelection", range: { anchor: q, head: q } }); window.ed.focus(); });
    await t.rb("Table of Contents");
    await t.shot("toc-menu");
    await t.page.locator(".popup .menu-item").first().click();
    await t.page.waitForTimeout(700);
    is("contents", /TOC \\o/.test(await t.xml()), (await t.texts()).slice(0, 4));
    await t.tab("insert");
    await t.rb("Page Number");
    await t.page.locator(".popup .menu-item").first().click();
    await t.page.waitForTimeout(300);
    await t.shot("pagenumber");
    await t.key("Escape");
    // layout
    await t.tab("layout");
    await t.rb("Orientation");
    await t.menu("Landscape");
    is("landscape", await t.snap((s) => s.pageSetup.pageWidth > s.pageSetup.pageHeight || s.pageSetup.orientation === "landscape"), await t.snap((s) => s.pageSetup));
    await t.rb("Columns");
    await t.menu("Two");
    await t.page.waitForTimeout(400);
    is("columns", /w:num="2"/.test(await t.xml()));
    await t.tab("design");
    await t.rb("Page Colour");
    await t.page.locator(".popup .pal-cell").nth(12).click();
    await t.page.waitForTimeout(400);
    is("page colour", /w:background/.test(await t.xml()));
    await t.rb("Page Borders");
    await t.page.locator('.dlg .btn:has-text("OK")').click();
    await t.page.waitForTimeout(400);
    is("page borders", /w:pgBorders/.test(await t.xml()) && /w:sz="4"/.test(await t.xml()));
    await t.shot("layout");
    // review
    await t.tab("review");
    await t.rb("Track Changes");
    await t.ev(() => { const p = window.ed.getParagraphs().find((q) => q.text.includes("Body")); const q = { blockId: p.blockId, offset: p.text.length }; window.ed.exec({ type: "setSelection", range: { anchor: q, head: q } }); window.ed.focus(); });
    await t.type(" added");
    is("tracked", /<w:ins /.test(await t.xml()));
    await t.rb("Reviewing Pane");
    await t.page.waitForTimeout(200);
    is("change in pane", (await t.page.locator(".rev").count()) >= 1);
    await t.shot("review");
    await t.page.locator('.rev-act .linkish:has-text("Accept")').first().click();
    await t.page.waitForTimeout(200);
    is("accepted", !/<w:ins /.test(await t.xml()));
    await t.rb("Track Changes");
    await t.key("Shift+Home");
    await t.rb("New Comment");
    await t.page.locator(".dlg textarea").fill("Check this");
    await t.page.locator('.dlg .btn:has-text("Add comment")').click();
    await t.page.waitForTimeout(300);
    is("comment", (await t.xml("word/comments.xml")).includes("Check this"));
    await t.shot("comment");
    // views
    await t.tab("view");
    await t.page.locator('.rb-check:has-text("Document Map") input').click();
    await t.page.waitForTimeout(150);
    is("document map", (await t.page.locator(".map-row").count()) >= 1);
    await t.page.locator('label:has-text("Black") input').click();
    await t.page.waitForTimeout(200);
    await t.shot("black");
    await t.page.locator('label:has-text("Silver") input').click();
    await t.page.waitForTimeout(200);
    await t.shot("silver");
    let n = 0;
    while ((await t.snap((s) => s.canUndo)) && n++ < 200) await t.ev(() => window.ed.exec({ type: "undo" }));
    is("everything can be undone", (await t.texts()).join("") === "", await t.texts());
  },

  /** A document with a header, a page number and a footnote; then a crash, and the work comes back. */
  async header(t, is) {
    await t.type("Report title\nBody text to work on\n");
    await t.tab("insert"); await t.rb("Header"); await t.page.locator(".popup .menu-item").first().click(); await t.page.waitForTimeout(400);
    await t.type("My header");
    await t.page.locator('.rb[aria-label="Close Header and Footer"]').click(); await t.page.waitForTimeout(200);
    await t.tab("insert"); await t.rb("Page Number");
    await t.page.locator('.popup .menu-item:has-text("Bottom of page")').hover(); await t.page.waitForTimeout(300);
    await t.page.locator(".popup .menu-item", { hasText: /^Plain number, right$/ }).click(); await t.page.waitForTimeout(400);
    await t.ev(() => { if (window.ed.getHeaderFooterState()?.editing) window.ed.exec({ type: "exitHeaderFooter" }); });
    await t.ev(() => { window.ed.focus(); const p = window.ed.getParagraphs().find((q) => q.text.startsWith("Body")); const at = { blockId: p.blockId, offset: 4 }; window.ed.exec({ type: "setSelection", range: { anchor: at, head: at } }); });
    await t.tab("insert"); await t.rb("Shapes"); await t.page.locator(".popup .pic-cell").nth(3).click(); await t.page.waitForTimeout(500);
    is("shape in a document with a header", /<wps:wsp|<w:pict/.test(await t.xml()), await t.page.locator(".notice").allTextContents());
    await t.tab("home");
    await t.key("Control+End");
    const caret = await t.ev(() => window.ed.getSelectionRange());
    is("Ctrl+End stays in the text", caret.scope.kind === "body", caret);
    await t.type("* point");
    is("typed list in a document with a header", /<w:numPr>/.test(await t.xml()));
    await t.key("Enter", "Enter");
    await t.type("Sales will be {check the guidance for 2027}");
    await t.page.waitForTimeout(300);
    await t.page.waitForFunction(() => document.querySelector(".job.done"), null, { timeout: 9000 }).catch(() => {});
    is("instruction in a document with a header", !(await t.texts()).join().includes("{"), await t.texts());
    await t.type(" Unsaved words");
    await t.page.waitForTimeout(9500);
    await t.tab("home"); await t.rb("Right-to-Left Text");
    is("right-to-left paragraph", /<w:bidi\/>/.test(await t.xml()));
    await t.key("Control+z");
    const pid = t.app.process().pid;
    execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    await new Promise((r) => setTimeout(r, 1500));
    const b = await start({ data: t.data });
    await b.page.waitForTimeout(800);
    await b.shot("recover");
    await b.page.locator('.rec .btn:has-text("Open")').first().click().catch(() => {});
    await b.page.waitForTimeout(1800);
    is("work comes back after a crash", (await b.texts()).join().includes("Unsaved words"), await b.texts());
    await b.app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  },

  /** The Design tab: themes, formats, spacing and page layouts, on a document with a bit of everything. */
  async design(t, is) {
    const wait = () => t.page.waitForTimeout(450);
    const pick = async (label) => { await t.page.locator(`.popup .pic-cell[aria-label="${label}"]`).click(); await wait(); };
    const st = () => t.xml("word/styles.xml");
    const style = async (id) => (await st()).split(`w:styleId="${id}"`)[1].split("</w:style>")[0];
    is("Design comes before Page Layout", /Insert,Design,Page Layout/.test((await t.page.locator(".ribbon-tabs .tab").allTextContents()).join()), await t.page.locator(".ribbon-tabs .tab").allTextContents());
    for (const [s, w] of [["Title", "Annual review"], ["Subtitle", "The year in figures"], ["Heading1", "Results"], ["Normal", "Sales grew in every region. ".repeat(12).trim()], ["Heading2", "Europe"], ["Normal", "Orders came in early. ".repeat(12).trim()], ["Heading3", "Germany"], ["Normal", "Steady."]]) { await t.ev((id) => window.ed.exec({ type: "setParagraphStyle", styleId: id }), s); await t.type(w, 0); await t.key("Enter"); }
    const words = (await t.texts()).join();
    await t.tab("design");
    await t.rb("Themes"); await t.shot("design-themes"); await pick("Urban");
    is("theme colours and fonts", /53548A/.test(await t.xml("word/theme/theme1.xml")) && /typeface="Trebuchet MS"/.test(await t.xml("word/theme/theme1.xml")));
    is("styles follow the theme", (await style("Heading2")).includes('w:val="53548A"'), await style("Heading2"));
    is("the page shows the theme's font", (await t.ev(() => window.ed.getDocumentStyles().find((s) => s.styleId === "Heading1").preview.fontFamily)) === "Trebuchet MS");
    await t.rb("Themes"); is("the theme in use is marked", (await t.page.locator(".popup .pic-cell.on").allTextContents()).join().includes("Urban"), await t.page.locator(".popup .pic-cell.on").allTextContents());
    await t.key("Escape");
    for (const [i, name] of ["Modern", "Shaded", "Side Bar", "Elegant", "Formal", "Lines"].entries()) {
      await t.page.locator('[aria-label="All document formats"]').click(); await t.page.waitForTimeout(150);
      if (!i) await t.shot("design-formats");
      await pick(name); await t.shot(`design-${name.toLowerCase().replace(" ", "-")}`);
    }
    is("format reaches the headings", /w:themeColor="accent1"/.test(await style("Heading1")) && /w:pBdr/.test(await style("Heading1")), await style("Heading1"));
    is("headings stay headings", /w:outlineLvl w:val="0"/.test(await style("Heading1")));
    await t.rb("Paragraph Spacing"); await t.menu("Double"); await wait();
    is("paragraph spacing", /<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="480"/.test(await st()), (await st()).slice(0, 900));
    await t.rb("Fonts"); await pick("Paper");
    is("fonts only", /typeface="Constantia"/.test(await t.xml("word/theme/theme1.xml")) && /53548A/.test(await t.xml("word/theme/theme1.xml")));
    await t.rb("Page Layouts"); await t.page.waitForTimeout(150); await t.shot("design-layouts"); await pick("Newsletter");
    const x1 = await t.xml();
    is("newsletter: the title stays across the page", (x1.match(/<w:sectPr/g) ?? []).length === 2 && x1.indexOf("<w:sectPr") > x1.indexOf("Annual review") && x1.indexOf("<w:sectPr") < x1.indexOf(">Results<") && /w:num="3"/.test(x1.split("Results")[1]), x1.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g));
    await t.shot("design-newsletter");
    await t.rb("Page Layouts"); await pick("Two Columns");
    is("another layout adds no more sections", ((await t.xml()).match(/<w:sectPr/g) ?? []).length === 2);
    await t.shot("design-two");
    await t.rb("Page Layouts"); await pick("Landscape");
    is("landscape", (await t.snap((s) => s.pageSetup.orientation)) === "landscape" && !/w:num="[23]"/.test(await t.xml()));
    is("the words are untouched", (await t.texts()).join() === words, await t.texts());
    await t.key("Control+z", "Control+z", "Control+z"); await wait();
    // the complete styles bring their colours and fonts, unless told not to
    const formats = async (tab) => { await t.page.locator('[aria-label="All document formats"]').click(); await t.page.locator('.format-menu [role="tab"]', { hasText: tab }).click(); await t.page.waitForTimeout(150); };
    await formats("Formal"); await t.shot("design-formal-tab");
    is("a tab shows its own kind", (await t.page.locator(".popup .pic-cell").allTextContents()).some((s) => s.includes("Contract")) && !(await t.page.locator('.popup .pic-cell[aria-label="Magazine"]').count()));
    await pick("Contract");
    is("a style brings its colours", (await t.xml("word/theme/theme1.xml")).includes("1C2B3A"));
    is("headings are numbered", /w:numPr/.test(await style("Heading1")) && /%1\.%2/.test(await t.xml("word/numbering.xml")), await style("Heading1"));
    await t.shot("design-contract");
    await formats("Modern"); is("the tab is remembered or changed", (await t.page.locator('.format-menu [aria-selected="true"]').textContent()) === "Modern");
    await t.page.locator(".format-own input").uncheck(); await pick("Swiss");
    is("numbers come off again", !/w:numPr/.test(await style("Heading1")), await style("Heading1"));
    is("a style can keep the document's colours", (await t.xml("word/theme/theme1.xml")).includes("1C2B3A"));
    await formats("Modern"); await t.page.locator(".format-own input").check(); await t.key("Escape");
    await t.key("Control+z", "Control+z"); await wait();
    is("one step each to undo", (await t.snap((s) => s.pageSetup.orientation)) === "portrait" && !/<w:cols w:num/.test(await t.xml()));
  },

  /** Shapes: from the menu, drawn by hand, and written in. */
  async shapes(t, is) {
    const drawn = () => t.ev(() => [...document.querySelectorAll(".desk-view [data-drawing-node-id]")].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
    const menu = async (label) => { await t.tab("insert"); await t.rb("Shapes"); await t.page.waitForTimeout(150); if (label) { await t.page.locator(`.popup .pic-cell[aria-label="${label}"]`).click(); await t.page.waitForTimeout(500); } };
    await t.type("Words on the page.");
    await menu(); await t.shot("shapes-menu"); await t.key("Escape");
    const P = await t.page.locator(".docx-page").boundingBox();
    const click = (x, y) => t.page.mouse.click(P.x + x, P.y + y, { delay: 15 });
    await menu("Draw a curve");
    for (const [x, y] of [[150, 300], [250, 220], [350, 320]]) await click(x, y);
    await t.shot("shapes-drawing");
    await t.page.mouse.dblclick(P.x + 450, P.y + 240); await t.page.waitForTimeout(700);
    const c = (await drawn())[0];
    is("a drawn curve lands where it was drawn", !!c && Math.abs(c.x - P.x - 150) < 6 && Math.abs(c.x + c.w - P.x - 450) < 6 && Math.abs(c.y - P.y - 218) < 8, { c, P });
    is("as a curve Word can edit", /<a:custGeom>.*<a:cubicBezTo>/.test(await t.xml()));
    await menu("Draw a freeform");
    for (const [x, y] of [[150, 420], [250, 380], [300, 480], [150, 420]]) await click(x, y);
    await t.page.waitForTimeout(600);
    is("a closed freeform is filled", (await drawn()).length === 2 && /<a:close\/>.*<a:solidFill><a:schemeClr val="accent1"\/><\/a:solidFill><a:ln w="12700">/.test(await t.xml()), await t.page.locator(".notice").allTextContents());
    await menu("Draw freehand");
    await t.page.mouse.move(P.x + 380, P.y + 430); await t.page.mouse.down();
    for (let i = 0; i < 60; i++) await t.page.mouse.move(P.x + 380 + i * 4, P.y + 430 + 30 * Math.sin(i / 4));
    await t.page.mouse.up(); await t.page.waitForTimeout(600);
    is("a scribble", (await drawn()).length === 3);
    await menu("Draw a curve"); await click(150, 700); await t.key("Escape");
    is("Esc gives a drawing up", (await drawn()).length === 3 && !(await t.page.locator(".drawing").count()));
    // a selected shape leaves no caret, and the next shape still finds its place
    await t.page.mouse.click(P.x + 230, P.y + 420); await t.page.waitForTimeout(300);
    is("a shape can be selected", !!(await t.snap((s) => s.image)));
    await t.page.locator(".ribbon-tabs .tab", { hasText: "Format" }).click();
    await t.rb("Line Weight"); await t.menu("4.5 pt"); await t.page.waitForTimeout(300);
    is("line weight", (await t.snap((s) => s.image?.shapeFormat?.outline?.widthPt)) === 4.5, await t.snap((s) => s.image?.shapeFormat));
    await menu("Curved arrow line");
    is("another shape goes in while one is selected", (await drawn()).length === 4 && /<a:tailEnd [^>]*type="triangle"/.test(await t.xml()), { n: (await drawn()).length, x: (await t.xml()).match(/<a:(tail|head)End[^>]*>/g), notes: await t.page.locator(".notice").allTextContents() });
    await t.clear(); await t.type("Text "); await menu("Heart");
    const h = (await drawn())[0];
    await t.page.mouse.dblclick(h.x + h.w / 2, h.y + h.h / 2); await t.page.waitForTimeout(300); await t.type("Hello"); await t.page.waitForTimeout(500);
    await t.shot("shapes-text");
    is("a shape can be written in", /<w:txbxContent>.*Hello.*<\/w:txbxContent>/.test(await t.xml()), (await t.texts()));
  },

  /** Dictionaries: Hebrew is offered, fetched, checked beside English, and refused when it is not the real one. */
  async languages(t, is) {
    const serve = (dir) => t.app.evaluate((_e, dir) => {
      globalThis.fetch = async (u) => {
        const read = process.getBuiltinModule("fs").readFileSync;
        return new Response(dir ? read(`${dir}/index.${String(u).slice(-3)}`) : "not a dictionary");
      };
    }, dir);
    const kept = () => fs.readdirSync(path.join(t.data, "dictionaries"));
    const red = () => t.page.locator(".status, .statusbar").first().textContent();
    await t.ev(() => window.ed.exec({ type: "insertText", text: 'A mistaek here. שלום לכולם, הבית הגדול שלנו נמצא בירושלים וצה"ל קרוב לביתת הספר ' }));
    await t.page.waitForTimeout(1500);
    is("Hebrew is pointed out", (await t.page.locator(".notice").allTextContents()).join().includes("Hebrew"), await t.page.locator(".notice").allTextContents());
    await serve(null);
    await t.page.locator(".notice button", { hasText: "Get the Hebrew" }).click(); await t.page.waitForTimeout(700);
    is("a wrong file is not kept", kept().length === 0 && (await t.page.locator(".notice").allTextContents()).join().includes("did not arrive as expected"), { kept: kept(), n: await t.page.locator(".notice").allTextContents() });
    await serve(path.join(here, "..", "node_modules", "dictionary-he").replaceAll("\\", "/"));
    await t.tab("review"); await t.rb("Languages"); await t.page.waitForTimeout(300);
    await t.page.locator(".lang-find").fill("עבר"); await t.page.waitForTimeout(150);
    is("found by its own name", (await t.page.locator(".lang").count()) === 1, await t.page.locator(".lang").allTextContents());
    await t.page.locator(".lang .btn", { hasText: "Download" }).click(); await t.page.waitForTimeout(2500);
    await t.shot("languages");
    is("downloaded and on", kept().length === 2 && (await t.page.locator(".lang input").isChecked()), { kept: kept(), l: await t.page.locator(".langs").textContent() });
    await t.key("Escape"); await t.page.waitForTimeout(1200);
    is("both languages are checked", /2 to check/.test(await red()) && /Hebrew/.test(await red()), await red());
    await t.shot("languages-page");
    await t.key("F7"); await t.page.waitForTimeout(600);
    await t.page.locator('[role="dialog"] .btn', { hasText: "Ignore all" }).click(); await t.page.waitForTimeout(600);
    is("Hebrew suggestions", /[א-ת]{3,}/.test((await t.page.locator('[role="dialog"] [role="option"]').allTextContents()).join()), await t.page.locator('[role="dialog"]').allTextContents());
    await t.key("Escape"); await t.page.waitForTimeout(200);
    is("Esc closes Spelling", (await t.page.locator('[role="dialog"]').count()) === 0);
    await t.tab("review"); await t.rb("Languages"); await t.page.waitForTimeout(300);
    await t.page.locator(".lang", { hasText: "Hebrew" }).locator(".btn").click(); await t.page.waitForTimeout(500);
    is("removed", kept().length === 0 && !/Hebrew/.test(await red()), await red());
  },

  /** Every button and menu line on every tab, once. None may fail or stop the app. */
  async sweep(t, is) {
    const wrong = [];
    const ITEMS = ".popup .menu > .menu-item:not(.off), .popup .pic-cell";
    t.page.on("pageerror", (e) => wrong.push(String(e)));
    const reset = async () => {
      // an answer still on its way from the button before would move the selection under the next one
      await t.page.waitForFunction(() => !window.aiwTest.active().length);
      await t.ev(() => { window.aiwTest.set({ dialogs: [], notices: [], reading: false, pane: null, ribbonMin: false }); });
      await t.page.mouse.click(700, 890).catch(() => {});
      await t.ev(() => { const e = window.ed; if (e.getHeaderFooterState()?.editing) e.exec({ type: "exitHeaderFooter" }); if (e.getEditingMode() !== "editing") e.setEditingMode("editing"); let n = 0; while (e.snapshot().canUndo && n++ < 300) e.exec({ type: "undo" }); });
      await t.ev(() => { const e = window.ed; e.focus(); e.exec({ type: "insertText", text: "Alpha beta gamma. Delta 12 epsilon." }); const p = e.getParagraphs()[0]; e.exec({ type: "setSelection", range: { anchor: { blockId: p.blockId, offset: 0 }, head: { blockId: p.blockId, offset: 10 } } }); });
    };
    const skip = /^(New Window|Track Changes|Picture|Copy|Cut|Paste|Full Screen Reading|Run All|Stop|Proofread|Shorten|Expand|Summarise|Improve Writing|Live|Protect Document|Select Recipients)$/;
    // nothing to act on in this small document, and the message says so
    const fine = /table of contents|no (changes|comments|footnotes|fields|headings)|select|caption|no header or footer|numbered list first/i;
    for (const tab of t.tabs) {
      await reset();
      await t.tab(tab);
      const labels = await t.page.locator(".ribbon-body .rb[aria-label]:not([disabled])").evaluateAll((l) => [...new Set(l.map((e) => e.getAttribute("aria-label")))]);
      for (const l of labels) {
        if (skip.test(l)) continue;
        const open = async () => { await reset(); await t.tab(tab); const b = t.page.locator(`.ribbon-body .rb[aria-label="${l}"]:not([disabled])`).first(); if (!(await b.count())) return 0; await b.click(); await t.page.waitForTimeout(60); return t.page.locator(ITEMS).count(); };
        const n = await open();
        for (let i = 0; i < Math.max(1, Math.min(n, 9)); i++) {
          let what = l;
          if (n) {
            if (i) await open();
            const m = t.page.locator(ITEMS).nth(i);
            what += ` > ${(await m.getAttribute("aria-label")) ?? (await m.textContent())}`;
            await m.click();
          }
          await t.page.waitForTimeout(140);
          const note = (await t.page.locator(".notice.warn, .notice.error").allTextContents()).filter((q) => !fine.test(q));
          if (note.length) wrong.push(`${tab}: ${what}: ${note}`);
        }
      }
      t.done = (t.done ?? 0) + labels.length;
    }
    for (const w of wrong) console.log("     ", w.slice(0, 260));
    is(`${t.done} buttons on ${t.tabs} work`, !wrong.length && t.done > 5, wrong.length);
  },

  // a Markdown file opens in a style of its own, and saving touches only what was edited
  async markdown(t, is) {
    const md = path.join(t.dir, "notes.md");
    const src = '<p align="center"><b>Kept</b></p>\r\n\r\n# Report\r\n\r\nA line that was\r\nbroken by hand.\r\n\r\n| Name | Total |\r\n|---|--:|\r\n| One | 1,200 |\r\n| Two | 34 |\r\n\r\n***\r\n\r\n* Last\r\n* Item\r\n';
    fs.writeFileSync(md, src);
    const open = async () => { await t.ev((q) => window.aiwTest.files.openHere(q), md); await t.page.waitForTimeout(700); };
    const dlg = () => t.page.locator(".dlg").textContent();
    const press = async (b) => { await t.page.locator(`.dlg .btn:has-text("${b}")`).click(); await t.page.waitForTimeout(700); };
    await open();
    is("opens in the default style", (await t.xml("word/theme/theme1.xml")).includes("Inter") && (await t.xml()).includes('w:val="Title"'));
    await t.tab("design");
    await t.rb("Markdown Style");
    await t.shot("md-styles");
    await t.page.locator('.popup button:has-text("Formal")').first().click(); await t.page.waitForTimeout(900);
    is("another style", !(await t.xml("word/theme/theme1.xml")).includes("Inter"));
    is("a style is no edit", (await t.ev(() => window.aiwTest.app().dirty)) === false);
    is("the text is as it was", (await t.ev(async () => (await window.aiwTest.files.toMarkdown()).text)) === src);
    await t.rb("Markdown Style");
    await t.menu("Use Formal for all Markdown files");
    is("the default can be changed", (await t.ev(() => window.aiwTest.app().settings.mdStyle)) === "Formal");
    const two = path.join(t.dir, "two.md");
    fs.writeFileSync(two, "# Two\n\nText\n");
    await t.ev((q) => window.aiwTest.files.openHere(q), two); await t.page.waitForTimeout(700);
    is("the next file opens in it", (await t.ev(() => window.aiwTest.files.mdLook().name)) === "Formal");
    await open();
    await t.ev(() => window.ed.focus());
    await t.key("Control+End");
    await t.type(" more");
    await t.key("Control+s"); await t.page.waitForTimeout(700);
    is("only the edited line changes", fs.readFileSync(md, "utf8") === src.replace("* Item", "* Item more"), fs.readFileSync(md, "utf8"));
    // a picture has no place in a Markdown file
    const png = path.join(t.dir, "dot.png");
    fs.writeFileSync(png, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC", "base64"));
    await t.openFrom(png);
    await t.tab("insert"); await t.rb("Picture"); await t.page.waitForTimeout(900);
    is("picture put in", (await t.xml()).includes("<w:drawing"));
    void t.key("Control+s"); await t.page.waitForSelector(".dlg");
    is("warns about the picture", /can.t hold the picture/.test(await dlg()) && /Save as Word document/.test(await dlg()), await dlg());
    await t.shot("md-warning");
    await press("Cancel");
    is("cancel saves nothing", (await t.ev(() => window.aiwTest.app().dirty)) === true);
    void t.key("Control+s"); await t.page.waitForSelector(".dlg");
    await press("Save as Markdown without it");
    is("saved without it", !/!\[/.test(fs.readFileSync(md, "utf8")) && fs.readFileSync(md, "utf8").startsWith(src.slice(0, 60)), fs.readFileSync(md, "utf8"));
    await t.type("x");
    void t.key("Control+s"); await t.page.waitForTimeout(700);
    is("does not ask again", (await t.page.locator(".dlg").count()) === 0);
    await open();
    await t.tab("insert"); await t.rb("Picture"); await t.page.waitForTimeout(900);
    const docx = path.join(t.dir, "notes.docx");
    await t.saveTo(docx);
    void t.key("Control+s"); await t.page.waitForSelector(".dlg");
    await press("Save as Word document"); await t.page.waitForTimeout(500);
    is("saved as Word with it", fs.existsSync(docx) && Object.keys(unzipSync(fs.readFileSync(docx))).some((f) => f.startsWith("word/media/")));
  },

  // a PDF opens as a document, is edited and saved again
  async pdf(t, is) {
    const md = path.join(t.dir, "src.md");
    fs.writeFileSync(md, "# Yearly report\n\nA first paragraph with **bold words** and a [link](https://example.com/a) that is long enough to take up more than a single line of the page it is on, and then a little more.\n\n## Figures\n\n| Name | Total |\n|---|--:|\n| One | 1,200 |\n| Two | 34 |\n| Three | 560 |\n\n- first point\n- second point\n\n1. step one\n2. step two\n\n\u05e9\u05dc\u05d5\u05dd \u05e2\u05d5\u05dc\u05dd (\u05e1\u05e2\u05d9\u05e3 12)\n");
    await t.ev((q) => window.aiwTest.files.openHere(q), md); await t.page.waitForTimeout(900);
    const pdf = path.join(t.dir, "src.pdf");
    await t.saveTo(pdf);
    await t.ev(() => window.aiwTest.files.savePdf()); await t.page.waitForTimeout(400);
    is("the document stays the one being edited", (await t.page.locator(".doc-name").textContent()) === "src.md");
    await t.ev((q) => window.aiwTest.files.openHere(q), pdf); await t.page.waitForTimeout(1500);
    const x = await t.xml();
    const texts = await t.texts();
    is("title and heading", /<w:pStyle w:val="Title"/.test(x) && /<w:pStyle w:val="Heading1"/.test(x), x.match(/<w:pStyle[^>]*>/g));
    is("lines are one paragraph again", texts.some((p) => /^A first paragraph.*a little more\.$/.test(p)), texts);
    is("bold and link", /<w:b\/>/.test(x) && /<w:hyperlink /.test(x));
    is("a real table", (x.match(/<w:tr[ >]/g) ?? []).length === 4 && texts.includes("1,200"), texts);
    is("real lists", (x.match(/<w:numPr>/g) ?? []).length === 4 && texts.includes("first point"), texts);
    is("Hebrew as typed", texts.some((p) => p.trim() === "\u05e9\u05dc\u05d5\u05dd \u05e2\u05d5\u05dc\u05dd (\u05e1\u05e2\u05d9\u05e3 12)"), texts);
    is("page number in a real footer", / PAGE /.test(await t.xml("word/footer1.xml")));
    is("not changed by opening", (await t.ev(() => window.aiwTest.app().dirty)) === false);
    await t.shot("pdf");
    await t.ev(() => window.ed.focus());
    await t.key("Control+Home"); await t.type("New ");
    const was = fs.readFileSync(pdf);
    void t.key("Control+s"); await t.page.waitForSelector(".dlg");
    is("asks before replacing a PDF", /Replace src\.pdf/.test(await t.page.locator(".dlg").textContent()));
    await t.shot("pdf-replace");
    await t.page.locator('.dlg .btn:has-text("Cancel")').click(); await t.page.waitForTimeout(200);
    is("cancel leaves it", fs.readFileSync(pdf).equals(was));
    void t.key("Control+s"); await t.page.waitForSelector(".dlg");
    await t.page.locator('.dlg .btn:has-text("Replace the PDF")').click(); await t.page.waitForTimeout(1800);
    is("replaced", !fs.readFileSync(pdf).equals(was) && (await t.ev(() => window.aiwTest.app().dirty)) === false);
    await t.ev((q) => window.aiwTest.files.openHere(q), pdf); await t.page.waitForTimeout(1200);
    is("the edit is in it", (await t.texts()).some((p) => p.startsWith("New Yearly report")), await t.texts());
    const docx = path.join(t.dir, "src.docx");
    await t.saveTo(docx);
    await t.ev(() => window.aiwTest.files.saveAs("docx")); await t.page.waitForTimeout(700);
    is("saved as Word", fs.existsSync(docx));
    void t.ev((q) => window.aiwTest.files.openHere(q), path.join(here, "fake", "locked.pdf")); await t.page.waitForTimeout(900);
    is("a password is explained", /has a password/.test(await t.page.locator("body").textContent()));
  },

  async files(t, is) {
    const md = path.join(t.dir, "notes.md");
    fs.writeFileSync(md, "# Title\n\nSome **bold** and *italic* text with a [link](https://example.com).\n\n- one\n- two\n\n1. first\n2. second\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n> Quoted\n\n```\ncode line\n```\n");
    await t.openFrom(md);
    await t.key("Control+o");
    await t.page.waitForTimeout(1500);
    is("md opens", (await t.texts())[0] === "Title", await t.texts());
    await t.shot("md");
    is("not changed by opening", (await t.ev(() => window.aiwTest.app().dirty)) === false);
    await t.key("Control+End");
    await t.type("More words");
    await t.key("Control+s");
    await t.page.waitForTimeout(900);
    const out = fs.readFileSync(md, "utf8");
    is("md saved", /^# Title/.test(out) && out.includes("**bold**") && out.includes("| A | B |") && /- one\n- two/.test(out) && /1\. first\n2\. second/.test(out) && out.includes("> Quoted") && out.includes("More words") && out.includes("[link](https://example.com"), out);
    const docx = path.join(t.dir, "report.docx");
    await t.saveTo(docx);
    await t.ev(() => window.aiwTest.files.saveAs("docx"));
    await t.page.waitForTimeout(900);
    is("docx saved", fs.existsSync(docx) && strFromU8(unzipSync(fs.readFileSync(docx))["word/document.xml"]).includes("More words"));
    is("title follows", (await t.page.locator(".doc-name").textContent()) === "report.docx", await t.page.locator(".doc-name").textContent());
    await t.openFrom(docx);
    await t.key("Control+o");
    await t.page.waitForTimeout(1200);
    is("docx opens", (await t.texts())[0] === "Title");
    const pdf = path.join(t.dir, "report.pdf");
    await t.saveTo(pdf);
    // a chart and a picture must reach paper too
    await t.key("Control+End");
    await t.ev(() => window.aiwTest.files.savePdf());
    await t.page.waitForTimeout(500);
    is("pdf", fs.existsSync(pdf) && fs.readFileSync(pdf).subarray(0, 5).toString() === "%PDF-" && fs.statSync(pdf).size > 5000, fs.existsSync(pdf) && fs.statSync(pdf).size);
    is("window intact after pdf", (await t.page.locator(".ribbon").count()) === 1 && (await t.page.locator("#paper").count()) === 0);
    fs.copyFileSync(pdf, path.join(shots, "report.pdf"));
    // changed by someone else while open
    await t.type("mine");
    fs.appendFileSync(docx, "");
    await t.page.waitForTimeout(200);
    // unsaved changes
    void t.key("Control+w");
    await t.page.waitForSelector(".dlg");
    is("asks before closing", /report\.docx/.test(await t.page.locator(".dlg").textContent()), await t.page.locator(".dlg").textContent());
    await t.shot("close");
    await t.page.locator('.dlg .btn:has-text("Cancel")').click();
    is("cancel keeps it open", (await t.texts()).length > 3);
    is("a broken file says so", await (async () => {
      const b = path.join(t.dir, "bad.docx");
      fs.writeFileSync(b, "not a zip");
      await t.key("Control+s");
      await t.page.waitForTimeout(600);
      await t.ev((p) => window.aiwTest.files.openHere(p), b).catch(() => {});
      await t.page.waitForTimeout(600);
      return (await t.page.locator(".notice").count()) >= 1 && (await t.page.locator(".doc-name").textContent()) === "Document1";
    })(), await t.page.locator(".notice").allTextContents());
    await t.shot("badfile");
  },

  /** Several instructions at once, and typing that goes on while answers land. */
  async together(t, is) {
    const quiet = async (ms = 12000) => { await t.page.waitForTimeout(200); await t.page.waitForFunction(() => !document.querySelector(".job.running, .job.waiting"), null, { timeout: ms }); await t.page.waitForTimeout(400); };
    const lines = async (l) => { await t.clear(); for (const [i, s] of l.entries()) { if (i) await t.key("Enter"); await t.type(s); } };
    const go = (n, end = true) => t.ev(([n, end]) => { const p = window.ed.getParagraphs()[n]; const q = { blockId: p.blockId, offset: end ? p.text.length : 0 }; window.ed.exec({ type: "setSelection", range: { anchor: q, head: q } }); window.ed.focus(); }, [n, end]);
    const same = async (name, want) => { const got = await t.texts(); is(name, JSON.stringify(got) === JSON.stringify(want), got); };
    const long = " and a second one that takes a good while to type";
    // a new instruction is being typed below, above and beside one that is answered meanwhile
    await lines(["Top.", "{slow one}", ""]);
    await t.type(`{Quick${long}`, 60); await t.page.waitForTimeout(900);
    is("answer lands while one is typed below", (await t.texts())[1] === "slow answer", await t.texts());
    await t.type("}"); await quiet();
    await same("both below", ["Top.", "slow answer", "answer to 54 letters"]);
    await lines(["Top ", "{slow one}"]); await go(0);
    await t.type(`{quick${long}`, 60); await t.page.waitForTimeout(900);
    is("answer lands while one is typed above", (await t.texts())[1] === "slow answer", await t.texts());
    await t.type("}"); await quiet();
    await same("both above", ["Top answer to 54 letters", "slow answer"]);
    await lines(["Start {slow one} middle "]);
    await t.type(`{quick${long}`, 60); await t.page.waitForTimeout(900); await t.type("}"); await quiet();
    await same("both in one line", ["Start slow answer middle answer to 54 letters"]);
    await lines(["Start {several parts} middle "]);
    await t.type(`{quick${long}`, 60); await t.type("}"); await quiet();
    await same("a long answer beside one being typed", ["Start", "First part.", "Second part in bold.", "middle answer to 54 letters"]);
    await lines(["Top.", "{make a drawing}", ""]);
    await t.type(`{Quick${long}`, 60); await t.type("}"); await quiet();
    is("a picture lands while one is typed", (await t.texts()).at(-1) === "answer to 54 letters" && /a:blip/.test(await t.xml()), await t.texts());
    await lines(["{add a chart}", ""]);
    await t.type(`{Quick${long}`, 25); await t.type("}"); await quiet();
    is("a chart lands while one is typed", (await t.texts()).at(-1) === "answer to 54 letters" && /drawingml\/2006\/chart/.test(await t.xml()), await t.texts());
    await t.shot("together");
  },

  async together2(t, is) {
    const quiet = async (ms = 12000) => { await t.page.waitForTimeout(200); await t.page.waitForFunction(() => !document.querySelector(".job.running, .job.waiting"), null, { timeout: ms }); await t.page.waitForTimeout(400); };
    const lines = async (l) => { await t.clear(); for (const [i, s] of l.entries()) { if (i) await t.key("Enter"); await t.type(s); } };
    const go = (n, end = true) => t.ev(([n, end]) => { const p = window.ed.getParagraphs()[n]; const q = { blockId: p.blockId, offset: end ? p.text.length : 0 }; window.ed.exec({ type: "setSelection", range: { anchor: q, head: q } }); window.ed.focus(); }, [n, end]);
    const same = async (name, want) => { const got = await t.texts(); is(name, JSON.stringify(got) === JSON.stringify(want), got); };
    // many at once, the same words twice, one inside another
    await lines(["{slow a}", "{several b}", "{slow c}", "{quick d}", "{several e}", "{slow f}", "{quick g}"]); await quiet(20000);
    await same("seven at once", ["slow answer", "First part.", "Second part in bold.", "slow answer", "answer to 7 letters", "First part.", "Second part in bold.", "slow answer", "answer to 7 letters"]);
    await lines(["{slow a} and {slow a}"]); await quiet();
    await same("the same words twice in a line", ["slow answer and slow answer"]);
    await lines(["{several outer {slow inner} end}"]); await quiet();
    await same("one inside another is part of it", ["First part.", "Second part in bold."]);
    await lines(["A stray { stays.", "{quick b}"]); await quiet();
    await same("a stray brace above", ["A stray { stays.", "answer to 7 letters"]);
    await lines(["Keep me {slow one}", "{trample that}"]); await quiet();
    await same("one answer does not wipe another's place", ["Keep me slow answer", ""]);
    is("and says so", /another instruction in it/.test(await t.page.locator(".job").first().textContent()), await t.page.locator(".job").first().textContent());
    // an instruction over several lines
    await lines(["Before.", "{several parts", "Second line", "Third line}"]); await quiet();
    await same("several lines, several paragraphs", ["Before.", "First part.", "Second part in bold."]);
    await t.key("Control+z");
    await same("one Ctrl+Z gives all its lines back", ["Before.", "{several parts", "Second line", "Third line}"]);
    await lines(["Before {give a rich answer", "second line} after"]); await quiet();
    const tx = await t.texts();
    is("several lines with words around", tx[0].trim() === "Before" && tx.includes("Findings") && tx.at(-1) === "after" && !tx.join("").includes("{"), tx);
    await lines(["Title {several parts", "more}"]);
    await quiet();
    await same("words before keep their line", ["Title", "First part.", "Second part in bold."]);
    is("the bold is kept", /<w:b\/>(?:(?!<\/w:r>)[\s\S])*bold/.test(await t.xml()));
    await lines(["Sales were {check the guidance", "for 2027} last year."]); await quiet();
    await same("several lines, a few words", ["Sales were $550 million last year."]);
    // typing right through a picture's arrival loses nothing
    await lines(["{make a drawing}", ""]);
    const said = "The quick brown fox jumps over the lazy dog and runs on and on and on until it is tired of it all and sits down by the river to rest for a good long while.";
    await t.type(said, 45); await quiet();
    is("no letter lost while a picture lands", (await t.texts()).at(-1) === said && /a:blip/.test(await t.xml()), await t.texts());
    // an answer that can't be put in leaves the text as it was
    await t.clear();
    await t.type("Words {several parts");
    await t.ev(() => { const e = window.ed.exec.bind(window.ed); window.ed.exec = (c, o) => { if (c.type === "paste") { window.ed.exec = e; throw new Error("no paste"); } return e(c, o); }; });
    await t.type("}"); await quiet();
    await same("a failed answer gives the instruction back", ["Words {several parts}"]);
    is("and can be tried again", /still there/.test(await t.page.locator(".job").first().textContent()), await t.page.locator(".job").first().textContent());
    await t.page.locator('.job .btn:has-text("Try again")').first().click(); await quiet();
    await same("trying again works", ["Words", "First part.", "Second part in bold."]);
    await t.shot("together2");
  },

  async ai(t, is) {
    const quiet = async (ms = 9000) => { await t.page.waitForTimeout(150); await t.page.waitForFunction(() => !document.querySelector(".job.running, .job.waiting"), null, { timeout: ms }); await t.page.waitForTimeout(500); };
    await t.type("The company expects revenue of {check the guidance for 2027}");
    await t.page.waitForTimeout(100);
    is("starts at the closing brace", (await t.page.locator(".job").count()) === 1);
    await t.shot("ai-running");
    await t.type(" next year, up from 2026.");
    await quiet();
    is("fills in while you type", (await t.texts())[0] === "The company expects revenue of $550 million next year, up from 2026.", await t.texts());
    is("the caret stays with the typing", await t.ev(() => { const s = window.ed.getSelectionRange(); return s.head.offset === window.ed.getParagraphs()[0].text.length; }));
    await t.shot("ai-done");
    is("source shown", (await t.page.locator(".job-src a").textContent()) === "Orvane");
    await t.key("Enter");
    await t.type("{give me a rich answer}");
    await quiet();
    const tx = await t.texts();
    is("rich answer", tx.includes("Findings") && tx.includes("one") && tx.includes("Year"), tx);
    is("table made", /<w:tbl>/.test(await t.xml()));
    is("heading made", /Heading2/.test(await t.xml()));
    is("no braces left", !tx.join("").includes("{"));
    await t.shot("ai-rich");
    await t.page.locator('.job .btn:has-text("Undo")').first().click();
    await t.page.waitForTimeout(400);
    is("undo gives the instruction back", (await t.texts()).join("|").endsWith("{give me a rich answer}"), await t.texts());
    is("undo does not start it again", (await t.page.locator(".job.running").count()) === 0);
    await t.clear();
    await t.type("{add a chart}");
    await quiet();
    is("chart", (await t.page.locator(".aiw-chart svg").count()) === 1 && /drawingml\/2006\/chart/.test(await t.xml()));
    await t.shot("ai-chart");
    await t.clear();
    await t.type("{make a drawing}");
    await quiet();
    is("picture", /a:blip/.test(await t.xml()), await t.page.locator(".job").first().textContent());
    await t.shot("ai-picture");
    await t.clear();
    await t.type("A very long opening that goes on.");
    await t.key("Enter");
    await t.type("alpha beta gamma");
    await t.key("Enter");
    await t.type("{shorten the opening}");
    await quiet();
    is("edits other text", (await t.texts())[0] === "A short opening.", await t.texts());
    await t.type("{bold the word}");
    await quiet();
    is("formats other text", /<w:b\/>[\s\S]*FF0000[\s\S]*beta/.test(await t.xml()));
    // three at once
    await t.clear();
    await t.type("One {slow a} two {slow b} three {quick c} end");
    is("in parallel", (await t.page.locator(".job.running").count()) >= 2, await t.page.locator(".job.running").count());
    await quiet();
    is("all land", (await t.texts())[0] === "One slow answer two slow answer three answer to 7 letters end", await t.texts());
    // the instruction is edited while it runs
    await t.clear();
    await t.type("{slow thing}");
    await t.key("Control+a", "Delete");
    await t.type("Gone");
    await t.page.waitForTimeout(3200);
    is("an edited instruction is left alone", (await t.texts()).join("") === "Gone", await t.texts());
    // failure and stop
    await t.clear();
    await t.type("{quota please}");
    await quiet();
    is("failure is explained and the text kept", (await t.texts())[0] === "{quota please}" && /usage limit/.test(await t.page.locator(".job").first().textContent()), await t.page.locator(".job").first().textContent());
    await t.shot("ai-failed");
    await t.clear();
    await t.type("{slow one}");
    await t.page.locator('.job .btn:has-text("Stop")').first().click();
    await quiet();
    is("stop", (await t.texts())[0] === "{slow one}", await t.texts());
    // pasted braces wait; Run All starts them
    await t.clear();
    await t.ev(() => window.ed.exec({ type: "insertText", text: "Loaded {check guidance} text" }));
    await t.page.waitForTimeout(500);
    is("braces that were not typed wait", (await t.texts())[0].includes("{"));
    await t.tab("ai");
    await t.rb("Run All");
    await quiet();
    is("Run All", (await t.texts())[0] === "Loaded $550 million text", await t.texts());
    // tracked
    await t.ev(() => window.aiw.call("settings", { trackAi: true }));
    await t.page.waitForTimeout(200);
    await t.clear();
    await t.type("We expect {check guidance}");
    await quiet();
    is("as a tracked change", /<w:ins [\s\S]*550 million/.test(await t.xml()), await t.texts());
    is("tracking is off again", (await t.snap((s) => s.editingMode)) === "editing");
    await t.shot("ai-tracked");
  },
  /** One Ctrl+Z takes back one answer, however many steps it took to build. */
  async undo(t, is) {
    const quiet = async (ms = 9000) => { await t.page.waitForTimeout(150); await t.page.waitForFunction(() => !document.querySelector(".job.running, .job.waiting"), null, { timeout: ms }); await t.page.waitForTimeout(500); };
    const all = async () => (await t.texts()).join("|");
    await t.type("Before. ");
    for (const [what, ask, mark] of [["a rich answer", "{give me a rich answer}", /<w:tbl>/], ["a chart", "{add a chart}", /drawingml\/2006\/chart/], ["a picture", "{make a drawing}", /a:blip/]]) {
      await t.key("Control+End");
      const start = await all();
      await t.type(ask);
      await quiet();
      is(`${what} arrives`, mark.test(await t.xml()));
      const full = await all();
      await t.key("Control+z");
      await t.page.waitForTimeout(200);
      is(`one Ctrl+Z takes back ${what}`, (await all()) === start + ask && !mark.test(await t.xml()), await all());
      await t.key("Control+y");
      await t.page.waitForTimeout(200);
      is(`one Ctrl+Y brings ${what} back`, (await all()) === full && mark.test(await t.xml()), await all());
      await t.key("Control+z");
      // typing after an answer is undone first, then the answer
      await t.key("Control+y");
      await t.ev(() => { const e = window.ed; const p = e.getParagraphs()[0]; e.exec({ type: "setSelection", range: { anchor: { blockId: p.blockId, offset: 0 }, head: { blockId: p.blockId, offset: 0 } } }); });
      await t.type("Later ");
      for (let i = 0; i < 8 && (await all()) !== full; i++) await t.key("Control+z");
      is(`words typed after ${what} go first`, (await all()) === full, await all());
      await t.key("Control+z");
      is(`then ${what}, in one`, (await all()) === start + ask, await all());
      await t.ev((n) => { const e = window.ed; const p = e.getParagraphs().at(-1); e.exec({ type: "replaceMatch", match: { blockId: p.blockId, start: p.text.length - n, length: n }, text: "" }); }, ask.length);
    }
    // the list beside the Undo button
    await t.clear();
    await t.type("One line. ");
    await t.key("Control+b");
    await t.type("Bold");
    await t.key("Control+b");
    await t.type("{quick test}");
    await quiet();
    await t.page.locator('.qat [aria-label="Undo options"]').click();
    const list = await t.page.locator(".undo-list button").allTextContents();
    is("the undo list names the answer", /^Claude: quick test/.test(list[0]) && list.includes("Typing") && list.includes("Formatting"), list);
    await t.shot("undo-list");
    await t.page.locator(".undo-list button").nth(1).click();
    await t.page.waitForTimeout(200);
    is("undoing two steps from the list", !(await all()).includes("letters") && !(await all()).includes("{quick test}"), await all());
  },

  async top(t, is) {
    const names = () => t.page.locator(".qat .rb.small:not(.arrow)").evaluateAll((l) => l.map((e) => e.getAttribute("aria-label")));
    is("the buttons of his Word", (await names()).join() === "Open,Save,Save As,E-mail,Print Preview and Print,Undo,Redo", await names());
    await t.page.locator('[aria-label="Customise Quick Access Toolbar"]').click();
    await t.shot("qat-menu");
    await t.menu("Spelling");
    is("a button added", (await names()).includes("Spelling"), await names());
    await t.type("Some words to print.");
    const to = path.join(t.dir, "Saved As.docx");
    await t.saveTo(to);
    await t.page.locator('.qat [aria-label="Save As"]').click();
    await t.page.waitForTimeout(700);
    is("Save As", fs.existsSync(to));
    await t.page.locator('.qat [aria-label="E-mail"]').click();
    await t.page.waitForTimeout(900);
    is("E-mail runs", (await t.page.locator(".notice.error").count()) === 0, await t.page.locator(".notice").allTextContents());
    await t.page.locator('.qat [aria-label="Print Preview and Print"]').click();
    await t.page.waitForSelector(".preview .docx-page");
    await t.page.waitForTimeout(300);
    is("Print Preview shows the page", (await t.page.locator(".preview .docx-page").textContent()).includes("Some words to print."));
    await t.shot("preview");
    await t.key("Escape");
    is("Escape closes it", (await t.page.locator(".preview").count()) === 0 && (await t.page.locator("#paper").count()) === 0);
    await t.type("More");
    is("typing goes on", (await t.texts())[0].includes("More"), await t.texts());
  },

  async compare(t, is) {
    const wait = (ms = 500) => t.page.waitForTimeout(ms);
    await t.type("The quick brown fox jumps over the lazy dog.");
    await t.key("Enter");
    await t.type("This paragraph goes away entirely.");
    await t.key("Enter");
    await t.type("Closing words stay the same.");
    const one = path.join(t.dir, "Contract v1.docx");
    await t.saveTo(one);
    await t.key("F12"); await wait(800);
    await t.ev(() => {
      const e = window.ed;
      const [a, b, c] = e.getParagraphs();
      e.exec({ type: "replaceMatch", match: { blockId: a.blockId, start: 4, length: 5 }, text: "slow" });
      e.exec({ type: "setSelection", range: { anchor: { blockId: b.blockId, offset: 0 }, head: { blockId: c.blockId, offset: 0 } } });
      e.exec({ type: "replaceText", text: "" });
    });
    const two = path.join(t.dir, "Contract v2.docx");
    await t.saveTo(two);
    await t.key("F12"); await wait(800);
    await t.tab("review");
    await t.rb("Compare");
    is("OK waits for both documents", await t.page.locator(".dlg .btn.primary").isDisabled());
    await t.page.locator('.dlg select[aria-label="Original document"]').selectOption(one);
    await t.page.locator('.dlg .btn:has-text("More")').click();
    await t.shot("compare-dialog");
    const [p] = await Promise.all([t.app.waitForEvent("window"), t.page.locator(".dlg .btn.primary").click()]);
    await p.waitForFunction(() => window.ed && window.aiwTest && !window.aiwTest.app().loading && /^Compare/.test(window.aiwTest.app().file.name), null, { timeout: 15000 });
    await p.waitForTimeout(700);
    const xml = async () => strFromU8(unzipSync(new Uint8Array(await p.evaluate(async () => Array.from(new Uint8Array(await window.ed.save())))))["word/document.xml"]);
    const x = await xml();
    is("deleted and inserted words", /<w:del [^>]*>(?:(?!<\/w:del>)[\s\S])*quick/.test(x) && /<w:ins [^>]*>(?:(?!<\/w:ins>)[\s\S])*slow/.test(x));
    is("the changes pane is open", (await p.locator(".pane-cap").textContent()).includes("Reviewing"));
    await p.screenshot({ path: path.join(shots, "compare.png") });
    await p.evaluate(() => window.ed.exec({ type: "resolveAllReviewChanges", action: "reject" }));
    await p.waitForTimeout(300);
    const texts = () => p.evaluate(() => window.ed.getParagraphs().map((q) => q.text).join("|"));
    is("rejecting all gives the original", (await texts()) === "The quick brown fox jumps over the lazy dog.|This paragraph goes away entirely.|Closing words stay the same.", await texts());
    await p.evaluate(() => { window.ed.exec({ type: "undo" }); window.ed.exec({ type: "resolveAllReviewChanges", action: "accept" }); });
    await p.waitForTimeout(300);
    is("accepting all gives the revised one", (await texts()) === "The slow brown fox jumps over the lazy dog.|Closing words stay the same.", await texts());
    // tables, notes, pictures and formatting, on the comparison itself
    const r = await t.ev(() => {
      const { compare: C } = window.aiwTest;
      const doc = (body) => { const p = C.openPkg(window.__base); p.body.replaceChildren(...new DOMParser().parseFromString(`<x xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${body}</x>`, "application/xml").documentElement.children); return p.zip(); };
      return window.aiwTest.files.bytes().then((b) => {
        window.__base = b;
        const P = (s, r = "") => `<w:p><w:r>${r}<w:t xml:space="preserve">${s}</w:t></w:r></w:p>`;
        const T = (rows) => `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid>${rows.map((q) => `<w:tr>${q.map((c) => `<w:tc><w:tcPr/>${P(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
        const a = doc(P("Same") + T([["Item", "Price"], ["Pen", "1"], ["Ink", "2"], ["Pad", "3"]]) + P("Plain words here"));
        const c = doc(P("Same") + T([["Item", "Price"], ["Pen", "1"], ["Pad", "4"], ["Cap", "9"]]) + P("Plain words here", "<w:rPr><w:b/></w:rPr>"));
        const o = { author: "T", ...C.COMPARE_DEFAULTS };
        const out = C.compareDocs(a, c, o);
        const text = (bytes, how) => { const p = C.openPkg(bytes); C.settleAll(p, how); return [...p.body.getElementsByTagName("w:p")].map((q) => q.textContent).join("|"); };
        const p = C.openPkg(out.bytes);
        return { acc: text(out.bytes, "accept") === text(c, "accept"), rej: text(out.bytes, "reject") === text(a, "accept"), rows: p.doc.getElementsByTagName("w:trPr").length, bold: p.doc.getElementsByTagName("w:rPrChange").length, off: C.openPkg(C.compareDocs(a, c, { ...o, formatting: false }).bytes).doc.getElementsByTagName("w:rPrChange").length, none: C.compareDocs(a, a, o).insertions + C.compareDocs(a, a, o).deletions };
      });
    });
    is("a table's rows and a change of formatting", r.acc && r.rej && r.rows === 2 && r.bold >= 1 && r.off === 0 && r.none === 0, r);
  },

  async mail(t, is) {
    const wait = (ms = 700) => t.page.waitForTimeout(ms);
    const ok = async () => { await t.page.locator(".dlg .btn.primary").last().click(); await wait(); };
    const shown = async () => { const x = (await t.xml()).replace(/fldCharType="begin"[\s\S]*?fldCharType="separate"/g, ""); return [...x.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => [...p[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:br\/>/g)].map((q) => q[1] ?? "\n").join("")).join("|"); };
    await t.tab("mail");
    is("nothing to insert before there is a list", await t.page.locator('.ribbon-body .rb[aria-label="Insert Merge Field"]').isDisabled());
    await t.openFrom(path.join(here, "fake", "recipients.xlsx"));
    await t.rb("Select Recipients"); await t.menu("Use an Existing List"); await wait();
    is("asks which sheet", (await t.page.locator(".dlg .listbox label").count()) === 2);
    await ok();
    is("the list is read", (await t.page.locator(".rb-note").textContent()) === "5 recipients");
    await t.type("To ");
    await t.rb("Insert Merge Field"); await t.menu("First Name");
    await t.type(" of ");
    await t.rb("Insert Merge Field"); await t.menu("Company");
    await t.type(": ");
    await t.rb("Insert Merge Field"); await t.menu("Amount");
    is("fields go where the caret is, and typing goes on after them", (await t.texts())[0] === "To \ufffc of \ufffc: \ufffc", await t.texts());
    is("they are Word's own", /MERGEFIELD First_Name </.test(await t.xml()));
    await t.key("Enter");
    await t.rb("Address Block");
    is("the block's example", (await t.page.locator(".merge-sample").textContent()).startsWith("Ms. Dana Levi\nOak Capital\n12 Herzl St"), await t.page.locator(".merge-sample").textContent());
    await ok();
    await t.rb("Preview Results"); await wait();
    is("preview", (await shown()) === "To Dana of Oak Capital: $1,250,000.00|Ms. Dana Levi\nOak Capital\n12 Herzl St\nTel Aviv 6578901\nIsrael", await shown());
    await t.rb("Next Record"); await wait();
    is("next record", (await shown()).startsWith("To John of Birch Partners: $830,500.50"), await shown());
    await t.rb("Preview Results"); await wait();
    is("fields again", (await t.page.locator(".docx-page").textContent()).includes("«First_Name»"));
    await t.rb("Edit Recipients");
    await t.page.locator('.dlg .btn:has-text("Untick repeats")').click();
    await t.page.locator('.dlg th button:has-text("First Name")').click();
    await t.shot("recipients");
    await ok();
    is("repeats left out", (await t.page.locator(".rb-note").textContent()) === "4 recipients");
    const own = path.join(t.dir, "letter.docx");
    await t.saveTo(own);
    await t.key("Control+s"); await wait(900);
    // a Hebrew address over several lines, drawn in the right order, and never saved as it is previewed
    await t.rb("Preview Results"); await wait(400);
    for (let i = 0; i < 3; i++) { await t.rb("Next Record"); await wait(400); }
    const heb = () => t.page.locator(".docx-page").textContent();
    is("a Hebrew record", (await heb()).includes("משה כהן") && (await heb()).includes("קרן אלון") && (await heb()).split("ישראל").length === 2, await heb());
    await t.shot("hebrew");
    await t.type("x"); await t.key("Control+s"); await wait(900);
    const kept = strFromU8(unzipSync(fs.readFileSync(own))["word/document.xml"]);
    is("saved with the fields' names", !kept.includes("AIWPREVIEW") && kept.includes("«First_Name»") && !kept.includes("משה"));
    await t.key("Backspace"); await t.rb("Preview Results"); await wait(400);
    await t.rb("Finish & Merge"); await t.menu("Edit Individual");
    const [p] = await Promise.all([t.app.waitForEvent("window"), t.page.locator(".dlg .btn.primary").click()]);
    await p.waitForFunction(() => window.ed && window.aiwTest && !window.aiwTest.app().loading && window.aiwTest.app().file.name === "Letters1", null, { timeout: 15000 });
    await p.waitForTimeout(500);
    const out = await p.evaluate(() => ({ t: window.ed.getParagraphs().map((q) => q.text), n: window.ed.getTotalPages() }));
    is("a letter each, in the order chosen", out.n === 4 && out.t.filter((q) => q.startsWith("To ")).map((q) => q.split(" ")[1]).join() === "Dana,John,Rae,משה", out);
    is("no fields are left", !(await p.evaluate(async () => new XMLSerializer().serializeToString((await window.aiwTest.readPkg()).doc))).includes("MERGEFIELD"));
    await p.screenshot({ path: path.join(shots, "letters.png") });
    // messages: addresses checked, subject filled, formatting kept
    const m = await t.ev(async () => { const r = await window.aiwTest.merging.messages({ to: "E-mail", subject: "For «Company»", as: "body", how: "draft", use: [0, 1, 3] }); return { n: r.out.length, bad: r.bad.length, s: r.out.map((q) => q.subject), h: r.out[0].html }; });
    is("messages", m.n === 2 && m.bad === 1 && m.s[0] === "For Oak Capital" && /font-size:11pt/.test(m.h) && m.h.includes("Dana"), { ...m, h: m.h.slice(0, 200) });
    await t.rb("Finish & Merge"); await t.menu("Send E-mail");
    await t.page.locator(".dlg input").first().fill("Hello «First Name»");
    await ok();
    is("asks before anything is made", /Drafts folder/.test(await t.page.locator(".dlg").last().textContent()), await t.page.locator(".dlg").last().textContent());
    await t.shot("mail-ask");
    await ok(); await wait();
    is("told what was made", /3 messages are in Outlook/.test((await t.page.locator(".notice").allTextContents()).join()), await t.page.locator(".notice").allTextContents());
    // labels and an envelope
    await t.rb("Labels"); await ok(); await ok(); await wait(900);
    is("a sheet of 21 labels", ((await t.xml()).match(/ADDRESSBLOCK/g) ?? []).length === 21 && ((await t.xml()).match(/> NEXT </g) ?? []).length === 20);
    await t.rb("Preview Results"); await wait(900);
    await t.shot("labels");
    is("each label is the next recipient", /Dana Levi[\s\S]*John Smith[\s\S]*Rae/.test(await shown()), (await shown()).slice(0, 300));
    await t.rb("Envelopes"); await ok(); await ok(); await wait(900);
    is("an envelope", (await t.snap((s) => s.pageSetup.pageWidthTwips)) === 12472, await t.snap((s) => s.pageSetup));
    await t.shot("envelope");
    // the document finds its list again
    await t.ev((q) => window.aiwTest.files.openHere(q), own); await wait(1200);
    await t.tab("mail");
    is("the list comes back with the document", (await t.page.locator(".rb-note").textContent()) === "5 recipients", await t.page.locator(".rb-note").textContent());
  },
};
const { sweep } = parts;
delete parts.sweep;
for (const [i, tabs] of [["home", "ai", "view"], ["insert", "mail"], ["design", "layout", "refs", "review"]].entries()) parts[`sweep${i + 1}`] = (t, is) => sweep(Object.assign(t, { tabs }), is);
const want = process.argv.slice(2).filter((a) => parts[a]);
const settings = { userName: "Test Writer", claudePath: path.join(here, "fake", "claude.cmd") };
const times = [];
// ten copies of the app at a time, the longest parts first: more of them starve one another and time out
const LONG = ["sweep3", "together2", "together", "sweep2", "sweep1", "mail", "ai", "design", "charts"];
const queue = (want.length ? want : Object.keys(parts)).sort((a, b) => (LONG.indexOf(b) >= 0) - (LONG.indexOf(a) >= 0) || LONG.indexOf(a) - LONG.indexOf(b));
await Promise.all(
  Array.from({ length: 10 }, async () => {
   for (let n; (n = queue.shift()); ) {
    const from = Date.now();
    const t = await start({ settings });
    const cap = setTimeout(() => (console.log(`FAIL [${n}] took too long`), bad++, t.app.process().kill()), 100_000);
    try {
      await parts[n](t, check(n));
    } catch (e) {
      bad++;
      console.log(`FAIL [${n}] stopped:`, String(e.stack ?? e).split("\n").slice(0, 6).join("\n"));
      await t.shot(`${n}-stopped`).catch(() => {});
    }
    clearTimeout(cap);
    times.push([n, Math.round((Date.now() - from) / 1000)]);
    await t.app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    fs.rmSync(t.dir, { recursive: true, force: true });
    await new Promise((r) => setTimeout(r, 400));
    try { fs.rmSync(t.data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chromium still holds a file; the temp folder is cleaned by Windows */ }
   }
  }),
);
console.log("Seconds:", times.sort((a, b) => b[1] - a[1]).map((q) => q.join(" ")).join(", "));
console.log(`${good} passed, ${bad} failed. Pictures: ${shots}`);
process.exit(bad ? 1 : 0);
