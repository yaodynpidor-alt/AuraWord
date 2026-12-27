# view

- Reference: `Reference/Снимок экрана 2026-12-27 123815.png` — 1906×110px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (8, 80) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 12481 of 209660 (5.95 %)**
- Mean absolute error per channel: 5.83 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 12 separators, AuraWord has 11.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 9 | 7 | -2 |
| 2 | 24 | 19 | -5 |
| 3 | 30 | 26 | -4 |
| 4 | 49 | 33 | -16 |
| 5 | 56 | 53 | -3 |
| 6 | 61 | 60 | -1 |
| 7 | 64 | 67 | 3 |
| 8 | 71 | 76 | 5 |
| 9 | 216 | 231 | 15 |
| 10 | 351 | 373 | 22 |
| 11 | 662 | 1904 | 1242 |
| 12 | 1904 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
