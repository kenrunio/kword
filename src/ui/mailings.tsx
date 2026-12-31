// The Mailings tab's dialogs, and Compare Documents.
import { useMemo, useState } from "react";
import { app, call, closeDialog, fail, notify, set } from "../app/state";
import * as files from "../app/files";
import * as mm from "../app/merging";
import { ROLES, matchFields, readCsv, writeCsv, type Match, type Sheet } from "../doc/list";
import { ENVELOPES, LABELS, context, fieldXml, fill, greetingCode, ADDRESS, mergeCode, type Name } from "../doc/merge";
import { COMPARE_DEFAULTS, compareDocs } from "../doc/compare";
import { Btn, Check, Dialog, Field, OkCancel, Part, Pick } from "./dialog";

const after = (fn: () => unknown) => () => {
  closeDialog();
  setTimeout(() => void fn(), 0);
};
const num = (n: number) => n.toLocaleString("en-US");

// ---- the list ---------------------------------------------------------------------------------
function SheetPick({ sheets, pick }: { sheets: Sheet[]; pick: (n: string) => void }) {
  const [v, setV] = useState(sheets[0].name);
  return (
    <Dialog title="Select Table" width={420} onOk={after(() => pick(v))} buttons={<OkCancel />}>
      <p className="lead">Which sheet has the recipients?</p>
      <div className="listbox" role="listbox" aria-label="Sheets">
        {sheets.map((s) => <label key={s.name} className="check"><input type="radio" name="sheet" checked={v === s.name} onChange={() => setV(s.name)} /><span>{s.name}<small>{num(s.rows.length)} {s.rows.length === 1 ? "row" : "rows"}: {s.fields.slice(0, 5).join(", ")}{s.fields.length > 5 ? "…" : ""}</small></span></label>)}
      </div>
    </Dialog>
  );
}
const SHOW = 300;
function Recipients() {
  const m = mm.useMerging();
  const [find, setFind] = useState("");
  const [sort, setSort] = useState<{ f: number; down: boolean } | null>(null);
  const [out, setOut] = useState(new Set(m.out));
  const seen = useMemo(() => {
    const q = find.trim().toLowerCase();
    return m.rows.flatMap((r, i) => (!q || r.some((c) => c.toLowerCase().includes(q)) ? [i] : []));
  }, [find, m.rows]);
  const order = (a: number, b: number) => m.rows[a][sort!.f].localeCompare(m.rows[b][sort!.f], undefined, { numeric: true, sensitivity: "base" }) * (sort!.down ? -1 : 1);
  const list = sort ? [...seen].sort(order) : seen;
  const tick = (ids: number[], on: boolean) => {
    const n = new Set(out);
    for (const i of ids) on ? n.delete(i) : n.add(i);
    setOut(n);
  };
  const same = () => {
    const by = m.match.email ? m.fields.indexOf(m.match.email) : -1;
    const keys = new Set<string>();
    const twice = m.rows.flatMap((r, i) => {
      const k = (by >= 0 && r[by] ? r[by] : r.join("\u0001")).toLowerCase();
      return keys.has(k) ? [i] : (keys.add(k), []);
    });
    tick(twice, false);
    notify("info", twice.length ? `${num(twice.length)} repeated ${twice.length === 1 ? "recipient" : "recipients"} unticked${by >= 0 ? `, matched by ${m.match.email}` : ""}.` : "No recipient is there twice.");
  };
  const save = () => {
    // the order on screen is the order of the merge
    const rows = sort ? [...m.rows.keys()].sort(order) : [...m.rows.keys()];
    mm.patchMerge({ rows: rows.map((i) => m.rows[i]), out: new Set(rows.flatMap((i, at) => (out.has(i) ? [at] : []))), view: null });
    if (m.view !== null) setTimeout(() => void mm.preview(0), 0);
  };
  const some = list.filter((i) => !out.has(i)).length;
  return (
    <Dialog title="Mail Merge Recipients" width={820} onOk={after(save)} buttons={<OkCancel />}>
      <div className="row merge-tools">
        <input type="search" className="merge-find" placeholder="Search the list" aria-label="Search the list" value={find} onChange={(e) => setFind(e.target.value)} />
        <Btn onClick={same}>Untick repeats</Btn>
        <span className="grow" />
        <span className="muted">{num(m.rows.length - out.size)} of {num(m.rows.length)} ticked</span>
      </div>
      <div className="merge-list">
        <table>
          <thead><tr>
            <th><input type="checkbox" aria-label="Tick every one shown" checked={some === list.length && some > 0} ref={(e) => void (e && (e.indeterminate = some > 0 && some < list.length))} onChange={(e) => tick(list, e.target.checked)} /></th>
            {m.fields.map((f, i) => <th key={f} aria-sort={sort?.f === i ? (sort.down ? "descending" : "ascending") : undefined}><button type="button" onClick={() => setSort(sort?.f === i ? { f: i, down: !sort.down } : { f: i, down: false })}>{f}{sort?.f === i ? (sort.down ? " ▼" : " ▲") : ""}</button></th>)}
          </tr></thead>
          <tbody>{list.slice(0, SHOW).map((i) => <tr key={i} className={out.has(i) ? "off" : ""} onClick={(e) => !(e.target as HTMLElement).matches("input") && tick([i], out.has(i))}><td><input type="checkbox" aria-label={`Include ${m.rows[i].slice(0, 2).join(" ")}`} checked={!out.has(i)} onChange={(e) => tick([i], e.target.checked)} /></td>{m.rows[i].map((c, k) => <td key={k} dir="auto" title={c}>{c}</td>)}</tr>)}</tbody>
        </table>
        {!list.length && <p className="empty">Nothing in the list matches “{find}”.</p>}
      </div>
      <p className="muted">{list.length > SHOW ? `Showing the first ${SHOW} of ${num(list.length)}. Search to narrow them down; the ticks apply to all.` : `From ${m.file.split(/[\\/]/).pop()}${m.sheets.length > 1 ? `, sheet ${m.sheet}` : ""}. To change a name or address, change it in that file and choose it again.`}</p>
    </Dialog>
  );
}
const START = ["Title", "First Name", "Last Name", "Company", "Address 1", "City", "Postal Code", "Country", "E-mail"];
function TypeList() {
  const [fields, setFields] = useState(START);
  const [rows, setRows] = useState<string[][]>([START.map(() => ""), START.map(() => ""), START.map(() => "")]);
  const put = (r: number, c: number, v: string) => {
    const n = rows.map((q) => [...q]);
    n[r][c] = v;
    if (r === rows.length - 1 && v) n.push(fields.map(() => ""));
    setRows(n);
  };
  const paste = (e: React.ClipboardEvent, r: number, c: number) => {
    const t = e.clipboardData.getData("text");
    if (!/[\t\n]/.test(t.trim())) return;
    e.preventDefault();
    const cells = t.replace(/\r?\n$/, "").split(/\r?\n/).map((l) => l.split("\t"));
    const n = rows.map((q) => [...q]);
    cells.forEach((l, i) => {
      while (n.length <= r + i + 1) n.push(fields.map(() => ""));
      l.forEach((v, k) => c + k < fields.length && (n[r + i][c + k] = v.trim()));
    });
    setRows(n);
  };
  const full = rows.filter((r) => r.some((c) => c.trim()));
  const save = async () => {
    try {
      const p: string | null = await call("saveDialog", "Recipients.csv", "csv");
      if (!p) return;
      const text = writeCsv(fields, full);
      await call("save", p, new TextEncoder().encode(text), true);
      closeDialog();
      mm.useSheet(p, [readCsv(text, p.split(/[\\/]/).pop())], "");
    } catch (e) {
      fail(e);
    }
  };
  return (
    <Dialog title="New Address List" width={860} onOk={() => full.length && void save()} buttons={<><Btn primary submit disabled={!full.length}>Save the list…</Btn><Btn onClick={closeDialog}>Cancel</Btn></>}>
      <p className="muted">Type the recipients, or paste rows copied from Excel. Click a column's name to change it.</p>
      <div className="merge-list edit">
        <table>
          <thead><tr>{fields.map((f, i) => <th key={i}><input aria-label={`Name of column ${i + 1}`} value={f} onChange={(e) => setFields(fields.map((q, k) => (k === i ? e.target.value : q)))} /></th>)}<th><button type="button" title="Add a column" aria-label="Add a column" onClick={() => (setFields([...fields, `Field ${fields.length + 1}`]), setRows(rows.map((r) => [...r, ""])))}>+</button></th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}><input dir="auto" aria-label={`${fields[k]}, row ${i + 1}`} autoFocus={!i && !k} value={c} onPaste={(e) => paste(e, i, k)} onChange={(e) => put(i, k, e.target.value)} /></td>)}<td><button type="button" title="Remove this row" aria-label={`Remove row ${i + 1}`} onClick={() => rows.length > 1 && setRows(rows.filter((_q, k) => k !== i))}>✕</button></td></tr>)}</tbody>
        </table>
      </div>
    </Dialog>
  );
}
function MatchDlg() {
  const m = mm.useMerging();
  const [v, setV] = useState<Match>(m.match);
  return (
    <Dialog title="Match Fields" width={460} onOk={after(() => (mm.patchMerge({ match: v }), m.view !== null && mm.preview(m.view)))} buttons={<><Btn onClick={() => setV(matchFields(m.fields))}>Reset</Btn><span className="grow" /><OkCancel /></>}>
      <p className="muted">The address block and greeting line look for these. Say which of your columns each one is.</p>
      <div className="match">{ROLES.map(([r, l]) => <label key={r}><span>{l}</span><Pick label={l} value={v[r] ?? ""} options={[["", "(not in the list)"], ...m.fields.map((f) => [f, f] as [string, string])]} onChange={(q) => setV({ ...v, [r]: q || undefined })} /></label>)}</div>
    </Dialog>
  );
}
/** What a code says for the first recipient. */
function sample(code: string): string {
  const use = mm.using();
  if (!use.length) return "";
  const p = new DOMParser().parseFromString(`<w:p xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${fieldXml(code, "")}</w:p>`, "application/xml").documentElement;
  fill(p, context(mm.dataOf(), use, mm.merging().view ?? 0));
  return [...p.getElementsByTagName("*")].map((e) => (e.localName === "t" ? e.textContent : e.localName === "br" ? "\n" : "")).join("");
}
const Sample = ({ code }: { code: string }) => {
  const s = sample(code);
  return <Part title="Preview"><p className="merge-sample" dir="auto">{s || "Choose a recipient list to see an example."}</p></Part>;
};
function Address() {
  mm.useMerging();
  return (
    <Dialog title="Insert Address Block" width={440} onOk={after(mm.insertAddress)} buttons={<><Btn onClick={() => set({ dialogs: [...app().dialogs, { name: "mergeMatch" }] })}>Match Fields…</Btn><span className="grow" /><OkCancel /></>}>
      <p>The recipient's name, company and address, one under the other. Lines with nothing in them are left out.</p>
      <Sample code={ADDRESS} />
    </Dialog>
  );
}
function Greeting() {
  mm.useMerging();
  const [word, setWord] = useState("Dear");
  const [name, setName] = useState<Name>("first");
  const [end, setEnd] = useState(",");
  const [none, setNone] = useState("Dear Sir or Madam,");
  const code = greetingCode(word, name, end, none);
  return (
    <Dialog title="Insert Greeting Line" width={460} onOk={after(() => mm.insertCode(code))} buttons={<><Btn onClick={() => set({ dialogs: [...app().dialogs, { name: "mergeMatch" }] })}>Match Fields…</Btn><span className="grow" /><OkCancel /></>}>
      <div className="grid3">
        <Field label="Greeting"><Pick value={word} options={["Dear", "To", "Hello", "Hi", "שלום"].map((q) => [q, q] as [string, string])} onChange={setWord} /></Field>
        <Field label="Name"><Pick value={name} options={[["first", "Joshua"], ["full", "Joshua Randall"], ["title", "Mr. Randall"]]} onChange={setName} /></Field>
        <Field label="Ending"><Pick value={end} options={[[",", ", (comma)"], [":", ": (colon)"], ["", "(none)"]]} onChange={setEnd} /></Field>
      </div>
      <Field label="When there is no name" wide><input value={none} onChange={(e) => setNone(e.target.value.replace(/"/g, ""))} /></Field>
      <Sample code={code} />
    </Dialog>
  );
}
const OPS = [["=", "is"], ["<>", "is not"], ["<", "is less than"], [">", "is greater than"], ["<=", "is at most"], [">=", "is at least"], ["blank", "is empty"], ["some", "is not empty"]] as const;
function Rule({ kind }: { kind: "IF" | "SKIPIF" | "NEXTIF" }) {
  const m = mm.useMerging();
  const [f, setF] = useState(m.fields[0] ?? "");
  const [op, setOp] = useState<string>("=");
  const [v, setV] = useState("");
  const [yes, setYes] = useState("");
  const [no, setNo] = useState("");
  const q = (s: string) => `"${s.replace(/["\u0001]/g, "")}"`;
  const lone = op === "blank" || op === "some";
  const code = `${kind} \u0001${mergeCode(f)}\u0001 ${op === "blank" ? "=" : op === "some" ? "<>" : op} ${q(lone ? "" : v)}${kind === "IF" ? ` ${q(yes)} ${q(no)}` : ""}`;
  return (
    <Dialog title={{ IF: "Insert Word Field: If … Then … Else", SKIPIF: "Insert Word Field: Skip Record If", NEXTIF: "Insert Word Field: Next Record If" }[kind]} width={520} onOk={after(() => mm.insertCode(code))} buttons={<OkCancel />}>
      <div className="grid3">
        <Field label="If the column"><Pick value={f} options={m.fields.map((n) => [n, n] as [string, string])} onChange={setF} /></Field>
        <Field label="Comparison"><Pick value={op} options={OPS} onChange={setOp} /></Field>
        <Field label="Compare to"><input value={v} disabled={lone} onChange={(e) => setV(e.target.value)} /></Field>
      </div>
      {kind === "IF" ? <>
        <Field label="Write this" wide><textarea rows={2} dir="auto" value={yes} onChange={(e) => setYes(e.target.value)} /></Field>
        <Field label="Otherwise write this" wide><textarea rows={2} dir="auto" value={no} onChange={(e) => setNo(e.target.value)} /></Field>
        <Sample code={code} />
      </> : <p className="muted">{kind === "SKIPIF" ? "Recipients this is true for get no copy." : "The fields after this one use the next recipient when this is true."}</p>}
    </Dialog>
  );
}

// ---- finishing --------------------------------------------------------------------------------
function useRange() {
  const m = mm.useMerging();
  const n = mm.using().length;
  const [r, setR] = useState<"all" | "now" | "some">("all");
  const [a, setA] = useState("1");
  const [b, setB] = useState(String(n));
  const lo = Number(a);
  const hi = Number(b);
  const good = r !== "some" || (Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi >= lo && lo <= n);
  const use = () => {
    const all = mm.using();
    return r === "all" ? all : r === "now" ? [all[m.view ?? 0]] : all.slice(lo - 1, hi);
  };
  const ui = (
    <Part title="Merge records">
      <label className="check"><input type="radio" name="range" autoFocus checked={r === "all"} onChange={() => setR("all")} /><span>All {num(n)}</span></label>
      <label className="check"><input type="radio" name="range" checked={r === "now"} onChange={() => setR("now")} /><span>Current record ({num((m.view ?? 0) + 1)})</span></label>
      <div className="row"><label className="check"><input type="radio" name="range" checked={r === "some"} onChange={() => setR("some")} /><span>From</span></label><input className="n" inputMode="numeric" aria-label="First record" value={a} onFocus={() => setR("some")} onChange={(e) => setA(e.target.value)} /> to <input className="n" inputMode="numeric" aria-label="Last record" value={b} onFocus={() => setR("some")} onChange={(e) => setB(e.target.value)} /></div>
      {!good && <p className="bad-note">Give a first and last record between 1 and {num(n)}.</p>}
    </Part>
  );
  return { good, use, ui };
}
function Finish({ then = "" }: { then?: "" | "print" }) {
  const r = useRange();
  return <Dialog title={then ? "Merge to Printer" : "Merge to New Document"} width={380} onOk={after(() => mm.toDocument(r.use(), then))} buttons={<OkCancel disabled={!r.good} />}>{r.ui}<p className="muted">{then ? "The copies open in a new window, and the print window comes up over them." : "The copies open in a new window, where you can look them over and change any of them."}</p></Dialog>;
}
function Mail() {
  const m = mm.useMerging();
  const r = useRange();
  const [to, setTo] = useState(m.match.email ?? m.fields[0] ?? "");
  const [subject, setSubject] = useState("");
  const [as, setAs] = useState<"body" | "file">("body");
  const [how, setHow] = useState<"draft" | "send">("draft");
  const col = m.fields.indexOf(to);
  const bad = mm.using().filter((i) => !(m.rows[i][col] ?? "").split(/[;,]/).some(mm.addressOk)).length;
  return (
    <Dialog title="Merge to E-mail" width={500} onOk={after(() => mm.toMail({ to, subject, as, how, use: r.use() }))} buttons={<OkCancel ok="Continue" disabled={!r.good || !subject.trim() || col < 0} />}>
      <Field label="To" wide hint={bad ? `${num(bad)} of ${num(mm.using().length)} have no usable address in this column.` : undefined}><Pick value={to} options={m.fields.map((f) => [f, f] as [string, string])} onChange={setTo} /></Field>
      <Field label="Subject" wide hint={`You can use a column's name, like «${m.fields[0] ?? "Name"}».`}><input autoFocus dir="auto" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
      <div className="grid2">
        <Field label="The document goes"><Pick value={as} options={[["body", "In the message"], ["file", "As a Word attachment"]]} onChange={setAs} /></Field>
        <Field label="Outlook should"><Pick value={how} options={[["draft", "Save them as drafts"], ["send", "Send them now"]]} onChange={setHow} /></Field>
      </div>
      {r.ui}
      <p className="muted">The messages are made in Outlook on this computer, from its default account. You are asked once more before anything is made or sent.</p>
    </Dialog>
  );
}
function LabelsDlg() {
  const [i, setI] = useState("0");
  const [own, setOwn] = useState({ across: "3", down: "8", w: "70", h: "36", top: "4.5", left: "0" });
  const custom = i === "own";
  const n = Object.fromEntries(Object.entries(own).map(([k, v]) => [k, Number(v)])) as Record<keyof typeof own, number>;
  const l = custom ? { name: "Own size", page: [210, 297] as [number, number], across: n.across, down: n.down, size: [n.w, n.h] as [number, number], top: n.top, left: n.left, step: [n.w, n.h] as [number, number] } : LABELS[Number(i)];
  const good = !custom || (Object.values(n).every(Number.isFinite) && n.across >= 1 && n.down >= 1 && n.w > 5 && n.h > 5 && n.left + n.across * n.w <= 210.5 && n.top + n.down * n.h <= 297.5);
  return (
    <Dialog title="Label Options" width={470} onOk={after(() => mm.makeLabels(l))} buttons={<OkCancel disabled={!good} />}>
      <Field label="Label sheet" wide><Pick value={i} options={[...LABELS.map((q, k) => [String(k), q.name] as [string, string]), ["own", "Another size, on A4…"]]} onChange={setI} /></Field>
      {custom && <div className="grid3">{([["across", "Labels across"], ["down", "Labels down"], ["w", "Width, mm"], ["h", "Height, mm"], ["top", "Top margin, mm"], ["left", "Side margin, mm"]] as const).map(([k, t]) => <Field key={k} label={t}><input inputMode="decimal" value={own[k]} onChange={(e) => setOwn({ ...own, [k]: e.target.value })} /></Field>)}</div>}
      {!good && <p className="bad-note">These labels don't fit on an A4 sheet.</p>}
      <p className="muted">Each label starts with an address block. Change the first one as you like, then choose Update Labels to copy it to the rest. Print at 100%, not “fit to page”.</p>
    </Dialog>
  );
}
function EnvelopeDlg() {
  const [i, setI] = useState("0");
  const [from, setFrom] = useState("");
  return (
    <Dialog title="Envelope Options" width={420} onOk={after(() => mm.makeEnvelope(ENVELOPES[Number(i)].size, from))} buttons={<OkCancel />}>
      <Field label="Envelope size" wide><Pick value={i} options={ENVELOPES.map((q, k) => [String(k), q.name] as [string, string])} onChange={setI} /></Field>
      <Field label="Return address (optional)" wide><textarea rows={4} dir="auto" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
    </Dialog>
  );
}

// ---- compare ------------------------------------------------------------------------------------
const HERE = "\u0001";
const nameOf = (p: string) => (p === HERE ? `${app().file.name} (this document)` : p.split(/[\\/]/).pop()!);
function Side({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const list = [...new Set([value, HERE, ...app().settings.recent.filter((p) => /\.(docx|docm|dotx)$/i.test(p) && p !== app().file.path)])].filter(Boolean);
  return (
    <Field label={label} wide>
      <span className="row nowrap">
        <select value={value} aria-label={label} title={value === HERE ? undefined : value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {list.map((p) => <option key={p} value={p}>{nameOf(p)}</option>)}
        </select>
        <Btn title={`Browse for the ${label.toLowerCase()}`} onClick={() => call("pickOther", "document").then((p) => p && onChange(p)).catch(fail)}>Browse…</Btn>
      </span>
    </Field>
  );
}
function Compare() {
  const [a, setA] = useState("");
  const [b, setB] = useState(HERE);
  const [more, setMore] = useState(false);
  const [o, setO] = useState({ ...COMPARE_DEFAULTS });
  const [by, setBy] = useState(app().settings.userName);
  const run = async () => {
    set({ loading: "Comparing the documents…" });
    await new Promise((r) => setTimeout(r, 30));
    try {
      const [x, y] = await Promise.all([a, b].map(async (p) => (p === HERE ? files.bytes() : new Uint8Array((await call("readOther", p)).bytes))));
      const r = compareDocs(x, y, { ...o, author: by.trim() || "Comparison" });
      if (!r.insertions && !r.deletions && !r.formatting) return void notify("info", `${nameOf(a)} and ${nameOf(b)} are the same.`);
      await files.openMade(r.bytes, `Compare ${nameOf(b === HERE ? HERE : b).replace(/ \(this document\)$/, "").replace(/\.[^.]+$/, "")}`, "review");
    } catch (e) {
      fail(e);
    } finally {
      set({ loading: null });
    }
  };
  const same = a === b && !!a;
  return (
    <Dialog title="Compare Documents" width={500} onOk={after(run)} buttons={<><Btn onClick={() => setMore(!more)}>{more ? "Less ▲" : "More ▼"}</Btn><span className="grow" /><OkCancel disabled={!a || !b || same} /></>}>
      <Side label="Original document" value={a} onChange={setA} />
      <Side label="Revised document" value={b} onChange={setB} />
      <div className="row"><Btn onClick={() => (setA(b), setB(a))}>⇅ Swap them</Btn>{same && <span className="bad-note">Choose two different documents.</span>}</div>
      {more && <>
        <Field label="Name the changes are marked with" wide><input value={by} onChange={(e) => setBy(e.target.value)} /></Field>
        <Part title="Show differences in">
          <div className="grid2">{([["formatting", "Formatting"], ["caseChanges", "Capitals and small letters"], ["whiteSpace", "Spaces"], ["tables", "Inside tables"], ["headers", "Headers and footers"], ["notes", "Footnotes and endnotes"]] as const).map(([k, l]) => <Check key={k} label={l} value={o[k]} onChange={(v) => setO({ ...o, [k]: v })} />)}</div>
        </Part>
      </>}
      <p className="muted">The differences open as tracked changes in a new document. Neither of these two is changed.</p>
    </Dialog>
  );
}
export const MAILINGS = { mergeSheet: SheetPick, recipients: Recipients, typeList: TypeList, mergeMatch: MatchDlg, mergeAddress: Address, greeting: Greeting, mergeRule: Rule, mergeFinish: Finish, mergeMail: Mail, labels: LabelsDlg, envelope: EnvelopeDlg, compare: Compare };
