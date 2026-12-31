// A designed chart in the document: a picture that carries its own figures (in the PNG, where Word leaves them),
// so it looks the same in Word, on paper and in a PDF and can still be edited here.
import { app, ed, set } from "../app/state";
import regular from "../fonts/Inter-Regular.ttf?url";
import bold from "../fonts/Inter-Bold.ttf?url";
import { beginGroup, endGroup } from "../app/undo";
import { getSpec, putSpec } from "./chartpng";
import { PALETTES, draw, heightOf, inWords, type Look, type Spec } from "./designs";
import { resolveColors } from "./chart";

// ---- drawing ----
const OFFICE = "#4f81bd";
const theme = () => resolveColors({ colors: [1, 2, 3, 4, 5, 6].map((n) => ({ color: null, automatic: { theme: `accent${n}` } })) });
/** The document's own colours when it has been given some, or the modern set. */
export function colorsOf(name: string): string[] {
  if (PALETTES[name]) return PALETTES[name].colors;
  const t = theme();
  return t[0].toLowerCase() === OFFICE ? PALETTES.modern.colors : t;
}
/** The face the document's text is in, so the chart belongs to the page. */
function face(): string {
  const n = ed().getDocumentStyles().find((s) => s.styleId === "Normal")?.preview.fontFamily;
  return n && !/[<>"'&;{}]/.test(n) ? n : "Calibri";
}
const ctx = document.createElement("canvas").getContext("2d")!;
export function lookOf(s: Spec): Look {
  const font = `'${face()}', Calibri, Carlito, 'Segoe UI', sans-serif`;
  return { colors: colorsOf(s.colors), font, measure: (t, size, b) => ((ctx.font = `${b ? 700 : 400} ${size}px ${font}`), ctx.measureText(t).width) };
}
let faces: Promise<string> | null = null;
/** Inter comes with this app and may not be on the computer: a picture being drawn can only use it if it brings it along. */
const interCss = () =>
  (faces ??= Promise.all(
    [[regular, 400], [bold, 700]].map(async ([url, w]) => {
      const b = await (await fetch(url as string)).blob();
      const data = await new Promise<string>((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(r.result as string);
        r.onerror = () => no(r.error);
        r.readAsDataURL(b);
      });
      return `@font-face{font-family:Inter;font-weight:${w};src:url(${data})}`;
    }),
  ).then((l) => l.join("")).catch(() => ((faces = null), "")));
const SCALE = 3;
export async function picture(s: Spec, w: number, h: number) {
  const url = URL.createObjectURL(new Blob([draw(s, lookOf(s), w, h, face() === "Inter" ? await interCss() : "")], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    [c.width, c.height] = [w * SCALE, h * SCALE];
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const png = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The chart could not be drawn."))), "image/png"));
    return { bytes: putSpec(new Uint8Array(await png.arrayBuffer()), s), mime: "image/png", w: w * 0.75, h: h * 0.75, alt: inWords(s) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Take the chosen picture or chart away and put something else in its place, as one step. */
export async function swap(id: string, put: () => Promise<number> | number) {
  beginGroup(crypto.randomUUID(), "Change Chart Type");
  let n = 1;
  try {
    if (!ed().exec({ type: "deleteImage", drawingNodeId: id } as any).ok) throw new Error("This chart can't be changed.");
    n += await put();
  } finally {
    endGroup(n);
  }
}
/** The width of the text, in CSS pixels. */
export function room() {
  const p = ed().getPageSetup();
  const pt = p ? (p.pageWidthTwips - p.marginsTwips.left - p.marginsTwips.right) / 20 : 450;
  return Math.round(Math.max(280, Math.min(760, pt / 0.75)));
}
export const ready = (s: Spec, w = room()) => picture(s, w, heightOf(s, w));

// ---- in the document ----
export interface Picked {
  id: string;
  spec: Spec;
}
const EMU = 9525;
/** Draw the chosen chart again from new figures, in the size it has. */
export async function redraw(old: Spec, s: Spec) {
  const im = ed().snapshot().image;
  if (!im) throw new Error("Click the chart first.");
  const w = Math.round(Math.max(280, Math.min(900, im.widthEmu / EMU)));
  // more or fewer rows need another height; otherwise the shape it was given stays
  const same = old.type === s.type && heightOf(old, w) === heightOf(s, w);
  const h = same ? Math.round((im.heightEmu / im.widthEmu) * w) : heightOf(s, w);
  const p = await picture(s, w, h);
  beginGroup(crypto.randomUUID(), "Chart");
  try {
    const r = await ed().executeImageCommand({ type: "replaceImage", data: p.bytes, mime: "image/png" });
    if (!r.ok) throw new Error("This chart can't be changed.");
    ed().exec({ type: "setImageProperties", description: p.alt, ...(same ? {} : { heightEmu: Math.round((im.widthEmu * h) / w) }) } as any);
  } finally {
    endGroup(2);
  }
}
let last = "";
/** When a picture is chosen, see whether it is one of these charts. */
export function watchPicked(): () => void {
  const look = async () => {
    const im = ed().snapshot().image;
    const src = im ? document.querySelector<HTMLImageElement>(`.desk-view [data-drawing-node-id="${CSS.escape(im.id)}"] img, .desk-view img[data-drawing-node-id="${CSS.escape(im.id)}"]`)?.src : undefined;
    const key = im ? `${im.id} ${src}` : "";
    if (key === last) return;
    last = key;
    const spec = src ? getSpec(new Uint8Array(await (await fetch(src)).arrayBuffer().catch(() => new ArrayBuffer(0)))) : null;
    if (key === last && (spec || app().picked)) set({ picked: spec && im ? { id: im.id, spec } : null, tick: app().tick + 1 });
  };
  const go = () => void look().catch(() => {});
  const offs = [ed().on("selectionChange", go), ed().on("change", go)];
  return () => offs.forEach((f) => f());
}
