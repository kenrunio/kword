// Saving a Markdown file changes only what was edited: everything else goes back exactly as it was in
// the file, with its own line breaks, marks and spacing. What the page can't show (HTML, link lists) stays too.
//
// Three texts are compared piece by piece: the file (`source`), what this app would write for the document
// as it was opened (`base`), and what it would write now (`now`).
import { marked } from "marked";

interface Unit {
  raw: string;
  kind: string;
  /** The list or table a piece belongs to. */
  group: number;
  hidden: boolean;
}
const TAIL = /\s*$/;
const body = (u: Unit) => u.raw.replace(TAIL, "");
const MARK = /^(\s*)(\d+)([.)])(?=\s)/;
/** The number of a list item changes when one is added above it: that is no edit. */
const plain = (u: Unit) => (u.kind === "item" ? body(u).replace(MARK, "$1#$3") : body(u));

/** Cut a text into its paragraphs, headings, list items and table rows. The pieces add up to the text. */
export function units(md: string): Unit[] | null {
  const out: Unit[] = [];
  let group = 0;
  const put = (raw: string, kind: string, hidden = false) => out.push({ raw, kind, group, hidden });
  for (const t of marked.lexer(md) as any[]) {
    group++;
    if (t.type === "space") {
      if (out.length) out[out.length - 1].raw += t.raw;
      else put(t.raw, "space", true);
    } else if (t.type === "list") {
      let left: string = t.raw;
      const parts: string[] = [];
      for (const it of t.items) {
        const at = left.indexOf(it.raw.replace(TAIL, ""));
        if (at < 0) return null;
        if (parts.length) parts[parts.length - 1] += left.slice(0, at);
        else if (at) return null;
        const n = it.raw.replace(TAIL, "").length;
        parts.push(left.slice(at, at + n));
        left = left.slice(at + n);
      }
      if (parts.length) parts[parts.length - 1] += left;
      parts.forEach((p) => put(p, "item"));
    } else if (t.type === "table") for (const l of t.raw.match(/[^\n]*\n+|[^\n]+$/g) ?? []) put(l, "row");
    else put(t.raw, t.type, t.type === "def" || (t.type === "html" && !t.raw.replace(/<[^>]+>/g, "").trim()));
  }
  return out.map((u) => u.raw).join("") === md ? out : null;
}

/** Pairs of equal entries, in order: the longest such run (Myers would be faster; texts are cut at both ends first). */
export function pairs(a: string[], b: string[]): [number, number][] {
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const [n, m] = [a.length - s - e, b.length - s - e];
  const out: [number, number][] = Array.from({ length: s }, (_, i) => [i, i]);
  if (n && m) {
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[s + i] === b[s + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    for (let i = 0, j = 0; i < n && j < m; ) {
      if (a[s + i] === b[s + j]) out.push([s + i++, s + j++]);
      else if (L[i + 1][j] >= L[i][j + 1]) i++;
      else j++;
    }
  }
  for (let i = e; i > 0; i--) out.push([a.length - i, b.length - i]);
  return out;
}
const letters = (u: Unit) => `${u.kind}:${u.raw.replace(/&(amp|lt|gt|quot|#39);/g, "").replace(/^\s*(?:[-*+]|\d+[.)])\s/, "").replace(/[\s\\`*_~|<>#&"'=:-]/g, "")}`;

/** The line length the writer of a file keeps to, or 0. */
function lineLength(list: Unit[]): number {
  const text = list.filter((u) => u.kind === "paragraph" || u.kind === "item");
  const wrapped = text.filter((u) => /\S(?<! {2})\n\s*\S/.test(body(u)));
  const width = Math.max(0, ...wrapped.flatMap((u) => body(u).split("\n").slice(0, -1).map((l) => l.length)));
  const long = text.filter((u) => body(u).split("\n").some((l) => l.length > width));
  return wrapped.length && wrapped.length >= long.length && width >= 50 && width <= 200 ? width : 0;
}
export function wrap(s: string, width: number): string {
  return s
    .split("\n")
    .map((line) => {
      if (line.length <= width) return line;
      const pad = " ".repeat(line.match(/^\s*(?:(?:[-*+]|\d+[.)])\s+)?/)![0].length);
      const tail = line.match(/ *$/)![0];
      const lines: string[] = [];
      let now = "";
      for (const w of line.trimEnd().split(" ")) {
        // a line must not begin with something Markdown would take for a list, heading, quote or table
        if (now.trim() && now.length + 1 + w.length > width && !/^(?:[-+*=>#|~`]|\d+[.)])/.test(w)) (lines.push(now), (now = pad + w));
        else now += (now || lines.length ? " " : "") + w;
      }
      return [...lines, now].join("\n") + tail;
    })
    .join("\n");
}

export function weave(source: string, base: string, now: string): string {
  if (base === now) return source;
  const [all, B, N] = [units(source), units(base), units(now)];
  if (!all || !B || !N) return now;
  const width = lineLength(all);
  const T = all.map((u, i) => ({ ...u, i })).filter((u) => !u.hidden);
  // what stands in the file for each piece of `base`
  interface Chunk { t0: number; t1: number; b0: number; b1: number }
  const chunks: Chunk[] = [];
  let [ti, bi] = [0, 0];
  const add = (t1: number, b1: number) => {
    if (t1 === ti && b1 === bi) return;
    const last = chunks.at(-1);
    if (t1 === ti && last) last.b1 = b1;
    else chunks.push({ t0: ti, t1, b0: bi, b1 });
    [ti, bi] = [t1, b1];
  };
  for (const [t, b] of pairs(T.map(letters), B.map(letters))) (add(t, b), chunks.push({ t0: t, t1: t + 1, b0: b, b1: b + 1 }), ([ti, bi] = [t + 1, b + 1]));
  add(T.length, B.length);
  const toN = new Map(pairs(B.map(plain), N.map(plain)));
  const byN = new Map<number, Chunk>();
  for (const c of chunks) {
    if (c.b1 === c.b0) continue;
    const n0 = toN.get(c.b0);
    if (n0 !== undefined && Array.from({ length: c.b1 - c.b0 }, (_, k) => toN.get(c.b0 + k) === n0 + k).every(Boolean)) byN.set(n0, c);
  }

  let out = "";
  /** The last piece written: where it stood in the file and in `now`. */
  let prev: { i: number; n: number } | null = null;
  const write = (raw: string, i: number, n: number, end = i) => {
    if (prev && !(i >= 0 && prev.i === i - 1)) {
      const tight = n >= 0 && prev.n >= 0 && N[n].group === N[prev.n].group;
      const have = out.length - out.trimEnd().length && out.match(/\n*$/)![0].length;
      if (tight) out = out.replace(/\n+$/, "") + "\n";
      else if (have < 2) out = out.replace(/\n*$/, "") + "\n\n";
    }
    out += raw;
    prev = { i: end, n };
  };
  /** Pieces of the file that `base` has nothing for: hidden ones, never dropped. */
  const lone = new Set(all.map((_, i) => i));
  for (const c of chunks) if (c.b1 > c.b0) for (let t = c.t0; t < c.t1; t++) lone.delete(T[t].i);
  const flush = (upTo: number, from = 0) => {
    for (const i of [...lone]) if (i >= from && i < upTo) (write(all[i].raw, i, -1), lone.delete(i));
  };
  const run = (from: number) => {
    let to = from;
    while (lone.has(to)) to++;
    flush(to, from);
  };
  run(0);
  for (let n = 0; n < N.length; n++) {
    const c = byN.get(n);
    if (!c || c.t1 === c.t0) {
      const u = N[n];
      let raw = body(u);
      if (u.kind === "item" && !MARK.test(raw)) {
        // the file's own bullet, not this app's
        const near = [n - 1, n + 1].filter((k) => N[k]?.group === u.group).flatMap((k) => (byN.has(k) ? [T[byN.get(k)!.t0]?.raw ?? ""] : []));
        const own = [...near, ...all.filter((q) => q.kind === "item").map((q) => q.raw)].map((r) => /^[*+-](?=\s)/.exec(r)?.[0]).find(Boolean);
        if (own) raw = raw.replace(/^[*+-](?=\s)/, own);
      }
      write((width && (u.kind === "paragraph" || u.kind === "item") ? wrap(raw, width) : raw) + (u.raw.match(TAIL)![0] || "\n"), -1, n);
      continue;
    }
    const [first, last] = [T[c.t0].i, T[c.t1 - 1].i];
    flush(first);
    let raw = all.slice(first, last + 1).map((u) => u.raw).join("");
    for (let i = first; i <= last; i++) lone.delete(i);
    const [was, is] = [B[c.b0].raw.match(MARK)?.[2], N[n].raw.match(MARK)?.[2]];
    if (was && is && was !== is) raw = raw.replace(MARK, `$1${is}$3`);
    n += c.b1 - c.b0 - 1;
    write(raw, first, n, last);
    run(last + 1);
  }
  flush(Infinity);
  return prev && (prev as { i: number }).i === all.length - 1 ? out : out.replace(/\s*$/, "\n");
}
