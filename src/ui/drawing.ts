// Drawing a curve, a freeform or a scribble straight on the page, as Word does it: a layer over the page takes the
// mouse until the line is finished, and the line then becomes a shape.
import { ed, fail, focusDoc, notify } from "../app/state";
import { insertShape } from "../doc/features";
import { smooth, type Pt } from "../doc/shapes";

export type DrawKind = "curve" | "freeform" | "scribble";
const TIPS: Record<DrawKind, string> = {
  curve: "Click to place points. Double-click to finish, or click the first point to close the shape. Esc cancels.",
  freeform: "Click to place corners. Double-click to finish, or click the first corner to close the shape. Esc cancels.",
  scribble: "Hold the mouse button down and draw. Esc cancels.",
};
let stop: (() => void) | null = null;
export const straight = (p: Pt[], closed: boolean) => p.map((q, i) => `${i ? "L" : "M"}${q[0]} ${q[1]}`).join("") + (closed ? "Z" : "");
/** Leaves out points that change nothing: within `tol` of the line between their neighbours (Douglas and Peucker). */
export function thin(p: Pt[], tol: number): Pt[] {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)!];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [far, at] = [0, 0];
  p.forEach((q, i) => {
    const d = len < 1e-6 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / len;
    if (d > far) [far, at] = [d, i];
  });
  return far <= tol ? [a, b] : [...thin(p.slice(0, at + 1), tol).slice(0, -1), ...thin(p.slice(at), tol)];
}
/** The box a path fills, curves included. */
function extent(d: string): DOMRect {
  const svg = document.body.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  const path = svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  path.setAttribute("d", d);
  const b = path.getBBox();
  svg.remove();
  return b;
}
export function startDrawing(kind: DrawKind) {
  stop?.();
  const host = document.querySelector<HTMLElement>(".desk-view");
  if (!host) return;
  const layer = document.createElement("div");
  layer.className = "drawing";
  layer.innerHTML = `<svg aria-hidden="true"><path fill="none" stroke="#c4661a" stroke-width="2" stroke-linejoin="round"/><g></g></svg><div class="drawing-tip" role="status">${TIPS[kind]}</div>`;
  host.append(layer);
  const [line, dots] = [layer.querySelector("path")!, layer.querySelector("g")!];
  let page: HTMLElement | null = null;
  let pts: Pt[] = [];
  let hover: Pt | null = null;
  let down = false;
  const shape = (p: Pt[], closed: boolean) => (kind === "freeform" ? straight(p, closed) : smooth(p, closed));
  const at = (e: MouseEvent): Pt => { const r = layer.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const near = (a: Pt, b: Pt, d = 9) => Math.hypot(a[0] - b[0], a[1] - b[1]) < d;
  const paint = () => {
    const p = hover && !down ? [...pts, hover] : pts;
    line.setAttribute("d", p.length > 1 ? shape(p, false) : "");
    dots.innerHTML = kind === "scribble" ? "" : pts.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="${i ? 3 : 4.5}" fill="${i ? "#c4661a" : "#fff"}" stroke="#c4661a" stroke-width="1.5"/>`).join("");
  };
  const pageAt = (e: MouseEvent) => [...document.querySelectorAll<HTMLElement>(".desk-view .docx-page")].find((q) => { const r = q.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }) ?? null;
  stop = () => {
    layer.remove();
    removeEventListener("keydown", key, true);
    stop = null;
    focusDoc();
  };
  const finish = (closed: boolean) => {
    const p = kind === "scribble" ? thin(pts, 1.2) : pts;
    const on = page;
    const off = layer.getBoundingClientRect();
    stop?.();
    if (p.length < 2 || !on) return;
    const d = shape(p, closed && p.length > 2);
    const b = extent(d);
    if (b.width < 3 && b.height < 3) return;
    const r = on.getBoundingClientRect();
    // the page is drawn at 96 dots to the inch, then zoomed
    const cm = (r.width / on.offsetWidth) * (96 / 2.54);
    const [w, h] = [Math.max(b.width, 0.5), Math.max(b.height, 0.5)];
    let i = 0;
    const path = d.replace(/-?\d+(?:\.\d+)?/g, (v) => (i++ % 2 ? ((Number(v) - b.y) / h) * 1000 : ((Number(v) - b.x) / w) * 1000).toFixed(2));
    // it belongs to a paragraph of the page it is drawn on
    const spot = (y: number) => ed().positionAtPoint(r.left + r.width / 2, y);
    let to: ReturnType<typeof spot> = null;
    for (const f of [b.y + off.top, r.top + r.height * 0.12, r.top + r.height * 0.3, r.top + r.height * 0.6]) if ((to = spot(Math.max(r.top + 2, Math.min(r.bottom - 2, f))))) break;
    const name = kind === "curve" ? "Curve" : kind === "freeform" ? "Freeform" : "Scribble";
    void insertShape({ id: kind, label: name, w: w / cm, h: h / cm, line: !(closed && p.length > 2), path }, { x: (b.x + off.left - r.left) / cm, y: (b.y + off.top - r.top) / cm }, to?.paragraphId).catch(fail).finally(focusDoc);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" && e.key !== "Enter" && e.key !== "Backspace") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") stop?.();
    else if (e.key === "Enter") finish(false);
    else (pts.pop(), paint());
  };
  addEventListener("keydown", key, true);
  layer.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    page ??= pageAt(e);
    if (!page) return void notify("info", "Draw on the page.");
    const q = at(e);
    if (kind === "scribble") {
      pts = [q];
      down = true;
      layer.setPointerCapture(e.pointerId);
    } else if (pts.length > 2 && near(q, pts[0])) return finish(true);
    else if (!pts.length || !near(q, pts.at(-1)!, 3)) pts.push(q);
    paint();
  });
  layer.addEventListener("pointermove", (e) => {
    hover = at(e);
    if (down && !near(hover, pts.at(-1)!, 2)) pts.push(hover);
    paint();
  });
  layer.addEventListener("pointerup", () => {
    if (!down) return;
    down = false;
    finish(pts.length > 12 && near(pts[0], pts.at(-1)!, 12));
  });
  layer.addEventListener("dblclick", (e) => (e.preventDefault(), finish(false)));
  // scrolling still works, and takes the unfinished line with it only by starting again
  layer.addEventListener("wheel", () => pts.length || (layer.style.pointerEvents = "none", setTimeout(() => (layer.style.pointerEvents = ""), 120)), { passive: true });
}
