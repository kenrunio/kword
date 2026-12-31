// The spelling checker, off the main thread: Hunspell itself, one instance for each language that is on.
import { createHunspellFromStrings, type Hunspell } from "hunspell-wasm";
import enAff from "../../node_modules/dictionary-en/index.aff?raw";
import enDic from "../../node_modules/dictionary-en/index.dic?raw";
import gbAff from "../../node_modules/dictionary-en-gb/index.aff?raw";
import gbDic from "../../node_modules/dictionary-en-gb/index.dic?raw";
import { langOf, plain, scriptOf } from "./langs";

const OURS: Record<string, [string, string]> = { "en-US": [enAff, enDic], "en-GB": [gbAff, gbDic] };
const on = new Map<string, Hunspell>();
let own = new Set<string>();
const forWord = (w: string) => [...on].filter(([id]) => langOf(id)?.script === scriptOf(w)).map(([id, h]) => ({ h, en: id.startsWith("en") }));
function right(word: string): boolean {
  const s = plain(word);
  const own1 = (w: string) => own.has(w.toLowerCase());
  if (own1(s) || own1(s.replace(/'s?$/i, ""))) return true;
  const all = forWord(s);
  // no dictionary for this alphabet: nothing to say about the word
  if (!all.length) return true;
  return all.some(({ h, en }) => h.testSpelling(s) || (en && h.testSpelling(s.replace(/'s?$/i, "")))) || (s.includes("-") && s.split("-").every((p) => !p || right(p)));
}
async function answer(m: any) {
  if (m.type === "langs") {
    for (const [id, h] of on) if (!m.ids.includes(id)) (h.dispose(), on.delete(id));
    const failed: string[] = [];
    for (const id of m.ids as string[]) {
      if (on.has(id)) continue;
      const files = OURS[id] ?? m.files[id];
      try {
        on.set(id, await createHunspellFromStrings(files[0], files[1]));
      } catch {
        failed.push(id);
      }
    }
    return { failed };
  }
  if (m.type === "own") return void (own = new Set(m.words.map((w: string) => plain(w).toLowerCase())));
  if (m.type === "check") return { bad: m.words.filter((w: string) => !right(w)) };
  const s = plain(m.word);
  const curly = /[\u2018\u2019]/.test(m.word);
  const lists = forWord(s).map(({ h }) => h.getSpellingSuggestions(s));
  // the best of each language first
  const mixed = Array.from({ length: 6 }, (_, i) => lists.map((l) => l[i])).flat().filter(Boolean);
  return { list: [...new Set(mixed)].slice(0, 6).map((w) => (curly ? w.replace(/'/g, "\u2019") : w)) };
}
// one at a time, in the order asked: a language must be loaded before words are looked up in it
let last: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent) => {
  last = last.then(async () => self.postMessage({ id: e.data.id, ...(await answer(e.data)) })).catch((err) => self.postMessage({ id: e.data.id, error: String(err), bad: [], list: [], failed: [] }));
};
