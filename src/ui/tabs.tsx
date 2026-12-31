// Every ribbon tab: which groups it has and what each button does.
import type { ReactNode } from "react";
import type { DocxEditorInstance } from "@docx-editor.dev/core/editor";
import { app, call, ed, notify, openDialog, set, setSetting, x } from "../app/state";
import * as c from "../app/commands";
import * as d from "../doc/design";
import * as f from "../doc/features";
import * as mm from "../app/merging";
import type { MergeKind } from "../doc/merge";
import { active, aiName, pendingCount, runAll, runOnSelection, stopAll } from "../ai/engine";
import { missCount, nextMiss } from "../spell/spell";
import { Big, Combo, Row, Rule, Small, Stack, TableGrid, type GroupProps } from "./controls";
import { HighlightPalette, Palette, closePopups, highlightHex, type MenuItem } from "./popup";
import { Icon as IconOf } from "./icons";
import { StylesGallery, TableStyles, ThemeGallery, FormatGallery, MdStyleGallery, LayoutGallery, ListGallery, ShapeGallery, CoverGallery, WatermarkGallery, EquationGallery, SymbolGrid } from "./galleries";
import { ChartGallery, recolour } from "./charts";
import { PALETTES } from "../engine/designs";

export type Snap = ReturnType<DocxEditorInstance["snapshot"]>;
export interface TabDef {
  id: string;
  label: string;
  kt: string;
  /** contextual tabs sit under a coloured band */
  band?: string;
  groups: { key: string; props: GroupProps }[];
}
const G = (key: string, icon: string, label: string, children: ReactNode, launch?: () => void, launchTip?: string) => ({ key, props: { icon, label, children, launch, launchTip } });
const cm = (n: number) => Math.round((n / 2.54) * 1440);
export const last = { color: "#C00000", highlight: "yellow", shade: "#FFFF00", border: "bottom" as string };
const SIZES = ["8", "9", "10", "11", "12", "14", "16", "18", "20", "22", "24", "26", "28", "36", "48", "72"];

const borderMenu = (): MenuItem[] => {
  const put = (id: string, edges: f.Edge[] | "none") => () => {
    last.border = id;
    c.deep(f.paragraphBorders(edges));
  };
  return [
    { label: "Bottom border", icon: "borders", run: put("bottom", ["bottom"]) },
    { label: "Top border", run: put("top", ["top"]) },
    { label: "Left border", run: put("left", ["left"]) },
    { label: "Right border", run: put("right", ["right"]) },
    { type: "separator" },
    { label: "No border", run: put("none", "none") },
    { label: "Outside borders", run: put("box", ["top", "bottom", "left", "right"]) },
    { label: "All borders", run: put("all", ["top", "bottom", "left", "right", "between"]) },
    { type: "separator" },
    { label: "Borders and shading…", icon: "page-borders", run: () => openDialog("borders") },
  ];
};
const spacingMenu = (s: Snap): MenuItem[] => {
  const now = s.formatting?.lineSpacing;
  return [
    ...[1, 1.15, 1.5, 2, 2.5, 3].map((v): MenuItem => ({ label: v.toFixed(v === 1.15 ? 2 : 1), checked: now?.rule === "multiple" && Math.abs(now.value - v) < 0.01, run: () => x({ type: "setLineSpacing", rule: "multiple", value: v }) })),
    { label: "Line spacing options…", run: () => openDialog("paragraph") },
    { type: "separator" },
    (s.formatting?.spaceBeforePt ?? 0) > 0 ? { label: "Remove space before paragraph", run: () => x({ type: "setParagraphSpacing", beforePt: 0 }) } : { label: "Add space before paragraph", run: () => x({ type: "setParagraphSpacing", beforePt: 12 }) },
    (s.formatting?.spaceAfterPt ?? 0) > 0 ? { label: "Remove space after paragraph", run: () => x({ type: "setParagraphSpacing", afterPt: 0 }) } : { label: "Add space after paragraph", run: () => x({ type: "setParagraphSpacing", afterPt: 10 }) },
  ];
};
const pageNumberMenu = (): MenuItem[] => {
  const put = (position: "header" | "footer", align: "left" | "center" | "right", field: "PAGE" | "PAGE_X_OF_Y") => () => {
    if (!x({ type: "editHeaderFooter", position })) return;
    x({ type: "setAlignment", align });
    x({ type: "insertPageField", field });
    x({ type: "exitHeaderFooter" }, { quiet: true });
  };
  const where = (p: "header" | "footer"): MenuItem[] => (["PAGE", "PAGE_X_OF_Y"] as const).flatMap((q, k): MenuItem[] => [...(k ? [{ type: "separator" } as MenuItem] : []), ...(["left", "center", "right"] as const).map((a): MenuItem => ({ label: `${q === "PAGE" ? "Plain number" : "Page 1 of 3"}, ${a === "center" ? "centre" : a}`, run: put(p, a, q) }))]);
  return [
    { label: "Top of page", icon: "header", submenu: where("header") },
    { label: "Bottom of page", icon: "footer", submenu: where("footer") },
    { label: "Current position", submenu: [{ label: "Plain number", run: () => x({ type: "insertPageField", field: "PAGE" }) }, { label: "Page 1 of 3", run: () => x({ type: "insertPageField", field: "PAGE_X_OF_Y" }) }] },
    { type: "separator" },
    { label: "Format page numbers…", run: () => openDialog("pageNumbers") },
  ];
};
const hfMenu = (position: "header" | "footer"): MenuItem[] => [
  { label: `Edit ${position}`, icon: position, run: () => x({ type: "editHeaderFooter", position }) },
  { label: `Remove ${position}`, run: () => x({ type: "removeHeaderFooter", position }) },
];
const breaksMenu = (): MenuItem[] => [
  { type: "header", label: "Page breaks" },
  { label: "Page", icon: "page-break", shortcut: "Ctrl+Enter", run: () => x({ type: "insertBreak", kind: "page" } as any) },
  { label: "Column", icon: "columns", shortcut: "Ctrl+Shift+Enter", run: () => c.deep(f.columnBreak()) },
  { label: "Line", shortcut: "Shift+Enter", run: () => x({ type: "insertBreak", kind: "line" } as any) },
  { type: "header", label: "Section breaks" },
  { label: "Next page", run: () => x({ type: "insertBreak", kind: "section" } as any) },
  { label: "Continuous", run: () => x({ type: "insertBreak", kind: "sectionContinuous" } as any) },
];
export const pageSize = (s: Snap): MenuItem[] => {
  const p = s.pageSetup;
  const all: [string, number, number][] = [["A4 (21 × 29.7 cm)", cm(21), cm(29.7)], ["Letter (21.6 × 27.9 cm)", 12240, 15840], ["Legal (21.6 × 35.6 cm)", 12240, 20160], ["A3 (29.7 × 42 cm)", cm(29.7), cm(42)], ["A5 (14.8 × 21 cm)", cm(14.8), cm(21)], ["Executive (18.4 × 26.7 cm)", 10440, 15120], ["B5 (17.6 × 25 cm)", cm(17.6), cm(25)]];
  const land = p?.orientation === "landscape";
  return [
    ...all.map(([label, w, h]): MenuItem => {
      const [pw, ph] = land ? [h, w] : [w, h];
      return { label, checked: !!p && Math.abs(p.pageWidthTwips - pw) < 30 && Math.abs(p.pageHeightTwips - ph) < 30, run: () => x({ type: "setPageSetup", pageWidth: pw, pageHeight: ph }) };
    }),
    { type: "separator" },
    { label: "More paper sizes…", run: () => openDialog("pageSetup") },
  ];
};
const marginsMenu = (s: Snap): MenuItem[] => {
  const m = s.pageSetup?.marginsTwips;
  const all: [string, number, number, number, number][] = [["Normal: 2.54 cm all round", 1440, 1440, 1440, 1440], ["Narrow: 1.27 cm all round", 720, 720, 720, 720], ["Moderate: 2.54 cm, sides 1.91 cm", 1440, 1080, 1440, 1080], ["Wide: 2.54 cm, sides 5.08 cm", 1440, 2880, 1440, 2880]];
  return [
    ...all.map(([label, t, r, b, l]): MenuItem => ({ label, checked: !!m && Math.abs(m.top - t) < 12 && Math.abs(m.right - r) < 12 && Math.abs(m.bottom - b) < 12 && Math.abs(m.left - l) < 12, run: () => x({ type: "setPageSetup", marginTop: t, marginRight: r, marginBottom: b, marginLeft: l }) })),
    { type: "separator" },
    { label: "Custom margins…", run: () => openDialog("pageSetup") },
  ];
};
const caseMenu = (): MenuItem[] => ([["sentence", "Sentence case."], ["lower", "lowercase"], ["upper", "UPPERCASE"], ["title", "Capitalize Each Word"], ["toggle", "tOGGLE cASE"]] as const).map(([k, label]) => ({ label, run: () => c.deep(f.changeCase(k)) }));

export function buildTabs(s: Snap, fonts: string[]): TabDef[] {
  const m = s.formatting ?? {};
  const on = (n: string) => !!(m as any)[n];
  const st = app().settings;
  const cut = s.selectionCollapsed && !s.image && !s.chart;
  const why = "Select something first.";
  const inTable = !!s.table;
  const tabs: TabDef[] = [];

  // ---- Home ----
  tabs.push({
    id: "home",
    label: "Home",
    kt: "H",
    groups: [
      G("clip", "paste", "Clipboard", <>
        <Big icon="paste" label="Paste" shortcut="Ctrl+V" kt="V" run={() => void c.paste()} menu={[{ label: "Paste", icon: "paste", shortcut: "Ctrl+V", run: () => void c.paste() }, { label: "Paste text only", shortcut: "Ctrl+Shift+V", run: () => void c.paste(true) }]} />
        <Stack>
          <Small words icon="cut" label="Cut" shortcut="Ctrl+X" kt="X" off={cut} why={why} run={c.cut} />
          <Small words icon="copy" label="Copy" shortcut="Ctrl+C" kt="C" off={cut} why={why} run={c.copy} />
          <Small words icon="painter" label="Format Painter" shortcut="Ctrl+Shift+C" kt="FP" tip="Copy the look of the selection, then select the text to give it to." on={s.formatPainter?.mode === "once" || s.formatPainter?.mode === "locked"} run={() => x({ type: "copyFormatting", arm: true })} />
        </Stack>
      </>),
      G("font", "font-color", "Font", <Stack>
        <Row>
          <Combo label="Font" kt="FF" value={m.fontFamily ?? ""} options={fonts} width={136} onPick={c.setFont} render={(o) => <span style={{ fontFamily: `"${o}"`, fontSize: 15 }}>{o}</span>} />
          <Combo label="Font size" kt="FS" numeric value={m.fontSizePt ? String(m.fontSizePt) : ""} options={SIZES} width={46} onPick={c.setSize} />
          <Small icon="grow" label="Grow Font" shortcut="Ctrl+Shift+>" kt="FG" run={() => x({ type: "increaseFontSize" })} />
          <Small icon="shrink" label="Shrink Font" shortcut="Ctrl+Shift+<" kt="FK" run={() => x({ type: "decreaseFontSize" })} />
          <Rule />
          <Small icon="clear-format" label="Clear Formatting" shortcut="Ctrl+Space" kt="E" run={() => x({ type: "clearFormatting" })} />
        </Row>
        <Row>
          <Small icon="bold" label="Bold" shortcut="Ctrl+B" kt="1" on={on("bold")} run={c.mark("bold")} />
          <Small icon="italic" label="Italic" shortcut="Ctrl+I" kt="2" on={on("italic")} run={c.mark("italic")} />
          <Small icon="underline" label="Underline" shortcut="Ctrl+U" kt="3" on={on("underline")} run={c.mark("underline")} menu={[["single", "Single"], ["double", "Double"], ["thick", "Thick"], ["dotted", "Dotted"], ["dash", "Dashed"], ["dotDash", "Dot dash"], ["wave", "Wavy"], ["words", "Words only"]].map(([k, l]) => ({ label: l, run: () => c.deep(f.applyEffects({ underline: k })) }))} />
          <Small icon="strike" label="Strikethrough" kt="4" on={on("strike")} run={c.mark("strike")} />
          <Small icon="sub" label="Subscript" shortcut="Ctrl+=" kt="5" on={on("subscript")} run={c.mark("subscript")} />
          <Small icon="super" label="Superscript" shortcut="Ctrl+Shift+=" kt="6" on={on("superscript")} run={c.mark("superscript")} />
          <Small icon="case" label="Change Case" shortcut="Shift+F3" kt="7" menu={caseMenu} />
          <Rule />
          <Small icon="highlight" label="Text Highlight Colour" kt="I" bar={highlightHex(last.highlight)} on={!!m.highlight && m.highlight !== "none"} run={() => c.format({ highlight: last.highlight })} pop={() => <HighlightPalette onPick={(n) => (n && (last.highlight = n), c.format({ highlight: n ?? "none" }))} />} />
          <Small icon="font-color" label="Font Colour" kt="FC" bar={last.color} run={() => c.fontColor(last.color)} pop={() => <Palette none="Automatic" onPick={(h) => (h && (last.color = h), c.fontColor(h))} />} />
        </Row>
      </Stack>, () => openDialog("font"), "Font (Ctrl+D)"),
      G("para", "align-left", "Paragraph", <Stack>
        <Row>
          <Small icon="bullets" label="Bullets" shortcut="Ctrl+Shift+L" kt="U" run={c.list("bullet")} pop={() => <ListGallery kind="bullet" />} />
          <Small icon="numbering" label="Numbering" kt="N" run={c.list("ordered")} pop={() => <ListGallery kind="number" />} />
          <Rule />
          <Small icon="outdent" label="Decrease Indent" shortcut="Ctrl+Shift+M" kt="AO" run={c.indent(-1)} />
          <Small icon="indent" label="Increase Indent" shortcut="Ctrl+M" kt="AI" run={c.indent(1)} />
          <Rule />
          <Small icon="ltr" label="Left-to-Right Text" kt="LR" run={() => x({ type: "setParagraphDirection", direction: "ltr" })} />
          <Small icon="rtl" label="Right-to-Left Text" kt="RL" run={() => x({ type: "setParagraphDirection", direction: "rtl" })} />
          <Rule />
          <Small icon="sort" label="Sort" kt="SO" run={() => openDialog("sort")} />
          <Small icon="marks" label="Show Paragraph Marks" shortcut="Ctrl+*" kt="8" on={s.showParagraphMarks} run={() => x({ type: "toggleParagraphMarks" })} />
        </Row>
        <Row>
          <Small icon="align-left" label="Align Left" shortcut="Ctrl+L" kt="AL" on={!m.alignment || m.alignment === "left"} run={c.align("left")} />
          <Small icon="align-center" label="Centre" shortcut="Ctrl+E" kt="AC" on={m.alignment === "center"} run={c.align("center")} />
          <Small icon="align-right" label="Align Right" shortcut="Ctrl+R" kt="AR" on={m.alignment === "right"} run={c.align("right")} />
          <Small icon="align-justify" label="Justify" shortcut="Ctrl+J" kt="AJ" on={m.alignment === "both"} run={c.align("justify")} />
          <Rule />
          <Small icon="line-spacing" label="Line Spacing" kt="K" menu={() => spacingMenu(s)} />
          <Small icon="shading" label="Shading" kt="HH" bar={last.shade} run={() => c.deep(f.shading(last.shade))} pop={() => <Palette none="No colour" onPick={(h) => (h && (last.shade = h), inTable ? x({ type: "setCellFill", color: h ? { kind: "hex", value: h.slice(1) } : null } as any) : c.deep(f.shading(h)))} />} />
          <Small icon="borders" label="Borders" kt="B" run={() => c.deep(f.paragraphBorders(last.border === "none" ? "none" : last.border === "box" ? ["top", "bottom", "left", "right"] : last.border === "all" ? ["top", "bottom", "left", "right", "between"] : [last.border as f.Edge]))} menu={borderMenu} />
        </Row>
      </Stack>, () => openDialog("paragraph"), "Paragraph"),
      G("styles", "styles", "Styles", <StylesGallery current={m.styleId ?? "Normal"} />, c.pane("styles"), "Styles pane"),
      G("edit", "find", "Editing", <Stack>
        <Small words icon="find" label="Find" shortcut="Ctrl+F" kt="FD" run={() => openDialog("find", { tab: "find" })} />
        <Small words icon="replace" label="Replace" shortcut="Ctrl+H" kt="R" run={() => openDialog("find", { tab: "replace" })} />
        <Small words icon="select" label="Select" kt="SL" menu={[{ label: "Select all", shortcut: "Ctrl+A", run: () => x({ type: "selectAll" }) }, { label: "Select table", disabled: !inTable, run: () => x({ type: "selectTableRegion", region: "table" }) }]} />
      </Stack>),
    ],
  });

  // ---- Insert ----
  tabs.push({
    id: "insert",
    label: "Insert",
    kt: "N",
    groups: [
      G("pages", "blank-page", "Pages", <Stack>
        <Small words icon="cover" label="Cover Page" kt="V" pop={() => <CoverGallery />} />
        <Small words icon="blank-page" label="Blank Page" kt="NP" run={() => (x({ type: "insertBreak", kind: "page" } as any), x({ type: "insertBreak", kind: "page" } as any))} />
        <Small words icon="page-break" label="Page Break" shortcut="Ctrl+Enter" kt="B" run={() => x({ type: "insertBreak", kind: "page" } as any)} />
      </Stack>),
      G("tables", "table", "Tables", <Big icon="table" label="Table" kt="T" pop={() => <TableMenu />} />),
      G("illus", "picture", "Illustrations", <>
        <Big icon="picture" label="Picture" kt="P" tip="Insert a picture from a file." run={() => void c.picture()} />
        <Big icon="shapes" label="Shapes" kt="SH" pop={() => <ShapeGallery />} />
        <Big icon="chart" label="Chart" kt="C" tip="Insert a chart and fill in its figures." pop={() => <ChartGallery />} />
      </>),
      G("links", "link", "Links", <Stack>
        <Small words icon="link" label="Hyperlink" shortcut="Ctrl+K" kt="I" run={() => openDialog("link")} />
        <Small words icon="bookmark" label="Bookmark" kt="K" run={() => openDialog("bookmark")} />
        <Small words icon="crossref" label="Cross-reference" kt="RF" run={() => openDialog("crossref")} />
      </Stack>),
      G("hf", "header", "Header & Footer", <>
        <Big icon="header" label="Header" kt="H" menu={() => hfMenu("header")} />
        <Big icon="footer" label="Footer" kt="O" menu={() => hfMenu("footer")} />
        <Big icon="page-number" label="Page Number" kt="NU" menu={pageNumberMenu} />
      </>),
      G("text", "text-box", "Text", <>
        <Big icon="text-box" label="Text Box" kt="X" run={() => x({ type: "insertTextBox" })} />
        <Stack>
          <Small words icon="drop-cap" label="Drop Cap" kt="RC" menu={[{ label: "None", run: () => c.deep(f.dropCap("none")) }, { label: "Dropped", run: () => c.deep(f.dropCap("drop")) }, { label: "In margin", run: () => c.deep(f.dropCap("margin")) }]} />
          <Small words icon="date-time" label="Date & Time" kt="D" run={() => openDialog("date")} />
        </Stack>
      </>),
      G("sym", "symbol", "Symbols", <>
        <Big icon="equation" label="Equation" shortcut="Alt+=" kt="E" run={() => openDialog("equation")} pop={() => <EquationGallery />} />
        <Big icon="symbol" label="Symbol" kt="U" pop={() => <SymbolGrid />} />
      </>),
    ],
  });

  // ---- Design ----
  tabs.push({
    id: "design",
    label: "Design",
    kt: "G",
    groups: [
      ...(app().file.kind === "md" ? [G("mdstyle", "md-style", "Markdown", <Big icon="md-style" label="Markdown Style" kt="M" tip="How Markdown files look while you edit them. The file itself stays plain." pop={() => <MdStyleGallery />} />)] : []),
      G("themes", "themes", "Themes", <Big icon="themes" label="Themes" kt="TH" tip="Colours and fonts that go together, for the whole document." pop={() => <ThemeGallery what="all" />} />),
      G("format", "styles", "Document Formatting", <>
        <FormatGallery />
        <Stack>
          <Small words icon="theme-colors" label="Colours" kt="TC" tip="Change the theme's colours only." pop={() => <ThemeGallery what="colors" />} />
          <Small words icon="font-color" label="Fonts" kt="TF" tip="Change the theme's fonts only." pop={() => <ThemeGallery what="fonts" />} />
          <Small words icon="line-spacing" label="Paragraph Spacing" kt="PS" tip="The space between lines and paragraphs, for the whole document." menu={d.SPACINGS.map((q) => ({ label: `${q.label}: ${q.tip}`, run: () => c.deep(d.documentSpacing(q.o)) }))} />
        </Stack>
      </>),
      G("layouts", "page-layouts", "Layouts", <Big icon="page-layouts" label="Page Layouts" kt="Y" tip="Margins, columns and orientation in one step, for the whole document." pop={() => <LayoutGallery />} />),
      G("bg", "watermark", "Page Background", <>
        <Big icon="watermark" label="Watermark" kt="PW" pop={() => <WatermarkGallery />} />
        <Big icon="page-color" label="Page Colour" kt="PC" pop={() => <Palette none="No colour" value={app().pageColor} onPick={(h) => c.deep(f.setPageColor(h))} />} />
        <Big icon="page-borders" label="Page Borders" kt="PB" run={() => openDialog("borders", { tab: "page" })} />
      </>),
    ],
  });

  // ---- Page Layout ----
  const p = s.pageSetup;
  tabs.push({
    id: "layout",
    label: "Page Layout",
    kt: "P",
    groups: [
      G("setup", "margins", "Page Setup", <>
        <Big icon="margins" label="Margins" kt="M" menu={() => marginsMenu(s)} />
        <Big icon="orientation" label="Orientation" kt="O" menu={[{ label: "Portrait", checked: p?.orientation === "portrait", run: () => x({ type: "setPageSetup", orientation: "portrait" }) }, { label: "Landscape", checked: p?.orientation === "landscape", run: () => x({ type: "setPageSetup", orientation: "landscape" }) }]} />
        <Big icon="size" label="Size" kt="SZ" menu={() => pageSize(s)} />
        <Big icon="columns" label="Columns" kt="J" menu={[{ label: "One", run: () => c.deep(f.columns(1)) }, { label: "Two", run: () => c.deep(f.columns(2)) }, { label: "Three", run: () => c.deep(f.columns(3)) }, { label: "Left (narrow, wide)", run: () => c.deep(f.columns(2, { uneven: "left" })) }, { label: "Right (wide, narrow)", run: () => c.deep(f.columns(2, { uneven: "right" })) }, { type: "separator" }, { label: "More columns…", run: () => openDialog("columns") }]} />
        <Stack>
          <Small words icon="breaks" label="Breaks" kt="B" menu={breaksMenu} />
          <Small words icon="line-numbers" label="Line Numbers" kt="LN" tip="Saved in the document and shown when it is opened in Word. Kword does not show them." menu={(["none", "continuous", "newPage", "newSection"] as const).map((k, i) => ({ label: ["None", "Continuous", "Restart each page", "Restart each section"][i], run: () => c.deep(f.lineNumbers(k).then((ok) => ok && k !== "none" && notify("info", "Line numbers are saved in the document and show when it is opened in Word. Kword does not show them on the page."))) }))} />
          <Small words icon="hyphenation" label="Hyphenation" kt="HY" menu={[{ label: "None", run: () => x({ type: "setAutoHyphenation", enabled: false }) }, { label: "Automatic", run: () => x({ type: "setAutoHyphenation", enabled: true }) }]} />
        </Stack>
      </>, () => openDialog("pageSetup"), "Page Setup"),
      G("lp", "indent", "Paragraph", <ParaBoxes s={s} />, () => openDialog("paragraph"), "Paragraph"),
    ],
  });

  // ---- References ----
  const noTrack = s.editingMode === "suggesting";
  tabs.push({
    id: "refs",
    label: "References",
    kt: "S",
    groups: [
      G("toc", "toc", "Table of Contents", <>
        <Big icon="toc" label="Table of Contents" kt="T" menu={[{ label: "Insert table of contents", icon: "toc", run: insertToc }, { label: "Remove table of contents", run: () => x({ type: "removeToc" }) }]} />
        <Stack>
          <Small words icon="refresh" label="Update Table" shortcut="F9" kt="U" run={() => updateAll()} />
          <Small words icon="numbering" label="Set Heading Level" kt="A" menu={[["Normal", "Not a heading"], ["Heading1", "Level 1"], ["Heading2", "Level 2"], ["Heading3", "Level 3"]].map(([id, l]) => ({ label: l, checked: (m.styleId ?? "Normal") === id, run: () => c.style(id) }))} />
        </Stack>
      </>),
      G("notes", "footnote", "Footnotes", <>
        <Big icon="footnote" label="Insert Footnote" shortcut="Ctrl+Alt+F" kt="F" run={() => x({ type: "insertNote", noteKind: "footnote" })} />
        <Stack>
          <Small words icon="endnote" label="Insert Endnote" shortcut="Ctrl+Alt+D" kt="E" run={() => x({ type: "insertNote", noteKind: "endnote" })} />
          <Small words icon="options" label="Note Options" kt="Q" run={() => openDialog("notes")} />
        </Stack>
      </>, () => openDialog("notes"), "Footnote and Endnote"),
      G("caps", "caption", "Captions", <>
        <Big icon="caption" label="Insert Caption" kt="P" off={noTrack} why="Turn off Track Changes first." run={() => openDialog("caption")} />
        <Stack>
          <Small words icon="table-of-figures" label="Table of Figures" kt="G" menu={["Figure", "Table", "Equation"].map((l) => ({ label: `List of ${l.toLowerCase()}s`, run: () => c.deep(f.tableOfFigures(l)) }))} />
          <Small words icon="crossref" label="Cross-reference" kt="RF" run={() => openDialog("crossref")} />
        </Stack>
      </>),
    ],
  });

  // ---- Mailings ----
  const mg = mm.merging();
  const listed = mg.rows.length > 0;
  const noList = "Choose the list first, in Select Recipients.";
  const people = listed ? mm.using().length : 0;
  const kinds: [MergeKind, string, () => unknown][] = [["letters", "Letters", () => mm.setKind("letters")], ["email", "E-mail Messages", () => mm.setKind("email")], ["envelopes", "Envelopes…", () => openDialog("envelope")], ["labels", "Labels…", () => openDialog("labels")], ["directory", "Directory", () => mm.setKind("directory")]];
  tabs.push({
    id: "mail",
    label: "Mailings",
    kt: "M",
    groups: [
      G("mcreate", "envelope", "Create", <>
        <Big icon="envelope" label="Envelopes" kt="E" off={noTrack} why="Turn off Track Changes first." run={() => openDialog("envelope")} />
        <Big icon="table" label="Labels" kt="L" off={noTrack} why="Turn off Track Changes first." run={() => openDialog("labels")} />
      </>),
      G("mstart", "mail-merge", "Start Mail Merge", <>
        <Big icon="mail-merge" label="Start Mail Merge" kt="S" menu={[...kinds.map(([k, l, run]): MenuItem => ({ label: l, checked: mg.kind === k, run: () => void run() })), { type: "separator" }, { label: "Normal Word Document", checked: !mg.kind, run: () => mm.setKind(null) }]} />
        <Big icon="recipients" label="Select Recipients" kt="R" on={false} menu={[{ label: "Use an Existing List…", icon: "folder-open", run: () => void mm.chooseList() }, { label: "Type a New List…", icon: "new", run: () => openDialog("typeList") }]} />
        <Big icon="options" label="Edit Recipients" kt="D" off={!listed} why={noList} run={() => openDialog("recipients")} />
      </>),
      G("mwrite", "merge-field", "Write & Insert Fields", <>
        <Big icon="address" label="Address Block" kt="A" off={!listed || noTrack} why={noList} run={() => openDialog("mergeAddress")} />
        <Big icon="greeting" label="Greeting Line" kt="G" off={!listed || noTrack} why={noList} run={() => openDialog("greeting")} />
        <Big icon="merge-field" label="Insert Merge Field" kt="I" off={!listed || noTrack} why={noList} menu={mg.fields.map((q) => ({ label: q, run: () => void mm.insertField(q) }))} />
        <Stack>
          <Small words icon="formula" label="Rules" kt="U" off={!listed || noTrack} why={noList} menu={[{ label: "If … Then … Else…", run: () => openDialog("mergeRule", { kind: "IF" }) }, { label: "Skip Record If…", run: () => openDialog("mergeRule", { kind: "SKIPIF" }) }, { label: "Next Record If…", run: () => openDialog("mergeRule", { kind: "NEXTIF" }) }, { label: "Next Record", run: () => void mm.insertCode("NEXT") }, { label: "Merge Record #", run: () => void mm.insertCode("MERGEREC") }, { label: "Merge Sequence #", run: () => void mm.insertCode("MERGESEQ") }]} />
          <Small words icon="recipients" label="Match Fields" kt="T" off={!listed} why={noList} run={() => openDialog("mergeMatch")} />
          <Small words icon="refresh" label="Update Labels" kt="B" off={mg.kind !== "labels"} why="For a sheet of labels." run={() => void mm.copyLabels()} />
        </Stack>
      </>),
      G("mview", "find", "Preview Results", <>
        <Big icon="find" label="Preview Results" kt="P" tip="Shows a recipient's own words in place of the fields." on={mg.view !== null} off={!listed || noTrack} why={noList} run={() => void mm.preview(mg.view === null ? 0 : null)} />
        <Stack>
          <span className="rb-row">
            <Small icon="arrow-left" label="Previous Record" kt="V" off={!mg.view} run={() => void mm.preview(mg.view! - 1)} />
            <input key={`${mg.view}`} className="rec-no" aria-label="Record number" title="Record number" disabled={mg.view === null} defaultValue={mg.view === null ? "" : mg.view + 1} onKeyDown={(e) => e.key === "Enter" && Number(e.currentTarget.value) > 0 && void mm.preview(Math.round(Number(e.currentTarget.value)) - 1)} />
            <Small icon="arrow-right" label="Next Record" kt="X" off={mg.view === null || mg.view >= people - 1} run={() => void mm.preview(mg.view! + 1)} />
          </span>
          <span className="rb-note">{listed ? `${people.toLocaleString("en-US")} ${people === 1 ? "recipient" : "recipients"}` : "No list chosen"}</span>
          <Small words icon="check" label="Check for Errors" kt="K" off={!listed} why={noList} run={() => void mm.checkErrors()} />
        </Stack>
      </>),
      G("mfin", "mail-merge", "Finish", <Big icon="merge" label="Finish & Merge" kt="F" off={!listed || !people} why={listed ? "Every recipient is unticked." : noList} menu={[{ label: "Edit Individual Documents…", icon: "new", run: () => openDialog("mergeFinish") }, { label: "Print Documents…", icon: "print", run: () => openDialog("mergeFinish", { then: "print" }) }, { label: "Send E-mail Messages…", icon: "email", run: () => openDialog("mergeMail") }]} />),
    ],
  });

  // ---- Review ----
  const tracking = s.editingMode === "suggesting";
  const has = !!s.hasReviewContent;
  const none = "There are no changes or comments.";
  tabs.push({
    id: "review",
    label: "Review",
    kt: "R",
    groups: [
      G("proof", "spell", "Proofing", <>
        <Big icon="spell" label="Spelling" shortcut="F7" kt="S" run={() => void spelling()} />
        <Stack>
          <Small words icon="word-count" label="Word Count" kt="W" run={() => openDialog("count")} />
          <Small words icon="translate" label="Translate" kt="L" tip={`${aiName()} translates the selected text.`} off={cut} why={why} menu={c.LANGS.map((l) => ({ label: l, run: c.translateTo(l) }))} />
          <Small words icon="spell" label="Languages" kt="U" tip="Choose which languages are checked, and download dictionaries for others." run={() => openDialog("languages")} />
        </Stack>
      </>),
      G("com", "comment", "Comments", <>
        <Big icon="comment" label="New Comment" shortcut="Ctrl+Alt+M" kt="C" run={c.newComment} />
        <Stack>
          <Small words icon="comment-prev" label="Previous" kt="V" off={!has} why={none} run={() => stepComment(-1)} />
          <Small words icon="comment-next" label="Next" kt="N" off={!has} why={none} run={() => stepComment(1)} />
        </Stack>
      </>),
      G("track", "track", "Tracking", <>
        <Big icon="track" label="Track Changes" shortcut="Ctrl+Shift+E" kt="G" on={tracking} run={c.toggleTrack} />
        <Stack>
          <span className="rb-pick">
            <select aria-label="How changes are shown" title="How changes are shown" value={s.reviewDisplayMode ?? "all-markup"} onChange={(e) => x({ type: "setReviewDisplayMode", mode: e.target.value as any })}>
              <option value="all-markup">Final showing markup</option>
              <option value="simple-markup">Final with bars only</option>
              <option value="proposed">Final</option>
              <option value="original">Original</option>
            </select>
          </span>
          <Small words icon="review-pane" label="Reviewing Pane" kt="TP" on={app().pane === "review"} run={c.pane("review")} />
        </Stack>
      </>),
      G("chg", "approve", "Changes", <>
        <Big icon="approve" label="Accept" kt="A2" off={!has} why={none} run={() => resolve(true)} menu={[{ label: "Accept and move to next", run: () => resolve(true) }, { label: "Accept all changes", run: () => x({ type: "resolveAllReviewChanges", action: "accept" } as any) }]} />
        <Big icon="reject" label="Reject" kt="J" off={!has} why={none} run={() => resolve(false)} menu={[{ label: "Reject and move to next", run: () => resolve(false) }, { label: "Reject all changes", run: () => x({ type: "resolveAllReviewChanges", action: "reject" } as any) }]} />
        <Stack>
          <Small words icon="arrow-up" label="Previous" kt="F" off={!has} why={none} run={() => x({ type: "navigateReviewChange", direction: "previous" })} />
          <Small words icon="arrow-down" label="Next" kt="H" off={!has} why={none} run={() => x({ type: "navigateReviewChange", direction: "next" })} />
        </Stack>
      </>),
      G("cmp", "compare", "Compare", <Big icon="compare" label="Compare" kt="M" tip="See what differs between two versions of a document." run={() => openDialog("compare")} />),
      G("prot", "protect", "Protect", <Big icon="protect" label="Protect Document" kt="PR" tip="Make the document read-only, without a password." on={!!s.documentProtection?.enforced} run={() => x({ type: "toggleDocumentProtection" })} />),
    ],
  });

  // ---- View ----
  tabs.push({
    id: "view",
    label: "View",
    kt: "W",
    groups: [
      G("views", "print-layout", "Document Views", <>
        <Big icon="print-layout" label="Print Layout" kt="P" on={!app().reading} run={() => set({ reading: false })} />
        <Big icon="reading" label="Full Screen Reading" kt="F" on={app().reading} run={() => set({ reading: true })} />
      </>),
      G("show", "ruler", "Show/Hide", <div className="rb-checks">
        <RbCheck label="Ruler" on={st.ruler} set={(v) => setSetting({ ruler: v })} />
        <RbCheck label="Document Map" on={app().nav} set={(v) => set({ nav: v })} />
        <RbCheck label="Paragraph marks" on={!!s.showParagraphMarks} set={() => x({ type: "toggleParagraphMarks" })} />
      </div>),
      G("zoom", "zoom", "Zoom", <>
        <Big icon="zoom" label="Zoom" kt="Q" run={() => openDialog("zoom")} />
        <Big icon="zoom-100" label="100%" kt="J" run={() => c.zoom(1)} />
        <Stack>
          <Small words icon="one-page" label="One Page" kt="1" run={() => c.zoomTo("page")} />
          <Small words icon="page-width" label="Page Width" kt="I" run={() => c.zoomTo("width")} />
        </Stack>
      </>),
      G("win", "new-window", "Window", <Big icon="new-window" label="New Window" kt="N" run={() => void call("newWindow")} />),
      G("skin", "themes", "Colour Scheme", <Stack>
        {(["blue", "silver", "black"] as const).map((t) => <label key={t} className="rb-check"><input type="radio" name="skin" checked={st.theme === t} onChange={() => setSetting({ theme: t })} /> {t[0].toUpperCase() + t.slice(1)}</label>)}
      </Stack>),
    ],
  });

  // ---- AI ----
  const busy = active().length;
  tabs.push({
    id: "ai",
    label: "AI",
    kt: "A",
    groups: [
      G("inst", "braces", "Instructions", <>
        <Big icon="braces" label="New Instruction" shortcut="Ctrl+Shift+Space" kt="I" tip="Type { an instruction } anywhere in the text. It starts when you type the closing brace." run={c.typeBraces} />
        <Big icon="live" label="Live" kt="L" on={st.live} tip={st.live ? "On: an instruction starts as soon as you type }." : "Off: instructions wait until you choose Run All."} run={() => setSetting({ live: !st.live })} />
        <Stack>
          <Small words icon="run-all" label="Run All" kt="R" tip="Run every { instruction } already in the document." run={() => { const n = pendingCount(); if (!n) notify("info", "There are no { instructions } in the document."); else runAll(); }} />
          <Small words icon="stop" label="Stop" kt="S" off={!busy} why="Nothing is running." run={stopAll} />
          <Small words icon="review-pane" label="AI Pane" kt="P" on={app().pane === "ai"} run={c.pane("ai")} />
        </Stack>
      </>),
      G("sel", "improve", "Selected Text", <>
        {c.AI_ACTIONS.slice(0, 1).map((a) => <Big key={a.id} icon={a.icon} label={a.label} tip={a.tip} kt="M" off={cut} why="Select the text to change first." run={() => runOnSelection(a.ask, a.label)} />)}
        <Stack>
          {c.AI_ACTIONS.slice(1, 4).map((a, i) => <Small words key={a.id} icon={a.icon} label={a.label} tip={a.tip} kt={["F", "H", "X"][i]} off={cut} why="Select the text to change first." run={() => runOnSelection(a.ask, a.label)} />)}
        </Stack>
        <Stack>
          <Small words icon="summary" label="Summarise" kt="U" off={cut} why="Select the text to change first." run={() => runOnSelection(c.AI_ACTIONS[4].ask, "Summarise")} />
          <Small words icon="tone" label="Tone" kt="T" off={cut} why="Select the text to change first." menu={c.TONES.map((t) => ({ label: t, run: c.toneOf(t) }))} />
          <Small words icon="translate" label="Translate" kt="N" off={cut} why="Select the text to change first." menu={c.LANGS.map((l) => ({ label: l, run: c.translateTo(l) }))} />
        </Stack>
        <Big icon="spark" label="Ask About Selection" kt="K" off={cut} why="Select the text to change first." run={() => openDialog("askAi")} />
      </>),
      G("conn", "accounts", "Your AI", <Stack>
        {(["claude", "codex"] as const).map((k) => <label key={k} className="rb-check"><input type="radio" name="ai" checked={st.provider === k} onChange={() => setSetting({ provider: k })} /> {aiName(k)}</label>)}
        <Small words icon="options" label="Connection" kt="O" run={() => openDialog("options", { tab: "ai" })} />
      </Stack>),
      G("how", "globe", "How It Works", <div className="rb-checks">
        <RbCheck label="Search the web" on={st.web} set={(v) => setSetting({ web: v })} />
        <RbCheck label="Mark AI text as tracked changes" on={st.trackAi} set={(v) => setSetting({ trackAi: v })} />
        <RbCheck label="Read files beside the document" off={st.provider === "codex" ? "Works with Claude only" : ""} on={st.readFolder && st.provider !== "codex"} set={(v) => setSetting({ readFolder: v })} />
      </div>),
    ],
  });

  // ---- contextual ----
  if (s.table) {
    tabs.push({
      id: "tdesign",
      label: "Design",
      kt: "JT",
      band: "Table Tools",
      groups: [
        G("topt", "table", "Table Style Options", <TableOptions />),
        G("tst", "styles", "Table Styles", <TableStyles />),
        G("tb", "borders", "Borders", <>
          <Big icon="shading" label="Shading" kt="H" pop={() => <Palette none="No colour" onPick={(h) => x({ type: "setCellFill", color: h ? { kind: "hex", value: h.slice(1) } : null } as any)} />} />
          <Big icon="borders" label="Borders" kt="B" menu={() => tableBorderMenu()} />
        </>),
      ],
    });
    tabs.push({
      id: "tlayout",
      label: "Layout",
      kt: "JL",
      band: "Table Tools",
      groups: [
        G("tsel", "select", "Table", <Stack>
          <Small words icon="select" label="Select" kt="K" menu={(["cell", "column", "row", "table"] as const).map((r) => ({ label: `Select ${r}`, run: () => x({ type: "selectTableRegion", region: r }) }))} />
          <Small words icon="options" label="Properties" kt="O" run={() => openDialog("tableProps")} />
        </Stack>),
        G("rc", "row-below", "Rows & Columns", <>
          <Big icon="table-delete" label="Delete" kt="D" menu={[{ label: "Delete cells…", run: () => openDialog("deleteCells") }, { label: "Delete columns", run: () => x({ type: "deleteColumn" }) }, { label: "Delete rows", run: () => x({ type: "deleteRow" }) }, { label: "Delete table", run: () => x({ type: "deleteTable" }) }]} />
          <Big icon="row-above" label="Insert Above" kt="A" run={() => x({ type: "insertRow", where: "above" })} />
          <Stack>
            <Small words icon="row-below" label="Insert Below" kt="E" run={() => x({ type: "insertRow", where: "below" })} />
            <Small words icon="col-left" label="Insert Left" kt="L" run={() => x({ type: "insertColumn", where: "left" })} />
            <Small words icon="col-right" label="Insert Right" kt="R" run={() => x({ type: "insertColumn", where: "right" })} />
          </Stack>
        </>),
        G("mrg", "merge", "Merge", <Stack>
          <Small words icon="merge" label="Merge Cells" kt="M" off={!s.table || s.table.selectedRows * s.table.selectedColumns < 2} why="Select two or more cells first." run={() => x({ type: "mergeCells" })} />
          <Small words icon="split" label="Split Cells" kt="P" run={() => openDialog("splitCell")} />
        </Stack>),
        G("csz", "row-height", "Cell Size", <>
          <Big icon="autofit" label="AutoFit" kt="F" menu={[{ label: "AutoFit contents", run: () => c.deep(f.autofit("contents")) }, { label: "AutoFit window", run: () => c.deep(f.autofit("window")) }, { label: "Fixed column width", run: () => c.deep(f.autofit("fixed")) }]} />
          <Stack>
            <Small words icon="row-height" label="Height and Width" kt="H" run={() => openDialog("cellSize")} />
            <Small words icon="arrow-down" label="Distribute Rows" kt="S" run={() => c.deep(f.distribute("rows"))} />
            <Small words icon="arrow-right" label="Distribute Columns" kt="U" run={() => c.deep(f.distribute("columns"))} />
          </Stack>
        </>),
        G("cal", "align-center", "Alignment", <>
          <div className="align9">
            {(["top", "center", "bottom"] as const).flatMap((v) => (["left", "center", "right"] as const).map((h) => (
              <Small key={v + h} icon={`align-${h}`} label={`Align ${v === "center" ? "centre" : v} ${h === "center" ? "centre" : h}`} run={() => (x({ type: "setTableCellVerticalAlignment", alignment: v }), x({ type: "setAlignment", align: h }))} />
            )))}
          </div>
          <Big icon="text-direction" label="Text Direction" kt="G" run={() => c.deep(f.cellTextDirection())} />
        </>),
        G("tdat", "formula", "Data", <Stack>
          <Small words icon="sort" label="Sort" kt="SO" run={() => openDialog("sort")} />
          <Small words icon="header" label="Repeat Header Rows" kt="J" run={() => x({ type: "toggleHeaderRow" })} />
          <Row>
            <Small words icon="replace" label="To Text" kt="V" run={() => openDialog("toText")} />
            <Small words icon="formula" label="Formula" kt="Q" run={() => openDialog("formula")} />
          </Row>
        </Stack>),
      ],
    });
  }
  const im = s.image;
  const own = im && app().picked?.id === im.id ? app().picked! : null;
  if (own) {
    tabs.push({
      id: "design-chart",
      label: "Design",
      kt: "JC",
      band: "Chart Tools",
      groups: [
        G("cty", "chart", "Type", <Big icon="chart" label="Change Chart Type" kt="C" pop={() => <ChartGallery change />} />),
        G("cda", "table", "Data", <Big icon="table" label="Edit Data" kt="E" tip="Change the figures, the title and the words around the chart." run={() => openDialog("design", { edit: own.spec })} />),
        G("cco", "theme-colors", "Colours", <Big icon="theme-colors" label="Colours" kt="F" tip="Document colours follow the document's theme at the moment you choose them." menu={([["auto", "Document colours"], ...Object.entries(PALETTES).map(([k, q]) => [k, q.name])] as [string, string][]).map(([k, l]) => ({ label: l, checked: own.spec.colors === k, run: () => recolour(own.spec, k) }))} />),
        G("cwr", "wrap", "Arrange", <Big icon="wrap" label="Text Wrapping" kt="W" menu={([["inline", "In line with text"], ["square", "Square"], ["topAndBottom", "Top and bottom"]] as const).map(([t, l]) => ({ label: l, checked: im!.wrap === t, run: () => x({ type: "setImageWrapType", target: t }) }))} />),
      ],
    });
  }
  if (im && !s.chart) {
    const shape = im.kind !== ("picture" as any) && !im.intrinsic;
    tabs.push({
      id: "picture",
      label: "Format",
      kt: "JP",
      band: shape ? "Drawing Tools" : "Picture Tools",
      groups: [
        shape
          ? G("shp", "shapes", "Shape Styles", <>
              <Big icon="shading" label="Fill" kt="F" pop={() => <Palette none="No fill" onPick={(h) => x({ type: "setShapeFill", ...(h ? { visible: true, color: h } : { visible: false }) })} />} />
              <Big icon="borders" label="Outline" kt="O" pop={() => <Palette none="No outline" onPick={(h) => x({ type: "setShapeOutline", ...(h ? { visible: true, color: h } : { visible: false }) } as any)} />} />
              <Stack>
                <Small words icon="line-numbers" label="Line Weight" kt="W" menu={[0.5, 1, 1.5, 2.25, 3, 4.5, 6].map((n) => ({ label: `${n} pt`, checked: Math.abs((im.shapeFormat?.outline?.widthPt ?? 0) - n) < 0.1, run: () => x({ type: "setShapeOutline", visible: true, widthPt: n }) }))} />
                <Small words icon="page-borders" label="Dashes" kt="D" menu={([["solid", "Solid"], ["sysDot", "Dots"], ["sysDash", "Short dashes"], ["dash", "Dashes"], ["lgDash", "Long dashes"], ["dashDot", "Dash and dot"]] as const).map(([k, l]) => ({ label: l, run: () => x({ type: "setShapeOutline", visible: true, dash: k }) }))} />
                <Small words icon="shading" label="See-through" kt="T" menu={[0, 25, 50, 75].map((n) => ({ label: n ? `${n}%` : "Not at all", run: () => x({ type: "setShapeFill", visible: true, transparency: n / 100 }) }))} />
              </Stack>
            </>)
          : G("adj", "picture", "Adjust", <>
              <Big icon="picture" label="Change Picture" kt="G" run={() => void c.swapPicture()} />
              <Stack>
                <Small words icon="refresh" label="Reset Size" kt="Q" run={() => x({ type: "setImageProperties", resetToNaturalSize: true })} />
                <Small words icon="alt-text" label="Alt Text and Size" kt="AT" run={() => openDialog("image")} />
                <Small words icon="borders" label="Picture Border" kt="B" pop={() => <Palette none="No border" onPick={(h) => x({ type: "setImageProperties", borderWidthEmu: h ? 12700 : 0, ...(h ? { borderColor: { kind: "hex", value: h.slice(1) } } : {}) } as any)} />} />
              </Stack>
            </>),
        G("arr", "wrap", "Arrange", <>
          <Big icon="wrap" label="Text Wrapping" kt="TW" menu={([["inline", "In line with text"], ["square", "Square"], ["tight", "Tight"], ["through", "Through"], ["topAndBottom", "Top and bottom"], ["behind", "Behind text"], ["inFront", "In front of text"]] as const).map(([t, l]) => ({ label: l, checked: im.wrap === t, run: () => x({ type: "setImageWrapType", target: t }) }))} />
          <Big icon="rotate" label="Rotate" kt="AY" menu={([["rotateCW", "Rotate right 90°"], ["rotateCCW", "Rotate left 90°"], ["flipV", "Flip vertical"], ["flipH", "Flip horizontal"]] as const).map(([a, l]) => ({ label: l, run: () => x({ type: "transformImage", action: a }) }))} />
          <Stack>
            <Small words icon="align-left" label="Align left" kt="1" run={c.align("left")} />
            <Small words icon="align-center" label="Centre" kt="2" run={c.align("center")} />
            <Small words icon="align-right" label="Align right" kt="3" run={c.align("right")} />
          </Stack>
        </>),
        G("isz", "crop", "Size", <SizeBoxes w={im.widthEmu} h={im.heightEmu} />, () => openDialog("image"), "Size and properties"),
      ],
    });
  }
  if (s.chart) {
    tabs.push({
      id: "chart",
      label: "Design",
      kt: "JC",
      band: "Chart Tools",
      groups: [
        G("cty", "chart", "Type", <Big icon="chart" label="Change Chart Type" kt="C" pop={() => <ChartGallery change />} />),
        G("cda", "table", "Data", <Big icon="table" label="Edit Data" kt="E" run={() => openDialog("chart", { edit: s.chart!.drawingNodeId })} />),
        G("clo", "options", "Layout and Colours", <Big icon="options" label="Format Pane" kt="F" on={app().pane === "chart"} run={c.pane("chart")} />),
        G("cwr", "wrap", "Arrange", <Big icon="wrap" label="Text Wrapping" kt="W" menu={([["inline", "In line with text"], ["square", "Square"], ["topAndBottom", "Top and bottom"]] as const).map(([t, l]) => ({ label: l, run: () => x({ type: "setImageWrapType", target: t }) }))} />),
      ],
    });
  }
  const hf = ed().getHeaderFooterState();
  if (hf?.editing) {
    tabs.push({
      id: "hf",
      label: "Design",
      kt: "JH",
      band: "Header & Footer Tools",
      groups: [
        G("hins", "page-number", "Insert", <>
          <Big icon="page-number" label="Page Number" kt="N" menu={[{ label: "Page number", run: () => x({ type: "insertPageField", field: "PAGE" }) }, { label: "Page 1 of 3", run: () => x({ type: "insertPageField", field: "PAGE_X_OF_Y" }) }, { label: "Number of pages", run: () => x({ type: "insertPageField", field: "NUMPAGES" }) }, { type: "separator" }, { label: "Format page numbers…", run: () => openDialog("pageNumbers") }]} />
          <Stack>
            <Small words icon="date-time" label="Date & Time" kt="D" run={() => openDialog("date")} />
            <Small words icon="picture" label="Picture" kt="P" run={() => void c.picture()} />
          </Stack>
        </>),
        G("hnav", "header", "Navigation", <>
          <Big icon="header" label="Go to Header" kt="E" on={hf.editing === "header"} run={() => x({ type: "editHeaderFooter", position: "header" })} />
          <Big icon="footer" label="Go to Footer" kt="G" on={hf.editing === "footer"} run={() => x({ type: "editHeaderFooter", position: "footer" })} />
        </>),
        G("hopt", "options", "Options", <div className="rb-checks">
          <RbCheck label="Different first page" on={!!hf.titlePage} set={(v) => x({ type: "setHeaderFooterOptions", sectionIndex: hf.sectionIndex, titlePage: v })} />
          <RbCheck label="Different odd and even pages" on={!!hf.evenAndOddHeaders} set={(v) => x({ type: "setHeaderFooterOptions", evenAndOddHeaders: v })} />
          {hf.sectionIndex > 0 && <RbCheck label="Same as previous section" on={!!hf.inherited} set={(v) => x({ type: v ? "linkHeaderFooterToPrevious" : "unlinkHeaderFooterFromPrevious", position: hf.editing!, sectionIndex: hf.sectionIndex })} />}
        </div>),
        G("hcl", "close", "Close", <Big icon="close" label="Close Header and Footer" kt="C" run={() => x({ type: "exitHeaderFooter" })} />),
      ],
    });
  }
  return tabs;
}

// ---- parts ------------------------------------------------------------------------------------------
const RbCheck = ({ label, on, set: put, off }: { off?: string; label: string; on: boolean; set: (v: boolean) => void }) => (
  <label title={off || undefined} className="rb-check">
    <input type="checkbox" disabled={!!off} checked={on} onChange={(e) => put(e.target.checked)} /> {label}
  </label>
);
function TableMenu() {
  const item = (label: string, icon: string, run: () => void) => (
    <button type="button" className="menu-item flat" onClick={() => (closePopups(), run())}>
      <span className="menu-ico"><IconOf name={icon} /></span>
      <span className="menu-text">{label}</span>
    </button>
  );
  return (
    <div className="menu">
      <TableGrid onPick={(rows, cols) => insertTable(rows, cols)} />
      <div className="menu-sep" />
      {item("Insert table…", "table", () => openDialog("table"))}
      {item("Convert text to table…", "replace", () => openDialog("toTable"))}
    </div>
  );
}
export function insertTable(rows: number, cols: number) {
  x({ type: "insertTable", rows, cols } as any);
}
function insertToc() {
  if (!ed().getOutline().length) return void notify("info", "There are no headings yet. Give the document's headings a Heading style first; the table is built from them.");
  x({ type: "insertToc" });
}
export function updateAll() {
  const a = x({ type: "updateFields", scope: "document" }, { quiet: true });
  const b = x({ type: "refreshToc", mode: "entire" }, { quiet: true });
  if (!a && !b) notify("info", "There is nothing in this document to update.");
}
export async function spelling() {
  if (!app().settings.spelling) return void notify("info", "Spelling is off. Turn it on in Options, under Proofing.", { actions: [{ label: "Open Options", run: () => openDialog("options", { tab: "proof" }) }] });
  if (!(await nextMiss()) && !missCount()) return void notify("info", "The spelling check is complete. No mistakes were found.");
  openDialog("spelling");
}
/** Move through the comments, in document order. */
function stepComment(d: 1 | -1) {
  const all = ed().getReviewItems().filter((i) => i.kind === "comment" && !i.parentId);
  if (!all.length) return void notify("info", "There are no comments in this document.");
  const i = all.findIndex((q) => q.isActive);
  const n = all[(i + d + all.length) % all.length] ?? all[0];
  ed().setActiveReviewItem(n.key, { reveal: "center" as any });
  if (app().pane !== "review") set({ pane: "review" });
}
function resolve(accept: boolean) {
  const all = ed().getReviewItems().filter((i) => i.kind === "revision");
  if (!all.length) return void notify("info", "There are no changes left to review.");
  const now = all.find((i) => i.isActive);
  if (!now) return void x({ type: "navigateReviewChange", direction: "next" });
  const r = accept ? ed().acceptReviewItem(now.key) : ed().rejectReviewItem(now.key);
  if (!r.ok) notify("warn", "This change can't be decided on its own.");
  x({ type: "navigateReviewChange", direction: "next" }, { quiet: true });
}
const tableBorderMenu = (): MenuItem[] => {
  const spec = { style: "single", size: 4, color: { kind: "hex", value: "000000" } } as any;
  const put = (scope: any) => () => x({ type: "setTableBorders", scope, spec } as any);
  return [
    { label: "All borders", icon: "borders", run: put("all") },
    { label: "Outside borders", run: put("outside") },
    { label: "Inside borders", run: put("inside") },
    { label: "No border", run: () => x({ type: "setTableBorders", scope: "none", target: "all" } as any) },
    { type: "separator" },
    ...(["top", "bottom", "left", "right"] as const).map((e): MenuItem => ({ label: `${e[0].toUpperCase()}${e.slice(1)} border`, run: put(e) })),
  ];
};
function TableOptions() {
  const opts = [["firstRow", "Header row"], ["lastRow", "Total row"], ["noHBand", "Banded rows"], ["firstColumn", "First column"], ["lastColumn", "Last column"]] as const;
  return (
    <div className="rb-opts">
      {opts.map(([k, l]) => (
        <button key={k} type="button" className="rb small words" title={`Turn the table style's ${l.toLowerCase()} look on or off`} onMouseDown={(e) => e.preventDefault()} onClick={() => c.deep(f.tableOption(k))}>
          {l}
        </button>
      ))}
    </div>
  );
}
/** A number box that takes what is typed when Enter is pressed or it is left. */
export function Num({ value, unit, step, min = 0, label, onSet }: { value: number; unit: string; step: number; min?: number; label: string; onSet: (v: number) => void }) {
  const show = `${+value.toFixed(2)} ${unit}`;
  const put = (v: number) => Number.isFinite(v) && onSet(Math.max(min, +v.toFixed(3)));
  return (
    <span className="num">
      <input key={show} defaultValue={show} aria-label={label} title={label} onFocus={(e) => e.target.select()} onBlur={(e) => parseFloat(e.target.value) !== parseFloat(show) && put(parseFloat(e.target.value.replace(",", ".")))} onKeyDown={(e) => { if (e.key === "Enter") (e.preventDefault(), put(parseFloat(e.currentTarget.value.replace(",", ".")))); if (e.key === "ArrowUp" || e.key === "ArrowDown") (e.preventDefault(), put(value + (e.key === "ArrowUp" ? step : -step))); }} />
      <span className="spin">
        <button type="button" tabIndex={-1} aria-label={`${label}, more`} onMouseDown={(e) => e.preventDefault()} onClick={() => put(value + step)}>▴</button>
        <button type="button" tabIndex={-1} aria-label={`${label}, less`} onMouseDown={(e) => e.preventDefault()} onClick={() => put(value - step)}>▾</button>
      </span>
    </span>
  );
}
const unitOf = () => (app().settings.unit === "cm" ? { u: "cm", k: 567 } : { u: "in", k: 1440 });
function ParaBoxes({ s }: { s: Snap }) {
  const { u, k } = unitOf();
  const i = s.formatting?.indent;
  return (
    <div className="para-boxes">
      <span className="h">Indent</span>
      <span className="h">Spacing</span>
      <span><b>Left</b><Num label="Indent left" unit={u} step={u === "cm" ? 0.5 : 0.1} value={(i?.left ?? 0) / k} min={-20} onSet={(v) => x({ type: "setIndent", left: Math.round(v * k) })} /></span>
      <span><b>Before</b><Num label="Space before" unit="pt" step={6} value={s.formatting?.spaceBeforePt ?? 0} onSet={(v) => x({ type: "setParagraphSpacing", beforePt: v })} /></span>
      <span><b>Right</b><Num label="Indent right" unit={u} step={u === "cm" ? 0.5 : 0.1} value={(i?.right ?? 0) / k} min={-20} onSet={(v) => x({ type: "setIndent", right: Math.round(v * k) })} /></span>
      <span><b>After</b><Num label="Space after" unit="pt" step={6} value={s.formatting?.spaceAfterPt ?? 0} onSet={(v) => x({ type: "setParagraphSpacing", afterPt: v })} /></span>
    </div>
  );
}
function SizeBoxes({ w, h }: { w: number; h: number }) {
  const { u } = unitOf();
  const k = u === "cm" ? 360000 : 914400;
  // the proportions are kept, as Word does
  const put = (nw: number, nh: number) => x({ type: "setImageProperties", widthEmu: Math.round(nw), heightEmu: Math.round(nh) });
  return (
    <div className="size-boxes">
      <span><b>Height</b><Num label="Height" unit={u} step={0.5} min={0.1} value={h / k} onSet={(v) => put((w * v * k) / h, v * k)} /></span>
      <span><b>Width</b><Num label="Width" unit={u} step={0.5} min={0.1} value={w / k} onSet={(v) => put(v * k, (h * v * k) / w)} /></span>
    </div>
  );
}
