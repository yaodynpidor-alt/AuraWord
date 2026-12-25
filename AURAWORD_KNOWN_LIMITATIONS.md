# AuraWord Known Limitations

Date: 2026-12-25
Rule: anything listed here is **not** claimed as working. If a limitation is
fixed, remove it here and cite the test/check that proves it.

## Environment blockers (verification, not code)

1. **No Rust compilation has happened yet.** The authoring sandbox has no
   `rustc`/`cargo`/`rustup`, and the toolchain cannot be downloaded from the
   permitted hosts. `cargo fmt/check/test/clippy` and the Windows `.exe`
   build are therefore *unexecuted*. The code was written std-only and
   conservatively, but first-compile fixes (especially in the Win32 FFI
   shell) are expected.
2. **Rust-generated DOCX files have not been opened in Microsoft Word or
   LibreOffice.** Structural correctness is covered by unit/integration
   tests (including byte-preservation of unknown parts), not by a real Word
   open. Do not claim Word compatibility beyond "structurally valid OOXML
   per our own reader" until P0 manual checks (test plan §3) are done.

## Desktop shell (`auraword-desktop`) — v0 scope

3. **Keyboard-only editing.** Mouse click-to-caret, drag selection, and
   double-click word selection are not implemented yet. Caret starts at the
   first paragraph; arrows/typing move it.
4. **No file dialogs.** Open = path from command line or `document.docx`
   next to the executable / in the working directory (Ctrl+O). Save As does
   not exist; Ctrl+S writes the opened path or `./document.docx`.
5. **No Ribbon/Backstage/rulers/status bar yet.** The window has the
   standard Windows frame (min/max/close) and a title bar showing the
   document name and dirty `*`. Tabbed UI, panels, and zoom are P0/P1 work.
6. **No print or PDF.** Printing/PDF export is planned (P1) behind the
   layout engine; today Ctrl+P does nothing (it is not shown as a feature).
7. **IME**: committed composition strings (`GCS_RESULTSTR`) are inserted;
   the in-progress composition preview window is not drawn.
8. **Pages render stacked** in one scroll-less surface (no scrollbar);
   very long documents require scrolling via window size (P0/P1).
9. **Text metrics are approximate** (`ApproxMeasurer`); on-screen line
   breaks will differ slightly from Word until DirectWrite measurement is
   bound behind the `Measurer` trait.

## Document model & editing

10. **Nested tables flatten** on import (cell paragraphs are collected
    recursively); the inner grid is not represented.
11. **Lists/numbering are preserved but not modeled.** `numbering.xml` and
    list properties survive byte-for-byte; list paragraphs render as plain
    text with their style names. Editing list numbering is future work.
12. **Track Changes granularity is paragraph-level.** Insertions/deletions
    are stamped on whole paragraphs and exported as one `w:ins`/`w:del`
    range each. Formatting-only changes, paragraph merges/splits, and
    paste-originated revisions are not tracked the way Word tracks them.
    Accept/reject operates per paragraph.
13. **Comment ranges** close at the next `CommentMark` or at paragraph end
    on export; overlapping/nested Word comment ranges simplify. Reply
    threading and resolved state come from `commentsExtended.xml`, which is
    preserved as a part but whose flags are not reflected in the model.
14. **Header types**: only one (default) header/footer story per section is
    modeled. First-page and even-page variants are not preserved as
    distinct editable stories (their parts are content-typed and rel-kept
    only if also the default; otherwise they can be lost on save — treat
    documents using them as "open in web app or Word" until fixed).
15. **Section breaks without a paragraph anchor** (malformed input) collapse
    to the final section at export.
16. **Field coverage**: PAGE/NUMPAGES/TOC/HYPERLINK/custom simple fields and
    complex fields with begin/separate/end are mapped; SEQ/REF/PAGEREF and
    nested fields degrade to their cached placeholder text.
17. **`settings.xml` is regenerated**, not preserved: compatibility/rsid and
    other settings from import are dropped (trackRevisions is carried).
    Word opens the result, but settings-level fidelity is lossy.
18. **SmartArt layout engines** (quick styles, layout definitions in
    `diagrams/layout*.xml`) are preserved as parts; the visible rendering
    depends on Word re-laying-out from `data*.xml`, which we regenerate
    only minimally for newly created diagrams.
19. **Chart embedded workbooks** (`embeddings/*.xlsx` for charts) are
    preserved as parts when imported, but the rel wiring for generated
    charts does not create a new workbook; Word regenerates/repairs chart
    caches from `c:numCache`/`c:strCache` we emit.
20. **No macros/VBA execution or preservation claim beyond part storage.**
    `.docm` packages open as documents; macro projects (`vbaProject.bin`)
    are preserved verbatim and inert — never executed.
21. **No coauthoring/cloud.** Single-user local files only. The web app's
    server collaboration is not part of the desktop product.

## Web application (legacy reference)

22. The web app's DOCX path is HTML/token based; features listed in
    `AURAWORD_WORD_PARITY_2026.md` (paragraph-scoped tracking approximations,
    SVG chart/diagram stand-ins, browser-print PDF) carry the limitations
    documented there. The Rust importer/exporter supersedes that mechanism
    but has not yet reached full UI parity — see `AURAWORD_FEATURE_MATRIX.md`.
23. Web lint is not clean (pre-existing React/hooks findings in
    `AuraWord.tsx`); build/typecheck/tests pass. Not addressed in this pass.
24. Generated DOCX from the web path has not been verified in Microsoft
    Word either (same sandbox constraint).

## Explicit non-goals until proven otherwise

- "100% Word parity" — not claimed anywhere; see the feature matrix status
  column for per-feature truth.
- Pixel-perfect layout identical to Word — the measurer is approximate by
  design at this stage.
