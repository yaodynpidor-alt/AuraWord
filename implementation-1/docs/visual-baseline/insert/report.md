# insert

- Reference: `Reference/Снимок экрана 2026-12-27 123646.png` — 1912×105px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (3, 83) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 19328 of 200760 (9.63 %)**
- Mean absolute error per channel: 10.08 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 13 separators, AuraWord has 12.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 3 | 3 | 0 |
| 2 | 78 | 84 | 6 |
| 3 | 145 | 155 | 10 |
| 4 | 255 | 430 | 175 |
| 5 | 316 | 496 | 180 |
| 6 | 402 | 589 | 187 |
| 7 | 474 | 667 | 193 |
| 8 | 553 | 753 | 200 |
| 9 | 643 | 847 | 204 |
| 10 | 795 | 1014 | 219 |
| 11 | 922 | 1150 | 228 |
| 12 | 985 | 1909 | 924 |
| 13 | 1909 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
