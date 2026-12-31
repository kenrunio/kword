// Red wavy underlines, and the answers the right-click menu and the F7 dialog need.
import SpellWorker from "./worker?worker";
import { app, call, ed, notify, openDialog, set, setSetting } from "../app/state";
import { langOf, scriptOf, wordsOf, LANGS, type Lang, type Script } from "./langs";

export interface Miss {
  blockId: string;
  start: number;
  length: number;
  word: string;
}
const NAME = "spelling";
let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (d: any) => void>();
const ok = new Map<string, boolean>();
const ignored = new Set<string>();
let misses: Miss[] = [];
let timer = 0;
let loaded = "";

function ask(type: string, data: object): Promise<any> {
  if (!worker) {
    worker = new SpellWorker();
    worker.onmessage = (e) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  const id = ++seq;
  return new Promise((r) => {
    waiting.set(id, r);
    worker!.postMessage({ type, id, ...data });
  });
}

export function schedule(ms = 450) {
  clearTimeout(timer);
  timer = window.setTimeout(() => void check(), ms);
}
/** Brings the checker in line with the languages that are on. A check that starts meanwhile waits: with half the
    languages loaded it would call words right that are not. */
let loading: Promise<void> = Promise.resolve();
const languages = () => (loading = loading.then(load, load));
async function load() {
  const ids = app().settings.spellLangs.filter(langOf);
  if (ids.join() === loaded) return;
  loaded = ids.join();
  const files: Record<string, unknown> = {};
  const gone: string[] = [];
  for (const id of ids.filter((q) => langOf(q)!.get)) {
    try {
      files[id] = await call("dictRead", id);
    } catch {
      gone.push(id);
    }
  }
  void ask("own", { words: app().settings.dictionary });
  const { failed } = await ask("langs", { ids: ids.filter((q) => !gone.includes(q)), files });
  ok.clear();
  gone.push(...failed);
  if (gone.length) {
    setSetting({ spellLangs: ids.filter((q) => !gone.includes(q)) });
    notify("warn", `The ${gone.map((q) => langOf(q)!.name).join(" and ")} dictionary could not be read. Download it again.`, { actions: [{ label: "Spelling Languages", run: () => openDialog("languages") }] });
  }
}
/** Downloads a dictionary and turns it on. */
export async function addLanguage(id: string) {
  set({ fetching: [...app().fetching, id] });
  try {
    await call("dictGet", id);
    setSetting({ spellLangs: [...new Set([...app().settings.spellLangs, id])], spelling: true });
    schedule(0);
  } finally {
    set({ fetching: app().fetching.filter((q) => q !== id) });
  }
}
export function useLanguage(id: string, on: boolean) {
  const rest = app().settings.spellLangs.filter((q) => q !== id);
  setSetting({ spellLangs: on ? [...rest, id] : rest });
  schedule(0);
}
export async function removeLanguage(id: string) {
  useLanguage(id, false);
  await call("dictRemove", id);
}
export const langLabel = () => {
  const on = app().settings.spellLangs.map(langOf).filter((l): l is Lang => !!l);
  const short = (l: Lang) => ({ "en-US": "English (U.S.)", "en-GB": "English (U.K.)" })[l.id] ?? l.name;
  return !on.length ? "No language" : on.length < 3 ? on.map(short).join(", ") : `${short(on[0])} and ${on.length - 1} more`;
};
/** Text in an alphabet no dictionary covers is pointed out once, with the way to get one. */
const told = new Set<Script>();
function offer(words: string[]) {
  const on = new Set(app().settings.spellLangs.map((q) => langOf(q)?.script));
  const seen = new Map<Script, number>();
  for (const w of words) {
    const k = scriptOf(w);
    if (k && k !== "Latn" && !on.has(k)) seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  for (const [k, n] of seen) {
    if (n < 5 || told.has(k) || app().settings.spellAsked.includes(k)) continue;
    told.add(k);
    const l = LANGS.filter((q) => q.script === k);
    const never = { label: "Don't ask again", run: () => setSetting({ spellAsked: [...app().settings.spellAsked, k] }) };
    if (l.length === 1) notify("info", `This document has ${l[0].name} text, and its spelling is not checked.`, { actions: [{ label: `Get the ${l[0].name} dictionary (${mb(l[0])})`, run: () => void addLanguage(l[0].id).catch((e) => notify("error", String(e.message ?? e))) }, never] });
    else notify("info", "This document has text in another alphabet, and its spelling is not checked.", { actions: [{ label: "Choose a language", run: () => openDialog("languages") }, never] });
  }
}
export const mb = (l: Lang) => (l.get ? `${((l.get.aff[0] + l.get.dic[0]) / 1e6).toFixed(1)} MB` : "");
async function check() {
  if (!app().settings.spelling) {
    misses = [];
    ed().clearHighlights(NAME);
    return;
  }
  await languages();
  const caret = ed().getSelectionRange();
  const collect = () =>
    ed()
      .getParagraphs()
      .flatMap((p) => wordsOf(p.text).map((w) => ({ ...w, blockId: p.blockId, length: w.word.length, noProof: p.proofing.some((r) => r.noProof && w.start >= r.acceptedStart && w.start < r.acceptedStart + r.length) })))
      .filter((w) => !w.noProof);
  offer(collect().map((w) => w.word));
  const fresh = [...new Set(collect().map((w) => w.word))].filter((w) => !ok.has(w));
  if (fresh.length) {
    const { bad } = await ask("check", { words: fresh });
    const set = new Set(bad);
    for (const w of fresh) ok.set(w, !set.has(w));
  }
  misses = collect().filter((w) => ok.get(w.word) === false && !ignored.has(w.word));
  // the word being typed is left alone until the caret leaves it
  const at = caret?.head;
  const shown = misses.filter((m) => !(at && document.hasFocus() && m.blockId === at.blockId && at.offset === m.start + m.length));
  ed().setHighlights(NAME, shown.map((m) => ({ blockId: m.blockId, start: m.start, length: m.length, expectedText: m.word })), { kind: "spelling", color: "transparent" });
  window.dispatchEvent(new Event("aiw-spelling"));
}
export const missCount = () => misses.length;
export const missAt = (x: number, y: number): Miss | null => {
  const h = ed().getHighlightsAt(x, y).find((q) => q.name === NAME);
  return h ? { blockId: h.range.blockId, start: h.start, length: h.length, word: h.range.expectedText ?? "" } : null;
};
export const suggest = async (word: string): Promise<string[]> => (await ask("suggest", { word })).list;
/** The next mistake at or after the caret, going round once. */
export async function nextMiss(from?: { blockId: string; offset: number }): Promise<Miss | null> {
  clearTimeout(timer);
  await check();
  if (!misses.length) return null;
  const order = ed().getParagraphs().map((p) => p.blockId);
  const pos = from ?? ed().getSelectionRange()?.anchor;
  const pi = pos ? order.indexOf(pos.blockId) : 0;
  return misses.find((m) => order.indexOf(m.blockId) > pi || (order.indexOf(m.blockId) === pi && m.start >= (pos?.offset ?? 0))) ?? misses[0];
}
export function ignoreAll(word: string) {
  ignored.add(word);
  schedule(0);
}
export function addWord(word: string) {
  const words = [...new Set([...app().settings.dictionary, word])];
  setSetting({ dictionary: words });
  void ask("own", { words });
  ok.clear();
  schedule(0);
}
export function recheck() {
  ok.clear();
  ignored.clear();
  void ask("own", { words: app().settings.dictionary });
  schedule(0);
}
export const allMisses = (word: string) => misses.filter((m) => m.word === word);
