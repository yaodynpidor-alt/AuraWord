# AuraWord Migration Plan — C++20 Native Transition

**Date:** 2026-12-25
**Status:** C++20 native Windows direction approved by the user on 2026-12-25;
implementation phases remain open.
**Decision record:** `AURAWORD_ARCHITECTURE_DECISION.md`
**Research and comparison:** `AURAWORD_TECH_RESEARCH.md`,
`AURAWORD_TECH_STACK_COMPARISON.md`
**Current build notes:** `native/README.md`

This is the implementation baseline for the explicitly approved C++20 native
Windows direction. It does not assert that Windows runtime or Word verification
has completed.

## Target structure

```text
native/
  CMakeLists.txt            portable targets + Windows desktop target
  Makefile                  g++ core build/test in the Linux sandbox
  README.md                 build commands and verification boundary
  core/                     portable C++20 prototype
    model/      document.hpp
    editor/     editor.hpp — selections, transactions, editing operations
    layout/     layout.hpp — measurer trait, wrap/paginate
    commands/   commands.hpp/.cpp — implemented-command registry
    ooxml/      zip/xml/read/write sources and preservation storage
    cli.cpp     headless smoke/CLI entry point
  desktop/                  Windows-only P0 shell
    main.cpp                WinMain, custom frame, IME/DPI messages
    app.cpp/.hpp            application state, file I/O, keyboard/commands
    shell.cpp/.hpp          native title bar, seven-tab Ribbon, hit-testing
    canvas.cpp/.hpp         Direct2D paint and hit-testing
    directwrite_measurer.*  DirectWrite backend and unit conversion
  dist/                     portable Windows executable and verification notes
  tests/                    portable-core test harness
crates/                       Rust reference — frozen, not built
src/                          web reference — frozen
```

The initial Ribbon is implemented in `desktop/shell.*`; separate `ribbon.*`,
`backstage.*`, `dialogs.*`, and `theme.*` modules, print/PDF, storage/MRU/
AutoRecover, and a full package graph remain future work. The Makefile is the
usable Linux entry point; CMake builds
portable targets everywhere and `auraword_desktop` only on Windows.

## Phase P0 — Portable core vertical slice and native shell baseline

1. [x] **Explicit user architecture approval.** Option A (C++20 + Win32 +
   Direct2D/DirectWrite) was approved on 2026-12-25.
2. [x] Portable core skeleton with Makefile; model semantics including
   preserved-parts storage.
3. [x] Partial ZIP/XML/DOCX read/write vertical slice (paragraphs, runs and
   properties, styles, sections/default headers, tables, notes, comments,
   hyperlinks, fields, revisions, and raw-preserved object inlines).
4. [x] Editor selection, insert/delete/split, real tab/break inlines,
   Backspace/Delete, adjacent top-level paragraph merge, undo/redo, and
   character/paragraph formatting operations.
5. [x] Layout measurer trait, deterministic approximation, initial
   wrap/paginate, and source-offset preservation across controls/objects.
6. [x] Portable tests and CLI smoke tests: **148 checks, 0 failures**.
7. [x] Windows shell source: custom Win32 window/seven-tab Ribbon, native file dialogs,
   atomic-replace save, Direct2D/DirectWrite paint/measurement, keyboard
   editing, mouse hit-testing, scrolling, committed IME input, and DPI handling.
8. [x] Portable CMake configure/build/CTest and Windows CMake cross-compile/link
   with temporary Zig 0.17.1 for `x86_64-windows-gnu`.
9. [ ] **Windows runtime smoke test.** Launch the executable on Windows; open a
   Word-created DOCX, type/edit, save, close, and reopen it. Record actual
   results rather than inferring them from cross-compilation.
   Basic GUI and generated-native-DOCX fixture smoke passed on GitHub Windows
   2022, but they do not satisfy this Word-created open/edit/save/reopen gate.
10. [ ] **Word evidence gates.** Validate the output in the pinned Word build;
    compare DirectWrite metrics and line/page positions on real fixtures.

P0 exit criteria: portable tests remain green; on Windows, `auraword_desktop.exe`
opens/edits/saves a real Word-created DOCX; the output is reopened successfully;
and any pagination claim is backed by paired Word evidence. The Windows runtime
half is not complete. Pagination remains **NOT_VERIFIED_IN_WORD**.

## Phase P1 — Daily-Word engine and shell

- Complete only real core commands for Home/Insert/Layout/View; extend the
  native Ribbon over registered commands; Backstage, status bar, rulers, and QAT.
- Numbering model and OOXML support; default/first/even header variants; full
  table merge/split/resize/borders/shading/repeat-header/sort operations; styles
  gallery/pane/new/modify/inheritance; picture insertion; minimal DrawingML
  shapes/text boxes; all header/footer variants and page numbers; hyperlinks,
  bookmarks, footnotes UI, find/replace including format search, Go To, and TOC
  field update; Win32 printing and PDF export over `LayoutResult`.
- DirectWrite measurement and hit-testing validation, grapheme-cluster
  segmentation, tab-stop layout, widow/orphan + keep-lines, footnote area
  reservation, column balancing, and table page splitting; scrolling/zoom
  validation, multi-document windows, settings-bound options dialog, and
  multi-monitor DPI testing.
- Operation-based undo history with selection before/after, full revision
  types, and larger-document incremental layout/cache work. After corrupted-input
  and Word-corpus tests are green, evaluate maintained ZIP/XML libraries behind
  the existing APIs; do not replace the self-written parsers without fuzz/corpus
  evidence.
- Exit only when corresponding parity-matrix rows are VERIFIED with tests and
  Word-open checks on the Word-created corpus.

## Phase P2 — Complex objects

- OMML linear/structure editor and equation gallery templates; chart editor
  and embedded workbook generation; SmartArt list/process/cycle/hierarchy layout
  rendering plus dataModel/colors/layout parts; citations/bibliography with a
  Sources.xml store; captions/TOF, index, and TOA fields with update behavior.
- Exit requires the complex-object scenario suite, including Word re-open where
  claimed. Raw XML preservation alone is not sufficient for an editable visual
  feature.

## Phase P3 — Review and language

- Full revision types (format/move), comment threads/resolve/mentions, compare/
  combine, restrict-editing enforcement, and accessibility checks. Editor pane
  proofing may use an honestly scoped Hunspell spelling engine, grammar subset,
  and WordNet thesaurus data; dictionaries remain local data files.
- Exit requires track-changes/comments scenarios to be green, not merely
  registered.

## Phase P4 — Ecosystem, only what is real

- Mail merge completion with CSV/XLSX readers, rules engine, output documents,
  envelopes/labels; Draw/ink; Developer XML/content-control model; and an own
  macro-format recorder (not VBA). Co-authoring requires a designed sync backend.
- Exit requires per-feature verification or `UNSUPPORTED_WITH_REASON`.

## Dependencies between phases

P0 runtime evidence blocks any claim of a working Windows product. Numbering
model (P1) blocks list editing in P2+; the explicit OPC package graph (P0/P1)
blocks P2 object work; DirectWrite measurement validation blocks visual parity
claims; the command registry blocks a truthful Ribbon. Storage later adds MRU,
AutoRecover, file locking, and conflict detection using mtime/hash. Search stays
in the editor core; spelling dictionaries are local data, not runtime network
dependencies. Web app and Rust sources remain frozen references during the
native transition.

## Carried invariants

Preserved-part fidelity where supported; explicit reporting of unsupported
features; no silent loss; no fake commands; definition of done of
edit → save → reopen → DOCX round-trip → Word open where claimed. The web app
and Rust sources remain frozen references.
