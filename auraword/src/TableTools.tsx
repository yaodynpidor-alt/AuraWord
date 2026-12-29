import { useEffect, useRef, useState } from "react";
import type { Ed } from "./useEditor";

interface Props {
  editorRef: React.RefObject<HTMLDivElement | null>;
  ed: Ed;
  zoom: number;
  disabled?: boolean;
  onSelectTable: (table: HTMLTableElement | null) => void;
  selectedTable: HTMLTableElement | null;
}

type CellPos = { cell: HTMLTableCellElement; r0: number; r1: number; c0: number; c1: number };

type DragState =
  | { kind: "col"; table: HTMLTableElement; colIdx: number; startX: number; guidePos: number; colEl: HTMLTableCellElement; nextEl: HTMLTableCellElement | null; startW: number; nextW: number; totalW: number }
  | { kind: "row"; table: HTMLTableElement; row: HTMLTableRowElement; startY: number; guidePos: number; startH: number }
  | { kind: "cells"; table: HTMLTableElement; anchor: CellPos; current: CellPos; active: boolean };

const HIT = 5;
const EDGE_SEL = 8;

function colCellsAt(table: HTMLTableElement, idx: number): HTMLTableCellElement[] {
  const out: HTMLTableCellElement[] = [];
  for (const r of Array.from(table.rows)) {
    const c = r.cells[idx];
    if (c) out.push(c);
  }
  return out;
}

/** Map every cell of a table to its logical grid rectangle (respecting rowSpan/colSpan). */
function buildCellGrid(table: HTMLTableElement): { list: CellPos[]; byCell: Map<HTMLTableCellElement, CellPos>; maxR: number; maxC: number } {
  const occupied = new Set<string>();
  const list: CellPos[] = [];
  const byCell = new Map<HTMLTableCellElement, CellPos>();
  let maxC = 0;
  const rows = Array.from(table.rows);
  rows.forEach((tr, r) => {
    let c = 0;
    for (const cell of Array.from(tr.cells)) {
      while (occupied.has(`${r},${c}`)) c++;
      const rs = Math.max(1, cell.rowSpan || 1);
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
  return { list, byCell, maxR: rows.length, maxC };
}

export function clearCellSel(root?: HTMLElement | null) {
  (root ?? document).querySelectorAll("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel").forEach((c) => c.classList.remove("aw-cell-sel"));
  (root ?? document).querySelectorAll("table.wt.aw-tbl-selecting").forEach((t) => t.classList.remove("aw-tbl-selecting"));
}

function applyRectSel(table: HTMLTableElement, rMin: number, rMax: number, cMin: number, cMax: number) {
  clearCellSel();
  const grid = buildCellGrid(table);
  for (const p of grid.list) {
    if (p.r1 >= rMin && p.r0 <= rMax && p.c1 >= cMin && p.c0 <= cMax) {
      p.cell.classList.add("aw-cell-sel");
    }
  }
}

function applyAllTableSel(table: HTMLTableElement) {
  clearCellSel();
  table.querySelectorAll<HTMLTableCellElement>("td,th").forEach((c) => c.classList.add("aw-cell-sel"));
}

function normalizeColWidths(table: HTMLTableElement) {
  const first = table.rows[0];
  if (!first) return;
  const total = table.getBoundingClientRect().width || 1;
  const hasAll = Array.from(first.cells).every((c) => c.style.width);
  if (!hasAll) {
    Array.from(first.cells).forEach((c) => {
      c.style.width = ((c.getBoundingClientRect().width / total) * 100).toFixed(2) + "%";
    });
  }
  table.style.tableLayout = "fixed";
}

export function TableTools({ editorRef, ed, zoom, disabled, onSelectTable, selectedTable }: Props) {
  const [hoverTable, setHoverTable] = useState<HTMLTableElement | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [guide, setGuide] = useState<{ kind: "col" | "row"; pos: number; a: number; len: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const activeTable = selectedTable && selectedTable.isConnected ? selectedTable : hoverTable && hoverTable.isConnected ? hoverTable : null;

  useEffect(() => {
    const updateRect = () => {
      if (activeTable && activeTable.isConnected) setRect(activeTable.getBoundingClientRect());
      else setRect(null);
    };
    updateRect();
    window.addEventListener("scroll", updateRect, true);
    window.addEventListener("resize", updateRect);
    return () => {
      window.removeEventListener("scroll", updateRect, true);
      window.removeEventListener("resize", updateRect);
    };
  }, [activeTable, zoom, ed.version]);

  useEffect(() => {
    const root = editorRef.current;
    if (!root || disabled) return;

    const findBorderHit = (e: MouseEvent): Exclude<DragState, { kind: "cells" }> | null => {
      const el = (e.target as HTMLElement | null)?.closest?.("td,th") as HTMLTableCellElement | null;
      if (!el || !root.contains(el)) return null;
      const table = el.closest("table.wt") as HTMLTableElement | null;
      if (!table) return null;
      const r = el.getBoundingClientRect();
      const row = el.parentElement as HTMLTableRowElement;
      if (Math.abs(e.clientX - r.right) <= HIT && el.cellIndex < row.cells.length - 1) {
        const next = row.cells[el.cellIndex + 1] ?? null;
        return {
          kind: "col",
          table,
          colIdx: el.cellIndex,
          startX: e.clientX,
          guidePos: r.right,
          colEl: el,
          nextEl: next,
          startW: r.width,
          nextW: next ? next.getBoundingClientRect().width : 0,
          totalW: table.getBoundingClientRect().width || 1,
        };
      }
      if (Math.abs(e.clientX - r.left) <= HIT && el.cellIndex > 0) {
        const prev = row.cells[el.cellIndex - 1];
        const pr = prev.getBoundingClientRect();
        return {
          kind: "col",
          table,
          colIdx: prev.cellIndex,
          startX: e.clientX,
          guidePos: r.left,
          colEl: prev,
          nextEl: el,
          startW: pr.width,
          nextW: r.width,
          totalW: table.getBoundingClientRect().width || 1,
        };
      }
      if (Math.abs(e.clientY - r.bottom) <= HIT) {
        return {
          kind: "row",
          table,
          row,
          startY: e.clientY,
          guidePos: r.bottom,
          startH: row.getBoundingClientRect().height,
        };
      }
      return null;
    };

    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (drag) {
        if (drag.kind === "cells") {
          const td = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest?.("td,th") as HTMLTableCellElement | null;
          if (td && drag.table.contains(td)) {
            if (td !== drag.anchor.cell || drag.active) {
              if (!drag.active) {
                drag.active = true;
                drag.table.classList.add("aw-tbl-selecting");
                document.getSelection()?.removeAllRanges();
                onSelectTable(null);
              }
              e.preventDefault();
              const grid = buildCellGrid(drag.table);
              const cur = grid.byCell.get(td);
              if (cur) {
                drag.current = cur;
                applyRectSel(
                  drag.table,
                  Math.min(drag.anchor.r0, cur.r0),
                  Math.max(drag.anchor.r1, cur.r1),
                  Math.min(drag.anchor.c0, cur.c0),
                  Math.max(drag.anchor.c1, cur.c1),
                );
              }
            }
          }
          return;
        }
        e.preventDefault();
        const tr = drag.table.getBoundingClientRect();
        if (drag.kind === "col") {
          const minW = 28;
          const maxDx = drag.nextEl ? drag.nextW - minW : 240;
          const dx = Math.max(minW - drag.startW, Math.min(maxDx, e.clientX - drag.startX));
          drag.guidePos = drag.startX + dx;
          setGuide({ kind: "col", pos: drag.guidePos, a: tr.top, len: tr.height });
        } else {
          const dy = Math.max(20 - drag.startH, e.clientY - drag.startY);
          drag.guidePos = drag.startY + dy;
          setGuide({ kind: "row", pos: drag.guidePos, a: tr.left, len: tr.width });
        }
        return;
      }
      const target = e.target as HTMLElement | null;
      const tbl = target?.closest?.("table.wt") as HTMLTableElement | null;
      if (tbl && root.contains(tbl)) {
        setHoverTable(tbl);
        setRect(tbl.getBoundingClientRect());
      } else if (!target?.closest?.(".tbl-handle,.tbl-add-row")) {
        setHoverTable(null);
      }
      const hit = findBorderHit(e);
      if (hit) {
        root.style.cursor = hit.kind === "col" ? "col-resize" : "row-resize";
        return;
      }
      // Show subtle column-select / row-select cursor at top/left table edges (MS Word behavior)
      const cell = target?.closest?.("td,th") as HTMLTableCellElement | null;
      if (cell && tbl && root.contains(tbl)) {
        const tr = tbl.getBoundingClientRect();
        const cr = cell.getBoundingClientRect();
        if (e.clientY - tr.top <= EDGE_SEL && e.clientY >= tr.top && cr.top - tr.top < 2) {
          root.style.cursor = "s-resize";
          return;
        }
        if (e.clientX - tr.left <= EDGE_SEL && e.clientX >= tr.left && cr.left - tr.left < 2) {
          root.style.cursor = "e-resize";
          return;
        }
      }
      if (["col-resize", "row-resize", "s-resize", "e-resize"].includes(root.style.cursor)) root.style.cursor = "";
    };

    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target || !root.contains(target)) {
        if (!target?.closest?.(".ribbon,.pop,.ctx-menu,.tbl-handle,.tbl-add-row")) clearCellSel(root);
        return;
      }
      const hit = findBorderHit(e);
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        clearCellSel(root);
        dragRef.current = hit;
        const tr = hit.table.getBoundingClientRect();
        setGuide(hit.kind === "col" ? { kind: "col", pos: hit.guidePos, a: tr.top, len: tr.height } : { kind: "row", pos: hit.guidePos, a: tr.left, len: tr.width });
        return;
      }
      const cell = target.closest?.("td,th") as HTMLTableCellElement | null;
      const table = cell?.closest?.("table.wt") as HTMLTableElement | null;
      if (!cell || !table) {
        clearCellSel(root);
        return;
      }
      const tr = table.getBoundingClientRect();
      const cr = cell.getBoundingClientRect();
      const grid = buildCellGrid(table);
      const pos = grid.byCell.get(cell);
      if (!pos) return;
      // Top outer edge click selects full column
      if (e.clientY - tr.top <= EDGE_SEL && e.clientY >= tr.top && cr.top - tr.top < 2) {
        e.preventDefault();
        e.stopPropagation();
        document.getSelection()?.removeAllRanges();
        onSelectTable(null);
        applyRectSel(table, 0, grid.maxR - 1, pos.c0, pos.c1);
        return;
      }
      // Left outer edge click selects full row
      if (e.clientX - tr.left <= EDGE_SEL && e.clientX >= tr.left && cr.left - tr.left < 2) {
        e.preventDefault();
        e.stopPropagation();
        document.getSelection()?.removeAllRanges();
        onSelectTable(null);
        applyRectSel(table, pos.r0, pos.r1, 0, grid.maxC - 1);
        return;
      }
      // Regular click/drag inside table cells -> Word rectangular cell selection if dragged across cells
      if (!e.shiftKey) clearCellSel(root);
      dragRef.current = { kind: "cells", table, anchor: pos, current: pos, active: false };
    };

    const onUp = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      if (drag.kind === "cells") {
        drag.table.classList.remove("aw-tbl-selecting");
        if (drag.active) {
          document.getSelection()?.removeAllRanges();
        }
        return;
      }
      setGuide(null);
      root.style.cursor = "";
      if (drag.kind === "col") {
        const minW = 28;
        const maxDx = drag.nextEl ? drag.nextW - minW : 240;
        const dx = Math.max(minW - drag.startW, Math.min(maxDx, e.clientX - drag.startX));
        if (Math.abs(dx) > 1) {
          normalizeColWidths(drag.table);
          const w1 = ((drag.startW + dx) / drag.totalW) * 100;
          const row0 = drag.table.rows[0];
          if (row0?.cells[drag.colIdx]) row0.cells[drag.colIdx].style.width = w1.toFixed(2) + "%";
          else colCellsAt(drag.table, drag.colIdx).forEach((c) => (c.style.width = w1.toFixed(2) + "%"));
          if (drag.nextEl) {
            const w2 = ((drag.nextW - dx) / drag.totalW) * 100;
            if (row0?.cells[drag.colIdx + 1]) row0.cells[drag.colIdx + 1].style.width = w2.toFixed(2) + "%";
            else colCellsAt(drag.table, drag.colIdx + 1).forEach((c) => (c.style.width = w2.toFixed(2) + "%"));
          }
          ed.bump();
          setRect(drag.table.getBoundingClientRect());
        }
      } else {
        const dy = Math.max(20 - drag.startH, e.clientY - drag.startY);
        if (Math.abs(dy) > 1) {
          const z = Math.max(0.1, zoom / 100);
          const h = Math.round((drag.startH + dy) / z);
          drag.row.style.height = h + "px";
          Array.from(drag.row.cells).forEach((c) => (c.style.height = h + "px"));
          ed.bump();
          setRect(drag.table.getBoundingClientRect());
        }
      }
    };

    const onLeave = (e: MouseEvent) => {
      const to = e.relatedTarget as HTMLElement | null;
      if (!dragRef.current && !to?.closest?.(".tbl-handle,.tbl-add-row")) {
        if (["col-resize", "row-resize", "s-resize", "e-resize"].includes(root.style.cursor)) root.style.cursor = "";
      }
    };

    document.addEventListener("mousemove", onMove);
    root.addEventListener("mousedown", onDown, true);
    document.addEventListener("mouseup", onUp);
    root.addEventListener("mouseleave", onLeave);
    return () => {
      document.removeEventListener("mousemove", onMove);
      root.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("mouseup", onUp);
      root.removeEventListener("mouseleave", onLeave);
      if (["col-resize", "row-resize", "s-resize", "e-resize"].includes(root.style.cursor)) root.style.cursor = "";
    };
  }, [editorRef, ed, zoom, disabled, onSelectTable]);

  if (disabled || !activeTable || !rect) return null;

  const isSel = selectedTable === activeTable;
  const selectEntireTable = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    document.getSelection()?.removeAllRanges();
    if (isSel) {
      clearCellSel(editorRef.current);
      onSelectTable(null);
    } else {
      applyAllTableSel(activeTable);
      onSelectTable(activeTable);
    }
  };

  const addRowAtEnd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const last = activeTable.rows[activeTable.rows.length - 1];
    if (!last) return;
    const cols = Array.from(last.cells).reduce((s, c) => s + (c.colSpan || 1), 0);
    const tr = document.createElement("tr");
    for (let i = 0; i < cols; i++) {
      const td = document.createElement("td");
      td.innerHTML = "<br>";
      tr.appendChild(td);
    }
    (activeTable.tBodies[0] ?? activeTable).appendChild(tr);
    const sel = window.getSelection();
    if (sel && tr.cells[0]) {
      const r = document.createRange();
      r.selectNodeContents(tr.cells[0]);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    ed.computeStats();
    ed.bump();
    setRect(activeTable.getBoundingClientRect());
  };

  return (
    <div className="no-print">
      <button
        type="button"
        className={"tbl-handle" + (isSel ? " is-sel" : "")}
        style={{ left: Math.max(4, rect.left - 22), top: Math.max(4, rect.top - 22) }}
        title="Выделить таблицу (Delete / Backspace — удалить)"
        aria-label="Выделить таблицу"
        onMouseDown={selectEntireTable}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M6 1v10M1 6h10M4.3 2.7L6 1l1.7 1.7M4.3 9.3L6 11l1.7-1.7M2.7 4.3L1 6l1.7 1.7M9.3 4.3L11 6l-1.7 1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className="tbl-add-row"
        style={{ left: Math.max(4, rect.left + rect.width / 2 - 48), top: rect.bottom + 4 }}
        title="Добавить строку в конец таблицы"
        onMouseDown={addRowAtEnd}
      >
        + Строка
      </button>
      {guide && (
        <div
          className="tbl-resize-guide"
          style={
            guide.kind === "col"
              ? { left: guide.pos - 1, top: guide.a, width: 2, height: guide.len }
              : { left: guide.a, top: guide.pos - 1, width: guide.len, height: 2 }
          }
        />
      )}
    </div>
  );
}
