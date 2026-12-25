# AuraWord Repair & Migration Plan

Date: 2026-12-25
Branch: `arena/46455f6b-auraword` (base `46a1149` on `main`)
Status: foundation laid; web implementation preserved; Rust core created;
**Rust verification is Blocked in the current sandbox (no rustc/cargo)** —
see "Verification" below. Nothing below claims a check that did not run.

## 1. Audit result (what existed before this pass)

The repository contained a working Next.js/TypeScript web implementation of
AuraWord (React editor over a PostgreSQL-backed document API), plus a web
parity pass implementing Track Changes, DOCX comments/footnotes/revisions,
references, charts/equations/SmartArt approximations, mail merge, view modes,
themes and Heading 7–9 (`AURAWORD_WORD_PARITY_2026.md`).

Structural problems found by the audit, which the MASTER PROMPT targets:

| # | Problem | Evidence |
|---|---------|----------|
| 1 | HTML/DOM was the document source of truth in the web app; DOCX import/export went through HTML + string-token surgery (`src/lib/docxPrepare.ts`, `docxAugment.ts`). | `src/components/AuraWord.tsx`, `src/lib/dom.ts` |
| 2 | No native desktop application: the product only ran in a browser. | repo layout (no Rust, no Tauri/Electron) |
| 3 | Unknown DOCX parts had no preservation contract in the web path beyond the parts the token surgery knew about. | `docxPrepare.ts` consumed a fixed part list |
| 4 | No section model with per-section headers/footers in the web model. | `src/lib/types.ts` (`DocState` page JSONB) |
| 5 | Charts/SmartArt/OMML degraded to SVG/HTML approximations on DOCX export. | `src/lib/chart.ts`, `equation.ts` |

## 2. Decision

Migrate toward a **Rust-core Windows desktop application**, preserving the
web implementation until each feature has a verified Rust equivalent.
Rust owns: document model, editing/history model, layout, OOXML import/export,
and business logic. The desktop shell is native Win32 via FFI in
`crates/auraword-desktop` (no web view). The Next.js app remains in-tree as
the reference implementation and fallback; it is not deleted.

Branch note: the MASTER PROMPT asked for a dedicated working branch
(`feature/word-parity-implementation`). The execution environment tracks this
session on `arena/46455f6b-auraword`; per platform rules all work stays on
that branch. No other branch was created or pushed.

## 3. What was done in this pass

### 3.1 Documentation set (this pass)
- `AURAWORD_REPAIR_PLAN.md` (this file)
- `AURAWORD_ARCHITECTURE.md` — Rust workspace architecture & module boundaries
- `AURAWORD_TEST_PLAN.md` — test strategy and exact commands
- `AURAWORD_KNOWN_LIMITATIONS.md` — honest gap list
- `AURAWORD_FEATURE_MATRIX.md` — updated with a Rust-desktop column

### 3.2 Rust workspace scaffold (std-only, offline-buildable)
Created a Cargo workspace with five crates:

| Crate | Responsibility | Status |
|-------|----------------|--------|
| `auraword-model` | Structured document model: paragraphs, tables, sections, styles, comments, notes, charts/diagrams/OMML/images as typed nodes with raw XML payloads; preserved-parts store | Implemented + unit tests |
| `auraword-editor` | Selection model, insert/delete/split transactions, undo/redo, Track Changes marking, char/para formatting ops | Implemented + unit tests |
| `auraword-layout` | Deterministic measurer, word wrap, pagination, tables, keep-with-next; platform measurer behind a trait | Implemented + unit tests |
| `auraword-ooxml` | Self-contained ZIP (inflate/deflate/LZ77) + small XML DOM; DOCX import (styles/comments/notes/sections/tables/hyperlinks/fields/charts/diagrams/equations/images/tracked changes) and export with preserved unknown parts | Implemented + integration tests |
| `auraword-desktop` | Native Win32 window (FFI, no external crates): GDI rendering, keyboard editing, IME committed-string input, DPI awareness, system light/dark, save/open DOCX | Implemented (v0 shell) — **not yet compile-verified** (no toolchain in sandbox) |

Deliberately dependency-free: every crate uses only `std`, so
`cargo build` works offline wherever a Rust toolchain exists, and the
dependency surface cannot silently break.

### 3.3 OOXML round-trip contract (new guarantee)
- Parts the model does not semantically rebuild (theme, fontTable,
  numbering, embeddings/OLE, images, customXml, anything unknown) are stored
  in `Document::preserved_parts` and re-emitted **byte-for-byte**, with their
  original relationships (`preserved_rels`) and content types
  (`content_types`). Covered by `unknown_parts_preserved` integration test.
- Charts/SmartArt/OMML/pictures keep verbatim raw XML in the model and are
  re-emitted from it; newly created charts/diagrams get generated
  DrawingML parts from their editable data.
- Footnote/endnote separator ids (0/1) are regenerated; user note ids are
  remapped away from 0/1 if necessary.

## 4. Phased plan forward

### P0 — Foundation hardening (next)
1. Install Rust toolchain (stable >= 1.75) and run the full check suite
   (see `AURAWORD_TEST_PLAN.md`). Fix whatever the first compile reveals —
   the desktop FFI code in particular has **not** been compiled yet.
2. Open generated DOCX files in Microsoft Word and LibreOffice; record
   results in `AURAWORD_DOCX_COMPATIBILITY.md`. Fix any Word repair prompts.
3. Mouse editing in the desktop shell: click-to-caret via layout hit-testing,
   selection drag, double-click word select.
4. Real file dialogs (GetOpenFileNameW/GetSaveFileNameW) replacing the
   command-line/`document.docx` v0 paths.

### P1 — Professional editing completion
- Ribbon (Home/Insert/Layout) rendered natively in the desktop window;
  Backstage (New/Open/Save/Save As/Print) with real commands.
- Rulers, status bar with page/word counts, zoom.
- Print path (GDI PrintDlg + spooler) and PDF export (render pages to PDF
  via a Rust PDF writer behind the layout result).
- Tables: cell merge/split UI, borders/shading editing, repeat header rows.
- Lists: numbering model + numPr round-trip (numbering.xml is preserved
  today but list semantics are not yet modeled).

### P2 — Complex objects
- OMML linear-text parser/editor for equations (raw XML preserved meanwhile).
- Chart editor UI over `ChartData`; SmartArt node editor over `DiagramData`.
- Bibliography/citations, index, cross-references beyond TOC field.

### P3 — Review & language tools
- Compare documents (two-model diff producing revisions).
- Restrict editing; comments pane with resolve/reply.
- Spelling (hunspell dictionaries) and grammar placeholders honestly scoped.

### P4 — Only where honestly supportable
- Mailings/mail merge from the model.
- Developer tab: XML part browser over preserved parts.
- Macros: **not planned**; `.docm` remains preserved-but-inert. VBA will not
  be faked.
- Coauthoring: only with a real sync backend; not in scope until then.

## 5. Preservation rules (binding for all future work)
1. Never delete the web implementation until the parity checklist in
   `AURAWORD_FEATURE_MATRIX.md` shows the Rust app reaching "implemented"
   for the same rows.
2. Unknown/unmodeled OOXML parts are preserved or the user is warned —
   never silently dropped. (Current state: preserved; UI warning not yet
   surfaced — P0 item.)
3. No feature is marked implemented unless it works end-to-end: edit →
   save → reopen → DOCX round-trip.
4. Buttons without commands, decorative images, and dummy settings are
   defects, not features.

## 6. Verification status for this pass

| Check | Result |
|-------|--------|
| `npm test` (web suite, pre-existing) | 13/13 pass (from the web parity pass; unchanged code paths) |
| `npm run typecheck` | clean (web pass) |
| `npm run build` | succeeds (web pass) |
| `cargo fmt --check` / `cargo check` / `cargo test` / `cargo clippy` | **Blocked — no Rust toolchain in sandbox** (`cargo: command not found`; rustup cannot be fetched from allowed hosts). Commands recorded in `AURAWORD_TEST_PLAN.md` for the first machine with Rust. |
| DOCX opened in Word/LibreOffice | **Not verified** for Rust-generated files (no Word/LibreOffice in sandbox) |
| Windows `.exe` produced | **Not built** — requires a Windows Rust target (`x86_64-pc-windows-msvc` or `-gnu`) |

These blockers are environmental, not code claims. The Rust code was written
conservatively (std-only, no exotic features) specifically so the first
compile on a tooled machine is expected to be close to clean, but "expected"
is not "verified" and is not presented as such anywhere in this repo.
