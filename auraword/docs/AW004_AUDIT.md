# AW-004 Audit — AuraWord Baseline & Defect Map

- **Branch:** `feature/aw004-document-engine`
- **Base commit (HEAD):** `2013a01790f1f94e2b1a7fff782947aca745684e` (with AW-003 hardening and dev-server fixes kept intact in working tree)
- **Environment:** Linux container, `Node v22.24.0`, `npm 10.9.9`
- **Unavailable toolchains:** `cargo` / `rustc`, Windows/WebView2/NSIS (`makensis`), Playwright Chromium, Microsoft Word / LibreOffice / ONLYOFFICE / Google Docs

## Confirmed Baseline Defects Addressed in AW-004

1. **Missing Rust document model & deterministic pagination engine**
   - `auraword-core` had file I/O and XML inspection only; no typed `Document`/`Section`/`Block` model or layout engine.
   - Tauri IPC had no `validate_document_model` / `paginate_document` commands.
2. **Naive pagination & broken print CSS**
   - Editor page count relied on total-height division instead of block/line/table/section/footnote-aware layout.
   - `src/index.css` hardcoded `@page { margin: 2cm; }` and hid `.hf` (headers/footers) under `@media print`.
3. **DOCX interoperability gaps**
   - Non-preset paper sizes (`w:pgSz`) were lost when snapping to hardcoded presets.
   - Mid-document section breaks (`<w:pPr><w:sectPr>`) had no semantic editor representation or round-trip.
   - Header/footer variants (`default`/`first`/`even`), `<w:titlePg/>`, and `<w:evenAndOddHeaders/>` were not round-tripped.
   - ECMA-376 child ordering hazards: `<w:titlePg>` in `CT_SectPr` and `<w:evenAndOddHeaders>` in `CT_Settings`.
4. **SmartArt geometry defects**
   - Baseline `audit:smartart` reported **37 flagged layouts**, **0 hard failures**, **94 soft findings** across 78 layouts (`shape-overlap` on `chevron1`, `closedChevron`, `incArrows`, `procArrows`, `cycleSeg`, `pie`, `orgHalf`, `hierPic`; `text-overlap` on `vennStacked`; `text-overflow` on 16 layouts).
5. **Version history, Save As race & AutoRecover safety**
   - Version history was stored in a single global key (`LS_VER`), leaking snapshots across documents.
   - `Save As` had a stale React state race when computing the saved signature (`markSaved()`).
   - Failed/corrupt recovery entries risked silent deletion in `restoreRecovery` and browser fallback `recoveryList()`.
6. **UI stubs & privacy disclosures**
   - Non-functional/misleading buttons (`Встреча`, `Покупка Microsoft 365`, `Предложения Редактора: отображено`, `Отправить отзыв в корпорацию Майкрософт`, fake section break).
   - Missing consent prompt before opening external Google Translate URL.
   - Silent external image auto-fetch on non-DOCX imports.
   - Missing browser speech-service privacy note in dictation pill.
7. **Minimal Windows NSIS installer config**
   - `src-tauri/tauri.conf.json` lacked branded header/sidebar BMP assets, publisher/description/copyright metadata, language selector, and safe uninstall hooks preserving user data by default.

## AW-003 Baseline Status
- All AW-003 scripts (`build-exe-lib.mjs`, `build-exe.mjs`, `build-exe-test.mjs`, `full-qa.mjs`, `FULL_QA.bat`, `.github/workflows/ci.yml`, `auraword-core` `quick-xml 0.42.0` inspection, `fileio.rs` retention) remain intact and passing where runnable on Linux.
- `auraword/SESSION.patch` was NOT applied.
