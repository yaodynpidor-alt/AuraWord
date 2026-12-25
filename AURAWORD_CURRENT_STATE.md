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
- Windows/Wine runtime and genuine application screenshots remain unavailable. Visual acceptance cannot currently pass.

## Implementation inventory

The relevant implementation is under `native/`:

- `core/model`, `core/editor`, `core/layout`, `core/commands`, and `core/ooxml` contain the portable document/editing/layout/command/OOXML implementation to preserve.
- `desktop` contains the Win32/Direct2D/DirectWrite shell and keyboard, mouse, clipboard, file-dialog, scrolling, and DPI-related source.
- `tests/test_main.cpp` contains portable regression scenarios.
- `src/components` and `src/app` are historical/current web implementations used only for UX investigation. They are not the target application interface.

The native shell already contains substantial editing and layout code. Stage 1 addressed one deliberately narrow defect: **Home/End used paragraph boundaries instead of visual-line boundaries in wrapped paragraphs**. The desktop shell now uses the portable `visual_line_boundary` helper, while Ctrl+Home/Ctrl+End remain document-boundary commands and Shift selection continues through the existing caret path. Portable regression coverage includes wrapped lines, explicit breaks, and empty trailing lines; real Windows keyboard/visual verification remains blocked.

## Verification ledger

The Stage 0 research pass did not rerun tests. After the Stage 1 edit, the following current results were executed; the earlier 192-check results are superseded for this source state:

| Evidence | Current recorded result | Current interpretation |
|---|---|---|
| Portable `make test` | **205 checks, 0 failures** | Portable-core evidence for the Stage 1 source state. |
| Portable ASan/UBSan tests | **205 checks, 0 failures** | Current sanitizer evidence for the portable core. |
| Portable CMake/CTest | **1/1 passed** | Current portable build evidence; valid CLI DOCX smoke also passed. |
| Windows cross-build | succeeded with temporary Zig/CMake toolchain | Build evidence is not Windows runtime validation. |
| Current cross-built PE | `/tmp/auraword-cmake-win/auraword_desktop.exe`; SHA-256 `2c5fbb885ac7364c4622bd9239ccc67f4ac8eb110cecd49af7f86638ba308f90` | Cross-built artifact; not executed and not a delivery candidate. |
| Layout fuzz diagnostics | initial 799 overflow lines; post-fix 183; a 20-case debug sample had 3 oversized-line reports | Diagnostic evidence, not a clean final 3,000-case result. Do not quote the historical unsupported clean-fuzz claim as verified. |
| Historical web checks | `npm test` 13/13, typecheck, production build, API smoke | Web-only evidence; not native desktop acceptance. |

Stale historical EXE/ZIP hashes (`ca51c88a…` and `201f2a6f…`) and `native/dist/` artifacts must not be delivered as current output.

## Current blockers and exit criteria

1. **Baseline blocker:** no verified AuraWord 8/10 baseline or genuine native screenshot set was found.
2. **Runtime blocker:** no Windows/Wine runtime is available for a real launch, input smoke test, screenshot, DPI comparison, or Word-created DOCX round-trip in the shell.
3. **Reference blocker:** Design/Mailings and alternate window/DPI/theme reference sets are missing from the supplied uploads.
4. **Delivery blocker:** current source, executable, ZIP, real screenshots, fixed/remaining defect lists, test report, and updated documentation must be produced and independently verified; stale artifacts are insufficient.

Stage 0 is therefore evidence-complete only for the available uploads and repository history. It is **not** visual-acceptance-complete. Stage 1 source changes and portable/build verification are recorded; the next sequential step remains gated on honest verification and, for visual acceptance, an actual Windows runtime and genuine screenshots.
