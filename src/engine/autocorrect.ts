// AutoCorrect as you type. Each fix is its own undo step, so Ctrl+Z takes back just the correction.
export interface Fix {
  start: number;
  length: number;
  text: string;
}
const TYPOS: Record<string, string> = Object.fromEntries(
  "teh the,adn and,taht that,hte the,thier their,recieve receive,recieved received,seperate separate,definately definitely,occured occurred,untill until,wich which,becuase because,beleive believe,acheive achieve,accomodate accommodate,adress address,agian again,alot a lot,arguement argument,begining beginning,calender calendar,collegue colleague,comming coming,commited committed,concious conscious,dont don’t,doesnt doesn’t,didnt didn’t,cant can’t,wont won’t,isnt isn’t,wasnt wasn’t,couldnt couldn’t,shouldnt shouldn’t,wouldnt wouldn’t,havent haven’t,hasnt hasn’t,im I’m,ive I’ve,enviroment environment,existance existence,familar familiar,finaly finally,foriegn foreign,freind friend,goverment government,garantee guarantee,happend happened,immediatly immediately,independant independent,knowlege knowledge,liason liaison,libary library,maintainance maintenance,managment management,neccessary necessary,necesary necessary,noticable noticeable,occassion occasion,ocurr occur,oppurtunity opportunity,paralell parallel,peice piece,posession possession,prefered preferred,proffesional professional,publically publicly,questionaire questionnaire,recomend recommend,refered referred,relevent relevant,sucess success,succesful successful,suprise surprise,tommorow tomorrow,tommorrow tomorrow,truely truly,wierd weird,writting writing,yuo you,waht what,whihc which,woudl would,shoudl should,coudl could,abotu about,jsut just,knwo know,liek like,nto not,ot to,owrk work,perfrom perform,quaterly quarterly,revenu revenue,revenues revenues,guidence guidance,investers investors"
    .split(",")
    .map((p) => [p.slice(0, p.indexOf(" ")), p.slice(p.indexOf(" ") + 1)]),
);
const SYMBOLS: [string, string][] = [["(c)", "©"], ["(r)", "®"], ["(tm)", "™"], ["-->", "→"], ["<--", "←"], ["==>", "⇒"], ["...", "…"]];
const ABBR = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|approx|no|nos|inc|ltd|co|corp|mr|mrs|ms|dr|prof|st|fig|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|a\.m|p\.m|u\.s|u\.k|[a-z])\.$/i;
const matchCase = (from: string, to: string) => (from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to);

/** `text` is the paragraph up to and including the character just typed. */
export function fixTyped(text: string, key: string, opt: { fixes: boolean; quotes: boolean }): Fix | null {
  const n = text.length;
  // Inside an instruction to the AI nothing is touched.
  if (text.lastIndexOf("{") > text.lastIndexOf("}")) return null;
  const prev = text[n - 2] ?? "";
  if (opt.quotes && (key === '"' || key === "'")) {
    const opens = !prev || /[\s([{“‘—–/-]/.test(prev);
    return { start: n - 1, length: 1, text: key === '"' ? (opens ? "“" : "”") : opens ? "‘" : "’" };
  }
  if (!opt.fixes) return null;
  for (const [a, b] of SYMBOLS) if (text.toLowerCase().endsWith(a) && !(a === "..." && prev && text[n - 4] === ".")) return { start: n - a.length, length: a.length, text: b };
  if (!/[\s.,;:!?)]/.test(key)) return null;
  const before = text.slice(0, -1);
  const word = before.match(/[\p{L}'’]+$/u)?.[0] ?? "";
  const at = before.length - word.length;
  const lead = before.slice(0, at);
  if (word) {
    if (/[@/\\._]$/.test(lead) && lead.trimEnd() === lead && !/[.!?]$/.test(lead)) return null;
    const known = Object.hasOwn(TYPOS, word.toLowerCase()) ? TYPOS[word.toLowerCase()] : null;
    if (known && known !== word) {
      const starts = !lead.trim() || (/[.!?]["”’)]?\s+$/.test(lead) && !ABBR.test(lead.trimEnd()));
      const t = starts ? known[0].toUpperCase() + known.slice(1) : matchCase(word, known);
      return { start: at, length: word.length, text: t };
    }
    if (word === "i") return { start: at, length: 1, text: "I" };
    if (/^\p{Lu}{2}\p{Ll}{1,}$/u.test(word) && word.length > 2 && !/s$/.test(word)) return { start: at, length: word.length, text: word[0] + word.slice(1).toLowerCase() };
    if (/^\p{Ll}/u.test(word) && (!lead || (/[.!?]["”’)]?\s+$/.test(lead) && !ABBR.test(lead.trimEnd())))) return { start: at, length: 1, text: word[0].toUpperCase() };
  }
  if (key === " ") {
    const dash = before.match(/(\S)--(\S+)$/);
    if (dash) return { start: before.length - dash[2].length - 2, length: 2, text: "—" };
    const en = before.match(/(\S) (--?) (\S+)$/);
    if (en) return { start: before.length - en[3].length - 1 - en[2].length, length: en[2].length, text: "–" };
    const frac = before.match(/(?:^|\s)(1\/2|1\/4|3\/4)$/);
    if (frac) return { start: before.length - 3, length: 3, text: { "1/2": "½", "1/4": "¼", "3/4": "¾" }[frac[1]]! };
  }
  return null;
}
/** A web or email address just finished, to be made a link. */
export function typedLink(text: string, key: string): { start: number; length: number; href: string } | null {
  if (!/\s/.test(key) || text.lastIndexOf("{") > text.lastIndexOf("}")) return null;
  const m = text.slice(0, -1).match(/(?:^|[\s(])((?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)$/i);
  if (!m) return null;
  const u = m[1];
  return { start: text.length - 1 - u.length, length: u.length, href: /^https?:/i.test(u) ? u : u.includes("@") ? `mailto:${u}` : `https://${u}` };
}
/** "1. " or "* " at the start of a line begins a list. */
export function typedList(text: string, key: string): "bullet" | "ordered" | null {
  if (key !== " ") return null;
  return /^[*•-] $/.test(text) ? "bullet" : /^(1[.)]|a\)) $/.test(text) ? "ordered" : null;
}
