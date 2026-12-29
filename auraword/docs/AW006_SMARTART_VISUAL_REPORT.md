# AW-006 SmartArt Interoperability, Reference & Visual Report

## Summary (from `docs/smartart/catalog.json` & `docs/smartart/audit.json`)

- Total layouts: **78** (`word-mapped`: **26**, `custom-auraword`: **52**)
- Readability floor enforced across all non-empty scenarios (`min`, `mid`, `max`, `medium-ru`, `max long`, `long-de`): **≥ 9 px**
- Layouts with defects in `smartart-audit.ts`: **20** (down from **78** after OOXML fix and **46** before AW-006 geometry pass)
- `hard failures`: **0** (`exception`, `nan`, `out-of-canvas`, `ooxml-drawing`)
- `shape-overlap` findings (outside explicitly declared Venn/target layouts): **0** (`timelineCircle` overlap fixed)
- `duplicate-geometry` groups: **0**
- `minFontLong < 9 px`: **18** (all remaining 20 baseline entries are density-constrained circular/radial/Venn/pie/gear/snake2/equationV/picBend layouts under 50-char German compound or 63-char RU text at high node counts)

## Remaining Honest Baseline (`scripts/audit-data/smartart-known-defects.json`)

`snake2`, `equationV`, `cycle2`, `cycle1`, `cycleBlock`, `cycleNon`, `cycleCont`, `cycleMulti`, `cycleSeg`, `pie`, `radial1`, `radialDiv`, `radialVenn`, `gear1`, `venn1`, `vennLinear`, `vennStacked`, `circleRel`, `radialConv`, `picBend` — all flagged solely as `small-text-long` under stress text load.

None of these are hidden or downgraded: the 9 px floor remains enforced and `npm run audit:smartart:strict-all` exits non-zero while these 20 layouts remain below 9 px in stress tests.

## OOXML Interoperability Fixes

- `src/smartart/ooxml.ts`: root group `<dsp:cNvPr id="1" name="Diagram"/>`, per-shape unique positive IDs `k + 2`, finite rounded EMUs, positive clamped `txXfrm` and filled-shape extents.
- `src/docx.ts`: preserves original Word `drawingN.xml` verbatim when `dsp:dataModelExt` is present in `dataN.xml`.
- Standard `dgm:relIds` is emitted **without** wrapping in `<mc:AlternateContent Requires="dgm">` (which would risk Word dropping editable SmartArt for a fallback).

## External Suite Verification Matrix

| Suite | Status | Notes |
|---|---|---|
| Microsoft Word Desktop | **NOT TESTED** | No Word Desktop in Linux container; capture kit generated at `docs/aw006/smartart-reference/` |
| Office Online | **NOT TESTED** | Requires live account/browser verification |
| LibreOffice Writer | **NOT TESTED** | `soffice` not installed |
| ONLYOFFICE | **NOT TESTED** | Not installed |
| Google Docs | **NOT TESTED** | Requires live Google Drive upload/render |
