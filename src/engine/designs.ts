// The designed charts: flat drawings Word has no chart type for, or draws less well. Pure code: figures in, SVG out.
// They go into the document as pictures that carry their own figures (see picchart.ts).
import { ticks } from "./chart";

export interface Spec {
  type: string;
  title: string;
  subtitle: string;
  source: string;
  categories: string[];
  /** Dates (project plan) are days since 1970. */
  series: { name: string; values: (number | null)[] }[];
  /** Before and after every figure: "$", "M", "%". */
  prefix: string;
  suffix: string;
  /** A palette's name, or "auto". */
  colors: string;
  labels: boolean;
}
export interface Look {
  colors: string[];
  font: string;
  measure?: (s: string, size: number, bold: boolean) => number;
  /** A thumbnail: shapes without words. */
  mini?: boolean;
}
export interface Design {
  id: string;
  name: string;
  group: string;
  /** What each row and column means, for the dialog and the AI. */
  hint: string;
  row: string;
  sample: { categories: string[]; series: [string, (number | null)[]][]; prefix?: string; suffix?: string };
  /** The fewest columns of figures it can be drawn from. */
  min?: number;
  dates?: boolean;
  /** Height for a width, given the number of rows. */
  tall?: (rows: number, w: number, s: Spec) => number;
  draw: (p: Pen, s: Spec) => void;
}
const INK = "#16212b";
const INK2 = "#4a5866";
const INK3 = "#626c76";
const GRID = "#e6eaef";
const AXIS = "#b4bdc7";
const TRACK = "#e9eef3";
const UP = "#0a8f3c";
const DOWN = "#d03b3b";
const GREY = "#9aa5b1";
const FS = 12;

// ---- colour ----
export const PALETTES: Record<string, { name: string; colors: string[] }> = {
  modern: { name: "Modern", colors: ["#0067a2", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"] },
  blues: { name: "Blues", colors: ["#0b4f8a", "#4a98d3", "#0e7c86", "#9cc7e8", "#26397a", "#6fc3c4", "#7189b8", "#1c6fb8"] },
  slate: { name: "Slate and orange", colors: ["#33475b", "#ee7430", "#8a9bab", "#f7b27f", "#5d748a", "#b34a12", "#bcc7d1", "#1c2935"] },
  forest: { name: "Forest", colors: ["#1f6b4a", "#d99a2b", "#6fae86", "#8a5a2b", "#2f8f9d", "#b7c76a", "#4b5d52", "#c2573a"] },
  plum: { name: "Plum", colors: ["#6b2c70", "#e0607e", "#3f7cac", "#f2a65a", "#a26ea1", "#2a9d8f", "#463f6e", "#c9a0c4"] },
};
const parts = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => "#" + parts(a).map((v, i) => Math.round(v + (parts(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
const tint = (h: string, t: number) => mix(h, "#ffffff", t);
const lum = (h: string) => {
  const [r, g, b] = parts(h).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** White or dark words, whichever reads better on the fill. */
const on = (h: string) => (1.05 / (lum(h) + 0.05) >= (lum(h) + 0.05) / (lum(INK) + 0.05) ? "#ffffff" : INK);

// ---- figures ----
const say = (v: number, d: number) => Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const sign = (v: number, plus = false) => (v < 0 ? "−" : plus && v > 0 ? "+" : "");
const rough = (s: string, size: number, bold: boolean) => [...s].reduce((n, c) => n + (/[ilj.,'|:;! ]/.test(c) ? 0.29 : /[A-ZMW@%mw—]/.test(c) ? 0.7 : 0.55), 0) * size * (bold ? 1.06 : 1);
const sum = (l: (number | null)[]) => l.reduce<number>((a, b) => a + (b ?? 0), 0);
const isNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
/** A year or period that has not happened yet: 2027E, Q3 2027 (est.), 2028 guidance. */
export const isEstimate = (c: string) => /\d\s?[EF]$|\b(est|estimate|forecast|guidance|plan|target|projected)\b/i.test(c.trim());

// ---- dates ----
const DAY = 86_400_000;
const MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const utc = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m, d));
  return t.getUTCMonth() === ((m % 12) + 12) % 12 ? Math.round(t.getTime() / DAY) : null;
};
/** Days since 1970 for a date a person would type. A month or quarter alone starts on its first day and ends on its last. */
export function readDate(s: string, end = false): number | null {
  const t = s.trim().toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ");
  const month = (w: string) => MON.indexOf(w.slice(0, 3));
  const span = (y: number, m: number, n: number) => (end ? utc(y, m + n, 1)! - 1 : utc(y, m, 1));
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^((?:19|20)\d\d)$/))) return span(+m[1], 0, 12);
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return +m[2] < 1 || +m[2] > 12 ? null : utc(+m[1], +m[2] - 1, +m[3]);
  if ((m = t.match(/^(\d{4})-(\d{1,2})$/))) return +m[2] < 1 || +m[2] > 12 ? null : span(+m[1], +m[2] - 1, 1);
  if ((m = t.match(/^q([1-4]) (\d{4})$/))) return span(+m[2], (+m[1] - 1) * 3, 3);
  if ((m = t.match(/^(\d{1,2}) ([a-z]{3,9}) (\d{4})$/)) && month(m[2]) >= 0) return utc(+m[3], month(m[2]), +m[1]);
  if ((m = t.match(/^([a-z]{3,9}) (\d{1,2}) (\d{4})$/)) && month(m[1]) >= 0) return utc(+m[3], month(m[1]), +m[2]);
  if ((m = t.match(/^([a-z]{3,9}) (\d{4})$/)) && month(m[1]) >= 0) return span(+m[2], month(m[1]), 1);
  return null;
}
export const sayDate = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);
export const readNumber = (s: string) => {
  const t = s.trim();
  const n = Number(t.replace(/^\((.*)\)$/, "-$1").replace(/^[−–]/, "-").replace(/[,\s$€£₪%+]/g, ""));
  return t && Number.isFinite(n) && /\d/.test(t) ? n : null;
};

// ---- the pen ----
interface T {
  a?: "start" | "middle" | "end";
  size?: number;
  bold?: boolean;
  fill?: string;
  rot?: number;
}
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f1 = (n: number) => String(+n.toFixed(2));
export class Pen {
  out: string[] = [];
  box: Box;
  /** Where the names under a plot go, wherever the plot itself ends. */
  base = 0;
  /** How many lines those names may take. */
  deep = 1;
  /** The margin at each side. */
  m: number;
  dec: number;
  constructor(public w: number, public h: number, public s: Spec, public look: Look) {
    // the chart starts where the text of the page does
    this.m = look.mini ? 14 : 2;
    this.box = { x0: this.m, y0: look.mini ? 14 : 6, x1: w - this.m, y1: h - (look.mini ? 12 : 6) };
    const all = s.series.flatMap((q) => q.values).filter(isNum);
    const big = Math.max(0, ...all.map(Math.abs));
    // as many decimals as the figures use, but no more than can be read
    this.dec = Math.min(big >= 1000 ? 0 : big >= 100 ? 1 : 2, Math.max(0, ...all.map((v) => (String(+v.toFixed(2)).split(".")[1] ?? "").length)));
  }
  c = (i: number) => this.look.colors[i % this.look.colors.length] ?? "#0067a2";
  wide = (s: string, size = FS, bold = false) => (this.look.mini ? 0 : (this.look.measure ?? rough)(s, size, bold));
  /** A figure with its unit. */
  n = (v: number, o: { plus?: boolean; dec?: number } = {}) => `${sign(+v.toFixed(o.dec ?? this.dec), o.plus)}${this.s.prefix}${say(v, o.dec ?? this.dec)}${this.s.suffix}`;
  pct = (v: number, d = 0) => `${sign(+v.toFixed(d))}${say(v, d)}%`;
  t(x: number, y: number, s: string, o: T = {}) {
    if (!s) return;
    if (this.look.mini) return void ((o.size ?? FS) > 16 && this.rect(o.a === "middle" ? x - 16 : x, y - 9, 32, 9, INK, 2));
    this.out.push(`<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size ?? FS}" fill="${o.fill ?? INK2}"${o.a && o.a !== "start" ? ` text-anchor="${o.a}"` : ""}${o.bold ? ' font-weight="700"' : ""}${o.rot ? ` transform="rotate(${o.rot} ${f1(x)} ${f1(y)})"` : ""}>${esc(s)}</text>`);
  }
  line(x1: number, y1: number, x2: number, y2: number, c = GRID, sw = 1, dash = "") {
    this.out.push(`<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${c}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
  }
  rect(x: number, y: number, w: number, h: number, c: string, r = 0) {
    if (w > 0 && h > 0) this.out.push(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${c}"${r ? ` rx="${f1(Math.min(r, w / 2, h / 2))}"` : ""}/>`);
  }
  dot(x: number, y: number, r: number, c: string, ring = "#ffffff") {
    this.out.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${c}" stroke="${ring}" stroke-width="2"/>`);
  }
  path(d: string, o: { fill?: string; stroke?: string; sw?: number; dash?: string; op?: number }) {
    this.out.push(`<path d="${d}" fill="${o.fill ?? "none"}"${o.op ? ` fill-opacity="${o.op}"` : ""}${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw ?? 2.25}" stroke-linejoin="round" stroke-linecap="round"` : ""}${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`);
  }
  /** A bar from `a` to `b` with its far end rounded. `hatch`: not happened yet. */
  bar(vertical: boolean, at: number, thick: number, a: number, b: number, c: string, o: { hatch?: boolean; square?: boolean } = {}) {
    const len = Math.abs(b - a);
    if (len < 0.3) return;
    const r = o.square ? 0 : Math.min(4, thick / 2, len);
    const k = b < a ? -1 : 1;
    const d = vertical
      ? `M${f1(at)} ${f1(a)}V${f1(b - k * r)}Q${f1(at)} ${f1(b)} ${f1(at + r)} ${f1(b)}H${f1(at + thick - r)}Q${f1(at + thick)} ${f1(b)} ${f1(at + thick)} ${f1(b - k * r)}V${f1(a)}Z`
      : `M${f1(a)} ${f1(at)}H${f1(b - k * r)}Q${f1(b)} ${f1(at)} ${f1(b)} ${f1(at + r)}V${f1(at + thick - r)}Q${f1(b)} ${f1(at + thick)} ${f1(b - k * r)} ${f1(at + thick)}H${f1(a)}Z`;
    if (!o.hatch) return void this.path(d, { fill: c });
    const id = `h${c.slice(1)}`;
    if (!this.out.some((q) => q.includes(`id="${id}"`))) this.out.push(`<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${tint(c, 0.72)}"/><rect width="2" height="6" fill="${c}"/></pattern>`);
    this.path(d, { fill: `url(#${id})`, stroke: c, sw: 1 });
  }
  /** Words cut to a width, over as many as `max` lines. */
  fold(s: string, width: number, size = FS, max = 1, bold = false): string[] {
    const lines: string[] = [];
    let cur = "";
    for (const w of s.split(/\s+/)) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && this.wide(next, size, bold) > width) (lines.push(cur), (cur = w));
      else cur = next;
    }
    lines.push(cur);
    if (lines.length > max) lines.splice(max - 1, lines.length, lines.slice(max - 1).join(" "));
    return lines.map((l) => {
      if (this.wide(l, size, bold) <= width) return l;
      while (l.length > 1 && this.wide(l + "…", size, bold) > width) l = l.slice(0, -1).trimEnd();
      return l + "…";
    });
  }
  frame() {
    const b = this.box;
    for (const l of this.s.title ? this.fold(this.s.title, b.x1 - b.x0, 16, 2, true) : []) (this.t(b.x0, b.y0 + 12, l, { size: 16, bold: true, fill: INK }), (b.y0 += 20));
    for (const l of this.s.subtitle ? this.fold(this.s.subtitle, b.x1 - b.x0, FS, 2) : []) (this.t(b.x0, b.y0 + 10, l, { fill: INK3 }), (b.y0 += 16));
    if (this.s.title || this.s.subtitle) b.y0 += 10;
    if (this.s.source) {
      this.t(b.x0, b.y1 - 1, this.fold(this.s.source, b.x1 - b.x0, 10.5)[0], { size: 10.5, fill: INK3 });
      b.y1 -= 20;
    }
  }
  legend(items: { name: string; c: string; kind?: "line" | "hatch" | "tick" }[]) {
    if (this.look.mini) return;
    const b = this.box;
    let x = b.x0;
    let any = false;
    for (const i of items) {
      const l = this.fold(i.name || " ", Math.max(40, b.x1 - b.x0 - 20))[0];
      const w = this.wide(l) + 34;
      if (any && x + w - 14 > b.x1) ((x = b.x0), (b.y0 += 18));
      if (i.kind === "line") (this.line(x, b.y0 + 6, x + 14, b.y0 + 6, i.c, 2.5), (x += 4));
      else if (i.kind === "tick") this.rect(x + 3, b.y0, 3, 12, i.c);
      else if (i.kind === "hatch") this.bar(false, b.y0 + 1, 10, x, x + 10, i.c, { hatch: true });
      else this.rect(x, b.y0 + 1, 10, 10, i.c, 2);
      this.t(x + 16, b.y0 + 10, l);
      x += w;
      any = true;
    }
    if (any) b.y0 += 26;
  }
  /** Value lines across the plot, with their figures at the left. Returns the scale. */
  values(lo: number, hi: number, o: { say?: (v: number) => string } = {}) {
    const b = this.box;
    // the scale that leaves the least empty space, with lines neither crowded nor too few
    const room = Math.max(2, Math.floor((b.y1 - b.y0) / 26));
    const vt = [3, 4, 5, 6, 7].map((k) => ticks(lo, hi, k)).filter((t, i) => !i || t.length - 1 <= Math.min(7, room)).reduce((a, t) => (t.at(-1)! - t[0] < a.at(-1)! - a[0] - 1e-9 ? t : a));
    const d = Math.min(2, Math.max(0, ...vt.map((v) => (String(+v.toFixed(2)).split(".")[1] ?? "").length)));
    const label = o.say ?? ((v: number) => this.n(v, { dec: d }));
    b.x0 += Math.max(...vt.map((v) => this.wide(label(v), 11))) + 8;
    const V = (v: number) => b.y1 - ((v - vt[0]) / (vt.at(-1)! - vt[0])) * (b.y1 - b.y0);
    for (const v of vt) {
      this.line(b.x0, V(v), b.x1, V(v), v === 0 ? AXIS : GRID);
      this.t(b.x0 - 8, V(v) + 4, label(v), { a: "end", size: 11, fill: INK3 });
    }
    return Object.assign(V, { lo: vt[0], hi: vt.at(-1)! });
  }
  /** Room for the names under a plot; call before values(), then names() to write them. */
  under(cats: string[], left = 44) {
    const band = (this.box.x1 - this.box.x0 - left) / Math.max(1, cats.length);
    const two = cats.length <= 16 && cats.some((c) => this.wide(c, 11) > band - 6);
    const rows = two ? Math.max(...cats.map((c) => this.fold(c, band - 6, 11, 3).length)) : 1;
    this.deep = rows;
    this.box.y1 -= 6 + rows * 14;
    this.base = this.box.y1;
  }
  names(cats: string[], X: (i: number) => number, band: number) {
    const y = this.base + 16;
    const widest = Math.max(...cats.map((c) => this.wide(c, 11)));
    const every = cats.length > 16 ? Math.ceil((widest + 10) / band) : 1;
    cats.forEach((c, i) => {
      // counted back from the last, so the latest is always named
      if ((cats.length - 1 - i) % every) return;
      if (every > 1) {
        const half = widest / 2;
        return void this.t(Math.min(X(i), this.w - this.m - half), y, c, { a: "middle", size: 11, fill: INK3 });
      }
      // a name under a point at the edge is folded to the room it has there, then kept inside
      const edge = 2 * Math.min(X(i), this.w - X(i));
      this.fold(c, cats.length > 16 ? 1e9 : Math.min(band - 6, Math.max(edge, 48)), 11, this.deep).forEach((l, k) => {
        const half = this.wide(l, 11) / 2;
        this.t(Math.max(half, Math.min(this.w - half, X(i))), y + k * 14, l, { a: "middle", size: 11, fill: INK3 });
      });
    });
  }
  /** Names down the left side. Returns each row's middle and height. */
  rows(cats: string[], share = 0.34) {
    const b = this.box;
    const w = Math.min((b.x1 - b.x0) * share, Math.max(...cats.map((c) => this.wide(c)))) + 1;
    const band = (b.y1 - b.y0) / Math.max(1, cats.length);
    const Y = (i: number) => b.y0 + (i + 0.5) * band;
    cats.forEach((c, i) => {
      const l = this.fold(c, w, FS, band > 30 ? 2 : 1);
      l.forEach((q, k) => this.t(b.x0, Y(i) + 4 + (k - (l.length - 1) / 2) * 14, q, { fill: INK }));
    });
    b.x0 += w + 12;
    return { Y, band };
  }
  none(s = "No figures to show") {
    this.t(this.w / 2, (this.box.y0 + this.box.y1) / 2, s, { a: "middle", fill: INK3 });
  }
}
type P = [number, number];
const through = (pts: (P | null)[]) => pts.map((p, i) => (p ? `${i && pts[i - 1] ? "L" : "M"}${f1(p[0])} ${f1(p[1])}` : "")).join("");
const reach = (l: (number | null)[], zero = true) => {
  const v = l.filter(isNum);
  let [lo, hi] = [Math.min(...v), Math.max(...v)];
  if (zero || lo < 0 || hi - lo > hi / 3) ((lo = Math.min(0, lo)), (hi = Math.max(0, hi)));
  return lo === hi ? ([lo, lo + 1] as const) : ([lo, hi] as const);
};
const vals = (s: Spec) => s.series.flatMap((q) => q.values);
/** Labels at the ends of lines, moved apart so none covers another. */
function spread<L extends { y: number }>(l: L[], gap: number, lo: number, hi: number): L[] {
  const o = [...l].sort((a, b) => a.y - b.y);
  for (let i = 1; i < o.length; i++) o[i].y = Math.max(o[i].y, o[i - 1].y + gap);
  if (o.length && o.at(-1)!.y > hi) {
    o.at(-1)!.y = hi;
    for (let i = o.length - 2; i >= 0; i--) o[i].y = Math.min(o[i].y, o[i + 1].y - gap);
  }
  if (o.length && o[0].y < lo) o[0].y = lo;
  return o;
}
const byRows = (per: number, extra: number, min = 200) => (n: number) => Math.max(min, extra + n * per);
const head = (s: Spec) => (s.title ? 30 : 0) + (s.subtitle ? 16 : 0) + (s.source ? 20 : 0);

// ---- compare ----
function columns(p: Pen, s: Spec) {
  const est = s.categories.map(isEstimate);
  const many = s.series.length > 1;
  const items: Parameters<Pen["legend"]>[0] = many ? s.series.map((q, i) => ({ name: q.name, c: p.c(i) })) : [];
  if (est.some(Boolean)) items.push({ name: "Estimate", c: many ? GREY : p.c(0), kind: "hatch" });
  p.legend(items);
  const n = s.categories.length;
  const [lo, hi] = reach(vals(s));
  p.under(s.categories, 0);
  const k = s.series.length;
  let V: (v: number) => number;
  const slim = (p.box.x1 - p.box.x0) / n / (k + 0.8);
  const said = s.labels && (k === 1 || vals(s).every((v) => v === null || p.wide(p.n(v), 11) < slim + 2)) && Math.max(...vals(s).filter(isNum).map((v) => p.wide(p.n(v), 11))) < ((p.box.x1 - p.box.x0) / n) * (k === 1 ? 1 : 9);
  if (said) {
    // every column carries its figure, so the scale is not needed
    p.box.y0 += 14;
    if (lo < 0) p.box.y1 -= 14;
    V = (v) => p.box.y1 - ((v - lo) / (hi - lo)) * (p.box.y1 - p.box.y0);
  } else V = p.values(lo, hi);
  const b = p.box;
  const band = (b.x1 - b.x0) / n;
  const bw = Math.min(k === 1 ? 64 : 40, (band * 0.72) / k);
  const X = (i: number) => b.x0 + (i + 0.5) * band;
  s.categories.forEach((_, i) =>
    s.series.forEach((q, j) => {
      const v = q.values[i];
      if (!isNum(v)) return;
      const x = X(i) - (k * bw) / 2 + j * bw + 1;
      p.bar(true, x, bw - 2, V(0), V(v), p.c(j), { hatch: est[i] });
      if (said) p.t(x + bw / 2 - 1, V(v) + (v < 0 ? 14 : -5), p.n(v), { a: "middle", size: k === 1 ? 12 : 11, bold: k === 1, fill: INK });
    }),
  );
  p.line(b.x0, V(0), b.x1, V(0), AXIS);
  p.names(s.categories, X, band);
}
/** Rows from the largest down. */
function ranked(s: Spec): Spec {
  const i = s.categories.map((_, k) => k).filter((k) => isNum(s.series[0].values[k])).sort((a, b) => s.series[0].values[b]! - s.series[0].values[a]!);
  return { ...s, categories: i.map((k) => s.categories[k]), series: s.series.map((q) => ({ ...q, values: i.map((k) => q.values[k]) })) };
}
function across(p: Pen, s: Spec, how: "bar" | "lollipop" | "gain") {
  const d = how === "gain" ? s : ranked(s);
  const v = d.series[0].values;
  const { Y, band } = p.rows(d.categories);
  const b = p.box;
  const [lo, hi] = reach(v);
  const room = (t: boolean) => Math.max(0, ...v.filter(isNum).filter((q) => q < 0 === t).map((q) => p.wide(p.n(q, { plus: how === "gain" }), FS, true))) + (how === "lollipop" ? 15 : 8);
  const [a, z] = [b.x0 + (lo < 0 ? room(true) : 0), b.x1 - room(false)];
  const V = (q: number) => a + ((q - lo) / (hi - lo)) * (z - a);
  const thick = Math.min(24, band * 0.66);
  v.forEach((q, i) => {
    if (!isNum(q)) return;
    const c = how === "gain" ? (q < 0 ? DOWN : UP) : p.c(0);
    if (how === "lollipop") (p.line(V(0), Y(i), V(q), Y(i), tint(c, 0.45), 3), p.dot(V(q), Y(i), Math.min(8, band * 0.3), c));
    else p.bar(false, Y(i) - thick / 2, thick, V(0), V(q), c);
    p.t(V(q) + (q < 0 ? -1 : 1) * (how === "lollipop" ? 13 : 7), Y(i) + 4, p.n(q, { plus: how === "gain" }), { a: q < 0 ? "end" : "start", bold: true, fill: INK });
  });
  p.line(V(0), b.y0, V(0), b.y1, AXIS);
}
function dumbbell(p: Pen, s: Spec) {
  const [A, B] = s.series;
  p.legend([{ name: A.name, c: GREY }, { name: B.name, c: p.c(0) }]);
  const { Y, band } = p.rows(s.categories);
  const b = p.box;
  const [lo, hi] = reach(vals(s), false);
  const m = Math.max(...vals(s).filter(isNum).map((v) => p.wide(p.n(v), 11))) + 12;
  const V = (v: number) => b.x0 + m + ((v - lo) / (hi - lo)) * (b.x1 - b.x0 - 2 * m);
  s.categories.forEach((_, i) => {
    const [u, w] = [A.values[i], B.values[i]];
    if (i) p.line(b.x0, Y(i) - band / 2, b.x1, Y(i) - band / 2);
    if (isNum(u) && isNum(w)) p.line(V(u), Y(i), V(w), Y(i), tint(p.c(0), 0.6), 5);
    const right = (w ?? 0) >= (u ?? 0);
    if (isNum(u)) (p.dot(V(u), Y(i), 7, GREY), p.t(V(u) + (right ? -12 : 12), Y(i) + 4, p.n(u), { a: right ? "end" : "start", size: 11, fill: INK3 }));
    if (isNum(w)) (p.dot(V(w), Y(i), 7, p.c(0)), p.t(V(w) + (right ? 12 : -12), Y(i) + 4, p.n(w), { a: right ? "start" : "end", size: 11, bold: true, fill: INK }));
  });
}
function target(p: Pen, s: Spec) {
  const [A, B] = s.series;
  p.legend([{ name: A.name, c: p.c(0) }, { name: B.name, c: INK, kind: "tick" }]);
  const { Y, band } = p.rows(s.categories);
  const b = p.box;
  const said = s.categories.map((_, i) => (isNum(A.values[i]) ? p.n(A.values[i]!) : "") + (isNum(A.values[i]) && B.values[i]! > 0 ? `  (${p.pct((A.values[i]! / B.values[i]!) * 100)})` : ""));
  const x1 = b.x1 - Math.max(...said.map((q) => p.wide(q, FS, true))) - 10;
  const [lo, hi] = reach(vals(s));
  const V = (v: number) => b.x0 + ((v - lo) / (hi - lo)) * (x1 - b.x0);
  const thick = Math.min(18, band * 0.5);
  s.categories.forEach((_, i) => {
    const [v, g] = [A.values[i], B.values[i]];
    p.rect(b.x0, Y(i) - thick / 2, x1 - b.x0, thick, TRACK, 4);
    if (isNum(v)) p.bar(false, Y(i) - thick / 2, thick, V(0), V(v), p.c(0));
    if (isNum(g)) (p.rect(V(g) - 2.5, Y(i) - thick / 2 - 5, 5, thick + 10, "#ffffff"), p.rect(V(g) - 1.5, Y(i) - thick / 2 - 4, 3, thick + 8, INK));
    p.t(b.x1, Y(i) + 4, said[i], { a: "end", bold: true, fill: INK });
  });
}
function progress(p: Pen, s: Spec) {
  const band = (p.box.y1 - p.box.y0) / s.categories.length;
  const b = p.box;
  s.categories.forEach((c, i) => {
    const v = s.series[0].values[i];
    const of = s.series[1]?.values[i];
    const y = b.y0 + i * band + (band - 30) / 2;
    const share = isNum(v) ? (s.series[1] ? (isNum(of) && of > 0 ? v / of : null) : v / 100) : null;
    const said = share === null ? "–" : s.series[1] ? `${p.n(v!)} of ${p.n(of!)}  ·  ${p.pct(share * 100)}` : p.pct(v!, p.dec);
    p.t(b.x1, y + 11, said, { a: "end", bold: true, fill: INK });
    p.t(b.x0, y + 11, p.fold(c, b.x1 - b.x0 - p.wide(said, FS, true) - 14)[0], { fill: INK });
    p.rect(b.x0, y + 19, b.x1 - b.x0, 10, TRACK, 5);
    if (share) p.rect(b.x0, y + 19, Math.max(10, Math.min(1, Math.max(0, share)) * (b.x1 - b.x0)), 10, p.c(0), 5);
  });
}
function butterfly(p: Pen, s: Spec) {
  const [A, B] = s.series;
  const b = p.box;
  const w = Math.min((b.x1 - b.x0) * 0.26, Math.max(...s.categories.map((c) => p.wide(c)))) + 24;
  const mid = (b.x0 + b.x1) / 2;
  p.t(mid - w / 2, b.y0 + 10, A.name, { a: "end", bold: true, fill: INK });
  p.t(mid + w / 2, b.y0 + 10, B.name, { bold: true, fill: INK });
  b.y0 += 20;
  const band = (b.y1 - b.y0) / s.categories.length;
  const hi = Math.max(1e-9, ...vals(s).filter(isNum).map(Math.abs));
  const room = Math.max(...vals(s).filter(isNum).map((v) => p.wide(p.n(v)))) + 8;
  const L = (v: number) => (Math.abs(v) / hi) * (mid - w / 2 - b.x0 - room);
  const thick = Math.min(24, band * 0.72);
  s.categories.forEach((c, i) => {
    const y = b.y0 + (i + 0.5) * band;
    p.t(mid, y + 4, p.fold(c, w - 12)[0], { a: "middle", fill: INK });
    const [u, v] = [A.values[i], B.values[i]];
    if (isNum(u)) (p.bar(false, y - thick / 2, thick, mid - w / 2, mid - w / 2 - L(u), p.c(0)), p.t(mid - w / 2 - L(u) - 6, y + 4, p.n(u), { a: "end" }));
    if (isNum(v)) (p.bar(false, y - thick / 2, thick, mid + w / 2, mid + w / 2 + L(v), p.c(1)), p.t(mid + w / 2 + L(v) + 6, y + 4, p.n(v)));
  });
}
function ranges(p: Pen, s: Spec) {
  const [A, B, M] = s.series;
  if (M) p.legend([{ name: `${A.name} to ${B.name}`, c: p.c(0) }, { name: M.name, c: p.c(1), kind: "tick" }]);
  const { Y, band } = p.rows(s.categories);
  const b = p.box;
  const [lo, hi] = reach(vals(s), false);
  const m = Math.max(...vals(s).filter(isNum).map((v) => p.wide(p.n(v)))) + 10;
  const V = (v: number) => b.x0 + m + ((v - lo) / (hi - lo)) * (b.x1 - b.x0 - 2 * m);
  const thick = Math.min(22, band * 0.6);
  // one mark for every row is a line down the whole chart
  const marks = new Set(M?.values.filter(isNum) ?? []);
  const same = marks.size === 1 && s.categories.length > 1 ? [...marks][0] : null;
  s.categories.forEach((_, i) => {
    const [u, v] = [A.values[i], B.values[i]];
    if (isNum(u) && isNum(v)) {
      const [l, r] = [Math.min(u, v), Math.max(u, v)];
      p.rect(V(l), Y(i) - thick / 2, Math.max(3, V(r) - V(l)), thick, p.c(0), 4);
      p.t(V(l) - 6, Y(i) + 4, p.n(l), { a: "end" });
      p.t(V(r) + 6, Y(i) + 4, p.n(r));
    }
    const q = M?.values[i];
    if (isNum(q) && same === null) (p.rect(V(q) - 2.5, Y(i) - thick / 2 - 4, 5, thick + 8, "#ffffff"), p.rect(V(q) - 1.5, Y(i) - thick / 2 - 4, 3, thick + 8, p.c(1)));
  });
  if (same !== null) (p.line(V(same), b.y0 - 4, V(same), b.y1, "#ffffff", 5), p.line(V(same), b.y0 - 4, V(same), b.y1, p.c(1), 2, "5 4"), p.t(V(same), b.y0 - 8, p.n(same), { a: "middle", bold: true, fill: INK }));
}
function boxes(p: Pen, s: Spec) {
  p.under(s.categories);
  const V = p.values(...reach(vals(s), false));
  const b = p.box;
  // the middle figure stands beside its box, where there is room before the next one
  const said = Math.max(0, ...(s.series[2]?.values ?? []).filter(isNum).map((v) => p.wide(p.n(v), 11, true))) + 10;
  const fits = s.labels && said < ((b.x1 - b.x0 - said) / s.categories.length) * 0.5;
  if (fits) b.x1 -= said / 2;
  const band = (b.x1 - b.x0) / s.categories.length;
  const bw = Math.min(56, band * 0.5);
  const X = (i: number) => b.x0 + (i + 0.5) * band;
  s.categories.forEach((_, i) => {
    const v = s.series.slice(0, 5).map((q) => q.values[i]);
    if (!v.every(isNum)) return;
    const [a, q1, m, q3, z] = [...(v as number[])].sort((x, y) => x - y);
    const x = X(i);
    p.line(x, V(a), x, V(z), p.c(0), 1.5);
    for (const e of [a, z]) p.line(x - bw / 4, V(e), x + bw / 4, V(e), p.c(0), 1.5);
    p.out.push(`<rect x="${f1(x - bw / 2)}" y="${f1(V(q3))}" width="${f1(bw)}" height="${f1(Math.max(1, V(q1) - V(q3)))}" rx="3" fill="${tint(p.c(0), 0.72)}" stroke="${p.c(0)}" stroke-width="1.5"/>`);
    p.line(x - bw / 2, V(m), x + bw / 2, V(m), p.c(0), 3);
    if (fits) p.t(x + bw / 2 + 5, V(m) + 4, p.n(m), { size: 11, bold: true, fill: INK });
  });
  p.names(s.categories, X, band);
}

// ---- over time ----
function lines(p: Pen, s: Spec) {
  const n = s.categories.length;
  const ends = s.series.map((q, j) => {
    let i = n - 1;
    while (i >= 0 && !isNum(q.values[i])) i--;
    return { j, i, v: i < 0 ? 0 : q.values[i]!, name: q.name, y: 0 };
  }).filter((e) => e.i >= 0);
  const side = Math.min((p.box.x1 - p.box.x0) * 0.3, Math.max(...ends.map((e) => Math.max(p.wide(e.name, FS, true), p.wide(p.n(e.v))))) + 19);
  p.under(s.categories, 44 + side);
  p.box.y0 += 6;
  p.box.x1 -= side;
  const V = p.values(...reach(vals(s), false));
  const b = p.box;
  const X = (i: number) => (n === 1 ? (b.x0 + b.x1) / 2 : b.x0 + 8 + (i / (n - 1)) * (b.x1 - b.x0 - 16));
  const est = s.categories.findIndex(isEstimate);
  s.series.forEach((q, j) => {
    const pts = q.values.map((v, i): P | null => (isNum(v) ? [X(i), V(v)] : null));
    const cut = est > 0 ? est : n;
    p.path(through(pts.slice(0, cut)), { stroke: p.c(j) });
    if (est > 0) p.path(through(pts.slice(est - 1)), { stroke: p.c(j), dash: "2 6" });
    if (n <= 12) pts.forEach((q) => q && p.dot(q[0], q[1], 4, p.c(j)));
    else pts.filter(Boolean).slice(-1).forEach((q) => p.dot(q![0], q![1], 4.5, p.c(j)));
  });
  for (const e of ends) e.y = V(e.v);
  for (const e of spread(ends, 30, b.y0 + 4, b.y1 - 8)) {
    const x = b.x1 + 10;
    p.rect(x - 1, e.y - 10, 3, 23, p.c(e.j), 1.5);
    p.t(x + 7, e.y, p.fold(e.name, side - 18, FS, 1, true)[0], { bold: true, fill: INK });
    p.t(x + 7, e.y + 13, p.n(e.v), { size: 11 });
  }
  p.names(s.categories, X, (b.x1 - b.x0) / n);
}
function area(p: Pen, s: Spec) {
  const v = s.series[0].values;
  const n = v.length;
  p.under(s.categories);
  p.box.y0 += 14;
  const [lo, hi] = reach(v, true);
  // room under the lowest point for its figure
  const V = p.values(lo < 0 ? lo * 1.1 : lo, hi);
  const b = p.box;
  const last = v.findLastIndex(isNum);
  b.x1 -= p.wide(p.n(v[last]!), FS, true) + 8;
  const X = (i: number) => (n === 1 ? (b.x0 + b.x1) / 2 : b.x0 + (i / (n - 1)) * (b.x1 - b.x0));
  const c = p.c(0);
  // each unbroken stretch is filled on its own: a gap stays a gap
  let run: P[] = [];
  const pts = v.map((q, i): P | null => (isNum(q) ? [X(i), V(q)] : null));
  for (const q of [...pts, null]) {
    if (q) run.push(q);
    else if (run.length) (p.path(`${through(run)}L${f1(run.at(-1)![0])} ${f1(V(0))}L${f1(run[0][0])} ${f1(V(0))}Z`, { fill: tint(c, 0.82) }), (run = []));
  }
  p.path(through(pts), { stroke: c, sw: 2.5 });
  p.line(b.x0, V(0), b.x1, V(0), AXIS);
  const known = v.map((q, i) => ({ q, i })).filter((e): e is { q: number; i: number } => isNum(e.q));
  const best = known.reduce((a, e) => (e.q > a.q ? e : a));
  const low = known.reduce((a, e) => (e.q < a.q ? e : a));
  for (const [e, up] of [[best, true], [low, false]] as const) {
    if (e.i === last || (best.i === low.i && !up) ) continue;
    const t = p.n(e.q);
    const half = p.wide(t, 11) / 2;
    p.dot(X(e.i), V(e.q), 4, c);
    p.t(Math.max(b.x0 + half, Math.min(b.x1 - half, X(e.i))), V(e.q) + (up ? -9 : V(e.q) + 17 > b.y1 ? -9 : 17), t, { a: "middle", size: 11, fill: INK });
  }
  p.dot(X(last), V(v[last]!), 5, c);
  p.t(X(last) + 9, V(v[last]!) + 4, p.n(v[last]!), { bold: true, fill: INK });
  p.names(s.categories, X, (b.x1 - b.x0) / n);
}
function columnsLine(p: Pen, s: Spec) {
  const [A, B] = s.series;
  const n = s.categories.length;
  p.under(s.categories, 0);
  const b = p.box;
  const band = (b.x1 - b.x0) / n;
  const X = (i: number) => b.x0 + (i + 0.5) * band;
  const own = (name: string) => /%|margin|rate|growth|yield/i.test(name);
  const places = (v: (number | null)[]) => Math.min(2, Math.max(0, ...v.filter(isNum).map((q) => (String(+q.toFixed(2)).split(".")[1] ?? "").length)));
  p.dec = Math.min(p.dec, places(A.values));
  const d = Math.min(1, Math.max(0, ...B.values.filter(isNum).map((v) => (String(+v.toFixed(1)).split(".")[1] ?? "").length)));
  const line = (v: number) => (own(B.name) ? p.pct(v, d) : sign(v) + say(v, d));
  // two plots, one above the other: two scales on one plot would mislead
  const cut = b.y0 + (b.y1 - b.y0) * 0.34;
  p.t(b.x0, b.y0 + 10, B.name, { bold: true, fill: INK });
  const [l0, l1] = reach(B.values, false);
  const [y0, y1] = [b.y0 + 34, cut - 8];
  const L = (v: number) => y1 - ((v - l0) / (l1 - l0)) * (y1 - y0);
  const pts = B.values.map((v, i): P | null => (isNum(v) ? [X(i), L(v)] : null));
  p.path(through(pts), { stroke: p.c(1) });
  pts.forEach((q, i) => q && (p.dot(q[0], q[1], 4, p.c(1)), (n <= 14 || i === n - 1 || !i) && p.t(q[0], q[1] - 9, line(B.values[i]!), { a: "middle", size: 11, fill: INK })));
  p.line(b.x0, cut + 6, b.x1, cut + 6);
  p.t(b.x0, cut + 24, A.name, { bold: true, fill: INK });
  const [lo, hi] = reach(A.values);
  const [c0, c1] = [cut + 46, b.y1 - (lo < 0 ? 14 : 0)];
  const C = (v: number) => c1 - ((v - lo) / (hi - lo)) * (c1 - c0);
  const bw = Math.min(56, band * 0.66);
  A.values.forEach((v, i) => {
    if (!isNum(v)) return;
    p.bar(true, X(i) - bw / 2, bw, C(0), C(v), p.c(0), { hatch: isEstimate(s.categories[i]) });
    if (p.wide(p.n(v), 11) < band + 2) p.t(X(i), C(v) + (v < 0 ? 13 : -5), p.n(v), { a: "middle", size: 11, bold: true, fill: INK });
  });
  p.line(b.x0, C(0), b.x1, C(0), AXIS);
  p.names(s.categories, X, band);
}
function forecast(p: Pen, s: Spec) {
  const [A, L, H, M] = s.series;
  const c = p.c(0);
  p.legend([{ name: A.name, c, kind: "line" }, { name: `${L.name} to ${H.name}`, c: tint(c, 0.7) }]);
  const n = s.categories.length;
  p.under(s.categories);
  const V = p.values(...reach(vals(s), false));
  const b = p.box;
  b.x1 -= Math.max(...[...L.values, ...H.values].filter(isNum).map((v) => p.wide(p.n(v), 11)), 0) + 6;
  const X = (i: number) => b.x0 + 8 + (i / Math.max(1, n - 1)) * (b.x1 - b.x0 - 16);
  const last = A.values.findLastIndex(isNum);
  const ahead = s.categories.map((_, i) => i).filter((i) => isNum(L.values[i]) && isNum(H.values[i]));
  if (ahead.length) {
    const from: P[] = last >= 0 && last < ahead[0] ? [[X(last), V(A.values[last]!)]] : [];
    const up = [...from, ...ahead.map((i): P => [X(i), V(H.values[i]!)])];
    const dn = [...ahead.map((i): P => [X(i), V(L.values[i]!)])].reverse();
    p.path(`${through([...up, ...dn])}Z`, { fill: tint(c, 0.7) });
    const mid = ahead.map((i): P => [X(i), V(M && isNum(M.values[i]) ? M.values[i]! : (L.values[i]! + H.values[i]!) / 2)]);
    p.path(through([...from, ...mid]), { stroke: c, dash: "2 6" });
    const e = ahead.at(-1)!;
    const lab = spread([{ y: V(H.values[e]!), v: H.values[e]! }, { y: V(L.values[e]!), v: L.values[e]! }], 14, b.y0, b.y1);
    for (const q of lab) p.t(X(e) + 8, q.y + 4, p.n(q.v), { size: 11, fill: INK });
  }
  const pts = A.values.map((v, i): P | null => (isNum(v) ? [X(i), V(v)] : null));
  p.path(through(pts), { stroke: c, sw: 2.5 });
  if (n <= 14) pts.forEach((q) => q && p.dot(q[0], q[1], 4, c));
  if (last >= 0) (p.dot(X(last), V(A.values[last]!), 5, c), p.t(X(last), V(A.values[last]!) - 11, p.n(A.values[last]!), { a: "middle", bold: true, fill: INK }));
  p.names(s.categories, X, (b.x1 - b.x0) / n);
}
function slope(p: Pen, s: Spec) {
  const [A, B] = s.series;
  const b = p.box;
  const said = (i: number, v: number, left: boolean) => (left ? `${s.categories[i]}  ${p.n(v)}` : `${p.n(v)}  ${s.categories[i]}`);
  const both = s.categories.map((_, i) => i).filter((i) => isNum(A.values[i]) && isNum(B.values[i]));
  if (!both.length) return p.none();
  const w = Math.min((b.x1 - b.x0) * 0.34, Math.max(...both.map((i) => p.wide(said(i, Math.max(A.values[i]!, B.values[i]!), true), FS, true))) + 22);
  const [x0, x1] = [b.x0 + w, b.x1 - w];
  p.t(x0, b.y0 + 10, A.name, { a: "middle", bold: true, fill: INK });
  p.t(x1, b.y0 + 10, B.name, { a: "middle", bold: true, fill: INK });
  b.y0 += 28;
  b.y1 -= 8;
  const all = both.flatMap((i) => [A.values[i]!, B.values[i]!]);
  const [lo, hi] = [Math.min(...all), Math.max(...all) === Math.min(...all) ? Math.min(...all) + 1 : Math.max(...all)];
  const V = (v: number) => b.y1 - ((v - lo) / (hi - lo)) * (b.y1 - b.y0);
  for (const x of [x0, x1]) p.line(x, b.y0 - 8, x, b.y1 + 8, GRID, 1.5);
  // the largest riser and the largest faller stand out
  const by = [...both].sort((i, j) => B.values[j]! - A.values[j]! - (B.values[i]! - A.values[i]!));
  const col = (i: number) => (both.length <= 4 ? p.c(both.indexOf(i)) : i === by[0] ? p.c(0) : i === by.at(-1) ? p.c(1) : GREY);
  for (const i of [...both].sort((a, z) => Number(col(a) !== GREY) - Number(col(z) !== GREY))) {
    p.path(through([[x0, V(A.values[i]!)], [x1, V(B.values[i]!)]]), { stroke: col(i), sw: 2.5 });
    p.dot(x0, V(A.values[i]!), 5, col(i));
    p.dot(x1, V(B.values[i]!), 5, col(i));
  }
  for (const [q, left] of [[A, true], [B, false]] as const)
    for (const e of spread(both.map((i) => ({ i, y: V(q.values[i]!) })), 16, b.y0 - 6, b.y1 + 6)) {
      const y = V(q.values[e.i]!);
      const k = left ? -1 : 1;
      const x = left ? x0 : x1;
      // a name moved aside keeps a line to its point
      if (Math.abs(e.y - y) > 3) p.path(`M${f1(x + k * 7)} ${f1(y)}L${f1(x + k * 17)} ${f1(e.y)}`, { stroke: AXIS, sw: 1 });
      p.t(x + k * 20, e.y + 4, p.fold(said(e.i, q.values[e.i]!, left), w - 20, FS, 1, col(e.i) !== GREY)[0], { a: left ? "end" : "start", bold: col(e.i) !== GREY, fill: col(e.i) === GREY ? INK2 : INK });
    }
}
function stacked(p: Pen, s: Spec) {
  p.legend(s.series.map((q, i) => ({ name: q.name, c: p.c(i) })));
  const n = s.categories.length;
  p.under(s.categories, 0);
  const b = p.box;
  const tot = s.categories.map((_, i) => ({ up: sum(s.series.map((q) => Math.max(0, q.values[i] ?? 0))), dn: sum(s.series.map((q) => Math.min(0, q.values[i] ?? 0))) }));
  const [lo, hi] = reach(tot.flatMap((t) => [t.up, t.dn]));
  b.y0 += 14;
  const V = (v: number) => b.y1 - ((v - lo) / (hi - lo)) * (b.y1 - b.y0);
  const band = (b.x1 - b.x0) / n;
  const bw = Math.min(72, band * 0.7);
  const X = (i: number) => b.x0 + (i + 0.5) * band;
  tot.forEach((t, i) => {
    let [u, d] = [0, 0];
    const top = s.series.findLastIndex((q) => (q.values[i] ?? 0) > 0);
    s.series.forEach((q, j) => {
      const v = q.values[i];
      if (!v) return;
      const from = v > 0 ? u : d;
      v > 0 ? (u += v) : (d += v);
      const [a, z] = [V(from), V(from + v)];
      const gap = from ? 1.5 : 0;
      p.bar(true, X(i) - bw / 2, bw, a + (v > 0 ? -gap : gap), z, p.c(j), { square: j !== top });
      if (s.labels && Math.abs(z - a) > 16 && p.wide(p.n(v), 11) < bw - 4) p.t(X(i), (a + z) / 2 + 4, p.n(v), { a: "middle", size: 11, fill: on(p.c(j)) });
    });
    if (t.up) p.t(X(i), V(t.up) - 6, p.n(t.up + t.dn), { a: "middle", bold: true, fill: INK });
  });
  p.line(b.x0, V(0), b.x1, V(0), AXIS);
  p.names(s.categories, X, band);
}
function multiples(p: Pen, s: Spec) {
  const k = s.series.length;
  const cols = k <= 3 ? k : k === 4 ? 2 : Math.min(4, Math.ceil(Math.sqrt(k)));
  const rows = Math.ceil(k / cols);
  const b = p.box;
  const [gw, gh] = [(b.x1 - b.x0 + 20) / cols, (b.y1 - b.y0 + 16) / rows];
  // one scale for all, so that the small charts can be compared
  const [lo, hi] = reach(vals(s), false);
  const n = s.categories.length;
  s.series.forEach((q, j) => {
    const [x0, y0] = [b.x0 + (j % cols) * gw, b.y0 + Math.floor(j / cols) * gh];
    const x1 = x0 + gw - 20;
    const last = q.values.findLastIndex(isNum);
    const end = last < 0 ? "" : p.n(q.values[last]!);
    p.t(x0, y0 + 11, p.fold(q.name, x1 - x0 - p.wide(end, FS, true) - 8, FS, 1, true)[0], { bold: true, fill: INK });
    p.t(x1, y0 + 11, end, { a: "end", bold: true, fill: INK });
    const [t, z] = [y0 + 24, y0 + gh - 34];
    const V = (v: number) => z - ((v - lo) / (hi - lo)) * (z - t);
    const X = (i: number) => x0 + (i / Math.max(1, n - 1)) * (x1 - x0 - 5);
    const pts = q.values.map((v, i): P | null => (isNum(v) ? [X(i), V(v)] : null));
    p.line(x0, V(Math.max(lo, 0)), x1, V(Math.max(lo, 0)), AXIS);
    if (!pts.some((r) => !r)) p.path(`${through(pts)}L${f1(X(n - 1))} ${f1(V(Math.max(lo, 0)))}L${f1(X(0))} ${f1(V(Math.max(lo, 0)))}Z`, { fill: tint(p.c(0), 0.85) });
    p.path(through(pts), { stroke: p.c(0) });
    if (last >= 0) p.dot(X(last), V(q.values[last]!), 4, p.c(0));
    p.t(x0, z + 15, s.categories[0], { size: 10.5, fill: INK3 });
    if (n > 1) p.t(x1, z + 15, s.categories[n - 1], { a: "end", size: 10.5, fill: INK3 });
  });
}
function candles(p: Pen, s: Spec) {
  const [O, H, L, C] = s.series;
  p.legend([{ name: "Closed higher", c: UP }, { name: "Closed lower", c: DOWN }]);
  p.under(s.categories);
  const all = vals(s).filter(isNum);
  const V = p.values(Math.min(...all), Math.max(...all));
  const b = p.box;
  const band = (b.x1 - b.x0) / s.categories.length;
  const bw = Math.max(2, Math.min(18, band * 0.62));
  const X = (i: number) => b.x0 + (i + 0.5) * band;
  s.categories.forEach((_, i) => {
    const [o, h, l, c] = [O, H, L, C].map((q) => q.values[i]);
    if (![o, h, l, c].every(isNum)) return;
    const k = c! >= o! ? UP : DOWN;
    p.line(X(i), V(h!), X(i), V(l!), k, 1.5);
    p.rect(X(i) - bw / 2, V(Math.max(o!, c!)), bw, Math.max(1.5, Math.abs(V(o!) - V(c!))), k, 1);
  });
  p.names(s.categories, X, band);
}
function plan(p: Pen, s: Spec) {
  const [A, B, D] = s.series;
  const known = s.categories.map((_, i) => i).filter((i) => isNum(A.values[i]) && isNum(B.values[i]));
  if (!known.length) return p.none("No dates to show");
  p.box.y0 += 20;
  const { Y, band } = p.rows(s.categories, 0.32);
  const b = p.box;
  const lo = Math.min(...known.map((i) => Math.min(A.values[i]!, B.values[i]!)));
  const hi = Math.max(...known.map((i) => Math.max(A.values[i]!, B.values[i]!))) + 1;
  // room for a milestone on the last day
  b.x1 -= 10;
  const V = (d: number) => b.x0 + ((d - lo) / (hi - lo)) * (b.x1 - b.x0);
  const months = (hi - lo) / 30.4;
  const step = [1, 3, 6, 12, 24, 60, 120].find((k) => months / k <= (b.x1 - b.x0) / 58) ?? 240;
  s.categories.forEach((_, i) => i % 2 === 0 && p.rect(p.m, Y(i) - band / 2, b.x1 - p.m, band, "#f7f9fb"));
  // the names were written before the stripes behind them
  const stripes = p.out.splice(p.out.length - Math.ceil(s.categories.length / 2));
  p.out.unshift(...stripes);
  if (months < 1.6) {
    for (let d = lo; d < hi; d += Math.max(1, Math.ceil((hi - lo) / 7))) (p.line(V(d), b.y0, V(d), b.y1), p.t(V(d) + 3, b.y0 - 7, `${new Date(d * DAY).getUTCDate()} ${MON[new Date(d * DAY).getUTCMonth()].replace(/^./, (c) => c.toUpperCase())}`, { size: 11, fill: INK3 }));
  } else {
    const t = new Date(lo * DAY);
    for (let y = t.getUTCFullYear(), m = Math.floor(t.getUTCMonth() / step) * step, first = true; ; m += step) {
      const d = Date.UTC(y, m, 1) / DAY;
      if (d >= hi) break;
      if (d < lo) continue;
      const q = new Date(d * DAY);
      p.line(V(d), b.y0, V(d), b.y1);
      const name = step >= 12 ? String(q.getUTCFullYear()) : MON[q.getUTCMonth()].replace(/^./, (c) => c.toUpperCase()) + (first || q.getUTCMonth() < step ? ` ${q.getUTCFullYear()}` : "");
      if (V(d) + 3 + p.wide(name, 11) <= b.x1) p.t(V(d) + 3, b.y0 - 7, name, { size: 11, fill: INK3 });
      first = false;
    }
  }
  const thick = Math.min(20, band * 0.62);
  for (const i of known) {
    const [a, z] = [Math.min(A.values[i]!, B.values[i]!), Math.max(A.values[i]!, B.values[i]!)];
    const w = V(z + 1) - V(a);
    if (z === a) {
      const [x, y, r] = [V(a), Y(i), thick / 2];
      p.path(`M${f1(x)} ${f1(y - r)}L${f1(x + r)} ${f1(y)}L${f1(x)} ${f1(y + r)}L${f1(x - r)} ${f1(y)}Z`, { fill: p.c(1) });
      continue;
    }
    const done = D && isNum(D.values[i]) ? Math.max(0, Math.min(100, D.values[i]!)) : null;
    p.rect(V(a), Y(i) - thick / 2, w, thick, done === null ? p.c(0) : tint(p.c(0), 0.65), 4);
    if (done) p.rect(V(a), Y(i) - thick / 2, (w * done) / 100, thick, p.c(0), 4);
    if (done !== null) {
      const l = `${Math.round(done)}%`;
      if (V(a) + w + p.wide(l, 11) + 8 < b.x1) p.t(V(a) + w + 6, Y(i) + 4, l, { size: 11 });
      else p.t(V(a) - 6, Y(i) + 4, l, { size: 11, a: "end" });
    }
  }
}

// ---- parts of a whole ----
/** No more than eight parts: the rest become "Other". */
function few(s: Spec): { name: string; v: number; c: number }[] {
  const all = s.categories.map((name, i) => ({ name, v: Math.max(0, s.series[0].values[i] ?? 0), c: i })).filter((e) => e.v > 0);
  if (all.length <= 8) return all;
  const o = [...all].sort((a, b) => b.v - a.v);
  return [...o.slice(0, 7).map((e, i) => ({ ...e, c: i })), { name: "Other", v: sum(o.slice(7).map((e) => e.v)), c: -1 }];
}
const share = (v: number, all: number) => (v / all) * 100;
function ring(p: Pen, s: Spec) {
  const l = few(s);
  const all = sum(l.map((e) => e.v));
  if (!all) return p.none();
  const b = p.box;
  const r = Math.min((b.y1 - b.y0) / 2, (b.x1 - b.x0) * 0.27);
  const [cx, cy] = [b.x0 + r + 4, (b.y0 + b.y1) / 2];
  const col = (e: { c: number }) => (e.c < 0 ? GREY : p.c(e.c));
  const inner = r * 0.64;
  let a = -Math.PI / 2;
  if (l.length === 1) p.out.push(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1((r + inner) / 2)}" fill="none" stroke="${col(l[0])}" stroke-width="${f1(r - inner)}"/>`);
  else
    for (const e of l) {
      const z = a + (e.v / all) * Math.PI * 2;
      const at = (q: number, t: number) => `${f1(cx + q * Math.cos(t))} ${f1(cy + q * Math.sin(t))}`;
      const big = z - a > Math.PI ? 1 : 0;
      p.path(`M${at(r, a)}A${f1(r)} ${f1(r)} 0 ${big} 1 ${at(r, z)}L${at(inner, z)}A${f1(inner)} ${f1(inner)} 0 ${big} 0 ${at(inner, a)}Z`, { fill: col(e), stroke: "#ffffff", sw: 2 });
      a = z;
    }
  const total = p.n(all);
  const size = Math.min(26, (inner * 1.6) / Math.max(1, p.wide(total, 1, true)));
  p.t(cx, cy + size * 0.2, total, { a: "middle", size: +size.toFixed(1), bold: true, fill: INK });
  p.t(cx, cy + size * 0.2 + 16, "Total", { a: "middle", size: 11, fill: INK3 });
  const x = cx + r + 28;
  const gap = Math.min(30, (b.y1 - b.y0) / l.length);
  const top = cy - (gap * l.length) / 2;
  const same = s.suffix.trim() === "%" && Math.abs(all - 100) < 0.5;
  const vw = same ? 0 : Math.max(...l.map((e) => p.wide(p.n(e.v))));
  l.forEach((e, i) => {
    const y = top + (i + 0.5) * gap;
    if (i) p.line(x, y - gap / 2, b.x1, y - gap / 2);
    p.rect(x, y - 5, 10, 10, col(e), 2);
    p.t(b.x1, y + 4, p.pct(share(e.v, all), 1), { a: "end", bold: true, fill: INK });
    if (!same) p.t(b.x1 - 52, y + 4, p.n(e.v), { a: "end", fill: INK3 });
    p.t(x + 17, y + 4, p.fold(e.name, b.x1 - 52 - vw - x - 27)[0], { fill: INK });
  });
}
function shareBars(p: Pen, s: Spec) {
  const one = s.series.length === 1;
  const names = one ? few(s) : s.series.map((q, i) => ({ name: q.name, v: 0, c: i }));
  const col = (e: { c: number }) => (e.c < 0 ? GREY : p.c(e.c));
  const rows = one ? [{ name: "", v: names.map((e) => e.v) }] : s.categories.map((name, i) => ({ name, v: s.series.map((q) => Math.max(0, q.values[i] ?? 0)) }));
  p.legend(names.map((e) => ({ name: e.name, c: col(e) })));
  const { Y, band } = one ? { Y: () => (p.box.y0 + p.box.y1) / 2, band: Math.min(80, p.box.y1 - p.box.y0) } : p.rows(rows.map((r) => r.name));
  const b = p.box;
  const thick = one ? Math.min(54, band) : Math.min(30, band * 0.7);
  rows.forEach((r, i) => {
    const all = sum(r.v);
    if (!all) return;
    let x = b.x0;
    r.v.forEach((v, j) => {
      const w = (v / all) * (b.x1 - b.x0);
      if (!w) return;
      p.rect(x, Y(i) - thick / 2, w - 2, thick, col(names[j]), 3);
      const t = p.pct(share(v, all));
      if (p.wide(t, one ? 14 : 11, true) < w - 8) p.t(x + (w - 2) / 2, Y(i) + (one ? 5 : 4), t, { a: "middle", size: one ? 14 : 11, bold: true, fill: on(col(names[j])) });
      x += w;
    });
  });
}
function treemap(p: Pen, s: Spec) {
  const l = s.categories.map((name, i) => ({ name, v: Math.max(0, s.series[0].values[i] ?? 0), c: p.c(i) })).filter((e) => e.v > 0).sort((a, b) => b.v - a.v);
  const all = sum(l.map((e) => e.v));
  if (!all) return p.none();
  // more parts than there are colours: one colour, stronger for more
  if (l.length > 8) l.forEach((e) => (e.c = tint(p.c(0), 0.75 * (1 - e.v / l[0].v))));
  const b = { ...p.box };
  const k = ((b.x1 - b.x0) * (b.y1 - b.y0)) / all;
  let rest = l;
  while (rest.length) {
    const side = Math.min(b.x1 - b.x0, b.y1 - b.y0);
    const worst = (q: typeof l) => {
      const t = sum(q.map((e) => e.v)) * k;
      return Math.max(...q.map((e) => Math.max((side * side * e.v * k) / (t * t), (t * t) / (side * side * e.v * k))));
    };
    let n = 1;
    while (n < rest.length && worst(rest.slice(0, n + 1)) <= worst(rest.slice(0, n))) n++;
    const row = rest.slice(0, n);
    const deep = (sum(row.map((e) => e.v)) * k) / side;
    const wide = b.x1 - b.x0 >= b.y1 - b.y0;
    let at = wide ? b.y0 : b.x0;
    for (const e of row) {
      const len = (e.v * k) / deep;
      const [x, y, w, h] = wide ? [b.x0, at, deep, len] : [at, b.y0, len, deep];
      at += len;
      p.rect(x, y, w - 2, h - 2, e.c, 3);
      if (w < 34 || h < 22) continue;
      const lines = p.fold(e.name, w - 16, FS, h > 58 ? 2 : 1, true);
      if (lines[0].length < 3 && e.name.length > 3) continue;
      lines.forEach((t, i) => p.t(x + 8, y + 17 + i * 14, t, { bold: true, fill: on(e.c) }));
      const more = s.suffix.trim() === "%" ? p.n(e.v) : `${p.n(e.v)}  ·  ${p.pct(share(e.v, all))}`;
      const said = p.wide(more, 11) < w - 14 ? more : p.wide(p.n(e.v), 11) < w - 14 ? p.n(e.v) : "";
      if (h > 24 + lines.length * 14) p.t(x + 8, y + 18 + lines.length * 14, said, { size: 11, fill: on(e.c) });
    }
    if (wide) b.x0 += deep;
    else b.y0 += deep;
    rest = rest.slice(n);
  }
}
function waffle(p: Pen, s: Spec) {
  const l = few(s);
  const all = sum(l.map((e) => e.v));
  if (!all) return p.none();
  const b = p.box;
  // a hundred squares shared out by largest remainder, so they always come to a hundred
  const want = l.map((e) => share(e.v, all));
  const got = want.map(Math.floor);
  const order = want.map((v, i) => ({ i, r: v - got[i] })).sort((x, y) => y.r - x.r);
  for (let left = 100 - sum(got), i = 0; left > 0; left--, i++) got[order[i % order.length].i]++;
  const side = Math.min(b.y1 - b.y0, (b.x1 - b.x0) * 0.5);
  const q = side / 10;
  const y0 = (b.y0 + b.y1 - side) / 2;
  const col = (e: { c: number }) => (e.c < 0 ? GREY : p.c(e.c));
  let n = 0;
  l.forEach((e, i) => {
    for (let k = 0; k < got[i]; k++, n++) p.rect(b.x0 + (n % 10) * q + 1.5, y0 + Math.floor(n / 10) * q + 1.5, q - 3, q - 3, col(e), 2.5);
  });
  const x = b.x0 + side + 28;
  const gap = Math.min(42, side / l.length);
  l.forEach((e, i) => {
    const y = (b.y0 + b.y1) / 2 - (gap * l.length) / 2 + (i + 0.5) * gap;
    const t = p.pct(want[i], want.some((v) => v % 1 > 0.05) ? 1 : 0);
    p.rect(x, y - 6, 12, 12, col(e), 2.5);
    p.t(x + 20, y + 5, t, { size: 15, bold: true, fill: INK });
    p.t(x + 78, y + 4, p.fold(e.name, b.x1 - x - 78)[0]);
  });
}
function funnel(p: Pen, s: Spec) {
  const v = s.series[0].values;
  const { Y, band } = p.rows(s.categories, 0.3);
  const b = p.box;
  const top = Math.max(1e-9, ...v.filter(isNum));
  const mid = (b.x0 + b.x1 - 64) / 2;
  const full = b.x1 - 64 - b.x0;
  const h = Math.min(46, band - 8);
  let before: number | null = null;
  v.forEach((q, i) => {
    if (!isNum(q)) return;
    const w = q > 0 ? Math.max(3, (q / top) * full) : 0;
    const c = tint(p.c(0), Math.min(0.55, i * 0.11));
    const t = p.n(q);
    p.rect(mid - w / 2, Y(i) - h / 2, w, h, c, 4);
    const fits = p.wide(t, 13, true) < w - 10;
    p.t(fits ? mid : mid + w / 2 + 6, Y(i) + 5, t, { a: fits ? "middle" : "start", size: 13, bold: true, fill: fits ? on(c) : INK });
    // the share of the step before that went on
    if (before) p.t(b.x1, Y(i) + 4, `▸ ${p.pct((q / before) * 100)}`, { a: "end", bold: true, fill: INK2 });
    before = q;
  });
}

// ---- flows and patterns ----
/** Where each step starts and ends. The first row, a row with no figure, and a row that says what the steps so far add up to are totals. */
export function steps(s: Spec) {
  let run = 0;
  const n = s.categories.length;
  const dated = /\b(19|20)\d\d\b/;
  return s.categories.map((name, i) => {
    const v = s.series[0].values[i] ?? null;
    const near = (share: number) => v !== null && Math.abs(v - run) <= Math.max(0.011, Math.abs(run) * share);
    const last = i === n - 1 && (near(0.05) || /\btotal\b/i.test(name) || (dated.test(name) && dated.test(s.categories[0])));
    const total = i === 0 || v === null || last || (near(0.002) && /\b(total|net|ebitda|ebit|profit|income|closing|ending|subtotal)\b/i.test(name));
    const from = total ? 0 : run;
    run = total ? (v ?? run) : run + v!;
    return { name, from, to: run, v: total ? run : v!, total };
  });
}
function waterfall(p: Pen, s: Spec) {
  const st = steps(s);
  p.legend([{ name: "Increase", c: UP }, { name: "Decrease", c: DOWN }, { name: "Total", c: p.c(0) }]);
  p.under(s.categories, 0);
  const b = p.box;
  const ends = st.flatMap((q) => [q.from, q.to]);
  const [lo, hi] = [Math.min(0, ...ends), Math.max(0, ...ends)];
  b.y0 += 14;
  if (lo < 0) b.y1 -= 14;
  const V = (v: number) => b.y1 - ((v - lo) / (hi - lo || 1)) * (b.y1 - b.y0);
  const band = (b.x1 - b.x0) / st.length;
  const bw = Math.min(70, band * 0.7);
  const X = (i: number) => b.x0 + (i + 0.5) * band;
  st.forEach((q, i) => {
    if (i < st.length - 1) p.line(X(i) + bw / 2, V(q.to), X(i + 1) - bw / 2, V(q.to), GREY, 1);
    const c = q.total ? p.c(0) : q.v < 0 ? DOWN : UP;
    if (q.total) p.bar(true, X(i) - bw / 2, bw, V(0), V(q.to), c);
    else p.rect(X(i) - bw / 2, Math.min(V(q.from), V(q.to)), bw, Math.max(2, Math.abs(V(q.from) - V(q.to))), c, 3);
    const under = q.total ? q.to < 0 : q.v < 0 && V(q.to) + 16 < p.base + 4;
    p.t(X(i), under ? V(q.to) + 14 : Math.min(V(q.from), V(q.to), q.total ? V(0) : 1e9) - 5, p.n(q.total ? q.to : q.v, { plus: !q.total }), { a: "middle", size: band < 54 ? 11 : 12, bold: true, fill: INK });
  });
  p.line(b.x0, V(0), b.x1, V(0), AXIS);
  p.names(s.categories, X, band);
}
function sankey(p: Pen, s: Spec) {
  const links = s.categories.map((c, i) => ({ q: c.split(/\s*(?:->|→|>)\s*/), v: s.series[0].values[i] })).filter((l) => l.q.length === 2 && l.q[0] && l.q[1] && l.q[0] !== l.q[1] && isNum(l.v) && l.v > 0).map((l) => ({ from: l.q[0], to: l.q[1], v: l.v! }));
  if (!links.length) return p.none('Name each row "From > To"');
  const names = [...new Set(links.flatMap((l) => [l.from, l.to]))];
  const level = new Map(names.map((n) => [n, 0]));
  for (let k = 0, moved = true; moved; k++) {
    if (k > names.length) return p.none("The flows go round in a circle");
    moved = false;
    for (const l of links) if (level.get(l.to)! < level.get(l.from)! + 1) (level.set(l.to, level.get(l.from)! + 1), (moved = true));
  }
  const last = Math.max(...level.values());
  const flow = (n: string, k: "from" | "to") => sum(links.filter((l) => l[k] === n).map((l) => l.v));
  const nodes = names.map((n, i) => ({ n, l: level.get(n)!, v: Math.max(flow(n, "from"), flow(n, "to")), c: i < 8 ? p.c(i) : GREY, y: 0, h: 0, out: 0, in: 0 }));
  const cols = Array.from({ length: last + 1 }, (_, l) => nodes.filter((q) => q.l === l));
  const b = p.box;
  const gap = 34;
  const label = (q: (typeof nodes)[0]) => Math.max(p.wide(q.n, FS, true), p.wide(p.n(q.v), 11));
  const side = Math.min((b.x1 - b.x0) * 0.26, Math.max(...cols[last].map(label)) + 10);
  const k = Math.min(...cols.map((c) => (b.y1 - b.y0 - 26 - gap * (c.length - 1)) / sum(c.map((q) => q.v))));
  if (!(k > 0)) return p.none("Too many flows to draw");
  const nw = 12;
  const X = (l: number) => b.x0 + (l / last) * (b.x1 - side - nw - b.x0);
  const at = new Map(nodes.map((q) => [q.n, q]));
  for (const c of cols) {
    // each stands level with where its flow comes from
    const mid = (q: (typeof nodes)[0]) => {
      const from = links.filter((l) => l.to === q.n);
      return from.length ? sum(from.map((l) => (at.get(l.from)!.y + at.get(l.from)!.h * 0.5) * l.v)) / sum(from.map((l) => l.v)) : 0;
    };
    const order = c[0].l ? c.map((q, i) => ({ q, i, m: mid(q) })).sort((x, y) => x.m - y.m || x.i - y.i).map((e) => e.q) : c;
    let y = b.y0 + 26 + (b.y1 - b.y0 - 26 - sum(c.map((q) => q.v * k)) - gap * (c.length - 1)) / 2;
    for (const q of order) ((q.y = y), (q.h = q.v * k), (y += q.h + gap));
  }
  const drawn = [...links].sort((x, y) => at.get(x.to)!.y - at.get(y.to)!.y);
  for (const l of drawn) {
    const [f, t] = [at.get(l.from)!, at.get(l.to)!];
    const h = l.v * k;
    const [x0, x1, y0, y1] = [X(f.l) + nw, X(t.l), f.y + f.out, t.y + t.in];
    f.out += h;
    t.in += h;
    const m = (x0 + x1) / 2;
    p.path(`M${f1(x0)} ${f1(y0)}C${f1(m)} ${f1(y0)} ${f1(m)} ${f1(y1)} ${f1(x1)} ${f1(y1)}V${f1(y1 + h)}C${f1(m)} ${f1(y1 + h)} ${f1(m)} ${f1(y0 + h)} ${f1(x0)} ${f1(y0 + h)}Z`, { fill: t.c, op: 0.28 });
  }
  for (const q of nodes) {
    p.rect(X(q.l), q.y, nw, Math.max(2, q.h), q.c, 2);
    const room = (q.l === last ? side - 8 : (b.x1 - side - b.x0) / last - 8);
    const mid = Math.min(q.y + q.h / 2, b.y1 - 15);
    // the last ones are named beside them, the others above
    if (q.l === last) (p.t(X(q.l) + nw + 7, mid - 2, p.fold(q.n, room, FS, 1, true)[0], { bold: true, fill: INK }), p.t(X(q.l) + nw + 7, mid + 12, p.n(q.v), { size: 11 }));
    else (p.t(X(q.l), q.y - 17, p.fold(q.n, room, FS, 1, true)[0], { bold: true, fill: INK }), p.t(X(q.l), q.y - 4, p.n(q.v), { size: 11 }));
  }
}
function heatmap(p: Pen, s: Spec) {
  const all = vals(s).filter(isNum);
  const hi = Math.max(1e-9, ...all.map(Math.abs));
  const lo = Math.min(...all);
  p.box.y0 += 20;
  const { Y, band } = p.rows(s.categories, 0.26);
  const b = p.box;
  const w = (b.x1 - b.x0) / s.series.length;
  // tones of one colour, or red through grey to blue when some are below zero
  const col = (v: number) => (lo < 0 ? mix("#f3f4f6", v < 0 ? "#c93636" : "#0067a2", Math.min(1, Math.abs(v) / hi) ** 0.8 * 0.92) : mix(tint(p.c(0), 0.92), p.c(0), all.length > 1 && hi > lo ? (v - lo) / (hi - lo) : 1));
  const plain = Math.max(...all.map((v) => p.wide(p.n(v), 11))) > w - 6;
  s.series.forEach((q, j) => {
    p.t(b.x0 + (j + 0.5) * w, b.y0 - 7, p.fold(q.name, w - 2, 11)[0], { a: "middle", size: 11, fill: INK3 });
    q.values.forEach((v, i) => {
      const c = isNum(v) ? col(v) : "#ffffff";
      p.rect(b.x0 + j * w + 1, Y(i) - band / 2 + 1, w - 2, band - 2, c, 3);
      const t = isNum(v) ? (plain ? sign(v) + say(v, p.wide(sign(v) + say(v, p.dec), 11) < w - 4 ? p.dec : 0) : p.n(v)) : "–";
      if (band > 13) p.t(b.x0 + (j + 0.5) * w, Y(i) + 4, p.wide(t, 11) < w ? t : "", { a: "middle", size: 11, fill: isNum(v) ? on(c) : INK3 });
    });
  });
}
function histogram(p: Pen, s: Spec) {
  const v = vals(s).filter(isNum).sort((a, b) => a - b);
  const want = Math.max(4, Math.min(16, Math.ceil(Math.sqrt(v.length) * 1.4)));
  const edges = ticks(v[0], v.at(-1)! === v[0] ? v[0] + 1 : v.at(-1)!, want);
  const count = edges.slice(1).map((e, i) => v.filter((q) => q >= edges[i] && (q < e || (i === edges.length - 2 && q <= e))).length);
  const mean = sum(v) / v.length;
  const mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  p.box.y1 -= 20;
  p.box.y0 += 34;
  const V = p.values(0, Math.max(...count), { say: (q) => (q % 1 ? "" : String(q)) });
  const b = p.box;
  const X = (q: number) => b.x0 + ((q - edges[0]) / (edges.at(-1)! - edges[0])) * (b.x1 - b.x0);
  count.forEach((n, i) => p.bar(true, X(edges[i]) + 1, X(edges[i + 1]) - X(edges[i]) - 2, V(0), V(n), p.c(0)));
  p.line(b.x0, V(0), b.x1, V(0), AXIS);
  const d = Math.min(2, Math.max(...edges.map((e) => (String(+e.toFixed(2)).split(".")[1] ?? "").length)));
  const every = Math.ceil((Math.max(...edges.map((e) => p.wide(p.n(e, { dec: d }), 11))) + 8) / (X(edges[1]) - X(edges[0])));
  edges.forEach((e, i) => i % every === 0 && p.t(X(e), b.y1 + 16, p.n(e, { dec: d }), { a: i === 0 ? "start" : i === edges.length - 1 ? "end" : "middle", size: 11, fill: INK3 }));
  // the average and the middle value, their names on lines of their own
  for (const [q, l, y, c] of [[mean, "Average", b.y0 - 22, p.c(1)], [mid, "Median", b.y0 - 7, INK]] as const) {
    p.line(X(q), y + 3, X(q), b.y1, "#ffffff", 4);
    p.line(X(q), y + 3, X(q), b.y1, c, 1.75, "5 4");
    const t = `${l} ${p.n(q, { dec: Math.max(p.dec, 1) })}`;
    const left = X(q) + p.wide(t, 11, true) + 6 > b.x1;
    p.t(X(q) + (left ? -5 : 5), y + 6, t, { size: 11, bold: true, fill: INK, a: left ? "end" : "start" });
  }
}
function bubble(p: Pen, s: Spec) {
  const [A, B, Z] = s.series;
  const l = s.categories.map((name, i) => ({ name, x: A.values[i], y: B.values[i], z: Z?.values[i] ?? null, i })).filter((e): e is { name: string; x: number; y: number; z: number | null; i: number } => isNum(e.x) && isNum(e.y));
  if (!l.length) return p.none();
  p.t(p.box.x0, p.box.y0 + 10, `${B.name}${Z ? `   (size: ${Z.name})` : ""}`, { size: 11, fill: INK3 });
  p.box.y0 += 20;
  p.box.y1 -= 34;
  const pad = (v: number[]): [number, number] => {
    const [a, z] = [Math.min(...v), Math.max(...v)];
    const m = (z - a || Math.abs(z) || 1) * 0.12;
    return [a >= 0 && a - m < (z - a) * 0.25 ? 0 : a - m, z + m];
  };
  const bare = (v: number) => sign(v) + say(v, Math.min(2, (String(+v.toFixed(2)).split(".")[1] ?? "").length));
  const V = p.values(...pad(l.map((e) => e.y)), { say: bare });
  const b = p.box;
  const xt = ticks(...pad(l.map((e) => e.x)), 6);
  const X = (v: number) => b.x0 + ((v - xt[0]) / (xt.at(-1)! - xt[0])) * (b.x1 - b.x0);
  for (const v of xt) (p.line(X(v), b.y0, X(v), b.y1), p.t(X(v), b.y1 + 16, bare(v), { a: v === xt.at(-1) ? "end" : "middle", size: 11, fill: INK3 }));
  p.t(b.x1, b.y1 + 32, A.name, { a: "end", size: 11, fill: INK3 });
  const top = Math.max(1e-9, ...l.map((e) => e.z ?? 0));
  const R = (z: number | null) => (Z ? Math.max(4, Math.sqrt(Math.max(0, z ?? 0) / top) * 34) : 6);
  const o = [...l].sort((x, y) => R(y.z) - R(x.z));
  for (const e of o) p.out.push(`<circle cx="${f1(X(e.x))}" cy="${f1(V(e.y))}" r="${f1(R(e.z))}" fill="${p.c(0)}" fill-opacity="0.6" stroke="#ffffff" stroke-width="1.5"/>`);
  // a name goes inside its bubble, or beside it where there is room
  const taken: [number, number, number, number][] = o.map((e) => [X(e.x), V(e.y), R(e.z)]).map(([x, y, r]) => [x - r * 0.85, y - r * 0.85, x + r * 0.85, y + r * 0.85]);
  for (const e of o) {
    const w = p.wide(e.name, 11, true);
    const [x, y, r] = [X(e.x), V(e.y), R(e.z)];
    if (w < r * 2 - 6) {
      p.t(x, y + 4, e.name, { a: "middle", size: 11, bold: true, fill: INK });
      taken.push([x - w / 2, y - 7, x + w / 2, y + 7]);
      continue;
    }
    const spots: [number, number, "start" | "end" | "middle"][] = [[x + r + 4, y + 4, "start"], [x - r - 4, y + 4, "end"], [x, y - r - 5, "middle"], [x, y + r + 13, "middle"], ...[20, 34, 48].flatMap((k): [number, number, "start" | "end"][] => [[x + r + 4, y - k, "start"], [x + r + 4, y + k, "start"], [x - r - 4, y - k, "end"], [x - r - 4, y + k, "end"]])];
    let put = false;
    for (const [tx, ty, a] of spots) {
      const l0 = a === "start" ? tx : a === "end" ? tx - w : tx - w / 2;
      const q: [number, number, number, number] = [l0, ty - 10, l0 + w, ty + 3];
      if (q[0] < b.x0 || q[2] > this_w(p) || q[1] < b.y0 - 6 || taken.some((t) => q[0] < t[2] && q[2] > t[0] && q[1] < t[3] && q[3] > t[1])) continue;
      taken.push(q);
      if (Math.abs(ty - y) > r + 14 || (a !== "middle" && Math.abs(ty - y) > 6)) p.line(x, y, a === "start" ? tx - 2 : a === "end" ? tx + 2 : tx, ty - 4, INK3, 0.75);
      p.t(tx, ty, e.name, { a, size: 11, bold: true, fill: INK });
      put = true;
      break;
    }
    if (!put) p.t(x, y + 4, p.fold(e.name, 90, 11, 1, true)[0], { a: "middle", size: 11, bold: true, fill: INK });
  }
}
const this_w = (p: Pen) => p.w - 2;

// ---- key figures ----
function figures(p: Pen, s: Spec) {
  const n = s.categories.length;
  const cols = n <= 4 ? n : n <= 6 ? 3 : 4;
  const b = p.box;
  const rows = Math.ceil(n / cols);
  const [w, h] = [(b.x1 - b.x0 + 12) / cols, (b.y1 - b.y0 + 12) / rows];
  s.categories.forEach((c, i) => {
    const v = s.series[0].values[i];
    const was = s.series[1]?.values[i];
    const [x, y] = [b.x0 + (i % cols) * w, b.y0 + Math.floor(i / cols) * h];
    p.rect(x, y, w - 12, h - 12, "#f4f7fa", 5);
    p.rect(x, y, 4, h - 12, p.c(0), 2);
    // a figure that came with its unit in the name wears it: "Revenue ($M)", "Gross margin (%)"
    const u = c.match(/^(.*?)\s*\(([^)]*)\)$/);
    const unit = u?.[2] ?? "";
    const pre = /^[$€£₪]/.test(unit) ? unit[0] : "";
    const post = pre ? unit.slice(1) : /^(%|x|[KMB]n?|bps)$/i.test(unit) ? unit : "";
    const name = pre || post ? u![1] : c;
    const dec = isNum(v) ? Math.min(2, (String(+v.toFixed(2)).split(".")[1] ?? "").length) : 0;
    const said = !isNum(v) ? "–" : pre || post ? sign(v) + pre + say(v, dec) + post : p.n(v, { dec });
    const cy = y + (h - 12) / 2;
    p.t(x + 16, cy - 20, p.fold(name, w - 40)[0], { fill: INK3 });
    p.t(x + 16, cy + 10, said, { size: Math.min(26, (26 * (w - 40)) / Math.max(1, p.wide(said, 26, true))), bold: true, fill: INK });
    if (!isNum(v) || !isNum(was)) return;
    const pts = post === "%" || (!u && s.suffix === "%");
    // a percentage says nothing when the figure crossed zero: the difference itself does
    const crossed = !pts && (was === 0 || v < 0 !== was < 0 || was < 0);
    const d = pts || crossed ? v - was : ((v - was) / was) * 100;
    const flat = Math.abs(d) < (crossed ? 1e-9 : 0.05);
    const by = crossed ? (pre || post ? pre + say(d, 2) + post : p.n(Math.abs(d))) : say(d, 1) + (pts ? " pts" : "%");
    const t = flat ? "No change" : `${d > 0 ? "▲ +" : "▼ −"}${by}`;
    // a cost that fell is good news
    const good = d > 0 !== /\b(costs?|expenses?|loss(es)?|debt|churn|tax(es)?|complaints?|defects?)\b/i.test(name);
    p.t(x + 16, cy + 30, p.fold(`${t} from ${s.series[1].name}`, w - 34, 11)[0], { size: 11, bold: true, fill: flat ? INK3 : good ? "#0a7f3a" : "#c13737" });
  });
}

const Y5 = ["2022", "2023", "2024", "2025", "2026E"];
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const day = (t: string, end = false) => readDate(t, end)!;
export const DESIGNS: Design[] = [
  { id: "columns", name: "Columns with values", group: "Compare", row: "Period", hint: "One row for each period. A period ending in E, such as 2027E, is hatched as an estimate.", sample: { categories: Y5, series: [["Revenue", [321, 315, 429, 495, 560]]], prefix: "$", suffix: "M" }, draw: columns },
  { id: "ranked", name: "Ranked bars", group: "Compare", row: "Name", hint: "One row for each name. They are put in order, largest first.", sample: { categories: ["United States", "Taiwan", "South Korea", "China", "Europe", "Japan"], series: [["Sales", [184, 141, 96, 88, 41, 27]]] }, tall: (n, _w, s) => byRows(32, head(s) + 30, 150)(n), draw: (p, s) => across(p, s, "bar") },
  { id: "lollipop", name: "Lollipop", group: "Compare", row: "Name", hint: "One row for each name. They are put in order, largest first.", sample: { categories: ["Quality", "Price", "Service", "Delivery", "Support"], series: [["Score", [9.1, 8.4, 7.9, 6.2, 5.8]]] }, tall: (n, _w, s) => byRows(34, head(s) + 30, 150)(n), draw: (p, s) => across(p, s, "lollipop") },
  { id: "gains", name: "Gains and losses", group: "Compare", row: "Name", hint: "Gains are green and losses red.", sample: { categories: ["Technology", "Health care", "Energy", "Utilities", "Real estate"], series: [["Return", [18.4, 7.2, -3.1, 2.6, -8.9]]], suffix: "%" }, tall: (n, _w, s) => byRows(32, head(s) + 30, 150)(n), draw: (p, s) => across(p, s, "gain") },
  { id: "dumbbell", name: "Before and after", group: "Compare", row: "Name", hint: "Two columns: the figure before and the figure after.", min: 2, sample: { categories: ["North America", "Europe", "Asia", "Latin America"], series: [["2024", [42, 31, 38, 22]], ["2026", [58, 36, 61, 19]]] }, tall: (n, _w, s) => byRows(38, head(s) + 56, 170)(n), draw: dumbbell },
  { id: "target", name: "Actual and target", group: "Compare", row: "Name", hint: "Two columns: the actual figure and the target.", min: 2, sample: { categories: ["Q1", "Q2", "Q3", "Q4"], series: [["Actual", [112, 118, 104, 131]], ["Target", [108, 120, 122, 125]]] }, tall: (n, _w, s) => byRows(38, head(s) + 56, 170)(n), draw: target },
  { id: "progress", name: "Progress bars", group: "Compare", row: "Name", hint: "One column of percentages, or two columns: how much is done, and out of how much.", sample: { categories: ["Phase 1", "Phase 2", "Phase 3"], series: [["Done", [100, 65, 20]]] }, tall: (n, _w, s) => byRows(46, head(s) + 26, 120)(n), draw: progress },
  { id: "butterfly", name: "Back to back", group: "Compare", row: "Name", hint: "Two columns, drawn to the left and to the right.", min: 2, sample: { categories: ["18–29", "30–44", "45–59", "60–74", "75+"], series: [["Buyers", [14, 31, 38, 26, 9]], ["Sellers", [8, 22, 34, 33, 17]]] }, tall: (n, _w, s) => byRows(32, head(s) + 50, 160)(n), draw: butterfly },
  { id: "ranges", name: "Low to high ranges", group: "Compare", row: "Name", hint: "The low and the high of each row. A third column marks a point, such as today's price.", min: 2, sample: { categories: ["Peer multiples", "Past deals", "Discounted cash flow", "52-week range"], series: [["Low", [84, 92, 88, 71]], ["High", [118, 131, 142, 126]], ["Share price", [108, 108, 108, 108]]], prefix: "$" }, tall: (n, _w, s) => byRows(38, head(s) + 66, 170)(n), draw: ranges },
  { id: "box", name: "Box plot", group: "Compare", row: "Group", hint: "Five columns: lowest, lower quarter, median, upper quarter, highest.", min: 5, sample: { categories: ["Team A", "Team B", "Team C", "Team D"], series: [["Lowest", [12, 20, 8, 25]], ["Lower quarter", [24, 31, 19, 38]], ["Median", [35, 38, 27, 47]], ["Upper quarter", [44, 49, 36, 55]], ["Highest", [58, 66, 52, 71]]] }, draw: boxes },
  { id: "lines", name: "Lines with names", group: "Over time", row: "Period", hint: "One column for each line. Each line is named at its end. Periods ending in E are dotted.", sample: { categories: ["2021", "2022", "2023", "2024", "2025", "2026"], series: [["Portfolio", [100, 94, 121, 148, 171, 204]], ["S&P 500", [100, 82, 103, 129, 146, 163]]] }, draw: lines },
  { id: "shaded", name: "Shaded area", group: "Over time", row: "Period", hint: "One column of figures. The highest, lowest and latest are labelled.", sample: { categories: MONTHS, series: [["Price", [62, 68, 65, 74, 81, 77, 84, 92, 88, 97, 104, 101]]] }, draw: area },
  { id: "forecast", name: "Forecast range", group: "Over time", row: "Period", hint: "Actual figures for the past, then a low and a high for each period to come. Leave the other cells empty.", min: 3, sample: { categories: ["2023", "2024", "2025", "2026", "2027", "2028"], series: [["Actual", [315, 429, 495, 552, null, null]], ["Low", [null, null, null, null, 580, 600]], ["High", [null, null, null, null, 660, 780]]] }, draw: forecast },
  { id: "columnsLine", name: "Columns and a line", group: "Over time", row: "Period", hint: "Two columns: the first is drawn as columns, the second as a line above them, such as revenue and margin.", min: 2, sample: { categories: Y5, series: [["Revenue ($M)", [321, 315, 429, 495, 560]], ["Gross margin (%)", [50.1, 48.2, 50.4, 51.3, 52]]] }, tall: (_n, w) => w * 0.62, draw: columnsLine },
  { id: "stacked", name: "Stacked with totals", group: "Over time", row: "Period", hint: "One column for each part. The total stands on top.", sample: { categories: ["2023", "2024", "2025", "2026"], series: [["Products", [180, 240, 275, 310]], ["Services", [74, 96, 128, 151]], ["Licences", [31, 38, 52, 60]]] }, draw: stacked },
  { id: "slope", name: "Slope", group: "Over time", row: "Name", hint: "Two columns: the start and the end. The largest rise and the largest fall stand out.", min: 2, sample: { categories: ["Alpha", "Bravo", "Charlie", "Delta", "Echo"], series: [["2024", [28, 24, 19, 15, 9]], ["2026", [31, 17, 21, 26, 11]]], suffix: "%" }, tall: (n, w, s) => Math.max(w * 0.5, head(s) + 60 + n * 22), draw: slope },
  { id: "multiples", name: "Small charts", group: "Over time", row: "Period", hint: "One small chart for each column, all on the same scale.", sample: { categories: ["2021", "2022", "2023", "2024", "2025", "2026"], series: [["Israel", [20, 24, 31, 35, 41, 48]], ["Germany", [30, 29, 33, 31, 35, 38]], ["Taiwan", [18, 26, 25, 39, 52, 61]], ["Japan", [27, 25, 22, 24, 21, 19]]] }, tall: (_n, w, s) => { const k = s.series.length; const c = k <= 3 ? k : k === 4 ? 2 : Math.min(4, Math.ceil(Math.sqrt(k))); return head(s) + 26 + Math.ceil(k / c) * Math.max(130, Math.min(170, (w / c) * 0.62)); }, draw: multiples },
  { id: "candles", name: "Share price (candles)", group: "Over time", row: "Date", hint: "Four columns: open, high, low, close.", min: 4, sample: { categories: ["1 Dec", "2 Dec", "3 Dec", "4 Dec", "7 Dec", "8 Dec", "9 Dec", "10 Dec", "11 Dec", "14 Dec"], series: [["Open", [101, 103, 106, 104, 108, 112, 110, 107, 109, 113]], ["High", [104, 108, 108, 109, 114, 114, 112, 111, 115, 118]], ["Low", [99, 102, 102, 103, 107, 108, 105, 106, 108, 112]], ["Close", [103, 106, 104, 108, 112, 110, 107, 109, 113, 117]]] }, draw: candles },
  { id: "plan", name: "Project plan", group: "Over time", row: "Task", hint: "Start and end dates, such as 2027-01-15 or Jan 2027. A third column shows the percentage done. The same start and end is a milestone.", min: 2, dates: true, sample: { categories: ["Research", "Design", "Build", "Testing", "Launch"], series: [["Start", [day("Jan 2027"), day("Feb 2027"), day("Mar 2027"), day("Jun 2027"), day("2027-08-02")]], ["End", [day("Feb 2027", true), day("Mar 2027", true), day("Jun 2027", true), day("Jul 2027", true), day("2027-08-02")]], ["Done (%)", [100, 60, 25, 0, null]]] }, tall: (n, _w, s) => byRows(34, head(s) + 50, 160)(n), draw: plan },
  { id: "ring", name: "Ring with total", group: "Parts of a whole", row: "Part", hint: "One row for each part. After eight, the smallest are added up as Other.", sample: { categories: ["Advanced packaging", "Compound semis", "Front end", "Memory", "Other"], series: [["Revenue", [228, 104, 78, 62, 23]]], prefix: "$", suffix: "M" }, tall: (n, w, s) => Math.max(w * 0.38, 150) + head(s) * 0.7 + (n > 6 ? 30 : 0), draw: ring },
  { id: "share", name: "Share bar", group: "Parts of a whole", row: "Part", hint: "One column: the rows are the parts of one bar. Several columns: one bar for each row, the columns its parts.", sample: { categories: ["2024", "2025", "2026"], series: [["Institutions", [61, 64, 68]], ["Insiders", [22, 20, 17]], ["Public", [17, 16, 15]]] }, tall: (n, _w, s) => (s.series.length === 1 ? head(s) + 120 : byRows(40, head(s) + 56, 130)(n)), draw: shareBars },
  { id: "treemap", name: "Treemap", group: "Parts of a whole", row: "Part", hint: "One row for each part. The larger the figure, the larger the block.", sample: { categories: ["Technology", "Health care", "Financials", "Consumer", "Industrials", "Energy", "Utilities"], series: [["Weight", [31, 17, 15, 13, 11, 8, 5]]], suffix: "%" }, draw: treemap },
  { id: "waffle", name: "Hundred squares", group: "Parts of a whole", row: "Part", hint: "One row for each part, shown as squares out of a hundred.", sample: { categories: ["Agree", "Not sure", "Disagree"], series: [["Answers", [62, 23, 15]]] }, tall: (_n, w, s) => w * 0.4 + head(s), draw: waffle },
  { id: "funnel", name: "Funnel", group: "Parts of a whole", row: "Stage", hint: "One row for each stage, in order. The share that went on to each stage is at the right.", sample: { categories: ["Contacted", "Replied", "Met", "Invested"], series: [["Investors", [420, 186, 74, 21]]] }, tall: (n, _w, s) => byRows(54, head(s) + 26, 170)(n), draw: funnel },
  { id: "waterfall", name: "Waterfall (bridge)", group: "Flows and patterns", row: "Step", hint: "The first row is where it starts, then each rise or fall. Leave a figure empty, such as the last, and it is added up.", sample: { categories: ["2025", "Volume", "Price", "Costs", "Currency", "2026"], series: [["Profit", [120, 34, 18, -22, -6, null]]] }, draw: waterfall },
  { id: "sankey", name: "Flow (Sankey)", group: "Flows and patterns", row: "From > To", hint: "Name each row From > To, such as Revenue > Gross profit.", sample: { categories: ["Products > Revenue", "Services > Revenue", "Revenue > Gross profit", "Revenue > Cost of sales", "Gross profit > Operating profit", "Gross profit > R&D", "Gross profit > Sales and admin"], series: [["$M", [365, 130, 254, 241, 131, 52, 71]]] }, tall: (_n, w) => w * 0.6, draw: sankey },
  { id: "heatmap", name: "Heat map", group: "Flows and patterns", row: "Row", hint: "A table coloured by its figures, such as returns by month. Figures below zero are red.", sample: { categories: ["2024", "2025", "2026"], series: [["Q1", [4.2, 1.6, 6.1]], ["Q2", [-1.8, 5.4, 2.7]], ["Q3", [2.9, -3.2, 7.5]], ["Q4", [6.6, 3.3, -0.6]]], suffix: "%" }, tall: (n, _w, s) => byRows(30, head(s) + 48, 120)(n), draw: heatmap },
  { id: "histogram", name: "Histogram", group: "Flows and patterns", row: "Item", hint: "One row for each measurement. They are counted into bands, with the average and the median marked.", sample: { categories: Array.from({ length: 30 }, (_, i) => String(i + 1)), series: [["Return", [-6, -4, -3, -2, -2, -1, -1, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 12]]], suffix: "%" }, draw: histogram },
  { id: "bubble", name: "Bubbles", group: "Flows and patterns", row: "Name", hint: "Two columns place each bubble across and up. A third sets its size.", min: 2, sample: { categories: ["Alpha", "Bravo", "Charlie", "Delta", "Echo"], series: [["Growth (%)", [8, 14, 22, 31, 18]], ["Margin (%)", [38, 24, 46, 33, 52]], ["Revenue ($M)", [210, 90, 495, 160, 60]]] }, tall: (_n, w) => w * 0.62, draw: bubble },
  { id: "figures", name: "Key figures", group: "Key figures", row: "Figure (unit)", hint: "One row for each figure, with its unit in the name, such as Revenue ($M). A second column holds the earlier figure, to show the change.", sample: { categories: ["Revenue ($M)", "Gross margin (%)", "Earnings per share ($)"], series: [["2026", [560, 52, 3.41]], ["2025", [495, 51.3, 2.98]]] }, tall: (n, _w, s) => head(s) + 14 + Math.ceil(n / (n <= 4 ? n : n <= 6 ? 3 : 4)) * 104, draw: figures },
];
export const design = (id: string) => DESIGNS.find((d) => d.id === id);
export const GROUPS = [...new Set(DESIGNS.map((d) => d.group))];
export const heightOf = (s: Spec, w: number) => Math.round(Math.min(w * 1.4, design(s.type)?.tall?.(s.categories.length, w, s) ?? w * 0.52));

/** Figures from a file, a picture or the AI, made safe to draw. Null when there is nothing to draw. */
export function clean(q: any): Spec | null {
  const d = design(q?.type);
  if (!d) return null;
  const str = (v: unknown, n = 300) => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, n) : "");
  const categories: string[] = (Array.isArray(q.categories) ? q.categories : []).slice(0, 2000).map((c: unknown) => str(c));
  const cell = (v: unknown, j: number) => {
    if (typeof v === "number") return Number.isFinite(v) && Math.abs(v) < 1e15 ? v : null;
    if (typeof v !== "string") return null;
    return d.dates && j < 2 ? readDate(v, j === 1) : readNumber(v);
  };
  const series = (Array.isArray(q.series) ? q.series : []).slice(0, 60).map((s: any, j: number) => ({ name: str(s?.name) || `Series ${j + 1}`, values: categories.map((_, i) => cell(s?.values?.[i], j)) }));
  if (!categories.length || series.length < (d.min ?? 1) || !series.some((s: Spec["series"][0]) => s.values.some((v) => v !== null))) return null;
  return { type: d.id, title: str(q.title), subtitle: str(q.subtitle), source: str(q.source), categories, series, prefix: str(q.prefix, 8), suffix: str(q.suffix, 12), colors: PALETTES[q.colors] ? q.colors : "auto", labels: q.labels !== false };
}
export const sampleOf = (d: Design): Spec => ({ type: d.id, title: "", subtitle: "", source: "", categories: d.sample.categories, series: d.sample.series.map(([name, values]) => ({ name, values })), prefix: d.sample.prefix ?? "", suffix: d.sample.suffix ?? "", colors: "auto", labels: true });
/** What the chart says, for people who cannot see it. */
export function inWords(s: Spec): string {
  const d = design(s.type)!;
  const row = (i: number) => `${s.categories[i]}: ${s.series.map((q, j) => { const v = q.values[i]; return v === null ? null : `${s.series.length > 1 ? q.name + " " : ""}${d.dates && j < 2 ? sayDate(v) : s.prefix + v + s.suffix}`; }).filter(Boolean).join(", ") || "none"}`;
  const n = Math.min(12, s.categories.length);
  return `${s.title ? `${s.title}. ` : ""}${d.name} chart. ${Array.from({ length: n }, (_, i) => row(i)).join("; ")}${s.categories.length > n ? `; and ${s.categories.length - n} more` : ""}.`.slice(0, 900);
}
export function draw(s: Spec, look: Look, w: number, h: number, css = ""): string {
  const p = new Pen(w, h, s, look);
  p.frame();
  if (!vals(s).some(isNum)) p.none();
  else design(s.type)!.draw(p, s);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(inWords(s))}" font-family="${esc(look.font)}">${css ? `<style>${css}</style>` : ""}<rect width="${w}" height="${h}" fill="#ffffff"/>${p.out.join("")}</svg>`;
}
