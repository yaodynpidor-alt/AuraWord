# AuraWord Architecture — C++20 Native Windows

**Date:** 2026-12-25
**Status:** C++20 native Windows direction explicitly approved by the user on
2026-12-25; implementation and Word verification gates remain open.
**Decision record:** `AURAWORD_ARCHITECTURE_DECISION.md`
**Research:** `AURAWORD_TECH_RESEARCH.md` and `AURAWORD_TECH_STACK_COMPARISON.md`
**Build/status details:** `native/README.md`

Earlier Rust-first drafts are historical. Functional requirements remain in
`WORD_COMPLETE_FEATURE_CATALOG.md` (252 catalog items, DOC-class). Architecture
approval does not imply Word parity or completion of the feature catalog.

## 1. Product shape

The approved target is a native Windows desktop application with a portable
core and a Windows-only shell. The current correction slice uses an adaptive
native Ribbon shell over the portable model; Backstage and the remaining Word
feature catalog are still future work. See `CORRECTIONS_2026-12-25.md` for the
current evidence and limitations.

```text
┌──────────────────────────────────────────────────────────────┐
│ native/desktop — Windows shell (P0 source, cross-compiled)   │
│  Win32 window · adaptive Ribbon · native file dialogs        │
│  GDI chrome · Direct2D paint · DirectWrite measurement       │
│  keyboard/mouse · clipboard · DPI-aware coordinates          │
│  committed IME input                                        │
├──────────────────────────────────────────────────────────────┤
│ native/core/commands — implemented editing-command registry  │
├──────────────────────────────────────────────────────────────┤
│ native/core/editor   native/core/layout   native/core/ooxml  │
│  selection/undo        measurer trait        ZIP + XML DOM   │
│  transactions          wrap/paginate         OPC package     │
│                       Windows DWrite backend                 │
├──────────────────────────────────────────────────────────────┤
│ native/core/model — Document (sections, blocks, inlines,     │
│  styles, comments, notes, preserved parts/rels/content types)│
└──────────────────────────────────────────────────────────────┘
   frozen references: crates/ (Rust), src/ (web)
```

Dependency rule: desktop → commands/core; core modules depend downward only.
`native/core` is portable C++20 and builds/tests on Linux. The DirectWrite
backend and shell are Windows-only source. They have been cross-compiled for
Windows, but have not been run on Windows in this sandbox.

## 2. `native/core/model` — document source of truth

HTML is not the native document representation. The C++ model contains:

- `Document` — title/author, ordered `Section`s (page setup, header/footer
  stories, `ends_at_paragraph`), main `body`, styles, comments, notes,
  track-changes flag, theme, core properties, and preservation storage
  (`preserved_parts`, `preserved_rels`, `content_types`).
- `Section` — `PageSetup` in twips and optional header/footer stories.
- `Block` = Paragraph | Table; `TableCell` holds paragraphs. Nested-table and
  complex table semantics remain limited.
- `Inline` = Text | Field | Hyperlink | FootnoteRef | EndnoteRef | CommentMark |
  Chart | Diagram | Equation | Image | Break | Tab. Native objects carry editable
  data plus verbatim raw XML when imported. Export prefers that raw fragment for
  exact round-trip and generates DrawingML only when editable data requires it.
- `StyleDef` keeps `raw_body` plus decoded font/size/color/bold/italic/outline
  fields for future UI use.
- Value semantics (structs/vectors/maps) and stable paragraph IDs.

The model is a prototype, not proof of complete DOCX semantics. In particular,
numbering, content controls, complex shapes, and all Word object behavior are
not completed by this baseline.

## 3. `native/core/editor` — editing and history

Current prototype responsibilities:

- Selection anchors use paragraph ID + UTF-8 code-point offset.
- Transactions contain before/after snapshots. Ordinary edits use paragraph
  operations; compound top-level paragraph merges use a `SetDocument` snapshot
  so block order and undo/redo are restored exactly.
- Insert text and real model inlines with run splitting that preserves neighbor
  formatting, delete selection (including safe top-level inter-paragraph
  deletion), split paragraph (Enter), Backspace/Delete, adjacent top-level
  paragraph merge, character/paragraph formatting over ranges, and undo/redo.
- Tab, line break, and object/controls have explicit atomic editor positions;
  text edits split UTF-8 by code point rather than by byte.
- Track-changes paragraph stamps and a limited revision-resolution operation.
  OOXML export wraps affected runs in `w:ins`/`w:del` (`w:delText`); granularity
  remains paragraph-scoped rather than Word's complete run-level tracking.

Selection restoration is not yet a complete operation-based history feature:
the shell clamps selection after undo/redo when the old anchor no longer exists.
Table/cell-spanning deletion is rejected in P0 rather than approximated.
Search/replace, clipboard integration, and full run-level revision tracking are
not complete. The command registry deliberately does not advertise clipboard-
dependent Cut, a fixed-color picker, partial Clear Formatting, or partial
revision Accept/Reject as complete commands.

## 4. `native/core/layout` — measurement and pagination

- `Measurer` abstracts text measurement in **twips**. `ApproxMeasurer` is the
  deterministic test/headless backend, not a Word-exact renderer.
- Windows `DirectWriteMeasurer` implements the same interface using
  `IDWriteFactory`/`IDWriteTextLayout`. DirectWrite measures in DIPs; the
  boundary conversion is explicitly **15 twips per DIP** (1440/96). Natural
  measuring mode is used and documented.
- Wrap/paginate prototype: greedy wrapping with last-space backtracking,
  keep-with-next, table rows, and initial page flow. Fields lay out as cached
  placeholder text, hyperlinks as display text, and objects as fixed-width
  units. Widow/orphan and keep-lines control, grapheme-correct cluster handling,
  complete tab stops, footnote reservation, column balancing, table page
  splitting, floating objects, and Word-compatible pagination remain future work.
- `LayoutLine` retains source paragraph start/end offsets independently of
  visible text, so tabs, breaks, and objects do not silently shift later caret
  offsets.
- `visual_line_boundary` resolves Home/End anchors against visual lines,
  including wrapped lines, explicit-break gaps, and empty trailing lines.
- `LayoutResult` is shared by canvas and future print/PDF renderers. No
  pixel-exact or Word-parity claim is made.

## 5. `native/core/ooxml` — DOCX engine

Std-only modules:

- `zip` — ZIP reader with stored and fixed/dynamic-Huffman deflate support and
  a writer with LZ77/fixed-Huffman deflate and CRC-32.
- `xml` — small DOM parser/serializer with prolog/comments/CDATA/DOCTYPE skip,
  entities/numeric references, and literal namespace prefixes.
- `read` — DOCX → `Document`: package relationships, paragraphs/runs and
  properties, hyperlinks, simple/complex fields, revisions, comment marks,
  notes, tables, sections, charts/diagrams/images/equations, and preservation
  of unmodelled parts where supported.
- `write` — `Document` → DOCX: rebuilds modeled parts, allocates relationship
  IDs (including note-ID remapping and collision avoidance), emits track-changes
  markers, round-trips core properties, and appends preserved parts byte-for-byte
  with content-type declarations.

Known structural approximations remain documented in
`AURAWORD_OOXML_COVERAGE.md` and `AURAWORD_KNOWN_LIMITATIONS.md`: comment ranges
close at the next CommentMark or paragraph end, only default header/footer
references are modeled, some multi-section breaks without paragraph anchors
collapse to the final setup, settings.xml is regenerated minimally, and
complex-object semantics are incomplete. Raw XML preservation is not an editable
visual feature.

## 6. `native/core/commands` — command registry

The registry maps implemented editing/formatting command IDs to labels,
shortcuts, and real editor operations. Menus/accelerators must not expose an
unregistered catalog entry as a working command. File I/O and platform dialogs
are shell services in P0; the future Ribbon/Backstage unification should route
all commands through one registry without fake handlers.

The `CommandId` enum is a catalog, not a list of implemented features. The
current registry contains undo/redo, bold/italic/underline/strikethrough,
subscript/superscript, alignment, and Track Changes. File I/O, clipboard,
printing, views, object insertion, and incomplete review operations remain
outside the implemented registry. The future registry must also derive
`can_execute` state from selection/model; Ribbon, menus, accelerators, KeyTips,
and context menus must all dispatch through it without UI-direct mutation.

## 7. `native/desktop` — Win32 shell

Implemented P0 source scope:

- Custom overlapped frame, native title bar/window controls, adaptive GDI
  Ribbon shell, window message loop, dirty-document close confirmation, and
  title-bar document name.
- Native `comdlg32` Open/Save As dialogs and DOCX read/write through the core.
  Saving writes a sibling temporary file, flushes it, and uses
  `MoveFileExW(MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)`.
- Direct2D canvas painting of portable layout lines, selection rectangles, and
  a collapsed caret; DirectWrite measurement and UTF-8/UTF-16 conversion.
- Printable keyboard input, Enter, real Tab/Break insertion, Backspace/Delete,
  arrows, visual-line Home/End with Shift selection, Ctrl shortcuts, undo/redo,
  registered formatting commands,
  mouse hit-testing/drag selection state, wheel scrolling, scrollbar, and
  committed IME result strings.
- PerMonitorV2 awareness, `WM_DPICHANGED` window/layout invalidation, and an
  explicit pixel → DIP → twips coordinate boundary.

Not implemented by P0: Backstage, native object rendering, full IME composition
UI, printing/PDF, multi-document windows, and complete touch/input semantics.
Run-aware mixed formatting, rulers/status information, and horizontal/vertical
scrolling are present in this correction slice. Unsupported catalog commands
are not exposed as working commands. The shell has passed basic Windows GUI smoke and generated-DOCX fixture-launch
smoke on GitHub Windows 2022; this is not a claim of complete Word parity.

## 8. Storage and future services

P0 has real file open/save and atomic replacement. Owner-marker/conflict
detection, MRU list, AutoRecover snapshots in
`%LOCALAPPDATA%\AuraWord\AutoRecover`, settings store, and a separate storage
module remain later work. No claim is made that those services exist.

## 9. Frozen references

- `crates/` Rust workspace: historical design/reference material; not built or
  shipped in this session.
- `src/` Next.js web app: UX/feature reference, frozen except critical fixes;
  not the shipping native UI.

## Current verification boundary

- Portable g++ tests: **209 checks, 0 failures**; CLI builds and valid DOCX smoke tests pass.
- ASan/UBSan portable tests: earlier **205 checks, 0 failures**; not rerun for the latest fixture/CI change. Portable CTest: **1/1 passed**.
- Current correction details and remaining layout edge cases: `CORRECTIONS_2026-12-25.md`.
- Portable CMake configure/build/CTest: **passed**.
- Windows CMake cross-compile/link with temporary Zig/CMake toolchain: **passed locally**; this is not the delivery artifact.
- MSVC x64 Release build and CTest: **passed on GitHub Windows 2022**. Basic GUI smoke and generated-DOCX fixture-launch smoke passed in run `51836085881`; reports and exact artifact hashes are in `native/dist/`.
- Real DirectWrite metric validation, a Word-created DOCX shell open/edit/save/close/reopen workflow, physical double-click verification, and real-Word pagination remain **not run**. Pagination remains **NOT_VERIFIED_IN_WORD**.

## Non-goals and invariants

No web-view UI in the shipping product. No fake commands. No silent part loss
in DOCX. Macros must remain inert/preserved and never executed. The architecture
choice does not remove any functional requirement from the feature catalog.
