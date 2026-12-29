# AW-004 SmartArt Geometry Audit & Fixes

## Before vs. After (`scripts/smartart-audit.ts`, 78 layouts, default 576×360 canvas)

| Metric | Baseline (pre-AW-004) | After AW-004 | Delta |
|---|---:|---:|---:|
| Total layouts | 78 | 78 | 0 |
| Flagged layouts | 37 | 29 | **-8** |
| Hard failures | 0 | 0 | 0 |
| Soft findings | 94 | 38 | **-56** |
| Duplicate-geometry groups | 0 | 0 | 0 |
| New defects vs baseline | — | 0 | 0 |
| Stale baseline entries removed | — | 23 | **-23** |

Baseline ratchet (`auraword/scripts/audit-data/smartart-known-defects.json`) strictly shrunk (`6 insertions(+), 45 deletions(-)`).

## Changes Made
1. **`src/smartart/shapes.ts`:**
   - Adjusted `chevron` tip ratio (`Math.min(h * 0.36, w * 0.22)`) and `homePlate` tip ratio (`Math.min(h * 0.38, w * 0.25)`) in both `pathOf()` and `textBox()`, with safe minimum text-box width/height (`Math.max(8, ...)`).
2. **`src/smartart/layouts.ts`:**
   - Eliminated `shape-overlap` on `chevron1`, `closedChevron`, `incArrows`, `procArrows` via clean non-overlapping step spacing with small gaps.
   - Fixed `orgHalf` semicircle accent bounding box to match its actual top semicircle region above the node rectangle.
   - Fixed `hierPic` (`picCircle`) card clearance so the avatar ellipse no longer overlaps the rounded card and never pushes the card outside the canvas at maximum leaf density (`max+3 kids`).
   - Fixed `vennStacked` text-box heights so stacked crescent labels do not overlap (`text-overlap` eliminated across all 78 layouts).
   - Increased responsive card/caption heights on `basicProcess`, `vProcess`, `chevron2`, `stepUp`, `stepDown`, `orgNameTitle`, `picCaption`, `picCaptionCircle`, and widened `pyramid1`/`pyramidInv` narrow-slice text box width to slice mid-height.
   - Tightened operator gap ratio in `equation1`/`equationV` from `0.6` to `0.34`.
   - Removed unused `linearRow` helper.

## 23 Stale Baseline Entries Fixed & Removed
`chevron2:text-overflow`, `process1:small-text`, `process1:text-overflow`, `process2:text-overflow`, `chevron1:shape-overlap`, `chevron1:text-overflow`, `closedChevron:shape-overlap`, `closedChevron:text-overflow`, `incArrows:shape-overlap`, `procArrows:shape-overlap`, `procArrows:small-text`, `procArrows:text-overflow`, `stepUp:text-overflow`, `stepDown:text-overflow`, `orgNameTitle:text-overflow`, `orgHalf:shape-overlap`, `hierPic:shape-overlap`, `vennStacked:small-text`, `vennStacked:text-overlap`, `pyramid1:small-text`, `pyramidInv:small-text`, `picCaption:text-overflow`, `picCaptionCircle:text-overflow`.

## Remaining Honest Findings (29 Layouts)
- **AABB radial wedge overlap (2 layouts):** `cycleSeg`, `pie` — diagonal circular sector paths share axis-aligned bounding boxes; intentionally NOT hidden via regex/allowlist bypass.
- **`text-overflow` at extreme density (5 layouts):** `equation1`, `equationV`, `hierPic`, `pyramid1`, `pyramidInv` when tested with 67-character text at maximum node count on a 576×360 canvas.
- **`small-text` (< 9 px legibility floor at high density):** 24 layouts shrink short text below 9 px at max tested density (`min 5.0 px` – `8.8 px`).

## Verification
- `smartart-audit.ts --strict`: PASS (0 hard, 0 new, 0 stale)
- `smartart-test.ts`: 78 layouts, 12654 checks, 0 failures
- `smartart-compat-test.ts`: 708 checks, 0 failures
- `smartart-format-test.ts`: 419 checks, 0 failures
- `smartart-roundtrip-test.ts`: 78/78 layouts pass, 0 fail
