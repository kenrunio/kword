// Compare Documents: two files in, one out, with what differs as tracked changes. Rejecting them all
// gives the original's text back; accepting them all gives the revised one.
//
// The result starts as the revised file. Its blocks (paragraphs and tables) are lined up with the
// original's, then the words inside each pair; what only the original has is brought over as deleted.
import { strToU8, unzipSync } from "fflate";
import { NS, Pkg, attr, frag, kid, kids, props, setProp } from "./surgery";

export interface CompareOptions {
  author: string;
  formatting: boolean;
  caseChanges: boolean;
  whiteSpace: boolean;
  tables: boolean;
  headers: boolean;
  notes: boolean;
}
export const COMPARE_DEFAULTS: Omit<CompareOptions, "author"> = { formatting: true, caseChanges: true, whiteSpace: true, tables: true, headers: true, notes: true };
export interface CompareResult {
  bytes: Uint8Array;
  insertions: number;
  deletions: number;
  formatting: number;
}

const W = NS.w;
const isW = (e: Element | null | undefined, n: string) => !!e && e.localName === n && e.namespaceURI === W;
const all = (root: Element | XMLDocument, n: string) => [...root.getElementsByTagNameNS(W, n)];
const str = (e: Element | undefined | null) => (e ? new XMLSerializer().serializeToString(e).replace(/ xmlns(:\w+)?="[^"]*"/g, "") : "");
const parse = (p: Pkg, n: string) => (p.has(n) ? p.part(n) : null);

// ---- accepting and rejecting, whole document --------------------------------------------------
const unwrap = (e: Element) => e.replaceWith(...e.childNodes);
const INS = ["ins", "moveTo"];
const DEL = ["del", "moveFrom"];
const CHANGES = ["rPrChange", "pPrChange", "sectPrChange", "tblPrChange", "tblGridChange", "trPrChange", "tcPrChange", "tblPrExChange", "numberingChange"];
/** Settle every tracked change in a part, one way or the other. */
export function settle(root: Element, how: "accept" | "reject") {
  const [keep, drop] = how === "accept" ? [INS, DEL] : [DEL, INS];
  const mark = (p: Element, names: string[]) => {
    const r = kid(p, "pPr") && kid(kid(p, "pPr")!, "rPr");
    return r ? names.map((n) => kid(r, n)).find(Boolean) : undefined;
  };
  for (const n of CHANGES)
    for (const c of all(root, n)) {
      if (how === "reject" && c.parentElement) {
        const host = c.parentElement;
        const was = c.firstElementChild;
        if (was && was.localName === host.localName) {
          // what the older properties can't hold stays: the mark's own formatting, a section's end, its headers
          const stay = [...host.children].filter((q) => q !== c && (host.localName === "pPr" ? ["rPr", "sectPr"].includes(q.localName) : host.localName === "sectPr" ? /Reference$/.test(q.localName) : host.localName === "rPr" || host.localName === "trPr" ? ["ins", "del", "moveFrom", "moveTo"].includes(q.localName) : false));
          const old = [...was.children];
          host.replaceChildren(...(host.localName === "pPr" ? [...old, ...stay] : [...stay, ...old]));
          continue;
        }
      }
      c.remove();
    }
  // rows
  for (const tr of all(root, "tr")) {
    const p = kid(tr, "trPr");
    if (!p) continue;
    if (kid(p, drop[0])) tr.remove();
    else kid(p, keep[0])?.remove();
  }
  for (const t of all(root, "tbl")) if (!kids(t, "tr").length) t.remove();
  for (const n of drop) for (const e of all(root, n)) if (e.isConnected && !["rPr", "trPr", "numPr"].includes(e.parentElement!.localName)) e.remove();
  // a paragraph whose mark goes runs on into the next one
  for (const p of all(root, "p").reverse()) {
    const m = mark(p, drop);
    if (!m) continue;
    m.remove();
    const next = p.nextElementSibling;
    const content = [...p.children].filter((q) => q.localName !== "pPr");
    const words = content.some((q) => q.localName === "r" || q.getElementsByTagNameNS(W, "r").length);
    if (next && isW(next, "p")) {
      if (words) {
        const at = kid(next, "pPr")?.nextSibling ?? (kid(next, "pPr") ? null : next.firstChild);
        for (const q of content) next.insertBefore(q, at);
      }
      p.remove();
    } else if (!words && p.previousElementSibling && p.parentElement!.children.length > 1 && !(isW(p.parentElement, "tc") && !next)) p.remove();
  }
  for (const n of keep) for (const e of all(root, n)) if (e.isConnected) ["rPr", "trPr", "numPr"].includes(e.parentElement!.localName) ? e.remove() : unwrap(e);
  for (const n of ["moveFromRangeStart", "moveFromRangeEnd", "moveToRangeStart", "moveToRangeEnd"]) for (const e of all(root, n)) e.remove();
  for (const [a, b] of [["delText", "t"], ["delInstrText", "instrText"]])
    for (const e of all(root, a)) {
      const t = e.ownerDocument.createElementNS(W, `w:${b}`);
      t.setAttribute("xml:space", "preserve");
      t.textContent = e.textContent;
      e.replaceWith(t);
    }
}
const stories = (p: Pkg) => Object.keys(p.files).filter((n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));
export const settleAll = (p: Pkg, how: "accept" | "reject") => stories(p).forEach((n) => settle(p.part(n).documentElement, how));

// ---- lining two lists up ----------------------------------------------------------------------
type Op = { a: number; b: number }; // -1: only on the other side
/** Longest common subsequence (Myers), on keys. */
export function align(a: readonly string[], b: readonly string[]): Op[] {
  const out: Op[] = [];
  let s = 0;
  let [ea, eb] = [a.length, b.length];
  while (s < ea && s < eb && a[s] === b[s]) s++;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) (ea--, eb--);
  for (let i = 0; i < s; i++) out.push({ a: i, b: i });
  out.push(...middle(a, b, s, ea, s, eb));
  for (let i = 0; ea + i < a.length; i++) out.push({ a: ea + i, b: eb + i });
  return out;
}
function middle(a: readonly string[], b: readonly string[], a0: number, a1: number, b0: number, b1: number): Op[] {
  const [n, m] = [a1 - a0, b1 - b0];
  const only = () => [...Array.from({ length: n }, (_, i) => ({ a: a0 + i, b: -1 })), ...Array.from({ length: m }, (_, i) => ({ a: -1, b: b0 + i }))];
  if (!n || !m) return only();
  const max = Math.min(n + m, 4000);
  const off = max + 1;
  let v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[a0 + x] === b[b0 + y]) (x++, y++);
      v[off + k] = x;
      if (x >= n && y >= m) {
        const ops: Op[] = [];
        for (let e = d; e >= 0; e--) {
          const t = trace[e];
          const at = (q: number) => t[q + e + 1];
          const kk = x - y;
          const pk = kk === -e || (kk !== e && at(kk - 1) < at(kk + 1)) ? kk + 1 : kk - 1;
          const px = e ? at(pk) : 0;
          const py = e ? px - pk : 0;
          while (x > px && y > py) ops.push({ a: a0 + --x, b: b0 + --y });
          if (!e) break;
          if (x > px) ops.push({ a: a0 + --x, b: -1 });
          else ops.push({ a: -1, b: b0 + --y });
        }
        return ops.reverse();
      }
    }
  }
  return only();
}
const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** 0 … 1: how much two texts share. */
function likeness(a: string[], b: string[]) {
  if (!a.length || !b.length) return a.length === b.length ? 0.5 : 0;
  const n = new Map<string, number>();
  for (const w of a) n.set(w, (n.get(w) ?? 0) + 1);
  let hit = 0;
  for (const w of b) {
    const k = n.get(w) ?? 0;
    if (k) (hit++, n.set(w, k - 1));
  }
  return (2 * hit) / (a.length + b.length);
}
/** Between two identical blocks: pair those that are versions of each other, in order. */
function pairUp<T>(A: T[], B: T[], like: (a: T, b: T) => number): Op[] {
  const [n, m] = [A.length, B.length];
  if (!n || !m || n * m > 250_000) {
    const k = n * m > 250_000 ? Math.min(n, m) : 0;
    return [...Array.from({ length: k }, (_, i) => (like(A[i], B[i]) > 0.4 ? [{ a: i, b: i }] : [{ a: i, b: -1 }, { a: -1, b: i }])).flat(), ...Array.from({ length: n - k }, (_, i) => ({ a: k + i, b: -1 })), ...Array.from({ length: m - k }, (_, i) => ({ a: -1, b: k + i }))];
  }
  const s = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const sim = A.map((a) => B.map((b) => like(a, b)));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) s[i][j] = Math.max(s[i + 1][j], s[i][j + 1], sim[i][j] >= 0.4 ? sim[i][j] + s[i + 1][j + 1] : 0);
  const out: Op[] = [];
  let [i, j] = [0, 0];
  while (i < n && j < m) {
    if (sim[i][j] >= 0.4 && s[i][j] === sim[i][j] + s[i + 1][j + 1]) out.push({ a: i++, b: j++ });
    else if (s[i][j] === s[i + 1][j]) out.push({ a: i++, b: -1 });
    else out.push({ a: -1, b: j++ });
  }
  while (i < n) out.push({ a: i++, b: -1 });
  while (j < m) out.push({ a: -1, b: j++ });
  return out;
}

// ---- the comparison ---------------------------------------------------------------------------
/** A piece of a paragraph that is kept, deleted or inserted whole. */
interface Atom {
  key: string;
  /** The nodes that make it up: runs holding one thing each, or a field from its start to its end. */
  runs: Element[];
  /** A hyperlink or the like around it. */
  host?: Element;
  /** Bookmarks and other marks that take no room. */
  silent?: boolean;
  fmt: string;
  note?: { kind: "footnote" | "endnote"; id: string };
}

class Comparer {
  id = 9000;
  made = { ins: 0, del: 0, fmt: 0 };
  date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  private rels = new Map<string, Map<string, string>>();
  private notes: { kind: "footnote" | "endnote"; a: string; b: string }[] = [];
  private noteCopies = new Map<string, string>();
  private nums = new Map<string, string>();
  constructor(
    readonly A: Pkg,
    readonly B: Pkg,
    readonly o: CompareOptions,
  ) {}
  private by = () => `w:id="${this.id++}" w:author="${this.o.author.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}" w:date="${this.date}"`;
  private el(doc: XMLDocument, name: string) {
    return frag(doc, `<w:${name} ${this.by()}/>`)[0];
  }

  // -- bringing things over from the original --
  /** The same picture, link or embedded file, reachable from the result's part. */
  private rel(partA: string, partB: string, id: string): string {
    const key = `${partA}>${partB}`;
    let m = this.rels.get(key);
    if (!m) this.rels.set(key, (m = new Map()));
    const had = m.get(id);
    if (had) return had;
    const path = (p: string) => p.replace(/([^/]+)$/, "_rels/$1.rels");
    const ra = parse(this.A, path(partA));
    const r = ra && [...ra.documentElement.children].find((e) => e.getAttribute("Id") === id);
    if (!r) return id;
    if (!this.B.has(path(partB))) this.B.files[path(partB)] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');
    const rb = this.B.part(path(partB)).documentElement;
    let target = r.getAttribute("Target")!;
    if (r.getAttribute("TargetMode") !== "External") {
      const from = target.startsWith("/") ? target.slice(1) : `word/${target}`;
      if (!this.A.has(from)) return id;
      target = `/${this.copyPart(from)}`;
    }
    const ids = new Set([...rb.children].map((e) => e.getAttribute("Id")));
    let n = 1;
    while (ids.has(`rIdC${n}`)) n++;
    const copy = rb.ownerDocument.importNode(r, true) as Element;
    copy.setAttribute("Id", `rIdC${n}`);
    copy.setAttribute("Target", target);
    rb.append(copy);
    m.set(id, `rIdC${n}`);
    return `rIdC${n}`;
  }
  private copied = new Map<string, string>();
  /** A part of the original (a picture, a chart with its workbook) under a name of its own. */
  private copyPart(from: string): string {
    const had = this.copied.get(from);
    if (had) return had;
    const [, dir, stem, ext] = from.match(/^(.*\/)?([^/.]+)(\.[^/]*)?$/)!;
    let n = 1;
    let to: string;
    do to = `${dir ?? ""}${stem}_orig${n++}${ext ?? ""}`;
    while (this.B.has(to));
    this.copied.set(from, to);
    this.B.files[to] = this.A.files[from];
    const cta = this.A.part("[Content_Types].xml").documentElement;
    const ctb = this.B.part("[Content_Types].xml").documentElement;
    const over = [...cta.children].find((e) => e.getAttribute("PartName")?.toLowerCase() === `/${from}`.toLowerCase());
    const x = (ext ?? "").slice(1).toLowerCase();
    const def = [...cta.children].find((e) => e.getAttribute("Extension")?.toLowerCase() === x);
    if (over) {
      const c = ctb.ownerDocument.importNode(over, true) as Element;
      c.setAttribute("PartName", `/${to}`);
      ctb.append(c);
    } else if (def && ![...ctb.children].some((e) => e.getAttribute("Extension")?.toLowerCase() === x)) ctb.prepend(ctb.ownerDocument.importNode(def, true));
    const rels = `${dir ?? ""}_rels/${stem}${ext ?? ""}.rels`;
    if (this.A.has(rels)) {
      const d = new DOMParser().parseFromString(new TextDecoder().decode(this.A.files[rels]), "application/xml");
      for (const r of [...d.documentElement.children]) {
        if (r.getAttribute("TargetMode") === "External") continue;
        const t = r.getAttribute("Target")!;
        const at = t.startsWith("/") ? t.slice(1) : new URL(t, `http://x/${dir ?? ""}`).pathname.slice(1);
        if (this.A.has(at)) r.setAttribute("Target", `/${this.copyPart(at)}`);
      }
      this.B.files[`${dir ?? ""}_rels/${to.split("/").pop()}.rels`] = strToU8(new XMLSerializer().serializeToString(d));
    }
    return to;
  }
  /** The result's number for a list of the original's. */
  private num(id: string): string {
    const had = this.nums.get(id);
    if (had) return had;
    const find = (p: Pkg, n: string) => {
      const d = parse(p, "word/numbering.xml");
      const num = d && all(d, "num").find((e) => attr(e, "numId") === n);
      const abs = num && all(d!, "abstractNum").find((e) => attr(e, "abstractNumId") === attr(kid(num, "abstractNumId"), "val"));
      return num && abs ? { num, abs, d: d! } : null;
    };
    const a = find(this.A, id);
    if (!a || id === "0") return id;
    const plain = (e: Element) => str(e).replace(/ w\d*:(rsid\w*|abstractNumId|numId|durableId|restartNumberingAfterBreak)="[^"]*"/g, "").replace(/<w:(nsid|tmpl)[^>]*>/g, "");
    const b = find(this.B, id);
    let to = id;
    if (!b || plain(b.abs) !== plain(a.abs)) {
      if (!this.B.has("word/numbering.xml")) this.B.add("numbering.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W}"/>`, "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering");
      const d = this.B.part("word/numbering.xml");
      const top = (n: string, at: string) => Math.max(0, ...all(d, n).map((e) => Number(attr(e, at)) || 0)) + 1;
      const absId = String(top("abstractNum", "abstractNumId"));
      to = String(top("num", "numId"));
      const abs = d.importNode(a.abs, true) as Element;
      abs.setAttributeNS(W, "w:abstractNumId", absId);
      for (const n of ["nsid", "tmpl"]) kid(abs, n)?.remove();
      const num = d.importNode(a.num, true) as Element;
      num.setAttributeNS(W, "w:numId", to);
      kid(num, "abstractNumId")!.setAttributeNS(W, "w:val", absId);
      d.documentElement.insertBefore(abs, all(d, "num")[0] ?? null);
      const last = all(d, "num").at(-1);
      if (last) last.after(num);
      else abs.after(num);
    }
    this.nums.set(id, to);
    return to;
  }
  private styled = new Set<string>();
  private style(id: string) {
    if (this.styled.has(id)) return;
    this.styled.add(id);
    const [a, b] = [parse(this.A, "word/styles.xml"), parse(this.B, "word/styles.xml")];
    if (!a || !b || all(b, "style").some((e) => attr(e, "styleId") === id)) return;
    const s = all(a, "style").find((e) => attr(e, "styleId") === id);
    if (!s) return;
    const c = b.importNode(s, true) as Element;
    c.removeAttributeNS(W, "default");
    b.documentElement.append(c);
    for (const n of ["basedOn", "link", "next"]) if (kid(c, n)) this.style(attr(kid(c, n), "val")!);
    for (const n of all(c, "numId")) n.setAttributeNS(W, "w:val", this.num(attr(n, "val")!));
  }
  /** A copy of something of the original's, fit for the result's part. */
  private bring(e: Element, partA: string, partB: string, doc: XMLDocument): Element {
    const c = doc.importNode(e, true) as Element;
    const each = [c, ...c.getElementsByTagName("*")];
    for (const q of each) {
      for (const at of [...q.attributes]) if (at.namespaceURI === NS.r) q.setAttributeNS(NS.r, at.name, this.rel(partA, partB, at.value));
      if (q.namespaceURI === W) {
        if (/^(pStyle|rStyle|tblStyle)$/.test(q.localName)) this.style(attr(q, "val")!);
        if (q.localName === "numId") q.setAttributeNS(W, "w:val", this.num(attr(q, "val")!));
        if (/^(bookmark|comment|perm|customXml\w*)(RangeStart|RangeEnd|Start|End|Reference)$/.test(q.localName)) q.remove();
        else if (/^(foot|end)noteReference$/.test(q.localName)) q.setAttributeNS(W, "w:id", this.note(q.localName.startsWith("foot") ? "footnote" : "endnote", attr(q, "id")!));
      }
      // Word gives every paragraph and picture an id of its own
      for (const at of [...q.attributes]) if (/^(paraId|textId)$/.test(at.localName)) q.removeAttributeNode(at);
      if (q.localName === "docPr") q.setAttribute("id", String(this.id++));
    }
    return c;
  }
  /** A note only the original has, added to the result's notes. */
  private note(kind: "footnote" | "endnote", id: string): string {
    const key = `${kind}${id}`;
    const had = this.noteCopies.get(key);
    if (had) return had;
    const file = `word/${kind}s.xml`;
    const n = this.A.has(file) && all(this.A.part(file), kind).find((e) => attr(e, "id") === id);
    if (!n) return id;
    if (!this.B.has(file)) this.B.add(`${kind}s.xml`, new TextDecoder().decode(this.A.files[file]).replace(new RegExp(`<w:${kind} (?![^>]*w:type=)[\\s\\S]*?</w:${kind}>`, "g"), ""), `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}s+xml`, `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}s`);
    const d = this.B.part(file);
    const to = String(Math.max(0, ...all(d, kind).map((e) => Number(attr(e, "id")) || 0)) + 1);
    this.noteCopies.set(key, to);
    const c = this.bring(n, file, file, d);
    c.setAttributeNS(W, "w:id", to);
    d.documentElement.append(c);
    return to;
  }

  // -- keys --
  private fold = (s: string) => {
    let t = s;
    if (!this.o.caseChanges) t = t.toLowerCase();
    if (!this.o.whiteSpace) t = t.replace(/\s+/g, " ");
    return t;
  };
  private fmtOf(r: Element) {
    const p = kid(r, "rPr");
    return p ? [...p.children].filter((e) => !["lang", "noProof", "rPrChange", "ins", "del", "webHidden"].includes(e.localName)).map(str).sort().join("") : "";
  }
  /** Things that are not text: pictures, charts, equations. Their picture or data, not their ids. */
  private thing(e: Element, pkg: Pkg, part: string): string {
    let s = str(e).replace(/ (?:\w+:)?(?:id|paraId|textId|anchorId|editId|name|descr|rsid\w*)="[^"]*"/gi, "");
    const rels = parse(pkg, part.replace(/([^/]+)$/, "_rels/$1.rels"));
    for (const q of [e, ...e.getElementsByTagName("*")])
      for (const a of q.attributes) {
        if (a.namespaceURI !== NS.r || !rels) continue;
        const t = [...rels.documentElement.children].find((r) => r.getAttribute("Id") === a.value)?.getAttribute("Target") ?? "";
        const f = pkg.files[t.startsWith("/") ? t.slice(1) : `word/${t}`];
        s = s.replaceAll(`"${a.value}"`, `"${f ? `${f.length}:${sum(f)}` : t}"`);
      }
    return `￼${e.localName}${s}`;
  }
  private atoms(p: Element, pkg: Pkg, part: string): Atom[] {
    const out: Atom[] = [];
    let field: { depth: number; atom: Atom } | null = null;
    const run = (r: Element, host?: Element) => {
      const fmt = this.fmtOf(r);
      const rPr = kid(r, "rPr");
      const one = (child: Element) => {
        const c = r.cloneNode(false) as Element;
        if (rPr) c.append(rPr.cloneNode(true));
        c.append(child);
        return c;
      };
      for (const c of [...r.children]) {
        if (c.localName === "rPr" || c.localName === "lastRenderedPageBreak") continue;
        if (field || c.localName === "fldChar") {
          const kind = c.localName === "fldChar" ? attr(c, "fldCharType") : "";
          if (!field) {
            if (kind !== "begin") continue;
            field = { depth: 0, atom: { key: "field:", runs: [], host, fmt } };
          }
          if (kind === "begin") field.depth++;
          if (kind === "end") field.depth--;
          field.atom.runs.push(one(c.cloneNode(true) as Element));
          if (c.localName === "instrText") field.atom.key += c.textContent!.replace(/\s+/g, " ").trim();
          else if (c.localName === "t") field.atom.key += `=${c.textContent}`;
          if (!field.depth) (out.push(field.atom), (field = null));
          continue;
        }
        if (c.localName === "t") {
          for (const w of (c.textContent ?? "").match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\s+|[^\p{L}\p{N}\p{M}\s]/gu) ?? []) {
            const t = c.cloneNode(false) as Element;
            t.textContent = w;
            t.setAttribute("xml:space", "preserve");
            out.push({ key: this.fold(w), runs: [one(t)], host, fmt });
          }
        } else if (/^(foot|end)noteReference$/.test(c.localName)) {
          const kind = c.localName.startsWith("foot") ? ("footnote" as const) : ("endnote" as const);
          out.push({ key: `￼${kind}`, runs: [one(c.cloneNode(true) as Element)], host, fmt, note: { kind, id: attr(c, "id")! } });
        } else if (c.localName === "commentReference" || c.localName === "annotationRef") out.push({ key: "", runs: [one(c.cloneNode(true) as Element)], host, fmt, silent: true });
        else out.push({ key: ["tab", "br", "cr", "noBreakHyphen", "softHyphen"].includes(c.localName) ? `￼${c.localName}${attr(c, "type") ?? ""}` : this.thing(c, pkg, part), runs: [one(c.cloneNode(true) as Element)], host, fmt });
      }
    };
    const walk = (e: Element, host?: Element) => {
      for (const c of [...e.children]) {
        if (isW(c, "pPr")) continue;
        if (isW(c, "r")) run(c, host);
        else if (isW(c, "hyperlink")) walk(c, c);
        else if (c.namespaceURI === W && ["smartTag", "sdt", "sdtContent", "customXml", "dir", "bdo"].includes(c.localName)) walk(c, host);
        else if (c.namespaceURI === W && /Start$|End$|^proofErr$|^sdtPr$|^smartTagPr$|^customXmlPr$|^sdtEndPr$/.test(c.localName)) c.localName !== "proofErr" && /Start$|End$/.test(c.localName) && out.push({ key: "", runs: [c.cloneNode(true) as Element], silent: true, fmt: "" });
        else out.push({ key: isW(c, "fldSimple") ? `field:${attr(c, "instr")!.trim()}=${c.textContent}` : this.thing(c, pkg, part), runs: [c.cloneNode(true) as Element], fmt: "" });
      }
    };
    walk(p);
    if (field) out.push((field as { atom: Atom }).atom);
    return out;
  }
  private text(e: Element): string {
    let s = "";
    for (const q of e.getElementsByTagName("*")) {
      if (q.namespaceURI === W && q.localName === "t") s += q.textContent;
      else if (q.namespaceURI === W && (q.localName === "tab" || q.localName === "br" || q.localName === "p")) s += " ";
      else if (q.localName === "drawing" || q.localName === "pict" || q.localName === "oMath") s += "￼";
    }
    return s;
  }

  // -- marking --
  /** Wrap a run in the change, turning its text into deleted text where it must be. */
  private wrap(kind: "ins" | "del", nodes: Element[], doc: XMLDocument): Element {
    const w = this.el(doc, kind);
    w.append(...nodes);
    if (kind === "del")
      for (const [a, b] of [["t", "delText"], ["instrText", "delInstrText"]])
        for (const t of all(w, a)) {
          if (closestOf(t, "txbxContent", w)) continue;
          const d = doc.createElementNS(W, `w:${b}`);
          d.setAttribute("xml:space", "preserve");
          d.textContent = t.textContent;
          t.replaceWith(d);
        }
    return w;
  }
  /** Mark every run in a block that is new, or came over deleted. */
  private whole(e: Element, kind: "ins" | "del") {
    const doc = e.ownerDocument as XMLDocument;
    const mark = (p: Element) => {
      const go = (host: Element) => {
        for (const c of [...host.children]) {
          if (isW(c, "pPr")) continue;
          if (isW(c, "hyperlink") || (c.namespaceURI === W && ["smartTag", "sdt", "sdtContent", "customXml"].includes(c.localName))) go(c);
          else if (isW(c, "r") || isW(c, "fldSimple") || c.localName === "oMath" || c.localName === "oMathPara") {
            const at = c.nextSibling;
            let node = c;
            if (isW(c, "fldSimple")) {
              // a simple field can't be inside a deletion in every version of Word: spell it out
              node = c;
            }
            host.insertBefore(this.wrap(kind, [node], doc), at);
          }
        }
      };
      go(p);
      const pPr = props(p, "pPr");
      let r = kid(pPr, "rPr");
      if (!r) (setProp(pPr, "rPr", "<w:rPr/>"), (r = kid(pPr, "rPr")!));
      for (const q of [...INS, ...DEL]) kid(r, q)?.remove();
      r.prepend(this.el(doc, kind));
    };
    if (isW(e, "p")) mark(e);
    else {
      for (const p of all(e, "p")) if (!closestOf(p, "txbxContent", e)) mark(p);
      for (const tr of all(e, "tr")) this.row(tr, kind);
    }
    joinRuns(e);
    this.made[kind]++;
  }
  private row(tr: Element, kind: "ins" | "del") {
    const p = props(tr, "trPr");
    // the row's exceptions come before its properties
    const ex = kid(tr, "tblPrEx");
    if (ex) ex.after(p);
    for (const q of ["ins", "del"]) kid(p, q)?.remove();
    p.append(this.el(tr.ownerDocument as XMLDocument, kind));
  }

  // -- comparing --
  /** Two versions of one paragraph. `b` is changed in place. */
  private paragraph(a: Element, b: Element, partA: string, partB: string) {
    const doc = b.ownerDocument as XMLDocument;
    const [pa, pb] = [kid(a, "pPr"), kid(b, "pPr")];
    if (this.o.formatting) {
      const plain = (p: Element | undefined) => (p ? [...p.children].filter((e) => !["rPr", "sectPr", "pPrChange"].includes(e.localName)).map((e) => (e.localName === "numPr" ? str(e).replace(/(<w:numId w:val=")(\d+)/, (_m, h, n) => h + (p === pa ? this.num(n) : n)) : str(e))) : []);
      const [x, y] = [plain(pa), plain(pb)];
      if (x.join("") !== y.join("")) {
        const p = props(b, "pPr");
        const c = this.el(doc, "pPrChange");
        const old = doc.createElementNS(W, "w:pPr");
        if (pa) old.append(...[...pa.children].filter((e) => !["rPr", "sectPr", "pPrChange"].includes(e.localName)).map((e) => this.bring(e, partA, partB, doc)));
        c.append(old);
        p.append(c);
        this.made.fmt++;
      }
    }
    const A = this.atoms(a, this.A, partA);
    const B = this.atoms(b, this.B, partB);
    const va = A.filter((q) => !q.silent);
    const same = va.length === B.filter((q) => !q.silent).length && va.every((q, i) => q.key === B.filter((r) => !r.silent)[i].key && q.fmt === B.filter((r) => !r.silent)[i].fmt);
    for (const q of B) if (same && q.note) this.pairNote(va, B, q);
    if (same) return;
    const vb = B.flatMap((q, i) => (q.silent ? [] : [i]));
    const ops = tidy(align(va.map((q) => q.key), vb.map((i) => B[i].key)), (i) => va[i].key, (i) => B[vb[i]].key);
    const out: Element[] = [];
    let host: { from: Element; to: Element } | null = null;
    const put = (n: Element, from?: Element, orig = false) => {
      if (!from) return void ((host = null), out.push(n));
      if (host?.from !== from) {
        const shell = orig ? this.bring(from.cloneNode(false) as Element, partA, partB, doc) : (from.cloneNode(false) as Element);
        host = { from, to: shell };
        out.push(shell);
      }
      host!.to.append(n);
    };
    let bi = 0;
    const quiet = (to: number) => {
      for (; bi < to; bi++) if (B[bi].silent) B[bi].runs.forEach((r) => put(r, B[bi].host));
    };
    for (const op of ops) {
      if (op.b >= 0) quiet(vb[op.b]);
      if (op.a >= 0 && op.b >= 0) {
        const [x, y] = [va[op.a], B[vb[op.b]]];
        if (x.note && y.note) this.notes.push({ kind: y.note.kind, a: x.note.id, b: y.note.id });
        if (this.o.formatting && x.fmt !== y.fmt && y.runs.every((r) => isW(r, "r"))) {
          for (const r of y.runs) {
            const p = props(r, "rPr");
            const c = this.el(doc, "rPrChange");
            const old = doc.createElementNS(W, "w:rPr");
            const was = kid(x.runs[0], "rPr");
            if (was) old.append(...[...was.children].filter((e) => e.localName !== "rPrChange").map((e) => this.bring(e, partA, partB, doc)));
            c.append(old);
            p.append(c);
          }
          this.made.fmt++;
        }
        y.runs.forEach((r) => put(r, y.host));
        bi = vb[op.b] + 1;
      } else if (op.a >= 0) {
        const x = va[op.a];
        put(this.wrap("del", x.runs.map((r) => this.bring(r, partA, partB, doc)), doc), x.host, true);
        this.made.del++;
      } else {
        const y = B[vb[op.b]];
        put(this.wrap("ins", y.runs, doc), y.host);
        this.made.ins++;
        bi = vb[op.b] + 1;
      }
    }
    quiet(B.length);
    const p = kid(b, "pPr");
    b.replaceChildren(...(p ? [p] : []), ...out);
    joinRuns(b);
  }
  private pairNote(va: Atom[], B: Atom[], q: Atom) {
    const n = B.filter((r) => !r.silent).indexOf(q);
    if (va[n]?.note) this.notes.push({ kind: q.note!.kind, a: va[n].note!.id, b: q.note!.id });
  }
  /** Two versions of one table. */
  private table(a: Element, b: Element, partA: string, partB: string) {
    const [ra, rb] = [kids(a, "tr"), kids(b, "tr")];
    const key = (r: Element) => this.fold(kids(r, "tc").map((c) => this.text(c)).join("¦"));
    const [ka, kb] = [ra.map(key), rb.map(key)];
    const words = new Map([...ra, ...rb].map((r) => [r, wordsOf(this.text(r))]));
    // the first cell usually names the row
    const head = new Map([...ra, ...rb].map((r) => [r, this.fold(this.text(kids(r, "tc")[0] ?? r)).trim()]));
    const like = (x: Element, y: Element) => (kids(x, "tc").length === kids(y, "tc").length ? 0.5 * likeness(words.get(x)!, words.get(y)!) + 0.5 * Number(!!head.get(x) && head.get(x) === head.get(y)) : 0);
    const [na, nb] = [new Set(ka), new Set(kb)];
    const [ua, ub] = [ra.filter((_r, i) => !nb.has(ka[i])), rb.filter((_r, i) => !na.has(kb[i]))];
    // rows in the same place are versions of each other, unless rows have come and gone
    const still = ra.length === rb.length && ua.length * ub.length <= 250_000 && !ua.some((x) => ub.some((y) => ra.indexOf(x) !== rb.indexOf(y) && like(x, y) > 0.45));
    const ops = this.between(align(ka, kb), ra, rb, (x, y) => Math.max(still && ra.indexOf(x) === rb.indexOf(y) && kids(x, "tc").length === kids(y, "tc").length ? 0.41 : 0, 2 * like(x, y) > 0.41 ? like(x, y) + 0.2 : 0));
    let last: Element | null = null;
    for (const op of ops) {
      if (op.a >= 0 && op.b >= 0) {
        const [ca, cb] = [kids(ra[op.a], "tc"), kids(rb[op.b], "tc")];
        if (ca.length === cb.length) cb.forEach((c, i) => this.blocks(ca[i], c, partA, partB));
        last = rb[op.b];
      } else if (op.b >= 0) {
        this.whole2(rb[op.b], "ins");
        last = rb[op.b];
      } else {
        const r = this.bring(ra[op.a], partA, partB, b.ownerDocument as XMLDocument);
        if (last) last.after(r);
        else (rb[0] ?? null) ? rb[0].before(r) : b.append(r);
        this.whole2(r, "del");
        last = r;
      }
    }
  }
  private whole2(tr: Element, kind: "ins" | "del") {
    this.whole(tr, kind);
    this.row(tr, kind);
  }
  /** Give the unmatched stretches a second look, for blocks that are versions of each other. */
  private between<T>(ops: Op[], A: T[], B: T[], like: (a: T, b: T) => number): Op[] {
    const out: Op[] = [];
    let [xs, ys]: [number[], number[]] = [[], []];
    const flush = () => {
      if (xs.length && ys.length) out.push(...pairUp(xs, ys, (i, j) => like(A[i], B[j])).map((o) => ({ a: o.a < 0 ? -1 : xs[o.a], b: o.b < 0 ? -1 : ys[o.b] })));
      else out.push(...xs.map((a) => ({ a, b: -1 })), ...ys.map((b) => ({ a: -1, b })));
      [xs, ys] = [[], []];
    };
    for (const o of ops) {
      if (o.a >= 0 && o.b >= 0) (flush(), out.push(o));
      else if (o.a >= 0) xs.push(o.a);
      else ys.push(o.b);
    }
    flush();
    return out;
  }
  /** The blocks of a body, a cell, a header or a note. The result's side is changed in place. */
  blocks(a: Element, b: Element, partA: string, partB: string) {
    const list = (e: Element): Element[] => [...e.children].flatMap((c) => (isW(c, "p") || isW(c, "tbl") ? [c] : isW(c, "sdt") || isW(c, "sdtContent") || isW(c, "customXml") ? list(c) : []));
    const [la, lb] = [list(a), list(b)];
    const cache = new Map<Element, { key: string; words: string[] }>();
    const info = (e: Element, pkg: Pkg, part: string) => {
      let i = cache.get(e);
      if (!i) {
        const t = this.text(e);
        const things = [...e.getElementsByTagName("*")].filter((q) => (q.localName === "drawing" || q.localName === "pict" || q.localName === "oMath") && !closestOf(q.parentElement!, "drawing", e));
        cache.set(e, (i = { key: `${e.localName}|${this.fold(t)}|${things.map((q) => this.thing(q, pkg, part)).join("")}`, words: wordsOf(t) }));
      }
      return i;
    };
    const ia = la.map((e) => info(e, this.A, partA));
    const ib = lb.map((e) => info(e, this.B, partB));
    const w = new Map([...la.map((e, i) => [e, ia[i].words] as const), ...lb.map((e, i) => [e, ib[i].words] as const)]);
    const ops = this.between(align(ia.map((i) => i.key), ib.map((i) => i.key)), la, lb, (x, y) => {
      if (x.localName !== y.localName) return 0;
      if (isW(x, "tbl")) return this.o.tables && kids(x, "tr").length && kids(y, "tr").length ? (la.filter((q) => isW(q, "tbl")).length === lb.filter((q) => isW(q, "tbl")).length ? 0.41 : 0) + 0.5 * likeness(w.get(x)!, w.get(y)!) : 0;
      // the only paragraph of a cell is the same paragraph, whatever it says
      if (la.length === 1 && lb.length === 1) return 1;
      return likeness(w.get(x)!, w.get(y)!);
    });
    const doc = b.ownerDocument as XMLDocument;
    let last: Element | null = null;
    const place = (e: Element) => {
      if (last) last.after(e);
      else if (lb[0]) (lb[0].before(e), void 0);
      else b.insertBefore(e, kid(b, "sectPr") ?? null);
      last = e;
    };
    for (const op of ops) {
      if (op.a >= 0 && op.b >= 0) {
        const [x, y] = [la[op.a], lb[op.b]];
        if (isW(x, "p")) this.paragraph(x, y, partA, partB);
        else this.table(x, y, partA, partB);
        last = y;
      } else if (op.b >= 0) {
        this.whole(lb[op.b], "ins");
        last = lb[op.b];
      } else {
        const c = this.bring(la[op.a], partA, partB, doc);
        if (isW(c, "p") && kid(c, "pPr")) kid(kid(c, "pPr")!, "sectPr")?.remove();
        place(c);
        this.whole(c, "del");
      }
    }
  }
  private headers() {
    const sections = (p: Pkg) => all(p.doc, "sectPr").filter((s) => s.parentElement!.localName !== "sectPrChange");
    const file = (p: Pkg, id: string) => {
      const r = [...p.part("word/_rels/document.xml.rels").documentElement.children].find((e) => e.getAttribute("Id") === id);
      const t = r?.getAttribute("Target");
      return t ? (t.startsWith("/") ? t.slice(1) : `word/${t}`) : "";
    };
    const refs = (p: Pkg) => sections(p).flatMap((s, i) => [...s.children].filter((e) => /^(header|footer)Reference$/.test(e.localName)).map((e) => ({ key: `${i}${e.localName}${attr(e, "type")}`, file: file(p, e.getAttributeNS(NS.r, "id")!) })));
    const a = new Map(refs(this.A).map((r) => [r.key, r.file]));
    const done = new Set<string>();
    for (const r of refs(this.B)) {
      const f = a.get(r.key);
      if (done.has(r.file) || !this.B.has(r.file)) continue;
      done.add(r.file);
      const empty = new DOMParser().parseFromString(`<w:hdr xmlns:w="${W}"/>`, "application/xml").documentElement;
      this.blocks(f && this.A.has(f) ? this.A.part(f).documentElement : empty, this.B.part(r.file).documentElement, f || r.file, r.file);
    }
  }
  run() {
    this.blocks(this.A.body, this.B.body, "word/document.xml", "word/document.xml");
    if (this.o.headers) this.headers();
    if (this.o.notes)
      for (const n of this.notes) {
        const f = `word/${n.kind}s.xml`;
        const get = (p: Pkg, id: string) => (p.has(f) ? all(p.part(f), n.kind).find((e) => attr(e, "id") === id) : undefined);
        const [a, b] = [get(this.A, n.a), get(this.B, n.b)];
        if (a && b) this.blocks(a, b, f, f);
      }
  }
}
const sum = (f: Uint8Array) => {
  let h = 0;
  const step = Math.max(1, f.length >> 12);
  for (let i = 0; i < f.length; i += step) h = (h * 31 + f[i]) | 0;
  return h;
};
const closestOf = (e: Element, name: string, stop: Element) => {
  for (let q: Element | null = e; q && q !== stop; q = q.parentElement) if (q.localName === name) return q;
  return null;
};
/** Put a lone space or comma between two changes in with them, and the deletions before the insertions, so a rewritten phrase reads as one change. */
function tidy(ops: Op[], ka: (i: number) => string, kb: (i: number) => string): Op[] {
  const out: Op[] = [];
  let [dels, ins]: [Op[], Op[]] = [[], []];
  const flush = () => {
    out.push(...dels, ...ins);
    [dels, ins] = [[], []];
  };
  ops.forEach((o, i) => {
    if (o.a >= 0 && o.b >= 0) {
      const changed = (q?: Op) => !!q && (q.a < 0 || q.b < 0);
      if (/^\s+$/.test(ka(o.a)) && /^\s+$/.test(kb(o.b)) && dels.length && ins.length && changed(ops[i + 1])) return void (dels.push({ a: o.a, b: -1 }), ins.push({ a: -1, b: o.b }));
      flush();
      out.push(o);
    } else if (o.a >= 0) dels.push(o);
    else ins.push(o);
  });
  flush();
  return out;
}
/** Runs that say the same thing about their text become one again, and changes that touch become one change. */
function joinRuns(p: Element) {
  const head = (r: Element) => str(kid(r, "rPr")).replace(/ w:(id|date)="[^"]*"/g, "");
  const join = (host: Element) => {
    let prev: Element | null = null;
    for (const c of [...host.children]) {
      if ((isW(c, "ins") || isW(c, "del")) && prev && prev.localName === c.localName && isW(prev, c.localName) && prev.nextElementSibling === c) {
        prev.append(...c.childNodes);
        c.remove();
        continue;
      }
      prev = c;
    }
    let run: Element | null = null;
    for (const c of [...host.children]) {
      if (isW(c, "ins") || isW(c, "del") || isW(c, "hyperlink")) (join(c), (run = null));
      else if (isW(c, "r")) {
        const text = [...c.children].filter((q) => q.localName !== "rPr");
        const [a, b] = [run?.lastElementChild, text[0]];
        if (run && head(run) === head(c) && text.length === 1 && a && isW(a, b.localName) && (b.localName === "t" || b.localName === "delText")) {
          a.textContent += b.textContent;
          a.setAttribute("xml:space", "preserve");
          c.remove();
        } else run = text.length === 1 && /^(t|delText)$/.test(text[0].localName) ? c : null;
      } else run = null;
    }
  };
  if (isW(p, "p")) join(p);
  else for (const q of all(p, "p")) join(q);
}

export const openPkg = (bytes: Uint8Array) => {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("One of the files is damaged, has a password, or is not a Word document.");
  }
  // some programs keep the text under another name
  if (!files["word/document.xml"]) throw new Error("One of the files is not a Word document this app can compare.");
  return new Pkg(files);
};
/** Changes already tracked in either file count as accepted, as in Word. */
export function compareDocs(original: Uint8Array, revised: Uint8Array, o: CompareOptions): CompareResult {
  const [A, B] = [openPkg(original), openPkg(revised)];
  settleAll(A, "accept");
  settleAll(B, "accept");
  const c = new Comparer(A, B, o);
  c.run();
  // the comparison is a new document: tracking off, no protection carried over
  const s = parse(B, "word/settings.xml");
  if (s) for (const n of ["trackRevisions", "documentProtection"]) all(s, n).forEach((e) => e.remove());
  return { bytes: B.zip(), insertions: c.made.ins, deletions: c.made.del, formatting: c.made.fmt };
}
