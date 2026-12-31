// Word 365 keeps the fonts it downloads (Aptos, its default, among them) in a folder of its own, where
// other programs do not see them. Documents written in them look and break as in Word only with them.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "FontCache", "4", "CloudFonts");
export interface OfficeFace {
  weight: number;
  style: "normal" | "italic";
  bytes: Uint8Array;
}
export function families(): string[] {
  try {
    return fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.readdirSync(path.join(ROOT, d.name)).some((f) => /\.(ttf|otf)$/i.test(f))).map((d) => d.name);
  } catch {
    return [];
  }
}
/** The regular, italic, bold and bold italic faces of one family. */
export function faces(family: string): OfficeFace[] {
  // the name comes from a document: it is looked up in the folder's own list, never made into a path
  const name = families().find((f) => f.toLowerCase() === String(family).toLowerCase());
  if (!name) return [];
  const out = new Map<string, OfficeFace>();
  for (const f of fs.readdirSync(path.join(ROOT, name)).filter((q) => /\.(ttf|otf)$/i.test(q))) {
    try {
      const b = fs.readFileSync(path.join(ROOT, name, f));
      let os2 = 0;
      for (let i = 0, n = b.readUInt16BE(4); i < n; i++) if (b.toString("latin1", 12 + i * 16, 16 + i * 16) === "OS/2") os2 = b.readUInt32BE(12 + i * 16 + 8);
      if (!os2) continue;
      const weight = b.readUInt16BE(os2 + 4);
      const style = b.readUInt16BE(os2 + 62) & 1 ? "italic" : "normal";
      if ((weight === 400 || weight === 700) && !out.has(`${weight}${style}`)) out.set(`${weight}${style}`, { weight, style, bytes: new Uint8Array(b) });
    } catch {
      /* a font Word is still fetching: the look-alike stands in */
    }
  }
  return [...out.values()];
}
