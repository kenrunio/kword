// E-mail goes through the user's own mail program: a new message with the document attached (the way
// Word's own button does it), and mail merges through Outlook. No address or password is kept here.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const safe = (n: string) => n.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 120) || "Document.docx";

/** Run a script; its data goes in as a file, never as part of the script's text. */
function powershell(script: string, data: string, timeout: number): Promise<{ code: number; out: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { windowsHide: true, env: { ...process.env, AIW_DATA: data } });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", () => {});
    const t = timeout ? setTimeout(() => p.kill(), timeout) : null;
    p.on("error", reject);
    p.on("close", (code) => {
      if (t) clearTimeout(t);
      resolve({ code: code ?? -1, out: out.trim() });
    });
  });
}

const MAPI = String.raw`
$d = Get-Content -LiteralPath $env:AIW_DATA -Raw -Encoding UTF8 | ConvertFrom-Json
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public class MapiFile { public int reserved; public int flags; public int position; public string path; public string name; public IntPtr type; }
[StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public class MapiMsg { public int reserved; public string subject; public string text; public string type; public string date; public string conv; public int flags; public IntPtr from; public int recips; public IntPtr recipList; public int files; public IntPtr fileList; }
public static class Mapi {
  [DllImport(@"DLL", CharSet=CharSet.Unicode)] static extern int MAPISendMailW(IntPtr s, IntPtr w, MapiMsg m, int f, int r);
  public static int Send(string subject, string file, string name) {
    var a = new MapiFile { position = -1, path = file, name = name };
    IntPtr p = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(MapiFile)));
    Marshal.StructureToPtr(a, p, false);
    return MAPISendMailW(IntPtr.Zero, IntPtr.Zero, new MapiMsg { subject = subject, text = "", files = 1, fileList = p }, 1 | 8, 0);
  }
}
'@
$r = [Mapi]::Send($d.subject, $d.file, $d.name)
Write-Output "MAPI $r"
`;
const work = () => {
  const dir = path.join(os.tmpdir(), `aiw-mail-${crypto.randomUUID()}`);
  fs.mkdirSync(dir);
  return dir;
};
/** Opens a new message with the file attached. Resolves once the mail program has taken it (or after a few seconds: Outlook only answers when its window is closed). */
export async function compose(name: string, bytes: Uint8Array): Promise<void> {
  const dir = work();
  const file = path.join(dir, safe(name));
  fs.writeFileSync(file, bytes);
  const data = path.join(dir, "message.json");
  fs.writeFileSync(data, JSON.stringify({ subject: path.basename(name, path.extname(name)), file, name: safe(name) }));
  // tests point this at a stand-in, so that no mail program opens
  const dll = (process.env.AIWRITER_TEST && process.env.AIWRITER_MAPI) || "mapi32.dll";
  if (process.env.AIWRITER_TEST && !process.env.AIWRITER_MAPI) return;
  const run = powershell(MAPI.replace("DLL", dll), data, 0).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = await Promise.race([run, new Promise<null>((q) => setTimeout(() => q(null), 8000))]);
  // 0: taken; 1: the user closed the message
  if (r && !/MAPI [01]$/.test(r.out)) throw new Error("Your mail program could not be opened. Check that Windows has a default e-mail program, or save the document and attach it yourself.");
}

export interface Message {
  to: string;
  subject: string;
  html: string;
  images?: { cid: string; name: string; bytes: Uint8Array }[];
  /** Sent as an attachment instead of in the message. */
  file?: { name: string; bytes: Uint8Array };
}
const OUTLOOK = String.raw`
$ErrorActionPreference = 'Stop'
$d = Get-Content -LiteralPath $env:AIW_DATA -Raw -Encoding UTF8 | ConvertFrom-Json
try { $o = New-Object -ComObject Outlook.Application } catch { Write-Output 'NOOUTLOOK'; exit 3 }
$n = 0
foreach ($m in $d.messages) {
  try {
    $i = $o.CreateItem(0)
    $i.To = $m.to; $i.Subject = $m.subject
    if ($m.file) { [void]$i.Attachments.Add($m.file) }
    foreach ($g in @($m.images)) { if ($g) { $a = $i.Attachments.Add($g.path); $a.PropertyAccessor.SetProperty('http://schemas.microsoft.com/mapi/proptag/0x3712001F', $g.cid) } }
    if ($m.html) { $i.HTMLBody = $m.html }
    if ($d.how -eq 'send') { $i.Send() } else { $i.Save() }
    $n++
  } catch { Write-Output ('FAILED ' + $m.to + ' ' + $_.Exception.Message) }
}
Write-Output "DONE $n"
`;
export async function outlook(messages: Message[], how: "draft" | "send"): Promise<{ done: number; failed: string[] }> {
  if (process.env.AIWRITER_TEST) return { done: messages.length, failed: [] };
  const dir = work();
  try {
    const list = messages.map((m, i) => {
      let file: string | undefined;
      if (m.file) {
        fs.mkdirSync(path.join(dir, String(i)));
        fs.writeFileSync((file = path.join(dir, String(i), safe(m.file.name))), m.file.bytes);
      }
      const images = (m.images ?? []).map((g, k) => {
        const at = path.join(dir, `${i}-${k}`);
        fs.mkdirSync(at);
        fs.writeFileSync(path.join(at, safe(g.name)), g.bytes);
        return { cid: g.cid, path: path.join(at, safe(g.name)) };
      });
      return { to: m.to, subject: m.subject, html: m.html, file, images };
    });
    const data = path.join(dir, "messages.json");
    fs.writeFileSync(data, JSON.stringify({ how, messages: list }));
    const r = await powershell(OUTLOOK, data, 0);
    if (/NOOUTLOOK/.test(r.out)) throw new Error("Outlook could not be started, so no messages were made. E-mail merges need Outlook on this computer.");
    const done = r.out.match(/DONE (\d+)/);
    const failed = r.out.split(/\r?\n/).filter((l) => l.startsWith("FAILED ")).map((l) => l.slice(7));
    if (!done) throw new Error("Outlook stopped part way. Look in its Drafts and Sent Items before trying again.");
    return { done: Number(done[1]), failed };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
