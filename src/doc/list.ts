// The list a mail merge draws on: an Excel workbook or a CSV file, read here without Excel.
import { strFromU8, unzipSync } from "fflate";

export interface Sheet {
  name: string;
  fields: string[];
  rows: string[][];
}

// ---- Excel ------------------------------------------------------------------------------------
const MONTHS = "January February March April May June July August September October November December".split(" ");
const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const BUILTIN: Record<number, string> = { 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 14: "d mmmm yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "d mmmm yyyy h:mm", 37: "#,##0", 38: "#,##0", 39: "#,##0.00", 40: "#,##0.00", 45: "mm:ss", 46: "h:mm:ss", 47: "mm:ss" };
const p2 = (n: number) => String(n).padStart(2, "0");
/** A date written by a pattern of d, m, y, h and s. In Word's patterns M is a month and m a minute. */
export function writeDate(d: Date, pattern: string, word = false): string {
  const pm = /am\/pm/i.test(pattern);
  const H = d.getUTCHours();
  let time = false;
  return pattern.replace(/"([^"]*)"|'([^']*)'|\\(.)|\[[^\]]*\]|am\/pm|y+|m+|d+|h+|s+(\.0+)?/gi, (t, q, q2, e, _ms, at: number) => {
    if (q !== undefined || q2 !== undefined || e !== undefined) return q ?? q2 ?? e;
    if (t[0] === "[") return "";
    if (/am\/pm/i.test(t)) return H < 12 ? "AM" : "PM";
    const n = t.length;
    switch (t[0].toLowerCase()) {
      case "y": return n > 2 ? String(d.getUTCFullYear()) : p2(d.getUTCFullYear() % 100);
      case "d": return n > 3 ? DAYS[d.getUTCDay()] : n === 3 ? DAYS[d.getUTCDay()].slice(0, 3) : n === 2 ? p2(d.getUTCDate()) : String(d.getUTCDate());
      case "h": {
        time = true;
        const h = pm || (word && t[0] === "h") ? H % 12 || 12 : H;
        return n > 1 ? p2(h) : String(h);
      }
      case "s": return n > 1 ? p2(d.getUTCSeconds()) : String(d.getUTCSeconds());
      default: {
        const minute = word ? t[0] === "m" : n < 3 && (time || /^[^a-z]*s/i.test(pattern.slice(at + n)));
        time = false;
        if (minute) return n > 1 ? p2(d.getUTCMinutes()) : String(d.getUTCMinutes());
        const m = d.getUTCMonth();
        return n > 3 ? MONTHS[m] : n === 3 ? MONTHS[m].slice(0, 3) : n === 2 ? p2(m + 1) : String(m + 1);
      }
    }
  });
}
/** A number written by a pattern such as #,##0.00 or 0.0%. */
export function writeNumber(v: number, pattern: string): string {
  const [pos, neg] = pattern.split(";");
  const f = (v < 0 && neg ? neg : pos).replace(/\[[^\]]*\]|_.|\*./g, "").replace(/\\(.)/g, "$1");
  const m = f.replace(/"[^"]*"/g, (q) => " ".repeat(q.length)).match(/[#0?][#0?,]*(?:\.[#0?]+)?/);
  if (!m) return String(v);
  const dec = m[0].split(".")[1] ?? "";
  const least = (dec.match(/0/g) ?? []).length;
  const s = (Math.abs(v) * (f.includes("%") ? 100 : 1)).toLocaleString("en-US", { minimumFractionDigits: least, maximumFractionDigits: dec.length, useGrouping: m[0].includes(",") });
  const out = f.slice(0, m.index!) + s + f.slice(m.index! + m[0].length);
  return `${v < 0 && !neg ? "-" : ""}${out.replace(/"/g, "")}`.trim();
}
const cellValue = (raw: string, code: string, base1904: boolean) => {
  const v = Number(raw);
  if (!Number.isFinite(v)) return raw;
  if (!code || /^general$/i.test(code) || code === "@") return String(Number(v.toPrecision(15)));
  if (/[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""))) return writeDate(new Date(Math.round((v - (base1904 ? 24107 : 25569)) * 86400) * 1000), code.split(";")[0]);
  return writeNumber(v, code);
};
const text = (e: Element | undefined | null) => (e ? [...e.getElementsByTagName("*")].filter((t) => t.localName === "t" && t.parentElement?.localName !== "rPh").map((t) => t.textContent).join("") : "");
const by = (e: Element | XMLDocument, n: string) => [...e.getElementsByTagNameNS("*", n)];
export function readWorkbook(bytes: Uint8Array): Sheet[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("That workbook is damaged, has a password, or is an old .xls file. In Excel, save it as an .xlsx workbook.");
  }
  const xml = (n: string) => (files[n] ? new DOMParser().parseFromString(strFromU8(files[n]), "application/xml") : null);
  const book = xml("xl/workbook.xml");
  const rels = xml("xl/_rels/workbook.xml.rels");
  if (!book || !rels) throw new Error("That file is not an Excel workbook.");
  const strings = by(xml("xl/sharedStrings.xml") ?? book, "si").map(text);
  const styles = xml("xl/styles.xml");
  const custom = new Map(styles ? by(styles, "numFmt").map((e) => [e.getAttribute("numFmtId"), e.getAttribute("formatCode")!] as const) : []);
  const codes = styles ? [...(by(styles, "cellXfs")[0]?.children ?? [])].map((e) => custom.get(e.getAttribute("numFmtId")) ?? BUILTIN[Number(e.getAttribute("numFmtId"))] ?? "") : [];
  const d1904 = /^(1|true)$/.test(by(book, "workbookPr")[0]?.getAttribute("date1904") ?? "");
  return by(book, "sheet").flatMap((s) => {
    const id = s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const t = by(rels, "Relationship").find((r) => r.getAttribute("Id") === id)?.getAttribute("Target") ?? "";
    const sheet = xml(t.startsWith("/") ? t.slice(1) : `xl/${t}`);
    if (!sheet || sheet.documentElement.localName !== "worksheet") return [];
    const grid = by(sheet, "row").map((r) => {
      const out: string[] = [];
      let at = 0;
      for (const c of r.children) {
        const ref = c.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
        if (ref) at = [...ref].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
        const v = [...c.children].find((q) => q.localName === "v")?.textContent ?? "";
        const kind = c.getAttribute("t");
        out[at++] = kind === "s" ? (strings[Number(v)] ?? "") : kind === "inlineStr" ? text(c) : kind === "b" ? (v === "1" ? "TRUE" : "FALSE") : kind === "str" || kind === "e" ? v : v === "" ? "" : cellValue(v, codes[Number(c.getAttribute("s") ?? 0)] ?? "", d1904);
      }
      return Array.from(out, (q) => q ?? "");
    });
    return [table(s.getAttribute("name") ?? "Sheet", grid)];
  });
}
/** The first row with anything in it names the fields. */
function table(name: string, grid: string[][]): Sheet {
  const top = grid.findIndex((r) => r.some((c) => c.trim()));
  if (top < 0) return { name, fields: [], rows: [] };
  const wide = Math.max(...grid.slice(top).map((r) => r.length));
  const seen = new Map<string, number>();
  const all = Array.from({ length: wide }, (_, i) => (grid[top][i] ?? "").replace(/\s+/g, " ").trim());
  const use = all.flatMap((f, i) => (f || grid.slice(top + 1).some((r) => r[i]?.trim()) ? [i] : []));
  const fields = use.map((i) => {
    const f = all[i] || `Column ${i + 1}`;
    const n = (seen.get(f.toLowerCase()) ?? 0) + 1;
    seen.set(f.toLowerCase(), n);
    return n > 1 ? `${f} ${n}` : f;
  });
  return { name, fields, rows: grid.slice(top + 1).filter((r) => r.some((c) => c.trim())).map((r) => use.map((i) => (r[i] ?? "").trim())) };
}

// ---- CSV --------------------------------------------------------------------------------------
export function readCsv(s: string, name = "List"): Sheet {
  s = s.replace(/^﻿/, "");
  const first = s.slice(0, s.search(/\r?\n|$/)).replace(/"[^"]*"/g, "");
  const sep = [",", ";", "\t", "|"].map((d) => [first.split(d).length, d] as const).sort((a, b) => b[0] - a[0])[0][1];
  const grid: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') (cell += '"', i++);
      else quoted = false;
    } else if (c === '"' && !cell.trim()) ((quoted = true), (cell = ""));
    else if (c === sep) (row.push(cell), (cell = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      grid.push([...row, cell]);
      [row, cell] = [[], ""];
    } else cell += c;
  }
  if (cell || row.length) grid.push([...row, cell]);
  return table(name, grid);
}
export const writeCsv = (fields: string[], rows: string[][]) => "﻿" + [fields, ...rows].map((r) => r.map((c) => (/[",\r\n]/.test(c) || /^\s|\s$/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";

// ---- which column is what ---------------------------------------------------------------------
export const ROLES = [["title", "Courtesy title"], ["first", "First name"], ["last", "Last name"], ["name", "Full name"], ["suffix", "Suffix"], ["company", "Company"], ["address1", "Address 1"], ["address2", "Address 2"], ["city", "City"], ["state", "State or province"], ["postal", "Postal code"], ["country", "Country"], ["email", "E-mail address"]] as const;
export type Role = (typeof ROLES)[number][0];
export type Match = Partial<Record<Role, string>>;
const LIKE: Record<Role, RegExp> = {
  title: /^(courtesy ?title|title|salutation|prefix|mr\/?mrs|תואר)$/,
  first: /^(first|first ?name|given ?name|fname|forename|שם פרטי)$/,
  last: /^(last|last ?name|surname|family ?name|lname|שם משפחה)$/,
  name: /^(name|full ?name|contact|contact ?name|recipient|שם|שם מלא)$/,
  suffix: /^suffix$/,
  company: /^(company|company ?name|firm|organi[sz]ation|account|business|חברה)$/,
  address1: /^(address|address ?(line ?)?1|street|street ?(address|1)|mailing address|כתובת)$/,
  address2: /^(address ?(line ?)?2|street ?2|suite|apartment)$/,
  city: /^(city|town|עיר)$/,
  state: /^(state|province|county|state\/province)$/,
  postal: /^(zip|zip ?code|postal ?code|post ?code|מיקוד)$/,
  country: /^(country|nation|ארץ|מדינה)$/,
  email: /^(e-?mail|e-?mail ?address|work e-?mail|primary e-?mail|דוא"?ל|אימייל)$/,
};
export function matchFields(fields: string[]): Match {
  const out: Match = {};
  for (const [r] of ROLES) {
    const f = fields.find((q) => LIKE[r].test(q.toLowerCase().replace(/[_\s]+/g, " ").trim()));
    if (f) out[r] = f;
  }
  out.email ??= fields.find((f) => /e-?mail/i.test(f));
  if (!out.email) delete out.email;
  return out;
}
