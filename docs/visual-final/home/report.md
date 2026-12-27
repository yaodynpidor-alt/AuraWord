# home

- Reference: `Reference/Снимок экрана 2026-12-27 123641.png` — 1909×109px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (5, 83) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 27213 of 208081 (13.08 %)**
- Mean absolute error per channel: 13.68 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 18 separators, AuraWord has 14.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 1 | 1 | 0 |
| 2 | 64 | 77 | 13 |
| 3 | 330 | 373 | 43 |
| 4 | 653 | 693 | 40 |
| 5 | 976 | 1015 | 39 |
| 6 | 985 | 1154 | 169 |
| 7 | 1118 | 1273 | 155 |
| 8 | 1237 | 1282 | 45 |
| 9 | 1246 | 1401 | 155 |
| 10 | 1365 | 1439 | 74 |
| 11 | 1370 | 1566 | 196 |
| 12 | 1394 | 1650 | 256 |
| 13 | 1403 | 1802 | 399 |
| 14 | 1515 | 1907 | 392 |
| 15 | 1593 | — | n/a |
| 16 | 1723 | — | n/a |
| 17 | 1810 | — | n/a |
| 18 | 1907 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
