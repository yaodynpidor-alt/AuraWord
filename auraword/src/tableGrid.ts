/* Logical HTML table grid utilities honoring rowSpan and colSpan for Word-accurate row/column edits. */
import { getEffectiveScale } from "./pagination";

export interface CellPos {
  cell: HTMLTableCellElement;
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

export interface TableGrid {
  list: CellPos[];
  byCell: Map<HTMLTableCellElement, CellPos>;
  rows: HTMLTableRowElement[];
  maxR: number;
  maxC: number;
}

/** Map every cell of a table to its logical grid rectangle (respecting rowSpan/colSpan). */
export function buildCellGrid(table: HTMLTableElement): TableGrid {
  const occupied = new Set<string>();
  const list: CellPos[] = [];
  const byCell = new Map<HTMLTableCellElement, CellPos>();
  let maxC = 0;
  const rows = Array.from(table.rows);
  rows.forEach((tr, r) => {
    let c = 0;
    for (const cell of Array.from(tr.cells)) {
      while (occupied.has(`${r},${c}`)) c++;
      const rs = Math.max(1, Math.min(rows.length - r, cell.rowSpan || 1));
      const cs = Math.max(1, cell.colSpan || 1);
      for (let dr = 0; dr < rs; dr++) {
        for (let dc = 0; dc < cs; dc++) occupied.add(`${r + dr},${c + dc}`);
      }
      const pos: CellPos = { cell, r0: r, r1: r + rs - 1, c0: c, c1: c + cs - 1 };
      list.push(pos);
      byCell.set(cell, pos);
      maxC = Math.max(maxC, c + cs);
      c += cs;
    }
  });
  return { list, byCell, rows, maxR: rows.length, maxC };
}

/** Snapshot current logical column width weights (in px or equal fallback). */
function measureColWeights(_table: HTMLTableElement, grid: TableGrid): number[] {
  const cols = Math.max(1, grid.maxC);
  const widths = new Array<number>(cols).fill(0);
  // Prefer single-span cells for accurate width sampling.
  for (const p of grid.list) {
    if (p.c0 === p.c1 && widths[p.c0] === 0) {
      const pct = /^([\d.]+)%$/.exec(p.cell.style.width);
      if (pct) widths[p.c0] = parseFloat(pct[1]);
      else {
        const sx = getEffectiveScale(p.cell).sx;
        const px = p.cell.getBoundingClientRect().width / sx;
        if (px > 0) widths[p.c0] = px;
      }
    }
  }
  const hasExplicit = grid.list.some((p) => p.cell.style.width);
  if (!hasExplicit) return widths.map(() => 100 / cols);
  const avg = widths.filter((w) => w > 0).reduce((a, b) => a + b, 0) / Math.max(1, widths.filter((w) => w > 0).length) || 1;
  return widths.map((w) => (w > 0 ? w : avg));
}

function applyColWidths(table: HTMLTableElement, weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const pcts = weights.map((w) => (w / total) * 100);
  // Update <colgroup> if present
  const colgroup = table.querySelector(":scope > colgroup");
  if (colgroup) {
    colgroup.innerHTML = pcts.map((p) => `<col style="width:${p.toFixed(2)}%">`).join("");
  }
  const grid = buildCellGrid(table);
  // Apply widths to cells so tableLayout: fixed / browsers never collapse inserted columns.
  for (const p of grid.list) {
    const sumPct = pcts.slice(p.c0, p.c1 + 1).reduce((a, b) => a + b, 0);
    if (sumPct > 0 && p.r0 === 0) {
      p.cell.style.width = sumPct.toFixed(2) + "%";
    } else if (p.cell.style.width) {
      p.cell.style.width = sumPct.toFixed(2) + "%";
    }
  }
}

function cloneCellStyle(from: HTMLTableCellElement | null, to: HTMLTableCellElement) {
  if (!from) return;
  if (from.style.borderTop) to.style.borderTop = from.style.borderTop;
  if (from.style.borderBottom) to.style.borderBottom = from.style.borderBottom;
  if (from.style.borderLeft) to.style.borderLeft = from.style.borderLeft;
  if (from.style.borderRight) to.style.borderRight = from.style.borderRight;
  if (from.style.padding) to.style.padding = from.style.padding;
  if (from.style.verticalAlign) to.style.verticalAlign = from.style.verticalAlign;
  if (from.style.backgroundColor) to.style.backgroundColor = from.style.backgroundColor;
}

/** Insert a logical column to the left or right of `anchorCells` (respects colSpan & rowSpan & fixed widths). */
export function insertLogicalColumns(
  table: HTMLTableElement,
  anchorCells: HTMLTableCellElement[],
  side: "left" | "right",
): HTMLTableCellElement | null {
  const grid = buildCellGrid(table);
  if (!grid.maxR || !grid.maxC) return null;
  const positions = anchorCells.map((c) => grid.byCell.get(c)).filter((p): p is CellPos => !!p);
  if (!positions.length) return null;

  const minC = Math.min(...positions.map((p) => p.c0));
  const maxC = Math.max(...positions.map((p) => p.c1));
  const count = Math.max(1, maxC - minC + 1);
  const cut = side === "left" ? minC : maxC + 1;
  const hasExplicitWidths =
    table.style.tableLayout === "fixed" ||
    !!table.querySelector(":scope > colgroup") ||
    grid.list.some((p) => !!p.cell.style.width);
  const oldWeights = hasExplicitWidths ? measureColWeights(table, grid) : null;

  // Group cells by start row
  const byRow = new Map<number, CellPos[]>();
  for (const p of grid.list) {
    const arr = byRow.get(p.r0) ?? [];
    arr.push(p);
    byRow.set(p.r0, arr);
  }

  let focusCell: HTMLTableCellElement | null = null;
  const expanded = new Set<HTMLTableCellElement>();

  for (let r = 0; r < grid.maxR; r++) {
    const tr = grid.rows[r];
    if (!tr) continue;
    // Check if an existing cell spans strictly across `cut` (starts < cut and ends >= cut)
    const spanning = grid.list.filter((p) => p.r0 <= r && p.r1 >= r && p.c0 < cut && p.c1 >= cut);
    if (spanning.length) {
      for (const sp of spanning) {
        if (!expanded.has(sp.cell)) {
          sp.cell.colSpan = (sp.cell.colSpan || 1) + count;
          expanded.add(sp.cell);
        }
      }
      continue;
    }

    const rowPositions = (byRow.get(r) ?? []).sort((a, b) => a.c0 - b.c0);
    const refAfter = rowPositions.find((p) => p.c0 >= cut);
    const refBefore = [...rowPositions].reverse().find((p) => p.c1 < cut);
    const styleSrc = (side === "left" ? refAfter ?? refBefore : refBefore ?? refAfter)?.cell ?? null;
    const isHeaderRow = Array.from(tr.cells).length > 0 && Array.from(tr.cells).every((c) => c.tagName === "TH");

    for (let k = 0; k < count; k++) {
      const tag = isHeaderRow || styleSrc?.tagName === "TH" ? "th" : "td";
      const el = document.createElement(tag);
      el.innerHTML = "<br>";
      cloneCellStyle(styleSrc, el);
      if (refAfter) tr.insertBefore(el, refAfter.cell);
      else tr.appendChild(el);
      if (!focusCell && r === positions[0].r0 && k === 0) focusCell = el;
    }
  }

  if (oldWeights) {
    const refW = oldWeights[Math.min(oldWeights.length - 1, Math.max(0, side === "left" ? minC : maxC))] ?? 1;
    const inserted = new Array<number>(count).fill(refW);
    const nextWeights = [...oldWeights.slice(0, cut), ...inserted, ...oldWeights.slice(cut)];
    applyColWidths(table, nextWeights);
  }

  return focusCell;
}

/** Delete logical column(s) covered by `anchorCells` (respects colSpan & rowSpan). */
export function deleteLogicalColumns(table: HTMLTableElement, anchorCells: HTMLTableCellElement[]): boolean {
  const grid = buildCellGrid(table);
  if (!grid.maxR || !grid.maxC) return false;
  const positions = anchorCells.map((c) => grid.byCell.get(c)).filter((p): p is CellPos => !!p);
  if (!positions.length) return false;

  const delSet = new Set<number>();
  for (const p of positions) {
    for (let c = p.c0; c <= p.c1; c++) delSet.add(c);
  }
  if (delSet.size >= grid.maxC) {
    table.remove();
    return true;
  }

  const hasExplicitWidths =
    table.style.tableLayout === "fixed" ||
    !!table.querySelector(":scope > colgroup") ||
    grid.list.some((p) => !!p.cell.style.width);
  const oldWeights = hasExplicitWidths ? measureColWeights(table, grid) : null;

  for (const p of grid.list) {
    let hit = 0;
    for (let c = p.c0; c <= p.c1; c++) if (delSet.has(c)) hit++;
    if (hit === 0) continue;
    const cs = p.c1 - p.c0 + 1;
    if (hit >= cs) p.cell.remove();
    else p.cell.colSpan = Math.max(1, cs - hit);
  }
  // Clean empty rows if any
  Array.from(table.rows).forEach((tr) => {
    if (!tr.cells.length) tr.remove();
  });
  if (!table.rows.length) {
    table.remove();
    return true;
  }
  if (oldWeights) {
    const kept = oldWeights.filter((_, i) => !delSet.has(i));
    if (kept.length) applyColWidths(table, kept);
  }
  return true;
}

/** Insert a logical row above or below `anchorCells` (respects rowSpan & colSpan). */
export function insertLogicalRow(
  table: HTMLTableElement,
  anchorCells: HTMLTableCellElement[],
  side: "above" | "below",
): HTMLTableCellElement | null {
  const grid = buildCellGrid(table);
  if (!grid.maxR || !grid.maxC) return null;
  const positions = anchorCells.map((c) => grid.byCell.get(c)).filter((p): p is CellPos => !!p);
  if (!positions.length) return null;

  const targetR = side === "above" ? Math.min(...positions.map((p) => p.r0)) : Math.max(...positions.map((p) => p.r1));
  const cut = side === "above" ? targetR : targetR + 1;
  const refRow = grid.rows[targetR];
  if (!refRow) return null;

  const tr = document.createElement("tr");
  let colsCovered = 0;
  // Expand cells that strictly span across `cut`
  const spanning = grid.list.filter((p) => p.r0 < cut && p.r1 >= cut);
  for (const sp of spanning) {
    sp.cell.rowSpan = (sp.cell.rowSpan || 1) + 1;
    colsCovered += sp.c1 - sp.c0 + 1;
  }
  const needed = Math.max(1, grid.maxC - colsCovered);
  const srcRow = grid.rows[targetR];
  const isHeader = side === "above" && srcRow && Array.from(srcRow.cells).every((c) => c.tagName === "TH") && cut === 0;
  let first: HTMLTableCellElement | null = null;
  for (let i = 0; i < needed; i++) {
    const el = document.createElement(isHeader ? "th" : "td");
    el.innerHTML = "<br>";
    const src = srcRow?.cells[Math.min(i, (srcRow.cells.length || 1) - 1)] ?? null;
    if (src) cloneCellStyle(src, el);
    tr.appendChild(el);
    if (!first) first = el;
  }
  if (side === "above") refRow.before(tr);
  else refRow.after(tr);
  return first;
}

/** Delete logical row(s) covered by `anchorCells` (respects rowSpan). */
export function deleteLogicalRows(table: HTMLTableElement, anchorCells: HTMLTableCellElement[]): boolean {
  const grid = buildCellGrid(table);
  if (!grid.maxR) return false;
  const positions = anchorCells.map((c) => grid.byCell.get(c)).filter((p): p is CellPos => !!p);
  if (!positions.length) return false;

  const delRows = new Set<number>();
  for (const p of positions) for (let r = p.r0; r <= p.r1; r++) delRows.add(r);
  if (delRows.size >= grid.maxR) {
    table.remove();
    return true;
  }

  for (const p of grid.list) {
    let hit = 0;
    for (let r = p.r0; r <= p.r1; r++) if (delRows.has(r)) hit++;
    if (hit === 0) continue;
    const rs = p.r1 - p.r0 + 1;
    if (hit >= rs) continue; // removed with its row
    if (delRows.has(p.r0)) {
      // Anchor row deleted: move cell down to first surviving row inside its span
      const nextR = [...Array(rs).keys()].map((d) => p.r0 + d).find((r) => !delRows.has(r));
      if (nextR !== undefined) {
        const destTr = grid.rows[nextR];
        const before = grid.list.find((q) => q.r0 === nextR && q.c0 > p.c0);
        p.cell.rowSpan = Math.max(1, rs - hit);
        if (before) destTr.insertBefore(p.cell, before.cell);
        else destTr.appendChild(p.cell);
      }
    } else {
      p.cell.rowSpan = Math.max(1, rs - hit);
    }
  }
  const sorted = [...delRows].sort((a, b) => b - a);
  for (const r of sorted) grid.rows[r]?.remove();
  if (!table.rows.length) table.remove();
  return true;
}

/** Get the logical column index (0-based) of `cell`, or its DOM fallback. */
export function logicalColIndex(table: HTMLTableElement, cell: HTMLTableCellElement): number {
  const g = buildCellGrid(table);
  return g.byCell.get(cell)?.c0 ?? cell.cellIndex;
}
