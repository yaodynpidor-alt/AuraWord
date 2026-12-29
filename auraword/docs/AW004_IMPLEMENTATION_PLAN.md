# AW-004 Implementation Plan (Stages A–H)

| Stage | Scope | Key Files | Status |
|---|---|---|---|
| **A** | Audit & baseline verification | `docs/AW004_AUDIT.md` | DONE |
| **B** | Rust document model & deterministic pagination engine + Tauri IPC | `crates/auraword-core/src/model.rs`, `layout.rs`, `lib.rs`, `src-tauri/src/main.rs` | CODE DONE; `cargo` compile/test **BLOCKED** (no `rustc`/`cargo` in container) |
| **C** | TS pagination engine, dynamic `@page` print CSS, visible `.hf` on print | `src/pagination.ts`, `src/types.ts`, `src/index.css`, `src/App.tsx` | DONE & unit-tested |
| **D** | DOCX `w:pgSz` custom sizes, section breaks (`.secbrk` ↔ `w:pPr/w:sectPr`), `default`/`first`/`even` headers & footers, ECMA-376 ordering | `src/docxRead.ts`, `src/docxWrite.ts`, `src/docx.ts`, `src/opcKeep.ts`, `scripts/aw004-docx-test.ts` | DONE & XSD-validated |
| **E** | SmartArt geometry audit & defect fixes (ratchet shrunk strictly) | `src/smartart/layouts.ts`, `src/smartart/shapes.ts`, `scripts/audit-data/smartart-known-defects.json` | DONE (37 → 29 flagged layouts, 23 stale defects fixed) |
| **F** | Per-document isolated version history, `Save As` race fix, safe AutoRecover retention | `src/session.ts`, `src/desktop.ts`, `src/App.tsx` | DONE & unit-tested |
| **G** | Remove/relabel UI stubs, Google Translate consent prompt, disable silent non-DOCX image auto-fetch, dictation privacy notice | `src/Ribbon.tsx`, `src/ContextMenu.tsx`, `src/App.tsx` | DONE (UI manual browser check **BLOCKED** — no Chromium) |
| **H** | Branded Windows NSIS installer/uninstaller (24-bit BMP artwork, hooks preserving user data by default, bilingual RU/EN selector, structural test) | `desktop/make-installer-art.mjs`, `src-tauri/installer/*`, `src-tauri/tauri.conf.json`, `scripts/installer-config-test.mjs` | CONFIG DONE & structurally tested; Windows NSIS build **BLOCKED** |

## Post-AW-004 Verification Required on Windows CI / Workstation
1. Run `cargo test --workspace` to compile and execute the 4 unit tests in `model.rs` and 7 unit tests in `layout.rs`.
2. Run `npm --prefix auraword run desktop:build` to build the signed/unsigned NSIS `.exe` and `.msi` installers and verify `header.bmp`/`sidebar.bmp`/`hooks.nsh` visually on Windows.
3. Run Playwright E2E/shell tests (`test:e2e`, `test:shell`) with Chromium installed.
4. Open round-tripped `.docx` files containing custom B5 `w:pgSz`, section breaks, and `first`/`even` headers/footers in Microsoft Word Desktop and LibreOffice Writer.
