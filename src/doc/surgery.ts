// Changes made to the document's own XML, for the parts of Word the editor has no command for
// (columns, page borders, drop caps, table styles, font effects …). The whole change is one
// undoable step: the engine takes the edited package and applies the difference.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { bodyParagraphs, ed, notify, refused } from "../app/state";

export const NS = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  m: "http://schemas.openxmlformats.org/officeDocument/2006/math",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  wps: "http://schemas.microsoft.com/office/word/2010/wordprocessingShape",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
};
const DECL = Object.entries(NS)
  .map(([k, v]) => `xmlns:${k}="${v}"`)
  .join(" ");
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class Pkg {
  private xml = new Map<string, XMLDocument>();
  constructor(readonly files: Record<string, Uint8Array>) {}
  has = (p: string) => !!this.files[p];
  part(p: string): XMLDocument {
    let d = this.xml.get(p);
    if (!d) this.xml.set(p, (d = new DOMParser().parseFromString(strFromU8(this.files[p]), "application/xml")));
    return d;
  }
  get doc() {
    return this.part("word/document.xml");
  }
  get body() {
    return this.doc.getElementsByTagNameNS(NS.w, "body")[0];
  }
  /** Add a part with its content type and a relationship from the document. Returns the relationship id. */
  add(name: string, xml: string, type: string, rel: string): string {
    this.files[`word/${name}`] = strToU8(xml);
    const ct = this.part("[Content_Types].xml");
    const o = ct.createElementNS(ct.documentElement.namespaceURI, "Override");
    o.setAttribute("PartName", `/word/${name}`);
    o.setAttribute("ContentType", type);
    ct.documentElement.append(o);
    const rels = this.part("word/_rels/document.xml.rels");
    const ids = new Set([...rels.documentElement.children].map((e) => e.getAttribute("Id")));
    let n = 1;
    while (ids.has(`rId${n}`)) n++;
    const r = rels.createElementNS(rels.documentElement.namespaceURI, "Relationship");
    r.setAttribute("Id", `rId${n}`);
    r.setAttribute("Type", rel);
    r.setAttribute("Target", name);
    rels.documentElement.append(r);
    return `rId${n}`;
  }
  replace(p: string, xml: string) {
    this.xml.delete(p);
    this.files[p] = strToU8(xml);
  }
  zip(): Uint8Array {
    for (const [p, d] of this.xml) this.files[p] = strToU8(new XMLSerializer().serializeToString(d));
    return zipSync(this.files, { level: 1 });
  }
}

// ---- small XML helpers -----------------------------------------------------------------------
/** Parse a fragment written with the usual prefixes. */
export function frag(doc: XMLDocument, xml: string): Element[] {
  const d = new DOMParser().parseFromString(`<x ${DECL}>${xml}</x>`, "application/xml");
  if (d.querySelector("parsererror")) throw new Error("bad fragment: " + xml.slice(0, 200));
  return [...d.documentElement.children].map((c) => doc.importNode(c, true) as Element);
}
export const kid = (e: Element, name: string) => [...e.children].find((c) => c.localName === name && c.namespaceURI === NS.w);
export const kids = (e: Element, name: string) => [...e.children].filter((c) => c.localName === name && c.namespaceURI === NS.w);
export const attr = (e: Element | undefined, n: string) => e?.getAttributeNS(NS.w, n) ?? null;

// The schema's order: Word refuses a file whose properties are out of order.
const ORDER: Record<string, string[]> = {
  rPr: "rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath".split(" "),
  pPr: "pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange".split(" "),
  tblPr: "tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook tblCaption tblDescription".split(" "),
  tcPr: "cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection tcFitText vAlign hideMark".split(" "),
  sectPr: "headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid".split(" "),
};
/** Set (or with null, remove) one property, in the place the schema wants it. `xml` is the whole element. */
export function setProp(parent: Element, name: string, xml: string | null) {
  for (const e of kids(parent, name)) e.remove();
  if (xml === null) return;
  const [el] = frag(parent.ownerDocument as XMLDocument, xml);
  const order = ORDER[parent.localName];
  const at = order.indexOf(name);
  const before = [...parent.children].find((c) => order.indexOf(c.localName) > at);
  parent.insertBefore(el, before ?? null);
}
/** The properties element of a paragraph, run, table or cell, made if it is missing. */
export function props(e: Element, name: "pPr" | "rPr" | "tblPr" | "tcPr" | "trPr"): Element {
  let p = kid(e, name);
  if (!p) {
    p = e.ownerDocument.createElementNS(NS.w, `w:${name}`);
    e.insertBefore(p, e.firstChild);
  }
  return p;
}

/** Body paragraphs in the order the editor lists them (paragraphs inside shapes are left out). */
export function paragraphs(pkg: Pkg): Element[] {
  const out: Element[] = [];
  const walk = (e: Element) => {
    for (const c of e.children) {
      if (c.localName === "p" && c.namespaceURI === NS.w) out.push(c);
      else if (["tbl", "tr", "tc", "sdt", "sdtContent", "customXml", "ins", "del"].includes(c.localName)) walk(c);
    }
  };
  walk(pkg.body);
  return out;
}

export interface Sel {
  ps: Element[];
  /** Index of the first and last selected paragraph, and the offsets inside them. */
  from: number;
  to: number;
  start: number;
  end: number;
}
export function selection(pkg: Pkg): Sel | null {
  const r = ed().getSelectionRange();
  if (!r) return null;
  if (r.scope.kind !== "body") return null;
  const ids = bodyParagraphs()
    .map((p) => p.blockId);
  let a = ids.indexOf(r.anchor.blockId);
  let b = ids.indexOf(r.head.blockId);
  let ao = r.anchor.offset;
  let bo = r.head.offset;
  if (a < 0 || b < 0) return null;
  if (a > b || (a === b && ao > bo)) [a, b, ao, bo] = [b, a, bo, ao];
  const ps = paragraphs(pkg);
  if (ps.length !== ids.length) return null;
  return { ps, from: a, to: b, start: ao, end: bo };
}
export const selectedParagraphs = (s: Sel) => s.ps.slice(s.from, s.to + 1);

const LEN: Record<string, (e: Element) => number> = { t: (e) => (e.textContent ?? "").length, delText: (e) => (e.textContent ?? "").length };
const unit = (e: Element) => LEN[e.localName]?.(e) ?? (["tab", "br", "cr", "drawing", "pict", "object", "noBreakHyphen", "softHyphen", "sym", "footnoteReference", "endnoteReference", "AlternateContent"].includes(e.localName) ? 1 : 0);
const runLen = (r: Element) => [...r.children].reduce((n, c) => n + unit(c), 0);

/** A paragraph's runs in pieces as the editor counts them: a field, however many runs it has, is one character. */
function pieces(p: Element): { runs: Element[]; len: number; whole: boolean }[] {
  const out: { runs: Element[]; len: number; whole: boolean }[] = [];
  const all = [...p.getElementsByTagNameNS(NS.w, "r")].filter((r) => ownParagraph(r) === p);
  const mark = (r: Element) => kids(r, "fldChar").map((c) => attr(c, "fldCharType"));
  for (let i = 0; i < all.length; i++) {
    const simple = closest(all[i].parentElement, "fldSimple");
    let end = i;
    if (simple) while (end + 1 < all.length && simple.contains(all[end + 1])) end++;
    else if (mark(all[i]).includes("begin")) {
      let deep = 0;
      let k = i;
      for (; k < all.length; k++) {
        for (const m of mark(all[k])) deep += m === "begin" ? 1 : m === "end" ? -1 : 0;
        if (deep <= 0) break;
      }
      // a field that ends in a later paragraph (a table of contents) is plain text here
      if (k === all.length) {
        out.push({ runs: [all[i]], len: runLen(all[i]), whole: false });
        continue;
      }
      end = k;
    } else {
      out.push({ runs: [all[i]], len: runLen(all[i]), whole: false });
      continue;
    }
    out.push({ runs: all.slice(i, end + 1), len: 1, whole: true });
    i = end;
  }
  return out;
}
const ownParagraph = (e: Element) => closest(e, "p");
/** How long the editor takes a paragraph to be. */
export const lengthOf = (p: Element) => pieces(p).reduce((n, q) => n + q.len, 0);
/** The runs covering offsets [start, end) of a paragraph, cutting runs at the edges. */
export function runsIn(p: Element, start: number, end: number): Element[] {
  const cut = (at: number) => {
    let pos = 0;
    for (const q of pieces(p)) {
      const n = q.len;
      const r = q.runs[0];
      if (!q.whole && at > pos && at < pos + n) {
        const right = r.cloneNode(true) as Element;
        let here = pos;
        const L = [...r.children];
        const R = [...right.children];
        L.forEach((c, i) => {
          if (c.localName === "rPr") return;
          const len = unit(c);
          if (here >= at) c.remove();
          else if (here + len <= at) R[i].remove();
          else {
            const s = c.textContent ?? "";
            c.textContent = s.slice(0, at - here);
            R[i].textContent = s.slice(at - here);
            for (const e of [c, R[i]]) e.setAttribute("xml:space", "preserve");
          }
          here += len;
        });
        r.after(right);
        return;
      }
      pos += n;
    }
  };
  cut(end);
  cut(start);
  const out: Element[] = [];
  let pos = 0;
  for (const q of pieces(p)) {
    if (q.len && pos >= start && pos + q.len <= end) out.push(...q.runs);
    pos += q.len;
  }
  return out;
}
/** Every selected run (with nothing selected: the word under the caret). */
export function selectedRuns(s: Sel): Element[] {
  let { start, end } = s;
  if (s.from === s.to && start === end) {
    const text = bodyParagraphs()[s.from].text;
    while (start > 0 && /[\p{L}\p{N}'’]/u.test(text[start - 1])) start--;
    while (end < text.length && /[\p{L}\p{N}'’]/u.test(text[end])) end++;
  }
  return selectedParagraphs(s).flatMap((p, i, all) => runsIn(p, i === 0 ? start : 0, i === all.length - 1 ? end : Infinity));
}
export const closest = (e: Element | null, name: string): Element | null => {
  while (e && !(e.localName === name && e.namespaceURI === NS.w)) e = e.parentElement;
  return e;
};
/** The section properties that govern a paragraph. */
export function sectionOf(pkg: Pkg, ps: Element[], i: number): Element {
  for (let n = i; n < ps.length; n++) {
    const s = kid(ps[n], "pPr") && kid(kid(ps[n], "pPr")!, "sectPr");
    if (s) return s;
  }
  return kid(pkg.body, "sectPr") ?? pkg.body.appendChild(pkg.doc.createElementNS(NS.w, "w:sectPr"));
}
export const allSections = (pkg: Pkg) => [...pkg.doc.getElementsByTagNameNS(NS.w, "sectPr")];

export const readPkg = async () => new Pkg(unzipSync(new Uint8Array(await ed().save())));
let queue: Promise<unknown> = Promise.resolve();
/** Edit the document's XML as one undoable step. `fn` returns false to change nothing. */
export function surgery(fn: (pkg: Pkg, sel: Sel | null) => unknown): Promise<boolean> {
  const run = async () => {
    const handle = ed().getDocumentHandle();
    const pkg = await readPkg();
    let r: unknown;
    try {
      r = fn(pkg, selection(pkg));
    } catch (e) {
      notify("error", `That didn't work, and nothing was changed. ${(e as Error).message}`);
      return false;
    }
    if (r === false) return false;
    const res = ed().exec({ type: "replaceDocument", docx: pkg.zip(), expected: handle } as any);
    if (!res.ok) {
      const why = (res as any).refusal?.reason ?? (res as any).reason ?? "";
      if (why === "edited") return run();
      refused(String(why));
      return false;
    }
    return true;
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p as Promise<boolean>;
}
/** The same, for changes that need the caret in the body text. */
export const surgeryHere = (fn: (pkg: Pkg, sel: Sel) => unknown) =>
  surgery((pkg, sel) => {
    if (!sel) {
      notify("warn", "Click in the main text of the document first.");
      return false;
    }
    return fn(pkg, sel);
  });
