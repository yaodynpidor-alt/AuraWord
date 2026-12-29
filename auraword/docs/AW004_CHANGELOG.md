# AW-004 Changelog

Branch: `feature/aw004-document-engine` (base commit `2013a01790f1f94e2b1a7fff782947aca745684e`).

## Added
- `auraword/crates/auraword-core/src/model.rs`: Serde document model (`Document`, `Section`, `Block`, `Paragraph`, `Run`, `Table`, `ImageBlock`, `ShapeBlock`, `SmartArtBlock`, `ChartBlock`, `EquationBlock`, `OpaqueBlock`, `Note`, `Comment`, `StyleDef`, `NumberingDef`, `ValidationReport`, `DocumentTransaction`), `preset_page_cm`, `validate_document`, and 4 unit tests.
- `auraword/crates/auraword-core/src/layout.rs`: Deterministic `paginate_document(&Document) -> LayoutResult` layout engine and 7 unit tests.
- `auraword/src/pagination.ts`: Pure TypeScript pagination engine (`geometryPx`, `hfForPage`, `paginateSections`, `paginateEditorDOM`, `buildPrintPageCss`).
- `auraword/desktop/make-installer-art.mjs`: Zero-dependency generator for branded 24-bit uncompressed BMP installer assets.
- `auraword/src-tauri/installer/header.bmp` (150×57, 24-bit BMP) and `sidebar.bmp` (164×314, 24-bit BMP).
- `auraword/src-tauri/installer/hooks.nsh`: Tauri v2 NSIS install/uninstall hooks (Start Menu & Desktop shortcuts, per-user uninstall metadata, running-app warning, user data preserved by default with `MB_DEFBUTTON2` confirmation).
- `auraword/scripts/installer-config-test.mjs`: Structural validator for `tauri.conf.json`, BMP artwork, and `hooks.nsh` (25 checks).
- `auraword/scripts/pagination-test.ts`: Unit tests for pagination, custom page sizes, dynamic print CSS, header/footer slots, and isolated version history (40 checks).
- `auraword/scripts/aw004-docx-test.ts`: DOCX round-trip + ECMA-376 XSD validation test for custom `w:pgSz`, section breaks, `titlePg`, `evenAndOddHeaders`, and 3 header/footer parts (18 checks).
- `auraword/docs/AW004_*.md` (8 engineering reports).

## Changed
- `auraword/crates/auraword-core/src/lib.rs`: exported `pub mod layout; pub mod model;`.
- `auraword/src-tauri/src/main.rs`: registered `validate_document_model` and `paginate_document` Tauri IPC commands.
- `auraword/src/types.ts`: added `SectionBreakKind`, variant `HFState`, `PageSettings.customCm`, `titlePg`, `evenOddHeaders`, `pageCmOf()`, `matchPageSize()`.
- `auraword/src/docxRead.ts`: reads `evenAndOddHeaders` from `word/settings.xml`, `default`/`first`/`even` headers/footers, `titlePg`, `sectionsCount`, and emits `<div class="secbrk" data-break="...">`.
- `auraword/src/docxWrite.ts`: writes custom `pageTwips`, serializes `.secbrk` to `<w:p><w:pPr><w:sectPr>`, writes `header1..3.xml` / `footer1..3.xml`, emits `<w:evenAndOddHeaders/>` in valid `CT_Settings` order (between `defaultTabStop` and `characterSpacingControl`), emits `<w:titlePg/>` only when enabled and before `w:docGrid`, fixed stray quote in `w:cols`.
- `auraword/src/opcKeep.ts`: `mergeSettingsXml` supports injecting `<w:evenAndOddHeaders/>` in valid `CT_Settings` position.
- `auraword/src/docx.ts`: forwarded new header/footer variant, `titlePg`, `evenAndOddHeaders`, and `sectionsCount` fields.
- `auraword/src/index.css`: removed hardcoded `@page { margin: 2cm; }`, styled `.secbrk`, stopped hiding `.hf` during `@media print`.
- `auraword/src/session.ts`: extended `DocSnapshot.hf` variants; added `VersionEntry`, `historyKeyFor`, `versionStore` (max 12 per doc).
- `auraword/src/desktop.ts`: stopped browser fallback `recoveryList()` from auto-deleting corrupt entries; added `recoveryRemoveCorrupt(name)`.
- `auraword/src/Ribbon.tsx`, `auraword/src/ContextMenu.tsx`, `auraword/src/App.tsx`: wired pagination/print CSS/HF variants/isolated history, fixed `Save As` stale-state race, preserved failed recovery entries, removed `Встреча`/`Покупка Microsoft 365` stubs, relabeled Help/Feedback/Spelling honestly, added Google Translate privacy consent modal, disabled silent external image auto-fetch on non-DOCX import, added dictation speech-service privacy notice.
- `auraword/src/smartart/shapes.ts` & `auraword/src/smartart/layouts.ts`: fixed SmartArt geometry defects; shrunk `auraword/scripts/audit-data/smartart-known-defects.json` (37 → 29 layouts, 94 → 38 soft findings).
- `auraword/src-tauri/tauri.conf.json`: added publisher, descriptions, copyright, license, bilingual RU/EN selector, branded BMP images, and `hooks.nsh`.

## Preserved Unchanged
- AW-003 hardening (`build-exe*.mjs`, `full-qa.mjs`, `FULL_QA.bat`, `.github/workflows/ci.yml`, `auraword-core` `quick-xml` & `fileio.rs`).
- `auraword/SESSION.patch` remains unapplied.
