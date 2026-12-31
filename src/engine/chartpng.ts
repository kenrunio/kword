// A designed chart's figures, kept inside its own PNG in a text chunk. Word leaves the picture's bytes alone.
import { clean, design, sayDate, type Spec } from "./designs";

const KEY = "AIWriterChart";
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const HEAD = [137, 80, 78, 71, 13, 10, 26, 10];
const isPng = (b: Uint8Array) => b.length > 33 && HEAD.every((v, i) => b[i] === v);
/** The PNG with the figures in a text chunk of its own, after the header. */
export function putSpec(png: Uint8Array, s: Spec): Uint8Array {
  const body = new TextEncoder().encode(`iTXt${KEY}\0\0\0\0\0${JSON.stringify({ v: 1, ...s })}`);
  const chunk = new Uint8Array(body.length + 8);
  const d = new DataView(chunk.buffer);
  d.setUint32(0, body.length - 4);
  chunk.set(body, 4);
  d.setUint32(body.length + 4, crc(body));
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, 33));
  out.set(chunk, 33);
  out.set(png.subarray(33), 33 + chunk.length);
  return out;
}
/** The figures in a picture, or null for any other picture. */
export function getSpec(b: Uint8Array): Spec | null {
  if (!isPng(b)) return null;
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 8; at + 12 <= b.length; ) {
    const n = d.getUint32(at);
    const kind = String.fromCharCode(...b.subarray(at + 4, at + 8));
    if (at + 12 + n > b.length || kind === "IEND") return null;
    if (kind === "iTXt") {
      const t = new TextDecoder().decode(b.subarray(at + 8, at + 8 + n));
      if (t.startsWith(`${KEY}\0`)) {
        try {
          return clean(JSON.parse(t.slice(t.indexOf("{"))));
        } catch {
          return null;
        }
      }
    }
    at += 12 + n;
  }
  return null;
}

/** The figures as a Markdown table, for a file that cannot hold the picture. */
export function specTable(s: Spec): string {
  const row = (r: string[]) => `| ${r.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`;
  const dates = design(s.type)?.dates;
  return [row([s.title, ...s.series.map((q) => q.name)]), row(["---", ...s.series.map(() => "---:")]), ...s.categories.map((c, i) => row([c, ...s.series.map((q, j) => (q.values[i] === null ? "" : dates && j < 2 ? sayDate(q.values[i]!) : `${q.values[i]! < 0 ? "-" : ""}${s.prefix}${Math.abs(q.values[i]!)}${s.suffix}`))]))].join("\n");
}
