// Right click: the mini toolbar and a menu for what is under the pointer.
import { app, call, ed, openDialog, x } from "../app/state";
import * as c from "../app/commands";
import { runOnSelection } from "../ai/engine";
import { addWord, ignoreAll, missAt, suggest } from "../spell/spell";
import { Icon } from "./icons";
import { Palette, HighlightPalette, openPopup, showMenu, type MenuItem } from "./popup";
import { last } from "./tabs";

function Mini({ at }: { at: { x: number; y: number } }) {
  const m = ed().snapshot().formatting ?? {};
  const b = (icon: string, label: string, run: () => void, on = false) => (
    <button type="button" className={`rb small${on ? " on" : ""}`} title={label} aria-label={label} onClick={run}><Icon name={icon} /></button>
  );
  return (
    <div className="mini">
      <span className="mini-font">{m.fontFamily ?? "Font"} {m.fontSizePt ?? ""}</span>
      {b("grow", "Grow Font", () => x({ type: "increaseFontSize" }))}
      {b("shrink", "Shrink Font", () => x({ type: "decreaseFontSize" }))}
      {b("bold", "Bold", c.mark("bold"), !!m.bold)}
      {b("italic", "Italic", c.mark("italic"), !!m.italic)}
      {b("align-center", "Centre", c.align("center"), m.alignment === "center")}
      {b("highlight", "Highlight", () => openPopup(at, <HighlightPalette onPick={(n) => c.format({ highlight: n ?? "none" })} />))}
      {b("font-color", "Font Colour", () => openPopup(at, <Palette none="Automatic" onPick={(h) => (h && (last.color = h), c.fontColor(h))} />))}
      {b("bullets", "Bullets", c.list("bullet"))}
      {b("indent", "Increase Indent", c.indent(1))}
    </div>
  );
}
export async function contextMenu(e: MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
  const at = { x: e.clientX, y: e.clientY };
  const miss = missAt(at.x, at.y);
  if (miss) {
    const list = await suggest(miss.word);
    const swap = (w: string) => () => x({ type: "replaceMatch", match: { blockId: miss.blockId, start: miss.start, length: miss.length } as any, text: w });
    return showMenu(at, [...(list.length ? list.slice(0, 6).map((w): MenuItem => ({ label: w, bold: true, run: swap(w) })) : [{ label: "No suggestions", disabled: true } as MenuItem]), { type: "separator" }, { label: "Ignore all", run: () => ignoreAll(miss.word) }, { label: "Add to dictionary", run: () => addWord(miss.word) }, { type: "separator" }, { label: "Spelling…", icon: "spell", shortcut: "F7", run: () => openDialog("spelling") }]);
  }
  const s = ed().snapshot();
  const none = s.selectionCollapsed && !s.image && !s.chart;
  const link = ed().query({ type: "hyperlinkAt" } as any) as any;
  const items: MenuItem[] = [
    { label: "Cut", icon: "cut", shortcut: "Ctrl+X", disabled: none, run: c.cut },
    { label: "Copy", icon: "copy", shortcut: "Ctrl+C", disabled: none, run: c.copy },
    { label: "Paste", icon: "paste", shortcut: "Ctrl+V", run: () => void c.paste() },
    { label: "Paste text only", shortcut: "Ctrl+Shift+V", run: () => void c.paste(true) },
    { type: "separator" },
  ];
  if (!none && !s.image && !s.chart)
    items.push(
      { label: "AI", icon: "spark", submenu: [...c.AI_ACTIONS.map((a): MenuItem => ({ label: a.label, icon: a.icon, run: () => runOnSelection(a.ask, a.label) })), { label: "Tone", icon: "tone", submenu: c.TONES.map((t) => ({ label: t, run: c.toneOf(t) })) }, { label: "Translate", icon: "translate", submenu: c.LANGS.map((l) => ({ label: l, run: c.translateTo(l) })) }, { type: "separator" }, { label: "Ask about this…", run: () => openDialog("askAi") }] },
      { type: "separator" },
    );
  const own = s.image && app().picked?.id === s.image.id ? app().picked! : null;
  if (own) items.push({ label: "Edit data…", icon: "table", bold: true, run: () => openDialog("design", { edit: own.spec }) }, { type: "separator" });
  if (s.chart) items.push({ label: "Edit data…", icon: "table", run: () => openDialog("chart", { edit: s.chart!.drawingNodeId }) }, { type: "separator" });
  else if (s.image) items.push(...(own ? [] : [{ label: "Change picture…", icon: "picture", run: () => void c.swapPicture() } as MenuItem]), { label: "Size and alt text…", icon: "alt-text", run: () => openDialog("image") }, { label: "Text wrapping", icon: "wrap", submenu: ([["inline", "In line with text"], ["square", "Square"], ["topAndBottom", "Top and bottom"], ["behind", "Behind text"], ["inFront", "In front of text"]] as const).map(([t, l]) => ({ label: l, checked: s.image!.wrap === t, run: () => x({ type: "setImageWrapType", target: t }) })) }, { type: "separator" });
  if (s.table)
    items.push(
      { label: "Insert", icon: "row-below", submenu: [{ label: "Columns to the left", icon: "col-left", run: () => x({ type: "insertColumn", where: "left" }) }, { label: "Columns to the right", icon: "col-right", run: () => x({ type: "insertColumn", where: "right" }) }, { label: "Rows above", icon: "row-above", run: () => x({ type: "insertRow", where: "above" }) }, { label: "Rows below", icon: "row-below", run: () => x({ type: "insertRow", where: "below" }) }] },
      { label: "Delete", icon: "table-delete", submenu: [{ label: "Cells…", run: () => openDialog("deleteCells") }, { label: "Columns", run: () => x({ type: "deleteColumn" }) }, { label: "Rows", run: () => x({ type: "deleteRow" }) }, { label: "Table", run: () => x({ type: "deleteTable" }) }] },
      ...(s.table.selectedRows * s.table.selectedColumns > 1 ? [{ label: "Merge cells", icon: "merge", run: () => x({ type: "mergeCells" }) } as MenuItem] : [{ label: "Split cells…", icon: "split", run: () => openDialog("splitCell") } as MenuItem]),
      { label: "Table properties…", run: () => openDialog("tableProps") },
      { type: "separator" },
    );
  if (s.tocContext) items.push({ label: "Update table of contents", icon: "refresh", shortcut: "F9", run: () => x({ type: "refreshToc", mode: "entire" }) }, { type: "separator" });
  items.push({ label: "Font…", icon: "font-color", shortcut: "Ctrl+D", run: () => openDialog("font") }, { label: "Paragraph…", icon: "align-left", run: () => openDialog("paragraph") });
  if (link?.href) items.push({ label: "Edit hyperlink…", icon: "link", run: () => openDialog("link") }, { label: "Open hyperlink", run: () => void call("openLink", link.href) }, { label: "Remove hyperlink", run: () => x({ type: "removeHyperlink" } as any) });
  else items.push({ label: "Hyperlink…", icon: "link", shortcut: "Ctrl+K", run: () => openDialog("link") });
  items.push({ label: "New comment", icon: "comment", run: c.newComment });
  void app;
  showMenu(at, items, <Mini at={at} />);
}
