// New, Open, Save, Save As, PDF, Print and crash recovery.
import { paintSemanticLayout } from "@docx-editor.dev/core/output";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { app, ask, call, bodyParagraphs, ed, fail, notify, set, setSetting, x, type Kind } from "./state";
import { resetUndo } from "./undo";
import { plain } from "./merging";
import { blankDocx } from "../doc/blank";
import { chartSvg, resolveColors } from "../engine/chart";
import { fitPicture } from "../ai/engine";
import { toMarkdown as writeMarkdown } from "../doc/markdown";
import { markdownToDocument } from "../doc/mddoc";
import { weave } from "../doc/keep";
import { FOOTER, dress, mdStyle } from "../doc/mdstyle";
import { readPkg, surgery } from "../doc/surgery";
import { langOf } from "../spell/langs";

let letter = false;
/** Paper for new documents, from Windows' regional settings. */
export const usePaper = (l: boolean) => void (letter = l);
/** New text is marked as the first language that is written from left to right; Hebrew is marked apart from it. */
const docLang = () => app().settings.spellLangs.map(langOf).find((l) => l && !["Hebr", "Arab"].includes(l.script))?.id.replace(/-(\w+)$/, (_, r) => (r === "latn" ? "-Latn-RS" : `-${r.toUpperCase()}`)) ?? "en-US";
export const blank = () => blankDocx({ paper: letter ? "letter" : "a4", lang: docLang() });
export const kindOf = (ext: string): Kind => (/^\.(md|markdown)$/i.test(ext) ? "md" : /^\.txt$/i.test(ext) ? "txt" : /^\.pdf$/i.test(ext) ? "pdf" : "docx");
const base = (p: string) => p.split(/[\\/]/).pop()!;

// ---- dirty ------------------------------------------------------------------------------------
let quietUntil = 0;
let saveTimer = 0;
export function onDocChange() {
  if (performance.now() < quietUntil || app().loading) return;
  if (!app().dirty) markDirty(true);
  // not put off by more typing: at most 8 seconds of work are at risk
  saveTimer ||= window.setTimeout(() => ((saveTimer = 0), void autosave()), 8000);
}
export function markDirty(d: boolean) {
  set({ dirty: d });
  void call("dirty", d);
  title();
}
async function autosave() {
  if (!app().dirty) return;
  try {
    await call("autosave", new Uint8Array(await ed().save()), app().file.name);
  } catch {
    /* the next change tries again */
  }
}
export function title() {
  const f = app().file;
  void call("title", `${f.name}${app().dirty ? " *" : ""} - Kword`);
}

// ---- loading ----------------------------------------------------------------------------------
/** The charts the file came with. Those are written back as they were. */
let oldCharts = new Set<string>();
/** Word starts a new bar chart's axis above zero when the values are close together, which exaggerates the differences; the page here shows it from zero. Say so in the file. */
function zeroBase(b: Uint8Array): Uint8Array {
  const files = unzipSync(b);
  let done = false;
  for (const [n, raw] of Object.entries(files)) {
    if (!/^word\/charts\/chart\d*\.xml$/.test(n) || oldCharts.has(n)) continue;
    const xml = strFromU8(raw);
    if (!/<c:(bar|area)Chart>/.test(xml) || /<c:v>-/.test(xml)) continue;
    const out = xml.replace(/<c:valAx>[\s\S]*?<\/c:valAx>/g, (a) => (/<c:min /.test(a) ? a : a.replace("</c:scaling>", '<c:min val="0"/></c:scaling>').replace(/<c:scaling\/>/, '<c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling>')));
    if (out !== xml) ((files[n] = strToU8(out)), (done = true));
  }
  return done ? zipSync(files) : b;
}
/** What goes into the file. */
const file = async () => plain(zeroBase(new Uint8Array(await ed().save())));
async function load(bytes: Uint8Array) {
  quietUntil = Infinity;
  md = null;
  try {
    ed().load(bytes);
    const until = Date.now() + 60_000;
    await new Promise((r) => setTimeout(r, 30));
    for (;;) {
      const s = ed().snapshot();
      if (s.parseError || s.openFailure) throw new Error(/password|encrypt/i.test(String(s.parseError ?? s.openFailure)) ? "This document has a password. Open it in Word and remove the password first." : "The file is damaged or is not a Word document, so it could not be opened.");
      if (!s.isLoading && !s.isOpening) break;
      if (Date.now() > until) throw new Error("The document took too long to open.");
      await new Promise((r) => setTimeout(r, 30));
    }
    // only what is needed is read: a long document takes half a second to read in full
    const parts = unzipSync(bytes, { filter: (q) => /^word\/(charts\/|document\.xml$)/.test(q.name) });
    oldCharts = new Set(Object.keys(parts).filter((n) => n.startsWith("word/charts/")));
    const color = strFromU8((parts["word/document.xml"] ?? new Uint8Array()).subarray(0, 20_000)).match(/<w:background[^>]*\sw:color="([0-9A-Fa-f]{6})"/)?.[1];
    set({ pageColor: color ? `#${color}` : null });
    resetUndo();
  } finally {
    quietUntil = performance.now() + 700;
  }
}
/** The open Markdown file as it was read, so that saving changes only what was edited. */
interface MdFile {
  source: string;
  /** What this app writes for the document as it was opened. */
  base: string;
  lost: Lost;
  bom: boolean;
  crlf: boolean;
  /** What the user has agreed to leave out of the file. */
  agreed: string;
}
let md: MdFile | null = null;
/** The style a Markdown file opens in: its own if it was given one, or the user's default. */
export const mdLook = () => mdStyle((app().file.path && app().settings.mdLooks[app().file.path!]) || app().settings.mdStyle);
/** A Markdown document as a Word one, in the user's style. Front matter is kept aside and written back unchanged. */
async function loadMarkdown(raw: string, path: string) {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const front = text.match(/^---\n[\s\S]*?\n---\n/)?.[0] ?? "";
  const source = text.slice(front.length);
  const look = mdStyle(app().settings.mdLooks[path] ?? app().settings.mdStyle);
  const name = base(path).replace(/\.[^.]+$/, "");
  const [, right, , left] = look.margins;
  const width = (letter ? 612 : 595) - (left + right) * 28.35;
  const pkg = await markdownToDocument(source, blank(), async (src, alt) => {
    const f = /^https?:/i.test(src) ? await call("fetchImage", src) : await call("readImage", decodeURI(src));
    const p = { ...(await fitPicture(new Uint8Array(f.bytes), f.mime, alt, 0, width)), alt };
    // a drawing (.svg) goes in as a picture of it: that picture's bytes lead back to the file
    sources.set(await digest(p.bytes), src);
    return p;
  });
  dress(pkg, look, name);
  await load(pkg.zip());
  quietUntil = Infinity;
  const top = { blockId: bodyParagraphs()[0].blockId, offset: 0 };
  x({ type: "setSelection", range: { anchor: top, head: top } }, { quiet: true });
  md = null;
  const now = await asMarkdown();
  md = { source, base: now.text, lost: now.lost, bom: raw.startsWith("\uFEFF"), crlf: /\r\n/.test(raw), agreed: "" };
  quietUntil = performance.now() + 700;
  return front;
}
/** Another style for the open Markdown file. The file is not changed by it, so there is nothing to save. */
export async function restyle(name: string) {
  const f = app().file;
  quietUntil = Infinity;
  const ok = await surgery((pkg) => dress(pkg, mdStyle(name), f.name.replace(/\.[^.]+$/, "")));
  quietUntil = performance.now() + 700;
  if (ok && f.path) {
    const { [f.path]: _old, ...rest } = app().settings.mdLooks;
    setSetting({ mdLooks: Object.fromEntries([...Object.entries(rest).slice(-199), ...(name === app().settings.mdStyle ? [] : [[f.path, name]])]) });
  }
  return ok;
}
/** Where a Markdown file's pictures came from, so saving points at the same files again. */
const sources = new Map<string, string>();
const digest = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-1", b as BufferSource))].map((n) => n.toString(16).padStart(2, "0")).join("");
async function loadPdf(bytes: Uint8Array) {
  const { pdfToDocx } = await import("../doc/pdf");
  const r = await pdfToDocx(bytes, { lang: docLang(), progress: (n, of) => of > 8 && set({ loading: `Reading page ${n} of ${of}…` }) });
  await load(r.docx);
  if (r.secret) notify("warn", `The font in this PDF hides its letters, so ${r.scanned === r.pages ? "its pages are" : r.scanned === 1 ? "one page is" : `${r.scanned} pages are`} shown as pictures and the words can't be edited.`, { ms: 20000 });
  else if (r.scanned) notify("warn", r.scanned === r.pages ? "This PDF is made of pictures of its pages (a scan), so its words can't be edited." : r.scanned === 1 ? `One of the ${r.pages} pages is a picture (a scan), so the words on it can't be edited.` : `${r.scanned} of the ${r.pages} pages are pictures (scans), so the words on them can't be edited.`, { ms: 20000 });
  else notify("info", "This is an editable copy of the PDF, laid out afresh. The PDF itself changes only if you save over it.", { ms: 12000 });
}
async function loadText(text: string) {
  await load(blank());
  quietUntil = Infinity;
  x({ type: "paste", text: text.replace(/^﻿/, "").replace(/\r\n/g, "\n") } as any, { quiet: true });
  quietUntil = performance.now() + 700;
}
export function decode(b: Uint8Array, bom = false) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: bom }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}
export async function openHere(p: string) {
  set({ loading: `Opening ${base(p)}…` });
  try {
    const f = await call("read", p);
    const kind = kindOf(f.ext);
    const bytes = new Uint8Array(f.bytes);
    let front = "";
    if (kind === "docx") await load(bytes);
    else if (kind === "md") front = await loadMarkdown(decode(bytes, true), f.path);
    else if (kind === "pdf") await loadPdf(bytes);
    else await loadText(decode(bytes));
    set({ file: { path: f.path, name: f.name, kind, front }, dirty: false });
    dispatchEvent(new Event("aiw-opened"));
    title();
  } catch (e) {
    await load(blank()).catch(() => {});
    set({ file: { path: null, name: "Document1", kind: "docx", front: "" }, dirty: false });
    title();
    fail(e);
  } finally {
    set({ loading: null });
  }
}
export async function openRecovered(id: string) {
  set({ loading: "Opening the recovered document…" });
  try {
    const r = await call("readRecovery", id);
    await load(new Uint8Array(r.bytes));
    const kind = kindOf(`.${String(r.name).split(".").pop()}`);
    set({ file: { path: null, name: r.name, kind: r.file ? kind : "docx", front: "" } });
    markDirty(true);
    notify("info", r.file ? `This is the recovered copy of ${r.name}. Save it to keep it; the original file has not been changed.` : "This is the recovered copy of a document that was never saved. Save it to keep it.", { ms: 15000 });
  } catch (e) {
    fail(e);
  } finally {
    set({ loading: null });
  }
}
const untouched = () => !app().dirty && !app().file.path;
export async function openPaths(paths: string[]) {
  const rest = [...paths];
  if (rest.length && untouched()) await openHere(rest.shift()!);
  if (rest.length) await call("openPaths", rest);
}
export const open = async () => openPaths(await call("openDialog"));

// ---- saving -----------------------------------------------------------------------------------
/** What Markdown has no way to hold, and how many of each. */
interface Lost {
  pictures: number;
  tracked: number;
  comments: number;
  margins: number;
  charts: number;
  looks: number;
}
async function asMarkdown(): Promise<{ text: string; lost: Lost }> {
  const pkg = await readPkg();
  const known = new Map<string, string>();
  for (const [name, b] of Object.entries(pkg.files)) if (name.startsWith("word/media/")) known.set(name, sources.get(await digest(b)) ?? "");
  let pictures = 0;
  let charts = 0;
  // a picture the file already pointed to stays; one that was added has no place in it
  const text = writeMarkdown(pkg, (i) => known.get(i.target) || (i.chart ? charts++ : pictures++, null));
  const files = Object.keys(pkg.files);
  const xml = new XMLSerializer().serializeToString(pkg.doc);
  return {
    text,
    lost: {
      pictures,
      tracked: ed().getTrackedChanges().length,
      comments: ed().getComments().length,
      margins: files.filter((f) => /^word\/(header|footer)\w*\.xml$/.test(f) && f !== FOOTER && /<w:(t|drawing)[ >]/.test(strFromU8(pkg.files[f]))).length,
      charts: charts + pkg.doc.getElementsByTagNameNS("http://schemas.openxmlformats.org/drawingml/2006/chart", "chart").length,
      looks: (xml.match(/<w:(color|highlight|sz|pgBorders|background) /g) ?? []).length,
    },
  };
}
/** The document as a Markdown file. What was not edited comes back exactly as it stood in the file. */
export async function toMarkdown(): Promise<{ text: string; lost: Lost; now: string }> {
  const f = app().file;
  const m = f.kind === "md" ? md : null;
  const { text: now, lost } = await asMarkdown();
  let text = (m ? f.front : "") + (m ? weave(m.source, m.base, now) : now);
  if (m?.crlf) text = text.replace(/\n/g, "\r\n");
  if (m?.bom) text = "\uFEFF" + text;
  for (const k of Object.keys(lost) as (keyof Lost)[]) lost[k] = Math.max(0, lost[k] - (m?.lost[k] ?? 0));
  return { text, lost, now };
}
const several = (n: number, one: string) => (n === 1 ? `the ${one}` : `the ${n} ${one}s`);
function lostWords(l: Lost): string {
  const w = [l.pictures && several(l.pictures, "picture"), l.charts && several(l.charts, "chart"), l.tracked && "tracked changes", l.comments && several(l.comments, "comment"), l.margins && "headers and footers", l.looks && "fonts and colours"].filter(Boolean) as string[];
  return w.join(", ").replace(/, ([^,]*)$/, " and $1");
}
export const toText = () =>
  ed()
    .getParagraphs({ fields: "result" })
    .map((p) => p.text.replace(/￼/g, ""))
    .join("\r\n") + "\r\n";

async function write(p: string, kind: Kind): Promise<boolean> {
  let bytes: Uint8Array;
  const f = app().file;
  let kept: MdFile | null = null;
  if (kind === "docx") bytes = await file();
  else if (kind === "txt") bytes = new TextEncoder().encode(toText());
  else if (kind === "pdf") {
    if (f.kind === "pdf" && f.path === p && !pdfAgreed.has(p)) {
      const a = await ask({ title: "Save as PDF", text: `Replace ${f.name} with your edited version?`, detail: "The pages are laid out afresh, so some things may not sit exactly where they did. The original is kept in Kword's backups. To go on editing later, a Word document is the better choice.", buttons: [{ id: "docx", label: "Save as Word document", primary: true }, { id: "pdf", label: "Replace the PDF" }, { id: "", label: "Cancel" }] });
      if (a === "docx") return saveAs("docx");
      if (a !== "pdf") return false;
    }
    bytes = await withPaper(() => call("pdfBytes"));
    // a PDF made from another kind of document is a copy: the document stays the one being edited
    if (f.kind !== "pdf") {
      await call("save", p, bytes, true);
      notify("info", `Saved ${base(p)}.`, { actions: [{ label: "Open it", run: () => void call("openFile", p) }, { label: "Show in folder", run: () => void call("showInFolder", p) }], ms: 12000 });
      return true;
    }
    pdfAgreed.add(p);
  } else {
    const m = f.kind === "md" ? md : null;
    const out = await toMarkdown();
    const words = lostWords(out.lost);
    const agreed = JSON.stringify(out.lost);
    if (words && m?.agreed !== agreed) {
      const one = Object.values(out.lost).reduce((a, b) => a + b, 0) === 1 && !out.lost.tracked && !out.lost.margins && !out.lost.looks;
      const a = await ask({ title: "Save as Markdown", text: `A Markdown file can't hold ${words}.`, detail: `Save as a Word document to keep everything. In a Markdown file ${out.lost.charts ? (one ? "it becomes a table of its figures." : "charts become tables of their figures, and the rest is left out.") : one ? "it is left out." : "they are left out."}`, buttons: [{ id: "docx", label: "Save as Word document", primary: true }, { id: "md", label: out.lost.charts ? "Save as Markdown anyway" : `Save as Markdown without ${one ? "it" : "them"}` }, { id: "", label: "Cancel" }] });
      if (a === "docx") return saveAs("docx");
      if (a !== "md") return false;
    }
    bytes = new TextEncoder().encode(out.text);
    const front = m ? f.front.length : 0;
    const lost = { ...out.lost };
    for (const k of Object.keys(lost) as (keyof Lost)[]) lost[k] = m?.lost[k] ?? 0;
    kept = { source: out.text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").slice(front), base: out.now, lost, bom: !!m?.bom, crlf: !!m?.crlf, agreed };
  }
  const rev = ed().getDocumentHandle().revision;
  const r = await call("save", p, bytes);
  const front = kind === "md" && f.kind === "md" ? f.front : "";
  md = kept;
  set({ file: { path: r.path, name: r.name, kind, front } });
  dispatchEvent(new Event("aiw-saved"));
  // Typing carried on while it was being written: those words are not saved yet.
  markDirty(ed().getDocumentHandle().revision !== rev);
  return true;
}
const pdfAgreed = new Set<string>();
let saving: Promise<boolean> | null = null;
export function save(): Promise<boolean> {
  return (saving ??= (async () => {
    try {
      const f = app().file;
      if (!f.path) return await saveAs();
      if (await call("changedOutside")) {
        const a = await ask({ title: "File changed", text: `${f.name} was changed by another program after you opened it.`, detail: "Saving now replaces that version with yours. A copy of it is kept in Kword's backups.", buttons: [{ id: "as", label: "Save under another name", primary: true }, { id: "over", label: "Replace it" }, { id: "", label: "Cancel" }] });
        if (a === "as") return await saveAs();
        if (a !== "over") return false;
      }
      return await write(f.path, f.kind);
    } catch (e) {
      fail(e);
      return false;
    }
  })().finally(() => (saving = null)));
}
export async function saveAs(kind?: Kind): Promise<boolean> {
  try {
    const f = app().file;
    const k = kind ?? f.kind;
    const p: string | null = await call("saveDialog", f.path || f.name !== "Document1" ? f.name.replace(/\.[^.]+$/, `.${k}`) : `${suggestedName()}.${k}`, k);
    if (!p) return false;
    return await write(p, kindOf(p.slice(p.lastIndexOf("."))));
  } catch (e) {
    fail(e);
    return false;
  }
}
/** The first line, as Word suggests. */
function suggestedName() {
  const t = bodyParagraphs().map((p) => p.text.trim()).find(Boolean) ?? "";
  return t.replace(/[\\/:*?"<>|{}\x00-\x1f￼]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).replace(/[. ]+$/, "") || "Document1";
}

export async function closeWindow() {
  if (app().dirty) {
    const n = app().file.name;
    const a = await ask({ title: "Kword", text: `Save the changes to ${n}?`, buttons: [{ id: "save", label: "Save", primary: true }, { id: "drop", label: "Don't save", danger: true }, { id: "", label: "Cancel" }] });
    if (!a || (a === "save" && !(await save()))) return;
  }
  await call("close");
}

// ---- paper ------------------------------------------------------------------------------------
/** Draw every page, at paper size, for the printer. */
export async function paintForPrint() {
  const { files } = await readPkg();
  const urls: string[] = [];
  document.getElementById("paper")?.remove();
  const host = document.createElement("div");
  host.id = "paper";
  host.className = "docx-editor";
  const layout = ed().surface!.layout() as any;
  const box = document.createElement("div");
  host.append(box);
  document.body.append(host);
  // the editor shows the fonts that come with it under names of its own
  const names = new Map<string, string>();
  for (const e of document.querySelectorAll<HTMLElement>('.docx-page [style*="docx-embedded-"]')) {
    const [own, family] = e.style.fontFamily.split(",").map((q) => q.trim().replace(/^"|"$/g, ""));
    if (own?.startsWith("docx-embedded-") && family) names.set(family.toLowerCase(), own);
  }
  paintSemanticLayout(box, layout, {
    fontAlias: (family) => names.get(family.toLowerCase()),
    scale: 96 / 72,
    ariaHidden: true,
    imageUrlPort: {
      create: (h: any, mime: string) => {
        const u = URL.createObjectURL(new Blob([files[String(h.resourceKey).split("\0")[1].replace(/^\//, "")] as BlobPart], { type: mime }));
        urls.push(u);
        return u;
      },
      revoke: (u) => URL.revokeObjectURL(u),
    },
  });
  // The live charts are drawn already: use the same drawing for the ones on paper.
  for (const el of box.querySelectorAll<HTMLElement>(".docx-drawing-placeholder[data-drawing-node-id]")) {
    const id = el.dataset.drawingNodeId!;
    const d = ed().query({ type: "chartData", drawingNodeId: id } as any) as any;
    const f = ed().query({ type: "chartFormat", drawingNodeId: id } as any) as any;
    if (!d?.ok || !f?.ok) continue;
    const c = document.createElement("div");
    c.className = "aiw-chart";
    c.innerHTML = chartSvg(d.data, f.format, resolveColors(f.format), Math.round(parseFloat(el.style.width)), Math.round(parseFloat(el.style.height)));
    el.append(c);
  }
  const pages = [...box.querySelectorAll<HTMLElement>(".docx-page")];
  const css = document.createElement("style");
  const sizes = new Map<string, string>();
  pages.forEach((p) => {
    const [w, h] = [parseFloat(p.style.width), parseFloat(p.style.height)];
    const key = `s${Math.round(w)}x${Math.round(h)}`;
    sizes.set(key, `@page ${key}{size:${(w / 96).toFixed(3)}in ${(h / 96).toFixed(3)}in;margin:0}`);
    p.style.setProperty("page", key);
    p.style.setProperty("background", app().pageColor ?? "#fff", "important");
  });
  css.textContent = [...sizes.values()].join("");
  host.append(css);
  return { pages, done: () => (host.remove(), urls.forEach((u) => URL.revokeObjectURL(u))) };
}
async function withPaper<T>(fn: (first: { w: number; h: number }) => Promise<T>) {
  const p = await paintForPrint();
  try {
    await Promise.all([...document.fonts].filter((f) => f.status === "unloaded" && !f.family.includes("docx-embedded-")).map((f) => f.load().catch(() => {})));
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll<HTMLImageElement>("#paper img")].map((i) => i.decode().catch(() => {})));
    const f = p.pages[0];
    return await fn({ w: parseFloat(f.style.width), h: parseFloat(f.style.height) });
  } finally {
    p.done();
  }
}
export async function print() {
  try {
    const err = await withPaper(({ w, h }) => call("print", w > h, { width: Math.round((Math.min(w, h) / 96) * 25400), height: Math.round((Math.max(w, h) / 96) * 25400) }));
    if (err) notify("error", `The document was not printed. ${err}`);
  } catch (e) {
    fail(e);
  }
}
export async function savePdf() {
  try {
    const p: string | null = await call("saveDialog", app().file.name.replace(/\.[^.]+$/, "") + ".pdf", "pdf", true);
    if (p) await write(p, "pdf");
  } catch (e) {
    fail(e);
  }
}

/** The pages as they will print, over the window. */
export async function preview() {
  if (app().preview) return;
  set({ loading: "Preparing the pages…" });
  await new Promise((r) => setTimeout(r, 30));
  try {
    set({ preview: await paintForPrint() });
  } catch (e) {
    fail(e);
  } finally {
    set({ loading: null });
  }
}
/** A new message in the user's own mail program, with the document attached. Nothing is sent from here. */
export async function email(kind: "docx" | "pdf") {
  const f = app().file;
  const stem = (f.path ? f.name : suggestedName()).replace(/\.[^.]+$/, "");
  set({ loading: "Opening your mail program…" });
  try {
    if (kind === "pdf" || f.kind === "pdf") await withPaper(() => call("email", `${stem}.pdf`, null));
    else if (f.kind === "docx") await call("email", `${stem}.docx`, await file());
    else await call("email", `${stem}.${f.kind}`, new TextEncoder().encode(f.kind === "txt" ? toText() : (await toMarkdown()).text));
  } catch (e) {
    fail(e);
  } finally {
    set({ loading: null });
  }
}
/** The document as it stands, as a Word file. */
export const bytes = () => file();
/** A document this app has just made (a comparison, a merge), in a window of its own, not saved yet. */
export const openMade = (bytes: Uint8Array, name: string, pane?: "review" | "print") => call("openMade", bytes, name, pane ?? null);
export async function openMadeHere(id: string) {
  set({ loading: "Opening the new document…" });
  let then = "";
  try {
    const r = await call("readMade", id);
    await load(new Uint8Array(r.bytes));
    set({ file: { path: null, name: r.name, kind: "docx", front: "" }, ...(r.pane === "review" ? { pane: r.pane } : {}) });
    markDirty(true);
    then = r.pane;
  } catch (e) {
    fail(e);
  } finally {
    set({ loading: null });
  }
  if (then === "print") await print();
}
