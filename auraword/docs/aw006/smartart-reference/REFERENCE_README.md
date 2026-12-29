# AW-006 SmartArt Word Desktop Reference Kit

This directory tracks the **real Microsoft Word Desktop reference catalog** for all 78 AuraWord SmartArt layouts.

## Honest Status

| Origin | Count | Word Desktop Screenshots | LibreOffice | ONLYOFFICE | Google Docs |
|---|---:|---|---|---|---|
| `word-mapped` (assigned `wordId`) | 26 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| `custom-auraword` (AuraWord-only IDs) | 52 | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| **Total** | **78** | **0 verified** | **0 verified** | **0 verified** | **0 verified** |

AuraWord's own SVG previews and automated audit metrics are **never** treated as Microsoft Word Desktop references. Every external office suite remains `NOT TESTED` until captured on a machine with that software installed.

## How to Capture Real Word Desktop Reference Screenshots (Windows)

1. Use a dedicated Windows 10/11 machine with **Microsoft Word Desktop (Microsoft 365)** installed.
2. Run `powershell -ExecutionPolicy Bypass -File scripts/capture-word-smartart.ps1 -OutDir .\captures` from this directory (or inspect the script first).
3. For each layout with a `wordId`, compare:
   - Shape proportions, connector geometry, arrow tips, and text insets
   - Font size floor at `mid_medium_ru`, `max_long_ru`, and `mid_long_de`
   - Hierarchy indentation, assistant lane placement, and hidden-node behavior
   - RTL mirroring (text stays readable, geometry mirrors)
   - Editable SmartArt reopening (`SmartArt Tools > Design` appears in Word)
4. Update `catalog.json` with captured PNG paths and mark each status `PASS`, `PARTIAL`, or `FAIL` — never leave inferred values.
