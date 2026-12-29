# AW-005 HALO — Changelog

**Branch:** `feature/aw005-halo`  
**Base:** AW-004 (`aff73fd2449cfaa68d08633f8013850c793dc122`)

## SmartArt Engine & UX
- **Tree semantics (`src/smartart/model.ts`):** Added `outlineRows()`, `maxDepthOf()`, `countAssistants()`, `countNodes()`; fixed `ops.addShape(..., "above")` via recursive `wrapAbove()`; updated `ops.addAssistant()` via `appendAssistant()` to match Microsoft Word Text Pane order (after regular siblings, rendered between parent and regular children); blocked bullets on assistants; cleared `asst` when promoting to level 1.
- **Capabilities & honest catalog (`src/smartart/layouts.ts`):** Added `BulletMode`, `LayoutOrigin`, `LayoutCapabilities`, and `layoutCapabilities(L)`. Accurately marked 26 word-mapped layouts and 52 custom AuraWord layouts. Generated `docs/smartart/catalog.json`.
- **Geometry fixes (`src/smartart/layouts.ts`):** Resolved all 29 flagged layouts and 38 soft findings from AW-004 with multi-column/2-row/serpentine wrapping, dense `treeBuild` grid wrap, minimum shape clamps (`orgHalf` cap height `>= 10px`, `hierPic` avatar `>= 10px`), and truncated apex plateau on `pyramid`.
- **Two-pass text fitting (`src/smartart/render.ts`):** Prefer `9px` legibility floor before falling back to `5px` to prevent clipping; emit `legibilityWarnings` and `lowTextCount` whenever font drops below `9px`.
- **Editor UI (`src/smartart/useSmartArt.ts`, `src/smartart/ui.tsx`):** Returned created node ID from `addShape()` fixing `Enter` focus in Text Pane; added IME `isComposing` guard, `Alt+Shift+Arrows` outline controls, `↳` assistant glyph, hidden-node & cramped-text warning banners, and pre-switch compatibility warning + layout origin label in `SADialog`.

## OOXML & DOCX Interoperability
- **SmartArt OOXML (`src/smartart/ooxml.ts`):** Removed `fact="NaN" max="NaN"` from `FONTRULE` / `DEFAULT_LAYOUT_BODY`; fixed dead RTL ternary; wired `bulletEnabled` to `geo.bullets`; added `hier` (`asst`/`vertical`/`horizontal`) and inverted `pyra` (`fromB`) metadata; tagged custom layouts `[AuraWord custom layout: <id>]` in `<dgm:desc>`.
- **DOCX writer/reader (`src/docx.ts`, `src/App.tsx`):** Removed duplicate `word/diagrams/dataN.xml` ZIP write; surfaced Mammoth fallback (`fallback: "mammoth"`, `fallbackReason`) with modal warning and detached file `path`/`handle`/`kept` so Save cannot silently overwrite the original `.docx`.
- **XSD & audit tooling (`scripts/xsd-test.ts`, `scripts/smartart-audit.ts`, `scripts/smartart-compat-test.ts`):** Validated all 78 SmartArt layouts (312 XML parts) against `dml-diagram.xsd` + negative test; added narrow-phase contour overlap check and zero-`NaN` checks; cleared all 32 fixed entries in `smartart-known-defects.json`.

## Rust Core Wiring
- **Pagination IPC (`src/pagination.ts`, `src/desktop.ts`, `src/App.tsx`):** Added `buildRustDocumentModel()` matching `auraword-core::model::Document` Serde schema and `desktopPaginateDocument()` invoking Tauri `paginate_document` in desktop mode with TS fallback in browser mode.

## Windows Installer & Hygiene
- **NSIS & manifest (`src-tauri/tauri.conf.json`, `src-tauri/installer/hooks.nsh`, `src-tauri/installer/package-manifest.json`):** Added `startMenuFolder: "AuraWord"`; added `MB_RETRYCANCEL` running-process guards on both `PREINSTALL` and `PREUNINSTALL`; removed duplicated Uninstall registry keys and `DeleteRegKey`; preserved user data with default **NO** prompt (`MB_DEFBUTTON2`); added production package allowlist/forbidden-pattern manifest.
- **Verification scripts (`scripts/package-audit.mjs`, `scripts/installer-config-test.mjs`, `scripts/win/install-test.ps1`):** Added automated manifest/config hygiene audit, tightened exact `%LOCALAPPDATA%\Programs\AuraWord\auraword.exe` check, and added `-PreviousInstaller` upgrade test option.
