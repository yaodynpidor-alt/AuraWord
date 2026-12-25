# AuraWord Feature Parity Matrix

Target: Word for Microsoft 365 for Windows, Current Channel 2611
(`WORD_TARGET_ENVIRONMENT.md`). Catalog: `WORD_COMPLETE_FEATURE_CATALOG.md`
(252 rows). Evidence classes: **APP** = observed/tested in running product
this research; **DOC** = documented only. No installed Word existed in the
research sandbox — Word-side evidence is DOC throughout.

Status codes: `VERIFIED` · `IMPLEMENTED_UNVERIFIED` (IU) · `PARTIAL` (P) ·
`PLACEHOLDER` (PH) · `NOT_IMPLEMENTED` (NI) · `PLANNED` · `PLATFORM_LIMITED`
(PL) · `UNSUPPORTED_WITH_REASON` (UW).

**Global honesty rules applied:**
- Rust desktop code has **never compiled** (no toolchain in sandbox):
  ceiling = `IMPLEMENTED_UNVERIFIED`, and only where code paths exist.
- Web UI "E2E" claims from `AURAWORD_FEATURE_MATRIX.md` were **not re-run**
  (no browser in sandbox): downgraded to IU unless covered by the 13 unit
  tests that did run on 2026-12-25 (`npm test` 13/13).
- Nothing is `VERIFIED` for the desktop product. Web `VERIFIED` = unit-test
  proven behavior only, desktop column stated separately.

## Summary by subsystem

| Subsystem | Catalog items | Web | Desktop (Rust) | Biggest gap |
|---|---|---|---|---|
| File/Backstage | 20 | P (DB-backed, no real files/print) | P→IU core save/open only | Print, templates, recovery, dialogs |
| Home (clip/font/para/styles/edit) | ~38 | P/IU, parts V (unit) | NI (no ribbon; editor ops exist w/o UI) | Whole ribbon UI; lists model |
| Insert | 28 | P (approx. objects) | NI (model: chart/diagram/eq/image nodes) | Objects editing; galleries |
| Draw | 7 | NI | NI | Entire tab (P4) |
| Design | 9 | P (theme presets) | NI | Themes/watermark/page color |
| Layout | 14 | P (single page setup) | IU (sections model+ooxml) | UI; columns; object arrange |
| References | 18 | P (TOC field, footnotes) | IU (ooxml notes/fields) | Citations/index/TOA/captions ≈ NI |
| Mailings | 12 | P (CSV merge to docs) | NI | Rules/labels/preview |
| Review | 17 | P (tracking/comments/spell-toggle) | IU (model+editor tracking) | Compare/restrict/Editor pane |
| View | 10 | P (4 modes approx) | NI (single canvas) | Read/Outline/Draft, multi-window |
| Help/Developer | 11 | UW (macros) / NI | UW (macros inert-preserved) | VBA by design; content controls |
| Contextual tabs | 12 tabs | P (table/pic approx) | NI | All contextual UI |
| Chrome (QAT/status/rulers/menus) | 8 | P | P (title bar only) | QAT, status bar, rulers, menus |
| **Total catalog rows** | **252** | — | — | VERIFIED (desktop): **0** |

## Detailed matrix (grouped by catalog ID; status applies to listed IDs)

### FILE
| IDs | Web | Desktop | Evidence / exact gap |
|---|---|---|---|
| FILE-HOME-001..002 Recent/Pinned | IU (DB doc list) | NI (no MRU file) | Web opens from DB, not filesystem; desktop has no recent list |
| FILE-NEW-001 Blank | IU | IU (Editor::new + blank; Ctrl+N not wired in shell) | Shell has no New command yet |
| FILE-NEW-002 Templates | P (4 built-in starter templates in web Backstage) | NI | No template gallery/search either side |
| FILE-OPEN-001/002 Open | IU (upload .docx) | IU (arg path / document.docx; read_docx) | No file dialog desktop; no Read-only/Open-as-Copy variants |
| FILE-SAVE-001 Save | IU (E2E-claimed, not re-run) | IU (write_docx→file, Ctrl+S) | Desktop: silent-drop risk none (errors boxed); web Save-As naming limited |
| FILE-SAVE-002 Save As | P (download with name) | NI (no dialog/name prompt) |  |
| FILE-SAVE-003 Save a Copy | NI | NI |  |
| FILE-EXP-001 PDF export | P (browser print-to-pdf only) | NI | Real PDF producer absent both |
| FILE-EXP-002 Other formats | P (web: docx/html/txt via libs?) | NI | ODT/RTF writers absent |
| FILE-PRT-001/002 Print+preview | P (browser dialog, @page CSS) | NI | No Win32 print path yet |
| FILE-INF-001/002 Properties | P (Info page counts in web) | NI (core_props in model, no UI) | Advanced Properties dialog absent |
| FILE-INF-003 Protect (encrypt/final/signature) | NI | NI (parts preserved if imported) | Encryption UW for now (open fails w/ error) |
| FILE-INF-004 Inspect Document | NI (web) | NI | No inspector either side |
| FILE-INF-005 Compatibility Checker | NI | NI |  |
| FILE-INF-006 Versions/AutoRecover | P (web: manual save snapshots list; localStorage recovery) | NI | Desktop has no AutoRecover files |
| FILE-SHR-001 Share / FILE-ACC-001 Account | UW (no cloud) | UW (no cloud/service by design) | Service-dependent; not faked |
| FILE-OPT-001 Options | P (web Options dialog subset) | NI (no settings store/dialog) | See WORD_OPTIONS_CATALOG mapping below |
| FILE-CLS-001 Close + guard | IU (beforeunload + prompts) | IU (WM_CLOSE dirty confirm implemented in shell) |  |
| FILE-REC-001 Crash recovery | P (localStorage single slot) | NI |  |
| FILE-FDB-001 Feedback | UW | UW | Service |

### HOME
| IDs | Web | Desktop | Evidence / gap |
|---|---|---|---|
| HOME-CLIP-001..006 Clipboard | P (paste formats basic; Format Painter font-only) | NI (no clipboard wiring in shell) | Paste Special dialog, Office Clipboard pane absent both |
| HOME-FONT-001..016 Font | IU/P (bold/italic/underline/size/color dialog; underline styles & text effects **lost in DOCX**) | IU (editor set_char_props exists; no UI) | Font dialog advanced (spacing/kerning/OpenType) absent both |
| HOME-PARA-001..014 Paragraph | P/IU (align/spacing/dialogs exist; bullets/numbering via CSS lists, multilevel weak) | IU (ParaProps in model; numbering **not modeled**) | Tabs dialog, widow/orphan UI absent; lists are the big model gap (see OOXML coverage) |
| HOME-STY-001..006 Styles | P (gallery applies built-ins; Heading 7–9 visual only; create/modify styles absent) | IU (StyleDef map + raw_body round-trip in ooxml; no UI) | Style inheritance resolution absent both UIs |
| HOME-EDT-001..007 Find/Replace/GoTo | IU (find/replace UI exists) | NI (no search in editor core yet) | Format/special-char search absent web; desktop search unbuilt |

### INSERT
| IDs | Web | Desktop | Evidence / gap |
|---|---|---|---|
| INS-PAGE-001..003 Pages | IU (blank page/page break) | IU (Break inline → w:br; page-break-on-export = break element) | Cover Page gallery NI both |
| INS-TBL-001..008 Tables | IU (insert grid/dialog, merge/split UI; nested limited) | IU (model tables + ooxml; no insert UI) | Draw Table, Excel OLE, Convert both ways: NI both |
| INS-PIC-001 Pictures | IU (data-URL images) | IU (Image inline raw-preserved; insert-from-file UI NI) | Online/stock/screenshot PL (service) both |
| INS-SHP-001 Shapes | P (CSS blocks, not DrawingML) | NI (fallback raw preservation only) | Real shape model absent both |
| INS-ICO-001 / INS-3D-001 / INS-MED-001 | NI | NI | Service/device features — PL/UW |
| INS-SMA-001 SmartArt | P (HTML block diagrams; DOCX degrades) | IU (DiagramData + raw; minimal generation) | Editable native SmartArt: P2 both (web approach explicitly superseded) |
| INS-CHT-001 Chart | P (SVG + data table on export) | IU (ChartData + generated chart part + raw) | Axes/series editing UI NI both; embedded workbook absent |
| INS-ADD-001 Add-ins | UW | UW | Service |
| INS-LNK-001 Hyperlink | IU (dialog + DOCX) | IU (model+ooxml) | Sub-address/bookmark targets partial web |
| INS-LNK-002 Bookmark | P (import + insert dialog; export missing w:bookmarkStart in web) | IU (paragraph-level name) | Range bookmarks NI both |
| INS-LNK-003 Cross-reference | P (web dialog → internal link) | NI (field creation for xref absent) | True REF fields absent both |
| INS-CMT-001 Comment | IU (see REV-CMT) | IU (CommentMark+comments in ooxml) | Modern threads/mentions absent both |
| INS-HF-001 Header/Footer | P (single variant, basic) | IU (default variant stories in ooxml) | First/even variants NI both (desktop loses them on save — documented) |
| INS-HF-002 Page Number | IU (footer field insert web) | IU (PAGE field model+ooxml) | Multi-format/section numbering UI absent both |
| INS-TXT-001 Text Box | P (simple boxes web) | NI (raw fallback only) |  |
| INS-TXT-002 Quick Parts/AutoText/Field/Organizer | P (field insert dialog subset: PAGE/NUMPAGES/DATE…) | IU (fldSimple+complex read; create subset) | Building-block organizer NI both |
| INS-TXT-004 WordArt | P (CSS text effects web) | NI |  |
| INS-TXT-005 Drop Cap | NI | NI |  |
| INS-TXT-006 Signature Line | NI | NI |  |
| INS-TXT-007 Date and Time | IU (insert date/time web) | IU (DATE/TIME field kinds not in model enum — Custom workaround) | Update-automatic toggle UI absent |
| INS-OBJ-001 Object/OLE | NI | IU (w:object raw-preserved via Image fallback) | Insert/edit OLE NI both |
| INS-EQN-001 Equation | P (linear notation→sup/sub in DOCX; unit-tested lib = **VERIFIED web-lib only**) | IU (raw OMML preserved; linear text) | OMML structure editor NI both (P2) |
| INS-EQN-002 Symbol | IU (web symbol dialog subset) | NI | Special-char insert via Alt+X absent both |
| INS-LINE-001 Horizontal line | P (border paragraph) | NI |  |

### DRAW / DESIGN / LAYOUT
| IDs | Web | Desktop | Gap |
|---|---|---|---|
| DRW-001..006 Draw | NI | NI | Entire tab P4; tab presence itself PL |
| DGN-001..006 Themes/Colors/Fonts/Effects/Spacing/SetDefault | P (web preset themes change default font/headings; not OOXML theme parts) | NI (theme part preserved only) | Real theme engine absent both |
| DGN-007 Watermark | P (web CSS overlay; not in DOCX) | NI |  |
| DGN-008 Page Color | P (screen only web) | NI |  |
| DGN-009 Page Borders | P (web dialog writes borders?) | NI | Art borders NI both |
| LAY-001..008 Page setup/margins/orientation/size/columns/breaks/line numbers/hyphenation | P (single-doc setup; columns CSS-only, lost in export) | IU (model PageSetup+sections+ooxml; no UI) | Presets/dialogs absent desktop; web sections absent |
| LAY-009..014 Arrange (position/wrap/z-order/pane/align/group/rotate/size) | P (web picture wrap basics) | NI | Object anchoring model absent desktop |

### REFERENCES
| IDs | Web | Desktop | Gap |
|---|---|---|---|
| REF-TOC-001..004 TOC | P (web: heading-based TOC block + DOCX TOC field emitted (**VERIFIED** unit for field emission); update-page-numbers = whole rebuild) | IU (TOC field kind in model; update engine absent) | Custom TOC dialog options/styling absent both |
| REF-FN-001..003 Footnotes | IU (**VERIFIED** unit round-trip web) | IU (notes in model+ooxml incl. separators) | Numbering formats/restart UI absent both |
| REF-CIT-001..003 Citations/Bibliography | NI | NI | Entire subsystem absent (P2) |
| REF-CAP-001..004 Captions/TOF | P (web auto-numbered captions as paragraphs) | NI | Label/position/chapter numbering absent both |
| REF-IDX-001..003 Index | NI | NI |  |
| REF-TOA-001..003 TOA | NI | NI |  |

### MAILINGS
| IDs | Web | Desktop | Gap |
|---|---|---|---|
| MAI-001 Envelopes / MAI-002 Labels | NI | NI |  |
| MAI-003..012 Merge core | P (web: {{field}} merge from CSV → separate docs; **VERIFIED** unit lib) | NI | Rules (IF…), address/greeting dialogs, labels replication, preview navigation records UI absent; Outlook contacts UW |

### REVIEW
| IDs | Web | Desktop | Gap |
|---|---|---|---|
| REV-EDT-001..005 Editor/spelling/thesaurus/wordcount/read-aloud | P (browser spellcheck toggle only; word count dialog IU) | NI | Real proofing engine absent both (P3) |
| REV-ACC-001 Accessibility Checker | NI | NI |  |
| REV-LAN-001 Language/Translate | P (web proofing language setting) | NI | Translate service PL |
| REV-CMT-001..002 Comments | IU (**VERIFIED** unit DOCX round-trip web; replies flattened into text) | IU (comments map + marks in ooxml) | Threads/resolve/mentions NI both |
| REV-TRK-001..004 Tracking modes/pane | P (input/delete tracking w/ author/date; formatting/paste/paragraph splits **not** tracked) | IU (paragraph-level revision stamp + w:ins/w:del) | All-markup filters, balloons, format/move revisions absent both |
| REV-CHG-001..002 Accept/Reject/Next/Prev | IU (current/all accept/reject web) | IU (per-paragraph resolve_revision in editor) | Per-author accept-all absent both |
| REV-CMP-001..002 Compare/Combine | NI | NI | P3 |
| REV-PRT-001..003 Restrict/Block/Protect | NI | NI | P3 |

### VIEW / HELP / DEVELOPER / CONTEXTUAL / CHROME
| IDs | Web | Desktop | Gap |
|---|---|---|---|
| VIEW-001..006 Read/Web/Outline/Draft/Focus/Immersive | P (web: Read/Web/Outline approx modes; Draft/Focus/Immersive NI) | NI (single Print-Layout-like canvas) | Outline editing ops absent both |
| VIEW-007 NavPane/Ruler/Gridlines | P (web ruler+nav pane; gridlines NI) | NI (no rulers) |  |
| VIEW-008 Zoom | IU (web zoom controls) | NI (fixed DPI paint; no zoom state) |  |
| VIEW-009 Multi-window/split/side-by-side | NI (single doc) | NI (single window) |  |
| VIEW-010 Macros (View) | UW | UW | see DEV |
| DEV-001..002 Help/Search/Training | P (web command search box ≈ Tell Me subset) | NI | Service panes PL |
| DEV-003..005 VBA/Macros/Security | UW (never executed; .docm inert) | UW (vbaProject.bin preserved inert) | By design; recorder for own formats = P4 option |
| DEV-006..010 Add-ins/Templates/ContentControls/Legacy/XML pane | NI (content controls flattened on import desktop; web ignores) | NI/P | CT model absent (P4) |
| CTX-* (all 12 contextual tabs) | P (web Table/Picture only, reduced) | NI | No contextual UI desktop |
| CHR-001 QAT | P (web QAT fixed icons subset) | NI | Customization absent both |
| CHR-002 Title bar | IU (web title) | IU (doc name + dirty * in shell) | Rename-in-title (cloud) UW |
| CHR-003 Search/Tell Me | P (web command palette) | NI |  |
| CHR-004 Status bar | IU (web page/words/zoom) | NI (title-bar text only) | Desktop status bar unbuilt |
| CHR-005 Rulers | P (web horizontal only, draggable) | NI |  |
| CHR-006 Scroll/selection | IU (browser scroll) | NI (no scrollbar; pages stack off-screen) |  |
| CHR-007 Context menus | P (web partial) | NI (only Shift+F10→DefWindowProc default) |  |
| CHR-008 Mini Toolbar | NI | NI |  |

### Options mapping (WORD_OPTIONS_CATALOG → AuraWord)
| Category | Web | Desktop |
|---|---|---|
| General | P subset (username/theme in web Options) | NI (no settings store) |
| Display | P (formatting marks toggle) | NI |
| Proofing | P (spell toggle) | NI |
| Save | P (autosave options subset) | NI |
| Language | P (proofing lang pick) | NI |
| Accessibility | NI | NI |
| Advanced | NI (scattered equivalents only) | NI |
| Customize Ribbon | NI | NI |
| Quick Access Toolbar | NI (fixed) | NI |
| Add-ins | UW | UW |
| Trust Center | UW (web sandbox) / NI macro security | UW (macros inert; no trust UI) |

### Shortcuts coverage (WORD_SHORTCUTS_CATALOG)
Web implements the common editing subset (Ctrl+B/I/U/S/Z/Y/F/H/G/K…, arrows,
Home/End) — IU. Desktop shell implements: typing, Enter, Backspace, Delete,
arrows, Ctrl+S/O/Z/Y only — everything else in the ~230-binding catalog is
NI for desktop. F-key map: web partial (F7 spell toggle approx), desktop NI.

## Counts (approximate, grouped rows)

- Catalog items: 252 rows (pre-expansion of gallery subtypes).
- Desktop `VERIFIED`: **0**. Desktop `IMPLEMENTED_UNVERIFIED`: core
  paths only (open/save/edit-type/undo-redo/arrows/layout basics/ooxml
  subset) ≈ 55 items. Desktop `PARTIAL`: ~8. Rest `NOT_IMPLEMENTED`/
  `PLANNED`/`UNSUPPORTED_WITH_REASON`.
- Web `VERIFIED` (unit-proven libs): DOCX prepare/augment round-trip
  mechanics, mail-merge lib, equation/chart/diagram HTML builders ≈ 10
  items (library-level, not product-level proof).
- Web `IMPLEMENTED_UNVERIFIED`/`PARTIAL`: the broad UI surface listed in
  `AURAWORD_FEATURE_MATRIX.md` (browser-verified claims from that era were
  not re-executed this round and are therefore not carried as VERIFIED).

Full per-command acceptance requires the APP round + compiled Rust; this
matrix is the baseline to be updated item-by-item as tests land.
