// The document a new window starts with: Word 2007's own look (Calibri 11, 1.15 lines, 10 pt after,
// blue Cambria headings) written as a .docx, so the styles are really in the file and Word sees them.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

interface P {
  id: string;
  name: string;
  based?: string;
  next?: string;
  ui?: number;
  quick?: boolean;
  pPr?: string;
  rPr?: string;
  type?: "paragraph" | "character" | "table";
  extra?: string;
}
const minor = '<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:eastAsiaTheme="minorEastAsia" w:cstheme="minorBidi"/>';
const major = '<w:rFonts w:asciiTheme="majorHAnsi" w:hAnsiTheme="majorHAnsi" w:eastAsiaTheme="majorEastAsia" w:cstheme="majorBidi"/>';
const blue = '<w:color w:val="4F81BD" w:themeColor="accent1"/>';
const deep = '<w:color w:val="365F91" w:themeColor="accent1" w:themeShade="BF"/>';
const size = (pt: number) => `<w:sz w:val="${pt * 2}"/><w:szCs w:val="${pt * 2}"/>`;
const heading = (n: number, before: number, r: string): P => ({
  id: `Heading${n}`,
  name: `heading ${n}`,
  based: "Normal",
  next: "Normal",
  ui: 9,
  quick: true,
  pPr: `<w:keepNext/><w:keepLines/><w:spacing w:before="${before * 20}" w:after="0"/><w:outlineLvl w:val="${n - 1}"/>`,
  rPr: major + r,
});

const styles: P[] = [
  { id: "NoSpacing", name: "No Spacing", ui: 1, quick: true, pPr: '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>' },
  heading(1, 24, `<w:b/><w:bCs/>${deep}${size(14)}`),
  heading(2, 10, `<w:b/><w:bCs/>${blue}${size(13)}`),
  heading(3, 10, `<w:b/><w:bCs/>${blue}`),
  heading(4, 10, `<w:b/><w:bCs/><w:i/><w:iCs/>${blue}`),
  heading(5, 10, '<w:color w:val="243F60" w:themeColor="accent1" w:themeShade="7F"/>'),
  heading(6, 10, '<w:i/><w:iCs/><w:color w:val="243F60" w:themeColor="accent1" w:themeShade="7F"/>'),
  { id: "Title", name: "Title", based: "Normal", next: "Normal", ui: 10, quick: true, pPr: '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="4F81BD" w:themeColor="accent1"/></w:pBdr><w:spacing w:after="300" w:line="240" w:lineRule="auto"/><w:contextualSpacing/>', rPr: `${major}<w:color w:val="17365D" w:themeColor="text2" w:themeShade="BF"/><w:spacing w:val="5"/><w:kern w:val="28"/>${size(26)}` },
  { id: "Subtitle", name: "Subtitle", based: "Normal", next: "Normal", ui: 11, quick: true, rPr: `${major}<w:i/><w:iCs/>${blue}<w:spacing w:val="15"/>${size(12)}` },
  { id: "Quote", name: "Quote", based: "Normal", next: "Normal", ui: 29, quick: true, rPr: '<w:i/><w:iCs/><w:color w:val="000000" w:themeColor="text1"/>' },
  { id: "IntenseQuote", name: "Intense Quote", based: "Normal", next: "Normal", ui: 30, quick: true, pPr: '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="4F81BD" w:themeColor="accent1"/></w:pBdr><w:spacing w:before="200" w:after="280"/><w:ind w:left="936" w:right="936"/>', rPr: `<w:b/><w:bCs/><w:i/><w:iCs/>${blue}` },
  { id: "ListParagraph", name: "List Paragraph", based: "Normal", ui: 34, quick: true, pPr: '<w:ind w:left="720"/><w:contextualSpacing/>' },
  { id: "Caption", name: "caption", based: "Normal", next: "Normal", ui: 35, quick: true, pPr: '<w:spacing w:line="240" w:lineRule="auto"/>', rPr: `<w:b/><w:bCs/>${blue}${size(9)}` },
  { id: "Code", name: "Code", based: "Normal", ui: 36, quick: true, pPr: '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', rPr: `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:noProof/>${size(10)}` },
  ...[1, 2, 3].map((n) => ({ id: `TOC${n}`, name: `toc ${n}`, based: "Normal", next: "Normal", ui: 39, pPr: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9350"/></w:tabs><w:spacing w:after="100"/>${n > 1 ? `<w:ind w:left="${220 * (n - 1)}"/>` : ""}` })),
  { id: "TOCHeading", name: "TOC Heading", based: "Heading1", next: "Normal", ui: 39, quick: true, pPr: '<w:outlineLvl w:val="9"/>' },
  { id: "TableText", name: "Table Text", based: "Normal", pPr: '<w:spacing w:before="0" w:after="0"/>' },
  { id: "TableHead", name: "Table Head", based: "Normal", pPr: '<w:spacing w:before="0" w:after="0"/>' },
  { id: "HorizontalRule", name: "Horizontal Rule", based: "Normal", next: "Normal", pPr: '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="BFBFBF"/></w:pBdr>' },
  { id: "Header", name: "header", based: "Normal", ui: 99, pPr: '<w:tabs><w:tab w:val="center" w:pos="4680"/><w:tab w:val="right" w:pos="9360"/></w:tabs><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>' },
  { id: "Footer", name: "footer", based: "Normal", ui: 99, pPr: '<w:tabs><w:tab w:val="center" w:pos="4680"/><w:tab w:val="right" w:pos="9360"/></w:tabs><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>' },
  { id: "FootnoteText", name: "footnote text", based: "Normal", ui: 99, pPr: '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', rPr: size(10) },
  { id: "EndnoteText", name: "endnote text", based: "Normal", ui: 99, pPr: '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', rPr: size(10) },
  { id: "Strong", name: "Strong", type: "character", ui: 22, quick: true, rPr: "<w:b/><w:bCs/>" },
  { id: "Emphasis", name: "Emphasis", type: "character", ui: 20, quick: true, rPr: "<w:i/><w:iCs/>" },
  { id: "SubtleEmphasis", name: "Subtle Emphasis", type: "character", ui: 19, quick: true, rPr: '<w:i/><w:iCs/><w:color w:val="808080" w:themeColor="text1" w:themeTint="7F"/>' },
  { id: "IntenseEmphasis", name: "Intense Emphasis", type: "character", ui: 21, quick: true, rPr: `<w:b/><w:bCs/><w:i/><w:iCs/>${blue}` },
  { id: "BookTitle", name: "Book Title", type: "character", ui: 33, quick: true, rPr: '<w:b/><w:bCs/><w:smallCaps/><w:spacing w:val="5"/>' },
  { id: "Hyperlink", name: "Hyperlink", type: "character", ui: 99, rPr: '<w:color w:val="0000FF" w:themeColor="hyperlink"/><w:u w:val="single"/>' },
  { id: "FootnoteReference", name: "footnote reference", type: "character", ui: 99, rPr: '<w:vertAlign w:val="superscript"/>' },
  { id: "EndnoteReference", name: "endnote reference", type: "character", ui: 99, rPr: '<w:vertAlign w:val="superscript"/>' },
];

const styleXml = (s: P) =>
  `<w:style w:type="${s.type ?? "paragraph"}" w:styleId="${s.id}"><w:name w:val="${s.name}"/>${s.type === "character" ? '<w:basedOn w:val="DefaultParagraphFont"/>' : s.based ? `<w:basedOn w:val="${s.based}"/>` : ""}${s.next ? `<w:next w:val="${s.next}"/>` : ""}<w:uiPriority w:val="${s.ui ?? 99}"/>${s.quick ? "<w:qFormat/>" : '<w:unhideWhenUsed/>'}${s.pPr ? `<w:pPr>${s.pPr}</w:pPr>` : ""}${s.rPr ? `<w:rPr>${s.rPr}</w:rPr>` : ""}${s.extra ?? ""}</w:style>`;

/** `color` may carry its theme name after it: `4F81BD" w:themeColor="accent1`. */
const edge = (n: string, sz: number, color: string) => `<w:${n} w:val="single" w:sz="${sz}" w:space="0" w:color="${color}"/>`;
const box = (color: string, inside = true, sz = 4) => `<w:tblBorders>${["top", "left", "bottom", "right", ...(inside ? ["insideH", "insideV"] : [])].map((n) => edge(n, sz, color)).join("")}</w:tblBorders>`;
const tableStyle = (id: string, name: string, tblPr: string, conds = "", pPr = '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>') =>
  `<w:style w:type="table" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="59"/>${pPr}<w:tblPr><w:tblInd w:w="0" w:type="dxa"/>${tblPr}<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr>${conds}</w:style>`;
const cond = (type: string, rPr: string, tcPr: string) => `<w:tblStylePr w:type="${type}">${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:tcPr>${tcPr}</w:tcPr></w:tblStylePr>`;
const fill = (c: string) => `<w:shd w:val="clear" w:color="auto" w:fill="${c}"/>`;
const tables = [
  `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:qFormat/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>`,
  tableStyle("TableGrid", "Table Grid", box("auto")),
  ...[
    ["", "", "000000", "C0C0C0"],
    ["-Accent1", " Accent 1", "4F81BD", "D3DFEE"],
    ["-Accent2", " Accent 2", "C0504D", "EFD3D2"],
    ["-Accent3", " Accent 3", "9BBB59", "E6EED5"],
    ["-Accent5", " Accent 5", "4BACC6", "D2EAF1"],
  ].map(([id, name, c, light]) => {
    const slot = id ? id.slice(1).toLowerCase() : "text1";
    return [id, name, `${c}" w:themeColor="${slot}`, `${light}" w:themeFill="${slot}" w:themeFillTint="3F`, `${c}" w:themeFill="${slot}`];
  }).flatMap(([id, name, c, light, solid]) => [
    tableStyle(`LightShading${id}`, `Light Shading${name}`, `<w:tblStyleRowBandSize w:val="1"/><w:tblBorders>${edge("top", 8, c)}${edge("bottom", 8, c)}</w:tblBorders>`, cond("firstRow", "<w:b/><w:bCs/>", `<w:tcBorders>${edge("top", 8, c)}${edge("bottom", 8, c)}</w:tcBorders>`) + cond("band1Horz", "", fill(light))),
    tableStyle(`LightList${id}`, `Light List${name}`, `<w:tblStyleRowBandSize w:val="1"/>${box(c, false, 8)}`, cond("firstRow", '<w:b/><w:bCs/><w:color w:val="FFFFFF" w:themeColor="background1"/>', fill(solid)) + cond("band1Horz", "", `<w:tcBorders>${edge("top", 8, c)}${edge("bottom", 8, c)}</w:tcBorders>`)),
    tableStyle(`MediumShading1${id}`, `Medium Shading 1${name}`, `<w:tblStyleRowBandSize w:val="1"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH"].map((n) => edge(n, 8, c)).join("")}</w:tblBorders>`, cond("firstRow", '<w:b/><w:bCs/><w:color w:val="FFFFFF" w:themeColor="background1"/>', fill(solid)) + cond("band1Horz", "", fill(light))),
  ]),
];

export const THEME = `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${[
  ["dk2", "1F497D"], ["lt2", "EEECE1"], ["accent1", "4F81BD"], ["accent2", "C0504D"], ["accent3", "9BBB59"], ["accent4", "8064A2"], ["accent5", "4BACC6"], ["accent6", "F79646"], ["hlink", "0000FF"], ["folHlink", "800080"],
].map(([n, c]) => `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`).join("")}</a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Cambria"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

export interface PageDefaults {
  /** "a4" outside North America. */
  paper: "a4" | "letter";
  lang: string;
}

export function blankDocx({ paper, lang }: PageDefaults): Uint8Array {
  const [w, h] = paper === "a4" ? [11906, 16838] : [12240, 15840];
  const files: Record<string, string> = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>`,
    "word/document.xml": `${HEAD}<w:document ${W} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p/><w:sectPr><w:pgSz w:w="${w}" w:h="${h}"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:cols w:space="708"/></w:sectPr></w:body></w:document>`,
    "word/settings.xml": `${HEAD}<w:settings ${W}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    "word/theme/theme1.xml": THEME,
    "word/styles.xml": `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${minor}${size(11)}<w:lang w:val="${lang}" w:eastAsia="en-US" w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="200" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>${styles.map(styleXml).join("")}${tables.join("")}</w:styles>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { mtime: new Date("2007-01-30") });
}

/** This app's own style set, for looks a document from elsewhere lacks. */
export const BLANK_STYLES = strFromU8(unzipSync(blankDocx({ paper: "a4", lang: "en-US" }))["word/styles.xml"]);
