// What the ribbon, the menus and the shortcuts share.
import { app, call, ed, fail, focusDoc, notify, openDialog, set, setSetting, x } from "./state";
import { fitPicture, insertPicture, runOnSelection } from "../ai/engine";
import * as f from "../doc/features";
import { surgery, surgeryHere, type Pkg, type Sel } from "../doc/surgery";

export const mark = (m: string) => () => x({ type: "toggleMark", mark: m });
export const align = (a: "left" | "center" | "right" | "justify") => () => x({ type: "setAlignment", align: a });
/** Marks for the selection, or for the next typed letters. */
export const format = (marks: Record<string, unknown>) => x({ type: "applyFormatting", marks } as any);
export const fontColor = (hex: string | null) => format({ color: hex ? { kind: "hex", value: hex.replace("#", "").toUpperCase() } : { kind: "auto" } });
export const setFont = (f: string) => format({ fontFamily: f });
export const setSize = (v: string) => {
  const n = Math.round(parseFloat(v.replace(",", ".")) * 2) / 2;
  if (!(n >= 1 && n <= 1638)) return void notify("warn", "The font size must be a number between 1 and 1638.");
  format({ fontSizePt: n });
};
export const style = (id: string) => x({ type: "setParagraphStyle", styleId: id } as any);
export const list = (kind: "bullet" | "ordered") => () => {
  const scope = ed().getSelectionRange()?.scope.kind;
  // the engine's own command where the file can't be edited directly: headers, notes, tracked changes
  if (scope !== "body" || ed().getEditingMode() !== "editing") return void x({ type: "toggleList", kind });
  deep(f.toggleList(kind));
};
export const indent = (d: 1 | -1) => () => {
  if (!x({ type: "adjustIndent", direction: d > 0 ? "increase" : "decrease" } as any, { quiet: true })) {
    const now = ed().snapshot().formatting?.indent?.left ?? 0;
    x({ type: "setIndent", left: Math.max(0, now + d * 720) });
  }
};
/** Run a change to the file itself, saying so if it could not be made. */
export const deep = (p: Promise<unknown>) => void p.catch(fail).finally(focusDoc);

// ---- clipboard ----------------------------------------------------------------------------------
export const copy = () => x({ type: "copy" });
export const cut = () => x({ type: "cut" });
export async function paste(plain = false) {
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      const img = it.types.find((t) => t.startsWith("image/"));
      if (!plain && img && !it.types.includes("text/html")) {
        const b = await it.getType(img);
        await insertPicture(await fitPicture(new Uint8Array(await b.arrayBuffer()), img, ""));
        return;
      }
      const text = it.types.includes("text/plain") ? await (await it.getType("text/plain")).text() : "";
      const html = !plain && it.types.includes("text/html") ? await (await it.getType("text/html")).text() : undefined;
      if (!text && !html) continue;
      if (plain) x({ type: "pasteWithoutFormatting", text });
      else x({ type: "paste", text, html });
      return;
    }
    notify("info", "There is nothing on the clipboard to paste.");
  } catch (e) {
    fail(e);
  } finally {
    focusDoc();
  }
}

// ---- pictures and links ---------------------------------------------------------------------------
export async function picture() {
  try {
    const f = await call("pickImage");
    if (f) await insertPicture(await fitPicture(new Uint8Array(f.bytes), f.mime, f.name.replace(/\.[^.]+$/, "")));
  } catch (e) {
    fail(e);
  }
  focusDoc();
}
export async function swapPicture() {
  try {
    const f = await call("pickImage");
    if (!f) return;
    const p = await fitPicture(new Uint8Array(f.bytes), f.mime, "");
    const r = await ed().executeImageCommand({ type: "replaceImage", data: p.bytes, mime: p.mime as any });
    if (!r.ok) notify("warn", "This picture can't be changed.");
  } catch (e) {
    fail(e);
  }
}
export function selectedText(): string {
  const r = ed().getSelectionRange();
  if (!r) return "";
  const ps = ed().getParagraphs();
  let [i, j] = [ps.findIndex((p) => p.blockId === r.anchor.blockId), ps.findIndex((p) => p.blockId === r.head.blockId)];
  let [s, e] = [r.anchor.offset, r.head.offset];
  if (i < 0 || j < 0) return "";
  if (i > j || (i === j && s > e)) [i, j, s, e] = [j, i, e, s];
  return ps.slice(i, j + 1).map((p, k, all) => p.text.slice(k ? 0 : s, k === all.length - 1 ? e : undefined)).join("\n");
}
export function selectWord() {
  const r = ed().getSelectionRange();
  if (!r || !ed().snapshot().selectionCollapsed) return;
  const t = ed().getParagraphs().find((p) => p.blockId === r.head.blockId)?.text ?? "";
  let [a, b] = [r.head.offset, r.head.offset];
  while (a > 0 && /[\p{L}\p{N}'’-]/u.test(t[a - 1])) a--;
  while (b < t.length && /[\p{L}\p{N}'’-]/u.test(t[b])) b++;
  if (b > a) x({ type: "setSelection", range: { anchor: { blockId: r.head.blockId, offset: a }, head: { blockId: r.head.blockId, offset: b } } } as any, { quiet: true });
}

// ---- views ------------------------------------------------------------------------------------------
export const zoom = (z: number) => ed().setZoom(Math.max(0.1, Math.min(5, z)));
export function zoomTo(what: "page" | "width") {
  const s = ed().getPageSetup();
  const v = document.querySelector<HTMLElement>(".desk .docx-viewport, .desk .docx-editor__viewport, .desk-view");
  if (!s || !v) return;
  const w = (v.clientWidth - 48) / (s.pageWidthTwips / 15);
  const h = (v.clientHeight - 40) / (s.pageHeightTwips / 15);
  zoom(Math.floor((what === "width" ? w : Math.min(w, h)) * 100) / 100);
}
export const pane = (p: "ai" | "styles" | "review" | "chart") => () => {
  const on = app().pane === p;
  if (p === "ai") setSetting({ aiPane: !on });
  set({ pane: on ? null : p });
};
export const toggleTrack = () => {
  const now = ed().getEditingMode();
  const r = ed().setEditingMode(now === "suggesting" ? "editing" : "suggesting");
  if (!r.ok) notify("warn", "Track Changes can't be turned on here.");
  set({ tick: app().tick + 1 });
};
export const newComment = () => {
  if (ed().snapshot().selectionCollapsed) selectWord();
  if (ed().snapshot().selectionCollapsed) return void notify("info", "Select the text to comment on first.");
  openDialog("comment");
};
export const inSurgery = (fn: (pkg: Pkg, sel: Sel | null) => unknown) => deep(surgery(fn));
export const hereSurgery = (fn: (pkg: Pkg, sel: Sel) => unknown) => deep(surgeryHere(fn));

// ---- AI quick actions -------------------------------------------------------------------------------
export const AI_ACTIONS: { id: string; label: string; icon: string; tip: string; ask: string }[] = [
  { id: "improve", label: "Improve writing", icon: "improve", tip: "Make the selected text clearer and better written.", ask: "Improve the writing of the selected text: clearer, tighter, more natural. Keep the meaning, the facts, the language and the formatting." },
  { id: "proof", label: "Proofread", icon: "spell", tip: "Correct spelling, grammar and punctuation, and nothing else.", ask: "Correct the spelling, grammar and punctuation of the selected text. Change nothing else. List what you corrected in the note." },
  { id: "shorter", label: "Shorten", icon: "shorter", tip: "Say the same in about half the words.", ask: "Rewrite the selected text in about half the words. Keep every fact and figure that matters." },
  { id: "longer", label: "Expand", icon: "longer", tip: "Add detail to the selected text.", ask: "Expand the selected text with useful detail, in the same voice. Do not invent facts." },
  { id: "summary", label: "Summarise", icon: "summary", tip: "Replace the selected text with a summary of it.", ask: "Replace the selected text with a short summary of it." },
];
export const TONES = ["Professional", "Friendly", "Direct", "Formal", "Persuasive", "Simple"];
export const LANGS = ["English", "Hebrew", "Spanish", "French", "German", "Italian", "Portuguese", "Russian", "Arabic", "Chinese (Simplified)", "Japanese"];
export const toneOf = (t: string) => () => runOnSelection(`Rewrite the selected text in a ${t.toLowerCase()} tone. Keep the meaning and the facts.`, `Tone: ${t.toLowerCase()}`);
export const translateTo = (l: string) => () => runOnSelection(`Translate the selected text into ${l}. Keep the formatting, names and figures.`, `Translate into ${l}`);
export function typeBraces() {
  // the caret lands between the braces, ready for the instruction
  if (!x({ type: "insertText", text: "{}" } as any)) return;
  const r = ed().getSelectionRange();
  if (!r) return;
  const p = { blockId: r.head.blockId, offset: r.head.offset - 1 };
  x({ type: "setSelection", range: { anchor: p, head: p } } as any, { quiet: true });
  focusDoc();
}
