// A Markdown text as a document's XML.
import { marked } from "marked";
import { Build, clean, isRtl, type Pic } from "./build";

const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, "\u00a0").replace(/&amp;/g, "&");
interface Fmt { b?: boolean; i?: boolean; s?: boolean; u?: boolean; v?: "superscript" | "subscript"; code?: boolean; link?: boolean }

/** `picture` fetches a picture by its address; null when it can't be had. */
export async function markdownToDocument(md: string, blank: Uint8Array, picture: (src: string, alt: string) => Promise<Pic | null>) {
  const d = new Build(blank);
  const tokens = marked.lexer(md);
  const pics = new Map<string, Pic | null>();
  const find = (l: any[]): void => {
    for (const t of l) {
      if (t.type === "image") pics.set(t.href, null);
      for (const k of [t.tokens, t.items, t.header, ...(t.rows ?? [])]) if (Array.isArray(k)) find(k);
    }
  };
  find(tokens);
  await Promise.all([...pics.keys()].map(async (src) => pics.set(src, await picture(src, "").catch(() => null))));

  const run = (text: string, f: Fmt) => {
    const rtl = isRtl(text);
    const p = `${f.link ? '<w:rStyle w:val="Hyperlink"/>' : ""}${f.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : ""}${f.b ? "<w:b/><w:bCs/>" : ""}${f.i ? "<w:i/><w:iCs/>" : ""}${f.s ? "<w:strike/>" : ""}${f.u ? '<w:u w:val="single"/>' : ""}${f.v ? `<w:vertAlign w:val="${f.v}"/>` : ""}${rtl ? "<w:rtl/>" : ""}`;
    return text ? `<w:r>${p ? `<w:rPr>${p}</w:rPr>` : ""}<w:t xml:space="preserve">${clean(text)}</w:t></w:r>` : "";
  };
  const BR = "<w:r><w:br/></w:r>";
  const inline = (list: any[] | undefined, text = "", f: Fmt = {}): string => {
    let now = f;
    return (list ?? [{ type: "text", text }])
      .map((t: any): string => {
        switch (t.type) {
          case "strong": return inline(t.tokens, "", { ...now, b: true });
          case "em": return inline(t.tokens, "", { ...now, i: true });
          case "del": return inline(t.tokens, "", { ...now, s: true });
          case "codespan": return run(unesc(t.text), { ...now, code: true });
          case "br": return BR;
          case "link": return /^(https?:|mailto:|#)/i.test(t.href) ? d.link(t.href, inline(t.tokens, "", { ...now, link: true })) : inline(t.tokens, "", now);
          case "image": {
            const p = pics.get(t.href);
            return p ? d.picture({ ...p, alt: t.text ?? "" }) : run(`[Picture not found: ${t.href}]`, now);
          }
          case "html": {
            const [, end, tag] = /^<(\/?)(\w+)[^>]*>$/.exec(t.raw.trim()) ?? [];
            const k = ({ b: { b: true }, strong: { b: true }, i: { i: true }, em: { i: true }, u: { u: true }, s: { s: true }, sup: { v: "superscript" }, sub: { v: "subscript" } } as Record<string, Fmt>)[tag?.toLowerCase() ?? ""];
            if (/^br$/i.test(tag ?? "")) return BR;
            if (k) return (now = end ? f : { ...now, ...k }), "";
            return run(t.raw, now);
          }
          default: return t.tokens ? inline(t.tokens, "", now) : run(unesc(String(t.text ?? t.raw ?? "")).replace(/\n/g, " "), now);
        }
      })
      .join("");
  };
  const plain = (xml: string) => xml.replace(/<[^>]+>/g, "");
  /** Hebrew and Arabic paragraphs read from the right. */
  const bidi = (xml: string) => (isRtl(plain(xml).match(/\p{L}/u)?.[0] ?? "") ? "<w:bidi/>" : "");
  const para = (runs: string, style = "", more = "") => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${more}${bidi(runs)}</w:pPr>${runs}</w:p>`;

  const list = (t: any, level: number): string => {
    const id = d.list(t.ordered ? Number(t.start) || 1 : null);
    return t.items
      .map((it: any) => {
        const own = it.tokens.filter((k: any) => k.type !== "list" && k.type !== "space" && k.type !== "checkbox");
        const box = it.task ? run(it.checked ? "☑ " : "☐ ", {}) : "";
        const lines = own.flatMap((k: any) => (k.type === "code" ? k.text.split("\n").map((l: string) => run(l, { code: true })) : [inline(k.tokens, k.text)])).filter(Boolean).join(BR);
        return para(box + lines, "ListParagraph", `<w:numPr><w:ilvl w:val="${Math.min(level, 8)}"/><w:numId w:val="${id}"/></w:numPr>`) + it.tokens.filter((k: any) => k.type === "list").map((k: any) => list(k, level + 1)).join("");
      })
      .join("");
  };
  const block = (t: any, quoted: boolean): string => {
    switch (t.type) {
      case "space": case "def": return "";
      case "heading": return para(inline(t.tokens), `Heading${t.depth}`);
      case "hr": return para("", "HorizontalRule");
      case "list": return list(t, 0);
      case "blockquote": return t.tokens.map((k: any) => block(k, true)).join("");
      case "code": return t.text.split("\n").map((l: string) => para(run(l.replace(/\t/g, "    "), {}), "Code")).join("") + "<w:p/>";
      case "html": {
        const s = unesc(t.text.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, "")).trim();
        return s ? para(run(s.replace(/\s+/g, " "), {})) : "";
      }
      case "table": {
        const cell = (c: any, i: number, head: boolean) => `<w:tc><w:tcPr/><w:p><w:pPr>${t.align[i] ? `<w:jc w:val="${t.align[i]}"/>` : ""}</w:pPr>${inline(c.tokens, "", head ? { b: true } : {})}</w:p></w:tc>`;
        return `<w:tbl><w:tblPr/><w:tr>${t.header.map((c: any, i: number) => cell(c, i, true)).join("")}</w:tr>${t.rows.map((r: any[]) => `<w:tr>${r.map((c, i) => cell(c, i, false)).join("")}</w:tr>`).join("")}</w:tbl>`;
      }
      default: return para(inline(t.tokens, t.text), quoted ? "Quote" : "");
    }
  };
  let body = tokens.map((t) => block(t, false)).join("");
  // the document can't end with a table, and two tables in a row would become one
  body = body.replace(/<\/w:tbl>(?=<w:tbl>|$)/g, "</w:tbl><w:p/>");
  return d.done(body);
}
