# AW-005 HALO — Baseline Audit (AW-004 → AW-005)

**Branch:** `feature/aw005-halo`  
**Baseline:** AW-004 commit `aff73fd2449cfaa68d08633f8013850c793dc122`  
**Environment:** Linux container (`node v22.24.0`, `npm`, `python3`, `playwright-cli`, `unzip`, `xmllint-wasm` with local ECMA-376 XSDs). No `rustc`/`cargo`, no Windows NSIS/MSI, no Microsoft Word Desktop, LibreOffice Writer, ONLYOFFICE, or Google Docs installed.

---

## 1. Defects Identified in AW-004 & Resolution Status

| # | Area | AW-004 Defect | AW-005 Resolution | Status |
|---|------|---------------|-------------------|--------|
| 1 | SmartArt tree ops | `addShape(..., "above")` broken / missing wrapper behavior; `addAssistant()` did not match Word Text Pane order; `addBullet()` allowed bullets on unsupported layouts and assistants | Implemented recursive `wrapAbove()`, `appendAssistant()` (placed after regular siblings in Text Pane while rendering between parent and regular children), `ops.promote()` clears `asst` at level 1, per-layout `layoutCapabilities(L)` enforcing `bulletMode` | **FIXED** |
| 2 | SmartArt UI | `Enter` in Text Pane had dead focus logic; no IME `isComposing` guard; no layout compatibility warnings; no hidden-node/cramped-text warnings | `addShape()` returns created node ID for reliable focus; added IME guard & `Alt+Shift+Arrows`; `SADialog` warns before destructive/incompatible switches; `TextPane` shows `↳` assistant glyph, hidden-node banner, and `< 9px` legibility warning | **FIXED** |
| 3 | SmartArt geometry | 29 flagged layouts, 38 soft findings (`small-text`: 24, `text-overflow`: 5, `shape-overlap`: 2, `tiny-shape` regressions on dense trees) | Multi-column/2-row/serpentine wrapping (`vBulletList`, `vBlockList`, `vBoxList`, `groupedList`, `linedList`, `vChevronList`, `vCurved`, `vProcess`, `chevronProc`, `blockProcess`, `equation`, `arrowsRel`), dense `treeBuild` grid wrap & min size clamps (`capH >= 10`, avatar `>= 10`), truncated apex plateau on `pyramid`; two-pass `fit()` preferring `9px` floor before falling back to `5px` with logged warnings | **FIXED** (29 → 0 defective, 38 → 0 soft) |
| 4 | SmartArt catalog honesty | Ambiguous origin / risk of implied Microsoft Word mapping across all 78 layouts | Added explicit `origin: "word-mapped" | "custom-auraword"` (26 word-mapped, 52 custom AuraWord); exported custom layouts tagged `[AuraWord custom layout: <id>]` in `<dgm:desc>`; generated `docs/smartart/catalog.json` | **FIXED** |
| 5 | SmartArt OOXML | `FONTRULE` emitted `fact="NaN" max="NaN"`; dead `m.rtl ? "" : ""` ternary; `bulletEnabled` hardcoded; duplicate `word/diagrams/dataN.xml` write in `src/docx.ts`; no `dml-diagram.xsd` validation | Removed `NaN` rules (`<dgm:rule type="primFontSz" val="9"/>`), fixed RTL ternary, derived `bulletEnabled` from `geo.bullets`, registered rels before single `dataN.xml` write; validated all 78 layouts (312 XML parts) against `dml-diagram.xsd` | **FIXED** |
| 6 | DOCX import fallback | Silent fallback to Mammoth in `src/docx.ts` could silently overwrite original `.docx` on Save | `readDocx()` now returns `fallback: "mammoth"` and `fallbackReason`; `src/App.tsx` displays explicit warning modal and detaches `path`/`handle`/`kept` so Save forces Save As | **FIXED** |
| 7 | Rust pagination wiring | `paginate_document` Tauri command existed in Rust but was not wired into active React UI | Added `buildRustDocumentModel()` in `src/pagination.ts`, `desktopPaginateDocument()` in `src/desktop.ts`, and wired `isDesktop()` path in `src/App.tsx` with clean TS fallback in browser mode | **FIXED** (Rust compile/runtime `BLOCKED`) |
| 8 | Windows installer | No explicit `startMenuFolder`, no `PREINSTALL` running-process retry loop, risk of duplicated Uninstall registry metadata, no manifest hygiene audit | Set `startMenuFolder: "AuraWord"`, added `NSIS_HOOK_PREINSTALL` & retry-loop `NSIS_HOOK_PREUNINSTALL`, removed duplicated `DisplayName`/`DisplayVersion`/`Publisher` and `DeleteRegKey` on Uninstall, preserved user data with `MB_DEFBUTTON2` (default NO), created `package-manifest.json` + `scripts/package-audit.mjs`, tightened `scripts/win/install-test.ps1` | **FIXED** (Windows execution `BLOCKED`) |

---

## 2. Subtle Behavior Note Observed in Browser Check

When switching an existing Organization Chart (1 root with 4 descendants) to `Простая матрица` (`matrix1`), AuraWord intentionally preserves the tree structure without flattening children into separate matrix quadrants. The single top-level item occupies 1 of 4 quadrants (with descendants rendered as bullets inside it), 3 quadrants remain empty, and the toast warning explicitly notifies the user that all data is preserved and depth/assistant limits differ.

---

## 3. Verification Boundaries (Honest Status)

- **Verified locally (`PASS`):** TypeScript check, unit tests (SmartArt geometry/compat/format/round-trip/audit, OPC/IMG/REV/paste/styles/math/shapes), ECMA-376 `wml.xsd` + `dml-diagram.xsd` validation, installer config/manifest static audit, Vite production build, DOCX fixture generation & OPC rel checks, headless Chromium interactive verification (`playwright-cli`).
- **Cannot run in this Linux container (`BLOCKED` / `NOT TESTED`):** `cargo test` / Rust build, Windows NSIS/MSI packaging & live install/upgrade/uninstall tests, Microsoft Word Desktop, LibreOffice Writer, ONLYOFFICE Desktop Editors, Google Docs.
