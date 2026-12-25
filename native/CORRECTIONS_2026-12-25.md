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

- `make test`: **205 checks, 0 failures** after the Stage 1 edit.
- `make cli` and valid CLI `new`/`roundtrip`/`text`/`layout` smoke: passed;
  the DOCX output re-opened successfully. (`--help` is not a supported CLI
  command and is not counted as a smoke pass.)
- ASan/UBSan portable test build: **205 checks, 0 failures**.
- Portable CMake configure/build and CTest: **1/1 passed**.
- Windows x86_64 CMake cross-build of `auraword_desktop`: **passed**.
- Resulting PE inspection: `pei-x86-64`, subsystem **Windows GUI (0x0002)**;
  imports include `d2d1.dll`, `DWrite.dll`, `comdlg32.dll`, `GDI32.dll`,
  `USER32.dll`, `ole32.dll`, and `IMM32.dll`. Current cross-built artifact:
  `/tmp/auraword-cmake-win/auraword_desktop.exe`, SHA-256
  `2c5fbb885ac7364c4622bd9239ccc67f4ac8eb110cecd49af7f86638ba308f90`.
- Diagnostic layout fuzz runs remain non-clean evidence: earlier runs reported
  overflow lines (799 initially, 183 after a fix, and 3 in a 20-case debug
  sample). The historical clean 3,000-case claim is withdrawn; no final clean
  3,000-case run is claimed here.
- `git diff --check`: passed after the Stage 1 edit.

## Verification boundaries and remaining defects

- No Windows or Wine runtime was available. The EXE has **not** been launched
  on Windows, double-click launch is not verified, and no AuraWord runtime
  screenshots or 100%/125%/150% DPI visual comparisons are claimed.
- No independent Microsoft Word run or pixel/pagination parity comparison was
  performed. Cross-compilation is not runtime or Word compatibility evidence.
- Complete Word feature parity, native object rendering, complete table/cell
  semantics, headers/footers, columns, printing/PDF, and all IME composition
  behavior remain outside this slice.
- The existing `native/dist` and root EXE/ZIP artifacts are stale relative to
  this source correction and were not regenerated for this PR.
