// The document as Markdown, written from its own XML.
import { getSpec, specTable } from "../engine/chartpng";
import { NS, attr, kid, kids, type Pkg } from "./surgery";

export interface MdImage {
  target: string;
  bytes: Uint8Array;
  alt: string;
  /** One of this app's designed charts: its figures can stand in for it. */
  chart: boolean;
}
const on = (rp: Element | undefined, n: string) => !!rp && !!kid(rp, n) && !["0", "false", "none"].includes(attr(kid(rp, n), "val") ?? "");
const escText = (s: string) => s.replace(/([\\`*_[\]<>])/g, "\\$1");

/** `imageUrl` names each picture's file, or null for one that is left out. */
export function toMarkdown(pkg: Pkg, imageUrl: (i: MdImage) => string | null): string {
  const rels = pkg.has("word/_rels/document.xml.rels") ? new Map([...pkg.part("word/_rels/document.xml.rels").documentElement.children].map((r) => [r.getAttribute("Id")!, r.getAttribute("Target")!])) : new Map<string, string>();
  const names = new Map<string, string>();
  const fonts = new Map<string, string>();
  if (pkg.has("word/styles.xml"))
    for (const s of kids(pkg.part("word/styles.xml").documentElement, "style")) {
      names.set(attr(s, "styleId") ?? "", (attr(kid(s, "name"), "val") ?? "").toLowerCase());
      fonts.set(attr(s, "styleId") ?? "", attr(kid(s, "rPr") && kid(kid(s, "rPr")!, "rFonts"), "ascii") ?? "");
    }
  const numbering = pkg.has("word/numbering.xml") ? pkg.part("word/numbering.xml").documentElement : null;
  const ordered = (num: string, lvl: string) => {
    const n = numbering && kids(numbering, "num").find((e) => attr(e, "numId") === num);
    const a = n && kids(numbering!, "abstractNum").find((e) => attr(e, "abstractNumId") === attr(kid(n, "abstractNumId"), "val"));
    const l = a && kids(a, "lvl").find((e) => attr(e, "ilvl") === lvl);
    return !!l && !["bullet", "none"].includes(attr(kid(l, "numFmt"), "val") ?? "bullet");
  };
  const notes: string[] = [];
  const noteText = (part: string, id: string) => {
    const p = `word/${part}.xml`;
    const e = pkg.has(p) && kids(pkg.part(p).documentElement, part.slice(0, -1)).find((n) => attr(n, "id") === id);
    return e ? kids(e, "p").map((q) => runs(q).trim()).join(" ") : "";
  };
  const drawing = (d: Element): string => {
    const alt = d.getElementsByTagNameNS(NS.wp, "docPr")[0]?.getAttribute("descr") ?? "";
    const blip = d.getElementsByTagNameNS(NS.a, "blip")[0]?.getAttributeNS(NS.r, "embed");
    if (blip && rels.has(blip)) {
      const target = "word/" + rels.get(blip)!.replace(/^\/?(word\/)?/, "");
      if (pkg.has(target)) {
        const spec = getSpec(pkg.files[target]);
        const url = imageUrl({ target, bytes: pkg.files[target], alt, chart: !!spec });
        if (url === null && spec) return `\u0001${specTable(spec)}\u0001`;
        return url === null ? "" : `![${escText(alt)}](${url})`;
      }
    }
    const chart = [...d.getElementsByTagName("*")].find((e) => e.localName === "chart")?.getAttributeNS(NS.r, "id");
    if (chart && rels.has(chart)) return `\u0001${chartTable(pkg, "word/" + rels.get(chart)!.replace(/^\/?(word\/)?/, ""))}\u0001`;
    return [...d.getElementsByTagNameNS(NS.w, "p")].map((p) => runs(p)).join(" ");
  };
  interface Bit {
    t: string;
    b: boolean;
    i: boolean;
    s: boolean;
    code: boolean;
    href: string;
  }
  function runs(p: Element, heading = false): string {
    const bits: Bit[] = [];
    let skipField = 0;
    const run = (r: Element, href: string) => {
      const rp = kid(r, "rPr");
      const st = attr(rp && kid(rp, "rStyle"), "val") ?? "";
      const font = attr(rp && kid(rp, "rFonts"), "ascii") ?? fonts.get(st) ?? "";
      const f = { b: (on(rp, "b") || names.get(st) === "strong") && !heading, i: on(rp, "i") || names.get(st) === "emphasis", s: on(rp, "strike") || on(rp, "dstrike"), code: /consolas|courier|mono/i.test(font), href };
      for (const c of r.children) {
        if (c.localName === "fldChar") {
          const k = attr(c, "fldCharType");
          if (k === "begin") skipField = 1;
          else skipField = 0;
        } else if (skipField) continue;
        else if (c.localName === "t") bits.push({ t: f.code ? (c.textContent ?? "") : escText(c.textContent ?? ""), ...f });
        else if (c.localName === "tab") bits.push({ t: " ", ...f });
        else if (c.localName === "br" && attr(c, "type") === "page") bits.push({ t: "", ...f });
        else if (c.localName === "br" || c.localName === "cr") bits.push({ t: "  \n", ...f, b: false, i: false });
        else if (c.localName === "noBreakHyphen") bits.push({ t: "-", ...f });
        else if (c.localName === "drawing" || c.localName === "AlternateContent") bits.push({ t: drawing(c.localName === "drawing" ? c : (c.children[0] ?? c)), b: false, i: false, s: false, code: false, href });
        else if (c.localName === "footnoteReference" || c.localName === "endnoteReference") {
          const text = noteText(c.localName === "footnoteReference" ? "footnotes" : "endnotes", attr(c, "id") ?? "");
          if (text) (notes.push(text), bits.push({ t: `[^${notes.length}]`, b: false, i: false, s: false, code: false, href: "" }));
        }
      }
    };
    const walk = (e: Element, href: string) => {
      for (const c of e.children) {
        if (c.namespaceURI === NS.m && c.localName.startsWith("oMath")) bits.push({ t: `$${c.textContent}$`, b: false, i: false, s: false, code: false, href });
        else if (c.localName === "r" && c.namespaceURI === NS.w) run(c, href);
        else if (c.localName === "hyperlink") walk(c, rels.get(c.getAttributeNS(NS.r, "id") ?? "") ?? (attr(c, "anchor") ? `#${attr(c, "anchor")}` : ""));
        else if (["ins", "smartTag", "sdt", "sdtContent", "fldSimple", "moveTo"].includes(c.localName)) walk(c, href);
      }
    };
    walk(p, "");
    // neighbours with the same look become one, so **a****b** never appears
    const merged: Bit[] = [];
    for (const b of bits) {
      const l = merged.at(-1);
      if (l && b.t && l.b === b.b && l.i === b.i && l.s === b.s && l.code === b.code && l.href === b.href && !b.t.startsWith("\u0001")) l.t += b.t;
      else if (b.t) merged.push({ ...b });
    }
    return merged
      .map((b) => {
        const [, a, core, z] = b.t.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
        if (!core) return b.t;
        let t = b.code && !b.href ? "`" + core + "`" : core;
        if (b.s) t = `~~${t}~~`;
        if (b.i) t = `*${t}*`;
        if (b.b) t = `**${t}**`;
        if (b.href) t = `[${t}](${b.href})`;
        return a + t + z;
      })
      .join("");
  }

  const out: { t: string; tight: string }[] = [];
  const counters = new Map<string, number[]>();
  const para = (p: Element) => {
    const pp = kid(p, "pPr");
    const id = attr(pp && kid(pp, "pStyle"), "val") ?? "";
    const name = names.get(id) ?? id.toLowerCase();
    const h = name.match(/^heading (\d)$/)?.[1] ?? (name === "title" ? "1" : undefined);
    let text = runs(p, !!h).replace(/\s+$/, "");
    if (name === "code") return void out.push({ t: [...p.getElementsByTagNameNS(NS.w, "t")].map((e) => e.textContent).join("").replace(/\u00a0/g, " "), tight: "code" });
    if (name === "horizontal rule" && !text.trim()) return void out.push({ t: "---", tight: "" });
    if (!text.trim() || /^toc /.test(name)) return;
    if (h) return void out.push({ t: `${"#".repeat(Number(h))} ${text.replace(/\s*\n/g, " ")}`, tight: "" });
    const np = pp && kid(pp, "numPr");
    const num = attr(np && kid(np, "numId"), "val");
    if (num && num !== "0") {
      const l = Number(attr(kid(np!, "ilvl"), "val") ?? 0);
      const isNum = ordered(num, String(l));
      const c = counters.get(num) ?? counters.set(num, []).get(num)!;
      c.length = Math.min(c.length, l + 1);
      c[l] = (c[l] ?? 0) + 1;
      const box = text.match(/^([☐☑☒]) /);
      if (box) text = `[${box[1] === "☐" ? " " : "x"}] ${text.slice(2)}`;
      // the text of an item starts under the text of its parent, whatever the parent's marker
      return void out.push({ t: `${"    ".repeat(l)}${isNum ? `${c[l]}.` : "-"} ${text.replace(/\n/g, "\n" + "    ".repeat(l + 1))}`, tight: "list" });
    }
    if (/quote/.test(name)) return void out.push({ t: text.split("\n").map((s) => `> ${s}`).join("\n"), tight: "quote" });
    // a line that only looks like a list or heading stays plain text
    for (const part of text.split("\u0001")) if (part.trim()) out.push({ t: part.startsWith("|") ? part : part.replace(/^(\s*)([-+#]|\d+[.)])(\s)/, (_m, a, b, c) => `${a}${/\d/.test(b) ? b.slice(0, -1) + "\\" + b.slice(-1) : "\\" + b}${c}`), tight: "" });
  };
  const table = (t: Element) => {
    const rows = kids(t, "tr").map((r) =>
      kids(r, "tc").flatMap((c) => {
        const text = kids(c, "p").map((p) => runs(p).trim().replace(/\s*\n/g, "<br>").replace(/\u0001[^\u0001]*\u0001/g, "")).filter(Boolean).join("<br>").replace(/\|/g, "\\|");
        return [text, ...Array(Number(attr(kid(c, "tcPr") && kid(kid(c, "tcPr")!, "gridSpan"), "val") ?? 1) - 1).fill("")];
      }),
    );
    // Markdown has no table without a heading row: an empty one stands for "none"
    const look = kid(t, "tblPr") && kid(kid(t, "tblPr")!, "tblLook");
    if (attr(look, "firstRow") === "0") rows.unshift([]);
    const n = Math.max(1, ...rows.map((r) => r.length));
    // a header row is bold already in Markdown
    if (rows[0]?.every((c) => !c || /^\*\*.*\*\*$/.test(c))) rows[0] = rows[0].map((c) => c.replace(/^\*\*(.*)\*\*$/, "$1"));
    const last = kids(t, "tr").at(-1);
    const align = Array.from({ length: n }, (_, i) => {
      const jc = last && kids(last, "tc")[i] && attr(kid(kids(last, "tc")[i], "p") && kid(kid(kids(last, "tc")[i], "p")!, "pPr") && kid(kid(kid(kids(last, "tc")[i], "p")!, "pPr")!, "jc"), "val");
      return jc === "right" || jc === "end" ? "---:" : jc === "center" ? ":---:" : "---";
    });
    const line = (r: string[]) => `| ${Array.from({ length: n }, (_, i) => r[i] ?? "").join(" | ")} |`;
    out.push({ t: [line(rows[0] ?? []), line(align), ...rows.slice(1).map(line)].join("\n"), tight: "" });
  };
  const walk = (e: Element) => {
    for (const c of e.children) {
      if (c.namespaceURI !== NS.w) continue;
      if (c.localName === "p") para(c);
      else if (c.localName === "tbl") table(c);
      else if (["sdt", "sdtContent", "customXml", "ins"].includes(c.localName)) walk(c);
    }
  };
  walk(pkg.body);

  let md = "";
  out.forEach((b, i) => {
    const prev = out[i - 1];
    if (b.tight === "code") md += `${prev?.tight === "code" ? "" : `${i ? "\n\n" : ""}\`\`\``}\n${b.t}${out[i + 1]?.tight === "code" ? "" : "\n```"}`;
    else md += `${!i ? "" : b.tight && b.tight === prev!.tight ? (b.tight === "quote" ? "\n>\n" : "\n") : "\n\n"}${b.t}`;
  });
  notes.forEach((n, i) => (md += `${i ? "\n" : "\n\n"}[^${i + 1}]: ${n}`));
  return md + "\n";
}

/** A chart's figures as a table, from the values saved inside the chart itself. */
function chartTable(pkg: Pkg, path: string): string {
  if (!pkg.has(path)) return "";
  const d = pkg.part(path);
  const all = (e: Element | XMLDocument, n: string) => [...e.getElementsByTagName("*")].filter((q) => q.localName === n);
  const pts = (e: Element | undefined) => (e ? all(e, "pt").map((p) => all(p, "v")[0]?.textContent ?? "") : []);
  const ser = all(d, "ser");
  if (!ser.length) return "";
  const cats = pts(all(ser[0], "cat")[0] ?? all(ser[0], "xVal")[0]);
  const cols = ser.map((s) => ({ name: pts(all(s, "tx")[0])[0] ?? "", v: pts(all(s, "val")[0] ?? all(s, "yVal")[0]) }));
  const title = all(d, "title")[0];
  const row = (r: string[]) => `| ${r.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`;
  const name = title && title.parentElement?.localName === "chart" ? all(title, "t").map((t) => t.textContent).join("") : "";
  return `${row([name, ...cols.map((c) => c.name)])}\n${row(["---", ...cols.map(() => "---:")])}\n${cats.map((c, i) => row([c, ...cols.map((q) => q.v[i] ?? "")])).join("\n")}`;
}
