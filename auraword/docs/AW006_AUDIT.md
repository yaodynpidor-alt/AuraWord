# AW-006 «VISUAL RESET» — Audit Report

Date: 2026-12-29
Environment: Linux x86_64 container (Node 22, no `.git`, no Rust/Cargo, no NSIS/`makensis`, no Windows, no Microsoft Word Desktop, no LibreOffice, no ONLYOFFICE, no Google Docs).

## Summary of Confirmed Findings & Fixes

| Area | Root Cause | Status in AW-006 |
|---|---|---|
| SmartArt audit floor | `smartart-audit.ts` previously ignored `minFontLong < 9 px` and only enforced `>= 9 px` on short text | **FIXED**: `>= 9 px` enforced across all non-empty scenarios (`min`, `mid`, `max`, `medium-ru`, `max long`, `long-de`), `drawingN.xml` check added, overlap grid upgraded to `24×24` |
| SmartArt OOXML `drawingN.xml` | `ooxml.ts` emitted duplicate `<dsp:cNvPr id="0" name=""/>` on every shape across all 78 layouts | **FIXED**: unique positive `id="1"` on group, `id = k + 2` on shapes, finite clamped EMU extents; `docx.ts` preserves Word `drawingN.xml` when `dsp:dataModelExt` is present (`0/78` OOXML defects) |
| SmartArt geometry & text wrapping | Dense multi-node lists/processes/hierarchies/timelines/equations collapsed below `9 px`; `shapes.ts` skipped readable sizes to keep a single German compound word unbroken | **IMPROVED**: Defects reduced **78 → 46 → 26 → 23 → 20** (`hard failures: 0`, `overlaps: 0`, `OOXML defects: 0`); 20 circular/radial/Venn/pie/gear/equationV/snake2/picBend extreme-density layouts remain honestly documented in `scripts/audit-data/smartart-known-defects.json` |
| SmartArt Word interactions | Missing multi-line outline paste, `hierPic` image picker in Text Pane, clear-image action, and `F2` / `Tab` shape shortcuts | **FIXED** in `src/smartart/ui.tsx` |
| NSIS GUI Installer & Uninstaller | Default Tauri v2 template installed to `%LOCALAPPDATA%\AuraWord` instead of `%LOCALAPPDATA%\Programs\AuraWord`; uninstaller only showed `MessageBox` | **CONFIGURED** (`src-tauri/installer/installer.nsi` with MUI2 + `nsDialogs` GUI wizard & checkboxes, `uninstaller-header.bmp`, `LICENSE` Apache-2.0, `tauri.conf.json`). **Live `makensis` compilation & Windows GUI test: `BLOCKED`** |
| `package-audit.mjs` weakness | `allowedOptionalPatterns` existed in `package-manifest.json` but was never enforced | **FIXED**: strict recursive allowlist + SHA256 digest printing + `installer.nsi` / `LICENSE` checks |
| `install-test.ps1` bugs | Installed `-PreviousInstaller` *after* current installer; broad ProgID scan; killed all host `msedgewebview2` | **FIXED**: real previous→current upgrade order, strict `.docx` association lookup, scoped `auraword.exe` process tree shutdown, namespaced temp cleanup assertion. **Execution: `BLOCKED` (no Windows/pwsh)** |
| Temp cleanup | No startup cleanup for stale namespaced app temp files | **ADDED** `cleanup_stale_app_temp` in `crates/auraword-core/src/fileio.rs` and wired into `src-tauri/src/main.rs` startup. **Rust verification: `BLOCKED` (no `cargo`/`rustc`)** |
| Repo hygiene & doc drift | Duplicate root `/docs/smartart/` generated files; `README.md` contradicted AW-005 claims | **FIXED**: removed duplicate root `/docs/`, fixed `smartart-audit.ts` to resolve paths from `auraword/`, updated `.gitignore` and `README.md` |

## Explicitly `BLOCKED` / `NOT TESTED`

- Git branch creation (`feature/aw006-visual-reset`): workspace has no `.git` directory.
- Rust toolchain (`cargo fmt --all -- --check`, `cargo check`, `cargo test`, `cargo clippy`): not installed.
- Windows installer build (`makensis`, Tauri NSIS/MSI bundles, `install-test.ps1`, GUI screenshots): requires Windows 10/11 + NSIS.
- External office rendering & editability (**Microsoft Word Desktop**, **Office Online**, **LibreOffice**, **ONLYOFFICE**, **Google Docs**): marked `NOT TESTED`.
