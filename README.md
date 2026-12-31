# Kword

A word processor that looks and works like Word 2007 and writes together with your AI. Write what you
want in curly braces, anywhere in the text:

> Orvane expects 2027 revenue of {check Orvane's revenue guidance for 2027}.

The AI starts when you type the closing brace, and its answer replaces the instruction so the sentence
reads correctly. It can also add charts, tables and pictures, and change other parts of the document.
You keep typing while it works, and can give it more instructions before the first is answered.

Kword is an independent program. It is not made by, connected with or endorsed by Microsoft; Word, Excel and Outlook
are trademarks of Microsoft.

## Installing it

Windows 10 or 11. Download `Kword <version> setup.exe` from the
[latest release](https://github.com/kenrunio/kword/releases/latest) and run it. It installs for your user only, needs no
administrator rights, and adds Kword to the desktop, the Start menu and "Open with". Word stays the program that opens
.docx files.

- **Windows may warn you.** The installer is not signed yet, so Windows can show "Windows protected your PC". Choose
  More info, then Run anyway.
- **The AI needs its own program.** Kword writes with [Claude Code](https://claude.com/claude-code) or OpenAI's Codex,
  installed and signed in on the same computer. Without one, Kword is still a word processor; only the AI is off.
- **What goes over the web.** With each instruction, the document's text goes to Claude or OpenAI through your own
  signed-in account. A picture the AI finds on the web is downloaded into the document, and a spelling dictionary you
  ask for is downloaded from cdn.jsdelivr.net. Nothing else is sent: Kword has no account, no key and no usage tracking.
- **Updating:** run a newer installer over the old one. Your settings and documents are kept.
- **Removing it:** Windows Settings › Apps › Installed apps › Kword.

## Using it

- **Your AI:** AI tab › Your AI. It uses the Claude Code or Codex program already signed in on this
  computer. There is no key to enter.
- **Files:** Word documents (.docx), Markdown (.md), PDF and plain text; printing.
- **Markdown:** a file opens in a style (Design › Markdown Style; the default is set there or in Options). The style
  is only how it looks here: it is not written to the file, and saving changes only the lines you edited. Pictures,
  colours and the like have no place in Markdown, so saving warns first and offers a Word document.
- **PDF:** opens as an editable document: text, headings, lists, tables and links as such, charts as pictures. Save it
  as Word or as PDF again; replacing the PDF you opened asks first and keeps the original in the backups. Any document can be saved as PDF.
- **Charts (Insert):** 30 designed charts, from ranked bars and waterfalls to project plans, heat maps and key figures, and
  16 plain Word charts. A designed chart is a picture that carries its own figures: it looks the same in Word, in a PDF and
  on paper. Double-click it here to change its figures, words, colours or kind. In Word it is a picture; use a Word chart
  when others must edit the figures there. The AI uses both.
- **Shapes (Insert):** 161, from lines, curves and arrows to flowcharts, banners and callouts, and three tools to draw a
  curve, a freeform or a scribble on the page. Double-click a closed shape to write in it. Word opens them all as its own shapes.
- **Design tab:** themes, document formats, paragraph spacing and page layouts, for the whole document. The 76 formats are
  under tabs by kind (Reports, Formal, Business and so on). Most bring colours and fonts of their own; untick the box below
  them to keep the document's. Contracts, policies, theses and the like number their headings.
- **Spelling (Review › Languages):** English is built in; 53 other languages, Hebrew among them, are downloaded when you ask.
  All the ticked ones are checked together, so a document can mix them. For grammar, use Proofread on the AI tab, in any language.
- **Undo:** one Ctrl+Z takes back one whole answer, as does Undo in the AI pane. The arrow beside the Undo button lists the steps.
- **Mail merge (Mailings):** letters, labels, envelopes, a directory or e-mails, from an Excel, CSV or typed list. The fields are Word's own. E-mails are made in Outlook, as drafts unless you choose to send.
- **Compare (Review):** two versions of a document become one with tracked changes; the two are not touched.
- **The bar at the top:** Open, Save, Save As, E-mail, Print Preview, Undo, Redo. Its last arrow adds or removes buttons.
- **AI tab:** turn live instructions off, run all of them, show AI text as tracked changes, allow or stop
  web search, let the AI read files beside the document (Claude only, off to begin with).
- **What is sent:** the document's text goes to Claude or OpenAI with each instruction.

## Not in it

A PDF is laid out afresh when it opens, so brochures, slides and forms can move about. A scan opens as pictures of its pages: the words in it can't be edited. PDFs with a password don't open.
Old .doc files, SmartArt, WordArt, citations, the index and macros.
A page number in an old-style frame takes a header line of its own, so such a document can run a few pages longer than in Word.
Line numbers are saved in the file but not drawn on screen.

## Working on it

```powershell
npm run setup      # dependencies, in C:\dev\ai_writer_build (outside Google Drive)
npm start          # build and run
npm test           # unit tests
npm run e2e        # drives the built app like a person would, with a stand-in AI
npm run release    # installer, in release (a link to C:\dev\ai_writer_build\release)
```

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org). (Applied for; until it is granted the installer is not signed.)

- The installer is built on GitHub from the code in this repository, by the
  [Build installer](https://github.com/kenrunio/kword/actions/workflows/build.yml) workflow.
- Committers, reviewers and approvers: [kenrunio](https://github.com/kenrunio), the project's owner.
- Privacy: this program will not transfer any information to other networked systems unless specifically requested by
  the user or the person installing or operating it. "What goes over the web", above, lists what it sends when asked.

## Licence

Kword is open source under the [MIT licence](LICENSE). The software it is built on is listed in
[THIRD_PARTY.md](THIRD_PARTY.md).
