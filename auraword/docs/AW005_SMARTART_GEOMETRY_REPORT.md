# AW-005 HALO — SmartArt Geometry & Legibility Report

Source data: [`docs/smartart/audit.json`](./smartart/audit.json)  
Baseline defect file: [`scripts/audit-data/smartart-known-defects.json`](../scripts/audit-data/smartart-known-defects.json) (now `{}` after fixing all 32 entries).

## 1. Before / After Metrics (`npx tsx scripts/smartart-audit.ts --strict-all`)

| Metric | AW-004 Baseline | AW-005 HALO |
|--------|----------------:|------------:|
| Total layouts audited | 78 | 78 |
| Defective layouts | 29 | **0** |
| Soft findings | 38 | **0** |
| `small-text` (< 9px) findings | 24 | **0** |
| `text-overflow` findings | 5 | **0** |
| `shape-overlap` findings | 2 | **0** |
| Duplicate-geometry groups | 0 | **0** |
| Baseline entries (`smartart-known-defects.json`) | 32 | **0** |
| New regressions vs baseline | — | **0** |
| Stale baseline entries | — | **0** |

## 2. Key Geometry Fixes Applied (`src/smartart/layouts.ts`)

- **Multi-column wrapping for dense vertical lists & processes:** `vBulletList`, `vBlockList`, `vBoxList`, `groupedList`, `linedList`, `vChevronList`, `vCurved`, and `vProcess` (wrap threshold lowered from `n > 6` to `n > 4`, max node height raised to `82px` to fix `process2:small-text`).
- **Two-row & serpentine wrapping:** `chevronProc`, `blockProcess` (2-row wrap), `equation` (serpentine wrap), `arrowsRel` (2-column grid).
- **Dense hierarchy / org-chart protection (`treeBuild`):**
  - 4-column grid wrap when `dense && !horizontal && maxKids === 0 && rootCount > 4` (fixes `orgChart1`, `hierarchy1`, `orgNameTitle`, `orgHalf`, `hierLabeled`, and `hierPic` overflow).
  - Enforced minimum shape dimensions: `orgHalf` cap height `>= 10px`, `hierPic` avatar diameter `>= 10px`.
  - Removed unused `cg` variable (`TS6133`).
- **Pyramid apex:** Added truncated apex plateau on `pyramid` to prevent `pyramid1` / `pyramidInv` text clipping at the tip.
- **Narrow-phase overlap detection (`scripts/smartart-audit.ts`):** Added polygon/arc contour overlap checking (`pip` + `narrowContourOverlap` via `flatten()`), confirming `cycleSeg` and `pie` segments do not overlap.

## 3. Two-Pass Font Fitting (`src/smartart/render.ts`)

To avoid silent tiny text while preventing hard clipping on extreme stress inputs (e.g., 12 nodes × 65 characters):
1. **Pass 1:** Attempts to fit text at `>= 9px` legibility floor.
2. **Pass 2:** Falls back to `5px` only when text would otherwise clip/overflow the shape.
3. **Observability:** Whenever final fitted size drops below `9px`, `render.ts` populates `legibilityWarnings` and `lowTextCount` on `Resolved`, and `TextPane` displays a cramped-text warning banner to the user.

## 4. Browser Visual Check Notes

Verified interactively in headless Chromium (`1440×900`):
- SmartArt insertion dialog renders all 78 thumbnails cleanly with honest origin tags and preview.
- Organization Chart renders parent (`Директор`), dashed assistant branch (`Ассистент`) between parent and children, and bottom child row (`Отдел А`, `Отдел Б`), while Text Pane maintains Word order (`↳` assistant listed after regular siblings).
- Switching the 1-root/4-descendant org chart to `Простая матрица` preserves all 5 nodes as bullets inside the single root quadrant and warns the user via dialog alert and toast.
