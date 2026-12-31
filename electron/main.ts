import { app, BrowserWindow, dialog, ipcMain, net as enet, protocol, screen, session, shell, type IpcMainInvokeEvent } from "electron";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { LANGS, fileUrl, langOf, type Lang } from "../src/spell/langs";
import * as ai from "./ai";
import * as mail from "./mail";
import * as officefonts from "./officefonts";

// Tests run against a data folder of their own, so they never touch the user's settings.
if (process.env.AIWRITER_DATA_DIR) app.setPath("userData", process.env.AIWRITER_DATA_DIR);
else {
  // The program was called AI Writer until 1.6.0: its settings, backups and unsaved documents come along.
  const was = path.join(app.getPath("appData"), "AI Writer");
  const now = app.getPath("userData");
  if (path.basename(now) === "Kword" && fs.existsSync(path.join(was, "settings.json")) && !fs.existsSync(path.join(now, "settings.json"))) {
    try {
      for (const n of ["settings.json", "recovery", "backups", "dictionaries"]) if (fs.existsSync(path.join(was, n))) fs.cpSync(path.join(was, n), path.join(now, n), { recursive: true });
    } catch {
      // a file in use: Kword starts with fresh settings and tries again next time if none were saved
    }
  }
}
app.setAppUserModelId("com.duvz.aiwriter");
// The interface is served from app://ui, a secure origin, so it can load its fonts and WebAssembly.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const dataDir = app.getPath("userData");
const dirs = {
  recovery: path.join(dataDir, "recovery"),
  backups: path.join(dataDir, "backups"),
  ai: path.join(dataDir, "ai-work"),
  dictionaries: path.join(dataDir, "dictionaries"),
};
for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });

const settingsFile = path.join(dataDir, "settings.json");
const defaults = {
  theme: "blue" as "blue" | "silver" | "black",
  userName: "",
  recent: [] as string[],
  lastDir: "",
  bounds: null as null | { x: number; y: number; width: number; height: number; max: boolean },
  provider: "claude" as ai.Provider,
  claudeModel: "opus",
  codexModel: "",
  effort: "",
  web: true,
  readFolder: false,
  live: true,
  trackAi: false,
  claudePath: "",
  codexPath: "",
  aiNoticeSeen: false,
  spelling: true,
  spellLangs: ["en-US"] as string[],
  spellAsked: [] as string[],
  styleOwn: true,
  dictionary: [] as string[],
  autocorrect: true,
  smartQuotes: true,
  ruler: true,
  aiPane: true,
  unit: "cm" as "cm" | "inch",
  qatBelow: false,
  qat: ["open", "save", "saveAs", "email", "preview", "undo", "redo"] as string[],
  mdStyle: "Report",
  mdLooks: {} as Record<string, string>,
  chartColors: "auto",
  merges: {} as Record<string, unknown>,
};
type Settings = typeof defaults;
let settings: Settings = load();
function load(): Settings {
  try {
    const { spellLang, ...saved } = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    // up to 1.4 there was one language, by another name
    return { ...defaults, ...(spellLang ? { spellLangs: [spellLang] } : {}), ...saved };
  } catch {
    return { ...defaults };
  }
}
function saveSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  const tmp = settingsFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
  fs.renameSync(tmp, settingsFile);
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send("ev:settings", settings);
}

/** Documents made in one window and waiting for the new window that shows them. */
const made = new Map<string, { bytes: Uint8Array; name: string; pane: string | null }>();

interface WinState {
  file: string | null;
  /** What to open first: a file, a recovered copy, or nothing (a blank document). */
  open: { path?: string; recover?: string; made?: string };
  mtime: number;
  dirty: boolean;
  closing: boolean;
  recoveryId: string;
  backedUp: boolean;
}
const wins = new Map<number, WinState>();
const KINDS = new Set([".docx", ".docm", ".dotx", ".md", ".markdown", ".txt", ".pdf"]);
const isDoc = (p: string) => KINDS.has(path.extname(p).toLowerCase());

const overlay = (theme: string) =>
  theme === "black"
    ? { color: "#4b4b4b", symbolColor: "#ffffff", height: 29 }
    : theme === "silver"
      ? { color: "#d6d9de", symbolColor: "#3b3b3b", height: 29 }
      : { color: "#cfe0f7", symbolColor: "#15428b", height: 29 };

function createWindow(open: WinState["open"] = {}) {
  const from = BrowserWindow.getFocusedWindow();
  const b = settings.bounds;
  let place: Electron.Rectangle | { width: number; height: number } = { width: 1280, height: 900 };
  if (from && !from.isMaximized()) {
    const r = from.getBounds();
    place = { ...r, x: r.x + 26, y: r.y + 26 };
  } else if (b && screen.getAllDisplays().some((d) => b.x < d.workArea.x + d.workArea.width - 80 && b.x + b.width > d.workArea.x + 80 && b.y >= d.workArea.y - 10 && b.y < d.workArea.y + d.workArea.height - 80))
    place = { x: b.x, y: b.y, width: b.width, height: b.height };
  const win = new BrowserWindow({
    ...place,
    minWidth: 760,
    minHeight: 480,
    show: false,
    title: "Kword",
    icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#bfdbff",
    titleBarStyle: "hidden",
    titleBarOverlay: overlay(settings.theme),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  });
  const id = win.webContents.id;
  wins.set(id, { file: null, open, mtime: 0, dirty: false, closing: false, recoveryId: crypto.randomUUID(), backedUp: false });
  if ((from?.isMaximized() ?? b?.max) && !process.env.AIWRITER_TEST) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    openLink(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("close", (e) => {
    const s = wins.get(id);
    const max = win.isMaximized();
    saveSettings({ bounds: { ...win.getNormalBounds(), max } });
    if (!s || s.closing || !s.dirty) return;
    e.preventDefault();
    win.webContents.send("ev:close-asked");
  });
  win.on("closed", () => {
    const s = wins.get(id);
    ai.cancelAll(`${id}-`);
    // Closed by choice (saved, or told not to save): the recovery copy is no longer needed.
    if (s) dropRecovery(s.recoveryId);
    wins.delete(id);
  });
  void win.loadURL("app://ui/index.html");
  return win;
}

function openLink(url: string) {
  if (/^(https?|mailto):/i.test(url)) void shell.openExternal(url);
}

function openPath(p: string) {
  const full = path.resolve(p);
  for (const w of BrowserWindow.getAllWindows())
    if (wins.get(w.webContents.id)?.file?.toLowerCase() === full.toLowerCase()) {
      if (w.isMinimized()) w.restore();
      w.focus();
      return;
    }
  createWindow({ path: full });
}

function addRecent(p: string) {
  saveSettings({ recent: [p, ...settings.recent.filter((r) => r.toLowerCase() !== p.toLowerCase())].slice(0, 17), lastDir: path.dirname(p) });
  if (!process.env.AIWRITER_TEST) app.addRecentDocument(p);
}

function dropRecovery(id: string) {
  for (const ext of [".docx", ".json"]) fs.rmSync(path.join(dirs.recovery, id + ext), { force: true });
}

/** Recovery copies left by a crash or a power cut: those no open window is writing. */
function recoverable() {
  const live = new Set([...wins.values()].map((w) => w.recoveryId));
  return fs
    .readdirSync(dirs.recovery)
    .filter((f) => f.endsWith(".json") && !live.has(f.slice(0, -5)))
    .flatMap((f) => {
      try {
        const m = JSON.parse(fs.readFileSync(path.join(dirs.recovery, f), "utf8"));
        const id = f.slice(0, -5);
        return fs.existsSync(path.join(dirs.recovery, id + ".docx")) ? [{ id, name: String(m.name), file: m.file as string | null, at: Number(m.at) }] : [];
      } catch {
        return [];
      }
    });
}

function why(e: any, p: string): string {
  const n = path.basename(p);
  if (e?.code === "EBUSY" || e?.code === "EPERM" || e?.code === "EACCES") return `${n} could not be saved. It may be open in Word or another program, or read-only. Close it there, or save under another name.`;
  if (e?.code === "ENOENT") return `The folder for ${n} was not found.`;
  if (e?.code === "ENOSPC") return `The disk is full, so ${n} was not saved.`;
  return `${n} could not be saved. ${e?.message ?? ""}`.trim();
}

/** Write beside the file, then swap it in, so a failure half way never leaves a broken document. */
function writeSafely(p: string, bytes: Uint8Array) {
  const tmp = path.join(path.dirname(p), `~aiw${crypto.randomBytes(4).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, p);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

/** The original of a document this app is about to change for the first time, kept for safety (the last 40). */
function backup(p: string) {
  try {
    if (!fs.existsSync(p)) return;
    const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    fs.copyFileSync(p, path.join(dirs.backups, `${stamp} ${path.basename(p)}`));
    const all = fs.readdirSync(dirs.backups).sort();
    for (const f of all.slice(0, -40)) fs.rmSync(path.join(dirs.backups, f), { force: true });
  } catch {
    /* a backup that fails must not stop the save */
  }
}

const LISTS = [".xlsx", ".xlsm", ".csv", ".tsv", ".txt"];
const IMAGE_MAX = 20 * 1024 * 1024;
const privateIp = (ip: string) =>
  /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|::$|f[cde]|::ffff:)/i.test(ip);

/** A picture the AI found on the web. Public https addresses only, and only pictures. */
async function fetchImage(url: string): Promise<{ bytes: Uint8Array; mime: string }> {
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (u.protocol !== "https:") throw new Error("The picture's address is not a secure (https) one.");
    const ips = net.isIP(u.hostname) ? [u.hostname] : (await dns.lookup(u.hostname, { all: true })).map((a) => a.address);
    if (!ips.length || ips.some(privateIp)) throw new Error("The picture's address is not a public one.");
    const res = await fetch(u, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "Mozilla/5.0 AIWriter/1.0", Accept: "image/*" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      u = new URL(res.headers.get("location")!, u);
      continue;
    }
    if (!res.ok) throw new Error(`The site with the picture answered ${res.status}.`);
    const mime = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!mime.startsWith("image/")) throw new Error("The address did not lead to a picture.");
    if (Number(res.headers.get("content-length") ?? 0) > IMAGE_MAX) throw new Error("The picture is too large.");
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > IMAGE_MAX) throw new Error("The picture is too large.");
    return { bytes, mime };
  }
  throw new Error("The picture's address kept redirecting.");
}

const IMG_MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".bmp": "image/bmp", ".webp": "image/webp", ".svg": "image/svg+xml", ".tif": "image/tiff", ".tiff": "image/tiff" };
const readImage = (p: string) => {
  const mime = IMG_MIME[path.extname(p).toLowerCase()];
  if (!mime) throw new Error("That file is not a picture.");
  return { bytes: new Uint8Array(fs.readFileSync(p)), mime, name: path.basename(p) };
};

/** A dictionary from the internet: only the ones on the list, and only as they were when the list was made. */
const dictFile = (l: Lang, kind: "aff" | "dic") => path.join(dirs.dictionaries, `${l.id}-${l.get!.v}.${kind}`);
function dictLang(id: string): Lang {
  const l = langOf(id);
  if (!l?.get) throw new Error("That language has no dictionary to download.");
  return l;
}
const fits = (b: Uint8Array, [size, sha]: [number, string]) => b.length === size && crypto.createHash("sha256").update(b).digest("hex") === sha;
async function dictGet(id: string) {
  const l = dictLang(id);
  const files = await Promise.all((["aff", "dic"] as const).map(async (kind) => {
    let res: Response;
    try {
      res = await fetch(fileUrl(l, kind), { signal: AbortSignal.timeout(120_000), headers: { "User-Agent": "AIWriter/1.0" } });
    } catch {
      throw new Error(`The ${l.name} dictionary could not be downloaded. Check the internet connection and try again.`);
    }
    if (!res.ok) throw new Error(`The ${l.name} dictionary could not be downloaded. The site answered ${res.status}.`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!fits(bytes, l.get![kind])) throw new Error(`The ${l.name} dictionary did not arrive as expected, so it was not kept. Try again.`);
    return [kind, bytes] as const;
  }));
  for (const [kind, bytes] of files) {
    fs.writeFileSync(`${dictFile(l, kind)}.tmp`, bytes);
    fs.renameSync(`${dictFile(l, kind)}.tmp`, dictFile(l, kind));
  }
}

type Ctx = { win: BrowserWindow; s: WinState; e: IpcMainInvokeEvent };
const startDir = (s: WinState) => (s.file ? path.dirname(s.file) : settings.lastDir || app.getPath("documents"));

/** Windows' own regional setting says whether this computer writes on Letter or A4. */
function letterPaper() {
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Control Panel\\International", "/v", "iPaperSize"], { encoding: "utf8", windowsHide: true });
    return /\s1\s*$/m.test(out);
  } catch {
    return false;
  }
}
const api: Record<string, (c: Ctx, ...a: any[]) => unknown> = {
  init: ({ s }) => ({
    settings,
    open: s.open,
    recoverable: wins.size === 1 && !s.open.recover ? recoverable() : [],
    version: app.getVersion(),
    letter: letterPaper(),
    osUser: process.env.USERNAME ?? "",
    officeFonts: officefonts.families(),
    test: !!process.env.AIWRITER_TEST,
  }),
  dictGet: (_c, id: string) => dictGet(id),
  dictHave: () => LANGS.filter((l) => !l.get || (["aff", "dic"] as const).every((k) => fs.existsSync(dictFile(l, k)))).map((l) => l.id),
  dictRead: (_c, id: string) => {
    const l = dictLang(id);
    return (["aff", "dic"] as const).map((k) => {
      const b = fs.readFileSync(dictFile(l, k));
      if (!fits(b, l.get![k])) throw new Error("The dictionary is damaged.");
      return b.toString("utf8");
    });
  },
  dictRemove: (_c, id: string) => {
    for (const k of ["aff", "dic"] as const) fs.rmSync(dictFile(dictLang(id), k), { force: true });
  },
  settings: (_c, patch: Partial<Settings>) => {
    saveSettings(patch);
    if (patch.theme) for (const w of BrowserWindow.getAllWindows()) w.setTitleBarOverlay(overlay(patch.theme));
  },
  read: ({ s }, p: string) => {
    if (!isDoc(p)) throw new Error("Kword opens Word documents (.docx), Markdown (.md), PDF and text files.");
    let bytes: Buffer;
    try {
      bytes = fs.readFileSync(p);
    } catch (e: any) {
      throw new Error(e.code === "ENOENT" ? `${path.basename(p)} was not found. It may have been moved or deleted.` : `${path.basename(p)} could not be opened. ${e.message}`);
    }
    s.file = path.resolve(p);
    s.mtime = fs.statSync(p).mtimeMs;
    s.backedUp = false;
    addRecent(s.file);
    return { bytes: new Uint8Array(bytes), path: s.file, name: path.basename(p), ext: path.extname(p).toLowerCase() };
  },
  readRecovery: ({ s }, id: string) => {
    if (!/^[\w-]+$/.test(id)) throw new Error("not found");
    const bytes = new Uint8Array(fs.readFileSync(path.join(dirs.recovery, id + ".docx")));
    const meta = JSON.parse(fs.readFileSync(path.join(dirs.recovery, id + ".json"), "utf8"));
    // This window takes the copy over, so it stays on disk until the document is saved.
    s.recoveryId = id;
    s.dirty = true;
    return { bytes, name: meta.name, file: meta.file };
  },
  discardRecovery: (_c, id: string) => {
    if (/^[\w-]+$/.test(id)) dropRecovery(id);
  },
  autosave: ({ s }, bytes: Uint8Array, name: string) => {
    fs.writeFileSync(path.join(dirs.recovery, s.recoveryId + ".docx"), bytes);
    fs.writeFileSync(path.join(dirs.recovery, s.recoveryId + ".json"), JSON.stringify({ name, file: s.file, at: Date.now() }));
  },
  openDialog: async ({ win, s }) => {
    const r = await dialog.showOpenDialog(win, {
      title: "Open",
      defaultPath: startDir(s),
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "All documents", extensions: ["docx", "docm", "dotx", "md", "markdown", "pdf", "txt"] },
        { name: "Word documents", extensions: ["docx", "docm", "dotx"] },
        { name: "Markdown", extensions: ["md", "markdown"] },
        { name: "PDF", extensions: ["pdf"] },
        { name: "Text", extensions: ["txt"] },
      ],
    });
    return r.canceled ? [] : r.filePaths;
  },
  saveDialog: async ({ win, s }, name: string, kind: "docx" | "md" | "txt" | "pdf" | "csv", only = false) => {
    const all = { docx: { name: "Word document", extensions: ["docx"] }, md: { name: "Markdown", extensions: ["md"] }, txt: { name: "Plain text", extensions: ["txt"] }, pdf: { name: "PDF", extensions: ["pdf"] } };
    const filters = kind === "csv" ? [{ name: "Recipient list", extensions: ["csv"] }] : only ? [all[kind]] : [all[kind], ...Object.entries(all).filter(([k]) => k !== kind).map(([, v]) => v)];
    const r = await dialog.showSaveDialog(win, { title: "Save As", defaultPath: path.join(startDir(s), name), filters });
    return r.canceled ? null : r.filePath;
  },
  changedOutside: ({ s }) => {
    try {
      return !!s.file && s.mtime > 0 && Math.abs(fs.statSync(s.file).mtimeMs - s.mtime) > 1500;
    } catch {
      return false;
    }
  },
  save: ({ s }, p: string, bytes: Uint8Array, asCopy = false) => {
    const same = s.file?.toLowerCase() === p.toLowerCase();
    if (!asCopy && (!same || !s.backedUp)) backup(p);
    try {
      writeSafely(p, bytes);
    } catch (e) {
      throw new Error(why(e, p));
    }
    if (asCopy) return { path: p };
    s.file = p;
    s.mtime = fs.statSync(p).mtimeMs;
    s.backedUp = true;
    dropRecovery(s.recoveryId);
    addRecent(p);
    return { path: p, name: path.basename(p), ext: path.extname(p).toLowerCase() };
  },
  dirty: ({ s }, d: boolean) => {
    s.dirty = d;
    if (!d) dropRecovery(s.recoveryId);
  },
  title: ({ win }, t: string) => win.setTitle(t),
  close: ({ win, s }) => {
    s.closing = true;
    win.close();
  },
  askClose: ({ win }) => win.close(),
  newWindow: () => void createWindow(),
  openPaths: (_c, paths: string[]) => paths.filter(isDoc).forEach(openPath),
  openMade: (_c, bytes: Uint8Array, name: string, pane: string | null) => {
    const id = crypto.randomUUID();
    made.set(id, { bytes, name, pane });
    createWindow({ made: id });
  },
  readMade: (_c, id: string) => {
    const m = made.get(id);
    made.delete(id);
    if (!m) throw new Error("The new document is no longer there. Make it again.");
    return m;
  },
  /** A file this window works with but does not take as its document: one to compare, or a list of addresses. */
  pickOther: async ({ win, s }, kind: "document" | "list") => {
    const r = await dialog.showOpenDialog(win, {
      title: kind === "list" ? "Select Data Source" : "Open",
      defaultPath: startDir(s),
      properties: ["openFile"],
      filters: kind === "list" ? [{ name: "Excel workbooks and lists", extensions: LISTS.map((e) => e.slice(1)) }] : [{ name: "Word documents", extensions: ["docx", "docm", "dotx"] }],
    });
    return r.canceled ? null : r.filePaths[0];
  },
  officeFont: (_c, family: string) => officefonts.faces(family),
  readOther: (_c, p: string) => {
    const ext = path.extname(p).toLowerCase();
    if (![".docx", ".docm", ".dotx", ...LISTS].includes(ext)) throw new Error("That kind of file can't be used here.");
    try {
      return { bytes: new Uint8Array(fs.readFileSync(p)), name: path.basename(p), path: path.resolve(p), ext };
    } catch (e: any) {
      throw new Error(e.code === "ENOENT" ? `${path.basename(p)} was not found. It may have been moved or deleted.` : e.code === "EBUSY" ? `${path.basename(p)} is locked by another program. Close it there and try again.` : `${path.basename(p)} could not be opened. ${e.message}`);
    }
  },
  /** With no bytes, the pages painted for the printer are sent as a PDF. */
  email: async ({ win }, name: string, bytes: Uint8Array | null) => {
    const b = bytes ?? (await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, generateDocumentOutline: false, margins: { top: 0, bottom: 0, left: 0, right: 0 } }));
    await mail.compose(name, b);
  },
  mailMerge: (_c, messages: mail.Message[], how: "draft" | "send") => mail.outlook(messages, how),
  openRecovery: (_c, id: string) => void createWindow({ recover: id }),
  removeRecent: (_c, p: string) => saveSettings({ recent: settings.recent.filter((r) => r !== p) }),
  openLink: (_c, url: string) => openLink(url),
  showInFolder: (_c, p: string) => shell.showItemInFolder(p),
  openFile: async (_c, p: string) => {
    // Only a PDF this app just made.
    if (path.extname(p).toLowerCase() === ".pdf") await shell.openPath(p);
  },
  openBackups: () => shell.openPath(dirs.backups),
  pickImage: async ({ win }) => {
    const r = await dialog.showOpenDialog(win, { title: "Insert Picture", defaultPath: app.getPath("pictures"), properties: ["openFile"], filters: [{ name: "Pictures", extensions: Object.keys(IMG_MIME).map((e) => e.slice(1)) }] });
    return r.canceled ? null : readImage(r.filePaths[0]);
  },
  /** A picture beside a Markdown file, or one whose path the user typed in an instruction. */
  readImage: ({ s }, p: string) => readImage(path.isAbsolute(p) ? p : path.resolve(s.file ? path.dirname(s.file) : ".", p)),
  fetchImage: (_c, url: string) => fetchImage(url),
  pickTool: async ({ win }) => {
    const r = await dialog.showOpenDialog(win, { title: "Choose the AI program", properties: ["openFile"], filters: [{ name: "Programs", extensions: ["exe", "cmd"] }] });
    return r.canceled ? null : r.filePaths[0];
  },
  print: ({ win }, landscape: boolean, size: { width: number; height: number }) =>
    new Promise<string | null>((resolve) =>
      win.webContents.print({ printBackground: true, margins: { marginType: "none" }, landscape, pageSize: size }, (ok, reason) => resolve(ok || /cancel/i.test(reason) ? null : reason)),
    ),
  /** The pages painted for the printer, as a PDF. */
  pdfBytes: ({ win }) => win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, generateDocumentOutline: false, margins: { top: 0, bottom: 0, left: 0, right: 0 } }).then((b) => new Uint8Array(b)),
  aiStatus: (_c, provider: ai.Provider) => ai.status(provider, settings[`${provider}Path`], dirs.ai),
  aiSignIn: (_c, provider: ai.Provider) => {
    const tool = ai.findTool(provider, settings[`${provider}Path`]);
    if (!tool) throw new Error("Not installed on this computer.");
    // The tool's own sign-in, in a window of its own: Kword takes no part in it.
    const cmd = provider === "claude" ? "auth login" : "login";
    spawn("cmd.exe", ["/d", "/s", "/c", `"start "Sign in" cmd /k ""${tool}" ${cmd}""`], { windowsVerbatimArguments: true, windowsHide: false, detached: true }).unref();
  },
  aiRun: ({ e, s }, req: ai.AiRequest) => {
    const wc = e.sender;
    const local = req.id;
    const id = `${wc.id}-${local}`;
    const readDir = settings.readFolder && req.provider === "claude" && s.file ? path.dirname(s.file) : null;
    ai.run({ ...req, id, readDir }, settings[`${req.provider}Path`], dirs.ai, (ev) => {
      if (!wc.isDestroyed()) wc.send("ev:ai", { ...ev, id: local });
    });
  },
  aiCancel: ({ e }, id: string) => ai.cancel(`${e.sender.id}-${id}`),
};

ipcMain.handle("call", async (e, method: string, ...args: unknown[]) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const s = wins.get(e.sender.id);
  if (!win || !s || !Object.hasOwn(api, method)) throw new Error("not available");
  // An error crosses to the page as data: Electron would put "Error invoking remote method" before it.
  try {
    return { ok: true, value: await api[method]({ win, s, e }, ...args) };
  } catch (err: any) {
    return { ok: false, error: String(err?.message ?? err) };
  }
});

const docArgs = (argv: string[]) => argv.slice(1).filter((a) => !a.startsWith("-") && isDoc(a) && fs.existsSync(a));

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_e, argv, cwd) => {
    const files = docArgs(argv.map((a, i) => (i && !a.startsWith("-") ? path.resolve(cwd, a) : a)));
    if (files.length) files.forEach(openPath);
    else createWindow();
  });
  void app.whenReady().then(() => {
    const ui = path.join(__dirname, "ui");
    protocol.handle("app", (req) => {
      const file = path.join(ui, decodeURIComponent(new URL(req.url).pathname));
      if (!file.startsWith(ui + path.sep)) return new Response(null, { status: 404 });
      return enet.fetch(pathToFileURL(file).toString());
    });
    const allowed = new Set(["clipboard-read", "clipboard-sanitized-write", "local-fonts"]);
    session.defaultSession.setPermissionRequestHandler((_wc, p, cb) => cb(allowed.has(p)));
    session.defaultSession.setPermissionCheckHandler((_wc, p) => allowed.has(p));
    fs.rmSync(dirs.ai, { recursive: true, force: true });
    fs.mkdirSync(dirs.ai, { recursive: true });
    const files = docArgs(process.argv);
    if (files.length) files.forEach(openPath);
    else createWindow();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => ai.cancelAll());
}
