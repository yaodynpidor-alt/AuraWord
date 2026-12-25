# AuraWord regression log

**Date:** 2026-12-25
**Branch:** `arena/46455f6b-auraword`

This log is the running record of defects, regressions, and verification boundaries. It does not convert historical claims into evidence.

## Stage 0 — 2026-12-25

- **Evidence gap:** no verified AuraWord 8/10 baseline or genuine native application screenshot set was found. Status: open; no visual score assigned.
- **Evidence gap:** the seven supplied images show Microsoft Word for the web / Microsoft 365, not a verified standalone AuraWord desktop window. Status: documented in `AURAWORD_REFERENCE_MAP.md`.
- **Verification caution:** historical documentation mentions a clean 3,000-case fuzz run, but the executed diagnostic runs described in the session recorded overflow lines (799 initially, 183 after a fix, and 3 in a 20-case debug sample). Status: historical clean-fuzz claim is not accepted as verified evidence; a clean final fuzz run is still required if that claim is to be made.
- **Runtime gap at that earlier stage:** no Windows/Wine runtime was available then. Status was open; cross-compilation and PE inspection are not runtime validation. The final update below records the later GitHub Windows runtime evidence.
- **New code regression:** none introduced by the Stage 0 documentation/research pass. Portable tests were not rerun during that pass.

## Stage 1 — wrapped-paragraph Home/End navigation

- **Defect selected:** unmodified Home/End in `native/desktop/app.cpp` currently use paragraph start/end rather than visual-line start/end.
- **Regression coverage added:** a paragraph wrapped into at least two layout lines; Home/End use the correct visual-line anchors, with explicit-break and empty-trailing-line cases. The desktop Shift+Home/Shift+End path continues to use the existing selection-preserving `set_caret` call.
- **Implementation status:** source fix completed in `native/core/layout/layout.hpp`, `native/desktop/app.cpp`, and `native/desktop/app.hpp`.
- **Portable verification at that earlier Stage 1 step:** `make test` — **205 checks, 0 failures**; ASan/UBSan — **205 checks, 0 failures**; portable CTest — **1/1 passed**; valid CLI DOCX smoke passed.
- **Windows build verification:** x86_64 cross-build passed; PE GUI/D2D/DWrite inspection passed. Current cross-built SHA-256: `2c5fbb885ac7364c4622bd9239ccc67f4ac8eb110cecd49af7f86638ba308f90`.
- **Runtime/visual status:** real Windows keyboard, launch, screenshot, DPI, and Word acceptance remain blocked by the unavailable runtime; no visual pass is claimed.

## Historical entries requiring reconciliation

Earlier native commits and reports recorded portable test/sanitizer successes and a Windows cross-build. Those results remain useful only within their stated boundaries. They do not establish real Windows launch behavior, Word pagination parity, current EXE/ZIP delivery, or visual acceptance. Any later correction must be appended here with its exact test command and result.

## Native CI, DOCX round-trip, and runtime update — 2026-12-25

- **CI provenance defect:** ordinary PR packaging could reuse tracked smoke reports/screenshots with a newly built EXE. **Fix:** generated artifacts and evidence are removed at job start; candidate upload requires successful packaging; runtime evidence is a separate upload; passing reports are checked for matching source commit, run ID, and EXE hash. PR/push packages explicitly say GUI smoke was not run and contain no fresh runtime evidence.
- **DOCX round-trip defect:** the table writer appended an empty paragraph after every table, so repeated round-trips accumulated content. **Fix:** compatibility paragraphs are emitted only for a closing or adjacent table, while an explicit following paragraph is preserved. Regression coverage checks stable repeated round-trips and the complex fixture checks its full structure.
- **Fixture coverage:** `native/tests/runtime_fixture.cpp` generates and validates mixed runs, hyperlink/footnote references, a table, two sections (including landscape), and multipage content. `native/desktop/main.cpp` accepts an optional DOCX path for the native smoke harness; no-argument launch is unchanged, and `CreateProcessW` is not represented as physical double-click verification.
- **Portable verification:** `make test` — **209 checks, 0 failures**; CLI `new`/`roundtrip`/`text`/`layout` smoke passed; fixture generation, structural validation, and second round-trip passed.
- **Windows verification:** the fixture-validation run `51836085881` on `windows-2022` passed MSVC x64 Release build/CTest, CLI and fixture checks, basic GUI smoke, DOCX fixture-launch smoke, PNG conversion, provenance validation, packaging, publication, and upload. Its reports ended `RESULT PASS failures=0` and recorded 1,549 imported characters. The current publication's source/run/EXE identity is in `native/dist/VERIFICATION.txt` and the two smoke reports.
- **Visual boundary:** inspected PNGs show native chrome, mixed-run/table text, and final pagination content. They do not prove Word/pixel parity or complete reference rendering. Physical double-click, Word-created DOCX open/edit/save/close/reopen, DPI/theme comparisons, and full multipage/section/table/reference acceptance remain open.
