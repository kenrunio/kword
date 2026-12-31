// Watches the keys: a closing brace starts the AI; a space or full stop may correct the word before it.
import { app, bodyParagraphs, ed, x } from "./state";
import { onClosingBrace } from "../ai/engine";
import { fixTyped, typedLink, typedList } from "../engine/autocorrect";
import { schedule } from "../spell/spell";

let keys = "";
let last = 0;
/** From the document's keydown. */
export function noteKey(e: KeyboardEvent) {
  const alt = e.getModifierState("AltGraph");
  if (e.key.length === 1 && !e.isComposing && !e.metaKey && (alt || (!e.ctrlKey && !e.altKey))) keys += e.key;
  else if (e.key === "Enter" && !e.ctrlKey) keys += "\n";
  else if (!/^(Shift|AltGraph|CapsLock)$/.test(e.key)) keys = "";
  last = performance.now();
}
/** Keys held back while a picture was put in: type them now. */
export async function replay(held: KeyboardEvent[]) {
  for (const e of held) {
    const plain = e.key.length === 1 && !e.metaKey && (e.getModifierState("AltGraph") || (!e.ctrlKey && !e.altKey));
    const cmd = plain ? { type: "insertText", text: e.key } : e.key === "Enter" && !e.ctrlKey ? { type: "splitParagraph" } : null;
    if (e.key === "Backspace") (ed().surface as any)?.deleteBackward?.();
    if (!cmd) continue;
    noteKey(e);
    x(cmd as any, { quiet: true });
    afterChange();
    await Promise.resolve();
  }
}
/** From the editor's change event. Keys typed quickly may arrive several to one change, or after it. */
export function afterChange() {
  schedule();
  if (keys) queueMicrotask(settle);
}
/** Where the caret stood just after a key, given the keys typed since. */
function placeOf(rest: string): { index: number; offset: number; all: readonly { blockId: string; text: string }[] } | null {
  const r = ed().getSelectionRange();
  if (!r || r.scope.kind !== "body" || r.anchor.offset !== r.head.offset || r.anchor.blockId !== r.head.blockId) return null;
  const all = bodyParagraphs();
  const lines = rest.split("\n");
  const index = all.findIndex((p) => p.blockId === r.head.blockId) - (lines.length - 1);
  if (index < 0) return null;
  const offset = (lines.length > 1 ? all[index].text.length : r.head.offset) - lines[0].length;
  return offset < 0 ? null : { index, offset, all };
}
function settle() {
  if (!keys) return;
  const here = placeOf("");
  if (!here) return void (keys = "");
  // how many of the keys are in the text already
  const text = here.all[here.index].text.slice(0, here.offset);
  let n = keys.length;
  while (n > 0) {
    const tail = keys.slice(0, n).split("\n");
    if (tail.length > 1 ? text === tail.at(-1) : text.endsWith(tail[0])) break;
    n--;
  }
  if (!n) return void (performance.now() - last > 150 && (keys = ""));
  const done = keys.slice(0, n);
  keys = keys.slice(n);
  for (let i = 0; i < done.length; i++) {
    const at = placeOf(done.slice(i + 1));
    if (!at) continue;
    if (done[i] === "}") onClosingBrace(at.all[at.index].blockId, at.offset);
    else correct(done[i], at);
  }
}
function correct(key: string, place: NonNullable<ReturnType<typeof placeOf>>) {
  const s = app().settings;
  if (!s.autocorrect && !s.smartQuotes) return;
  const { all } = place;
  let at = place.index;
  let text: string;
  if (key === "\n") {
    // the paragraph just finished is the one above
    if (place.offset !== 0 || --at < 0) return;
    text = all[at].text + "\n";
  } else {
    text = all[at].text.slice(0, place.offset);
    if (!text.endsWith(key)) return;
  }
  const id = all[at].blockId;
  const caret = ed().getSelectionRange()!.head;
  if (s.autocorrect) {
    const list = typedList(text, key);
    if (list && !ed().snapshot().table) {
      const g = { group: ed().beginHistoryGroup(), quiet: true };
      x({ type: "replaceMatch", match: { blockId: id, start: 0, length: text.length } as any, text: "" }, g);
      if ((ed().snapshot().formatting?.styleId ?? "Normal") === "Normal" && ed().getDocumentStyles().some((q) => q.styleId === "ListParagraph")) x({ type: "setParagraphStyle", styleId: "ListParagraph" }, g);
      x({ type: "toggleList", kind: list }, { quiet: true });
      return;
    }
    const link = typedLink(text, key);
    if (link) {
      const sel = (a: number, b: number) => x({ type: "setSelection", range: { anchor: { blockId: id, offset: a }, head: { blockId: id, offset: b } } } as any, { quiet: true });
      sel(link.start, link.start + link.length);
      x({ type: "insertHyperlink", href: link.href } as any, { quiet: true });
      x({ type: "setSelection", range: { anchor: caret, head: caret } } as any, { quiet: true });
      return;
    }
  }
  const fix = fixTyped(text, key, { fixes: s.autocorrect, quotes: s.smartQuotes });
  if (!fix) return;
  const old = text.slice(fix.start, fix.start + fix.length);
  if (old === fix.text) return;
  if (!x({ type: "replaceMatch", match: { blockId: id, start: fix.start, length: fix.length } as any, text: fix.text }, { quiet: true })) return;
  const d = fix.text.length - fix.length;
  const p = caret.blockId === id ? { blockId: id, offset: caret.offset + d } : caret;
  x({ type: "setSelection", range: { anchor: p, head: p } } as any, { quiet: true });
}
