// Word's shortcuts, and the letters that appear on the ribbon after Alt (KeyTips).
import { useEffect, useState } from "react";
import { app, ed, openDialog, set, x } from "../app/state";
import * as c from "../app/commands";
import * as files from "../app/files";
import * as f from "../doc/features";
import { redo, undo } from "../app/undo";
import { spelling, updateAll } from "./tabs";
import { closePopups, popupOpen } from "./popup";
import { call } from "../app/state";

type Fn = () => unknown;
const spacing = (v: number) => () => x({ type: "setLineSpacing", rule: "multiple", value: v });
const point = (d: number) => () => {
  const now = ed().snapshot().formatting?.fontSizePt ?? 11;
  c.format({ fontSizePt: Math.max(1, now + d) });
};
/** By physical key where the layout would change the letter (Hebrew, for one). */
const MAP: Record<string, Fn> = {
  "C+KeyN": () => call("newWindow"),
  "C+KeyO": () => files.open(),
  "C+KeyS": () => files.save(),
  F12: () => files.saveAs(),
  "C+KeyP": () => files.print(),
  "C+F2": () => files.preview(),
  "C+KeyZ": undo,
  "A+Backspace": undo,
  "C+KeyY": redo,
  "CS+KeyZ": redo,
  "C+KeyW": () => files.closeWindow(),
  "C+KeyF": () => openDialog("find", { tab: "find" }),
  "C+KeyH": () => openDialog("find", { tab: "replace" }),
  "C+KeyG": () => openDialog("find", { tab: "goto" }),
  F5: () => openDialog("find", { tab: "goto" }),
  "C+KeyD": () => openDialog("font"),
  "C+KeyK": () => openDialog("link"),
  "C+KeyB": c.mark("bold"),
  "C+KeyI": c.mark("italic"),
  "C+KeyU": c.mark("underline"),
  "C+KeyL": c.align("left"),
  "C+KeyE": c.align("center"),
  "C+KeyR": c.align("right"),
  "C+KeyJ": c.align("justify"),
  "C+KeyM": c.indent(1),
  "CS+KeyM": c.indent(-1),
  "C+KeyT": () => x({ type: "setIndent", left: (ed().snapshot().formatting?.indent?.left ?? 0) + 720, firstLine: (ed().snapshot().formatting?.indent?.firstLine ?? 0) - 720 }),
  "CS+KeyT": () => x({ type: "setIndent", left: Math.max(0, (ed().snapshot().formatting?.indent?.left ?? 0) - 720), firstLine: (ed().snapshot().formatting?.indent?.firstLine ?? 0) + 720 }),
  "CS+KeyL": c.list("bullet"),
  "CS+KeyN": () => c.style("Normal"),
  "CS+KeyE": c.toggleTrack,
  "CS+KeyK": () => c.deep(f.readEffects().then((e) => f.applyEffects({ smallCaps: !e.smallCaps }))),
  "CS+KeyA": () => c.deep(f.readEffects().then((e) => f.applyEffects({ caps: !e.caps }))),
  "CS+KeyD": () => c.deep(f.applyEffects({ underline: "double" })),
  "CS+KeyW": () => c.deep(f.applyEffects({ underline: "words" })),
  "CS+KeyC": () => x({ type: "copyFormatting" }),
  "CS+KeyG": () => openDialog("count"),
  "CS+Digit8": () => x({ type: "toggleParagraphMarks" }),
  "CS+Period": () => x({ type: "increaseFontSize" }),
  "CS+Comma": () => x({ type: "decreaseFontSize" }),
  "C+BracketRight": point(1),
  "C+BracketLeft": point(-1),
  "C+Equal": c.mark("subscript"),
  "CS+Equal": c.mark("superscript"),
  "C+Space": () => x({ type: "clearFormatting" }),
  "CS+Space": c.typeBraces,
  "C+Digit1": spacing(1),
  "C+Digit2": spacing(2),
  "C+Digit5": spacing(1.5),
  "C+Digit0": () => x({ type: "setParagraphSpacing", beforePt: (ed().snapshot().formatting?.spaceBeforePt ?? 0) > 0 ? 0 : 12 }),
  "CA+Digit1": () => c.style("Heading1"),
  "CA+Digit2": () => c.style("Heading2"),
  "CA+Digit3": () => c.style("Heading3"),
  "CA+KeyF": () => x({ type: "insertNote", noteKind: "footnote" }),
  "CA+KeyD": () => x({ type: "insertNote", noteKind: "endnote" }),
  "CA+KeyM": c.newComment,
  "CA+KeyC": () => x({ type: "insertText", text: "©" } as any),
  "CA+KeyR": () => x({ type: "insertText", text: "®" } as any),
  "CA+KeyT": () => x({ type: "insertText", text: "™" } as any),
  "CA+KeyE": () => x({ type: "insertText", text: "€" } as any),
  "A+Equal": () => openDialog("equation"),
  "AS+KeyD": () => openDialog("date"),
  "C+Enter": () => x({ type: "insertBreak", kind: "page" } as any),
  "CS+Enter": () => c.deep(f.columnBreak()),
  "S+F3": () => c.deep(f.cycleCase()),
  F7: spelling,
  F9: updateAll,
  "C+F1": () => set({ ribbonMin: !app().ribbonMin }),
  "C+NumpadAdd": () => c.zoom(ed().getZoom() + 0.1),
  "C+NumpadSubtract": () => c.zoom(ed().getZoom() - 0.1),
};
export function onKey(e: KeyboardEvent) {
  if (e.isComposing || app().dialogs.some((d) => d.name !== "find" && d.name !== "symbol" && d.name !== "spelling")) return;
  // AltGr types letters (€, {, }) on many keyboards: leave it alone
  if (e.getModifierState("AltGraph")) return;
  const k = `${e.ctrlKey ? "C" : ""}${e.altKey ? "A" : ""}${e.shiftKey ? "S" : ""}`;
  const fn = MAP[k ? `${k}+${e.code}` : e.code];
  if (!fn) return;
  const t = e.target as HTMLElement;
  // in a box of the ribbon or a dialog, the text keys belong to the box
  if (t.matches?.("input,textarea,select") && !t.closest(".docx-editor") && !/^(C\+Key[NOSPWFHG]|F\d+|C\+F1)$/.test(k ? `${k}+${e.code}` : e.code)) return;
  e.preventDefault();
  e.stopPropagation();
  closePopups();
  void fn();
}

/** Alt shows letters on the tabs, then on the open tab's buttons. */
export function KeyTips({ setTab }: { setTab: (id: string) => void }) {
  const [level, setLevel] = useState<null | "tabs" | "body">(null);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    let alone = false;
    const down = (e: KeyboardEvent) => {
      if (level) {
        if (e.key === "Alt" || e.key === "F10") return (e.preventDefault(), setLevel(null));
        if (e.key === "Escape") return (e.preventDefault(), e.stopPropagation(), setLevel(level === "body" ? "tabs" : null), setTyped(""));
        if (e.key.length !== 1 && !/^(Key|Digit)/.test(e.code)) return setLevel(null);
        e.preventDefault();
        e.stopPropagation();
        const ch = /^Key|^Digit/.test(e.code) ? e.code.slice(-1) : e.key.toUpperCase();
        const now = typed + ch;
        const root = level === "tabs" ? ".ribbon-tabs [data-kt], .qat [data-kt], .orb" : ".ribbon-body [data-kt]";
        const all = [...document.querySelectorAll<HTMLElement>(root)].filter((q) => q.offsetParent);
        const hit = all.find((q) => q.dataset.kt === now);
        if (hit) {
          setTyped("");
          if (level === "tabs" && hit.dataset.tab) (setTab(hit.dataset.tab), set({ ribbonMin: false }), setLevel("body"));
          else {
            setLevel(null);
            if (hit instanceof HTMLInputElement) hit.focus();
            else hit.click();
          }
        } else if (all.some((q) => q.dataset.kt?.startsWith(now))) setTyped(now);
        else (setTyped(""), setLevel(null));
        return;
      }
      alone = e.key === "Alt" && !e.ctrlKey && !e.shiftKey && !e.repeat;
      if (e.key === "F10" && !e.shiftKey && !e.ctrlKey) (e.preventDefault(), setLevel("tabs"));
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Alt" && alone && !level && !app().dialogs.length && !popupOpen()) (e.preventDefault(), setLevel("tabs"));
      alone = false;
    };
    const off = () => ((alone = false), setLevel(null));
    addEventListener("keydown", down, true);
    addEventListener("keyup", up, true);
    addEventListener("mousedown", off, true);
    addEventListener("blur", off);
    return () => {
      removeEventListener("keydown", down, true);
      removeEventListener("keyup", up, true);
      removeEventListener("mousedown", off, true);
      removeEventListener("blur", off);
    };
  }, [level, typed, setTab]);
  const [tips, setTips] = useState<{ x: number; y: number; k: string }[]>([]);
  useEffect(() => {
    if (!level) return setTips([]);
    const t = setTimeout(() => {
      const root = level === "tabs" ? ".ribbon-tabs [data-kt], .qat [data-kt], .orb" : ".ribbon-body [data-kt]";
      setTips([...document.querySelectorAll<HTMLElement>(root)].filter((q) => q.offsetParent && !(q as HTMLButtonElement).disabled && q.dataset.kt!.startsWith(typed)).map((q) => { const r = q.getBoundingClientRect(); return { x: r.left + r.width / 2, y: level === "tabs" ? r.bottom - 5 : r.height > 40 ? r.bottom - 12 : r.top + r.height / 2 + 3, k: q.dataset.kt! }; }));
    }, 30);
    return () => clearTimeout(t);
  }, [level, typed]);
  return <>{tips.map((t, i) => <span key={i} className="keytip" style={{ left: t.x, top: t.y }}>{t.k}</span>)}</>;
}
