// The mail merge of this window's document: which list, who is in it, what is being previewed.
import { unzipSync } from "fflate";
import { useSyncExternalStore } from "react";
import { app, ask, bodyParagraphs, call, ed, fail, focusDoc, notify, openDialog, set, setSetting, x } from "./state";
import { noteLabel } from "./undo";
import * as files from "./files";
import { Pkg, frag, readPkg, surgery, surgeryHere } from "../doc/surgery";
import { putAtCaret } from "../doc/features";
import { toHtml } from "../doc/html";
import { matchFields, readCsv, readWorkbook, type Match, type Sheet } from "../doc/list";
import { ADDRESS, context, envelope, fieldXml, fill, labelOf, labelSheet, merge, mergeCode, show, storyParts, updateLabels, type Data, type Label, type MergeKind } from "../doc/merge";

export interface Merging {
  kind: MergeKind | null;
  file: string;
  sheet: string;
  sheets: Sheet[];
  fields: string[];
  rows: string[][];
  /** Rows the user has taken out. */
  out: Set<number>;
  match: Match;
  /** Showing this record's words (its place among those taking part), or null. */
  view: number | null;
}
const none: Merging = { kind: null, file: "", sheet: "", sheets: [], fields: [], rows: [], out: new Set(), match: {}, view: null };
let m = none;
const subs = new Set<() => void>();
export const merging = () => m;
export const useMerging = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => m);
export function patchMerge(p: Partial<Merging>) {
  m = { ...m, ...p };
  subs.forEach((f) => f());
  set({ tick: app().tick + 1 });
}
export const using = () => m.rows.flatMap((_r, i) => (m.out.has(i) ? [] : [i]));
export const dataOf = (): Data => ({ fields: m.fields, rows: m.rows, match: m.match });

// ---- the list ---------------------------------------------------------------------------------
addEventListener("aiw-opened", () => void resumeMerge());
addEventListener("aiw-saved", () => m.file && remember());
const remember = () => {
  const p = app().file.path;
  if (p && m.file) setSetting({ merges: Object.fromEntries([...Object.entries(app().settings.merges).filter(([k]) => k !== p), [p, { file: m.file, sheet: m.sheet, kind: m.kind ?? "" }]].slice(-60)) });
};
export function useSheet(file: string, sheets: Sheet[], name: string) {
  const s = sheets.find((q) => q.name === name) ?? sheets[0];
  patchMerge({ file, sheets, sheet: s.name, fields: s.fields, rows: s.rows, out: new Set(), match: matchFields(s.fields), view: null, kind: m.kind ?? "letters" });
  remember();
}
async function load(path: string): Promise<Sheet[]> {
  const f = await call("readOther", path);
  const b = new Uint8Array(f.bytes);
  const sheets = (/^\.xls[xm]$/.test(f.ext) ? readWorkbook(b) : [readCsv(files.decode(b), f.name)]).filter((s) => s.fields.length);
  if (!sheets.length) throw new Error(`${f.name} has no list in it. The first row should name the columns.`);
  if (!sheets.some((s) => s.rows.length)) throw new Error(`${f.name} has column names but no rows under them.`);
  return sheets;
}
export async function chooseList() {
  try {
    const p: string | null = await call("pickOther", "list");
    if (!p) return;
    const sheets = (await load(p)).filter((s) => s.rows.length);
    if (sheets.length > 1) openDialog("mergeSheet", { sheets, pick: (name: string) => (useSheet(p, sheets, name), told()) });
    else (useSheet(p, sheets, sheets[0].name), told());
  } catch (e) {
    fail(e);
  }
}
const told = () => notify("info", `${m.rows.length.toLocaleString("en-US")} ${m.rows.length === 1 ? "recipient" : "recipients"} from ${m.file.split(/[\\/]/).pop()}.`);
/** A document that was set up with a list before finds it again. */
export async function resumeMerge() {
  patchMerge(none);
  const was = app().file.path ? app().settings.merges[app().file.path!] : undefined;
  if (!was) return;
  patchMerge({ kind: (was.kind || null) as MergeKind | null });
  try {
    useSheet(was.file, await load(was.file), was.sheet);
  } catch {
    notify("warn", `The recipient list this document uses, ${was.file.split(/[\\/]/).pop()}, was not found. Choose it again in Mailings › Select Recipients.`);
  }
}
const need = () => {
  if (m.rows.length) return true;
  notify("info", "Choose the list first, in Mailings › Select Recipients.");
  return false;
};

// ---- fields -----------------------------------------------------------------------------------
/** Put a merge field at the caret, showing its name or, while previewing, this record's words. */
export async function insertCode(code: string) {
  let at: { p: number; o: number } | null = null;
  const done = await surgeryHere((pkg, sel) => {
    const kind = code.trim().split(/\s/)[0].toUpperCase();
    putAtCaret(sel.ps[sel.from], sel.start, frag(pkg.doc, fieldXml(code, labelOf(kind, code.replace(/\u0001[^\u0001]*\u0001/g, "")))));
    if (m.view !== null) showAll(pkg, m.view);
    at = { p: sel.from, o: sel.start + 1 };
  });
  // typing goes on after the field
  const q = done && at ? bodyParagraphs()[(at as { p: number }).p] : null;
  if (q) x({ type: "setSelection", range: { anchor: { blockId: q.blockId, offset: Math.min(q.text.length, (at as unknown as { o: number }).o) }, head: { blockId: q.blockId, offset: Math.min(q.text.length, (at as unknown as { o: number }).o) } } } as any, { quiet: true });
  focusDoc();
  return done;
}
export const insertField = (name: string) => insertCode(mergeCode(name));
export const insertAddress = () => insertCode(ADDRESS);
function showAll(pkg: Pkg, at: number | null) {
  let n = 0;
  for (const p of storyParts(pkg)) n += show(pkg.part(p).documentElement, at === null ? null : context(dataOf(), using(), at));
  return n;
}
export async function preview(at: number | null) {
  if (at !== null && !need()) return;
  const n = using().length;
  if (at !== null && !n) return void notify("info", "Every recipient is unticked. Tick some in Edit Recipients.");
  const to = at === null ? null : Math.min(n - 1, Math.max(0, at));
  let any = 0;
  noteLabel("Preview Results", 4000);
  if (await surgery((pkg) => ((any = showAll(pkg, to)), any > 0))) patchMerge({ view: to });
  else if (!any) notify("info", "There are no merge fields in the document yet. Add one with Insert Merge Field.");
}

// ---- kinds of document --------------------------------------------------------------------------
export function setKind(kind: MergeKind | null) {
  patchMerge({ kind });
  remember();
}
const clearFirst = async (what: string) => {
  if (!ed().getParagraphs().some((p) => p.text.trim())) return true;
  return (await ask({ title: "Start Mail Merge", text: `Setting up ${what} replaces what is in this document.`, detail: "Undo brings it back.", buttons: [{ id: "go", label: "Replace the document", primary: true }, { id: "", label: "Cancel" }] })) === "go";
};
export async function makeLabels(l: Label) {
  if (!(await clearFirst("labels"))) return;
  noteLabel("Labels", 4000);
  if (await surgery((pkg) => labelSheet(pkg, l))) (setKind("labels"), patchMerge({ view: null }));
}
export async function makeEnvelope(size: [number, number], from: string) {
  if (!(await clearFirst("an envelope"))) return;
  noteLabel("Envelope", 4000);
  if (await surgery((pkg) => envelope(pkg, size, from))) (setKind("envelopes"), patchMerge({ view: null }));
}
export async function copyLabels() {
  let done = false;
  await surgery((pkg) => (m.view !== null && showAll(pkg, null), (done = updateLabels(pkg)), done && m.view !== null && showAll(pkg, m.view), done));
  if (!done) notify("info", "This works on a sheet of labels. Set one up with Start Mail Merge › Labels.");
}

// ---- finishing ----------------------------------------------------------------------------------
/** The document with its fields showing their names, whatever is being previewed: what is saved and merged. */
export function plain(b: Uint8Array): Uint8Array {
  if (m.view === null) return b;
  const pkg = new Pkg(unzipSync(b));
  showAll(pkg, null);
  return pkg.zip();
}
const source = async () => (m.view === null ? readPkg() : new Pkg(unzipSync(plain((await readPkg()).zip()))));
async function build(use: number[], quiet = false) {
  const pkg = await source();
  const r = merge(pkg.files, dataOf(), use, m.kind ?? "letters");
  if (!quiet && r.missing.length) {
    const a = await ask({ title: "Mail Merge", text: `The list has no column called ${r.missing.map((q) => `“${q}”`).join(", ")}.`, detail: "Those fields will be left empty in every copy.", buttons: [{ id: "go", label: "Go on anyway" }, { id: "", label: "Cancel", primary: true }] });
    if (a !== "go") return null;
  }
  return r;
}
const ready = async () => {
  if (!need()) return false;
  if (!storyParts(await readPkg()).length) return (notify("info", "There are no merge fields in the document yet. Add one with Insert Merge Field."), false);
  return true;
};
/** Every copy in one new document, to look over, or to go straight to the printer. */
export async function toDocument(use: number[], then: "" | "print" = "") {
  try {
    if (!(await ready())) return;
    set({ loading: `Merging ${use.length.toLocaleString("en-US")} records…` });
    await new Promise((r) => setTimeout(r, 30));
    const r = await build(use);
    if (!r) return;
    if (!r.records) return void notify("info", "The rules leave out every record, so there is nothing to merge.");
    await files.openMade(r.pkg.zip(), `${{ letters: "Letters", email: "Messages", envelopes: "Envelopes", labels: "Labels", directory: "Directory" }[m.kind ?? "letters"]}1`, then || undefined);
  } catch (e) {
    fail(e);
  } finally {
    set({ loading: null });
  }
}
export interface MailPlan {
  to: string;
  subject: string;
  as: "body" | "file";
  how: "draft" | "send";
  use: number[];
}
export const addressOk = (s: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(s.trim());
/** The messages, one a record. Records with no usable address are left out and counted. */
export async function messages(plan: MailPlan) {
  const pkg = await source();
  const col = m.fields.indexOf(plan.to);
  const out = [];
  const bad: number[] = [];
  for (const i of plan.use) {
    const to = (m.rows[i][col] ?? "").trim();
    if (!to.split(/[;,]/).filter((q) => q.trim()).length || !to.split(/[;,]/).filter((q) => q.trim()).every(addressOk)) {
      bad.push(i);
      continue;
    }
    const one = merge(pkg.files, dataOf(), [i], "email");
    if (!one.records) continue;
    const subject = plan.subject.replace(/«([^»]*)»|<<([^>]*)>>/g, (_m, a, b) => {
      const box = new DOMParser().parseFromString(`<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${fieldXml(mergeCode(a ?? b), "")}</w:p>`, "application/xml").documentElement;
      fill(box, context(dataOf(), [i]));
      return box.textContent ?? "";
    });
    if (plan.as === "file") out.push({ to, subject, html: "", images: [], file: { name: `${app().file.name.replace(/\.[^.]+$/, "")}.docx`, bytes: one.pkg.zip() } });
    else out.push({ to, subject, ...toHtml(one.pkg) });
  }
  return { out, bad };
}
export async function toMail(plan: MailPlan) {
  try {
    if (!(await ready())) return;
    set({ loading: "Preparing the messages…" });
    await new Promise((r) => setTimeout(r, 30));
    const { out, bad } = await messages(plan);
    set({ loading: null });
    if (!out.length) return void notify("warn", `None of the chosen recipients has an e-mail address in “${plan.to}”.`);
    const n = `${out.length.toLocaleString("en-US")} ${out.length === 1 ? "message" : "messages"}`;
    const a = await ask({
      title: "Merge to E-mail",
      text: plan.how === "send" ? `Send ${n} now, from Outlook?` : `Put ${n} in Outlook's Drafts folder?`,
      detail: `The first goes to ${out[0].to}, with the subject “${out[0].subject || "(none)"}”.${bad.length ? ` ${bad.length} without a usable address ${bad.length === 1 ? "is" : "are"} left out.` : ""}${plan.how === "send" ? " Sent messages can't be called back." : ""}`,
      buttons: [{ id: "go", label: plan.how === "send" ? `Send ${n}` : "Make the drafts", primary: true }, { id: "", label: "Cancel" }],
    });
    if (a !== "go") return;
    set({ loading: plan.how === "send" ? "Sending through Outlook…" : "Making the drafts in Outlook…" });
    const r = await call("mailMerge", out, plan.how);
    if (r.failed.length) notify("error", `${r.done} of ${out.length} ${plan.how === "send" ? "were sent" : "drafts were made"}. Outlook refused: ${r.failed.slice(0, 5).join("; ")}${r.failed.length > 5 ? ` and ${r.failed.length - 5} more` : ""}.`);
    else notify("info", plan.how === "send" ? `Sent ${n}. Copies are in Outlook's Sent Items.` : `${n} ${out.length === 1 ? "is" : "are"} in Outlook's Drafts folder.`, { ms: 12000 });
  } catch (e) {
    fail(e);
  } finally {
    set({ loading: null });
  }
}
/** Records whose fields can't be filled, without making anything. */
export async function checkErrors() {
  try {
    if (!(await ready())) return;
    const pkg = await source();
    const c = context(dataOf(), using());
    for (const p of storyParts(pkg)) fill(pkg.part(p).documentElement, c);
    if (c.missing.size) return void notify("warn", `The list has no column called ${[...c.missing].map((q) => `“${q}”`).join(", ")}. Change the field, or choose another list.`);
    notify("info", "Every merge field has a column in the list.");
  } catch (e) {
    fail(e);
  }
}
