// A document as the body of an e-mail: plain HTML with the formatting written on each element, which is
// what mail programs keep.
import { NS, Pkg, attr, esc, kid, kids } from "./surgery";

const W = NS.w;
const all = (r: Element | XMLDocument, n: string) => [...r.getElementsByTagNameNS(W, n)];
type Css = Record<string, string>;
const css = (c: Css) => Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(";");
const on = (e: Element | undefined) => !!e && !/^(0|false|none|off)$/.test(attr(e, "val") ?? "1");
const HI: Record<string, string> = { yellow: "#ffff00", green: "#00ff00", cyan: "#00ffff", magenta: "#ff00ff", blue: "#0000ff", red: "#ff0000", darkBlue: "#000080", darkCyan: "#008080", darkGreen: "#008000", darkMagenta: "#800080", darkRed: "#800000", darkYellow: "#808000", darkGray: "#808080", lightGray: "#c0c0c0", black: "#000000" };

export interface Inline {
  cid: string;
  name: string;
  bytes: Uint8Array;
}
export function toHtml(pkg: Pkg): { html: string; images: Inline[] } {
  const styles = new Map(pkg.has("word/styles.xml") ? all(pkg.part("word/styles.xml"), "style").map((s) => [attr(s, "styleId")!, s] as const) : []);
  const defaults = pkg.has("word/styles.xml") ? all(pkg.part("word/styles.xml"), "docDefaults")[0] : undefined;
  const theme = pkg.has("word/theme/theme1.xml") ? pkg.part("word/theme/theme1.xml") : null;
  const face = (which: string) => theme?.getElementsByTagNameNS(NS.a, which === "major" ? "majorFont" : "minorFont")[0]?.getElementsByTagNameNS(NS.a, "latin")[0]?.getAttribute("typeface") ?? "";
  const images: Inline[] = [];
  const rels = pkg.has("word/_rels/document.xml.rels") ? [...pkg.part("word/_rels/document.xml.rels").documentElement.children] : [];
  const rel = (id: string | null) => rels.find((r) => r.getAttribute("Id") === id)?.getAttribute("Target") ?? "";

  const run = (rPr: Element | undefined, c: Css) => {
    if (!rPr) return c;
    for (const e of rPr.children) {
      const v = attr(e, "val") ?? "";
      switch (e.localName) {
        case "b": c["font-weight"] = on(e) ? "bold" : "normal"; break;
        case "i": c["font-style"] = on(e) ? "italic" : "normal"; break;
        case "u": c["text-decoration"] = v === "none" ? "none" : "underline"; break;
        case "strike": if (on(e)) c["text-decoration"] = "line-through"; break;
        case "caps": if (on(e)) c["text-transform"] = "uppercase"; break;
        case "smallCaps": if (on(e)) c["font-variant"] = "small-caps"; break;
        case "sz": c["font-size"] = `${Number(v) / 2}pt`; break;
        case "color": c.color = /^[0-9a-f]{6}$/i.test(v) ? `#${v}` : ""; break;
        case "highlight": c.background = HI[v] ?? ""; break;
        case "shd": if (/^[0-9a-f]{6}$/i.test(attr(e, "fill") ?? "")) c.background = `#${attr(e, "fill")}`; break;
        case "vertAlign": c["vertical-align"] = v === "superscript" ? "super" : v === "subscript" ? "sub" : ""; break;
        case "rFonts": {
          const t = attr(e, "asciiTheme");
          const f = t ? face(t.startsWith("major") ? "major" : "minor") : attr(e, "ascii");
          if (f) c["font-family"] = `'${f.replace(/['"<>]/g, "")}',sans-serif`;
        }
      }
    }
    return c;
  };
  const para = (pPr: Element | undefined, c: Css) => {
    if (!pPr) return c;
    for (const e of pPr.children) {
      const pt = (n: string) => (attr(e, n) !== null ? `${Number(attr(e, n)) / 20}pt` : null);
      if (e.localName === "jc") c["text-align"] = ({ center: "center", right: "right", end: "right", both: "justify" } as Css)[attr(e, "val") ?? ""] ?? "left";
      if (e.localName === "bidi" && on(e)) c.direction = "rtl";
      if (e.localName === "spacing") {
        c["margin-top"] = pt("before") ?? c["margin-top"];
        c["margin-bottom"] = pt("after") ?? c["margin-bottom"];
        if (attr(e, "line")) c["line-height"] = (attr(e, "lineRule") ?? "auto") === "auto" ? String(Math.round((Number(attr(e, "line")) / 240) * 1.2 * 100) / 100) : `${Number(attr(e, "line")) / 20}pt`;
      }
      if (e.localName === "ind") {
        c["margin-left"] = pt("left") ?? pt("start") ?? c["margin-left"];
        c["margin-right"] = pt("right") ?? pt("end") ?? c["margin-right"];
      }
    }
    return c;
  };
  const chain = (id: string | null): Element[] => {
    const out: Element[] = [];
    for (let s = id ? styles.get(id) : [...styles.values()].find((q) => attr(q, "default") && attr(q, "type") === "paragraph"); s && out.length < 12; s = styles.get(attr(kid(s, "basedOn"), "val") ?? "")) out.unshift(s);
    return out;
  };
  const inline = (host: Element, base: Css): string => {
    let out = "";
    let hidden = 0;
    const depth: boolean[] = [];
    const go = (e: Element) => {
      for (const c of e.children) {
        if (c.localName === "r" && c.namespaceURI === W) {
          const rPr = kid(c, "rPr");
          const look: Css = {};
          for (const s of chain(attr(kid(rPr ?? c, "rStyle"), "val"))) if (attr(kid(rPr ?? c, "rStyle"), "val")) run(kid(s, "rPr"), look);
          run(rPr, look);
          for (const k of Object.keys(look)) if (look[k] === base[k]) delete look[k];
          let s = "";
          for (const q of c.children) {
            if (q.localName === "fldChar") {
              const t = attr(q, "fldCharType");
              if (t === "begin") (depth.push(true), hidden++);
              else if (t === "separate" && depth.at(-1)) ((depth[depth.length - 1] = false), hidden--);
              else if (t === "end") depth.pop() && hidden--;
            } else if (hidden) continue;
            else if (q.localName === "t") s += esc(q.textContent ?? "").replace(/ {2}/g, " &nbsp;");
            else if (q.localName === "tab") s += "&nbsp;&nbsp;&nbsp; ";
            else if (q.localName === "br" || q.localName === "cr") s += "<br>";
            else if (q.localName === "drawing") s += picture(q);
          }
          if (s) out += Object.values(look).some(Boolean) && s !== "<br>" ? `<span style="${esc(css(look))}">${s}</span>` : s;
        } else if (c.localName === "hyperlink") {
          const to = rel(c.getAttributeNS(NS.r, "id"));
          if (/^(https?|mailto):/i.test(to)) ((out += `<a href="${esc(to)}">`), go(c), (out += "</a>"));
          else go(c);
        } else if (!/^(pPr|del|moveFrom)$/.test(c.localName)) go(c);
      }
    };
    go(host);
    return out;
  };
  const picture = (d: Element) => {
    const id = d.getElementsByTagNameNS(NS.a, "blip")[0]?.getAttributeNS(NS.r, "embed") ?? null;
    const t = rel(id);
    const file = t.startsWith("/") ? t.slice(1) : `word/${t}`;
    const ext = d.getElementsByTagNameNS(NS.wp, "extent")[0];
    if (!id || !pkg.files[file]) return "";
    const cid = `image${images.length + 1}@aiwriter`;
    images.push({ cid, name: file.split("/").pop()!, bytes: pkg.files[file] });
    const px = (n: string) => Math.round(Number(ext?.getAttribute(n) ?? 0) / 9525);
    return `<img src="cid:${cid}" width="${px("cx")}" height="${px("cy")}" alt="${esc(d.getElementsByTagNameNS(NS.wp, "docPr")[0]?.getAttribute("descr") ?? "")}">`;
  };
  const listOf = (p: Element, st: Element[]) => {
    const n = [...st.map((s) => kid(s, "pPr")), kid(p, "pPr")].map((q) => q && kid(q, "numPr")).filter(Boolean).at(-1);
    const id = n && attr(kid(n, "numId"), "val");
    if (!id || id === "0" || !pkg.has("word/numbering.xml")) return null;
    const d = pkg.part("word/numbering.xml");
    const lvl = attr(kid(n, "ilvl"), "val") ?? "0";
    const num = all(d, "num").find((e) => attr(e, "numId") === id);
    const abs = num && all(d, "abstractNum").find((e) => attr(e, "abstractNumId") === attr(kid(num, "abstractNumId"), "val"));
    const l = abs && kids(abs, "lvl").find((e) => attr(e, "ilvl") === lvl);
    return { tag: attr(l && kid(l, "numFmt"), "val") === "bullet" ? "ul" : "ol", level: Number(lvl), id };
  };
  const blocks = (host: Element): string => {
    let out = "";
    const open: { tag: string; id: string }[] = [];
    const counts = new Map<string, number>();
    const close = (to: number) => {
      while (open.length > to) out += `</li></${open.pop()!.tag}>`;
    };
    const go = (e: Element) => {
      for (const c of e.children) {
        if (c.localName === "p" && c.namespaceURI === W) {
          const st = chain(attr(kid(kid(c, "pPr") ?? c, "pStyle"), "val"));
          const base: Css = { "margin-top": "0pt", "margin-bottom": "0pt" };
          for (const q of all(defaults ?? c, "rPrDefault")) run(kid(q, "rPr"), base);
          if (defaults) for (const q of all(defaults, "pPrDefault")) para(kid(q, "pPr"), base);
          for (const s of st) (para(kid(s, "pPr"), base), run(kid(s, "rPr"), base));
          para(kid(c, "pPr"), base);
          const li = listOf(c, st);
          const text = inline(c, base) || "&nbsp;";
          if (li) {
            close(li.level + 1);
            if (open.length === li.level + 1 && open.at(-1)!.id === li.id) out += "</li>";
            else {
              close(li.level);
              while (open.length <= li.level) {
                const key = `${li.id}/${open.length}`;
                const n = li.tag === "ol" && open.length === li.level ? (counts.get(key) ?? 0) + 1 : 1;
                out += `<${li.tag}${n > 1 ? ` start="${n}"` : ""} style="margin-top:0;margin-bottom:0">${open.length < li.level ? "<li>" : ""}`;
                open.push({ tag: li.tag, id: li.id });
              }
            }
            counts.set(`${li.id}/${li.level}`, (counts.get(`${li.id}/${li.level}`) ?? 0) + 1);
            delete base["margin-left"];
            out += `<li style="${esc(css(base))}">${text}`;
          } else {
            close(0);
            out += `<p style="${esc(css(base))}">${text}</p>`;
          }
        } else if (c.localName === "tbl") {
          close(0);
          const line = all(c, "tblBorders").length || attr(kid(kid(c, "tblPr") ?? c, "tblStyle"), "val");
          out += `<table cellspacing="0" cellpadding="5" style="border-collapse:collapse">`;
          for (const tr of kids(c, "tr")) {
            out += "<tr>";
            for (const tc of kids(tr, "tc")) {
              const p = kid(tc, "tcPr");
              const fill = p && attr(kid(p, "shd"), "fill");
              const span = Number(p ? (attr(kid(p, "gridSpan"), "val") ?? 1) : 1);
              const w = p && attr(kid(p, "tcW"), "type") === "dxa" ? `${Math.round(Number(attr(kid(p, "tcW"), "w")) / 15)}px` : "";
              out += `<td${span > 1 ? ` colspan="${span}"` : ""} style="${css({ border: line ? "1px solid #999" : "", width: w, "vertical-align": "top", background: fill && /^[0-9a-f]{6}$/i.test(fill) ? `#${fill}` : "" })}">${blocks(tc)}</td>`;
            }
            out += "</tr>";
          }
          out += "</table>";
        } else if (/^(sdt|sdtContent|customXml|ins)$/.test(c.localName)) go(c);
      }
    };
    go(host);
    close(0);
    return out;
  };
  return { html: `<html><head><meta charset="utf-8"></head><body>${blocks(pkg.body)}</body></html>`, images };
}
