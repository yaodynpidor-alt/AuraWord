# AuraWord Test Plan

Date: 2026-12-25

## 1. Environments & honest status

| Suite | Where it runs | Status as of 2026-12-25 |
|-------|---------------|--------------------------|
| Web unit tests (`npm test`) | any Node ≥ 18 | **Passing: 13/13** (last run in the web parity pass, code unchanged since) |
| Web typecheck / build | any Node ≥ 18 | Passing (web parity pass) |
| Rust unit + integration tests (`cargo test`) | machine with Rust ≥ 1.75 | **Blocked in authoring sandbox**: `cargo`/`rustc` not installed and rustup cannot be downloaded from the allowed hosts (github.com release asset returned a 9-byte stub; static.rust-lang.org unreachable). Tests are written and included; they have not executed yet. |
| Rust fmt/check/clippy | machine with Rust | Blocked (same reason) |
| Windows `.exe` build | Windows target (`x86_64-pc-windows-msvc` or `-gnu`) | Not yet built |
| Open-in-Word / LibreOffice checks | machine with Word/LibreOffice | Not yet performed for Rust-generated DOCX |

Any statement elsewhere in this repo that a Rust check "passes" before these
commands have actually run would be false; none is made.

## 2. Exact Rust commands (run on a tooled machine, repo root)

```bash
cargo fmt --all -- --check
cargo check --workspace --all-targets
cargo test --workspace
cargo clippy --workspace --all-targets --all-features -- -D warnings
# Windows executable (on Windows, or cross with mingw target):
cargo build --release -p auraword-desktop
# -> target/release/auraword.exe
```

If `cargo fmt --check` reports diffs, run `cargo fmt --all` once, review the
diff, and commit the formatting (the code was authored without a formatter
available, so formatting fixes on first toolchain contact are expected).

## 3. Rust test inventory (written, awaiting first run)

### `auraword-model` (unit)
- `blank_has_one_paragraph`
- `paragraph_plain_text_joins_inlines`
- `page_setup_a4_content_width`

### `auraword-editor` (unit)
- `insert_and_undo` (incl. redo)
- `split_paragraph` (+ undo restores single paragraph)
- `delete_selection`
- `track_changes_marks_insert`
- `char_props_apply_to_selection`
- `empty_undo_errors`

### `auraword-layout` (unit)
- `wraps_long_text` (multiple lines, widths bounded)
- `paginates` (200 paragraphs → >1 page)
- `empty_doc_one_page`
- `measurer_space_narrower_than_m`

### `auraword-ooxml` (unit: zip/xml)
- `crc_known` (CRC-32 of "123456789" == 0xCBF43926)
- `deflate_roundtrip` (empty, tiny, repetitive, all-bytes, XML×4)
- `zip_roundtrip` (names + bytes identical)
- `parse_and_serialize`, `children_named`, `numeric_entities`, `cdata`

### `auraword-ooxml` (integration, `tests/roundtrip.rs`)
- `model_to_docx_roundtrip` — builds a document in code (heading style,
  bold/plain runs, footnote ref+body, hyperlink, comment mark+comment,
  tracked insertion, 2×2 table, landscape/2-column/line-numbers page
  setup, trackChanges on) → `write_docx` → asserts parts exist
  (`word/comments.xml`, `word/footnotes.xml`, styles, core props) →
  `read_docx` → asserts text, comment author/text, note body, hyperlink
  URL, page setup, table shape, style presence, footnote ref, comment
  mark, and revision all survive.
- `unknown_parts_preserved` — hand-built DOCX (via the crate's own ZIP
  writer) containing `customXml/item1.xml`, an OLE `.bin`, and a theme
  part with a document rel → import asserts preserved bytes/rel/content
  type → export asserts byte-identical parts and rel survival.
- `chart_and_equation_roundtrip` — generated bar chart (no raw XML) +
  verbatim OMML equation → DOCX → asserts `word/charts/chart1.xml` exists,
  equation XML present in `document.xml`, and both objects restore with
  data intact.
- `section_break_roundtrip` — two sections (portrait ending at paragraph 1,
  landscape final) → DOCX → asserts both sections, orientations, and the
  break anchor survive.

### Manual / external checks still required (P0)
1. Open Rust-generated DOCX in **Microsoft Word**: confirm no repair prompt;
   spot-check comments pane, footnote hover, tracked changes accept/reject,
   table, chart, landscape section.
2. Open in **LibreOffice Writer**: same spot-checks; note differences in
   `AURAWORD_DOCX_COMPATIBILITY.md`.
3. Import a real Word-authored DOCX with: theme fonts, numbering/lists,
   picture, SmartArt, chart with embedded Excel workbook, OMML fraction/
   matrix, different-first-page header, multi-section breaks → export →
   reopen in Word. Any part that does not survive must appear in
   `AURAWORD_KNOWN_LIMITATIONS.md` with the exact loss described.
4. Desktop smoke: launch `auraword.exe`, type, Ctrl+S, reopen file,
   verify text; resize/DPI-change window; IME input on a CJK layout.

## 4. Web suite (regression guard during migration)

```bash
npm test            # 13/13 expected
npm run typecheck
npm run build
```

The web app stays green until the parity gate (repair plan §5.1) passes;
after that, its tests are archived with the code rather than deleted silently.

## 5. Definition of "done" for any future feature

A feature counts as implemented only when:
1. it is usable end-to-end in the desktop app (no dead buttons),
2. content created with it survives save → reopen,
3. DOCX round-trip preserves it (structurally checked by tests where
   automatable; by Word/LibreOffice opens where claimed),
4. tests covering 1–3 exist or the manual checks above were executed and
   recorded.


---

## Addendum 2026-12-25 — per-command acceptance & Word-parity scenarios

Environment honesty (unchanged): Rust suite **written, not executed**
(no toolchain in sandbox); web suite 13/13 executed 2026-12-25. No
Word-created corpus exists yet — creating it is P0 step 2 in
AURAWORD_MIGRATION_PLAN.md. Compatibility status until then:
`NOT_VERIFIED_IN_WORD`.

### Per-command test-case template (mandatory format, §12 of master prompt)
For every catalog command, a case records: preconditions (document state,
selection, settings) → action (click/keystroke/menu path) → expected
document-model result → expected display → Undo restores → Save/reopen
persists → DOCX structure expectation (element names) → Word-open check
(once corpus exists) → UI state (enabled/disabled/mixed/hover/focus).
Example (Increase Indent, HOME-PARA-004): caret in paragraph, indent 0 →
command → ind 0.5" (w:ind w:left=720), ruler/status update, Undo → 0,
save/reopen keeps, DOCX contains w:pPr/w:ind, Ctrl+M parity checked.

### Required scenario corpus (§11.2) — status
Tables (complex/nested/merge/split/style/resize/paginate/repeat-header/
sort/formula/save/reopen/Word-open): **designed, not run** — desktop
table *model+ooxml* exists; UI ops absent. SmartArt multi-category
create/restructure/recolor/save/Word-open: **not run** (model nodes+raw
only). Charts types/series/axes/workbook-cache: **not run** (generated
part unverified in Word). Equations (fractions/matrices/roots/integrals):
**not run** (raw preservation only). Sections (orient/margins/columns/
headers/first-even/numbering formats): **partially modeled, first/even
known-loss**. Track Changes (insert/delete/move/format × accept/reject
single/all × authors/dates × round-trip): paragraph-level only today.
Comments (create/reply/mention/resolve/reopen/delete/anchors): subset in
model. Styles (create/inherit/BasedOn/Next/apply/export): raw round-trip
only. Big document (100s of pages, memory/typing/scroll/search/pagination
timings): **not run** — performance test harness is P1 work.
Corrupted DOCX (bad zip entries, dangling rels, malformed XML, unknown
content types): **designed** — fuzz targets for zip/xml parsers required
before release; app must error recoverably, never hang/destroy source.

### Test types still to add
Property-based parser tests (zip/xml/model invariants), fuzz jobs
(cargo-fuzz or corpus replays), UI automation for the Win32 shell
(UIA/WinAppDriver or native message injection), visual regression once
WORD_VISUAL_SPEC [MEASURE] tokens exist, accessibility checks (keyboard-only
task completion per WORD_SHORTCUTS_CATALOG), security tests (macro parts
inert, zip-slip path handling in unzip — entry names must be sanitized
before any filesystem use; XML parser must reject entity-expansion bombs).

### Build commands (unchanged, still blocked for Rust in sandbox)
cargo fmt --all -- --check · cargo check --workspace --all-targets ·
cargo test --workspace · cargo clippy --workspace --all-targets
--all-features -- -D warnings · cargo build --release -p auraword-desktop
