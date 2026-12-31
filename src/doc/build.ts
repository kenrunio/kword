// Writes a new document's XML directly: for files that become a document when they open (Markdown, PDF).
import { HEAD, W } from "./blank";
import { Pkg, esc, frag, kid } from "./surgery";
import { unzipSync } from "fflate";

export interface Pic {
  bytes: Uint8Array;
  mime: string;
  /** points */
  w: number;
  h: number;
  alt: string;
  /** On the page at this place, behind the text, instead of in the line. */
  at?: { x: number; y: number };
}
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
export class Build {
  readonly pkg: Pkg;
  private links = new Map<string, string>();
  private nums: string[] = [];
  private pics = 0;
  constructor(blank: Uint8Array) {
    this.pkg = new Pkg(unzipSync(blank));
  }
  private rel(type: string, target: string, external = false): string {
    const d = this.pkg.part("word/_rels/document.xml.rels");
    const e = d.createElementNS(d.documentElement.namespaceURI, "Relationship");
    const id = `rId${d.documentElement.children.length + 1}`;
    for (const [k, v] of [["Id", id], ["Type", REL + type], ["Target", target], ...(external ? [["TargetMode", "External"]] : [])]) e.setAttribute(k, v);
    d.documentElement.append(e);
    return id;
  }
  link(url: string, runs: string): string {
    if (url.startsWith("#")) return `<w:hyperlink w:anchor="${esc(url.slice(1))}">${runs}</w:hyperlink>`;
    let id = this.links.get(url);
    if (!id) this.links.set(url, (id = this.rel("hyperlink", url, true)));
    return `<w:hyperlink r:id="${id}">${runs}</w:hyperlink>`;
  }
  /** A run holding a picture. */
  picture(p: Pic): string {
    const n = ++this.pics;
    const ext = p.mime === "image/jpeg" ? "jpeg" : p.mime === "image/gif" ? "gif" : "png";
    this.pkg.files[`word/media/image${n}.${ext}`] = p.bytes;
    const ct = this.pkg.part("[Content_Types].xml");
    if (![...ct.documentElement.children].some((e) => e.getAttribute("Extension") === ext)) {
      const e = ct.createElementNS(ct.documentElement.namespaceURI, "Default");
      e.setAttribute("Extension", ext);
      e.setAttribute("ContentType", `image/${ext}`);
      ct.documentElement.prepend(e);
    }
    const id = this.rel("image", `media/image${n}.${ext}`);
    const size = `cx="${Math.round(p.w * 12700)}" cy="${Math.round(p.h * 12700)}"`;
    const emu = (n: number) => Math.round(n * 12700);
    const [open, close] = p.at
      ? [`<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(p.at.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(p.at.y)}</wp:posOffset></wp:positionV><wp:extent ${size}/><wp:wrapNone/>`, "</wp:anchor>"]
      : [`<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/>`, "</wp:inline>"];
    return `<w:r><w:drawing>${open}<wp:docPr id="${n}" name="Picture ${n}" descr="${esc(p.alt)}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}" descr="${esc(p.alt)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>${close}</w:drawing></w:r>`;
  }
  /** A list. Returns its number for `numPr`. `start`: the first number, or null for bullets. */
  list(start: number | null): number {
    const n = this.nums.length + 1;
    const marks = ["•", "◦", "▪"];
    const kinds = ["decimal", "lowerLetter", "lowerRoman"];
    const lvl = Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="${i ? 1 : (start ?? 1)}"/><w:numFmt w:val="${start === null ? "bullet" : kinds[i % 3]}"/><w:lvlText w:val="${start === null ? marks[i % 3] : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${440 * (i + 1)}" w:hanging="${start === null ? 280 : 360}"/></w:pPr></w:lvl>`).join("");
    this.nums.push(lvl);
    return n;
  }
  /** The document with this text in it. The page's own section properties stay last. */
  done(body: string): Pkg {
    if (this.nums.length)
      this.pkg.add("numbering.xml", `${HEAD}<w:numbering ${W}>${this.nums.map((l, i) => `<w:abstractNum w:abstractNumId="${i + 1}"><w:multiLevelType w:val="hybridMultilevel"/>${l}</w:abstractNum>`).join("")}${this.nums.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i + 1}"/></w:num>`).join("")}</w:numbering>`, "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml", REL + "numbering");
    const b = this.pkg.body;
    const sect = kid(b, "sectPr");
    b.replaceChildren(...frag(this.pkg.doc, body || "<w:p/>"), ...(sect ? [sect] : []));
    return this.pkg;
  }
}
/** Characters XML can't hold are left out. */
export const clean = (s: string) => esc(s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ""));
export const isRtl = (s: string) => /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(s);
