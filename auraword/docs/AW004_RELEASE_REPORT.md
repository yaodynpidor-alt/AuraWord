# AW-004 Release Readiness Report

- **Branch:** `feature/aw004-document-engine`
- **Base commit:** `2013a01790f1f94e2b1a7fff782947aca745684e` (working tree contains AW-003 + dev-server fixes + AW-004)
- **Overall Status:** **READY FOR WINDOWS CI / RUST VERIFICATION** (all Linux-runnable build, unit, XSD, SmartArt, guard, and installer-config checks PASS; native Rust/NSIS/Chromium/Word checks remain BLOCKED in this container)

## Summary of Deliverables Completed
- **Stage B (Rust document core):** Added `model.rs` (4 unit tests) and `layout.rs` (7 unit tests) in `auraword-core`; wired `validate_document_model` and `paginate_document` into Tauri IPC (`src-tauri/src/main.rs`).
- **Stage C (Pagination & Print):** Added `src/pagination.ts`, dynamic `@page` CSS via `buildPrintPageCss()`, visible `.hf` during print.
- **Stage D (DOCX Interop):** Custom `w:pgSz` preservation, mid-document section breaks (`.secbrk` ↔ `w:pPr/w:sectPr`), `default`/`first`/`even` headers/footers, `w:titlePg`, `w:evenAndOddHeaders` with verified ECMA-376 ordering (`aw004-docx-test.ts`: 18/18 PASS).
- **Stage E (SmartArt):** Fixed real overlaps and overflows across 78 layouts (37 → 29 flagged, 94 → 38 soft findings, 23 stale defects removed, 0 hard failures, 0 new defects).
- **Stage F (History, Save As, Recovery):** Per-document isolated `versionStore` (max 12 full snapshots), fixed `Save As` stale-state race, preserved corrupt/failed recovery entries.
- **Stage G (UI Stubs & Privacy):** Removed/relabeled misleading UI buttons, added Google Translate consent modal, disabled silent external image auto-fetch on non-DOCX import, added dictation speech-service privacy notice.
- **Stage H (Windows NSIS Installer/Uninstaller):** Generated branded 24-bit BMP `header.bmp` (150×57) and `sidebar.bmp` (164×314), created `hooks.nsh` (shortcuts + safe uninstall preserving user data by default), updated `tauri.conf.json` metadata & RU/EN selector, validated via `installer-config-test.mjs` (25/25 PASS).

## Explicit Release Blockers / Pending External Verification
1. **`cargo` / `rustc` compilation & tests:** Must run `cargo test --workspace` on a Rust-equipped host/CI to verify `model.rs`, `layout.rs`, and Tauri IPC wiring.
2. **Windows EXE & NSIS/MSI build:** Must run `BUILD_EXE.bat` / `BUILD_INSTALLERS.bat` on Windows to produce binaries and verify `header.bmp`, `sidebar.bmp`, and `hooks.nsh` install/upgrade/uninstall behavior interactively.
3. **Browser E2E / Shell UI checks:** Must run `test:e2e` and `test:shell` in an environment with Playwright Chromium installed.
4. **Word / LibreOffice compatibility:** Must manually open AW-004 generated `.docx` samples (custom B5 size, section breaks, first/even headers/footers) in Microsoft Word Desktop and LibreOffice Writer.
