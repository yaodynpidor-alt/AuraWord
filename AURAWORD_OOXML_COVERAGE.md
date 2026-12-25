# AuraWord OOXML Coverage

Basis: ECMA-376 / ISO 29500 + MS-DOCX (S13–S16). Implementation evidence:
`crates/auraword-ooxml/src/{lib,read,write,xml,zip}.rs` (Rust, **written,
not yet compiled** — no toolchain in sandbox) and the web token pipeline
`src/lib/docxPrepare.ts` / `docxAugment.ts` (compiled, unit-tested, but
HTML-centric). Columns: **R**ead into model · **E**dit (model exposes
editable semantics) · **G**enerate on export · **P**reserve byte-for-byte
when unmodeled (Rust) · Word-open verified (all: **No**).

| Part / element family | R | E | G | P | Notes / gaps |
|---|---|---|---|---|---|
| OPC package, [Content_Types].xml, rels | ✓ | n/a | ✓ | ✓ | Rust: overrides rebuilt + preserved parts keep original content types (inferred when unknown); root rels minimal (officeDocument + core props); docProps/app.xml part preserved but its root rel is **not** re-emitted (unreachable part — tolerated by Word, flagged) |
| word/document.xml core (w:body, w:p, w:r, w:t) | ✓ | ✓ | ✓ | — | Run props: b/i/u/strike/sz/color/fonts/aspect/sup/sub via rPr ✓ |
| Paragraph props (pStyle, jc, spacing, keepNext) | ✓ | ✓ | ✓ | — | keepLines/pageBreakBefore/tabs/indents **not** modeled yet |
| Styles (word/styles.xml) | ✓ | partial | ✓ | raw children | raw_body preserved per style; latentStyles dropped on export; docDefaults dropped (Word defaults apply); linked styles type kept (style_type) |
| Numbering (word/numbering.xml, numPr) | ✗ (paragraphs only) | ✗ | ✗ | ✓ part+rel | Lists render as plain paragraphs with style names — **behavioral gap** vs Word; part survives |
| Tables (tbl/tr/tc, tblGrid, tcW, gridSpan, vMerge, vAlign, tblStyle, borders flag) | ✓ | partial | ✓ | — | Nested tables **flatten** on import; table-level alignment/indent, cell shading/margins, repeat-header, autofit modes not modeled |
| Sections (sectPr: pgSz, pgMar, cols, lnNumType, headers) | ✓ | ✓ | ✓ | — | Only *default* header/footer per section modeled; first/even variants lost (see limitations); section titlePg not modeled |
| Headers/Footers parts | ✓ (default) | ✓ | ✓ (generated) | — | Multi-variant stories not preserved distinctly |
| Fields (fldSimple + complex begin/instr/separate/end) | ✓ PAGE/NUMPAGES/TOC/HYPERLINK/custom | partial | ✓ fldSimple | cached result runs | SEQ/REF/PAGEREF/nested degrade to placeholder text; field update engine (F9) not implemented |
| Hyperlinks (w:hyperlink r:id / anchor) | ✓ | ✓ | ✓ | rel regenerated | — |
| Bookmarks (w:bookmarkStart/End) | ✓ (paragraph-level name) | partial | ✓ (start+end, id 0) | — | Range bookmarks inside paragraphs not modeled |
| Footnotes/Endnotes | ✓ | ✓ | ✓ | separators regenerated | Note ids remapped off 0/1; note body blocks supported (p/tbl) |
| Comments (word/comments.xml) | ✓ (author/date/text) | partial | ✓ | — | Replies/resolved via commentsExtended.xml preserved as part but flags not mapped to model; comment ranges simplified (close at next mark/para end) |
| Revisions w:ins/w:del | ✓ (paragraph-level) | partial | ✓ (para-scope wrap) | — | Move/format revisions not modeled; attribution per paragraph only |
| DrawingML pictures (wp:inline → a:blip) | ✓ | ✗ (raw preserved) | ✓ verbatim | ✓ image bytes + rel | Crop/effects preserved via raw XML; no picture editing UI — NOT a fake: bytes survive |
| DrawingML shapes/textboxes/WordArt (a:graphicData sp) | via Image fallback | ✗ | ✓ verbatim | drawing fragment | Rendered as object placeholder in layout; editing absent (P2) |
| Charts (c:chartSpace + chart parts) | ✓ editable series/cat/title/type + raw_xml | partial | ✓ raw or generated | ✓ embedded workbook part if imported* | *workbook part preserved via preserved_parts, but rels for *generated* charts don't create a workbook — Word rebuilds caches from numCache we emit. Chart parts consumed from rels; unreferenced chart parts preserved |
| SmartArt (dgm:dataModel) | ✓ nodes text + raw_xml | partial (node text) | ✓ raw or generated minimal dataModel | layout/colors/quickstyle parts preserved | New diagrams lack layout/color parts — Word may render them plainly; editing structure beyond node text absent (P2) |
| OMML (m:oMath, m:oMathPara) | ✓ raw_xml + linear text | ✗ (linear not parsed to structure) | ✓ verbatim | — | Equation editor absent (P2); raw preserved = editable in Word after round-trip |
| Theme (word/theme/theme1.xml) | ✗ | ✗ | ✗ | ✓ part+rel+ct | Theme fonts/colors/effects not applied to rendering |
| fontTable (word/fontTable.xml) | ✗ | ✗ | ✗ | ✓ | Font substitution follows Word's own resolution on open |
| Settings (word/settings.xml) | trackRevisions only | partial | ✓ minimal (trackRevisions, defaultTabStop, compat) | ✗ | **Lossy**: rsids, compat flags, web settings dropped (see limitations) |
| Core properties (dc/cp) | ✓ | partial | ✓ | regenerated | title/author mapped; created/modified xsi:type preserved by key name |
| Custom XML (customXml/*), embeddings/OLE, unknown parts | ✗ (by design) | ✗ | — | ✓✓ byte-for-byte + rel + ct | Core preservation guarantee; integration test asserts byte identity |
| Content controls (w:sdt) | runs collected | ✗ | ✗ (flattened to runs) | ✗ sdt wrapper lost | Gap: sdt properties dropped on save (content kept). P4 |
| VBA/macros (.docm, vbaProject.bin) | opens as document | ✗ | ✗ format downgrades to .docx parts | ✓ vbaProject.bin part preserved | **Never executed.** .docm → .docx conversion drops macro-enabled content type: warned limitation |
| Digital signatures/encryption | ✗ | ✗ | ✗ | signature parts preserved if present | Signed docs lose signature validity on any edit (inherent); encryption unsupported (open fails with error) |
| Compatibility (w:compat, mc:AlternateContent) | mc: wrappers transparently recursed in places | ✗ | ✗ | fallback parts preserved | AlternateContent choice/fallback structure not reconstructed |

Web pipeline (for contrast): import via mammoth + token surgery preserves
comments/footnotes/revisions/bookmarks/page setup (unit-tested round-trip),
but charts/SmartArt/equations degrade to SVG/HTML stand-ins and unknown
parts are **not** preserved — strictly weaker than the Rust contract above.

Preservation principle (binding): anything not Read-modeled above is
Preserved byte-for-byte with rels+content types in the Rust path. Known
exceptions where save can lose structure (documented in
`AURAWORD_KNOWN_LIMITATIONS.md`): first/even headers, sdt wrappers,
settings.xml details, latentStyles/docDefaults, nested table grids,
app.xml root rel.
