// The shapes of the Insert tab. Most are Word's own by name, so Word can reshape them; some curves are
// paths of ours. The menu draws them from the outlines the page uses.
import { evaluateGeometry, presetGeometryDefinition } from "@docx-editor.dev/core/store";
import { NS } from "./surgery";

export type Ends = "none" | "end" | "both";
export interface Shape {
  id: string;
  label: string;
  group: string;
  /** cm */
  w: number;
  h: number;
  /** A stroke without a fill. */
  line?: boolean;
  ends?: Ends;
  dash?: string;
  /** Word's name for it, when it is not `id`. */
  prst?: string;
  /** Our own outline, in a box 1000 wide and 1000 high: M, L, C and Z, all absolute. */
  path?: string;
  flipV?: boolean;
}
const S = (group: string, w: number, h: number, list: string): Shape[] => list.split("; ").map((q) => {
  const [id, label, ww, hh] = q.split("=");
  return { id, label, group, w: Number(ww ?? w), h: Number(hh ?? h) };
});
const wave = (n: number, x0 = 0, x1 = 1000) => {
  const s = (x1 - x0) / n / 2;
  let d = `M${x0} 500`;
  for (let i = 0; i < n * 2; i++) d += `C${x0 + s * (i + 0.3642)} ${i % 2 ? 1000 : 0} ${x0 + s * (i + 0.6358)} ${i % 2 ? 1000 : 0} ${x0 + s * (i + 1)} 500`;
  return d;
};
const spiral = (turns: number) => {
  // each step of 30 degrees is one smooth piece
  const at = (t: number) => { const a = (t * Math.PI) / 6; const r = 40 + (460 * t) / (turns * 12); return [500 + r * Math.cos(a), 500 + r * Math.sin(a)]; };
  return smooth(Array.from({ length: turns * 12 + 1 }, (_, t) => at(t) as [number, number]));
};
export type Pt = [number, number];
/** A smooth line through points (Catmull-Rom, written as Bezier curves). */
export function smooth(p: Pt[], closed = false): string {
  if (p.length < 2) return "";
  const n = p.length;
  const q = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const r = (v: number) => +v.toFixed(1);
  let d = `M${r(p[0][0])} ${r(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
    d += `C${r(b[0] + (c[0] - a[0]) / 6)} ${r(b[1] + (c[1] - a[1]) / 6)} ${r(c[0] - (e[0] - b[0]) / 6)} ${r(c[1] - (e[1] - b[1]) / 6)} ${r(c[0])} ${r(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}
const L = (group: string, id: string, label: string, w: number, h: number, o: Partial<Shape> = {}): Shape => ({ id, label, group, w, h, line: true, ...o });
export const SHAPE_GROUPS = ["Lines", "Curves", "Basic shapes", "Block arrows", "Flowchart", "Stars and banners", "Callouts", "Equation shapes"];
const BEND = "M0 1000C180 250 480 0 1000 0";
const SBEND = "M0 1000C500 1000 500 0 1000 0";
export const SHAPES: Shape[] = [
  L("Lines", "line", "Line", 6, 0),
  L("Lines", "straightConnector1", "Arrow line", 6, 0, { ends: "end" }),
  L("Lines", "lineBoth", "Double arrow line", 6, 0, { prst: "straightConnector1", ends: "both" }),
  L("Lines", "lineDash", "Dashed line", 6, 0, { prst: "line", dash: "dash" }),
  L("Lines", "lineDots", "Dotted line", 6, 0, { prst: "line", dash: "sysDot" }),
  L("Lines", "bentConnector3", "Elbow", 5, 3),
  L("Lines", "elbowEnd", "Elbow arrow", 5, 3, { prst: "bentConnector3", ends: "end" }),
  L("Lines", "elbowBoth", "Elbow double arrow", 5, 3, { prst: "bentConnector3", ends: "both" }),
  L("Curves", "bend", "Curve", 5, 3, { path: BEND }),
  L("Curves", "bendEnd", "Curved arrow line", 5, 3, { path: BEND, ends: "end" }),
  L("Curves", "bendBoth", "Curved double arrow line", 5, 3, { path: BEND, ends: "both" }),
  L("Curves", "sBend", "S-curve", 5, 3, { path: SBEND }),
  L("Curves", "sBendEnd", "S-curve arrow", 5, 3, { path: SBEND, ends: "end" }),
  L("Curves", "curvedConnector3", "Curved connector", 5, 3),
  L("Curves", "curvedEnd", "Curved arrow connector", 5, 3, { prst: "curvedConnector3", ends: "end" }),
  L("Curves", "curvedBoth", "Curved double arrow connector", 5, 3, { prst: "curvedConnector3", ends: "both" }),
  L("Curves", "hill", "Arch", 5, 2.5, { path: "M0 1000C150 -330 850 -330 1000 1000" }),
  L("Curves", "hillEnd", "Arch arrow", 5, 2.5, { path: "M0 1000C150 -330 850 -330 1000 1000", ends: "end" }),
  L("Curves", "bell", "Bell curve", 6, 3, { path: "M0 1000C300 1000 340 0 500 0C660 0 700 1000 1000 1000" }),
  L("Curves", "growth", "Growth curve", 5, 3.5, { path: "M0 1000C600 980 880 700 1000 0", ends: "end" }),
  L("Curves", "waveLine", "Wavy line", 7, 0.8, { path: wave(3) }),
  L("Curves", "waveEnd", "Wavy arrow", 7, 0.8, { path: `${wave(3, 0, 880)}C905 260 930 420 1000 500`, ends: "end" }),
  L("Curves", "loop", "Loop", 6, 3, { path: "M0 1000C420 1000 700 760 700 380C700 130 610 0 500 0C390 0 300 130 300 380C300 760 580 1000 1000 1000" }),
  L("Curves", "loopEnd", "Loop arrow", 6, 3, { path: "M0 1000C420 1000 700 760 700 380C700 130 610 0 500 0C390 0 300 130 300 380C300 760 580 1000 1000 1000", ends: "end" }),
  L("Curves", "spiral", "Spiral", 3.6, 3.6, { path: spiral(3) }),
  ...S("Basic shapes", 4, 4, "rect=Rectangle=5=3; roundRect=Rounded rectangle=5=3; snip1Rect=Snipped corner=5=3; round2SameRect=Rounded top=5=3; round2DiagRect=Rounded opposite corners=5=3; ellipse=Oval=5=3; triangle=Triangle=4=3.5; rtTriangle=Right triangle=4=3.5; parallelogram=Parallelogram=5=3; trapezoid=Trapezium=5=3; diamond=Diamond; pentagon=Pentagon; hexagon=Hexagon=4.6=4; heptagon=Heptagon; octagon=Octagon; decagon=Decagon; dodecagon=Dodecagon; pie=Pie; chord=Chord; teardrop=Teardrop; frame=Frame; halfFrame=Half frame; corner=L-shape; diagStripe=Diagonal stripe; plus=Cross; plaque=Plaque=5=3; can=Cylinder=3=4; cube=Cube; bevel=Bevel=5=3; donut=Ring; noSmoking=No symbol; blockArc=Block arc=4.6=4.6; foldedCorner=Folded corner=3.4=4.4; smileyFace=Smiley face; heart=Heart; lightningBolt=Lightning bolt; sun=Sun; moon=Moon=2.2=4; cloud=Cloud=5=3.4; gear6=Gear; gear9=Gear with nine teeth; funnel=Funnel"),
  L("Basic shapes", "arc", "Arc", 4, 4),
  L("Basic shapes", "bracketPair", "Double bracket", 5, 3),
  L("Basic shapes", "bracePair", "Double brace", 5, 3),
  L("Basic shapes", "leftBracket", "Left bracket", 0.6, 4),
  L("Basic shapes", "rightBracket", "Right bracket", 0.6, 4),
  L("Basic shapes", "leftBrace", "Left brace", 0.9, 4),
  L("Basic shapes", "rightBrace", "Right brace", 0.9, 4),
  ...S("Block arrows", 5, 3, "rightArrow=Right arrow; leftArrow=Left arrow; upArrow=Up arrow=3=5; downArrow=Down arrow=3=5; leftRightArrow=Left and right arrow=5.4=2.6; upDownArrow=Up and down arrow=2.6=5.4; quadArrow=Four-way arrow=4.6=4.6; leftRightUpArrow=Three-way arrow=4.6=3.4; bentArrow=Bent arrow=4=4; uturnArrow=U-turn arrow=4=4; leftUpArrow=Left and up arrow=4=4; bentUpArrow=Bent-up arrow=4.4=3.4; curvedRightArrow=Curved right arrow=2.6=4.4; curvedLeftArrow=Curved left arrow=2.6=4.4; curvedUpArrow=Curved up arrow=4.4=2.6; curvedDownArrow=Curved down arrow=4.4=2.6; circularArrow=Circular arrow=4.4=4.4; swooshArrow=Swoosh arrow; stripedRightArrow=Striped arrow; notchedRightArrow=Notched arrow; homePlate=Pentagon arrow; chevron=Chevron; rightArrowCallout=Right arrow with box; downArrowCallout=Down arrow with box=4=4; leftRightArrowCallout=Two-way arrow with box=6=3"),
  ...S("Flowchart", 4.4, 2.6, "flowChartProcess=Process; flowChartAlternateProcess=Alternate process; flowChartDecision=Decision=4.6=3.2; flowChartInputOutput=Data; flowChartPredefinedProcess=Predefined process; flowChartInternalStorage=Internal storage=4=3.4; flowChartDocument=Document=4.4=3; flowChartMultidocument=Several documents=4.4=3; flowChartTerminator=Start or end=4.4=1.6; flowChartPreparation=Preparation; flowChartManualInput=Manual input; flowChartManualOperation=Manual operation; flowChartConnector=Connector=2.4=2.4; flowChartOffpageConnector=Off-page connector=2.6=2.8; flowChartPunchedCard=Card; flowChartPunchedTape=Punched tape; flowChartSummingJunction=Summing junction=2.4=2.4; flowChartOr=Or=2.4=2.4; flowChartCollate=Collate=2.4=3.2; flowChartSort=Sort=2.4=3.2; flowChartExtract=Extract=3.4=3; flowChartMerge=Merge=3.4=3; flowChartOnlineStorage=Stored data; flowChartDelay=Delay=3.2=2.6; flowChartMagneticDisk=Database=3.2=3.4; flowChartMagneticDrum=Direct access storage; flowChartDisplay=Display"),
  ...S("Stars and banners", 4, 4, "irregularSeal1=Burst; irregularSeal2=Large burst=4.8=4; star4=4-point star; star5=5-point star; star6=6-point star; star7=7-point star; star8=8-point star; star10=10-point star; star12=12-point star; star16=16-point star; star24=24-point star; star32=32-point star; ribbon2=Up ribbon=6=2.4; ribbon=Down ribbon=6=2.4; ellipseRibbon2=Curved up ribbon=6=2.6; ellipseRibbon=Curved down ribbon=6=2.6; verticalScroll=Vertical scroll=3.6=4.4; horizontalScroll=Horizontal scroll=5.4=3; wave=Wave=5.4=2.6; doubleWave=Double wave=5.4=2.6; leftRightRibbon=Two-way ribbon=6=2.6"),
  ...S("Callouts", 5, 3, "wedgeRectCallout=Callout; wedgeRoundRectCallout=Rounded callout; wedgeEllipseCallout=Oval callout; cloudCallout=Thought bubble; borderCallout1=Line callout; accentCallout1=Line callout with a bar; borderCallout2=Bent line callout; accentBorderCallout2=Bent line callout with a bar"),
  ...S("Equation shapes", 3, 3, "mathPlus=Plus; mathMinus=Minus; mathMultiply=Multiply; mathDivide=Divide; mathEqual=Equals; mathNotEqual=Not equal"),
];

/** Our own path, as numbers. */
const pieces = (path: string) => [...path.matchAll(/([MLCZ])([^MLCZ]*)/g)].map((m) => ({ op: m[1], n: m[2].trim() ? m[2].trim().split(/\s+/).map(Number) : [] }));
/** `bare`: filled without an outline. */
export interface Stroke { d: string; fill: boolean; shade: string; bare?: boolean }
/** A shape's outline as SVG paths in a box of w by h. */
export function outline(s: Shape, w: number, h: number): Stroke[] {
  const r = (v: number) => +v.toFixed(2);
  if (s.path) return [{ d: pieces(s.path).map((p) => p.op + p.n.map((v, i) => r((v / 1000) * (i % 2 ? h : w))).join(" ")).join(""), fill: !s.line, shade: "norm" }];
  const def = presetGeometryDefinition(s.prst ?? s.id);
  const k = 10000;
  if (/^(line|straightConnector1)$/.test(s.prst ?? s.id)) return [{ d: `M0 ${r(h / 2)}L${w} ${r(h / 2)}`, fill: false, shade: "norm" }];
  const g = def && evaluateGeometry(def, w * k, h * k);
  return (g?.paths ?? []).filter((p) => p.stroke || (!s.line && p.fill !== "none")).map((p) => ({ d: p.subpaths.map((q) => `${q.points.map((t, i) => `${i ? "L" : "M"}${r(t.x / k)} ${r(t.y / k)}`).join("")}${q.closed ? "Z" : ""}`).join(""), fill: !s.line && p.fill !== "none", shade: p.fill, bare: !p.stroke }));
}

const EMU = 360000;
export interface Place { x: number; y: number }
let nextId = Math.floor(Math.random() * 1e6) + 1000;
/** Cuts each curve in three: the page draws a curve in few steps, and a long one would show its corners. */
function finer(path: string): string {
  let at: Pt = [0, 0];
  const mid = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const f = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  return pieces(path).map(({ op, n }) => {
    if (op !== "C") {
      if (n.length) at = [n[0], n[1]];
      return op + n.join(" ");
    }
    let [a, b, c, e]: Pt[] = [at, [n[0], n[1]], [n[2], n[3]], [n[4], n[5]]];
    at = e;
    let out = "";
    for (const t of [1 / 3, 1 / 2]) {
      const [ab, bc, ce] = [mid(a, b, t), mid(b, c, t), mid(c, e, t)];
      const [abc, bce] = [mid(ab, bc, t), mid(bc, ce, t)];
      const p = mid(abc, bce, t);
      out += `C${f(ab)} ${f(abc)} ${f(p)}`;
      [a, b, c] = [p, bce, ce];
    }
    return `${out}C${f(b)} ${f(c)} ${f(e)}`;
  }).join("");
}
/** The shape as Word writes it: over the text, in the theme's first colour. `at`: cm from the page's corner. */
export function shapeXml(s: Omit<Shape, "group">, at?: Place): string {
  const [cx, cy] = [Math.round(s.w * EMU), Math.round(s.h * EMU)];
  const n = ++nextId;
  const pt = (x: number, y: number) => `<a:pt x="${Math.round((x / 1000) * cx)}" y="${Math.round((y / 1000) * cy)}"/>`;
  const geom = s.path
    ? `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${cx}" h="${cy}"${s.line ? ' fill="none"' : ""}>${pieces(finer(s.path)).map(({ op, n: v }) => {
        const pts = v.flatMap((q, i) => (i % 2 ? [] : [pt(q, v[i + 1])])).join("");
        return op === "M" ? `<a:moveTo>${pts}</a:moveTo>` : op === "L" ? `<a:lnTo>${pts}</a:lnTo>` : op === "C" ? `<a:cubicBezTo>${pts}</a:cubicBezTo>` : "<a:close/>";
      }).join("")}</a:path></a:pathLst></a:custGeom>`
    : `<a:prstGeom prst="${s.prst ?? s.id}"><a:avLst/></a:prstGeom>`;
  const head = (e: "head" | "tail") => `<a:${e}End type="triangle" w="med" len="med"/>`;
  const ln = s.line
    ? `<a:ln w="22225"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill>${s.dash ? `<a:prstDash val="${s.dash}"/>` : ""}<a:round/>${s.ends === "both" ? head("head") : ""}${s.ends && s.ends !== "none" ? head("tail") : ""}</a:ln>`
    : '<a:ln w="12700"><a:solidFill><a:schemeClr val="accent1"><a:shade val="50000"/></a:schemeClr></a:solidFill></a:ln>';
  const pos = at ? [["page", Math.round(at.x * EMU)], ["page", Math.round(at.y * EMU)]] : [["column", 720000], ["paragraph", 180000]];
  const words = s.line ? "<wps:bodyPr/>" : `<wps:txbx><w:txbxContent><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/><w:rPr><w:color w:val="FFFFFF" w:themeColor="background1"/></w:rPr></w:pPr></w:p></w:txbxContent></wps:txbx><wps:bodyPr rot="0" vert="horz" wrap="square" lIns="72000" tIns="36000" rIns="72000" bIns="36000" anchor="ctr" anchorCtr="0"><a:noAutofit/></wps:bodyPr>`;
  return `<w:r><mc:AlternateContent><mc:Choice xmlns:wps="${NS.wps}" Requires="wps"><w:drawing><wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="${251659264 + n}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="${pos[0][0]}"><wp:posOffset>${pos[0][1]}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="${pos[1][0]}"><wp:posOffset>${pos[1][1]}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${n}" name="${s.label} ${n}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="${NS.wps}"><wps:wsp>${s.line && !s.path ? "<wps:cNvCnPr/>" : "<wps:cNvSpPr/>"}<wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>${geom}${s.line ? (s.path ? "<a:noFill/>" : "") : '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>'}${ln}</wps:spPr>${words}</wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`;
}
