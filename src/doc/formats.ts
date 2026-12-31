// Document formats: how the title, headings, quotations and text look. The basic ones take the document's
// colours and fonts; the others are complete styles that bring their own.
import type { Theme } from "./design";

/** A theme colour by name, with Word's shade ("accent1-BF") or tint ("accent1+33") after it. */
export type Ink = string;
export interface Look {
  font?: "major" | "minor";
  size?: number;
  color?: Ink;
  b?: boolean;
  i?: boolean;
  caps?: "all" | "small";
  /** letter spacing in points */
  track?: number;
  before?: number;
  after?: number;
  line?: number;
  center?: boolean;
  /** twips at each side */
  inset?: number;
  fill?: Ink;
  /** width in eighths of a point, colour, gap in points, line */
  edges?: Partial<Record<"top" | "left" | "bottom" | "right", [number, Ink, number, string?]>>;
}
export interface Spacing { after: number; line: number }
export const GROUPS = ["Reports", "Formal", "Business", "Modern", "Classic", "Academic", "Creative", "Simple"] as const;
export type Group = (typeof GROUPS)[number];
export interface Format {
  name: string;
  /** The tab it is under. */
  group: Group;
  /** Its own colours and fonts. Without one it takes the document's. */
  theme?: Theme;
  /** Headings numbered 1, 1.1, 1.1.1. */
  number?: boolean;
  size: number;
  text: Spacing;
  looks: { Title: Look; Subtitle: Look; Heading1: Look; Heading2: Look; Heading3: Look; Quote?: Look; IntenseQuote?: Look };
}
const T1 = "text1";
const A = "accent1";
const AD = "accent1-BF";
const AX = "accent1-7F";
const D = "text2";
const GREY = "text1+A6";
const WHITE = "background1";
const LIGHT = "accent1+33";
const BASE: Format[] = [
  { name: "Word 2007", group: "Simple", theme: { name: "Office", major: "Cambria", minor: "Calibri", colors: "1F497D EEECE1 4F81BD C0504D 9BBB59 8064A2 4BACC6 F79646".split(" ") }, size: 11, text: { after: 10, line: 1.15 }, looks: {
    Title: { font: "major", size: 26, color: "text2-BF", track: 0.25, after: 15, line: 1, edges: { bottom: [8, A, 4] } },
    Subtitle: { font: "major", size: 12, i: true, color: A, track: 0.75 },
    Heading1: { font: "major", size: 14, b: true, color: AD, before: 24, after: 0 },
    Heading2: { font: "major", size: 13, b: true, color: A, before: 10, after: 0 },
    Heading3: { font: "major", b: true, color: A, before: 10, after: 0 } } },
  { name: "Report", group: "Reports", size: 10, text: { after: 7, line: 1.24 }, looks: {
    Title: { font: "major", size: 28, b: true, color: D, track: -0.5, after: 2, line: 1 },
    Subtitle: { size: 13, color: A, after: 14 },
    Heading1: { font: "major", size: 19, b: true, color: D, track: -0.2, before: 22, after: 6 },
    Heading2: { font: "major", size: 15, b: true, color: A, before: 20, after: 5 },
    Heading3: { font: "major", size: 11, b: true, color: D, before: 14, after: 4 } } },
  { name: "Word 2013", group: "Simple", theme: { name: "Office 2013", major: "Calibri Light", minor: "Calibri", colors: "44546A E7E6E6 4472C4 ED7D31 A5A5A5 FFC000 5B9BD5 70AD47".split(" ") }, size: 11, text: { after: 8, line: 1.08 }, looks: {
    Title: { font: "major", size: 28, track: -0.5, after: 0, line: 1 },
    Subtitle: { size: 11, color: GREY, track: 0.75 },
    Heading1: { font: "major", size: 16, color: AD, before: 12, after: 0 },
    Heading2: { font: "major", size: 13, color: AD, before: 2, after: 0 },
    Heading3: { font: "major", size: 12, color: AX, before: 2, after: 0 } } },
  { name: "Simple", group: "Simple", size: 11, text: { after: 8, line: 1.15 }, looks: {
    Title: { font: "major", size: 28, color: D, after: 4, line: 1 },
    Subtitle: { size: 14, color: GREY, after: 14 },
    Heading1: { font: "major", size: 18, color: D, before: 18, after: 4 },
    Heading2: { font: "major", size: 14, color: D, before: 12, after: 3 },
    Heading3: { font: "major", size: 12, b: true, color: D, before: 10, after: 2 } } },
  { name: "Elegant", group: "Classic", size: 11, text: { after: 8, line: 1.2 }, looks: {
    Title: { font: "major", size: 26, color: D, caps: "all", track: 3, center: true, before: 12, after: 8, line: 1, edges: { top: [4, A, 10], bottom: [4, A, 10] } },
    Subtitle: { size: 11, color: GREY, caps: "all", track: 2, center: true, before: 6, after: 24 },
    Heading1: { font: "major", size: 14, color: D, caps: "all", track: 1.5, before: 20, after: 6 },
    Heading2: { font: "major", size: 13, i: true, color: AD, before: 14, after: 4 },
    Heading3: { font: "major", size: 11, color: GREY, caps: "all", track: 1, before: 12, after: 3 } } },
  { name: "Formal", group: "Formal", size: 11, text: { after: 8, line: 1.1 }, looks: {
    Title: { font: "major", size: 24, b: true, caps: "small", track: 0.5, center: true, after: 12, line: 1, edges: { bottom: [6, T1, 6, "double"] } },
    Subtitle: { font: "major", size: 13, i: true, center: true, after: 18 },
    Heading1: { font: "major", size: 15, b: true, caps: "small", before: 18, after: 6, edges: { bottom: [4, T1, 2] } },
    Heading2: { font: "major", size: 13, b: true, caps: "small", before: 12, after: 4 },
    Heading3: { font: "major", size: 11, b: true, i: true, before: 10, after: 3 } } },
  { name: "Modern", group: "Modern", size: 10.5, text: { after: 8, line: 1.2 }, looks: {
    Title: { font: "major", size: 30, b: true, color: D, caps: "all", track: 0.5, after: 2, line: 1 },
    Subtitle: { size: 12, color: AD, caps: "all", track: 1, after: 20 },
    Heading1: { font: "major", size: 13, b: true, color: WHITE, caps: "all", track: 0.75, before: 18, after: 8, fill: D, edges: { top: [24, D, 0], bottom: [24, D, 0], left: [24, D, 0], right: [24, D, 0] } },
    Heading2: { font: "major", size: 12, b: true, color: AX, before: 14, after: 6, fill: LIGHT, edges: { top: [16, LIGHT, 0], bottom: [16, LIGHT, 0], left: [24, LIGHT, 0], right: [24, LIGHT, 0] } },
    Heading3: { font: "major", size: 11, b: true, color: AX, before: 12, after: 4, edges: { top: [8, A, 3] } } } },
  { name: "Lines", group: "Reports", size: 11, text: { after: 8, line: 1.15 }, looks: {
    Title: { font: "major", size: 28, color: D, before: 6, after: 6, line: 1, edges: { top: [36, A, 10], bottom: [4, A, 8] } },
    Subtitle: { size: 13, color: GREY, after: 18 },
    Heading1: { font: "major", size: 16, color: D, before: 20, after: 8, edges: { bottom: [12, A, 3] } },
    Heading2: { font: "major", size: 13, color: D, before: 14, after: 5, edges: { bottom: [4, A, 2] } },
    Heading3: { font: "major", size: 11, b: true, color: D, before: 10, after: 3 } } },
  { name: "Side Bar", group: "Reports", size: 11, text: { after: 8, line: 1.15 }, looks: {
    Title: { font: "major", size: 30, b: true, color: D, after: 0, line: 1, inset: 200, edges: { left: [48, A, 8] } },
    Subtitle: { size: 13, color: GREY, after: 22, inset: 200, edges: { left: [48, A, 8] } },
    Heading1: { font: "major", size: 16, b: true, color: D, before: 20, after: 6, inset: 160, edges: { left: [36, A, 6] } },
    Heading2: { font: "major", size: 13, b: true, color: AD, before: 14, after: 4 },
    Heading3: { font: "major", size: 11, b: true, color: GREY, before: 10, after: 3 } } },
  { name: "Centred", group: "Classic", size: 11, text: { after: 10, line: 1.2 }, looks: {
    Title: { font: "major", size: 28, color: AD, center: true, before: 12, after: 6, line: 1 },
    Subtitle: { size: 12, i: true, color: GREY, center: true, after: 24 },
    Heading1: { font: "major", size: 16, color: AD, center: true, before: 22, after: 8 },
    Heading2: { font: "major", size: 13, color: D, center: true, before: 14, after: 6 },
    Heading3: { font: "major", size: 11, i: true, color: GREY, center: true, before: 12, after: 4 } } },
  { name: "Shaded", group: "Business", size: 11, text: { after: 8, line: 1.15 }, looks: {
    Title: { font: "major", size: 28, b: true, color: WHITE, before: 0, after: 0, line: 1.1, fill: D, edges: { top: [48, D, 6], bottom: [48, D, 0], left: [48, D, 4], right: [48, D, 4] } },
    Subtitle: { size: 13, color: WHITE, after: 22, fill: D, edges: { top: [48, D, 0], bottom: [48, D, 6], left: [48, D, 4], right: [48, D, 4] } },
    Heading1: { font: "major", size: 15, b: true, color: "text2-BF", before: 20, after: 8, fill: LIGHT, edges: { bottom: [18, A, 3], top: [18, LIGHT, 2] } },
    Heading2: { font: "major", size: 13, b: true, color: AD, before: 14, after: 4 },
    Heading3: { font: "major", size: 11, b: true, color: D, before: 10, after: 3 } } },
  { name: "Minimalist", group: "Simple", size: 10.5, text: { after: 7, line: 1.25 }, looks: {
    Title: { size: 22, after: 2, line: 1 },
    Subtitle: { size: 10.5, color: GREY, after: 22 },
    Heading1: { size: 13, b: true, before: 20, after: 4 },
    Heading2: { size: 10.5, b: true, before: 14, after: 2 },
    Heading3: { size: 10.5, color: GREY, before: 10, after: 2 } } },
  { name: "Black & White", group: "Modern", size: 11, text: { after: 8, line: 1.1 }, looks: {
    Title: { font: "major", size: 34, b: true, after: 0, line: 0.95 },
    Subtitle: { size: 14, after: 18, edges: { bottom: [24, T1, 8] } },
    Heading1: { font: "major", size: 18, b: true, before: 18, after: 4 },
    Heading2: { font: "major", size: 13, b: true, before: 12, after: 3 },
    Heading3: { font: "major", size: 11, b: true, i: true, before: 10, after: 2 } } },
  { name: "Compact", group: "Simple", size: 10, text: { after: 4, line: 1 }, looks: {
    Title: { font: "major", size: 20, b: true, color: D, after: 2, line: 1 },
    Subtitle: { size: 11, color: GREY, after: 8 },
    Heading1: { font: "major", size: 12, b: true, color: D, before: 10, after: 2, edges: { bottom: [4, A, 1] } },
    Heading2: { font: "major", size: 11, b: true, color: AD, before: 7, after: 1 },
    Heading3: { font: "major", size: 10, b: true, i: true, before: 5, after: 1 } } },
  { name: "Manuscript", group: "Academic", size: 12, text: { after: 0, line: 2 }, looks: {
    Title: { size: 12, b: true, center: true, before: 120, after: 0 },
    Subtitle: { size: 12, center: true, after: 24 },
    Heading1: { size: 12, b: true, center: true, before: 0, after: 0 },
    Heading2: { size: 12, b: true, before: 0, after: 0 },
    Heading3: { size: 12, b: true, i: true, before: 0, after: 0 } } },
];
/** The headings and quotes a format leaves out follow from the ones it names. */

// ---- complete styles: a format with colours and fonts chosen for it ----
const PALE = "background2";
type Box = NonNullable<Look["edges"]>;
/** A heading in a solid band. */
const band = (ink: Ink, w = 24): Pick<Look, "fill" | "edges"> => ({ fill: ink, edges: { top: [w, ink, 0], bottom: [w, ink, 0], left: [w, ink, 0], right: [w, ink, 0] } });
const under = (w: number, ink: Ink, gap = 3, kind?: string): Box => ({ bottom: [w, ink, gap, kind] });
const over = (w: number, ink: Ink, gap = 4): Box => ({ top: [w, ink, gap] });
const both = (w: number, ink: Ink, gap = 6): Box => ({ top: [w, ink, gap], bottom: [w, ink, gap] });
const bar = (w: number, ink: Ink, gap = 6): Pick<Look, "inset" | "edges"> => ({ inset: 160, edges: { left: [w, ink, gap] } });
/** heading font at a size */
const M = (size: number, color?: Ink, o: Look = {}): Look => ({ font: "major", size, color, ...o });
/** text font at a size */
const m = (size: number, color?: Ink, o: Look = {}): Look => ({ font: "minor", size, color, ...o });
/** fonts: headings / text. colours: dark, light, then six accents. body: size, space after, line spacing. */
const F = (group: Group, name: string, fonts: string, colors: string, body: [number, number, number], Title: Look, Subtitle: Look, Heading1: Look, Heading2: Look, Heading3: Look, o: Partial<Format> & { quote?: Look } = {}): Format => {
  const [major, minor] = fonts.split("/");
  const { quote, ...rest } = o;
  return { name, group, theme: { name, major, minor: minor ?? major, colors: colors.split(" ") }, size: body[0], text: { after: body[1], line: body[2] }, looks: { Title: { line: 1, ...Title }, Subtitle, Heading1, Heading2, Heading3, ...(quote ? { Quote: quote } : {}) }, ...rest };
};
const B = { b: true };
const I = { i: true };
const CAPS = { caps: "all" } as const;
const SMALL = { caps: "small" } as const;
const MID = { center: true };
const sp = (before: number, after: number) => ({ before, after });
const LEAD: Look = { size: 13, i: true, color: AD, before: 8, after: 12, ...bar(24, A, 8) };
const MORE: Format[] = [
  F("Reports", "Annual Report", "Georgia/Calibri", "14304F F4EFE4 8A6512 14304F 4E7C8C A44A3F 6B7F4F 8C8C8C", [11, 8, 1.2],
    M(36, D, sp(0, 4)), m(14, A, { after: 26, track: 0.5 }), M(21, D, { ...sp(24, 8), edges: under(12, A, 4) }), M(14, A, sp(16, 4)), m(11, D, { ...B, ...sp(12, 3) }), { quote: LEAD }),
  F("Reports", "Research Note", "Segoe UI Semibold/Segoe UI", "12343B EEF5F5 0B6E75 E07A2F 5B8C5A 8E5572 3D6FA5 7D8A8C", [10, 7, 1.25],
    M(26, D, { after: 2, edges: over(48, A, 10) }), m(12, GREY, { after: 20 }), M(16, A, { ...sp(22, 6), edges: over(8, A, 6) }), M(12.5, D, sp(14, 4)), m(10, A, { ...B, ...CAPS, track: 0.75, ...sp(12, 3) })),
  F("Reports", "Briefing", "Franklin Gothic Medium/Calibri", "1F2A44 EDF0F6 2F5DA8 D1495B 3E8E7E E3A72F 6C5B9C 8A93A3", [11, 7, 1.12],
    M(30, D, { ...CAPS, after: 0 }), m(13, AD, { after: 18, edges: under(24, D, 6) }), M(13, WHITE, { ...CAPS, track: 0.6, ...sp(18, 8), ...band(D, 28) }), M(13, AD, { ...sp(12, 4), edges: under(4, A, 2) }), m(11, D, { ...B, ...sp(10, 2) })),
  F("Reports", "Executive Summary", "Corbel", "263238 F2F5F6 00697A C8553D 588B8B 8D6A9F E9A23B 90A4AE", [11, 8, 1.2],
    M(32, A, { after: 2 }), m(14, D, { after: 24 }), M(18, D, { ...sp(22, 6), edges: { ...over(4, A, 8) } }), M(14, A, sp(14, 4)), M(11.5, D, { ...B, ...sp(12, 3) }), { quote: { size: 13, color: T1, before: 8, after: 12, ...band(PALE, 48) } }),
  F("Reports", "Dashboard", "Segoe UI", "1B2A41 F1F4F9 1D63B8 12946B E08E0B C23B4E 6F58B8 7C8799", [9.5, 6, 1.2],
    M(24, D, { ...B, after: 0 }), m(11, GREY, { after: 14 }), M(13, AX, { ...B, ...sp(16, 6), ...band(LIGHT) }), M(11, D, { ...B, ...sp(12, 3), edges: { left: [36, A, 5] }, inset: 100 }), M(9.5, A, { ...B, ...sp(10, 2) })),
  F("Reports", "Investor Update", "Cambria/Calibri", "173B2F EEF4F0 1C6B4A C39A2E 3F7CAC 9C4A3C 6C7A89 A3A847", [11, 8, 1.18],
    M(32, D, { after: 4, edges: over(36, A, 12) }), m(13, AD, { after: 22, ...I }), M(18, AD, { ...B, ...sp(22, 6), edges: under(6, A, 3) }), M(14, D, { ...B, ...sp(14, 4) }), m(11, A, { ...B, ...sp(10, 3) }), { quote: LEAD }),
  F("Reports", "White Paper", "Constantia/Corbel", "2C2A4A F1F0F7 4F5DA0 C95D63 4B8F8C D9A441 7A6C9D 8D8DA0", [11, 9, 1.28],
    M(34, D, { after: 6 }), m(14, A, { after: 30 }), M(20, D, sp(26, 8)), M(15, A, sp(18, 5)), M(12, D, { ...I, ...sp(12, 3) }), { quote: LEAD }),
  F("Reports", "Field Report", "Trebuchet MS", "3B2F2F F6F1EA A3471A 4C6B4F 34699A B98B2D 7D5A73 8C8279", [10.5, 7, 1.2],
    M(28, A, { ...B, after: 0 }), m(12, D, { after: 18, edges: under(8, A, 6, "dashed") }), M(16, A, { ...B, ...sp(20, 5) }), M(13, D, { ...B, ...sp(14, 3) }), M(10.5, AD, { ...B, ...I, ...sp(10, 2) })),
  F("Reports", "Blue Book", "Gill Sans MT/Calibri", "0A2540 EAF1F9 0F5EA8 3FA7D6 F2A541 59A96A D1495B 6E7F91", [11, 8, 1.15],
    M(34, WHITE, { ...sp(0, 0), line: 1.1, fill: D, edges: { top: [96, D, 8], bottom: [48, D, 0], left: [48, D, 4], right: [48, D, 4] } }), m(14, WHITE, { after: 24, fill: D, edges: { top: [48, D, 0], bottom: [96, A, 6], left: [48, D, 4], right: [48, D, 4] } }), M(19, A, sp(22, 6)), M(14, D, { ...sp(14, 4), edges: under(4, A, 2) }), M(12, A, { ...B, ...sp(10, 3) })),

  F("Formal", "Legal", "Times New Roman", "1A1A1A F2F2F2 333333 6B2C2C 2F4A6B 5C5C3D 4F4F4F 8C8C8C", [12, 8, 1.15],
    M(18, T1, { ...B, ...CAPS, ...MID, ...sp(12, 6) }), m(12, T1, { ...MID, after: 24 }), M(12, T1, { ...B, ...CAPS, ...sp(18, 6) }), M(12, T1, { ...B, ...sp(12, 6) }), M(12, T1, { ...I, ...sp(8, 6) }), { number: true }),
  F("Formal", "Contract", "Cambria/Cambria", "1C2B3A F1F3F5 2B4A6F 7A5C2E 4E6E58 7B3F3F 5F6B7A 9AA3AD", [11, 7, 1.12],
    M(22, D, { ...SMALL, ...B, ...MID, track: 0.5, ...sp(6, 6), edges: both(6, D, 8) }), m(11.5, GREY, { ...I, ...MID, ...sp(8, 22) }), M(13, D, { ...B, ...SMALL, ...sp(18, 5), edges: under(4, D, 2) }), M(11, D, { ...B, ...sp(10, 4) }), M(11, T1, { ...I, ...sp(8, 3) }), { number: true }),
  F("Formal", "Board Paper", "Book Antiqua/Calibri", "26313D F3F1EC 6B4E16 26313D 4F6D7A 8B3A3A 6A7B52 8E8E8E", [11, 8, 1.15],
    M(26, D, { ...SMALL, ...B, after: 4 }), m(12, A, { after: 20, edges: under(12, D, 8, "double") }), M(15, D, { ...B, ...SMALL, ...sp(20, 5), edges: under(4, A, 2) }), M(12.5, A, { ...B, ...sp(14, 3) }), m(11, D, { ...B, ...sp(10, 2) })),
  F("Formal", "Government", "Arial", "0B0C0C F3F2F1 1D5FA0 00703C B58840 912B88 D4351C 6F777B", [11, 9, 1.25],
    M(28, T1, { ...B, after: 6 }), m(14, GREY, { after: 24 }), M(18, T1, { ...B, ...sp(24, 7) }), M(14, T1, { ...B, ...sp(16, 5) }), M(11, T1, { ...B, ...sp(12, 3) }), { quote: { size: 11, color: T1, before: 8, after: 12, ...bar(72, GREY, 10) } }),
  F("Formal", "Certificate", "Palatino Linotype", "3A2A12 FBF6EA 8A6414 7B2D26 3E5C4A 4A5A78 6F5A7E A39A86", [12, 10, 1.3],
    M(34, A, { ...SMALL, ...MID, track: 1, ...sp(24, 10), edges: { top: [24, A, 14, "double"], bottom: [24, A, 14, "double"] } }), m(14, D, { ...I, ...MID, ...sp(14, 28) }), M(18, D, { ...SMALL, ...MID, ...sp(22, 8) }), M(14, A, { ...I, ...MID, ...sp(16, 6) }), m(12, D, { ...B, ...MID, ...sp(12, 4) })),
  F("Formal", "Minutes", "Calibri", "2B3440 F1F3F6 35598A 9A5B2C 4B7B5A 7B4B7A 5A7F94 8B95A1", [11, 5, 1.08],
    M(22, D, { ...B, after: 2 }), m(11.5, GREY, { after: 14, edges: under(8, D, 6) }), M(12.5, D, { ...B, ...CAPS, track: 0.5, ...sp(16, 4) }), M(11.5, A, { ...B, ...sp(10, 2) }), M(11, D, { ...I, ...sp(8, 2) }), { number: true }),
  F("Formal", "Policy", "Segoe UI Semibold/Segoe UI", "20304A EFF3F9 2A5CAA B4532A 2E7D6B 85609B C29A2B 7F8A9A", [10, 7, 1.22],
    M(26, D, { after: 4 }), m(12, A, { after: 22, edges: under(18, A, 8) }), M(15, D, sp(20, 6)), M(12, A, sp(13, 4)), M(10.5, D, sp(10, 3)), { number: true }),
  F("Formal", "Diplomatic", "Garamond", "1E2A38 F5F2EA 5B1F2B 1E3A5F 7A6A3A 3F5B4B 6B6B7B 9B948A", [12.5, 9, 1.2],
    M(28, D, { ...MID, ...SMALL, track: 1.5, ...sp(18, 8) }), m(13.5, A, { ...I, ...MID, after: 26 }), M(17, A, { ...SMALL, ...B, ...sp(22, 6) }), M(14.5, D, { ...I, ...sp(14, 4) }), M(12.5, D, { ...B, ...sp(10, 3) })),

  F("Business", "Proposal", "Calibri Light/Calibri", "0E3B43 ECF6F6 0C7489 F26B38 A2A83D 7C5CA4 328CC1 7F9195", [11, 8, 1.18],
    M(38, A, { after: 0 }), m(15, D, { after: 28, edges: under(36, "accent2", 10) }), M(22, A, sp(24, 6)), M(15, D, { ...sp(16, 4) }), m(11.5, A, { ...B, ...sp(12, 3) }), { quote: LEAD }),
  F("Business", "Corporate", "Arial/Arial", "002B5C EEF2F7 005EB8 F28C28 5A9E4B 9B2743 00A3AD 7C878E", [10.5, 8, 1.18],
    M(30, D, { ...B, after: 4 }), m(13, A, { after: 22 }), M(17, WHITE, { ...B, ...sp(20, 8), ...band(D, 36) }), M(13, A, { ...B, ...sp(14, 4) }), M(10.5, D, { ...B, ...sp(10, 3) })),
  F("Business", "Consulting", "Georgia/Arial", "1D2B2A F0F3F2 00694B 2C5E8A B28A2E 8B3B4A 5F7F8A 8A9492", [10, 7, 1.22],
    M(28, D, { after: 6 }), m(12, GREY, { after: 24 }), M(18, A, sp(22, 6)), m(11.5, D, { ...B, ...sp(14, 4), edges: over(4, GREY, 4) }), m(10, A, { ...B, ...sp(10, 2) })),
  F("Business", "Pitch", "Franklin Gothic Medium/Segoe UI", "1A1330 F4F1FB 5A2EA6 F0592B 13A89E E8B021 D6336C 8781A0", [11, 8, 1.2],
    M(40, A, { after: 2, line: 0.95 }), m(15, D, { after: 24 }), M(22, D, { ...sp(24, 6), edges: { left: [96, "accent2", 8] }, inset: 200 }), M(15, A, sp(14, 4)), m(11, "accent2-7F", { ...B, ...CAPS, track: 0.8, ...sp(12, 3) })),
  F("Business", "Press Release", "Arial/Georgia", "1F1F1F F4F4F4 B3261E 1F1F1F 3B6E8F 7A7A3A 80527A 8A8A8A", [11, 9, 1.3],
    M(26, T1, { ...B, ...sp(6, 6) }), m(13, GREY, { ...I, after: 18 }), M(14, A, { ...B, ...sp(18, 4) }), M(12, T1, { ...B, ...sp(12, 3) }), M(10, GREY, { ...B, ...CAPS, track: 0.8, ...sp(12, 3) })),
  F("Business", "Memo", "Segoe UI", "252A31 F2F3F5 3A5A80 A65A2E 4F7F62 7A5C8E 97833A 8A9099", [10.5, 7, 1.18],
    M(28, D, { ...CAPS, track: 6, after: 4 }), m(11, GREY, { after: 16, edges: under(12, D, 8) }), M(13, D, { ...B, ...sp(16, 4) }), M(11, A, { ...B, ...sp(12, 3) }), M(10.5, GREY, { ...B, ...sp(10, 2) })),
  F("Business", "Finance", "Cambria/Segoe UI", "0F2438 EFF3F6 1F5A85 B08A2C 3E7F68 9E3F3F 5D6E9A 87919B", [10, 6, 1.18],
    M(28, D, { ...B, after: 2 }), m(12, "accent2-7F", { after: 18, edges: under(18, "accent2", 7) }), M(16, D, { ...B, ...sp(18, 6), edges: both(4, D, 4) }), M(12.5, A, { ...B, ...sp(12, 3) }), m(10, D, { ...B, ...sp(10, 2) })),
  F("Business", "CV", "Gill Sans MT/Calibri", "2A3240 F2F3F5 2F6F73 B0603B 5C6B9A 8B7D3A 7C4F6B 8C929B", [10.5, 4, 1.08],
    M(32, D, { ...CAPS, track: 2, after: 0 }), m(12, A, { track: 0.5, after: 12 }), M(12.5, A, { ...B, ...CAPS, track: 1.5, ...sp(16, 5), edges: under(6, A, 2) }), m(11.5, D, { ...B, ...sp(8, 1) }), m(10.5, GREY, { ...I, ...sp(2, 2) })),
  F("Business", "Letterhead", "Century Gothic/Calibri", "23313F F0F3F6 37698F A8743A 5E8C6A 8A5A83 B5A03C 8B97A3", [11, 10, 1.15],
    M(20, A, { track: 3, ...CAPS, after: 4 }), m(10, GREY, { track: 0.5, after: 30, edges: under(4, A, 8) }), M(13, D, sp(18, 5)), M(11.5, A, sp(12, 4)), m(11, D, { ...B, ...sp(10, 3) })),

  F("Modern", "Swiss", "Arial", "111111 F5F5F5 C8102E 111111 5E6A71 2E6DA4 8A8D3B 9A9A9A", [10, 7, 1.3],
    M(40, T1, { ...B, track: -1, after: 4, line: 0.95 }), m(13, A, { ...B, after: 30 }), M(20, A, { ...B, track: -0.3, ...sp(24, 6) }), M(12, T1, { ...B, ...sp(16, 3) }), M(10, GREY, { ...B, ...sp(12, 2) })),
  F("Modern", "Nordic", "Segoe UI Light/Segoe UI", "2E3D49 EFF3F5 47708A C27C5B 6F9A8D 9A7FA0 C9A959 98A4AD", [10.5, 9, 1.35],
    M(36, D, { after: 4 }), m(13, A, { after: 32 }), M(22, D, sp(26, 6)), M(15, A, sp(18, 4)), m(10.5, D, { ...B, ...sp(12, 3) })),
  F("Modern", "Startup", "Century Gothic/Segoe UI", "241B4B F3F1FC 6246C9 FF7A59 00A88F F4B400 D94A8C 8E89A8", [10.5, 8, 1.28],
    M(34, A, { ...B, after: 2 }), m(13, D, { after: 24 }), M(18, D, { ...B, ...sp(22, 6), edges: under(36, LIGHT, 3) }), M(13, A, { ...B, ...sp(14, 4) }), m(10.5, D, { ...B, ...sp(10, 3) })),
  F("Modern", "Tech", "Bahnschrift/Segoe UI", "0D1B2A ECF1F6 006E90 F18F01 41BBD9 ADCAD6 99C24D 7A8B99", [10, 7, 1.25],
    M(32, D, { after: 2 }), m(12, A, { ...CAPS, track: 1.5, after: 20 }), M(17, WHITE, { ...sp(20, 8), ...band(D, 32) }), M(13, A, { ...sp(14, 4), edges: { left: [36, A, 6] }, inset: 120 }), M(11, D, sp(10, 3))),
  F("Modern", "Slate", "Corbel", "36454F EEF1F3 52687A A3785B 6B8F71 8C6A8F B59F3B 93A0AA", [11, 8, 1.22],
    M(30, WHITE, { ...sp(0, 18), line: 1.1, fill: D, edges: { top: [72, D, 8], bottom: [72, D, 8], left: [48, D, 4], right: [48, D, 4] } }), m(13, A, { after: 20 }), M(17, D, { ...B, ...sp(20, 5), edges: under(8, D, 3) }), M(13.5, A, { ...B, ...sp(14, 4) }), M(11, D, { ...B, ...sp(10, 3) })),
  F("Modern", "Bold", "Franklin Gothic Medium/Calibri", "121212 F3F3F3 0057D9 FF3D2E 00A676 FFB400 7A28CB 8A8A8A", [11, 8, 1.18],
    M(48, T1, { track: -0.5, line: 0.9, after: 4 }), m(15, A, { ...B, after: 24 }), M(26, T1, { ...sp(26, 4), edges: over(48, A, 6) }), M(15, A, sp(14, 3)), m(11, T1, { ...B, ...CAPS, track: 0.5, ...sp(12, 2) })),
  F("Modern", "Mono", "Consolas/Segoe UI", "1E2B26 F0F4F2 26734D B5533C 3A6EA5 8F7A2B 7A5BA6 8B9690", [10, 7, 1.28],
    M(26, D, { ...B, after: 2 }), M(11, A, { after: 22 }), M(15, D, { ...B, ...sp(22, 6), edges: under(6, D, 4, "dashed") }), M(12, A, { ...B, ...sp(14, 4) }), M(10, GREY, { ...B, ...sp(10, 3) })),
  F("Modern", "Thin Line", "Calibri Light/Calibri Light", "303A45 F2F4F6 4A6FA5 BF7A4F 5F9080 8D6C9A B9A14A 9BA5AF", [11.5, 9, 1.28],
    M(32, D, { track: 1, after: 8, edges: both(2, A, 12) }), m(13, GREY, { ...sp(12, 26) }), M(19, A, { ...sp(24, 6), edges: under(2, A, 4) }), M(15, D, sp(16, 4)), M(12, A, sp(12, 3))),

  F("Classic", "Book", "Garamond", "2A2420 F7F3EA 6E3B22 3C5A4C 3F5A7D 8C6E2F 6B4A66 9A9085", [12.5, 6, 1.22],
    M(34, D, { ...MID, ...sp(36, 8) }), m(15, GREY, { ...I, ...MID, after: 36 }), M(22, D, { ...MID, ...sp(30, 12) }), M(15, A, { ...SMALL, track: 0.5, ...sp(16, 4) }), M(13, D, { ...I, ...sp(12, 3) })),
  F("Classic", "Literary", "Palatino Linotype", "2B2B33 F5F3EE 59406B 7C3F3F 41665C 8A7332 3E5C82 97948C", [11, 7, 1.3],
    M(30, D, { ...I, after: 6 }), m(13, A, { after: 28 }), M(19, A, { ...I, ...sp(24, 6) }), M(14, D, sp(16, 4)), M(11, A, { ...SMALL, ...B, ...sp(12, 3) }), { quote: { i: true, size: 12, color: "text1+BF", before: 8, after: 12, inset: 720 } }),
  F("Classic", "Newspaper", "Times New Roman/Georgia", "111111 F4F1E8 7A1F1F 2C4A66 5E6B3A 8A6A2C 5B4468 8E8A80", [10.5, 7, 1.18],
    M(44, T1, { ...B, ...MID, track: -0.5, ...sp(0, 0), line: 0.95, edges: both(12, T1, 8) }), m(11, GREY, { ...I, ...MID, ...sp(10, 20), edges: under(4, T1, 6) }), M(22, T1, { ...B, ...sp(18, 4), line: 1 }), M(14, T1, { ...B, ...I, ...sp(12, 3) }), m(9.5, A, { ...B, ...CAPS, track: 1, ...sp(10, 2) })),
  F("Classic", "Heritage", "Baskerville Old Face/Book Antiqua", "2D3B2D F4F2E6 3E5F3A 7E4F24 7B2F2F 3E5876 8B7A35 96947F", [11, 8, 1.22],
    M(36, D, { ...MID, ...sp(12, 6) }), m(12.5, A, { ...I, ...MID, after: 24, edges: under(6, A, 10, "double") }), M(21, A, sp(22, 6)), M(16, D, { ...sp(14, 4), edges: under(4, A, 2) }), m(11, A, { ...B, ...I, ...sp(12, 3) })),
  F("Classic", "Bodoni", "Bodoni MT/Garamond", "161616 F4F2EE 8B1E3F 161616 3C4F76 7A6F3D 55706D 95918B", [12.5, 8, 1.18],
    M(42, T1, { ...MID, ...sp(12, 4), line: 0.95 }), m(13, A, { ...CAPS, ...MID, track: 2.5, after: 28 }), M(24, T1, { ...sp(24, 6), edges: over(18, T1, 6) }), M(17, A, { ...I, ...sp(14, 4) }), m(11.5, T1, { ...CAPS, track: 1.2, ...sp(12, 3) })),
  F("Classic", "Vintage", "Rockwell/Book Antiqua", "3B2A20 F6EEDD 9A3B1F 36594F 2F4B66 B07C22 6D4460 978A78", [11, 8, 1.2],
    M(32, A, { ...B, ...CAPS, ...MID, track: 1, ...sp(6, 6), edges: both(18, D, 10) }), m(13, D, { ...I, ...MID, ...sp(12, 24) }), M(17, D, { ...B, ...sp(20, 6), edges: under(12, A, 3, "double") }), M(14, A, sp(14, 4)), M(11, D, { ...B, ...sp(10, 3) })),
  F("Classic", "Invitation", "Perpetua/Perpetua", "3C2F41 F8F4F7 7B4B73 A9713B 5A7A6A 54658E 9B8B3D 9C929C", [13.5, 8, 1.2],
    M(34, A, { ...MID, track: 2, ...SMALL, ...sp(24, 10) }), m(16, D, { ...I, ...MID, after: 30 }), M(21, D, { ...MID, ...sp(22, 8), edges: under(4, A, 8) }), M(17, A, { ...I, ...MID, ...sp(16, 6) }), M(14, D, { ...SMALL, track: 1, ...MID, ...sp(12, 4) })),

  F("Academic", "Thesis", "Times New Roman", "1A2433 F1F2F4 2A4B7C 7C3A2A 3F6B4F 7A6A2A 5E4B7A 8A8F98", [12, 8, 1.5],
    M(24, T1, { ...B, ...MID, ...sp(60, 12) }), m(14, T1, { ...MID, after: 36 }), M(18, T1, { ...B, ...sp(28, 10) }), M(14, T1, { ...B, ...sp(18, 6) }), M(12, T1, { ...B, ...I, ...sp(12, 4) }), { number: true }),
  F("Academic", "Journal", "Cambria/Times New Roman", "20344A F0F3F6 1F5C8B 8F3B3B 4A7A52 86702B 66508A 88929C", [10, 5, 1.08],
    M(20, T1, { ...B, ...MID, ...sp(6, 8) }), m(11, GREY, { ...MID, after: 18 }), M(12, A, { ...B, ...sp(14, 4) }), M(10.5, T1, { ...B, ...I, ...sp(10, 3) }), M(10, T1, { ...I, ...sp(8, 2) }), { number: true }),
  F("Academic", "Essay", "Georgia", "232323 F4F3F0 3E5C76 8A4B38 5C7A5C 8A7738 6A5A7D 929292", [11.5, 10, 1.5],
    M(24, T1, { after: 4 }), m(12.5, GREY, { ...I, after: 26 }), M(16, T1, { ...B, ...sp(22, 6) }), M(13, A, { ...B, ...sp(16, 4) }), M(11.5, T1, { ...I, ...sp(12, 3) })),
  F("Academic", "Author and Date", "Times New Roman", "000000 F2F2F2 1F4E79 7F3F3F 3F6F4F 7F6F2F 5F4F7F 8F8F8F", [12, 0, 2],
    M(12, T1, { ...B, ...MID, ...sp(96, 0), line: 2 }), m(12, T1, { ...MID, after: 0 }), M(12, T1, { ...B, ...MID, ...sp(0, 0) }), M(12, T1, { ...B, ...sp(0, 0) }), M(12, T1, { ...B, ...I, ...sp(0, 0) })),
  F("Academic", "Textbook", "Segoe UI Semibold/Cambria", "153243 EDF3F6 0A6C9B D1603D 4A8F5F 8A5A9E D9A02B 86949C", [11, 8, 1.22],
    M(34, D, { after: 4 }), m(14, A, { after: 26 }), M(20, WHITE, { ...sp(24, 10), ...band(D, 48) }), M(14, T1, { ...sp(16, 6), ...band(PALE, 20) }), M(11.5, A, sp(12, 3)), { number: true, quote: { size: 11, color: AX, before: 8, after: 12, ...bar(48, "accent2", 8) } }),
  F("Academic", "Lecture Notes", "Candara", "2F3E46 F0F4F2 3A6B5D B65C34 48688F 8A6D9B B3973A 8D9A9B", [11, 6, 1.15],
    M(28, A, { ...B, after: 2 }), m(12.5, GREY, { after: 16 }), M(17, A, { ...B, ...sp(18, 4), edges: under(12, A, 2) }), M(13, D, { ...B, ...sp(12, 3) }), M(11, A, { ...B, ...sp(8, 2) })),
  F("Academic", "Science", "Arial/Cambria", "17324D EEF3F8 1B6CA8 C4472F 3C8D5A 7D5BA6 C58F1E 84919E", [10.5, 6, 1.15],
    M(24, D, { ...B, after: 6 }), m(12, GREY, { after: 20, edges: under(8, A, 8) }), M(14, A, { ...B, ...sp(18, 5) }), M(11.5, D, { ...B, ...sp(12, 3) }), M(10.5, D, { ...I, ...sp(10, 2) }), { number: true }),

  F("Creative", "Magazine", "Elephant/Georgia", "1B1B1E F6F2EF B0243C 1B1B1E 2E6A8E D08C27 5E7F4B 938E8A", [11, 8, 1.28],
    M(40, A, { after: 4, line: 0.95 }), m(14, GREY, { ...I, after: 26 }), M(21, T1, { ...sp(26, 6), edges: over(36, A, 8) }), M(14, A, sp(16, 4)), m(10, T1, { ...B, ...CAPS, track: 1.2, ...sp(12, 3) }), { quote: { font: "major", size: 15, color: AD, before: 12, after: 14, center: true, inset: 720, edges: both(8, A, 8) } }),
  F("Creative", "Sunset", "Candara", "4A1942 FFF3EA B83B1E E98A15 7A306C 2F7F86 C9414F A08B8B", [11, 8, 1.22],
    M(36, WHITE, { ...B, ...sp(0, 0), line: 1.1, fill: D, edges: { top: [72, D, 8], bottom: [48, D, 0], left: [48, D, 4], right: [48, D, 4] } }), m(14, WHITE, { after: 24, fill: D, edges: { top: [48, D, 0], bottom: [96, "accent2", 6], left: [48, D, 4], right: [48, D, 4] } }), M(20, A, { ...B, ...sp(22, 6) }), M(14, D, { ...B, ...sp(14, 4), edges: under(18, "accent2", 3) }), M(11.5, A, { ...B, ...sp(10, 3) })),
  F("Creative", "Ocean", "Century Gothic/Candara", "05445E E8F6FA 0A6E8A F29559 189AB4 7FB069 9A5C8F 7F9AA3", [11, 8, 1.25],
    M(34, A, { after: 2 }), m(13, D, { after: 22, edges: { bottom: [6, A, 8, "wave"] } }), M(18, D, { ...sp(22, 8), edges: { bottom: [6, A, 4, "wave"] } }), M(14, A, sp(14, 4)), M(11, D, { ...B, ...sp(10, 3) })),
  F("Creative", "Forest", "Constantia/Candara", "1F3A28 F0F5EC 3D6B35 A65E2E 7A8F3C 4C7A89 8C5A6E 8E9A86", [11.5, 8, 1.25],
    M(34, D, { after: 4 }), m(14, "accent2", { ...I, after: 26 }), M(20, A, { ...sp(22, 6), ...bar(48, A, 8) }), M(15, D, sp(14, 4)), M(12, "accent2", { ...B, ...sp(10, 3) })),
  F("Creative", "Berry", "Gill Sans MT/Calibri", "3D1235 FBF0F5 A0255F 5B3F8C E0863B 3F8E84 C2475A A08E9B", [11, 8, 1.2],
    M(36, A, { after: 0 }), m(14, D, { after: 24 }), M(18, WHITE, { ...sp(22, 8), ...band(AX, 36) }), M(14, A, { ...sp(14, 4), edges: under(8, A, 3, "dotted") }), M(11.5, D, { ...B, ...sp(10, 3) })),
  F("Creative", "Playful", "Tw Cen MT/Candara", "22335C EFF6FF 1769C2 F2542D 1C9A5B F5B700 9B3FB5 8796AD", [12, 8, 1.2],
    M(42, A, { ...B, after: 0 }), m(16, "accent2-BF", { ...B, after: 22 }), M(24, "accent2-BF", { ...B, ...sp(22, 6), edges: under(36, "accent4", 4) }), M(18, "accent3-BF", { ...B, ...sp(14, 4) }), M(14, "accent5", { ...B, ...sp(10, 3) })),
  F("Creative", "Café", "Californian FB/Corbel", "3E2723 F7F0E6 7B4A2B A8622A 5F7348 3F6673 8A4B52 9C8C7D", [11.5, 8, 1.25],
    M(36, A, { ...MID, ...sp(12, 4) }), m(13, D, { ...MID, ...I, after: 24, edges: { bottom: [6, A, 10, "dotted"] } }), M(21, D, sp(22, 6)), M(16, A, { ...I, ...sp(14, 4) }), m(11, D, { ...B, ...CAPS, track: 1, ...sp(10, 3) })),
  F("Creative", "Poster", "Franklin Gothic Demi Cond/Corbel", "101820 F5F2E9 00697A FEE715 E4572E 17BEBB 76448A 8B9196", [12, 8, 1.18],
    M(54, WHITE, { ...CAPS, ...sp(0, 0), line: 0.95, fill: D, edges: { top: [72, D, 10], bottom: [72, D, 0], left: [48, D, 6], right: [48, D, 6] } }), m(16, WHITE, { ...B, after: 26, fill: D, edges: { top: [24, D, 0], bottom: [72, D, 8], left: [48, D, 6], right: [48, D, 6] } }), M(28, D, { ...CAPS, ...sp(24, 6) }), M(18, A, { ...CAPS, ...sp(14, 4) }), m(12, D, { ...B, ...sp(10, 3) })),

  F("Simple", "Clean", "Segoe UI", "22303C F2F5F7 2D6A9F C46A3A 4D8F6A 8064A2 C9A227 8A97A3", [10.5, 8, 1.25],
    M(26, D, { after: 2 }), m(12, GREY, { after: 20 }), M(16, D, { ...B, ...sp(20, 5) }), M(12.5, D, { ...B, ...sp(14, 3) }), M(10.5, A, { ...B, ...sp(10, 2) })),
  F("Simple", "Quiet", "Georgia/Georgia", "3A3A3A F6F5F2 6A5D4D 7A6A6A 5F7368 6A7488 8A7A55 9A9A9A", [11, 9, 1.35],
    M(24, D, { after: 4 }), m(12, GREY, { after: 24 }), M(16, D, sp(22, 5)), M(13, A, sp(16, 4)), M(11, GREY, { ...I, ...sp(12, 3) })),
  F("Simple", "Notes", "Calibri", "2F3B46 F3F5F6 2E75B6 C55A11 548235 7030A0 BF9000 808B96", [11, 4, 1.05],
    M(20, D, { ...B, after: 0 }), m(11, GREY, { after: 10 }), M(13, A, { ...B, ...sp(12, 2) }), M(11.5, D, { ...B, ...sp(8, 1) }), M(11, GREY, { ...B, ...sp(6, 1) })),
  F("Simple", "Large Print", "Verdana", "000000 F2F2F2 003E7E 7E1F1F 1F5E2F 6E5A00 5A2F7E 6F6F6F", [16, 12, 1.4],
    M(30, T1, { ...B, after: 8 }), m(18, A, { after: 24 }), M(24, A, { ...B, ...sp(26, 8) }), M(20, T1, { ...B, ...sp(20, 6) }), M(17, A, { ...B, ...sp(14, 4) })),
  F("Simple", "Airy", "Corbel/Corbel", "3B4A54 F3F6F7 4B7B8C B97A56 7F9F7F 8F7A9F BFA75F 9AA6AC", [11.5, 14, 1.5],
    M(30, D, { after: 10 }), m(14, A, { after: 40 }), M(19, A, sp(34, 10)), M(15, D, sp(24, 8)), M(12, A, sp(18, 6))),
];
export const FORMATS: Format[] = GROUPS.flatMap((g) => [...BASE, ...MORE].filter((f) => f.group === g));
