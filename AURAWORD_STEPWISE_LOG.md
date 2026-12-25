# AuraWord stepwise correction log

**Date:** 2026-12-25
**Branch:** `arena/46455f6b-auraword`

This log records one concrete component/defect per step. A source test or cross-build result is not a visual/runtime acceptance result. If a step's verification fails, that step remains open and must be repaired before the next step begins. Entries through Stage 1 describe the earlier state; the final update records the later Windows CI evidence.

## Stage 0 — Evidence gathering

**Status:** available-reference review completed; baseline/runtime gates remain open.

Actions recorded:

1. Reopened all seven uploaded Word PNGs and inspected their visible tabs and command groups. Exact evidence and hashes are in `AURAWORD_REFERENCE_MAP.md`.
2. Identified the common reference interface as Microsoft Word for the web / Microsoft 365, not a verified AuraWord standalone desktop build.
3. Unshallowed the repository and inspected available history, branches, PRs, historical `src/components`, historical reports, and binary artifacts.
4. Searched for an explicit 8/10 marker or baseline screenshot set. None was found in the available evidence.
5. Checked the historical runtime/verification claims and separated portable tests, diagnostic fuzz runs, cross-compilation, and real Windows validation.
6. Created this log, `AURAWORD_REFERENCE_MAP.md`, `AURAWORD_CURRENT_STATE.md`, and `AURAWORD_REGRESSION_LOG.md` without inventing missing images or baselines.

**Stage 0 result:** evidence gathering for the available materials is documented. The required 8/10 baseline, genuine native screenshots, matching Windows/DPI comparisons, and runtime launch verification are still unavailable.

## Stage 1 — Basic editing/usability (selected next step)

**Selected defect:** wrapped-paragraph keyboard navigation.

- Before this fix, `native/desktop/app.cpp` handled unmodified Home/End by moving to the containing paragraph's start/end.
- In a wrapped paragraph, basic navigation requires Home/End to move to the visual line's start/end; the old behavior jumped across the whole paragraph and could skip the intended line position.
- Scope was limited to keyboard navigation in the desktop shell plus a portable layout/helper regression test. No Ribbon, OOXML, document-model, or architecture rewrite was included.
- The implemented path uses the visual-line helper and retains paragraph fallback when layout is unavailable. At that earlier step, real Windows keyboard and screenshot verification was blocked; the final update below records the later Windows smoke evidence.

**Status:** implemented at source level; portable and cross-build verification passed; Windows runtime/visual acceptance remains open.

Implementation and verification actions:

1. Added `visual_line_boundary` to the portable layout module and routed desktop Home/End through it, preserving Ctrl+Home/Ctrl+End and Shift selection behavior.
2. Added regression scenarios for wrapped lines, explicit-break positions, unknown paragraphs, and empty trailing lines.
3. At that earlier Stage 1 step, `make test`: **205 checks, 0 failures**.
4. At that earlier Stage 1 step, ASan/UBSan portable tests: **205 checks, 0 failures**.
5. Portable CMake/CTest: **1/1 passed**; valid CLI DOCX create/round-trip/text/layout smoke passed.
6. Windows x86_64 cross-build passed; PE inspection confirmed Windows GUI subsystem and D2D/DWrite imports. Current cross-built SHA-256: `2c5fbb885ac7364c4622bd9239ccc67f4ac8eb110cecd49af7f86638ba308f90`.
7. No Windows launch, genuine screenshot, matching-DPI comparison, or Word parity test was performed. This step is not visually accepted.

## Remaining sequence

| Stage | Scope | Status |
|---|---|---|
| 1 | Basic editing/usability | source fix and basic Windows GUI smoke passed; full visual acceptance open |
| 2 | Title Bar / Quick Access Toolbar | basic window-command smoke passed; complete QAT acceptance open |
| 3 | Ribbon tabs individually | captures exist; individual command acceptance is not complete |
| 4 | Command groups and dropdowns | not fully verified |
| 5 | Document workspace | basic workspace exists; full acceptance open |
| 6 | Editing, caret, and selection | basic input/undo/redo/cut-paste/selection smoke passed; full acceptance open |
| 7 | Mixed runs | generated fixture round-trip and Windows import check passed; Word visual parity open |
| 8 | Sections, tables, and pagination | generated fixture round-trip/layout and Windows import/scroll captures passed; full Word/table/pagination acceptance open |
| 9 | End-to-end workflows | not complete; Word-created DOCX open/edit/save/close/reopen remains required |
| 10 | Windows EXE/ZIP/documentation delivery | MSVC artifacts and provenance-linked reports generated; full release acceptance open |

No later stage will be used to hide a failed earlier verification. No rating or parity claim will be made from plans, static source analysis, mockups, or cross-compiled binaries.

## Native CI and DOCX fixture update — 2026-12-25

- CI now removes generated EXE/ZIP/metadata/reports/screenshots immediately after checkout. Candidate artifacts are uploaded only after successful packaging, and runtime evidence is uploaded separately. Passing reports must match the source commit, workflow run ID, and EXE SHA-256; stale evidence cannot be paired with a new binary.
- Added the test-only `auraword_runtime_fixture` generator and optional native command-line DOCX opening for the Windows smoke harness. Ordinary no-argument launch still starts a blank document. The fixture contains mixed runs, a hyperlink and footnote reference, a two-column table, two sections including landscape settings, and 40 pagination lines.
- The fixture exposed and fixed repeated synthetic paragraphs after tables. The writer now adds a Word compatibility paragraph only at a closing/adjacent-table boundary and preserves an explicit following paragraph; repeated round-trips are stable.
- `make test`: **209 checks, 0 failures**. Local CLI DOCX smoke and the fixture's structural/second-round-trip validation passed. Windows targets also cross-built locally.
- The GitHub `windows-2022` fixture-validation run `51836085881` passed MSVC build/CTest, CLI smoke, fixture validation, basic GUI smoke, DOCX fixture-launch smoke, PNG conversion, provenance validation, packaging, publication, and upload. Both reports ended in `RESULT PASS failures=0`; the current publication's run identity and hashes are in `native/dist/`.
- Inspected genuine PNGs show native chrome, mixed-run/table text, and final pagination content. They do not establish Word/pixel parity, complete reference-command behavior, physical double-click launch, a Word-created DOCX edit/save/reopen workflow, or a DPI/theme matrix. Those remain open acceptance gates.
