// The window's state outside the document itself: settings, the open file, dialogs, notices.
import { useSyncExternalStore } from "react";
import type { DocxEditorInstance } from "@docx-editor.dev/core/editor";
import { noteCommand } from "./undo";

export interface Settings {
  theme: "blue" | "silver" | "black";
  userName: string;
  recent: string[];
  provider: "claude" | "codex";
  claudeModel: string;
  codexModel: string;
  effort: string;
  web: boolean;
  readFolder: boolean;
  live: boolean;
  trackAi: boolean;
  claudePath: string;
  codexPath: string;
  aiNoticeSeen: boolean;
  spelling: boolean;
  /** The languages that are checked, together. See src/spell/langs.ts. */
  spellLangs: string[];
  /** Alphabets whose missing dictionary he does not want to hear about. */
  spellAsked: string[];
  /** Document formats bring their own colours and fonts. */
  styleOwn: boolean;
  dictionary: string[];
  autocorrect: boolean;
  smartQuotes: boolean;
  ruler: boolean;
  aiPane: boolean;
  unit: "cm" | "inch";
  qatBelow: boolean;
  /** The buttons at the top, in Word's order. */
  qat: string[];
  /** How Markdown files look when they open, and the ones given a look of their own (by path). */
  mdStyle: string;
  mdLooks: Record<string, string>;
  /** The colours the last designed chart was given. */
  chartColors: string;
  /** Where each document's mail merge list is. */
  merges: Record<string, { file: string; sheet: string; kind: string }>;
}
export type Kind = "docx" | "md" | "txt" | "pdf";
export interface DocFile {
  path: string | null;
  name: string;
  kind: Kind;
  /** A Markdown file's front matter, kept word for word. */
  front: string;
}
export interface AiStatus {
  provider: "claude" | "codex";
  found: boolean;
  path: string | null;
  version: string | null;
  signedIn: boolean;
  detail: string;
}
export interface Notice {
  id: number;
  kind: "info" | "warn" | "error";
  text: string;
  actions?: { label: string; run: () => void }[];
  /** Goes by itself after this many ms. */
  ms?: number;
}
export interface DialogReq {
  name: string;
  props?: any;
}
interface State {
  settings: Settings;
  file: DocFile;
  dirty: boolean;
  loading: string | null;
  /** The painted pages, while Print Preview is open. */
  preview: null | { pages: HTMLElement[]; done: () => void };
  dialogs: DialogReq[];
  notices: Notice[];
  /** The task pane on the right. */
  pane: null | "ai" | "styles" | "review" | "chart";
  nav: boolean;
  ribbonMin: boolean;
  reading: boolean;
  /** The document's page colour (the engine keeps it but does not paint it). */
  pageColor: string | null;
  /** The designed chart that is selected, with its figures. */
  /** Dictionaries being downloaded. */
  fetching: string[];
  picked: null | { id: string; spec: import("../engine/designs").Spec };
  /** Bumped whenever the ribbon should look again. */
  tick: number;
  ai: Partial<Record<"claude" | "codex", AiStatus | "checking">>;
}

let state: State = {
  settings: null as unknown as Settings,
  file: { path: null, name: "Document1", kind: "docx", front: "" },
  dirty: false,
  loading: null,
  preview: null,
  dialogs: [],
  notices: [],
  pane: null,
  nav: false,
  ribbonMin: false,
  reading: false,
  pageColor: null,
  fetching: [],
  picked: null,
  tick: 0,
  ai: {},
};
const subs = new Set<() => void>();
export const app = () => state;
export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const s of subs) s();
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export function useApp<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => pick(state));
}

/** Ask the main process for something; throws its plain-language error. */
export async function call<T = any>(method: string, ...args: unknown[]): Promise<T> {
  const r = await window.aiw.call(method, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.value as T;
}

export function setSetting(patch: Partial<Settings>) {
  set({ settings: { ...state.settings, ...patch } });
  void call("settings", patch);
}

// ---- dialogs and notices ---------------------------------------------------------------------
export const openDialog = (name: string, props?: any) => set({ dialogs: [...state.dialogs, { name, props }] });
export function closeDialog() {
  set({ dialogs: state.dialogs.slice(0, -1) });
  if (!state.dialogs.length) setTimeout(focusDoc, 0);
}

let noticeId = 0;
export function notify(kind: Notice["kind"], text: string, opts: Pick<Notice, "actions" | "ms"> = {}) {
  const id = ++noticeId;
  const ms = opts.ms ?? (opts.actions || kind === "error" ? undefined : 7000);
  set({ notices: [...state.notices.filter((n) => n.text !== text), { id, kind, text, ...opts, ms }].slice(-4) });
  if (ms) setTimeout(() => dismiss(id), ms);
  return id;
}
export const dismiss = (id: number) => state.notices.some((n) => n.id === id) && set({ notices: state.notices.filter((n) => n.id !== id) });
export const fail = (e: unknown) => notify("error", String((e as Error)?.message ?? e));

/** A question with named answers (never Yes / No). Resolves to the chosen answer's id, or null when closed. */
export const ask = (props: { title: string; text: string; detail?: string; buttons: { id: string; label: string; primary?: boolean; danger?: boolean }[] }) =>
  new Promise<string | null>((resolve) => openDialog("ask", { ...props, resolve }));

// ---- the editor ------------------------------------------------------------------------------
let editor: DocxEditorInstance | null = null;
export const setEditor = (e: DocxEditorInstance | null) => (editor = e);
export const ed = () => editor!;
/** The paragraphs of the text itself. The editor's own list also has those of headers, footers and notes. */
export const bodyParagraphs = () => ed().getParagraphs().filter((p) => p.blockId.startsWith("/word/document.xml#"));
export const hasEditor = () => !!editor;
export const focusDoc = () => {
  if (!state.dialogs.length) editor?.focus();
};

type Cmd = Parameters<DocxEditorInstance["exec"]>[0];
/** Run an editor command. A refusal is said in the notice bar, in plain words. */
export function x(cmd: Cmd, opts?: { quiet?: boolean; group?: any }): boolean {
  noteCommand(cmd.type);
  const r = editor!.exec(cmd, opts?.group ? { historyGroup: opts.group } : undefined);
  if (!r.ok && !opts?.quiet) refused(r.reason);
  return r.ok;
}
export function refused(reason: string) {
  const plain = /tables? of contents/i.test(reason)
    ? "The table of contents is built from the headings, so it can't be typed in. Change a heading, then update the table."
    : /protect|viewing|read.?only/i.test(reason)
      ? "This document is protected, so it can't be changed. Turn protection off in Review first."
      : /suggest/i.test(reason)
        ? "That can't be recorded as a tracked change. Turn off Track Changes first, then try again."
        : /not-declared/.test(reason)
          ? "There is no header or footer here to remove."
        : /not a numbered list/i.test(reason)
          ? "Click in a numbered list first."
        : `That can't be done here. ${reason.charAt(0).toUpperCase()}${reason.slice(1)}`;
  notify("warn", plain.replace(/([^.!?])$/, "$1."));
}
