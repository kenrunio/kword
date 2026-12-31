// The Design tab: themes (colours and fonts), document formats (how titles, headings and text look),
// paragraph spacing and page layouts. All of it is written into the file the way Word does it, so
// the document looks the same there and Word's own Design tab can take over.
import { notify } from "../app/state";
import { BLANK_STYLES, THEME } from "./blank";
import { FORMATS, type Format, type Ink, type Look, type Spacing } from "./formats";
import { NS, Pkg, allSections, attr, frag, kid, kids, props, setProp, surgery } from "./surgery";

// ---- themes ----------------------------------------------------------------------------------
/** colors: dark 2, light 2, accents 1 to 6 */
export interface Theme { name: string; major: string; minor: string; colors: string[] }
export const THEMES: Theme[] = [
  { name: "Office", major: "Cambria", minor: "Calibri", colors: ["1F497D", "EEECE1", "4F81BD", "C0504D", "9BBB59", "8064A2", "4BACC6", "F79646"] },
  { name: "Report", major: "Inter", minor: "Inter", colors: ["16212B", "F3F6F9", "0067A2", "D9732E", "3B8F5A", "7A5EA8", "2B9EB3", "8996A3"] },
  { name: "Article", major: "Georgia", minor: "Georgia", colors: ["2B2B2B", "F4F1EA", "7A2E2E", "3F5F73", "8A7340", "5E6E4A", "6B4E71", "9A9A9A"] },
  { name: "Formal", major: "Cambria", minor: "Cambria", colors: ["262626", "F2F2F2", "404040", "7F7F7F", "5B6B7F", "8C6D4F", "6C7F5B", "A6A6A6"] },
  { name: "Office 2013", major: "Calibri Light", minor: "Calibri", colors: ["44546A", "E7E6E6", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47"] },
  { name: "Apex", major: "Lucida Sans", minor: "Book Antiqua", colors: ["69676D", "C9C2D1", "CEB966", "9CB084", "6BB1C9", "6585CF", "7E6BC9", "A379BB"] },
  { name: "Aspect", major: "Verdana", minor: "Verdana", colors: ["323232", "E3DED1", "F07F09", "9F2936", "1B587C", "4E8542", "604878", "C19859"] },
  { name: "Civic", major: "Georgia", minor: "Georgia", colors: ["646B86", "C5D1D7", "D16349", "CCB400", "8CADAE", "8C7B70", "8FB08C", "D19049"] },
  { name: "Concourse", major: "Lucida Sans", minor: "Lucida Sans", colors: ["464646", "DEF5FA", "2DA2BF", "DA1F28", "EB641B", "39639D", "474B78", "7D3C4A"] },
  { name: "Equity", major: "Franklin Gothic Book", minor: "Perpetua", colors: ["696464", "E9E5DC", "D34817", "9B2D1F", "A28E6A", "956251", "918485", "855D5D"] },
  { name: "Flow", major: "Calibri", minor: "Constantia", colors: ["04617B", "DBF5F9", "0F6FC6", "009DD9", "0BD0D9", "10CF9B", "7CCA62", "A5C249"] },
  { name: "Foundry", major: "Rockwell", minor: "Rockwell", colors: ["676A55", "EAEBDE", "72A376", "B0CCB0", "A8CDD7", "C0BEAF", "CEC597", "E8B7B7"] },
  { name: "Median", major: "Tw Cen MT", minor: "Tw Cen MT", colors: ["775F55", "EBDDC3", "94B6D2", "DD8047", "A5AB81", "D8B25C", "7BA79D", "968C8C"] },
  { name: "Metro", major: "Consolas", minor: "Corbel", colors: ["4E5B6F", "D6ECFF", "7FD13B", "EA157A", "FEB80A", "00ADDC", "738AC8", "1AB39F"] },
  { name: "Module", major: "Corbel", minor: "Corbel", colors: ["5A6378", "D4D4D6", "F0AD00", "60B5CC", "E66C7D", "6BB76D", "E88651", "C64847"] },
  { name: "Opulent", major: "Trebuchet MS", minor: "Trebuchet MS", colors: ["B13F9A", "F4E7ED", "B83D68", "AC66BB", "DE6C36", "F9B639", "CF6DA4", "FA8D3D"] },
  { name: "Oriel", major: "Century Schoolbook", minor: "Century Schoolbook", colors: ["575F6D", "FFF39D", "FE8637", "7598D9", "B32C16", "F5CD2D", "AEBAD5", "777C84"] },
  { name: "Origin", major: "Bookman Old Style", minor: "Gill Sans MT", colors: ["464653", "DDE9EC", "727CA3", "9FB8CD", "D2DA7A", "FADA7A", "B88472", "8E736A"] },
  { name: "Paper", major: "Constantia", minor: "Constantia", colors: ["444D26", "FEFAC9", "A5B592", "F3A447", "E7BC29", "D092A7", "9C85C0", "809EC2"] },
  { name: "Solstice", major: "Gill Sans MT", minor: "Gill Sans MT", colors: ["4F271C", "E7DEC9", "3891A7", "FEB80A", "C32D2E", "84AA33", "964305", "475A8D"] },
  { name: "Technic", major: "Franklin Gothic Book", minor: "Arial", colors: ["3B3B3B", "D4D2D0", "6EA0B0", "CCAF0A", "8D89A4", "748560", "9E9273", "7E848D"] },
  { name: "Trek", major: "Franklin Gothic Medium", minor: "Franklin Gothic Book", colors: ["4E3B30", "FBEEC9", "F0A22E", "A5644E", "B58B80", "C3986D", "A19574", "C17529"] },
  { name: "Urban", major: "Trebuchet MS", minor: "Georgia", colors: ["424456", "DEDEDE", "53548A", "438086", "A04DA3", "C4652D", "8B5D3D", "5C92B5"] },
  { name: "Verve", major: "Century Gothic", minor: "Century Gothic", colors: ["666666", "D2D2D2", "FF388C", "E40059", "9C007F", "68007F", "005BD3", "00349E"] },
];
const SLOTS = ["dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];
/** What the text calls a colour, and what the theme calls it. */
const slotOf = (n: string) => ({ text1: "dk1", dark1: "dk1", background1: "lt1", light1: "lt1", text2: "dk2", dark2: "dk2", background2: "lt2", light2: "lt2", hyperlink: "hlink", followedHyperlink: "folHlink" })[n] ?? n;

/** Word's darker (shade) and lighter (tint) versions of a theme colour: the lightness moves, the hue stays. */
export function tone(hex: string, shade?: string | null, tint?: string | null): string {
  if (!shade && !tint) return hex.toUpperCase();
  const [r, g, b] = [0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255);
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  let l = (hi + lo) / 2;
  const d = hi - lo;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  if (shade) l *= parseInt(shade, 16) / 255;
  if (tint) l = l * (parseInt(tint, 16) / 255) + 1 - parseInt(tint, 16) / 255;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const m = l - c / 2;
  const k = c * (1 - Math.abs((h % 2) - 1));
  return [[c, k, 0], [k, c, 0], [0, c, k], [0, k, c], [k, 0, c], [c, 0, k]][Math.floor(h) % 6].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

const a = (root: Element | XMLDocument, n: string) => root.getElementsByTagNameNS(NS.a, n)[0] as Element | undefined;
/** The document's theme part. A document without one is given Word 2007's. */
function themePart(pkg: Pkg): XMLDocument {
  let path = Object.keys(pkg.files).find((f) => /^word\/theme\/theme\d*\.xml$/.test(f));
  if (!path) {
    pkg.add("theme/theme1.xml", THEME, "application/vnd.openxmlformats-officedocument.theme+xml", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme");
    path = "word/theme/theme1.xml";
  }
  return pkg.part(path);
}
function themeHex(pkg: Pkg): Record<string, string> {
  const scheme = a(themePart(pkg), "clrScheme");
  return Object.fromEntries([...(scheme?.children ?? [])].map((e) => [e.localName, (e.firstElementChild?.getAttribute("lastClr") ?? e.firstElementChild?.getAttribute("val") ?? "000000").toUpperCase()]));
}
/** A document states its theme colours twice, by name and plainly. Bring the plain ones into line. */
export function resync(pkg: Pkg) {
  const hex = themeHex(pkg);
  for (const p of Object.keys(pkg.files)) {
    if (!/^word\/(document|styles|numbering|footnotes|endnotes|header\d*|footer\d*)\.xml$/.test(p)) continue;
    for (const e of pkg.part(p).getElementsByTagNameNS(NS.w, "*")) {
      const put = (name: string, plain: string, kind: string) => {
        const c = hex[slotOf(name)];
        if (c) e.setAttributeNS(NS.w, `w:${plain}`, tone(c, attr(e, `${kind}Shade`), attr(e, `${kind}Tint`)));
      };
      const named = attr(e, "themeColor");
      if (named) put(named, e.localName === "color" ? "val" : "color", "theme");
      const fill = attr(e, "themeFill");
      if (fill) put(fill, "fill", "themeFill");
    }
  }
}
export function putTheme(pkg: Pkg, t: Theme, what: "all" | "colors" | "fonts" = "all") {
  const d = themePart(pkg);
  if (what === "all") d.documentElement.setAttribute("name", `${t.name} Theme`);
  if (what !== "fonts") {
    a(d, "clrScheme")?.setAttribute("name", t.name);
    SLOTS.forEach((slot, i) => a(d, slot)?.replaceChildren(...frag(d, `<a:srgbClr val="${t.colors[i]}"/>`)));
    resync(pkg);
  }
  if (what !== "colors") {
    a(d, "fontScheme")?.setAttribute("name", t.name);
    for (const [part, font] of [["majorFont", t.major], ["minorFont", t.minor]]) {
      const latin = a(a(d, part) ?? d, "latin");
      latin?.setAttribute("typeface", font);
      latin?.removeAttribute("panose");
    }
  }
}
export function applyTheme(name: string, what: "all" | "colors" | "fonts" = "all") {
  const t = THEMES.find((q) => q.name === name)!;
  let follows = true;
  return surgery((pkg) => {
    putTheme(pkg, t, what);
    const st = pkg.has("word/styles.xml") ? new XMLSerializer().serializeToString(pkg.part("word/styles.xml")) : "";
    follows = what === "colors" ? /theme(Color|Fill)="(accent|text2|background2)/.test(st) : /asciiTheme=/.test(st);
  }).then((ok) => {
    if (ok && !follows) notify("info", `The theme is set, but this document's styles use fixed ${what === "colors" ? "colours" : "fonts"}. Pick a look under Document Formatting to make them follow it.`);
    return ok;
  });
}

// ---- document formats ------------------------------------------------------------------------
export * from "./formats";
const [T1, A, AD, AX, GREY] = ["text1", "accent1", "accent1-BF", "accent1-7F", "text1+A6"];
export function allLooks(f: Format): Record<string, Look> {
  const { Heading3: h3, ...rest } = f.looks;
  const small: Look = { font: h3.font, color: h3.color === GREY ? GREY : h3.color && AX, before: Math.min(10, h3.before ?? 0), after: h3.after };
  return {
    Quote: { i: true, color: "text1+BF", inset: 720 },
    IntenseQuote: { i: true, b: true, color: f.looks.Heading1.color === undefined ? undefined : AD, before: 10, after: 14, inset: 936, edges: { bottom: [4, f.looks.Heading1.color === undefined ? T1 : A, 4] } },
    ...rest,
    Heading3: h3,
    Heading4: { ...small, b: true, i: true },
    Heading5: { ...small, b: true },
    Heading6: { ...small, i: true },
  };
}
export const inkHex = (ink: Ink, hex: Record<string, string>) => {
  const [, name, dir, n] = /^(\w+?)(?:([-+])(\w\w))?$/.exec(ink)!;
  return tone(hex[slotOf(name)] ?? "000000", dir === "-" ? n : null, dir === "+" ? n : null);
};
const named = (ink: Ink, hex: Record<string, string>, plain: string, theme: string) => {
  const [, name, dir, n] = /^(\w+?)(?:([-+])(\w\w))?$/.exec(ink)!;
  return `w:${plain}="${inkHex(ink, hex)}" w:${theme === "theme" ? "themeColor" : theme}="${name}"${dir ? ` w:${theme}${dir === "-" ? "Shade" : "Tint"}="${n}"` : ""}`;
};
const twips = (pt: number) => Math.round(pt * 20);
const spacingXml = (o: { before?: number; after?: number; line?: number }) => `<w:spacing${o.before !== undefined ? ` w:before="${twips(o.before)}"` : ""}${o.after !== undefined ? ` w:after="${twips(o.after)}"` : ""}${o.line !== undefined ? ` w:line="${Math.round(o.line * 240)}" w:lineRule="auto"` : ""}/>`;
/** The theme's font for Latin text. A font chosen for Hebrew or Arabic stays. */
function fontXml(font: "major" | "minor", old?: Element) {
  const cs = !attr(old, "cstheme") && attr(old, "cs");
  return `<w:rFonts w:asciiTheme="${font}HAnsi" w:hAnsiTheme="${font}HAnsi" w:eastAsiaTheme="${font}EastAsia" ${cs ? `w:cs="${cs.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"` : `w:cstheme="${font}Bidi"`}/>`;
}
function part(e: Element, name: "pPr" | "rPr"): Element {
  let p = kid(e, name);
  if (!p) {
    [p] = frag(e.ownerDocument as XMLDocument, `<w:${name}/>`);
    e.insertBefore(p, (name === "pPr" && kid(e, "rPr")) || null);
  }
  return p;
}
function putText(rp: Element, l: Look, hex: Record<string, string>) {
  const font = fontXml(l.font ?? "minor", kid(rp, "rFonts"));
  for (const n of ["b", "bCs", "i", "iCs", "caps", "smallCaps", "color", "spacing", "kern", "sz", "szCs", "u", "shd", "bdr", "outline", "shadow"]) setProp(rp, n, null);
  setProp(rp, "rFonts", font);
  if (l.b) (setProp(rp, "b", "<w:b/>"), setProp(rp, "bCs", "<w:bCs/>"));
  if (l.i) (setProp(rp, "i", "<w:i/>"), setProp(rp, "iCs", "<w:iCs/>"));
  if (l.caps) setProp(rp, l.caps === "all" ? "caps" : "smallCaps", `<w:${l.caps === "all" ? "caps" : "smallCaps"}/>`);
  if (l.color) setProp(rp, "color", `<w:color ${named(l.color, hex, "val", "theme")}/>`);
  if (l.track) setProp(rp, "spacing", `<w:spacing w:val="${twips(l.track)}"/>`);
  if (l.size) (setProp(rp, "sz", `<w:sz w:val="${l.size * 2}"/>`), setProp(rp, "szCs", `<w:szCs w:val="${l.size * 2}"/>`));
}
/** Numbering, reading direction, outline level and "keep with next" stay as the document has them. */
function putParagraph(pp: Element, l: Look, hex: Record<string, string>) {
  const numbered = !!kid(pp, "numPr");
  for (const n of ["pBdr", "shd", "spacing", "contextualSpacing", "jc", ...(numbered ? [] : ["ind"])]) setProp(pp, n, null);
  if (l.edges) setProp(pp, "pBdr", `<w:pBdr>${(["top", "left", "bottom", "right"] as const).flatMap((e) => (l.edges![e] ? [`<w:${e} w:val="${l.edges![e]![3] ?? "single"}" w:sz="${l.edges![e]![0]}" w:space="${l.edges![e]![2]}" ${named(l.edges![e]![1], hex, "color", "theme")}/>`] : [])).join("")}</w:pBdr>`);
  if (l.fill) setProp(pp, "shd", `<w:shd w:val="clear" w:color="auto" ${named(l.fill, hex, "fill", "themeFill")}/>`);
  if (l.before !== undefined || l.after !== undefined || l.line !== undefined) setProp(pp, "spacing", spacingXml(l));
  if (l.inset && !numbered) setProp(pp, "ind", `<w:ind w:left="${l.inset}" w:right="${l.edges?.left ? 0 : l.inset}"/>`);
  if (l.center) setProp(pp, "jc", '<w:jc w:val="center"/>');
}
/** The document-wide defaults, and Normal without its own say in them, as Word does: a table's own
    tight spacing beats the defaults but would lose to Normal. */
function bodyDefaults(d: XMLDocument, o: Spacing & { size?: number }) {
  const root = d.documentElement;
  let def = kid(root, "docDefaults");
  if (!def) {
    [def] = frag(d, "<w:docDefaults/>");
    root.insertBefore(def, root.firstChild);
  }
  const box = (outer: string, inner: string) => {
    let q = kid(def!, outer);
    if (!q) {
      [q] = frag(d, `<w:${outer}/>`);
      if (outer === "rPrDefault") def!.prepend(q);
      else def!.append(q);
    }
    let p = kid(q, inner);
    if (!p) q.append((p = frag(d, `<w:${inner}/>`)[0]));
    return p;
  };
  const normal = kids(root, "style").find((s) => attr(s, "type") === "paragraph" && ["1", "true"].includes(attr(s, "default") ?? ""));
  const np = normal && kid(normal, "pPr");
  if (np) setProp(np, "spacing", null);
  setProp(box("pPrDefault", "pPr"), "spacing", spacingXml(o));
  if (o.size) {
    const nr = normal && kid(normal, "rPr");
    const rp = box("rPrDefault", "rPr");
    const old = nr && kid(nr, "rFonts");
    setProp(rp, "rFonts", fontXml("minor", (attr(old, "cs") && old) || kid(rp, "rFonts")));
    setProp(rp, "sz", `<w:sz w:val="${o.size * 2}"/>`);
    setProp(rp, "szCs", `<w:szCs w:val="${o.size * 2}"/>`);
    if (nr) for (const n of ["rFonts", "sz", "szCs"]) setProp(nr, n, null);
  }
}
const NAMES: Record<string, string> = { Title: "title", Subtitle: "subtitle", Quote: "quote", IntenseQuote: "intense quote", ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`Heading${n}`, `heading ${n}`])) };
/** Word's own styles go by name: a Hebrew Word, for one, gives them other ids. */
const findStyle = (d: XMLDocument, id: string) => kids(d.documentElement, "style").find((s) => attr(kid(s, "name"), "val")?.toLowerCase() === NAMES[id]) ?? kids(d.documentElement, "style").find((s) => attr(s, "styleId") === id);
/** `own`: with the format's own colours and fonts, if it has them. */
export const applyFormat = (name: string, own = true) => surgery((pkg) => {
  const f = FORMATS.find((q) => q.name === name)!;
  if (own && f.theme) putTheme(pkg, f.theme);
  putFormat(pkg, f);
});
const MARK = "AIWriterHeadings";
/** Numbers the headings 1, 1.1 and 1.1.1, or takes our numbers off again. Numbers the document gave them itself stay. */
function numberHeadings(pkg: Pkg, on: boolean) {
  const d = pkg.part("word/styles.xml");
  const root = pkg.has("word/numbering.xml") ? pkg.part("word/numbering.xml").documentElement : null;
  const ours = root && kids(root, "abstractNum").find((q) => attr(kid(q, "name"), "val") === MARK);
  let num = ours && kids(root!, "num").find((n) => attr(kid(n, "abstractNumId"), "val") === attr(ours, "abstractNumId"));
  const heads = ["Heading1", "Heading2", "Heading3"].map((id) => findStyle(d, id)!);
  const has = (s: Element) => {
    const n = kid(part(s, "pPr"), "numPr");
    return n && attr(kid(n, "numId"), "val");
  };
  for (const s of heads) if (num && has(s) === attr(num, "numId")) (setProp(kid(s, "pPr")!, "numPr", null), setProp(kid(s, "pPr")!, "ind", null));
  if (!on || heads.some(has)) return;
  if (!num) {
    if (!root) pkg.add("numbering.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${NS.w}"/>`, "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml", `${NS.r}/numbering`);
    const r = pkg.part("word/numbering.xml").documentElement;
    const next = (n: string, k: string) => Math.max(0, ...kids(r, n).map((e) => Number(attr(e, k)))) + 1;
    const [abs, id] = [next("abstractNum", "abstractNumId"), next("num", "numId")];
    const lvls = Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="decimal"/>${i < 3 ? `<w:pStyle w:val="${attr(heads[i], "styleId")}"/>` : ""}<w:lvlText w:val="${Array.from({ length: i + 1 }, (_q, k) => `%${k + 1}`).join(".")}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${i < 3 ? 720 : 1080 + i * 144}" w:hanging="${i < 3 ? 720 : 1080 + i * 144}"/></w:pPr></w:lvl>`).join("");
    const [a, n] = frag(pkg.part("word/numbering.xml"), `<w:abstractNum w:abstractNumId="${abs}"><w:multiLevelType w:val="multilevel"/><w:name w:val="${MARK}"/>${lvls}</w:abstractNum><w:num w:numId="${id}"><w:abstractNumId w:val="${abs}"/></w:num>`);
    r.insertBefore(a, kids(r, "num")[0] ?? null);
    r.append(n);
    num = n;
  }
  heads.forEach((s, i) => {
    const pp = part(s, "pPr");
    setProp(pp, "numPr", `<w:numPr>${i ? `<w:ilvl w:val="${i}"/>` : ""}<w:numId w:val="${attr(num, "numId")}"/></w:numPr>`);
    setProp(pp, "ind", null);
  });
}
export const themeOf = (hex: Record<string, string>, ink: Ink) => inkHex(ink, hex);
/** Returns the document's theme colours. */
export function putFormat(pkg: Pkg, f: Format): Record<string, string> {
  const hex = themeHex(pkg);
  const d = pkg.part("word/styles.xml");
  const ours = new DOMParser().parseFromString(BLANK_STYLES, "application/xml");
  bodyDefaults(d, { ...f.text, size: f.size });
  const normal = kids(d.documentElement, "style").find((s) => attr(s, "type") === "paragraph" && ["1", "true"].includes(attr(s, "default") ?? ""));
  for (const [id, look] of Object.entries(allLooks(f))) {
    let s = findStyle(d, id);
    if (!s) {
      s = d.importNode(findStyle(ours, id)!, true) as Element;
      if (normal) for (const n of ["basedOn", "next"]) kid(s, n)?.setAttributeNS(NS.w, "w:val", attr(normal, "styleId")!);
      d.documentElement.append(s);
    }
    putParagraph(part(s, "pPr"), look, hex);
    putText(part(s, "rPr"), look, hex);
    const link = attr(kid(s, "link"), "val");
    const twin = link && kids(d.documentElement, "style").find((q) => attr(q, "styleId") === link);
    if (twin) putText(part(twin, "rPr"), look, hex);
  }
  numberHeadings(pkg, !!f.number);
  return hex;
}


export const SPACINGS: { label: string; tip: string; o: Spacing }[] = [
  { label: "No Paragraph Space", tip: "single lines, 0 pt after", o: { after: 0, line: 1 } },
  { label: "Compact", tip: "single lines, 4 pt after", o: { after: 4, line: 1 } },
  { label: "Tight", tip: "1.15 lines, 6 pt after", o: { after: 6, line: 1.15 } },
  { label: "Open", tip: "1.15 lines, 10 pt after", o: { after: 10, line: 1.15 } },
  { label: "Relaxed", tip: "1.5 lines, 6 pt after", o: { after: 6, line: 1.5 } },
  { label: "Double", tip: "double lines, 8 pt after", o: { after: 8, line: 2 } },
];
export const documentSpacing = (o: Spacing) => surgery((pkg) => bodyDefaults(pkg.part("word/styles.xml"), o));

// ---- page layouts ----------------------------------------------------------------------------
export interface ColumnOpts { line?: boolean; gapCm?: number; uneven?: "left" | "right" }
/** The columns of a section whose text is `width` twips wide. */
export function colsXml(width: number, n: number, o: ColumnOpts = {}) {
  const gap = Math.round((o.gapCm ?? 1.25) * 567);
  const small = Math.round((width - gap) / 3);
  return o.uneven
    ? `<w:cols w:num="2" w:space="${gap}" w:equalWidth="0"${o.line ? ' w:sep="1"' : ""}>${(o.uneven === "left" ? [small, width - gap - small] : [width - gap - small, small]).map((w, i) => `<w:col w:w="${w}"${i ? "" : ` w:space="${gap}"`}/>`).join("")}</w:cols>`
    : `<w:cols${n > 1 ? ` w:num="${n}"` : ""}${o.line ? ' w:sep="1"' : ""} w:space="${gap}"/>`;
}
/** margins in cm: top, right, bottom, left */
export interface PageLayout { name: string; tip: string; margins: [number, number, number, number]; cols?: number; wide?: boolean; o?: ColumnOpts }
export const LAYOUTS: PageLayout[] = [
  { name: "Standard", tip: "Portrait, 2.54 cm margins", margins: [2.54, 2.54, 2.54, 2.54] },
  { name: "Compact", tip: "Portrait, 1.27 cm margins", margins: [1.27, 1.27, 1.27, 1.27] },
  { name: "Letter", tip: "Room at the top for a letterhead", margins: [4.5, 2.54, 2.54, 2.54] },
  { name: "Bound Report", tip: "A wider left margin for binding", margins: [2.54, 2, 2.54, 3.8] },
  { name: "Notes Margin", tip: "A wide right margin to write in", margins: [2, 6.5, 2, 2] },
  { name: "Two Columns", tip: "Two equal columns; the title stays across the page", margins: [2, 1.9, 2, 1.9], cols: 2, o: { gapCm: 1 } },
  { name: "Newsletter", tip: "Three columns with lines between; the title stays across the page", margins: [1.5, 1.5, 1.5, 1.5], cols: 3, o: { gapCm: 0.8, line: true } },
  { name: "Side Column Left", tip: "A narrow column, then a wide one", margins: [2, 1.9, 2, 1.9], cols: 2, o: { gapCm: 1, uneven: "left" } },
  { name: "Side Column Right", tip: "A wide column, then a narrow one", margins: [2, 1.9, 2, 1.9], cols: 2, o: { gapCm: 1, uneven: "right" } },
  { name: "Landscape", tip: "The page on its side", margins: [2, 2.54, 2, 2.54], wide: true },
  { name: "Landscape Columns", tip: "On its side, in two columns", margins: [1.9, 1.9, 1.9, 1.9], cols: 2, wide: true, o: { gapCm: 1.4 } },
  { name: "Brochure", tip: "On its side, in three panels to fold", margins: [1.2, 1.2, 1.2, 1.2], cols: 3, wide: true, o: { gapCm: 2.4 } },
];
/** How many of the first paragraphs are the title (or a cover page), which columns should leave alone. */
function titleBlock(pkg: Pkg): number {
  const st = pkg.part("word/styles.xml");
  const titles = ["Title", "Subtitle"].map((id) => attr(findStyle(st, id), "styleId"));
  const first = [...pkg.body.children].slice(0, 16);
  const isTitle = (e?: Element) => !!e && e.localName === "p" && titles.includes(attr(kid(kid(e, "pPr") ?? e, "pStyle"), "val"));
  let n = first.slice(0, 3).findIndex(isTitle);
  if (n < 0) return 0;
  while (isTitle(first[n])) n++;
  for (let i = n; i < Math.min(first.length, n + 6) && first[i].localName === "p"; i++) if ([...first[i].getElementsByTagNameNS(NS.w, "br")].some((b) => attr(b, "type") === "page")) return i + 1;
  return n;
}
export function applyLayout(name: string) {
  const l = LAYOUTS.find((q) => q.name === name)!;
  return surgery((pkg) => {
    const cm = (n: number) => Math.round(n * 567);
    let plain: Element | undefined;
    const top = (l.cols ?? 1) > 1 ? titleBlock(pkg) : 0;
    const body = [...pkg.body.children];
    if (top && body.slice(top).some((e) => e.localName !== "sectPr")) {
      const inner = body.slice(0, top).flatMap((e) => [...e.getElementsByTagNameNS(NS.w, "sectPr")]);
      if (inner.length) plain = inner[inner.length - 1];
      else {
        const main = allSections(pkg)[0] ?? pkg.body.appendChild(frag(pkg.doc, "<w:sectPr/>")[0]);
        plain = main.cloneNode(true) as Element;
        props(body[top - 1], "pPr").append(plain);
        setProp(main, "type", '<w:type w:val="continuous"/>');
      }
    }
    if (!allSections(pkg).length) pkg.body.append(frag(pkg.doc, "<w:sectPr/>")[0]);
    for (const s of allSections(pkg)) {
      const sz = kid(s, "pgSz");
      const [p, q] = [Number(attr(sz, "w") ?? 11906), Number(attr(sz, "h") ?? 16838)].sort((x, y) => x - y);
      const [w, h] = l.wide ? [q, p] : [p, q];
      setProp(s, "pgSz", `<w:pgSz w:w="${w}" w:h="${h}"${l.wide ? ' w:orient="landscape"' : ""}/>`);
      const [t, r, b, left] = l.margins.map(cm);
      const edge = (n: string) => Math.min(Number(attr(kid(s, "pgMar"), n) ?? 708), cm(1.25), Math.round((n === "header" ? t : b) * 0.6));
      setProp(s, "pgMar", `<w:pgMar w:top="${t}" w:right="${r}" w:bottom="${b}" w:left="${left}" w:header="${edge("header")}" w:footer="${edge("footer")}" w:gutter="0"/>`);
      setProp(s, "cols", s === plain ? colsXml(0, 1) : colsXml(w - left - r, l.cols ?? 1, l.o));
    }
  });
}
