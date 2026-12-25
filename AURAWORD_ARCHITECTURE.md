> **Historical Rust reference.** The detailed Rust architecture remains preserved
> below. The approved C++20 native transition is documented in
> [`native/ARCHITECTURE.md`](native/ARCHITECTURE.md) and
> [`native/MIGRATION_PLAN.md`](native/MIGRATION_PLAN.md).

# AuraWord Architecture

Date: 2026-12-25
Companion docs: `AURAWORD_REPAIR_PLAN.md`, `AURAWORD_TEST_PLAN.md`,
`AURAWORD_KNOWN_LIMITATIONS.md`, `AURAWORD_FEATURE_MATRIX.md`.

## 1. Product shape

AuraWord is becoming a **native Windows desktop application with a Rust
core**. The existing Next.js web application remains in the repository as a
working reference/fallback until feature parity is proven; it is not the
shipping target.

```
┌──────────────────────────────────────────────────────────────┐
│ auraword-desktop  (Win32 shell, FFI — no web view)           │
│  window · message loop · GDI paint · keyboard/IME/mouse      │
│  title bar · status text · (Ribbon/Backstage: P0/P1)         │
├──────────────────────────────────────────────────────────────┤
│ auraword-editor                                              │
│  selection · transactions · undo/redo · Track Changes ops    │
├──────────────────────────────────────────────────────────────┤
│ auraword-layout          auraword-ooxml                      │
│  measure → wrap → paginate    ZIP + XML DOM + DOCX in/out    │
├──────────────────────────────────────────────────────────────┤
│ auraword-model                                               │
│  Document = sections · stories · blocks · inlines · styles   │
│  comments · notes · preserved parts/rels/content-types       │
└──────────────────────────────────────────────────────────────┘
        ▲
        │ preserved during migration (not the target)
   Next.js web app (src/**, package.json)
```

Dependency rule: lower crates never depend on higher ones. `auraword-model`
depends on nothing. `auraword-ooxml` depends only on `auraword-model`.
`auraword-desktop` depends on all four lower crates. The web app is fully
independent and may be removed only after the parity gate in the repair plan.

## 2. `auraword-model` — the source of truth

HTML is **not** the document representation anywhere in the Rust code.

Core types:

- `Document` — title/author, ordered `Vec<Section>`, main `Story`,
  `BTreeMap<style_id, StyleDef>`, comments by id, notes (footnotes/endnotes)
  by id, Track Changes flag, theme name, core properties, plus the
  preservation triple: `preserved_parts` (name → bytes),
  `preserved_rels` (id → (type, target)), `content_types` (part → type).
- `Section` — `PageSetup` (twips), header/footer stories, and
  `ends_at_paragraph` so section-break `sectPr` placement round-trips.
- `Block` = `Paragraph` | `Table { props, rows }`; `TableCell` holds whole
  paragraphs (nested tables currently flatten — see limitations).
- `Inline` = `Text{props}` | `Field` | `Hyperlink` | `FootnoteRef` |
  `EndnoteRef` | `CommentMark` | `Chart(ChartData)` | `Diagram(DiagramData)`
  | `Equation{raw_xml, linear}` | `Image{drawing_xml, part_name, alt}` |
  `Break` | `Tab`.
- Native objects carry both editable data (`ChartData.series`,
  `DiagramData.nodes`, equation linear text) **and** the verbatim raw XML
  fragment from import. Export prefers raw XML when present (exact
  round-trip) and generates DrawingML from editable data otherwise.
- `StyleDef` keeps `raw_body` (verbatim inner style XML) plus decoded fields
  (font/size/color/bold/italic/outline level/type) for UI use.

## 3. `auraword-editor` — editing & history

- `Editor` owns the `Document`, a `Selection` (anchor pair of
  paragraph-id + char offset), author identity, and undo/redo stacks.
- Every mutation is a `Transaction` of `Op`s (`SetParagraph`,
  `InsertParagraph`, `DeleteParagraph`, `SetTrackChanges`) with absolute
  before/after snapshots — undo is therefore exact replay, independent of
  diffing heuristics.
- Operations: insert text (run-splitting preserves neighbor formatting),
  delete selection (intra- and inter-paragraph), split paragraph (Enter),
  char-property application over a range (splits runs into ≤3 segments),
  paragraph-property application, revision accept/reject.
- Track Changes: with the mode on, insert/delete operations stamp a
  `Revision{author, date, inserted}` on affected paragraphs; OOXML export
  wraps their runs in `w:ins`/`w:del` (`w:delText`). This is paragraph-scoped
  granularity (documented limitation vs Word's run-level tracking).

## 4. `auraword-layout` — pagination

- `Measurer` trait abstracts text measurement (twips). The shipped
  `ApproxMeasurer` is a deterministic proportional approximation — no
  platform dependency, stable across machines for tests. Production builds
  will bind DirectWrite behind the same trait; layout algorithms don't change.
- `layout_document`/`layout_story` produce `LayoutPage { lines }` with
  per-line paragraph id, char range, x/y/width/height, alignment.
- Word wrap is greedy with last-space backtracking; inline fields expand to
  placeholder text; hyperlinks lay out as their display text; objects occupy
  a fixed-width unit. Pagination respects content height, `keep_with_next`,
  and table row heights (tallest cell). Widow/orphan control beyond
  keep-with-next is future work.

## 5. `auraword-ooxml` — DOCX engine

Std-only, three modules:

- `zip` — ZIP reader (stored + deflate via a full inflate implementation:
  stored/fixed/dynamic Huffman) and writer (LZ77 + fixed-Huffman deflate,
  CRC-32). Written because external crates cannot be fetched in every build
  environment; the implementation is exercised by round-trip tests.
- `xml` — small DOM parser/serializer for OOXML parts: prolog, comments,
  CDATA, DOCTYPE skip, entities/numeric refs, literal namespace prefixes
  (`w:p` stays `w:p`). Serializer escapes text/attribute values correctly.
- `read` — DOCX → `Document`:
  - resolves the main part via package rels; document rels drive
    styles/comments/footnotes/endnotes/settings/core-properties/headers/
    footers/charts/diagrams lookup;
  - parses paragraphs/runs (properties, hyperlinks, simple + complex fields,
    `w:ins`/`w:del` revisions, comment range starts, footnote refs, OMML,
    drawings → chart/diagram/image inlines);
  - tables incl. gridSpan/vMerge/vAlign; sections incl. paragraph-level
    `sectPr` breaks and per-section header/footer stories;
  - everything not consumed (theme, fontTable, numbering, images, OLE
    embeddings, customXml, unknown parts) lands in `preserved_parts` with
    its rel + content type so export is lossless for those parts.
- `write` — `Document` → DOCX:
  - rebuilds document/styles/comments/footnotes/endnotes/settings/
    headers/footers/charts/diagrams parts from the model;
  - regenerates separators (footnote ids 0/1 reserved), remaps note ids
    away from 0/1 when needed, allocates collision-free `rId`s (skipping
    preserved-rel ids), emits `w:trackRevisions` when enabled;
  - appends preserved parts byte-for-byte and re-declares their content
    types (original type when known, extension inference otherwise);
  - core properties round-trip via `docProps/core.xml`.

Known structural approximations (also in `AURAWORD_KNOWN_LIMITATIONS.md`):
comment ranges close at the next `CommentMark` or paragraph end; only the
`default` header/footer reference per section is modeled (first/even are
read-tolerated but not preserved distinctly); multi-section documents whose
breaks lack paragraph anchors collapse to the final section's setup at
export; `settings.xml` is regenerated minimally (trackRevisions + compat)
so rsid/custom settings from import are not carried over.

## 6. `auraword-desktop` — Windows shell (v0)

Native Win32 via hand-written FFI (`extern "system"` blocks for user32,
gdi32, kernel32, advapi32, imm32) — **no external crates, no web view**.
`#![windows_subsystem = "windows"]` produces a GUI `.exe` (no console).

Implemented in the shell today:

- Window registration/creation with the standard overlapped frame
  (minimize/maximize/close buttons supplied by Windows), message loop,
  `WM_CLOSE` dirty-document confirmation, title-bar document name + ` *`.
- GDI paint of layout output (all pages stacked), caret marker drawn from
  the selection anchor, light/dark colors from
  `HKCU\...\Themes\Personalize\AppsUseLightTheme` (`RegGetValueW`), cached.
- Keyboard editing: printable input via `WM_CHAR`, committed IME strings via
  `WM_IME_COMPOSITION`/`GCS_RESULTSTR` (`ImmGetCompositionStringW`), Enter,
  Backspace, Delete, arrow keys (charwise horizontal, layout-line vertical),
  Ctrl+S save, Ctrl+Z/Ctrl+Y undo/redo, Ctrl+O open.
- DPI: `SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2)`, `WM_DPICHANGED`
  re-layout + font recreation + suggested-rect `SetWindowPos`.
- File association groundwork: an optional path argument opens that DOCX;
  otherwise `document.docx` next to the executable is opened if present;
  saves go to the opened path or `./document.docx`.

Not yet in the shell (P0/P1, tracked in the repair plan): mouse caret
placement/selection, real open/save dialogs, Ribbon/Backstage/rulers/status
bar widgets, print/PDF. The shell code has **not been compiled yet** (no Rust
toolchain in the authoring sandbox); first-compile fixes are expected and
budgeted as P0 step 1.

## 7. Web application (legacy, preserved)

`src/**` (Next.js 16 + React + Drizzle/PostgreSQL) remains buildable and
tested (`npm test` 13/13, typecheck, production build — see the web parity
report). Its token-based DOCX surgery (`docxPrepare`/`docxAugment`) is the
reference behavior the Rust importer was modeled on. Removal criteria and
per-feature transfer explanations live in `AURAWORD_FEATURE_MATRIX.md`.


---

## Addendum 2026-12-25 — target architecture decisions (master prompt Phases A–C)

Research baseline: `WORD_COMPLETE_FEATURE_CATALOG.md` (252 items, DOC-class),
`WORD_RIBBON_AND_DIALOG_CATALOG.md`, `WORD_OPTIONS_CATALOG.md`,
`WORD_SHORTCUTS_CATALOG.md`, `WORD_VISUAL_SPEC.md`. Forward plan:
`AURAWORD_MIGRATION_PLAN.md`.

1. **Command registry** becomes the UI↔core contract: every ribbon/menu/
   accelerator action is a registered command with `can_execute` state
   derived from selection/model; the shell (main.rs) is refactored from
   direct WM_KEYDOWN handling into dispatch. No command → no button.
2. **DirectWrite measurer** (`auraword-layout`, `#[cfg(windows)]` FFI to
   dwrite.dll) behind existing `Measurer` trait; `ApproxMeasurer` retained
   for tests/headless runs. Adds shaping/bidi/grapheme-correct metrics and
   hit-testing for mouse caret. Direct2D replaces GDI TextOut for canvas
   (retained fallback: current GDI path until D2D lands).
3. **OPC package model**: ooxml read/write refactored around an explicit
   package graph (parts + rels + content types) so preservation is
   structural; numbering, header variants (default/first/even), sdt, and
   shape/textbox inlines join the model crate (currently: numbering
   preserved-only, sdt flattened, shapes raw-fallback).
4. **Dependency policy** (prompt §8.5): hand-written ZIP/XML stay until
   first green build + corrupted-input tests; then evaluate `zip` and
   `roxmltree`/`quick-xml` replacements against fuzz/corpus results.
   PDF via evaluated crate or own writer behind layout result.
5. **Module split growth**: desktop modules ribbon/backstage/canvas/
   statusbar/dialogs/theme; editor gains search + clipboard ops;
   storage module (file dialogs, MRU, AutoRecover, atomic save) separate
   from shell window code.
6. **Audit corrections applied** (commit 81f79a1): model Inline variants,
   Section.ends_at_paragraph, Document.preserved_rels restored (were
   lost to same-file parallel-edit races); FieldState unified; desktop
   Measurer call + real registry dark-mode. Workspace still **uncompiled**
   pending a Rust toolchain — see AURAWORD_TEST_PLAN.md.
