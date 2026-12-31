// The chart menu and the two chart dialogs: Word's own charts, and the designed ones.
import { useMemo, useState } from "react";
import { closeDialog, ed, fail, app, openDialog, setSetting, x } from "../app/state";
import { insertChart, insertPicture } from "../ai/engine";
import { chartSvg, resolveColors, type CData, type CFormat } from "../engine/chart";
import { DESIGNS, GROUPS, PALETTES, clean, design, draw, heightOf, readDate, readNumber, sampleOf, sayDate, type Design, type Spec } from "../engine/designs";
import { colorsOf, lookOf, ready, redraw, room, swap } from "../engine/picchart";
import { Btn, Check, Dialog, Field, OkCancel, Pick } from "./dialog";
import { Cell } from "./galleries";

// ---- the menu ----
export const CHART_TYPES: [string, string][] = [["columnClustered", "Column"], ["columnStacked", "Stacked column"], ["columnPercentStacked", "100% stacked column"], ["barClustered", "Bar"], ["barStacked", "Stacked bar"], ["barPercentStacked", "100% stacked bar"], ["line", "Line"], ["lineMarkers", "Line with markers"], ["area", "Area"], ["areaStacked", "Stacked area"], ["areaPercentStacked", "100% stacked area"], ["pie", "Pie"], ["doughnut", "Doughnut"], ["radar", "Radar"], ["scatter", "Scatter"], ["scatterLines", "Scatter with lines"]];
const SAMPLE: CData = { kind: "category", categories: [{ label: "" }, { label: "" }, { label: "" }], series: [{ name: "", values: [4, 2.5, 3.6] }, { name: "", values: [2.4, 4.2, 1.9] }] } as any;
function WordPic({ type }: { type: string }) {
  const svg = useMemo(() => {
    const one = /pie|doughnut/.test(type);
    const n = /radar/.test(type) ? 5 : 3;
    const series = SAMPLE.series.slice(0, one ? 1 : 2).map((s, i) => ({ ...s, values: n === 5 ? [[4, 3, 3.6, 2.6, 3.8], [2.4, 4.2, 2, 3.8, 2.2]][i] : s.values }));
    const xy = type.startsWith("scatter");
    const d = { kind: xy ? "xy" : "category", categories: Array.from({ length: n }, (_, i) => ({ label: xy ? String(i + 1) : "" })), series } as any;
    try {
      return chartSvg(d, { type, title: null, legend: "none", dataLabels: false, gridlines: false, axes: false, axisTitles: null, colorsBy: one ? "point" : "series", colors: [] } as unknown as CFormat, resolveColors({ colors: [1, 2, 3].map((k) => ({ color: null, automatic: { theme: `accent${k}` } })) }), 92, 62);
    } catch {
      return "";
    }
  }, [type]);
  return <span className="chart-pic" dangerouslySetInnerHTML={{ __html: svg }} />;
}
function DesignPic({ d }: { d: Design }) {
  const svg = useMemo(() => {
    // the busy ones are drawn larger, then made smaller
    const k = ["columnsLine", "multiples", "histogram", "sankey", "figures"].includes(d.id) ? 3.5 : 2;
    try {
      return draw({ ...sampleOf(d), labels: false }, { colors: colorsOf(app().settings.chartColors), font: "sans-serif", mini: true }, 92 * k, 62 * k);
    } catch {
      return "";
    }
  }, [d]);
  return <span className="chart-pic" dangerouslySetInnerHTML={{ __html: svg }} />;
}
/** The chart that is selected, as rows and columns, whichever kind it is. */
function chosen(): { id: string; word: boolean; spec: Partial<Spec> } | null {
  const s = ed().snapshot();
  const own = app().picked;
  if (s.image && own?.id === s.image.id) return { id: own.id, word: false, spec: own.spec };
  if (!s.chart) return null;
  const id = s.chart.drawingNodeId;
  const d = ed().query({ type: "chartData", drawingNodeId: id } as any) as any;
  const g = ed().query({ type: "chartFormat", drawingNodeId: id } as any) as any;
  if (!d?.ok) return { id, word: true, spec: {} };
  return { id, word: true, spec: { title: g?.format?.title ?? "", categories: d.data.categories.map((c: any) => c.label), series: d.data.series.map((q: any) => ({ name: q.name, values: q.values })) } };
}
export function ChartGallery({ change }: { change?: boolean }) {
  const word = (t: string) => () => {
    const was = change ? chosen() : null;
    if (was?.word) x({ type: "setChartType", chartType: t } as any);
    else openDialog("chart", was ? { type: t, from: was.spec, instead: was.id } : { type: t });
  };
  const own = (t: string) => () => {
    const was = change ? chosen() : null;
    openDialog("design", !was ? { type: t } : was.word ? { type: t, from: was.spec, instead: was.id } : { type: t, edit: was.spec });
  };
  return (
    <div className="menu chart-menu">
      {GROUPS.map((g) => (
        <div key={g} role="group" aria-label={g}>
          <div className="menu-head">{g}</div>
          <div className="pic-grid">{DESIGNS.filter((d) => d.group === g).map((d) => <Cell key={d.id} label={d.name} tip={d.hint} showLabel onClick={own(d.id)}><DesignPic d={d} /></Cell>)}</div>
        </div>
      ))}
      <div role="group" aria-label="Word charts">
        <div className="menu-head">Word charts<small>Can also be edited in Word</small></div>
        <div className="pic-grid">{CHART_TYPES.map(([t, l]) => <Cell key={t} label={l} showLabel onClick={word(t)}><WordPic type={t} /></Cell>)}</div>
      </div>
    </div>
  );
}
export const recolour = (s: Spec, colors: string) => {
  setSetting({ chartColors: colors });
  void redraw(s, { ...s, colors }).catch(fail);
};

// ---- the figures ----
const ok = (fn: () => void) => () => {
  closeDialog();
  setTimeout(fn, 0);
};
function Sheet({ g, setG, bad, corner = "" }: { g: string[][]; setG: (g: string[][]) => void; bad: (v: string, col: number) => boolean; corner?: string }) {
  const put = (r: number, k: number, v: string) => setG(g.map((q, i) => (i === r ? q.map((w, j) => (j === k ? v : w)) : q)));
  const paste = (r: number, k: number) => (e: React.ClipboardEvent) => {
    const txt = e.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(txt.trim())) return;
    e.preventDefault();
    const cells = txt.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
    const H = Math.max(g.length, r + cells.length);
    const W = Math.max(g[0].length, k + Math.max(...cells.map((l) => l.length)));
    setG(Array.from({ length: H }, (_, i) => Array.from({ length: W }, (_, j) => cells[i - r]?.[j - k] ?? g[i]?.[j] ?? "")));
  };
  const wrong = g.slice(1).some((r) => r.slice(1).some((q, j) => bad(q, j)));
  return (
    <div>
      <div className="sheet"><table><tbody>{g.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={i && j && bad(v, j - 1) ? "bad" : i === 0 || j === 0 ? "hd" : ""}>{i === 0 && j === 0 && !corner ? null : i === 0 && j === 0 ? <span className="muted">&nbsp;{corner}</span> : <input className={j === 0 ? "name" : ""} value={v} aria-label={i === 0 ? `Name of series ${j}` : j === 0 ? `Label ${i}` : `${g[0][j]}, ${r[0]}`} onChange={(e) => put(i, j, e.target.value)} onPaste={paste(i, j)} />}</td>)}</tr>)}</tbody></table></div>
      <div className="row">
        <Btn onClick={() => setG([...g, g[0].map(() => "")])}>Add row</Btn><Btn disabled={g.length < 3} onClick={() => setG(g.slice(0, -1))}>Remove row</Btn>
        <Btn onClick={() => setG(g.map((r, i) => [...r, i ? "" : `Series ${r.length}`]))}>Add series</Btn><Btn disabled={g[0].length < 3} onClick={() => setG(g.map((r) => r.slice(0, -1)))}>Remove series</Btn>
      </div>
      <p className="muted">{wrong ? "The cells marked in red can't be read." : "You can paste cells copied from Excel."}</p>
    </div>
  );
}
const filled = (g: string[][]) => g.slice(1).filter((r) => r.some((q) => q.trim()));

// ---- a chart drawn by this app ----
const gridOf = (s: Pick<Spec, "categories" | "series">, dates: boolean): string[][] => [["", ...s.series.map((q) => q.name)], ...s.categories.map((c, i) => [c, ...s.series.map((q, j) => { const v = q.values[i]; return v === null || v === undefined ? "" : dates && j < 2 ? sayDate(v) : String(v); })])];
const same = (a: string[][], b: string[][]) => JSON.stringify(a) === JSON.stringify(b);
export function DesignDlg({ type, edit, from, instead }: { type?: string; edit?: Spec; from?: Partial<Spec>; instead?: string }) {
  const had = edit ?? (from?.series?.length ? from : undefined);
  const [t, setT] = useState(type ?? edit?.type ?? "columns");
  const d = design(t)!;
  const [g, setG] = useState(() => (had?.categories ? gridOf(had as Spec, !!design(edit?.type ?? "")?.dates) : gridOf(sampleOf(d), !!d.dates)));
  const [f, setF] = useState(() => {
    const s = had ? { ...had } : sampleOf(d);
    return { title: s.title ?? "", subtitle: s.subtitle ?? "", source: s.source ?? "", prefix: s.prefix ?? "", suffix: s.suffix ?? "", colors: edit?.colors ?? app().settings.chartColors, labels: s.labels ?? true };
  });
  const field = (k: "title" | "subtitle" | "source" | "prefix" | "suffix") => <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />;
  const choose = (id: string) => {
    // figures nobody has touched are an example, and each kind has one of its own
    if (!had && same(g, gridOf(sampleOf(d), !!d.dates))) {
      const s = sampleOf(design(id)!);
      setG(gridOf(s, !!design(id)!.dates));
      setF({ ...f, prefix: s.prefix, suffix: s.suffix });
    }
    setT(id);
  };
  const bad = (v: string, j: number) => !!v.trim() && (d.dates && j < 2 ? readDate(v, j === 1) : readNumber(v)) === null;
  const rows = filled(g);
  const short = g[0].length - 1 < (d.min ?? 1);
  const wrong = rows.some((r) => r.slice(1).some((q, j) => bad(q, j)));
  const spec = useMemo(() => (short || wrong ? null : clean({ ...f, type: t, categories: rows.map((r) => r[0]), series: g[0].slice(1).map((name, i) => ({ name: name || `Series ${i + 1}`, values: rows.map((r) => r[i + 1] ?? "") })) })), [g, f, t]); // eslint-disable-line
  const svg = useMemo(() => {
    if (!spec) return "";
    try {
      const w = room();
      return draw(spec, lookOf(spec), w, heightOf(spec, w));
    } catch {
      return "";
    }
  }, [spec]);
  const save = ok(() => {
    if (!spec) return;
    setSetting({ chartColors: f.colors });
    const put = async () => {
      if (edit) return redraw(edit, spec);
      const p = await ready(spec);
      await (instead ? swap(instead, () => insertPicture(p)) : insertPicture(p));
    };
    void put().catch(fail);
  });
  return (
    <Dialog title={edit ? "Edit Chart" : "Insert Chart"} width={Math.min(980, innerWidth - 24)} onOk={() => spec && save()} buttons={<OkCancel ok={edit || instead ? "OK" : "Insert"} disabled={!svg} />}>
      <div className="design-edit">
        <div>
          <Field label="Chart type"><select value={t} onChange={(e) => choose(e.target.value)}>{GROUPS.map((q) => <optgroup key={q} label={q}>{DESIGNS.filter((e) => e.group === q).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>)}</select></Field>
          <Field label="Title">{field("title")}</Field>
          <Field label="Line under the title">{field("subtitle")}</Field>
          <p className="muted">{d.hint}</p>
          <Sheet g={g} setG={setG} bad={bad} corner={d.row} />
        </div>
        <div>
          <div className="design-eg">{svg ? <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="muted">{short ? `This chart needs ${d.min} columns of figures. ${d.hint}` : wrong ? `Some cells are not ${d.dates ? "dates or numbers" : "numbers"}.` : "Fill in some figures to see the chart."}</p>}</div>
          <div className="grid4" style={{ marginTop: 9 }}>
            <Field label="Before figures">{field("prefix")}</Field>
            <Field label="After figures">{field("suffix")}</Field>
            <Field label="Colours"><Pick value={f.colors} options={[["auto", "Document colours"], ...Object.entries(PALETTES).map(([k, q]) => [k, q.name] as [string, string])]} onChange={(v) => setF({ ...f, colors: v })} /></Field>
          </div>
          <Field label="Source">{field("source")}</Field>
          {["columns", "stacked", "box"].includes(t) && <Check label="Show the figures on the chart" value={f.labels} onChange={(v) => setF({ ...f, labels: v })} />}
        </div>
      </div>
    </Dialog>
  );
}

// ---- a Word chart ----
export function ChartDlg({ type = "columnClustered", edit, from, instead }: { type?: string; edit?: string; from?: Partial<Spec>; instead?: string }) {
  const start = useMemo(() => {
    const d = edit ? (ed().query({ type: "chartData", drawingNodeId: edit } as any) as any) : null;
    const g = edit ? (ed().query({ type: "chartFormat", drawingNodeId: edit } as any) as any) : null;
    if (d?.ok) return { kind: d.data.kind, title: g?.format?.title ?? "", type: g?.format?.type ?? type, grid: [["", ...d.data.series.map((s: any) => s.name)], ...d.data.categories.map((q: any, i: number) => [q.label, ...d.data.series.map((s: any) => (s.values[i] ?? "").toString())])] };
    const xy = /scatter/.test(type);
    if (from?.categories && from.series) return { kind: xy ? "xy" : "category", title: from.title ?? "", type, grid: gridOf(from as Spec, false) };
    const one = /pie|doughnut|scatter/.test(type);
    return { kind: xy ? "xy" : "category", title: "", type, grid: xy ? [["", "Y values"], ["1", "2.7"], ["2", "3.2"], ["3", "0.8"]] : one ? [["", "Sales"], ["1st quarter", "8.2"], ["2nd quarter", "3.2"], ["3rd quarter", "1.4"], ["4th quarter", "1.2"]] : [["", "Series 1", "Series 2"], ["2024", "4.3", "2.4"], ["2025", "2.5", "4.4"], ["2026", "3.5", "1.8"], ["2027", "4.5", "2.8"]] };
  }, [edit, type]); // eslint-disable-line
  const [g, setG] = useState<string[][]>(start.grid);
  const [title, setTitle] = useState<string>(start.title);
  const [t, setT] = useState<string>(start.type);
  const bad = (v: string) => !!v.trim() && readNumber(v) === null;
  const rows = filled(g);
  const data = { categories: rows.map((r) => r[0]), series: g[0].slice(1).map((name, i) => ({ name: name || `Series ${i + 1}`, values: rows.map((r) => readNumber(r[i + 1] ?? "")) })) };
  const good = rows.length > 0 && data.series.some((s) => s.values.some((v) => v !== null)) && !rows.some((r) => r.slice(1).some(bad));
  const multi = data.series.length > 1;
  const pie = /pie|doughnut/.test(t);
  const svg = useMemo(() => {
    if (!good) return "";
    const fm: any = { type: t, title: title || null, legend: multi || pie ? "bottom" : "none", dataLabels: false, gridlines: !pie, axes: !pie, axisTitles: null, colorsBy: pie ? "point" : "series", colors: (pie ? data.categories : data.series).map((_, i) => ({ name: "", color: null, automatic: { theme: `accent${(i % 6) + 1}` } })) };
    try {
      return chartSvg({ kind: start.kind, categories: data.categories.map((label) => ({ label })), series: data.series } as any, fm, resolveColors(fm), 300, 220);
    } catch {
      return "";
    }
    // eslint-disable-next-line
  }, [g, title, t, good]);
  const save = ok(() => {
    if (!edit) {
      const put = () => insertChart({ type: t, title: title.trim() || null, categories: data.categories, series: data.series, legend: multi || pie ? "bottom" : "none", dataLabels: false });
      return void (instead ? swap(instead, put).catch(fail) : put());
    }
    const old = (ed().query({ type: "chartData", drawingNodeId: edit } as any) as any).data;
    x({ type: "setChartData", drawingNodeId: edit, data: { kind: old.kind, categories: data.categories.map((label, i) => ({ label, ...(old.categories[i] ? { source: i } : {}) })), series: data.series.map((s, i) => ({ ...s, ...(old.series[i] ? { source: i } : {}) })) } } as any);
    if (t !== start.type) x({ type: "setChartType", drawingNodeId: edit, chartType: t } as any);
    if (title !== start.title) x({ type: "setChartFormat", drawingNodeId: edit, format: { title: title.trim() || null } } as any);
  });
  return (
    <Dialog title={edit ? "Edit Chart" : "Insert Chart"} width={720} onOk={() => good && save()} buttons={<OkCancel ok={edit || instead ? "OK" : "Insert"} disabled={!good} />}>
      <div className="grid2">
        <Field label="Chart type"><Pick value={t} options={CHART_TYPES} onChange={setT} /></Field>
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      </div>
      <div className="chart-edit">
        <Sheet g={g} setG={setG} bad={bad} />
        <div className="chart-eg" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
    </Dialog>
  );
}
