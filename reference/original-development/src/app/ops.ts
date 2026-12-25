import { ed, tx, selRange, currentRange, blockOf, selectedBlocks, selectedCells, secOf, currentSec, insertHtmlAtCaret, insertBlockAfterCurrent, setCaret, textNodesIn, pageOfElement, selectObject, pushUndo, commit, focusEditor, trackedDelete, revElement, renumberNotes, goToBookmark } from './editor';
import { getState, setState, toast } from './store';
import { imageBoxHtml, objectHtml, refreshObject, relayoutImage, eqHtml, defaultChart, chartToData, parseChart } from '../model/objects';
import { readSec, secAttrs } from '../model/domModel';
import { clearSpacers } from './layout';
import { esc } from '../model/types';
import type { SectionProps } from '../model/types';
import type { CommentData } from '../model/types';

const contentW = () => { const s = currentSec(); if (!s) return 602; const p = readSec(s); return p.w - p.ml - p.mr; };
const NEWP = '<p data-style="Normal"><br></p>';

// ================= TABLES =================
type Cell = HTMLTableCellElement;
export function tmap(t: HTMLTableElement): Cell[][] {
  const rows = Array.from(t.rows).filter((r) => !r.classList.contains('pgbreak')); const m: Cell[][] = rows.map(() => []);
  rows.forEach((tr, ri) => { let c = 0; Array.from(tr.cells).forEach((cell) => { while (m[ri][c]) c++; for (let dr = 0; dr < cell.rowSpan; dr++) for (let dc = 0; dc < cell.colSpan; dc++) if (m[ri + dr]) m[ri + dr][c + dc] = cell; c += cell.colSpan; }); });
  return m;
}
const cellHtml = (span = '') => `<td${span}><p data-style="Normal"><br></p></td>`;
export function tableHtml(rows: number, cols: number, width = contentW()): string {
  const w = Math.floor(width / cols);
  return `<table class="tbl" data-tstyle="grid" data-bd="all|1|#000000" data-header="0" data-band="0" data-firstcol="0" style="width:${w * cols}px"><colgroup>${Array(cols).fill(`<col style="width:${w}px">`).join('')}</colgroup><tbody>${Array(rows).fill(`<tr>${Array(cols).fill(cellHtml()).join('')}</tr>`).join('')}</tbody></table>`;
}
export function cellOf(n?: Node | null): Cell | null { const r = currentRange(); const node = n || r?.startContainer; return ((node?.nodeType === 1 ? (node as Element) : node?.parentElement)?.closest('td,th') as Cell) || null; }
export function insertTable(rows: number, cols: number) {
  tx(() => {
    const first = insertBlockAfterCurrent(tableHtml(rows, cols)); const t = first as HTMLTableElement; const sec = t.closest('.sec')!;
    if (!t.nextElementSibling || t.nextElementSibling.matches('.sec')) t.insertAdjacentHTML('afterend', NEWP); void sec;
    const p = t.querySelector('td p'); if (p) setCaret(p, 0);
  });
}
export function convertTextToTable(sep: string) {
  tx(() => {
    const bl = selectedBlocks().filter((b) => b.tagName === 'P'); if (!bl.length) { toast('Выделите текст для преобразования', 'info'); return; }
    const sp = sep === 'tab' ? '\t' : sep === 'comma' ? ',' : sep === 'semicolon' ? ';' : sep; const data = bl.map((b) => (b.textContent || '').split(sp)); const cols = Math.max(...data.map((r) => r.length));
    const w = Math.floor(contentW() / cols);
    const html = `<table class="tbl" data-tstyle="grid" data-bd="all|1|#000000" data-header="0" data-band="0" data-firstcol="0" style="width:${w * cols}px"><colgroup>${Array(cols).fill(`<col style="width:${w}px">`).join('')}</colgroup><tbody>${data.map((r) => `<tr>${Array.from({ length: cols }, (_, i) => `<td><p data-style="Normal">${r[i] ? esc(r[i]) : '<br>'}</p></td>`).join('')}</tr>`).join('')}</tbody></table>`;
    bl[0].insertAdjacentHTML('beforebegin', html); bl.forEach((b) => b.remove());
  });
}
export function tabInTable(cell: Cell, back: boolean) {
  const cells = Array.from(cell.closest('table')!.querySelectorAll<Cell>('td,th')); const i = cells.indexOf(cell);
  if (back) { const p = cells[i - 1]; if (p) selectCellText(p); return; }
  if (i === cells.length - 1) { tx(() => { const tr = cell.parentElement as HTMLTableRowElement; const t = tr.closest('table') as HTMLTableElement; insertRowAt(t, tmap(t).length); }); const t2 = Array.from(cell.closest('table')!.querySelectorAll<Cell>('td,th')); selectCellText(t2[i + 1]); return; }
  selectCellText(cells[i + 1]);
}
function selectCellText(c: Cell) { const r = document.createRange(); r.selectNodeContents(c); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); }
function tableCtx() { const c = cellOf(); if (!c) { toast('Поместите курсор в ячейку таблицы', 'info'); return null; } const t = c.closest('table') as HTMLTableElement; const sec = t.closest('.sec') as HTMLElement; if (sec) clearSpacers(sec); const m = tmap(t); let r = -1, col = -1; m.forEach((row, ri) => row.forEach((x, ci) => { if (x === c && r < 0) { r = ri; col = ci; } })); return { c, t, m, r, col }; }
export function insertRowAt(t: HTMLTableElement, idx: number) {
  const m = tmap(t); const rows = Array.from(t.rows).filter((r) => !r.classList.contains('pgbreak')); const ncols = m[0]?.length || 1; const tr = document.createElement('tr'); const done = new Set<Cell>();
  for (let c = 0; c < ncols; c++) { const up = m[idx - 1]?.[c], down = m[idx]?.[c]; if (up && down && up === down) { if (!done.has(up)) { up.rowSpan++; done.add(up); } } else { const td = document.createElement('td'); td.innerHTML = '<p data-style="Normal"><br></p>'; const ref = down && down.parentElement === rows[idx]; void ref; tr.appendChild(td); if (down?.style.backgroundColor === undefined) { /* keep */ } } }
  const ref = rows[idx]; if (ref) ref.before(tr); else rows[rows.length - 1].after(tr);
}
export function tableRow(where: 'above' | 'below') { tx(() => { const k = tableCtx(); if (!k) return; const lastRow = k.m[k.r].reduce((a, c) => Math.max(a, tmap(k.t).findIndex((row) => row.includes(c)) + c.rowSpan - 1), k.r); insertRowAt(k.t, where === 'above' ? k.r : lastRow + 1); }); }
export function insertColAt(t: HTMLTableElement, idx: number) {
  const m = tmap(t); const done = new Set<Cell>(); const cols = t.querySelectorAll('col'); const rows = Array.from(t.rows).filter((r) => !r.classList.contains('pgbreak'));
  m.forEach((row, r) => { const left = row[idx - 1], right = row[idx]; if (left && right && left === right) { if (!done.has(left)) { left.colSpan++; done.add(left); } return; } const td = document.createElement('td'); td.innerHTML = '<p data-style="Normal"><br></p>'; const ref = Array.from(rows[r].cells).find((c) => { const pos = m[r].indexOf(c); return pos >= idx; }); if (ref) rows[r].insertBefore(td, ref); else rows[r].appendChild(td); });
  const w = parseFloat(cols[Math.min(idx, cols.length - 1)]?.style.width || '100') || 100; const nc = document.createElement('col'); nc.style.width = w + 'px'; const cg = t.querySelector('colgroup'); if (cg) cg.insertBefore(nc, cols[idx] || null); t.style.width = Array.from(t.querySelectorAll('col')).reduce((a, c) => a + parseFloat(c.style.width || '0'), 0) + 'px';
}
export function tableCol(where: 'left' | 'right') { tx(() => { const k = tableCtx(); if (!k) return; insertColAt(k.t, where === 'left' ? k.col : k.col + k.c.colSpan); }); }
export function deleteTable() { tx(() => { const c = cellOf(); const t = c?.closest('table'); if (t) { const p = document.createElement('p'); p.dataset.style = 'Normal'; p.innerHTML = '<br>'; t.replaceWith(p); setCaret(p, 0); } }); }
export function deleteRow() {
  tx(() => { const k = tableCtx(); if (!k) return; if (k.m.length === 1) { deleteTable(); return; } const rows = Array.from(k.t.rows).filter((r) => !r.classList.contains('pgbreak')); const tr = rows[k.r];
    const seen = new Set<Cell>(); k.m[k.r].forEach((cell, ci) => { if (seen.has(cell)) return; seen.add(cell); if (cell.rowSpan > 1) { if (cell.parentElement === tr) { const nxt = rows[k.r + 1]; const clone = cell.cloneNode(true) as Cell; clone.rowSpan = cell.rowSpan - 1; const ref = Array.from(nxt.cells).find((x) => k.m[k.r + 1].indexOf(x) > ci); if (ref) nxt.insertBefore(clone, ref); else nxt.appendChild(clone); } else cell.rowSpan--; } });
    tr.remove(); });
}
export function deleteCol() {
  tx(() => { const k = tableCtx(); if (!k) return; if (k.m[0].length === 1) { deleteTable(); return; } const seen = new Set<Cell>(); k.m.forEach((row) => { const cell = row[k.col]; if (!cell || seen.has(cell)) return; seen.add(cell); if (cell.colSpan > 1) cell.colSpan--; else cell.remove(); }); k.t.querySelectorAll('col')[k.col]?.remove(); k.t.style.width = Array.from(k.t.querySelectorAll('col')).reduce((a, c) => a + parseFloat(c.style.width || '0'), 0) + 'px'; });
}
export function mergeCells() {
  tx(() => {
    const sel = selectedCells(); if (sel.length < 2) { toast('Выделите несколько ячеек для объединения', 'info'); return; }
    const t = sel[0].closest('table') as HTMLTableElement; clearSpacers(t.closest('.sec') as HTMLElement); const m = tmap(t);
    let r1 = 1e9, r2 = -1, c1 = 1e9, c2 = -1; const pos = (cell: Cell) => { for (let r = 0; r < m.length; r++) for (let c = 0; c < m[r].length; c++) if (m[r][c] === cell) return [r, c]; return [0, 0]; };
    sel.forEach((cell) => { const [r, c] = pos(cell); r1 = Math.min(r1, r); c1 = Math.min(c1, c); r2 = Math.max(r2, r + cell.rowSpan - 1); c2 = Math.max(c2, c + cell.colSpan - 1); });
    let grow = true; while (grow) { grow = false; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const cell = m[r][c]; const [pr, pc] = pos(cell); if (pr < r1 || pc < c1 || pr + cell.rowSpan - 1 > r2 || pc + cell.colSpan - 1 > c2) { r1 = Math.min(r1, pr); c1 = Math.min(c1, pc); r2 = Math.max(r2, pr + cell.rowSpan - 1); c2 = Math.max(c2, pc + cell.colSpan - 1); grow = true; } } }
    const main = m[r1][c1]; const seen = new Set<Cell>([main]);
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const cell = m[r][c]; if (seen.has(cell)) continue; seen.add(cell); if ((cell.textContent || '').trim() || cell.querySelector('.obj')) Array.from(cell.children).forEach((ch) => main.appendChild(ch)); cell.remove(); }
    main.colSpan = c2 - c1 + 1; main.rowSpan = r2 - r1 + 1;
  });
}
export function splitCell(nr: number, nc: number) {
  tx(() => {
    const k = tableCtx(); if (!k) return; const { c, t } = k; let m = tmap(t);
    if (c.colSpan > 1 || c.rowSpan > 1) { const cs = c.colSpan, rs = c.rowSpan; c.colSpan = 1; c.rowSpan = 1; const rows = Array.from(t.rows).filter((r) => !r.classList.contains('pgbreak')); m = tmap(t); for (let r = k.r; r < k.r + rs; r++) for (let col = k.col; col < k.col + cs; col++) { if (r === k.r && col === k.col) continue; const td = document.createElement('td'); td.innerHTML = '<p data-style="Normal"><br></p>'; const ref = Array.from(rows[r].cells).find((x) => { const idx = m[r].indexOf(x); return idx > col; }); if (ref) rows[r].insertBefore(td, ref); else rows[r].appendChild(td); } return; }
    for (let i = 1; i < nc; i++) { const td = document.createElement('td'); td.innerHTML = '<p data-style="Normal"><br></p>'; c.after(td); const m2 = tmap(t); m2.forEach((row, r) => { if (r === k.r) return; const cell = row[k.col]; if (cell && cell !== c) { /* other rows: span */ } }); const seen = new Set<Cell>(); tmap(t).forEach((row, r) => { if (r === k.r) return; const cell = row[k.col]; if (cell && !seen.has(cell)) { seen.add(cell); cell.colSpan += 1; } }); const cg = t.querySelectorAll('col'); const idx = k.col; const w = parseFloat(cg[idx]?.style.width || '100') / 2; if (cg[idx]) { cg[idx].style.width = w + 'px'; const nc2 = document.createElement('col'); nc2.style.width = w + 'px'; cg[idx].after(nc2); } }
    for (let i = 1; i < nr; i++) { const rows = Array.from(t.rows).filter((r) => !r.classList.contains('pgbreak')); const tr = document.createElement('tr'); const td = document.createElement('td'); td.innerHTML = '<p data-style="Normal"><br></p>'; tr.appendChild(td); rows[k.r + i - 1].after(tr); const seen = new Set<Cell>(); tmap(t)[k.r].forEach((cell) => { if (cell !== c && !seen.has(cell)) { seen.add(cell); cell.rowSpan += 1; } }); }
  });
}
export function splitTable() { tx(() => { const k = tableCtx(); if (!k || k.r === 0) { toast('Нельзя разделить таблицу здесь', 'info'); return; } const rows = Array.from(k.t.rows).filter((r) => !r.classList.contains('pgbreak')); const t2 = k.t.cloneNode(false) as HTMLTableElement; t2.innerHTML = k.t.querySelector('colgroup')!.outerHTML + '<tbody></tbody>'; rows.slice(k.r).forEach((r) => t2.tBodies[0].appendChild(r)); k.t.after(t2); k.t.insertAdjacentHTML('afterend', NEWP); }); }
export function tableProps(o: { colW?: number[]; rowH?: number; align?: string; width?: number }) {
  tx(() => { const c = cellOf(); const t = c?.closest('table') as HTMLTableElement | null; if (!t) return; if (o.colW) { t.querySelectorAll('col').forEach((col, i) => { if (o.colW![i]) (col as HTMLElement).style.width = o.colW![i] + 'px'; }); t.style.width = Array.from(t.querySelectorAll('col')).reduce((a, x) => a + parseFloat((x as HTMLElement).style.width || '0'), 0) + 'px'; } if (o.rowH !== undefined) (c!.parentElement as HTMLElement).style.height = o.rowH ? o.rowH + 'px' : ''; if (o.align) { t.dataset.talign = o.align; } });
}
export function setColWidth(px: number) { const k = tableCtx(); if (!k) return; const w = Array.from(k.t.querySelectorAll('col')).map((c) => parseFloat((c as HTMLElement).style.width || '100')); w[k.col] = px; tableProps({ colW: w }); }
export function setRowHeight(px: number) { tableProps({ rowH: px }); }
export function autoFit(mode: 'content' | 'window' | 'fixed') {
  tx(() => { const k = tableCtx(); if (!k) return; const cols = Array.from(k.t.querySelectorAll('col')) as HTMLElement[]; if (mode === 'window') { const w = contentW() / cols.length; cols.forEach((c) => (c.style.width = w + 'px')); k.t.style.width = contentW() + 'px'; } else if (mode === 'content') { const widths = cols.map((_, ci) => Math.max(40, ...k.m.map((row) => { const cell = row[ci]; if (!cell || cell.colSpan > 1) return 0; return Math.min(400, (cell.textContent || '').length * 8 + 20); }))); cols.forEach((c, i) => (c.style.width = widths[i] + 'px')); k.t.style.width = widths.reduce((a, b) => a + b, 0) + 'px'; } });
}
export function distribute(kind: 'rows' | 'cols') { tx(() => { const k = tableCtx(); if (!k) return; if (kind === 'cols') { const total = Array.from(k.t.querySelectorAll('col')).reduce((a, x) => a + parseFloat((x as HTMLElement).style.width || '0'), 0); const n = k.t.querySelectorAll('col').length; k.t.querySelectorAll('col').forEach((c) => ((c as HTMLElement).style.width = total / n + 'px')); } else { const h = Math.max(...Array.from(k.t.rows).map((r) => r.getBoundingClientRect().height / (getState().zoom / 100))); k.t.querySelectorAll('tr').forEach((r) => ((r as HTMLElement).style.height = h + 'px')); } }); }
export function cellAlign(h: 'left' | 'center' | 'right', v: 'top' | 'middle' | 'bottom') { tx(() => { selectedCells().forEach((td) => { td.style.verticalAlign = v; td.querySelectorAll<HTMLElement>('p').forEach((p) => (p.style.textAlign = h)); }); }); }
export function cellDirection(d: string) { tx(() => selectedCells().forEach((td) => { if (d) td.dataset.dir = d; else delete td.dataset.dir; })); }
export function cellMargins(px: number) { tx(() => { const c = cellOf(); const t = c?.closest('table') as HTMLElement | null; if (t) { t.style.setProperty('--cp', px + 'px'); t.dataset.cp = String(px); } }); }
export function setTableBorders(kind: string, w = 1, color = '#000000') {
  tx(() => { const c = cellOf(); const t = c?.closest('table') as HTMLElement | null; if (!t) { toast('Поместите курсор в таблицу', 'info'); return; } t.dataset.bd = `${kind}|${w}|${color}`; t.querySelectorAll<HTMLElement>('td,th').forEach((td) => delete td.dataset.cb); });
}
export const TABLE_STYLES: Record<string, { name: string; head: string; headC: string; b1: string; b2: string; bd: string }> = {
  grid: { name: 'Table Grid', head: '', headC: '', b1: '', b2: '', bd: 'all|1|#000000' },
  plain: { name: 'Plain Table', head: '', headC: '', b1: '', b2: '', bd: 'none|1|#000000' },
  blue: { name: 'Grid Accent 1', head: '#4472C4', headC: '#FFFFFF', b1: '#D9E2F3', b2: '#FFFFFF', bd: 'all|1|#8EAADB' },
  orange: { name: 'Grid Accent 2', head: '#ED7D31', headC: '#FFFFFF', b1: '#FBE5D6', b2: '#FFFFFF', bd: 'all|1|#F4B183' },
  green: { name: 'Grid Accent 6', head: '#70AD47', headC: '#FFFFFF', b1: '#E2EFD9', b2: '#FFFFFF', bd: 'all|1|#A9D18E' },
  gray: { name: 'List Table Gray', head: '#595959', headC: '#FFFFFF', b1: '#EDEDED', b2: '#FFFFFF', bd: 'inside|1|#BFBFBF' },
  dark: { name: 'Dark Accent', head: '#203864', headC: '#FFFFFF', b1: '#DAE3F3', b2: '#B4C6E7', bd: 'box|1|#203864' },
};
export function applyTableStyle(name?: string, opts?: { header?: boolean; band?: boolean; firstCol?: boolean }) {
  tx(() => {
    const c = cellOf(); const t = c?.closest('table') as HTMLTableElement | null; if (!t) { toast('Поместите курсор в таблицу', 'info'); return; }
    const sName = name || t.dataset.tstyle || 'grid'; const st = TABLE_STYLES[sName]; t.dataset.tstyle = sName;
    if (opts?.header !== undefined) t.dataset.header = opts.header ? '1' : '0'; if (opts?.band !== undefined) t.dataset.band = opts.band ? '1' : '0'; if (opts?.firstCol !== undefined) t.dataset.firstcol = opts.firstCol ? '1' : '0';
    t.dataset.bd = st.bd; const rows = Array.from(t.rows).filter((r) => !r.classList.contains('pgbreak')); const hdr = t.dataset.header === '1', band = t.dataset.band === '1', fc = t.dataset.firstcol === '1';
    rows.forEach((tr, ri) => { (tr as HTMLElement).dataset.hdr = hdr && ri === 0 ? '1' : ''; if (!hdr || ri !== 0) delete (tr as HTMLElement).dataset.hdr; Array.from(tr.cells).forEach((td, ci) => { const isH = hdr && ri === 0; td.style.backgroundColor = isH && st.head ? st.head : band && st.b1 ? ((ri - (hdr ? 1 : 0)) % 2 === 0 ? st.b1 : st.b2) : ''; if (!td.getAttribute('style')) td.removeAttribute('style'); td.querySelectorAll<HTMLElement>('p').forEach((p) => { const bold = isH || (fc && ci === 0); p.style.fontWeight = bold ? '700' : ''; p.style.color = isH && st.headC ? st.headC : ''; if (!p.getAttribute('style')) p.removeAttribute('style'); }); }); });
  });
}
export function sortTable(col: number | null, desc: boolean) {
  tx(() => { const k = tableCtx(); if (!k) return; const rows = Array.from(k.t.rows).filter((r) => !r.classList.contains('pgbreak')); if (k.m.some((r) => r.some((c) => c.rowSpan > 1))) { toast('Сортировка недоступна для таблиц с вертикально объединёнными ячейками', 'err'); return; } const hdr = k.t.dataset.header === '1'; const body = hdr ? rows.slice(1) : rows; const ci = col ?? k.col; const key = (tr: HTMLTableRowElement) => (tr.cells[ci]?.textContent || '').trim(); const nums = body.every((r) => key(r) === '' || !isNaN(parseFloat(key(r).replace(',', '.')))); body.sort((a, b) => (nums ? parseFloat(key(a).replace(',', '.') || '0') - parseFloat(key(b).replace(',', '.') || '0') : key(a).localeCompare(key(b), undefined, { numeric: true })) * (desc ? -1 : 1)); const tb = k.t.tBodies[0]; body.forEach((r) => tb.appendChild(r)); });
}
export function tableFormula(expr: string) {
  const k = tableCtx(); if (!k) return false; const m = expr.trim().replace(/^=/, '').match(/^(SUM|AVERAGE|COUNT|MAX|MIN|PRODUCT)\((ABOVE|LEFT|RIGHT|BELOW)\)$/i); if (!m) { toast('Поддерживаются формулы вида =SUM(ABOVE), =AVERAGE(LEFT) и т.п.', 'err'); return false; }
  const nums: number[] = []; const dir = m[2].toUpperCase(); const val = (c?: Cell) => { const v = parseFloat((c?.textContent || '').replace(/\s/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  if (dir === 'ABOVE') for (let r = k.r - 1; r >= 0; r--) { const v = val(k.m[r][k.col]); if (v === null) { if (nums.length) break; else continue; } nums.push(v); }
  if (dir === 'BELOW') for (let r = k.r + 1; r < k.m.length; r++) { const v = val(k.m[r][k.col]); if (v !== null) nums.push(v); }
  if (dir === 'LEFT') for (let c = k.col - 1; c >= 0; c--) { const v = val(k.m[k.r][c]); if (v === null) { if (nums.length) break; else continue; } nums.push(v); }
  if (dir === 'RIGHT') for (let c = k.col + 1; c < k.m[0].length; c++) { const v = val(k.m[k.r][c]); if (v !== null) nums.push(v); }
  if (!nums.length) { toast('Нет числовых данных для формулы', 'err'); return false; }
  const f = m[1].toUpperCase(); const res = f === 'SUM' ? nums.reduce((a, b) => a + b, 0) : f === 'AVERAGE' ? nums.reduce((a, b) => a + b, 0) / nums.length : f === 'COUNT' ? nums.length : f === 'MAX' ? Math.max(...nums) : f === 'MIN' ? Math.min(...nums) : nums.reduce((a, b) => a * b, 1);
  tx(() => { const p = k.c.querySelector('p') || k.c; p.textContent = String(Math.round(res * 1e6) / 1e6); }); return true;
}
export function repeatHeader() { tx(() => { const k = tableCtx(); if (!k) return; const tr = k.c.parentElement as HTMLElement; if (tr.dataset.hdr === '1') delete tr.dataset.hdr; else tr.dataset.hdr = '1'; }); }

// ================= IMAGES & OBJECTS =================
export function insertImageFile(file: File) {
  if (!/^image\/(png|jpe?g|gif|bmp|webp|svg\+xml)$/.test(file.type)) { toast(`Формат изображения не поддерживается: ${file.type || file.name}`, 'err'); return; }
  const fr = new FileReader(); fr.onerror = () => toast('Не удалось прочитать файл изображения', 'err');
  fr.onload = () => { const src = fr.result as string; const img = new Image(); img.onerror = () => toast('Файл не является корректным изображением', 'err'); img.onload = () => { let w = img.naturalWidth || 200, h = img.naturalHeight || 150; const max = contentW(); if (w > max) { h = (h * max) / w; w = max; } insertImage(src, Math.round(w), Math.round(h), file.name); }; img.src = src; };
  fr.readAsDataURL(file);
}
export function insertImage(src: string, w: number, h: number, alt = '') { tx(() => { insertHtmlAtCaret(imageBoxHtml({ src, w, h, alt, wrap: 'inline', rot: 0, crop: [0, 0, 0, 0] })); }); }
export function pickImage() { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/gif,image/bmp,image/webp,image/svg+xml'; i.onchange = () => { if (i.files?.[0]) insertImageFile(i.files[0]); }; i.click(); }
export function insertObject(type: string, data: Record<string, string>, w: number, h: number) { tx(() => { const n = insertHtmlAtCaret(objectHtml(type, data, w, h)) as HTMLElement; if (n) selectObject(n); }); }
export const insertShape = (shape: string, text = '') => insertObject('shape', { shape, fill: shape === 'line' || shape === 'arrow' ? 'none' : '#4472C4', stroke: '#2F528F', sw: '1.5', text }, shape === 'line' || shape === 'arrow' ? 160 : 140, shape === 'line' || shape === 'arrow' ? 60 : 90);
export const insertTextBox = () => insertObject('shape', { shape: 'rect', fill: '#FFFFFF', stroke: '#000000', sw: '1', text: 'Введите текст', tcolor: '#000000' }, 200, 80);
export const insertChart = (type: string) => { const c = defaultChart(type); insertObject('chart', chartToData(c), 420, 260); };
export const insertWordArt = (style = 0, text = 'WordArt') => insertObject('wordart', { text, wstyle: String(style), size: '40' }, 200, 60);
export const insertSmartArt = (layout: string) => insertObject('smartart', { layout, items: JSON.stringify([{ t: 'Первый', l: 0 }, { t: 'Второй', l: 0 }, { t: 'Третий', l: 0 }]) }, 420, 200);
export function insertEquation(latex: string) { tx(() => { const n = insertHtmlAtCaret(eqHtml(latex)) as HTMLElement; if (n) selectObject(n); }); }
export function updateSelObj(fn: (el: HTMLElement) => void, key = '') { const el = ed.selObj; if (!el) { toast('Сначала выделите объект', 'info'); return; } tx(() => { fn(el); if (el.dataset.obj === 'image') relayoutImage(el); else if (el.dataset.obj !== 'eq') refreshObject(el); }, key); setState({ tick: getState().tick + 1 }); }
export function setWrap(w: string) { updateSelObj((el) => { el.dataset.wrap = w; if (el.dataset.obj !== 'image') { el.style.float = w === 'square-l' ? 'left' : w === 'square-r' ? 'right' : ''; el.style.margin = w.startsWith('square') ? (w === 'square-l' ? '4px 12px 4px 0' : '4px 0 4px 12px') : ''; el.style.display = w === 'tb' ? 'block' : ''; el.style.position = w === 'behind' || w === 'front' ? 'relative' : ''; el.style.zIndex = w === 'behind' ? '-1' : w === 'front' ? '5' : ''; } }); }
export function setObjSize(w?: number, h?: number, lock = true) { updateSelObj((el) => { const ow = +(el.dataset.w || 100), oh = +(el.dataset.h || 100); let nw = w ?? ow, nh = h ?? oh; if (lock && w !== undefined && h === undefined) nh = (oh * nw) / ow; if (lock && h !== undefined && w === undefined) nw = (ow * nh) / oh; el.dataset.w = String(Math.round(nw)); el.dataset.h = String(Math.round(nh)); }); }
export function rotateObj(deg: number, abs = false) { updateSelObj((el) => { const cur = +(el.dataset.rot || 0); el.dataset.rot = String(abs ? deg : (cur + deg + 360) % 360); el.style.transform = `rotate(${el.dataset.rot}deg)`; }); }
export function cropObj(t: number, r: number, b: number, l: number) { updateSelObj((el) => { if (el.dataset.obj !== 'image') return; el.dataset.crop = [t, r, b, l].map((x) => Math.max(0, Math.min(0.9, x))).join(','); }); }
export function setObjData(d: Record<string, string>) { updateSelObj((el) => { Object.entries(d).forEach(([k, v]) => { if (v === '') delete el.dataset[k]; else el.dataset[k] = v; }); }); }
export function objFilter(f: string) { updateSelObj((el) => { el.dataset.filter = f; }); }
export function resetPicture() { updateSelObj((el) => { el.dataset.crop = '0,0,0,0'; el.dataset.rot = '0'; el.dataset.filter = ''; el.dataset.border = ''; }); }
export function zOrder(dir: 'front' | 'back' | 'forward' | 'backward') { updateSelObj((el) => { const z = parseInt(el.style.zIndex || '0') || 0; el.style.position = 'relative'; el.style.zIndex = String(dir === 'front' ? 10 : dir === 'back' ? -1 : dir === 'forward' ? z + 1 : z - 1); el.dataset.wrap = (parseInt(el.style.zIndex) < 0) ? 'behind' : (el.dataset.wrap === 'inline' || !el.dataset.wrap ? 'front' : el.dataset.wrap); }); }
export function alignObj(a: 'left' | 'center' | 'right') { tx(() => { const el = ed.selObj; const b = el && blockOf(el); if (b) b.style.textAlign = a; }); }
export function chartUpdate(fn: (c: ReturnType<typeof parseChart>) => void) { updateSelObj((el) => { const d: Record<string, string> = {}; Object.entries(el.dataset).forEach(([k, v]) => (d[k] = v!)); const c = parseChart(d); fn(c); Object.entries(chartToData(c)).forEach(([k, v]) => (el.dataset[k] = v)); }); }
export function groupObjects() { toast('Группировка объектов не реализована в этой версии', 'info'); }

// ================= SECTIONS / PAGE =================
let secCounter = 100;
export function sectionProps(sec: HTMLElement): SectionProps { return readSec(sec); }
export function setSectionProps(sec: HTMLElement, p: Partial<SectionProps>) { const cur = { ...readSec(sec), ...p }; const tmp = document.createElement('div'); tmp.innerHTML = `<div ${secAttrs(cur)}></div>`; const a = (tmp.firstElementChild as HTMLElement).attributes; for (const at of Array.from(a)) sec.setAttribute(at.name, at.value); if (cur.bg === undefined) sec.removeAttribute('data-bg'); }
export function pageSetup(p: Partial<SectionProps>, scope: 'section' | 'all' | 'forward' = 'section') {
  tx(() => { const secs = Array.from(ed.root!.querySelectorAll<HTMLElement>(':scope > .sec')); const cur = currentSec(); let targets = [cur!]; if (scope === 'all') targets = secs; if (scope === 'forward') { const i = secs.indexOf(cur!); targets = secs.slice(i); } targets.forEach((s) => setSectionProps(s, p)); });
}
export const PAPER: Record<string, [number, number]> = { A4: [794, 1123], Letter: [816, 1056], Legal: [816, 1344], A3: [1123, 1587], A5: [559, 794], B5: [665, 945], Executive: [696, 1008], Tabloid: [1056, 1632] };
export function setPaper(name: string) { const [w, h] = PAPER[name]; const s = currentSec(); const p = readSec(s!); pageSetup(p.orient === 'landscape' ? { w: h, h: w } : { w, h }); }
export function setOrientation(o: 'portrait' | 'landscape') { const s = currentSec(); if (!s) return; const p = readSec(s); if (p.orient === o) return; pageSetup({ orient: o, w: p.h, h: p.w, mt: p.ml, mb: p.mr, ml: p.mb, mr: p.mt }); }
export function setMargins(t: number, b: number, l: number, r: number) { pageSetup({ mt: t, mb: b, ml: l, mr: r }); }
export function insertSectionBreak() {
  tx(() => {
    const r = currentRange(); if (!r) return; const sec = secOf(r.startContainer)!; const b = blockOf(r.startContainer);
    if (!b) return; if (!r.collapsed) r.collapse(false);
    // split paragraph at caret
    document.execCommand('insertParagraph'); const nb = blockOf(selRange()!.startContainer)!;
    let anchor: HTMLElement = nb; while (anchor.parentElement && anchor.parentElement !== sec) anchor = anchor.parentElement;
    const ns = document.createElement('div'); ns.className = 'sec'; const p = readSec(sec); const np = { ...p, id: 's' + ++secCounter + Date.now() % 1000, pgStart: 0, titlePg: false };
    ns.setAttribute('data-x', '1'); sec.after(ns); setSectionProps(ns, np); ns.removeAttribute('data-x');
    sec.querySelectorAll(':scope > .hf-src').forEach((h) => ns.appendChild(h.cloneNode(true)));
    let n: Element | null = anchor; const move: Element[] = []; while (n) { if (!n.matches('.sheets,.hf-src,.pgbreak')) move.push(n); n = n.nextElementSibling; } move.forEach((x) => ns.appendChild(x));
    const f = ns.querySelector('p,li'); if (f) setCaret(f, 0);
  });
}
export function removeSectionBreak() {
  tx(() => { const sec = currentSec(); const prev = sec?.previousElementSibling as HTMLElement | null; if (!sec || !prev?.matches('.sec')) { toast('Это первый раздел: разрыва раздела перед ним нет', 'info'); return; } Array.from(sec.children).filter((c) => !c.matches('.sheets,.hf-src,.pgbreak')).forEach((c) => prev.appendChild(c)); sec.remove(); });
}
export function insertPageBreak() { tx(() => { const n = insertBlockAfterCurrent('<p class="pbp" data-style="Normal"><span class="pbk" contenteditable="false"></span></p><p data-style="Normal"><br></p>'); const nx = n?.nextElementSibling; if (nx) setCaret(nx, 0); }); }
export function insertBlankPage() { tx(() => { const n = insertBlockAfterCurrent('<p class="pbp" data-style="Normal"><span class="pbk" contenteditable="false"></span></p><p class="pbp" data-style="Normal"><span class="pbk" contenteditable="false"></span></p><p data-style="Normal"><br></p>'); const nx = n?.nextElementSibling?.nextElementSibling; if (nx) setCaret(nx, 0); }); }
export function insertCoverPage(kind = 0) {
  tx(() => { const first = ed.root!.querySelector('.sec') as HTMLElement; const ph = first.querySelector(':scope > .hf-src, :scope > .sheets'); void ph; const d = new Date().toLocaleDateString(getState().settings.lang); const a = esc(getState().props.author); const html = `<p data-style="Normal" style="margin-top:140pt"><br></p><p data-style="Title" style="text-align:${kind === 1 ? 'left' : 'center'}">${esc(getState().props.title || 'Название документа')}</p><p data-style="Subtitle" style="text-align:${kind === 1 ? 'left' : 'center'}">Подзаголовок документа</p><p data-style="Normal" style="margin-top:200pt;text-align:${kind === 1 ? 'left' : 'center'}">${a}</p><p data-style="Normal" style="text-align:${kind === 1 ? 'left' : 'center'}">${d}</p><p class="pbp" data-style="Normal"><span class="pbk" contenteditable="false"></span></p>`; const tpl = document.createElement('template'); tpl.innerHTML = html; const ref = Array.from(first.children).find((c) => !c.matches('.sheets,.hf-src,.pgbreak')); first.insertBefore(tpl.content, ref || null); });
}

// ================= HEADER / FOOTER =================
export function enterHF(kind: 'header' | 'footer') {
  const sec = currentSec(); if (!sec) return; const p = readSec(sec);
  tx(() => { for (const k of ['header', 'footer']) for (const t of ['default', ...(p.titlePg ? ['first'] : []), ...(p.evenOdd ? ['even'] : [])]) { const key = `${k}-${t}`; if (!sec.querySelector(`:scope > .hf-src[data-hf="${key}"]`)) { const d = document.createElement('div'); d.className = 'hf-src'; d.dataset.hf = key; d.hidden = true; d.contentEditable = 'false'; d.innerHTML = `<p data-style="${k === 'header' ? 'Header' : 'Footer'}"><br></p>`; sec.insertBefore(d, sec.querySelector('.sheets')?.nextSibling || sec.firstChild); } } });
  setState({ hfMode: true, hfSec: p.id, tab: 'hftools' });
  setTimeout(() => { const h = ed.root!.querySelector<HTMLElement>(`.sec[data-sid="${p.id}"] .sheet .hf.${kind}`); h?.focus(); if (h) { const r = document.createRange(); r.selectNodeContents(h); r.collapse(false); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); } }, 60);
}
export function closeHF() { setState({ hfMode: false, tab: 'home' }); ed.root?.focus(); }
export function setHFContent(kind: 'header' | 'footer', html: string) {
  tx(() => { const sec = currentSec()!; const key = `${kind}-default`; let src = sec.querySelector(`:scope > .hf-src[data-hf="${key}"]`); if (!src) { src = document.createElement('div'); src.className = 'hf-src'; (src as HTMLElement).dataset.hf = key; (src as HTMLElement).hidden = true; (src as HTMLElement).contentEditable = 'false'; sec.insertBefore(src, sec.querySelector('.sheets')?.nextSibling || sec.firstChild); } src.innerHTML = html; });
}
export function removeHF(kind: 'header' | 'footer') { tx(() => { currentSec()?.querySelectorAll(`:scope > .hf-src[data-hf^="${kind}"]`).forEach((e) => e.remove()); }); }
export function hfOption(opt: 'titlePg' | 'evenOdd', v: boolean) { pageSetup({ [opt]: v } as any); }
export function insertPageNumber(pos: 'top' | 'bottom', align: 'left' | 'center' | 'right', fmt = 'Page X') {
  const field = (i: string, r: string) => `<span class="fld" data-instr="${i}" contenteditable="false">${r}</span>`;
  const t = fmt === 'Page X of Y' ? `Страница ${field('PAGE', '1')} из ${field('NUMPAGES', '1')}` : field('PAGE', '1');
  const kind = pos === 'top' ? 'header' : 'footer'; const sec = currentSec()!; const key = `${kind}-default`;
  let existing = sec.querySelector(`:scope > .hf-src[data-hf="${key}"]`)?.innerHTML || '';
  const hasContent = existing.replace(/<[^>]+>/g, '').trim();
  tx(() => { const p = readSec(sec); void p; const html = `<p data-style="${kind === 'header' ? 'Header' : 'Footer'}" style="text-align:${align}">${t}</p>`; setHFContentRaw(sec, key, hasContent ? existing + html : html); });
}
function setHFContentRaw(sec: HTMLElement, key: string, html: string) { let src = sec.querySelector(`:scope > .hf-src[data-hf="${key}"]`) as HTMLElement | null; if (!src) { src = document.createElement('div'); src.className = 'hf-src'; src.dataset.hf = key; src.hidden = true; src.contentEditable = 'false'; sec.insertBefore(src, sec.querySelector('.sheets')?.nextSibling || sec.firstChild); } src.innerHTML = html; }
export const HF_TEMPLATES = [
  { name: 'Blank', html: '<p><br></p>' }, { name: 'Blank (Three Columns)', html: '<p style="display:flex;justify-content:space-between"><span>[Left]</span><span>[Center]</span><span>[Right]</span></p>' },
  { name: 'Title centered', html: '<p style="text-align:center">[Заголовок документа]</p>' }, { name: 'Author + Date', html: '<p style="text-align:right">{AUTHOR} — {DATE}</p>' },
];
export function applyHFTemplate(kind: 'header' | 'footer', i: number) { const st = kind === 'header' ? 'Header' : 'Footer'; const sec = currentSec()!; const f = (ins: string, r: string) => `<span class="fld" data-instr="${ins}" contenteditable="false">${r}</span>`; const html = HF_TEMPLATES[i].html.replace(/^<p/, `<p data-style="${st}"`).replace('{AUTHOR}', esc(getState().props.author)).replace('{DATE}', f('DATE', new Date().toLocaleDateString())); tx(() => setHFContentRaw(sec, `${kind}-default`, html)); }
export function setWatermark(text: string) { tx(() => { const s = currentSec(); if (!s) return; if (text) s.dataset.wm = text; else delete s.dataset.wm; }); }
export function setPageBorder(spec: string) { tx(() => { ed.root!.querySelectorAll<HTMLElement>(':scope > .sec').forEach((s) => { if (spec) s.dataset.pb = spec; else delete s.dataset.pb; }); }); }

// ================= REFERENCES =================
export function headingLevel(el: HTMLElement): number { const m = (el.dataset.style || '').match(/^Heading(\d)$/); return m ? +m[1] : el.tagName.match(/^H([1-6])$/) ? +el.tagName[1] : 0; }
export function headings(): { el: HTMLElement; level: number; text: string }[] { return Array.from(ed.root?.querySelectorAll<HTMLElement>('.sec p,.sec h1,.sec h2,.sec h3,.sec li') || []).filter((e) => !e.closest('.bfield,.hf-src,.note-src,.sheets')).map((el) => ({ el, level: headingLevel(el), text: (el.textContent || '').replace(/\u200b/g, '').trim() })).filter((h) => h.level > 0 && h.text); }
let tocN = 1;
function ensureBookmark(el: HTMLElement, prefix: string): string { let bm = el.querySelector<HTMLElement>(':scope > .bm[data-bm^="_"]'); if (bm) return bm.dataset.bm!; const name = `${prefix}${Date.now() % 1e8}${tocN++}`; bm = document.createElement('span'); bm.className = 'bm'; bm.dataset.bm = name; bm.dataset.bid = String(Math.floor(Math.random() * 1e6)); while (el.firstChild) bm.appendChild(el.firstChild); el.appendChild(bm); return name; }
export function buildTocEntries(maxLevel: number, links = true): string {
  const hs = headings().filter((h) => h.level <= maxLevel);
  if (!hs.length) return `<p data-style="TOC1">Нет заголовков для оглавления. Примените стили Heading 1–${maxLevel} к заголовкам.</p>`;
  return hs.map((h) => { const bm = ensureBookmark(h.el, '_Toc'); const pg = pageOfElement(h.el); return `<p data-style="TOC${Math.min(3, h.level)}" style="margin-left:${(h.level - 1) * 20}px"><a href="#${bm}">${esc(h.text)}</a><span class="tl"></span><span class="pn">${pg ? pg.label : '1'}</span></p>`; }).join('').replace(/<a href="([^"]+)">(.*?)<\/a>/g, links ? '<a href="$1">$2</a>' : '$2');
}
export function insertTOC(maxLevel = 3, title = true) {
  tx(() => { const entries = buildTocEntries(maxLevel); const html = `${title ? '<p data-style="TOCHeading">Содержание</p>' : ''}<div class="bfield" data-kind="toc" data-instr="TOC \\o &quot;1-${maxLevel}&quot; \\h \\z \\u" data-lv="${maxLevel}" contenteditable="false">${entries}</div><p data-style="Normal"><br></p>`; insertBlockAfterCurrent(html); });
  setTimeout(() => updateTOC(), 400);
}
export function updateTOC(pagesOnly = false) {
  void pagesOnly; const fields = ed.root?.querySelectorAll<HTMLElement>('.bfield[data-kind="toc"]'); if (!fields?.length) return false;
  tx(() => { fields.forEach((f) => { f.innerHTML = buildTocEntries(+(f.dataset.lv || 3)); }); });
  setTimeout(() => { fields.forEach((f) => { f.querySelectorAll<HTMLElement>('a[href^="#"]').forEach((a) => { const bm = ed.root!.querySelector<HTMLElement>(`.bm[data-bm="${CSS.escape(a.getAttribute('href')!.slice(1))}"]`); const pn = a.parentElement?.querySelector('.pn'); const pg = bm && pageOfElement(bm); if (pn && pg) pn.textContent = pg.label; }); }); }, 120);
  return true;
}
export function removeTOC() { tx(() => { ed.root?.querySelectorAll('.bfield[data-kind="toc"]').forEach((f) => { f.previousElementSibling?.matches('[data-style="TOCHeading"]') && f.previousElementSibling.remove(); f.remove(); }); }); }
export function insertNote(kind: 'fn' | 'en') {
  tx(() => { const id = (kind === 'fn' ? 'f' : 'e') + Date.now().toString(36); const n = insertHtmlAtCaret(`<sup class="fnref" data-fn="${id}" data-kind="${kind}" contenteditable="false">*</sup>`); void n; const src = document.createElement('div'); src.className = 'note-src'; src.dataset.fn = id; src.dataset.kind = kind; src.hidden = true; src.contentEditable = 'false'; src.innerHTML = '<p data-style="FootnoteText"><br></p>'; ed.root!.appendChild(src); renumberNotes(); setState({ notesPane: true }); setTimeout(() => document.querySelector<HTMLElement>(`[data-note-edit="${id}"]`)?.focus(), 80); });
}
export function nextNote(dir: 1 | -1 = 1) { const refs = Array.from(ed.root!.querySelectorAll<HTMLElement>('.fnref')).filter((r) => !r.closest('.note-src')); if (!refs.length) { toast('В документе нет сносок', 'info'); return; } const r = selRange(); let i = dir > 0 ? refs.findIndex((x) => !r || (x.compareDocumentPosition(r.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING) === 0 && x !== r.startContainer) : -1; if (dir < 0) { for (let k = refs.length - 1; k >= 0; k--) if (r && (refs[k].compareDocumentPosition(r.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING)) { i = k; break; } if (i < 0) i = refs.length - 1; } else if (i < 0) i = 0; refs[i].scrollIntoView({ block: 'center' }); const nr = document.createRange(); nr.setStartAfter(refs[i]); nr.collapse(true); const s = getSelection()!; s.removeAllRanges(); s.addRange(nr); }
export function updateFields() {
  tx(() => { const counters: Record<string, number> = {}; ed.root!.querySelectorAll<HTMLElement>('.sec .fld').forEach((f) => { if (f.closest('.sheets,.hf-src')) return; const ins = (f.dataset.instr || '').trim(); const m = ins.match(/^SEQ\s+(\w+)/i); if (m) { counters[m[1]] = (counters[m[1]] || 0) + 1; f.textContent = String(counters[m[1]]); } else if (/^DATE/i.test(ins)) f.textContent = new Date().toLocaleDateString(); else if (/^AUTHOR/i.test(ins)) f.textContent = getState().props.author; else if (/^TITLE/i.test(ins)) f.textContent = getState().props.title; }); });
  updateTOC(); updateTOF(); updateBibliography(); updateIndex();
}
export function insertCaption(label: string, text: string, pos: 'above' | 'below' = 'below') {
  tx(() => { const sel = ed.selObj; const html = `<p data-style="Caption">${esc(label)} <span class="fld" data-instr="SEQ ${esc(label)} \\* ARABIC" contenteditable="false">1</span>${text ? '. ' + esc(text) : ''}</p>`; const b = sel ? blockOf(sel) : blockOf(currentRange()?.startContainer || null); const tbl = !sel ? (currentRange() && cellOf()?.closest('table')) : null; const ref: HTMLElement | null = (tbl as HTMLElement) || b; const tpl = document.createElement('template'); tpl.innerHTML = html; if (ref) { if (pos === 'above') ref.before(tpl.content); else ref.after(tpl.content); } else currentSec()!.appendChild(tpl.content); });
  updateFields();
}
export function captionsOf(label: string) { return Array.from(ed.root!.querySelectorAll<HTMLElement>('p[data-style="Caption"]')).filter((p) => p.textContent!.trim().startsWith(label)); }
export function insertTOF(label = 'Figure') { tx(() => { const html = `<p data-style="TOCHeading">Список иллюстраций</p><div class="bfield" data-kind="tof" data-label="${label}" data-instr="TOC \\h \\z \\c &quot;${label}&quot;" contenteditable="false">${buildTOF(label)}</div><p data-style="Normal"><br></p>`; insertBlockAfterCurrent(html); }); }
function buildTOF(label: string) { const caps = captionsOf(label); if (!caps.length) return `<p data-style="TOC1">Нет подписей «${esc(label)}».</p>`; return caps.map((c) => { const bm = ensureBookmark(c, '_Toc'); const pg = pageOfElement(c); return `<p data-style="TOC1"><a href="#${bm}">${esc(c.textContent!.replace(/\u200b/g, '').trim())}</a><span class="tl"></span><span class="pn">${pg?.label || '1'}</span></p>`; }).join(''); }
export function updateTOF() { const f = ed.root?.querySelectorAll<HTMLElement>('.bfield[data-kind="tof"]'); if (!f?.length) return; f.forEach((x) => { x.innerHTML = buildTOF(x.dataset.label || 'Figure'); }); commit(); }
export function addBookmark(name: string) {
  if (!/^[A-Za-z_\u0400-\u04FF][\w\u0400-\u04FF]{0,39}$/.test(name)) { toast('Имя закладки: буквы, цифры, «_», начинается с буквы, до 40 символов', 'err'); return false; }
  if (ed.root!.querySelector(`.bm[data-bm="${CSS.escape(name)}"]`)) { toast('Закладка с таким именем уже существует', 'err'); return false; }
  tx(() => { const r = selRange()!; const id = String(Math.floor(Math.random() * 1e6)); if (r.collapsed) { insertHtmlAtCaret(`<span class="bm" data-bm="${esc(name)}" data-bid="${id}">\u200b</span>`); return; } const rr = r.cloneRange(); textNodesIn(rr).forEach((t) => { const s = document.createElement('span'); s.className = 'bm'; s.dataset.bm = name; s.dataset.bid = id; t.parentNode!.insertBefore(s, t); s.appendChild(t); }); }); return true;
}
export function deleteBookmark(name: string) { tx(() => { ed.root!.querySelectorAll<HTMLElement>(`.bm[data-bm="${CSS.escape(name)}"]`).forEach((b) => b.replaceWith(...Array.from(b.childNodes))); }); }
export const bookmarks = () => Array.from(new Set(Array.from(ed.root?.querySelectorAll<HTMLElement>('.bm') || []).map((b) => b.dataset.bm!).filter((n) => n && !n.startsWith('_')))).sort();
export function insertLink(url: string, text?: string) {
  if (!/^(https?:\/\/|mailto:|#)/i.test(url)) { toast('Адрес должен начинаться с http://, https://, mailto: или #', 'err'); return false; }
  tx(() => { const r = currentRange(); if (r && !r.collapsed && !text) { document.execCommand('createLink', false, url); } else insertHtmlAtCaret(`<a href="${esc(url)}">${esc(text || url)}</a>`); }); return true;
}
export function removeLink() { tx(() => document.execCommand('unlink')); }
export function crossRefTargets(kind: string): { label: string; el: HTMLElement }[] {
  if (kind === 'Heading') return headings().map((h) => ({ label: h.text, el: h.el })); if (kind === 'Bookmark') return Array.from(ed.root!.querySelectorAll<HTMLElement>('.bm')).filter((b) => !b.dataset.bm!.startsWith('_')).map((b) => ({ label: b.dataset.bm!, el: b }));
  return captionsOf(kind).map((c) => ({ label: c.textContent!.trim(), el: c }));
}
export function insertCrossRef(kind: string, idx: number, what: 'text' | 'page') {
  const t = crossRefTargets(kind)[idx]; if (!t) { toast('Элемент для ссылки не выбран', 'err'); return; }
  tx(() => { const name = t.el.classList.contains('bm') ? t.el.dataset.bm! : ensureBookmark(t.el, '_Ref'); const pg = pageOfElement(t.el); insertHtmlAtCaret(`<a href="#${name}">${esc(what === 'page' ? 'стр. ' + (pg?.label || '1') : kind === 'Bookmark' ? t.el.textContent!.replace(/\u200b/g, '') || t.label : t.label)}</a>`); });
}
export function insertField(instr: string) { const w = instr.split(/\s+/)[0].toUpperCase(); const st = getState(); const res = w === 'PAGE' ? '1' : w === 'NUMPAGES' ? String(st.stats.pages) : w === 'DATE' ? new Date().toLocaleDateString() : w === 'TIME' ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : w === 'AUTHOR' ? st.props.author : w === 'TITLE' ? st.props.title || '—' : w === 'FILENAME' ? st.doc.name : w === 'NUMWORDS' ? String(st.stats.words) : instr; tx(() => insertHtmlAtCaret(`<span class="fld" data-instr="${esc(instr)}" contenteditable="false">${esc(res)}</span>`)); }
export function insertText(t: string) { tx(() => { document.execCommand('insertText', false, t); }); }
export function dropCap() { tx(() => { const b = blockOf(currentRange()?.startContainer || null); if (!b) return; const ex = b.querySelector('.dropcap'); if (ex) { ex.replaceWith(...Array.from(ex.childNodes)); return; } const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); const t = w.nextNode() as Text | null; if (!t || !t.data.trim()) return; const ch = t.data[0]; const sp = document.createElement('span'); sp.className = 'dropcap'; sp.style.cssText = 'float:left;font-size:3.4em;line-height:.8;padding:4px 6px 0 0;font-weight:700'; sp.textContent = ch; t.data = t.data.slice(1); t.parentNode!.insertBefore(sp, t); }); }
export function insertSignatureLine() { tx(() => { insertBlockAfterCurrent(`<p data-style="Normal" style="margin-top:36pt">X_____________________________</p><p data-style="Normal">${esc(getState().props.author)}</p>`); }); }
export function insertDateTime(fmt: string, auto: boolean) { const d = new Date(); const text = fmt === 'long' ? d.toLocaleDateString(getState().settings.lang, { year: 'numeric', month: 'long', day: 'numeric' }) : fmt === 'time' ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : fmt === 'iso' ? d.toISOString().slice(0, 10) : d.toLocaleDateString(getState().settings.lang); if (auto) tx(() => insertHtmlAtCaret(`<span class="fld" data-instr="DATE" contenteditable="false">${esc(text)}</span>`)); else insertText(text); }

// citations / bibliography
export interface Source { id: string; type: string; author: string; title: string; year: string; publisher: string; url?: string }
export function formatCitation(s: Source, style: string): string { const last = s.author.split(/[ ,]+/)[0] || s.author; return style === 'MLA' ? `(${last})` : style === 'IEEE' ? `[${(getState().sources.findIndex((x) => x.id === s.id) + 1) || 1}]` : style === 'Chicago' ? `(${last} ${s.year})` : style === 'ГОСТ' ? `[${last}, ${s.year}]` : `(${last}, ${s.year})`; }
export function formatBib(s: Source, style: string, n: number): string { if (style === 'MLA') return `${s.author}. ${s.title}. ${s.publisher}, ${s.year}.`; if (style === 'IEEE') return `[${n}] ${s.author}, "${s.title}," ${s.publisher}, ${s.year}.`; if (style === 'Chicago') return `${s.author}. ${s.title}. ${s.publisher}, ${s.year}.`; if (style === 'ГОСТ') return `${s.author} ${s.title}. — ${s.publisher}, ${s.year}.`; return `${s.author} (${s.year}). ${s.title}. ${s.publisher}.`; }
export function insertCitation(id: string) { const s = getState().sources.find((x: Source) => x.id === id); if (!s) return; tx(() => insertHtmlAtCaret(`<span class="fld" data-instr="CITATION ${esc(id)}" contenteditable="false">${esc(formatCitation(s, getState().citeStyle))}</span>`)); }
export function insertBibliography(title = 'Библиография') { tx(() => insertBlockAfterCurrent(`<p data-style="TOCHeading">${esc(title)}</p><div class="bfield" data-kind="bibliography" data-instr="BIBLIOGRAPHY" contenteditable="false">${buildBib()}</div><p data-style="Normal"><br></p>`)); }
function buildBib() { const used = Array.from(new Set(Array.from(ed.root!.querySelectorAll<HTMLElement>('.fld[data-instr^="CITATION"]')).map((f) => f.dataset.instr!.split(/\s+/)[1]))); const src: Source[] = getState().sources.filter((s: Source) => used.includes(s.id)); const list = src.length ? src : getState().sources; if (!list.length) return '<p data-style="Bibliography">Нет источников. Добавьте источники в Manage Sources.</p>'; return [...list].sort((a: Source, b: Source) => a.author.localeCompare(b.author)).map((s: Source, i: number) => `<p data-style="Bibliography">${esc(formatBib(s, getState().citeStyle, i + 1))}</p>`).join(''); }
export function updateBibliography() { const f = ed.root?.querySelectorAll<HTMLElement>('.bfield[data-kind="bibliography"]'); const cits = ed.root?.querySelectorAll<HTMLElement>('.fld[data-instr^="CITATION"]'); if (cits) cits.forEach((c) => { const s = getState().sources.find((x: Source) => x.id === c.dataset.instr!.split(/\s+/)[1]); if (s) c.textContent = formatCitation(s, getState().citeStyle); }); if (f?.length) f.forEach((x) => (x.innerHTML = buildBib())); }
// index
export function markIndexEntry(text?: string) { const t = text || selRange()?.toString().trim(); if (!t) { toast('Выделите слово для пометки в указателе', 'info'); return; } tx(() => { const r = selRange()!; r.collapse(false); insertHtmlAtCaret(`<span class="xe" data-xe="${esc(t)}" contenteditable="false" title="Index entry: ${esc(t)}"></span>`); }); }
function buildIndex() { const m = new Map<string, string[]>(); ed.root!.querySelectorAll<HTMLElement>('.xe').forEach((x) => { const t = x.dataset.xe!; const pg = pageOfElement(x)?.label || '1'; const a = m.get(t) || []; if (!a.includes(pg)) a.push(pg); m.set(t, a); }); if (!m.size) return '<p data-style="Normal">Нет пометок. Используйте Mark Entry.</p>'; return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([t, p]) => `<p data-style="Normal">${esc(t)}, ${p.join(', ')}</p>`).join(''); }
export function insertIndex() { tx(() => insertBlockAfterCurrent(`<p data-style="TOCHeading">Предметный указатель</p><div class="bfield" data-kind="index" data-instr="INDEX \\h &quot;A&quot; \\c &quot;1&quot;" contenteditable="false">${buildIndex()}</div><p data-style="Normal"><br></p>`)); }
export function updateIndex() { ed.root?.querySelectorAll<HTMLElement>('.bfield[data-kind="index"]').forEach((f) => (f.innerHTML = buildIndex())); }

// ================= REVIEW =================
export function addComment(text: string, parent?: string) {
  const st = getState();
  if (parent) { const c: CommentData = { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 99), author: st.settings.author, initials: st.settings.initials, date: new Date().toISOString(), text, resolved: false, parent }; setState({ comments: [...st.comments, c] }); commit(); return c.id; }
  let id = ''; tx(() => {
    let r = selRange() || currentRange(); if (!r) { toast('Поместите курсор или выделите текст для комментария', 'info'); return; }
    if (r.collapsed) { const sel = getSelection()!; (sel as any).modify('move', 'backward', 'word'); (sel as any).modify('extend', 'forward', 'word'); r = sel.getRangeAt(0); if (r.collapsed) { insertHtmlAtCaret('\u200b'); r = selRange()!; r.setStart(r.startContainer, Math.max(0, r.startOffset - 1)); } }
    id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 99); const rr = r.cloneRange();
    textNodesIn(rr).forEach((t) => { const s = document.createElement('span'); s.className = 'cmt'; s.dataset.cid = id; t.parentNode!.insertBefore(s, t); s.appendChild(t); });
    const c: CommentData = { id, author: st.settings.author, initials: st.settings.initials, date: new Date().toISOString(), text, resolved: false };
    setState({ comments: [...getState().comments, c], commentsPane: true });
  }); return id;
}
export function deleteComment(id: string) { tx(() => { const all = getState().comments.filter((c) => c.id !== id && c.parent !== id); ed.root!.querySelectorAll<HTMLElement>(`.cmt[data-cid="${id}"]`).forEach((s) => s.replaceWith(...Array.from(s.childNodes))); setState({ comments: all }); }); }
export function resolveComment(id: string, v: boolean) { setState({ comments: getState().comments.map((c) => (c.id === id ? { ...c, resolved: v } : c)) }); commit(); }
export function selectComment(id: string) { ed.root?.querySelectorAll('.cmt-active').forEach((e) => e.classList.remove('cmt-active')); const spans = ed.root?.querySelectorAll<HTMLElement>(`.cmt[data-cid="${id}"]`); if (!spans?.length) return; spans.forEach((s) => s.classList.add('cmt-active')); spans[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); }
export function visibleComments(): CommentData[] { const ids = new Set(Array.from(ed.root?.querySelectorAll<HTMLElement>('.cmt') || []).map((s) => s.dataset.cid)); return getState().comments.filter((c) => ids.has(c.id) || (c.parent && ids.has(c.parent))); }
export function revisions(): HTMLElement[] { return Array.from(ed.root?.querySelectorAll<HTMLElement>('ins.rev,del.rev') || []).filter((e) => !e.closest('.hf-src,.sheets')); }
export function resolveRev(el: HTMLElement, accept: boolean) { const keep = (el.tagName === 'INS') === accept; if (keep) el.replaceWith(...Array.from(el.childNodes)); else el.remove(); }
export function acceptReject(accept: boolean, scope: 'one' | 'all' | 'sel') {
  tx(() => { let list: HTMLElement[]; const r = selRange(); if (scope === 'all') list = revisions(); else if (scope === 'sel' && r && !r.collapsed) list = revisions().filter((x) => r.intersectsNode(x)); else { const cur = r && (((r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as Element).closest('ins.rev,del.rev') as HTMLElement | null); list = cur ? [cur] : (() => { const nx = nextRev(1); return nx ? [nx] : []; })(); }
    if (!list.length) { toast('Нет исправлений для обработки', 'info'); return; } list.forEach((x) => resolveRev(x, accept)); toast(`${accept ? 'Принято' : 'Отклонено'} исправлений: ${list.length}`, 'ok'); });
}
function nextRev(dir: 1 | -1): HTMLElement | null { const all = revisions(); if (!all.length) return null; const r = selRange(); if (!r) return dir > 0 ? all[0] : all[all.length - 1]; if (dir > 0) return all.find((x) => (x.compareDocumentPosition(r.endContainer) & Node.DOCUMENT_POSITION_PRECEDING) === 0 && !x.contains(r.endContainer) ? false : (r.comparePoint(x, 0) > 0)) || all.find((x) => r.comparePoint(x, 0) > 0) || all[0]; for (let i = all.length - 1; i >= 0; i--) if (r.comparePoint(all[i], 0) < 0) return all[i]; return all[all.length - 1]; }
export function gotoRev(dir: 1 | -1) { const x = nextRev(dir); if (!x) { toast('В документе нет исправлений', 'info'); return; } x.scrollIntoView({ block: 'center', behavior: 'smooth' }); const r = document.createRange(); r.selectNodeContents(x); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); }
export function gotoComment(dir: 1 | -1) { const cs = visibleComments().filter((c) => !c.parent); if (!cs.length) { toast('В документе нет комментариев', 'info'); return; } const spans = cs.map((c) => ed.root!.querySelector<HTMLElement>(`.cmt[data-cid="${c.id}"]`)!); const r = selRange(); let i = 0; if (r) { const idx = spans.findIndex((s) => r.comparePoint(s, 0) > 0); i = dir > 0 ? (idx < 0 ? 0 : idx) : (() => { for (let k = spans.length - 1; k >= 0; k--) if (r.comparePoint(spans[k], 0) < 0) return k; return spans.length - 1; })(); } selectComment(cs[i].id); setState({ commentsPane: true }); }
export function changeAuthorFor(): string { return getState().settings.author; }
export function compareWith(otherHtml: string, combine = false) {
  // paragraph-level LCS diff against another document's text; produces tracked ins/del in current document
  const cur = Array.from(ed.root!.querySelectorAll<HTMLElement>('.sec > p')).filter((p) => !p.closest('.hf-src,.note-src')); const tmp = document.createElement('div'); tmp.innerHTML = otherHtml; const oth = Array.from(tmp.querySelectorAll<HTMLElement>('.sec > p'));
  const A = cur.map((p) => (p.textContent || '').trim()), B = oth.map((p) => (p.textContent || '').trim()); const n = A.length, m = B.length; const L: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0, j = 0, changes = 0; const author = combine ? 'Combined' : getState().settings.author;
  tx(() => { while (i < n || j < m) { if (i < n && j < m && A[i] === B[j]) { i++; j++; } else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { const p = document.createElement('p'); p.dataset.style = oth[j].dataset.style || 'Normal'; const ins = revElement('ins', author); ins.textContent = B[j]; p.appendChild(ins); (cur[i] || cur[n - 1]).before(p); if (!cur[i]) cur[n - 1].after(p); j++; changes++; } else { const p = cur[i]; const d = revElement('del', author); while (p.firstChild) d.appendChild(p.firstChild); p.appendChild(d); i++; changes++; } } });
  toast(changes ? `Сравнение завершено: найдено различий — ${changes} (показаны как исправления)` : 'Документы идентичны', changes ? 'ok' : 'info');
}

// ================= FIND / REPLACE =================
export interface Hit { range: Range }
let hits: Range[] = [];
export function buildRegex(): RegExp | null {
  const f = getState().find; if (!f.q) return null; let src = f.regex ? f.q : f.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (f.whole) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  try { return new RegExp(src, 'gu' + (f.matchCase ? '' : 'i')); } catch { return null; }
}
export function findAll(): Range[] {
  const re = buildRegex(); const out: Range[] = []; if (!re || !ed.root) return out;
  const w = document.createTreeWalker(ed.root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('.sheets,.hf-src,.note-src,.obj,.pgsp') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const groups = new Map<Element, Text[]>(); let n: Node | null; while ((n = w.nextNode())) { const b = blockOf(n) || (n.parentElement as Element); const a = groups.get(b) || []; a.push(n as Text); groups.set(b, a); }
  groups.forEach((nodes) => { const text = nodes.map((x) => x.data).join(''); re.lastIndex = 0; let m: RegExpExecArray | null; while ((m = re.exec(text))) { if (!m[0].length) { re.lastIndex++; continue; } let pos = 0, s: [Text, number] | null = null, e: [Text, number] | null = null; const st = m.index, en = m.index + m[0].length; for (const t of nodes) { if (!s && st < pos + t.length) s = [t, st - pos]; if (en <= pos + t.length) { e = [t, en - pos]; break; } pos += t.length; } if (s && e) { const r = document.createRange(); r.setStart(s[0], s[1]); r.setEnd(e[0], e[1]); out.push(r); } } });
  return out;
}
export function refreshFind(): number {
  hits = findAll(); const H = (window as any).Highlight; const cssH = (CSS as any).highlights; if (cssH && H) { cssH.delete('find'); cssH.delete('findcur'); if (hits.length) cssH.set('find', new H(...hits)); }
  const f = getState().find; const idx = hits.length ? Math.min(f.idx < 0 ? -1 : f.idx, hits.length - 1) : -1; setState({ find: { ...f, count: hits.length, idx } }); return hits.length;
}
export function clearFind() { const cssH = (CSS as any).highlights; cssH?.delete('find'); cssH?.delete('findcur'); hits = []; setState({ find: { ...getState().find, count: 0, idx: -1 } }); }
export function findStep(dir: 1 | -1) {
  if (!getState().find.q) { toast('Введите текст для поиска', 'info'); return false; } refreshFind(); if (!hits.length) { toast('Совпадений не найдено', 'info'); return false; }
  const r = currentRange(); let i = -1; if (r) { if (dir > 0) i = hits.findIndex((h) => h.compareBoundaryPoints(Range.START_TO_START, r) > 0 || (h.compareBoundaryPoints(Range.START_TO_START, r) === 0 && !r.collapsed && false)); else { for (let k = hits.length - 1; k >= 0; k--) if (hits[k].compareBoundaryPoints(Range.START_TO_START, r) < 0) { i = k; break; } if (i < 0) i = hits.length - 1; } if (dir > 0 && i < 0) i = 0; } else i = dir > 0 ? 0 : hits.length - 1;
  const h = hits[i]; const s = getSelection()!; s.removeAllRanges(); s.addRange(h.cloneRange()); ed.lastRange = h.cloneRange(); (h.startContainer.parentElement as HTMLElement)?.scrollIntoView({ block: 'center' }); const cssH = (CSS as any).highlights; const HH = (window as any).Highlight; if (cssH && HH) cssH.set('findcur', new HH(h)); setState({ find: { ...getState().find, idx: i, count: hits.length } }); return true;
}
function replaceRange(r: Range, text: string) {
  if (getState().track) { const rr = r.cloneRange(); const end = rr.cloneRange(); end.collapse(false); trackedDelete(rr); if (text) { const ins = revElement('ins', getState().settings.author); ins.textContent = text; end.insertNode(ins); } return; }
  r.deleteContents(); if (text) { const t = document.createTextNode(text); r.insertNode(t); }
}
export function replaceOne() {
  const f = getState().find; const r = selRange(); refreshFind(); if (!hits.length) { toast('Совпадений не найдено', 'info'); return; }
  const cur = r && hits.find((h) => h.compareBoundaryPoints(Range.START_TO_START, r) === 0 && h.compareBoundaryPoints(Range.END_TO_END, r) === 0);
  if (!cur) { findStep(1); return; }
  tx(() => { replaceRange(cur, getState().find.rep); }); void f; refreshFind(); findStep(1);
}
export function replaceAll() {
  const q = getState().find.q; if (!q) { toast('Введите текст для поиска', 'info'); return 0; }
  const list = findAll(); if (!list.length) { toast('Совпадений не найдено', 'info'); return 0; }
  const rep = getState().find.rep; const re = buildRegex();
  tx(() => { for (let i = list.length - 1; i >= 0; i--) { const t = getState().find.regex && re ? list[i].toString().replace(new RegExp(re.source, re.flags.replace('g', '')), rep) : rep; replaceRange(list[i], t); } });
  toast(`Заменено совпадений: ${list.length}`, 'ok'); clearFind(); return list.length;
}
export function selectAllMatches() { refreshFind(); if (!hits.length) return; toast(`Выделено совпадений: ${hits.length} (подсвечены)`, 'info'); }

// ================= misc =================
export function goToPage(n: number) { const p = ed.layout?.pages[n - 1]; if (!p) { toast('Нет такой страницы', 'err'); return; } p.el?.scrollIntoView({ block: 'start', behavior: 'smooth' }); const first = p.sec.querySelector('p,li'); if (first) setCaret(first, 0); }
export function applyWordBackground(c: string) { tx(() => { ed.root!.querySelectorAll<HTMLElement>(':scope > .sec').forEach((s) => { if (c) s.dataset.bg = c; else delete s.dataset.bg; }); }); }
export function insertContentControl(kind: string) {
  const id = Math.floor(Math.random() * 1e6); const base = (inner: string, _ph = '') => `<span class="cc" data-cc="${kind}" data-ccid="${id}" title="${kind}">${inner}</span>`;
  const html = kind === 'checkbox' ? `<span class="cc" data-cc="checkbox" data-ccid="${id}" contenteditable="false" onclick="">☐</span>` : kind === 'date' ? base(new Date().toLocaleDateString()) : kind === 'dropdown' || kind === 'combo' ? base('Выберите элемент') : kind === 'picture' ? base('[Изображение]') : base(kind === 'text' ? 'Введите текст' : 'Введите форматированный текст');
  tx(() => insertHtmlAtCaret(html));
}
export function toggleCheckbox(el: HTMLElement) { tx(() => { el.textContent = el.textContent === '☐' ? '☒' : '☐'; }); }
export { goToBookmark, focusEditor, pushUndo };
