// How a Markdown file looks while it is open. The file itself holds no fonts or colours, so the look is
// put on when it opens and is never written back.
import { FORMATS, THEMES, putFormat, putTheme, themeOf } from "./design";
import { HEAD, W } from "./blank";
import { NS, type Pkg, allSections, attr, closest, frag, kid, kids, props, setProp } from "./surgery";

export interface MdStyle {
  name: string;
  tip: string;
  theme: string;
  format: string;
  table: "lines" | "bands" | "grid";
  /** The document's name and the page number at the foot of each page. */
  footer?: boolean;
  /** cm: top, right, bottom, left */
  margins: [number, number, number, number];
}
export const MD_STYLES: MdStyle[] = [
  { name: "Report", tip: "Clean and open, blue headings, tables with thin lines", theme: "Report", format: "Report", table: "lines", footer: true, margins: [1.9, 1.8, 1.9, 1.8] },
  { name: "Article", tip: "Georgia throughout, for longer reading", theme: "Article", format: "Simple", table: "lines", footer: true, margins: [2.5, 2.8, 2.5, 2.8] },
  { name: "Modern", tip: "Light headings, tables with a solid heading row", theme: "Office 2013", format: "Word 2013", table: "bands", footer: true, margins: [2.2, 2.2, 2.2, 2.2] },
  { name: "Lines", tip: "A line under each main heading", theme: "Concourse", format: "Lines", table: "lines", footer: true, margins: [2.2, 2.2, 2.2, 2.2] },
  { name: "Formal", tip: "Cambria in small capitals, black", theme: "Formal", format: "Formal", table: "lines", footer: true, margins: [2.54, 2.54, 2.54, 2.54] },
  { name: "Compact", tip: "Small text and tight spacing, to fit more on a page", theme: "Office 2013", format: "Compact", table: "grid", margins: [1.5, 1.5, 1.5, 1.5] },
  { name: "Plain", tip: "Black text, no colour", theme: "Office 2013", format: "Minimalist", table: "lines", margins: [2.54, 2.54, 2.54, 2.54] },
  { name: "Word 2007", tip: "As a new document looks", theme: "Office", format: "Word 2007", table: "grid", margins: [2.54, 2.54, 2.54, 2.54] },
];
export const mdStyle = (name?: string) => MD_STYLES.find((s) => s.name === name) ?? MD_STYLES[0];

const text = (e: Element) => [...e.getElementsByTagNameNS(NS.w, "t")].map((t) => t.textContent).join("");
const styleOf = (p: Element) => attr(kid(p, "pPr") && kid(kid(p, "pPr")!, "pStyle"), "val") ?? "";
const setStyle = (p: Element, id: string) => setProp(props(p, "pPr"), "pStyle", `<w:pStyle w:val="${id}"/>`);

/** A heading on its own at the top is the document's title, and a bold line under it the subtitle. */
function titles(pkg: Pkg) {
  const ps = kids(pkg.body, "p");
  if (ps.some((p) => styleOf(p) === "Title")) return;
  const tops = ps.filter((p) => styleOf(p) === "Heading1");
  const first = ps.find((p) => /^Heading\d$/.test(styleOf(p)));
  if (tops.length !== 1 || tops[0] !== first) return;
  setStyle(first, "Title");
  const next = first.nextElementSibling;
  if (next?.localName !== "p" || styleOf(next) || next.getElementsByTagNameNS(NS.w, "drawing").length) return;
  const runs = kids(next, "r").filter((r) => text(r).trim());
  if (runs.length && text(next).length < 120 && ["b", "i"].some((m) => runs.every((r) => kid(r, "rPr") && kid(kid(r, "rPr")!, m)))) setStyle(next, "Subtitle");
}

const NUMBER = /^[(+−–-]?\s?(?:US)?[$€£₪¥]?\s?\d[\d.,\s]*(?:%|[xX×]|[kKmMbB]n?|bps|pp)?\)?(?:\s\([^)]*\))?$/;
const NONE = /^(?:[-–—]|n\/?a|n\.a\.)?$/i;
/** Is this column figures? Then it lines up on the right. */
export const isNumeric = (cells: string[]) => {
  const said = cells.map((c) => c.trim()).filter((c) => !NONE.test(c));
  return said.length > 0 && said.filter((c) => NUMBER.test(c)).length >= said.length * 0.7;
};
/** Widths that add up to `total`: no word is cut while there is room, and longer text gets more. */
export function columnWidths(rows: string[][], total: number, perChar: number, pad: number): number[] {
  const n = Math.max(...rows.map((r) => r.length));
  const col = (i: number) => rows.map((r) => r[i] ?? "");
  const min = Array.from({ length: n }, (_, i) => pad + perChar * Math.min(24, Math.max(3, ...col(i).flatMap((c) => c.split(/\s+/).map((w) => w.length)))));
  const want = Array.from({ length: n }, (_, i) => Math.max(min[i], pad + perChar * Math.min(70, Math.max(3, ...col(i).map((c) => c.length)))));
  const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
  let w: number[];
  if (sum(want) <= total) w = want.map((q) => q + ((total - sum(want)) * q) / sum(want));
  else if (sum(min) >= total) w = min.map((q) => (q * total) / sum(min));
  else w = min.map((q, i) => q + ((total - sum(min)) * (want[i] - q)) / (sum(want) - sum(min)));
  const out = w.map(Math.round);
  out[out.length - 1] += total - sum(out);
  return out;
}

const LINE = "D5DCE4";
function dressTable(t: Element, look: MdStyle["table"], width: number, size: number) {
  let rows = kids(t, "tr");
  const cellsOf = (r: Element) => kids(r, "tc");
  if (!rows.length || rows.some((r) => cellsOf(r).length !== cellsOf(rows[0]).length || cellsOf(r).some((c) => kid(c, "tcPr") && ["gridSpan", "vMerge"].some((m) => kid(kid(c, "tcPr")!, m))))) return;
  const tp = props(t, "tblPr");
  let headless = attr(kid(tp, "tblLook"), "firstRow") === "0";
  // Markdown has no table without a heading row: an empty one stands for "none"
  if (!headless && rows.length > 1 && !text(rows[0]).replace(/\u00a0/g, "").trim()) {
    rows[0].remove();
    rows = rows.slice(1);
    headless = true;
  }
  const n = cellsOf(rows[0]).length;
  const words = rows.map((r) => cellsOf(r).map((c) => text(c).replace(/\u00a0/g, " ").trim()));
  const body = headless ? words : words.slice(1);
  const w = columnWidths(words, width, size * 11, 260);
  const right = Array.from({ length: n }, (_, i) => i > 0 && isNumeric(body.map((r) => r[i])));
  setProp(tp, "tblStyle", null);
  setProp(tp, "tblW", `<w:tblW w:w="${width}" w:type="dxa"/>`);
  setProp(tp, "tblInd", '<w:tblInd w:w="0" w:type="dxa"/>');
  setProp(tp, "tblLayout", '<w:tblLayout w:type="fixed"/>');
  setProp(tp, "tblBorders", look === "grid" ? `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>`).join("")}</w:tblBorders>` : `<w:tblBorders>${["bottom", "insideH"].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/>`).join("")}</w:tblBorders>`);
  const tall = look === "grid" ? 30 : 70;
  setProp(tp, "tblCellMar", `<w:tblCellMar><w:top w:w="${tall}" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="${tall}" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar>`);
  setProp(tp, "tblLook", `<w:tblLook w:val="${headless ? "0400" : "0420"}" w:firstRow="${headless ? 0 : 1}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>`);
  kid(t, "tblGrid")?.remove();
  tp.after(...frag(t.ownerDocument as XMLDocument, `<w:tblGrid>${w.map((q) => `<w:gridCol w:w="${q}"/>`).join("")}</w:tblGrid>`));
  rows.forEach((r, y) => {
    const head = !headless && y === 0;
    kid(r, "trPr")?.remove();
    r.prepend(...frag(t.ownerDocument as XMLDocument, `<w:trPr><w:cantSplit/>${head ? "<w:tblHeader/>" : ""}</w:trPr>`));
    cellsOf(r).forEach((c, i) => {
      const cp = props(c, "tcPr");
      setProp(cp, "tcW", `<w:tcW w:w="${w[i]}" w:type="dxa"/>`);
      setProp(cp, "tcBorders", null);
      const fill = head ? (look === "lines" ? "F3F6F9" : look === "bands" ? 'accent1"' : 'accent1+33"') : look === "bands" && y % 2 === (headless ? 1 : 0) && y ? "F6F8FA" : "";
      setProp(cp, "shd", !fill ? null : fill.endsWith('"') ? shade(t, fill.slice(0, -1)) : `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`);
      for (const p of kids(c, "p")) {
        setStyle(p, head ? "TableHead" : "TableText");
        const pp = props(p, "pPr");
        setProp(pp, "spacing", null);
        setProp(pp, "keepNext", y < rows.length - 1 && rows.length <= 18 ? "<w:keepNext/>" : null);
        if (right[i] && !kid(pp, "jc")) setProp(pp, "jc", '<w:jc w:val="right"/>');
      }
    });
  });
  // a little air below, unless what follows brings its own
  const next = t.nextElementSibling;
  if (next?.localName === "p" && !/^(Heading|Title)/.test(styleOf(next))) setProp(props(next, "pPr"), "spacing", '<w:spacing w:before="160"/>');
}
let hexNow: Record<string, string> = {};
function shade(_t: Element, ink: string) {
  const [name, tint] = ink.split("+");
  return `<w:shd w:val="clear" w:color="auto" w:fill="${themeOf(hexNow, ink)}" w:themeFill="${name}"${tint ? ` w:themeFillTint="${tint}"` : ""}/>`;
}

function ownStyles(pkg: Pkg, s: MdStyle, size: number) {
  const d = pkg.part("word/styles.xml");
  const put = (id: string, name: string, pPr: string, rPr: string) => {
    kids(d.documentElement, "style").find((e) => attr(e, "styleId") === id)?.remove();
    d.documentElement.append(...frag(d, `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:pPr>${pPr}</w:pPr>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}</w:style>`));
  };
  const small = `<w:sz w:val="${Math.round(size * 2) - 1}"/><w:szCs w:val="${Math.round(size * 2) - 1}"/>`;
  const tight = '<w:spacing w:before="0" w:after="0" w:line="259" w:lineRule="auto"/>';
  put("TableText", "Table Text", tight, small);
  put("TableHead", "Table Head", `<w:keepNext/>${tight}`, `<w:b/><w:bCs/>${s.table === "bands" ? '<w:color w:val="FFFFFF" w:themeColor="background1"/>' : s.table === "lines" ? '<w:color w:val="4A5866"/>' : ""}${small}`);
  put("HorizontalRule", "Horizontal Rule", `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="${LINE}"/></w:pBdr><w:spacing w:before="120" w:after="160" w:line="120" w:lineRule="exact"/>`, "");
}

export const FOOTER = "word/footerMd.xml";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer";
function footer(pkg: Pkg, on: boolean, name: string, width: number) {
  const rels = pkg.part("word/_rels/document.xml.rels").documentElement;
  const mine = [...rels.children].find((r) => /footerMd\.xml$/.test(r.getAttribute("Target") ?? ""));
  let id = mine?.getAttribute("Id");
  for (const s of allSections(pkg)) for (const r of kids(s, "footerReference")) if (r.getAttributeNS(NS.r, "id") === id) r.remove();
  if (!on || allSections(pkg).some((s) => kid(s, "footerReference"))) return;
  const field = (f: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${f} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const xml = `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="clear" w:pos="4680"/><w:tab w:val="clear" w:pos="9360"/><w:tab w:val="right" w:pos="${width}"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">${name.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</w:t></w:r><w:r><w:tab/></w:r>${field("PAGE")}<w:r><w:t xml:space="preserve"> / </w:t></w:r>${field("NUMPAGES")}</w:p></w:ftr>`;
  if (id && pkg.has(FOOTER)) pkg.replace(FOOTER, xml);
  else id = pkg.add("footerMd.xml", xml, "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml", REL);
  for (const s of allSections(pkg)) s.prepend(...frag(pkg.doc, `<w:footerReference w:type="default" r:id="${id}"/>`));
}

/** Put a style on the whole document. */
export function dress(pkg: Pkg, s: MdStyle, name: string) {
  const fm = FORMATS.find((f) => f.name === s.format)!;
  putTheme(pkg, THEMES.find((t) => t.name === s.theme)!);
  hexNow = putFormat(pkg, fm);
  ownStyles(pkg, s, fm.size);
  if (!allSections(pkg).length) pkg.body.append(...frag(pkg.doc, "<w:sectPr/>"));
  const [t, r, b, l] = s.margins.map((n) => Math.round(n * 567));
  let was = 0;
  let width = 0;
  for (const e of allSections(pkg)) {
    const page = Number(attr(kid(e, "pgSz"), "w") ?? 11906);
    const mar = kid(e, "pgMar");
    was = page - Number(attr(mar, "left") ?? 1440) - Number(attr(mar, "right") ?? 1440);
    width = page - l - r;
    setProp(e, "pgMar", `<w:pgMar w:top="${t}" w:right="${r}" w:bottom="${b}" w:left="${l}" w:header="${Math.round(t * 0.5)}" w:footer="${Math.round(b * 0.5)}" w:gutter="0"/>`);
  }
  titles(pkg);
  for (const q of kids(pkg.body, "tbl")) dressTable(q, s.table, width, fm.size);
  // pictures as wide as the text stay so
  for (const e of [...pkg.doc.getElementsByTagNameNS(NS.wp, "extent")]) {
    const [cx, cy] = [Number(e.getAttribute("cx")), Number(e.getAttribute("cy"))];
    if (closest(e, "tbl") || (Math.abs(cx - was * 635) > was * 20 && cx <= width * 635)) continue;
    const k = (width * 635) / cx;
    for (const q of [e, ...[...e.parentElement!.getElementsByTagNameNS(NS.a, "ext")].filter((q) => q.hasAttribute("cx"))]) (q.setAttribute("cx", String(Math.round(cx * k))), q.setAttribute("cy", String(Math.round(cy * k))));
  }
  // "These are the figures:" stays with the figures
  for (const p of kids(pkg.body, "p")) {
    const next = p.nextElementSibling;
    if (/:$/.test(text(p).trim()) && next && (next.localName === "tbl" || kid(kid(next, "pPr") ?? next, "numPr"))) setProp(props(p, "pPr"), "keepNext", "<w:keepNext/>");
  }
  const title = kids(pkg.body, "p").find((p) => styleOf(p) === "Title");
  footer(pkg, !!s.footer, (title && text(title).trim()) || name, width);
}
