// The window around the page: Office button, Quick Access Toolbar, ribbon, notices, status bar.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { app, call, dismiss, ed, hasEditor, openDialog, set, setSetting, useApp } from "../app/state";
import * as c from "../app/commands";
import * as files from "../app/files";
import { active, aiName, useJobs } from "../ai/engine";
import { redo, undo, undoList, undoMany } from "../app/undo";
import { langLabel, missCount } from "../spell/spell";
import { RibbonBody, Small } from "./controls";
import { counts } from "./dialogs";
import { Icon } from "./icons";
import { KeyTips } from "./keys";
import { closePopups, openPopup, showMenu } from "./popup";
import { buildTabs, spelling } from "./tabs";
import { languageMenu } from "./languages";

// ---- Office button -------------------------------------------------------------------------------
function OfficeMenu({ version }: { version: string }) {
  const recent = useApp((s) => s.settings.recent);
  const [sub, setSub] = useState<"" | "as" | "print" | "send">("");
  const go = (fn: () => unknown) => () => (closePopups(), void fn());
  const row = (icon: string, label: string, fn: () => unknown, key = "", more?: "as" | "print" | "send") => (
    <button type="button" className={`off-row${sub && more === sub ? " on" : ""}`} onMouseEnter={() => setSub(more ?? "")} onFocus={() => setSub(more ?? "")} onClick={go(fn)}>
      <Icon name={icon} size={26} />
      <span>{label}</span>
      <kbd>{key}</kbd>
      {more && <i className="arr">▸</i>}
    </button>
  );
  const big = (icon: string, title: string, text: string, fn: () => unknown) => (
    <button type="button" className="off-big" onClick={go(fn)}>
      <Icon name={icon} size={26} />
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
    </button>
  );
  return (
    <div className="office">
      <div className="off-main">
        <div className="off-left">
          {row("new", "New", () => call("newWindow"), "Ctrl+N")}
          {row("folder-open", "Open", files.open, "Ctrl+O")}
          {row("save", "Save", files.save, "Ctrl+S")}
          {row("save-as", "Save As", () => files.saveAs(), "F12", "as")}
          <div className="menu-sep" />
          {row("print", "Print", files.print, "Ctrl+P", "print")}
          {row("email", "Send", () => files.email("docx"), "", "send")}
          {row("word-count", "Word Count", () => openDialog("count"))}
          <div className="menu-sep" />
          {row("close", "Close", files.closeWindow, "Ctrl+W")}
        </div>
        <div className="off-right" onMouseEnter={() => {}}>
          {sub === "as" ? (
            <>
              <h3>Save a copy of the document</h3>
              {big("save", "Word document", "The usual format (.docx). Keeps everything.", () => files.saveAs("docx"))}
              {big("save", "Markdown", "Plain text with simple marks (.md).", () => files.saveAs("md"))}
              {big("save", "Plain text", "The words only (.txt).", () => files.saveAs("txt"))}
              {big("save-pdf", "PDF", "To send or print. Looks the same everywhere.", files.savePdf)}
            </>
          ) : sub === "print" ? (
            <>
              <h3>Print the document</h3>
              {big("print", "Print", "Choose a printer, copies and pages.", files.print)}
              {big("print-preview", "Print Preview", "See the pages as they will print.", files.preview)}
              {big("save-pdf", "PDF", "Save the pages as a PDF file.", files.savePdf)}
            </>
          ) : sub === "send" ? (
            <>
              <h3>Send a copy by e-mail</h3>
              {big("email", "Word document", "Attached to a new message in your mail program.", () => files.email("docx"))}
              {big("save-pdf", "PDF", "Attached as a PDF, which looks the same everywhere.", () => files.email("pdf"))}
            </>
          ) : (
            <>
              <h3>Recent documents</h3>
              {!recent.length && <p className="empty">Documents you open or save appear here.</p>}
              {recent.map((p, i) => (
                <div key={p} className="recent">
                  <button type="button" title={p} onClick={go(() => files.openPaths([p]))}>
                    <u>{i < 9 ? i + 1 : ""}</u>
                    <span>{p.split(/[\\/]/).pop()}</span>
                  </button>
                  <button type="button" className="drop" title="Take off this list" aria-label={`Take ${p.split(/[\\/]/).pop()} off this list`} onClick={() => setSetting({ recent: recent.filter((r) => r !== p) })}>
                    ✕
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="off-foot">
        <button type="button" className="btn" onClick={go(() => openDialog("keys"))}>Shortcuts</button>
        <button type="button" className="btn" onClick={go(() => openDialog("about", { version }))}>About</button>
        <button type="button" className="btn" onClick={go(() => openDialog("options"))}><Icon name="options" /> Kword Options</button>
        <button type="button" className="btn" onClick={go(files.closeWindow)}><Icon name="close" size={12} /> Exit</button>
      </div>
    </div>
  );
}
/** Every button the top row can hold, in Word's order. The user picks which show. */
const QAT: { id: string; icon: string; label: string; shortcut?: string; run: () => unknown }[] = [
  { id: "new", icon: "new", label: "New", shortcut: "Ctrl+N", run: () => call("newWindow") },
  { id: "open", icon: "folder-open", label: "Open", shortcut: "Ctrl+O", run: files.open },
  { id: "save", icon: "save", label: "Save", shortcut: "Ctrl+S", run: files.save },
  { id: "saveAs", icon: "save-as", label: "Save As", shortcut: "F12", run: () => files.saveAs() },
  { id: "email", icon: "email", label: "E-mail", run: () => files.email("docx") },
  { id: "quickPrint", icon: "print", label: "Print", shortcut: "Ctrl+P", run: files.print },
  { id: "preview", icon: "print-preview", label: "Print Preview and Print", shortcut: "Ctrl+F2", run: files.preview },
  { id: "pdf", icon: "save-pdf", label: "Save as PDF", run: files.savePdf },
  { id: "spelling", icon: "spell", label: "Spelling", shortcut: "F7", run: spelling },
  { id: "undo", icon: "undo", label: "Undo", shortcut: "Ctrl+Z", run: undo },
  { id: "redo", icon: "redo", label: "Redo", shortcut: "Ctrl+Y", run: redo },
  { id: "table", icon: "table", label: "Table Properties", run: () => openDialog("tableProps") },
  { id: "track", icon: "track", label: "Track Changes", shortcut: "Ctrl+Shift+E", run: c.toggleTrack },
];
function UndoList() {
  const list = undoList();
  const [n, setN] = useState(1);
  return (
    <div className="undo-list" onMouseLeave={() => setN(1)}>
      <div role="listbox" aria-label="Steps to undo">
        {list.map((q, i) => <button key={q.id} type="button" role="option" aria-selected={i < n} className={i < n ? "on" : ""} onMouseEnter={() => setN(i + 1)} onFocus={() => setN(i + 1)} onClick={() => (closePopups(), undoMany(i + 1))}>{q.label}</button>)}
      </div>
      <p>{n === 1 ? "Undo 1 step" : `Undo ${n} steps`}</p>
    </div>
  );
}
function Qat() {
  const s = hasEditor() ? ed().snapshot() : null;
  const { qat, qatBelow } = useApp((q) => q.settings);
  const shown = QAT.filter((b) => qat.includes(b.id));
  const off: Record<string, boolean> = { undo: !s?.canUndo, redo: !s?.canRedo, table: !s?.table };
  const menu = () => [
    { type: "header" as const, label: "Customise Quick Access Toolbar" },
    ...QAT.filter((b) => b.id !== "table").map((b) => ({ label: b.label, checked: qat.includes(b.id), run: () => setSetting({ qat: qat.includes(b.id) ? qat.filter((q) => q !== b.id) : [...qat, b.id] }) })),
    { type: "separator" as const },
    { label: qatBelow ? "Show above the ribbon" : "Show below the ribbon", run: () => setSetting({ qatBelow: !qatBelow }) },
    { label: "Minimise the ribbon", checked: app().ribbonMin, run: () => set({ ribbonMin: !app().ribbonMin }) },
  ];
  return (
    <div className="qat">
      {shown.map((b, i) => (
        <Small key={b.id} icon={b.icon} label={b.label} shortcut={b.shortcut} kt={i < 9 ? String(i + 1) : undefined} off={off[b.id]} run={() => void b.run()} pop={b.id === "undo" && undoList().length ? () => <UndoList /> : undefined} />
      ))}
      <button type="button" className="rb small arrow" title="Customise Quick Access Toolbar" aria-label="Customise Quick Access Toolbar" onMouseDown={(e) => e.preventDefault()} onClick={(e) => showMenu(e.currentTarget, menu())}>
        <i className="arr">▾</i>
      </button>
    </div>
  );
}
let fontList: string[] = [];
let fontKey = -1;
const fonts = () => {
  // every font on the computer, plus those the document names; looked up again when the count changes
  const a = ed().getAvailableFonts();
  const key = a.length + ed().getDocumentFonts().length;
  if (key !== fontKey) ((fontKey = key), (fontList = [...new Set([...a, ...ed().getDocumentFonts()])].filter((f) => !/^[@.+]/.test(f)).sort((p, q) => p.localeCompare(q))));
  return fontList;
};
export function Ribbon({ version, ready }: { version: string; ready: boolean }) {
  useApp((s) => s.tick);
  useJobs();
  const s = useApp((q) => q);
  const [tab, setTab] = useState("home");
  const [peek, setPeek] = useState(false);
  const before = useRef("home");
  const seen = useRef("");
  const tabs = useMemo(() => (ready ? buildTabs(ed().snapshot(), fonts()) : []), [ready, s]);
  const extra = tabs.filter((t) => t.band).map((t) => t.id).join();
  useEffect(() => {
    // a picture or chart just clicked, or a header opened, brings its tab up; leaving goes back
    const was = seen.current.split(",");
    const fresh = extra.split(",").find((t) => t && !was.includes(t) && !["tdesign", "tlayout"].includes(t));
    seen.current = extra;
    if (fresh) ((before.current = tabs.find((t) => t.id === tab)?.band ? before.current : tab), setTab(fresh));
    else if (tabs.length && !tabs.some((t) => t.id === tab)) setTab(before.current);
    // eslint-disable-next-line
  }, [extra]);
  useEffect(() => {
    if (!peek) return;
    const off = (e: MouseEvent) => !(e.target as HTMLElement).closest?.(".ribbon, .popup") && setPeek(false);
    addEventListener("mousedown", off);
    return () => removeEventListener("mousedown", off);
  }, [peek]);
  // the coloured band of a table's or picture's tabs reaches into the title bar: the name moves aside
  const titleRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const t = titleRef.current;
    if (!t) return;
    t.style.paddingLeft = "";
    const right = Math.max(0, ...[...document.querySelectorAll(".band")].map((b) => b.getBoundingClientRect().right));
    if (right) t.style.paddingLeft = `${Math.max(12, right - t.getBoundingClientRect().left + 12)}px`;
  }, [extra, s.settings.qatBelow]);
  const now = tabs.find((t) => t.id === tab) ?? tabs[0];
  const min = s.ribbonMin;
  const pick = (id: string) => {
    if (min) setPeek(id !== tab || !peek);
    setTab(id);
  };
  const bands = [...new Set(tabs.map((t) => t.band).filter(Boolean))] as string[];
  return (
    <div className="ribbon">
      <div className="titlebar">
        <button type="button" className="orb" title="Office button" aria-label="Office button" data-kt="F" onMouseDown={(e) => e.preventDefault()} onClick={(e) => openPopup(e.currentTarget, <OfficeMenu version={version} />)}>
          <Icon name="app" size={26} />
        </button>
        {!s.settings.qatBelow && <Qat />}
        <div className="title" ref={titleRef}>
          <span className="doc-name">{s.file.name}{s.dirty ? " *" : ""}</span> - Kword
        </div>
      </div>
      <div className="ribbon-tabs" role="tablist" onDoubleClick={() => (set({ ribbonMin: !min }), setPeek(false))} onWheel={(e) => { const i = tabs.findIndex((t) => t.id === now?.id); const n = tabs[i + (e.deltaY > 0 ? 1 : -1)]; if (n) setTab(n.id); }}>
        {tabs.filter((t) => !t.band).map((t) => <Tab key={t.id} t={t} on={t.id === now?.id && (!min || peek)} pick={pick} />)}
        {bands.map((b) => (
          <span key={b} className={`band ${b.split(" ")[0].toLowerCase()}`}>
            <span className="band-name">{b}</span>
            {tabs.filter((t) => t.band === b).map((t) => <Tab key={t.id} t={t} on={t.id === now?.id && (!min || peek)} pick={pick} />)}
          </span>
        ))}
        <span className="grow" />
        <button type="button" className="rb small" title="Keyboard shortcuts" aria-label="Keyboard shortcuts" onClick={() => openDialog("keys")}><Icon name="help" /></button>
      </div>
      {now && (!min || peek) && <div className={min ? "peek" : ""}><RibbonBody groups={now.groups} tab={now.label} /></div>}
      {s.settings.qatBelow && <div className="qat-row"><Qat /></div>}
      <KeyTips setTab={setTab} />
    </div>
  );
}
const Tab = ({ t, on, pick }: { t: { id: string; label: string; kt: string }; on: boolean; pick: (id: string) => void }) => (
  <button type="button" role="tab" aria-selected={on} className={`tab${on ? " on" : ""}`} data-kt={t.kt} data-tab={t.id} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(t.id)}>
    {t.label}
  </button>
);

// ---- notices --------------------------------------------------------------------------------------
export function Notices() {
  const list = useApp((s) => s.notices);
  return (
    <div className="notices" aria-live="polite">
      {list.map((n) => (
        <div key={n.id} className={`notice ${n.kind}`} role={n.kind === "error" ? "alert" : "status"}>
          <Icon name={n.kind === "info" ? "info" : n.kind === "warn" ? "warning" : "error"} />
          <span>{n.text}</span>
          {n.actions?.map((a) => <button key={a.label} type="button" className="btn" onClick={() => (dismiss(n.id), a.run())}>{a.label}</button>)}
          <button type="button" className="nx" title="Close" aria-label="Close this message" onClick={() => dismiss(n.id)}><Icon name="close" size={11} /></button>
        </div>
      ))}
    </div>
  );
}

// ---- status bar -----------------------------------------------------------------------------------
export function Status() {
  useApp((s) => s.tick);
  const s = useApp((q) => q);
  const jobs = useJobs();
  const [n, setN] = useState({ words: 0, sel: 0 });
  const [miss, setMiss] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      const sel = ed().snapshot().selectionCollapsed ? "" : c.selectedText();
      setN({ words: counts(ed().getParagraphs({ fields: "result" }).map((p) => p.text)).words, sel: sel ? counts(sel.split("\n")).words : 0 });
    }, 250);
    return () => clearTimeout(t);
  }, [s.tick]);
  useEffect(() => {
    const h = () => setMiss(missCount());
    addEventListener("aiw-spelling", h);
    return () => removeEventListener("aiw-spelling", h);
  }, []);
  void jobs;
  const snap = ed().snapshot();
  const z = ed().getZoom();
  const busy = active().length;
  const st = s.ai[s.settings.provider];
  const off = st && st !== "checking" && !st.signedIn;
  // the slider's middle is 100%, as in Word
  const pos = z <= 1 ? ((z - 0.1) / 0.9) * 50 : 50 + ((z - 1) / 4) * 50;
  const fmt = (v: number) => v.toLocaleString("en-US");
  return (
    <footer className="status">
      <button type="button" title="Go to a page" onClick={() => openDialog("find", { tab: "goto" })}>Page: {snap.page.current} of {snap.page.total}</button>
      <button type="button" title="Word count" onClick={() => openDialog("count")}>Words: {n.sel ? `${fmt(n.sel)}/` : ""}{fmt(n.words)}</button>
      <button type="button" title={miss ? "Open the spelling check" : "Spelling"} onClick={() => void spelling()}><Icon name="spell" size={14} />{s.settings.spelling ? (miss ? `${fmt(miss)} to check` : "No mistakes") : "Spelling off"}</button>
      <button type="button" className="opt" title="Spelling languages" onClick={async (e) => { const at = e.currentTarget; showMenu(at, await languageMenu()); }}>{langLabel()}</button>
      {snap.editingMode === "suggesting" && <button type="button" title="Turn Track Changes off" onClick={c.toggleTrack}>Track Changes: on</button>}
      <span className="grow" />
      <button type="button" className={`ai-stat${busy ? " busy" : off ? " off" : ""}`} title={off ? "Set up the connection" : "Show or hide the AI pane"} onClick={() => (off ? openDialog("options", { tab: "ai" }) : c.pane("ai")())}>
        <span className={busy ? "spin-ico" : ""}><Icon name={busy ? "refresh" : off ? "warning" : "spark"} size={13} /></span>
        {busy ? `${aiName()} is working on ${busy}` : off ? `${aiName()}: not connected` : s.settings.live ? `${aiName()}: ready` : `${aiName()}: paused`}
      </button>
      <span className="views">
        <button type="button" className={s.reading ? "" : "on"} title="Print Layout" aria-label="Print Layout" onClick={() => set({ reading: false })}><Icon name="print-layout" size={14} /></button>
        <button type="button" className={s.reading ? "on" : ""} title="Full Screen Reading" aria-label="Full Screen Reading" onClick={() => set({ reading: true })}><Icon name="reading" size={14} /></button>
      </span>
      <button type="button" className="pct" title="Zoom" onClick={() => openDialog("zoom")}>{Math.round(z * 100)}%</button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => c.zoom(Math.ceil(z * 10 - 1.001) / 10)}>−</button>
      <input type="range" className="zoom" aria-label="Zoom" min={0} max={100} step={1} value={pos} onChange={(e) => { const p = Number(e.target.value); c.zoom(Math.abs(p - 50) < 2 ? 1 : p <= 50 ? 0.1 + (p / 50) * 0.9 : 1 + ((p - 50) / 50) * 4); }} />
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => c.zoom(Math.floor(z * 10 + 1.001) / 10)}>+</button>
    </footer>
  );
}
