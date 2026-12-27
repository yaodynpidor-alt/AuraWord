# review

- Reference: `Reference/Снимок экрана 2026-12-27 123811.png` — 1908×103px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (7, 83) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 23769 of 196524 (12.09 %)**
- Mean absolute error per channel: 12.12 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 13 separators, AuraWord has 8.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 0 | 0 | 0 |
| 2 | 220 | 244 | 24 |
| 3 | 365 | 413 | 48 |
| 4 | 434 | 485 | 51 |
| 5 | 709 | 875 | 166 |
| 6 | 727 | 1104 | 377 |
| 7 | 763 | 1524 | 761 |
| 8 | 768 | 1905 | 1137 |
| 9 | 788 | — | n/a |
| 10 | 991 | — | n/a |
| 11 | 1364 | — | n/a |
| 12 | 1481 | — | n/a |
| 13 | 1905 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
