# help

- Reference: `Reference/Снимок экрана 2026-12-27 123819.png` — 1906×107px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (8, 81) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 8917 of 203942 (4.37 %)**
- Mean absolute error per channel: 4.34 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 2 separators, AuraWord has 1.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 419 | 1904 | 1485 |
| 2 | 1900 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
