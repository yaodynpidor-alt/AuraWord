# AuraWord stepwise correction log

**Date:** 2026-12-25
**Branch:** `arena/46455f6b-auraword`

This log records one concrete component/defect per step. A source test or cross-build result is not a visual/runtime acceptance result. If a step's verification fails, that step remains open and must be repaired before the next step begins.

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
- The implemented path uses the visual-line helper and retains paragraph fallback when layout is unavailable. Real Windows keyboard and screenshot verification remains blocked until a Windows runtime is available.

**Status:** implemented at source level; portable and cross-build verification passed; Windows runtime/visual acceptance remains open.

Implementation and verification actions:

1. Added `visual_line_boundary` to the portable layout module and routed desktop Home/End through it, preserving Ctrl+Home/Ctrl+End and Shift selection behavior.
2. Added regression scenarios for wrapped lines, explicit-break positions, unknown paragraphs, and empty trailing lines.
3. `make test`: **205 checks, 0 failures**.
4. ASan/UBSan portable tests: **205 checks, 0 failures**.
5. Portable CMake/CTest: **1/1 passed**; valid CLI DOCX create/round-trip/text/layout smoke passed.
6. Windows x86_64 cross-build passed; PE inspection confirmed Windows GUI subsystem and D2D/DWrite imports. Current cross-built SHA-256: `2c5fbb885ac7364c4622bd9239ccc67f4ac8eb110cecd49af7f86638ba308f90`.
7. No Windows launch, genuine screenshot, matching-DPI comparison, or Word parity test was performed. This step is not visually accepted.

## Remaining sequence

| Stage | Scope | Status |
|---|---|---|
| 1 | Basic editing/usability | source fix implemented; portable/build checks passed; Windows visual acceptance open |
| 2 | Title Bar / Quick Access Toolbar | not started |
| 3 | Ribbon tabs individually | not started |
| 4 | Command groups and dropdowns | not started |
| 5 | Document workspace | not started |
| 6 | Editing, caret, and selection | not started as a separate stage |
| 7 | Mixed runs | not started as a separate stage |
| 8 | Sections, tables, and pagination | not started as a separate stage |
| 9 | End-to-end workflows | not started |
| 10 | Windows EXE/ZIP/documentation delivery | not started; stale artifacts excluded |

No later stage will be used to hide a failed earlier verification. No rating or parity claim will be made from plans, static source analysis, mockups, or cross-compiled binaries.
