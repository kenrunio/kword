// Which languages the spelling is checked in, and the dictionaries that can be downloaded.
import { useEffect, useState } from "react";
import { app, call, closeDialog, openDialog, useApp } from "../app/state";
import { LANGS, langOf, type Lang } from "../spell/langs";
import { addLanguage, mb, removeLanguage, useLanguage } from "../spell/spell";
import { Btn, Dialog } from "./dialog";
import type { MenuItem } from "./popup";

const have = () => call("dictHave") as Promise<string[]>;
export async function languageMenu(): Promise<MenuItem[]> {
  const on = app().settings.spellLangs;
  return [...(await have()).map((id): MenuItem => ({ label: langOf(id)!.name, checked: on.includes(id), run: () => useLanguage(id, !on.includes(id)) })), { type: "separator" }, { label: "More languages…", run: () => openDialog("languages") }];
}
export function Languages() {
  const on = useApp((s) => s.settings.spellLangs);
  const busy = useApp((s) => s.fetching);
  const [got, setGot] = useState<string[]>(["en-US", "en-GB"]);
  const [find, setFind] = useState("");
  const [error, setError] = useState("");
  const look = () => void have().then(setGot);
  useEffect(look, [busy.length]);
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const hit = (l: Lang) => fold(`${l.name} ${l.own}`).includes(fold(find.trim()));
  const mine = LANGS.filter((l) => got.includes(l.id) && hit(l));
  const more = LANGS.filter((l) => !got.includes(l.id) && hit(l));
  const get = (l: Lang) => (setError(""), void addLanguage(l.id).catch((e) => setError(String(e.message ?? e))));
  const name = (l: Lang) => <><b>{l.name}</b>{l.own !== l.name && !l.id.startsWith("en") && <bdi className="muted">{l.own}</bdi>}</>;
  return (
    <Dialog title="Spelling Languages" width={560} onOk={closeDialog} buttons={<Btn primary onClick={closeDialog}>Close</Btn>}>
      <p className="muted">Every language that is ticked is checked, so a document can mix them. A word is right if it is in any ticked dictionary of its alphabet.</p>
      <input className="lang-find" type="search" placeholder="Find a language" aria-label="Find a language" value={find} onChange={(e) => setFind(e.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="listbox langs">
        {mine.length > 0 && <div className="lang-head">On this computer</div>}
        {mine.map((l) => (
          <div key={l.id} className="lang">
            <label><input type="checkbox" checked={on.includes(l.id)} onChange={(e) => useLanguage(l.id, e.target.checked)} />{name(l)}</label>
            {l.get ? <Btn onClick={() => void removeLanguage(l.id).then(look)} title={`Take the ${l.name} dictionary off this computer`}>Remove</Btn> : <span className="muted">Built in</span>}
          </div>
        ))}
        {more.length > 0 && <div className="lang-head">To download</div>}
        {more.map((l) => (
          <div key={l.id} className="lang">
            <span>{name(l)}</span>
            <small className="muted" title={`Licence: ${l.licence}`}>{mb(l)}</small>
            <Btn disabled={busy.includes(l.id)} onClick={() => get(l)} title={`Download the ${l.name} dictionary\nLicence: ${l.licence}`}>{busy.includes(l.id) ? "Downloading…" : "Download"}</Btn>
          </div>
        ))}
        {!mine.length && !more.length && <p className="empty">No language matches “{find}”.</p>}
      </div>
      <p className="muted">Dictionaries come from the open Hunspell collection and stay on this computer. For grammar, select text and choose Proofread on the AI tab: it works in any language.</p>
    </Dialog>
  );
}
