/* Advanced Table Modals:
 * - InsertTableModal: arbitrary NxM, autofit (fixed/content/window), header row option, quick table presets
 * - ConvertTextTableModal: Text → Table and Table → Text with delimiter selector
 * - TablePropsModal: 4 tabs (Таблица, Строка, Столбец, Ячейка) incl. tblHeader, cantSplit, padding, align, borders, shading
 * - TableSortModal: multi-key sort (up to 3 columns), text/number/date, asc/desc, header row, case-sensitive
 * - TableFormulaModal: =SUM/AVERAGE/COUNT/MIN/MAX/PRODUCT(ABOVE|BELOW|LEFT|RIGHT) + number format + data-tbl-formula
 */
import { useEffect, useState, type ReactNode } from "react";
import type { AppCtx } from "../types";
import { Icon } from "../icons";
import { buildCellGrid } from "../tableGrid";

function ModalFrame({ title, onClose, width = 500, footer, children }: { title: string; onClose: () => void; width?: number; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" style={{ width, maxWidth: "95vw" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-h">
          <span>{title}</span>
          <button className="ib" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button>
        </div>
        <div className="modal-b" style={{ maxHeight: "72vh", overflowY: "auto" }}>{children}</div>
        <div className="modal-f">{footer}</div>
      </div>
    </div>
  );
}

function activeTableAndCell(): { table: HTMLTableElement | null; cell: HTMLTableCellElement | null; row: HTMLTableRowElement | null } {
  const s = window.getSelection();
  const n = s?.anchorNode;
  const el = n ? (n.nodeType === 3 ? n.parentElement : (n as HTMLElement)) : null;
  const cell = el?.closest?.("td,th") as HTMLTableCellElement | null;
  const row = cell?.parentElement as HTMLTableRowElement | null;
  const table = cell?.closest?.("table.wt, table") as HTMLTableElement | null;
  return { table: table ?? null, cell: cell ?? null, row: row ?? null };
}

/* ==================== 1. InsertTableModal ==================== */
export function InsertTableModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [cols, setCols] = useState(4);
  const [rows, setRows] = useState(3);
  const [fit, setFit] = useState<"window" | "fixed" | "content">("window");
  const [headerRow, setHeaderRow] = useState(true);

  const insert = (rCount = rows, cCount = cols, hdr = headerRow, preset = "") => {
    const rN = Math.max(1, Math.min(100, rCount));
    const cN = Math.max(1, Math.min(30, cCount));
    const wPct = (100 / cN).toFixed(2);
    const cg = `<colgroup>${Array.from({ length: cN }, () => `<col style="width:${wPct}%">`).join("")}</colgroup>`;
    const tblStyle = fit === "content" ? "width:auto;table-layout:auto" : fit === "fixed" ? "width:100%;table-layout:fixed" : "width:100%";
    const thead = hdr ? `<thead><tr>${Array.from({ length: cN }, (_, i) => `<th>Заголовок ${i + 1}</th>`).join("")}</tr></thead>` : "";
    const bodyRows = hdr ? Math.max(0, rN - 1) : rN;
    const tbody = bodyRows > 0 ? `<tbody>${Array.from({ length: bodyRows }, () => `<tr>${Array.from({ length: cN }, () => `<td><br></td>`).join("")}</tr>`).join("")}</tbody>` : "";
    const cls = ["wt", preset, hdr ? "opt-hdr" : ""].filter(Boolean).join(" ");
    c.ed.insertHTML(`<table class="${cls}" style="${tblStyle}">${cg}${thead}${tbody}</table><p><br></p>`);
    onClose();
  };

  return (
    <ModalFrame
      title="Вставка таблицы"
      onClose={onClose}
      width={440}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={() => insert()}>Вставить</button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <label className="fld"><span>Число столбцов (1–30)</span><input type="number" min={1} max={30} value={cols} onChange={(e) => setCols(parseInt(e.target.value, 10) || 1)} /></label>
        <label className="fld"><span>Число строк (1–100)</span><input type="number" min={1} max={100} value={rows} onChange={(e) => setRows(parseInt(e.target.value, 10) || 1)} /></label>
      </div>
      <div style={{ display: "grid", gap: 6, marginTop: 12, fontSize: 12 }}>
        <div style={{ fontWeight: 600 }}>Автоподбор ширины столбцов</div>
        <label><input type="radio" checked={fit === "window"} onChange={() => setFit("window")} /> По ширине окна (100%)</label>
        <label><input type="radio" checked={fit === "fixed"} onChange={() => setFit("fixed")} /> Постоянная ширина столбцов</label>
        <label><input type="radio" checked={fit === "content"} onChange={() => setFit("content")} /> По содержимому</label>
        <label style={{ marginTop: 4 }}><input type="checkbox" checked={headerRow} onChange={(e) => setHeaderRow(e.target.checked)} /> Строка заголовка (THEAD)</label>
      </div>
      <div style={{ borderTop: "1px solid var(--border)", marginTop: 12, paddingTop: 10 }}>
        <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>Экспресс-таблицы:</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="btn" style={{ fontSize: 11 }} onClick={() => insert(5, 3, true, "banded")}>Прайс-лист (3×5)</button>
          <button className="btn" style={{ fontSize: 11 }} onClick={() => insert(6, 7, true, "modern")}>Календарь (7×6)</button>
          <button className="btn" style={{ fontSize: 11 }} onClick={() => insert(4, 2, false, "none")}>Макет 2 колонки</button>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ==================== 2. ConvertTextTableModal ==================== */
export function ConvertTextTableModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const { table } = activeTableAndCell();
  const [mode, setMode] = useState<"toTable" | "toText">(table ? "toText" : "toTable");
  const [delim, setDelim] = useState<string>("\t");
  const [customDelim, setCustomDelim] = useState("|");

  const getDelim = () => (delim === "custom" ? customDelim || ";" : delim);

  const run = () => {
    const d = getDelim();
    if (mode === "toText") {
      if (!table) { c.toast("Поставьте курсор в таблицу"); return; }
      const lines = Array.from(table.rows).map((tr) => Array.from(tr.cells).map((td) => (td.textContent ?? "").trim()).join(d));
      c.ed.batch(() => {
        const frag = document.createDocumentFragment();
        lines.forEach((ln) => {
          const p = document.createElement("p");
          p.textContent = ln;
          frag.appendChild(p);
        });
        table.replaceWith(frag);
      });
      c.toast("Таблица преобразована в текст");
      onClose();
      return;
    }

    const sel = window.getSelection();
    const raw = sel ? sel.toString() : "";
    if (!raw.trim()) { c.toast("Выделите строки текста для преобразования"); return; }
    const rowsData = raw.split(/\r?\n/).filter((l) => l.length > 0).map((l) => l.split(d));
    const maxC = Math.max(1, ...rowsData.map((r) => r.length));
    const wPct = (100 / maxC).toFixed(2);
    const cg = `<colgroup>${Array.from({ length: maxC }, () => `<col style="width:${wPct}%">`).join("")}</colgroup>`;
    const escCell = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = `<table class="wt" style="width:100%">${cg}<tbody>${rowsData.map((r) => `<tr>${Array.from({ length: maxC }, (_, i) => `<td>${escCell(r[i] ?? "") || "<br>"}</td>`).join("")}</tr>`).join("")}</tbody></table><p><br></p>`;
    c.ed.insertHTML(html);
    c.toast(`Создана таблица ${rowsData.length}×${maxC}`);
    onClose();
  };

  return (
    <ModalFrame
      title="Преобразовать текст ↔ таблицу"
      onClose={onClose}
      width={420}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={run}>Преобразовать</button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 14, fontSize: 12, marginBottom: 12 }}>
        <label><input type="radio" checked={mode === "toTable"} onChange={() => setMode("toTable")} /> Текст → Таблица</label>
        <label><input type="radio" checked={mode === "toText"} onChange={() => setMode("toText")} /> Таблица → Текст</label>
      </div>
      <div style={{ display: "grid", gap: 6, fontSize: 12 }}>
        <div style={{ fontWeight: 600 }}>Разделитель:</div>
        <label><input type="radio" checked={delim === "\t"} onChange={() => setDelim("\t")} /> Знак табуляции</label>
        <label><input type="radio" checked={delim === ";"} onChange={() => setDelim(";")} /> Точка с запятой (;)</label>
        <label><input type="radio" checked={delim === ","} onChange={() => setDelim(",")} /> Запятая (,)</label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input type="radio" checked={delim === "custom"} onChange={() => setDelim("custom")} /> Другой:
          <input type="text" maxLength={3} value={customDelim} onChange={(e) => { setDelim("custom"); setCustomDelim(e.target.value); }} style={{ width: 60 }} />
        </label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 3. TablePropsModal ==================== */
export function TablePropsModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const { table, cell, row } = activeTableAndCell();
  const [tab, setTab] = useState<"table" | "row" | "col" | "cell">("table");
  const [tblWidth, setTblWidth] = useState(table?.style.width || "100%");
  const [tblLayout, setTblLayout] = useState(table?.style.tableLayout || "auto");
  const [tblAlign, setTblAlign] = useState(table?.style.marginLeft === "auto" && table?.style.marginRight === "auto" ? "center" : table?.style.marginLeft === "auto" ? "right" : "left");
  const [rowH, setRowH] = useState(row?.style.height ? parseFloat(row.style.height) : 0);
  const [cantSplit, setCantSplit] = useState(row ? (row.style.breakInside === "avoid" || row.getAttribute("data-cant-split") === "1") : false);
  const [tblHeader, setTblHeader] = useState(row?.parentElement?.tagName.toLowerCase() === "thead");
  const [colW, setColW] = useState(cell?.style.width || "");
  const [cellBg, setCellBg] = useState(cell?.style.backgroundColor || "");
  const [cellVa, setCellVa] = useState(cell?.style.verticalAlign || "top");
  const [cellPad, setCellPad] = useState(cell?.style.padding ? parseFloat(cell.style.padding) : 6);

  if (!table || !cell || !row) {
    return (
      <ModalFrame title="Свойства таблицы" onClose={onClose} footer={<button className="btn primary" onClick={onClose}>Закрыть</button>}>
        <div style={{ fontSize: 13 }}>Поставьте курсор в ячейку таблицы.</div>
      </ModalFrame>
    );
  }

  const apply = () => {
    c.ed.batch(() => {
      if (tblWidth) table.style.width = tblWidth;
      table.style.tableLayout = tblLayout;
      if (tblAlign === "center") { table.style.marginLeft = "auto"; table.style.marginRight = "auto"; table.setAttribute("data-tbl-jc", "center"); }
      else if (tblAlign === "right") { table.style.marginLeft = "auto"; table.style.marginRight = "0"; table.setAttribute("data-tbl-jc", "right"); }
      else { table.style.marginLeft = ""; table.style.marginRight = ""; table.removeAttribute("data-tbl-jc"); }

      if (rowH > 0) row.style.height = rowH + "px";
      else row.style.height = "";
      row.style.breakInside = cantSplit ? "avoid" : "";
      row.style.pageBreakInside = cantSplit ? "avoid" : "";
      if (cantSplit) row.setAttribute("data-cant-split", "1");
      else row.removeAttribute("data-cant-split");

      const inHead = row.parentElement?.tagName.toLowerCase() === "thead";
      if (tblHeader && !inHead) {
        let th = table.tHead;
        if (!th) { th = document.createElement("thead"); const cg = table.querySelector(":scope > colgroup"); if (cg) cg.after(th); else table.insertBefore(th, table.firstChild); }
        Array.from(row.cells).forEach((el) => { const n = document.createElement("th"); Array.from(el.attributes).forEach((a) => n.setAttribute(a.name, a.value)); n.innerHTML = el.innerHTML; el.replaceWith(n); });
        th.appendChild(row);
        table.classList.add("opt-hdr");
      } else if (!tblHeader && inHead) {
        const tb = table.tBodies[0] ?? table.appendChild(document.createElement("tbody"));
        Array.from(row.cells).forEach((el) => { const n = document.createElement("td"); Array.from(el.attributes).forEach((a) => n.setAttribute(a.name, a.value)); n.innerHTML = el.innerHTML; el.replaceWith(n); });
        tb.insertBefore(row, tb.firstChild);
        if (!table.tHead?.rows.length) {
          table.tHead?.remove();
          table.classList.remove("opt-hdr");
        }
      }

      if (colW.trim()) {
        const grid = buildCellGrid(table);
        const pos = grid.byCell.get(cell);
        if (pos) {
          const cg = table.querySelector(":scope > colgroup");
          const colEl = cg?.querySelectorAll("col")[pos.c0];
          if (colEl) colEl.style.width = colW.trim();
          cell.style.width = colW.trim();
        }
      }

      cell.style.backgroundColor = cellBg.trim() ? cellBg : "";
      cell.style.verticalAlign = cellVa;
      const curPad = (cell.style.padding || "").trim();
      const nextPad = Math.max(0, cellPad) + "px";
      if (!curPad || !/\s/.test(curPad) || parseFloat(curPad) !== cellPad) {
        cell.style.padding = nextPad;
      }
    });
    c.toast("Свойства таблицы применены");
    onClose();
  };

  return (
    <ModalFrame
      title="Свойства таблицы"
      onClose={onClose}
      width={480}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={apply}>ОК</button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginBottom: 12 }}>
        {([["table", "Таблица"], ["row", "Строка"], ["col", "Столбец"], ["cell", "Ячейка"]] as const).map(([k, l]) => (
          <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === "table" && (
        <div style={{ display: "grid", gap: 10 }}>
          <label className="fld"><span>Ширина таблицы (напр. 100% или 500px)</span><input type="text" value={tblWidth} onChange={(e) => setTblWidth(e.target.value)} /></label>
          <label className="fld">
            <span>Режим макета</span>
            <select className="sel" value={tblLayout} onChange={(e) => setTblLayout(e.target.value)}>
              <option value="auto">Авто</option>
              <option value="fixed">Фиксированный</option>
            </select>
          </label>
          <div style={{ display: "flex", gap: 12, fontSize: 12 }}>
            <label><input type="radio" checked={tblAlign === "left"} onChange={() => setTblAlign("left")} /> По левому краю</label>
            <label><input type="radio" checked={tblAlign === "center"} onChange={() => setTblAlign("center")} /> По центру</label>
            <label><input type="radio" checked={tblAlign === "right"} onChange={() => setTblAlign("right")} /> По правому краю</label>
          </div>
        </div>
      )}
      {tab === "row" && (
        <div style={{ display: "grid", gap: 10, fontSize: 12 }}>
          <label className="fld"><span>Высота строки (px, 0 = авто)</span><input type="number" min={0} value={rowH} onChange={(e) => setRowH(parseInt(e.target.value, 10) || 0)} /></label>
          <label><input type="checkbox" checked={cantSplit} onChange={(e) => setCantSplit(e.target.checked)} /> Не переносить строку на следующую страницу (cantSplit)</label>
          <label><input type="checkbox" checked={tblHeader} onChange={(e) => setTblHeader(e.target.checked)} /> Повторять как заголовок на каждой странице (tblHeader)</label>
        </div>
      )}
      {tab === "col" && (
        <div style={{ display: "grid", gap: 10 }}>
          <label className="fld"><span>Ширина столбца (напр. 25% или 120px)</span><input type="text" value={colW} onChange={(e) => setColW(e.target.value)} placeholder="Авто" /></label>
        </div>
      )}
      {tab === "cell" && (
        <div style={{ display: "grid", gap: 10 }}>
          <label className="fld">
            <span>Вертикальное выравнивание</span>
            <select className="sel" value={cellVa} onChange={(e) => setCellVa(e.target.value)}>
              <option value="top">По верхнему краю</option>
              <option value="middle">По центру</option>
              <option value="bottom">По нижнему краю</option>
            </select>
          </label>
          <label className="fld"><span>Внутренние отступы (px)</span><input type="number" min={0} max={40} value={cellPad} onChange={(e) => setCellPad(parseInt(e.target.value, 10) || 0)} /></label>
          <label className="fld"><span>Заливка ячейки</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(cellBg) ? cellBg : "#ffffff"} onChange={(e) => setCellBg(e.target.value)} /></label>
        </div>
      )}
    </ModalFrame>
  );
}

/* ==================== 4. TableSortModal ==================== */
export function TableSortModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const { table } = activeTableAndCell();
  const grid = table ? buildCellGrid(table) : null;
  const colCount = Math.max(1, grid?.maxC ?? 1);
  const [hasHdr, setHasHdr] = useState(!!table?.tHead?.rows.length);
  const [caseSens, setCaseSens] = useState(false);
  const [k1, setK1] = useState({ col: 0, type: "text" as "text" | "number" | "date", dir: "asc" as "asc" | "desc" });
  const [k2, setK2] = useState({ col: -1, type: "text" as "text" | "number" | "date", dir: "asc" as "asc" | "desc" });
  const [k3, setK3] = useState({ col: -1, type: "text" as "text" | "number" | "date", dir: "asc" as "asc" | "desc" });

  const colName = (idx: number) => {
    const firstRow = table?.rows[0];
    const txt = hasHdr && firstRow?.cells[idx]?.textContent?.trim();
    return txt || `Столбец ${idx + 1}`;
  };

  const applySort = () => {
    if (!table) { c.toast("Поставьте курсор в таблицу"); return; }
    const tb = table.tBodies[0] ?? table;
    const allRows = Array.from(tb.querySelectorAll(":scope > tr")) as HTMLTableRowElement[];
    const startIdx = hasHdr && !table.tHead?.rows.length ? 1 : 0;
    const sortable = allRows.slice(startIdx);
    const keys = [k1, k2, k3].filter((k) => k.col >= 0);

    const cmp = (a: string, b: string, type: "text" | "number" | "date") => {
      if (type === "number") {
        const na = parseFloat(a.replace(/\s/g, "").replace(",", "."));
        const nb = parseFloat(b.replace(/\s/g, "").replace(",", "."));
        return (isNaN(na) ? 0 : na) - (isNaN(nb) ? 0 : nb);
      }
      if (type === "date") {
        return (Date.parse(a) || 0) - (Date.parse(b) || 0);
      }
      const sa = caseSens ? a : a.toLowerCase();
      const sb = caseSens ? b : b.toLowerCase();
      return sa.localeCompare(sb, "ru");
    };

    const grid = buildCellGrid(table);
    const cellTextAt = (tr: HTMLTableRowElement, col: number): string => {
      const rIdx = grid.rows.indexOf(tr);
      if (rIdx < 0) return (tr.cells[col]?.textContent ?? "").trim();
      const hit = grid.list.find((p) => rIdx >= p.r0 && rIdx <= p.r1 && col >= p.c0 && col <= p.c1);
      return (hit?.cell.textContent ?? "").trim();
    };
    c.ed.batch(() => {
      sortable.sort((ra, rb) => {
        for (const k of keys) {
          const ta = cellTextAt(ra, k.col);
          const tbTxt = cellTextAt(rb, k.col);
          const d = cmp(ta, tbTxt, k.type);
          if (d !== 0) return k.dir === "asc" ? d : -d;
        }
        return 0;
      });
      sortable.forEach((r) => tb.appendChild(r));
    });
    c.toast("Таблица отсортирована");
    onClose();
  };

  const renderKey = (label: string, st: typeof k1, setSt: (v: typeof k1) => void, allowNone = false) => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 100px 110px", gap: 6, alignItems: "end" }}>
      <label className="fld">
        <span>{label}</span>
        <select className="sel" value={st.col} onChange={(e) => setSt({ ...st, col: parseInt(e.target.value, 10) })}>
          {allowNone && <option value={-1}>(нет)</option>}
          {Array.from({ length: colCount }, (_, i) => <option key={i} value={i}>{colName(i)}</option>)}
        </select>
      </label>
      <label className="fld">
        <span>Тип</span>
        <select className="sel" value={st.type} onChange={(e) => setSt({ ...st, type: e.target.value as any })}>
          <option value="text">Текст</option>
          <option value="number">Число</option>
          <option value="date">Дата</option>
        </select>
      </label>
      <label className="fld">
        <span>Порядок</span>
        <select className="sel" value={st.dir} onChange={(e) => setSt({ ...st, dir: e.target.value as any })}>
          <option value="asc">По возрастанию</option>
          <option value="desc">По убыванию</option>
        </select>
      </label>
    </div>
  );

  return (
    <ModalFrame
      title="Сортировка таблицы"
      onClose={onClose}
      width={500}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={applySort}>ОК</button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 10 }}>
        {renderKey("Сортировать по", k1, setK1)}
        {renderKey("Затем по", k2, setK2, true)}
        {renderKey("Затем по", k3, setK3, true)}
        <div style={{ display: "flex", gap: 14, fontSize: 12, marginTop: 4 }}>
          <label><input type="checkbox" checked={hasHdr} onChange={(e) => setHasHdr(e.target.checked)} /> Со строкой заголовка</label>
          <label><input type="checkbox" checked={caseSens} onChange={(e) => setCaseSens(e.target.checked)} /> С учётом регистра</label>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ==================== 5. TableFormulaModal ==================== */
export function TableFormulaModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const { table, cell } = activeTableAndCell();
  const [formula, setFormula] = useState(cell?.getAttribute("data-tbl-formula") || "=SUM(ABOVE)");
  const [numFmt, setNumFmt] = useState<"0" | "0.00" | "#,##0.00" | "0%">("0.00");

  const evaluate = () => {
    if (!table || !cell) { c.toast("Поставьте курсор в ячейку таблицы"); return; }
    const m = /^=\s*(SUM|AVERAGE|COUNT|MIN|MAX|PRODUCT)\s*\(\s*(ABOVE|BELOW|LEFT|RIGHT)\s*\)\s*$/i.exec(formula.trim());
    if (!m) { c.toast("Формат: =SUM(ABOVE), AVERAGE, COUNT, MIN, MAX, PRODUCT"); return; }
    const fn = m[1].toUpperCase();
    const dir = m[2].toUpperCase();
    const grid = buildCellGrid(table);
    const pos = grid.byCell.get(cell);
    if (!pos) return;
    const nums: number[] = [];
    const seen = new Set<HTMLElement>();
    const pick = (r: number, cc: number) => {
      const target = grid.list.find((p) => r >= p.r0 && r <= p.r1 && cc >= p.c0 && cc <= p.c1)?.cell;
      if (!target || target === cell || seen.has(target)) return;
      seen.add(target);
      const raw = (target.textContent ?? "").replace(/\s/g, "").replace(",", ".");
      const n = parseFloat(raw);
      if (Number.isFinite(n)) nums.push(n);
    };
    if (dir === "ABOVE") for (let r = pos.r0 - 1; r >= 0; r--) pick(r, pos.c0);
    else if (dir === "BELOW") for (let r = pos.r1 + 1; r < grid.maxR; r++) pick(r, pos.c0);
    else if (dir === "LEFT") for (let cc = pos.c0 - 1; cc >= 0; cc--) pick(pos.r0, cc);
    else if (dir === "RIGHT") for (let cc = pos.c1 + 1; cc < grid.maxC; cc++) pick(pos.r0, cc);

    let res = 0;
    if (fn === "SUM") res = nums.reduce((a, b) => a + b, 0);
    else if (fn === "AVERAGE") res = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
    else if (fn === "COUNT") res = nums.length;
    else if (fn === "MIN") res = nums.length ? Math.min(...nums) : 0;
    else if (fn === "MAX") res = nums.length ? Math.max(...nums) : 0;
    else if (fn === "PRODUCT") res = nums.length ? nums.reduce((a, b) => a * b, 1) : 0;

    let formatted = "";
    if (numFmt === "0") formatted = String(Math.round(res));
    else if (numFmt === "0.00") formatted = res.toFixed(2);
    else if (numFmt === "#,##0.00") formatted = res.toLocaleString(c.uiLang || (typeof document !== "undefined" ? document.documentElement.lang : "") || undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    else if (numFmt === "0%") formatted = (res * 100).toFixed(1) + "%";

    c.ed.batch(() => {
      cell.setAttribute("data-tbl-formula", formula.trim());
      cell.textContent = formatted;
    });
    c.toast(`Результат: ${formatted}`);
    onClose();
  };

  return (
    <ModalFrame
      title="Формула в таблице"
      onClose={onClose}
      width={420}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={evaluate}>ОК</button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 10 }}>
        <label className="fld">
          <span>Формула</span>
          <input type="text" value={formula} onChange={(e) => setFormula(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") evaluate(); }} autoFocus />
        </label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {["=SUM(ABOVE)", "=SUM(LEFT)", "=AVERAGE(ABOVE)", "=COUNT(ABOVE)", "=MIN(ABOVE)", "=MAX(ABOVE)"].map((f) => (
            <button key={f} className="btn" style={{ fontSize: 11, padding: "2px 6px" }} onClick={() => setFormula(f)}>{f}</button>
          ))}
        </div>
        <label className="fld">
          <span>Формат числа</span>
          <select className="sel" value={numFmt} onChange={(e) => setNumFmt(e.target.value as any)}>
            <option value="0">0 (целое)</option>
            <option value="0.00">0.00</option>
            <option value="#,##0.00">#,##0.00</option>
            <option value="0%">0%</option>
          </select>
        </label>
      </div>
    </ModalFrame>
  );
}
