// Works out what is on a PDF's page. A PDF only says "these letters here, this line there": which lines
// make a paragraph, where the tables are and what is a chart has to be read from the positions.
// Points throughout, from the page's top left corner.

export interface Item {
  s: string;
  x0: number;
  x1: number;
  /** the line the letters stand on */
  y: number;
  size: number;
  font: string;
  b: boolean;
  i: boolean;
  color: string;
  link?: string;
  under?: boolean;
  v?: "superscript" | "subscript";
  /** the colour behind it, when it stands on a band or box */
  bg?: string;
}
export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface Mark extends Box { color: string }
export interface Page {
  w: number;
  h: number;
  items: Item[];
  /** Thin level and upright lines, filled boxes, and everything else that is drawn. */
  level: Mark[];
  upright: Mark[];
  fills: Mark[];
  shapes: Box[];
  images: Box[];
  /** The colour of the whole page, when it is not white. */
  back?: string;
}
export interface Seg extends Box { items: Item[] }
export interface Line extends Box { y: number; size: number; segs: Seg[] }
export type Align = "left" | "center" | "right" | "both";
export interface Para extends Box { kind: "p"; lines: Line[]; align: Align; left: number; right: number; first: number; leading: number; marker?: { text: string; x: number } }
export interface Cell { paras: Item[][]; align: Align; fill?: string; span: number }
export interface Table extends Box { kind: "t"; cols: number[]; rows: { cells: Cell[]; h: number }[]; rule?: { color: string; w: number }; top: boolean; bottom: boolean; inner: boolean; upright: boolean; header: boolean }
export interface Figure extends Box { kind: "f"; edge?: boolean }
export interface Rule extends Box { kind: "r"; color: string }
/** Things that stand beside each other. */
export interface Side extends Box { kind: "s"; cols: { x0: number; x1: number; blocks: Block[] }[] }
export type Block = Para | Table | Figure | Rule | Side;
export const flat = (l: Block[]): Block[] => l.flatMap((b) => (b.kind === "s" ? b.cols.flatMap((c) => flat(c.blocks)) : [b]));

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
export const median = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
const box = (l: Box[]): Box => ({ x0: Math.min(...l.map((q) => q.x0)), y0: Math.min(...l.map((q) => q.y0)), x1: Math.max(...l.map((q) => q.x1)), y1: Math.max(...l.map((q) => q.y1)) });
const near = (a: Box, b: Box, g: number) => a.x0 - g < b.x1 && b.x0 - g < a.x1 && a.y0 - g < b.y1 && b.y0 - g < a.y1;
const inside = (x: number, y: number, b: Box, g = 0) => x > b.x0 - g && x < b.x1 + g && y > b.y0 - g && y < b.y1 + g;
const mid = (i: Item) => [(i.x0 + i.x1) / 2, i.y - i.size * 0.3] as const;
export const textOf = (l: Item[]) => {
  let out = "";
  l.forEach((it, k) => {
    const p = l[k - 1];
    const gap = p ? Math.max(it.x0 - p.x1, p.x0 - it.x1) : 0;
    out += (p && gap > 0.14 * it.size && !/\s$/.test(out) && !/^\s/.test(it.s) ? " " : "") + it.s;
  });
  return out;
};
const letters = (s: string, re: RegExp) => (s.match(re) ?? []).length;
/** Whether a line is written from the right. */
export const fromRight = (l: Item[]) => {
  const all = l.map((i) => i.s).join("");
  const heb = letters(all, /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/g);
  return heb > 0 && heb >= letters(all, /[A-Za-z]/g);
};
/** Numbers and signs in a line from the right: a PDF gives them as they look, from the left. "72 ,71" was typed "71, 72". */
export function turn(s: string): string {
  if (/\p{L}/u.test(s)) return s;
  return (s.match(/\d+(?:[.,:/\u2013-]\d+)*%?|[^\d]/g) ?? []).reverse().join("");
}
/** Items in reading order: a line of Hebrew runs from the right, but numbers and Latin inside it from the left. */
function reading(items: Item[]): Item[] {
  const l = [...items].sort((a, b) => a.x0 - b.x0);
  if (!fromRight(l)) return l;
  const runs: { rtl: boolean; l: Item[] }[] = [];
  for (const i of l) {
    const rtl = RTL.test(i.s) || !/[A-Za-z0-9]/.test(i.s);
    if (runs.at(-1)?.rtl === rtl) runs.at(-1)!.l.push(i);
    else runs.push({ rtl, l: [i] });
  }
  return runs.reverse().flatMap((r) => (r.rtl ? r.l.reverse() : r.l));
}

export function lines(items: Item[], gap = 1.5): Line[] {
  const out: Item[][] = [];
  const small: Item[] = [];
  let beside: Item[] | undefined;
  const usual = median(items.map((i) => i.size));
  for (const i of [...items].sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
    const l = out.findLast((q) => Math.abs(q[0].y - i.y) < 0.3 * Math.min(q[0].size, i.size));
    if (BULLET.test(i.s)) small.push(i);
    else if (l) l.push(i);
    else if ((beside = out.findLast((q) => Math.abs(q[0].size - i.size) < 2 && Math.abs(q[0].y - i.y) < 0.45 * Math.min(q[0].size, i.size) && q.every((k) => k.x1 <= i.x0 || k.x0 >= i.x1)))) beside.push(i);
    else if (i.size < usual * 0.8) small.push(i);
    else out.push([i]);
  }
  // raised and lowered figures belong to the line beside them
  for (const i of small) {
    if (BULLET.test(i.s)) {
      const l = out.filter((q) => Math.abs(q[0].y - i.y) < q[0].size * 0.7).sort((a, b) => Math.abs(a[0].y - i.y) - Math.abs(b[0].y - i.y))[0];
      if (l) (l.push(i), (i.y = l[0].y), (i.size = Math.min(i.size, l[0].size)));
      else out.push([i]);
      continue;
    }
    const l = out.find((q) => q.some((p) => p.size > i.size * 1.2 && i.y > p.y - p.size * 0.75 && i.y < p.y + p.size * 0.35 && (Math.abs(i.x0 - p.x1) < p.size * 0.25 || Math.abs(p.x0 - i.x1) < p.size * 0.25)));
    if (l) {
      const p = l.find((q) => q.size > i.size * 1.2)!;
      i.v = i.y < p.y - 0.8 ? "superscript" : i.y > p.y + 0.8 ? "subscript" : undefined;
      l.push(i);
    } else {
      const s = out.find((q) => q[0].size < usual * 0.8 && Math.abs(q[0].y - i.y) < 0.3 * i.size);
      if (s) s.push(i);
      else out.push([i]);
    }
  }
  return out.map((l) => line(l, gap)).sort((a, b) => a.y - b.y);
}
function line(items: Item[], gap: number): Line {
  const l = [...items].sort((a, b) => a.x0 - b.x0);
  const size = Math.max(...l.map((i) => i.size));
  const y = l.find((i) => i.size === size)!.y;
  const segs: Seg[] = [];
  const at = (s: Item[]): Seg => ({ items: reading(s), x0: Math.min(...s.map((i) => i.x0)), x1: Math.max(...s.map((i) => i.x1)), y0: y - size * 0.95, y1: y + size * 0.25 });
  let now: Item[] = [];
  let end = -Infinity;
  for (const i of l) {
    if (now.length && i.x0 - end > gap * size) (segs.push(at(now)), (now = []));
    now.push(i);
    end = Math.max(now.length > 1 ? end : -Infinity, i.x1);
  }
  segs.push(at(now));
  if (fromRight(l)) segs.reverse();
  return { y, size, segs, ...box(segs) };
}

// ---- charts, drawings and pictures --------------------------------------------------------------
function cluster(l: Box[], g: number): Box[] {
  const out: Box[] = [];
  for (let b of l) {
    for (;;) {
      const k = out.findIndex((q) => near(q, b, g));
      if (k < 0) break;
      b = box([b, out.splice(k, 1)[0]]);
    }
    out.push(b);
  }
  return out;
}
export function figures(p: Page): Figure[] {
  const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
  const whole = p.w * p.h;
  // a filled box with no words in it that is no table cell or band: a bar, a swatch
  const holds = (f: Box) => p.items.some((i) => inside(...mid(i), f, 1));
  const rows = (f: Box) => p.fills.filter((q) => q !== f && Math.abs(q.y0 - f.y0) < 1.5 && Math.abs(q.y1 - f.y1) < 1.5).length;
  const bars = p.fills.filter((f) => area(f) < whole * 0.25 && f.x1 - f.x0 < p.w * 0.4 && !holds(f) && rows(f) < 2);
  // a picture with much of the page's writing on it is its background, not a picture in it
  const letters2 = sum(p.items.map((i) => i.s.length));
  const under = (b: Box) => {
    const on = p.items.filter((i) => inside(...mid(i), b));
    return on.length > 8 && sum(on.map((i) => i.s.length)) > letters2 * 0.4;
  };
  const seeds: Box[] = [...p.shapes.filter((s) => area(s) < whole * 0.85 && !under(s)), ...(bars.length >= 3 ? bars : [])];
  const pics = p.images.filter((i) => area(i) > 60 && area(i) < whole * 0.85 && !under(i));
  // bars along one axis are one chart, however far apart
  const along = (l: Box[]) => {
    for (const r of p.level) {
      const on = l.filter((b) => near(b, r, 6) && b.y1 - b.y0 > 8);
      if (on.length > 1 && r.x1 - r.x0 < p.w * 0.95) l = [...l.filter((b) => !on.includes(b)), box(on)];
    }
    return l;
  };
  let found = along(cluster(seeds, 26)).filter((b) => b.x1 - b.x0 > 8 && b.y1 - b.y0 > 8);
  const body = median(p.items.map((i) => i.size));
  const all = lines(p.items);
  found = found.map((f) => {
    if (f.x1 - f.x0 < p.w * 0.2) return f;
    // the axes and grid that touch it
    for (let k = 0; k < 2; k++) for (const r of [...p.level, ...p.upright]) if (near(f, r, 6) && r.x1 - r.x0 < (f.x1 - f.x0) * 1.6) f = box([f, r]);
    const b = { ...f };
    for (const l of all) {
      const level = l.y > b.y0 - l.size * 0.2 && l.y - l.size * 0.7 < b.y1;
      // the labels under the axis and the key above: several short pieces
      const label = l.size <= body * 1.05 && l.segs.length > 1 && l.segs.every((s) => s.x1 - s.x0 < p.w * 0.25) && l.y > b.y0 - l.size * 1.6 && l.y - l.size < b.y1 + l.size * 1.8;
      if (level || label) for (const s of l.segs) if (s.x0 > b.x0 - 60 && s.x1 < b.x1 + 90) f = box([f, s]);
    }
    return f;
  });
  return cluster([...found, ...pics], 2).map((b) => ({ kind: "f", x0: Math.max(0, b.x0 - 1), y0: Math.max(0, b.y0 - 1), x1: Math.min(p.w, b.x1 + 1), y1: Math.min(p.h, b.y1 + 1) }));
}

// ---- tables -------------------------------------------------------------------------------------
/** Pieces of one line (cell by cell) as one. */
function joined(l: Mark[]): Mark[] {
  const out: Mark[] = [];
  for (const m of [...l].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
    const o = out.find((q) => Math.abs((q.y0 + q.y1) / 2 - (m.y0 + m.y1) / 2) < 1.2 && m.x0 < q.x1 + 4 && m.x1 > q.x0 - 4);
    if (o) ((o.x0 = Math.min(o.x0, m.x0)), (o.x1 = Math.max(o.x1, m.x1)));
    else out.push({ ...m });
  }
  return out;
}
/** Where the columns part: upright strips that (nearly) no words cross. */
function gutters(segs: Seg[], x0: number, x1: number, rows: number): number[] {
  const n = Math.ceil(x1 - x0) + 1;
  const over = new Uint16Array(n);
  for (const s of segs) for (let x = Math.max(0, Math.floor(s.x0 - x0)); x <= Math.min(n - 1, Math.ceil(s.x1 - x0)); x++) over[x]++;
  const most = Math.floor(rows * 0.12);
  const cuts: number[] = [];
  let from = -1;
  for (let x = 0; x < n; x++) {
    if (over[x] <= most) from = from < 0 ? x : from;
    else {
      if (from > 0 && x - from >= 4) cuts.push(x0 + (from + x) / 2);
      from = -1;
    }
  }
  return cuts;
}
function alignOf(segs: { x0: number; x1: number; s: string }[], x0: number, x1: number): Align {
  if (!segs.length) return "left";
  const numbers = segs.filter((s) => /^[(+−–-]?[$€£₪]?\s?\d/.test(s.s) || /^[-–—]$/.test(s.s)).length;
  const spread = (l: number[]) => Math.max(...l) - Math.min(...l);
  const [l, r, c] = [spread(segs.map((s) => s.x0)), spread(segs.map((s) => s.x1)), spread(segs.map((s) => (s.x0 + s.x1) / 2))];
  if (segs.length > 1 && r < 2.5 && l > 2.5) return "right";
  if (segs.length > 1 && c < 2.5 && l > 2.5) return "center";
  if (numbers === segs.length && x1 - Math.max(...segs.map((s) => s.x1)) < Math.min(...segs.map((s) => s.x0)) - x0 - 3) return "right";
  return "left";
}
function makeTable(b: Box, bounds: number[], ls: Line[], cuts: number[], p: Page, rules: Mark[], ups: Mark[]): Table | null {
  const cols = [b.x0, ...cuts, b.x1];
  const n = cols.length - 1;
  const colOf = (x: number) => Math.max(0, Math.min(n - 1, cols.findIndex((c, k) => k > 0 && x < c) - 1));
  const rows: Table["rows"] = [];
  const seen: { x0: number; x1: number; s: string }[][] = cols.map(() => []);
  for (let r = 0; r + 1 < bounds.length; r++) {
    const [y0, y1] = [bounds[r], bounds[r + 1]];
    const mine = ls.filter((l) => l.y - l.size * 0.3 > y0 && l.y - l.size * 0.3 <= y1);
    if (!mine.length) continue;
    const at: { items: Item[]; x0: number; x1: number; y: number; size: number }[][] = cols.map(() => []);
    const spans = new Map<number, number>();
    for (const l of mine)
      for (const s of l.segs) {
        // one stretch of words can run across columns, or hold two cells that stand close
        const parts = new Map<number, Item[]>();
        const from = colOf(s.x0 + 1);
        const to = colOf(s.x1 - 1);
        const cut = s.items.every((i) => colOf(i.x0 + 1) === colOf(i.x1 - 1) || i.x1 - cols[colOf(i.x0 + 1) + 1] < i.size * 0.6);
        if (from !== to && !cut) (parts.set(from, s.items), spans.set(from, Math.max(spans.get(from) ?? 1, to - from + 1)));
        else for (const i of s.items) parts.set(colOf(i.x0 + 1), [...(parts.get(colOf(i.x0 + 1)) ?? []), i]);
        for (const [c, items] of parts) at[c].push({ items, x0: Math.min(...items.map((i) => i.x0)), x1: Math.max(...items.map((i) => i.x1)), y: l.y, size: l.size });
      }
    const cells: Cell[] = [];
    for (let c = 0; c < n; ) {
      let span = spans.get(c) ?? 1;
      while (span > 1 && at.slice(c + 1, c + span).some((q) => q.length)) span--;
      const text = at[c].sort((q, w) => q.y - w.y || q.x0 - w.x0);
      const paras: Item[][] = [];
      let last: (typeof text)[number] | undefined;
      for (const t of text) {
        if (!last || (t.y > last.y + 1 && t.y - last.y > t.size * 1.75)) paras.push([...t.items]);
        else paras.at(-1)!.push(...t.items);
        last = t;
      }
      if (span === 1) for (const t of text) seen[c].push({ x0: t.x0, x1: t.x1, s: textOf(t.items).trim() });
      const cx = (cols[c] + cols[c + span]) / 2;
      const fill = p.fills.filter((f) => inside(cx, (y0 + y1) / 2, f) && f.y1 - f.y0 < p.h * 0.6).at(-1)?.color;
      cells.push({ paras, align: "left", fill, span });
      c += span;
    }
    rows.push({ cells, h: y1 - y0 });
  }
  if (rows.length < 2 || n < 2 || rows.every((r) => r.cells.filter((c) => c.paras.length).length < 2)) return null;
  const aligns = cols.slice(0, n).map((c, i) => alignOf(seen[i].slice(seen[i].length > 3 ? 1 : 0), c, cols[i + 1]));
  for (const r of rows) for (let i = 0, c = 0; i < r.cells.length; c += r.cells[i++].span) r.cells[i].align = r.cells[i].span > 1 ? "left" : aligns[c];
  const first = rows[0].cells.flatMap((c) => c.paras.flat());
  const header = first.length > 0 && ((!!rows[0].cells[0].fill && rows[0].cells[0].fill !== rows[1].cells[0].fill) || (first.every((i) => i.b) && !rows[1].cells.every((c) => c.paras.flat().every((i) => i.b))));
  const w = rules.length ? median(rules.map((r) => r.y1 - r.y0)) : 0;
  return { kind: "t", ...b, cols, rows, header, rule: rules.length || ups.length ? { color: (rules[rules.length >> 1] ?? ups[0]).color, w: Math.min(3, Math.max(0.4, w || 0.5)) } : undefined, top: rules.some((r) => Math.abs(r.y0 - b.y0) < 2.5), bottom: rules.some((r) => Math.abs(r.y0 - b.y1) < 2.5), inner: rules.length >= rows.length * 0.6, upright: ups.length > 1 };
}
/** A line that starts with a bullet or a number of a list. */
const listed = (l: Line) => {
  const s = textOf(l.segs[0].items).trim();
  return BULLET.test(s) || NUMBERED.test(s) || /^([•◦▪‣●○■]|\(?\d{1,3}[.)])\s+\S/.test(s);
};
/**
 * Letters a PDF gives under other codes. Arial's own glyph numbers and the old Hebrew codes can be read, and come as they
 * look, so they are turned round. A font that shuffles its letters can't be read at all: null.
 */
export function decode(all: string[]): string[] | null {
  const back = (s: string) => [...s].reverse().join("").replace(/[\d.,:/]*\d/g, (n) => [...n].reverse().join(""));
  const read = all.map((s) =>
    /[\u02a0-\u02ba]/.test(s) || (/[\u0003-\u001f]/.test(s) && /^[\u0003-\u005f]+$/.test(s))
      ? back(s.replace(/[\u0003-\u005f\u02a0-\u02ba]/g, (c) => String.fromCharCode(c.charCodeAt(0) + (c < "\u0060" ? 29 : 0x330))))
      : s,
  );
  const text = read.join("");
  const n = (r: RegExp) => text.match(r)?.length ?? 0;
  const odd = n(/[\u00c0-\u00ff]/g);
  if (odd < 30 || odd < (n(/\p{L}/gu)) * 0.6) return read;
  if (n(/[\u00e0-\u00fa]/g) < odd * 0.97) return null;
  return read.map((s) => (/[\u00e0-\u00fa]/.test(s) ? back(s.replace(/[\u00e0-\u00fa]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe0 + 0x5d0))) : s));
}
/** Tables drawn with lines or bands. */
function ruled(p: Page, items: Item[]): Table[] {
  const out: Table[] = [];
  const free = joined(p.level).filter((r) => r.x1 - r.x0 > 60).sort((a, b) => a.y0 - b.y0);
  const every = lines(items, 0.7);
  /** The lines as they are between these edges: what stands beside is another matter. */
  const within1 = (x0: number, x1: number) => every.flatMap((l) => {
    const segs = l.segs.filter((s) => s.x0 > x0 - 6 && s.x1 < x1 + 6);
    return segs.length ? [{ ...l, segs, ...box(segs) }] : [];
  });
  while (free.length) {
    let g = [free.shift()!];
    const all = within1(g[0].x0, g[0].x1);
    for (let k = 0; k < free.length; ) {
      const [r, l] = [free[k], g.at(-1)!];
      const words = all.some((q) => q.y > l.y0 && q.y - q.size * 0.4 < r.y0 && q.x0 > l.x0 - 6 && q.x1 < l.x1 + 6);
      const alike = Math.abs(r.x0 - g[0].x0) < 5 && Math.abs(r.x1 - g[0].x1) < 5;
      if (alike && r.y0 - l.y0 < p.h * 0.45 && (words || r.y0 - l.y0 < 6)) g.push(...free.splice(k, 1));
      // nothing between two lines and no upright through the gap: one ends, another begins
      else if (alike && !p.upright.some((u) => u.x0 > l.x0 + 3 && u.x0 < l.x1 - 3 && u.y0 < l.y0 + 2 && u.y1 > r.y0 - 2)) break;
      else k++;
    }
    // running text between two lines: they belong to two tables
    const steps = g.slice(1).map((r, i) => r.y0 - g[i].y0);
    const part = steps.findIndex((s, i) => {
      const l = all.filter((q) => q.y > g[i].y0 && q.y - q.size * 0.4 < g[i + 1].y0);
      const many = l.filter((q) => q.segs.length > 1).length;
      // a wide empty strip under the line, and words close above the next: the next is under the headings of another table
      if (l.length && Math.min(...l.map((q) => q.y0)) - g[i].y0 > Math.max(20, l[0].size * 1.8) && g[i + 1].y0 - Math.max(...l.map((q) => q.y1)) < l[0].size * 0.7) return true;
      return l.length > 0 && ((many < l.length * 0.34 && l.length > 1 && s > 2.2 * median(steps)) || (!many && l.some((q) => q.x1 - q.x0 > (g[0].x1 - g[0].x0) * 0.7)));
    });
    if (part >= 0) (free.push(...g.slice(part + 1)), free.sort((x, y) => x.y0 - y.y0), (g = g.slice(0, part + 1)));
    const b = box(g);
    let head = p.fills.filter((f) => f.x1 - f.x0 > 10 && f.x0 > b.x0 - 4 && f.x1 < b.x1 + 4 && Math.abs(f.y1 - g[0].y0) < 3).sort((x, y) => x.y0 - y.y0)[0]?.y0;
    const edge = b.x0 - 4;
    if (head === undefined && g.length > 1) {
      // a heading row with no line above it
      const over = all.filter((l) => l.y < g[0].y0 + 1 && g[0].y0 - l.y < l.size * 1.4 && l.x0 > edge && l.x1 < b.x1 + 4).at(-1);
      if (over && over.segs.length > 1) head = over.y0 - 2;
    }
    if (g.length < 2 && head === undefined) continue;
    const bounds = [...new Set([...(head === undefined ? [] : [head]), ...g.map((r) => r.y0)])].sort((x, y) => x - y).filter((y, i, l) => !i || y - l[i - 1] > 4);
    let within = all.filter((l) => l.y > bounds[0] && l.y - l.size * 0.3 < bounds.at(-1)! && l.x1 > b.x0 && l.x0 < b.x1);
    // rows that go on below the last line
    for (const l of all.filter((q) => q.y > bounds.at(-1)! + 1)) {
      const step = median(bounds.slice(1).map((y, i) => y - bounds[i]));
      // the headings of the next table are not rows of this one
      if (free.some((r) => near(r, l, 4) && r.y0 > bounds.at(-1)! + 4)) break;
      if (!listed(l) && bounds.length > 2 && l.y - bounds.at(-1)! < Math.min(step, l.size * 3.2) && l.segs.length > 1 && l.x0 > edge && l.x1 < b.x1 + 4 && l.segs.length >= median(within.map((q) => q.segs.length))) (bounds.push(l.y1 + 2), within.push(l));
      else break;
    }
    if (within.length < 2) continue;
    const ups = p.upright.filter((u) => u.x0 > b.x0 - 3 && u.x0 < b.x1 + 3 && u.y1 > bounds[0] && u.y0 < bounds.at(-1)!);
    const tall = bounds.at(-1)! - bounds[0];
    const xs = [...new Set(ups.map((u) => Math.round(u.x0)))].filter((q) => q > b.x0 + 6 && q < b.x1 - 6 && sum(ups.filter((u) => Math.abs(u.x0 - q) < 1.5).map((u) => u.y1 - u.y0)) > tall * 0.45).sort((x, y) => x - y).filter((q, i, l) => !i || q - l[i - 1] > 4);
    const many = within.filter((l) => l.segs.length > 1);
    // the lines give the columns, unless the words plainly stand in more of them
    const gaps = gutters(many.flatMap((l) => l.segs), b.x0, b.x1, many.length);
    const cuts = xs.length && gaps.length < xs.length + 2 ? xs : gaps;
    if (!cuts.length) continue;
    // few lines and many rows of words (a line above, below and under the headings): the words make the rows
    const starts: number[] = [];
    bounds.slice(1).forEach((y1, i) => {
      const l = within.filter((q) => q.y > bounds[i] && q.y - q.size * 0.3 <= y1);
      const most = Math.max(...l.map((q) => q.segs.length));
      const rows = l.filter((q, k) => q.segs.length >= Math.max(2, most * 0.7) && (q.segs.length > 2 || (!!k && q.y - l[k - 1].y > q.size * 1.35) || !k));
      if (rows.length > 1) starts.push(...rows.slice(1).map((q) => q.y0 - 1));
    });
    bounds.push(...starts);
    bounds.sort((x, y) => x - y);
    for (let k = bounds.length - 1; k > 0; k--) if (bounds[k] - bounds[k - 1] < 5) bounds.splice(k, 1);
    const t = makeTable({ x0: b.x0, x1: b.x1, y0: bounds[0], y1: bounds.at(-1)! }, bounds, within, cuts, p, g, ups);
    if (t) (out.push(t), (within = []));
  }
  return out.filter((t, i) => !out.some((q, k) => k < i && near(q, t, -2)));
}
/** Figures and words set in columns with nothing drawn: at least three lines in a row that part at the same places. */
function unruled(ls: Line[], p: Page): Table[] {
  const out: Table[] = [];
  const wide = (l: Line) => l.segs.length > 1 && l.segs.slice(1).every((s, i) => s.x0 - l.segs[i].x1 > Math.max(9, l.size * 1.1));
  for (let i = 0; i < ls.length; i++) {
    if (!wide(ls[i])) continue;
    const run = [ls[i]];
    let k = i + 1;
    for (; k < ls.length; k++) {
      const l = ls[k];
      if (listed(l) !== listed(ls[i]) || l.y - run.at(-1)!.y > l.size * 3.2 || Math.abs(l.size - ls[i].size) > 2.5) break;
      if (!wide(l) && !(l.segs.length === 1 && l.x0 > run[0].segs[0].x1 && l.y - run.at(-1)!.y < l.size * 1.6)) break;
      run.push(l);
    }
    const rows = run.filter(wide);
    const b = box(run);
    const cuts = gutters(rows.flatMap((l) => l.segs), b.x0, b.x1, rows.length);
    const chars = rows.flatMap((l) => l.segs.map((s) => textOf(s.items).length));
    const bullets = rows.filter((l) => /^([•◦▪‣●○■\-–*]|\(?\w{1,3}[.)])$/.test(textOf(l.segs[0].items).trim())).length;
    if (rows.length >= 3 && cuts.length && sum(chars) / chars.length < 34 && bullets < rows.length * 0.5) {
      const bounds = [...rows.map((l) => l.y0 - 1.5), b.y1 + 1.5];
      const t = makeTable({ x0: b.x0 - 4, x1: b.x1 + 4, y0: bounds[0], y1: bounds.at(-1)! }, bounds, run, cuts, p, [], []);
      if (t) (out.push(t), (i = k - 1));
    }
  }
  return out;
}

// ---- paragraphs ---------------------------------------------------------------------------------
const BULLET = /^([•◦▪▫‣●○■□➢➤✓✔·\uf0b7\uf0a7\u2043])\s*$/;
const NUMBERED = /^\(?(\d{1,3}|[a-zA-Z]|[ivx]{1,5})[.)]$/;
/** The bullet or number a line starts with, taken off it. */
function markerOf(l: Line): Para["marker"] | undefined {
  const it = l.segs[0].items;
  const [f, next] = [it[0], it[1] ?? l.segs[1]?.items[0]];
  const s = f.s.trim();
  const away = next ? Math.max(next.x0 - f.x1, f.x0 - next.x1) : 0;
  if (next && !f.v && (BULLET.test(s) || (NUMBERED.test(s) && away > f.size * 0.2) || (/^[-–*]$/.test(s) && away > f.size * 0.3))) {
    if (it.length > 1) it.shift();
    else l.segs.shift();
    Object.assign(l.segs[0], { x0: Math.min(...l.segs[0].items.map((i) => i.x0)) });
    const m = { text: s, x: fromRight([next]) ? f.x1 : f.x0 };
    Object.assign(l.segs[0], box(l.segs[0].items.map((i) => ({ x0: i.x0, x1: i.x1, y0: l.y0, y1: l.y1 }))));
    Object.assign(l, box(l.segs));
    return m;
  }
  const m = /^([•◦▪‣●○■·])\s*(?=\S)/.exec(f.s);
  if (!m) return undefined;
  const x = f.x0;
  f.x0 += ((f.x1 - f.x0) * m[0].length) / f.s.length;
  f.s = f.s.slice(m[0].length);
  l.x0 = l.segs[0].x0 = f.x0;
  return { text: m[1], x };
}
const same = (a: Line, b: Line) => {
  const [p, q] = [a.segs[0].items[0], b.segs[0].items[0]];
  const all = (l: Line, k: "b") => l.segs.every((s) => s.items.every((i) => i[k]));
  return Math.abs(a.size - b.size) < 0.6 && (all(a, "b") === all(b, "b") || (!all(a, "b") && !all(b, "b"))) && (p.color === q.color || a.segs[0].items.at(-1)!.color === q.color);
};
function paragraphs(ls: Line[], left: number, right: number): Para[] {
  const out: Para[] = [];
  let now: Para | null = null;
  const steps = ls.slice(1).map((l, i) => (l.y - ls[i].y) / l.size).filter((s) => s > 0.9 && s < 2.2);
  const usual = steps.length ? median(steps) : 1.3;
  for (const l of ls) {
    const marker = markerOf(l);
    const prev = now?.lines.at(-1);
    const gap = prev ? (l.y - prev.y) / l.size : 0;
    const word = l.segs[0].items[0].s.split(/\s/)[0].length * l.size * 0.5;
    const rtl = RTL.test(l.segs[0].items[0].s);
    const step = now && now.lines.length > 1 ? (now.lines[1].y - now.lines[0].y) / l.size : usual;
    const centred = (q: Line) => Math.abs((q.x0 + q.x1) / 2 - (left + right) / 2) < 4 && q.x0 - left > 12;
    const goes = prev && !marker && l.segs.length === 1 && prev.segs.length === 1 && same(prev, l) && gap < Math.min(2.3, step * 1.18 + 0.06) &&
      // the line before was full: the first word here would not have fitted on it
      ((rtl ? prev.x0 - left < word + l.size : right - prev.x1 < word + l.size * 1.2) || (centred(prev) && centred(l))) &&
      (now!.lines.length < 2 || rtl || Math.abs(l.x0 - now!.lines[1].x0) < l.size * 0.8 || centred(l));
    if (goes) now!.lines.push(l);
    else {
      now = { kind: "p", lines: [l], align: "left", left: 0, right: 0, first: 0, leading: 0, marker, x0: 0, x1: 0, y0: 0, y1: 0 };
      out.push(now);
    }
  }
  for (const q of out) {
    Object.assign(q, box(q.lines));
    const l = q.lines;
    q.leading = l.length > 1 ? (l.at(-1)!.y - l[0].y) / (l.length - 1) : 0;
    const rest = l.length > 1 ? l.slice(1) : l;
    const rtl = RTL.test(textOf(l[0].segs[0].items).match(/\p{L}/u)?.[0] ?? "");
    const mids = l.map((k) => Math.abs((k.x0 + k.x1) / 2 - (left + right) / 2));
    if (!q.marker && Math.max(...mids) < 4 && l.every((k) => k.x0 - left > 10) && l.every((k) => k.segs.length === 1)) q.align = "center";
    else if (!rtl && l.every((k) => k.x0 - left > 40 && Math.abs(k.x1 - right) < 2) && (l.length === 1 || Math.max(...l.map((k) => k.x0)) - Math.min(...l.map((k) => k.x0)) > 3)) q.align = "right";
    else if (l.length > 2 && l.slice(0, -1).every((k) => Math.abs(k.x1 - right) < 1.2 && Math.abs((k === l[0] ? rest[0] : k).x0 - rest[0].x0) < 1.2)) q.align = "both";
    if (q.align === "left" || q.align === "both") {
      q.left = Math.max(0, rtl ? right - Math.max(...rest.map((k) => k.x1)) : Math.min(...rest.map((k) => k.x0)) - left);
      q.first = q.marker ? 0 : rtl ? 0 : l[0].x0 - left - q.left;
      if (q.left < 3) q.left = 0;
      if (Math.abs(q.first) < 3) q.first = 0;
    }
  }
  return out;
}

/** Where a band of the page parts into two: an upright strip nothing crosses, with a real piece of content on each side. */
type Piece = (Seg & { y: number; size: number; solid?: undefined }) | (Box & { solid: Block });
function part(all: Piece[]): { x: number; y0: number; y1: number } | null {
  const b = box(all);
  const wide = b.x1 - b.x0;
  let best: { x: number; y0: number; y1: number } | null = null;
  const middle = (e: Piece) => (e.y0 + e.y1) / 2;
  for (const x of new Set(all.map((s) => Math.round(s.x0) - 2))) {
    if (x < b.x0 + wide * 0.04 || x > b.x1 - wide * 0.08) continue;
    const cross = all.filter((e) => e.x0 < x && e.x1 > x);
    const free = all.filter((e) => !(e.x0 < x && e.x1 > x));
    const edges = [-Infinity, ...cross.flatMap((e) => (e.solid ? [e.y0, e.y1] : [middle(e)])).sort((p, q) => p - q), Infinity];
    for (let i = 0; i + 1 < edges.length; i++) {
      const [from, to] = [edges[i], edges[i + 1]];
      if (cross.some((e) => e.solid && e.y0 <= from && e.y1 >= to)) continue;
      const own = free.filter((e) => (e.solid ? e.y0 >= from - 3 && e.y1 <= to + 3 : middle(e) > from && middle(e) < to));
      const [L, R] = [own.filter((e) => e.x1 <= x), own.filter((e) => e.x0 >= x)];
      if (!L.length || !R.length) continue;
      const solid = (l: Piece[]) => l.some((e) => e.solid);
      const long = (l: Piece[]) => {
        const t = l.flatMap((e) => (e.solid ? [] : [textOf(e.items).length]));
        return t.length >= 4 && sum(t) / t.length > 22;
      };
      if (!(solid(L) ? solid(R) || long(R) || R.length < 6 || solid(L) : solid(R) || (long(L) && long(R)))) continue;
      const [p, q] = [box(L), box(R)];
      // side by side, not one after the other
      const both = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
      if (both < Math.min(p.y1 - p.y0, q.y1 - q.y0) * 0.5 || q.x0 - p.x1 < 5) continue;
      const o = box([p, q]);
      if (!best || o.y1 - o.y0 > best.y1 - best.y0 + 2) best = { x, y0: o.y0, y1: o.y1 };
    }
  }
  return best;
}
function arrange(all: Piece[], left: number, right: number, p: Page, deep = 0): Block[] {
  if (!all.length) return [];
  const cut = deep < 5 && all.length > 1 ? part(all) : null;
  if (cut) {
    const at = (e: Piece) => (e.y0 + e.y1) / 2;
    const band = all.filter((e) => at(e) >= cut.y0 && at(e) <= cut.y1 && (e.x1 <= cut.x || e.x0 >= cut.x));
    const [L, R] = [band.filter((e) => e.x1 <= cut.x), band.filter((e) => e.x0 >= cut.x)];
    const rest = all.filter((e) => !band.includes(e));
    const above = rest.filter((e) => at(e) < (cut.y0 + cut.y1) / 2);
    const below = rest.filter((e) => !above.includes(e));
    const [a, b] = [box(L), box(R)];
    const sides = [{ x0: Math.min(left, a.x0), x1: Math.max(a.x1, Math.min(b.x0 - 6, a.x1 + 4)) }, { x0: b.x0, x1: Math.max(right, b.x1) }];
    const [l, r] = [arrange(L, sides[0].x0, sides[0].x1, p, deep + 1), arrange(R, sides[1].x0, sides[1].x1, p, deep + 1)];
    // set like a newspaper: read down the left one, then the right
    const words = !band.some((e) => e.solid) && cut.y1 - cut.y0 > p.h * 0.3;
    return [...arrange(above, left, right, p, deep), ...(words ? [...l, ...r] : [{ kind: "s" as const, ...box(band), cols: [{ ...sides[0], blocks: l }, { ...sides[1], blocks: r }] }]), ...arrange(below, left, right, p, deep)];
  }
  const solids = all.flatMap((e) => (e.solid ? [e.solid] : []));
  const by = new Map<number, Line>();
  for (const e of all) if (!e.solid) {
    const had = by.get(e.y);
    const segs = [...(had?.segs ?? []), e];
    by.set(e.y, { y: e.y, size: Math.max(had?.size ?? 0, e.size), segs, ...box(segs) });
  }
  const ls = [...by.values()].sort((q, w) => q.y - w.y);
  const mine = unruled(ls, p);
  const others = [...solids, ...mine].sort((q, w) => q.y0 - w.y0);
  // paragraphs never run across a table or picture
  const cuts = others.map((o) => (o.y0 + o.y1) / 2);
  const groups = new Map<number, Line[]>();
  for (const l of ls.filter((q) => !mine.some((t) => q.y > t.y0 && q.y < t.y1))) {
    const k = cuts.filter((y) => y < l.y - l.size * 0.3).length;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  const out: Block[] = [];
  for (let k = 0; k <= others.length; k++) {
    out.push(...paragraphs(groups.get(k) ?? [], left, right));
    if (others[k]) out.push(others[k]);
  }
  return out;
}

/** Everything on a page in reading order. `left` and `right`: the edges of the text, for all pages alike. */
export function read(p: Page, left: number, right: number): Block[] {
  const figs = figures(p);
  let items = p.items.filter((i) => !figs.some((f) => inside(...mid(i), f)));
  const free = { ...p, level: p.level.filter((r) => !figs.some((f) => near(f, r, 0))), upright: p.upright.filter((r) => !figs.some((f) => near(f, r, 0))), fills: p.fills.filter((r) => !figs.some((f) => near(f, r, -2))) };
  for (const i of items) i.bg = free.fills.filter((f) => inside(...mid(i), f, 0.5)).at(-1)?.color;
  // a line right under words underlines them
  const loose = free.level.filter((r) => {
    const over = items.filter((i) => r.y0 > i.y - 0.5 && r.y0 < i.y + i.size * 0.28 && i.x0 > r.x0 - 2 && i.x1 < r.x1 + 2);
    if (!over.length || r.x1 - r.x0 > sum(over.map((i) => i.x1 - i.x0)) * 1.25) return true;
    for (const i of over) i.under = true;
    return false;
  });
  const tables = ruled({ ...free, level: loose }, items);
  items = items.filter((i) => !tables.some((t) => inside(...mid(i), t, 1.5)));
  // a thick bar is a line too
  const bars = free.fills.filter((f) => f.y1 - f.y0 < 9 && f.x1 - f.x0 > p.w * 0.3 && !items.some((i) => inside(...mid(i), f)));
  const rules = joined([...loose, ...bars]).filter((r) => r.x1 - r.x0 > (right - left) * 0.3 && !tables.some((t) => near(t, r, 3))).map((r): Rule => ({ kind: "r", color: r.color, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }));
  // a band of colour along the edge of the page is decoration, not a column
  const edge = (f: Figure) => f.x1 < p.w * 0.06 || f.x0 > p.w * 0.94 || (f.y1 - f.y0 > p.h * 0.45 && f.x1 - f.x0 < p.w * 0.14 && (f.x0 < p.w * 0.03 || f.x1 > p.w * 0.97));
  const strip = (f: Figure) => f.x1 - f.x0 > p.w * 0.8 && f.y1 - f.y0 < p.h * 0.14 && (f.y0 < p.h * 0.02 || f.y1 > p.h * 0.98);
  for (const f of figs) if (edge(f) || strip(f)) f.edge = true;
  const solids = [...figs.filter((f) => !f.edge), ...tables, ...rules].map((s) => ({ x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, solid: s as Block }));
  return [...figs.filter((f) => f.edge), ...arrange([...lines(items).flatMap((l) => l.segs.map((s) => ({ ...s, y: l.y, size: l.size }))), ...solids], left, right, p)];
}
