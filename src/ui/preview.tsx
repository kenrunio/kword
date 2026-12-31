// Print Preview: the pages exactly as the printer will get them.
import { useEffect, useRef, useState } from "react";
import { app, focusDoc, openDialog, set, useApp } from "../app/state";
import * as files from "../app/files";
import { Big } from "./controls";
import { Icon } from "./icons";

export function Preview() {
  const p = useApp((s) => s.preview);
  return p ? <Open p={p} /> : null;
}
function Open({ p }: { p: NonNullable<ReturnType<typeof app>["preview"]> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<"one" | "two" | "full">("one");
  const [at, setAt] = useState(1);
  const n = p.pages.length;
  const w = Math.max(...p.pages.map((q) => parseFloat(q.style.width)));
  const h = Math.max(...p.pages.map((q) => parseFloat(q.style.height)));
  const leave = () => {
    p.done();
    set({ preview: null });
    setTimeout(focusDoc, 0);
  };
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight - 130 });
  const z = fit === "full" ? 1 : Math.max(0.1, Math.min((size.h - 44) / h, (size.w - 70) / (fit === "two" ? 2 * w + 20 : w), 1.5));
  useEffect(() => {
    const view = ref.current!;
    const host = p.pages[0]?.closest<HTMLElement>("#paper");
    if (host) view.append(host);
    const ro = new ResizeObserver(() => setSize({ w: view.clientWidth, h: view.clientHeight }));
    ro.observe(view);
    view.focus();
    return () => ro.disconnect();
  }, [p]);
  useEffect(() => {
    const host = ref.current!.querySelector<HTMLElement>("#paper");
    host?.style.setProperty("zoom", String(z));
    if (host) host.dataset.fit = fit;
    go(at);
    // eslint-disable-next-line
  }, [z, fit]);
  const go = (i: number) => {
    const k = Math.min(n, Math.max(1, i));
    setAt(k);
    p.pages[k - 1]?.scrollIntoView({ block: fit === "full" ? "start" : "center" });
  };
  const out = async (fn: () => unknown) => {
    leave();
    await new Promise((r) => setTimeout(r, 50));
    await fn();
  };
  const step = fit === "two" ? 2 : 1;
  return (
    <div className="preview" role="dialog" aria-modal="true" aria-label="Print Preview" onKeyDown={(e) => {
      if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), leave());
      else if (e.key === "PageDown") (e.preventDefault(), go(at + step));
      else if (e.key === "PageUp") (e.preventDefault(), go(at - step));
      else if (e.key === "Home") (e.preventDefault(), go(1));
      else if (e.key === "End") (e.preventDefault(), go(n));
    }}>
      <div className="preview-bar">
        <Big icon="print" label="Print" shortcut="Ctrl+P" run={() => void out(files.print)} />
        <Big icon="save-pdf" label="Save as PDF" run={() => void out(files.savePdf)} />
        <Big icon="margins" label="Page Setup" run={() => void out(() => openDialog("pageSetup"))} />
        <span className="rb-rule" />
        <Big icon="blank-page" label="One Page" on={fit === "one"} run={() => setFit("one")} />
        <Big icon="columns" label="Two Pages" on={fit === "two"} run={() => setFit("two")} />
        <Big icon="zoom" label="100%" on={fit === "full"} run={() => setFit("full")} />
        <span className="rb-rule" />
        <Big icon="close" label="Close Print Preview" shortcut="Esc" run={leave} />
      </div>
      <div className="preview-view" ref={ref} tabIndex={0} onScroll={(e) => {
        const mid = e.currentTarget.getBoundingClientRect().top + e.currentTarget.clientHeight / 2;
        const i = p.pages.findIndex((q) => q.getBoundingClientRect().bottom > mid);
        if (i >= 0 && i + 1 !== at) setAt(i + 1);
      }} />
      <div className="preview-foot">
        <button type="button" className="rb small" title="Previous page" aria-label="Previous page" disabled={at <= 1} onClick={() => go(at - step)}><Icon name="arrow-left" /></button>
        <span>Page {at} of {n}</span>
        <button type="button" className="rb small" title="Next page" aria-label="Next page" disabled={at >= n} onClick={() => go(at + step)}><Icon name="arrow-right" /></button>
      </div>
    </div>
  );
}
