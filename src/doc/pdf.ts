// A PDF as an editable document: pdf.js says what is drawn, pdfpage.ts makes sense of it, and this
// writes it as a Word document. Charts and drawings go in as pictures of themselves.
import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { blankDocx, HEAD, W } from "./blank";
import { Build, clean, isRtl } from "./build";
import { decode, flat, fromRight, lines, median, read, textOf, turn, type Box, type Block, type Figure, type Item, type Line, type Mark, type Page, type Para, type Table } from "./pdfpage";
import { interFaces } from "../engine/fonts";
import { NS, allSections, attr, frag, kid, kids, props, setProp } from "./surgery";

pdfjs.GlobalWorkerOptions.workerSrc = worker;
const O = pdfjs.OPS;
type M = number[];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const at = (m: M, x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as const;

// ---- fonts --------------------------------------------------------------------------------------
const FAMILY: [RegExp, string][] = [[/^(arial|helvetica|liberationsans|nimbussans)/i, "Arial"], [/^(timesnewroman|times|liberationserif|nimbusrom)/i, "Times New Roman"], [/^(couriernew|courier|liberationmono)/i, "Courier New"], [/^carlito/i, "Calibri"], [/^caladea/i, "Cambria"], [/^segoeui/i, "Segoe UI"], [/^(cmr|cmb|cmti|sfrm|lmroman)/i, "Cambria"], [/^glyphless/i, ""]];
/** How much taller than its size a line of the font is. */
const TALL: Record<string, number> = { Arial: 1.15, "Times New Roman": 1.15, Calibri: 1.22, Cambria: 1.17, Inter: 1.21, Georgia: 1.136, Verdana: 1.215, "Segoe UI": 1.33, "Courier New": 1.133, Tahoma: 1.207, Aptos: 1.28, "Open Sans": 1.36, Roboto: 1.17 };
export function fontOf(raw: string): { font: string; b: boolean; i: boolean } {
  const n = raw.replace(/^[A-Z]{6}\+/, "");
  const b = /bold|black|heavy|semi-?bold|demi/i.test(n);
  const i = /italic|oblique/i.test(n);
  let f = n.replace(/(PS)?(MT|Std|Pro)?$/, "").replace(/[-,_ ]*(PSMT|PS|MT)?[-,_ ]*(Semi-?Bold|Demi-?Bold|Extra-?Bold|Bold|Black|Heavy|Medium|Regular|Roman|Book|Light|Italic|Oblique|Normal|Variable|MT|PSMT)+$/gi, "").replace(/[-,_ ]*(Bold|Italic|Regular|Medium|Light|Semi)+$/gi, "");
  const known = FAMILY.find(([re]) => re.test(f.replace(/\s/g, "")));
  if (known) f = known[1];
  else f = f.replace(/[-_,]+$/, "").replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^g d\d.*/, "");
  return { font: f.trim(), b, i };
}

/** What the font's own file says, for PDFs that hide the names ("CIDFont+F1"). */
function inside(data?: Uint8Array): { name: string; bold: boolean; italic: boolean } {
  const out = { name: "", bold: false, italic: false };
  if (!data || data.length < 12) return out;
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  try {
    for (let i = 0; i < v.getUint16(4); i++) {
      const r = 12 + i * 16;
      const tag = String.fromCharCode(...data.subarray(r, r + 4));
      const o = v.getUint32(r + 8);
      if (tag === "head") ((out.bold ||= !!(v.getUint16(o + 44) & 1)), (out.italic ||= !!(v.getUint16(o + 44) & 2)));
      if (tag === "OS/2") out.bold ||= v.getUint16(o + 4) >= 600;
      if (tag === "name") {
        const text = o + v.getUint16(o + 4);
        for (let k = 0; k < v.getUint16(o + 2); k++) {
          const e = o + 6 + k * 12;
          if (v.getUint16(e + 6) !== 1 || out.name) continue;
          const b = data.subarray(text + v.getUint16(e + 10), text + v.getUint16(e + 10) + v.getUint16(e + 8));
          out.name = new TextDecoder(v.getUint16(e) === 1 ? "latin1" : "utf-16be").decode(b);
        }
      }
    }
  } catch {
    // a font file cut short says nothing
  }
  return out;
}
const NAMELESS = /^(CIDFont|fon?\d*$|F\d+$|T\d+(_\d+)?$|TT\d+|C\d+(_\d+)?$|g_d|AllAndNone|Unnamed|\+?F\d+)/i;

const ruler = document.createElement("canvas").getContext("2d")!;

// ---- reading ------------------------------------------------------------------------------------
async function readPage(page: pdfjs.PDFPageProxy): Promise<Page & { shown: number }> {
  const view = page.getViewport({ scale: 1 });
  const base = view.transform as M;
  const [ops, text, notes] = await Promise.all([page.getOperatorList(), page.getTextContent(), page.getAnnotations().catch(() => [])]);
  const p: Page & { shown: number } = { w: view.width, h: view.height, items: [], level: [], upright: [], fills: [], shapes: [], images: [], shown: 0 };
  const inks: { x: number; y: number; x1: number; s: string; color: string }[] = [];
  /** Boxes filled with a pattern or a shade. */
  const grounds: Box[] = [];
  /** How wide each font sets its words, to tell bold in fonts that don't say. */
  const widths = new Map<string, { s: string; w: number }[]>();

  interface G { m: M; fill: string; stroke: string; lw: number; font: number; cs: number; ws: number; hs: number; lead: number; face: string; ca: number }
  let g: G = { m: base, fill: "#000000", stroke: "#000000", lw: 1, font: 1, cs: 0, ws: 0, hs: 1, lead: 0, face: "", ca: 1 };
  const stack: G[] = [];
  let tm: M = [1, 0, 0, 1, 0, 0];
  let tl: M = tm;
  const white = (c: string) => /^#f[c-f]f[c-f]f[c-f]$/i.test(c);
  const put = (x0: number, y0: number, x1: number, y1: number, color: string, straight: boolean) => {
    [x0, x1] = [Math.max(0, Math.min(x0, x1)), Math.min(p.w, Math.max(x0, x1))];
    [y0, y1] = [Math.max(0, Math.min(y0, y1)), Math.min(p.h, Math.max(y0, y1))];
    if (x1 < x0 || y1 < y0 || white(color) || g.ca < 0.35) return;
    const [w, h] = [x1 - x0, y1 - y0];
    if (color === "pattern") {
      if (w * h < p.w * p.h * 0.1) grounds.push({ x0, y0, x1, y1 });
      return;
    }
    const b = { x0, y0, x1, y1, color };
    if (!straight) p.shapes.push(b);
    else if (h < 2.6 && w > 6) p.level.push(b);
    else if (w < 2.6 && h > 6) p.upright.push(b);
    else if (w * h > p.w * p.h * 0.9) p.back = color;
    else if (w > 2 && h > 2) p.fills.push(b);
  };
  const fonts = new Map<string, any>();
  const fontObj = (id: string) => {
    if (!fonts.has(id)) {
      let o = null;
      try {
        o = page.commonObjs.get(id);
      } catch {
        // a font that did not load
      }
      fonts.set(id, o);
    }
    return fonts.get(id);
  };
  const scale = (id: string) => {
    const o = fontObj(id);
    return o?.isType3Font && o.fontMatrix ? Math.abs(o.fontMatrix[0]) : 0.001;
  };
  const move = (x: number, y: number) => (tm = tl = mul(tl, [1, 0, 0, 1, x, y]));
  ops.fnArray.forEach((fn, k) => {
    const a: any = ops.argsArray[k];
    switch (fn) {
      case O.save: stack.push({ ...g }); break;
      case O.restore: g = stack.pop() ?? g; break;
      case O.transform: g.m = mul(g.m, a); break;
      case O.paintFormXObjectBegin: stack.push({ ...g }); if (a?.[0]) g.m = mul(g.m, [...a[0]]); break;
      case O.paintFormXObjectEnd: g = stack.pop() ?? g; break;
      case O.setFillRGBColor: g.fill = String(a[0]); break;
      case O.setStrokeRGBColor: g.stroke = String(a[0]); break;
      case O.setFillColorN: g.fill = "pattern"; break;
      case O.setStrokeColorN: g.stroke = "#808080"; break;
      case O.setLineWidth: g.lw = a[0]; break;
      case O.constructPath: {
        const [paint, data] = a;
        const path = data?.[0];
        if (!path || paint === O.endPath || typeof path.length !== "number") break;
        const strokes = [O.stroke, O.closeStroke].includes(paint);
        const color = strokes ? g.stroke : g.fill;
        const lw = strokes ? Math.max(0.3, g.lw * Math.hypot(g.m[0], g.m[1])) : 0;
        let sub: (readonly [number, number])[] = [];
        let curved = false;
        const flush = () => {
          if (sub.length > 1) {
            const [xs, ys] = [sub.map((q) => q[0]), sub.map((q) => q[1])];
            const straight = !curved && sub.every((q, i) => !i || Math.abs(q[0] - sub[i - 1][0]) < 0.3 || Math.abs(q[1] - sub[i - 1][1]) < 0.3);
            if (straight && strokes) sub.forEach((q, i) => i && put(Math.min(q[0], sub[i - 1][0]) - (q[0] === sub[i - 1][0] ? lw / 2 : 0), Math.min(q[1], sub[i - 1][1]) - (Math.abs(q[1] - sub[i - 1][1]) < 0.3 ? lw / 2 : 0), Math.max(q[0], sub[i - 1][0]) + (q[0] === sub[i - 1][0] ? lw / 2 : 0), Math.max(q[1], sub[i - 1][1]) + (Math.abs(q[1] - sub[i - 1][1]) < 0.3 ? lw / 2 : 0), color, true));
            else put(Math.min(...xs) - lw / 2, Math.min(...ys) - lw / 2, Math.max(...xs) + lw / 2, Math.max(...ys) + lw / 2, color, straight && sub.length < 8);
          }
          sub = [];
          curved = false;
        };
        for (let i = 0; i < path.length; ) {
          const op = path[i++];
          if (op === 0) (flush(), sub.push(at(g.m, path[i], path[i + 1])), (i += 2));
          else if (op === 1) (sub.push(at(g.m, path[i], path[i + 1])), (i += 2));
          else if (op === 2) ((curved = true), sub.push(at(g.m, path[i], path[i + 1]), at(g.m, path[i + 2], path[i + 3]), at(g.m, path[i + 4], path[i + 5])), (i += 6));
          else if (op === 3) ((curved = true), sub.push(at(g.m, path[i], path[i + 1]), at(g.m, path[i + 2], path[i + 3])), (i += 4));
          else if (op === 4) sub.length && sub.push(sub[0]);
          else break;
        }
        flush();
        break;
      }
      case O.paintImageXObject: case O.paintInlineImageXObject: case O.paintImageMaskXObject: case O.paintImageXObjectRepeat: {
        const c = [at(g.m, 0, 0), at(g.m, 1, 0), at(g.m, 0, 1), at(g.m, 1, 1)];
        p.images.push({ x0: Math.max(0, Math.min(...c.map((q) => q[0]))), x1: Math.min(p.w, Math.max(...c.map((q) => q[0]))), y0: Math.max(0, Math.min(...c.map((q) => q[1]))), y1: Math.min(p.h, Math.max(...c.map((q) => q[1]))) });
        break;
      }
      // ---- text: only to learn its colour, by where it starts
      case O.beginText: tm = tl = [1, 0, 0, 1, 0, 0]; break;
      case O.setTextMatrix: tm = tl = [...(a[0]?.length ? a[0] : a)]; break;
      case O.moveText: move(a[0], a[1]); break;
      case O.setLeadingMoveText: g.lead = a[1]; move(a[0], a[1]); break;
      case O.nextLine: move(0, g.lead); break;
      case O.setLeading: g.lead = -a[0]; break;
      case O.setFont: [g.face, g.font] = [a[0], a[1]]; break;
      case O.setGState: for (const [k, v] of a[0] ?? []) if (k === "ca") g.ca = v; break;
      case O.setCharSpacing: g.cs = a[0]; break;
      case O.setWordSpacing: g.ws = a[0]; break;
      case O.setHScale: g.hs = a[0] / 100; break;
      case O.showText: {
        const [x, y] = at(mul(g.m, tm), 0, 0);
        let w = 0;
        const per = scale(g.face);
        for (const q of a[0] ?? []) w += typeof q === "number" ? (-q / 1000) * g.font : q ? (q.width ?? 0) * per * g.font + g.cs + (q.isSpace ? g.ws : 0) : 0;
        tm = mul(tm, [1, 0, 0, 1, w * g.hs, 0]);
        inks.push({ x, y, x1: at(mul(g.m, tm), 0, 0)[0], s: (a[0] ?? []).map((q: any) => (q && typeof q === "object" ? (q.unicode ?? "") : "")).join("").trim(), color: g.fill === "pattern" ? "#404040" : g.fill });
        if (fontObj(g.face)?.isType3Font) {
          const l = (a[0] ?? []).filter((q: any) => q && typeof q === "object");
          widths.set(g.face, [...(widths.get(g.face) ?? []), { s: l.map((q: any) => q.unicode ?? "").join(""), w: l.reduce((n: number, q: any) => n + (q.width ?? 0) * per, 0) }]);
        }
      }
    }
  });

  const names = new Map<string, ReturnType<typeof fontOf>>();
  /** Whether words set this wide are bold: only when this computer has the font to compare with. */
  const heavy = (family: string, id: string) => {
    const l = (widths.get(id) ?? []).slice(0, 60);
    const total = (w: number) => {
      ruler.font = `${w} 100px "${family === "Inter" ? "Inter PDF" : family}", monospace`;
      return l.reduce((n, q) => n + ruler.measureText(q.s).width / 100, 0);
    };
    const own = l.reduce((n, q) => n + q.w, 0);
    const [plain, bold] = [total(400), total(700)];
    return bold > plain * 1.015 && Math.abs(plain / own - 1) < 0.2 && Math.abs(own - bold) < Math.abs(own - plain);
  };
  const fontAt = (id: string) => {
    let f = names.get(id);
    if (!f) {
      let raw = "";
      try {
        const o = fontObj(id);
        raw = String(o?.name ?? "");
        f = fontOf(raw);
        f.b ||= !!o?.bold || !!o?.black;
        f.i ||= !!o?.italic;
        const own = inside(o?.data);
        f.b ||= own.bold;
        f.i ||= own.italic;
        if (o?.isType3Font && f.font) f.b ||= heavy(f.font, id);
        if (!f.font || NAMELESS.test(raw)) {
          const n = own.name && !/\+/.test(own.name) && !NAMELESS.test(own.name) ? fontOf(own.name).font : "";
          f.font = n || (o?.fallbackName === "serif" ? "Times New Roman" : o?.fallbackName === "monospace" ? "Courier New" : "Arial");
        }
      } catch {
        f = fontOf(raw);
      }
      names.set(id, f);
    }
    return f;
  };
  const links = notes.filter((n: any) => n.subtype === "Link" && /^(https?|mailto):/i.test(n.url ?? "")).map((n: any) => {
    const [x0, y0] = at(base, n.rect[0], n.rect[1]);
    const [x1, y1] = at(base, n.rect[2], n.rect[3]);
    return { url: n.url as string, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
  });
  // stamps, signatures and filled-in fields are drawn over the page
  for (const n of notes as any[]) if (["Widget", "Stamp", "Ink", "FreeText"].includes(n.subtype) && n.hasAppearance && !n.hidden) {
    const [q, r] = [at(base, n.rect[0], n.rect[1]), at(base, n.rect[2], n.rect[3])];
    const b = { x0: Math.min(q[0], r[0]), x1: Math.max(q[0], r[0]), y0: Math.min(q[1], r[1]), y1: Math.max(q[1], r[1]) };
    if (b.x1 - b.x0 > 8 && b.y1 - b.y0 > 8) p.images.push(b);
  }
  const byLine = new Map<number, typeof inks>();
  for (const k of inks) byLine.set(Math.round(k.y), [...(byLine.get(Math.round(k.y)) ?? []), k]);
  for (const t of text.items as any[]) {
    if (!t.str?.trim()) continue;
    const m = mul(base, t.transform);
    const size = Math.hypot(m[2], m[3]);
    if (!size || size > 400) continue;
    if (Math.abs(m[1]) > Math.abs(m[0]) * 0.05) {
      // words on their side can't be typed over here: they stay a picture
      const [ux, uy] = [m[0] / Math.hypot(m[0], m[1]), m[1] / Math.hypot(m[0], m[1])];
      const c = [[m[4], m[5]], [m[4] + ux * t.width, m[5] + uy * t.width], [m[4] + uy * size, m[5] - ux * size], [m[4] + ux * t.width + uy * size, m[5] + uy * t.width - ux * size]];
      p.shapes.push({ x0: Math.min(...c.map((q) => q[0])), x1: Math.max(...c.map((q) => q[0])), y0: Math.min(...c.map((q) => q[1])), y1: Math.max(...c.map((q) => q[1])) });
      continue;
    }
    const [x0, y, x1] = [m[4], m[5], m[4] + t.width];
    if (x1 < 0 || x0 > p.w || y < 0 || y > p.h + size) continue;
    let color = "#000000";
    let best = Infinity;
    for (const r of [-1, 0, 1]) for (const k of byLine.get(Math.round(y) + r) ?? []) {
      // where the words start, or the nearest start before them
      const d = Math.abs(k.y - y) * 3 + (k.x <= x0 + 1 ? x0 - k.x : t.dir === "rtl" && k.x <= x1 + 1 ? 2 + Math.abs(x1 - k.x) : 1e4 + k.x - x0);
      if (d <= best) [best, color] = [d, k.color];
    }
    const linkAt = (x: number) => links.find((l) => x > l.x0 - 1 && x < l.x1 + 1 && y - size * 0.3 > l.y0 - 1 && y - size * 0.3 < l.y1 + 1)?.url;
    // one stretch of words can change colour or be a link in the middle
    const cuts: { at: number; x: number; color: string; link?: string }[] = [{ at: 0, x: x0, color, link: undefined }];
    if (t.dir !== "rtl") {
      let from = 0;
      const own = [-1, 0, 1].flatMap((r) => byLine.get(Math.round(y) + r) ?? []).filter((k) => k.s && k.x >= x0 - 0.5 && k.x < x1 - 0.5 && Math.abs(k.y - y) < 1).sort((a, b) => a.x - b.x);
      own.forEach((k, n) => {
        const found = n ? t.str.indexOf(k.s.slice(0, 12), from) : 0;
        if (found < 0) return;
        const link = linkAt((k.x + Math.max(k.x + 1, k.x1)) / 2);
        const last = cuts.at(-1)!;
        if (!n) last.link = link;
        else if (k.color !== last.color || link !== last.link) cuts.push({ at: found, x: k.x, color: k.color, link });
        from = found + Math.max(1, Math.min(12, k.s.length));
      });
      if (!own.length) cuts[0].link = linkAt((x0 + x1) / 2);
    } else cuts[0].link = linkAt((x0 + x1) / 2);
    // the space after a link is not part of it
    cuts.forEach((c, n) => {
      while (n && cuts[n - 1].link && t.str[c.at - 1] === " ") c.at--;
    });
    cuts.forEach((c, n) => {
      const next = cuts[n + 1];
      const s = t.str.slice(c.at, next?.at);
      if (s.trim()) p.items.push({ s, x0: c.x, x1: next?.x ?? x1, y, size: Math.round(size * 4) / 4, ...fontAt(t.fontName), color: c.color, link: c.link });
    });
    p.shown += t.str.length;
  }
  // a shadow under a title is the same words again, a little aside
  const shadowed = (i: Item, k: number) => p.items.some((q, n) => n > k && q.s === i.s && q.color !== i.color && Math.abs(q.x0 - i.x0) < 5 && Math.abs(q.y - i.y) < 5 && Math.abs(q.size - i.size) < 0.6);
  p.items = p.items.filter((i, k) => !shadowed(i, k));
  // a shade painted line by line is one box
  const stripes = new Map<string, Mark[]>();
  for (const l of p.level) stripes.set(`${Math.round(l.x0)}|${Math.round(l.x1)}`, [...(stripes.get(`${Math.round(l.x0)}|${Math.round(l.x1)}`) ?? []), l]);
  for (const list of stripes.values()) {
    if (list.length < 5) continue;
    list.sort((a, b) => a.y0 - b.y0);
    let run: Mark[] = [];
    const close = () => {
      if (run.length >= 5) {
        p.fills.push({ x0: run[0].x0, x1: run[0].x1, y0: run[0].y0, y1: run.at(-1)!.y1, color: run[run.length >> 1].color });
        const gone = new Set(run);
        p.level = p.level.filter((l) => !gone.has(l));
      }
      run = [];
    };
    for (const l of list) {
      if (run.length && l.y0 - run.at(-1)!.y1 > 0.6) close();
      run.push(l);
    }
    close();
  }
  // a pattern with words on it is only their background
  p.shapes.push(...grounds.filter((b) => !p.items.some((i) => (i.x0 + i.x1) / 2 > b.x0 - 1 && (i.x0 + i.x1) / 2 < b.x1 + 1 && i.y - i.size * 0.3 > b.y0 - 1 && i.y - i.size * 0.3 < b.y1 + 1)));
  return p;
}

// ---- headers and footers ------------------------------------------------------------------------
interface Edge { line: Line; page: number }
/** Lines that come back at the same height on most pages, in the top or bottom of the page. */
function repeated(pages: Page[], all: Line[][], top: boolean): { lines: Line[]; page: number } | null {
  if (pages.length < 2) {
    // one page: only a line that says it is page 1
    const own = (all[0] ?? []).filter((l) => (top ? l.y1 < pages[0].h * 0.1 : l.y0 > pages[0].h * 0.9) && l.segs.some((s) => /^(page\s*)?1(\s*(\/|of)\s*1)?$/i.test(textOf(s.items).trim())));
    for (const l of own) all[0].splice(all[0].indexOf(l), 1);
    return own.length ? { lines: own, page: 0 } : null;
  }
  const key = (l: Line) => l.segs.map((s) => textOf(s.items).replace(/\d+/g, "#").trim()).join("|");
  const seen = new Map<string, Edge[]>();
  all.forEach((ls, page) => {
    for (const l of ls) {
      if (top ? l.y1 > pages[page].h * 0.13 : l.y0 < pages[page].h * 0.87) continue;
      const k = `${key(l)}@${Math.round((top ? l.y : pages[page].h - l.y) / 4)}`;
      seen.set(k, [...(seen.get(k) ?? []), { line: l, page }]);
    }
  });
  const most = [...seen.values()].filter((e) => new Set(e.map((q) => q.page)).size >= Math.max(2, pages.length * 0.45));
  if (!most.length) return null;
  for (const e of most) for (const { line, page } of e) all[page].splice(all[page].indexOf(line), 1);
  const page = most[0].at(-1)!.page;
  return { lines: most.map((e) => (e.find((q) => q.page === page) ?? e.at(-1)!).line).sort((a, b) => a.y - b.y), page };
}

export async function pdfToDocx(bytes: Uint8Array, o: { lang: string; progress: (n: number, of: number) => void }): Promise<{ docx: Uint8Array; scanned: number; secret: number; pages: number }> {
  const home = new URL("pdfjs/", location.href).href;
  const task = pdfjs.getDocument({ data: bytes.slice(), fontExtraProperties: true, cMapUrl: `${home}cmaps/`, cMapPacked: true, standardFontDataUrl: `${home}standard_fonts/`, wasmUrl: `${home}wasm/`, verbosity: 0 } as any);
  await interFaces();
  let pdf: pdfjs.PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch (e: any) {
    throw new Error(e?.name === "PasswordException" ? "This PDF has a password. Save a copy without the password first, then open that." : "The file is damaged or is not a PDF, so it could not be opened.");
  }
  try {
    const pages: (Page & { shown: number })[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      o.progress(n, pdf.numPages);
      pages.push(await readPage(await pdf.getPage(n)));
    }
    return { ...(await write(pdf, pages, o)), pages: pages.length };
  } finally {
    void task.destroy();
  }
}

async function write(pdf: pdfjs.PDFDocumentProxy, pages: (Page & { shown: number })[], o: { lang: string; progress: (n: number, of: number) => void }) {
  const secret = pages.map((p) => {
    const s = decode(p.items.map((i) => i.s));
    if (s) p.items.forEach((i, k) => (i.s = s[k]));
    else p.items = [];
    return !s;
  });
  // ---- Hebrew: numbers and brackets come as they look, not as they were typed
  const swap = (s: string) => s.replace(/[()[\]{}<>]/g, (c) => ")(][}{><"["()[]{}<>".indexOf(c)]);
  let [good, bad] = [0, 0];
  const hebrew = (s: string) => s.replace(/[\u00e0-\u00fa]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe0 + 0x5d0));
  for (const p of pages) for (const l of lines(p.items)) if (fromRight(l.segs.flatMap((s) => s.items))) for (const s of l.segs) {
    // letters that kept their old Hebrew codes
    for (const i of s.items) if (!/[A-Za-z]/.test(i.s)) i.s = hebrew(i.s);
    if (!fromRight(s.items) && l.segs.length > 2) continue;
    // "1" and "." or "03", "-" and "6019601" are one piece
    const l2 = [...s.items].sort((a, b) => a.x0 - b.x0);
    let last: Item | undefined;
    for (const i of l2) {
      const bare = !/\p{L}/u.test(i.s);
      if (bare && last && i.x0 - last.x1 < i.size * 0.12 && last.b === i.b && last.font === i.font && last.color === i.color && last.size === i.size) {
        last.s += i.s;
        last.x1 = i.x1;
        i.s = "";
      } else last = bare ? i : undefined;
    }
    s.items = s.items.filter((i) => i.s);
    for (const i of s.items) i.s = turn(i.s);
    const c = /[()]/.exec(textOf(s.items))?.[0];
    if (c === "(") good++;
    else if (c) bad++;
  }
  for (const p of pages) p.items = p.items.filter((i) => i.s);
  if (bad > good) for (const p of pages) for (const l of lines(p.items)) for (const s of l.segs) if (fromRight(s.items)) for (const i of s.items) if (!/[A-Za-z]/.test(i.s)) i.s = swap(i.s);
  // ---- what is the same on every page
  const all = pages.map((p) => lines(p.items));
  const head = repeated(pages, all, true);
  const foot = repeated(pages, all, false);
  pages.forEach((p, i) => (p.items = all[i].flatMap((l) => l.segs.flatMap((s) => s.items))));
  const items = pages.flatMap((p) => p.items);
  const count = (f: (i: Item) => string | number) => {
    const m = new Map<string | number, number>();
    for (const i of items) m.set(f(i), (m.get(f(i)) ?? 0) + i.s.length);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const half = (n: number) => Math.round(n * 2) / 2;
  const size = Number(count((i) => half(i.size))[0]?.[0] ?? 11);
  const font = String(count((i) => i.font).find(([f]) => f)?.[0] ?? "Calibri");
  const ink = String(count((i) => i.color)[0]?.[0] ?? "#000000");
  const text = all.flat();
  const edge = (l: number[], q: number) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))];
  const [w0, h0] = [pages[0].w, pages[0].h];
  const same = text.length ? pages.map((p, i) => (Math.abs(p.w - w0) < 2 ? all[i] : [])).flat() : [];
  const use = same.length ? same : text;
  const drawn = pages.flatMap((p) => [...p.level.filter((r) => r.x1 - r.x0 > p.w * 0.5 && r.x1 - r.x0 < p.w * 0.95)]);
  const left = Math.max(14, Math.min(w0 * 0.35, use.length ? Math.min(edge(use.map((l) => l.x0), 0.02), ...(drawn.length ? [median(drawn.map((r) => r.x0))] : [])) : 56));
  const right = Math.min(w0 - 14, Math.max(w0 * 0.6, use.length ? Math.max(edge(use.map((l) => l.x1), 0.985), ...(drawn.length ? [median(drawn.map((r) => r.x1))] : [])) : w0 - 56));

  const scans = pages.map((p, k) => secret[k] || (p.shown < 12 && p.images.some((i) => (i.x1 - i.x0) * (i.y1 - i.y0) > p.w * p.h * 0.5)));
  const blocks = pages.map((p, i) => (scans[i] ? [{ kind: "f", x0: 0, y0: 0, x1: p.w, y1: p.h } as Figure] : read(p, Math.abs(p.w - w0) < 2 ? left : Math.min(...all[i].map((l) => l.x0), p.w * 0.2), Math.abs(p.w - w0) < 2 ? right : Math.max(...all[i].map((l) => l.x1), p.w * 0.8))));

  // ---- pictures of what is drawn
  const drawings = new Map<number, HTMLCanvasElement>();
  const SCALE = 2.5;
  const draw = async (n: number, f: Figure) => {
    let c = drawings.get(n);
    if (!c) {
      drawings.clear();
      const page = await pdf.getPage(n + 1);
      const viewport = page.getViewport({ scale: SCALE });
      c = document.createElement("canvas");
      [c.width, c.height] = [Math.ceil(viewport.width), Math.ceil(viewport.height)];
      await page.render({ canvas: c, viewport, background: "#ffffff" }).promise;
      drawings.set(n, c);
    }
    const cut = document.createElement("canvas");
    [cut.width, cut.height] = [Math.max(1, Math.round((f.x1 - f.x0) * SCALE)), Math.max(1, Math.round((f.y1 - f.y0) * SCALE))];
    const pen = cut.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(c, Math.round(f.x0 * SCALE), Math.round(f.y0 * SCALE), cut.width, cut.height, 0, 0, cut.width, cut.height);
    const dots = new Uint32Array(pen.getImageData(0, 0, cut.width, cut.height).data.buffer);
    if (dots.every((q) => q === dots[0])) return null;
    const as = (mime: string) => new Promise<Blob>((r) => cut.toBlob((b) => r(b!), mime, 0.88));
    let b = await as("image/png");
    if (b.size > 600_000) b = await as("image/jpeg");
    return { bytes: new Uint8Array(await b.arrayBuffer()), mime: b.type };
  };

  const shots = new Map<Figure, { bytes: Uint8Array; mime: string }>();
  const shoot = async (n: number, list: Block[]): Promise<Block[]> => {
    const out: Block[] = [];
    for (const b of list) {
      if (b.kind === "s") for (const c of b.cols) c.blocks = await shoot(n, c.blocks);
      const pic = b.kind === "f" ? await draw(n, b) : null;
      if (pic) shots.set(b as Figure, pic);
      // nothing to see there: an empty signature box, a hidden mark
      if (pic || b.kind !== "f") out.push(b);
    }
    return out;
  };
  for (const [n] of pages.entries()) blocks[n] = await shoot(n, blocks[n]);

  const d = new Build(blankDocx({ paper: "a4", lang: o.lang }));

  // ---- headings: larger than the text, or as large and bold, and short
  const heads = new Map<string, number>();
  const look = (q: Para) => {
    const i = q.lines[0].segs[0].items[0];
    const its = q.lines.flatMap((l) => l.segs.flatMap((s) => s.items));
    const chars = its.map((k) => k.s).join("").length;
    const big = half(i.size) >= size * 1.15 && its.every((k) => half(k.size) >= size * 1.1);
    const bold = its.every((k) => k.b) && half(i.size) >= size + 0.5 && q.lines.length < 3;
    if (q.marker || q.lines.length > 4 || chars > 180 || !(big || bold) || !/\p{L}/u.test(textOf(its))) return "";
    return `${half(i.size)}/${i.b ? 1 : 0}/${i.color}`;
  };
  const kinds = new Map<string, Para[]>();
  for (const q of blocks.flatMap(flat)) if (q.kind === "p" && look(q)) kinds.set(look(q), [...(kinds.get(look(q)) ?? []), q]);
  const order = [...kinds].sort((a, b) => parseFloat(b[0]) - parseFloat(a[0]) || Number(b[0].split("/")[1]) - Number(a[0].split("/")[1]));
  const title = order[0] && order[0][1].length === 1 && flat(blocks[0] ?? []).includes(order[0][1][0]) && order.length > 1 ? order.shift() : undefined;
  order.slice(0, 6).forEach(([k], i) => heads.set(k, i + 1));

  // ---- runs
  const hex = (c: string) => c.replace("#", "").toUpperCase();
  const twips = (n: number) => Math.round(n * 20);
  interface Base { size: number; color: string; b: boolean; font: string }
  const normal: Base = { size, color: "", b: false, font };
  const light = (c: string) => {
    const n = parseInt(c.slice(1), 16);
    return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
  };
  const dark = light(ink) > 0.6 ? "#000000" : ink;
  // white words on white are not there to be read
  pages.forEach((p) => {
    const seen = (i: Item) => p.back || i.bg || light(i.color) < 0.97 || [...p.fills, ...p.images, ...p.shapes].some((b) => (i.x0 + i.x1) / 2 > b.x0 && (i.x0 + i.x1) / 2 < b.x1 && i.y - i.size * 0.3 > b.y0 && i.y - i.size * 0.3 < b.y1);
    p.items = p.items.filter(seen);
  });
  // light words on a page that was dark: the page is white here
  for (const i of items) if (light(i.color) > (pages.some((p) => p.back && light(p.back) < 0.5) ? 0.6 : 0.85) && !i.bg) i.color = dark;
  const runs = (its: Item[], base: Base): string => {
    const away = fromRight(its);
    const right2 = (s: string) => isRtl(s) || (away && !/\p{L}/u.test(s));
    let out = "";
    let prev: Item | undefined;
    for (let k = 0; k < its.length; ) {
      const i = its[k];
      let s = "";
      const alike = (q: Item) => q.font === i.font && q.b === i.b && q.i === i.i && Math.abs(q.size - i.size) < 0.6 && q.color === i.color && q.link === i.link && q.v === i.v && q.under === i.under && right2(q.s) === right2(i.s);
      while (k < its.length && alike(its[k])) {
        const q = its[k++];
        const newLine = prev && Math.abs(q.y - prev.y) > prev.size * 0.6;
        const gap = prev ? Math.max(q.x0 - prev.x1, prev.x0 - q.x1) : 0;
        const before = s || out ? (s || prev!.s) : "";
        if (prev && newLine) {
          if (/\u00ad$/.test(before)) s = s.replace(/\u00ad$/, "");
          else if (/\p{Ll}-$/u.test(before) && /^\p{Ll}/u.test(q.s)) {
            // a word cut at the end of a line, unless it is written with a hyphen elsewhere
            const [a, z] = [before.match(/(\p{L}+)-$/u)![1], q.s.match(/^\p{L}+/u)![0]];
            if (words().has((a + z).toLowerCase()) && !words().has(`${a}-${z}`.toLowerCase())) s = s.replace(/-$/, "");
          } else if (!/\s$/.test(before) && !/^\s/.test(q.s)) s += " ";
        } else if (prev && gap > 0.14 * q.size && !/\s$/.test(before) && !/^\s/.test(q.s)) s += " ";
        s += q.s;
        prev = q;
      }
      const rtl = right2(s);
      // the space between Hebrew and English belongs to the Hebrew
      if (away && !rtl && /^\s/.test(s)) ((out += '<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve"> </w:t></w:r>'), (s = s.trimStart()));
      const f = i.font || font;
      const pr = `${i.link ? '<w:rStyle w:val="Hyperlink"/>' : ""}${f !== base.font ? `<w:rFonts w:ascii="${clean(f)}" w:hAnsi="${clean(f)}" w:cs="${clean(f)}"/>` : ""}${i.b !== base.b ? `<w:b${i.b ? "" : ' w:val="0"'}/><w:bCs${i.b ? "" : ' w:val="0"'}/>` : ""}${i.i ? "<w:i/><w:iCs/>" : ""}${i.color !== base.color && !i.link ? `<w:color w:val="${hex(i.color)}"/>` : ""}${!i.v && half(i.size) !== base.size ? `<w:sz w:val="${half(i.size) * 2}"/><w:szCs w:val="${half(i.size) * 2}"/>` : ""}${i.under && !i.link ? '<w:u w:val="single"/>' : ""}${i.v ? `<w:vertAlign w:val="${i.v}"/>` : ""}${rtl ? "<w:rtl/>" : ""}`;
      const r = `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ""}<w:t xml:space="preserve">${clean(s.replace(/\u00ad/g, ""))}</w:t></w:r>`;
      out += i.link ? d.link(i.link, r) : r;
    }
    return out;
  };
  normal.color = dark;
  let known: Set<string> | null = null;
  const words = () => (known ??= new Set(items.flatMap((i) => i.s.toLowerCase().match(/\p{L}+(?:-\p{L}+)*(?!-$)/gu) ?? [])));

  // ---- the text
  const ratio = (f: string) => TALL[f] ?? 1.2;
  const tallOf = (q: Para) => q.leading || usualStep * q.lines[0].size;
  const steps = blocks.flatMap(flat).flatMap((q) => (q.kind === "p" && q.lines.length > 1 && Math.abs(q.lines[0].size - size) < 0.6 ? [q.leading / q.lines[0].size] : []));
  const usualStep = steps.length ? median(steps) : ratio(font);
  const topOf = (b: Block) => (b.kind === "p" ? b.lines[0].y - b.lines[0].size * 0.78 - (tallOf(b) - b.lines[0].size) / 2 : b.y0);
  const endOf = (b: Block) => (b.kind === "p" ? b.lines.at(-1)!.y + b.lines[0].size * 0.22 + (tallOf(b) - b.lines[0].size) / 2 : b.y1);
  const parts: string[] = [];
  let bullets = 0;
  let numbers: { id: number; next: number; x: number } | null = null;
  const paraXml = (q: Para, before: number, after: number, brk: boolean, pageLeft: number, pageRight: number): string => {
    const key = look(q);
    const isTitle = title?.[1][0] === q;
    const level = isTitle ? 0 : heads.get(key);
    const style = isTitle ? "Title" : level ? `Heading${level}` : "";
    const f = q.lines[0].segs[0].items[0];
    const base: Base = style ? { size: half(f.size), color: f.color, b: f.b, font: f.font || font } : normal;
    let num = "";
    let marked = "";
    let ind = "";
    if (q.marker) {
      const n = /^\(?(\d+)[.)]$/.exec(q.marker.text);
      const away = fromRight(q.lines[0].segs[0].items);
      const hang = Math.max(10, away ? q.marker.x - q.lines[0].x1 : q.lines[0].x0 - q.marker.x);
      if (n) {
        if (!numbers || numbers.next !== Number(n[1]) || Math.abs(numbers.x - q.marker.x) > 6) numbers = { id: d.list(Number(n[1])), next: 0, x: q.marker.x };
        numbers.next = Number(n[1]) + 1;
        num = `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numbers.id}"/></w:numPr>`;
      } else if (/^\(?\w+[.)]$/.test(q.marker.text)) marked = `<w:r><w:t>${clean(q.marker.text)}</w:t></w:r><w:r><w:tab/></w:r>`;
      else num = `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${(bullets ||= d.list(null))}"/></w:numPr>`;
      ind = `<w:ind w:left="${twips(Math.max(hang, q.left))}" w:hanging="${twips(hang)}"/>`;
    } else if (q.left || q.first) ind = `<w:ind w:left="${twips(q.left)}"${q.first > 0 ? ` w:firstLine="${twips(q.first)}"` : q.first < 0 ? ` w:hanging="${twips(-q.first)}"` : ""}/>`;
    // words set apart on one line keep their places with tabs
    let body = marked;
    const tabs: string[] = [];
    if (q.lines.length === 1 && q.lines[0].segs.length > 1)
      q.lines[0].segs.forEach((s, i) => {
        if (i) {
          const end = Math.abs(s.x1 - pageRight) < 6;
          tabs.push(`<w:tab w:val="${end ? "right" : "left"}" w:pos="${twips((end ? pageRight : s.x0) - pageLeft)}"/>`);
          body += "<w:r><w:tab/></w:r>";
        }
        body += runs(s.items, base);
      });
    else body += runs(q.lines.flatMap((l) => l.segs.flatMap((s) => s.items)), base);
    const line = q.lines.length > 1 ? q.leading / (q.lines[0].size * ratio(f.font || font)) : usualStep / ratio(font);
    const rtl = isRtl(textOf(q.lines[0].segs[0].items).match(/\p{L}/u)?.[0] ?? "");
    const band = q.lines[0].segs[0].items[0].bg;
    const shade = band && q.lines.every((l) => l.segs.every((s) => s.items.every((i) => i.bg === band))) ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(band)}"/>` : "";
    const jc = q.align === "both" || q.align === "center" ? q.align : q.align === "right" ? "right" : "";
    return `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${style ? "<w:keepNext/>" : ""}${brk ? "<w:pageBreakBefore/>" : ""}${num}${shade}${tabs.length ? `<w:tabs>${tabs.join("")}</w:tabs>` : ""}${rtl ? "<w:bidi/>" : ""}<w:spacing w:before="${twips(before)}" w:after="${twips(after)}" w:line="${Math.round(Math.min(3, Math.max(0.8, line)) * 240)}" w:lineRule="auto"/>${ind}${jc ? `<w:jc w:val="${jc}"/>` : ""}</w:pPr>${body}</w:p>`;
  };
  const tableXml = (t: Table, pageLeft: number): string => {
    const cols = t.cols.slice(1).map((c, i) => twips(c - t.cols[i]));
    const total = cols.reduce((a, b) => a + b, 0);
    const pad = t.rule || t.rows.some((r) => r.cells.some((c) => c.fill)) ? 5 : 3;
    const e = (n: string, yes: boolean) => `<w:${n} w:val="${yes && t.rule ? "single" : "nil"}"${yes && t.rule ? ` w:sz="${Math.max(2, Math.round(t.rule.w * 8))}" w:space="0" w:color="${hex(t.rule.color)}"` : ""}/>`;
    const rows = t.rows.map((r, y) => {
      const high = Math.max(...r.cells.map((c) => c.paras.length && Math.max(...c.paras.flat().map((i) => i.y)) - Math.min(...c.paras.flat().map((i) => i.y)) + (c.paras.flat()[0]?.size ?? 0) * 1.25));
      const air = Math.max(0, Math.min(14, (r.h - high) / 2));
      let c0 = 0;
      const cells = r.cells.map((c) => {
        const width = cols.slice(c0, (c0 += c.span)).reduce((a, b) => a + b, 0);
        const ps = c.paras.length ? c.paras : [[]];
        return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ""}${c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${hex(c.fill)}"/>` : ""}</w:tcPr>${ps.map((its) => {
          const rtl = isRtl(textOf(its).match(/\p{L}/u)?.[0] ?? "");
          return `<w:p><w:pPr>${t.rows.length <= 22 && y < t.rows.length - 1 ? "<w:keepNext/>" : ""}${rtl ? "<w:bidi/>" : ""}<w:spacing w:before="0" w:after="0"/>${c.align !== "left" ? `<w:jc w:val="${rtl && c.align === "right" ? "left" : c.align}"/>` : ""}${its.length ? "" : `<w:rPr><w:sz w:val="${size * 2}"/></w:rPr>`}</w:pPr>${runs(its, normal)}</w:p>`;
        }).join("")}</w:tc>`;
      }).join("");
      return { air, xml: `<w:tr><w:trPr><w:cantSplit/>${t.header && !y ? "<w:tblHeader/>" : ""}</w:trPr>${cells}</w:tr>` };
    });
    const air = twips(median(rows.map((r) => r.air)));
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblInd w:w="${twips(Math.max(0, t.x0 - pageLeft))}" w:type="dxa"/><w:tblBorders>${e("top", t.top)}${e("left", t.upright)}${e("bottom", t.bottom)}${e("right", t.upright)}${e("insideH", t.inner)}${e("insideV", t.upright)}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${air}" w:type="dxa"/><w:left w:w="${twips(pad)}" w:type="dxa"/><w:bottom w:w="${air}" w:type="dxa"/><w:right w:w="${twips(pad)}" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0420" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${cols.map((c) => `<w:gridCol w:w="${c}"/>`).join("")}</w:tblGrid>${rows.map((r) => r.xml).join("")}</w:tbl>`;
  };

  // the page: margins from where the text begins and ends
  const real = blocks.map((b, i) => (scans[i] ? [] : b.filter((q) => !(q.kind === "f" && q.edge)))).filter((b) => b.length);
  const top = real.length ? Math.max(10, Math.min(...real.map((b) => Math.min(...b.map(topOf))))) : 0;
  const low = real.length ? Math.max(...real.map((b) => Math.max(...b.map(endOf)))) : h0;
  const footTop = foot ? Math.min(...foot.lines.map((l) => l.y0)) : h0;
  // some air: letters from another font take a little more room
  const bottom = Math.min(foot ? 1e3 : 60, foot ? Math.max(10, Math.min(h0 - footTop + 4, h0 - low - 2)) : Math.max(10, Math.min((h0 - low) * 0.6, h0 - low - size * 1.2)));
  const pageOf = (p: Page) => ({ w: p.w, h: p.h });
  const sect = (p: Page, refs: string) => {
    const m = scans.every(Boolean) ? [0, 0, 0, 0] : [top, p.w - (Math.abs(p.w - w0) < 2 ? right : p.w - left), Math.min(bottom, p.h * 0.3), left];
    return `<w:sectPr>${refs}<w:pgSz w:w="${twips(p.w)}" w:h="${twips(p.h)}"${p.w > p.h ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="${twips(m[0])}" w:right="${twips(m[1])}" w:bottom="${twips(m[2])}" w:left="${twips(m[3])}" w:header="${twips(head ? Math.max(4, head.lines[0].y0) : 20)}" w:footer="${twips(foot ? Math.max(4, h0 - foot.lines.at(-1)!.y1) : 20)}" w:gutter="0"/><w:cols w:space="708"/></w:sectPr>`;
  };

  const edgeXml = (e: NonNullable<typeof head>, tag: "hdr" | "ftr") => {
    const n = pages.length;
    const field = (f: string, s: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${f} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${s}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
    const ps = e.lines.map((l) => {
      const tabs: string[] = [];
      const body = l.segs.map((s, i) => {
        const [c, r] = [Math.abs((s.x0 + s.x1) / 2 - w0 / 2) < 12, Math.abs(s.x1 - right) < 12];
        const lead = i || c || s.x0 - left > 12;
        if (lead) tabs.push(c ? `<w:tab w:val="center" w:pos="${twips((right - left) / 2)}"/>` : r ? `<w:tab w:val="right" w:pos="${twips(right - left)}"/>` : `<w:tab w:val="left" w:pos="${twips(Math.max(1, s.x0 - left))}"/>`);
        // the page's own number, and how many there are
        let x = runs(s.items, normal);
        const props = x.match(/<w:rPr>.*?<\/w:rPr>/)?.[0] ?? "";
        const t = textOf(s.items);
        const m = /^(.*?)(\d+)(\s*(?:\/|of|מתוך)\s*)(\d+)(.*)$/i.exec(t) ?? /^(\D*)(\d+)()()(\D*)$/.exec(t);
        if (m && Number(m[2]) === e.page + 1 && (!m[4] || Number(m[4]) === n)) {
          const say = (q: string) => (q ? `<w:r>${props}<w:t xml:space="preserve">${clean(q)}</w:t></w:r>` : "");
          x = say(m[1]) + field("PAGE", m[2]).replace(/<w:r>/g, `<w:r>${props}`) + say(m[3]) + (m[4] ? field("NUMPAGES", m[4]).replace(/<w:r>/g, `<w:r>${props}`) : "") + say(m[5]);
        }
        return (lead ? "<w:r><w:tab/></w:r>" : "") + x;
      }).join("");
      return `<w:p><w:pPr>${tabs.length ? `<w:tabs>${tabs.join("")}</w:tabs>` : ""}<w:spacing w:before="0" w:after="0"/></w:pPr>${body}</w:p>`;
    });
    const name = tag === "hdr" ? "header" : "footer";
    const id = d.pkg.add(`${name}1.xml`, `${HEAD}<w:${tag} ${W} xmlns:r="${NS.r}">${ps.join("")}</w:${tag}>`, `application/vnd.openxmlformats-officedocument.wordprocessingml.${name}+xml`, `${NS.r}/${name}`);
    return `<w:${name}Reference w:type="default" r:id="${id}"/>`;
  };
  // a link in a header would need relations of its own there: it stays as words
  for (const e of [head, foot]) e?.lines.forEach((l) => l.segs.forEach((s) => s.items.forEach((i) => (i.link = undefined))));
  const refs = (head ? edgeXml(head, "hdr") : "") + (foot ? edgeXml(foot, "ftr") : "");

  const TINY = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>';
  const spacer = (h: number) => (h < 2 ? TINY : `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${twips(h)}" w:lineRule="exact"/></w:pPr></w:p>`);
  /** Blocks from top to bottom. `start`: where the room for them begins, or -1 when they follow the page before. */
  const emit = async (list: Block[], n: number, pl: number, pr: number, start: number, brk: boolean): Promise<string[]> => {
    const p = pages[n];
    const out: string[] = [];
    let floor = start < 0 ? (list.length ? topOf(list[0]) - 6 : 0) : start;
    let held = "";
    let broken = !brk;
    for (let k = 0; k < list.length; k++) {
      const q = list[k];
      const [prev, next] = [list[k - 1], list[k + 1]];
      if (q.kind === "f" && q.edge) {
        const pic = shots.get(q)!;
        held += d.picture({ ...pic, w: q.x1 - q.x0, h: q.y1 - q.y0, alt: "", at: { x: q.x0, y: q.y0 } });
        continue;
      }
      // a wide gap gives way a little: other fonts take more room, and the page must still hold it all
      const room1 = Math.max(0, Math.min(500, topOf(q) - floor));
      const gap = room1 - Math.max(0, Math.min(14, (room1 - 14) * 0.15));
      if (q.kind !== "p" && !broken) (out.push('<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>'), (broken = true));
      if (q.kind === "p") {
        const after = next && next.kind !== "p" ? Math.max(0, Math.min(400, topOf(next) - endOf(q))) : 0;
        [lastBefore, lastBrk] = [gap, !broken];
        let x = paraXml(q, gap, after, !broken, pl, pr);
        if (held) ((x = x.replace("</w:pPr>", () => `</w:pPr>${held}`)), (held = ""));
        out.push(x);
        broken = true;
      } else {
        // the paragraph before has left the room already
        const room = prev?.kind === "p" ? 0 : gap;
        const pics = q.kind === "f";
        if ((room > 1 && !pics) || (prev && prev.kind !== "p" && prev.kind !== "f" && !pics) || held) (out.push(spacer(room).replace("</w:pPr>", () => `</w:pPr>${held}`)), (held = ""));
        if (q.kind === "t") out.push(tableXml(q, pl));
        else if (q.kind === "r") out.push(`<w:p><w:pPr><w:pStyle w:val="HorizontalRule"/><w:pBdr><w:bottom w:val="single" w:sz="${Math.max(2, Math.min(96, Math.round((q.y1 - q.y0) * 8)))}" w:space="0" w:color="${hex(q.color)}"/></w:pBdr><w:spacing w:before="0" w:after="0" w:line="40" w:lineRule="exact"/>${q.x0 - pl > 3 || pr - q.x1 > 3 ? `<w:ind w:left="${twips(Math.max(0, q.x0 - pl))}" w:right="${twips(Math.max(0, pr - q.x1))}"/>` : ""}</w:pPr></w:p>`);
        else if (q.kind === "s") {
          const [a, b] = q.cols;
          const w = [twips(b.x0 - pl), twips(Math.max(20, pr - b.x0))];
          const cells: string[] = [];
          for (const [i, c] of q.cols.entries()) {
            const inner = await emit(c.blocks, n, i ? b.x0 : pl, i ? pr : Math.min(a.x1, b.x0 - 2), q.y0, false);
            if (!inner.length || /<\/w:tbl>$/.test(inner.at(-1)!)) inner.push(TINY);
            cells.push(`<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${i ? "" : `<w:tcMar><w:right w:w="${twips(Math.max(0, b.x0 - a.x1))}" w:type="dxa"/></w:tcMar>`}</w:tcPr>${inner.join("")}</w:tc>`);
          }
          out.push(`<w:tbl><w:tblPr><w:tblW w:w="${w[0] + w[1]}" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map((c) => `<w:gridCol w:w="${c}"/>`).join("")}</w:tblGrid><w:tr>${cells.join("")}</w:tr></w:tbl>`);
        } else {
          const pic = shots.get(q)!;
          const whole = scans.every(Boolean);
          const roomy = whole ? p.w : pr - pl;
          let [w, h] = [q.x1 - q.x0, q.y1 - q.y0];
          const k2 = Math.min(1, roomy / w, ((whole ? p.h : p.h - top - bottom) - 4) / h);
          [w, h] = [w * k2, h * k2];
          const side = q.x0 - pl;
          const centred = Math.abs((q.x0 + q.x1) / 2 - (pl + pr) / 2) < 8 && side > 10;
          const keep = next?.kind === "p" && look(next) ? "<w:keepNext/>" : "";
          out.push(`<w:p><w:pPr>${keep}<w:spacing w:before="${twips(whole || scans[n] ? 0 : room)}" w:after="0" w:line="240" w:lineRule="auto"/>${centred ? '<w:jc w:val="center"/>' : side > 6 && side + w < roomy + 4 ? `<w:ind w:left="${twips(side)}"/>` : ""}</w:pPr>${d.picture({ ...pic, w, h, alt: scans[n] ? `Page ${n + 1}, scanned` : "" })}</w:p>`);
        }
      }
      floor = Math.max(floor, endOf(q));
    }
    if (held) out.push(TINY.replace("</w:pPr>", () => `</w:pPr>${held}`));
    return out;
  };

  for (let n = 0; n < pages.length; n++) {
    const p = pages[n];
    if (pages.length > 8 && n % 5 === 0) (o.progress(n + 1, pages.length), await new Promise((r) => setTimeout(r)));
    const list = blocks[n];
    const turned = n > 0 && (Math.abs(p.w - pages[n - 1].w) > 2 || Math.abs(p.h - pages[n - 1].h) > 2);
    if (turned) parts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${sect(pages[n - 1], refs)}</w:pPr></w:p>`);
    const before = blocks[n - 1];
    const end = before?.length ? Math.max(...before.map((b) => (b.kind === "f" && b.edge ? 0 : endOf(b)))) : 0;
    // a page that ended early was meant to: the next one starts on a new page here too
    const brk = n > 0 && !turned && (!before.length || scans[n] || scans[n - 1] || low - end > Math.max(30, (low - top) * 0.05) || (list[0]?.kind === "p" && !!heads.get(look(list[0]))));
    const [pl, pr] = Math.abs(p.w - w0) < 2 ? [left, right] : [left, p.w - left];
    // a paragraph that runs on over the page is one paragraph
    const [a, b] = [before?.at(-1), list[0]];
    if (!brk && !turned && a?.kind === "p" && b?.kind === "p" && !b.marker && !look(a) && !look(b) && Math.abs(a.lines[0].size - b.lines[0].size) < 0.6 && !/[.!?:;]["”’)]?\s*$/.test(textOf(a.lines.at(-1)!.segs.at(-1)!.items)) && /^[\p{Ll}\d(,]/u.test(textOf(b.lines[0].segs[0].items)) && pr - a.x1 < size * 6) {
      a.lines.push(...b.lines);
      const keep = a.leading;
      parts[parts.length - 1] = paraXml(Object.assign(a, { leading: keep || b.leading }), lastBefore, 0, lastBrk, pl, pr);
      list.shift();
      a.lines.splice(0, a.lines.length - b.lines.length);
    }
    parts.push(...(await emit(list, n, pl, pr, n === 0 || brk || turned ? top : -1, brk)));
  }
  if (/<\/w:tbl>$/.test(parts.at(-1) ?? "")) parts.push('<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>');
  const pkg = d.done(parts.join(""));
  // ---- the styles: what most of the text looks like, and each kind of heading
  allSections(pkg).at(-1)!.replaceWith(...frag(pkg.doc, sect(pageOf(pages.at(-1)!) as Page, refs)));
  const st = pkg.part("word/styles.xml");
  const face = (f: string) => `<w:rFonts w:ascii="${clean(f)}" w:hAnsi="${clean(f)}" w:cs="${clean(f)}"/>`;
  const def = kid(st.documentElement, "docDefaults")!;
  const rp = kid(kid(def, "rPrDefault")!, "rPr")!;
  setProp(rp, "rFonts", face(font));
  setProp(rp, "sz", `<w:sz w:val="${size * 2}"/>`);
  setProp(rp, "szCs", `<w:szCs w:val="${size * 2}"/>`);
  if (dark !== "#000000") setProp(rp, "color", `<w:color w:val="${hex(dark)}"/>`);
  setProp(kid(kid(def, "pPrDefault")!, "pPr")!, "spacing", '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>');
  const styles = [...(title ? [["Title", title[1][0]] as const] : []), ...[...heads].map(([k, l]) => [`Heading${l}`, kinds.get(k)![0]] as const)];
  for (const [id, q] of styles) {
    const s = kids(st.documentElement, "style").find((e) => attr(e, "styleId") === id);
    if (!s) continue;
    const i = q.lines[0].segs[0].items[0];
    const [r, pp] = [props(s, "rPr"), kid(s, "pPr") ?? props(s, "pPr")];
    if (kid(s, "rPr") === s.firstElementChild) s.append(r);
    for (const e of [...r.children]) e.remove();
    r.append(...frag(st, `${face(i.font || font)}${i.b ? "<w:b/><w:bCs/>" : ""}<w:color w:val="${hex(i.color)}"/><w:sz w:val="${half(i.size) * 2}"/><w:szCs w:val="${half(i.size) * 2}"/>`));
    for (const e of ["pBdr", "spacing", "contextualSpacing"]) setProp(pp, e, null);
  }
  return { docx: pkg.zip(), scanned: scans.filter(Boolean).length, secret: secret.filter(Boolean).length };
}
let lastBefore = 0;
let lastBrk = false;
