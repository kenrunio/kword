// The ribbon's parts: groups that fold up when the window is narrow, big and small buttons, combos.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { focusDoc } from "../app/state";
import { Icon } from "./icons";
import { closePopups, openPopup, showMenu, type MenuItem } from "./popup";

export interface Btn {
  icon: string;
  label: string;
  /** Tooltip body: one line on what it does. */
  tip?: string;
  shortcut?: string;
  run?: () => void;
  on?: boolean;
  off?: boolean;
  /** Why it is off, for the tooltip. */
  why?: string;
  menu?: MenuItem[] | (() => MenuItem[]);
  pop?: () => ReactNode;
  /** colour bar under the icon */
  bar?: string;
  hide?: boolean;
  kt?: string;
}
const tipOf = (b: Btn) => `${b.label.replace(/…$/, "")}${b.shortcut ? ` (${b.shortcut})` : ""}${b.tip ? `\n${b.tip}` : ""}${b.off && b.why ? `\n${b.why}` : ""}`;
const drop = (b: Btn, el: HTMLElement) => (b.pop ? openPopup(el, b.pop()) : showMenu(el, typeof b.menu === "function" ? b.menu() : b.menu!));

export function Big(b: Btn) {
  const both = b.run && (b.menu || b.pop);
  const face = (
    <>
      <span className="ico32">
        <Icon name={b.icon} size={32} />
      </span>
      {!both && <Label text={b.label} arrow={!!(b.menu || b.pop)} />}
    </>
  );
  if (!both)
    return (
      <button type="button" className={`rb big${b.on ? " on" : ""}`} disabled={b.off} title={tipOf(b)} aria-label={b.label} aria-pressed={b.on} data-kt={b.kt} onMouseDown={(e) => e.preventDefault()} onClick={(e) => (b.run ? (b.run(), closeIfFolded(e.currentTarget)) : drop(b, e.currentTarget))}>
        {face}
      </button>
    );
  return (
    <span className={`rb-split big${b.on ? " on" : ""}${b.off ? " off" : ""}`}>
      <button type="button" className="rb big top" disabled={b.off} title={tipOf(b)} aria-label={b.label} data-kt={b.kt} onMouseDown={(e) => e.preventDefault()} onClick={b.run}>
        {face}
      </button>
      <button type="button" className="rb big bottom" disabled={b.off} title={`${b.label} options`} aria-label={`${b.label} options`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => drop(b, e.currentTarget)}>
        <Label text={b.label} arrow />
      </button>
    </span>
  );
}
function Label({ text, arrow }: { text: string; arrow: boolean }) {
  return (
    <span className="rb-label">
      {text.replace(/…$/, "")}
      {arrow && <i className="arr"> ▾</i>}
    </span>
  );
}
const closeIfFolded = (el: HTMLElement) => el.closest(".popup") && closePopups();
/** Small button: icon alone, or icon and words. */
export function Small({ words, ...b }: Btn & { words?: boolean }) {
  const main = (split: boolean) => (
    <button type="button" className={`rb small${b.on ? " on" : ""}${words ? " words" : ""}`} disabled={b.off} title={tipOf(b)} aria-label={b.label} aria-pressed={b.on} data-kt={b.kt} onMouseDown={(e) => e.preventDefault()} onClick={(e) => (b.run ? (b.run(), closeIfFolded(e.currentTarget)) : drop(b, e.currentTarget))}>
      <span className="ico16">
        <Icon name={b.icon} />
        {b.bar && <i className="bar" style={{ background: b.bar }} />}
      </span>
      {words && <span>{b.label.replace(/…$/, "")}</span>}
      {!split && !b.run && <i className="arr">▾</i>}
    </button>
  );
  if (!b.run || !(b.menu || b.pop)) return main(false);
  return (
    <span className={`rb-split${b.off ? " off" : ""}`}>
      {main(true)}
      <button type="button" className="rb small arrow" disabled={b.off} title={`${b.label} options`} aria-label={`${b.label} options`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => drop(b, e.currentTarget)}>
        <i className="arr">▾</i>
      </button>
    </span>
  );
}
export const Stack = ({ children }: { children: ReactNode }) => <div className="rb-stack">{children}</div>;
export const Row = ({ children }: { children: ReactNode }) => <div className="rb-row">{children}</div>;
export const Rule = () => <span className="rb-rule" />;

export interface GroupProps {
  label: string;
  icon: string;
  launch?: () => void;
  launchTip?: string;
  children: ReactNode;
}
export const Group = (_: GroupProps) => null;

/** Lays groups out, folding them into single buttons from the right when they do not fit. */
export function RibbonBody({ groups, tab }: { groups: { props: GroupProps; key: string }[]; tab: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fold, setFold] = useState(0);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => setFold(0), [width, tab, groups.length]);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (el.scrollWidth > el.clientWidth + 1 && fold < groups.length) setFold(fold + 1);
  });
  return (
    <div className="ribbon-body" ref={ref} role="tabpanel" aria-label={tab}>
      {groups.map((g, i) => (i >= groups.length - fold ? <Folded key={g.key} {...g.props} /> : <Shown key={g.key} {...g.props} />))}
    </div>
  );
}
function Shown({ label, children, launch, launchTip }: GroupProps) {
  return (
    <div className="group" role="group" aria-label={label}>
      <div className="group-in">{children}</div>
      <div className="group-foot">
        <span>{label}</span>
        {launch && (
          <button type="button" className="launch" title={launchTip ?? `${label} dialog`} aria-label={launchTip ?? `${label} dialog`} onMouseDown={(e) => e.preventDefault()} onClick={launch}>
            <svg width="9" height="9" viewBox="0 0 9 9">
              <path d="M.5 5V.500H5M3.500 3.500L8 8M8 5v3H5" fill="none" stroke="currentColor" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
function Folded(p: GroupProps) {
  return (
    <button type="button" className="rb big folded" title={p.label} onMouseDown={(e) => e.preventDefault()} onClick={(e) => openPopup(e.currentTarget, <FoldedBody {...p} />)}>
      <span className="ico32 framed">
        <Icon name={p.icon} size={24} />
      </span>
      <Label text={p.label} arrow />
    </button>
  );
}
const FoldedBody = (p: GroupProps) => (
  <div className="ribbon-body floating">
    <Shown {...p} />
  </div>
);

/** An editable box with a list: font name and size. */
export function Combo({ value, options, width, label, onPick, render, numeric, kt }: { value: string; options: string[]; width: number; label: string; onPick: (v: string) => void; render?: (o: string) => ReactNode; numeric?: boolean; kt?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const pick = (v: string) => {
    setDraft(null);
    closePopups();
    onPick(v);
    focusDoc();
  };
  const list = () => openPopup(box.current!, <ComboList options={options} value={value} width={Math.max(width, numeric ? 60 : 230)} render={render} onPick={pick} />, true);
  return (
    <span className="combo" ref={box} style={{ width }}>
      <input
        value={draft ?? value}
        aria-label={label}
        title={label}
        data-kt={kt}
        inputMode={numeric ? "decimal" : undefined}
        onFocus={(e) => (setDraft(value), requestAnimationFrame(() => e.target.select?.()))}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const v = e.target.value;
          setDraft(v);
          // finish the name as it is typed
          const m = !numeric && v.length > (draft ?? "").length && options.find((o) => o.toLowerCase().startsWith(v.toLowerCase()));
          if (m) {
            const el = e.target;
            setDraft(m);
            requestAnimationFrame(() => el.setSelectionRange(v.length, m.length));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.preventDefault(), draft?.trim() && pick(draft.trim()));
          else if (e.key === "Escape") (e.stopPropagation(), setDraft(null), focusDoc());
          else if (e.key === "ArrowDown") (e.preventDefault(), list());
        }}
      />
      <button type="button" tabIndex={-1} aria-label={`${label} list`} onMouseDown={(e) => e.preventDefault()} onClick={list}>
        <i className="arr">▾</i>
      </button>
    </span>
  );
}
function ComboList({ options, value, width, render, onPick }: { options: string[]; value: string; width: number; render?: (o: string) => ReactNode; onPick: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(Math.max(0, options.indexOf(value)));
  useLayoutEffect(() => ref.current?.children[at]?.scrollIntoView({ block: "nearest" }), [at]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
      if (d) (e.preventDefault(), e.stopPropagation(), setAt((a) => Math.max(0, Math.min(options.length - 1, a + d))));
      else if (e.key === "Enter") (e.preventDefault(), e.stopPropagation(), onPick(options[at]));
    };
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  });
  return (
    <div className="combo-list" ref={ref} style={{ width }} role="listbox">
      {options.map((o, i) => (
        <div key={o} role="option" aria-selected={o === value} className={i === at ? "at" : ""} onMouseEnter={() => setAt(i)} onClick={() => onPick(o)}>
          {render ? render(o) : o}
        </div>
      ))}
    </div>
  );
}
/** Pick a table's size by pointing. */
export function TableGrid({ onPick }: { onPick: (rows: number, cols: number) => void }) {
  const [at, setAt] = useState([0, 0]);
  return (
    <div className="grid-pick">
      <div className="menu-head">{at[0] ? `${at[1]} × ${at[0]} table` : "Insert table"}</div>
      <div className="grid-cells" onMouseLeave={() => setAt([0, 0])}>
        {Array.from({ length: 80 }, (_, i) => {
          const [r, c] = [Math.floor(i / 10) + 1, (i % 10) + 1];
          return <button key={i} type="button" aria-label={`${c} by ${r} table`} className={r <= at[0] && c <= at[1] ? "on" : ""} onMouseEnter={() => setAt([r, c])} onFocus={() => setAt([r, c])} onClick={() => (closePopups(), focusDoc(), onPick(r, c))} />;
        })}
      </div>
    </div>
  );
}
