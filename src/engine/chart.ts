// Draws the document's own charts. The editor keeps a chart's data and format but shows a grey box;
// this paints an SVG over it. Colours are the document's theme, so the chart matches what Word shows.
import { ed } from "../app/state";

export interface CData {
  kind: "category" | "xy";
  categories: readonly { label: string }[];
  series: readonly { name: string; values: readonly (number | null)[] }[];
}
export interface CFormat {
  type: string | null;
  title: string | null;
  legend: "none" | "top" | "bottom" | "left" | "right";
  dataLabels: boolean;
  gridlines: boolean | null;
  axes: boolean | null;
  axisTitles: { category: string | null; value: string | null } | null;
  colorsBy: "series" | "point";
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const INK = "#404040";
const GRID = "#d0d0d0";
const AXIS = "#868686";

/** About five steps of 1, 2, 2.5 or 5. */
export function ticks(lo: number, hi: number, n = 5): number[] {
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999)!;
  const out: number[] = [];
  for (let k = Math.floor(lo / step + 1e-9); ; k++) {
    out.push(+(k * step).toPrecision(12));
    if (k * step >= hi - step * 1e-9) return out;
  }
}
export const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 1 }) : String(+v.toFixed(2)));
const wide = (s: string, fs: number) => [...s].reduce((n, c) => n + (/[ilj.,'|:;!]/.test(c) ? 0.28 : /[A-ZMW@%mw]/.test(c) ? 0.68 : 0.52), 0) * fs;
const cut = (s: string, w: number, fs: number) => {
  if (wide(s, fs) <= w) return s;
  while (s.length > 1 && wide(s + "…", fs) > w) s = s.slice(0, -1);
  return s + "…";
};

/** The chart as SVG, `w` × `h` CSS pixels. */
export function chartSvg(d: CData, f: CFormat, colors: string[], w: number, h: number): string {
  const type = f.type ?? "columnClustered";
  const out: string[] = [];
  const fs = Math.max(8, Math.min(13, h / 24, w / 34));
  const T = (x: number, y: number, s: string, o: { a?: string; size?: number; bold?: boolean; rot?: number; fill?: string } = {}) =>
    out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${(o.size ?? fs).toFixed(1)}" text-anchor="${o.a ?? "start"}" fill="${o.fill ?? INK}"${o.bold ? ' font-weight="700"' : ""}${o.rot ? ` transform="rotate(${o.rot} ${x.toFixed(1)} ${y.toFixed(1)})"` : ""}>${esc(s)}</text>`);
  const L = (x1: number, y1: number, x2: number, y2: number, c = AXIS, sw = 1) => out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="${sw}"/>`);
  const col = (i: number) => colors[i % colors.length] ?? "#4F81BD";
  let [x0, y0, x1, y1] = [fs * 0.8, fs * 0.8, w - fs * 0.8, h - fs * 0.8];
  if (f.title) {
    const ts = fs * 1.5;
    T(w / 2, y0 + ts * 0.85, cut(f.title, w - fs * 2, ts), { a: "middle", size: ts, bold: true });
    y0 += ts * 1.55;
  }
  const pie = type === "pie" || type === "doughnut";
  const names = pie || f.colorsBy === "point" ? d.categories.map((c) => c.label) : d.series.map((s) => s.name);
  if (f.legend !== "none" && names.length) {
    const side = f.legend === "right" || f.legend === "left";
    const max = side ? w * 0.28 : w * 0.45;
    const lab = names.map((n) => cut(n || " ", max - fs * 1.6, fs));
    const ws = lab.map((n) => wide(n, fs) + fs * 2.4);
    if (side) {
      const lw = Math.max(...ws);
      const lx = f.legend === "right" ? x1 - lw + fs * 0.4 : x0;
      let ly = Math.max(y0 + fs, (y0 + y1) / 2 - (lab.length * fs * 1.5) / 2 + fs * 0.8);
      lab.forEach((n, i) => {
        if (ly > y1) return;
        out.push(`<rect x="${lx}" y="${ly - fs * 0.62}" width="${fs * 0.62}" height="${fs * 0.62}" fill="${col(i)}"/>`);
        T(lx + fs, ly, n);
        ly += fs * 1.5;
      });
      if (f.legend === "right") x1 -= lw + fs * 0.6;
      else x0 += lw + fs * 0.4;
    } else {
      const rows: number[][] = [[]];
      let run = 0;
      ws.forEach((v, i) => {
        if (run + v > x1 - x0 && rows.at(-1)!.length) rows.push([]), (run = 0);
        rows.at(-1)!.push(i);
        run += v;
      });
      const lh = rows.length * fs * 1.5;
      let ly = f.legend === "top" ? y0 + fs : y1 - lh + fs * 1.2;
      for (const r of rows) {
        let lx = (x0 + x1 - r.reduce((n, i) => n + ws[i], 0)) / 2;
        for (const i of r) {
          out.push(`<rect x="${lx}" y="${ly - fs * 0.62}" width="${fs * 0.62}" height="${fs * 0.62}" fill="${col(i)}"/>`);
          T(lx + fs, ly, lab[i]);
          lx += ws[i];
        }
        ly += fs * 1.5;
      }
      if (f.legend === "top") y0 += lh + fs * 0.4;
      else y1 -= lh + fs * 0.4;
    }
  }
  const S = d.series;
  if (pie) {
    const v = (S[0]?.values ?? []).map((n) => Math.max(0, n ?? 0));
    const sum = v.reduce((a, b) => a + b, 0);
    const r = Math.max(10, Math.min(x1 - x0, y1 - y0) / 2 - fs * 0.4);
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const rings = type === "doughnut" ? S.map((s) => s.values.map((n) => Math.max(0, n ?? 0))) : [v];
    rings.forEach((ring, ri) => {
      const total = ring.reduce((a, b) => a + b, 0);
      if (!total) return;
      const inner = type === "doughnut" ? r * (0.5 + (0.5 * ri) / rings.length) : 0;
      const outer = type === "doughnut" ? r * (0.5 + (0.5 * (ri + 1)) / rings.length) : r;
      let a = -Math.PI / 2;
      ring.forEach((n, i) => {
        if (!n) return;
        const b = a + (n / total) * Math.PI * 2;
        const at = (rad: number, t: number) => `${(cx + rad * Math.cos(t)).toFixed(2)} ${(cy + rad * Math.sin(t)).toFixed(2)}`;
        const big = b - a > Math.PI ? 1 : 0;
        const full = n === total;
        out.push(
          full
            ? `<circle cx="${cx}" cy="${cy}" r="${(inner + outer) / 2}" fill="none" stroke="${col(i)}" stroke-width="${outer - inner}"/>`
            : `<path d="M${at(outer, a)}A${outer} ${outer} 0 ${big} 1 ${at(outer, b)}L${at(inner, b)}${inner ? `A${inner} ${inner} 0 ${big} 0 ${at(inner, a)}` : ""}Z" fill="${col(i)}" stroke="#fff" stroke-width="1.5"/>`,
        );
        if (f.dataLabels && b - a > 0.15) {
          const m = (a + b) / 2;
          const rr = inner ? (inner + outer) / 2 : outer * 0.68;
          const s = fmt(n);
          const [tx, ty] = [cx + rr * Math.cos(m), cy + rr * Math.sin(m) + fs * 0.35];
          out.push(`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" fill="#fff" stroke="rgba(0,0,0,.45)" stroke-width="2" paint-order="stroke">${esc(s)}</text>`);
        }
        a = b;
      });
    });
    if (!sum && !rings.some((r) => r.some(Boolean))) T(cx, cy, "No values to show", { a: "middle" });
    return wrap(out, w, h, d, f);
  }
  const cats = d.categories.map((c) => c.label);
  const nums = S.flatMap((s) => s.values).filter((v): v is number => v !== null && Number.isFinite(v));
  if (!nums.length) {
    T(w / 2, h / 2, "No values to show", { a: "middle" });
    return wrap(out, w, h, d, f);
  }
  if (type === "radar") {
    const top = ticks(Math.min(0, ...nums), Math.max(...nums));
    const [lo, hi] = [top[0], top.at(-1)!];
    const [cx, cy, r] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(x1 - x0, y1 - y0) / 2 - fs * 1.6];
    const at = (i: number, v: number) => {
      const t = -Math.PI / 2 + (i / cats.length) * Math.PI * 2;
      const q = ((v - lo) / (hi - lo)) * r;
      return [cx + q * Math.cos(t), cy + q * Math.sin(t)];
    };
    for (const t of top) out.push(`<polygon points="${cats.map((_, i) => at(i, t).map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${GRID}"/>`), T(cx - 4, at(0, t)[1] + fs * 0.35, fmt(t), { a: "end", size: fs * 0.85 });
    cats.forEach((c, i) => {
      const [tx, ty] = at(i, hi + (hi - lo) * 0.12);
      T(tx, ty + fs * 0.35, cut(c, w * 0.25, fs), { a: Math.abs(tx - cx) < 4 ? "middle" : tx > cx ? "start" : "end" });
    });
    S.forEach((s, si) => out.push(`<polygon points="${s.values.map((v, i) => at(i, v ?? lo).map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${col(si)}" stroke-width="2" stroke-linejoin="round"/>`));
    return wrap(out, w, h, d, f);
  }
  const horiz = type.startsWith("bar");
  const stacked = /Stacked$/.test(type);
  const percent = /PercentStacked$/.test(type);
  const xy = d.kind === "xy" || type.startsWith("scatter");
  const totals = cats.map((_, i) => S.reduce((n, s) => n + Math.abs(s.values[i] ?? 0), 0) || 1);
  const val = (si: number, i: number) => {
    const v = S[si].values[i];
    return v === null || v === undefined ? null : percent ? (v / totals[i]) * 100 : v;
  };
  let [lo, hi] = [0, 0];
  if (stacked)
    cats.forEach((_, i) => {
      let [p, n] = [0, 0];
      S.forEach((_s, si) => {
        const v = val(si, i) ?? 0;
        if (v > 0) p += v;
        else n += v;
      });
      hi = Math.max(hi, p);
      lo = Math.min(lo, n);
    });
  else {
    lo = Math.min(...nums);
    hi = Math.max(...nums);
    // bars and areas start at zero; so does a line unless its values sit in a narrow band far from it
    if (!/^(line|scatter)/.test(type) || lo < 0 || (hi - lo) / (hi || 1) > 1 / 6) (lo = Math.min(0, lo)), (hi = Math.max(0, hi));
  }
  if (percent) [lo, hi] = [lo < 0 ? -100 : 0, 100];
  const vt = ticks(lo, hi, Math.max(3, Math.min(6, Math.floor((horiz ? x1 - x0 : y1 - y0) / (fs * (horiz ? 5 : 2.6))))));
  [lo, hi] = [vt[0], vt.at(-1)!];
  const vs = (v: number) => fmt(v) + (percent ? "%" : "");
  const axes = f.axes !== false;
  if (f.axisTitles?.category) horiz ? (T(x0 + fs * 0.8, (y0 + y1) / 2, f.axisTitles.category, { a: "middle", rot: -90, bold: true }), (x0 += fs * 1.7)) : (T((x0 + x1) / 2, y1 - fs * 0.2, f.axisTitles.category, { a: "middle", bold: true }), (y1 -= fs * 1.7));
  if (f.axisTitles?.value) horiz ? (T((x0 + x1) / 2, y1 - fs * 0.2, f.axisTitles.value, { a: "middle", bold: true }), (y1 -= fs * 1.7)) : (T(x0 + fs * 0.8, (y0 + y1) / 2, f.axisTitles.value, { a: "middle", rot: -90, bold: true }), (x0 += fs * 1.7));
  let xt: number[] = [];
  let xv: (number | null)[] = [];
  if (xy) {
    xv = cats.map((c) => (c.trim() === "" || Number.isNaN(Number(c)) ? null : Number(c)));
    if (xv.some((v) => v === null)) xv = cats.map((_, i) => i + 1);
    const known = xv as number[];
    xt = ticks(Math.min(...known) > 0 && Math.min(...known) > (Math.max(...known) - Math.min(...known)) ? Math.min(...known) : Math.min(0, ...known), Math.max(...known));
  }
  let tilt = false;
  if (axes) {
    const vw = Math.max(...vt.map((v) => wide(vs(v), fs)));
    if (horiz) {
      x0 += Math.min(w * 0.3, Math.max(...cats.map((c) => wide(c, fs)))) + fs * 0.6;
      y1 -= fs * 1.5;
    } else {
      x0 += vw + fs * 0.6;
      const room = (x1 - x0) / Math.max(1, cats.length);
      tilt = !xy && cats.some((c) => wide(c, fs) > room - 2) && cats.length <= 24;
      y1 -= tilt ? Math.min(h * 0.24, Math.max(...cats.map((c) => wide(c, fs))) * 0.72 + fs) : fs * 1.5;
    }
  }
  const V = (v: number) => (horiz ? x0 + ((v - lo) / (hi - lo)) * (x1 - x0) : y1 - ((v - lo) / (hi - lo)) * (y1 - y0));
  for (const t of vt) {
    if (f.gridlines !== false) horiz ? L(V(t), y0, V(t), y1, GRID) : L(x0, V(t), x1, V(t), GRID);
    if (axes) horiz ? T(V(t), y1 + fs * 1.2, vs(t), { a: "middle" }) : T(x0 - fs * 0.4, V(t) + fs * 0.35, vs(t), { a: "end" });
  }
  const zero = V(Math.max(lo, Math.min(hi, 0)));
  const n = Math.max(1, cats.length);
  const band = (horiz ? y1 - y0 : x1 - x0) / n;
  const C = (i: number) => (horiz ? y1 - (i + 0.5) * band : x0 + (i + 0.5) * band);
  const X = (v: number) => x0 + ((v - xt[0]) / (xt.at(-1)! - xt[0])) * (x1 - x0);
  const label = (x: number, y: number, v: number, a = "middle") => f.dataLabels && T(x, y, vs(+v.toFixed(2)), { a, size: fs * 0.92 });
  if (axes) {
    if (xy) for (const t of xt) T(X(t), y1 + fs * 1.2, fmt(t), { a: "middle" });
    else {
      const every = horiz ? Math.ceil((fs * 1.3) / band) : tilt ? 1 : Math.max(1, Math.ceil(Math.max(...cats.map((c) => wide(c, fs) + 6)) / band));
      cats.forEach((c, i) => {
        // counted back from the last, so the latest is always named
        if ((cats.length - 1 - i) % every) return;
        if (horiz) T(x0 - fs * 0.4, C(i) + fs * 0.35, cut(c, w * 0.3, fs), { a: "end" });
        else if (tilt) T(C(i) + fs * 0.3, y1 + fs, cut(c, h * 0.3, fs), { a: "end", rot: -45 });
        else T(C(i), y1 + fs * 1.2, c, { a: "middle" });
      });
    }
  }
  if (/^(column|bar)/.test(type)) {
    const k = stacked ? 1 : S.length;
    const bw = Math.max(1, (band / (k + (stacked ? 1 : 0.9))) * 1);
    cats.forEach((_, i) => {
      let [p, m] = [0, 0];
      S.forEach((_s, si) => {
        const v = val(si, i);
        if (v === null) return;
        const base = stacked ? (v >= 0 ? p : m) : 0;
        const [a, b] = [V(base), V(base + v)];
        if (stacked) v >= 0 ? (p += v) : (m += v);
        const off = stacked ? C(i) - bw / 2 : horiz ? C(i) + (k * bw) / 2 - (si + 1) * bw : C(i) - (k * bw) / 2 + si * bw;
        const c = f.colorsBy === "point" ? col(i) : col(si);
        const gap = stacked ? 0 : Math.min(1, bw * 0.06);
        out.push(horiz ? `<rect x="${Math.min(a, b).toFixed(1)}" y="${(off + gap).toFixed(1)}" width="${Math.abs(b - a).toFixed(1)}" height="${(bw - gap * 2).toFixed(1)}" fill="${c}"/>` : `<rect x="${(off + gap).toFixed(1)}" y="${Math.min(a, b).toFixed(1)}" width="${(bw - gap * 2).toFixed(1)}" height="${Math.abs(b - a).toFixed(1)}" fill="${c}"/>`);
        const raw = S[si].values[i]!;
        if (f.dataLabels) {
          if (stacked) {
            if (Math.abs(b - a) > fs * 1.2) out.push(`<text x="${(horiz ? (a + b) / 2 : C(i)).toFixed(1)}" y="${((horiz ? C(i) : (a + b) / 2) + fs * 0.32).toFixed(1)}" font-size="${(fs * 0.92).toFixed(1)}" text-anchor="middle" fill="#fff" stroke="rgba(0,0,0,.4)" stroke-width="2" paint-order="stroke">${esc(fmt(raw))}</text>`);
          } else horiz ? label(b + (v < 0 ? -3 : 3), off + bw / 2 + fs * 0.32, raw, v < 0 ? "end" : "start") : label(off + bw / 2, b + (v < 0 ? fs : -3), raw);
        }
      });
    });
  } else {
    const floor = cats.map(() => 0);
    S.forEach((s, si) => {
      const pts: ([number, number] | null)[] = s.values.map((v0, i) => {
        const v = val(si, i);
        if (v0 === null || v === null) return stacked ? [C(i), V(floor[i])] : null;
        const y = stacked ? floor[i] + v : v;
        return xy ? (xv[i] === null ? null : [X(xv[i]!), V(v)]) : [C(i), V(y)];
      });
      if (type.startsWith("area")) {
        const top = pts.map((p, i) => p ?? [C(i), zero]);
        const base = cats.map((_, i) => [C(i), V(Math.max(lo, stacked ? floor[i] : 0))]).reverse();
        out.push(`<polygon points="${[...top, ...base].map((p) => p.map((q) => q.toFixed(1)).join(",")).join(" ")}" fill="${col(si)}"${stacked ? ' stroke="#fff" stroke-width="1"' : ' fill-opacity=".85"'}/>`);
        if (stacked) s.values.forEach((_, i) => (floor[i] += val(si, i) ?? 0));
        return;
      }
      if (type !== "scatter") {
        let path = "";
        pts.forEach((p, i) => (path += p ? `${path && pts[i - 1] ? "L" : "M"}${p.map((q) => q.toFixed(1)).join(" ")}` : ""));
        out.push(`<path d="${path}" fill="none" stroke="${col(si)}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`);
      }
      if (type === "lineMarkers" || xy) for (const p of pts) if (p) out.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${Math.min(4, fs * 0.36).toFixed(1)}" fill="${col(si)}" stroke="#fff" stroke-width="1"/>`);
      if (f.dataLabels) pts.forEach((p, i) => p && label(p[0], p[1] - fs * 0.6, s.values[i]!));
    });
  }
  if (axes) {
    horiz ? L(zero, y0, zero, y1) : L(x0, zero, x1, zero);
    if (xy) L(x0, y0, x0, y1);
  }
  return wrap(out, w, h, d, f);
}
function wrap(out: string[], w: number, h: number, d: CData, f: CFormat) {
  const what = `${f.title ? `${f.title}. ` : ""}Chart of ${d.series.map((s) => s.name).join(", ")} for ${d.categories.map((c) => c.label).join(", ")}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" role="img" aria-label="${esc(what)}" font-family="Calibri, Carlito, 'Segoe UI', sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>${out.join("")}</svg>`;
}

const rgb = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.replace("#", "").slice(i, i + 2), 16) / 255);
/** A theme colour, lighter or darker by `shift` percent of its lightness (as Word's palette does). */
export function shade(hex: string, shift = 0): string {
  const c = rgb(hex).map((v) => {
    const s = Math.abs(shift) > 1 ? shift / 100 : shift;
    return Math.round((s >= 0 ? v + (1 - v) * s : v * (1 + s)) * 255);
  });
  return "#" + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}
export function resolveColors(format: any): string[] {
  const theme = Object.fromEntries(ed().getDocumentThemeColors().map((t) => [t.slot, t.hex.startsWith("#") ? t.hex : `#${t.hex}`]));
  const slot = (n: string) => theme[{ bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" }[n] ?? n] ?? theme[n] ?? "#4F81BD";
  const one = (c: any) => (typeof c === "string" ? (c.startsWith("#") ? c : `#${c}`) : shade(slot(c.theme), c.shift ?? 0));
  return (format.colors as any[]).map((c) => one(c.color ?? c.automatic));
}

/** Paint every chart placeholder inside `root`. `cache` avoids drawing the same thing twice. */
export function paintCharts(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>(".docx-drawing-placeholder[data-drawing-node-id]")) {
    const id = el.dataset.drawingNodeId!;
    const data = ed().query({ type: "chartData", drawingNodeId: id } as any) as any;
    const format = ed().query({ type: "chartFormat", drawingNodeId: id } as any) as any;
    if (!data?.ok || !format?.ok) continue;
    const [w, h] = [parseFloat(el.style.width) || el.clientWidth, parseFloat(el.style.height) || el.clientHeight];
    if (!w || !h) continue;
    const key = JSON.stringify([data.data, format.format, Math.round(w), Math.round(h)]);
    let host = el.querySelector<HTMLElement>(":scope > .aiw-chart");
    if (host?.dataset.key === key) continue;
    if (!host) {
      host = document.createElement("div");
      host.className = "aiw-chart";
      host.contentEditable = "false";
      el.append(host);
    }
    host.dataset.key = key;
    host.innerHTML = chartSvg(data.data, format.format, resolveColors(format.format), Math.round(w), Math.round(h));
  }
}
/** Keep the charts on the pages painted. Returns the stop function. */
export function watchCharts(viewport: HTMLElement): () => void {
  let due = 0;
  const go = () => {
    if (!due)
      due = requestAnimationFrame(() => {
        due = 0;
        paintCharts(viewport);
      });
  };
  const mo = new MutationObserver((ms) => {
    if (ms.some((m) => !(m.target as Element).closest?.(".aiw-chart"))) go();
  });
  mo.observe(viewport, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
  const off = ed().on("change", go);
  go();
  return () => (mo.disconnect(), off(), cancelAnimationFrame(due));
}
