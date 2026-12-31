// Everything that drops down: menus (with submenus and keyboard), colour palettes, galleries.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { focusDoc } from "../app/state";
import { Icon } from "./icons";

export type MenuItem =
  | { type?: "item"; label: string; icon?: string; shortcut?: string; disabled?: boolean; checked?: boolean; bold?: boolean; run?: () => void; submenu?: MenuItem[]; swatch?: string }
  | { type: "separator" }
  | { type: "header"; label: string };
interface Pop {
  key: number;
  x: number;
  y: number;
  /** the button's top, to open upwards when there is no room below */
  top?: number;
  node: ReactNode;
  anchor?: HTMLElement | null;
  keep?: boolean;
}
let pops: Pop[] = [];
let key = 0;
let redraw = () => {};
const change = (p: Pop[]) => {
  pops = p;
  redraw();
};
export function openPopup(at: HTMLElement | { x: number; y: number }, node: ReactNode, keep = false) {
  const same = at instanceof HTMLElement && pops.some((p) => p.anchor === at);
  closePopups();
  if (same) return;
  if (at instanceof HTMLElement) {
    const r = at.getBoundingClientRect();
    change([{ key: ++key, x: r.left, y: r.bottom, top: r.top, node, anchor: at, keep }]);
  } else change([{ key: ++key, x: at.x, y: at.y, node, keep }]);
}
export const closePopups = () => pops.length > 0 && change([]);
export const popupOpen = () => pops.length > 0;
export const showMenu = (at: HTMLElement | { x: number; y: number }, items: MenuItem[], above?: ReactNode) => openPopup(at, <>{above}<Menu items={items} /></>);

export function PopupHost() {
  const [, tick] = useState(0);
  redraw = () => tick((n) => n + 1);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!pops.length || t.closest?.(".popup")) return;
      // pressing the button that opened it closes it (openPopup sees the same anchor)
      if (pops.some((p) => p.anchor?.contains(t))) return;
      closePopups();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !pops.length) return;
      e.preventDefault();
      e.stopPropagation();
      const a = pops[0].anchor;
      closePopups();
      if (a && document.activeElement?.closest(".popup, body > :not(.docx-editor)") && a.matches(":focus-visible")) a.focus();
      else focusDoc();
    };
    const blur = () => closePopups();
    addEventListener("mousedown", down, true);
    addEventListener("keydown", esc, true);
    addEventListener("blur", blur);
    addEventListener("resize", blur);
    return () => {
      removeEventListener("mousedown", down, true);
      removeEventListener("keydown", esc, true);
      removeEventListener("blur", blur);
      removeEventListener("resize", blur);
    };
  }, []);
  return createPortal(pops.map((p) => <Placed key={p.key} p={p} />), document.body);
}
function Placed({ p }: { p: Pop }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: p.x, y: p.y, max: 0 });
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    const x = Math.max(4, Math.min(p.x, innerWidth - r.width - 4));
    let y = p.y;
    if (y + r.height > innerHeight - 4) y = p.top !== undefined && p.top - r.height > 4 ? p.top - r.height : Math.max(4, innerHeight - r.height - 4);
    setPos({ x, y, max: innerHeight - 8 });
  }, [p]);
  return (
    <div ref={ref} className="popup" style={{ left: pos.x, top: pos.y, maxHeight: pos.max || undefined }} onMouseDown={(e) => !(e.target as HTMLElement).closest("input,select,textarea") && e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
      {p.node}
    </div>
  );
}

export function Menu({ items, onLeft }: { items: MenuItem[]; onLeft?: () => void }) {
  const can = (i: number) => !!items[i] && items[i].type !== "separator" && items[i].type !== "header" && !(items[i] as any).disabled;
  const [at, setAt] = useState(-1);
  const [sub, setSub] = useState(-1);
  const timer = useRef(0);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (sub >= 0 || (document.activeElement as HTMLElement)?.matches?.(".popup input")) return;
      const eat = () => (e.preventDefault(), e.stopPropagation());
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        eat();
        const d = e.key === "ArrowDown" ? 1 : -1;
        let i = at < 0 && d < 0 ? 0 : at;
        for (let n = 0; n < items.length; n++) {
          i = (i + d + items.length) % items.length;
          if (can(i)) break;
        }
        setAt(i);
      } else if ((e.key === "Enter" || e.key === "ArrowRight") && can(at)) {
        eat();
        const it = items[at] as any;
        if (it.submenu) setSub(at);
        else if (e.key === "Enter") choose(it);
      } else if (e.key === "ArrowLeft" && onLeft) {
        eat();
        onLeft();
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey) {
        const i = items.findIndex((it, n) => can(n) && (it as any).label.toLowerCase().startsWith(e.key.toLowerCase()));
        eat();
        if (i >= 0) setAt(i);
      }
    };
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  });
  const choose = (it: any) => {
    closePopups();
    focusDoc();
    it.run?.();
  };
  return (
    <div className="menu" role="menu">
      {items.map((it, i) =>
        it.type === "separator" ? (
          <div key={i} className="menu-sep" role="separator" />
        ) : it.type === "header" ? (
          <div key={i} className="menu-head">
            {it.label}
          </div>
        ) : (
          <div
            key={i}
            role="menuitem"
            aria-disabled={it.disabled}
            aria-haspopup={it.submenu ? "menu" : undefined}
            className={`menu-item${at === i ? " at" : ""}${it.disabled ? " off" : ""}${it.bold ? " bold" : ""}`}
            onMouseEnter={() => {
              setAt(i);
              clearTimeout(timer.current);
              timer.current = window.setTimeout(() => setSub(it.submenu && !it.disabled ? i : -1), 180);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (it.disabled) return;
              if (it.submenu) setSub(i);
              else choose(it);
            }}
          >
            <span className="menu-ico">{it.checked ? <span className="menu-check"><Icon name="check" size={12} /></span> : it.swatch ? <span className="swatch" style={{ background: it.swatch }} /> : it.icon ? <Icon name={it.icon} /> : null}</span>
            <span className="menu-text">{it.label}</span>
            <span className="menu-key">{it.shortcut}</span>
            <span className="menu-more">{it.submenu ? "▸" : ""}</span>
            {sub === i && it.submenu && <Sub items={it.submenu} onLeft={() => setSub(-1)} />}
          </div>
        ),
      )}
    </div>
  );
}
function Sub({ items, onLeft }: { items: MenuItem[]; onLeft: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {
    const row = ref.current!.parentElement!.getBoundingClientRect();
    const r = ref.current!.getBoundingClientRect();
    setStyle({ left: row.right + r.width > innerWidth - 4 ? row.left - r.width + 3 : row.right - 3, top: Math.max(4, Math.min(row.top - 3, innerHeight - r.height - 4)) });
  }, []);
  return (
    <div ref={ref} className="popup sub" style={style}>
      <Menu items={items} onLeft={onLeft} />
    </div>
  );
}

// ---- colours -----------------------------------------------------------------------------------
import { shade } from "../engine/chart";
import { ed } from "../app/state";
const STANDARD = ["#C00000", "#FF0000", "#FFC000", "#FFFF00", "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0"];
export function themeColors(): string[] {
  const t = Object.fromEntries(ed().getDocumentThemeColors().map((c) => [c.slot, c.hex.startsWith("#") ? c.hex : `#${c.hex}`]));
  const d = ["#FFFFFF", "#000000", "#EEECE1", "#1F497D", "#4F81BD", "#C0504D", "#9BBB59", "#8064A2", "#4BACC6", "#F79646"];
  return ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"].map((s, i) => t[s] ?? d[i]);
}
export function Palette({ none, onPick, value }: { none?: string; onPick: (hex: string | null) => void; value?: string | null }) {
  const theme = themeColors();
  const pick = (c: string | null) => {
    closePopups();
    focusDoc();
    onPick(c);
  };
  const cell = (c: string, k: string) => <button key={k} type="button" className={`pal-cell${value?.toLowerCase() === c.toLowerCase() ? " on" : ""}`} style={{ background: c }} title={c.toUpperCase()} aria-label={c} onClick={() => pick(c)} />;
  return (
    <div className="palette">
      {none && (
        <button type="button" className="pal-none" onClick={() => pick(null)}>
          <span className="swatch" style={{ background: none === "Automatic" ? "#000" : "#fff" }} /> {none}
        </button>
      )}
      <div className="pal-head">Theme colours</div>
      <div className="pal-row">{theme.map((c, i) => cell(c, `t${i}`))}</div>
      {[0.8, 0.6, 0.4, -0.25, -0.5].map((s) => (
        <div className="pal-row tight" key={s}>
          {theme.map((c, i) => cell(shade(c, i === 0 ? -(1 - Math.abs(s)) * 0.6 - 0.05 : i === 1 ? 0.95 - Math.abs(s) * 0.9 : s), `${s}${i}`))}
        </div>
      ))}
      <div className="pal-head">Standard colours</div>
      <div className="pal-row">{STANDARD.map((c) => cell(c, c))}</div>
      <label className="pal-more">
        <Icon name="themes" /> More colours…
        <input type="color" defaultValue={value ?? "#4F81BD"} onChange={(e) => onPick(e.target.value)} />
      </label>
    </div>
  );
}
const HIGHLIGHTS: [string, string][] = [["yellow", "#FFFF00"], ["green", "#00FF00"], ["cyan", "#00FFFF"], ["magenta", "#FF00FF"], ["blue", "#0000FF"], ["red", "#FF0000"], ["darkBlue", "#000080"], ["darkCyan", "#008080"], ["darkGreen", "#008000"], ["darkMagenta", "#800080"], ["darkRed", "#800000"], ["darkYellow", "#808000"], ["darkGray", "#808080"], ["lightGray", "#C0C0C0"], ["black", "#000000"]];
export const highlightHex = (n: string) => HIGHLIGHTS.find(([k]) => k === n)?.[1] ?? "#FFFF00";
export function HighlightPalette({ onPick }: { onPick: (name: string | null) => void }) {
  const go = (n: string | null) => {
    closePopups();
    focusDoc();
    onPick(n);
  };
  return (
    <div className="palette hl">
      <div className="hl-grid">
        {HIGHLIGHTS.map(([n, c]) => (
          <button key={n} type="button" className="pal-cell big" style={{ background: c }} aria-label={n} title={n.replace(/([A-Z])/g, " $1").toLowerCase()} onClick={() => go(n)} />
        ))}
      </div>
      <button type="button" className="pal-none" onClick={() => go(null)}>
        <span className="swatch" style={{ background: "#fff" }} /> No colour
      </button>
    </div>
  );
}
