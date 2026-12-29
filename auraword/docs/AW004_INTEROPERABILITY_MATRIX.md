# AW-004 Interoperability Matrix

| Feature / OOXML Construct | Read (`docxRead.ts`) | Write (`docxWrite.ts`) | ECMA-376 XSD Check | MS Word / LibreOffice / ONLYOFFICE / GDocs |
|---|---|---|---|---|
| Standard paper sizes (`A4`, `A3`, `A5`, `Letter`, `Legal`, portrait/landscape) | PASS | PASS | PASS (`xsd-test.ts`) | NOT TESTED |
| Custom `w:pgSz` (e.g., B5 `17.6×25.0 cm`) | PASS (`customCm`) | PASS (`pageTwips`) | PASS (`aw004-docx-test.ts`) | NOT TESTED |
| Mid-document section breaks (`nextPage`, `continuous`, `evenPage`, `oddPage`) | PASS (`.secbrk`) | PASS (`w:pPr/w:sectPr`) | PASS (`aw004-docx-test.ts`) | NOT TESTED |
| `w:titlePg` (different first-page header/footer) | PASS | PASS (before `w:docGrid`, omitted when false) | PASS (`aw004-docx-test.ts`) | NOT TESTED |
| `w:evenAndOddHeaders` in `word/settings.xml` | PASS | PASS (placed between `w:defaultTabStop` and `w:characterSpacingControl`) | PASS (`aw004-docx-test.ts`) | NOT TESTED |
| Header/footer variants (`header1..3.xml`, `footer1..3.xml`) | PASS | PASS | PASS (`aw004-docx-test.ts`) | NOT TESTED |
| `mergeSettingsXml` when reopening existing `.docx` | PASS | PASS (safe insertion order for `w:evenAndOddHeaders`) | NOT TESTED on real Word fixture | NOT TESTED |
| Columns, page color, borders, line numbers, bookmarks | PASS | PASS | PASS (`pagesetup-test.ts`) | NOT TESTED |
| Tracked changes (`w:ins`, `w:del`, `w:rPrChange`) | PASS | PASS | PASS (`xsd-test.ts`, `revisions-test.ts`) | NOT TESTED |
| Floating & inline images (`wp:anchor`, `wp:inline`) | PASS | PASS | PASS (`anchor-preserve-test.ts`, `xsd-test.ts`) | NOT TESTED |
| Opaque parts (charts, OLE embeddings, ledger) | PASS | PASS | PASS (`opc-ledger-test.ts`) | NOT TESTED |
| SmartArt XML round-trip (78 layouts) | PASS | PASS | PASS (`smartart-roundtrip-test.ts`: 78/78) | NOT TESTED |

## Defects Caught & Fixed During AW-004 Verification
1. `word/settings.xml` placed `<w:evenAndOddHeaders/>` inside `settingsNotes` (after `characterSpacingControl`), which **failed** `xmllint-wasm` ECMA-376 `CT_Settings` validation. Moved between `<w:defaultTabStop/>` and `<w:characterSpacingControl/>` and updated `opcKeep.ts::mergeSettingsXml`.
2. Fixed stray double quote in `w:cols` (`w:space="708""/` → `w:space="708"/`) caught immediately by `aw004-docx-test.ts`.
3. Omitted `<w:titlePg/>` when disabled and no first-page header/footer content is present.
