// Runs the user's own AI command line tool (Claude Code or OpenAI Codex) for one instruction.
// The tool uses the sign-in it already has; Kword never sees a password or a key.
import { spawn, execFile, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Provider = "claude" | "codex";
export interface AiRequest {
  id: string;
  provider: Provider;
  /** Empty: the tool's own default. */
  model: string;
  effort: string;
  system: string;
  prompt: string;
  schema: object;
  web: boolean;
  /** A folder the AI may read (never write), or null. */
  readDir: string | null;
}
export type AiEvent =
  | { id: string; type: "activity"; text: string }
  | { id: string; type: "done"; result: unknown }
  | { id: string; type: "error"; message: string; detail?: string };
export interface AiStatus {
  provider: Provider;
  found: boolean;
  path: string | null;
  version: string | null;
  signedIn: boolean;
  detail: string;
}

const TIMEOUT_MS = 10 * 60_000;
const jobs = new Map<string, { child: ChildProcess; cancelled: boolean }>();

/** The environment for the tool: without the variables of a Claude session Kword may have been started from. */
function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_AGENT_|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_PREVIEW|AI_AGENT|ELECTRON_|NODE_OPTIONS)/i.test(k)) continue;
    env[k] = v;
  }
  return env;
}

function onPath(names: string[]): string | null {
  for (const dir of (process.env.PATH ?? process.env.Path ?? "").split(path.delimiter)) {
    for (const n of names) {
      const p = dir && path.join(dir.replace(/^"|"$/g, ""), n);
      if (p && fs.existsSync(p)) return p;
    }
  }
  return null;
}

export function findTool(provider: Provider, custom?: string): string | null {
  if (custom && fs.existsSync(custom)) return custom;
  const home = os.homedir();
  const appData = process.env.APPDATA ?? path.join(home, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local");
  if (provider === "claude") {
    const fixed = [path.join(home, ".local", "bin", "claude.exe"), path.join(appData, "npm", "claude.cmd")];
    return fixed.find((p) => fs.existsSync(p)) ?? onPath(["claude.exe", "claude.cmd"]);
  }
  // The Codex desktop app keeps several versions side by side: the newest one wins.
  const found: { p: string; t: number }[] = [];
  const bin = path.join(local, "OpenAI", "Codex", "bin");
  for (const p of [path.join(bin, "codex.exe"), ...safeList(bin).map((d) => path.join(bin, d, "codex.exe"))]) {
    try {
      found.push({ p, t: fs.statSync(p).mtimeMs });
    } catch {
      /* not there */
    }
  }
  found.sort((a, b) => b.t - a.t);
  return onPath(["codex.exe", "codex.cmd"]) ?? found[0]?.p ?? null;
}

function safeList(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

/** .cmd files need cmd.exe. Every argument we pass is our own fixed text or a file path. */
function launch(tool: string, args: string[], cwd: string): ChildProcess {
  const opts = { cwd, env: cleanEnv(), windowsHide: true } as const;
  if (/\.(cmd|bat)$/i.test(tool)) {
    const line = [tool, ...args].map((a) => `"${a.replace(/"/g, '""')}"`).join(" ");
    return spawn("cmd.exe", ["/d", "/s", "/c", `"${line}"`], { ...opts, windowsVerbatimArguments: true });
  }
  return spawn(tool, args, opts);
}

function capture(tool: string, args: string[], cwd: string, ms = 20_000): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    let out = "";
    let child: ChildProcess;
    try {
      child = launch(tool, args, cwd);
    } catch (e) {
      return resolve({ code: 1, out: String(e) });
    }
    const timer = setTimeout(() => kill(child), ms);
    child.stdout?.on("data", (d) => (out += d));
    child.stderr?.on("data", (d) => (out += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: 1, out: String(e) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
    child.stdin?.end();
  });
}

export async function status(provider: Provider, custom: string | undefined, workDir: string): Promise<AiStatus> {
  const tool = findTool(provider, custom);
  const name = provider === "claude" ? "Claude Code" : "OpenAI Codex";
  if (!tool) return { provider, found: false, path: null, version: null, signedIn: false, detail: `${name} is not installed on this computer.` };
  const [v, a] = await Promise.all([
    capture(tool, ["--version"], workDir),
    capture(tool, provider === "claude" ? ["auth", "status"] : ["-c", 'service_tier="fast"', "login", "status"], workDir),
  ]);
  const signedIn = provider === "claude" ? /"loggedIn":\s*true/.test(a.out) : a.code === 0 && /logged in/i.test(a.out) && !/not logged in/i.test(a.out);
  return {
    provider,
    found: true,
    path: tool,
    version: v.out.match(/\d+\.\d+\.\d+[^\s)]*/)?.[0] ?? null,
    signedIn,
    detail: signedIn ? "Connected." : `Not signed in. Open a terminal and run ${provider === "claude" ? "claude auth login" : "codex login"}, then check again.`,
  };
}

function kill(child: ChildProcess) {
  if (child.pid && process.platform === "win32") execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }, () => {});
  else child.kill();
}

export function cancel(id: string) {
  const job = jobs.get(id);
  if (!job) return;
  job.cancelled = true;
  kill(job.child);
}

export function cancelAll(prefix = "") {
  for (const id of jobs.keys()) if (id.startsWith(prefix)) cancel(id);
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "a web page";
  }
};
const short = (s: string, n = 80) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Pull the JSON object out of an answer that may have words around it. */
export function parseAnswer(text: string): unknown {
  const tryParse = (s: string) => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === "object" ? v : undefined;
    } catch {
      return undefined;
    }
  };
  return tryParse(text) ?? tryParse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) ?? { content: text.trim(), edits: [], note: "", sources: [] };
}

export function run(req: AiRequest, custom: string | undefined, workRoot: string, emit: (e: AiEvent) => void) {
  const { id } = req;
  const name = req.provider === "claude" ? "Claude" : "Codex";
  const tool = findTool(req.provider, custom);
  if (!tool) {
    emit({ id, type: "error", message: `${name} is not installed on this computer. Choose your AI in the AI tab.` });
    return;
  }
  const dir = path.join(workRoot, id.replace(/[^\w-]/g, "_"));
  fs.mkdirSync(dir, { recursive: true });
  const sys = path.join(dir, "system.txt");
  const schema = path.join(dir, "schema.json");
  fs.writeFileSync(sys, req.system);
  fs.writeFileSync(schema, JSON.stringify(req.schema));

  let args: string[];
  let stdin = req.prompt;
  if (req.provider === "claude") {
    const tools = [...(req.web ? ["WebSearch", "WebFetch"] : []), ...(req.readDir ? ["Read", "Glob", "Grep"] : [])].join(",");
    args = [
      "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
      "--tools", tools, "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence",
      "--permission-prompts", "none", "--system-prompt-file", sys, "--json-schema", JSON.stringify(req.schema),
    ];
    if (tools) args.push("--allowedTools", tools);
    if (req.model) args.push("--model", req.model);
    if (req.effort) args.push("--effort", req.effort);
    if (req.readDir) args.push("--add-dir", req.readDir);
  } else {
    // The user's config.toml is left out: one line this version does not know stops the tool.
    args = [
      "exec", "--skip-git-repo-check", "--ephemeral", "--ignore-user-config", "--ignore-rules", "-s", "read-only", "--json",
      "-c", `web_search="${req.web ? "live" : "disabled"}"`, "--output-schema", schema,
    ];
    if (req.model) args.push("-m", req.model);
    if (req.effort) args.push("-c", `model_reasoning_effort="${req.effort}"`);
    // It writes; it does not run programs. (On Windows its shell is refused even for reading a file.)
    for (const f of ["shell_tool", "unified_exec", "apps", "plugins", "browser_use", "computer_use"]) args.push("-c", `features.${f}=false`);
    args.push("-");
    stdin = `${req.system}\n\n${req.prompt}`;
  }

  let child: ChildProcess;
  try {
    child = launch(tool, args, dir);
  } catch (e) {
    emit({ id, type: "error", message: `${name} did not start.`, detail: String(e) });
    return;
  }
  const job = { child, cancelled: false };
  jobs.set(id, job);
  let finished = false;
  let timedOut = false;
  let stderr = "";
  let answer = "";
  let written = 0;
  const activity = (text: string) => emit({ id, type: "activity", text });
  const finish = (e: AiEvent) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    jobs.delete(id);
    fs.rm(dir, { recursive: true, force: true }, () => {});
    emit(e);
  };
  const fail = (detail: string) => finish({ id, type: "error", message: explain(name, detail), detail: short(detail.trim(), 600) });
  const timer = setTimeout(() => {
    timedOut = true;
    kill(child);
  }, TIMEOUT_MS);

  const onLine = (line: string) => {
    let m: any;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (req.provider === "claude") {
      if (m.type === "stream_event") {
        const ev = m.event;
        if (ev?.type === "content_block_start" && ev.content_block?.type === "thinking") activity("Thinking…");
        if (ev?.type === "content_block_start" && ev.content_block?.type === "text") activity("Writing…");
        if (ev?.type === "content_block_start" && ev.content_block?.name === "StructuredOutput") activity("Writing…");
        if (ev?.type === "content_block_delta" && ev.delta?.partial_json) {
          const before = written;
          written += ev.delta.partial_json.length;
          if (Math.floor(written / 400) !== Math.floor(before / 400)) activity("Writing…");
        }
      } else if (m.type === "assistant") {
        for (const c of m.message?.content ?? []) {
          if (c.type !== "tool_use") continue;
          if (c.name === "WebSearch") activity(`Searching the web: ${short(String(c.input?.query ?? ""))}`);
          else if (c.name === "WebFetch") activity(`Reading ${host(String(c.input?.url ?? ""))}…`);
          else if (c.name === "Read") activity(`Reading ${path.basename(String(c.input?.file_path ?? "a file"))}…`);
          else if (c.name === "Glob" || c.name === "Grep") activity("Looking through the folder…");
        }
      } else if (m.type === "result") {
        if (m.is_error || (m.subtype && m.subtype !== "success")) fail(String(m.result ?? m.errors?.join?.("\n") ?? m.subtype ?? "error"));
        else finish({ id, type: "done", result: m.structured_output ?? parseAnswer(String(m.result ?? "")) });
      }
      return;
    }
    const it = m.item;
    if (it?.type === "web_search" || it?.type === "web_search_call") {
      const q = it.query ?? it.action?.query ?? it.action?.url;
      activity(q ? (/^https?:/.test(q) ? `Reading ${host(q)}…` : `Searching the web: ${short(String(q))}`) : "Searching the web…");
    } else if (it?.type === "reasoning") activity("Thinking…");
    else if (it?.type === "command_execution") activity("Looking through the folder…");
    else if (it?.type === "agent_message" && m.type === "item.completed") {
      answer = String(it.text ?? "");
      activity("Writing…");
    }
    if (m.type === "turn.completed") {
      if (answer) finish({ id, type: "done", result: parseAnswer(answer) });
      else fail("The answer was empty.");
    }
    if (m.type === "turn.failed") fail(String(m.error?.message ?? "failed"));
  };

  let buf = "";
  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (d: string) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      onLine(buf.slice(0, i));
      buf = buf.slice(i + 1);
    }
  });
  child.stderr?.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
  child.on("error", (e) => fail(String(e)));
  child.on("close", (code) => {
    if (buf.trim()) onLine(buf);
    if (finished) return;
    if (job.cancelled) finish({ id, type: "error", message: "Stopped." });
    else if (timedOut) finish({ id, type: "error", message: `${name} took longer than 10 minutes, so it was stopped.` });
    else fail(stderr || `${name} ended without an answer (code ${code}).`);
  });
  child.stdin?.on("error", () => {});
  child.stdin?.end(stdin, "utf8");
  activity(`Asking ${name}…`);
}

function explain(name: string, detail: string): string {
  if (/not logged in|log ?in|unauthori[sz]ed|401|authenticat/i.test(detail)) return `${name} is not signed in. Sign in from the AI tab, then try again.`;
  if (/rate.?limit|usage limit|quota|429/i.test(detail)) return `${name} has reached its usage limit. Try again later, or switch to the other AI.`;
  if (/overloaded|529|503|502/i.test(detail)) return `${name} is busy right now. Try again in a minute.`;
  if (/ENOTFOUND|network|ECONN|fetch failed|offline/i.test(detail)) return `${name} could not be reached. Check the internet connection.`;
  if (/model/i.test(detail) && /not (found|supported|exist)|invalid|unknown/i.test(detail)) return `${name} does not offer the chosen model. Pick another in the AI tab.`;
  return `${name} could not finish this.`;
}
