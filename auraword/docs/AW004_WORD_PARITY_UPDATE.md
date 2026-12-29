# AW-004 Word Parity Update

This document records factual parity changes introduced in AW-004 without overstating unverified desktop/Word parity.

## Improved Areas
- **Pagination model:** Added pure TypeScript (`src/pagination.ts`) and Rust (`auraword-core::layout`) deterministic pagination supporting per-section geometry, section breaks (`nextPage`, `continuous`, `evenPage`, `oddPage`), padding pages, `pageBreakBefore`, `keepLines`, `keepWithNext`, `widowControl`, table row splitting with repeating header rows, and footnote height reservation.
- **Printing:** Replaced hardcoded `@page { margin: 2cm; }` with dynamic `buildPrintPageCss(page)` honoring paper preset, `customCm`, orientation, margins, and background color. Headers/footers (`.hf`) are no longer hidden under `@media print`.
- **Sections & paper sizes:** Preserves non-preset OOXML `w:pgSz` values via `customCm` (`matchPageSize` tolerance `0.25 cm`). Mid-document `<w:pPr><w:sectPr>` round-trips as `<div class="secbrk" data-break="...">`.
- **Headers & footers:** Supports `default`, `first` (`w:titlePg`), and `even` (`w:evenAndOddHeaders`) variants across read, write, UI toggles, and `hfForPage()` slot selection.
- **Version history & recovery:** Version history is isolated per document (`historyKeyFor(docId, path)`, capped at 12 full `DocSnapshot` entries). Fixed `Save As` stale-state race (`sigNow`/`markSaved`). Corrupt/failed recovery entries are preserved instead of silently deleted.
- **Honest UI surface:** Removed fake `Встреча` and `Покупка Microsoft 365` stubs; relabeled `Предложения Редактора` → `Орфография: браузер/выкл.`, Help/Feedback labels accurately; added consent dialog before Google Translate external URL; added speech-service privacy notice in dictation pill; disabled silent external image auto-fetch on non-DOCX imports.
- **SmartArt:** Reduced geometry audit defects from 37 → 29 flagged layouts and 94 → 38 soft findings across all 78 layouts (0 hard failures, 0 `text-overlap`, all non-radial `shape-overlap` eliminated).

## Still Partial / Out of Scope
- Live Microsoft Word Desktop / LibreOffice / ONLYOFFICE / Google Docs visual parity is **NOT TESTED** in this Linux container.
- Rust `auraword-core` pagination engine is written and wired into Tauri IPC, but compilation/execution is **BLOCKED** until run on a host with `cargo`/`rustc`.
- SmartArt extreme-density layouts (`equation1`, `equationV`, `hierPic`, `pyramid1`, `pyramidInv`) still exhibit `text-overflow` at maximum node counts with 67-char strings on a 576×360 canvas, and `cycleSeg`/`pie` still trigger AABB `shape-overlap` warnings due to diagonal wedge bounding boxes.
