# Word Complete Feature Catalog

Target: Microsoft Word for Microsoft 365 for Windows, Current Channel 2611
(build 20625.20254) — see `WORD_TARGET_ENVIRONMENT.md`.
Evidence: **DOC** = documented (Microsoft/secondary, see
`WORD_RESEARCH_SOURCES.md`); **APP** = observed in running Word. *This round
is 100% DOC — no installed Word was available.* Shortcut column:
`[S1]` = Microsoft Support shortcuts page; `—` = no dedicated shortcut
documented (KeyTips/ribbon access still applies).

Status vocabulary on the AuraWord side lives in
`AURAWORD_FEATURE_PARITY_MATRIX.md`; this catalog describes **Word** only.

---

## FILE — Backstage

| ID | Command | UI path | Behavior / variants | Shortcut | Ev. |
|---|---|---|---|---|---|
| FILE-HOME-001 | Home (Recent list) | File ▸ Home | Recent documents (with pin/unpin), folders; "More documents" opens Open page | — | DOC |
| FILE-HOME-002 | Pinned/Shared filtering | File ▸ Home | Filter recent by pinned/shared-with-me | — | DOC |
| FILE-NEW-001 | Blank document | File ▸ New | New blank from Normal template | Ctrl+N | DOC [S1] |
| FILE-NEW-002 | Templates gallery + search | File ▸ New | Featured templates, category lists, template search (online templates need service) | — | DOC |
| FILE-OPEN-001 | Open (locations) | File ▸ Open | Recent / OneDrive / This PC / Browse; file picker with format filter | Ctrl+O, Ctrl+F12 (Open dialog) | DOC [S1] |
| FILE-OPEN-002 | Open (dialog variants) | Open dialog | Open read-only/copy, open as copy, open in browser (cloud) | — | DOC |
| FILE-SAVE-001 | Save | File ▸ Save / QAT | Save in place; first save → Save-As flow | Ctrl+S, Shift+F12, Alt+Shift+F2 | DOC [S1] |
| FILE-SAVE-002 | Save As | File ▸ Save As | Name/format/location; default format from Options ▸ Save | F12 | DOC [S1] |
| FILE-SAVE-003 | Save a Copy | File ▸ Save As ▸ Save a Copy | Save copy without switching the working file | — | DOC |
| FILE-EXP-001 | Export to PDF/XPS | File ▸ Export | Create PDF/XPS with options (optimize, page range, document properties) | — | DOC |
| FILE-EXP-002 | Publish to other formats | File ▸ Export | ODT, RTF, plain text, HTML family, Word 97-2003 .doc | — | DOC |
| FILE-PRT-001 | Print page | File ▸ Print | Backstage print preview + settings: printer, copies, pages (range), sides (one/two-sided flip), collation, orientation, paper, margins presets, pages-per-sheet, scaling | Ctrl+P, Ctrl+Shift+F12 | DOC [S1] |
| FILE-PRT-002 | Print preview navigation | Print page | Zoom preview; keyboard: arrows move in zoomed page, PgUp/PgDn change page when zoomed out, Ctrl+Home/End first/last | Ctrl+Alt+I (preview) | DOC [S1] |
| FILE-INF-001 | Document properties (Info) | File ▸ Info | Size, pages/words/chars counts (live), author/last modified, created/modified dates | — | DOC |
| FILE-INF-002 | Properties dialog | Info ▸ Properties | General/Statistics/Summary/Custom tabs; Advanced Properties metadata editing | — | DOC |
| FILE-INF-003 | Protect Document | File ▸ Info ▸ Protect | Mark as Final, Encrypt with Password, Restrict Editing, Add Digital Signature, Restrict Access (IRM/entitlements) | — | DOC |
| FILE-INF-004 | Inspect Document | File ▸ Info ▸tx Check for Issues | Document Inspector: comments/revisions, document properties, personal info, headers/footers/watermarks, custom XML, invisible content, embedded docs/objects, macros — selective removal | — | DOC |
| FILE-INF-005 | Check Compatibility | Info ▸ Check for Issues | Compatibility Checker vs older Word versions (feature-loss report) | — | DOC |
| FILE-INF-006 | Manage Document / Versions | Info ▸ Manage Document | AutoRecover versions list (kept up to 4 days if enabled), restore/delete; version history (cloud check-in/out) | — | DOC |
| FILE-SHR-001 | Share | File ▸ Share | Share link/invite (cloud service) | — | DOC |
| FILE-ACC-001 | Account | File ▸ Account | User info, subscription/product info, update options, license activation | — | DOC |
| FILE-OPT-001 | Options | File ▸ Options | Full Word Options dialog (see WORD_OPTIONS_CATALOG.md) | Alt+F, T (access keys) | DOC |
| FILE-CLS-001 | Close | File ▸ Close | Close document; unsaved-changes prompt (Save/Don't Save/Cancel) | Ctrl+W, Ctrl+F4; Alt+F4 closes Word | DOC [S1] |
| FILE-REC-001 | Crash recovery | (auto on restart) | Document Recovery pane: recovered/AutoRecover files, save/discard, keep last autosave | — | DOC |
| FILE-FDB-001 | Feedback | File ▸ Feedback | Send feedback (service) | — | DOC |

## HOME

### Clipboard

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| HOME-CLIP-001 | Paste | Home ▸ Paste | Paste with source formatting (default button); menu: Keep Source Formatting, Merge Formatting, Keep Text Only, Picture, etc. Live Preview of paste formats | Ctrl+V | DOC [S1] |
| HOME-CLIP-002 | Paste Special | Paste menu | Paste Special dialog: format list (formatted text RTF/HTML, unformatted, picture, OLE object, hyperlink by field…), Paste/Paste Link | Ctrl+Alt+V (paste formatting as special case) | DOC [S1] |
| HOME-CLIP-003 | Cut / Copy | Home ▸ Clipboard | System clipboard | Ctrl+X / Ctrl+C | DOC [S1] |
| HOME-CLIP-004 | Format Painter | Home ▸ Clipboard | Single use; double-click = apply repeatedly; Esc cancels | Ctrl+Alt+C (copy fmt), Ctrl+Alt+V (paste fmt) | DOC [S1] |
| HOME-CLIP-005 | Office Clipboard | Clipboard group launcher | Task pane, up to 24 items, Paste All/Clear All, options | Alt+H, F, O | DOC [S1] |
| HOME-CLIP-006 | Set Paste Options (default behaviors) | Options ▸ Advanced ▸ Cut/copy/paste | Defaults for intra/cross-document paste, smart cut/paste settings | — | DOC |

### Font

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| HOME-FONT-001 | Font family box | Home ▸ Font | Themed font indicators (minor/major), recent fonts, all fonts, font preview in dropdown | Ctrl+Shift+F (focus) | DOC [S1] |
| HOME-FONT-002 | Font size box | Home ▸ Font | pt sizes incl. custom typed values | — | DOC |
| HOME-FONT-003 | Grow/Shrink Font | Home ▸ Font | Next size in list | Ctrl+Shift+> / Ctrl+Shift+< | DOC [S1] |
| HOME-FONT-004 | Grow/Shrink by 1pt | (keyboard) | — | Ctrl+] / Ctrl+[ | DOC [S1] |
| HOME-FONT-005 | Bold / Italic / Underline | Home ▸ Font | Toggle; mixed selection shows indeterminate state | Ctrl+B / Ctrl+I / Ctrl+U | DOC [S1] |
| HOME-FONT-006 | Underline styles gallery | Underline split | Word only, words only, double, dotted, dashed, wave, etc. | Ctrl+Shift+W (words only), Ctrl+Shift+D (double) | DOC [S1] |
| HOME-FONT-007 | Strikethrough / Double Strikethrough | Font menu (A with line) | Single/double strike | Alt,H,4 access-key examples in S1 | DOC |
| HOME-FONT-008 | Subscript / Superscript | Home ▸ Font | True sub/superscript glyphs; Shift+Ctrl+−/+ | Ctrl+Shift+Minus / Ctrl+Shift+Plus | DOC [S1] |
| HOME-FONT-009 | Change Case menu | Home ▸ Font (Aa) | Sentence case, lowercase, UPPERCASE, Capitalize Each Word, Toggle Case | Shift+F3 cycles upper/lower/title | DOC [S1] |
| HOME-FONT-010 | Clear All Formatting | Home ▸ Font (A/eraser) | Removes direct formatting + style→Normal incl. paragraph formatting? (Home-level: returns to style formatting) | Ctrl+Space (chars), Ctrl+Q (paragraph) | DOC [S1] |
| HOME-FONT-011 | Text Effects and Typography | Home ▸ Font (A outline) | Outline, Shadow, Reflection, Glow, Number Style, Ligatures, Stylistic Sets, OpenType features | — | DOC |
| HOME-FONT-012 | Text Highlight Color | Home ▸ Font (marker) | Palette + theme colors, No Color; highlight is character shading w:highlight | — | DOC |
| HOME-FONT-013 | Font Color | Home ▸ Font (A color bar) | Theme/standard/custom colors; Automatic | — | DOC |
| HOME-FONT-014 | Small Caps / All Caps / Hidden | Font dialog ▸ Effects | w:smallCaps, w:caps, w:vanish | Ctrl+Shift+K (small caps), Ctrl+Shift+A (all caps), Ctrl+Shift+H (hidden) | DOC [S1] |
| HOME-FONT-015 | Font dialog (advanced) | Group launcher / Ctrl+D | Tabs: Font (effects incl. strikethrough, outline, shadow, emboss/engrave, superscript/subscript offset, color), Advanced (spacing scale/position/kerning, ligatures, OpenType) | Ctrl+D, Ctrl+Shift+F | DOC [S1] |
| HOME-FONT-016 | Character spacing/kerning | Font dialog ▸ Advanced | Spacing expanded/condensed by pt, position raised/lowered, kerning pairs threshold, font substitution when missing | — | DOC |

### Paragraph

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| HOME-PARA-001 | Bullets gallery | Home ▸ Paragraph | Bullet libraries (recent/custom), Define New Bullet (symbol/picture/font/char), bullet indent options | Ctrl+Shift+L (toggle default bullet) | DOC [S1] |
| HOME-PARA-002 | Numbering gallery | Home ▸ Paragraph | Number formats (1., a), A., Roman…), Define New Number Format, restart/continue numbering (context menu) | — | DOC |
| HOME-PARA-003 | Multilevel List gallery | Home ▸ Paragraph | List libraries linking levels to Heading styles or custom formats; level positioning | — | DOC |
| HOME-PARA-004 | Decrease/Increase Indent | Home ▸ Paragraph | 0.5" steps (document default tab-based); Tab at line start also indents | Ctrl+M indent, Ctrl+Shift+M dedent | DOC [S1] |
| HOME-PARA-005 | Sort | Home ▸ Paragraph | Sort paragraphs (text/number/date), ascending/descending, header-row option | — | DOC |
| HOME-PARA-006 | Show/Hide ¶ | Home ▸ Paragraph | Formatting marks (pilcrows, spaces, tabs, breaks) | Ctrl+Shift+8 | DOC [S1] |
| HOME-PARA-007 | Align Left/Center/Right/Justify/Distributed | Home ▸ Paragraph | Distributed stretches last line | Ctrl+L/E/R/J | DOC [S1] |
| HOME-PARA-008 | Line & Paragraph Spacing menu | Home ▸ Paragraph | 1.0/1.15/1.5/2/2.5/3 + multiple/exactly/at-least dialogs; space before/after presets | Ctrl+1/2/5 single/double/1.5; Ctrl+0 space before toggle | DOC [S1] |
| HOME-PARA-009 | Shading | Home ▸ Paragraph | Fill color gallery (theme/standard/custom), No Color | — | DOC |
| HOME-PARA-010 | Borders menu | Home ▸ Paragraph | Bottom/Top/Left/Right borders, all borders, inside borders, diagonal; Borders and Shading dialog (style/width/color, apply to paragraph/cell/table) | — | DOC |
| HOME-PARA-011 | Paragraph dialog | Group launcher | Indents & spacing (alignment, indents incl. first-line/hanging, spacing, tabs button), Line and Page Breaks tab (keepNext, keepLines, pageBreakBefore, widowControl), Tabs tab | Alt+O,P access example | DOC |
| HOME-PARA-012 | Tabs dialog | Paragraph dialog ▸ Tabs | Default tab stop, tab stops with alignment + leader dots/dashes/underscores | — | DOC |
| HOME-PARA-013 | Widow/Orphan control | Paragraph dialog | Keep at least 2 lines of paragraph together at page boundary (on by default) | — | DOC |
| HOME-PARA-014 | Keep with next / Keep lines together / Page break before | Paragraph dialog | w:keepNext, w:keepLines, w:pageBreakBefore | — | DOC |

### Styles

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| HOME-STY-001 | Styles gallery | Home ▸ Styles | Quick Styles: Normal, Heading 1–9, Title, Subtitle, Quote, Intense Quote, List Paragraph, etc.; gallery navigation rows | Ctrl+Shift+S (Apply Styles pane) | DOC [S1] |
| HOME-STY-002 | Styles pane | Group launcher | Manage Styles, Style Inspector, Reveal Formatting (Shift+F1), New Style, Style set options | Ctrl+Alt+Shift+S (pane), Alt+Ctrl+Shift+S | DOC [S1] |
| HOME-STY-003 | New Style | Styles pane ▸ New Style | Name, type (paragraph/character/table/list), Based On, Next, formatting, linked style, Add to template, Automotically update, "New documents based on this template" | Ctrl+Shift+S opens Apply pane | DOC |
| HOME-STY-004 | Modify Style | Style context menu ▸ Modify | Same editor seeded with current definition | — | DOC |
| HOME-STY-005 | Style inheritance chain | (model) | Based On resolution incl. latent styles (w:latentStyles counts/exceptions) | — | DOC (OOXML) |
| HOME-STY-006 | Apply style by name | Apply Styles pane | Type style name, Enter applies; also Ctrl+Shift+N = Normal | Ctrl+Shift+N, Ctrl+Alt+1..3 headings | DOC [S1] |

### Editing

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| HOME-EDT-001 | Find | Home ▸ Editing ▸ Find | Navigation Pane search with match highlighting; options (case, whole word, wildcards, sounds-like, match prefix/suffix) | Ctrl+F | DOC [S1] |
| HOME-EDT-002 | Advanced Find dialog | Find ▸ Advanced Find | Tabs: Find / Replace / Go To; Find by format, special chars, fields; Reading Highlight | Ctrl+H (replace), Ctrl+G (Go To) | DOC [S1] |
| HOME-EDT-003 | Navigation Pane | Home ▸ Editing / View | Headings / Pages / Results tabs | Ctrl+F | DOC [S1] |
| HOME-EDT-004 | Replace / Replace All | Find dialog | With formatting & special codes (^p, ^t, ^&…) | Ctrl+H | DOC [S1] |
| HOME-EDT-005 | Go To | Find ▸ Go To tab | Page, Section, Line, Bookmark, Comment, Footnote, Table, Graphic, Field… | Ctrl+G, F5 | DOC [S1] |
| HOME-EDT-006 | Select (menu) | Home ▸ Editing ▸ Select | Select All, Select Objects, Select Text with Similar Formatting, Selection Pane | Ctrl+A | DOC [S1] |
| HOME-EDT-007 | Editor pane open | Review ▸ Editor (also Home in new builds) | See Review §3.9 — spelling/grammar/refinements | F7 | DOC [S1] |

## INSERT

| ID | Command | Path | Variants / notes | Ev. |
|---|---|---|---|---|
| INS-PAGE-001 | Cover Page | Insert ▸ Pages | Built-in cover page gallery (building blocks), removable via gallery | DOC |
| INS-PAGE-002 | Blank Page | Insert ▸ Pages | Inserts page break + empty paragraph pair at caret | DOC |
| INS-PAGE-003 | Page Break | Insert ▸ Pages | w:lastRenderedPageBreak not needed; inserts w:br type=page | Ctrl+Enter | DOC [S1] |
| INS-TBL-001 | Insert Table (grid) | Insert ▸ Table | Grid picker up to 10×8 (extendable), live preview | DOC |
| INS-TBL-002 | Insert Table dialog | Insert Table… | Columns/rows counts, AutoFit behavior (fixed/autofit window/autofit contents), Default table style, Remember dimensions | DOC |
| INS-TBL-003 | Quick Tables | Table menu | Prebuilt tables (calendar, matrix, etc.) as building blocks | DOC |
| INS-TBL-004 | Draw Table | Table menu | Pencil draws rows/columns; Esc exits | DOC |
| INS-TBL-005 | Convert Text to Table | Table menu | Separator: paragraph marks, tabs, commas, other | DOC |
| INS-TBL-006 | Convert Table to Table→Text | Table menu | Separator: tabs/commas/semicolons | DOC |
| INS-TBL-007 | Excel Spreadsheet | Table menu | Embedded OLE Excel sheet (off: Excel required service behavior) | DOC |
| INS-TBL-008 | Nested tables | (model) | Table inside cell supported by Word | DOC |
| INS-PIC-001 | Pictures | Insert ▸ Pictures | This Device file picker (png/jpg/gif/bmp/svg/webp/emf/wmf/tiff…), Insert vs Link, alt text | DOC |
| INS-PIC-002 | Online Pictures / Stock Images | Insert ▸ Pictures | Bing/stock service (cloud) — PLATFORM_LIMITED | DOC |
| INS-PIC-003 | Screenshot | Insert ▸ Illustrations | Screen Clipping + Available Windows gallery | DOC |
| INS-SHP-001 | Shapes | Insert ▸ Shapes | Recently used, Lines, Rectangles, Basic, Block Arrows, Equation Shapes, Flowchart, Stars/Banners, Callouts; edit points/text | DOC |
| INS-ICO-001 | Icons | Insert ▸ Illustrations | Icon library (service) | DOC |
| INS-3D-001 | 3D Models | Insert ▸ Illustrations | From file / stock; unsupported in LTSC older | DOC |
| INS-SMA-001 | SmartArt | Insert ▸ Illustrations | Layout picker categories: List, Process, Cycle, Hierarchy, Relationship, Matrix, Pyramid, Picture (subset) | Alt+N,M | DOC [S1] |
| INS-CHT-001 | Chart | Insert ▸ Charts | All chart dialog: Column, Line, Pie, Bar, Area, XY Scatter, Bubble, Stock, Surface, Radar, Combo; data via embedded workbook | DOC |
| INS-MED-001 | Online Video | Insert ▸ Media | Embed online video (service) | DOC |
| INS-ADD-001 | Add-ins | Insert ▸ Add-ins | Office Add-ins store/pane (service) | DOC |
| INS-LNK-001 | Hyperlink | Insert ▸ Links | Insert Hyperlink dialog: Existing File/Web, Place in This Document, Create New Document, E-mail Address; ScreenTip; bookmark/sub-address | Ctrl+K | DOC [S1] |
| INS-LNK-002 | Bookmark | Insert ▸ Links | Named location; Go To; hidden bookmarks (_GoBack, _Toc…) | Ctrl+Shift+F5 | DOC [S1] |
| INS-LNK-003 | Cross-reference | Insert ▸ Links | Reference types: Heading, Numbered Paragraph, Section, Page Number, Bookmark, Footnote, Endnote, Equation, Figure, Table; insert as hyperlink option | DOC |
| INS-CMT-001 | New Comment | Insert ▸ Comments | Modern comments (threaded, mentions @) | Ctrl+Alt+M | DOC [S1] |
| INS-HF-001 | Header / Footer | Insert ▸ Header & Footer | Gallery of built-in headers/footers; Edit Header/Footer; Remove | DOC |
| INS-HF-002 | Page Number | Insert ▸ Header & Footer | Top/Bottom of Page galleries, Current Position gallery, Format Page Numbers dialog (number format, include chapter numbering, start/continue), Remove | Alt+Shift+P (field) | DOC [S1] |
| INS-TXT-001 | Text Box | Insert ▸ Text | Draw Text Box, Simple Text Box gallery; Text Box Tools Format | DOC |
| INS-TXT-002 | Quick Parts | Insert ▸ Text | AutoText gallery, Document Property gallery (Title/Author/… fields), Field…, Building Blocks Organizer | Alt+F3 (create building block) | DOC [S1] |
| INS-TXT-003 | Field | Insert ▸ Field | Field dialog: categories (Document Information, Date and Time, Numbering, Formula, Index and Tables, Links and References, User Information, Equations, Mail Merge, Other) with instr + format + text | Ctrl+F9 empty field | DOC [S1] |
| INS-TXT-004 | WordArt | Insert ▸ Text | Text-effect gallery (DrawingML text) | Alt+N,W | DOC [S1] |
| INS-TXT-005 | Drop Cap | Insert ▸ Text | Dropped / In Margin / None; Drop Cap dialog (font, lines, distance) | DOC |
| INS-TXT-006 | Signature Line | Insert ▸ Text | Microsoft Office Signature Setup dialog → signature line object | DOC |
| INS-TXT-007 | Date and Time | Insert ▸ Text | Format gallery, Language, Update automatically (DATE field) vs insert (static) | DOC |
| INS-OBJ-001 | Object | Insert ▸ Object | Create New (OLE ProgID list), Create from File (link/display as icon), Object dialog types | Alt+N,J,J | DOC [S1] |
| INS-EQN-001 | Equation | Insert ▸ Symbols | Equation gallery (built-in templates), Insert New Equation (OMML), Math auto-correct symbols (e.g. \alpha) | DOC |
| INS-EQN-002 | Symbol / Special Characters | Insert ▸ Symbols | Symbol dialog: font subsets, recently used, Special Characters tab (— – … © ® ™ ° § ¶ • windows key combos) | Alt+X unicode hex | DOC [S1] |
| INS-LINE-001 | Horizontal Line | Insert ▸ (via Borders menu on Home) | Paragraph bottom border line object | DOC |

## DRAW

| ID | Command | Path | Notes | Ev. |
|---|---|---|---|---|
| DRW-001 | Pens (Pen/Pencil/Highlighter) | Draw ▸ Pens | Color/thickness galleries; Draw with Touch/Mouse toggle | DOC |
| DRW-002 | Eraser | Draw ▸ Eraser | Stroke Eraser / Small Eraser / Erase All Ink | DOC |
| DRW-003 | Lasso Select | Draw ▸ Select | Free-form ink selection | DOC |
| DRW-004 | Ink to Shape | Draw ▸ Convert | Convert inked shapes to DrawingML shapes | DOC |
| DRW-005 | Ink to Math | Draw ▸ Convert | Convert inked math to OMML equation | DOC |
| DRW-006 | Ink Replay | Draw ▸ Replay | Replay stroke animation | DOC |
| DRW-000 | Tab availability | — | Draw tab present in Microsoft 365 builds; hidden on some LTSC configs — PLATFORM_LIMITED | DOC [S10] |

## DESIGN

| ID | Command | Path | Notes | Shortcut/Ev. |
|---|---|---|---|---|
| DGN-001 | Themes gallery | Design ▸ Document Formatting | Built-in themes (Office, Facet, Ion, …) + Browse for Theme (.thmx) | DOC |
| DGN-002 | Colors | Design ▸ Document Formatting | Theme color sets + Customize Colors dialog (12 slots) | DOC |
| DGN-003 | Fonts | Design ▸ Document Formatting | Heading/Body font pairings + Customize Fonts dialog (theme majorLatin/minorLatin…) | DOC |
| DGN-004 | Effects | Design ▸ Document Formatting | Theme effects variants (line/fill) | DOC |
| DGN-005 | Paragraph Spacing | Design ▸ Document Formatting | Style sets spacing variants (Compact/Default/… custom) | DOC |
| DGN-006 | Set as Default | Design ▸ Document Formatting | Apply current theme/spacing to Normal template | DOC |
| DGN-007 | Watermark | Design ▸ Page Background | Watermark gallery (CONFIDENTIAL/DRAFT/…), Custom Watermark dialog (text or picture, transparency), Remove | DOC |
| DGN-008 | Page Color | Design ▸ Page Background | Fill color for page (screen-only unless print option) | DOC |
| DGN-009 | Page Borders | Design ▸ Page Background | Borders and Shading dialog ▸ Page Border tab (setting/box/shadow/3-D/custom, art borders, apply to whole/section first page…) | DOC |

## LAYOUT

| ID | Command | Path | Variants / notes | Ev. |
|---|---|---|---|---|
| LAY-001 | Margins gallery | Layout ▸ Page Setup | Normal/Narrow/Moderate/Wide/Mirrored presets + Custom Margins dialog (top/bottom/left/right/gutter, gutter position, Header/Footer distances, apply whole/section/this-point-forward) | DOC |
| LAY-002 | Orientation | Layout ▸ Page Setup | Portrait/Landscape (per section) | DOC |
| LAY-003 | Size | Layout ▸ Page Setup | Letter/A4/Legal/Tabloid/A5/B5/Custom… paper sizes | DOC |
| LAY-004 | Columns | Layout ▸ Page Setup | One/Two/Three/Left/Right + More Columns dialog (count, equal width, spacing, line between, apply point) | DOC |
| LAY-005 | Breaks menu | Layout ▸ Page Setup | Page, Column; Section: Next Page, Continuous, Even Page, Odd Page | DOC |
| LAY-006 | Line Numbers | Layout ▸ Page Setup | None/Continuous/Restart Each Page/Restart Each Section; Line Numbering dialog (count by, start at, distance, restart, apply) | DOC |
| LAY-007 | Hyphenation | Layout ▸ Page Setup | Automatic/Manual; Hyphenation Options dialog (zone, consecutive limit) | DOC |
| LAY-008 | Indent/Spacing numeric | Layout ▸ Paragraph | Left/Right indent, Space Before/After, line spacing — same model as Home ¶ | DOC |
| LAY-009 | Position / Wrap Text (objects) | Layout ▸ Arrange (contextual) | Position gallery (9-point + more layout options), Wrap Text (Inline, Square, Tight, Through, Top-and-Bottom, Behind, In Front), Text Wrapping dialog | DOC |
| LAY-010 | Bring Forward/Send Backward | Layout ▸ Arrange | Bring Forward/Send Backward + dropdown steps, Bring to Front/Send to Back | DOC |
| LAY-011 | Selection Pane | Layout ▸ Arrange | Objects list + show/hide eye toggles | Alt+F10 | DOC [S1] |
| LAY-012 | Align/Group/Rotate | Layout ▸ Arrange | Align to page/margin/objects; distribute; group/ungroup; rotate/flip | DOC |
| LAY-013 | Size (objects) | Arrange group / contextual | Height/Width numeric, crop (Picture Format tab) | DOC |
| LAY-014 | Grid and Guides | (Page Layout options/View) | Gridlines display, snap settings | DOC |

## REFERENCES

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| REF-TOC-001 | Table of Contents gallery | References ▸ Table of Contents | Automatic Table 1/2 (field-based), Manual Table (static text) | DOC |
| REF-TOC-002 | Custom Table of Contents | References ▸ Table of Contents | Dialog: show page numbers/right-align leader, levels 1–9, Formats (From template/Classic/…) Styles mapping Modify…, Options (use heading styles, TOC field codes, unique identifiers) | DOC |
| REF-TOC-003 | Update Table | References ▸ Table of Contents | Update page numbers only / Update entire table | F9 (fields) | DOC [S1] |
| REF-TOC-004 | Add Text | References ▸ Table of Contents | Promote/demote paragraph to TOC level 1–3/Not in TOC | Alt+Shift+O (mark entry) | DOC [S1] |
| REF-FN-001 | Insert Footnote / Endnote | References ▸ Footnotes | At caret; converts reference to body entry | Ctrl+Alt+F / Ctrl+Alt+D | DOC [S1] |
| REF-FN-002 | Next Footnote / Previous | References ▸ Footnotes | Move caret between references & bodies | Alt+Shift+> / < | DOC [S1] |
| REF-FN-003 | Footnote and Endnote dialog | Footnotes group launcher | Location (bottom/endnote), Number format (1,2,3 / i,ii,iii / A,B,C… symbols), Start at, Numbering (continuous/restart each section/page), Apply | DOC |
| REF-CIT-001 | Insert Citation | References ▸ Citations & Bibliography | Source-Styled citations; style picker (APA, MLA, Chicago, IEEE, GB/T 7714…) | DOC |
| REF-CIT-002 | Manage Sources | References ▸ Citations & Bibliography | Source Manager: master/current lists, edit, browse XML sources file (Sources.xml) | DOC |
| REF-CIT-003 | Bibliography | References ▸ Citations & Bibliography | Works Cited/Bibliography blocks by style | DOC |
| REF-CAP-001 | Insert Caption | References ▸ Captions | Label (Figure/Table/Equation/custom New Label), Position (Above/Below selection), numbering incl. chapter numbering, Exclude label option | DOC |
| REF-CAP-002 | Insert Table of Figures | References ▸ Captions | Caption label choice, formats like TOC dialog | DOC |
| REF-CAP-003 | Update Table | References ▸ Captions | Refresh TOF fields | DOC |
| REF-CAP-004 | Cross-reference | References ▸ Captions | Same engine as INS-LNK-003 | DOC |
| REF-IDX-001 | Mark Entry | References ▸ Index | Mark Index Entry dialog: main/sub/X-ref entries, bold/italic page ranges, current page/selected text | Alt+Shift+X | DOC [S1] |
| REF-IDX-002 | Insert Index | References ▸ Index | Index dialog: two/three columns, alignment, formats (Formal/Classic/Fancy…), page number style, continuation note | DOC |
| REF-IDX-003 | Update Index | References ▸ Index | Rebuild INDEX field | DOC |
| REF-TOA-001 | Mark Citation | References ▸ Table of Authorities | Mark Citation dialog (cases/authorities) | Alt+Shift+I | DOC [S1] |
| REF-TOA-002 | Insert Table of Authorities | References ▸ Table of Authorities | Categories (all/selected), formats, numbering format | DOC |
| REF-TOA-003 | Update Table | References ▸ Table of Authorities | Rebuild TOA field | DOC |

## MAILINGS

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| MAI-001 | Envelopes | Mailings ▸ Create | Envelope dialog: delivery/return addresses, font, feed orientation preview, Add to Document | DOC |
| MAI-002 | Labels | Mailings ▸ Create | Label Options (vendor/product, size), Address, Print full page / single label (row/column) | DOC |
| MAI-003 | Start Mail Merge (doc type) | Mailings ▸ Start Mail Merge | Letters, E-mail Messages, Envelopes, Labels, Directory | DOC |
| MAI-004 | Select Recipients | Mailings ▸ Start Mail Merge | Type New List (Data Source dialog: columns Add New/Edit/Delete, sort/filter), Use Existing List (file picker: xlsx/csv/txt/accdb…), Outlook Contacts (service) | DOC |
| MAI-005 | Edit Recipient List | Mailings ▸ Start Mail Merge | Recipient list table: select/compare header labels (Match Fields), sort, filter (field condition), find, validate data | DOC |
| MAI-006 | Insert Merge Field | Mailings ▸ Write & Insert Fields | MERGEFIELD gallery (all/main document fields) | Alt+Shift+F | DOC [S1] |
| MAI-007 | Address Block / Greeting Line | Mailings ▸ Write & Insert Fields | Format dialogs (name/address format rules, match fields; greeting format) | DOC |
| MAI-008 | Rules | Mailings ▸ Write & Insert Fields | If…Then…Else, Merge Record #, Merge Sequence #, Merge IF, Merge NEXT, Merge SKIPRECORD, Merge TEXT — full rule dialog set | DOC |
| MAI-009 | Match Fields | Mailings ▸ Write & Insert Fields | Map matched fields dialog | DOC |
| MAI-010 | Update Labels | Mailings ▸ Write & Insert Fields | Replicate <<Next>> label layout (labels merge) | DOC |
| MAI-011 | Preview Results | Mailings ▸ Preview Results | Toggle merged preview; First/Previous/Next/Last record, Find Recipient | Alt+Shift+K (tab active) | DOC [S1] |
| MAI-012 | Finish & Merge | Mailings ▸ Finish | Edit Individual Documents (all/current/from-to records → new document), Print Documents, Send E-mail Messages (service) | Alt+Shift+N merge, Alt+Shift+M print | DOC [S1] |

## REVIEW

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| REV-EDT-001 | Editor | Review ▸ Proofing | Editor pane: Corrections (spelling/grammar/mechanics/style), Refinements (clarity/conciseness/formality/vocabulary), Writing Suggestions; accept/dismiss per item | F7 | DOC [S1] |
| REV-EDT-002 | Spelling & Grammar (legacy dialog) | Review ▸ Proofing | Ignore Once/All, Add to Dictionary, Change/Change All, suggestions | F7 (Editor pane in current builds) | DOC [S1] |
| REV-EDT-003 | Thesaurus | Review ▸ Proofing | Synonyms/antonyms pane | Shift+F7 | DOC [S1] |
| REV-EDT-004 | Word Count | Review ▸ Proofing | Dialog: pages/words/chars/chars-no-spaces/paragraphs/lines; incl. textboxes/footnotes/endnotes checkbox; live status-bar count | Ctrl+Shift+G | DOC [S1] |
| REV-EDT-005 | Read Aloud | Review ▸ Speech | TTS playback controls (service voices on some builds) | DOC |
| REV-ACC-001 | Accessibility Checker | Review ▸ Accessibility | pane: missing alt text, contrast, heading order, table headers… | DOC |
| REV-LAN-001 | Language / Set Proofing Language | Review ▸ Language | Dialog: mark selected text language, do-not-check options, default for new documents; Translate (mini translator / whole document, service) | Alt+R,U,L | DOC [S1] |
| REV-CMT-001 | New Comment | Review ▸ Comments | Modern threaded comments with @mentions; comment menu: Reply, Resolve, Reopen, Delete, Copy link (service) | Ctrl+Alt+M | DOC [S1] |
| REV-CMT-002 | Comments pane + navigation | Review ▸ Comments | Pane with threads; Previous/Next comment; Show Comments modes (Popups/Inline/None) | Alt+R,P,1,L show list | DOC [S1] |
| REV-TRK-001 | Track Changes on/off (+lock) | Review ▸ Tracking | Tracked insert/delete/format/move; Lock Tracking (password) | Ctrl+Shift+E | DOC [S1] |
| REV-TRK-002 | Display for Review modes | Review ▸ Tracking | Simple Markup / All Markup / No Markup / Original (+ balloons mode: Show All Revisions Inline vs Only in Balloons) | DOC |
| REV-TRK-003 | Show Markup filters | Review ▸ Tracking | Comments/Insertions/Deletions/Formatting/Move/People — per-author visibility | DOC |
| REV-TRK-004 | Reviewing Pane | Review ▸ Tracking | Vertical pane listing all comments+revisions, click-to-jump | Alt+Shift+C close | DOC [S1] |
| REV-CHG-001 | Accept / Reject (current + dropdown all) | Review ▸ Changes | Accept/Reject single; Accept All Changes; Accept All (for specific author); same for Reject | Alt+Shift+A accept (S1 via third-party cols) — primary: ribbons | DOC |
| REV-CHG-002 | Next / Previous change | Review ▸ Changes | Move caret to next/prev revision | DOC |
| REV-CMP-001 | Compare | Review ▸ Compare | Compare two documents → new document with revisions (Original/Revised/Detail options) | DOC |
| REV-CMP-002 | Combine | Review ▸ Compare | Merge two reviewed copies into one with revisions | DOC |
| REV-PRT-001 | Restrict Editing | Review ▸ Protect | Formatting restrictions + editing restrictions (tracked changes/comments/form filling/read-only), exceptions by ranges, passwords, Start Enforcing/Stop Protection | DOC |
| REV-PRT-002 | Block Authors / Unblock Authors | Review ▸ Protect | Per-user range protection | DOC |
| REV-PRT-003 | Protect Document (Print/Info) | File ▸ Info | (See FILE-INF-003) | DOC |

## VIEW

| ID | Command | Path | Variants / notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| VIEW-001 | Read Mode | View ▸ Views | Horizontal page stream reading, columns auto; Esc exits | Alt+W,F | DOC [S1] |
| VIEW-002 | Print Layout | View ▸ Views | Default paginated editing view | Ctrl+Alt+P | DOC [S1] |
| VIEW-003 | Web Layout | View ▸ Views | Continuous web-like flow, backgrounds visible | DOC |
| VIEW-004 | Outline | View ▸ Views | Heading-structure editing: promote/demote, move, expand/collapse, show levels | Ctrl+Alt+O; Alt+Shift+Left/Right etc. | DOC [S1] |
| VIEW-005 | Draft | View ▸ Views | No pagination/headers rendering (fast text view) | Ctrl+Alt+N | DOC [S1] |
| VIEW-006 | Focus / Immersive Reader | View ▸ Immersive | Distraction-free modes (Immersive Reader: text spacing, syllables, parts of speech — service-lite) | DOC |
| VIEW-007 | Navigation Pane / Ruler / Gridlines / Document Map | View ▸ Show | Toggles | Ctrl+F (Nav pane) | DOC [S1] |
| VIEW-008 | Zoom controls | View ▸ Zoom / status bar | Zoom dialog (%), 100%, One Page, Multiple Pages, Page Width; Ctrl+wheel, Ctrl+±, Ctrl+0 | DOC [S1] |
| VIEW-009 | Window: New Window / Arrange All / Split / Side by Side / Synchronous Scrolling / Switch Windows | View ▸ Window | Multi-window & split-pane (Ctrl+Alt+S split, Alt+Shift+C remove) | DOC [S1] |
| VIEW-010 | Macros | View ▸ Macros | Macros dialog, Record Macro, Visual Basic (see Developer) | Alt+F8 | DOC [S1] |

## HELP / DEVELOPER

| ID | Command | Path | Notes | Shortcut | Ev. |
|---|---|---|---|---|---|
| DEV-001 | Help pane / Search Help | Help tab (Alt+F1) or title Search | Help task pane + Tell Me search on ribbon | Alt+Q (Search field), Alt+F1 | DOC [S1] |
| DEV-002 | Training / What's New | Help tab | Learning content (service) | DOC |
| DEV-003 | Visual Basic | Developer ▸ Code | Opens VBA editor (separate app) | Alt+F11 | DOC [S1] |
| DEV-004 | Macros / Record Macro / Use Relative References | Developer ▸ Code | Macro dialog; recorder captures actions; stop/pause recording | Alt+F8 | DOC [S1] |
| DEV-005 | Macro Security | Developer ▸ Code / Trust Center | Trust Center macro settings (disable all/with notify/disable unsigned/…); trusted documents/locations, signed macros | DOC |
| DEV-006 | COM Add-ins / Word Add-ins / Templates dialogs | Developer ▸ Add-ins / Templates | Add-in manager; Templates and Add-ins (global template files, document template) | DOC |
| DEV-007 | XML Mapping Pane | Developer ▸ XML | Map content controls to custom XML parts | DOC |
| DEV-008 | Content Controls gallery | Developer ▸ Controls | Rich Text, Plain Text, Picture, Building Block, Date Picker, Drop-Down List, Combo Box, Checkbox, Repeating Section; Design Mode, Properties, Tag grouping | DOC |
| DEV-009 | Legacy Tools | Developer ▸ Controls | Legacy form fields (text/check/radio), ActiveX controls, protection controls | DOC |
| DEV-010 | Document Panel / XML Structure | Developer ▸ XML/Master Document (legacy views) | Custom XML part browser; Subdocuments/master-document features (legacy) | DOC |
| DEV-011 | Developer tab visibility | Options ▸ Customize Ribbon | Hidden by default; must enable | Alt+L when shown | DOC [S1] |

## Contextual tabs (appear on selection)

| ID | Tab | Appears when | Groups (documented) |
|---|---|---|---|
| CTX-TBL-001 | Table Design | caret in table | Table Style Options (header row/total row/banded rows/first col/last col), Table Styles gallery, Cell Shading/Borders cell, Table Styles borders dialog launcher |
| CTX-TBL-002 | Table Layout | caret in table | Rows & Columns (insert/delete), Merge, Cell Size (height/width, autofit, distribute), Alignment (9-cell), Text Direction, Cell Margins, Repeat Header Rows, Convert to Text, Sort, Formula, Properties |
| CTX-PIC-001 | Picture Format | picture selected | Adjust (corrections/color/artistic effects/transparency, compress, change picture, reset), Picture Styles gallery, Arrange (position/wrap pane/align/group/rotate), Size (crop) |
| CTX-SHP-001 | Shape Format (Drawing Tools) | shape/textbox/WordArt selected | Insert Shape gallery, Shape Styles gallery, WordArt Styles, Text (text direction/convert), Arrange, Size |
| CTX-CHT-001 | Chart Design | chart selected | Chart Layouts gallery, Chart Styles, Data (edit data/range/select data/switch row-column), Chart Types (change/info), Location (move chart) |
| CTX-CHT-002 | Chart Format | chart/shape element selected | Current Selection (element picker), Shape Styles, WordArt Styles (chart text), Size |
| CTX-SMA-001 | SmartArt Design | SmartArt selected | Create Graphic (layouts), Layouts gallery, Colors, SmartArt Styles, Reset Graphic |
| CTX-SMA-002 | SmartArt Format | text/shape in SmartArt selected | Shapes gallery, Shape Styles, WordArt Styles, Arrange, Size |
| CTX-HF-001 | Header & Footer | editing header/footer | Header & Footer (header/footer/page number galleries, different first/even), Position (distance fields), Navigate (prev/next, link to previous), Options (different first page, different odd/even, show document text) |
| CTX-EQN-001 | Equation (Equation Tools ▸ Design) | equation selected/editing | Symbols gallery (+basic math symbol sets), Structures (fraction/index/radical/integral/large operator/bracket/function/accent/limit-log/matrix), Professional/Linear toggle, Convert (ink to math) |
| CTX-INK-001 | Ink/Pen Tools | ink selected | Pen tools (recolor/convert), Handwriting tools (select ink, ink to shape/math), Insert Ink Equation/Shape |
| CTX-TXT-001 | Text Box / WordArt tools | textbox/WordArt selected | (folded into Shape Format in current builds) |

## Status bar, title bar, misc. chrome

| ID | Element | Notes | Ev. |
|---|---|---|---|
| CHR-001 | Quick Access Toolbar | Above title bar by default; customizable (Options ▸ Quick Access Toolbar), AutoSave toggle (cloud), Save/Undo/Redo dropdown, From selection (right-click add) | DOC [S1] |
| CHR-002 | Title bar / document name | Document title + saved state indicator; rename via Alt+B (cloud) / double-click title | DOC [S1] |
| CHR-003 | Search (Tell Me) box | Ribbon-top search field; Alt+Q | DOC [S1] |
| CHR-004 | Status bar | Page number (Page X of Y), word count (click → Word Count dialog), proofing errors indicators, language, accessibility status, Focus/Read/Print/Web view buttons, zoom slider + % | DOC |
| CHR-005 | Rulers | Horizontal (margins/indent/tab markers, draggable), vertical (page margins) in Print Layout | DOC |
| CHR-006 | Scroll bars + selection pane integration | Vertical scroll with page thumbnail? (Navigation Pane Pages tab), object selection via Selection Pane | DOC |
| CHR-007 | Context menus | Text (paste options floating), paragraph (bullets/numbering/styles), spelling (suggestions, add dictionary), table (insert/delete/merge…), picture (wrap/size/caption…), comment (resolve/reply…) | Shift+F10 | DOC [S1] |
| CHR-008 | Mini Toolbar | Floating selection toolbar (font/paragraph quick commands), appears above selection | DOC |

## Count summary (this catalog, DOC-class)

Roughly **260 catalog items** across File/Home/Insert/Draw/Design/Layout/
References/Mailings/Review/View/Developer/contextual tabs/chrome, **before**
expanding gallery subtypes (SmartArt layouts, chart types, theme list,
built-in styles, envelope/label presets, fields list ~50+ instr types).
Sub-typing of galleries is tracked in `WORD_RIBBON_AND_DIALOG_CATALOG.md`.
Items not yet enumerated to option-level: every Word Options checkbox
(`WORD_OPTIONS_CATALOG.md` gives category+principal options), every built-in
style name/numbering format/gallery entry, every field instruction's
switches. These are `DOC-2` gaps to close in the APP-verification round.
