# AW-005 HALO — SmartArt Catalog (78 Layouts)

Machine-readable full catalog: [`docs/smartart/catalog.json`](./smartart/catalog.json)  
Generated audit report: [`docs/AURAWORD_SMARTART_AUDIT.generated.md`](./AURAWORD_SMARTART_AUDIT.generated.md)

## 1. Summary by Category

No Microsoft Word `wordId`s were invented. Only **26 of 78** layouts map to known Microsoft OfficeArt layout URIs; the remaining **52** export with `urn:auraword/layout/<id>` and carry `[AuraWord custom layout: <id>]` in `<dgm:desc>`.

| Category | Total | Word-mapped (`wordId`) | Custom AuraWord |
|----------|------:|-----------------------:|----------------:|
| List (`list`) | 13 | 8 | 5 |
| Process (`process`) | 17 | 6 | 11 |
| Cycle (`cycle`) | 11 | 2 | 9 |
| Hierarchy (`hierarchy`) | 10 | 3 | 7 |
| Relationship (`relationship`) | 13 | 4 | 9 |
| Matrix (`matrix`) | 4 | 2 | 2 |
| Pyramid (`pyramid`) | 4 | 1 | 3 |
| Picture (`picture`) | 6 | 0 | 6 |
| **Total** | **78** | **26** | **52** |

## 2. Model & Algorithm Families

From `scripts/smartart-compat-test.ts`:
- **Distinct `layoutDef` bodies:** 54 of 78
- **Algorithm families:** `snake=24`, `lin=18`, `cycle=18`, `hier=10`, `matrix=4`, `pyra=4`
- **All 78 layouts:** `modelStatus: "PASS"`, `defectKinds: []`

## 3. Capabilities Matrix (Enforced by `layoutCapabilities(L)`)

Every layout exposes explicit runtime capabilities consumed by `useSmartArt.ts`, `ui.tsx`, and `ooxml.ts`:
- `origin`: `"word-mapped" | "custom-auraword"`
- `minRoot` / `maxRoot` / `maxDepth`
- `supportsAssistant`: enabled for hierarchy org-chart layouts
- `supportsBullets` / `bulletMode`: `"none"` when `maxDepth < 2` (e.g., `default`), enabled for multi-level layouts (e.g., `process1`, `matrix1`), always blocked on assistant nodes
- `supportsImages`: picture-category and `hierPic` layouts

## 4. Office Application Verification Status

All 78 layouts are recorded in `docs/smartart/catalog.json` with:
- `wordDesktopStatus`: **`NOT TESTED`** (no Microsoft Word Desktop in Linux container)
- `libreOfficeStatus`: **`NOT TESTED`** (not installed in container)
- `onlyOfficeStatus`: **`NOT TESTED`** (not installed in container)
- `googleDocsStatus`: **`NOT TESTED`** (requires external browser/Google account)

AuraWord internal round-trip (`78/78`) and ECMA-376 `dml-diagram.xsd` validation (`78/78`) are **not** equated with live Word Desktop rendering fidelity.
