// The fonts Word 365 has downloaded for itself, read from this computer when a document uses them.
import { createFontSource, defineFontResolver } from "@docx-editor.dev/core/editor";
import { call } from "../app/state";
import regular from "../fonts/Inter-Regular.ttf?url";
import italic from "../fonts/Inter-Italic.ttf?url";
import bold from "../fonts/Inter-Bold.ttf?url";
import boldItalic from "../fonts/Inter-BoldItalic.ttf?url";

const inter = async () =>
  Promise.all(([[regular, 400, "normal"], [italic, 400, "italic"], [bold, 700, "normal"], [boldItalic, 700, "italic"]] as const).map(async ([url, weight, style]) => ({ weight, style, bytes: new Uint8Array(await (await fetch(url)).arrayBuffer()) })));
/** Inter for measuring with, whether or not the document on screen uses it. */
let faces: Promise<unknown> | null = null;
export const interFaces = () => (faces ??= Promise.all(([[regular, "400"], [bold, "700"]] as const).map(async ([url, weight]) => document.fonts.add(await new FontFace("Inter PDF", `url(${url})`, { weight }).load()))).catch(() => (faces = null)));
/** Inter, which comes with this app, and the fonts Word 365 has fetched. */

export function officeFonts(office: string[], ownInter: boolean) {
  const families = [...office.filter((f) => f !== "Inter"), ...(ownInter ? [] : ["Inter"])];
  const known = new Map(families.map((f) => [f.toLowerCase(), f]));
  type Source = Extract<ReturnType<typeof createFontSource>, { source: unknown }>["source"];
  const read = new Map<string, Promise<Source[]>>();
  const get = (family: string) => {
    const name = known.get(family.toLowerCase());
    if (!name) return Promise.resolve([]);
    const had = read.get(name);
    if (had) return had;
    const p = (name === "Inter" ? inter() : call("officeFont", name)).then((l: { weight: number; style: "normal" | "italic"; bytes: Uint8Array }[]) =>
      l.flatMap((f) => {
        // the pages for the printer and the PDF ask for it by its own name
        document.fonts.add(new FontFace(name, new Uint8Array(f.bytes), { weight: String(f.weight), style: f.style }));
        const r = createFontSource(new Uint8Array(f.bytes), { family: name, weight: f.weight, style: f.style });
        return "source" in r ? [r.source] : [];
      }),
    ).catch(() => []);
    read.set(name, p);
    return p;
  };
  return defineFontResolver(async (q: { families: readonly string[]; defaultFamily: string }) => ({ supportedFamilies: families, sources: (await Promise.all([...new Set([...q.families, q.defaultFamily])].map(get))).flat() }));
}
