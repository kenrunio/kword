// The undo list. The editor keeps its own steps; this keeps names for them, and binds the many steps of
// one AI answer into one, so a single Ctrl+Z takes the whole answer back however it was built.
//
// A state of the document is known by the identity of its parts: the editor hands back the very same
// objects when a step is undone or redone.
import { ed, x } from "./state";

type Sig = Map<string, unknown>;
export interface Step {
  id: string;
  label: string;
  before: Sig;
  after: Sig;
  /** At most this many of the editor's own steps lie between the two. */
  size: number;
  group?: boolean;
}
let steps: Step[] = [];
/** steps[0 … at) are in the document; the rest can be redone. */
let at = 0;
let last: Sig | null = null;
/** Inside a group: changes are counted, not listed. */
let open: { before: Sig; label: string; id: string } | null = null;
let moving = false;
let hint: { label: string; until: number } | null = null;
const KEEP = 100;

const sig = (): Sig => {
  const p = (ed().surface as any)?.session?.currentPackage?.();
  const s: Sig = new Map();
  for (const m of [p?.parts, p?.partBytes]) if (m instanceof Map) for (const [k, v] of m) s.set(m === p.parts ? k : `b:${k}`, v);
  return s;
};
const same = (a: Sig, b: Sig) => {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
};

/** The same document, though the editor may have left something behind: it keeps a list's definition, and the
 *  parts that name it, when the list itself is undone. */
const LEFT = /numbering\.xml$|\.rels$|\[Content_Types\]\.xml$/;
const alike = (a: Sig, b: Sig) => {
  for (const [k, v] of a) if (!LEFT.test(k) && b.has(k) && b.get(k) !== v) return false;
  return true;
};

/** A document was just opened: nothing to undo. */
export function resetUndo() {
  steps = [];
  at = 0;
  open = null;
  last = sig();
}
const NAMES: Record<string, string> = {
  applyFormatting: "Formatting", toggleMark: "Formatting", clearFormatting: "Clear Formatting", setParagraphStyle: "Style", setAlignment: "Alignment", toggleList: "List", setIndent: "Indent", setLineSpacing: "Line Spacing", setParagraphSpacing: "Paragraph Spacing",
  insertChart: "Insert Chart", setChartFormat: "Chart Format", insertHyperlink: "Hyperlink", insertBreak: "Insert Break", insertToc: "Table of Contents", insertNote: "Insert Note", insertTable: "Insert Table", paste: "Paste", replaceDocument: "Document Change", replaceMatch: "AutoCorrect", applyPasteFormatting: "Format Painter",
};
/** The next change to arrive came from this command. */
export function noteCommand(type: string) {
  if (/^(setSelection|undo|redo|copyFormatting|selectAll)$/.test(type)) return;
  noteLabel(type === "insertText" ? "Typing" : (NAMES[type] ?? type.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())));
}
export const noteLabel = (label: string, ms = 400) => void (hint = { label, until: performance.now() + ms });

/** The document changed. */
export function noteChange() {
  if (moving || open || !ed().surface) return;
  const now = sig();
  if (!last) return void (last = now);
  if (same(now, last)) return;
  const label = hint && hint.until > performance.now() ? hint.label : "Typing";
  hint = null;
  const top = steps[at - 1];
  if (top && !top.group && top.label === label && label === "Typing") {
    top.after = now;
    top.size++;
    steps.length = at;
  } else push({ id: crypto.randomUUID(), label, before: last, after: now, size: 1 });
  last = now;
}
function push(s: Step) {
  steps.length = at;
  steps.push(s);
  if (steps.length > KEEP) steps.shift();
  at = steps.length;
}
/** Everything until `endGroup` is one step. */
export function beginGroup(id: string, label: string) {
  noteChange();
  open = { before: sig(), label, id };
}
export function endGroup(size: number) {
  if (!open) return;
  const o = open;
  open = null;
  const now = sig();
  if (!same(o.before, now)) push({ ...o, after: now, size: Math.max(1, size), group: true });
  last = now;
}

type Moved = (id: string, undone: boolean) => void;
let moved: Moved = () => {};
export const onGroupMoved = (f: Moved) => void (moved = f);

/** Go one step of the editor's at a time until the document is as it was. If that state never comes, go back and
 *  take a single step: other work must not be swept away with it. */
function walk(type: "undo" | "redo", to: Sig, max: number) {
  let n = 0;
  while (n < max && x({ type }, { quiet: true })) {
    n++;
    if (alike(sig(), to)) return true;
  }
  for (; n > 1; n--) x({ type: type === "undo" ? "redo" : "undo" }, { quiet: true });
  return false;
}
function move(fn: () => void) {
  moving = true;
  try {
    fn();
  } finally {
    moving = false;
    last = sig();
  }
}
export function undo() {
  noteChange();
  move(() => {
    const top = steps[at - 1];
    if (top?.group && alike(sig(), top.after)) {
      if (!walk("undo", top.before, top.size)) return;
      at--;
      moved(top.id, true);
      return;
    }
    if (!x({ type: "undo" }, { quiet: true })) return;
    if (top && alike(sig(), top.before)) at--;
  });
}
export function redo() {
  noteChange();
  move(() => {
    const top = steps[at - 1];
    const next = steps[at];
    const partly = top && !alike(sig(), top.after);
    if (!partly && next?.group) {
      if (!walk("redo", next.after, next.size)) return;
      at++;
      moved(next.id, false);
      return;
    }
    if (!x({ type: "redo" }, { quiet: true })) return;
    if (!partly && next) at++;
  });
}
/** What can be undone, the latest first. */
export const undoList = () => steps.slice(0, at).reverse();
/** Undo the latest `n` steps of the list. */
export function undoMany(n: number) {
  for (let i = 0; i < n && at; i++) {
    const goal = at - 1;
    const most = steps[goal].size + 1;
    for (let k = 0; k < most && at > goal; k++) undo();
    if (at > goal) return;
  }
}
/** Whether the latest step is this group, untouched since. */
export const isLatest = (id: string) => at > 0 && steps[at - 1].id === id && !!last && alike(steps[at - 1].after, last);
