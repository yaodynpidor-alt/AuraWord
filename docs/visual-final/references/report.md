# references

- Reference: `Reference/Снимок экрана 2026-12-27 123807.png` — 1905×106px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (7, 80) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 11476 of 201930 (5.68 %)**
- Mean absolute error per channel: 4.58 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 4 separators, AuraWord has 3.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 0 | 0 | 0 |
| 2 | 241 | 259 | 18 |
| 3 | 510 | 553 | 43 |
| 4 | 659 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
