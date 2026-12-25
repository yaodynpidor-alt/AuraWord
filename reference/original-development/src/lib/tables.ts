export type Cell = HTMLTableCellElement;

export function buildTableHtml(rows: number, cols: number) {
  const w = Math.floor(100 / cols);
  let h = `<table data-ts="grid" data-bw="1" data-bc="#000000" style="border-collapse:collapse;width:100%"><tbody>`;
  for (let r = 0; r < rows; r++) {
    h += "<tr>";
    for (let c = 0; c < cols; c++)
      h += `<td style="border:1px solid #000000;padding:4px 7px;width:${w}%;vertical-align:top"><br></td>`;
    h += "</tr>";
  }
  return h + "</tbody></table><p><br></p>";
}

export function gridMap(table: HTMLTableElement): (Cell | null)[][] {
  const map: (Cell | null)[][] = [];
  const rows = Array.from(table.rows);
  rows.forEach((row, r) => {
    map[r] = map[r] ?? [];
    let c = 0;
    for (const cell of Array.from(row.cells)) {
      while (map[r][c]) c++;
      for (let i = 0; i < cell.rowSpan; i++) {
        map[r + i] = map[r + i] ?? [];
        for (let j = 0; j < cell.colSpan; j++) map[r + i][c + j] = cell;
      }
      c += cell.colSpan;
    }
  });
  return map;
}

export function posOf(map: (Cell | null)[][], cell: Cell) {
  for (let r = 0; r < map.length; r++) {
    const c = map[r].indexOf(cell);
    if (c !== -1) return { r, c };
  }
  return { r: 0, c: 0 };
}

function newCell(like?: Cell | null): Cell {
  const td = document.createElement("td");
  if (like) {
    td.style.cssText = like.style.cssText;
    td.style.width = "";
    td.removeAttribute("colspan");
    for (const a of ["data-shade"]) like.hasAttribute(a) && td.setAttribute(a, like.getAttribute(a) ?? "");
  }
  td.innerHTML = "<br>";
  return td;
}

export function insertRow(table: HTMLTableElement, cell: Cell, above: boolean) {
  const row = cell.parentElement as HTMLTableRowElement;
  const map = gridMap(table);
  const { r } = posOf(map, cell);
  const nr = document.createElement("tr");
  const seen = new Set<Cell>();
  for (const c of map[r]) {
    if (!c || seen.has(c)) continue;
    seen.add(c);
    const n = newCell(c);
    n.colSpan = c.colSpan;
    nr.appendChild(n);
  }
  row.parentElement?.insertBefore(nr, above ? row : row.nextSibling);
}

export function insertCol(table: HTMLTableElement, cell: Cell, left: boolean) {
  const map = gridMap(table);
  const { c } = posOf(map, cell);
  const done = new Set<Cell>();
  map.forEach((cells, r) => {
    const cur = cells[c];
    if (!cur || done.has(cur)) return;
    done.add(cur);
    if (cur.colSpan > 1) {
      cur.colSpan++;
      return;
    }
    const n = newCell(cur);
    cur.parentElement?.insertBefore(n, left ? cur : cur.nextSibling);
    void r;
  });
}

export function deleteRow(table: HTMLTableElement, cell: Cell) {
  const row = cell.parentElement as HTMLTableRowElement;
  if (table.rows.length <= 1) return table.remove();
  row.remove();
}

export function deleteCol(table: HTMLTableElement, cell: Cell) {
  const map = gridMap(table);
  const { c } = posOf(map, cell);
  if ((map[0]?.length ?? 0) <= 1) return table.remove();
  const done = new Set<Cell>();
  for (const cells of map) {
    const cur = cells[c];
    if (!cur || done.has(cur)) continue;
    done.add(cur);
    if (cur.colSpan > 1) cur.colSpan--;
    else cur.remove();
  }
}

export function mergeCells(table: HTMLTableElement, cells: Cell[]): string | null {
  const map = gridMap(table);
  let sel = cells;
  if (sel.length === 1) {
    const { r, c } = posOf(map, sel[0]);
    const next = map[r][c + sel[0].colSpan];
    if (!next) return "Нет соседней ячейки справа для объединения";
    sel = [sel[0], next];
  }
  let r0 = 1e9, c0 = 1e9, r1 = -1, c1 = -1;
  for (const cell of sel) {
    const { r, c } = posOf(map, cell);
    r0 = Math.min(r0, r);
    c0 = Math.min(c0, c);
    r1 = Math.max(r1, r + cell.rowSpan - 1);
    c1 = Math.max(c1, c + cell.colSpan - 1);
  }
  const inRect = new Set<Cell>();
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const x = map[r][c];
      if (x) inRect.add(x);
    }
  for (const x of inRect) {
    const { r, c } = posOf(map, x);
    if (r < r0 || c < c0 || r + x.rowSpan - 1 > r1 || c + x.colSpan - 1 > c1)
      return "Выделенная область пересекает объединённые ячейки — расширьте выделение до прямоугольника";
  }
  const first = map[r0][c0]!;
  for (const x of inRect) {
    if (x === first) continue;
    const txt = x.innerHTML.replace(/^(<br>)+$/, "");
    if (txt) first.innerHTML = (first.innerHTML === "<br>" ? "" : first.innerHTML + "<br>") + txt;
    x.remove();
  }
  first.colSpan = c1 - c0 + 1;
  first.rowSpan = r1 - r0 + 1;
  if (first.colSpan === 1) first.removeAttribute("colspan");
  if (first.rowSpan === 1) first.removeAttribute("rowspan");
  return null;
}

export function splitCell(table: HTMLTableElement, cell: Cell): string | null {
  if (cell.rowSpan > 1) {
    const map = gridMap(table);
    const { r, c } = posOf(map, cell);
    const span = cell.colSpan;
    const rs = cell.rowSpan;
    cell.rowSpan = 1;
    cell.removeAttribute("rowspan");
    for (let i = 1; i < rs; i++) {
      const row = table.rows[r + i];
      if (!row) break;
      let ref: Cell | null = null;
      for (let cc = c + span; cc < (map[r + i]?.length ?? 0); cc++) {
        const x = map[r + i][cc];
        if (x && x.parentElement === row) {
          ref = x;
          break;
        }
      }
      for (let j = 0; j < span; j++) row.insertBefore(newCell(cell), ref);
    }
    return null;
  }
  if (cell.colSpan > 1) {
    const n = cell.colSpan;
    cell.colSpan = 1;
    cell.removeAttribute("colspan");
    let ref: Node | null = cell.nextSibling;
    for (let i = 1; i < n; i++) cell.parentElement?.insertBefore(newCell(cell), ref);
    return null;
  }
  return "Эта ячейка не объединена. Разделение возможно только для объединённых ячеек.";
}

export function sortTable(table: HTMLTableElement, col: number, asc: boolean) {
  const hdr = table.dataset.hdr === "1" ? 1 : 0;
  const rows = Array.from(table.rows).slice(hdr);
  const key = (r: HTMLTableRowElement) => (r.cells[col]?.textContent ?? "").trim();
  rows.sort((a, b) => {
    const ka = key(a), kb = key(b);
    const na = parseFloat(ka.replace(",", ".")), nb = parseFloat(kb.replace(",", "."));
    const cmp = !isNaN(na) && !isNaN(nb) ? na - nb : ka.localeCompare(kb, undefined, { numeric: true, sensitivity: "base" });
    return asc ? cmp : -cmp;
  });
  const body = rows[0]?.parentElement;
  rows.forEach((r) => body?.appendChild(r));
}

export function equalizeCols(table: HTMLTableElement) {
  const map = gridMap(table);
  const n = map[0]?.length ?? 1;
  const w = Math.floor(100 / n);
  table.querySelectorAll<Cell>("td,th").forEach((c) => (c.style.width = w * c.colSpan + "%"));
}

export function equalizeRows(table: HTMLTableElement) {
  const max = Math.max(...Array.from(table.rows).map((r) => r.offsetHeight));
  Array.from(table.rows).forEach((r) => Array.from(r.cells).forEach((c) => (c.style.height = max + "px")));
}

export const TABLE_STYLES: Record<string, string> = {
  grid: "Сетка таблицы",
  plain: "Обычная таблица",
  lines: "Светлые линии",
  blue: "Синяя сетка",
};

export function restyleTable(table: HTMLTableElement) {
  const ts = table.dataset.ts || "grid";
  const bw = table.dataset.bw || "1";
  const bc = table.dataset.bc || "#000000";
  const hdr = table.dataset.hdr === "1";
  const band = table.dataset.band === "1";
  const fcol = table.dataset.fcol === "1";
  const rows = Array.from(table.rows);
  rows.forEach((row, ri) => {
    const isH = hdr && ri === 0;
    Array.from(row.cells).forEach((cell, ci) => {
      const st = cell.style;
      const color = ts === "blue" ? "#4472c4" : bc;
      if (ts === "custom") { /* explicit borders are preserved */ }
      else if (ts === "plain") st.border = "none";
      else if (ts === "lines") {
        st.border = "none";
        st.borderBottom = `${bw}px solid ${color}`;
      } else st.border = `${bw}px solid ${color}`;
      st.fontWeight = isH || (fcol && ci === 0) ? "bold" : "";
      st.color = isH && ts === "blue" ? "#ffffff" : "";
      if (!cell.hasAttribute("data-shade")) {
        let bg = "";
        if (isH) bg = ts === "blue" ? "#4472c4" : ts === "plain" ? "" : "#d9e2f3";
        else if (band && (ri - (hdr ? 1 : 0)) % 2 === 0) bg = ts === "blue" ? "#e9edf7" : "#f2f2f2";
        st.backgroundColor = bg;
      }
    });
  });
}

export function setBorders(table: HTMLTableElement, cells: Cell[], mode: string, color: string, width: string) {
  const all = Array.from(table.querySelectorAll<Cell>("td,th"));
  const line = `${width}px solid ${color}`;
  const map = gridMap(table);
  const R = map.length;
  const C = map[0]?.length ?? 0;
  table.dataset.bw = width;
  table.dataset.bc = color;
  const targets = cells.length ? cells : all;
  for (const cell of all) {
    const { r, c } = posOf(map, cell);
    const edgeT = r === 0, edgeB = r + cell.rowSpan >= R, edgeL = c === 0, edgeR = c + cell.colSpan >= C;
    const inT = targets.includes(cell);
    const st = cell.style;
    if (mode === "none") {
      if (inT) st.border = "none";
    } else if (mode === "all") {
      if (inT) st.border = line;
    } else if (mode === "outside") {
      if (edgeT) st.borderTop = line;
      if (edgeB) st.borderBottom = line;
      if (edgeL) st.borderLeft = line;
      if (edgeR) st.borderRight = line;
    } else if (mode === "inside") {
      if (!edgeT && inT) st.borderTop = line;
      if (!edgeL && inT) st.borderLeft = line;
      if (!edgeB && inT) st.borderBottom = line;
      if (!edgeR && inT) st.borderRight = line;
    } else if (inT) {
      if (mode === "top") st.borderTop = line;
      if (mode === "bottom") st.borderBottom = line;
      if (mode === "left") st.borderLeft = line;
      if (mode === "right") st.borderRight = line;
    }
  }
  table.dataset.ts = "custom";
}
