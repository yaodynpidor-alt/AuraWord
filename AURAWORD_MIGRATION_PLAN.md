> **Historical Rust migration plan.** The original phases and requirements remain
> preserved below. The approved C++20 native transition is documented in
> [`native/MIGRATION_PLAN.md`](native/MIGRATION_PLAN.md) and
> [`native/ARCHITECTURE.md`](native/ARCHITECTURE.md).

# AuraWord Migration Plan (Rust Desktop)

Companion: `AURAWORD_REPAIR_PLAN.md` (audit + preservation rules),
`AURAWORD_ARCHITECTURE.md` (current structure), this file = forward
engineering plan with concrete files/modules and exit criteria per phase.
Target spec: `WORD_COMPLETE_FEATURE_CATALOG.md`.

## Architecture decisions (Phase C output)

1. **Core stays Rust, std-first but not std-only.** The hand-written ZIP/XML
   engines were justified to make the first build offline-proof. After the
   first green `cargo build` (exit criterion of P0), evaluate replacing them
   with maintained crates (`zip`, `roxmltree`/`quick-xml`) behind the same
   module APIs — decision criteria: fuzz-resistance, correctness on
   Word-produced files, maintenance. Self-written parsers must pass the
   corrupted-file tests (§AURAWORD_TEST_PLAN) or be replaced.
2. **Command registry** (`auraword-commands` or `editor::commands`):
   every catalog command becomes a registered `Command { id, label,
   shortcut, execute(ctx), can_execute(ctx) }`. Ribbon buttons, menus,
   accelerators, and KeyTips all dispatch through it — no UI-direct
   document mutation, no dead buttons (a button exists only if a command
   with real execution is registered).
3. **Undo model upgrade**: current before/after paragraph snapshots →
   operation-based transactions carrying selection before/after, so Undo
   restores caret/selection and object state, and long ops can be chunked
   with progress/cancellation (large documents).
4. **Layout backend**: implement DirectWrite measurer behind `Measurer`
   trait (`crates/auraword-layout/src/directwrite.rs`, `#[cfg(windows)]`,
   FFI to dwrite.dll: IDWriteFactory/CreateTextLayout for shaping, metrics,
   hit-testing). `ApproxMeasurer` remains for tests/headless. Add:
   grapheme-cluster segmentation (unicode-segmentation or DWrite analysis),
   bidi/shaping via DWrite, tab-stop layout, widow/orphan + keep-lines,
   footnote area reservation, column balancing, table page-splitting.
5. **Package model**: split `auraword-ooxml` read/write around an explicit
   `OpcPackage` (parts map + rels graph + content types) so preservation is
   structural, not ad-hoc; add numbering model (`Numbering` in model crate),
   header variants (default/first/even), sdt nodes, shape/textbox inline
   types beyond raw Image fallback.
6. **UI crate split**: `auraword-desktop` grows modules: `window.rs`
   (already main.rs frame), `ribbon.rs`, `backstage.rs`, `canvas.rs`
   (paint + hit test + mouse), `statusbar.rs`, `dialogs.rs`, `theme.rs`
   (design tokens from WORD_VISUAL_SPEC once measured). Direct2D for
   rendering (vs GDI TextOut v0) with DWrite text.
7. **Storage**: file dialogs via comdlg32 FFI (GetOpenFileNameW etc.),
   recent-files list, AutoRecover snapshots to app-data dir, file locking
   (.~lock style temp+rename save), conflict detection by mtime/hash.
8. **Search/spelling**: search stays in editor core (find/replace over
   model, format-aware); spelling via hunspell FFI or pure-Rust aff engine
   behind a trait — editor pane surfaces results; dictionaries are data
   files, not network at runtime.

## Phases with concrete tasks & exit criteria

### P0 — Compilable, correct foundation (BLOCKER: toolchain)
- [ ] Install Rust ≥1.75 (Windows MSVC + GNU mingw targets); run fmt/check/test/clippy; fix all errors (audit already fixed: model variants, FieldState, write.rs syntax, desktop Measurer — see commit 81f79a1).
- [ ] `cargo build --release -p auraword-desktop` → `auraword.exe` launches on Windows; smoke: open a Word-created DOCX, type, save, reopen.
- [ ] Open Rust-generated DOCX in Word + LibreOffice; record in AURAWORD_DOCX_COMPATIBILITY; fix repair prompts.
- [ ] Mouse: hit-testing from LayoutResult (canvas.rs), click caret, drag select, wheel scroll, double-click word (model needs word-boundary util in editor).
- [ ] File dialogs (open/save-as) + recent files; unsaved-changes prompt already in shell — verify.
- [ ] Command registry skeleton; wire existing ops (type/undo/save/open) through it.
- Exit: green CI-equivalent local run of all four cargo commands + manual Word-open checklist recorded.

### P1 — Daily Word parity
- Ribbon Home/Insert/Layout/Design/View with real commands (registry), Backstage (New/Open/Save/Save As/Export PDF/Print), rulers, status bar (page/word count/language/zoom), QAT.
- Full tables (merge/split/resize/borders/shading/repeat header/sort), styles UI (gallery/pane/new/modify/inheritance in model), lists (numbering model + numbering.xml semantic read/write).
- Pictures insert (file → preserved part + Inline::Image proper), shapes minimal (rect/line/textbox as DrawingML sp with raw preservation + basic props), headers/footers editing (all variants), page numbers field, hyperlinks, bookmarks, TOC field w/ update, footnotes UI, find/replace incl. format search, Go To.
- Print (GDI/Win32 spooler via PrintDlg) + PDF export (render LayoutResult to PDF via own writer or `printpdf` crate evaluated).
- Multiple documents/windows, options dialog (subset that actually binds to settings store), themes light/dark/system fully.
- Exit: parity matrix rows for P1 catalog items move to IMPLEMENTED_UNVERIFIED→VERIFIED with tests incl. Word-open checks on a Word-created fixture corpus.

### P2 — Complex objects
- OMML: linear-format parser ⇄ structure tree editor (fractions, roots, scripts, integrals, matrices), equation gallery templates.
- Charts: chart editor over ChartData + embedded workbook generation (minimal xlsx via own zip writer, evaluated) + caches; SmartArt: layout engine for common layouts (list/process/cycle/hierarchy) rendering to DrawingML shapes + dataModel generation incl. colors/layout parts where feasible.
- Citations/bibliography (Sources.xml store), captions+TOF, index, TOA fields with update.
- Exit: scenario tests from master prompt §11.2 (SmartArt/chart/equation/tables/sections) pass incl. Word re-open.

### P3 — Review & language tools
- Track Changes full types (format/move revisions in model), comments threads+resolve+mentions (data), compare/combine (model diff → revisions), restrict editing enforcement in editor.
- Editor pane: spelling (hunspell), grammar rules subset honest scope, thesaurus (wordnet data), accessibility checker rules.
- Exit: §11.2 track-changes/comments scenarios pass.

### P4 — Ecosystem (only if real)
- Mail merge complete (data source via CSV/XLSX readers, rules engine, output docs), envelopes/labels.
- Draw/ink (Windows Ink APIs via FFI), Developer tab (XML part browser over preserved parts, content controls model), macro *recorder* for own command macro format (explicitly NOT VBA).
- Co-authoring only with a real sync server design (out of scope until designed).
- Exit: each item individually verified or marked UNSUPPORTED_WITH_REASON.

## Dependencies between phases
P0 blocks everything (no compile = no claim). Numbering model (P1) blocks
list editing in P2+; package model refactor (P0/P1) blocks P2 object work;
DirectWrite (P1) blocks visual parity work; command registry (P0) blocks
ribbon (P1). Web app frozen feature-wise during P0–P1 except critical
fixes; removal only at parity gate.
