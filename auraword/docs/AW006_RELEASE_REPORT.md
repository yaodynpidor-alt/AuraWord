# AW-006 Release & Test Report

## Honest Status Summary

- **Web/UI & TypeScript Checks**: executed in Linux container (see final run output).
- **SmartArt Audit**: `78` layouts audited (`26 word-mapped`, `52 custom-auraword`). Defects reduced from `78` (after adding OOXML `drawingN.xml` & `>= 9 px` all-scenario checks) → `20` honest density-constrained baseline entries (`0` hard failures, `0` OOXML defects, `0` overlaps, `0` duplicate-geometry groups).
- **XSD Validation**: local ECMA-376 validation via `npm run test:xsd`.
- **Installer/Package Config Tests**: structural checks pass via `installer-config-test.mjs` and strict `package-audit.mjs`.

## `BLOCKED` / `NOT TESTED` Checks

| Check | Status | Reason |
|---|---|---|
| Git branch `feature/aw006-visual-reset` | **BLOCKED** | Imported workspace has no `.git` directory |
| `cargo fmt --all -- --check` | **BLOCKED** | Rust toolchain not installed |
| `cargo check` / `cargo test` / `cargo clippy` | **BLOCKED** | Rust toolchain not installed |
| Windows EXE / NSIS / MSI compilation (`makensis`) | **BLOCKED** | Requires Windows + NSIS |
| `scripts/win/install-test.ps1` execution | **BLOCKED** | Requires Windows + PowerShell |
| Microsoft Word Desktop / Office Online / LibreOffice / ONLYOFFICE / Google Docs | **NOT TESTED** | External office suites unavailable in this container |

## Changed Areas (AW-006)

- SmartArt audit & OOXML: `auraword/scripts/smartart-audit.ts`, `auraword/src/smartart/ooxml.ts`, `auraword/src/docx.ts`, `auraword/src/smartart/render.ts`, `auraword/src/smartart/layouts.ts`, `auraword/src/smartart/shapes.ts`, `auraword/scripts/audit-data/smartart-known-defects.json`
- SmartArt Word interactions: `auraword/src/smartart/ui.tsx`
- Word reference kit: `auraword/scripts/gen-word-reference-kit.ts`, `auraword/docs/aw006/smartart-reference/`
- GUI Installer/Uninstaller & hygiene: `/LICENSE`, `auraword/src-tauri/tauri.conf.json`, `auraword/src-tauri/installer/installer.nsi`, `auraword/src-tauri/installer/uninstaller-header.bmp`, `auraword/src-tauri/installer/hooks.nsh`, `auraword/src-tauri/installer/package-manifest.json`, `auraword/scripts/package-audit.mjs`, `auraword/scripts/installer-config-test.mjs`, `auraword/scripts/win/install-test.ps1`
- Temp cleanup & repo hygiene: `auraword/crates/auraword-core/src/fileio.rs`, `auraword/src-tauri/src/main.rs`, `/.gitignore`, `/auraword/.gitignore`, `/README.md`, `/.github/workflows/ci.yml` (and removed stray root `/docs/` duplicates)
