# layout

- Reference: `Reference/Снимок экрана 2026-12-27 123650.png` — 1912×107px (no DPI metadata in file; treated as 1:1 screen pixels, DPR 1)
- AuraWord capture: viewport 1920×1080, DPR 1, locale ru-RU, cropped (no scaling) at offset (0, 83) found by exhaustive translation search
- Font: Selawik (open metric-compatible stand-in for Segoe UI; real Segoe UI is not installed in the test environment)
- pixelmatch threshold: 0.1 (fixed, includeAA = true)
- **Different pixels: 14914 of 204584 (7.29 %)**
- Mean absolute error per channel: 7.52 / 255

## Geometry: group separators (detected in both images by pixel scan, not hand-typed)

Reference has 4 separators, AuraWord has 3.

| # | Reference x | AuraWord x | Δ |
|---|---|---|---|
| 1 | 6 | 6 | 0 |
| 2 | 351 | 377 | 26 |
| 3 | 664 | 690 | 26 |
| 4 | 815 | — | n/a |

## Known residual differences

- Text glyphs: stand-in font instead of Segoe UI Variable / Aptos → different antialiasing and glyph shapes (counted in the diff).
- Icons are hand-drawn SVG, the reference uses Microsoft's own icon artwork → never pixel-identical.
- Shadow/background around the ribbon card depends on the OS capture.

Files: reference.png · current.png · overlay.png (50 % blend) · diff.png (red = different)
