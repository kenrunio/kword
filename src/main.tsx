import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { DocxEditor, useFonts } from "@docx-editor.dev/react";
import { packagedFonts } from "@docx-editor.dev/fonts";
import { officeFonts } from "./engine/fonts";
import { createT, en } from "@docx-editor.dev/i18n";
import "@docx-editor.dev/core/styles/editor.css";
import "./ui/styles.css";
import { closeDialog, app, call, ed, hasEditor, notify, openDialog, set, setEditor, useApp, x, type Settings } from "./app/state";
import * as files from "./app/files";
import { noteKey, afterChange } from "./app/typing";
import { noteChange, noteLabel, undoList } from "./app/undo";
import { active, fitPicture, insertPicture, listen, mark } from "./ai/engine";
import { reviewModule } from "./engine/review";
import { watchCharts } from "./engine/chart";
import * as picchart from "./engine/picchart";
import * as chartpng from "./engine/chartpng";
import { FORMATS, applyFormat } from "./doc/design";
import * as shapes from "./doc/shapes";
import { insertXml } from "./doc/features";
import * as designs from "./engine/designs";
import { schedule } from "./spell/spell";
import { contextMenu } from "./ui/context";
import { Preview } from "./ui/preview";
import { Dialogs } from "./ui/dialogs";
import { Notices, Ribbon, Status } from "./ui/frame";
import { onKey } from "./ui/keys";
import * as compare from "./doc/compare";
import * as surgery from "./doc/surgery";
import * as merging from "./app/merging";
import * as mergeDoc from "./doc/merge";
import * as html from "./doc/html";
import { DocMap, Pane } from "./ui/panes";
import { PopupHost } from "./ui/popup";
import { zoom } from "./app/commands";

/** The engine's own wording, in the spelling the rest of the app uses. */
const british = (o: any): any => (typeof o === "string" ? o.replace(/\b([Cc])olor/g, "$1olour").replace(/\bCenter(ed)?\b/g, (_m, e) => (e ? "Centred" : "Centre")) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, british(v)])) : o);
const translate = createT(british(en)) as (key: string, params?: Record<string, string | number>) => string;
const modules = [reviewModule];
// this app's own menu and dialogs stand in for these
const popups = { contextMenu: false, tableMenu: false, hyperlink: undefined, revisionMarkup: false, compareDocuments: false } as const;

function App({ init }: { init: any }) {
  const fonts = useFonts(init.officeFonts, init.fonts);
  const s = useApp((q) => q.settings);
  const { loading, reading, nav, pageColor } = useApp((q) => q);
  const [ready, setReady] = useState(false);
  const first = useMemo(() => files.blank(), []);
  useEffect(() => void (document.documentElement.dataset.theme = s.theme), [s.theme]);
  useEffect(() => {
    if (!ready) return;
    const v = document.querySelector<HTMLElement>(".desk-view")!;
    const stops = [watchCharts(v), picchart.watchPicked(), listen()];
    const inDoc = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.(".desk-view") && !(t as HTMLElement).closest(".docx-dialog, .popup");
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && app().reading && !app().dialogs.length) return set({ reading: false });
      onKey(e);
      if (!e.defaultPrevented && inDoc(e.target)) {
        noteKey(e);
        // Ctrl+Shift+V reaches the page as a normal paste otherwise
        if (e.ctrlKey && e.shiftKey && e.code === "KeyV") (e.preventDefault(), e.stopPropagation(), void import("./app/commands").then((c) => c.paste(true)));
        // the Spelling window leaves the word it is about selected on the page
        if (e.key === "Escape" && app().dialogs.at(-1)?.name === "spelling") return closeDialog();
        if (e.key === "Escape" && ed().getHeaderFooterState()?.editing) x({ type: "exitHeaderFooter" }, { quiet: true });
      }
    };
    const menu = (e: MouseEvent) => inDoc(e.target) && void contextMenu(e);
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.<HTMLAnchorElement>(".desk-view a[href]");
      if (a && e.ctrlKey && /^(https?|mailto):/i.test(a.getAttribute("href") ?? "")) (e.preventDefault(), e.stopPropagation(), void call("openLink", a.getAttribute("href")));
    };
    // a double click on a chart opens its figures
    const twice = (e: MouseEvent) => {
      if (!inDoc(e.target)) return;
      const s = ed().snapshot();
      const own = s.image && app().picked?.id === s.image.id ? app().picked! : null;
      if (!s.chart && !own) return;
      e.preventDefault();
      own ? openDialog("design", { edit: own.spec }) : openDialog("chart", { edit: s.chart!.drawingNodeId });
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      zoom(Math.round((ed().getZoom() + (e.deltaY < 0 ? 0.1 : -0.1)) * 10) / 10);
    };
    const drag = (e: DragEvent) => e.dataTransfer?.types.includes("Files") && (e.preventDefault(), e.stopPropagation());
    const drop = (e: DragEvent) => {
      const list = [...(e.dataTransfer?.files ?? [])];
      if (!list.length) return;
      e.preventDefault();
      e.stopPropagation();
      const docs = list.filter((q) => /\.(docx|docm|dotx|md|markdown|txt|pdf)$/i.test(q.name)).map((q) => window.aiw.pathOf(q));
      if (docs.length) return void files.openPaths(docs);
      const pics = list.filter((q) => q.type.startsWith("image/"));
      if (!pics.length) return void notify("warn", "Kword opens Word, Markdown, PDF and text files, and pictures.");
      void (async () => {
        for (const p of pics) await insertPicture(await fitPicture(new Uint8Array(await p.arrayBuffer()), p.type, p.name.replace(/\.[^.]+$/, "")));
      })().catch((err) => notify("error", String(err.message)));
    };
    const pics = (e: ClipboardEvent) => {
      noteLabel("Paste");
      const f = [...(e.clipboardData?.files ?? [])].find((q) => q.type.startsWith("image/"));
      if (!f || !inDoc(e.target) || e.clipboardData!.types.includes("text/html")) return;
      e.preventDefault();
      e.stopPropagation();
      void f.arrayBuffer().then(async (b) => insertPicture(await fitPicture(new Uint8Array(b), f.type, ""))).catch((err) => notify("error", String(err.message)));
    };
    addEventListener("keydown", key, true);
    addEventListener("contextmenu", menu, true);
    addEventListener("click", click, true);
    v.addEventListener("dblclick", twice);
    v.addEventListener("wheel", wheel, { capture: true, passive: false });
    addEventListener("dragover", drag, true);
    addEventListener("drop", drop, true);
    addEventListener("paste", pics, true);
    const own = window.aiw.on("settings", (n: Settings) => {
      const old = app().settings;
      set({ settings: n });
      if (old.spellLangs.join() !== n.spellLangs.join() || old.spelling !== n.spelling) schedule(0);
    });
    const ask = window.aiw.on("close-asked", () => void files.closeWindow());
    // the ribbon looks again after the selection or the text changes, at most once a frame
    let due = 0;
    const again = () => (due ||= requestAnimationFrame(() => ((due = 0), set({ tick: app().tick + 1 }))));
    const poll = setInterval(() => {
      const k = ed().stateVersion();
      if (k !== seen) ((seen = k), again());
    }, 60);
    let seen = -1;
    void (async () => {
      if (init.open.recover) await files.openRecovered(init.open.recover);
      else if (init.open.made) await files.openMadeHere(init.open.made);
      else if (init.open.path) await files.openHere(init.open.path);
      else files.title();
      ed().focus();
      schedule(300);
      if (init.recoverable.length) openDialog("recover", { list: init.recoverable, open: (id: string, here: boolean) => (here && !app().dirty && !app().file.path ? files.openRecovered(id) : call("openRecovery", id)) });
    })();
    return () => {
      stops.forEach((q) => q());
      own();
      ask();
      clearInterval(poll);
      removeEventListener("keydown", key, true);
      removeEventListener("contextmenu", menu, true);
      removeEventListener("click", click, true);
      v.removeEventListener("wheel", wheel, true);
      removeEventListener("dragover", drag, true);
      removeEventListener("drop", drop, true);
      removeEventListener("paste", pics, true);
    };
  }, [ready, init]);
  return (
    <DocxEditor.Root
      document={first}
      fonts={fonts}
      localFonts="read"
      mode="edit"
      author={s.userName || undefined}
      measurementUnit={s.unit === "cm" ? "cm" : "inch"}
      translate={translate}
      modules={modules}
      popups={popups as any}
      onReady={(e) => {
        setEditor(e as any);
        if (init.test) Object.assign(window, { ed: e, aiwTest: { app, set, active, files, undoList, compare, readPkg: surgery.readPkg, merging, merge: mergeDoc, html, surgery, shapes, insertXml, FORMATS, applyFormat, charts: { ...designs, ...picchart, ...chartpng } } });
        setReady(true);
      }}
      onChange={() => {
        // the first document reports itself before the editor is handed over
        if (!hasEditor()) return;
        noteChange();
        files.onDocChange();
        afterChange();
        mark();
      }}
    >
      <div className={`app docx-editor${reading ? " reading" : ""}`}>
        {!reading && <Ribbon version={init.version} ready={ready} />}
        {reading && <button type="button" className="btn leave" onClick={() => set({ reading: false })}>Close reading view (Esc)</button>}
        <Notices />
        <div className="desk">
          {ready && nav && <DocMap />}
          <div className="desk-main">
            {ready && s.ruler && !reading && <div className="ruler-h"><DocxEditor.HorizontalRuler unit={s.unit === "cm" ? "cm" : "inch"} /></div>}
            <div className="desk-view" style={pageColor ? ({ "--aiw-page": pageColor } as any) : undefined} data-paper={pageColor ? "" : undefined}>
              <DocxEditor.Viewport className="desk-scroll">
                <DocxEditor.Content />
              </DocxEditor.Viewport>
            </div>
          </div>
          {ready && !reading && <Pane />}
        </div>
        {ready && !reading && <Status />}
        {ready && <Dialogs />}
        <PopupHost />
        {ready && <Preview />}
        {loading && <div className="loading" role="status"><div className="dlg"><div className="dlg-body"><span className="spin-ico"></span> {loading}</div></div></div>}
      </div>
    </DocxEditor.Root>
  );
}
void (async () => {
  const init = await call("init");
  files.usePaper(init.letter);
  // the computer's own Calibri, Cambria and so on come first; look-alikes stand in only for missing ones
  const own = new Set(((await (window as any).queryLocalFonts?.().catch(() => [])) ?? []).map((f: { family: string }) => f.family));
  const allow = (["Calibri", "Cambria", "Times New Roman", "Arial", "Courier New", "Century Gothic", "Segoe UI"] as const).filter((f) => !own.has(f));
  init.officeFonts = officeFonts(init.officeFonts.filter((f: string) => !own.has(f)), own.has("Inter"));
  init.fonts = packagedFonts({ allow });
  set({ settings: { ...init.settings, userName: init.settings.userName || init.osUser }, pane: init.settings.aiPane ? "ai" : null });
  createRoot(document.getElementById("root")!).render(<App init={init} />);
})();
