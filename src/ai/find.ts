// Finding an instruction: text between { and }. Pure functions, no editor.
export interface Block {
  id: string;
  text: string;
}
export interface Span {
  /** first and last paragraph (indexes) and the offsets of { and just after } */
  from: number;
  start: number;
  to: number;
  end: number;
  text: string;
}
const MAX_BACK = 40;

/** The balanced {…} whose } sits just before `offset` in paragraph `at`, or null. */
export function instructionEndingAt(blocks: Block[], at: number, offset: number): Span | null {
  if (blocks[at]?.text[offset - 1] !== "}") return null;
  let depth = 0;
  for (let b = at; b >= 0 && at - b <= MAX_BACK; b--) {
    const t = blocks[b].text;
    for (let i = b === at ? offset - 1 : t.length - 1; i >= 0; i--) {
      if (t[i] === "}") depth++;
      else if (t[i] === "{" && --depth === 0) return span(blocks, b, i, at, offset);
    }
  }
  return null;
}
function span(blocks: Block[], from: number, start: number, to: number, end: number): Span | null {
  const text = blocks
    .slice(from, to + 1)
    .map((b, i, all) => b.text.slice(i === 0 ? start + 1 : 0, i === all.length - 1 ? end - 1 : undefined))
    .join("\n")
    .trim();
  // {} and { } do nothing, and neither does {1} or {x}: an instruction has at least two letters
  return /\p{L}{2}/u.test(text) ? { from, start, to, end, text } : null;
}
/** Every {…} that is closed, those inside others too. A brace still open hides nothing: the user may be typing there. */
function everyInstruction(blocks: Block[]): Span[] {
  const out: Span[] = [];
  let open: { b: number; i: number }[] = [];
  blocks.forEach((bl, b) => {
    open = open.filter((o) => b - o.b <= MAX_BACK);
    for (let i = 0; i < bl.text.length; i++) {
      if (bl.text[i] === "{") open.push({ b, i });
      else if (bl.text[i] === "}" && open.length) {
        const o = open.pop()!;
        const s = span(blocks, o.b, o.i, b, i + 1);
        if (s) out.push(s);
      }
    }
  });
  return out.sort((p, q) => p.from - q.from || p.start - q.start);
}
/** Whether `a` lies in `b`, and is not `b`. */
export const within = (a: Span, b: Span) => a !== b && (a.from > b.from || (a.from === b.from && a.start > b.start)) && (a.to < b.to || (a.to === b.to && a.end < b.end));
/** Every outermost {…} in the document, in order. */
export function allInstructions(blocks: Block[]): Span[] {
  const all = everyInstruction(blocks);
  return all.filter((s) => !all.some((q) => within(s, q)));
}
/** How many places hold just these words. */
export const places = (blocks: Block[], text: string) => everyInstruction(blocks).filter((s) => s.text === text).length;
/** The part of a paragraph taken by an instruction still being typed: from its open brace to the caret. */
export function openBefore(text: string, offset: number): number | null {
  let depth = 0;
  for (let i = offset - 1; i >= 0; i--) {
    if (text[i] === "}") depth++;
    else if (text[i] === "{" && depth-- === 0) return i;
  }
  return null;
}
/** Where an instruction is now: the same paragraph first, then anywhere. Null when it was changed or removed. */
export function relocate(blocks: Block[], text: string, firstId: string, taken: (s: Span) => boolean = () => false): Span | null {
  const all = everyInstruction(blocks).filter((s) => s.text === text && !taken(s));
  return all.find((s) => blocks[s.from].id === firstId) ?? all[0] ?? null;
}
