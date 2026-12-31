import { describe, expect, it } from "vitest";
import { allInstructions, instructionEndingAt, openBefore, places, relocate } from "../src/ai/find";
import { asInline, buildPrompt, normalise, parseChart, toPieces } from "../src/ai/protocol";
import { chartSvg, ticks } from "../src/engine/chart";
import { getSpec, putSpec, specTable } from "../src/engine/chartpng";
import { DESIGNS, PALETTES, clean, draw, heightOf, readDate, readNumber, sampleOf, sayDate, steps } from "../src/engine/designs";
import { convertCase, evaluate, toOmml } from "../src/doc/features";
import { fixTyped } from "../src/engine/autocorrect";
import { matchFields, readCsv, writeCsv, writeNumber } from "../src/doc/list";
import { mergeCode, turns } from "../src/doc/merge";
import { units, weave, wrap } from "../src/doc/keep";
import { columnWidths, isNumeric } from "../src/doc/mdstyle";
import { SHAPES, SHAPE_GROUPS, outline, shapeXml, smooth } from "../src/doc/shapes";
import { LANGS, fileUrl, plain, scriptOf, wordsOf } from "../src/spell/langs";
import { decode, lines, turn, type Item } from "../src/doc/pdfpage";
import { FORMATS, GROUPS, THEMES, allLooks, inkHex, tone } from "../src/doc/design";

const B = (...t: string[]) => t.map((text, i) => ({ id: `p${i}`, text }));

describe("instructions in braces", () => {
  const doc = (...l: string[]) => l.map((text, i) => ({ id: `p${i}`, text }));
  it("finds an instruction below a brace that is still open", () => {
    const b = doc("Text {being typed", "{do this} and {that too}");
    expect(allInstructions(b).map((s) => s.text)).toEqual(["do this", "that too"]);
    expect(relocate(b, "that too", "p1")?.start).toBe(14);
  });
  it("takes the outer one of two, and still finds the inner", () => {
    const b = doc("{outer {inner one} end}");
    expect(allInstructions(b).map((s) => s.text)).toEqual(["outer {inner one} end"]);
    expect(relocate(b, "inner one", "p0")?.start).toBe(7);
  });
  it("counts places and sees what is being typed", () => {
    expect(places(doc("{same words} {same words}"), "same words")).toBe(2);
    expect(openBefore("a {done} b {half", 16)).toBe(11);
    expect(openBefore("a {done} b", 10)).toBeNull();
  });
  it("finds the one just closed", () => {
    const b = B("Guidance is {check Orvane's 2027 guidance} so");
    expect(instructionEndingAt(b, 0, 42)).toMatchObject({ start: 12, end: 42, text: "check Orvane's 2027 guidance" });
  });
  it("spans paragraphs and nests", () => {
    expect(instructionEndingAt(B("a {write two", "lines about x} b"), 1, 14)?.text).toBe("write two\nlines about x");
    expect(instructionEndingAt(B("{use {braces} here}"), 0, 19)?.text).toBe("use {braces} here");
  });
  it("ignores empty braces, lone letters and a stray }", () => {
    for (const t of ["{}", "{ }", "{1}", "{x}", "done}"]) expect(instructionEndingAt(B(t), 0, t.length)).toBeNull();
  });
  it("lists them all, and finds one again after the text moved", () => {
    const b = B("{first thing} and {second thing}", "x", "{first thing}");
    expect(allInstructions(b).map((s) => s.text)).toEqual(["first thing", "second thing", "first thing"]);
    expect(relocate(b, "first thing", "p2")?.from).toBe(2);
    expect(relocate(B("{first thing!}"), "first thing", "p0")).toBeNull();
  });
});

describe("answers", () => {
  it("keeps a phrase inline and spots blocks", () => {
    expect(asInline("**$580–600 million**")).toEqual({ html: "<b>$580–600 million</b>", text: "$580–600 million" });
    expect(asInline("One.\n\nTwo.")).toBeNull();
    expect(asInline("- a\n- b")).toBeNull();
    expect(asInline("| a | b |\n|---|---|\n| 1 | 2 |")).toBeNull();
    expect(asInline("a < b & c")?.text).toBe("a < b & c");
  });
  it("splits text, chart, picture, page break; one style per paragraph", () => {
    const p = toPieces('## Head\n\nText\n\n- a\n  - b\n\n| x | y |\n|---|--:|\n| 1 | 2 |\n\n```chart\n{"type":"pie","categories":["a"],"series":[{"name":"s","values":["1,200"]}]}\n```\n\n---pagebreak---\n\n> q');
    expect(p.map((q) => q.kind)).toEqual(["html", "chart", "break", "html"]);
    expect((p[0] as any).styles).toEqual(["Heading2", null, "ListParagraph", "ListParagraph", "@cell", "@cell", "@cell", "@cell"]);
    expect((p[1] as any).chart.series[0].values).toEqual([1200]);
    expect((p[3] as any).styles).toEqual(["Quote"]);
  });
  it("never lets markup through as markup", () => {
    expect(JSON.stringify(toPieces("<img src=x onerror=alert(1)> [x](javascript:alert(1))"))).not.toMatch(/<img|javascript:/);
  });
  it("copes with an odd answer", () => {
    expect(normalise(null)).toEqual({ content: "", edits: [], note: "", sources: [] });
    expect(normalise({ content: "x", sources: [{ url: "file:///c" }] }).sources).toEqual([]);
    expect(parseChart('{"categories":[],"series":[]}')).toBeNull();
  });
  it("trims a very long document around the instruction", () => {
    const blocks = Array.from({ length: 5000 }, (_, i) => ({ n: i + 1, style: "Normal", text: "word ".repeat(40) }));
    const p = buildPrompt({ blocks, at: 2500, instruction: "do", file: "d", today: "t", before: "x" });
    expect(p.length).toBeLessThan(245_000);
    expect(p).toContain("[2501|");
    expect(p).toContain("blocks left out");
  });
});

describe("charts", () => {
  const f = { type: "columnClustered", title: "T & <x>", legend: "bottom", dataLabels: true, gridlines: true, axes: true, axisTitles: null, colorsBy: "series" } as const;
  const d = { kind: "category", categories: [{ label: "a" }, { label: "b" }], series: [{ name: "s", values: [1, null] }, { name: "u", values: [-3, 4] }] } as const;
  it("ticks are round and cover the range", () => {
    expect(ticks(0, 97)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(ticks(-3, 4)[0]).toBeLessThanOrEqual(-3);
  });
  it.each("columnClustered columnStacked columnPercentStacked barClustered barStacked barPercentStacked line lineMarkers area areaStacked areaPercentStacked pie doughnut radar scatter scatterLines".split(" "))("%s draws without NaN", (type) => {
    const s = chartSvg(d as any, { ...f, type }, ["#111111", "#222222"], 480, 280);
    expect(s).not.toMatch(/NaN|Infinity|undefined/);
    expect(s).toContain("T &amp; &lt;x&gt;");
  });
  it("leaves a missing value out rather than drawing zero", () => {
    expect(chartSvg({ ...d, series: [d.series[0]] } as any, f as any, ["#111111"], 400, 300).match(/<rect[^>]+#111111/g)?.length).toBe(2); // one bar, one legend key
  });
});

describe("designed charts", () => {
  const look = { colors: PALETTES.modern.colors, font: "Calibri" };
  it.each(DESIGNS.map((d) => d.id))("%s draws its sample, a single row, gaps and nothing", (id) => {
    const d = DESIGNS.find((q) => q.id === id)!;
    const s = { ...sampleOf(d), title: "T & <x>" };
    const one = { ...s, categories: s.categories.slice(0, 1), series: s.series.map((q) => ({ ...q, values: q.values.slice(0, 1) })) };
    const zero = { ...s, series: s.series.map((q) => ({ ...q, values: q.values.map(() => 0) })) };
    const gaps = { ...s, series: s.series.map((q, j) => ({ ...q, values: q.values.map((v, i) => ((i + j) % 2 ? null : v)) })) };
    const minus = { ...s, series: s.series.map((q) => ({ ...q, values: q.values.map((v) => v && -v) })) };
    const none = { ...s, series: s.series.map((q) => ({ ...q, values: q.values.map(() => null) })) };
    for (const q of [s, one, zero, gaps, minus, none])
      for (const w of [280, 605]) {
        const svg = draw(q, look, w, heightOf(q, w));
        expect(svg).not.toMatch(/NaN|Infinity|undefined/);
        expect(svg).not.toMatch(/(width|height|r)="-/);
        expect(svg).toContain("T &amp; &lt;x&gt;");
      }
  });
  it("a bridge adds up its steps", () => {
    const s = (categories: string[], values: (number | null)[]) => steps(clean({ type: "waterfall", categories, series: [{ name: "x", values }] })!).map((q) => [q.to, q.total]);
    expect(s(["2025", "Up", "Down", "2026"], [100, 30, -12, null])).toEqual([[100, true], [130, false], [118, false], [118, true]]);
    expect(s(["Sales", "Costs", "Gross profit", "Rent", "Net income"], [495, -241, 254, -52, 202]).map((q) => q[1])).toEqual([true, false, true, false, true]);
    expect(s(["Start", "Up", "More"], [100, 30, 5])).toEqual([[100, true], [130, false], [135, false]]);
  });
  it("reads dates and figures as typed", () => {
    expect(sayDate(readDate("Feb 2028", true)!)).toBe("2028-02-29");
    expect(sayDate(readDate("Q3 2027")!)).toBe("2027-07-01");
    expect(sayDate(readDate("5 March 2027")!)).toBe("2027-03-05");
    expect(readDate("31 Feb 2027")).toBeNull();
    expect(readDate("03/04/2027")).toBeNull();
    expect(["$1,200", "(45)", "−3.5%", "12a", "", "$"].map(readNumber)).toEqual([1200, -45, -3.5, null, null, null]);
  });
  it("carries its figures in the picture", () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
    const s = { ...sampleOf(DESIGNS[0]), title: "Umsatz € ₪" };
    expect(getSpec(png)).toBeNull();
    expect(getSpec(putSpec(png, s))).toEqual(s);
    expect(getSpec(putSpec(png, s).slice(0, 60))).toBeNull();
    expect(specTable(s)).toContain("| 2026E | $560M |");
  });
  it("takes designed charts from the AI, and leaves Word's to Word", () => {
    const p = (c: object) => toPieces("```chart\n" + JSON.stringify(c) + "\n```")[0] as any;
    const c = { categories: ["A > B", "B > C"], series: [{ name: "x", values: [5, 4] }] };
    expect(p({ ...c, type: "sankey" }).image.spec.type).toBe("sankey");
    expect(p({ ...c, type: "area" }).chart.type).toBe("area");
    // too few columns for a dumbbell: still a chart
    expect(p({ ...c, type: "dumbbell" }).kind).toBe("chart");
  });
});

describe("Word features", () => {
  it("changes case", () => {
    expect(convertCase(["hELLO wor", "ld. again"], "sentence")).toEqual(["Hello wor", "ld. Again"]);
    expect(convertCase(["don't stop"], "title")).toEqual(["Don't Stop"]);
  });
  it("works out table formulas and nothing else", () => {
    const r = (a: string) => (a === "ABOVE" ? [1, 2, 3] : a === "B2" ? [4] : []);
    expect(evaluate("=SUM(ABOVE)*2", r)).toBe(12);
    expect(evaluate("=(B2+1)/2", r)).toBe(2.5);
    expect(evaluate("=alert(1)", r)).toBeNull();
    expect(evaluate("=1/0", r)).toBeNull();
  });
  it("builds equations", () => {
    expect(toOmml("(a+b)/c")).toMatch(/^<m:f><m:num>.*a.*\+.*b.*<\/m:num><m:den>.*c.*<\/m:den><\/m:f>$/);
    expect(toOmml("x^2")).toContain("<m:sSup>");
    expect(toOmml("sqrt(x)")).toContain("<m:rad>");
    expect(toOmml("((")).toBeTypeOf("string");
  });
  it("corrects typing the way Word does", () => {
    const opt = { fixes: true, quotes: true };
    const run = (text: string, key: string) => fixTyped(text, key, opt);
    expect(run("I saw teh ", " ")).toMatchObject({ start: 6, length: 3, text: "the" });
    expect(run('He said "', '"')).toMatchObject({ start: 8, length: 1, text: "“" });
    expect(run('He said “hi"', '"')).toMatchObject({ text: "”" });
    expect(run("don'", "'")).toMatchObject({ text: "’" });
    expect(run("hello ", " ")).toMatchObject({ start: 0, length: 1, text: "H" });
    expect(run("Ok. next ", " ")).toMatchObject({ start: 4, text: "N" });
    expect(run("e.g. next ", " ")).toBeNull();
    expect(run("THe ", " ")).toMatchObject({ text: "The" });
    expect(run("pages 3--4 ", " ")).toMatchObject({ text: "—" });
    expect(run("(c)", ")")).toMatchObject({ text: "©" });
    expect(run("write {check teh ", " ")).toBeNull();
  });
});

describe("design", () => {
  it("makes the same darker and lighter theme colours as Word", () => {
    // Word rounds a little differently: a step or two of 255 is not visible
    const near = (a: string, b: string) => expect(Math.max(...[0, 2, 4].map((n) => Math.abs(parseInt(a.slice(n, n + 2), 16) - parseInt(b.slice(n, n + 2), 16)))), `${a} ${b}`).toBeLessThanOrEqual(2);
    near(tone("4F81BD", "BF"), "365F91");
    near(tone("4F81BD", "7F"), "243F60");
    near(tone("1F497D", "BF"), "17365D");
    near(tone("4F81BD", null, "3F"), "D3DFEE");
    near(tone("000000", null, "7F"), "808080");
  });
  it("has whole themes and formats, readable on their fills", () => {
    const light = (h: string) => { const [r, g, b] = [0, 2, 4].map((n) => { const v = parseInt(h.slice(n, n + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    for (const t of THEMES) {
      expect(t.colors.filter((c) => /^[0-9A-F]{6}$/.test(c)).length).toBe(8);
      const hex = { dk1: "000000", lt1: "FFFFFF", dk2: t.colors[0], lt2: t.colors[1], accent1: t.colors[2] };
      for (const f of FORMATS)
        for (const l of Object.values(allLooks(f)))
          if (l.fill) {
            const [a, b] = [light(inkHex(l.fill, hex)), light(inkHex(l.color ?? "text1", hex))];
            expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), `${t.name}, ${f.name}`).toBeGreaterThan(4.4);
          }
    }
  });
});

describe("document styles", () => {
  const light = (h: string) => { const [r, g, b] = [0, 2, 4].map((n) => { const v = parseInt(h.slice(n, n + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  it("has many, each with a name of its own under a tab", () => {
    expect(FORMATS.length).toBeGreaterThanOrEqual(70);
    expect(new Set(FORMATS.map((f) => f.name)).size).toBe(FORMATS.length);
    for (const g of GROUPS) expect(FORMATS.filter((f) => f.group === g).length, g).toBeGreaterThanOrEqual(5);
  });
  it("is easy to read in its own colours", () => {
    for (const f of FORMATS.filter((q) => q.theme)) {
      const c = f.theme!.colors;
      expect(c.filter((q) => /^[0-9A-F]{6}$/.test(q)).length, f.name).toBe(8);
      const hex = { dk1: "000000", lt1: "FFFFFF", dk2: c[0], lt2: c[1], ...Object.fromEntries(c.slice(2).map((q, i) => [`accent${i + 1}`, q])) };
      for (const [id, l] of Object.entries(allLooks(f))) {
        const [a, b] = [light(l.fill ? inkHex(l.fill, hex) : "FFFFFF"), light(inkHex(l.color ?? "text1", hex))];
        // large type may be a little lighter, as in the accessibility rules
        expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), `${f.name}, ${id}`).toBeGreaterThan((l.size ?? f.size) >= 14 ? 3 : 3.9);
      }
    }
  });
  it("asks Word for nothing it refuses", () => {
    for (const f of FORMATS) for (const [id, l] of Object.entries(allLooks(f))) for (const e of Object.values(l.edges ?? {})) expect(e[0] >= 2 && e[0] <= 96 && e[2] <= 31, `${f.name}, ${id}`).toBe(true);
  });
});

describe("shapes", () => {
  it("draws every one, under a heading", () => {
    expect(SHAPES.length).toBeGreaterThan(150);
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(SHAPES.length);
    expect(new Set(SHAPES.map((s) => s.label)).size).toBe(SHAPES.length);
    for (const s of SHAPES) {
      expect(SHAPE_GROUPS).toContain(s.group);
      const o = outline(s, 30, 20);
      expect(o.length, s.id).toBeGreaterThan(0);
      for (const p of o) expect(p.d, s.id).toMatch(/^M[-\d.]+ [-\d.]+[-\d. MLCZ]+$/);
    }
  });
  it("writes numbers Word can read", () => {
    for (const s of SHAPES) {
      const x = shapeXml(s);
      expect(x, s.id).not.toMatch(/NaN|undefined/);
      for (const m of x.matchAll(/<a:pt x="([^"]*)" y="([^"]*)"/g)) expect(`${m[1]} ${m[2]}`).toMatch(/^-?\d+ -?\d+$/);
    }
    expect(shapeXml(SHAPES.find((s) => s.id === "bendEnd")!)).toContain("<a:cubicBezTo>");
  });
  it("runs a smooth line through every point", () => {
    const d = smooth([[0, 0], [10, 20], [30, 5]]);
    expect(d.startsWith("M0 0C")).toBe(true);
    expect(d).toContain("10 20C");
    expect(d.endsWith("30 5")).toBe(true);
    expect(smooth([[0, 0], [10, 20], [30, 5]], true).endsWith("0 0Z")).toBe(true);
  });
});

describe("spelling languages", () => {
  const w = (t: string) => wordsOf(t).map((q) => q.word);
  it("finds words in any alphabet, and leaves codes and addresses", () => {
    expect(w("The café isn't at www.x.com, {fix this} NASA A4 e-mail")).toEqual(["The", "café", "isn't", "at", "e-mail"]);
    expect(w('שלום לכולם, צה"ל וג\'ירפה בית־ספר (כן).')).toEqual(["שלום", "לכולם", 'צה"ל', "וג'ירפה", "בית", "ספר", "כן"]);
    expect(w("Привет мир und Straße")).toEqual(["Привет", "мир", "und", "Straße"]);
    expect(w('הוא אמר "שלום" לכולם')).toEqual(["הוא", "אמר", "שלום", "לכולם"]);
  });
  it("looks words up the way the dictionaries write them", () => {
    expect(plain("שָׁלוֹם")).toBe("שלום");
    expect(plain("צה״ל")).toBe('צה"ל');
    expect(plain("don\u2019t")).toBe("don't");
    expect([scriptOf("שלום"), scriptOf("word"), scriptOf("мир"), scriptOf("سلام"), scriptOf("5")]).toEqual(["Hebr", "Latn", "Cyrl", "Arab", null]);
  });
  it("knows exactly what each download must be", () => {
    expect(LANGS.length).toBe(55);
    expect(new Set(LANGS.map((l) => l.name)).size).toBe(LANGS.length);
    for (const l of LANGS.filter((q) => q.get)) {
      expect(l.get!.aff[1] + l.get!.dic[1], l.id).toMatch(/^[0-9a-f]{128}$/);
      expect(fileUrl(l, "dic")).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/npm\/dictionary-[a-z-]+@\d+\.0\.0\/index\.dic$/);
    }
  });
});

describe("mail merge lists", () => {
  it("reads quoted commas, quotes and line breaks", () => {
    const s = readCsv('Name,Address\r\n"Levi, Dana","12 Herzl St\nTel Aviv"\r\n"A ""B"" C",x\r\n');
    expect(s.fields).toEqual(["Name", "Address"]);
    expect(s.rows).toEqual([["Levi, Dana", "12 Herzl St\nTel Aviv"], ['A "B" C', "x"]]);
  });
  it("reads other separators", () => expect(readCsv("a;b\n1;2\n").rows).toEqual([["1", "2"]]));
  it("writes what it reads", () => {
    const rows = [["a, b", 'say "hi"'], ["line\nbreak", "\u05e9\u05dc\u05d5\u05dd"]];
    expect(readCsv(writeCsv(["One", "Two"], rows)).rows).toEqual(rows);
  });
  it("knows the usual columns", () => expect(matchFields(["First Name", "Surname", "E-mail", "Postal Code", "Region"])).toMatchObject({ first: "First Name", last: "Surname", email: "E-mail" }));
  it("writes numbers by their pattern", () => expect(writeNumber(1234.5, "#,##0.00")).toBe("1,234.50"));
  it("names fields as Word does", () => expect([mergeCode("First Name"), mergeCode("E-mail")]).toEqual(["MERGEFIELD First_Name", "MERGEFIELD Email"]));
  it("cuts text where its direction turns", () => {
    expect(turns("Dr. \u05de\u05e9\u05d4 \u05db\u05d4\u05df Ltd").map((q) => q.rtl)).toEqual([false, true, false]);
    expect(turns("\u05d3\u05e8\u05da 3")).toEqual([{ s: "\u05d3\u05e8\u05da 3", rtl: true }]);
  });
});

describe("saving Markdown", () => {
  const src = "# A\n\nfirst line\nsecond line\n\n<!-- kept -->\n\n* one\n* two\n\n***\n";
  const base = "# A\n\nfirst line second line\n\n- one\n- two\n\n---\n";
  it("the pieces add up to the text", () => expect(units(src)!.map((u) => u.raw).join("")).toBe(src));
  it("gives an unedited file back as it was", () => expect(weave(src, base, base)).toBe(src));
  it("changes only the edited piece", () => expect(weave(src, base, base.replace("two", "three"))).toBe(src.replace("two", "three")));
  it("keeps hidden parts when a neighbour goes", () => expect(weave(src, base, base.replace("first line second line\n\n", ""))).toContain("<!-- kept -->"));
  it("wraps at the width, never inside a word", () => expect(wrap("aa bb cc dd", 5)).toBe("aa bb\ncc dd"));
});
describe("Markdown tables", () => {
  it("knows columns of numbers", () => {
    expect(isNumeric(["1,200", "−3%", "$5"])).toBe(true);
    expect(isNumeric(["1,200", "about 3"])).toBe(false);
  });
  it("shares out the width", () => expect(columnWidths([["a", "long words here"], ["b", "x"]], 300, 6, 10).reduce((a, b) => a + b, 0)).toBeCloseTo(300, 0));
});
describe("reading a PDF", () => {
  it("reads letters given as Arial's glyph numbers", () => {
    expect(decode(["\u02ad\u02a5\u02ac\u02b9", "\u001d\u02ad\u02b9", "49.08", "Rachel Smith"])).toEqual(["שלום", "שם:", "49.08", "Rachel Smith"]);
  });
  it("reads old Hebrew codes, leaves French alone, and gives up on shuffled letters", () => {
    expect(decode(Array(10).fill("\u00ed\u00e5\u00ec\u00f9"))![0]).toBe("שלום");
    const french = Array(40).fill("L'été à Genève, déjà");
    expect(decode(french)).toEqual(french);
    expect(decode(Array(10).fill("\u00ed\u00e3\u00e8\u00d1\u00c9\u00e8"))).toBeNull();
  });
  const at = (s: string, x0: number, x1: number, y: number, size = 10): Item => ({ s, x0, x1, y, size, font: "Arial", b: false, i: false, color: "#000000" });
  it("turns numbers seen from the left into the order they were typed", () => {
    expect(turn("72 ,71")).toBe("71, 72");
    expect(turn(".1")).toBe("1.");
    expect(turn("03-6019601")).toBe("03-6019601");
    expect(turn("שלום")).toBe("שלום");
  });
  it("puts words into lines, and a raised figure in its line", () => {
    const l = lines([at("world", 40, 60, 100), at("Hello", 10, 38, 100), at("2", 60.5, 64, 96, 6), at("Below", 10, 30, 114)]);
    expect(l.map((q) => q.segs.flatMap((s) => s.items.map((i) => i.s)).join(" "))).toEqual(["Hello world 2", "Below"]);
    expect(l[0].segs[0].items[2].v).toBe("superscript");
  });
  it("reads a Hebrew line from the right", () => {
    const l = lines([at("עולם", 10, 30, 100), at("שלום", 34, 60, 100)]);
    expect(l[0].segs[0].items.map((i) => i.s)).toEqual(["שלום", "עולם"]);
  });
});
