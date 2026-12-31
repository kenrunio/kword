# How Kword works

## Parts

| Where | What |
| --- | --- |
| `electron/main.ts` | windows, files, recovery copies, printing, settings |
| `electron/ai.ts` | finds and runs Claude Code or Codex, reads its progress |
| `src/ui` | ribbon, dialogs, panes, keys |
| `src/app` | state, commands, files, what happens after a key |
| `src/ai` | finding `{ }`, the prompt and answer format, putting answers in |
| `src/doc` | changes to the document's XML, blank document, Markdown |
| `src/engine` | tracked changes and comments, charts, AutoCorrect |
| `src/spell` | spelling |

## An instruction

1. A typed `}` that closes a `{` starts it. Opening, pasting and undoing never do.
2. The document goes to the AI as numbered paragraphs, with the instruction marked.
3. The answer is JSON: the text for that place, edits to other paragraphs, charts, pictures, sources.
4. The instruction is looked up again, since you may have typed meanwhile. If you changed it, the answer is
   dropped and the pane says so. Otherwise the answer goes in and your caret stays with your text.
   Instructions are found by their closed braces, so one still being typed hides no other.
5. Up to five run at once; more wait their turn. One answer never replaces words that belong to another instruction.
   An instruction inside a longer one becomes part of it. If an answer can't be put in, the text goes back to what it was. Changes elsewhere in the document are listed under the job.

## Rules learnt the hard way

- `getParagraphs()` also returns headers, footers and notes. For the text use `bodyParagraphs()`.
- `replaceDocument` (`src/doc/surgery.ts`) is one undo step, but is refused while tracking changes.
- insertChart, insertImage, toggleList, insertHyperlink and replaceDocument refuse undo groups, so some answers
  take several undo steps. The job counts them and its Undo button takes back all of them.
- Typed keys reach the text a moment late. Call `flushPendingInput()` before reading the caret, or it is put back wrongly.
- insertImage fails if anything changes while it loads: wait for a pause, hold the keys, type them after (`held`, `replay`).
- Text taken out across paragraphs: whole paragraphs leave the *last* one's id; begun inside one, the two ends stay apart.
- Never put the caret past the end of a line: the editor then ignores keys without saying so.
- `Requires="wps"` needs `xmlns:wps` on the same element, or the file does not open.
- New bar charts are saved with an axis from zero. Word would otherwise cut the axis.
- Printing paints its own copy of the pages and must be handed the pictures' bytes.

## Charts (`src/engine`)

- **Word charts** (`chart.ts`): real chart parts. The engine writes 16 types and draws none; this paints them on the page.
- **Designed charts** (`designs.ts`): figures in (`Spec`), SVG out, no editor or window. To add one, add an entry to `DESIGNS`:
  the menu, the dialog and the AI's instructions are made from it. Its `hint` is what the user and the AI read.
- `picchart.ts` draws a `Spec` as a PNG at three times its size; `chartpng.ts` keeps the figures in an `iTXt` chunk of that
  PNG. Word 365 leaves the chunk alone when it saves (checked). If a program recompresses the picture, it stays a picture.
- Colours and font are the document's when the chart is drawn. A later theme change does not repaint it: choose Colours again.
- Two measures of different scale go in two plots, one above the other, never on two axes. A negative bar's figure needs
  room of its own above the names (`Pen.base`).
- In a Markdown file a chart becomes a table of its figures.
- `node tests/chartsheet.mjs <folder> [figures.json]` draws them all on sheets to look at.

## The Design tab (`src/doc/design.ts`)

- A theme changes the theme part, then `resync` updates the plain colours stated beside the theme's names.
- A document format rewrites Title, Subtitle, Heading 1 to 6 and the quotes, found by Word's style names since
  a Hebrew Word gives them other ids. Numbering, reading direction and Hebrew fonts stay.
- Text size and spacing go in the document defaults, never in Normal: Normal would override tables' tight spacing.
- A page layout covers every section. With columns, a title or cover page gets a section of its own, one column wide.
- Text formatted by hand keeps its look, as in Word.
- The formats are in `formats.ts`. One with a `theme` puts that on first (`settings.styleOwn`). `number` numbers the headings
  with a list named `AIWriterHeadings`; the next format takes only that list off, never the document's own numbers.

## Shapes (`src/doc/shapes.ts`, `src/ui/drawing.ts`)

- Most are Word's by name (`prst`), so Word can reshape them. Some curves have a `path` of ours, in a box of 1000 by 1000.
  The menu draws both from the outlines the page uses.
- The engine draws a curve in few steps, so `finer` cuts each one in three.
- Drawing is a layer over the page. Its dots must not take the mouse: a double-click on one of them is lost.
- A selected shape leaves no caret, so `insertShape` looks up the paragraph it hangs on.

## Spelling (`src/spell`)

- Hunspell itself, compiled to WebAssembly, in a worker. nspell, used before, runs out of memory on Hebrew.
- `langs.ts` lists the languages with the version, size and SHA-256 of each file. The main process downloads them from
  jsDelivr, keeps only what matches, and checks again on reading. They live in the settings folder, `dictionaries`.
- The dictionaries have licences of their own, some of them GPL or AGPL. That is why only English comes with the program.
- A word is looked up in the dictionaries of its own alphabet. With none switched on it is not marked.
- To move to newer dictionaries, change version, size and checksum together.

## Markdown (`src/doc/mddoc.ts`, `mdstyle.ts`, `keep.ts`, `markdown.ts`)
- Opening builds the document's XML directly, then `dress()` puts on the chosen style. The style is never written to the
  file and changing it is no edit. The default is `settings.mdStyle`; a file given its own look keeps it (`mdLooks`).
- Saving compares three texts: the file, what this app would write for the document as opened, and what it would write now
  (`weave`). Pieces that did not change go back byte for byte, with their own line breaks, bullets and hidden HTML.
- What the file already pointed to (pictures) stays as written. What was added and has no place in Markdown is counted
  (`Lost`) and asked about, once for the same losses. A style must therefore not write colours or sizes into document.xml.

## PDF (`src/doc/pdf.ts`, `pdfpage.ts`)
- pdf.js says what is drawn; `pdfpage.ts` reads lines, tables, lists, columns and figures from the positions; `pdf.ts` writes
  the document. Things beside each other become a table without lines. Figures are drawn from the page as pictures.
- Hebrew comes as it looks, not as typed: numbers and brackets are turned (`turn`), old Hebrew codes are repaired.
- Letters under other codes are read where the code is known (`decode`: Arial glyph numbers, old Hebrew). Shuffled letters cannot be: the page opens as a picture and says so.
- Fonts that hide their name are read from the font file; fonts that hide that they are bold are measured against the real one.
- Word's own PDF conversion was tried and dropped: it stops at a hidden question.
- The pages for paper and PDF ask for fonts by their own names, so fonts this app supplies are also registered under them.

## Undo (`src/app/undo.ts`)

The editor keeps its own steps; ours gives them names and binds an AI answer's many steps into one. A state is known by the identity of the editor's part objects, which undo and redo hand back unchanged, except for a list's definition, which it leaves behind. If the walk back does not meet the state it is looking for, it returns to where it was and takes one step only.

## Compare (`src/doc/compare.ts`)

Works on the two files, not the editor. Changes already tracked in either count as accepted. The rule every test holds it to: accepting all gives the revised text, rejecting all gives the original.

## Mail merge (`src/doc/list.ts`, `merge.ts`, `html.ts`; `src/app/merging.ts`; `src/ui/mailings.tsx`)

- Fields are written as Word writes them (`MERGEFIELD First_Name`, line breaks in an address block as breaks), so either program can run the merge.
- The editor counts a field as one character: `surgery.ts` does the same (`pieces`).
- The editor draws a Hebrew field of several lines wrongly, so a preview spreads it over extra fields marked `AIWPREVIEW`. `plain()` takes them out of everything saved or merged.
- The list belonging to a document is remembered in the settings, by the document's path.
- E-mails go through Outlook, because Classic Mail's MAPI opens a window for each message.

## Fonts

Installed fonts first, then the ones Word 365 has downloaded for itself (`electron/officefonts.ts`), then the packaged look-alikes. Without the second, Aptos documents break in other places than in Word.

## Safety

- The interface is sandboxed and loads only from `app://ui`.
- The AI gets no tools except web search, and reading files beside the document when that is
  turned on (Claude only: Codex on Windows refuses to read files, so its shell is off).
- Unsaved work is copied every 8 seconds and offered after a crash.
