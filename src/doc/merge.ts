// Mail merge: Word's own merge fields, filled from a list. A document set up here opens in Word as one
// set up there, and the other way round.
import { strFromU8 } from "fflate";
import { NS, Pkg, attr, esc, frag, kid, kids, props, setProp } from "./surgery";
import { writeDate, writeNumber, type Match, type Role } from "./list";

export type MergeKind = "letters" | "email" | "envelopes" | "labels" | "directory";
export interface Data {
  fields: string[];
  rows: string[][];
  match: Match;
}
const W = NS.w;
const all = (r: Element | XMLDocument, n: string) => [...r.getElementsByTagNameNS(W, n)];
const isW = (e: Element | null | undefined, n: string) => !!e && e.localName === n && e.namespaceURI === W;

// ---- writing fields ---------------------------------------------------------------------------
const T = (s: string, tag = "t") => `<w:r><w:${tag} xml:space="preserve">${esc(s)}</w:${tag}></w:r>`;
const mark = (t: string) => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`;
/** A field from its code, which may hold other fields between \u0001 marks. */
export const fieldXml = (code: string, shown: string): string =>
  mark("begin") + ` ${code} `.split("\u0001").map((s, i) => (i % 2 ? fieldXml(s, "") : s.split("\n").map((l) => l && T(l, "instrText")).join("<w:r><w:br/></w:r>"))).join("") + mark("separate") + (shown ? T(shown) : "") + mark("end");
/** Word calls a column by its name with the spaces as underscores and the other signs left out. */
export const mergeCode = (name: string) => `MERGEFIELD ${name.trim().replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]+/gu, "") || `"${name}"`}`;
export const ADDRESS = 'ADDRESSBLOCK \\f "<<_TITLE0_ >><<_FIRST0_>><< _LAST0_>><< _SUFFIX0_>>\n<<_COMPANY_\n>><<_STREET1_\n>><<_STREET2_\n>><<_CITY_>><<, _STATE_>><< _POSTAL_>><<\n_COUNTRY_>>"';
export type Name = "title" | "first" | "full";
export const greetingCode = (word: string, name: Name, end: string, none: string) =>
  `GREETINGLINE \\f "<<_BEFORE_ ${word} >>${name === "title" ? "<<_TITLE0_ >><<_LAST0_>>" : name === "first" ? "<<_FIRST0_>>" : "<<_FIRST0_>><< _LAST0_>>"}<<_AFTER_ ${end}>>" \\e "${none}"`;

// ---- reading fields ---------------------------------------------------------------------------
interface Field {
  begin: Element;
  end: Element;
  sep: Element | null;
  code: (string | Field)[];
  parent: Field | null;
  /** A simple field: the element itself. */
  simple?: Element;
}
const KINDS = /^\s*(MERGEFIELD|ADDRESSBLOCK|GREETINGLINE|IF|NEXT|NEXTIF|SKIPIF|MERGEREC|MERGESEQ)\b/i;
const kindOf = (f: Field) => (typeof f.code[0] === "string" ? f.code[0] : "").match(KINDS)?.[1].toUpperCase() ?? "";
/** The outermost merge fields under an element, in order. */
export function mergeFields(root: Element): Field[] {
  // one thing to a run, so a field starts and ends at a run's edge
  for (const c of all(root, "fldChar")) {
    const r = c.parentElement!;
    const rest = [...r.children].filter((q) => q.localName !== "rPr");
    if (rest.length < 2) continue;
    const rPr = kid(r, "rPr");
    for (const q of rest) {
      const one = r.cloneNode(false) as Element;
      if (rPr) one.append(rPr.cloneNode(true));
      one.append(q);
      r.before(one);
    }
    r.remove();
  }
  const out: Field[] = [];
  const stack: Field[] = [];
  const done = (f: Field) => {
    const up = stack.at(-1);
    if (up && !up.sep) up.code.push(f);
    // a merge field inside another program's field is still filled
    const inside = stack.some((q) => kindOf(q));
    if (kindOf(f) && !inside && f.begin.parentElement === f.end.parentElement) out.push(f);
  };
  const walk = (e: Element) => {
    for (const c of [...e.children]) {
      if (isW(c, "fldSimple")) {
        done({ begin: c, end: c, sep: c, code: [attr(c, "instr") ?? ""], parent: stack.at(-1) ?? null, simple: c });
        if (!KINDS.test(attr(c, "instr") ?? "")) walk(c);
      } else if (isW(c, "r")) {
        const q = [...c.children].find((k) => k.localName !== "rPr");
        const top = stack.at(-1);
        if (isW(q, "fldChar")) {
          const t = attr(q, "fldCharType");
          if (t === "begin") stack.push({ begin: c, end: c, sep: null, code: [], parent: top ?? null });
          else if (t === "separate" && top) top.sep = c;
          else if (t === "end" && top) {
            top.end = c;
            stack.pop();
            done(top);
          }
        } else if (top && !top.sep)
          for (const i of c.children) {
            const s = /^(br|cr)$/.test(i.localName) ? "\n" : i.localName === "instrText" ? (i.textContent ?? "") : "";
            if (s) typeof top.code.at(-1) === "string" ? (top.code[top.code.length - 1] += s) : top.code.push(s);
          }
        if (c.getElementsByTagNameNS(W, "txbxContent").length) walk(c);
      } else walk(c);
    }
  };
  walk(root);
  return out;
}

// ---- working fields out -----------------------------------------------------------------------
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export interface Ctx {
  data: Data;
  /** The rows taking part, and where in them this document stands. */
  use: number[];
  at: number;
  seq: number;
  skip: boolean;
  missing: Set<string>;
}
const row = (c: Ctx) => c.data.rows[c.use[c.at]];
function value(c: Ctx, name: string): string {
  const i = c.data.fields.findIndex((f) => f === name);
  const k = i >= 0 ? i : c.data.fields.findIndex((f) => plain(f) === plain(name));
  if (k < 0) return (c.missing.add(name), "");
  return row(c)?.[k] ?? "";
}
function role(c: Ctx, r: Role): string {
  const get = (q: Role) => (c.data.match[q] ? value(c, c.data.match[q]!) : "");
  const v = get(r);
  if (v || (r !== "first" && r !== "last") || get(r === "first" ? "last" : "first")) return v;
  // only a full name: its last word is the surname
  const parts = get("name").split(/\s+/).filter(Boolean);
  return r === "first" ? (parts.length > 1 ? parts.slice(0, -1).join(" ") : (parts[0] ?? "")) : parts.length > 1 ? parts.at(-1)! : "";
}
const SLOT: Record<string, Role> = { TITLE0: "title", FIRST0: "first", LAST0: "last", SUFFIX0: "suffix", COMPANY: "company", STREET1: "address1", STREET2: "address2", CITY: "city", STATE: "state", POSTAL: "postal", COUNTRY: "country" };
function block(c: Ctx, format: string): { text: string; named: boolean } {
  let named = false;
  const text = format.replace(/<<([\s\S]*?)_([A-Z]+\d?)_([\s\S]*?)>>/g, (_m, pre: string, slot: string, post: string) => {
    if (slot === "BEFORE") return `${post.replace(/^ /, "")}`;
    if (slot === "AFTER") return post.replace(/^ /, "");
    const v = SLOT[slot] ? role(c, SLOT[slot]) : "";
    if (v) named = true;
    return v ? pre + v + post : "";
  });
  return { text: text.replace(/[ \t]+(?=\n)|^\s+/g, "").replace(/ {2,}/g, " ").replace(/ +([,:])/g, "$1").replace(/\n{2,}/g, "\n").replace(/^[\n, ]+(?=[^\n, ])/g, "").replace(/\s+$/, ""), named };
}
/** The words of a code: quoted or not, with fields already worked out. */
function words(f: Field, c: Ctx): { s: string; quoted: boolean }[] {
  const out: { s: string; quoted: boolean }[] = [];
  let open: string | null = null;
  for (const p of f.code) {
    if (typeof p !== "string") {
      const v = work(p, c) ?? "";
      if (open !== null) open += v;
      else out.push({ s: v, quoted: true });
      continue;
    }
    for (let i = 0; i < p.length; i++) {
      const ch = p[i];
      if (ch === '"' || ch === "“" || ch === "”") {
        if (open === null) open = "";
        else (out.push({ s: open, quoted: true }), (open = null));
      } else if (open !== null) open += ch === "\\" && /["\\]/.test(p[i + 1] ?? "") ? p[++i] : ch;
      else if (!/\s/.test(ch)) {
        const w = p.slice(i).match(/^[^\s"“”]+/)![0];
        out.push({ s: w, quoted: false });
        i += w.length - 1;
      }
    }
  }
  if (open !== null) out.push({ s: open, quoted: true });
  return out;
}
function test(a: string, op: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => (/^\s*[-+]?[$£€₪]?[\d,]*\.?\d+%?\s*$/.test(s) ? Number(s.replace(/[^\d.-]/g, "")) : NaN));
  const n = !Number.isNaN(x) && !Number.isNaN(y);
  const like = () => new RegExp(`^${b.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "is").test(a);
  const cmp = n ? x - y : a.localeCompare(b, undefined, { sensitivity: "accent" });
  return op === "=" ? (n ? x === y : like()) : op === "<>" ? !(n ? x === y : like()) : op === "<" ? cmp < 0 : op === ">" ? cmp > 0 : op === "<=" ? cmp <= 0 : op === ">=" ? cmp >= 0 : false;
}
const cap = (s: string) => s.replace(/(^|[\s-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());
/** What a merge field says for this record. */
function work(f: Field, c: Ctx): string | null {
  const kind = kindOf(f);
  if (!kind) return "";
  const w = words(f, c).slice(1);
  const sw = (l: string) => {
    const i = w.findIndex((q) => !q.quoted && q.s.toLowerCase() === l);
    return i < 0 ? null : (w[i + 1]?.s ?? "");
  };
  switch (kind) {
    case "MERGEFIELD": {
      let v = value(c, w[0]?.s ?? "");
      if (!v) return "";
      const [date, num, before, after] = [sw("\\@"), sw("\\#"), sw("\\b"), sw("\\f")];
      if (date) {
        const d = new Date(`${v.replace(/(\d)(st|nd|rd|th)\b/, "$1")} UTC`);
        if (!Number.isNaN(d.getTime())) v = writeDate(d, date, true);
      }
      if (num && Number.isFinite(Number(v.replace(/[,\s$£€₪]/g, "")))) v = writeNumber(Number(v.replace(/[,\s$£€₪]/g, "")), num);
      for (const [i, q] of w.entries()) if (q.s === "\\*") v = /^upper$/i.test(w[i + 1]?.s) ? v.toUpperCase() : /^lower$/i.test(w[i + 1]?.s) ? v.toLowerCase() : /^caps$/i.test(w[i + 1]?.s) ? cap(v) : /^firstcap$/i.test(w[i + 1]?.s) ? v[0].toUpperCase() + v.slice(1) : v;
      return (before ?? "") + v + (after ?? "");
    }
    case "ADDRESSBLOCK": return block(c, sw("\\f") || ADDRESS.match(/"([\s\S]*)"/)![1]).text;
    case "GREETINGLINE": {
      const b = block(c, sw("\\f") || "<<_BEFORE_ Dear >><<_TITLE0_ >><<_LAST0_>><<_AFTER_ ,>>");
      return b.named ? b.text : (sw("\\e") ?? "Dear Sir or Madam,");
    }
    case "MERGEREC": return row(c) ? String(c.use[c.at] + 1) : "";
    case "MERGESEQ": return String(c.seq);
    case "NEXT": return (c.at++, "");
    default: {
      // the comparison may be written without spaces around it
      const parts = w.flatMap((q) => (q.quoted ? [q] : (q.s.match(/<>|<=|>=|[=<>]|[^=<>]+/g) ?? []).map((s) => ({ s, quoted: false }))));
      const yes = test(parts[0]?.s ?? "", parts[1]?.s ?? "=", parts[2]?.s ?? "");
      if (kind === "IF") return (yes ? parts[3]?.s : parts[4]?.s) ?? "";
      if (yes && kind === "SKIPIF") c.skip = true;
      if (yes && kind === "NEXTIF") c.at++;
      return "";
    }
  }
}
/** Text cut where its direction turns: Hebrew and Arabic, with the figures that belong to them, and the rest. */
export const turns = (s: string) => {
  const out: { s: string; rtl: boolean }[] = [];
  let at = 0;
  for (const m of s.matchAll(/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff](?:[^A-Za-z\u00c0-\u024f]*[^\sA-Za-z\u00c0-\u024f])?/g)) {
    if (m.index > at) out.push({ s: s.slice(at, m.index), rtl: false });
    out.push({ s: m[0], rtl: true });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ s: s.slice(at), rtl: false });
  return out;
};
/** Runs saying `s`: a run to a line and to a direction, which is how Word writes them. */
const runsOf = (doc: XMLDocument, s: string, rPr: Element | undefined, tag = "t") => {
  const out: Element[] = [];
  const run = (c: Element, rtl = false) => {
    const r = doc.createElementNS(W, "w:r");
    if (rPr) {
      const look = rPr.cloneNode(true) as Element;
      kid(look, "rtl")?.remove();
      r.append(look);
    }
    r.append(c);
    if (rtl) setProp(props(r, "rPr"), "rtl", "<w:rtl/>");
    out.push(r);
  };
  s.split("\n").forEach((line, i) => {
    if (i) run(doc.createElementNS(W, "w:br"));
    for (const q of tag === "t" ? turns(line) : line ? [{ s: line, rtl: false }] : []) {
      const t = doc.createElementNS(W, `w:${tag}`);
      t.setAttribute("xml:space", "preserve");
      t.textContent = q.s;
      run(t, q.rtl);
    }
  });
  return out;
};
const between = (a: Element, b: Element) => {
  const out: Element[] = [];
  for (let e: Element | null = a; e; e = e.nextElementSibling) {
    out.push(e);
    if (e === b) break;
  }
  return out;
};
const lookOf = (f: Field) => {
  const runs = f.simple ? all(f.simple, "r") : between(f.sep ?? f.begin, f.end).filter((e) => isW(e, "r"));
  const shown = runs.find((r) => kid(r, "t"));
  return kid(shown ?? runs[0] ?? f.begin, "rPr");
};
/** Put this record's words where the fields were. */
export function fill(root: Element, c: Ctx) {
  const lines = new Map<Element, boolean>();
  for (const f of mergeFields(root)) {
    const v = work(f, c) ?? "";
    const p = f.begin.parentElement!;
    lines.set(p, (lines.get(p) ?? false) || !!v);
    const code = !!f.parent && !f.parent.sep;
    f.begin.before(...runsOf(root.ownerDocument as XMLDocument, v, lookOf(f), code ? "instrText" : "t"));
    for (const e of between(f.begin, f.end)) e.remove();
  }
  // a line that held only empty fields goes, as in Word
  for (const [p, some] of lines) {
    if (some || !p.parentElement || !isW(p, "p") || p.textContent!.trim() || p.getElementsByTagNameNS(W, "drawing").length || kid(p, "pPr")?.getElementsByTagNameNS(W, "sectPr").length) continue;
    if (kids(p.parentElement!, "p").length > 1 && !(isW(p.parentElement, "tc") && !p.nextElementSibling)) p.remove();
  }
}
/** The editor draws a field of several lines or directions wrongly when it has Hebrew in it. While previewing,
 *  such words are spread over fields of their own after the real one. They are never saved. */
const EXTRA = "AIWPREVIEW";
function dropExtras(root: Element) {
  for (const i of all(root, "instrText").filter((e) => e.textContent!.includes(EXTRA))) {
    const has = (e: Element, t: string) => all(e, "fldChar").some((c) => attr(c, "fldCharType") === t);
    const run = i.parentElement!;
    let [a, b] = [run, run];
    while (a.previousElementSibling && !has(a, "begin")) a = a.previousElementSibling as HTMLElement;
    while (b.nextElementSibling && !has(b, "end")) b = b.nextElementSibling as HTMLElement;
    for (const e of between(a, b)) e.remove();
  }
}
/** Preview Results: the fields stay, and show a record's words. With no record they show their names again. */
export function show(root: Element, c: Ctx | null): number {
  dropExtras(root);
  const list = mergeFields(root);
  for (const f of list) {
    const code = f.code.filter((q) => typeof q === "string").join(" ").trim();
    const kind = kindOf(f);
    const v = c ? (work(f, c) ?? "") : labelOf(kind, code);
    const rs = runsOf(root.ownerDocument as XMLDocument, v, lookOf(f));
    if (rs.length > 1 && rs.some((r) => all(r, "rtl").length)) {
      const doc = root.ownerDocument as XMLDocument;
      f.end.after(...rs.splice(1).flatMap((r) => [...frag(doc, mark("begin") + T(` ${EXTRA} `, "instrText") + mark("separate")), r, ...frag(doc, mark("end"))]));
    }
    if (f.simple) f.simple.replaceChildren(...rs);
    else {
      if (!f.sep) {
        const s = frag(root.ownerDocument as XMLDocument, mark("separate"))[0];
        f.end.before(s);
        f.sep = s;
      }
      for (const e of between(f.sep, f.end).slice(1, -1)) e.remove();
      f.sep.after(...rs);
    }
  }
  return list.length;
}
export const labelOf = (kind: string, code: string) => {
  const name = code.replace(KINDS, "").trim().match(/^"([^"]*)"|^\S+/);
  return kind === "MERGEFIELD" ? `«${(name?.[1] ?? name?.[0] ?? "").replace(/\s+/g, "_")}»` : `«${{ ADDRESSBLOCK: "AddressBlock", GREETINGLINE: "GreetingLine", NEXT: "Next Record", NEXTIF: "Next Record If", SKIPIF: "Skip Record If", MERGEREC: "Merge Record #", MERGESEQ: "Merge Sequence #", IF: "If … Then … Else" }[kind] ?? kind}»`;
};
/** The parts of a document that can hold merge fields. */
export const storyParts = (p: Pkg) => Object.keys(p.files).filter((n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)[^/]*\.xml$/.test(n) && /MERGEFIELD|ADDRESSBLOCK|GREETINGLINE|MERGEREC|MERGESEQ|SKIPIF|NEXT/.test(strFromU8(p.files[n])));
export const context = (data: Data, use: number[], at = 0): Ctx => ({ data, use, at, seq: at + 1, skip: false, missing: new Set() });

// ---- the merge ----------------------------------------------------------------------------------
export interface Merged {
  pkg: Pkg;
  records: number;
  missing: string[];
}
/** One document holding every record's copy. `use` lists the rows, in order. */
export function merge(files: Record<string, Uint8Array>, data: Data, use: number[], kind: MergeKind): Merged {
  const pkg = new Pkg({ ...files });
  const body = pkg.body;
  const finalSect = kid(body, "sectPr") ?? pkg.doc.createElementNS(W, "w:sectPr");
  finalSect.remove();
  const template = [...body.children].map((e) => e.cloneNode(true) as Element);
  body.replaceChildren();
  const missing = new Set<string>();
  const marks = template.some((e) => e.getElementsByTagNameNS(W, "bookmarkStart").length);
  const notes = (["footnote", "endnote"] as const).filter((n) => pkg.has(`word/${n}s.xml`) && template.some((e) => e.getElementsByTagNameNS(W, `${n}Reference`).length));
  const noteParts = new Map(notes.map((n) => [n, all(pkg.part(`word/${n}s.xml`), n).map((e) => e.cloneNode(true) as Element)]));
  const rels = pkg.has("word/_rels/document.xml.rels") ? pkg.part("word/_rels/document.xml.rels").documentElement : null;
  const target = (id: string) => {
    const t = [...(rels?.children ?? [])].find((e) => e.getAttribute("Id") === id)?.getAttribute("Target") ?? "";
    return t.startsWith("/") ? t.slice(1) : `word/${t}`;
  };
  const stories = new Set(storyParts(pkg));
  const originals = new Map([...stories].filter((n) => /header|footer/.test(n)).map((n) => [n, strFromU8(pkg.files[n])]));
  const usedNums = [...new Set(template.flatMap((e) => all(e, "numId")).map((e) => attr(e, "val")!))].filter((v) => v !== "0");
  const numbering = usedNums.length && pkg.has("word/numbering.xml") ? pkg.part("word/numbering.xml") : null;
  let docPr = 50_000;
  let c = context(data, use);
  let k = 0;
  let sections: Element[] = [];
  while (c.at < use.length) {
    c = { ...context(data, use, c.at), seq: k + 1, missing };
    const start = c.at;
    const box = pkg.doc.createElementNS(W, "w:body");
    box.append(...template.map((e) => e.cloneNode(true)));
    fill(box, c);
    const fields = c.at;
    c.at = Math.max(start, fields) + 1;
    if (c.skip) continue;
    const mine = { ...c, at: start };
    const sect = finalSect.cloneNode(true) as Element;
    // -- this copy's own headers, notes, lists and marks --
    const sects = [...all(box, "sectPr"), sect];
    for (const s of sects)
      for (const r of [...s.children].filter((e) => /^(header|footer)Reference$/.test(e.localName))) {
        const from = target(r.getAttributeNS(NS.r, "id")!);
        const src = originals.get(from);
        if (!src) continue;
        const n = `${from.replace(/^word\/|\.xml$/g, "")}m${k + 1}.xml`;
        if (!pkg.has(`word/${n}`)) {
          const h = r.localName.startsWith("header");
          const id = pkg.add(n, src, `application/vnd.openxmlformats-officedocument.wordprocessingml.${h ? "header" : "footer"}+xml`, `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${h ? "header" : "footer"}`);
          const own = from.replace(/([^/]+)$/, "_rels/$1.rels");
          if (pkg.has(own)) pkg.files[`word/_rels/${n}.rels`] = files[own];
          fill(pkg.part(`word/${n}`).documentElement, { ...mine });
          r.setAttributeNS(NS.r, "r:id", id);
        } else r.setAttributeNS(NS.r, "r:id", [...rels!.children].find((e) => e.getAttribute("Target") === n)!.getAttribute("Id")!);
      }
    for (const n of notes) {
      const part = pkg.part(`word/${n}s.xml`);
      for (const ref of all(box, `${n}Reference`)) {
        const old = attr(ref, "id")!;
        const src = noteParts.get(n)!.find((e) => attr(e, "id") === old);
        if (!src) continue;
        const copy = part.importNode(src, true) as Element;
        fill(copy, { ...mine });
        if (k) {
          const id = String(Math.max(...all(part, n).map((e) => Number(attr(e, "id")))) + 1);
          copy.setAttributeNS(W, "w:id", id);
          ref.setAttributeNS(W, "w:id", id);
          part.documentElement.append(copy);
        } else all(part, n).find((e) => attr(e, "id") === old)!.replaceWith(copy);
      }
    }
    if (k) {
      for (const e of [...box.getElementsByTagName("*")]) {
        for (const a of [...e.attributes]) if (a.localName === "paraId" || a.localName === "textId") e.removeAttributeNode(a);
        if (/^comment(RangeStart|RangeEnd|Reference)$/.test(e.localName)) e.remove();
        if (marks && /^bookmark(Start|End)$/.test(e.localName)) {
          e.setAttributeNS(W, "w:id", String(Number(attr(e, "id")) + k * 10_000));
          if (attr(e, "name")) e.setAttributeNS(W, "w:name", `${attr(e, "name")!.slice(0, 32)}_${k + 1}`);
        }
        if (marks && e.localName === "instrText") e.textContent = e.textContent!.replace(/^(\s*(?:PAGEREF|REF|NOTEREF)\s+)(\S+)/, (_m, a, b) => `${a}${b.slice(0, 32)}_${k + 1}`);
        if (marks && isW(e, "fldSimple")) e.setAttributeNS(W, "w:instr", attr(e, "instr")!.replace(/^(\s*(?:PAGEREF|REF|NOTEREF)\s+)(\S+)/, (_m, a, b) => `${a}${b.slice(0, 32)}_${k + 1}`));
        if (marks && isW(e, "hyperlink") && attr(e, "anchor")) e.setAttributeNS(W, "w:anchor", `${attr(e, "anchor")!.slice(0, 32)}_${k + 1}`);
        if (e.localName === "docPr") e.setAttribute("id", String(docPr++));
      }
      if (numbering && kind !== "directory" && kind !== "labels") renumber(numbering, box, usedNums);
    }
    const parts = [...box.children];
    if (kind === "directory" || kind === "labels") {
      // labels: a sheet each. A table must not touch the next one, or Word joins them.
      if (k && kind === "labels") body.append(frag(pkg.doc, '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>')[0]);
      body.append(...parts);
      if (!sections.length) sections = [sect];
    } else {
      if (sections.length) endSection(pkg, body, sections[0]);
      body.append(...parts);
      const first = all(box, "sectPr")[0] ?? parts.flatMap((e) => all(e, "sectPr"))[0] ?? sect;
      const num = kid(first, "pgNumType");
      if (num) !attr(num, "start") && num.setAttributeNS(W, "w:start", "1");
      else setProp(first, "pgNumType", '<w:pgNumType w:start="1"/>');
      if (attr(kid(sect, "type"), "val") === "continuous" && !parts.some((e) => all(e, "sectPr").length)) kid(sect, "type")!.remove();
      sections = [sect];
    }
    k++;
  }
  body.append(sections[0] ?? finalSect);
  if (!kids(body, "p").length && !kids(body, "tbl").length) body.prepend(pkg.doc.createElementNS(W, "w:p"));
  // the result is an ordinary document: not tied to the list any more
  if (pkg.has("word/settings.xml")) for (const e of all(pkg.part("word/settings.xml"), "mailMerge")) e.remove();
  return { pkg, records: k, missing: [...missing] };
}
/** End the copy so far with its own page set-up, so the next starts on a new page. */
function endSection(pkg: Pkg, body: Element, sect: Element) {
  const last = body.lastElementChild;
  if (last && isW(last, "p") && !(kid(last, "pPr") && kid(kid(last, "pPr")!, "sectPr"))) return void setProp(props(last, "pPr"), "sectPr", new XMLSerializer().serializeToString(sect));
  const p = frag(pkg.doc, '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>')[0];
  kid(p, "pPr")!.append(sect);
  body.append(p);
}
/** Each copy's lists start from their first number. */
function renumber(d: XMLDocument, box: Element, ids: string[]) {
  const map = new Map<string, string>();
  for (const id of ids) {
    const num = all(d, "num").find((e) => attr(e, "numId") === id);
    const abs = num && all(d, "abstractNum").find((e) => attr(e, "abstractNumId") === attr(kid(num, "abstractNumId"), "val"));
    if (!num || !abs || all(abs, "numFmt").every((e) => attr(e, "val") === "bullet")) continue;
    const to = String(Math.max(...all(d, "num").map((e) => Number(attr(e, "numId")))) + 1);
    const copy = num.cloneNode(true) as Element;
    copy.setAttributeNS(W, "w:numId", to);
    for (const l of kids(abs, "lvl")) {
      const n = attr(l, "ilvl")!;
      if (kids(copy, "lvlOverride").some((o) => attr(o, "ilvl") === n)) continue;
      copy.append(frag(d, `<w:lvlOverride w:ilvl="${n}"><w:startOverride w:val="${attr(kid(l, "start"), "val") ?? "1"}"/></w:lvlOverride>`)[0]);
    }
    num.parentElement!.insertBefore(copy, all(d, "num").at(-1)!.nextSibling);
    map.set(id, to);
  }
  for (const e of all(box, "numId")) if (map.has(attr(e, "val")!)) e.setAttributeNS(W, "w:val", map.get(attr(e, "val")!)!);
}

// ---- labels and envelopes -----------------------------------------------------------------------
export interface Label {
  name: string;
  /** Millimetres. */
  page: [number, number];
  across: number;
  down: number;
  size: [number, number];
  top: number;
  left: number;
  /** From one label's edge to the next one's. */
  step: [number, number];
}
const L = (name: string, page: [number, number], across: number, down: number, w: number, h: number, top: number, left: number, sx = w, sy = h): Label => ({ name, page, across, down, size: [w, h], top, left, step: [sx, sy] });
const A4: [number, number] = [210, 297];
const US: [number, number] = [215.9, 279.4];
export const LABELS: Label[] = [
  L("Avery L7160, A4, 21 a sheet (63.5 × 38.1 mm)", A4, 3, 7, 63.5, 38.1, 15.1, 7.2, 66),
  L("Avery L7159, A4, 24 a sheet (63.5 × 33.9 mm)", A4, 3, 8, 63.5, 33.9, 12.9, 7.2, 66),
  L("Avery L7162, A4, 16 a sheet (99.1 × 33.9 mm)", A4, 2, 8, 99.1, 33.9, 12.9, 4.7, 101.6),
  L("Avery L7163, A4, 14 a sheet (99.1 × 38.1 mm)", A4, 2, 7, 99.1, 38.1, 15.1, 4.7, 101.6),
  L("Avery L7165, A4, 8 a sheet (99.1 × 67.7 mm)", A4, 2, 4, 99.1, 67.7, 13.1, 4.7, 101.6),
  L("Avery L7651, A4, 65 a sheet (38.1 × 21.2 mm)", A4, 5, 13, 38.1, 21.2, 10.7, 4.7, 40.6),
  L("Avery 3475, A4, 24 a sheet (70 × 36 mm)", A4, 3, 8, 70, 36, 4.5, 0),
  L("Avery 5160, Letter, 30 a sheet (2.63 × 1 in)", US, 3, 10, 66.7, 25.4, 12.7, 4.8, 69.8),
  L("Avery 5161, Letter, 20 a sheet (4 × 1 in)", US, 2, 10, 101.6, 25.4, 12.7, 4, 106.4),
  L("Avery 5163, Letter, 10 a sheet (4 × 2 in)", US, 2, 5, 101.6, 50.8, 12.7, 4, 106.4),
  L("Avery 5164, Letter, 6 a sheet (4 × 3.33 in)", US, 2, 3, 101.6, 84.7, 12.7, 4, 106.4),
  L("Avery 5167, Letter, 80 a sheet (1.75 × 0.5 in)", US, 4, 20, 44.5, 12.7, 12.7, 7.6, 52.1),
];
const tw = (mm: number) => Math.round((mm / 25.4) * 1440);
const cellPs = (inner: string) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="${tw(3)}" w:right="${tw(2)}"/></w:pPr>${inner}</w:p>`;
/** Turn the page into a sheet of labels: the first holds the address, the rest move on a record. */
export function labelSheet(pkg: Pkg, l: Label) {
  const gap = l.step[0] - l.size[0];
  const cols = Array.from({ length: l.across }, (_, i) => (i ? [gap, l.size[0]] : [l.size[0]])).flat().filter((w) => w > 0.2);
  const next = fieldXml("NEXT", "«Next Record»");
  const address = fieldXml(ADDRESS, "«AddressBlock»");
  let n = 0;
  const rows = Array.from({ length: l.down }, () => {
    const cells = Array.from({ length: l.across }, (_, i) => (i && gap > 0.2 ? `<w:tc><w:tcPr><w:tcW w:w="${tw(gap)}" w:type="dxa"/></w:tcPr><w:p/></w:tc>` : "") + `<w:tc><w:tcPr><w:tcW w:w="${tw(l.size[0])}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${cellPs((n++ ? next : "") + address)}</w:tc>`).join("");
    return `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${tw(l.step[1])}" w:hRule="exact"/></w:trPr>${cells}</w:tr>`;
  }).join("");
  const xml = `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblInd w:w="0" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map((w) => `<w:gridCol w:w="${tw(w)}"/>`).join("")}</w:tblGrid>${rows}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>`;
  setPage(pkg, xml, l.page, [l.top, Math.max(0, l.page[0] - l.left - l.step[0] * l.across + gap), 0, l.left]);
}
function setPage(pkg: Pkg, xml: string, [w, h]: [number, number], [t, r, b, l]: number[]) {
  const wide = w > h ? ' w:orient="landscape"' : "";
  pkg.body.replaceChildren(...frag(pkg.doc, `${xml}<w:sectPr><w:pgSz w:w="${tw(w)}" w:h="${tw(h)}"${wide}/><w:pgMar w:top="${tw(t)}" w:right="${tw(r)}" w:bottom="${tw(b)}" w:left="${tw(l)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`));
}
/** The first label's design, on every label. */
export function updateLabels(pkg: Pkg): boolean {
  const tbl = kid(pkg.body, "tbl");
  const cells = tbl ? all(tbl, "tc").filter((c) => c.textContent!.trim() || c.getElementsByTagNameNS(W, "drawing").length || c.getElementsByTagNameNS(W, "fldChar").length) : [];
  const first = cells[0];
  if (!tbl || !first || !all(tbl, "instrText").some((e) => /^\s*NEXT\b/.test(e.textContent ?? ""))) return false;
  for (const c of cells.slice(1)) {
    const ps = kids(first, "p").map((p) => p.cloneNode(true) as Element);
    const pPr = kid(ps[0], "pPr");
    const next = frag(pkg.doc, fieldXml("NEXT", "«Next Record»"));
    if (pPr) pPr.after(...next);
    else ps[0].prepend(...next);
    c.replaceChildren(...(kid(c, "tcPr") ? [kid(c, "tcPr")!] : []), ...ps);
  }
  return true;
}
export const ENVELOPES: { name: string; size: [number, number] }[] = [
  { name: "DL (220 × 110 mm)", size: [220, 110] },
  { name: "C5 (229 × 162 mm)", size: [229, 162] },
  { name: "C6 (162 × 114 mm)", size: [162, 114] },
  { name: "C4 (324 × 229 mm)", size: [324, 229] },
  { name: "Size 10 (9½ × 4⅛ in)", size: [241.3, 104.8] },
  { name: "Monarch (7½ × 3⅞ in)", size: [190.5, 98.4] },
];
export function envelope(pkg: Pkg, size: [number, number], from: string) {
  const [w, h] = size;
  const lines = from.split(/\r?\n/).filter((q) => q.trim());
  const back = (lines.length ? lines : [""]).map((q) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>${q ? `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${esc(q)}</w:t></w:r>` : ""}</w:p>`).join("");
  const down = Math.max(0, h * 0.45 - 10 - lines.length * 4);
  setPage(pkg, `${back}<w:p><w:pPr><w:spacing w:before="${tw(down)}" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="${tw(w * 0.42)}"/></w:pPr>${fieldXml(ADDRESS, "«AddressBlock»")}</w:p>`, size, [10, 10, 8, 10]);
}
