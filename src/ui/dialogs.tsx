// The dialogs. Ones the editor already ships are used as they are, in this app's dress (styles.css).
import { MD_STYLES } from "../doc/mdstyle";
import { useEffect, useMemo, useRef, useState } from "react";
import { DocxEditorBookmarkDialog, DocxEditorImagePropertiesDialog, DocxEditorNotePropertiesDialog, DocxEditorNumberingValueDialog, DocxEditorPageNumbersDialog, DocxEditorPageSetupDialog, DocxEditorParagraphDialog, DocxEditorSplitCellDialog, DocxEditorWatermarkDialog } from "@docx-editor.dev/react";
import { app, openDialog, ask, call, closeDialog, ed, fail, notify, setSetting, useApp, x, type AiStatus } from "../app/state";
import * as c from "../app/commands";
import * as f from "../doc/features";
import { readPkg } from "../doc/surgery";
import { aiName, runOnSelection } from "../ai/engine";
import { addWord, allMisses, langLabel, ignoreAll, nextMiss, recheck, suggest, type Miss } from "../spell/spell";
import { Btn, Check, Dialog, Field, OkCancel, Part, Pick } from "./dialog";
import { Palette, openPopup } from "./popup";
import { ChartDlg, DesignDlg } from "./charts";
import { Languages } from "./languages";
import { insertTable } from "./tabs";
import { MAILINGS } from "./mailings";

const PACKAGED: Record<string, any> = {
  paragraph: DocxEditorParagraphDialog,
  pageSetup: DocxEditorPageSetupDialog,
  watermark: DocxEditorWatermarkDialog,
  bookmark: DocxEditorBookmarkDialog,
  splitCell: DocxEditorSplitCellDialog,
  pageNumbers: DocxEditorPageNumbersDialog,
  numberValue: DocxEditorNumberingValueDialog,
  image: DocxEditorImagePropertiesDialog,
  notes: DocxEditorNotePropertiesDialog,
};
export function Dialogs() {
  const list = useApp((s) => s.dialogs);
  return (
    <>
      {list.map((d, i) => {
        const P = PACKAGED[d.name];
        if (P) return <P key={i} open onClose={closeDialog} {...(d.name === "notes" ? { onApply: (cmd: any) => (x(cmd), closeDialog()) } : {})} />;
        const D = OWN[d.name];
        return D ? <D key={i} {...d.props} /> : null;
      })}
    </>
  );
}
const ok = (fn: () => void) => () => {
  closeDialog();
  setTimeout(fn, 0);
};
const Colour = ({ value, onChange, none = "Automatic", label }: { value: string | null; onChange: (v: string | null) => void; none?: string; label: string }) => (
  <button type="button" className="colour" aria-label={label} onClick={(e) => openPopup(e.currentTarget, <Palette none={none} value={value} onPick={onChange} />)}>
    <span className="swatch" style={{ background: value ?? (none === "Automatic" ? "#000" : "#fff") }} /> {value ? value.toUpperCase() : none} <i className="arr">▾</i>
  </button>
);

// ---- question ----
function Ask({ title, text, detail, buttons, resolve }: any) {
  const done = (id: string | null) => {
    closeDialog();
    resolve(id);
  };
  return (
    <Dialog title={title} width={450} onClose={() => done(null)} onOk={() => done(buttons.find((b: any) => b.primary)?.id ?? null)} buttons={buttons.map((b: any) => <Btn key={b.label} primary={b.primary} danger={b.danger} onClick={() => done(b.id || null)}>{b.label}</Btn>)}>
      <p className="lead">{text}</p>
      {detail && <p className="muted">{detail}</p>}
    </Dialog>
  );
}

// ---- find, replace, go to ----
function Find({ tab: first = "find", query = "" }: { tab?: string; query?: string }) {
  const [tab, setTab] = useState(first);
  const [q, setQ] = useState(query || (c.selectedText().length < 80 && !c.selectedText().includes("\n") ? c.selectedText() : "") || lastFind.q);
  const [r, setR] = useState(lastFind.r);
  const [mc, setMc] = useState(false);
  const [ww, setWw] = useState(false);
  const [say, setSay] = useState("");
  const [page, setPage] = useState("");
  const at = useRef(-1);
  Object.assign(lastFind, { q, r });
  const hits = () => (q ? ed().findMatches(q, { matchCase: mc, wholeWord: ww }) : []);
  useEffect(() => {
    const h = hits();
    at.current = -1;
    ed().setHighlights("find", h.slice(0, 2000) as any, { color: "rgba(255, 214, 0, 0.45)" });
    setSay(q ? (h.length ? `${h.length.toLocaleString("en-US")} found` : "Not found") : "");
    return () => void ed().clearHighlights("find");
    // eslint-disable-next-line
  }, [q, mc, ww]);
  const step = (d: 1 | -1) => {
    const h = hits();
    if (!h.length) return setSay("Not found");
    if (at.current < 0) {
      // start from the caret, as Word does
      const sel = ed().getSelectionRange();
      const order = ed().getParagraphs().map((p) => p.blockId);
      const p = sel ? order.indexOf(sel.anchor.blockId) : 0;
      const i = h.findIndex((m) => order.indexOf(m.blockId) > p || (order.indexOf(m.blockId) === p && m.start >= (sel?.anchor.offset ?? 0)));
      at.current = d > 0 ? (i < 0 ? 0 : i) : (i < 0 ? h.length : i) - 1;
      if (at.current < 0) at.current = h.length - 1;
    } else at.current = (at.current + d + h.length) % h.length;
    ed().selectMatch(h[at.current]);
    ed().scrollToBlock(h[at.current].blockId, { block: "centerIfNeeded" });
    setSay(`${at.current + 1} of ${h.length}`);
  };
  const one = () => {
    const h = hits();
    if (at.current < 0 || !h[at.current]) return step(1);
    x({ type: "replaceMatch", match: h[at.current], text: r });
    at.current--;
    if (hits().length) step(1);
    else setSay("Replaced. No more found.");
  };
  const all = () => {
    const n = hits().length;
    if (!n) return setSay("Not found");
    if (x({ type: "replaceAllMatches", query: q, text: r, matchCase: mc, wholeWord: ww })) setSay(`${n.toLocaleString("en-US")} replaced`);
  };
  const goTo = () => {
    const n = Number(page);
    const total = ed().getTotalPages();
    if (!(n >= 1 && n <= total)) return setSay(`Type a page from 1 to ${total}.`);
    ed().scrollToPage(n);
    setSay("");
  };
  return (
    <Dialog modeless title="Find and Replace" width={440} onOk={() => (tab === "goto" ? goTo() : step(1))} buttons={
      tab === "goto" ? <Btn primary submit>Go to</Btn> : <>
        {tab === "replace" && <><Btn disabled={!q} onClick={one}>Replace</Btn><Btn disabled={!q} onClick={all}>Replace all</Btn></>}
        <Btn disabled={!q} onClick={() => step(-1)}>Find previous</Btn>
        <Btn primary submit disabled={!q}>Find next</Btn>
      </>
    }>
      <div className="dlg-tabs" role="tablist">
        {[["find", "Find"], ["replace", "Replace"], ["goto", "Go to"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => (setTab(k), setSay(""))}>{l}</button>)}
      </div>
      {tab === "goto" ? <Field label="Page number" wide><input value={page} inputMode="numeric" onChange={(e) => setPage(e.target.value)} /></Field> : <>
        <Field label="Find what" wide><input value={q} autoFocus onChange={(e) => setQ(e.target.value)} /></Field>
        {tab === "replace" && <Field label="Replace with" wide><input value={r} onChange={(e) => setR(e.target.value)} /></Field>}
        <div className="row"><Check label="Match case" value={mc} onChange={setMc} /><Check label="Whole words only" value={ww} onChange={setWw} /></div>
      </>}
      <p className="muted live" role="status">{say}&nbsp;</p>
    </Dialog>
  );
}
const lastFind = { q: "", r: "" };

// ---- font ----
function Font() {
  const m = ed().snapshot().formatting ?? {};
  const fonts = useMemo(() => [...ed().getAvailableFonts()].sort((a, b) => a.localeCompare(b)), []);
  const [v, setV] = useState({ font: m.fontFamily ?? "", size: String(m.fontSizePt ?? 11), bold: !!m.bold, italic: !!m.italic, color: m.color && (m.color as any).kind === "hex" ? `#${(m.color as any).value}` : (null as string | null), strike: !!m.strike, sup: !!m.superscript, sub: !!m.subscript });
  const [e, setE] = useState<f.FontEffects>({});
  const was = useRef<f.FontEffects>({});
  const first = useRef(v);
  const [tab, setTab] = useState(0);
  useEffect(() => void f.readEffects().then((r) => ((was.current = r), setE((now) => ({ ...r, ...now })))).catch(fail), []);
  const p = (q: Partial<typeof v>) => setV({ ...v, ...q });
  const g = (q: f.FontEffects) => setE({ ...e, ...q });
  const size = parseFloat(v.size);
  const apply = ok(() => {
    const b = first.current;
    const marks: any = {};
    if (v.font && v.font !== b.font) marks.fontFamily = v.font;
    if (size !== parseFloat(b.size)) marks.fontSizePt = size;
    if (v.bold !== b.bold) marks.bold = v.bold;
    if (v.italic !== b.italic) marks.italic = v.italic;
    if (v.strike !== b.strike) marks.strike = v.strike;
    if (v.sup !== b.sup) marks.superscript = v.sup;
    if (v.sub !== b.sub) marks.subscript = v.sub;
    if (v.color !== b.color) marks.color = v.color ? { kind: "hex", value: v.color.slice(1) } : { kind: "auto" };
    if (Object.keys(marks).length) c.format(marks);
    const d = Object.fromEntries(Object.entries(e).filter(([k, q]) => q !== (was.current as any)[k])) as f.FontEffects;
    if ("underlineColor" in d && !("underline" in d)) d.underline = e.underline;
    if (Object.keys(d).length) c.deep(f.applyEffects(d));
  });
  return (
    <Dialog title="Font" width={500} onOk={apply} buttons={<OkCancel disabled={!(size >= 1 && size <= 1638)} />}>
      <div className="dlg-tabs" role="tablist">{["Font", "Character spacing"].map((l, i) => <button key={l} type="button" role="tab" aria-selected={tab === i} className={tab === i ? "on" : ""} onClick={() => setTab(i)}>{l}</button>)}</div>
      {tab === 0 ? <>
        <div className="grid3">
          <Field label="Font"><input list="fonts" value={v.font} onChange={(q) => p({ font: q.target.value })} /><datalist id="fonts">{fonts.map((o) => <option key={o} value={o} />)}</datalist></Field>
          <Field label="Font style"><Pick value={`${v.bold ? "b" : ""}${v.italic ? "i" : ""}`} options={[["", "Regular"], ["i", "Italic"], ["b", "Bold"], ["bi", "Bold italic"]]} onChange={(q) => p({ bold: q.includes("b"), italic: q.includes("i") })} /></Field>
          <Field label="Size"><input value={v.size} inputMode="decimal" onChange={(q) => p({ size: q.target.value })} /></Field>
          <Field label="Font colour"><Colour label="Font colour" value={v.color} onChange={(q) => p({ color: q })} /></Field>
          <Field label="Underline style"><Pick value={e.underline ?? "none"} options={[["none", "None"], ["single", "Single"], ["words", "Words only"], ["double", "Double"], ["thick", "Thick"], ["dotted", "Dotted"], ["dash", "Dashed"], ["dotDash", "Dot dash"], ["wave", "Wavy"]]} onChange={(q) => g({ underline: q === "none" ? null : q })} /></Field>
          <Field label="Underline colour"><Colour label="Underline colour" value={e.underlineColor ?? null} onChange={(q) => g({ underlineColor: q, underline: e.underline ?? "single" })} /></Field>
        </div>
        <Part title="Effects"><div className="checks3">
          <Check label="Strikethrough" value={v.strike} onChange={(q) => p({ strike: q })} />
          <Check label="Double strikethrough" value={e.dstrike} onChange={(q) => g({ dstrike: q })} />
          <Check label="Superscript" value={v.sup} onChange={(q) => p({ sup: q, sub: false })} />
          <Check label="Subscript" value={v.sub} onChange={(q) => p({ sub: q, sup: false })} />
          <Check label="Small caps" value={e.smallCaps} onChange={(q) => g({ smallCaps: q, caps: false })} />
          <Check label="All caps" value={e.caps} onChange={(q) => g({ caps: q, smallCaps: false })} />
          <Check label="Shadow" value={e.shadow} onChange={(q) => g({ shadow: q })} />
          <Check label="Outline" value={e.outline} onChange={(q) => g({ outline: q })} />
          <Check label="Hidden" value={e.vanish} onChange={(q) => g({ vanish: q })} />
        </div></Part>
      </> : <div className="grid3">
        <Field label="Scale (%)"><input type="number" min={1} max={600} value={e.scale ?? 100} onChange={(q) => g({ scale: Number(q.target.value) })} /></Field>
        <Field label="Spacing (pt)" hint="Above 0 spreads letters out."><input type="number" step={0.1} value={e.spacing ?? 0} onChange={(q) => g({ spacing: Number(q.target.value) })} /></Field>
        <Field label="Position (pt)" hint="Above 0 raises the text."><input type="number" step={0.5} value={e.position ?? 0} onChange={(q) => g({ position: Number(q.target.value) })} /></Field>
      </div>}
      <Part title="Preview"><div className="font-eg" style={{ fontFamily: `"${v.font}"`, fontSize: Math.min(40, (size || 11) * 1.33), fontWeight: v.bold ? 700 : 400, fontStyle: v.italic ? "italic" : undefined, color: v.color ?? undefined, textDecorationLine: [v.strike || e.dstrike ? "line-through" : "", e.underline ? "underline" : ""].join(" "), textDecorationStyle: e.underline === "wave" ? "wavy" : e.underline === "double" || e.dstrike ? "double" : e.underline === "dotted" ? "dotted" : e.underline === "dash" ? "dashed" : undefined, textDecorationColor: e.underlineColor ?? undefined, fontVariantCaps: e.smallCaps ? "small-caps" : undefined, textTransform: e.caps ? "uppercase" : undefined, letterSpacing: e.spacing ? `${e.spacing}pt` : undefined }}>{c.selectedText().split("\n")[0].slice(0, 40) || v.font || "Sample"}</div></Part>
    </Dialog>
  );
}

// ---- insert ----
function TableDlg() {
  const [r, setR] = useState(3);
  const [n, setN] = useState(4);
  const good = r >= 1 && r <= 500 && n >= 1 && n <= 63;
  return (
    <Dialog title="Insert Table" width={330} onOk={ok(() => insertTable(r, n))} buttons={<OkCancel ok="Insert" disabled={!good} />}>
      <Field label="Number of columns" hint={n > 63 ? "Up to 63 columns." : undefined}><input type="number" min={1} max={63} value={n} onChange={(e) => setN(Number(e.target.value))} /></Field>
      <Field label="Number of rows" hint={r > 500 ? "Up to 500 rows." : undefined}><input type="number" min={1} max={500} value={r} onChange={(e) => setR(Number(e.target.value))} /></Field>
    </Dialog>
  );
}
function Link() {
  const now = useMemo(() => ed().query({ type: "hyperlinkAt" } as any) as any, []);
  const picked = c.selectedText();
  const [text, setText] = useState(now?.text ?? picked);
  const [to, setTo] = useState<string>(now?.href ?? "");
  const heads = useMemo(() => ed().getOutline().filter((h) => h.text.trim()), []);
  const fix = (u: string) => (/^(https?:|mailto:|#)/i.test(u) ? u : /^[^\s@/]+@[^\s@]+\.[^\s@]+$/.test(u) ? `mailto:${u}` : `https://${u}`);
  return (
    <Dialog title={now?.href ? "Edit Hyperlink" : "Insert Hyperlink"} width={480} onOk={ok(() => {
      const href = fix(to.trim());
      if (now?.href) x({ type: "removeHyperlink" } as any, { quiet: true });
      x({ type: "insertHyperlink", href, ...(picked && text === picked ? {} : { text: text || to }) } as any);
    })} buttons={<><Btn primary submit disabled={!to.trim() || /\s/.test(to.trim())}>OK</Btn>{now?.href && <Btn onClick={ok(() => x({ type: "removeHyperlink" } as any))}>Remove link</Btn>}<Btn onClick={closeDialog}>Cancel</Btn></>}>
      <Field label="Text to display" wide><input value={text} disabled={picked.includes("\n")} onChange={(e) => setText(e.target.value)} /></Field>
      <Field label="Address" wide hint={heads.length ? "A web page or an email address. To link to a place in this document, use Cross-reference." : "A web page or an email address."}><input autoFocus value={to} placeholder="https://" onChange={(e) => setTo(e.target.value)} /></Field>
    </Dialog>
  );
}
const SETS: [string, string][] = [["Currency", "$€£¥₪¢₹₽₩₿"], ["Maths", "±×÷·√∛∞≈≠≡≤≥<>¬∧∨∩∪⊂⊃∈∉∀∃∂∇∆∑∏∫∮∝∠⊥∥°′″‰%"], ["Greek", "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω"], ["Arrows", "←↑→↓↔↕↖↗↘↙⇐⇑⇒⇓⇔➔➢↩↪"], ["Punctuation", "–—…•·‘’“”«»‹›¿¡§¶†‡©®™№ªº"], ["Letters", "ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØŒÙÚÛÜÝßàáâãäåæçèéêëìíîïñòóôõöøœùúûüýÿ"], ["Shapes", "■□▪▫▲△▼▽◆◇○●◦★☆✓✔✗✘☐☑☒♠♣♥♦☀☎✉✂"], ["Numbers", "¹²³⁴⁵⁶⁷⁸⁹⁰₁₂₃₄₅₆₇₈₉₀¼½¾⅓⅔⅛⅜⅝⅞"]];
function Symbol_() {
  const [k, setK] = useState(0);
  const [at, setAt] = useState("");
  return (
    <Dialog modeless title="Symbol" width={430} buttons={<><Btn primary disabled={!at} onClick={() => x({ type: "insertText", text: at } as any)}>Insert</Btn><Btn onClick={closeDialog}>Close</Btn></>} onOk={() => at && x({ type: "insertText", text: at } as any)}>
      <Field label="Group" wide><Pick value={String(k)} options={SETS.map(([n], i) => [String(i), n] as const)} onChange={(v) => setK(Number(v))} /></Field>
      <div className="sym-grid big">{[...SETS[k][1]].map((s) => <button key={s} type="button" className={at === s ? "on" : ""} aria-pressed={at === s} title={`U+${s.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`} onClick={() => setAt(s)} onDoubleClick={() => x({ type: "insertText", text: s } as any)}>{s}</button>)}</div>
    </Dialog>
  );
}
function DateDlg() {
  const d = new Date();
  const L = (o: Intl.DateTimeFormatOptions, l = "en-GB") => d.toLocaleString(l, o);
  const list: [string, string][] = [
    [L({ day: "numeric", month: "long", year: "numeric" }), "d MMMM yyyy"],
    [L({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), "dddd, d MMMM yyyy"],
    [L({ month: "long", day: "numeric", year: "numeric" }, "en-US"), "MMMM d, yyyy"],
    [L({ day: "2-digit", month: "2-digit", year: "numeric" }), "dd/MM/yyyy"],
    [d.toLocaleDateString("sv-SE"), "yyyy-MM-dd"],
    [L({ day: "numeric", month: "short", year: "2-digit" }), "d MMM yy"],
    [L({ month: "long", year: "numeric" }), "MMMM yyyy"],
    [L({ hour: "2-digit", minute: "2-digit", hour12: false }), "HH:mm"],
    [L({ hour: "numeric", minute: "2-digit", hour12: true }, "en-US"), "h:mm am/pm"],
  ];
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const put = ok(() => (auto ? c.deep(f.insertField(`DATE \\@ "${list[i][1]}"`, list[i][0])) : x({ type: "insertText", text: list[i][0] } as any)));
  return (
    <Dialog title="Date and Time" width={360} onOk={put} buttons={<OkCancel ok="Insert" />}>
      <div className="listbox" role="listbox" tabIndex={0} aria-label="Format" onKeyDown={(e) => { const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (n) (e.preventDefault(), setI((i + n + list.length) % list.length)); }}>{list.map(([t], k) => <div key={k} role="option" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => setI(k)} onDoubleClick={put}>{t}</div>)}</div>
      <Check label="Update automatically" hint="The date changes to today's each time the fields are updated." value={auto} onChange={setAuto} />
    </Dialog>
  );
}
function Equation() {
  const [t, setT] = useState("");
  return (
    <Dialog title="Equation" width={480} onOk={ok(() => c.deep(f.insertEquation(t)))} buttons={<OkCancel ok="Insert" disabled={!t.trim()} />}>
      <Field label="Type the equation" wide hint="For example: x = (-b +- sqrt(b^2 - 4a c))/(2a), sum_(i=1)^n x_i, alpha, <=, ->"><input value={t} autoFocus onChange={(e) => setT(e.target.value)} /></Field>
    </Dialog>
  );
}
function Caption() {
  const t = !!ed().snapshot().table;
  const [l, setL] = useState(t ? "Table" : "Figure");
  const [w, setW] = useState("");
  const [above, setAbove] = useState(t);
  return (
    <Dialog title="Caption" width={420} onOk={ok(() => c.deep(f.insertCaption(l, w.trim(), above)))} buttons={<OkCancel ok="Insert" />}>
      <Field label="Label" wide><Pick value={l} options={[["Figure", "Figure"], ["Table", "Table"], ["Equation", "Equation"]]} onChange={setL} /></Field>
      <Field label="Caption text" wide><input value={w} autoFocus onChange={(e) => setW(e.target.value)} /></Field>
      <Field label="Position" wide><Pick value={above ? "a" : "b"} options={[["a", "Above the item"], ["b", "Below the item"]]} onChange={(v) => setAbove(v === "a")} /></Field>
    </Dialog>
  );
}
function CrossRef() {
  const [all, setAll] = useState<f.RefTarget[] | null>(null);
  const [kind, setKind] = useState("heading");
  const [show, setShow] = useState<"text" | "page" | "label">("text");
  const [i, setI] = useState(0);
  useEffect(() => void readPkg().then((p) => { const t = f.referenceTargets(p); setAll(t); setKind(t[0]?.kind ?? "heading"); }).catch(fail), []);
  const list = (all ?? []).filter((t) => t.kind === kind);
  return (
    <Dialog title="Cross-reference" width={470} onOk={ok(() => c.deep(f.crossReference(list[i], show)))} buttons={<OkCancel ok="Insert" disabled={!list[i]} />}>
      <div className="grid2">
        <Field label="Refer to"><Pick value={kind} options={[["heading", "Heading"], ["caption", "Figure, table or equation"], ["bookmark", "Bookmark"]]} onChange={(v) => (setKind(v), setI(0), v !== "caption" && show === "label" && setShow("text"))} /></Field>
        <Field label="Insert"><Pick value={show} options={kind === "caption" ? [["text", "Entire caption"], ["label", "Only label and number"], ["page", "Page number"]] : [["text", "Text"], ["page", "Page number"]]} onChange={setShow} /></Field>
      </div>
      <div className="listbox" role="listbox" tabIndex={0} aria-label="For which">{list.map((t, k) => <div key={k} role="option" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => setI(k)}>{t.text}</div>)}{all && !list.length && <p className="empty">{kind === "heading" ? "There are no headings in this document. Give a line a Heading style first." : kind === "caption" ? "There are no captions in this document. Add one with Insert Caption first." : "There are no bookmarks in this document. Add one with Insert, Bookmark first."}</p>}</div>
    </Dialog>
  );
}
// ---- layout ----
function Columns() {
  const [n, setN] = useState(2);
  const [line, setLine] = useState(false);
  const [gap, setGap] = useState(1.25);
  return (
    <Dialog title="Columns" width={330} onOk={ok(() => c.deep(f.columns(n, { line, gapCm: gap })))} buttons={<OkCancel disabled={!(n >= 1 && n <= 12)} />}>
      <Field label="Number of columns"><input type="number" min={1} max={12} value={n} onChange={(e) => setN(Number(e.target.value))} /></Field>
      <Field label="Space between (cm)"><input type="number" step={0.25} min={0} value={gap} onChange={(e) => setGap(Number(e.target.value))} /></Field>
      <Check label="Line between columns" value={line} onChange={setLine} />
    </Dialog>
  );
}
function Borders({ tab: first = "para" }: { tab?: string }) {
  const [tab, setTab] = useState(first);
  const [st, setSt] = useState("single");
  const [w, setW] = useState("4");
  const [col, setCol] = useState<string | null>(null);
  const [set_, setSet] = useState("box");
  const [fill, setFill] = useState<string | null>(null);
  const css = { single: "solid", double: "double", dotted: "dotted", dashed: "dashed", triple: "double", wave: "solid" }[st] ?? "solid";
  return (
    <Dialog title="Borders and Shading" width={460} onOk={ok(() => {
      const o = { style: st, size: Number(w) / 8, color: col ?? "auto" };
      if (tab === "shade") return c.deep(f.shading(fill));
      if (tab === "page") return c.deep(f.pageBorders(set_ === "none" ? null : { ...o, color: col ?? "#000000" }));
      c.deep(f.paragraphBorders(set_ === "none" ? "none" : set_ === "all" ? ["top", "bottom", "left", "right", "between"] : ["top", "bottom", "left", "right"], { ...o, color: col ?? undefined }));
    })} buttons={<OkCancel />}>
      <div className="dlg-tabs" role="tablist">{[["para", "Borders"], ["page", "Page border"], ["shade", "Shading"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "shade" ? <Field label="Fill" wide><Colour label="Fill" none="No colour" value={fill} onChange={setFill} /></Field> : <div className="grid2">
        <div>
          <Field label="Setting" wide><Pick value={set_} options={tab === "page" ? [["none", "None"], ["box", "Box"]] : [["none", "None"], ["box", "Box"], ["all", "Box, and between paragraphs"]]} onChange={setSet} /></Field>
          <Field label="Style" wide><Pick value={st} options={[["single", "Solid"], ["double", "Double"], ["dotted", "Dotted"], ["dashed", "Dashed"], ["triple", "Triple"]]} onChange={setSt} /></Field>
          <Field label="Width" wide><Pick value={w} options={[["2", "¼ pt"], ["4", "½ pt"], ["8", "1 pt"], ["12", "1½ pt"], ["18", "2¼ pt"], ["24", "3 pt"], ["36", "4½ pt"]]} onChange={setW} /></Field>
          <Field label="Colour" wide><Colour label="Colour" value={col} onChange={setCol} /></Field>
        </div>
        <Part title="Preview"><div className="bord-eg"><div style={{ border: set_ === "none" ? "none" : `${Math.max(css === "double" ? 3 : 1, Number(w) / 6)}px ${css} ${col ?? "#000"}` }}><i /><i /><i /></div></div></Part>
      </div>}
      {tab !== "page" && <p className="muted">Applies to the selected paragraphs.</p>}
      {tab === "page" && <p className="muted">Applies to every page.</p>}
    </Dialog>
  );
}
function Zoom() {
  const now = Math.round(ed().getZoom() * 100);
  const [v, setV] = useState(String(now));
  const [w, setW] = useState<string>("n");
  const n = Number(v);
  return (
    <Dialog title="Zoom" width={330} onOk={ok(() => (w === "n" ? c.zoom(n / 100) : c.zoomTo(w as any)))} buttons={<OkCancel disabled={w === "n" && !(n >= 10 && n <= 500)} />}>
      <div className="radios">
        {["200", "100", "75"].map((q) => <label key={q}><input type="radio" name="z" checked={w === "n" && v === q} onChange={() => (setW("n"), setV(q))} /> {q}%</label>)}
        <label><input type="radio" name="z" checked={w === "width"} onChange={() => setW("width")} /> Page width</label>
        <label><input type="radio" name="z" checked={w === "page"} onChange={() => setW("page")} /> Whole page</label>
      </div>
      <Field label="Percent"><input type="number" min={10} max={500} value={v} onChange={(e) => (setV(e.target.value), setW("n"))} /></Field>
    </Dialog>
  );
}
// ---- counting, spelling ----
export function counts(text: string[]) {
  const all = text.join("\n");
  // the same rule as Word: runs between spaces; each Chinese or Japanese character is a word
  const cjk = (all.match(/[\u3040-\u30ff\u3400-\u9fff]/g) ?? []).length;
  const words = (all.replace(/[\u3040-\u30ff\u3400-\u9fff]/g, " ").replace(/\ufffc/g, " ").match(/\S+/g) ?? []).length + cjk;
  const chars = all.replace(/[\n\ufffc]/g, "");
  return { words, chars: [...chars.replace(/\s/g, "")].length, spaces: [...chars].length, paras: text.filter((t) => t.trim()).length };
}
function Count() {
  const sel = c.selectedText();
  const n = counts(sel ? sel.split("\n") : ed().getParagraphs({ fields: "result" }).map((p) => p.text));
  const rows: [string, number][] = [...(sel ? [] : [["Pages", ed().getTotalPages()] as [string, number]]), ["Words", n.words], ["Characters (no spaces)", n.chars], ["Characters (with spaces)", n.spaces], ["Paragraphs", n.paras]];
  return (
    <Dialog title="Word Count" width={320} buttons={<Btn primary onClick={closeDialog}>Close</Btn>} onOk={closeDialog}>
      <p className="muted">{sel ? "In the selected text" : "In the whole document, not counting headers, footers and notes"}</p>
      <table className="facts"><tbody>{rows.map(([l, v]) => <tr key={l}><th scope="row">{l}</th><td>{v.toLocaleString("en-US")}</td></tr>)}</tbody></table>
    </Dialog>
  );
}
function Spelling() {
  const [m, setM] = useState<Miss | null | undefined>();
  const [list, setList] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [to, setTo] = useState("");
  const load = async (from?: { blockId: string; offset: number }) => {
    const q = await nextMiss(from);
    setM(q);
    if (!q) return;
    ed().selectMatch({ blockId: q.blockId, start: q.start, length: q.length } as any);
    ed().scrollToBlock(q.blockId, { block: "centerIfNeeded" });
    const s = await suggest(q.word);
    setList(s);
    setI(0);
    setTo(s[0] ?? q.word);
  };
  useEffect(() => void load(), []);
  const text = m && ed().getParagraphs().find((p) => p.blockId === m.blockId)?.text;
  const after = (len: number) => load({ blockId: m!.blockId, offset: m!.start + len });
  const fix = (w: string) => (x({ type: "replaceMatch", match: { blockId: m!.blockId, start: m!.start, length: m!.length } as any, text: w }), void after(w.length));
  const seen = useRef(new Set<string>());
  const skip = () => {
    // once round the document is enough
    const k = `${m!.blockId}:${m!.start}`;
    if (seen.current.has(k)) return setM(null);
    seen.current.add(k);
    void after(m!.length);
  };
  if (m === null) return <Dialog title="Spelling" width={360} onOk={closeDialog} buttons={<Btn primary onClick={closeDialog}>Close</Btn>}><p className="lead">The spelling check is complete.</p></Dialog>;
  return (
    <Dialog modeless title="Spelling" width={470} onOk={() => m && fix(to)} buttons={<Btn onClick={closeDialog}>Close</Btn>}>
      {m && <div className="spell">
        <div>
          <span className="lbl">Not in the dictionary</span>
          <div className="spell-text">{text!.slice(Math.max(0, m.start - 60), m.start)}<b>{m.word}</b>{text!.slice(m.start + m.length, m.start + m.length + 80)}</div>
          <Field label="Change to" wide><input value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <span className="lbl">Suggestions</span>
          <div className="listbox short" role="listbox" aria-label="Suggestions" tabIndex={0}>{list.map((s, k) => <div key={s} role="option" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => (setI(k), setTo(s))} onDoubleClick={() => fix(s)}>{s}</div>)}{!list.length && <p className="empty">No suggestions.</p>}</div>
        </div>
        <div className="col">
          <Btn onClick={skip}>Ignore once</Btn>
          <Btn onClick={() => (ignoreAll(m.word), void after(m.length))}>Ignore all</Btn>
          <Btn onClick={() => (addWord(m.word), void after(m.length))}>Add to dictionary</Btn>
          <Btn primary submit disabled={!to}>Change</Btn>
          <Btn disabled={!to} onClick={() => { for (const q of [...allMisses(m.word)].reverse()) x({ type: "replaceMatch", match: { blockId: q.blockId, start: q.start, length: q.length } as any, text: to }); void load(); }}>Change all</Btn>
        </div>
      </div>}
    </Dialog>
  );
}
// ---- tables ----
function Sort() {
  const t = ed().snapshot().table;
  const [by, setBy] = useState<"text" | "number" | "date">("text");
  const [desc, setDesc] = useState("a");
  const [header, setHeader] = useState(!!t);
  const [col, setCol] = useState(t?.columnIndex ?? 0);
  return (
    <Dialog title={t ? "Sort" : "Sort Text"} width={380} onOk={ok(() => c.deep(f.sort({ by, desc: desc === "d", header, column: col })))} buttons={<OkCancel ok="Sort" />}>
      {t && <Field label="Sort by" wide><Pick value={String(col)} options={Array.from({ length: t.columns }, (_, i) => [String(i), `Column ${i + 1}`] as const)} onChange={(v) => setCol(Number(v))} /></Field>}
      <Field label="Type" wide><Pick value={by} options={[["text", "Text"], ["number", "Number"], ["date", "Date"]]} onChange={setBy} /></Field>
      <Field label="Order" wide><Pick value={desc} options={[["a", "Ascending"], ["d", "Descending"]]} onChange={setDesc} /></Field>
      <Check label={t ? "The first row is a header" : "The first paragraph is a header"} value={header} onChange={setHeader} />
    </Dialog>
  );
}
function CellSize() {
  const [h, setH] = useState("");
  const [w, setW] = useState("");
  const n = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : null);
  const bad = [n(h), n(w)].some((v) => v !== null && !(v > 0 && v < 56));
  return (
    <Dialog title="Cell Size" width={330} onOk={ok(() => c.deep(f.cellSize({ height: n(h), width: n(w) })))} buttons={<OkCancel disabled={bad || (!h && !w)} />}>
      <Field label="Row height (cm)"><input value={h} inputMode="decimal" onChange={(e) => setH(e.target.value)} /></Field>
      <Field label="Column width (cm)" hint="Leave a box empty to keep that size as it is."><input value={w} inputMode="decimal" onChange={(e) => setW(e.target.value)} /></Field>
    </Dialog>
  );
}
function TableProps() {
  const [w, setW] = useState("");
  const [u, setU] = useState("pct");
  const [j, setJ] = useState("left");
  return (
    <Dialog title="Table Properties" width={380} onOk={ok(() => x({ type: "setTableProperties", justification: j as any, ...(w ? { width: u === "pct" ? Math.round(Number(w) * 50) : Math.round(Number(w) * 567), widthType: u } : {}) }))} buttons={<OkCancel />}>
      <Field label="Alignment" wide><Pick value={j} options={[["left", "Left"], ["center", "Centre"], ["right", "Right"]]} onChange={setJ} /></Field>
      <div className="grid2"><Field label="Preferred width" hint="Leave empty to keep it."><input value={w} inputMode="decimal" onChange={(e) => setW(e.target.value)} /></Field><Field label="Measured in"><Pick value={u} options={[["pct", "Percent of the page"], ["dxa", "Centimetres"]]} onChange={setU} /></Field></div>
    </Dialog>
  );
}
function DeleteCells() {
  const [v, setV] = useState("left");
  const run = { left: () => x({ type: "deleteCells", shift: "left" }), up: () => x({ type: "deleteCells", shift: "up" }), row: () => x({ type: "deleteRow" }), col: () => x({ type: "deleteColumn" }) } as Record<string, () => boolean>;
  return (
    <Dialog title="Delete Cells" width={300} onOk={ok(() => run[v]())} buttons={<OkCancel ok="Delete" />}>
      <div className="radios">{[["left", "Shift cells left"], ["up", "Shift cells up"], ["row", "Delete entire row"], ["col", "Delete entire column"]].map(([k, l]) => <label key={k}><input type="radio" name="d" checked={v === k} onChange={() => setV(k)} /> {l}</label>)}</div>
    </Dialog>
  );
}
const SEPS = [["\t", "Tabs"], [",", "Commas"], [";", "Semicolons"], ["|", "Vertical bars"]] as const;
function ToText() {
  const [s, setS] = useState("\t");
  return <Dialog title="Convert Table to Text" width={330} onOk={ok(() => c.deep(f.tableToText(s)))} buttons={<OkCancel ok="Convert" />}><Field label="Separate text with" wide><Pick value={s} options={SEPS as any} onChange={setS} /></Field></Dialog>;
}
function ToTable() {
  const t = c.selectedText();
  const [s, setS] = useState<string>(SEPS.map(([k]) => k as string).find((k) => t.includes(k)) ?? "\t");
  const n = Math.max(1, ...t.split("\n").map((l) => l.split(s).length));
  return <Dialog title="Convert Text to Table" width={350} onOk={ok(() => c.deep(f.textToTable(s)))} buttons={<OkCancel ok="Convert" disabled={!t} />}><Field label="Text is separated by" wide><Pick value={s} options={SEPS as any} onChange={setS} /></Field><p className="muted">{t ? `Makes ${n} ${n === 1 ? "column" : "columns"} and ${t.split("\n").length} ${t.includes("\n") ? "rows" : "row"}.` : "Select the text to turn into a table first."}</p></Dialog>;
}
function Formula() {
  const [v, setV] = useState("=SUM(ABOVE)");
  const [n, setN] = useState("#,##0.00");
  return <Dialog title="Formula" width={400} onOk={ok(() => c.deep(f.formula(v, n)))} buttons={<OkCancel disabled={!/^=./.test(v)} />}><Field label="Formula" wide hint="SUM, AVERAGE, COUNT, MIN, MAX or PRODUCT of ABOVE, LEFT or cells such as B2:B5"><input value={v} autoFocus onChange={(e) => setV(e.target.value)} /></Field><Field label="Number format" wide><Pick value={n} options={[["", "As it is"], ["#,##0", "1,234"], ["#,##0.00", "1,234.50"], ["0%", "12%"], ["0.0%", "12.3%"]]} onChange={setN} /></Field></Dialog>;
}
// ---- styles, comments, AI ----
function StyleDlg({ id }: { id?: string }) {
  const m = ed().snapshot().formatting ?? {};
  const [s, setS] = useState<f.StyleSpec>({ name: "", based: m.styleId ?? "Normal", font: m.fontFamily, size: m.fontSizePt, bold: !!m.bold, italic: !!m.italic, color: m.color && (m.color as any).kind === "hex" ? `#${(m.color as any).value}` : null, align: m.alignment === "both" ? "justify" : (m.alignment ?? "left"), before: m.spaceBeforePt, after: m.spaceAfterPt, line: m.lineSpacing?.rule === "multiple" ? m.lineSpacing.value : undefined });
  useEffect(() => void (id && f.readStyle(id).then(setS).catch(fail)), [id]);
  const p = (q: Partial<f.StyleSpec>) => setS({ ...s, ...q });
  const n = (v: string) => (v === "" ? undefined : Number(v));
  return (
    <Dialog title={id ? "Modify Style" : "New Style"} width={470} onOk={ok(() => c.deep(f.saveStyle({ ...s, id }).then((done) => done && !id && c.style(s.name.replace(/[^\p{L}\p{N}]/gu, "")))))} buttons={<OkCancel disabled={!s.name.trim()} />}>
      <Field label="Name" wide><input value={s.name} disabled={!!id} autoFocus={!id} onChange={(e) => p({ name: e.target.value })} /></Field>
      <div className="grid3">
        <Field label="Font"><input list="fonts2" value={s.font ?? ""} onChange={(e) => p({ font: e.target.value })} /><datalist id="fonts2">{ed().getAvailableFonts().map((o) => <option key={o} value={o} />)}</datalist></Field>
        <Field label="Size"><input type="number" step={0.5} min={1} value={s.size ?? ""} onChange={(e) => p({ size: n(e.target.value) })} /></Field>
        <Field label="Colour"><Colour label="Colour" value={s.color ?? null} onChange={(v) => p({ color: v })} /></Field>
        <Field label="Alignment"><Pick value={s.align ?? "left"} options={[["left", "Left"], ["center", "Centre"], ["right", "Right"], ["justify", "Justified"]]} onChange={(v) => p({ align: v })} /></Field>
        <Field label="Space before (pt)"><input type="number" min={0} value={s.before ?? ""} onChange={(e) => p({ before: n(e.target.value) })} /></Field>
        <Field label="Space after (pt)"><input type="number" min={0} value={s.after ?? ""} onChange={(e) => p({ after: n(e.target.value) })} /></Field>
        <Field label="Line spacing"><input type="number" step={0.05} min={0.5} value={s.line ?? ""} onChange={(e) => p({ line: n(e.target.value) })} /></Field>
        <Check label="Bold" value={s.bold} onChange={(v) => p({ bold: v })} />
        <Check label="Italic" value={s.italic} onChange={(v) => p({ italic: v })} />
      </div>
      <Part title="Preview"><div className="font-eg" style={{ fontFamily: `"${s.font}"`, fontSize: Math.min(40, (s.size ?? 11) * 1.33), fontWeight: s.bold ? 700 : 400, fontStyle: s.italic ? "italic" : undefined, color: s.color ?? undefined, textAlign: s.align as any }}>{s.name || "Sample"}</div></Part>
      <p className="muted">{id ? "Everything in this document with this style changes." : "Based on the selected text. It is saved in this document."}</p>
    </Dialog>
  );
}
function Comment() {
  const [t, setT] = useState("");
  return (
    <Dialog title="New Comment" width={420} onOk={ok(() => { const r = ed().addComment(t.trim(), app().settings.userName || "Author"); if (!r.ok) notify("warn", "A comment can't be added here."); })} buttons={<OkCancel ok="Add comment" disabled={!t.trim()} />}>
      <p className="quote">{c.selectedText().slice(0, 160)}</p>
      <textarea rows={4} autoFocus aria-label="Comment" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.ctrlKey && e.currentTarget.form?.requestSubmit()} />
    </Dialog>
  );
}
function AskAi() {
  const [t, setT] = useState("");
  return (
    <Dialog title={`Ask ${aiName()}`} width={470} onOk={ok(() => runOnSelection(t.trim(), t.trim()))} buttons={<OkCancel ok="Start" disabled={!t.trim()} />}>
      <p className="quote">{c.selectedText().slice(0, 220)}</p>
      <textarea rows={3} autoFocus aria-label="What to do with the selected text" placeholder="For example: turn this into a table" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), t.trim() && e.currentTarget.form?.requestSubmit()); }} />
      <p className="muted">The answer replaces the selected text. Undo brings it back.</p>
    </Dialog>
  );
}
// ---- options ----
export async function checkAi(k: "claude" | "codex") {
  const { set } = await import("../app/state");
  set({ ai: { ...app().ai, [k]: "checking" } });
  const s = await call<AiStatus>("aiStatus", k).catch((e) => ({ provider: k, found: false, path: null, version: null, signedIn: false, detail: String(e.message) }));
  set({ ai: { ...app().ai, [k]: s } });
}
function Provider({ k }: { k: "claude" | "codex" }) {
  const s = useApp((q) => q.settings);
  const a = useApp((q) => q.ai[k]);
  useEffect(() => void checkAi(k), [k, s.claudePath, s.codexPath]);
  const st = a === "checking" || !a ? null : a;
  return (
    <div className={`ai-card${s.provider === k ? " on" : ""}`}>
      <label className="check"><input type="radio" name="prov" checked={s.provider === k} onChange={() => setSetting({ provider: k })} /><span><b>{aiName(k)}</b><small>{k === "claude" ? "Claude Code, by Anthropic" : "Codex, by OpenAI"}</small></span></label>
      <p className={`ai-state ${!st ? "" : st.signedIn ? "good" : "bad"}`}>{!st ? "Checking…" : st.signedIn ? `✓ Connected${st.version ? `, version ${st.version}` : ""}` : st.found ? "✕ Not signed in" : "✕ Not found on this computer"}</p>
      {st && !st.signedIn && <p className="muted">{st.detail}</p>}
      <div className="row">
        {st?.found && !st.signedIn && <Btn onClick={() => call("aiSignIn", k).then(() => notify("info", "Sign in in the window that opened, then choose Check again.")).catch(fail)}>Sign in</Btn>}
        <Btn onClick={() => void checkAi(k)}>Check again</Btn>
        <Btn onClick={() => call("pickTool").then((p) => p && setSetting({ [`${k}Path`]: p })).catch(fail)}>Choose the program…</Btn>
      </div>
      {k === "claude" ? <Field label="Model"><Pick value={s.claudeModel} options={[["opus", "Opus (best writing)"], ["sonnet", "Sonnet (faster)"], ["haiku", "Haiku (fastest)"], ["fable", "Fable"]]} onChange={(v) => setSetting({ claudeModel: v })} /></Field> : <Field label="Model" hint="Leave empty for the one Codex uses."><input defaultValue={s.codexModel} onBlur={(e) => setSetting({ codexModel: e.target.value.trim() })} /></Field>}
    </div>
  );
}
function Options({ tab: first = "general" }: { tab?: string }) {
  const [tab, setTab] = useState(first);
  const s = useApp((q) => q.settings);
  const T: [string, string][] = [["general", "General"], ["ai", "AI"], ["proof", "Proofing"]];
  return (
    <Dialog title="Kword Options" width={640} onOk={closeDialog} buttons={<Btn primary onClick={closeDialog}>Close</Btn>}>
      <div className="opts">
        <div className="opts-nav" role="tablist" aria-orientation="vertical">{T.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
        <div className="opts-body">
          {tab === "general" && <>
            <Field label="Your name" wide hint="Shown on your comments and tracked changes."><input defaultValue={s.userName} onBlur={(e) => (setSetting({ userName: e.target.value.trim() }), ed().setAuthor(e.target.value.trim() || undefined))} /></Field>
            <Field label="Colour scheme" wide><Pick value={s.theme} options={[["blue", "Blue"], ["silver", "Silver"], ["black", "Black"]]} onChange={(v) => setSetting({ theme: v })} /></Field>
            <Field label="Measure in" wide><Pick value={s.unit} options={[["cm", "Centimetres"], ["inch", "Inches"]]} onChange={(v) => setSetting({ unit: v })} /></Field>
            <Field label="Markdown files open in" wide hint="The look on the page only: the file stays plain text. One file can have another look: Design, Markdown Style."><Pick value={s.mdStyle} options={MD_STYLES.map((q) => [q.name, q.name] as [string, string])} onChange={(v) => setSetting({ mdStyle: v })} /></Field>
            <Check label="Show the Quick Access Toolbar below the ribbon" value={s.qatBelow} onChange={(v) => setSetting({ qatBelow: v })} />
            <Part title="Safety copies"><p className="muted">The version of a file from before Kword first changed it is kept, for the last 40 files.</p><Btn onClick={() => void call("openBackups")}>Open the backups folder</Btn></Part>
          </>}
          {tab === "ai" && <>
            <div className="grid2"><Provider k="claude" /><Provider k="codex" /></div>
            <Field label="Thinking" wide><Pick value={s.effort} options={[["", "Standard"], ["low", "Less (faster)"], ["high", "More (slower, for hard questions)"]]} onChange={(v) => setSetting({ effort: v })} /></Field>
            <Check label="Start an instruction as soon as its } is typed" value={s.live} onChange={(v) => setSetting({ live: v })} />
            <Check label="Let the AI search the web" value={s.web} onChange={(v) => setSetting({ web: v })} />
            <Check label="Let the AI read files in the document's folder (Claude only)" hint="Off: the AI sees only this document. On: it can read the files in the same folder and the folders inside it." value={s.readFolder} onChange={(v) => setSetting({ readFolder: v })} />
            <Check label="Mark what the AI writes as tracked changes" value={s.trackAi} onChange={(v) => setSetting({ trackAi: v })} />
            <p className="muted">Each instruction sends the whole document to the AI you chose, through your own signed-in account. Kword keeps no password or key.</p>
          </>}
          {tab === "proof" && <>
            <Check label="Check spelling as you type" value={s.spelling} onChange={(v) => (setSetting({ spelling: v }), recheck())} />
            <Field label="Languages" wide><div className="row"><span>{langLabel()}</span><Btn onClick={() => openDialog("languages")}>Spelling languages…</Btn></div></Field>
            <Check label="Correct common typing mistakes as you type" hint="Also capitals at the start of sentences, web addresses as links, and lists from 1. or *" value={s.autocorrect} onChange={(v) => setSetting({ autocorrect: v })} />
            <Check label="Use curly quotation marks" value={s.smartQuotes} onChange={(v) => setSetting({ smartQuotes: v })} />
            <Part title={`Your dictionary (${s.dictionary.length})`}><div className="listbox short">{s.dictionary.map((w) => <div key={w} className="word">{w}<button type="button" aria-label={`Remove ${w}`} title="Remove" onClick={() => (setSetting({ dictionary: s.dictionary.filter((q) => q !== w) }), recheck())}>✕</button></div>)}{!s.dictionary.length && <p className="empty">Words you add from the spelling menu appear here.</p>}</div></Part>
          </>}
        </div>
      </div>
    </Dialog>
  );
}
function About({ version }: { version: string }) {
  return <Dialog title="About Kword" width={400} onOk={closeDialog} buttons={<Btn primary onClick={closeDialog}>Close</Btn>}><p className="lead">Kword {version}</p><p className="muted">A word processor that writes together with your AI. Built on the docx-editor.dev engine (Apache 2.0) and Electron. Not connected with Microsoft.</p></Dialog>;
}
const KEYS: [string, [string, string][]][] = [["AI", [["{ instruction }", "Ask the AI; it starts at the closing brace"], ["Ctrl+Shift+Space", "Put { } at the caret"]]], ["File", [["Ctrl+N", "New document"], ["Ctrl+O", "Open"], ["Ctrl+S", "Save"], ["F12", "Save As"], ["Ctrl+P", "Print"], ["Ctrl+F2", "Print Preview"], ["Ctrl+W", "Close"]]], ["Edit", [["Ctrl+Z", "Undo; an AI answer goes in one step"], ["Ctrl+Y", "Redo"], ["Ctrl+F", "Find"], ["Ctrl+H", "Replace"], ["Ctrl+G", "Go to page"], ["Ctrl+Shift+V", "Paste text only"], ["Ctrl+K", "Hyperlink"], ["F7", "Spelling"], ["F9", "Update fields"]]], ["Text", [["Ctrl+B, I, U", "Bold, italic, underline"], ["Ctrl+D", "Font"], ["Ctrl+] and Ctrl+[", "One point larger or smaller"], ["Ctrl+Space", "Clear formatting"], ["Shift+F3", "Change case"], ["Ctrl+Shift+K", "Small caps"]]], ["Paragraph", [["Ctrl+L, E, R, J", "Left, centre, right, justify"], ["Ctrl+1, 2, 5", "Single, double, 1.5 spacing"], ["Ctrl+0", "Add or remove space before"], ["Ctrl+M", "Indent"], ["Ctrl+Alt+1, 2, 3", "Heading 1, 2, 3"], ["Ctrl+Shift+N", "Normal style"]]], ["Review", [["Ctrl+Shift+E", "Track Changes"], ["Ctrl+Alt+M", "New comment"], ["Ctrl+Alt+F", "Footnote"]]], ["Ribbon", [["Alt or F10", "Show the key for each button"], ["Ctrl+F1", "Hide or show the ribbon"]]]];
function Keys() {
  return <Dialog title="Keyboard Shortcuts" width={620} onOk={closeDialog} buttons={<Btn primary onClick={closeDialog}>Close</Btn>}><div className="keys">{KEYS.map(([h, l]) => <section key={h}><h3>{h}</h3><table><tbody>{l.map(([k, t]) => <tr key={k}><th scope="row">{k}</th><td>{t}</td></tr>)}</tbody></table></section>)}</div></Dialog>;
}
function Recover({ list, open }: { list: { id: string; name: string; at: number }[]; open: (id: string, first: boolean) => void }) {
  return (
    <Dialog title="Document Recovery" width={460} onOk={closeDialog} buttons={<Btn onClick={closeDialog}>Decide later</Btn>}>
      <p className="lead">Kword closed before these documents were saved.</p>
      <div className="listbox">{list.map((r, i) => <Rec key={r.id} r={r} open={() => (closeDialog(), open(r.id, i === 0))} />)}</div>
    </Dialog>
  );
}
function Rec({ r, open }: { r: { id: string; name: string; at: number }; open: () => void }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return <div className="rec"><span><b>{r.name}</b><small>{new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</small></span><Btn primary onClick={open}>Open</Btn><Btn danger onClick={() => void ask({ title: "Delete the recovered copy", text: `Delete the recovered copy of ${r.name}?`, detail: "It can't be brought back.", buttons: [{ id: "del", label: "Delete it", danger: true }, { id: "", label: "Keep it", primary: true }] }).then((a) => void (a === "del" && call("discardRecovery", r.id).then(() => setGone(true))))}>Delete</Btn></div>;
}
const OWN: Record<string, any> = { ...MAILINGS, ask: Ask, find: Find, font: Font, table: TableDlg, link: Link, symbol: Symbol_, date: DateDlg, equation: Equation, caption: Caption, crossref: CrossRef, chart: ChartDlg, design: DesignDlg, languages: Languages, columns: Columns, borders: Borders, zoom: Zoom, count: Count, spelling: Spelling, sort: Sort, cellSize: CellSize, tableProps: TableProps, deleteCells: DeleteCells, toText: ToText, toTable: ToTable, formula: Formula, style: StyleDlg, comment: Comment, askAi: AskAi, options: Options, about: About, keys: Keys, recover: Recover };
