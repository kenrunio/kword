// The live { } instructions: watch for a closing brace, ask the AI, put the answer in place.
import { useSyncExternalStore } from "react";
import { app, call, bodyParagraphs, ed, notify, set, setSetting, x } from "../app/state";
import { beginGroup, endGroup, isLatest, onGroupMoved, undo } from "../app/undo";
import { allInstructions, instructionEndingAt, openBefore, places, relocate, within, type Block, type Span } from "./find";
import { replay } from "../app/typing";
import { ready as readyChart } from "../engine/picchart";
import { SCHEMA, SYSTEM, asInline, buildPrompt, normalise, toPieces, type AiAnswer, type AiEdit, type Chart, type DocBlock, type Picture, type Piece, CELL } from "./protocol";

export interface Job {
  id: string;
  /** "text": the instruction in braces. "selection": a change to selected text. */
  kind: "braces" | "selection";
  instruction: string;
  label: string;
  blockId: string;
  selected?: { text: string; ids: string[]; start: number; end: number };
  state: "waiting" | "running" | "done" | "failed" | "stopped";
  activity: string;
  started: number;
  ended?: number;
  note: string;
  detail?: string;
  sources: { title: string; url: string }[];
  provider: "claude" | "codex";
  /** The answer changed the document, so it can be undone. */
  changed?: boolean;
  undone?: boolean;
}
const PARALLEL = 5;
let jobs: Job[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const patch = (id: string, p: Partial<Job>) => {
  jobs = jobs.map((j) => (j.id === id ? { ...j, ...p } : j));
  if (p.state && p.state !== "running" && p.state !== "waiting") sentIds.delete(id);
  emit();
};
export const useJobs = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => jobs);
export const getJobs = () => jobs;
export const active = () => jobs.filter((j) => j.state === "waiting" || j.state === "running");
export const aiName = (p = app().settings.provider) => (p === "claude" ? "Claude" : "ChatGPT");

const blocks = (): Block[] => bodyParagraphs().map((p) => ({ id: p.blockId, text: p.text }));
const FMT = { quiet: true } as const;

// ---- starting --------------------------------------------------------------------------------
/** The user typed }. Start the instruction it closes, if it closes one. */
export function onClosingBrace(blockId: string, offset: number) {
  if (!app().settings.live) return;
  const b = blocks();
  const at = b.findIndex((p) => p.id === blockId);
  const s = at < 0 ? null : instructionEndingAt(b, at, offset);
  if (s) start(s, b);
}
function start(s: Span, b: Block[]) {
  const mine = active().filter((j) => j.kind === "braces");
  // the same words in two places are two jobs; the same place is one
  if (mine.filter((j) => j.instruction === s.text).length >= places(b, s.text)) return;
  // an instruction inside this one is part of its words now
  for (const j of mine) {
    const at = relocate(b, j.instruction, j.blockId);
    if (at && within(at, s)) stop(j.id, "It became part of a longer instruction.");
  }
  add({ kind: "braces", instruction: s.text, label: s.text, blockId: b[s.from].id });
}
export function runAll(): number {
  const b = blocks();
  const all = allInstructions(b);
  for (const s of all) start(s, b);
  return all.length;
}
export const pendingCount = () => allInstructions(blocks()).length;
/** Ask for a change to the selected text (or to nothing in particular, at the caret). */
export function runOnSelection(instruction: string, label: string) {
  const r = ed().getSelectionRange();
  if (!r || r.scope.kind !== "body") return void notify("info", "Click in the main text of the document first.");
  const b = blocks();
  let [i, j] = [b.findIndex((p) => p.id === r.anchor.blockId), b.findIndex((p) => p.id === r.head.blockId)];
  let [s, e] = [r.anchor.offset, r.head.offset];
  if (i > j || (i === j && s > e)) [i, j, s, e] = [j, i, e, s];
  if (i === j && s === e) return void notify("info", "Select the text to change first.");
  const text = b.slice(i, j + 1).map((p, k, all) => p.text.slice(k ? 0 : s, k === all.length - 1 ? e : undefined)).join("\n");
  add({ kind: "selection", instruction, label, blockId: b[i].id, selected: { text, ids: b.slice(i, j + 1).map((p) => p.id), start: s, end: e } });
}
function add(j: Pick<Job, "kind" | "instruction" | "label" | "blockId" | "selected">) {
  const { settings } = app();
  if (!settings.aiNoticeSeen) {
    setSetting({ aiNoticeSeen: true });
    notify("info", `The document's text is sent to ${aiName()} through your own account each time you give an instruction.`, { ms: 12000 });
  }
  const job: Job = { id: crypto.randomUUID(), ...j, state: "waiting", activity: "Waiting…", started: Date.now(), note: "", sources: [], provider: settings.provider };
  jobs = [job, ...jobs].slice(0, 60);
  if (settings.aiPane && app().pane === null) set({ pane: "ai" });
  emit();
  pump();
  mark();
}
export function retry(id: string) {
  const j = jobs.find((q) => q.id === id);
  if (!j) return;
  if (j.kind === "braces" && !relocate(blocks(), j.instruction, j.blockId)) return void notify("info", "That instruction is no longer in the document. Type it again to run it.");
  patch(id, { state: "waiting", activity: "Waiting…", started: Date.now(), ended: undefined, note: "", detail: undefined, provider: app().settings.provider });
  pump();
  mark();
}
export function stop(id: string, note = "Stopped. The instruction is still in the document.") {
  const j = jobs.find((q) => q.id === id);
  if (j?.state === "running") void call("aiCancel", id);
  if (j && (j.state === "running" || j.state === "waiting")) patch(id, { state: "stopped", ended: Date.now(), note, activity: "" });
  pump();
  mark();
}
export const stopAll = () => active().forEach((j) => stop(j.id));
export const clearFinished = () => {
  jobs = active();
  emit();
};

function pump() {
  const running = jobs.filter((j) => j.state === "running").length;
  const next = [...jobs].reverse().filter((j) => j.state === "waiting").slice(0, PARALLEL - running);
  for (const j of next) void launch(j);
}

/** Paragraphs as the AI sees them: numbered, with style and place in a table. */
function docBlocks(): DocBlock[] {
  const styles = Object.fromEntries(ed().getDocumentStyles().map((s) => [s.styleId, s.name]));
  return ed()
    .getParagraphs({ fields: "result" })
    .map((p, i) => ({ n: i + 1, style: styles[structure[i]?.style ?? ""] ?? "Normal", text: p.text.replace(/\n/g, " ⏎ "), where: structure[i]?.where }));
}
/** Style and table cell of each paragraph. The editor's paragraph list has neither, so they come from the file. */
let structure: { style: string; where?: string }[] = [];
async function refreshStructure() {
  const { readPkg, paragraphs, kid, kids, attr, closest } = await import("../doc/surgery");
  const pkg = await readPkg();
  const tables = new Map<Element, number>();
  structure = paragraphs(pkg).map((p) => {
    const style = attr(kid(p, "pPr") && kid(kid(p, "pPr")!, "pStyle"), "val") ?? "Normal";
    const list = kid(p, "pPr") && kid(kid(p, "pPr")!, "numPr");
    const tbl = closest(p, "tbl");
    if (!tbl) return { style, where: list ? "list item" : undefined };
    if (!tables.has(tbl)) tables.set(tbl, tables.size + 1);
    const tc = closest(p, "tc")!;
    const tr = closest(p, "tr")!;
    return { style, where: `table ${tables.get(tbl)}, row ${kids(tbl, "tr").indexOf(tr) + 1}, column ${kids(tr, "tc").indexOf(tc) + 1}` };
  });
}

async function launch(j: Job) {
  patch(j.id, { state: "running", activity: `Asking ${aiName(j.provider)}…` });
  try {
    await refreshStructure();
    const now = jobs.find((q) => q.id === j.id);
    if (now?.state !== "running") return;
    const b = blocks();
    const s = app().settings;
    let at = b.findIndex((p) => p.id === j.blockId);
    let before = "";
    if (j.kind === "braces") {
      const span = relocate(b, j.instruction, j.blockId);
      if (!span) return patch(j.id, { state: "stopped", ended: Date.now(), activity: "", note: "The instruction was changed or removed, so nothing was done." });
      at = span.from;
      before = `…${b[span.from].text.slice(Math.max(0, span.start - 600), span.start)}«HERE»${b[span.to].text.slice(span.end, span.end + 600)}…`;
    }
    const file = app().file;
    sentIds.set(j.id, b.map((p) => p.id));
    const prompt = buildPrompt({
      blocks: docBlocks(),
      at: Math.max(0, at),
      instruction: j.instruction,
      file: file.name,
      today: new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      before,
      selection: j.selected?.text,
      folder: s.readFolder && s.provider === "claude" && file.path ? file.path.replace(/[\\/][^\\/]*$/, "") : null,
    });
    await call("aiRun", { id: j.id, provider: j.provider, model: j.provider === "claude" ? s.claudeModel : s.codexModel, effort: s.effort, system: SYSTEM, prompt, schema: SCHEMA, web: s.web });
  } catch (e) {
    patch(j.id, { state: "failed", ended: Date.now(), activity: "", note: String((e as Error).message) });
    pump();
  }
}

export function listen() {
  return window.aiw.on("ai", (e: any) => {
    const j = jobs.find((q) => q.id === e.id);
    if (!j || j.state !== "running") return;
    if (e.type === "activity") return patch(j.id, { activity: e.text });
    if (e.type === "error") {
      patch(j.id, { state: "failed", ended: Date.now(), activity: "", note: e.message, detail: e.detail });
      notify("error", e.message, { actions: [{ label: "Try again", run: () => retry(j.id) }] });
      pump();
      mark();
      return;
    }
    void finish(j, normalise(e.result));
  });
}

// ---- putting the answer in ---------------------------------------------------------------------
let applying: Promise<unknown> = Promise.resolve();
const finish = (j: Job, a: AiAnswer) => (applying = applying.then(() => apply(j, a)).catch((e) => fail(j, e)));
function fail(j: Job, e: unknown) {
  console.error(e);
  const back = j.kind === "braces" && !!relocate(blocks(), j.instruction, j.blockId);
  patch(j.id, { state: "failed", undone: false, ended: Date.now(), activity: "", note: `The answer could not be put into the document.${back ? " Your instruction is still there." : ""}`, detail: String((e as Error)?.message ?? e) });
  pump();
  mark();
}
/** Wait until the user is not in the middle of composing a character (Hebrew and accents do not; Asian keyboards do). */
let composing = false;
addEventListener("compositionstart", () => (composing = true), true);
addEventListener("compositionend", () => (composing = false), true);
const quiet = async () => {
  while (composing) await new Promise((r) => setTimeout(r, 120));
};

/** A picture goes in while the program waits, and a key in that moment would spoil it: such keys are kept and typed after. */
let held: KeyboardEvent[] | null = null;
let lastKey = 0;
addEventListener(
  "keydown",
  (e) => {
    lastKey = performance.now();
    if (!held || !(e.target as Element | null)?.closest?.(".desk-view") || (e.target as Element).closest(".docx-dialog, .popup")) return;
    held.push(e);
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);
/** Wait for a short pause in the typing, but not for ever. */
const pause = async () => {
  const until = performance.now() + 4000;
  while (performance.now() - lastKey < 350 && performance.now() < until) await new Promise((r) => setTimeout(r, 50));
};

interface Ready {
  piece: Piece;
  image?: { bytes: Uint8Array; mime: string; w: number; h: number; alt: string };
}
async function prepare(md: string, j: Job, problems: string[]): Promise<Ready[]> {
  const out: Ready[] = [];
  for (const piece of toPieces(md)) {
    if (piece.kind !== "image") out.push({ piece });
    else {
      try {
        out.push({ piece, image: await loadPicture(piece.image, j.instruction) });
      } catch (e) {
        problems.push(`The picture could not be added. ${(e as Error).message}`);
      }
    }
  }
  return out;
}

async function apply(j: Job, a: AiAnswer) {
  try {
    await place(j, a);
  } finally {
    const keys = held;
    held = null;
    if (keys?.length) await replay(keys);
  }
}
async function place(j: Job, a: AiAnswer) {
  const problems: string[] = [];
  const small = asInline(a.content);
  const ready = small ? [] : await prepare(a.content, j, problems);
  const edits = await Promise.all(a.edits.map(async (e) => ({ e, ready: (e.action === "replace_block" || e.action === "insert_after") && e.text ? await prepare(e.text, j, problems) : [] })));
  // The numbers the AI used are those of the document it was sent; ids survive typing, positions do not.
  if ([...ready, ...edits.flatMap((e) => e.ready)].some((r) => r.image)) {
    await pause();
    await quiet();
    held = [];
  } else await quiet();
  if (jobs.find((q) => q.id === j.id)?.state !== "running") return;
  // a key may be on its way into the text: without this the caret would be put back in front of it
  (ed().surface as any)?.flushPendingInput?.();
  const b = blocks();
  const ids = sentIds.get(j.id) ?? b.map((p) => p.id);
  let span: Span | null;
  if (j.kind === "braces") span = relocate(b, j.instruction, j.blockId);
  else {
    const s = j.selected!;
    const from = b.findIndex((p) => p.id === s.ids[0]);
    const to = b.findIndex((p) => p.id === s.ids.at(-1));
    const now = from >= 0 && to >= from ? b.slice(from, to + 1).map((p, k, all) => p.text.slice(k ? 0 : s.start, k === all.length - 1 ? s.end : undefined)).join("\n") : null;
    span = now === s.text ? { from, start: s.start, to, end: s.end, text: s.text } : null;
  }
  if (!span) {
    patch(j.id, { state: "stopped", ended: Date.now(), activity: "", note: `The ${j.kind === "braces" ? "instruction" : "selected text"} was changed while ${aiName(j.provider)} was working, so the answer was not put in.`, detail: a.content || undefined, sources: a.sources });
    pump();
    return mark();
  }

  const keep = ed().getSelectionRange();
  const caretInside = keep && b.slice(span.from, span.to + 1).some((p) => p.id === keep.head.blockId) && !(keep.head.blockId === b[span.to].id && keep.head.offset > span.end) && !(keep.head.blockId === b[span.from].id && keep.head.offset < span.start);
  const caretAtEnd = keep && keep.head.blockId === b[span.to].id && keep.head.offset === span.end;
  const mode = ed().getEditingMode();
  const track = app().settings.trackAi && mode === "editing";
  if (track) {
    ed().setAuthor("Kword");
    ed().setEditingMode("suggesting");
  }
  beginGroup(j.id, `${aiName(j.provider)}: ${j.label.replace(/\s+/g, " ").slice(0, 48)}`);
  const w = new Writer();
  const old = new Set(b.map((p) => p.id));
  let landed: { blockId: string; offset: number } | null = null;
  let done = false;
  try {
    // Edits elsewhere first, last block first, so the instruction's own place is still known.
    for (const { e, ready: r } of [...edits].sort((p, q) => q.e.block - p.e.block)) {
      const id = ids[e.block - 1];
      if (id && busy(id, e, j)) problems.push("One paragraph was left as it was, because another instruction in it was not finished.");
      else if (!id || !(await w.edit(id, e, r))) problems.push(e.action === "replace_text" || e.action === "format" ? `“${(e.find ?? "").slice(0, 40)}” was not found, so it was not changed.` : "One change could not be made.");
    }
    const again = j.kind === "braces" ? relocate(blocks(), j.instruction, j.blockId) : span;
    if (again) landed = small ? w.inline(again, small) : await w.blocks(again, ready);
    done = true;
  } finally {
    w.end();
    endGroup(w.steps * 2 + 20);
    if (track) {
      ed().setEditingMode(mode);
      ed().setAuthor(app().settings.userName || undefined);
    }
    // half an answer is no answer: the text goes back to what it was
    if (!done && isLatest(j.id)) {
      undo();
      if (keep) ed().exec({ type: "setSelection", range: { anchor: keep.anchor, head: keep.head, scope: keep.scope } } as any);
    }
  }
  // Put the caret back where the writer was (or after the answer, if it was on the instruction).
  const now = blocks();
  /** Where a place in the old text is now. Never past the end of a line: the editor takes no keys there. */
  const moved = (q: { blockId: string; offset: number }) => {
    const was = b.find((p) => p.id === q.blockId)?.text ?? "";
    let p = now.find((r) => r.id === q.blockId);
    // of paragraphs taken out together the last one stays, with the words that stood before
    if (!p && q.blockId === b[span!.from].id) p = now.find((r) => r.id === b[span!.to].id);
    let offset = q.offset;
    if (landed && q.blockId === b[span!.to].id && q.offset >= span!.end) {
      // text after the instruction moved with the answer, maybe to a line of its own
      const tail = was.slice(span!.end).trim();
      const home = now.findIndex((r) => r.id === landed!.blockId);
      p = now.slice(Math.max(0, home)).find((r) => r.text.trimEnd().endsWith(tail)) ?? p;
      if (p) offset = p.text.length - (was.length - q.offset);
    }
    return p ? point(p.id, Math.min(p.text.length, Math.max(0, offset))) : null;
  };
  const [ka, kh] = keep && keep.scope.kind === "body" ? [moved(keep.anchor), moved(keep.head)] : [null, null];
  if (keep && keep.scope.kind !== "body") ed().exec({ type: "setSelection", range: { anchor: keep.anchor, head: keep.head, scope: keep.scope } } as any);
  else if (ka && kh && !caretInside && !caretAtEnd) ed().exec({ type: "setSelection", range: { anchor: ka, head: kh } } as any);
  else if (landed && now.some((q) => q.id === landed!.blockId)) ed().exec({ type: "setSelection", range: { anchor: landed, head: landed } } as any);
  glow(now.filter((p) => !old.has(p.id)).map((p) => p.id), w.touched);
  const note = [a.note.trim(), ...problems].filter(Boolean).join(" ");
  // what changed away from the instruction is listed, so nothing changes unseen
  const changed = b.flatMap((p, i) => {
    if (i >= span!.from && i <= span!.to) return [];
    const q = now.find((r) => r.id === p.id);
    return !q ? [`Deleted: ${p.text}`] : q.text !== p.text ? [`Was: ${p.text}\nNow: ${q.text}`] : [];
  });
  patch(j.id, { state: "done", ended: Date.now(), activity: "", note, detail: changed.length ? changed.join("\n\n") : undefined, sources: a.sources, changed: w.steps > 0, undone: false });
  if (problems.length) notify("warn", problems.join(" "));
  pump();
  mark();
}
/** Whether a change would touch the words of another instruction: one being answered, or one being typed. */
function busy(id: string, e: AiEdit, own: Job): boolean {
  if (e.action === "format" || e.action === "set_style" || e.action === "insert_after") return false;
  const b = blocks();
  const i = b.findIndex((p) => p.id === id);
  if (i < 0) return false;
  const taken: [number, number][] = active().filter((j) => j.kind === "braces" && j.id !== own.id).flatMap((j) => {
    const s = relocate(b, j.instruction, j.blockId);
    return s && s.from <= i && s.to >= i ? [[s.from === i ? s.start : 0, s.to === i ? s.end : Infinity] as [number, number]] : [];
  });
  const head = ed().getSelectionRange()?.head;
  const from = head?.blockId === id ? openBefore(b[i].text, head.offset) : null;
  if (from !== null) taken.push([from, head!.offset]);
  if (e.action !== "replace_text" || !e.find) return taken.length > 0;
  const at = b[i].text.indexOf(e.find);
  return taken.some(([p, q]) => at < q && at + e.find!.length > p);
}
/** Paragraph ids as they were when the document was sent, for the numbers in the answer. */
const sentIds = new Map<string, string[]>();

const point = (blockId: string, offset: number) => ({ blockId, offset });
export class Writer {
  private group: any = ed().beginHistoryGroup();
  private used = false;
  steps = 0;
  touched: { blockId: string; start: number; length: number }[] = [];
  private g(cmd: any): boolean {
    const r = x(cmd, { quiet: true, group: this.group });
    if (r) this.used = true;
    return r;
  }
  /** Close the current undo group (charts and pictures are undo steps of their own). */
  private cut() {
    if (this.used) this.steps++;
    this.used = false;
    this.group = ed().beginHistoryGroup();
  }
  end() {
    if (this.used) this.steps++;
    this.used = false;
  }
  private select(a: { blockId: string; offset: number }, h = a) {
    return x({ type: "setSelection", range: { anchor: a, head: h } } as any, FMT);
  }
  /** Take the span's text out; what is left is one paragraph with the caret where the span was. */
  private clear(s: Span): { blockId: string; offset: number } {
    const b = blocks();
    if (s.from === s.to) {
      if (s.end > s.start) this.g({ type: "replaceMatch", match: { blockId: b[s.from].id, start: s.start, length: s.end - s.start }, text: "" });
    } else {
      this.select(point(b[s.from].id, s.start), point(b[s.to].id, s.end));
      this.g({ type: "replaceText", text: "" });
      const left = blocks();
      const i = left.findIndex((p) => p.id === b[s.from].id);
      // of whole paragraphs taken out the editor keeps the last
      if (i < 0) return point(b[s.to].id, s.start);
      // begun inside a paragraph, it leaves the two ends apart: join them
      if (left[i + 1]?.id === b[s.to].id && ed().getEditingMode() !== "suggesting") {
        this.select(point(left[i].id, left[i].text.length), point(left[i + 1].id, 0));
        this.g({ type: "replaceText", text: "" });
      }
    }
    return point(b[s.from].id, s.start);
  }
  /** Words inside a sentence: they take the formatting of the text around them. */
  inline(s: Span, a: { html: string; text: string }) {
    const b = blocks();
    let text = a.text;
    const before = b[s.from].text.slice(0, s.start);
    const after = b[s.to].text.slice(s.end);
    // one space, not two; no doubled full stop
    if (/\s$/.test(before) || !before) text = text.trimStart();
    if (!text && /\s$/.test(before) && /^\s/.test(after)) s = { ...s, end: s.end + 1 };
    if (/^[.,;:!?]/.test(after) && text.endsWith(after[0])) text = text.slice(0, -1);
    let id = b[s.from].id;
    // with changes tracked, the instruction stays in the line, struck out, and the answer follows it
    const start = s.from === s.to && ed().getEditingMode() === "suggesting" ? s.end : s.start;
    if (s.from === s.to) this.g({ type: "replaceMatch", match: { blockId: id, start: s.start, length: s.end - s.start }, text });
    else {
      id = this.clear(s).blockId;
      if (text && !this.g({ type: "replaceMatch", match: { blockId: id, start: s.start, length: 0 }, text })) throw new Error("The words were not taken by the editor.");
    }
    // bold, italic and links inside the answer
    if (/<(b|i|s|u|a|sup|sub)\b/.test(a.html)) this.marks(id, start, a.html, text);
    if (text) this.touched.push({ blockId: id, start, length: text.length });
    return point(id, start + text.length);
  }
  private marks(id: string, at: number, html: string, text: string) {
    const d = new DOMParser().parseFromString(`<p>${html}</p>`, "text/html");
    const full = d.body.textContent ?? "";
    let pos = full.startsWith(text) ? 0 : -(full.length - full.trimStart().length);
    const walk = (n: Node, tags: Element[]) => {
      if (n.nodeType === 3) {
        const len = n.textContent!.length;
        const from = Math.max(0, pos);
        const to = Math.min(text.length, pos + len);
        pos += len;
        if (!tags.length || to <= from) return;
        this.select(point(id, at + from), point(id, at + to));
        const has = (t: string) => tags.some((e) => e.localName === t);
        const m: any = {};
        if (has("b")) m.bold = true;
        if (has("i")) m.italic = true;
        if (has("u")) m.underline = true;
        if (has("s")) m.strike = true;
        if (has("sup")) m.superscript = true;
        if (has("sub")) m.subscript = true;
        if (Object.keys(m).length) this.g({ type: "applyFormatting", marks: m });
        const link = tags.find((e) => e.localName === "a")?.getAttribute("href");
        if (link) {
          // links are undo steps of their own
          this.cut();
          if (x({ type: "insertHyperlink", href: link } as any, FMT)) this.steps++;
        }
      } else n.childNodes.forEach((c) => walk(c, n.nodeType === 1 && (n as Element).localName !== "p" && (n as Element).localName !== "body" ? [...tags, n as Element] : tags));
    };
    walk(d.body, []);
  }
  /** Whole paragraphs, lists, tables, charts and pictures. */
  async blocks(s: Span, ready: Ready[]) {
    const first = blocks();
    const before = first[s.from].text.slice(0, s.start).trim();
    const after = first[s.to].text.slice(s.end).trim();
    // the answer gets lines of its own, so the spaces beside it go
    if (ready.length && ed().getEditingMode() !== "suggesting") {
      const [head, tail] = [first[s.from].text.slice(0, s.start), first[s.to].text.slice(s.end)];
      s = { ...s, start: before ? head.trimEnd().length : s.start, end: after ? s.end + tail.length - tail.trimStart().length : s.end };
    }
    let at = this.clear(s);
    if (!ready.length) return at;
    if (before) {
      // the answer starts on a line of its own below the text before it
      this.select(at);
      this.g({ type: "splitParagraph" });
      at = this.caret() ?? at;
    }
    if (after) {
      this.select(at);
      this.g({ type: "splitParagraph" });
      this.select(at);
    }
    return this.pieces(at, ready);
  }
  private caret() {
    const r = ed().getSelectionRange();
    return r ? point(r.head.blockId, r.head.offset) : null;
  }
  /** Put pieces into the empty paragraph `at`, adding paragraphs as needed. Returns the end of the last. */
  async pieces(at: { blockId: string; offset: number }, ready: Ready[]) {
    let here = at;
    for (const [i, r] of ready.entries()) {
      if (i) {
        const len = blocks().find((p) => p.id === here.blockId)!.text.length;
        this.select(point(here.blockId, len));
        this.g({ type: "splitParagraph" });
        here = this.caret() ?? here;
        this.g({ type: "setParagraphStyle", styleId: "Normal" });
      }
      here = await this.piece(here, r);
    }
    return here;
  }
  private async piece(at: { blockId: string; offset: number }, r: Ready): Promise<{ blockId: string; offset: number }> {
    this.select(at);
    const p = r.piece;
    const old = blocks().map((q) => q.id);
    if (p.kind === "html") {
      this.g({ type: "paste", text: p.html.replace(/<[^>]+>/g, " "), html: p.html });
      const now = blocks();
      const i0 = old.indexOf(at.blockId);
      const added = now.length - old.length;
      // the pasted paragraphs are those from the one we stood in, up to what followed it
      const mine = now.slice(i0, i0 + added + 1);
      const real = mine.length > p.styles.length ? mine.filter((q) => q.text || mine.length === p.styles.length).slice(0, p.styles.length) : mine;
      const known = new Set(ed().getDocumentStyles().map((s) => s.styleId));
      p.styles.forEach((st, k) => {
        const q = real[k];
        if (!st || !q) return;
        const len = q.text.length;
        this.select(point(q.id, 0), point(q.id, len));
        if (st === CELL) return void this.g({ type: "setParagraphSpacing", beforePt: 0, afterPt: 0 });
        if (known.has(st)) this.g({ type: "setParagraphStyle", styleId: st });
        else if (st.startsWith("Heading")) this.g({ type: "applyFormatting", marks: { bold: true, fontSizePt: Math.max(11, 18 - 2 * Number(st.slice(7))) } });
      });
      const last = mine.at(-1)!;
      // a table needs a paragraph after it for the next piece to stand in: the engine leaves one
      return point(last.id, last.text.length);
    }
    this.cut();
    if (p.kind === "toc") {
      if (x({ type: "insertToc" } as any, FMT)) this.steps++;
    } else if (p.kind === "break") {
      if (x({ type: "insertBreak", kind: "page" } as any, FMT)) this.steps++;
    } else if (p.kind === "chart") this.steps += insertChart(p.chart);
    else if (r.image) this.steps += await insertPicture(r.image);
    const now = blocks();
    const spot = now[old.indexOf(at.blockId)] ?? now.at(-1)!;
    this.group = ed().beginHistoryGroup();
    return point(spot.id, spot.text.length);
  }
  async edit(id: string, e: AiEdit, ready: Ready[]): Promise<boolean> {
    const b = blocks();
    const i = b.findIndex((p) => p.id === id);
    if (i < 0) return false;
    const text = b[i].text;
    if (e.action === "replace_text") {
      const f = e.find ?? text;
      const at = text.indexOf(f);
      if (at < 0 || e.text === null) return false;
      const plain = asInline(e.text);
      const t = plain ? plain.text : e.text;
      const lead = f.match(/^\s*/)![0];
      const trail = f.match(/\s*$/)![0];
      const out = f.trim() ? lead + t.trim() + trail : t;
      if (!this.g({ type: "replaceMatch", match: { blockId: id, start: at, length: f.length }, text: out })) return false;
      this.touched.push({ blockId: id, start: at, length: out.length });
      return true;
    }
    if (e.action === "format" || e.action === "set_style") {
      const f = e.find;
      const at = f ? text.indexOf(f) : 0;
      if (at < 0) return false;
      if (!e.format) {
        // some answers put the style's name in "text"
        const said = (e.text ?? "").toLowerCase();
        const st = ed().getDocumentStyles().filter((q) => q.type === "paragraph" && said.startsWith(q.name.toLowerCase())).sort((p, q) => q.name.length - p.name.length)[0];
        if (e.action !== "set_style" || !st) return false;
        this.select(point(id, 0), point(id, text.length));
        return this.g({ type: "setParagraphStyle", styleId: st.styleId });
      }
      this.select(point(id, at), point(id, at + (f ?? text).length));
      const m = e.format;
      const marks: any = {};
      for (const k of ["bold", "italic", "underline"] as const) if (m[k] !== null) marks[k] = m[k];
      if (m.color) marks.color = m.color === "auto" ? { kind: "auto" } : { kind: "hex", value: m.color.replace("#", "") };
      if (m.highlight) marks.highlight = m.highlight;
      if (m.font) marks.fontFamily = m.font;
      if (m.size) marks.fontSizePt = m.size;
      let ok = true;
      if (m.style) {
        const st = ed().getDocumentStyles().find((s) => [s.styleId.toLowerCase(), s.name.toLowerCase()].includes(m.style!.toLowerCase()));
        ok = !!st && this.g({ type: "setParagraphStyle", styleId: st.styleId });
      }
      if (Object.keys(marks).length) ok = this.g({ type: "applyFormatting", marks }) && ok;
      if (m.align) ok = this.g({ type: "setAlignment", align: m.align }) && ok;
      return ok;
    }
    if (e.action === "delete_block") {
      if (b.length === 1) return this.g({ type: "replaceMatch", match: { blockId: id, start: 0, length: text.length }, text: "" });
      const next = b[i + 1];
      this.select(next ? point(id, 0) : point(b[i - 1].id, b[i - 1].text.length), next ? point(next.id, 0) : point(id, text.length));
      return this.g({ type: "replaceText", text: "" });
    }
    if (e.text === null) return false;
    const plain = asInline(e.text);
    if (e.action === "replace_block") {
      if (plain) return (this.inline({ from: i, start: 0, to: i, end: text.length, text: "" }, plain), true);
      if (text) this.g({ type: "replaceMatch", match: { blockId: id, start: 0, length: text.length }, text: "" });
      await this.pieces(point(id, 0), ready);
      return true;
    }
    this.select(point(id, text.length));
    if (!this.g({ type: "splitParagraph" })) return false;
    this.g({ type: "setParagraphStyle", styleId: "Normal" });
    await this.pieces(this.caret()!, ready);
    return true;
  }
}

/** A real Word chart at the caret. Returns the undo steps taken. */
export function insertChart(c: Chart): number {
  if (!x({ type: "insertChart", chartType: c.type, data: { categories: c.categories, series: c.series } } as any)) return 0;
  const format: any = { title: c.title, legend: c.series.length < 2 && !/pie|doughnut/.test(c.type) ? "none" : c.legend, dataLabels: c.dataLabels };
  return x({ type: "setChartFormat", format } as any, FMT) ? 2 : 1;
}
export async function insertPicture(i: { bytes: Uint8Array; mime: string; w: number; h: number; alt: string }): Promise<number> {
  const r = await ed().executeImageCommand({ type: "insertImage", data: i.bytes, mime: i.mime as any, widthPoints: i.w, heightPoints: i.h, description: i.alt });
  if (!r.ok) throw new Error((r as any).reason ?? "The picture could not be added.");
  return 1;
}
const textWidthPt = () => {
  const p = ed().getPageSetup();
  return p ? (p.pageWidthTwips - p.marginsTwips.left - p.marginsTwips.right) / 20 : 450;
};
/** Bytes the document can hold (PNG or JPEG) and a size that fits the page. */
export async function fitPicture(bytes: Uint8Array, mime: string, alt: string, widthCm = 0, max = textWidthPt()) {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("The file is not a picture that can be shown.");
    });
    const [nw, nh] = [img.naturalWidth || 800, img.naturalHeight || 600];
    const w = Math.min(max, widthCm ? widthCm * 28.35 : nw * 0.75);
    if (mime === "image/png" || mime === "image/jpeg" || mime === "image/gif") return { bytes, mime, w, h: (w * nh) / nw, alt };
    const k = mime === "image/svg+xml" ? Math.max(1, 1800 / nw) : 1;
    const c = document.createElement("canvas");
    c.width = Math.round(nw * k);
    c.height = Math.round(nh * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const png = await new Promise<Blob>((r, no) => c.toBlob((q) => (q ? r(q) : no(new Error("The picture could not be converted."))), "image/png"));
    return { bytes: new Uint8Array(await png.arrayBuffer()), mime: "image/png", w, h: (w * nh) / nw, alt };
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function loadPicture(p: Picture, instruction: string) {
  if (p.spec) return readyChart({ ...p.spec, colors: app().settings.chartColors });
  if (p.svg) {
    const d = new DOMParser().parseFromString(p.svg, "image/svg+xml");
    if (d.querySelector("parsererror")) throw new Error("The drawing was not valid.");
    d.querySelectorAll("script,foreignObject").forEach((e) => e.remove());
    const svg = d.documentElement;
    const vb = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
    if (vb.length === 4) (svg.setAttribute("width", String(vb[2])), svg.setAttribute("height", String(vb[3])));
    return fitPicture(new TextEncoder().encode(new XMLSerializer().serializeToString(d)), "image/svg+xml", p.alt, p.widthCm);
  }
  if (p.path) {
    // Only a file the writer named: a web page must not be able to have a local file read in.
    if (!instruction.toLowerCase().includes(p.path.toLowerCase().split(/[\\/]/).pop()!)) throw new Error("The AI named a file you did not mention.");
    const f = await call("readImage", p.path);
    return fitPicture(new Uint8Array(f.bytes), f.mime, p.alt, p.widthCm);
  }
  const f = await call("fetchImage", p.url);
  return fitPicture(new Uint8Array(f.bytes), f.mime, p.alt, p.widthCm);
}

// ---- undo, marks on the page -------------------------------------------------------------------
export const canUndoJob = (j: Job) => !!j.changed && !j.undone && isLatest(j.id);
export const undoJob = (id: string) => void (isLatest(id) && undo());
onGroupMoved((id, undone) => patch(id, { undone }));
/** Colour the instructions the AI is working on. */
export function mark() {
  const b = blocks();
  const taken: Span[] = [];
  const ranges = active()
    .filter((j) => j.kind === "braces")
    .flatMap((j) => {
      const s = relocate(b, j.instruction, j.blockId, (q) => taken.some((t) => t.from === q.from && t.start === q.start));
      if (!s) return [];
      taken.push(s);
      return b.slice(s.from, s.to + 1).map((p, k, all) => ({ blockId: p.id, start: k ? 0 : s.start, length: (k === all.length - 1 ? s.end : p.text.length) - (k ? 0 : s.start) }));
    });
  if (ranges.length) ed().setHighlights("ai-working", ranges, { color: "rgba(255, 196, 77, 0.45)" });
  else ed().clearHighlights("ai-working");
}
let glowTimer = 0;
/** What the AI just wrote, tinted for a few seconds. */
function glow(ids: string[], touched: { blockId: string; start: number; length: number }[]) {
  const b = blocks();
  const ranges = [...ids.flatMap((id) => b.filter((p) => p.id === id && p.text).map((p) => ({ blockId: id, start: 0, length: p.text.length }))), ...touched];
  if (!ranges.length) return;
  ed().setHighlights("ai-new", ranges, { color: "rgba(146, 208, 80, 0.35)" });
  clearTimeout(glowTimer);
  glowTimer = window.setTimeout(() => ed().clearHighlights("ai-new"), 6000);
}
