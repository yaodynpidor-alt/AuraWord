# Word Ribbon & Dialog Catalog

Structure of the Word for Microsoft 365 (Windows) ribbon and its dialogs.
Companion: `WORD_COMPLETE_FEATURE_CATALOG.md` (behavior), `WORD_SHORTCUTS_CATALOG.md`.
Evidence DOC-class (no installed Word this round — see WORD_RESEARCH_SOURCES.md).

Ribbon mechanics (all DOC):
- Tabs row order: **File** (Backstage page, not a tab), Home, Insert, Draw,
  Design, Layout, References, Mailings, Review, View, Help; **Developer**
  hidden until enabled (Options ▸ Customize Ribbon); optional **Copilot**
  tab in Microsoft 365 Copilot subscriptions (2026 builds) [S10].
- Access keys (KeyTips): File `Alt,F` · Home `Alt,H` · Insert `Alt,N` ·
  Design `Alt,G` · Layout `Alt,P` · References `Alt,S` · Mailings `Alt,M` ·
  Review `Alt,R` · View `Alt,W` · Help `Alt,F1` · Developer `Alt,L` ·
  Search/Tell Me `Alt,Q` [S1].
- Ribbon collapsible (Ctrl+F1), ribbon display options (auto-hide, tabs
  only, full), contextual tabs appear/disappear with selection, groups
  resize to icons as window narrows (adaptive ribbon).
- Dialog launchers (small diagonal arrow bottom-right of group) open the
  full dialog for that group.

## Tab → Group → Controls (control types: B=button, S=split, M=menu/gallery, C=combo, T=toggle)

### File (Backstage page, left rail)
Home · New · Open · Get Add-ins (newer: "More Add-ins") · Info · Save ·
Save As · Save a Copy · Print · Share · Export · Close · Account · Options
· Feedback. Right pane varies (Recent list on Home; template gallery on
New; location list on Open; print preview on Print).

### Home
| Group | Controls |
|---|---|
| Clipboard | Paste (S: formats), Cut (B), Copy (S: copy picture/format/link), Format Painter (B), Office Clipboard launcher (dialog/pane + options) |
| Font | Font (C), Size (C), Grow Font, Shrink Font, Bold (T), Italic (T), Underline (S), Strikethrough (T), Subscript (T), Superscript (T), Clear Formatting (B), Text Effects (S), Highlight (S), Font Color (S), Change Case (S), launcher → Font dialog |
| Paragraph | Bullets (M), Numbering (M), Multilevel List (M), Decrease Indent, Increase Indent, Sort (dialog), Show/Hide ¶ (T), Align Left/Center/Right/Justify (T radio), Distributed, Line Spacing (M), Shading (S), Borders (M), launcher → Paragraph dialog |
| Styles | Styles gallery (M, quick styles + New Style), launcher → Styles pane |
| Editing | Find (S: Advanced Find/Go To/Replace), Editor (B) |

### Insert
| Group | Controls |
|---|---|
| Pages | Cover Page (M), Blank Page (B), Page Break (B) |
| Tables | Table (M: grid/insert dialog/quick/draw/convert/excel) |
| Illustrations | Pictures (S: device/online/stock), Shapes (M), Icons, 3D Models (S), Screenshot (S), SmartArt (dialog), Chart (dialog) |
| Add-ins | Get Add-ins (B) |
| Media | Online Video (B) |
| Links | Hyperlink (B), Bookmark (dialog), Cross-reference (dialog) |
| Comments | New Comment (B) |
| Header & Footer | Header (M), Footer (M), Page Number (M incl. Format dialog) |
| Text | Text Box (M), Quick Parts (M: AutoText/Document Property/Field/Organizer), WordArt (M), Drop Cap (S), Signature Line (B), Date and Time (B), Object (S) |
| Symbols | Equation (S: gallery/new), Symbol (S: gallery/more symbols dialog) |

### Draw
Tools (Select B, Lasso Select T) · Pens (Pen/Pencil/Highlighter each S with color + thickness) · Eraser (S) · Convert (Ink to Shape, Ink to Math) · Replay (B) · (touch/mouse toggle in Pens menu).

### Design
Document Formatting: Themes (M), Colors (M incl. Customize Colors dialog), Fonts (M incl. Customize Fonts), Effects (M), Paragraph Spacing (M), Set as Default (B), Style Set gallery (M).
Page Background: Watermark (M incl. Custom dialog), Page Color (S), Page Borders (dialog launcher).

### Layout
Page Setup: Margins (M incl. Custom dialog), Orientation (S), Size (M), Columns (M incl. More Columns dialog), Breaks (M), Line Numbers (M incl. dialog), Hyphenation (M incl. dialog), launcher → Page Setup dialog.
Paragraph: Indent Left/Right (numeric), Spacing Before/After (numeric), Line Spacing (M), launcher.
Arrange: Position (M), Wrap Text (M), Bring Forward (S), Send Backward (S), Selection Pane (B), Align (S), Group (S), Rotate (S), Size launcher (Format pane).

### References
Table of Contents: Table of Contents (M), Add Text (M), Update Table (B).
Footnotes: Insert Footnote, Insert Endnote, Next Footnote, Previous Footnote, launcher → Footnote and Endnote dialog.
Research: (Smart Lookup — service; removed in some builds) · Researcher.
Citations & Bibliography: Insert Citation (M), Manage Sources, Style (C, e.g. APA), Bibliography (M).
Captions: Insert Caption (dialog), Insert Table of Figures (dialog), Update Table (B), Cross-reference (dialog).
Index: Mark Entry (dialog), Insert Index (dialog), Update Index (B).
Table of Authorities: Mark Citation (dialog), Insert Table of Authorities (dialog), Update Table (B).

### Mailings
Create: Envelopes (dialog), Labels (dialog).
Start Mail Merge: Start Mail Merge (M doc type), Select Recipients (M), Edit Recipient List (dialog).
Write & Insert Fields: Highlight Merge Fields (T), Address Block (dialog), Greeting Line (dialog), Insert Merge Field (M), Rules (M: If…Then…Else/Record#/Sequence#/IF/NEXT/SKIPRECORD/TEXT).
Preview Results: Preview Results (T), First/Previous/Next/Last record (B), Find Recipient (dialog).
Finish: Finish & Merge (M: Edit Individual Documents/Print Documents/Send E-mail Messages).

### Review
Proofing: Editor (pane), Spelling & Grammar, Thesaurus, Word Count (dialog), Read Aloud (S).
Speech: Dictate (S: dictation + voice commands + language; service) — in newer builds.
Accessibility: Check Accessibility (pane).
Language: Translate (M: whole-document/mini translator dialog), Language (M: Set Proofing Language dialog, default languages), Selection Pane? no — that's Layout.
Comments: New Comment, Delete, Previous, Next, Show Comments (M), Comments pane toggle.
Tracking: Track Changes (S: on/off + Lock Tracking), Display for Review (C: Simple/All/No Markup/Original), Show Markup (M filters), Reviewing Pane (S vertical/horizontal).
Changes: Accept (S), Reject (S), Previous, Next.
Compare: Compare (dialog), Combine (dialog).
Protect: Restrict Editing (pane), Block Authors (M), Protect Document (M).
Ink: (older builds: ink comment conversion) · OneNote: linked notes (service).

### View
Views: Read Mode, Print Layout, Web Layout, Outline, Draft (radio buttons).
Immersive: Immersive Reader, Focus.
Page Movement: (prev/next page buttons in Read Mode).
Show: Navigation Pane (T), Ruler (T), Gridlines (T), Document Map (legacy).
Zoom: Zoom (dialog), 100%, One Page, Multiple Pages, Page Width.
Window: New Window, Arrange All, Split, View Side by Side, Synchronous Scrolling (T), Reset Window Position, Switch Windows (M).
Macros: Macros (M: View Macros/Record Macro/Use Relative References/Visual Basic).

### Help
Get Help (pane search), Training, What's New, Feedback, Show Feature Request…

### Developer (hidden by default)
Code: Visual Basic, Macros, Record Macro, Use Relative References.
Add-ins: Add-ins, Word Add-ins, Templates.
Controls: Design Mode (T), Properties (dialog), Group (S), Rich Text/Plain Text/Picture/Building Block/Date Picker/Drop-Down List/Combo Box/Checkbox/Repeating Section content controls, Legacy Tools (M).
Mapping: XML Mapping Pane.
Protect: Protect Document (S).
XML: Source (custom XML), Master Document (legacy)…

## Contextual tabs (control inventory)

| Tab | Groups → controls |
|---|---|
| Table Design | Table Style Options (Toggles: Header Row, Total Row, Banded Rows, First Column, Last Column) · Table Styles gallery (light/medium/dark + custom memo styles) · Shading (S), Borders (S), Table Borders dialog launcher |
| Table Layout | Rows & Columns (Insert Above/Below/Left/Right, Delete cells/rows/columns/table) · Merge (Merge Cells, Split Cells dialog, Split Table) · Cell Size (Height/Width numeric, AutoFit Window/Contents/Fixed, Distribute Rows/Columns) · Alignment (9 positions, Text Direction, Cell Margins dialog) · Repeat Header Rows (T), Convert to Text (dialog), Sort (dialog), Formula (dialog), Properties (dialog), Header row repeat + autofit |
| Picture Format | Adjust (Corrections M, Color M incl. recolor sets + Set Transparent Color, Artistic Effects M, Compress Pictures dialog, Change Picture, Reset Picture+Size) · Picture Styles (gallery + Picture Border S + Picture Effects S + Layout Options) · Accessibility (Alt Text dialog/pane) · Arrange (Position M, Wrap Text M, Bring Forward/Send Backward S, Selection Pane, Align M, Group S, Rotate S) · Size (Height/Width numeric, Crop M incl. Crop to Shape) |
| Shape Format | Insert Shape (M gallery) · Shape Styles (gallery, Shape Fill S, Shape Outline S, Shape Effects S) · WordArt Styles (Text Fill/Outline/Effects/Text Direction S/Convert to SmartArt) · Text (create text box, text direction) · Arrange (as Picture) · Accessibility Alt Text · Size |
| Chart Design | Type (Change Chart Type dialog, Save as Template) · Data (Edit Data in Excel, Select Data dialog, Switch Row/Column, Hidden and Empty Cells) · Chart Layouts (gallery incl. Quick Layout) · Chart Styles (gallery, Change Colors) · Location (Move Chart dialog) |
| Chart Format | Current Selection (element Combo + Format Selection) · Shape Styles · WordArt Styles · Size |
| SmartArt Design | Create Graphic (Choose a SmartArt Graphic dialog/layouts) · Layouts (gallery) · Colors (M variants) · SmartArt Styles (gallery) · Reset Graphic (dialog: reset graphic/convert) |
| SmartArt Format | Shapes (M: Change Shape gallery) · Shape Styles · WordArt Styles · Arrange · Size |
| Header & Footer | Header & Footer (Header M, Footer M, Page Number M, Quick Parts M) · Position (Header/Footer distance numeric, Insert Alignment Tab) · Navigate (Previous/Next, Link to Previous T) · Options (Different First Page T, Different Odd & Even Pages T, Show Document Text T) |
| Equation Design | Symbols (gallery of basic math symbols + More Symbols dialog) · Structures (Fraction/Index/Radical/Integral/Large Operator/Bracket/Function/Accent/Limit and Log/Operator/Matrix galleries) · Conversions (Professional/Linear, Convert to Centered/Display) |
| Ink Tools / Pen Tools | Pens (color/thickness), Handwriting: Select Ink, Ink to Shape, Ink to Math, Ink Equation insert, Replay |

## Principal dialogs (DOC inventory)

Backstage Print (preview + settings) · Save As (_common file dialog + format) · Open (common dialog) ·
Font (2 tabs + Set As Default) · Paragraph (3 tabs) · Borders and Shading (3 tabs) · Styles pane/New Style ·
Find & Replace (3 tabs) · Go To · Insert Hyperlink (4 places) · Bookmark · Cross-reference ·
Table of Contents (dialog + Options + Modify Style) · Footnotes and Endnote (settings) ·
Insert Caption · Table of Figures · Sources (Source Manager) · Mark Index Entry · Index ·
Mark Citation (TOA) · Table of Authorities · Envelopes/Labels · Mail Merge Recipient dialogs (Data Source,
Match Fields, Sort/Filter, Find Recipient, Finish options) · Field (dialog w/ categories) ·
Insert Table (counts + AutoFit) · Text to Table · Table to Text · Merge Cells/Split Cells ·
Table Properties (5 tabs) · Cell Size/Alignment in Layout · Sort (text/table) · Formula ·
Page Setup (3 tabs: Margins/Paper/Layout) · Columns (More Columns) · Line Numbering · Hyphenation Options ·
Section breaks are gallery-only (no dialog) · Header/Footer distances in Page Setup ·
Custom Watermark · Borders and Shading (Page Border tab) · Theme customize (Colors/Fonts dialogs) ·
SmartArt graphic picker (category list) · Chart type dialog (all types/subtypes) · Select Data Source (chart) ·
Equation symbols/structures galleries (no modal dialog) · Symbol (2 tabs) · Signature Line setup ·
Date and Time · Object (Create New/Create from File) · Word Options (13 categories — separate catalog) ·
Trust Center dialogs · Macro (dialog) · Record Macro · Templates and Add-ins · Content Control Properties ·
XML Mapping Pane · Document Inspector · Compatibility Checker · Properties (doc props multi-tab) ·
Encrypt Document · Restrict Editing pane · Compare/Combine dialogs · Translate dialog ·
Set Proofing Language · Word Count · Editor pane · Accessibility Checker pane · Comments pane ·
Reviewing Pane · Navigation Pane · Styles pane · Selection Pane · Format Picture/Shape panes (right-side task panes with sections).

Dialog behavior conventions (DOC): dialog launchers remember last-used tab;
OK applies + closes, Apply (where present) applies without closing;
Enter confirms, Esc cancels; validation messages are modal Info/Warning boxes;
many dialogs support Live Preview (hover applies temporarily).

## Galleries requiring sub-inventories (APP round)

Built-in styles (latent list), bullet/numbering libraries, table styles,
quick tables, cover pages, header/footer galleries, shapes gallery,
SmartArt layouts (8 categories × layouts), chart types/subtypes (10 families),
theme list/thmx schemes, watermark presets, icon library, stock media —
each needs its own enumerations with screenshots in the APP round; current
counts/contents are DOC-known only at family level.
