# Native correction status — 2026-12-25

This document records the current correction slice separately from the older
baseline documentation. It does not claim Microsoft Word parity.

## Implemented in this slice

- Editor selections are normalized in document order before editing and
  formatting, including reversed mixed-run selections. No-op character and
  paragraph formatting no longer creates an undo transaction or advances the
  mutation serial.
- Layout retains run fragments, source code-point offsets, per-run properties,
  and per-visual-line heights. Trailing explicit breaks now produce a final
  empty visual line for the caret.
- Direct2D painting, selection, caret geometry, and hit-testing share run
  geometry. Tabs and atomic objects no longer use placeholder text metrics for
  caret positioning.
- Pages retain their section page setup. Table rows that are taller than a page
  are continued in fitting chunks instead of being painted beyond the page
  bottom. A single visual line physically taller than the page remains an
  explicit edge case.
- The native shell has an adaptive Ribbon, real window commands, horizontal
  and vertical rulers/status information, and a real symbol popup. Unsupported
  catalog commands are not presented as working commands.
- Canvas painting and hit-testing use the same horizontal and vertical scroll
  offsets. The window has a horizontal scrollbar; Shift+wheel, horizontal
  wheel, and caret auto-scrolling are wired to the same DIP coordinate system.
- Mouse bounds exclude the chrome/rulers/status area, and backward drag
  selections keep the actual caret for auto-scrolling.
- Stage 1 keyboard navigation: Home/End now use visual-line boundaries for
  wrapped paragraphs, including the existing Shift-selection path. Ctrl+Home
  and Ctrl+End remain document-boundary commands. The portable layout helper
  covers wrapped lines, explicit breaks, and empty trailing lines.

## Verification performed

- `make test`: **209 checks, 0 failures** after the table round-trip and native fixture changes.
- `make cli` and valid CLI `new`/`roundtrip`/`text`/`layout` smoke: passed;
  the DOCX output re-opened successfully. (`--help` is not a supported CLI
  command and is not counted as a smoke pass.)
- Earlier ASan/UBSan portable test build: **205 checks, 0 failures**; not rerun for the latest fixture/CI change.
- Portable CMake configure/build and CTest: **1/1 passed**.
- Windows x86_64 CMake cross-build of `auraword_desktop`: **passed**.
- Resulting PE inspection: `pei-x86-64`, subsystem **Windows GUI (0x0002)**;
  imports include `d2d1.dll`, `DWrite.dll`, `comdlg32.dll`, `GDI32.dll`,
  `USER32.dll`, `ole32.dll`, and `IMM32.dll`. The cross-built PE is build evidence,
  not the delivery artifact; current MSVC artifact identity is recorded in
  `native/dist/VERIFICATION.txt` and `native/dist/PROVENANCE.txt`.
- Diagnostic layout fuzz runs remain non-clean evidence: earlier runs reported
  overflow lines (799 initially, 183 after a fix, and 3 in a 20-case debug
  sample). The historical clean 3,000-case claim is withdrawn; no final clean
  3,000-case run is claimed here.
- `git diff --check`: passed after the Stage 1 edit.

## Verification boundaries and remaining defects

- Earlier in this correction slice no Windows or Wine runtime was available.
  GitHub `windows-2022` run `51836085881` subsequently launched the real EXE and
  passed basic GUI and generated-DOCX fixture smoke, producing genuine PNGs.
  Physical double-click launch and 100%/125%/150% DPI visual comparisons remain
  unverified.
- No independent Microsoft Word run or pixel/pagination parity comparison was
  performed. Cross-compilation is not runtime or Word compatibility evidence.
- Complete Word feature parity, native object rendering, complete table/cell
  semantics, headers/footers, columns, printing/PDF, and all IME composition
  behavior remain outside this slice.
- Earlier `native/dist` and root EXE/ZIP artifacts were stale relative to older
  source corrections. Current CI regenerates the delivery artifacts and removes
  stale runtime evidence before packaging; exact provenance is in `native/dist/`.

## Current native fixture and CI correction

- Fixed repeated synthetic paragraphs after tables: compatibility paragraphs are
  emitted only at closing/adjacent-table boundaries, and explicit following
  paragraphs are preserved. Portable tests now report **209 checks, 0 failures**.
- Added `native/tests/runtime_fixture.cpp` and optional command-line DOCX opening
  for the Windows smoke harness. The generated fixture covers mixed runs,
  hyperlink/footnote references, tables, two sections, and multipage content;
  its structural and second-round-trip validation passes.
- CI removes stale binaries/reports/screenshots at job start, validates report
  source/run/EXE identity before packaging a pass, and uploads runtime evidence
  separately. PR/push packages without a GUI run explicitly say smoke was not run.
- The GitHub `windows-2022` fixture-validation run `51836085881` passed both GUI
  modes and publication. The current publication's run identity and hashes are
  in `native/dist/`. This is basic runtime evidence, not Word/pixel parity,
  physical double-click verification, or a Word-created DOCX edit/save/reopen
  acceptance result.
