// The Office 2007 dialog frame: caption, fields, buttons. Escape closes, focus stays inside and goes back.
import { useEffect, useRef, type ReactNode } from "react";
import { closeDialog } from "../app/state";
import { Icon } from "./icons";

export function Dialog({ title, children, width = 440, buttons, onClose = closeDialog, onOk, modeless }: { title: string; children: ReactNode; width?: number; buttons?: ReactNode; onClose?: () => void; onOk?: () => void; modeless?: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    el.style.left = `${modeless ? Math.max(8, innerWidth - r.width - 330) : Math.max(8, (innerWidth - r.width) / 2)}px`;
    el.style.top = `${Math.max(34, modeless ? 190 : (innerHeight - r.height) / 2.4)}px`;
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>("[autofocus], .dlg-body input:not([type=radio]):not([disabled]), .dlg-body select, .dlg-body textarea, .btn.primary") ?? el).focus();
    const a = document.activeElement as HTMLInputElement;
    if (a?.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=color])")) a.select();
  }, [modeless]);
  // a button that was pressed and is gone takes the focus with it, and Escape would no longer be heard here
  useEffect(() => {
    if (!modeless && document.activeElement === document.body) ref.current!.focus();
  });
  const box = (
    <form
      ref={ref}
      className="dlg"
      role="dialog"
      aria-modal={!modeless}
      aria-label={title}
      tabIndex={-1}
      style={{ width }}
      onSubmit={(e) => (e.preventDefault(), onOk?.())}
      onKeyDown={(e) => {
        if (e.key === "Escape") (e.stopPropagation(), e.preventDefault(), onClose());
        if (e.key !== "Tab" || modeless) return;
        const all = [...ref.current!.querySelectorAll<HTMLElement>("button,input,select,textarea,a[href],[tabindex='0']")].filter((q) => !(q as HTMLButtonElement).disabled && q.offsetParent);
        const i = all.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) (e.preventDefault(), all.at(-1)?.focus());
        else if (!e.shiftKey && i === all.length - 1) (e.preventDefault(), all[0]?.focus());
      }}
    >
      <div
        className="dlg-cap"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          const el = ref.current!;
          drag.current = { x: e.clientX, y: e.clientY, l: el.offsetLeft, t: el.offsetTop };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          ref.current!.style.left = `${Math.max(40 - ref.current!.offsetWidth, Math.min(innerWidth - 60, d.l + e.clientX - d.x))}px`;
          ref.current!.style.top = `${Math.max(30, Math.min(innerHeight - 30, d.t + e.clientY - d.y))}px`;
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <span>{title}</span>
        <button type="button" className="dlg-x" aria-label="Close" title="Close (Esc)" onClick={onClose}>
          <Icon name="close" size={12} />
        </button>
      </div>
      <div className="dlg-body">{children}</div>
      {buttons && <div className="dlg-foot">{buttons}</div>}
    </form>
  );
  return modeless ? box : <div className="dlg-shade">{box}</div>;
}
export const Btn = ({ children, primary, danger, disabled, onClick, submit, title }: { children: ReactNode; primary?: boolean; danger?: boolean; disabled?: boolean; onClick?: () => void; submit?: boolean; title?: string }) => (
  <button type={submit ? "submit" : "button"} className={`btn${primary ? " primary" : ""}${danger ? " danger" : ""}`} disabled={disabled} onClick={onClick} title={title}>
    {children}
  </button>
);
export const OkCancel = ({ ok = "OK", disabled }: { ok?: string; disabled?: boolean }) => (
  <>
    <Btn primary submit disabled={disabled}>
      {ok}
    </Btn>
    <Btn onClick={closeDialog}>Cancel</Btn>
  </>
);
export const Field = ({ label, children, wide, hint }: { label: string; children: ReactNode; wide?: boolean; hint?: string }) => (
  <label className={`field${wide ? " wide" : ""}`}>
    <span>{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>
);
export const Check = ({ label, value, onChange, disabled, hint }: { label: string; value: boolean | undefined; onChange: (v: boolean) => void; disabled?: boolean; hint?: string }) => (
  <label className="check">
    <input type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span>
      {label}
      {hint && <small>{hint}</small>}
    </span>
  </label>
);
export const Pick = <T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label?: string }) => (
  <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value as T)}>
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
);
export const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="part">
    <legend>{title}</legend>
    {children}
  </fieldset>
);
