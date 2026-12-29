# AW-005 HALO — SmartArt OOXML Interoperability Report

## 1. OOXML Fixes Applied (`src/smartart/ooxml.ts`, `src/docx.ts`)

- **Removed invalid `NaN` font rules:** Eliminated `fact="NaN" max="NaN"` in `FONTRULE` and `DEFAULT_LAYOUT_BODY`; replaced with valid `<dgm:rule type="primFontSz" val="9"/>`.
- **Fixed dead RTL ternary:** Resolved `m.rtl ? "" : ""` in diagram XML output.
- **Accurate `bulletEnabled`:** Derived from `geo.bullets` rather than a hardcoded flag.
- **Richer algorithm metadata:** Emitted `asst` / `vertical` / `horizontal` parameters for `hier` layouts and `fromB` for inverted `pyra` layouts.
- **Eliminated duplicate ZIP write:** In `src/docx.ts` (`smartArtPart`), relationships are now registered before writing `word/diagrams/dataN.xml` **once** with the resolved `dRel` ID.
- **Honest custom layout tagging:** The 52 layouts without a Microsoft `wordId` export with `urn:auraword/layout/<id>` and `[AuraWord custom layout: <id>]` in `<dgm:desc>`.
- **Zero invalid tokens check:** `scripts/smartart-audit.ts` and `scripts/smartart-compat-test.ts` assert zero `NaN`, `undefined`, or `Infinity` strings in generated diagram XML.

## 2. Automated Validation Results

| Check | Command | Result |
|-------|---------|--------|
| WordprocessingML (`wml.xsd`) | `npx tsx scripts/xsd-test.ts` | **PASS** (incl. negative test) |
| DrawingML Diagram (`dml-diagram.xsd`) | `npx tsx scripts/xsd-test.ts` | **PASS — 78/78 layouts (312/312 XML parts: data/layout/colors/style)** + negative test |
| Internal round-trip | `npm run test:unit` | **PASS — 78/78 layouts** |
| Compat suite | `npx tsx scripts/smartart-compat-test.ts` | **PASS — 1034 checks, 0 failures** |
| OPC relationship integrity on fixtures | Fixture generator verification | **PASS — all 5 AW-005 fixtures resolve every relationship** |

## 3. Live Office Application Verification Matrix

| Application | Status | Reason |
|-------------|--------|--------|
| Microsoft Word Desktop | **NOT TESTED** | Not installed in Linux build container |
| LibreOffice Writer | **NOT TESTED** | Not installed in Linux build container |
| ONLYOFFICE Desktop Editors | **NOT TESTED** | Not installed in Linux build container |
| Google Docs | **NOT TESTED** | Requires interactive web session / Google account |

## 4. Test Fixtures Ready for Windows/Office QA

All fixtures reside in `test-fixtures/aw005/` (manifest & SHA256 hashes in [`test-fixtures/aw005/MANIFEST.json`](../test-fixtures/aw005/MANIFEST.json)) and should be opened manually in Word Desktop, LibreOffice, ONLYOFFICE, and Google Docs on a QA workstation:
- `aw005-smartart-categories.docx` (5 SmartArts across categories)
- `aw005-orgchart-assistant.docx` (org chart with assistant node)
- `aw005-picture-smartart.docx` (picture-category SmartArt)
- `aw005-matrix-hidden-node.docx` (matrix exceeding node/depth cap)
- `aw005-custom-b5-hf.docx` (custom B5 page + header/footer baseline)

## 5. Known Interoperability Scope

ECMA-376 XSD compliance guarantees structural XML validity, not identical pixel rendering across Office engines. Custom AuraWord layouts (52 of 78) rely on embedded `layoutDef` rules and Office's SmartArt layout engine fallback; visual inspection in Word Desktop remains required before claiming full Word visual parity.
