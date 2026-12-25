# AuraWord current state

**Date:** 2026-12-25
**Active branch:** `arena/46455f6b-auraword`
**Stage 0 starting HEAD:** `6a49f52535312018e98a28bfddb53710bf21b9b0`
**Branch base supplied by the session:** `46a11497135499c0f9ffae45a1817ab15af4b8df`
**Session-supplied branch status:** `pr_open`

## Purpose and non-negotiable boundaries

Restore the existing standalone C++20/Win32/Direct2D/DirectWrite desktop application without degrading its document model, editor, or OOXML functionality. The shipping interface must be a native Windows window launched by double-clicking an `.exe`; it must not depend on a browser, WebView, localhost, a local HTTP server, Node.js, or Python for everyday use.

Work remains sequential through the requested stages: Stage 0 evidence; Stage 1 basic editing/usability; Stage 2 Title Bar/QAT; Stage 3 Ribbon tabs; Stage 4 command groups/dropdowns; Stage 5 document workspace; Stage 6 editing/caret/selection; Stage 7 mixed runs; Stage 8 sections/tables/pagination; Stage 9 end-to-end workflows; Stage 10 Windows EXE/ZIP/documentation delivery.

No visual success, Word parity, double-click launch verification, or 8/10 score is assigned without independent runtime and screenshot evidence.

## Evidence inventory

- The seven uploaded Word reference PNGs were reopened and inspected. See `AURAWORD_REFERENCE_MAP.md` for exact filenames, dimensions, hashes, and observed tab/group content.
- Those references show the Microsoft Word for the web / Microsoft 365 interface, not a verified standalone AuraWord desktop window. They are UX references, not an 8/10 baseline.
- The repository was unshallowed with `git fetch origin --unshallow`; `git rev-parse --is-shallow-repository` returned `false`.
- Available git history, branches, PRs, historical `src/components`, web sources, historical reports, and binary artifacts were inspected. No explicit rating marker or screenshot set identifying an AuraWord 8/10 version was found.
- Historical `artifacts/ui/*.png` references do not correspond to files available in the working tree or a recovered baseline screenshot set.
- Genuine Windows runtime evidence is available from GitHub `windows-2022`. The basic GUI smoke and generated DOCX fixture-launch smoke passed; the current run, source commit, reports, PNGs, and EXE hash are recorded under `native/dist/` and `native/dist/docx-smoke/`. These are basic smoke artifacts, not Word/pixel parity or full visual acceptance.

## Implementation inventory

The relevant implementation is under `native/`:

- `core/model`, `core/editor`, `core/layout`, `core/commands`, and `core/ooxml` contain the portable document/editing/layout/command/OOXML implementation to preserve.
- `desktop` contains the Win32/Direct2D/DirectWrite shell and keyboard, mouse, clipboard, file-dialog, scrolling, and DPI-related source.
- `tests/test_main.cpp` contains portable regression scenarios.
- `src/components` and `src/app` are historical/current web implementations used only for UX investigation. They are not the target application interface.

The native shell already contains substantial editing and layout code. Stage 1 addressed one deliberately narrow defect: **Home/End used paragraph boundaries instead of visual-line boundaries in wrapped paragraphs**. The desktop shell now uses the portable `visual_line_boundary` helper, while Ctrl+Home/Ctrl+End remain document-boundary commands and Shift selection continues through the existing caret path. Portable regression coverage includes wrapped lines, explicit breaks, and empty trailing lines. The Windows basic smoke subsequently passed Unicode input, exact undo/redo, cut/paste, maximize/restore, and resize; visual Word parity remains unverified.

## Verification ledger

The current source results are recorded separately from historical research and cross-build evidence:

| Evidence | Recorded result | Interpretation |
|---|---|---|
| Portable `make test` | **209 checks, 0 failures** | Current portable-core result, including the table round-trip regression. |
| Portable ASan/UBSan tests | Earlier **205 checks, 0 failures** | Historical sanitizer evidence; not rerun for the latest fixture/CI change. |
| Portable CMake/CTest | **1/1 passed** | Local portable build evidence; valid CLI DOCX smoke also passed. |
| Windows MSVC x64 Release and CTest | **Passed on GitHub `windows-2022`** | Genuine Windows build/test evidence; current source/run identity is in `native/dist/VERIFICATION.txt`. |
| Windows CLI DOCX smoke and native fixture round-trip/layout | **Passed** | Includes mixed runs, tables, sections, notes, hyperlinks/fields, and multipage layout. |
| Windows basic GUI smoke | **PASS, failures=0** in the current Windows smoke report | Real EXE launch via `CreateProcessW`, Unicode input, exact undo/redo, cut/paste, maximize/restore, and resize. Not physical double-click verification. |
| Windows DOCX fixture-launch smoke | **PASS, failures=0** in the current DOCX smoke report | Real EXE opened the generated fixture; 1,549 characters were copied and top/final-page captures were produced. Not Word rendering parity. |
| Windows cross-build | succeeded with temporary Zig/CMake toolchain | Build evidence only; the delivery artifact is the MSVC output recorded in `native/dist/VERIFICATION.txt`. |
| Layout fuzz diagnostics | initial 799 overflow lines; post-fix 183; a 20-case debug sample had 3 oversized-line reports | Diagnostic evidence, not a clean final 3,000-case result. Do not quote the historical unsupported clean-fuzz claim as verified. |
| Historical web checks | `npm test` 13/13, typecheck, production build, API smoke | Web-only evidence; not native desktop acceptance. |

Use `native/dist/VERIFICATION.txt` and `native/dist/PROVENANCE.txt` for the exact source commit, native fingerprint, run-linked smoke reports, EXE hash, and ZIP hash. Historical EXE/ZIP hashes and artifacts from earlier source states must not be delivered as current output.

## Current blockers and exit criteria

1. **Baseline blocker:** no verified AuraWord 8/10 baseline or matched reference screenshot set was found. Genuine basic smoke captures now exist, but they are not an 8/10 baseline.
2. **Runtime scope blocker:** basic GUI and generated-DOCX fixture smoke passed on Windows, but physical double-click launch, a Word-created DOCX open/edit/save/close/reopen workflow, DPI/theme comparisons, and Word pagination/pixel parity remain unverified.
3. **Reference blocker:** Design/Mailings and alternate window/DPI/theme reference sets are missing from the supplied uploads; reference commands are not implemented merely because a reference marker imports.
4. **Delivery blocker:** current source, executable, ZIP, real screenshots, fixed/remaining defect lists, test report, and updated documentation must remain provenance-matched and independently verified; basic smoke artifacts are not full-product acceptance.

Stage 0 is therefore evidence-complete only for the available uploads and repository history. It is **not** visual-acceptance-complete. Stage 1 and the basic Windows smoke are recorded; mixed-run/section/table/pagination fixture coverage is partial and does not by itself complete those stages or justify an 8/10 score.
