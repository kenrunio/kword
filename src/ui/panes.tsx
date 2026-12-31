// The panes beside the page: what the AI is doing, styles, changes and comments, chart format.
import { useEffect, useState } from "react";
import { DocxEditorChartPane } from "@docx-editor.dev/react";
import { app, call, ed, notify, openDialog, set, setSetting, useApp, x } from "../app/state";
import { style as useStyle, typeBraces } from "../app/commands";
import { aiName, canUndoJob, clearFinished, retry, stop, undoJob, useJobs, type Job } from "../ai/engine";
import { Icon } from "./icons";
import { quickStyles } from "./galleries";
import { showMenu } from "./popup";
import { checkAi } from "./dialogs";

export function Pane() {
  const pane = useApp((s) => s.pane);
  useApp((s) => s.tick);
  if (!pane) return null;
  const title = { ai: "AI", styles: "Styles", review: "Reviewing", chart: "Format Chart" }[pane];
  return (
    <aside className="pane" aria-label={title}>
      <div className="pane-cap">
        <span>{title}</span>
        <button type="button" title="Close pane" aria-label="Close pane" onClick={() => (pane === "ai" && setSetting({ aiPane: false }), set({ pane: null }))}><Icon name="close" size={11} /></button>
      </div>
      {pane === "ai" ? <AiPane /> : pane === "styles" ? <StylesPane /> : pane === "review" ? <ReviewPane /> : <div className="pane-body chart-pane"><DocxEditorChartPane /></div>}
    </aside>
  );
}
function AiPane() {
  const jobs = useJobs();
  const s = useApp((q) => q.settings);
  const st = useApp((q) => q.ai[q.settings.provider]);
  const [, tick] = useState(0);
  useEffect(() => void (st === undefined && checkAi(s.provider)), [st, s.provider]);
  const running = jobs.some((j) => j.state === "running" || j.state === "waiting");
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const bad = st && st !== "checking" && !st.signedIn ? st : null;
  return (
    <div className="pane-body">
      {bad && (
        <div className="ai-off">
          <b>{aiName()} is not {bad.found ? "signed in" : "installed"}.</b>
          <p>{bad.detail}</p>
          <button type="button" className="btn" onClick={() => openDialog("options", { tab: "ai" })}>Set up the connection</button>
        </div>
      )}
      {!jobs.length ? (
        <div className="ai-intro">
          <p>Write what you want in curly braces, anywhere in the text. {aiName()} starts when you type the closing brace, and puts the answer in its place.</p>
          <ul>
            <li>{"{check Orvane’s revenue guidance for 2027}"}</li>
            <li>{"{add a chart of these figures}"}</li>
            <li>{"{make the paragraph above shorter}"}</li>
          </ul>
          <button type="button" className="btn" onClick={typeBraces}>Put braces at the caret</button>
        </div>
      ) : (
        <>
          <ul className="jobs">{jobs.map((j) => <JobRow key={j.id} j={j} />)}</ul>
          {jobs.some((j) => j.ended) && <button type="button" className="linkish" onClick={clearFinished}>Clear finished</button>}
        </>
      )}
    </div>
  );
}
const LOOK: Record<Job["state"], [string, string]> = { waiting: ["Waiting", "dot"], running: ["Working", "refresh"], done: ["Done", "check"], failed: ["Failed", "error"], stopped: ["Not done", "warning"] };
function JobRow({ j }: { j: Job }) {
  const [open, setOpen] = useState(false);
  const live = j.state === "running" || j.state === "waiting";
  const secs = Math.round(((j.ended ?? Date.now()) - j.started) / 1000);
  return (
    <li className={`job ${j.state}`}>
      <div className="job-top" title={j.instruction}><b>{j.label.length > 130 ? `${j.label.slice(0, 130)}…` : j.label}</b></div>
      <div className="job-state"><span className={live && j.state === "running" ? "spin-ico" : ""}><Icon name={LOOK[j.state][1]} size={13} /></span> {live ? j.activity : LOOK[j.state][0]} <span className="muted">{secs < 60 ? `${secs} s` : `${Math.floor(secs / 60)} min ${secs % 60} s`}</span></div>
      {j.undone ? <p className="job-note">Undone. The instruction is back in the document.</p> : j.note && <p className="job-note">{j.note}</p>}
      {j.sources.length > 0 && <div className="job-src">Sources: {j.sources.map((s, i) => <span key={s.url + i}>{i > 0 && ", "}<a href={s.url} title={s.url} onClick={(e) => (e.preventDefault(), void call("openLink", s.url))}>{s.title || host(s.url)}</a></span>)}</div>}
      {j.detail && <><button type="button" className="linkish" onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"} {j.state === "done" ? "the other changes" : "details"}</button>{open && <pre className="job-detail">{j.detail}</pre>}</>}
      <div className="job-act">
        {live && <button type="button" className="btn" onClick={() => stop(j.id)}>Stop</button>}
        {canUndoJob(j) && <button type="button" className="btn" onClick={() => undoJob(j.id)}>Undo</button>}
        {(j.state === "failed" || j.state === "stopped") && <button type="button" className="btn" onClick={() => retry(j.id)}>Try again</button>}
      </div>
    </li>
  );
}
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};
function StylesPane() {
  const now = ed().snapshot().formatting?.styleId ?? "Normal";
  const [all, setAll] = useState(false);
  const list = all ? ed().getDocumentStyles().filter((s) => s.type === "paragraph" && !s.hidden) : quickStyles();
  return (
    <div className="pane-body styles-pane">
      <div className="style-list" role="listbox" aria-label="Styles">
        {list.map((s) => (
          <div key={s.styleId} role="option" tabIndex={0} aria-selected={s.styleId === now} className={s.styleId === now ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => useStyle(s.styleId)} onKeyDown={(e) => e.key === "Enter" && useStyle(s.styleId)} onContextMenu={(e) => (e.preventDefault(), showMenu({ x: e.clientX, y: e.clientY }, [{ label: "Modify…", run: () => openDialog("style", { id: s.styleId }) }]))}>
            <span style={{ fontFamily: s.preview.fontFamily ? `"${s.preview.fontFamily}"` : undefined, fontWeight: s.preview.bold ? 700 : 400, fontStyle: s.preview.italic ? "italic" : undefined, color: s.preview.color && s.preview.color !== "auto" ? `#${s.preview.color.replace("#", "")}` : undefined }}>{s.name.replace(/^\w/, (q) => q.toUpperCase())}</span>
            <button type="button" title={`Modify ${s.name}`} aria-label={`Modify ${s.name}`} onClick={(e) => (e.stopPropagation(), openDialog("style", { id: s.styleId }))}><Icon name="options" size={12} /></button>
          </div>
        ))}
      </div>
      <label className="check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /><span>Show every style</span></label>
      <button type="button" className="btn" onClick={() => openDialog("style", {})}>New style…</button>
    </div>
  );
}
const KIND: Record<string, string> = { insert: "Inserted", delete: "Deleted", replace: "Replaced", moveFrom: "Moved from here", moveTo: "Moved here", format: "Formatted", paragraphMark: "Paragraph mark", structural: "Table changed" };
function ReviewPane() {
  const items = ed().getReviewItems();
  const [reply, setReply] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [t, setT] = useState("");
  const top = items.filter((i) => i.kind !== "custom" && !(i.kind === "comment" && i.parentId));
  const act = (r: { ok: boolean }) => !r.ok && notify("warn", "That can't be done here. The document may be protected.");
  const go = (k: string) => ed().setActiveReviewItem(k, { reveal: "centerIfNeeded" });
  const when = (d?: string) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  return (
    <div className="pane-body">
      {!top.length && <p className="empty">There are no changes or comments. Track Changes, on the Review tab, records what you change from now on.</p>}
      {top.map((i) => (
        <div key={i.key} className={`rev${i.isActive ? " on" : ""}${i.kind === "comment" ? " com" : ""}${i.kind === "comment" && i.resolved ? " done" : ""}`} onClick={() => go(i.key)}>
          <div className="rev-top"><b>{i.author || "Unknown"}</b> <span className="muted">{when(i.date)}</span></div>
          {i.kind === "revision" ? (
            <p><span className={`tag ${i.revisionKind}`}>{KIND[i.revisionKind] ?? "Changed"}</span> {i.revisionKind === "replace" ? <><s>{i.replacedText}</s> {i.text}</> : i.text}</p>
          ) : edit === i.key ? (
            <Box value={t} set={setT} ok="Save" cancel={() => setEdit(null)} go={() => (act(ed().setCommentText(i.key, t)), setEdit(null))} />
          ) : (
            <p>{i.text}</p>
          )}
          {items.filter((r) => r.kind === "comment" && r.parentId === i.id).map((r) => <div key={r.key} className="rep"><b>{r.author}</b> <span className="muted">{when(r.date)}</span><p>{r.text}</p></div>)}
          {reply === i.key && <Box value={t} set={setT} ok="Reply" cancel={() => setReply(null)} go={() => (act(ed().replyToReviewItem(i.key, t, app().settings.userName || "Author")), setReply(null))} />}
          <div className="rev-act" onClick={(e) => e.stopPropagation()}>
            {i.kind === "revision" ? <>
              <button type="button" className="linkish" onClick={() => act(ed().acceptReviewItem(i.key))}>Accept</button>
              <button type="button" className="linkish" onClick={() => act(ed().rejectReviewItem(i.key))}>Reject</button>
            </> : <>
              <button type="button" className="linkish" onClick={() => (setReply(i.key), setEdit(null), setT(""))}>Reply</button>
              <button type="button" className="linkish" onClick={() => (setEdit(i.key), setReply(null), setT(i.text))}>Edit</button>
              <button type="button" className="linkish" onClick={() => act(ed().setCommentResolved(i.key, !(i as any).resolved))}>{(i as any).resolved ? "Reopen" : "Mark as done"}</button>
              <button type="button" className="linkish" onClick={() => act(ed().deleteReviewItem(i.key))}>Delete</button>
            </>}
          </div>
        </div>
      ))}
    </div>
  );
}
const Box = ({ value, set: put, ok, cancel, go }: { value: string; set: (v: string) => void; ok: string; cancel: () => void; go: () => void }) => (
  <div className="rev-box" onClick={(e) => e.stopPropagation()}>
    <textarea rows={3} autoFocus value={value} aria-label={ok} onChange={(e) => put(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") cancel(); if (e.key === "Enter" && e.ctrlKey && value.trim()) go(); }} />
    <div className="row"><button type="button" className="btn primary" disabled={!value.trim()} onClick={go}>{ok}</button><button type="button" className="btn" onClick={cancel}>Cancel</button></div>
  </div>
);
export function DocMap() {
  useApp((s) => s.tick);
  const heads = ed().getOutline().filter((h) => h.text.trim());
  const top = Math.min(9, ...heads.map((h) => h.level));
  return (
    <aside className="pane map" aria-label="Document Map">
      <div className="pane-cap"><span>Document Map</span><button type="button" title="Close pane" aria-label="Close pane" onClick={() => set({ nav: false })}><Icon name="close" size={11} /></button></div>
      <div className="pane-body">
        {!heads.length && <p className="empty">Headings appear here. Give a line a Heading style on the Home tab.</p>}
        {heads.map((h) => <button key={h.blockId} type="button" className="map-row" style={{ paddingLeft: 8 + (h.level - top) * 14 }} title={h.text} onClick={() => { const p = { blockId: h.blockId, offset: 0 }; x({ type: "setSelection", range: { anchor: p, head: p } } as any, { quiet: true }); ed().scrollToBlock(h.blockId, { block: "start" }); ed().focus(); }}>{h.text}</button>)}
      </div>
    </aside>
  );
}
