// Word features written straight into the document (see surgery.ts).
import { bodyParagraphs, ed, notify, set, x } from "../app/state";
import { colsXml, resync, type ColumnOpts } from "./design";
import { NS, Pkg, allSections, attr, closest, esc, frag, kid, kids, paragraphs, props, readPkg, sectionOf, selectedParagraphs, selectedRuns, setProp, surgery, surgeryHere, type Sel } from "./surgery";

const hexOf = (c: string) => c.replace("#", "").toUpperCase();

// ---- characters ------------------------------------------------------------------------------
export interface FontEffects {
  dstrike?: boolean;
  smallCaps?: boolean;
  caps?: boolean;
  vanish?: boolean;
  shadow?: boolean;
  outline?: boolean;
  underline?: string | null;
  underlineColor?: string | null;
  /** points, + expanded, − condensed */
  spacing?: number;
  /** percent */
  scale?: number;
  /** points raised (−: lowered) */
  position?: number;
}
export function applyEffects(f: FontEffects) {
  return surgeryHere((_p, sel) => {
    const runs = selectedRuns(sel);
    if (!runs.length) {
      notify("info", "Select the text to change first.");
      return false;
    }
    for (const r of runs) {
      const rp = props(r, "rPr");
      for (const k of ["dstrike", "smallCaps", "caps", "vanish", "shadow", "outline"] as const) if (f[k] !== undefined) setProp(rp, k, f[k] ? `<w:${k}/>` : null);
      if (f.underline !== undefined) setProp(rp, "u", f.underline ? `<w:u w:val="${f.underline}"${f.underlineColor ? ` w:color="${hexOf(f.underlineColor)}"` : ""}/>` : null);
      if (f.spacing !== undefined) setProp(rp, "spacing", f.spacing ? `<w:spacing w:val="${Math.round(f.spacing * 20)}"/>` : null);
      if (f.scale !== undefined) setProp(rp, "w", f.scale !== 100 ? `<w:w w:val="${f.scale}"/>` : null);
      if (f.position !== undefined) setProp(rp, "position", f.position ? `<w:position w:val="${Math.round(f.position * 2)}"/>` : null);
    }
  });
}
/** What the selection has now, for the Font dialog. */
export async function readEffects(): Promise<FontEffects> {
  const { selection } = await import("./surgery");
  const pkg = await readPkg();
  const sel = selection(pkg);
  const rp = sel && selectedRuns(sel)[0] && kid(selectedRuns(sel)[0], "rPr");
  if (!rp) return { underline: null, spacing: 0, scale: 100, position: 0 };
  const on = (n: string) => !!kid(rp, n) && !["0", "false"].includes(attr(kid(rp, n), "val") ?? "");
  return {
    dstrike: on("dstrike"),
    smallCaps: on("smallCaps"),
    caps: on("caps"),
    vanish: on("vanish"),
    shadow: on("shadow"),
    outline: on("outline"),
    underline: attr(kid(rp, "u"), "val"),
    underlineColor: attr(kid(rp, "u"), "color") ? `#${attr(kid(rp, "u"), "color")}` : null,
    spacing: Number(attr(kid(rp, "spacing"), "val") ?? 0) / 20,
    scale: Number(attr(kid(rp, "w"), "val") ?? 100),
    position: Number(attr(kid(rp, "position"), "val") ?? 0) / 2,
  };
}

export type CaseKind = "sentence" | "lower" | "upper" | "title" | "toggle";
export function convertCase(texts: string[], kind: CaseKind): string[] {
  let fresh = true;
  let prev = " ";
  return texts.map((t) => {
    if (kind === "lower") return t.toLowerCase();
    if (kind === "upper") return t.toUpperCase();
    if (kind === "toggle") return [...t].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join("");
    let out = "";
    for (const c of t) {
      const letter = /[\p{L}\p{N}]/u.test(c);
      if (kind === "title") out += letter && !/[\p{L}\p{N}'’]/u.test(prev) ? c.toUpperCase() : c.toLowerCase();
      else {
        out += letter && fresh ? c.toUpperCase() : c.toLowerCase();
        if (letter) fresh = false;
        else if (/[.!?]/.test(c)) fresh = true;
      }
      prev = c;
    }
    return out;
  });
}
export function changeCase(kind: CaseKind) {
  return surgeryHere((_p, sel) => {
    const runs = selectedRuns(sel);
    const byP = new Map<Element | null, Element[]>();
    for (const r of runs) {
      const p = closest(r, "p");
      byP.set(p, [...(byP.get(p) ?? []), ...kids(r, "t")]);
    }
    for (const ts of byP.values()) convertCase(ts.map((t) => t.textContent ?? ""), kind).forEach((s, i) => (ts[i].textContent = s));
  });
}
const CYCLE: CaseKind[] = ["lower", "title", "upper"];
export function cycleCase() {
  const t = ed().query({ type: "selectedText" }) as string;
  const now = t === t.toUpperCase() && t !== t.toLowerCase() ? 2 : t === t.toLowerCase() ? 0 : 1;
  return changeCase(CYCLE[(now + 1) % 3]);
}

// ---- paragraphs ------------------------------------------------------------------------------
export type Edge = "top" | "bottom" | "left" | "right" | "between";
export function paragraphBorders(edges: Edge[] | "none", o: { style?: string; size?: number; color?: string } = {}) {
  const b = (n: string) => `<w:${n} w:val="${o.style ?? "single"}" w:sz="${Math.round((o.size ?? 0.5) * 8)}" w:space="${n === "left" || n === "right" ? 4 : 1}" w:color="${hexOf(o.color ?? "auto").replace("AUTO", "auto")}"/>`;
  return surgeryHere((_p, sel) => {
    for (const p of selectedParagraphs(sel)) {
      const pp = props(p, "pPr");
      const old = kid(pp, "pBdr");
      // one edge is added to those already there, as in Word
      const keep = (e: Edge) => edges.length === 1 && old && kid(old, e) ? new XMLSerializer().serializeToString(kid(old, e)!) : "";
      setProp(pp, "pBdr", edges === "none" ? null : `<w:pBdr>${(["top", "left", "bottom", "right", "between"] as Edge[]).map((e) => (edges.includes(e) ? b(e) : keep(e))).join("")}</w:pBdr>`);
    }
  });
}
export function shading(color: string | null) {
  return surgeryHere((_p, sel) => {
    const xml = color && `<w:shd w:val="clear" w:color="auto" w:fill="${hexOf(color)}"/>`;
    const collapsed = sel.from === sel.to && sel.start === sel.end;
    const whole = sel.from !== sel.to || collapsed;
    if (whole) for (const p of selectedParagraphs(sel)) setProp(props(p, "pPr"), "shd", xml);
    else for (const r of selectedRuns(sel)) setProp(props(r, "rPr"), "shd", xml);
  });
}
export function dropCap(kind: "none" | "drop" | "margin", lines = 3) {
  return surgeryHere((pkg, sel) => {
    const p = sel.ps[sel.from];
    const prev = p.previousElementSibling;
    const frame = (e: Element | null) => (e && kid(e, "pPr") ? kid(kid(e, "pPr")!, "framePr") : undefined);
    const old = attr(frame(p), "dropCap") ? p : prev && attr(frame(prev), "dropCap") ? prev : null;
    let target = p;
    if (old) {
      // put the letter back first
      target = old === p ? (p.nextElementSibling as Element) : p;
      const letters = kids(old, "r");
      const first = kid(target, "pPr");
      for (const r of letters) {
        const rp = kid(r, "rPr");
        if (rp) for (const n of ["sz", "szCs", "position"]) setProp(rp, n, null);
      }
      if (first) first.after(...letters);
      else target.prepend(...letters);
      old.remove();
    }
    if (kind === "none") return !!old;
    const run = kids(target, "r").find((r) => kids(r, "t").some((t) => t.textContent));
    const t = run && kids(run, "t")[0];
    if (!run || !t?.textContent) {
      notify("info", "A drop cap needs a paragraph that starts with text.");
      return false;
    }
    const letter = [...t.textContent][0];
    t.textContent = t.textContent.slice(letter.length);
    t.setAttribute("xml:space", "preserve");
    const size = Math.round((ed().snapshot().formatting?.fontSizePt ?? 11) * 1.22 * lines * 1.18 * 2);
    const font = kid(run, "rPr") && kid(kid(run, "rPr")!, "rFonts") ? new XMLSerializer().serializeToString(kid(kid(run, "rPr")!, "rFonts")!) : "";
    const [cap] = frag(
      pkg.doc,
      `<w:p><w:pPr><w:keepNext/><w:framePr w:dropCap="${kind}" w:lines="${lines}" w:wrap="around" w:vAnchor="text" w:hAnchor="${kind === "margin" ? "page" : "text"}"/><w:spacing w:after="0" w:line="${Math.round(lines * 1.15 * 13.4 * 20)}" w:lineRule="exact"/></w:pPr><w:r><w:rPr>${font}<w:position w:val="-6"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t>${esc(letter)}</w:t></w:r></w:p>`,
    );
    target.before(cap);
  });
}

/** Bullets and numbering beyond the two standard buttons. */
export type ListStyle = { kind: "bullet" | "number"; levels: { fmt: string; text: string; font?: string }[] };
const bullet = (...t: string[]): ListStyle => ({ kind: "bullet", levels: t.map((c) => ({ fmt: "bullet", text: c })) });
const num = (...l: [string, string][]): ListStyle => ({ kind: "number", levels: l.map(([fmt, text]) => ({ fmt, text })) });
export const LISTS: { id: string; label: string; style: ListStyle }[] = [
  { id: "disc", label: "•", style: bullet("•", "◦", "▪") },
  { id: "circle", label: "◦", style: bullet("◦", "•", "▪") },
  { id: "square", label: "▪", style: bullet("▪", "•", "◦") },
  { id: "arrow", label: "➢", style: bullet("➢", "•", "◦") },
  { id: "tick", label: "✓", style: bullet("✓", "•", "◦") },
  { id: "diamond", label: "❖", style: bullet("❖", "•", "◦") },
  { id: "dash", label: "–", style: bullet("–", "–", "–") },
  { id: "n1", label: "1.", style: num(["decimal", "%1."], ["lowerLetter", "%2."], ["lowerRoman", "%3."]) },
  { id: "n2", label: "1)", style: num(["decimal", "%1)"], ["lowerLetter", "%2)"], ["lowerRoman", "%3)"]) },
  { id: "n3", label: "I.", style: num(["upperRoman", "%1."], ["upperLetter", "%2."], ["decimal", "%3."]) },
  { id: "n4", label: "A.", style: num(["upperLetter", "%1."], ["decimal", "%2."], ["lowerLetter", "%3."]) },
  { id: "n5", label: "a)", style: num(["lowerLetter", "%1)"], ["lowerRoman", "%2)"], ["decimal", "%3)"]) },
  { id: "n6", label: "i.", style: num(["lowerRoman", "%1."], ["lowerLetter", "%2."], ["decimal", "%3."]) },
  { id: "m1", label: "1 / a / i", style: num(["decimal", "%1)"], ["lowerLetter", "%2)"], ["lowerRoman", "%3)"]) },
  { id: "m2", label: "1 / 1.1 / 1.1.1", style: num(["decimal", "%1."], ["decimal", "%1.%2."], ["decimal", "%1.%2.%3."]) },
];
function addList(pkg: Pkg, s: ListStyle): string {
  if (!pkg.has("word/numbering.xml"))
    pkg.add("numbering.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${NS.w}"/>`, "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml", `${NS.r}/numbering`);
  const d = pkg.part("word/numbering.xml");
  const root = d.documentElement;
  const max = (n: string, a: string) => Math.max(-1, ...kids(root, n).map((e) => Number(attr(e, a))));
  const abs = max("abstractNum", "abstractNumId") + 1;
  const id = Math.max(0, max("num", "numId")) + 1;
  const lvls = Array.from({ length: 9 }, (_, i) => {
    const l = s.levels[i % s.levels.length];
    const text = i < s.levels.length ? l.text : l.text.replace(/%\d/g, () => `%${i + 1}`);
    return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${l.fmt}"/><w:lvlText w:val="${esc(text)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="${text.length > 5 ? 720 : 360}"/></w:pPr></w:lvl>`;
  }).join("");
  const [a, n] = frag(d, `<w:abstractNum w:abstractNumId="${abs}"><w:multiLevelType w:val="multilevel"/>${lvls}</w:abstractNum><w:num w:numId="${id}"><w:abstractNumId w:val="${abs}"/></w:num>`);
  const firstNum = kids(root, "num")[0];
  root.insertBefore(a, firstNum ?? null);
  root.append(n);
  return String(id);
}
export function applyList(id: string) {
  const s = LISTS.find((l) => l.id === id)!.style;
  return surgeryHere((pkg, sel) => {
    const num = addList(pkg, s);
    for (const p of selectedParagraphs(sel)) {
      const pp = props(p, "pPr");
      const lvl = attr(kid(kid(pp, "numPr") ?? pp, "ilvl"), "val") ?? "0";
      setProp(pp, "numPr", `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${num}"/></w:numPr>`);
      setProp(pp, "ind", null);
      if (hasStyle(pkg, "ListParagraph") && ["Normal", null].includes(attr(kid(pp, "pStyle"), "val"))) setProp(pp, "pStyle", '<w:pStyle w:val="ListParagraph"/>');
    }
  });
}

const hasStyle = (pkg: Pkg, id: string) => pkg.has("word/styles.xml") && kids(pkg.part("word/styles.xml").documentElement, "style").some((e) => attr(e, "styleId") === id);
/** The Bullets and Numbering buttons. As in Word: joins the list above, and gives plain text the List Paragraph style. */
export function toggleList(kind: "bullet" | "ordered") {
  return surgeryHere((pkg, sel) => {
    const numId = (p: Element | undefined) => {
      const n = p && kid(p, "pPr") && kid(kid(p, "pPr")!, "numPr");
      return n ? attr(kid(n, "numId"), "val") : null;
    };
    const kindOf = (id: string | null) => {
      if (!id || id === "0" || !pkg.has("word/numbering.xml")) return null;
      const root = pkg.part("word/numbering.xml").documentElement;
      const abs = attr(kid(kids(root, "num").find((n) => attr(n, "numId") === id) ?? root, "abstractNumId"), "val");
      const lvl = kid(kids(root, "abstractNum").find((n) => attr(n, "abstractNumId") === abs) ?? root, "lvl");
      return lvl ? (attr(kid(lvl, "numFmt"), "val") === "bullet" ? "bullet" : "ordered") : null;
    };
    const ps = selectedParagraphs(sel);
    const style = (pp: Element) => attr(kid(pp, "pStyle"), "val");
    if (ps.every((p) => kindOf(numId(p)) === kind)) {
      for (const p of ps) {
        const pp = props(p, "pPr");
        setProp(pp, "numPr", null);
        setProp(pp, "ind", null);
        if (style(pp) === "ListParagraph") setProp(pp, "pStyle", null);
      }
      return;
    }
    const above = numId(sel.ps[sel.from - 1]);
    const num = kindOf(above) === kind ? above! : addList(pkg, LISTS.find((l) => l.id === (kind === "bullet" ? "disc" : "n1"))!.style);
    const plain = hasStyle(pkg, "ListParagraph");
    for (const p of ps) {
      const pp = props(p, "pPr");
      const lvl = attr(kid(kid(pp, "numPr") ?? pp, "ilvl"), "val") ?? "0";
      setProp(pp, "numPr", `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${num}"/></w:numPr>`);
      setProp(pp, "ind", null);
      if (plain && (!style(pp) || style(pp) === "Normal")) setProp(pp, "pStyle", '<w:pStyle w:val="ListParagraph"/>');
    }
  });
}

/** Sort paragraphs, or the rows of the table the caret is in. */
export function sort(o: { by: "text" | "number" | "date"; desc: boolean; header: boolean; column: number }) {
  const key = (s: string) => (o.by === "number" ? parseFloat(s.replace(/[^\d.-]/g, "")) || 0 : o.by === "date" ? Date.parse(s) || 0 : s.trim());
  const cmp = (a: string, b: string) => {
    const [p, q] = [key(a), key(b)];
    const r = typeof p === "string" ? p.localeCompare(q as string, undefined, { sensitivity: "base" }) : p - (q as number);
    return o.desc ? -r : r;
  };
  return surgeryHere((_p, sel) => {
    const table = closest(sel.ps[sel.from], "tbl");
    let items = table ? kids(table, "tr") : selectedParagraphs(sel);
    if (o.header) items = items.slice(1);
    if (items.length < 2) {
      notify("info", "Select the paragraphs to sort, or click in a table.");
      return false;
    }
    const text = (e: Element) => (table ? (kids(e, "tc")[o.column]?.textContent ?? "") : (e.textContent ?? ""));
    const mark = items[0].ownerDocument.createComment("sort");
    items[0].before(mark);
    const sorted = [...items].sort((a, b) => cmp(text(a), text(b)));
    mark.before(...sorted);
    mark.remove();
  });
}

// ---- page ------------------------------------------------------------------------------------
const scoped = (pkg: Pkg, sel: Sel | null, all: boolean) => (all || !sel ? allSections(pkg) : [sectionOf(pkg, sel.ps, sel.from)]);
export function columns(n: number, o: ColumnOpts = {}) {
  return surgery((pkg, sel) => {
    for (const s of scoped(pkg, sel, false)) {
      const sz = kid(s, "pgSz");
      const mar = kid(s, "pgMar");
      const width = Number(attr(sz, "w")) - Number(attr(mar, "left")) - Number(attr(mar, "right"));
      setProp(s, "cols", colsXml(width, n, o));
    }
  });
}
export function pageBorders(o: { style: string; size: number; color: string } | null) {
  return surgery((pkg) => {
    for (const s of allSections(pkg)) setProp(s, "pgBorders", o && `<w:pgBorders w:offsetFrom="page">${["top", "left", "bottom", "right"].map((e) => `<w:${e} w:val="${o.style}" w:sz="${Math.round(o.size * 8)}" w:space="24" w:color="${hexOf(o.color)}"/>`).join("")}</w:pgBorders>`);
  });
}
export async function setPageColor(color: string | null) {
  const ok = await surgery((pkg) => {
    const root = pkg.doc.documentElement;
    kid(root, "background")?.remove();
    if (color) root.insertBefore(frag(pkg.doc, `<w:background w:color="${hexOf(color)}"/>`)[0], pkg.body);
    if (pkg.has("word/settings.xml")) {
      const st = pkg.part("word/settings.xml").documentElement;
      kid(st, "displayBackgroundShape")?.remove();
      if (color) {
        const after = ["writeProtection", "view", "zoom", "removePersonalInformation", "removeDateAndTime", "doNotDisplayPageBoundaries"];
        const at = [...st.children].find((c) => !after.includes(c.localName));
        st.insertBefore(frag(pkg.part("word/settings.xml"), "<w:displayBackgroundShape/>")[0], at ?? null);
      }
    }
  });
  if (ok) set({ pageColor: color });
}
export const lineNumbers = (mode: "none" | "continuous" | "newPage" | "newSection") =>
  surgery((pkg) => {
    for (const s of allSections(pkg)) setProp(s, "lnNumType", mode === "none" ? null : `<w:lnNumType w:countBy="1" w:restart="${mode}"/>`);
  });
export const pageVerticalAlign = (v: "top" | "center" | "both" | "bottom") =>
  surgery((pkg, sel) => {
    for (const s of scoped(pkg, sel, false)) setProp(s, "vAlign", v === "top" ? null : `<w:vAlign w:val="${v}"/>`);
  });

// ---- styles ----------------------------------------------------------------------------------
export interface StyleSpec {
  id?: string;
  name: string;
  based?: string;
  font?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string | null;
  align?: string;
  before?: number;
  after?: number;
  line?: number;
}
export function saveStyle(s: StyleSpec) {
  return surgery((pkg) => {
    const d = pkg.part("word/styles.xml");
    let e = s.id ? kids(d.documentElement, "style").find((q) => attr(q, "styleId") === s.id) : undefined;
    const isNew = !e;
    if (!e) {
      const id = s.name.replace(/[^\p{L}\p{N}]/gu, "") || "Style";
      if (kids(d.documentElement, "style").some((q) => attr(q, "styleId") === id)) {
        notify("warn", `There is already a style called ${s.name}. Choose another name.`);
        return false;
      }
      s.id = id;
      [e] = frag(d, `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${esc(id)}"><w:name w:val="${esc(s.name)}"/><w:basedOn w:val="${esc(s.based ?? "Normal")}"/><w:uiPriority w:val="0"/><w:qFormat/></w:style>`);
      d.documentElement.append(e);
    }
    const type = attr(e, "type");
    let rp = kid(e, "rPr");
    if (!rp) {
      [rp] = frag(d, "<w:rPr/>");
      e.insertBefore(rp, kid(e, "tblPr") ?? null);
    }
    if (s.font) setProp(rp, "rFonts", `<w:rFonts w:ascii="${esc(s.font)}" w:hAnsi="${esc(s.font)}" w:cs="${esc(s.font)}"/>`);
    const flag = (n: string, v?: boolean) => v !== undefined && setProp(rp!, n, v ? `<w:${n}/>` : `<w:${n} w:val="0"/>`);
    flag("b", s.bold);
    flag("i", s.italic);
    if (s.underline !== undefined) setProp(rp, "u", `<w:u w:val="${s.underline ? "single" : "none"}"/>`);
    if (s.size) {
      setProp(rp, "sz", `<w:sz w:val="${Math.round(s.size * 2)}"/>`);
      setProp(rp, "szCs", `<w:szCs w:val="${Math.round(s.size * 2)}"/>`);
    }
    if (s.color !== undefined) setProp(rp, "color", s.color ? `<w:color w:val="${hexOf(s.color)}"/>` : null);
    if (type === "paragraph") {
      let pp = kid(e, "pPr");
      if (!pp) {
        [pp] = frag(d, "<w:pPr/>");
        e.insertBefore(pp, rp);
      }
      if (s.align) setProp(pp, "jc", `<w:jc w:val="${s.align === "justify" ? "both" : s.align}"/>`);
      if (s.before !== undefined || s.after !== undefined || s.line !== undefined) {
        const old = kid(pp, "spacing");
        const v = (n: string, now: number | undefined, k: number) => (now !== undefined ? ` w:${n}="${Math.round(now * k)}"` : attr(old, n) ? ` w:${n}="${attr(old, n)}"` : "");
        setProp(pp, "spacing", `<w:spacing${v("before", s.before, 20)}${v("after", s.after, 20)}${v("line", s.line, 240)}${s.line !== undefined || attr(old, "line") ? ' w:lineRule="auto"' : ""}/>`);
      }
    }
    return isNew || true;
  });
}
export async function readStyle(id: string): Promise<StyleSpec> {
  const pkg = await readPkg();
  const e = kids(pkg.part("word/styles.xml").documentElement, "style").find((q) => attr(q, "styleId") === id);
  const shown = ed().getDocumentStyles().find((s) => s.styleId === id);
  const pp = e && kid(e, "pPr");
  const sp = pp && kid(pp, "spacing");
  const n = (a: string, k: number) => (attr(sp ?? undefined, a) ? Number(attr(sp!, a)) / k : undefined);
  const jc = attr(pp ? kid(pp, "jc") : undefined, "val");
  return {
    id,
    name: shown?.name ?? id,
    font: shown?.preview.fontFamily ?? undefined,
    size: shown?.preview.fontSizePt ?? undefined,
    bold: shown?.preview.bold,
    italic: shown?.preview.italic,
    color: shown?.preview.color ?? null,
    align: jc === "both" ? "justify" : (jc ?? "left"),
    before: n("before", 20),
    after: n("after", 20),
    line: n("line", 240),
  };
}

// ---- tables ----------------------------------------------------------------------------------
const tableAt = (sel: Sel) => closest(sel.ps[sel.from], "tbl");
const inTable = (fn: (tbl: Element, sel: Sel, pkg: Pkg) => unknown) =>
  surgeryHere((pkg, sel) => {
    const t = tableAt(sel);
    if (!t) {
      notify("info", "Click in a table first.");
      return false;
    }
    return fn(t, sel, pkg);
  });
export const TABLE_STYLES = ["TableGrid", ...["", "-Accent1", "-Accent2", "-Accent3", "-Accent5"].flatMap((a) => [`LightShading${a}`, `LightList${a}`, `MediumShading1${a}`])];
export function tableStyle(id: string, blankStyles: string) {
  return inTable((t, _s, pkg) => {
    // A document from Word may lack the style: bring its definition from this app's own set.
    const d = pkg.part("word/styles.xml");
    if (!kids(d.documentElement, "style").some((e) => attr(e, "styleId") === id)) {
      const own = kids(new DOMParser().parseFromString(blankStyles, "application/xml").documentElement, "style").find((e) => attr(e, "styleId") === id);
      if (!own) return false;
      d.documentElement.append(d.importNode(own, true));
      resync(pkg);
    }
    const tp = props(t, "tblPr");
    setProp(tp, "tblStyle", `<w:tblStyle w:val="${id}"/>`);
    setProp(tp, "tblBorders", null);
    setProp(tp, "tblLook", '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>');
    for (const c of t.getElementsByTagNameNS(NS.w, "tcPr")) for (const n of ["tcBorders", "shd"]) setProp(c, n, null);
  });
}
export const tableOption = (flag: "firstRow" | "lastRow" | "firstColumn" | "lastColumn" | "noHBand") =>
  inTable((t) => {
    const tp = props(t, "tblPr");
    const old = kid(tp, "tblLook");
    const v = Object.fromEntries(["firstRow", "lastRow", "firstColumn", "lastColumn", "noHBand", "noVBand"].map((n) => [n, attr(old, n) === "1"]));
    if (!old) Object.assign(v, { firstRow: true, noVBand: true });
    v[flag] = !v[flag];
    setProp(tp, "tblLook", `<w:tblLook ${Object.entries(v).map(([k, b]) => `w:${k}="${b ? 1 : 0}"`).join(" ")}/>`);
  });
export function autofit(mode: "contents" | "window" | "fixed") {
  return inTable((t, sel, pkg) => {
    const tp = props(t, "tblPr");
    setProp(tp, "tblW", mode === "window" ? '<w:tblW w:w="5000" w:type="pct"/>' : '<w:tblW w:w="0" w:type="auto"/>');
    setProp(tp, "tblLayout", `<w:tblLayout w:type="${mode === "fixed" ? "fixed" : "autofit"}"/>`);
    if (mode === "fixed") return;
    const cols = [...(kid(t, "tblGrid")?.children ?? [])];
    const s = sectionOf(pkg, sel.ps, sel.from);
    const page = Number(attr(kid(s, "pgSz"), "w")) - Number(attr(kid(s, "pgMar"), "left")) - Number(attr(kid(s, "pgMar"), "right"));
    const rows = kids(t, "tr").map((r) => kids(r, "tc"));
    if (rows.some((r) => r.length !== cols.length)) return;
    const need = cols.map((_, i) => Math.max(500, ...rows.map((r) => Math.min(6000, 260 + 118 * Math.max(...kids(r[i], "p").map((p) => (p.textContent ?? "").length))))));
    const sum = need.reduce((a, b) => a + b, 0);
    const k = mode === "window" || sum > page ? page / sum : 1;
    cols.forEach((c, i) => {
      const w = String(Math.round(need[i] * k));
      c.setAttributeNS(NS.w, "w:w", w);
      for (const r of rows) setProp(props(r[i], "tcPr"), "tcW", `<w:tcW w:w="${w}" w:type="dxa"/>`);
    });
  });
}
/** Row height and column width of the selected cells, in cm (null leaves it, 0 is automatic). */
export function cellSize(o: { height: number | null; width: number | null }) {
  return inTable((t, sel) => {
    const cells = new Set(selectedParagraphs(sel).map((p) => closest(p, "tc")).filter((c): c is Element => !!c && closest(c, "tbl") === t));
    const cols = new Set([...cells].map((c) => kids(c.parentElement!, "tc").indexOf(c)));
    if (o.height !== null)
      for (const r of new Set([...cells].map((c) => c.parentElement!))) {
        const rp = props(r, "trPr");
        kid(rp, "trHeight")?.remove();
        if (o.height) rp.append(...frag(r.ownerDocument as XMLDocument, `<w:trHeight w:val="${Math.round(o.height * 567)}" w:hRule="atLeast"/>`));
      }
    if (o.width) {
      const w = String(Math.round(o.width * 567));
      const grid = [...(kid(t, "tblGrid")?.children ?? [])];
      for (const i of cols) {
        grid[i]?.setAttributeNS(NS.w, "w:w", w);
        for (const r of kids(t, "tr")) if (kids(r, "tc")[i]) setProp(props(kids(r, "tc")[i], "tcPr"), "tcW", `<w:tcW w:w="${w}" w:type="dxa"/>`);
      }
      setProp(props(t, "tblPr"), "tblLayout", '<w:tblLayout w:type="fixed"/>');
    }
  });
}
export const distribute = (what: "rows" | "columns") =>
  inTable((t) => {
    if (what === "columns") {
      const grid = [...(kid(t, "tblGrid")?.children ?? [])];
      const w = String(Math.round(grid.reduce((n, g) => n + Number(attr(g, "w")), 0) / Math.max(1, grid.length)));
      for (const g of grid) g.setAttributeNS(NS.w, "w:w", w);
      for (const c of t.getElementsByTagNameNS(NS.w, "tc")) {
        const span = Number(attr(kid(props(c, "tcPr"), "gridSpan"), "val") ?? 1);
        setProp(props(c, "tcPr"), "tcW", `<w:tcW w:w="${Number(w) * span}" w:type="dxa"/>`);
      }
    } else {
      const rows = kids(t, "tr");
      const h = Math.max(360, ...rows.map((r) => Number(attr(kid(kid(r, "trPr") ?? r, "trHeight"), "val") ?? 0)));
      for (const r of rows) {
        const rp = props(r, "trPr");
        kid(rp, "trHeight")?.remove();
        rp.append(...frag(r.ownerDocument as XMLDocument, `<w:trHeight w:val="${h}"/>`));
      }
    }
  });
export const cellTextDirection = () =>
  inTable((_t, sel) => {
    const next: Record<string, string | null> = { "": "tbRl", tbRl: "btLr", btLr: null };
    for (const c of new Set(selectedParagraphs(sel).map((p) => closest(p, "tc")!))) {
      const tp = props(c, "tcPr");
      const v = next[attr(kid(tp, "textDirection"), "val") ?? ""];
      setProp(tp, "textDirection", v && `<w:textDirection w:val="${v}"/>`);
    }
  });
export const tableToText = (sep: string) =>
  inTable((t, _s, pkg) => {
    const run = sep === "\t" ? "<w:r><w:tab/></w:r>" : sep === "\n" ? "" : `<w:r><w:t xml:space="preserve">${esc(sep)} </w:t></w:r>`;
    const out: Element[] = [];
    for (const r of kids(t, "tr")) {
      const cells = kids(r, "tc").map((c) => kids(c, "p"));
      if (sep === "\n") out.push(...cells.flat());
      else {
        const [p] = frag(pkg.doc, "<w:p/>");
        cells.forEach((ps, i) => {
          if (i) p.append(...frag(pkg.doc, run));
          for (const q of ps) p.append(...[...q.children].filter((c) => c.localName !== "pPr"));
        });
        out.push(p);
      }
    }
    t.replaceWith(...out);
  });
export function textToTable(sep: string, border = true) {
  return surgeryHere((pkg, sel) => {
    const ps = selectedParagraphs(sel).filter((p) => (p.textContent ?? "").trim());
    if (!ps.length || ps.some((p) => closest(p, "tbl"))) {
      notify("info", "Select the paragraphs to turn into a table first.");
      return false;
    }
    const text = (p: Element) => [...p.getElementsByTagNameNS(NS.w, "*")].map((e) => (e.localName === "t" ? e.textContent : e.localName === "tab" && e.parentElement?.localName === "r" ? "\t" : "")).join("");
    const rows = ps.map((p) => text(p).split(sep).map((c) => c.trim()));
    const n = Math.max(...rows.map((r) => r.length));
    const s = sectionOf(pkg, sel.ps, sel.from);
    const w = Math.round((Number(attr(kid(s, "pgSz"), "w")) - Number(attr(kid(s, "pgMar"), "left")) - Number(attr(kid(s, "pgMar"), "right"))) / n);
    const all = selectedParagraphs(sel);
    all[0].before(...frag(pkg.doc, tableXml(rows, Array(n).fill(w), border)));
    for (const p of all) p.remove();
  });
}
const tableXml = (rows: string[][], widths: number[], border: boolean) =>
  `<w:tbl><w:tblPr>${border ? '<w:tblStyle w:val="TableGrid"/>' : ""}<w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows
    .map((r) => `<w:tr>${widths.map((w, i) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:r><w:t xml:space="preserve">${esc(r[i] ?? "")}</w:t></w:r></w:p></w:tc>`).join("")}</w:tr>`)
    .join("")}</w:tbl>`;

/** =SUM(ABOVE) and its relatives, worked out now and written as a field. */
export function formula(expr: string, format: string) {
  return inTable((t, sel, pkg) => {
    const cell = closest(sel.ps[sel.from], "tc")!;
    const row = cell.parentElement!;
    const rows = kids(t, "tr");
    const ri = rows.indexOf(row);
    const ci = kids(row, "tc").indexOf(cell);
    const val = (r: number, c: number) => {
      const s = (kids(rows[r] ?? row, "tc")[c]?.textContent ?? "").trim();
      const v = parseFloat(s.replace(/[^\d.()-]/g, "").replace(/^\((.*)\)$/, "-$1"));
      return Number.isFinite(v) ? v : null;
    };
    const range = (a: string): number[] => {
      const out: (number | null)[] = [];
      if (/^above$/i.test(a)) for (let r = 0; r < ri; r++) out.push(val(r, ci));
      else if (/^below$/i.test(a)) for (let r = ri + 1; r < rows.length; r++) out.push(val(r, ci));
      else if (/^left$/i.test(a)) for (let c = 0; c < ci; c++) out.push(val(ri, c));
      else if (/^right$/i.test(a)) for (let c = ci + 1; c < kids(row, "tc").length; c++) out.push(val(ri, c));
      else
        for (const part of a.split(",")) {
          const m = part.trim().match(/^([A-Z])(\d+)(?::([A-Z])(\d+))?$/i);
          if (!m) {
            const n = parseFloat(part);
            if (Number.isFinite(n)) out.push(n);
            continue;
          }
          const [c1, r1] = [m[1].toUpperCase().charCodeAt(0) - 65, +m[2] - 1];
          const [c2, r2] = m[3] ? [m[3].toUpperCase().charCodeAt(0) - 65, +m[4] - 1] : [c1, r1];
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) out.push(val(r, c));
        }
      return out.filter((v): v is number => v !== null);
    };
    const result = evaluate(expr, range);
    if (result === null) {
      notify("warn", "That formula couldn't be worked out. Try =SUM(ABOVE) or =B2*C2.");
      return false;
    }
    const dec = format === "#,##0.00" || format === "0.00" ? 2 : format === "0%" ? 0 : undefined;
    const shown = format === "0%" ? `${Math.round(result * 100)}%` : result.toLocaleString("en-US", { useGrouping: format.startsWith("#"), minimumFractionDigits: dec ?? 0, maximumFractionDigits: dec ?? 6 });
    const p = sel.ps[sel.from];
    for (const c of [...p.children]) if (c.localName !== "pPr") c.remove();
    p.append(...frag(pkg.doc, `<w:fldSimple w:instr=" ${esc(expr)}${format ? ` \\# &quot;${esc(format)}&quot;` : ""} "><w:r><w:t>${esc(shown)}</w:t></w:r></w:fldSimple>`));
  });
}
/** Arithmetic with + − × ÷ ( ) and the table functions. No JavaScript is ever run. */
export function evaluate(expr: string, range: (a: string) => number[]): number | null {
  const s = expr.replace(/^=/, "");
  let i = 0;
  const ws = () => {
    while (s[i] === " ") i++;
  };
  const FN: Record<string, (v: number[]) => number> = {
    SUM: (v) => v.reduce((a, b) => a + b, 0),
    AVERAGE: (v) => v.reduce((a, b) => a + b, 0) / v.length,
    COUNT: (v) => v.length,
    MAX: (v) => Math.max(...v),
    MIN: (v) => Math.min(...v),
    PRODUCT: (v) => v.reduce((a, b) => a * b, 1),
    ABS: (v) => Math.abs(v[0]),
    INT: (v) => Math.floor(v[0]),
    ROUND: (v) => Math.round(v[0] * 10 ** (v[1] ?? 0)) / 10 ** (v[1] ?? 0),
  };
  const atom = (): number => {
    ws();
    if (s[i] === "-") return i++, -atom();
    if (s[i] === "(") {
      i++;
      const v = sum();
      ws();
      if (s[i++] !== ")") throw 0;
      return v;
    }
    let m = s.slice(i).match(/^([A-Z]+)\(([^()]*)\)/i);
    if (m && FN[m[1].toUpperCase()]) {
      i += m[0].length;
      return FN[m[1].toUpperCase()](range(m[2].trim()));
    }
    m = s.slice(i).match(/^[A-Z]\d+/i);
    if (m) {
      i += m[0].length;
      return range(m[0])[0] ?? 0;
    }
    m = s.slice(i).match(/^\d+(\.\d+)?%?/);
    if (!m) throw 0;
    i += m[0].length;
    return parseFloat(m[0]) / (m[0].endsWith("%") ? 100 : 1);
  };
  const mul = (): number => {
    let v = atom();
    for (ws(); s[i] === "*" || s[i] === "/"; ws()) v = s[i++] === "*" ? v * atom() : v / atom();
    return v;
  };
  const sum = (): number => {
    let v = mul();
    for (ws(); s[i] === "+" || s[i] === "-"; ws()) v = s[i++] === "+" ? v + mul() : v - mul();
    return v;
  };
  try {
    const v = sum();
    ws();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

// ---- things to insert ------------------------------------------------------------------------
/** The runs of the caret's paragraph, cut at the caret: returns the node to insert before (or null: at the end). */
function atCaret(sel: Sel): { p: Element; put: (nodes: Element[]) => void } {
  const p = sel.ps[sel.from];
  return {
    p,
    put: (nodes) => {
      const all = [...p.getElementsByTagNameNS(NS.w, "r")];
      // cutting at the caret makes a clean edge
      const [after] = sel.start === 0 ? [all[0]] : (() => {
        const left = cutLeft(p, sel.start);
        return [left ? (nextRun(p, left) ?? null) : null];
      })();
      if (after) {
        let host: Element = after;
        while (host.parentElement && host.parentElement !== p) host = host.parentElement;
        host.before(...nodes);
      } else p.append(...nodes);
    },
  };
}
import { runsIn } from "./surgery";
import { shapeXml, type Place, type Shape } from "./shapes";
const cutLeft = (p: Element, at: number) => runsIn(p, 0, at).at(-1) ?? null;
const nextRun = (p: Element, r: Element) => {
  const all = [...p.getElementsByTagNameNS(NS.w, "r")];
  return all[all.indexOf(r) + 1];
};
/** Put runs into a paragraph at an offset. */
export const putAtCaret = (p: Element, start: number, nodes: Element[]) => atCaret({ ps: [p], from: 0, to: 0, start, end: start }).put(nodes);
export const insertXml = (xml: string) => surgeryHere((pkg, sel) => atCaret(sel).put(frag(pkg.doc, xml)));

export const columnBreak = () => insertXml('<w:r><w:br w:type="column"/></w:r>');
const field = (instr: string, shown: string, rPr = "") => `<w:fldSimple w:instr=" ${esc(instr)} "><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t>${esc(shown)}</w:t></w:r></w:fldSimple>`;
export const insertField = (instr: string, shown: string) => insertXml(field(instr, shown));

export function insertCaption(label: string, text: string, above: boolean) {
  return surgeryHere((pkg, sel) => {
    const seq = (e: Element) => e.localName === "fldSimple" && new RegExp(`\\bSEQ ${label}\\b`).test(attr(e, "instr") ?? "");
    const here = closest(sel.ps[sel.from], "tbl") ?? sel.ps[sel.from];
    const before = [...pkg.doc.getElementsByTagNameNS(NS.w, "fldSimple")].filter((e) => seq(e) && here.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING);
    const [p] = frag(pkg.doc, `<w:p><w:pPr><w:pStyle w:val="Caption"/>${above ? "<w:keepNext/>" : ""}</w:pPr><w:r><w:t xml:space="preserve">${esc(label)} </w:t></w:r>${field(`SEQ ${label} \\* ARABIC`, String(before.length + 1))}<w:r><w:t xml:space="preserve">${esc(text ? `: ${text}` : "")}</w:t></w:r></w:p>`);
    if (above) here.before(p);
    else here.after(p);
    let n = 0;
    for (const e of pkg.doc.getElementsByTagNameNS(NS.w, "fldSimple")) if (seq(e)) e.getElementsByTagNameNS(NS.w, "t")[0].textContent = String(++n);
  });
}
export interface RefTarget {
  index: number;
  kind: "heading" | "caption" | "bookmark" | "numbered";
  text: string;
  name?: string;
}
export function referenceTargets(pkg: Pkg): RefTarget[] {
  const ps = paragraphs(pkg);
  const out: RefTarget[] = [];
  ps.forEach((p, index) => {
    const style = attr(kid(p, "pPr") && kid(kid(p, "pPr")!, "pStyle"), "val") ?? "";
    const text = p.textContent ?? "";
    if (/^Heading\d$/i.test(style) && text) out.push({ index, kind: "heading", text });
    else if ([...p.getElementsByTagNameNS(NS.w, "fldSimple")].some((f) => /\bSEQ /.test(attr(f, "instr") ?? ""))) out.push({ index, kind: "caption", text });
    for (const b of p.getElementsByTagNameNS(NS.w, "bookmarkStart")) {
      const name = attr(b, "name") ?? "";
      if (!name.startsWith("_")) out.push({ index, kind: "bookmark", text: name, name });
    }
  });
  return out;
}
export function crossReference(t: RefTarget, show: "text" | "page" | "label") {
  return surgeryHere((pkg, sel) => {
    const p = sel.ps[t.index];
    let name = t.name;
    if (!name) {
      name = [...p.getElementsByTagNameNS(NS.w, "bookmarkStart")].map((b) => attr(b, "name")!).find((n) => n.startsWith("_Ref"));
      if (!name) {
        name = `_Ref${Math.floor(Math.random() * 9e8 + 1e8)}`;
        const id = Math.max(0, ...[...pkg.doc.getElementsByTagNameNS(NS.w, "bookmarkStart")].map((b) => Number(attr(b, "id")) || 0)) + 1;
        const [s, e] = frag(pkg.doc, `<w:bookmarkStart w:id="${id}" w:name="${name}"/><w:bookmarkEnd w:id="${id}"/>`);
        const pp = kid(p, "pPr");
        if (pp) pp.after(s);
        else p.prepend(s);
        p.append(e);
      }
    }
    const text = show === "page" ? "1" : show === "label" ? (t.text.match(/^\S+ \d+/)?.[0] ?? t.text) : t.text;
    atCaret(sel).put(frag(pkg.doc, field(`${show === "page" ? "PAGEREF" : "REF"} ${name} \\h`, text)));
  }).then((ok) => ok && show === "page" && x({ type: "updateFields", scope: "document" }, { quiet: true }));
}
export function tableOfFigures(label: string) {
  return surgeryHere((pkg, sel) => {
    const caps = paragraphs(pkg).filter((p) => [...p.getElementsByTagNameNS(NS.w, "fldSimple")].some((f) => new RegExp(`\\bSEQ ${label}\\b`).test(attr(f, "instr") ?? "")));
    if (!caps.length) {
      notify("info", `There are no ${label.toLowerCase()} captions yet. Add one with Insert Caption first.`);
      return false;
    }
    const s = sectionOf(pkg, sel.ps, sel.from);
    const right = Number(attr(kid(s, "pgSz"), "w")) - Number(attr(kid(s, "pgMar"), "left")) - Number(attr(kid(s, "pgMar"), "right"));
    const layout = ed().surface!.layout() as any;
    const ids = bodyParagraphs().map((p) => p.blockId);
    const all = paragraphs(pkg);
    const pageOf = (p: Element) => {
      const id = ids[all.indexOf(p)];
      const i = (layout.pages ?? []).findIndex((pg: any) => JSON.stringify(pg.fragments ?? pg.lines ?? pg, (k, v) => (k === "parent" ? undefined : v)).includes(id));
      return i >= 0 ? i + 1 : "";
    };
    const line = (p: Element) => `<w:r><w:t xml:space="preserve">${esc(p.textContent ?? "")}</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>${pageOf(p)}</w:t></w:r>`;
    const pp = `<w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${right}"/></w:tabs><w:spacing w:after="60"/></w:pPr>`;
    const rows = caps.map((p, i) => `<w:p>${pp}${i ? "" : `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\h \\z \\c "${esc(label)}" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>`}${line(p)}${i === caps.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ""}</w:p>`);
    sel.ps[sel.from].before(...frag(pkg.doc, rows.join("")));
  });
}

/** The paragraph the selected picture or shape hangs on, by where it is on the page: a selected shape leaves no caret. */
export function underSelected(): string | null {
  const id = ed().snapshot().image?.id;
  const box = id && document.querySelector(`.desk-view [data-drawing-node-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  return (box && ed().positionAtPoint(box.left + 2, box.top + 2)?.paragraphId) || null;
}
/** Puts a shape on the page. `home`: the paragraph it belongs to, when that is not the one with the caret. */
export function insertShape(s: Omit<Shape, "group">, at?: Place, home: string | null = ed().getSelectionRange() ? null : underSelected()) {
  if (!home) return insertXml(shapeXml(s, at));
  return surgery((pkg) => {
    const p = paragraphs(pkg)[bodyParagraphs().findIndex((q) => q.blockId === home)] ?? paragraphs(pkg).at(-1)!;
    putAtCaret(p, 0, frag(pkg.doc, shapeXml(s, at)));
  });
}

const P = (text: string, pPr = "", rPr = "") => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
const sz = (n: number) => `<w:sz w:val="${n * 2}"/><w:szCs w:val="${n * 2}"/>`;
const PAGE = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
export const COVERS: { id: string; label: string; make: (t: string, sub: string, by: string, date: string) => string }[] = [
  { id: "plain", label: "Conservative", make: (t, s, b, d) => P("", '<w:spacing w:before="3600" w:after="0"/>') + P(t, '<w:pStyle w:val="Title"/><w:jc w:val="center"/>', sz(36)) + P(s, '<w:pStyle w:val="Subtitle"/><w:spacing w:after="4800"/><w:jc w:val="center"/>', sz(16)) + P(b, '<w:spacing w:after="0"/><w:jc w:val="center"/>', "<w:b/>") + P(d, '<w:jc w:val="center"/>') + PAGE },
  { id: "band", label: "Band", make: (t, s, b, d) => P("", '<w:spacing w:before="2400" w:after="0"/>') + P(t, '<w:shd w:val="clear" w:color="auto" w:fill="1F497D" w:themeFill="text2"/><w:spacing w:before="0" w:after="0"/><w:ind w:left="240" w:right="240"/>', `<w:b/><w:color w:val="FFFFFF"/>${sz(38)}`) + P(s, '<w:shd w:val="clear" w:color="auto" w:fill="1F497D" w:themeFill="text2"/><w:spacing w:before="0" w:after="6000"/><w:ind w:left="240" w:right="240"/>', `<w:color w:val="C6D9F1" w:themeColor="text2" w:themeTint="33"/>${sz(16)}`) + P(`${b}  |  ${d}`, '<w:pBdr><w:top w:val="single" w:sz="12" w:space="6" w:color="1F497D" w:themeColor="text2"/></w:pBdr>') + PAGE },
  { id: "line", label: "Sideline", make: (t, s, b, d) => P("", '<w:spacing w:before="4200" w:after="0"/>') + P(t, '<w:pBdr><w:left w:val="single" w:sz="36" w:space="12" w:color="4F81BD" w:themeColor="accent1"/></w:pBdr><w:spacing w:after="0"/><w:ind w:left="360"/>', `<w:color w:val="1F497D" w:themeColor="text2"/>${sz(36)}`) + P(s, '<w:pBdr><w:left w:val="single" w:sz="36" w:space="12" w:color="4F81BD" w:themeColor="accent1"/></w:pBdr><w:spacing w:after="4800"/><w:ind w:left="360"/>', `<w:color w:val="4F81BD" w:themeColor="accent1"/>${sz(15)}`) + P(b, '<w:spacing w:after="0"/>', "<w:b/>") + P(d) + PAGE },
];
export function coverPage(id: string) {
  const c = COVERS.find((q) => q.id === id)!;
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return surgery((pkg) => {
    pkg.body.prepend(...frag(pkg.doc, c.make("[Document title]", "[Document subtitle]", "[Author]", date)));
    resync(pkg);
  });
}

/** A typed equation like (a+b)/c or x^2 or sqrt(x), as a real Word equation. */
export const insertEquation = (linear: string) => insertXml(`<m:oMath>${toOmml(linear)}</m:oMath>`);
const GREEK: Record<string, string> = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ", lambda: "λ", mu: "μ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", omega: "ω", Delta: "Δ", Sigma: "Σ", Omega: "Ω", infinity: "∞", inf: "∞", "+-": "±", "<=": "≤", ">=": "≥", "!=": "≠", "->": "→", "*": "×", "...": "…" };
export function toOmml(src: string): string {
  const tok = src.match(/\d+(?:\.\d+)?|<=|>=|!=|->|\+-|\.\.\.|[A-Za-z]+|[^\s]/g) ?? [];
  let i = 0;
  const run = (t: string) => `<m:r><m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
  const group = (close: string): string => {
    let s = "";
    while (i < tok.length && tok[i] !== close) s += term();
    i++;
    return s;
  };
  // a bracket used only to group (after / ^ _ or sqrt) loses its brackets, as Word's linear format does
  const operand = (): string => (tok[i] === "(" ? (i++, group(")")) : tok[i] === "{" ? (i++, group("}")) : base());
  const base = (): string => {
    const t = tok[i++];
    if (t === undefined) return "";
    if (t === "(" || t === "[" || t === "{") {
      const [open, close] = t === "(" ? ["(", ")"] : t === "[" ? ["[", "]"] : ["{", "}"];
      return `<m:d><m:dPr><m:begChr m:val="${open}"/><m:endChr m:val="${close}"/></m:dPr><m:e>${group(close)}</m:e></m:d>`;
    }
    if (t === "sqrt" || t === "√") return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${operand()}</m:e></m:rad>`;
    if (t === "sum" || t === "int" || t === "prod") {
      let sub = "";
      let sup = "";
      while (tok[i] === "_" || tok[i] === "^") tok[i++] === "_" ? (sub = operand()) : (sup = operand());
      return `<m:nary><m:naryPr><m:chr m:val="${{ sum: "∑", int: "∫", prod: "∏" }[t]}"/>${sub ? "" : '<m:subHide m:val="1"/>'}${sup ? "" : '<m:supHide m:val="1"/>'}</m:naryPr><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup><m:e>${term()}</m:e></m:nary>`;
    }
    return run(GREEK[t] ?? t);
  };
  const scripted = (b: string): string => {
    let sub: string | null = null;
    let sup: string | null = null;
    while (tok[i] === "_" || tok[i] === "^") tok[i++] === "_" ? (sub = operand()) : (sup = operand());
    if (sub !== null && sup !== null) return `<m:sSubSup><m:e>${b}</m:e><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup></m:sSubSup>`;
    if (sub !== null) return `<m:sSub><m:e>${b}</m:e><m:sub>${sub}</m:sub></m:sSub>`;
    if (sup !== null) return `<m:sSup><m:e>${b}</m:e><m:sup>${sup}</m:sup></m:sSup>`;
    return b;
  };
  const term = (): string => {
    const at = i;
    let left = scripted(base());
    if (tok[i] === "/") {
      // (a+b)/c: the grouping brackets go
      if (tok[at] === "(") {
        const end = i;
        i = at + 1;
        left = group(")");
        if (i !== end) i = end;
      }
      i++;
      const start = i;
      const den = tok[start] === "(" ? operand() : scripted(base());
      return `<m:f><m:num>${left}</m:num><m:den>${den}</m:den></m:f>`;
    }
    return left;
  };
  let out = "";
  while (i < tok.length) out += term();
  return out;
}
