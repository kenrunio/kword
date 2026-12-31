// The picture menus: styles, table looks, themes, lists, shapes, charts, symbols.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { app, ed, focusDoc, openDialog, setSetting, useApp, x } from "../app/state";
import { mdLook, restyle } from "../app/files";
import { MD_STYLES } from "../doc/mdstyle";
import { deep, style as useStyle } from "../app/commands";
import { BLANK_STYLES } from "../doc/blank";
import * as d from "../doc/design";
import * as f from "../doc/features";
import { SHAPES, SHAPE_GROUPS, outline, type Shape } from "../doc/shapes";
import { startDrawing, type DrawKind } from "./drawing";
import { closePopups, openPopup, showMenu, themeColors } from "./popup";
import { Icon } from "./icons";

const go = (fn: () => void) => () => {
  closePopups();
  focusDoc();
  fn();
};
export const quickStyles = () => {
  const order = ["Normal", "NoSpacing", "Heading1", "Heading2", "Heading3", "Title", "Subtitle", "Quote"];
  const at = (id: string) => (order.indexOf(id) + 1 || 99);
  return ed()
    .getDocumentStyles()
    .filter((s) => s.type === "paragraph" && !s.hidden && !s.semiHidden && (s.quickStyle || order.includes(s.styleId)))
    .sort((a, b) => at(a.styleId) - at(b.styleId) || (a.uiPriority ?? 99) - (b.uiPriority ?? 99));
};
type S = ReturnType<typeof quickStyles>[number];
const look = (s: S, max = 17) => ({ fontFamily: s.preview.fontFamily ? `"${s.preview.fontFamily}"` : undefined, fontSize: Math.min(max, (s.preview.fontSizePt ?? 11) * 1.15), fontWeight: s.preview.bold ? 700 : 400, fontStyle: s.preview.italic ? "italic" : undefined, color: s.preview.color && s.preview.color !== "auto" ? (s.preview.color.startsWith("#") ? s.preview.color : `#${s.preview.color}`) : undefined }) as const;
const nice = (n: string) => n.replace(/^heading /i, "Heading ").replace(/^\w/, (c) => c.toUpperCase());
function StyleTile({ s, on }: { s: S; on: boolean }) {
  return (
    <button type="button" className={`style-tile${on ? " on" : ""}`} title={nice(s.name)} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={go(() => useStyle(s.styleId))} onContextMenu={(e) => (e.preventDefault(), showMenu({ x: e.clientX, y: e.clientY }, [{ label: "Modify…", run: () => openDialog("style", { id: s.styleId }) }]))}>
      <span className="eg" style={look(s)}>AaBbCc</span>
      <span className="nm">{nice(s.name)}</span>
    </button>
  );
}
export function StylesGallery({ current }: { current: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const all = quickStyles();
  useEffect(() => {
    // bring the current style's row into view, without moving anything else
    const on = ref.current?.querySelector<HTMLElement>(".on");
    if (on && ref.current) ref.current.scrollTop = on.offsetTop - ref.current.offsetTop;
  }, [current]);
  const step = (d: number) => ref.current!.scrollBy({ top: d * 62 });
  return (
    <div className="gallery">
      <div className="tiles" ref={ref}>{all.map((s) => <StyleTile key={s.styleId} s={s} on={s.styleId === current} />)}</div>
      <div className="gal-side">
        <button type="button" aria-label="Styles above" onMouseDown={(e) => e.preventDefault()} onClick={() => step(-1)}>▴</button>
        <button type="button" aria-label="Styles below" onMouseDown={(e) => e.preventDefault()} onClick={() => step(1)}>▾</button>
        <button type="button" aria-label="All styles" title="All styles" data-kt="L" onMouseDown={(e) => e.preventDefault()} onClick={(e) => openPopup(e.currentTarget.closest<HTMLElement>(".gallery")!, <div className="menu"><div className="tiles all">{all.map((s) => <StyleTile key={s.styleId} s={s} on={s.styleId === current} />)}</div><div className="menu-sep" />
          <Item label="Save selection as a new style…" onClick={() => openDialog("style", {})} />
          <Item label="Clear formatting" onClick={() => (x({ type: "clearFormatting" }), useStyle("Normal"))} /></div>)}>▾</button>
      </div>
    </div>
  );
}
export const Item = ({ label, onClick, icon }: { label: string; onClick: () => void; icon?: string }) => (
  <button type="button" className="menu-item flat" onClick={go(onClick)}>
    <span className="menu-ico">{icon && <Icon name={icon} />}</span>
    <span className="menu-text">{label}</span>
  </button>
);
export const Grid = ({ title, cols, children }: { title: string; cols: number; children: ReactNode }) => (
  <div className="menu">
    <div className="menu-head">{title}</div>
    <div className="pic-grid" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>{children}</div>
  </div>
);
export const Cell = ({ label, onClick, children, showLabel, on, tip }: { label: string; onClick: () => void; children: ReactNode; showLabel?: boolean; on?: boolean; tip?: string }) => (
  <button type="button" className={`pic-cell${on ? " on" : ""}`} aria-pressed={on} title={tip ? `${label}\n${tip}` : label} aria-label={label} onClick={go(onClick)}>
    {children}
    {showLabel && <span>{label}</span>}
  </button>
);

// ---- tables ----
function TablePic({ id }: { id: string }) {
  const [kind, accent = ""] = id.split("-");
  const col = accent ? themeColors()[3 + Number(accent.slice(-1))] : "#000000";
  const rows = [0, 1, 2, 3, 4];
  return (
    <svg width="58" height="44" viewBox="0 0 58 44" aria-hidden>
      <rect width="58" height="44" fill="#fff" />
      {rows.map((r) => {
        const y = 2 + r * 8;
        const head = r === 0;
        const fill = kind === "TableGrid" ? "none" : head ? (kind === "LightShading" ? "none" : col) : r % 2 && kind !== "LightList" ? col : "none";
        return (
          <g key={r}>
            <rect x="2" y={y} width="54" height="8" fill={fill} fillOpacity={head ? 1 : 0.22} stroke={kind === "TableGrid" || kind === "LightList" ? col : "none"} strokeWidth=".7" />
            {[0, 1, 2].map((q) => <path key={q} d={`M${6 + q * 18} ${y + 4}h9`} stroke={head && fill !== "none" ? "#fff" : col} strokeWidth={head ? 1.6 : 0.9} />)}
          </g>
        );
      })}
      {kind === "TableGrid" && <path d="M20 2v40M38 2v40" stroke={col} strokeWidth=".7" />}
      {kind === "LightShading" && <path d="M2 2h54M2 10h54M2 42h54" stroke={col} />}
    </svg>
  );
}
const tableName = (id: string) => (id === "TableGrid" ? "Table grid" : id.replace(/(\d)?(?:-Accent(\d))?$/, (_m, _n, a) => (a ? `, accent ${a}` : "")).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()));
export function TableStyles() {
  const cell = (id: string) => <Cell key={id} label={tableName(id)} onClick={() => deep(f.tableStyle(id, BLANK_STYLES))}><TablePic id={id} /></Cell>;
  return (
    <div className="gallery tbl">
      <div className="tiles">{f.TABLE_STYLES.slice(0, 6).map(cell)}</div>
      <div className="gal-side one">
        <button type="button" aria-label="All table styles" title="All table styles" onMouseDown={(e) => e.preventDefault()} onClick={(e) => openPopup(e.currentTarget.closest<HTMLElement>(".gallery")!, <Grid title="Table styles" cols={4}>{f.TABLE_STYLES.map(cell)}</Grid>)}>▾</button>
      </div>
    </div>
  );
}
// ---- themes, covers, lists, shapes ----
// ---- the Design tab ----
/** What the document has now, by its fonts and colours. */
const nowFonts = () => {
  const st = ed().getDocumentStyles();
  const of = (re: RegExp) => st.find((s) => re.test(s.name))?.preview.fontFamily;
  return { major: of(/^heading 1$/i), minor: of(/^normal$/i) };
};
export const ThemeGallery = ({ what }: { what: "all" | "colors" | "fonts" }) => {
  const col = themeColors().slice(4).join().toUpperCase();
  const font = nowFonts();
  const sameColors = (t: d.Theme) => t.colors.slice(2).map((c) => `#${c}`).join() === col;
  const sameFonts = (t: d.Theme) => t.minor === font.minor && (!font.major || t.major === font.major);
  return (
    <Grid title={what === "fonts" ? "Theme fonts" : what === "colors" ? "Theme colours" : "Themes"} cols={what === "all" ? 5 : 2}>
      {d.THEMES.map((t) => (
        <Cell key={t.name} label={t.name} tip={what === "all" ? `${t.major}, ${t.minor}` : undefined} showLabel={what === "all"} on={(what === "fonts" || sameColors(t)) && (what === "colors" || sameFonts(t))} onClick={() => deep(d.applyTheme(t.name, what))}>
          {what === "fonts" ? (
            <span className="theme-font"><b style={{ fontFamily: `"${t.major}"` }}>{t.major}</b><i style={{ fontFamily: `"${t.minor}"` }}>{t.minor}</i><small>{t.name}</small></span>
          ) : what === "colors" ? (
            <span className="theme-row">{t.colors.slice(-6).map((c) => <i key={c} style={{ background: `#${c}` }} />)}<small>{t.name}</small></span>
          ) : (
            <span className="theme-pic"><b style={{ fontFamily: `"${t.major}"`, color: `#${t.colors[0]}` }}>Aa</b><span>{t.colors.slice(-6).map((c) => <i key={c} style={{ background: `#${c}` }} />)}</span></span>
          )}
        </Cell>
      ))}
    </Grid>
  );
};
/** A small page set in a format, with the document's own colours and fonts, or a theme's. `k`: pixels per point. */
function FormatPic({ fm, k, rows, theme }: { theme?: d.Theme; fm: d.Format; k: number; rows: ("Title" | "Subtitle" | "Heading1" | "Heading2" | "text")[] }) {
  const [lt1, dk1, lt2, dk2, ...accents] = theme ? ["FFFFFF", "000000", theme.colors[1], theme.colors[0], ...theme.colors.slice(2)] : themeColors().map((c) => c.slice(1));
  const hex: Record<string, string> = { lt1, dk1, lt2, dk2, ...Object.fromEntries(accents.map((c, i) => [`accent${i + 1}`, c])) };
  const font = theme ?? nowFonts();
  const ink = (i?: string) => (i ? `#${d.inkHex(i, hex)}` : "#000");
  const words = { Title: "Title", Subtitle: "Subtitle", Heading1: "Heading 1", Heading2: "Heading 2" };
  return (
    <span className="fmt-pic">
      {rows.map((r, n) => {
        if (r === "text") return <span key={n} className="fmt-text" style={{ gap: Math.max(1, fm.size * k * (fm.text.line - 0.85)), marginBottom: fm.text.after * k * 0.7 }}><i /><i /><i /></span>;
        const l = fm.looks[r];
        const e = l.edges ?? {};
        const side = (q: "top" | "bottom" | "left" | "right") => (e[q] ? `${Math.max(1, (e[q]![0] / 8) * k)}px ${e[q]![3] ?? "solid"} ${ink(e[q]![1])}` : undefined);
        const gap = (q: "top" | "bottom" | "left" | "right") => (e[q] ? e[q]![2] * k : 0);
        return (
          <span key={n} className="fmt-line" style={{ fontFamily: `"${(l.font === "major" ? font.major : font.minor) ?? "Calibri"}"`, fontSize: (l.size ?? fm.size) * k, color: ink(l.color), fontWeight: l.b ? 700 : 400, fontStyle: l.i ? "italic" : undefined, textTransform: l.caps === "all" ? "uppercase" : undefined, fontVariant: l.caps === "small" ? "small-caps" : undefined, letterSpacing: l.track ? l.track * k : undefined, textAlign: l.center ? "center" : undefined, background: l.fill ? ink(l.fill) : undefined, lineHeight: 1.15, marginTop: n ? Math.min(12, l.before ?? 0) * k * 0.6 : 0, marginBottom: Math.min(10, l.after ?? 4) * k * 0.6, borderTop: side("top"), borderBottom: side("bottom"), borderLeft: side("left"), borderRight: side("right"), paddingTop: gap("top"), paddingBottom: gap("bottom"), paddingLeft: gap("left"), paddingRight: gap("right") }}>
            {fm.number && r === "Heading1" ? "1  " : fm.number && r === "Heading2" ? "1.1  " : ""}{words[r]}
          </span>
        );
      })}
    </span>
  );
}
/** The looks a Markdown file can have on the page, and which of them new ones open in. */
export function MdStyleGallery() {
  const now = mdLook().name;
  const usual = app().settings.mdStyle;
  return (
    <>
      <Grid title="Markdown styles" cols={4}>
        {MD_STYLES.map((s) => (
          <Cell key={s.name} label={s.name === usual ? `${s.name} (default)` : s.name} tip={s.tip} showLabel on={s.name === now} onClick={() => deep(restyle(s.name))}>
            <span className="fmt-big"><FormatPic theme={d.THEMES.find((t) => t.name === s.theme)} fm={d.FORMATS.find((q) => q.name === s.format)!} k={0.68} rows={["Title", "Subtitle", "Heading2", "text", "text"]} /></span>
          </Cell>
        ))}
      </Grid>
      <div className="menu-sep" />
      <button type="button" role="menuitem" className={`menu-item flat${now === usual ? " off" : ""}`} disabled={now === usual} onMouseDown={(e) => e.preventDefault()} onClick={go(() => setDefault(now))}><span className="menu-icon" /><span className="menu-text">{now === usual ? `${now} is the default for Markdown files` : `Use ${now} for all Markdown files`}</span></button>
    </>
  );
}
/** Files given a look of their own keep it. */
const setDefault = (name: string) => {
  const { [app().file.path ?? ""]: _now, ...mdLooks } = app().settings.mdLooks;
  setSetting({ mdStyle: name, mdLooks });
};
const TIPS: Record<string, string> = { Reports: "Annual reports, research and briefings", Formal: "Contracts, board papers and minutes", Business: "Proposals, memos, letters and CVs", Modern: "Bold, clean and technical", Classic: "Books and traditional pages", Academic: "Theses, journals and lecture notes", Creative: "Colour and character", Simple: "Little decoration" };
let lastTab = "All";
/** Every document format, under tabs by kind. */
function FormatMenu() {
  const own = useApp((s) => s.settings.styleOwn);
  const [tab, setTab] = useState(lastTab);
  const list = useRef<HTMLDivElement>(null);
  const tabs = ["All", ...d.GROUPS];
  const pick = (t: string) => (setTab((lastTab = t)), list.current?.scrollTo(0, 0));
  const shown = d.FORMATS.filter((f) => tab === "All" || f.group === tab);
  return (
    <div className="menu format-menu">
      <div className="dlg-tabs" role="tablist" aria-label="Kinds of style" onKeyDown={(e) => {
        const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!n) return;
        (e.preventDefault(), e.stopPropagation());
        const i = (tabs.indexOf(tab) + n + tabs.length) % tabs.length;
        pick(tabs[i]);
        (e.currentTarget.children[i] as HTMLElement).focus();
      }}>
        {tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} title={TIPS[t]} className={tab === t ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(t)}>{t}</button>)}
      </div>
      <div className="pic-grid" role="tabpanel" aria-label={tab} ref={list}>
        {shown.map((fm) => (
          <Cell key={fm.name} label={fm.name} tip={[fm.theme && own ? `${fm.theme.major}${fm.theme.minor === fm.theme.major ? "" : ` with ${fm.theme.minor}`}` : "This document's colours and fonts", ...(fm.number ? ["Numbers the headings 1, 1.1, 1.1.1"] : [])].join("\n")} showLabel onClick={() => deep(d.applyFormat(fm.name, own))}>
            <span className="fmt-big"><FormatPic fm={fm} theme={own ? fm.theme : undefined} k={0.62} rows={["Title", "Subtitle", "Heading1", "text", "Heading2", "text"]} /></span>
          </Cell>
        ))}
      </div>
      <label className="format-own" onMouseDown={(e) => e.preventDefault()}><input type="checkbox" checked={own} onChange={(e) => setSetting({ styleOwn: e.target.checked })} />Use each style's own colours and fonts</label>
    </div>
  );
}
export function FormatGallery() {
  const ref = useRef<HTMLDivElement>(null);
  const step = (n: number) => ref.current!.scrollBy({ top: n * 62 });
  const own = useApp((s) => s.settings.styleOwn);
  const put = (fm: d.Format, o = own) => () => deep(d.applyFormat(fm.name, o));
  const all = (at: HTMLElement) =>
    openPopup(at.closest<HTMLElement>(".gallery")!, (
      <FormatMenu />
    ));
  return (
    <div className="gallery fmt">
      <div className="tiles" ref={ref}>
        {d.FORMATS.map((fm) => (
          <button key={fm.name} type="button" className="style-tile" title={`${fm.name}\nChanges how the title, headings and text look, all through the document.`} aria-label={fm.name} onMouseDown={(e) => e.preventDefault()} onClick={go(put(fm))}>
            <FormatPic fm={fm} theme={own ? fm.theme : undefined} k={0.44} rows={["Title", "Heading1", "text"]} />
            <span className="nm">{fm.name}</span>
          </button>
        ))}
      </div>
      <div className="gal-side">
        <button type="button" aria-label="Formats above" onMouseDown={(e) => e.preventDefault()} onClick={() => step(-1)}>▴</button>
        <button type="button" aria-label="Formats below" onMouseDown={(e) => e.preventDefault()} onClick={() => step(1)}>▾</button>
        <button type="button" aria-label="All document formats" title="All document formats" data-kt="F" onMouseDown={(e) => e.preventDefault()} onClick={(e) => all(e.currentTarget)}>▾</button>
      </div>
    </div>
  );
}
/** The page of a layout, drawn to scale: 1 cm = 2.6 px. */
function LayoutPic({ l }: { l: d.PageLayout }) {
  const k = 2.6;
  const [w, h] = l.wide ? [29.7, 21] : [21, 29.7];
  const [t, r, b, left] = l.margins;
  const n = l.cols ?? 1;
  const gap = l.o?.gapCm ?? 1.25;
  const inner = w - left - r;
  const small = (inner - gap) / 3;
  const widths = l.o?.uneven === "left" ? [small, inner - gap - small] : l.o?.uneven === "right" ? [inner - gap - small, small] : Array(n).fill((inner - gap * (n - 1)) / n);
  const head = n > 1 && !l.wide ? 3.2 : 0;
  let at = left;
  return (
    <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden>
      <g transform={`translate(${(80 - w * k) / 2} ${(80 - h * k) / 2}) scale(${k})`}>
        <rect width={w} height={h} fill="#fff" stroke="#7b8ba5" strokeWidth=".4" />
        {head > 0 && <rect x={left} y={t} width={inner} height="1.6" fill="#3a6fc4" />}
        {widths.map((cw: number, i: number) => {
          const x0 = at;
          at += cw + gap;
          const lines = Math.floor((h - t - b - head) / 1.5);
          return (
            <g key={i}>
              {Array.from({ length: lines }, (_, q) => <rect key={q} x={x0} y={t + head + q * 1.5} width={q % 6 === 5 ? cw * 0.6 : cw} height=".6" fill="#a9b8cf" />)}
              {i > 0 && l.o?.line && <path d={`M${x0 - gap / 2} ${t + head}V${h - b}`} stroke="#6b7f9e" strokeWidth=".3" />}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
export const LayoutGallery = () => (
  <Grid title="Page layouts, for the whole document" cols={4}>
    {d.LAYOUTS.map((l) => <Cell key={l.name} label={l.name} tip={l.tip} showLabel onClick={() => deep(d.applyLayout(l.name))}><LayoutPic l={l} /></Cell>)}
  </Grid>
);
export const CoverGallery = () => (
  <div className="menu">
    <div className="menu-head">Cover page</div>
    {f.COVERS.map((c) => <Item key={c.id} icon="cover" label={c.label} onClick={() => deep(f.coverPage(c.id))} />)}
  </div>
);
export const ListGallery = ({ kind }: { kind: "bullet" | "number" }) => (
  <div className="menu">
    <div className="menu-head">{kind === "bullet" ? "Bullet library" : "Numbering library"}</div>
    <div className="pic-grid" style={{ gridTemplateColumns: `repeat(${kind === "bullet" ? 4 : 3}, auto)` }}>
      {f.LISTS.filter((l) => l.style.kind === kind).map((l) => (
        <Cell key={l.id} label={l.label} onClick={() => deep(f.applyList(l.id))}>
          {kind === "bullet" ? <span className="bul">{l.label}</span> : <span className="nums">{sample(l).map((t, i) => <i key={i} style={{ paddingLeft: l.id[0] === "m" ? i * 9 : 0 }}>{t} ─────</i>)}</span>}
        </Cell>
      ))}
    </div>
    <div className="menu-sep" />
    {kind === "number" && <Item label="Set numbering value…" onClick={() => openDialog("numberValue")} />}
    <Item label="Restart at 1" onClick={() => x({ type: "restartListNumbering" })} />
    <Item label="Continue numbering" onClick={() => x({ type: "continueListNumbering" })} />
  </div>
);
const digit = (fmt: string, k: number) => (fmt === "lowerLetter" ? "abc"[k] : fmt === "upperLetter" ? "ABC"[k] : fmt === "lowerRoman" ? ["i", "ii", "iii"][k] : fmt === "upperRoman" ? ["I", "II", "III"][k] : String(k + 1));
/** Three lines of a numbering style: three items, or its first three levels. */
const sample = (l: (typeof f.LISTS)[number]) => [0, 1, 2].map((i) => (l.id[0] === "m" ? l.style.levels[i].text.replace(/%(\d)/g, (_, n) => digit(l.style.levels[n - 1].fmt, 0)) : l.style.levels[0].text.replace(/%1/, digit(l.style.levels[0].fmt, i))));
const LIGHTER: Record<string, string> = { lighten: "#edf3fc", lightenLess: "#e4edfa", darken: "#a9c2e8", darkenLess: "#c0d3ef" };
function ShapePic({ s }: { s: Shape }) {
  // the longer side fills the cell; a line runs across it
  const k = 26 / Math.max(s.w, s.h);
  const flat = !s.h;
  const [w, h] = flat ? [26, 26] : [Math.max(5, s.w * k), Math.max(s.line ? 6 : 5, s.h * k)];
  const strokes = flat ? [{ d: "M1 25L25 1", fill: false, shade: "norm" }] : outline(s, w, h);
  const end = s.ends && s.ends !== "none" ? "url(#sh-end)" : undefined;
  return (
    <svg width="32" height="32" viewBox={`${(w - 32) / 2} ${(h - 32) / 2} 32 32`} aria-hidden>
      {strokes.map((p, i) => <path key={i} d={p.d} fill={p.fill ? (LIGHTER[p.shade] ?? "#dbe8f9") : "none"} stroke={p.bare ? "none" : "#3a6fc4"} strokeWidth="1.2" strokeLinejoin="round" strokeDasharray={s.dash === "dash" ? "4 2.5" : s.dash ? "1.3 2" : undefined} markerEnd={end} markerStart={s.ends === "both" ? end : undefined} />)}
    </svg>
  );
}
const DRAW: [DrawKind, string, string, string][] = [
  ["curve", "Draw a curve", "Click to place points; the curve runs smoothly through them. Double-click to finish, or click the first point to close it.", "M3 25C8 4 14 6 16 15S25 25 27 5"],
  ["freeform", "Draw a freeform", "Click to place corners. Double-click to finish, or click the first corner to close it.", "M4 25L9 7l8 9 10-11-3 20z"],
  ["scribble", "Draw freehand", "Hold the button down and draw.", "M3 19c3-9 6-11 7-6s-3 9 1 7 4-13 7-10-2 10 2 9 4-6 7-8"],
];
export const ShapeGallery = () => (
  <div className="menu shape-menu">
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden><marker id="sh-end" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#3a6fc4" /></marker></svg>
    {SHAPE_GROUPS.map((g) => (
      <div key={g} role="group" aria-label={g}>
        <div className="menu-head">{g}</div>
        <div className="pic-grid">
          {g === "Curves" && DRAW.map(([k, l, tip, path]) => <Cell key={k} label={l} tip={tip} onClick={() => startDrawing(k)}><svg width="32" height="32" viewBox="-1 -1 32 32" aria-hidden><path d={path} fill="none" stroke="#c4661a" strokeWidth="1.5" strokeLinejoin="round" /><path d="M20 30l1.200-4 6.500-6.500 2.800 2.800-6.500 6.500z" fill="#f7c26b" stroke="#8a5a12" strokeWidth=".8" /></svg></Cell>)}
          {SHAPES.filter((s) => s.group === g).map((s) => <Cell key={s.id} label={s.label} onClick={() => deep(f.insertShape(s))}><ShapePic s={s} /></Cell>)}
        </div>
      </div>
    ))}
  </div>
);
export const WatermarkGallery = () => (
  <div className="menu">
    <div className="menu-head">Watermark</div>
    {["CONFIDENTIAL", "DO NOT COPY", "DRAFT", "SAMPLE", "URGENT"].map((t) => <Item key={t} icon="watermark" label={t[0] + t.slice(1).toLowerCase()} onClick={() => x({ type: "setWatermark", watermark: { text: t, fontFamily: "Calibri", color: "C0C0C0", transparency: 0.5, layout: "diagonal" } } as any)} />)}
    <div className="menu-sep" />
    <Item label="Custom watermark…" onClick={() => openDialog("watermark")} />
    <Item label="Remove watermark" onClick={() => x({ type: "setWatermark", watermark: null })} />
  </div>
);
const EQS: [string, string][] = [["Area of circle", "A = pi r^2"], ["Quadratic formula", "x = (-b +- sqrt(b^2 - 4a c))/(2a)"], ["Pythagoras", "a^2 + b^2 = c^2"], ["Compound growth", "V = P (1 + r)^n"], ["Fraction", "a/b"]];
export const EquationGallery = () => (
  <div className="menu">
    <div className="menu-head">Built-in</div>
    {EQS.map(([l, e]) => <Item key={l} icon="equation" label={l} onClick={() => deep(f.insertEquation(e))} />)}
    <div className="menu-sep" />
    <Item label="Type an equation…" onClick={() => openDialog("equation")} />
  </div>
);
const SYMS = "€£¥₪¢©®™§¶†‡•…–—°±×÷≈≠≤≥∞µπΩ∑√∆∂∫αβγδλσ←↑→↓↔⇒✓✗★☐☑½¼¾¹²³";
export const SymbolGrid = () => (
  <div className="menu">
    <div className="sym-grid">{[...SYMS].map((s) => <button key={s} type="button" aria-label={`Symbol ${s}`} onClick={go(() => x({ type: "insertText", text: s } as any))}>{s}</button>)}</div>
    <div className="menu-sep" />
    <Item label="More symbols…" onClick={() => openDialog("symbol")} />
  </div>
);
