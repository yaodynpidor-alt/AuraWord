import { useEffect, useRef, useState, type ReactNode } from "react";
import { FIELDS, fieldSpan, stripPageNumFields } from "./fields";
import { Icon } from "./icons";
import { Big, BigSplit, Chev, ChevIcon, ColorGrid, DropSq, Group, MenuItem, MenuSep, Pop, saveFeedbackLocally, Sep, SmallRow, Spin, Split, Sq, TextIcon } from "./ui";
import { FONTS, SIZES, STYLES, STYLE_GROUPS, stylePreview } from "./useEditor";
import { esc } from "./useEditor";
import { linkHref, safeUrl } from "./sanitize";
import { SADesign, SAFormat } from "./smartart/ui";
import { WORDART } from "./smartart/model";
import { CM, PAGE_CM, type AppCtx, type PageSize } from "./types";
import { fontDialog, openParagraphDialog } from "./dialogs";
import { ShapeGallery, ShapeFormat } from "./shapes/ShapeUI";
import { PRESETS, eqSpan } from "./math/equation";
import { buildCellGrid, deleteLogicalColumns, deleteLogicalRows, insertLogicalColumns, insertLogicalRow } from "./tableGrid";
import { STYLE_SETS, designStore } from "./designThemes";
import { COLOR_THEMES } from "./fonts";
import { CONTROL_META } from "./developer";
import { UI_LANG_OPTIONS, dictStateLabel, t, tr } from "./i18n";
export { openParagraphDialog };

/* ============ helpers ============ */
export const tableHTML = (r: number, c: number) =>
  `<table class="wt"><tbody>${Array.from({ length: r }, () => `<tr>${Array.from({ length: c }, () => "<td><br></td>").join("")}</tr>`).join("")}</tbody></table><p><br></p>`;

export function currentCell(): HTMLTableCellElement | null {
  const s = window.getSelection();
  const n = s?.anchorNode;
  const el = n ? (n.nodeType === 3 ? n.parentElement : (n as HTMLElement)) : null;
  const fromSel = el?.closest("td,th") as HTMLTableCellElement | null;
  if (fromSel) return fromSel;
  return document.querySelector<HTMLTableCellElement>("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel");
}

export function cellsOfSelection(): HTMLTableCellElement[] {
  const marked = Array.from(document.querySelectorAll<HTMLTableCellElement>("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel"));
  if (marked.length) return marked;
  const s = window.getSelection();
  const cur = currentCell();
  if (!s || !s.rangeCount || !cur) return cur ? [cur] : [];
  const r = s.getRangeAt(0);
  const t = cur.closest("table")!;
  const cs = Array.from(t.querySelectorAll<HTMLTableCellElement>("td,th")).filter((x) => r.intersectsNode(x));
  return cs.length ? cs : [cur];
}

export function toggleTableOpt(table: HTMLTableElement, cls: string) {
  table.classList.toggle(cls);
  if (!table.classList.contains("wt")) table.classList.add("wt");
}

export function tableOp(c: AppCtx, op: string) {
  c.ed.restore();
  const cell = currentCell();
  if (!cell) return c.toast("Поставьте курсор в ячейку таблицы");
  const row = cell.parentElement as HTMLTableRowElement;
  const table = cell.closest("table") as HTMLTableElement;
  const anchorCells = (() => {
    const sel = cellsOfSelection().filter((x) => table.contains(x));
    return sel.length ? sel : [cell];
  })();
  const focusCell = (el: HTMLTableCellElement | null) => {
    if (!el) return;
    const s = window.getSelection();
    if (!s) return;
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(true);
    s.removeAllRanges();
    s.addRange(r);
  };
  const setStylePreset = (preset: "" | "none" | "banded" | "modern" | "emerald" | "amber" | "slate" | "indigo") => {
    const opts = Array.from(table.classList).filter((k) => k.startsWith("opt-"));
    table.className = ["wt", preset, ...opts].filter(Boolean).join(" ");
  };
  switch (op) {
    case "rowAbove":
      focusCell(insertLogicalRow(table, anchorCells, "above"));
      break;
    case "rowBelow":
      focusCell(insertLogicalRow(table, anchorCells, "below"));
      break;
    case "colLeft":
      focusCell(insertLogicalColumns(table, anchorCells, "left"));
      break;
    case "colRight":
      focusCell(insertLogicalColumns(table, anchorCells, "right"));
      break;
    case "delRow":
      deleteLogicalRows(table, anchorCells);
      break;
    case "delCol":
      deleteLogicalColumns(table, anchorCells);
      break;
    case "delTable":
      table.remove();
      break;
    case "merge": {
      const sel = cellsOfSelection();
      const grid = buildCellGrid(table);
      if (sel.length > 1) {
        const coords = sel.map((x) => grid.byCell.get(x)).filter((p): p is NonNullable<typeof p> => !!p);
        if (!coords.length) break;
        let minR = Math.min(...coords.map((p) => p.r0));
        let maxR = Math.max(...coords.map((p) => p.r1));
        let minC = Math.min(...coords.map((p) => p.c0));
        let maxC = Math.max(...coords.map((p) => p.c1));
        // Expand bounding box until all overlapping merged cells are cleanly contained
        let expanded = true;
        const included = new Set<HTMLTableCellElement>();
        while (expanded) {
          expanded = false;
          for (const [el, p] of grid.byCell.entries()) {
            const overlaps = p.r0 <= maxR && p.r1 >= minR && p.c0 <= maxC && p.c1 >= minC;
            if (overlaps && !included.has(el)) {
              included.add(el);
              if (p.r0 < minR) { minR = p.r0; expanded = true; }
              if (p.r1 > maxR) { maxR = p.r1; expanded = true; }
              if (p.c0 < minC) { minC = p.c0; expanded = true; }
              if (p.c1 > maxC) { maxC = p.c1; expanded = true; }
            }
          }
        }
        const ordered = Array.from(included).sort((a, b) => {
          const pa = grid.byCell.get(a)!, pb = grid.byCell.get(b)!;
          return pa.r0 !== pb.r0 ? pa.r0 - pb.r0 : pa.c0 - pb.c0;
        });
        const first = ordered[0];
        const extras = ordered.slice(1);
        const contents = extras.map((x) => x.innerHTML.trim()).filter((h) => h && h !== "<br>");
        first.colSpan = maxC - minC + 1;
        first.rowSpan = maxR - minR + 1;
        if (contents.length) {
          const base = first.innerHTML.trim();
          first.innerHTML = (base && base !== "<br>" ? base + "<br>" : "") + contents.join("<br>");
        }
        extras.forEach((x) => x.remove());
        focusCell(first);
        break;
      }
      const pos = grid.byCell.get(cell);
      if (!pos) break;
      const np = grid.list.find((p) => p.r0 <= pos.r0 && p.r1 >= pos.r0 && p.c0 === pos.c1 + 1);
      const next = np?.cell;
      if (!next || !np || next === cell) return c.toast("Выделите несколько ячеек или убедитесь, что справа есть ячейка");
      if (np.r0 !== pos.r0 || np.r1 !== pos.r1) return c.toast("Ячейка справа имеет другую высоту. Выделите прямоугольный диапазон ячеек.");
      cell.colSpan = (cell.colSpan || 1) + (next.colSpan || 1);
      if (next.textContent?.trim()) {
        const base = cell.innerHTML.trim();
        cell.innerHTML = (base && base !== "<br>" ? base + " " : "") + next.innerHTML;
      }
      next.remove();
      focusCell(cell);
      break;
    }
    case "split": {
      const cs = cell.colSpan || 1;
      const rs = cell.rowSpan || 1;
      if (cs <= 1 && rs <= 1) return c.toast("Ячейка не объединена");
      const grid = buildCellGrid(table);
      const pos = grid.byCell.get(cell);
      if (cs > 1) {
        const td = document.createElement(cell.tagName.toLowerCase());
        td.innerHTML = "<br>";
        cell.colSpan = cs - 1;
        cell.after(td);
      } else if (rs > 1 && pos) {
        cell.rowSpan = rs - 1;
        const targetR = pos.r0 + rs - 1;
        const targetRow = grid.rows[targetR];
        if (targetRow) {
          const td = document.createElement(cell.tagName.toLowerCase());
          td.innerHTML = "<br>";
          const refPos = grid.list.filter((p) => p.r0 === targetR && p.c0 > pos.c0).sort((a, b) => a.c0 - b.c0)[0];
          if (refPos) targetRow.insertBefore(td, refPos.cell);
          else targetRow.appendChild(td);
        }
      }
      break;
    }
    case "header": {
      const inHead = row.parentElement?.tagName.toLowerCase() === "thead";
      const hasTh = row.querySelectorAll("th").length > 0 && row.querySelectorAll("td").length === 0;
      const makeOff = inHead || hasTh;
      Array.from(row.cells).forEach((el) => {
        const next = document.createElement(makeOff ? "td" : "th");
        Array.from(el.attributes).forEach((a) => next.setAttribute(a.name, a.value));
        next.innerHTML = el.innerHTML;
        el.replaceWith(next);
      });
      if (makeOff) {
        const tb = table.tBodies[0] ?? table.appendChild(document.createElement("tbody"));
        if (row.parentElement?.tagName.toLowerCase() === "thead") {
          const thead = row.parentElement;
          tb.insertBefore(row, tb.firstChild);
          if (!thead.querySelector("tr")) thead.remove();
        }
        table.classList.toggle("opt-hdr", !!table.tHead?.rows.length);
      } else {
        let thead = table.tHead;
        if (!thead) {
          thead = document.createElement("thead");
          const cg = table.querySelector(":scope > colgroup");
          if (cg) cg.after(thead);
          else table.insertBefore(thead, table.firstChild);
        }
        // Move rows up to and including `row` if row is the first body row; otherwise move `row` directly
        const tb = table.tBodies[0];
        if (tb && tb.rows[0] === row) {
          thead.appendChild(row);
        } else {
          thead.insertBefore(row, thead.firstChild);
        }
        table.classList.add("opt-hdr");
      }
      break;
    }
    case "cantSplit": {
      const isAvoid = row.style.breakInside === "avoid" || row.getAttribute("data-cant-split") === "1";
      row.style.breakInside = isAvoid ? "" : "avoid";
      row.style.pageBreakInside = isAvoid ? "" : "avoid";
      if (isAvoid) row.removeAttribute("data-cant-split");
      else row.setAttribute("data-cant-split", "1");
      c.toast(isAvoid ? "Разрыв строки разрешён" : "Запрет разрыва строки включён");
      break;
    }
    case "splitTable": {
      const allRows = Array.from(table.querySelectorAll(":scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr")) as HTMLTableRowElement[];
      const splitIdx = allRows.indexOf(row);
      if (splitIdx <= 0) { c.toast("Нельзя разделить по первой строке"); break; }
      const newTbl = document.createElement("table");
      newTbl.className = table.className;
      newTbl.style.cssText = table.style.cssText;
      const cg = table.querySelector(":scope > colgroup");
      if (cg) newTbl.appendChild(cg.cloneNode(true));
      const newTb = document.createElement("tbody");
      newTbl.appendChild(newTb);
      for (let i = splitIdx; i < allRows.length; i++) newTb.appendChild(allRows[i]);
      const p = document.createElement("p");
      p.innerHTML = "<br>";
      table.after(p, newTbl);
      focusCell(newTb.rows[0]?.cells[0] ?? null);
      c.toast("Таблица разделена");
      break;
    }
    case "grid":
      setStylePreset("");
      break;
    case "none":
      setStylePreset("none");
      break;
    case "banded":
      setStylePreset("banded");
      break;
    case "modern":
      setStylePreset("modern");
      break;
    case "emerald":
      setStylePreset("emerald");
      break;
    case "amber":
      setStylePreset("amber");
      break;
    case "slate":
      setStylePreset("slate");
      break;
    case "indigo":
      setStylePreset("indigo");
      break;
    case "opt-hdr":
    case "opt-total":
    case "opt-first":
    case "opt-last":
    case "opt-brows":
    case "opt-bcols":
      toggleTableOpt(table, op);
      break;
    case "autofitContent":
      table.style.width = "auto";
      table.style.tableLayout = "auto";
      break;
    case "autofitWindow":
      table.style.width = "100%";
      table.style.tableLayout = "auto";
      break;
    case "autofitFixed":
      table.style.tableLayout = "fixed";
      break;
    case "distCols": {
      const grid = buildCellGrid(table);
      const n = Math.max(1, grid.maxC);
      const w = 100 / n;
      table.style.width = "100%";
      table.style.tableLayout = "fixed";
      const cg = table.querySelector(":scope > colgroup");
      if (cg) cg.innerHTML = Array.from({ length: n }, () => `<col style="width:${w.toFixed(2)}%">`).join("");
      grid.list.forEach((p) => {
        const spanW = (w * (p.c1 - p.c0 + 1)).toFixed(2) + "%";
        if (p.r0 === 0 || p.cell.style.width) p.cell.style.width = spanW;
      });
      break;
    }
    case "distRows": {
      const h = Math.max(24, ...Array.from(table.rows).map((r) => r.offsetHeight));
      Array.from(table.rows).forEach((r) => {
        r.style.height = h + "px";
        Array.from(r.cells).forEach((x) => (x.style.height = h + "px"));
      });
      break;
    }
    case "borderAll":
      table.classList.remove("none");
      table.querySelectorAll<HTMLTableCellElement>("td,th").forEach((x) => (x.style.border = "1px solid #8c8c8c"));
      break;
    case "borderBox":
      table.classList.remove("none");
      {
        const grid = buildCellGrid(table);
        grid.list.forEach((p) => {
          p.cell.style.borderTop = p.r0 === 0 ? "1.5px solid #0f4761" : "none";
          p.cell.style.borderBottom = p.r1 === grid.maxR - 1 ? "1.5px solid #0f4761" : "none";
          p.cell.style.borderLeft = p.c0 === 0 ? "1.5px solid #0f4761" : "none";
          p.cell.style.borderRight = p.c1 === grid.maxC - 1 ? "1.5px solid #0f4761" : "none";
        });
      }
      break;
    case "borderNone":
      table.querySelectorAll<HTMLTableCellElement>("td,th").forEach((x) => (x.style.border = "none"));
      break;
    case "borderBottom":
      cellsOfSelection().forEach((x) => (x.style.borderBottom = "1.5px solid #0f4761"));
      break;
    case "dirH":
      cellsOfSelection().forEach((x) => { x.style.writingMode = "horizontal-tb"; });
      break;
    case "dir90":
      cellsOfSelection().forEach((x) => { x.style.writingMode = "vertical-rl"; });
      break;
    case "dir270":
      cellsOfSelection().forEach((x) => { x.style.writingMode = "sideways-lr"; });
      break;
  }
  c.ed.computeStats();
  c.ed.bump();
}

export function addNote(c: AppCtx, kind: "fn" | "en") {
  c.ask(kind === "fn" ? "Сноска" : "Концевая сноска", [{ key: "t", label: "Текст сноски", type: "textarea" }], "Вставить").then((r) => {
    if (!r) return;
    const root = c.ed.ref.current!;
    const refs = root.querySelectorAll(`sup.${kind}ref`).length + 1;
    const mark = kind === "fn" ? String(refs) : ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"][refs - 1] ?? String(refs);
    c.ed.insertHTML(`<sup class="${kind}ref" data-n="${refs}">${mark}</sup>`);
    let area = root.querySelector<HTMLElement>(`.${kind}-area`);
    if (!area) {
      area = document.createElement("div");
      area.className = `${kind}-area`;
      area.innerHTML = kind === "en" ? '<p class="note-head">Концевые сноски</p>' : "<hr>";
      root.appendChild(area);
    }
    const p = document.createElement("p");
    p.className = "note-item";
    p.innerHTML = `<sup>${mark}</sup> ${esc(r.t || "")}`;
    area.appendChild(p);
    c.ed.computeStats();
    c.ed.bump();
  });
}

function buildToc(c: AppCtx) {
  const root = c.ed.ref.current!;
  const hs = Array.from(root.querySelectorAll<HTMLElement>("h1,h2,h3"));
  if (!hs.length) return null;
  const ph = c.pageDims.h;
  const rows = hs
    .map((h, i) => {
      h.id = h.id || "h-" + i + "-" + Math.random().toString(36).slice(2, 6);
      const lvl = Number(h.tagName[1]);
      const page = Math.floor(h.offsetTop / ph) + 1;
      return `<p class="toc-${lvl}"><a href="#${h.id}">${esc(h.textContent || "")}</a><span class="toc-dots"></span><span class="toc-pg">${page}</span></p>`;
    })
    .join("");
  return `<div class="toc" contenteditable="false" data-toc="1"><p class="toc-title">Оглавление</p>${rows}</div>`;
}

export function insertToc(c: AppCtx) {
  const html = buildToc(c);
  if (!html) return c.toast("Добавьте заголовки (стили «Заголовок 1–3»), чтобы построить оглавление");
  const root = c.ed.ref.current!;
  root.querySelector("[data-toc]")?.remove();
  c.ed.insertHTML(html + "<p><br></p>");
}

const SYMBOLS = "© ® ™ § ¶ † ‡ • … ‰ ° ± × ÷ ≠ ≈ ≤ ≥ ∞ √ ∑ ∏ ∫ ∂ ∆ π Ω α β γ δ λ μ σ φ ← → ↑ ↓ ↔ ⇒ ⇔ € £ ¥ ¢ № ½ ¼ ¾ ² ³ « » „ “ ” — –".split(" ");
const EMOJIS = "😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😍 😘 😎 🤔 😐 😢 😭 😡 👍 👎 👏 🙏 💪 🎉 🔥 ⭐ ❤️ ✅ ❌ ⚠️ 💡 📌 📎 📅 📧 ☀️ 🌧️ 🚀".split(" ");

/* ============ small combos ============ */
function FontCombo({ c }: { c: AppCtx }) {
  const { ed } = c;
  return (
    <Pop menuClass="menu-scroll" trigger={({ toggle, open }) => (
      <button className="rb-combo" style={{ width: 125 }} onClick={toggle} title="Шрифт" aria-expanded={open} aria-haspopup="listbox">
        <span className="rb-combo-txt">{tr(c.uiLang, ed.fmt.font)}</span>
        <span className="rb-combo-chev"><ChevIcon /></span>
      </button>
    )}>
      {(close) => (
        <div style={{ width: 238, maxHeight: 320, overflowY: "auto" }}>
          {FONTS.map((f) => (
            <button key={f.label} className="menu-item" onClick={() => { ed.setFont(f.stack); close(); }}>
              <span className="mi-ic">{ed.fmt.font === f.label && <Icon name="check" size={14} />}</span>
              <span className="mi-label" style={{ fontFamily: f.stack, fontSize: 14 }}>{tr(c.uiLang, f.label)}</span>
            </button>
          ))}
        </div>
      )}
    </Pop>
  );
}
/** vertical scrollable list of standard font sizes */
function SizeStrip({ cur, onPick }: { cur: number; onPick: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sel = ref.current?.querySelector(".size-opt.sel") as HTMLElement | null;
    sel?.scrollIntoView({ block: "nearest" });
    sel?.focus({ preventScroll: true });
  }, []);
  const move = (e: React.KeyboardEvent, d: number) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>(".size-opt") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    const next = all[Math.max(0, Math.min(all.length - 1, i + d))];
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="size-strip" ref={ref} role="listbox" aria-label="Размеры шрифта" onKeyDown={(e) => { if (e.key === "ArrowDown") move(e, 1); else if (e.key === "ArrowUp") move(e, -1); }}>
      {SIZES.map((v) => (
        <button key={v} role="option" aria-selected={cur === v} className={"size-opt" + (cur === v ? " sel" : "")} onClick={() => onPick(v)} title={String(v).replace(".", ",") + " пт"}>
          {String(v).replace(".", ",")}
        </button>
      ))}
    </div>
  );
}
function SizeCombo({ c }: { c: AppCtx }) {
  const { ed } = c;
  const [txt, setTxt] = useState<string | null>(null);
  return (
    <span className="rb-combo" style={{ width: 56, padding: 0, marginRight: 3 }}>
      <input
        className="rb-size-input"
        value={txt ?? String(ed.fmt.size).replace(".", ",")}
        onFocus={(e) => { setTxt(e.target.value); e.target.select(); }}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={() => setTxt(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault(); // otherwise the keypress lands in the editor (focus moves there below) and replaces the selection with a line break
            const n = parseFloat((txt ?? "").replace(",", "."));
            if (n > 0 && n < 1639) ed.setSize(n);
            setTxt(null);
            (e.target as HTMLInputElement).blur();
            ed.ref.current?.focus();
          }
        }}
        title="Размер шрифта"
      />
      <Pop trigger={({ toggle }) => (
        <button className="rb-combo-chev" onClick={toggle} title="Размеры шрифта" aria-label="Размеры шрифта"><ChevIcon /></button>
      )}>
        {(close) => (
          <SizeStrip cur={ed.fmt.size} onPick={(v) => { ed.setSize(v); close(); }} />
        )}
      </Pop>
    </span>
  );
}

/* last used colours of the split buttons (Word applies the colour shown in the bar when the main part is clicked) */
const lastColors = { hilite: "#ffff00", font: "#ff0000", shade: "#ffff00" };
function useLastColor(k: keyof typeof lastColors): [string, (v: string) => void] {
  const [v, set] = useState(lastColors[k]);
  return [v, (n: string) => { lastColors[k] = n; set(n); }];
}

/* ============ HOME ============ */
function Home({ c }: { c: AppCtx }) {
  const { ed } = c;
  const f = ed.fmt;
  const noSel = !ed.hasSel;
  const ro = c.mode === "view";
  const [hiliteC, setHiliteC] = useLastColor("hilite");
  const [fontC, setFontC] = useLastColor("font");
  const [shadeC, setShadeC] = useLastColor("shade");
  const L = c.uiLang;
  return (
    <>
      <Group label={t(L, "rbUndo")}>
        <div className="rb-stack">
          <div style={{ display: "flex", alignItems: "center" }}>
            <Sq icon="undo" iconSize={16} title="Отменить (Ctrl+Z)" disabled={!ed.hist.undo || ro} onClick={() => ed.exec("undo")} />
            <Pop trigger={({ toggle }) => (
              <button type="button" className="rb-combo-chev" style={{ width: 12, padding: 0 }} disabled={!ed.hist.undo || ro} onClick={toggle} title="Журнал отмены"><ChevIcon /></button>
            )}>
              {(close) => (
                <div style={{ width: 238, maxHeight: 240, overflowY: "auto" }}>
                  <div className="menu-head">{tr(L, "История действий")}</div>
                  {ed.histLabels.map((h) => (
                    <MenuItem key={h.idx} label={h.label} onClick={() => { ed.undoTo(Math.max(0, h.idx - 1)); close(); }} />
                  ))}
                </div>
              )}
            </Pop>
          </div>
          <Sq icon="redo" iconSize={16} title="Повторить (Ctrl+Y) / F4 — повтор действия" disabled={!ed.hist.redo || ro} onClick={() => ed.exec("redo")} />
        </div>
      </Group>
      <Group label={t(L, "rbClipboard")} launcher onLauncher={() => c.setClipboardPane(!c.clipboardPane)}>
        <BigSplit icon="paste" label={t(L, "rbPaste")} title={`${t(L, "rbPaste")} (Ctrl+V)`} menuTitle={t(L, "pasteOptions")} disabled={ro} onMain={() => ed.paste()}
          menu={(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="paste" label={t(L, "rbPaste")} hint="Ctrl+V" onClick={() => { ed.paste(); close(); }} />
              <MenuItem icon="paste" label={t(L, "pasteKeep")} onClick={() => { ed.paste("keep"); close(); }} />
              <MenuItem icon="paste" label={t(L, "pasteMerge")} onClick={() => { ed.paste("merge"); close(); }} />
              <MenuItem icon="list" label={t(L, "pasteText")} hint="Ctrl+Shift+V" onClick={() => { ed.paste("text"); close(); }} />
              <MenuSep />
              <MenuItem icon="settings" label="Специальная вставка…" hint="Ctrl+Alt+V" onClick={() => { c.openPasteSpecialModal(); close(); }} />
              <MenuItem icon="copy" label="Буфер обмена (история)" onClick={() => { c.setClipboardPane(!c.clipboardPane); close(); }} />
            </div>
          )} />
        <div className="rb-col">
          <SmallRow icon="cut" label={t(L, "rbCut")} disabled={noSel || ro} onClick={ed.cut} />
          <SmallRow icon="copy" label={t(L, "rbCopy")} disabled={noSel} onClick={ed.copy} />
          <div onDoubleClick={() => !ro && ed.startPainter(true)} title="Одинарный клик — один раз; двойной — липкий режим (Esc — выход)">
            <SmallRow icon="painter" label={ed.painterSticky ? "Образец (липкий)" : t(L, "rbPainter")} open={ed.painterOn} onClick={() => ed.startPainter(false)} disabled={ro} />
          </div>
        </div>
      </Group>
      <Group label={t(L, "rbFont")} launcher onLauncher={() => fontDialog(c)}>
        <div className="rb-2rows">
          <div className="rb-line">
            <FontCombo c={c} />
            <SizeCombo c={c} />
            <Sq icon="grow" title="Увеличить размер шрифта (Ctrl+>)" onClick={() => ed.bumpSize(1)} />
            <Sq icon="shrink" title="Уменьшить размер шрифта (Ctrl+<)" onClick={() => ed.bumpSize(-1)} />
            <Sq icon="clear" title="Очистить все форматирование" onClick={ed.clearFormat} />
          </div>
          <div className="rb-line">
            <Sq title="Полужирный (Ctrl+B)" active={f.bold} onClick={() => ed.exec("bold")}><TextIcon kind="bold" /></Sq>
            <Sq title="Курсив (Ctrl+I)" active={f.italic} onClick={() => ed.exec("italic")}><TextIcon kind="italic" /></Sq>
            <Sq title="Подчеркнутый (Ctrl+U)" active={f.underline} onClick={() => ed.exec("underline")}><TextIcon kind="underline" /></Sq>
            <Sq title="Зачеркнутый" active={f.strike} onClick={() => ed.exec("strikeThrough")}><TextIcon kind="strike" /></Sq>
            <Sq title="Подстрочный (Ctrl+=)" active={f.sub} onClick={() => ed.exec("subscript")}><TextIcon kind="sub" /></Sq>
            <Sq title="Надстрочный (Ctrl+Shift++)" active={f.sup} onClick={() => ed.exec("superscript")}><TextIcon kind="sup" /></Sq>
            <span className="rb-split2">
              <Pop trigger={({ toggle, open }) => (
                <DropSq title="Изменить регистр" open={open} onClick={toggle}><TextIcon kind="case" /></DropSq>
              )}>
                {(close) => (
                  <div style={{ width: 238 }}>
                    {([["sentence", "Как в предложениях."], ["lower", "все строчные"], ["upper", "ВСЕ ПРОПИСНЫЕ"], ["title", "Начинать С Прописных"], ["toggle", "иЗМЕНИТЬ рЕГИСТР"]] as const).map(([m, l]) => (
                      <MenuItem key={m} label={l} onClick={() => { ed.changeCase(m); close(); }} />
                    ))}
                  </div>
                )}
              </Pop>
            </span>
            <Split icon="highlight" title="Цвет выделения текста" barColor={hiliteC} onMain={() => ed.exec("hiliteColor", hiliteC)}
              menu={(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => { if (col) setHiliteC(col); ed.exec("hiliteColor", col ?? "transparent"); }} />} />
            <Split icon="fontColor" title="Цвет шрифта" barColor={fontC} color="#222" onMain={() => ed.exec("foreColor", fontC)}
              menu={(close) => <ColorGrid noneLabel="Авто" close={close} onPick={(col) => { if (col) setFontC(col); ed.exec("foreColor", col ?? "#000000"); }} />} />
          </div>
        </div>
      </Group>
      <Group label="Абзац" launcher onLauncher={() => openParagraphDialog(c)}>
        <div className="rb-2rows">
          <div className="rb-line">
            <Split icon="bullets" title="Маркеры" active={f.ul} onMain={() => ed.exec("insertUnorderedList")}
              menu={(close) => (<div style={{ width: 238 }}>
                {[["disc", "●  Круглый"], ["circle", "○  Окружность"], ["square", "■  Квадрат"]].map(([t, l]) => (
                  <MenuItem key={t} label={l} onClick={() => { ed.exec("insertUnorderedList"); ed.applyBlock((el) => { (el.closest("ul") as HTMLElement | null)?.style.setProperty("list-style-type", t); }); close(); }} />
                ))}
                <MenuSep />
                <MenuItem label="Определить новый маркер…" onClick={() => { close(); c.openListModal("bullets"); }} />
                <MenuItem label="Нет" onClick={() => { if (f.ul) ed.exec("insertUnorderedList"); close(); }} />
              </div>)} />
            <Split icon="numbering" title="Нумерация" active={f.ol} onMain={() => ed.exec("insertOrderedList")}
              menu={(close) => (<div style={{ width: 238 }}>
                {[["decimal", "1. 2. 3."], ["lower-alpha", "a) b) c)"], ["upper-alpha", "A. B. C."], ["lower-roman", "i. ii. iii."], ["upper-roman", "I. II. III."]].map(([t, l]) => (
                  <MenuItem key={t} label={l} onClick={() => { ed.exec("insertOrderedList"); ed.applyBlock((el) => { (el.closest("ol") as HTMLElement | null)?.style.setProperty("list-style-type", t); }); close(); }} />
                ))}
                <MenuSep />
                <MenuItem label="Определить новый формат номера…" onClick={() => { close(); c.openListModal("numbers"); }} />
                <MenuItem label="Нет" onClick={() => { if (f.ol) ed.exec("insertOrderedList"); close(); }} />
              </div>)} />
            <Split icon="multilevel" title="Многоуровневый список" narrow onMain={() => ed.exec("insertOrderedList")}
              menu={(close) => (<div style={{ width: 238 }}>
                <MenuItem label="Увеличить уровень (Tab)" onClick={() => { ed.exec("indent"); close(); }} />
                <MenuItem label="Уменьшить уровень (Shift+Tab)" onClick={() => { ed.exec("outdent"); close(); }} />
                <MenuSep />
                <MenuItem label="Определить новый многоуровневый список…" onClick={() => { close(); c.openListModal("multi"); }} />
              </div>)} />
            <Sq icon="sort" title="Сортировка" onClick={() => sortParagraphs(c)} />
            <Sq icon="outdent" title="Уменьшить отступ" onClick={() => ed.exec("outdent")} />
            <Sq icon="indent" title="Увеличить отступ" onClick={() => ed.exec("indent")} />
            <Sq icon="ltr" title="Слева направо" active={!f.rtl} onClick={() => ed.applyBlock((el) => { el.dir = "ltr"; })} />
            <Sq icon="rtl" title="Справа налево" active={f.rtl} onClick={() => ed.applyBlock((el) => { el.dir = "rtl"; })} />
            <Sq icon="pilcrow" title="Показать/скрыть знаки форматирования (Ctrl+Shift+8)" active={c.view.marks} onClick={() => c.toggleView("marks")} />
          </div>
          <div className="rb-line">
            <Sq icon="alignLeft" title="По левому краю (Ctrl+L)" active={f.align === "left"} onClick={() => ed.exec("justifyLeft")} />
            <Sq icon="alignCenter" title="По центру (Ctrl+E)" active={f.align === "center"} onClick={() => ed.exec("justifyCenter")} />
            <Sq icon="alignRight" title="По правому краю (Ctrl+R)" active={f.align === "right"} onClick={() => ed.exec("justifyRight")} />
            <Sq icon="justify" title="По ширине (Ctrl+J)" active={f.align === "justify"} onClick={() => ed.exec("justifyFull")} />
            <Split icon="lineSpacing" title="Междустрочный интервал" narrow
              menu={(close) => (<div style={{ width: 238 }}>
                {[1, 1.15, 1.5, 2, 2.5, 3].map((v) => (
                  <MenuItem key={v} checked={Math.abs((f.lineH ?? 0) - v) < 0.01} label={String(v).replace(".", ",")} onClick={() => { ed.applyBlock((el) => { el.style.lineHeight = String(v); el.removeAttribute("data-lh-rule"); }); close(); }} />
                ))}
                <MenuSep /><MenuItem label="Другие варианты междустрочных интервалов…" onClick={() => { close(); openParagraphDialog(c); }} />
              </div>)} />
            <Split icon="paraSpacing" title="Интервал между абзацами" narrow
              menu={(close) => (<div style={{ width: 238 }}>
                <MenuItem label="Добавить интервал перед абзацем" onClick={() => { ed.applyBlock((el) => { el.style.marginTop = "12pt"; }); close(); }} />
                <MenuItem label="Добавить интервал после абзаца" onClick={() => { ed.applyBlock((el) => { el.style.marginBottom = "12pt"; }); close(); }} />
                <MenuItem label="Удалить интервал перед абзацем" onClick={() => { ed.applyBlock((el) => { el.style.marginTop = "0"; }); close(); }} />
                <MenuItem label="Удалить интервал после абзаца" onClick={() => { ed.applyBlock((el) => { el.style.marginBottom = "0"; }); close(); }} />
                <MenuSep /><MenuItem label="Параметры интервала между абзацами…" onClick={() => { close(); openParagraphDialog(c); }} />
              </div>)} />
            <Split icon="borders" title="Границы"
              menu={(close) => (<div style={{ width: 238 }}>
                {[["borderBottom", "Нижняя граница"], ["borderTop", "Верхняя граница"], ["borderLeft", "Левая граница"], ["borderRight", "Правая граница"], ["border", "Все границы"], ["none", "Нет границы"]].map(([k, l]) => (
                  <MenuItem key={k} label={l} onClick={() => { ed.applyBlock((el) => { if (k === "none") { el.style.border = "none"; el.style.padding = ""; } else { (el.style as unknown as Record<string, string>)[k] = "1px solid #000"; } }); close(); }} />
                ))}
                <MenuSep /><MenuItem label="Границы и заливка…" onClick={() => { close(); c.openBordersModal(); }} />
              </div>)} />
            <Split icon="shading" title="Заливка абзаца" barColor={shadeC} onMain={() => ed.applyBlock((el) => { el.style.backgroundColor = shadeC; })}
              menu={(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => { if (col) setShadeC(col); ed.applyBlock((el) => { el.style.backgroundColor = col ?? ""; }); }} />} />
          </div>
        </div>
      </Group>
      <Group label={t(L, "rbStyles")} launcher onLauncher={() => c.setStylesPane(!c.stylesPane)}>
        <div className="rb-styles">
          {STYLES.slice(0, 3).map((s) => (
            <button key={s.id} className={"style-card" + (f.style === s.id ? " sel" : "")} onClick={() => ed.applyStyle(s.id)} title={s.label}>
              <span className="sc-t" style={stylePreview(s)}>{s.label}</span>
              <span className="sc-s">{s.sub}</span>
            </button>
          ))}
          <Pop align="right" menuClass="styles-menu" trigger={({ toggle }) => (
            <button className="style-more" onClick={toggle} title={tr(L, "Больше")}><ChevIcon /></button>
          )}>
            {(close) => (
              <div className="styles-gallery">
                {STYLE_GROUPS.map((g) => (
                  <div key={g.id}>
                    <div className="sg-title">{g.label}</div>
                    <div className="sg-grid">
                      {STYLES.filter((x) => x.group === g.id).map((st) => (
                        <button key={st.id} className={"style-card sg-card" + (f.style === st.id ? " sel" : "")} onClick={() => { ed.applyStyle(st.id); close(); }} title={st.label}>
                          <span className="sc-t" style={stylePreview(st, 16)}>{st.label}</span>
                          <span className="sc-s">{st.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <MenuSep />
                <MenuItem icon="plus" label="Создать стиль…" onClick={() => { close(); c.openStyleModal(); }} />
                <MenuItem label="Панель стилей" checked={c.stylesPane} onClick={() => { close(); c.setStylesPane(!c.stylesPane); }} />
                <MenuItem label="Организатор стилей…" onClick={() => { close(); c.openOrganizerModal(); }} />
                <MenuItem icon="clear" label="Очистить формат выделенного фрагмента" onClick={() => { ed.clearFormat(); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </Group>
      <Group label={t(L, "rbEditing")}>
        <div className="rb-col">
          <Pop trigger={({ toggle, open }) => <SmallRow open={open} icon="find" label={t(L, "rbFind")} chev onClick={toggle} />}>
            {(close) => (
              <div style={{ width: 238 }}>
                <MenuItem icon="find" label={t(L, "rbFind")} hint="Ctrl+F" onClick={() => { c.openFind(false); close(); }} />
                <MenuItem icon="find" label="Расширенный поиск…" onClick={() => { c.openAdvFindModal(false); close(); }} />
                <MenuItem icon="navigation" label="Перейти…" hint="Ctrl+G" onClick={() => { c.openGoToModal(); close(); }} />
              </div>
            )}
          </Pop>
          <SmallRow icon="replace" label={t(L, "rbReplace")} onClick={() => c.openAdvFindModal(true)} />
          <Pop trigger={({ toggle, open }) => <SmallRow open={open} icon="select" label={t(L, "rbSelect")} chev onClick={toggle} />}>
            {(close) => (
              <div style={{ width: 238 }}>
                <MenuItem label="Выделить все" hint="Ctrl+A" onClick={() => { ed.exec("selectAll"); close(); }} />
                <MenuItem label="Выделить текст с похожим форматом" onClick={() => { ed.selectSimilarFormatting(); close(); }} />
                <MenuItem label="Выбрать все объекты" onClick={() => { ed.selectAllObjects(); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </Group>
      <Group label={t(L, "rbVoice")}>
        <BigSplit icon="mic" label={t(L, "rbDictate")} title={t(L, "rbDictate")} menuTitle="Параметры диктовки" active={c.dict.state === "listening"} onMain={c.dict.toggle}
          menu={(close) => (
            <div style={{ width: 238, maxHeight: 320, overflowY: "auto" }}>
              <div className="menu-head">{dictStateLabel(L, c.dict.state)}</div>
              <MenuItem icon="mic" label={c.dict.state === "listening" ? t(L, "dictStop") : t(L, "rbDictate")} onClick={() => { c.dict.toggle(); close(); }} />
              <MenuItem icon="minus" label={c.dict.state === "paused" ? t(L, "dictResume") : t(L, "dictPause")} disabled={c.dict.state !== "listening" && c.dict.state !== "paused"} onClick={() => { c.dict.pause(); close(); }} />
              <MenuSep />
              <div className="menu-head">{t(L, "uiLanguage")}</div>
              {UI_LANG_OPTIONS.map((o) => (
                <MenuItem key={o.docLang} label={o.label} checked={c.dict.lang === o.docLang} onClick={() => { c.dict.setLang(o.docLang); close(); }} />
              ))}
            </div>
          )} />
      </Group>
      <Group label={t(L, "rbProofing")}>
        <Big icon="editor" label={t(L, "rbEditor")} onClick={c.openEditorPane} />
      </Group>
      <Group label={t(L, "rbAddins")}>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="addins" label={t(L, "rbAddins")} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="addins" label="Получить надстройки" onClick={() => { c.openAddinsModal(); close(); }} />
              <MenuItem icon="settings" label="Мои надстройки" onClick={() => { c.openAddinsModal(); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
    </>
  );
}

function sortParagraphs(c: AppCtx) {
  const ed = c.ed;
  ed.restore();
  const root = ed.ref.current;
  const s = window.getSelection();
  if (!root || !s || s.isCollapsed || !s.rangeCount) return c.toast("Выделите несколько абзацев для сортировки");
  const range = s.getRangeAt(0);
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("p,h1,h2,h3,h4,h5,h6,li")).filter((el) => {
    if (el.closest(".smartart, .toc, .fn-area, .en-area, [contenteditable='false']")) return false;
    return range.intersectsNode(el) && !el.querySelector("p,h1,h2,h3,h4,h5,h6,li");
  });
  if (blocks.length < 2) return c.toast("Выделите хотя бы два абзаца или пункта списка");
  // Ensure all blocks share the same parent so DOM order stays structurally valid.
  const parent = blocks[0].parentElement;
  if (!parent || blocks.some((b) => b.parentElement !== parent)) return c.toast("Выберите абзацы одного уровня для сортировки");
  const texts = blocks.map((b) => (b.textContent ?? "").trim());
  const ascSorted = [...texts].sort((a, b) => a.localeCompare(b, "ru"));
  const asc = texts.join("\u0000") !== ascSorted.join("\u0000");
  const pairs = blocks.map((el, i) => ({ el, txt: texts[i] }));
  pairs.sort((a, b) => (asc ? a.txt.localeCompare(b.txt, "ru") : b.txt.localeCompare(a.txt, "ru")));
  ed.batch(() => {
    const marker = document.createComment("sort-anchor");
    blocks[0].before(marker);
    pairs.forEach((p) => marker.before(p.el));
    marker.remove();
  });
  c.toast(asc ? "Отсортировано по возрастанию (А–Я)" : "Отсортировано по убыванию (Я–А)");
}

/* ============ INSERT ============ */
function TablePicker({ c, close }: { c: AppCtx; close: () => void }) {
  const [h, setH] = useState<[number, number]>([0, 0]);
  return (
    <div className="p-2" style={{ width: 232 }}>
      <div className="text-[12px] mb-1 h-4">{h[0] ? `${h[1]} × ${h[0]}` : "Вставка таблицы"}</div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: "repeat(10, 18px)" }} onMouseLeave={() => setH([0, 0])}>
        {Array.from({ length: 80 }, (_, i) => {
          const r = Math.floor(i / 10) + 1, col = (i % 10) + 1;
          const on = r <= h[0] && col <= h[1];
          return <button key={i} className={"tp-cell" + (on ? " on" : "")} onMouseEnter={() => setH([r, col])} onClick={() => { c.ed.insertHTML(tableHTML(r, col)); close(); }} />;
        })}
      </div>
      <MenuSep />
      <MenuItem icon="table" label="Вставить таблицу…" onClick={() => { close(); c.openInsertTableModal(); }} />
      <MenuItem icon="list" label="Преобразовать в таблицу…" onClick={() => { close(); c.openConvertTextTableModal(); }} />
    </div>
  );
}

function pickFile(accept: string, cb: (f: File) => void) {
  const i = document.createElement("input");
  i.type = "file";
  i.accept = accept;
  i.onchange = () => i.files?.[0] && cb(i.files[0]);
  i.click();
}

function Insert({ c }: { c: AppCtx }) {
  const { ed } = c;
  const insertImageFile = (f: File) => {
    if (!f.type.startsWith("image/") && !/\.(png|jpe?g|gif|bmp|webp|svg)$/i.test(f.name)) {
      c.toast("Выберите файл изображения (PNG, JPEG, GIF, BMP, WebP или SVG)");
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const src = String(r.result || "");
      if (!safeUrl(src, "img", true)) {
        c.toast("Недопустимый формат изображения");
        return;
      }
      ed.insertHTML(`<img src="${esc(src)}" alt="${esc(f.name)}" style="max-width:100%">`);
    };
    r.onerror = () => c.toast("Не удалось прочитать файл изображения");
    r.readAsDataURL(f);
  };
  const pageBreak = () => ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><p><br></p>');
  const L = c.uiLang;
  return (
    <>
      <Group label={t(L, "rbPages")}><Big icon="pageBreak" label={"Разрыв\nстраницы"} onClick={pageBreak} /></Group>
      <Group label={t(L, "rbTables")}>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="table" label="Таблица" chev onClick={toggle} />}>{(close) => <TablePicker c={c} close={close} />}</Pop>
      </Group>
      <Group label={t(L, "rbIllustrations")}>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="picture" label="Рисунки" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="picture" label="Это устройство…" onClick={() => { close(); pickFile("image/*", insertImageFile); }} />
              <MenuItem icon="link" label="По URL-адресу…" onClick={() => { close(); c.ask("Рисунок по URL", [{ key: "u", label: "Адрес изображения" }, { key: "a", label: "Описание (alt)", value: "" }]).then((r) => { if (!r?.u) return; const u = r.u.trim(); if (!safeUrl(u, "img", false)) { c.toast("Недопустимый URL изображения: разрешены http(s) и растровые data:image"); return; } ed.insertHTML(`<img src="${esc(u)}" alt="${esc((r.a || "").trim())}" style="max-width:100%">`); if (/^https?:/i.test(u)) c.toast("Внешний рисунок будет встроен в DOCX при сохранении (если сервер разрешает CORS)"); }); }} />
            </div>
          )}
        </Pop>
        <Big icon="smartart" label="SmartArt" onClick={() => c.sa.setGallery("insert")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="shapes" label="Фигуры" chev onClick={toggle} />}>{(close) => <ShapeGallery sh={c.sh} close={close} />}</Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="wordart" label="WordArt" chev onClick={toggle} />}>
          {(close) => (
            <div className="wa-grid" style={{ width: 236 }}>
              {WORDART.map((w) => (
                <button key={w.id} className="wa-cell" title={w.name} aria-label={w.name} style={{ color: Array.isArray(w.fill) ? w.fill[0] : w.fill, WebkitTextStroke: w.stroke ? `0.6px ${w.stroke}` : undefined, fontWeight: w.bold ? 700 : 400, fontStyle: w.italic ? "italic" : undefined, textShadow: w.shadow ? "1px 1px 2px #0006" : w.glow ? `0 0 4px ${w.glow}` : undefined }}
                  onClick={() => { close(); const primaryColor = Array.isArray(w.fill) ? w.fill[0] : w.fill; const f = Array.isArray(w.fill) ? `background:linear-gradient(90deg,${w.fill.join(",")});-webkit-background-clip:text;background-clip:text;color:transparent;` : `color:${w.fill};`; const innerStyle = `color:${primaryColor};${w.stroke ? `-webkit-text-stroke:${w.sw ?? 0.8}px ${w.stroke};` : ""}${w.shadow ? "text-shadow:2px 3px 3px #0006;" : ""}${w.bold ? "font-weight:700;" : ""}${w.italic ? "font-style:italic;" : ""}`; ed.insertHTML(`<div class="textbox wordart" data-shape="rect" data-wa-fill="${esc(primaryColor)}"${Array.isArray(w.fill) ? ` data-wa-grad="${esc(w.fill.join(","))}"` : ""}${w.stroke ? ` data-wa-stroke="${esc(w.stroke)}"` : ""} style="${f}${w.stroke ? `-webkit-text-stroke:${w.sw ?? 0.8}px ${w.stroke};` : ""}${w.shadow ? "text-shadow:2px 3px 3px #0006;" : ""}${w.bold ? "font-weight:700;" : ""}${w.italic ? "font-style:italic;" : ""}"><p style="${innerStyle}">Текст WordArt</p></div><p><br></p>`); }}>A</button>
              ))}
            </div>
          )}
        </Pop>
        <Big icon="textbox" label={"Текстовое\nполе"} onClick={() => c.sh.startDraw("rect", { tx: true })} />
        <Big icon="chart" label="Диаграмма" onClick={() => c.openChartModal(null)} />
        <Big icon="iconsLib" label="Значки" onClick={c.openIconsModal} />
        <Big icon="inkDraw" label="Рисовать" onClick={c.openInkModal} />
        <Big icon="screenshot" label={"Снимок\nэкрана"} onClick={c.captureScreenClip} />
      </Group>
      <Group label="Текст">
        <Big icon="open" label={"Текст из\nфайла"} onClick={c.insertTextFromFile} />
      </Group>
      <Group label="Ссылки">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="link" label="Ссылка" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="link" label="Вставить ссылку…" hint="Ctrl+K" onClick={() => { close(); const s = window.getSelection(); const anchorEl = s?.anchorNode ? (s.anchorNode.nodeType === 1 ? (s.anchorNode as Element) : s.anchorNode.parentElement)?.closest("a[href]:not([data-bm])") as HTMLAnchorElement | null : null; const initText = anchorEl ? (anchorEl.textContent || "") : (s?.toString() || ""); const initUrl = anchorEl ? (anchorEl.getAttribute("href") || "https://") : "https://"; c.ask(anchorEl ? "Изменить гиперссылку" : "Гиперссылка", [{ key: "t", label: "Отображаемый текст", value: initText }, { key: "u", label: "Адрес", value: initUrl }]).then((r) => { if (!r?.u) return; const h = linkHref(r.u); if (!h) { c.toast("Недопустимый адрес ссылки: разрешены http(s), mailto, tel и внутренние #ссылки"); return; } if (anchorEl && ed.ref.current?.contains(anchorEl)) { anchorEl.setAttribute("href", h); if (r.t) anchorEl.textContent = r.t; ed.bump(); } else { ed.insertHTML(`<a href="${esc(h)}">${esc(r.t || r.u)}</a>`); } }); }} />
              <MenuItem icon="close" label="Удалить ссылку" onClick={() => { ed.exec("unlink"); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Оглавление"><Big icon="toc" label="Оглавление" onClick={() => insertToc(c)} /></Group>
      <Group label="Закладки">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="bookmark" label="Закладки" chev onClick={toggle} />}>
          {(close) => {
            const bms = Array.from(ed.ref.current?.querySelectorAll<HTMLElement>("a[data-bm]:not([data-bm-hidden])") ?? []);
            return (
              <div style={{ width: 238 }}>
                <MenuItem icon="plus" label="Добавить закладку…" onClick={() => { close(); c.ask("Закладка", [{ key: "n", label: "Имя закладки" }]).then((r) => { if (!r?.n) return; const raw = r.n.trim().replace(/[^\p{L}\p{N}_]/gu, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, ""); if (!raw) { c.toast("Недопустимое имя закладки"); return; } const clean = (/^[\p{L}_]/u.test(raw) ? raw : "_" + raw).slice(0, 40); const exists = Array.from(ed.ref.current?.querySelectorAll<HTMLElement>("a[data-bm]") ?? []).some((el) => (el.dataset.bm || "").toLowerCase() === clean.toLowerCase()); if (exists) { c.toast(`Закладка «${clean}» уже существует`); return; } ed.insertHTML(`<a data-bm="${esc(clean)}" id="bm-${esc(clean)}" class="bm">\u200b</a>`); }); }} />
                {bms.length > 0 && <MenuSep />}
                {bms.map((b, idx) => (
                  <div key={b.id || `${b.dataset.bm || "bm"}-${idx}`} className="bm-row">
                    <MenuItem icon="bookmark" label={b.dataset.bm} onClick={() => { b.scrollIntoView({ block: "center" }); close(); }} />
                    <button
                      type="button"
                      className="bm-del"
                      title={`Удалить закладку «${b.dataset.bm}»`}
                      aria-label={`Удалить закладку ${b.dataset.bm}`}
                      onClick={(ev) => { ev.stopPropagation(); b.remove(); ed.bump(); close(); }}
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </div>
                ))}
                {bms.length > 1 && (
                  <>
                    <MenuSep />
                    <MenuItem icon="trash" label="Удалить все закладки" onClick={() => { bms.forEach((b) => b.remove()); ed.bump(); close(); }} />
                  </>
                )}
                <MenuSep />
                <MenuItem icon="settings" label="Управление закладками…" onClick={() => { close(); c.openBookmarksModal(); }} />
              </div>
            );
          }}
        </Pop>
      </Group>
      <Group label="Носитель">
        <Big icon="video" label={"Видео из\nИнтернета"} onClick={() => c.ask("Видео из Интернета", [{ key: "u", label: "Ссылка YouTube / Vimeo" }]).then((r) => {
          if (!r?.u) return;
          const lh = linkHref(r.u);
          if (!lh) { c.toast("Недопустимый адрес: разрешены http(s), mailto, tel"); return; }
          let provider = "", vid = "";
          try {
            const u = new URL(lh);
            const host = u.hostname.toLowerCase().replace(/^www\./, "");
            if (host === "youtu.be") {
              const id = u.pathname.slice(1).split("/")[0];
              if (/^[\w-]{6,20}$/.test(id)) { provider = "youtube"; vid = id; }
            } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
              const vParam = u.searchParams.get("v");
              const mPath = /^\/(?:embed|shorts|live)\/([\w-]{6,20})/.exec(u.pathname);
              const id = vParam || mPath?.[1] || "";
              if (/^[\w-]{6,20}$/.test(id)) { provider = "youtube"; vid = id; }
            } else if (host === "vimeo.com" || host === "player.vimeo.com") {
              const mV = /^\/(?:video\/)?(\d{5,15})/.exec(u.pathname);
              if (mV) { provider = "vimeo"; vid = mV[1]; }
            }
          } catch { /* fallback to plain link */ }
          if (provider && vid) {
            const watchUrl = provider === "youtube" ? `https://www.youtube.com/watch?v=${vid}` : `https://vimeo.com/${vid}`;
            const label = provider === "youtube" ? `Видео YouTube (${vid})` : `Видео Vimeo (${vid})`;
            ed.insertHTML(`<div class="aw-video" data-video-url="${esc(watchUrl)}" data-video-provider="${provider}" data-video-id="${esc(vid)}" contenteditable="false" style="margin:6px 0;padding:10px 14px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa"><a href="${esc(watchUrl)}">▶ ${esc(label)}</a></div><p><br></p>`);
          } else {
            ed.insertHTML(`<p><a href="${esc(lh)}">${esc(r.u.trim())}</a></p>`);
          }
        })} />
        <Big icon="mediaFile" label={"Аудио /\nВидео файл"} onClick={c.insertMediaFile} />
      </Group>
      <Group label="Примечания"><Big icon="commentPlus" label={"Создать\nпримечание"} onClick={c.addComment} /></Group>
      <Group label="Колонтитулы">
        <Big icon="header" label="Колонтитулы" active={c.view.headers} onClick={() => c.toggleView("headers")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="pageNum" label={"Номера\nстраниц"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Вверху страницы (справа)" chevron onClick={() => { c.setHF({ header: `<p style="text-align:right">${fieldSpan("page")}</p>` }); close(); }} />
              <MenuItem label="Внизу страницы (по центру)" chevron onClick={() => { c.setHF({ footer: `<p style="text-align:center">${fieldSpan("page")}</p>` }); close(); }} />
              <MenuItem label="Внизу: «Страница X из Y»" chevron onClick={() => { c.setHF({ footer: `<p style="text-align:center">Страница ${fieldSpan("page")} из ${fieldSpan("numpages")}</p>` }); close(); }} />
              <MenuItem label="Внизу: римские цифры (i, ii, iii)" chevron onClick={() => { c.setHF({ footer: `<p style="text-align:center">${fieldSpan("page", "", "\\* roman")}</p>` }); close(); }} />
              <MenuItem label="Удалить номера страниц" onClick={() => { c.setHF({ header: stripPageNumFields(c.hf.header), footer: stripPageNumFields(c.hf.footer) }); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="field" label={"Поле"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              {(["Нумерация", "Дата и время", "Сведения о документе"] as const).map((g) => (
                <div key={g}>
                  <div className="field-group" style={{ padding: "4px 12px", fontWeight: 600, fontSize: 12 }}>{g}</div>
                  {FIELDS.filter((f) => f.group === g).map((f) => <MenuItem key={f.kind} label={f.label} hint={f.instr.split(" ")[0]} onClick={() => { c.insertField(f.kind); close(); }} />)}
                </div>
              ))}
              <MenuSep />
              <MenuItem icon="field" label="Другие поля (48+ полей Word)…" onClick={() => { close(); c.openInsertFieldModal(); }} />
              <MenuItem icon="refresh" label="Обновить все поля (F9)" onClick={() => { close(); c.updateAllFields(); }} />
              <div style={{ padding: "6px 12px", fontSize: 11, color: "#616161" }}>Это настоящие поля Word (PAGE, NUMPAGES, DATE …): в DOCX они сохраняются с инструкцией и обновляются в Word.</div>
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Символы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="equation" label="Уравнение" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 320 }}>
              <MenuItem icon="equation" label="Вставить новое уравнение…" hint="Alt+=" onClick={() => { close(); c.openEquation(null); }} />
              <MenuSep />
              <div className="px-2 pb-1 text-[12px] text-[#616161]">Встроенные</div>
              {PRESETS.map((p) => (
                <MenuItem key={p.name} label={p.name} onClick={() => { ed.insertHTML(eqSpan(p.tex, "latex") + "&nbsp;"); close(); }} />
              ))}
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="symbol" label="Символ" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 278 }}>
              <div className="p-2 grid gap-[2px]" style={{ gridTemplateColumns: "repeat(10, 26px)" }}>
                {SYMBOLS.map((s, i) => <button key={i} className="sym-cell" onClick={() => { ed.exec("insertText", s); close(); }}>{s}</button>)}
              </div>
              <MenuSep />
              <MenuItem label="Другие символы…" onClick={() => { close(); c.openSymbolModal("symbols"); }} />
            </div>
          )}
        </Pop>
        <Big icon="fontColor" label="Буквица" onClick={() => c.openDropCapModal()} />
      </Group>
      <Group label="Эмодзи">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="emoji" label="Эмодзи" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 262 }}>
              <div className="p-2 grid gap-[2px]" style={{ gridTemplateColumns: "repeat(8, 30px)" }}>
                {EMOJIS.map((s, i) => <button key={i} className="sym-cell" style={{ fontSize: 18 }} onClick={() => { ed.exec("insertText", s); close(); }}>{s}</button>)}
              </div>
              <MenuSep />
              <MenuItem label="Все эмодзи и категории…" onClick={() => { close(); c.openSymbolModal("emoji"); }} />
            </div>
          )}
        </Pop>
      </Group>
    </>
  );
}

/* ============ LAYOUT ============ */
function Layout({ c }: { c: AppCtx }) {
  const { ed, page } = c;
  const mg = (t: number, r: number, b: number, l: number) => c.setPage({ margins: { t, r, b, l } });
  const presets: [string, string, [number, number, number, number]][] = [
    ["Обычные", "Верхнее 2,54 см · Нижнее 2,54 см · Левое 2,54 см · Правое 2,54 см", [2.54, 2.54, 2.54, 2.54]],
    ["Узкие", "Верхнее 1,27 см · Нижнее 1,27 см · Левое 1,27 см · Правое 1,27 см", [1.27, 1.27, 1.27, 1.27]],
    ["Средние", "Верхнее 2,54 см · Нижнее 2,54 см · Левое 1,91 см · Правое 1,91 см", [2.54, 1.91, 2.54, 1.91]],
    ["Широкие", "Верхнее 2,54 см · Нижнее 2,54 см · Левое 5,08 см · Правое 5,08 см", [2.54, 5.08, 2.54, 5.08]],
  ];
  return (
    <>
      <Group label="Параметры страницы" launcher onLauncher={c.openPageSetupModal}>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="margins" label="Поля" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 360 }}>
              {presets.map(([n, d, v]) => (
                <MenuItem key={n} icon="margins" label={<span><b>{n}</b><br /><span className="text-[11px] text-[#616161]">{d}</span></span>} onClick={() => { mg(...v); close(); }} />
              ))}
              <MenuSep />
              <MenuItem icon="settings" label="Настраиваемые поля и переплёт…" onClick={() => { close(); c.openPageSetupModal(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="orientation" label="Ориентация" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Книжная" checked={!page.landscape} onClick={() => { c.setPage({ landscape: false }); close(); }} />
              <MenuItem label="Альбомная" checked={page.landscape} onClick={() => { c.setPage({ landscape: true }); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="size" label="Размер" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              {(Object.keys(PAGE_CM) as PageSize[]).map((k) => (
                <MenuItem key={k} label={<span><b>{k}</b> <span className="text-[11px] text-[#616161]">{PAGE_CM[k][0]} × {PAGE_CM[k][1]} см</span></span>} checked={!page.customCm && page.size === k} onClick={() => { c.setPage({ size: k, customCm: undefined }); close(); }} />
              ))}
              {page.customCm && (
                <MenuItem label={<span><b>Пользовательский</b> <span className="text-[11px] text-[#616161]">{page.customCm[0]} × {page.customCm[1]} см</span></span>} checked onClick={close} />
              )}
              <MenuSep />
              <MenuItem icon="settings" label="Другие размеры бумаги…" onClick={() => { close(); c.openPageSetupModal(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="columns" label="Колонки" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              {([1, 2, 3] as const).map((n) => <MenuItem key={n} label={["Одна", "Две", "Три"][n - 1]} checked={page.columns === n} onClick={() => { c.setPage({ columns: n, colWidthsCm: undefined }); close(); }} />)}
              <MenuSep />
              <MenuItem icon="settings" label="Другие колонки…" onClick={() => { close(); c.openColumnsModal(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="breaks" label="Разрывы" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="pageBreak" label="Страница" onClick={() => { ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><p><br></p>'); close(); }} />
              <MenuItem icon="columns" label="Столбец" onClick={() => { ed.insertHTML('<div class="colbrk" contenteditable="false" style="break-after:column"><span>Разрыв столбца</span></div><p><br></p>'); close(); }} />
              <MenuSep />
              <MenuItem icon="breaks" label="Раздел: со следующей страницы" onClick={() => { ed.insertHTML('<div class="secbrk" data-break="nextPage" contenteditable="false"><span>Разрыв раздела (со следующей страницы)</span></div><p><br></p>'); close(); }} />
              <MenuItem icon="breaks" label="Раздел: непрерывный" onClick={() => { ed.insertHTML('<div class="secbrk" data-break="continuous" contenteditable="false"><span>Разрыв раздела (непрерывный)</span></div><p><br></p>'); close(); }} />
              <MenuItem icon="breaks" label="Раздел: чётная страница" onClick={() => { ed.insertHTML('<div class="secbrk" data-break="evenPage" contenteditable="false"><span>Разрыв раздела (чётная страница)</span></div><p><br></p>'); close(); }} />
              <MenuItem icon="breaks" label="Раздел: нечётная страница" onClick={() => { ed.insertHTML('<div class="secbrk" data-break="oddPage" contenteditable="false"><span>Разрыв раздела (нечётная страница)</span></div><p><br></p>'); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="lineNumbers" label={"Нумерация\nстрок"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Нет" checked={!page.lineNumbers} onClick={() => { c.setPage({ lineNumbers: false }); close(); }} />
              <MenuItem label="Непрерывная" checked={page.lineNumbers && (!page.lineNumRestart || page.lineNumRestart === "continuous")} onClick={() => { c.setPage({ lineNumbers: true, lineNumRestart: "continuous" }); close(); }} />
              <MenuItem label="На каждой странице" checked={page.lineNumbers && page.lineNumRestart === "newPage"} onClick={() => { c.setPage({ lineNumbers: true, lineNumRestart: "newPage" }); close(); }} />
              <MenuItem label="В каждом разделе" checked={page.lineNumbers && page.lineNumRestart === "newSection"} onClick={() => { c.setPage({ lineNumbers: true, lineNumRestart: "newSection" }); close(); }} />
              <MenuSep />
              <MenuItem icon="settings" label="Параметры нумерации…" onClick={() => { close(); c.openPageSetupModal(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Абзац" launcher onLauncher={() => openParagraphDialog(c)}>
        <div className="rb-spins">
          <div>
            <div className="rb-spin-head">{tr(c.uiLang, "Отступ")}</div>
            <Spin label="Слева:" icon="indentL" unit="см" value={ed.block.left} step={0.25} onChange={(v) => ed.applyBlock((el) => { el.style.marginLeft = v + "cm"; })} />
            <Spin label="Справа:" icon="indentR" unit="см" value={ed.block.right} step={0.25} onChange={(v) => ed.applyBlock((el) => { el.style.marginRight = v + "cm"; })} />
          </div>
          <div>
            <div className="rb-spin-head">{tr(c.uiLang, "Интервал")}</div>
            <Spin label="Перед:" icon="spaceBefore" unit="пт" value={ed.block.before} step={6} onChange={(v) => ed.applyBlock((el) => { el.style.marginTop = v + "pt"; })} />
            <Spin label="После:" icon="spaceAfter" unit="пт" value={ed.block.after} step={6} onChange={(v) => ed.applyBlock((el) => { el.style.marginBottom = v + "pt"; })} />
          </div>
        </div>
      </Group>
      <Group label="Фон страницы">
        <Big icon="watermark" label="Подложка" onClick={c.openWatermarkModal} />
        <Big icon="pageBorders" label={"Границы\nстраницы"} onClick={() => c.openPageBgBorderModal("border")} />
        <Big icon="pageColor" label={"Цвет\nстраницы"} onClick={() => c.openPageBgBorderModal("bg")} />
      </Group>
    </>
  );
}

/* ============ REFERENCES ============ */
function References({ c }: { c: AppCtx }) {
  const { ed } = c;
  const hasToc = !!ed.ref.current?.querySelector("[data-toc]");
  const hasFn = !!ed.ref.current?.querySelector(".fn-area");
  const hasEn = !!ed.ref.current?.querySelector(".en-area");
  void ed.version;
  const L = c.uiLang;
  return (
    <>
      <Group label={t(L, "rbToc")}>
        <Big icon="toc" label={"Вставить\nоглавление"} onClick={() => insertToc(c)} />
        <div className="rb-col">
          <SmallRow icon="settings" label="Параметры оглавления…" onClick={c.openTocOptionsModal} />
          <SmallRow icon="refresh" label="Обновить все поля (F9)" onClick={c.updateAllFields} />
          <SmallRow icon="trash" label="Удалить оглавление" disabled={!hasToc} onClick={() => { ed.ref.current?.querySelector("[data-toc]")?.remove(); ed.bump(); }} />
        </div>
      </Group>
      <Group label={t(L, "rbFootnotes")}>
        <Big icon="footnote" label={"Вставить\nсноску"} onClick={() => addNote(c, "fn")} />
        <div className="rb-col">
          <SmallRow icon="endnote" label="Вставить концевую сноску" onClick={() => addNote(c, "en")} />
          <SmallRow icon="settings" label="Параметры сносок…" onClick={c.openFootnoteOptionsModal} />
          <SmallRow icon="showFn" label="Перейти к сноскам" disabled={!hasFn && !hasEn} onClick={() => (ed.ref.current?.querySelector(".fn-area") || ed.ref.current?.querySelector(".en-area"))?.scrollIntoView({ block: "center" })} />
        </div>
      </Group>
      <Group label={t(L, "rbCitations")}>
        <Big icon="cite" label={"Диспетчер\nисточников"} onClick={c.openSourceManagerModal} />
        <div className="rb-col">
          <SmallRow icon="bookmark" label="Закладки…" onClick={c.openBookmarksModal} />
          <SmallRow icon="field" label="Вставить поле…" onClick={c.openInsertFieldModal} />
        </div>
      </Group>
      <Group label={t(L, "rbCaptions")}>
        <Big icon="caption" label={"Вставить\nподпись"} onClick={c.openCaptionModal} />
        <Big icon="link" label={"Перекрёстная\nссылка"} onClick={c.openCrossRefModal} />
        <div className="rb-col">
          <SmallRow icon="list" label="Указатель (XE / INDEX)…" onClick={c.openIndexEntryModal} />
          <SmallRow icon="toc" label="Таблица ссылок (TA / TOA)…" onClick={c.openToaModal} />
        </div>
      </Group>
    </>
  );
}

/* ============ REVIEW ============ */
export function statsInfo(c: AppCtx) {
  const s = c.ed.stats;
  const text = c.ed.getText();
  const sentences = (text.match(/[.!?…]+(\s|$)/g) || []).length || (s.words ? 1 : 0);
  c.info("Статистика", (
    <table className="stats-tbl"><tbody>
      <tr><td>Страниц</td><td>{Math.max(1, c.pages)}</td></tr>
      <tr><td>Слов</td><td>{s.words}</td></tr>
      <tr><td>Знаков (без пробелов)</td><td>{s.charsNoSpace}</td></tr>
      <tr><td>Знаков (с пробелами)</td><td>{s.chars}</td></tr>
      <tr><td>Абзацев</td><td>{s.paras}</td></tr>
      <tr><td>Предложений</td><td>{sentences}</td></tr>
    </tbody></table>
  ));
}
function readabilityCheck(c: AppCtx) {
  const t = c.ed.getText();
  const w = c.ed.stats.words;
  const sn = Math.max(1, (t.match(/[.!?…]+(\s|$)/g) || []).length);
  const avg = (w / sn).toFixed(1);
  const noAlt = Array.from(c.ed.ref.current?.querySelectorAll("img") ?? []).filter((i) => !i.alt).length;
  c.info("Проверка читаемости", (
    <div>
      <p>Среднее число слов в предложении: <b>{avg}</b></p>
      <p>Оценка: <b>{+avg <= 14 ? "легко читается" : +avg <= 22 ? "средняя сложность" : "сложно для чтения"}</b></p>
      <p>Изображения без альтернативного текста: <b>{noAlt}</b></p>
    </div>
  ));
}
function openTranslate(c: AppCtx, text: string) {
  const trimmed = text.trim();
  if (!trimmed) { c.toast("Нет текста для перевода"); return; }
  void c.ask("Внешний перевод", [{ key: "ok", label: `Текст (${trimmed.length} симв.) будет передан во внешнюю службу translate.google.com. Продолжить?`, type: "group" }], "Открыть перевод").then((r) => {
    if (!r) return;
    const a = document.createElement("a");
    a.href = "https://translate.google.com/?sl=auto&tl=ru&text=" + encodeURIComponent(trimmed.slice(0, 4000));
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.click();
  });
}
function Review({ c }: { c: AppCtx }) {
  const { ed } = c;
  const hasCm = c.comments.length > 0;
  void ed.version;
  const nChanges = ed.ref.current?.querySelectorAll("ins.tc, del.tc").length ?? 0;
  const nUnread = ed.ref.current?.querySelectorAll("ins.tc:not([data-read]), del.tc:not([data-read])").length ?? 0;
  const L = c.uiLang;
  return (
    <>
      <Group label={t(L, "rbProofing")}>
        <Big icon="editor" label={t(L, "rbEditor")} onClick={c.openEditorPane} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="spell" label={t(L, "optProofing")} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label={t(L, "spellCheckTyping")} checked={c.spell} onClick={() => { c.setSpell(!c.spell); close(); }} />
              <MenuItem label="Открыть панель «Редактор» и словарь…" onClick={() => { c.openEditorPane(); close(); }} />
            </div>
          )}
        </Pop>
        <Big icon="thesaurus" label={t(L, "rbThesaurus")} onClick={c.openThesaurusModal} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="stats" label={t(L, "rbWordCount")} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="stats" label="Показать статистику документа" onClick={() => { statsInfo(c); close(); }} />
              <MenuItem icon="readability" label="Проверка читаемости" onClick={() => { close(); readabilityCheck(c); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Речь и доступность">
        <Big icon="readAloud" label={t(L, "rbReadAloud")} active={c.readAloudActive} onClick={c.toggleReadAloud} />
        <Big icon="access" label={t(L, "rbAccessibility")} onClick={c.openAccessibilityModal} />
        <Big icon="readability" label={t(L, "readability")} onClick={() => readabilityCheck(c)} />
      </Group>
      <Group label="Перевод">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="translate" label="Перевод" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Перевести выделенный фрагмент…" onClick={() => { close(); openTranslate(c, window.getSelection()?.toString() || ""); }} />
              <MenuItem label="Перевести документ…" onClick={() => { close(); openTranslate(c, ed.getText()); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Примечания">
        <Big icon="commentPlus" label={"Создать\nпримечание"} onClick={c.addComment} />
        <Big icon="commentPrev" label="Предыдущее" disabled={!hasCm} onClick={() => c.stepComment(-1)} />
        <Big icon="commentNext" label="Следующее" disabled={!hasCm} onClick={() => c.stepComment(1)} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="commentDel" label="Удалить" chev disabled={!hasCm} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Удалить последнее" onClick={() => { c.deleteComment(c.comments[c.comments.length - 1].id); close(); }} />
              <MenuItem label="Удалить все примечания" onClick={() => { c.deleteComment("all"); close(); }} />
            </div>
          )}
        </Pop>
        <Big icon="comment" label={"Показать\nпримечания"} active={c.view.comments} onClick={() => c.toggleView("comments")} />
      </Group>
      <Group label="Отслеживание">
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="track" size={16} /><span>{tr(L, "Отслеживать изменения:")}</span></div>
          <select className="rb-select" value={c.tracking ? "on" : "off"} onChange={(e) => {
            if (c.trackingLocked) { c.toast("Отслеживание заблокировано паролем"); c.openLockTrackingModal(); return; }
            c.setTracking(e.target.value === "on");
          }} style={{ width: 120 }}>
            <option value="off">{tr(L, "Отключено")}</option>
            <option value="on">{tr(L, "Включено")}</option>
          </select>
        </div>
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="filter" size={16} /><span>{tr(L, "Разметка:")}</span></div>
          <select className="rb-select" value={c.markup} onChange={(e) => c.setMarkup(e.target.value)} style={{ minWidth: 184, maxWidth: 230, width: "auto" }}>
            <option value="all">{tr(L, "Все исправления")}</option>
            <option value="simple">{tr(L, "Простая разметка")}</option>
            <option value="none">{tr(L, "Без исправлений")}</option>
            <option value="orig">{tr(L, "Исходный документ")}</option>
          </select>
        </div>
        <Big icon="reviewPane" label={"Область\nрецензии"} active={c.reviewPane} onClick={() => c.setReviewPane(!c.reviewPane)} />
        <Big icon="lock" label={c.trackingLocked ? "Снять\nблок." : "Блок.\nправок"} active={c.trackingLocked} onClick={c.openLockTrackingModal} />
      </Group>
      <Group label="Изменения">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="accept" label="Принять" chev onClick={toggle} />}>
          {(close) => (<div style={{ width: 238 }}>
            <MenuItem label="Принять и перейти к следующему" onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); close(); return; } ed.resolve(true, false); ed.goChange(1); close(); }} />
            <MenuItem label="Принять это изменение" onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); close(); return; } ed.resolve(true, false); close(); }} />
            <MenuItem label="Принять все изменения" disabled={!nChanges} onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); close(); return; } ed.resolve(true, true); close(); }} />
          </div>)}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="reject" label="Отклонить" chev onClick={toggle} />}>
          {(close) => (<div style={{ width: 238 }}>
            <MenuItem label="Отклонить и перейти к следующему" onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); close(); return; } ed.resolve(false, false); ed.goChange(1); close(); }} />
            <MenuItem label="Отклонить это изменение" onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); close(); return; } ed.resolve(false, false); close(); }} />
            <MenuItem label="Отклонить все изменения" disabled={!nChanges} onClick={() => { if (c.trackingLocked) { c.openLockTrackingModal(); close(); return; } ed.resolve(false, true); close(); }} />
          </div>)}
        </Pop>
        <Big icon="back" label="Назад" onClick={() => ed.goChange(-1)} />
        <Big icon="next" label="Далее" onClick={() => ed.goChange(1)} />
        <Big icon="markRead" label={"Пометить\nпрочтенными"} disabled={!nUnread} onClick={() => { const els = ed.ref.current?.querySelectorAll("ins.tc:not([data-read]), del.tc:not([data-read])") ?? []; els.forEach((e) => e.setAttribute("data-read", "1")); ed.bump(); c.toast(`Помечено как прочтённые: ${els.length}`); }} />
      </Group>
      <Group label="Сравнить и защита">
        <Big icon="compare" label={"Сравнить /\nОбъединить"} onClick={c.openCompareModal} />
        <Big icon="shield" label={"Ограничить\nправку"} active={c.restrictMode !== "none"} onClick={c.openRestrictModal} />
      </Group>
    </>
  );
}

/* ============ DESIGN (КОНСТРУКТОР) ============ */
function styleSetPreview(id: string): React.CSSProperties {
  switch (id) {
    case "modern": return { fontWeight: 700, color: "var(--aw-accent1, #0f6cbd)", letterSpacing: "-0.02em", lineHeight: 1.2 };
    case "academic": return { fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, color: "#111", lineHeight: 1.2 };
    case "ruled": return { display: "inline-block", lineHeight: 1.15, fontWeight: 600, color: "var(--aw-dark2, #0f4761)", borderBottom: "2px solid var(--aw-accent1, #0f6cbd)", paddingBottom: 1 };
    case "compact": return { fontSize: 13, fontWeight: 700, color: "#242424", lineHeight: 1.2 };
    case "elegant": return { display: "inline-block", lineHeight: 1.15, fontSize: 12, fontWeight: 400, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--aw-dark2, #103b5c)", borderTop: "1px solid var(--aw-accent1, #0f6cbd)", borderBottom: "1px solid var(--aw-accent1, #0f6cbd)", padding: "1px 4px" };
    case "business": return { display: "inline-block", lineHeight: 1.15, fontWeight: 600, color: "var(--aw-dark2, #0e2841)", borderLeft: "3px solid var(--aw-accent1, #0f6cbd)", paddingLeft: 5 };
    case "editorial": return { fontFamily: "'Palatino Linotype', Georgia, serif", fontWeight: 700, fontSize: 15, color: "#111", lineHeight: 1.2 };
    default: return { fontFamily: "'Aptos Display', Aptos, Calibri, sans-serif", fontWeight: 400, color: "#0f4761", lineHeight: 1.2 };
  }
}

function Design({ c }: { c: AppCtx }) {
  const allThemes = designStore.allThemes();
  const wmPresets = [
    ["КОНФИДЕНЦИАЛЬНО", true],
    ["ЧЕРНОВИК", true],
    ["ОБРАЗЕЦ", true],
    ["НЕ КОПИРОВАТЬ", true],
    ["СРОЧНО", false],
    ["КОПИЯ", false],
  ] as const;
  return (
    <>
      <Group label="Темы">
        <Pop menuClass="styles-menu" trigger={({ toggle, open }) => <Big open={open} icon="theme" label="Темы" chev onClick={toggle} />}>
          {(close) => (
            <div className="styles-gallery" style={{ width: 390 }}>
              <div className="sg-title">{tr(c.uiLang, "Встроенные и пользовательские темы")}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, marginBottom: 6 }}>
                {allThemes.map((t) => {
                  const ct = COLOR_THEMES.find((x) => x.id === t.colorThemeId) || COLOR_THEMES[0];
                  const pal = t.customColors || ct.colors;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={"aw-theme-card" + (c.activeThemeId === t.id ? " is-active" : "")}
                      onClick={() => { c.applyTheme(t.id); close(); }}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>{t.name}{t.custom ? " (польз.)" : ""}</span>
                      <div className="aw-theme-swatches">
                        {pal.slice(4, 9).map((col, idx) => <span key={idx} style={{ background: col }} />)}
                      </div>
                    </button>
                  );
                })}
              </div>
              <MenuSep />
              <MenuItem icon="settings" label="Настроить и сохранить тему…" onClick={() => { close(); c.openThemeEditorModal("colors"); }} />
              <MenuItem icon="star" label="Сделать темой по умолчанию" onClick={() => { c.setDefaultTheme(); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Форматирование документа" launcher onLauncher={() => c.setStylesPane(!c.stylesPane)}>
        <div className="rb-styles">
          {STYLE_SETS.slice(0, 3).map((s) => (
            <button
              key={s.id}
              type="button"
              className={"style-card" + (c.activeStyleSetId === s.id ? " sel" : "")}
              title={s.description}
              onClick={() => c.applyStyleSet(s.id)}
            >
              <span className="sc-t" style={styleSetPreview(s.id)}>Заголовок</span>
              <span className="sc-s">{s.name}</span>
            </button>
          ))}
          <Pop align="right" menuClass="styles-menu" trigger={({ toggle }) => (
            <button type="button" className="style-more" onClick={toggle} title={tr(c.uiLang, "Больше наборов стилей")}><ChevIcon /></button>
          )}>
            {(close) => (
              <div className="styles-gallery">
                <div className="sg-title">{tr(c.uiLang, "Наборы стилей документа")}</div>
                <div className="sg-grid">
                  {STYLE_SETS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={"style-card sg-card" + (c.activeStyleSetId === s.id ? " sel" : "")}
                      title={s.description}
                      onClick={() => { c.applyStyleSet(s.id); close(); }}
                    >
                      <span className="sc-t" style={styleSetPreview(s.id)}>Заголовок</span>
                      <span className="sc-s">{s.name}</span>
                    </button>
                  ))}
                </div>
                <MenuSep />
                <MenuItem icon="settings" label="Настроить тему…" onClick={() => { close(); c.openThemeEditorModal("colors"); }} />
                <MenuItem label="Панель стилей" checked={c.stylesPane} onClick={() => { close(); c.setStylesPane(!c.stylesPane); }} />
                <MenuItem icon="star" label="Сделать оформлением по умолчанию" onClick={() => { c.setDefaultTheme(); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </Group>
      <Group label="Параметры темы">
        <Big icon="colors" label="Цвета" onClick={() => c.openThemeEditorModal("colors")} />
        <Big icon="themeFonts" label="Шрифты" onClick={() => c.openThemeEditorModal("fonts")} />
        <Big icon="textEffects" label="Эффекты" onClick={() => c.openThemeEditorModal("effects")} />
        <Big icon="star" label={"По\nумолчанию"} onClick={c.setDefaultTheme} />
      </Group>
      <Group label="Фон страницы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="watermark" label="Подложка" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              {wmPresets.map(([txt, diag]) => (
                <MenuItem key={txt} label={txt} onClick={() => { c.setPage({ watermark: { kind: "text", text: txt, diagonal: diag, opacity: 0.25, color: "#808080", sizePt: 64 } }); c.toast(`Подложка: ${txt}`); close(); }} />
              ))}
              <MenuSep />
              <MenuItem label="Настраиваемая подложка…" onClick={() => { close(); c.openWatermarkModal(); }} />
              <MenuItem icon="trash" label="Удалить подложку" onClick={() => { c.setPage({ watermark: { kind: "none" } }); c.toast("Подложка удалена"); close(); }} />
            </div>
          )}
        </Pop>
        <Big icon="pageColor" label={"Цвет\nстраницы"} onClick={() => c.openPageBgBorderModal("bg")} />
        <Big icon="pageBorders" label={"Границы\nстраниц"} onClick={() => c.openPageBgBorderModal("border")} />
      </Group>
    </>
  );
}

/* ============ MAILINGS (РАССЫЛКИ) ============ */
function Mailings({ c }: { c: AppCtx }) {
  return (
    <>
      <Group label="Создать">
        <Big icon="envelope" label="Конверты" onClick={() => c.openEnvelopesModal("envelope")} />
        <Big icon="labelTag" label="Наклейки" onClick={() => c.openEnvelopesModal("label")} />
      </Group>
      <Group label="Начать слияние">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="mailings" label={"Начать\nслияние"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem icon="page" label="Письма" checked={c.mailMode === "letters"} onClick={() => { c.setMailMode("letters"); c.toast("Режим слияния: Письма"); close(); }} />
              <MenuItem icon="mailings" label="Сообщения эл. почты" checked={c.mailMode === "email"} onClick={() => { c.setMailMode("email"); c.toast("Режим слияния: Email"); close(); }} />
              <MenuItem icon="envelope" label="Конверты…" onClick={() => { close(); c.openEnvelopesModal("envelope"); }} />
              <MenuItem icon="labelTag" label="Наклейки…" onClick={() => { close(); c.openEnvelopesModal("label"); }} />
              <MenuItem icon="list" label="Каталог / справочник" checked={c.mailMode === "catalog"} onClick={() => { c.setMailMode("catalog"); c.toast("Режим слияния: Каталог"); close(); }} />
            </div>
          )}
        </Pop>
        <Big icon="users" label={"Выбрать\nполучателей"} onClick={c.openMailRecipientsModal} />
      </Group>
      <Group label="Составление документа и вставка полей">
        <Big icon="address" label={"Блок\nадреса"} onClick={() => c.insertMailField("address")} />
        <Big icon="greeting" label={"Строка\nприветствия"} onClick={() => c.insertMailField("greeting")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="mergeField" label={"Поле\nслияния"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              {c.mailFields.length ? c.mailFields.map((f) => (
                <MenuItem key={f} label={`«${f}»`} onClick={() => { c.insertMailField("field", f); close(); }} />
              )) : <MenuItem label="(нет колонок)" disabled />}
            </div>
          )}
        </Pop>
        <Big icon="filter" label={"Правила\nIF/ELSE"} onClick={c.openMailRulesModal} />
      </Group>
      <Group label="Просмотр результатов">
        <Big icon="preview" label={"Просмотр\nрезультатов"} active={c.mailPreview} onClick={() => c.setMailPreview(!c.mailPreview)} />
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="users" size={16} /><span>{tr(c.uiLang, "Запись:")}</span></div>
          <div className="rb-mail-nav">
            <Sq title="Предыдущая запись" disabled={!c.mailCount || c.mailIndex <= 0} onClick={() => c.setMailIndex(Math.max(0, c.mailIndex - 1))}><Icon name="chevR" size={14} className="rot180" /></Sq>
            <span className="rb-mail-count">{c.mailCount ? `${c.mailIndex + 1} / ${c.mailCount}` : "0 / 0"}</span>
            <Sq title="Следующая запись" disabled={!c.mailCount || c.mailIndex >= c.mailCount - 1} onClick={() => c.setMailIndex(Math.min(c.mailCount - 1, c.mailIndex + 1))}><Icon name="chevR" size={14} /></Sq>
          </div>
        </div>
      </Group>
      <Group label="Завершить">
        <Big icon="mergeDocs" label={"Найти и\nобъединить"} onClick={c.openMailFinishModal} />
      </Group>
    </>
  );
}

/* ============ DEVELOPER (РАЗРАБОТЧИК) ============ */
function Developer({ c }: { c: AppCtx }) {
  return (
    <>
      <Group label="Код и надстройки">
        <Big icon="macro" label="Макросы" onClick={c.openMacrosModal} />
        <Big icon="addins" label="Надстройки" onClick={c.openAddinsModal} />
        <Big icon="shield" label="Безопасность" onClick={c.openMacrosModal} />
      </Group>
      <Group label="Элементы управления">
        <Big icon="control" label={"Обычный\nтекст"} onClick={() => c.insertContentControl("plainText")} />
        <Big icon="textbox" label={"Форматир.\nтекст"} onClick={() => c.insertContentControl("richText")} />
        <Big icon="checkboxCtrl" label="Флажок" onClick={() => c.insertContentControl("checkBox")} />
        <Big icon="dateCtrl" label={"Выбор\nдаты"} onClick={() => c.insertContentControl("datePicker")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="list" label={"Ещё\nэлементы"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              {(["comboBox", "dropDown", "picture", "buildingBlock", "repeating"] as const).map((k) => (
                <MenuItem key={k} label={CONTROL_META[k].label} onClick={() => { c.insertContentControl(k); close(); }} />
              ))}
              <MenuSep />
              <div className="menu-head">{tr(c.uiLang, "Устаревшие формы (Legacy)")}</div>
              {(["legacyText", "legacyCheck", "legacyDrop"] as const).map((k) => (
                <MenuItem key={k} label={CONTROL_META[k].label} onClick={() => { c.insertContentControl(k); close(); }} />
              ))}
            </div>
          )}
        </Pop>
        <div className="rb-col">
          <SmallRow icon="design" label="Режим конструктора" open={c.designMode} onClick={() => c.setDesignMode(!c.designMode)} />
          <SmallRow icon="settings" label="Свойства элемента" onClick={c.openControlPropsModal} />
        </div>
      </Group>
      <Group label="XML">
        <Big icon="xmlCode" label={"Область\nXML"} active={c.xmlPane} onClick={() => c.setXmlPane(!c.xmlPane)} />
      </Group>
      <Group label="Шаблоны">
        <Big icon="organizer" label="Организатор" onClick={c.openOrganizerModal} />
      </Group>
    </>
  );
}

/* ============ VIEW ============ */
function View({ c }: { c: AppCtx }) {
  const zooms = [50, 75, 90, 100, 125, 150, 200];
  const sel = zooms.includes(c.zoom) ? c.zoom : "custom";
  const hasFn = !!c.ed.ref.current?.querySelector(".fn-area");
  const hasEn = !!c.ed.ref.current?.querySelector(".en-area");
  const vm = c.view.viewMode || "print";
  const L = c.uiLang;
  return (
    <>
      <Group label={t(L, "rbViews")}>
        <Big icon="readMode" label={"Режим\nчтения"} active={c.view.immersive} onClick={() => c.toggleView("immersive")} />
        <Big icon="singlePage" label={"Разметка\nстраницы"} active={vm === "print"} onClick={() => c.setViewMode("print")} />
        <Big icon="webLayout" label={"Веб-\nдокумент"} active={vm === "web"} onClick={() => c.setViewMode("web")} />
        <Big icon="outlineView" label="Структура" active={vm === "outline"} onClick={() => c.setViewMode("outline")} />
        <Big icon="draftView" label="Черновик" active={vm === "draft"} onClick={() => c.setViewMode("draft")} />
      </Group>
      <Group label="Перемещение страниц">
        <Big icon="sideToSide" label={"Рядом\n(книгой)"} active={!!c.view.sideToSide} onClick={() => c.toggleView("sideToSide")} />
      </Group>
      <Group label={t(L, "rbZoom")}>
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="zoomSearch" size={16} /><span>{t(L, "rbZoom")}:</span></div>
          <select className="rb-select" style={{ width: 74 }} value={sel} onChange={(e) => c.setZoom(+e.target.value)}>
            {sel === "custom" && <option value="custom">{c.zoom}%</option>}
            {zooms.map((z) => <option key={z} value={z}>{z}%</option>)}
          </select>
        </div>
        <Big icon="zoomSearch" label="Диалог" onClick={c.openZoomModal} />
        <Big icon="zoom100" label="100%" onClick={() => c.setZoom(100)} />
      </Group>
      <Group label={t(L, "rbShow")}>
        <div className="rb-col">
          <SmallRow icon="ruler" label={t(L, "rbShowRuler")} open={c.view.ruler} onClick={() => c.toggleView("ruler")} />
          <SmallRow icon="rulerV" label={t(L, "rbShowVRuler")} open={!!c.view.vRuler} onClick={() => c.toggleView("vRuler")} />
          <SmallRow icon="gridlines" label={t(L, "rbGridlines")} open={!!c.view.gridlines} onClick={() => c.toggleView("gridlines")} />
        </div>
        <Big icon="navigation" label={t(L, "navigation")} active={c.view.nav} onClick={() => c.toggleView("nav")} />
        <Big icon="header" label="Колонтитулы" active={c.view.headers} onClick={() => c.toggleView("headers")} />
        <Big icon="layers" label={"Область\nвыделения"} active={c.selectionPane} onClick={() => c.setSelectionPane(!c.selectionPane)} />
        <Big icon="footnote" label="Сноски" disabled={!hasFn} onClick={() => c.ed.ref.current?.querySelector(".fn-area")?.scrollIntoView({ block: "center" })} />
        <Big icon="endnote" label={"Концевые\nсноски"} disabled={!hasEn} onClick={() => c.ed.ref.current?.querySelector(".en-area")?.scrollIntoView({ block: "center" })} />
      </Group>
      <Group label={t(L, "rbWindow")}>
        <Big icon="newDoc" label={"Новое\nокно"} onClick={c.newWindowTab} />
        <div className="rb-col">
          <SmallRow icon="breaks" label="Разделить окно" open={c.splitView} onClick={() => c.setSplitView(!c.splitView)} />
          <SmallRow icon="sideToSide" label="Рядом (сравнение)" open={c.compareView} disabled={c.openDocsCount < 2} onClick={() => c.setCompareView(!c.compareView)} />
          <SmallRow icon="refresh" label="Синхр. прокрутка" open={c.syncScroll && c.compareView} disabled={!c.compareView} onClick={() => c.setSyncScroll(!c.syncScroll)} />
        </div>
        <Big icon="lock" label={"Только\nчтение"} active={c.readOnly} onClick={() => c.setReadOnly(!c.readOnly)} />
      </Group>
    </>
  );
}

/* ============ HELP ============ */
function Help({ c }: { c: AppCtx }) {
  return (
    <Group label={t(c.uiLang, "rbHelp")}>
      <Big icon="help" label={"Справка\nи поиск"} onClick={c.openHelpModal} />
      <Big icon="tellMe" label={"Найти\nкоманду"} onClick={c.openTellMe} />
      <Big icon="support" label={"Справка и\nдиагностика"} onClick={() => c.info("Сведения о приложении", <p>AuraWord работает локально и не отправляет документы на удалённые серверы. Для диагностики используйте локальный журнал и экспорт DOCX.</p>)} />
      <Big icon="feedback" label={"Локальная\nзаметка-отзыв"} onClick={() => c.ask("Локальный отзыв", [{ key: "t", label: "Текст заметки (сохраняется только на этом устройстве)", type: "textarea" }], "Сохранить").then((r) => r?.t && c.toast(saveFeedbackLocally(r.t)))} />
      <Big icon="access" label={"Специальные\nвозможности"} onClick={() => c.info("Специальные возможности", <p>Полная навигация с клавиатуры, горячие клавиши Word, иммерсивное средство чтения с озвучиванием, масштабирование и проверка читаемости (Рецензирование → Проверка читаемости).</p>)} />
      <Big icon="whatsNew" label={"Новые\nвозможности"} onClick={() => c.info("Новые возможности", <ul className="list-disc pl-5"><li>Реальная модель пагинации и разрывов разделов</li><li>Колонтитулы первой, чётной и нечётной страниц</li><li>Изолированный журнал версий для каждого документа</li><li>Точное сохранение размеров страниц DOCX (w:pgSz)</li><li>Диктовка (браузерная служба речи)</li></ul>)} />
    </Group>
  );
}

/* ============ CONTEXT: TABLE / IMAGE ============ */
function TableTab({ c }: { c: AppCtx }) {
  const op = (o: string) => () => tableOp(c, o);
  const cell = currentCell();
  const tbl = cell?.closest("table") as HTMLTableElement | null;
  const has = (cls: string) => !!tbl?.classList.contains(cls);
  const alignCell = (v: string, h: string) => () => {
    c.ed.restore();
    cellsOfSelection().forEach((x) => { x.style.verticalAlign = v; x.style.textAlign = h; });
    c.ed.bump();
  };
  return (
    <>
      <Group label="Строки и столбцы">
        <div className="rb-col"><SmallRow icon="plus" label="Строка выше" onClick={op("rowAbove")} /><SmallRow icon="plus" label="Строка ниже" onClick={op("rowBelow")} /><SmallRow icon="trash" label="Удалить строку" onClick={op("delRow")} /></div>
        <div className="rb-col"><SmallRow icon="plus" label="Столбец слева" onClick={op("colLeft")} /><SmallRow icon="plus" label="Столбец справа" onClick={op("colRight")} /><SmallRow icon="trash" label="Удалить столбец" onClick={op("delCol")} /></div>
        <Big icon="trash" label={"Удалить\nтаблицу"} onClick={op("delTable")} />
      </Group>
      <Group label="Объединение">
        <div className="rb-col">
          <SmallRow icon="table" label="Объединить ячейки" onClick={op("merge")} />
          <SmallRow icon="table" label="Разделить ячейку" onClick={op("split")} />
          <SmallRow icon="breaks" label="Разделить таблицу" onClick={op("splitTable")} />
        </div>
        <div className="rb-col">
          <SmallRow icon="toc" label="Строка заголовка" onClick={op("header")} />
          <SmallRow icon="pageBreak" label="Не разрывать строку" onClick={op("cantSplit")} />
          <SmallRow icon="settings" label="Свойства таблицы…" onClick={c.openTablePropsModal} />
        </div>
      </Group>
      <Group label="Данные">
        <div className="rb-col">
          <SmallRow icon="sort" label="Сортировка…" onClick={c.openTableSortModal} />
          <SmallRow icon="list" label="В текст / из текста…" onClick={c.openConvertTextTableModal} />
          <SmallRow icon="equation" label="Формула…" onClick={c.openTableFormulaModal} />
        </div>
      </Group>
      <Group label="Размер и автоподбор">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="size" label={"Авто-\nподбор"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="По содержимому" onClick={() => { op("autofitContent")(); close(); }} />
              <MenuItem label="По ширине окна" onClick={() => { op("autofitWindow")(); close(); }} />
              <MenuItem label="Фиксированная ширина" onClick={() => { op("autofitFixed")(); close(); }} />
              <MenuSep />
              <MenuItem label="Выровнять ширину столбцов" onClick={() => { op("distCols")(); close(); }} />
              <MenuItem label="Выровнять высоту строк" onClick={() => { op("distRows")(); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Выравнивание">
        <div className="grid grid-cols-3 gap-0.5 p-0.5">
          {([
            ["top", "left", "Сверху слева", "↖"], ["top", "center", "Сверху по центру", "↑"], ["top", "right", "Сверху справа", "↗"],
            ["middle", "left", "По центру слева", "←"], ["middle", "center", "По центру", "·"], ["middle", "right", "По центру справа", "→"],
            ["bottom", "left", "Снизу слева", "↙"], ["bottom", "center", "Снизу по центру", "↓"], ["bottom", "right", "Снизу справа", "↘"],
          ] as const).map(([v, h, t, sym]) => (
            <button
              key={v + h}
              type="button"
              className="w-[20px] h-[20px] grid place-items-center text-[11px] rounded-[3px] border border-[#d0d0d0] bg-white hover:bg-[#e5f1fb] hover:border-[#0f6cbd] cursor-pointer"
              title={t}
              onClick={alignCell(v, h)}
            >{sym}</button>
          ))}
        </div>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="orientation" label={"Направле-\nние текста"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Горизонтально" onClick={() => { op("dirH")(); close(); }} />
              <MenuItem label="Повернуть на 90°" onClick={() => { op("dir90")(); close(); }} />
              <MenuItem label="Повернуть на 270°" onClick={() => { op("dir270")(); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Параметры стиля">
        <div className="rb-col text-[11.5px] gap-[1px] px-1">
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={has("opt-hdr")} onChange={op("opt-hdr")} />{tr(c.uiLang, "Заголовков")}</label>
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={has("opt-brows") || has("banded")} onChange={op("opt-brows")} />{tr(c.uiLang, "Черед. строки")}</label>
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={has("opt-total")} onChange={op("opt-total")} />{tr(c.uiLang, "Итогов")}</label>
        </div>
        <div className="rb-col text-[11.5px] gap-[1px] px-1">
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={has("opt-first")} onChange={op("opt-first")} />{tr(c.uiLang, "Первый столбец")}</label>
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={has("opt-last")} onChange={op("opt-last")} />{tr(c.uiLang, "Последний")}</label>
          <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"><input type="checkbox" checked={has("opt-bcols")} onChange={op("opt-bcols")} />{tr(c.uiLang, "Черед. столбцы")}</label>
        </div>
      </Group>
      <Group label="Стили и границы">
        <div className="tbl-presets" aria-label={tr(c.uiLang, "Цветовые шаблоны таблиц")}>
          {[
            { id: "grid", name: "Сетка (стандарт)", hdr: "#e8e8e8", band: "#ffffff", bd: "#8c8c8c" },
            { id: "none", name: "Без границ", hdr: "#f8fafc", band: "#f8fafc", bd: "#e2e8f0" },
            { id: "banded", name: "Полосы", hdr: "#dbeafe", band: "#eff6ff", bd: "#93c5fd" },
            { id: "modern", name: "Современная (синяя)", hdr: "#0f4761", band: "#eef5fa", bd: "#b4c6e7" },
            { id: "emerald", name: "Изумрудная", hdr: "#0f766e", band: "#ecfdf5", bd: "#99d6cd" },
            { id: "indigo", name: "Индиго", hdr: "#4338ca", band: "#eef2ff", bd: "#c7d2fe" },
            { id: "amber", name: "Янтарная", hdr: "#b45309", band: "#fffbeb", bd: "#fde68a" },
            { id: "slate", name: "Графит", hdr: "#334155", band: "#f1f5f9", bd: "#cbd5e1" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className="tbl-preset"
              title={t.name}
              onClick={op(t.id)}
              style={{ borderColor: t.bd }}
            >
              <span style={{ background: t.hdr, height: 6 }} />
              <span style={{ background: "#fff", height: 5 }} />
              <span style={{ background: t.band, height: 5 }} />
            </button>
          ))}
        </div>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="borders" label="Границы" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Все границы" onClick={() => { op("borderAll")(); close(); }} />
              <MenuItem label="Внешние границы" onClick={() => { op("borderBox")(); close(); }} />
              <MenuItem label="Нижняя граница ячейки" onClick={() => { op("borderBottom")(); close(); }} />
              <MenuItem label="Нет границ" onClick={() => { op("borderNone")(); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="fill" label={"Заливка\nячейки"} chev onClick={toggle} />}>
          {(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => { c.ed.restore(); cellsOfSelection().forEach((x) => (x.style.backgroundColor = col ?? "")); c.ed.bump(); }} />}
        </Pop>
      </Group>
    </>
  );
}
const IMG_STYLES: { id: string; name: string; apply: (i: HTMLImageElement) => void; preview: React.CSSProperties }[] = [
  { id: "plain", name: "Обычный (сброс)", apply: (i) => { i.style.border = ""; i.style.borderRadius = ""; i.style.boxShadow = ""; i.style.padding = ""; i.style.background = ""; i.style.outline = ""; i.style.outlineOffset = ""; i.style.filter = ""; }, preview: { border: "1px solid #d1d5db" } },
  { id: "frame", name: "Тонкая рамка", apply: (i) => { i.style.border = "1.5px solid #334155"; i.style.borderRadius = ""; i.style.boxShadow = ""; i.style.padding = ""; i.style.background = ""; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "2px solid #334155" } },
  { id: "double", name: "Двойная рамка", apply: (i) => { i.style.border = "4px double #185abd"; i.style.borderRadius = "2px"; i.style.boxShadow = "0 3px 10px rgba(24,90,189,.16)"; i.style.padding = "2px"; i.style.background = "#fff"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "3px double #185abd", background: "#fff" } },
  { id: "accent", name: "Контур акцента", apply: (i) => { i.style.border = "2px solid #0f766e"; i.style.borderRadius = "8px"; i.style.padding = "3px"; i.style.background = "#f0fdfa"; i.style.boxShadow = "0 4px 12px rgba(15,118,110,.2)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "2px solid #0f766e", borderRadius: "4px", background: "#f0fdfa" } },
  { id: "round", name: "Скруглённые углы", apply: (i) => { i.style.border = "1px solid #cbd5e1"; i.style.borderRadius = "12px"; i.style.boxShadow = "0 4px 12px rgba(0,0,0,.14)"; i.style.padding = ""; i.style.background = ""; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { borderRadius: "6px", border: "1px solid #94a3b8", boxShadow: "0 2px 4px rgba(0,0,0,.16)" } },
  { id: "polaroid", name: "Белая рамка с тенью", apply: (i) => { i.style.border = "1px solid #d4d4d8"; i.style.borderRadius = "2px"; i.style.padding = "6px"; i.style.background = "#fff"; i.style.boxShadow = "0 6px 16px rgba(0,0,0,.18)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "1px solid #d4d4d8", padding: "3px", background: "#fff", boxShadow: "0 3px 6px rgba(0,0,0,.2)" } },
  { id: "elev", name: "Тень с подъёмом", apply: (i) => { i.style.border = ""; i.style.borderRadius = "6px"; i.style.padding = ""; i.style.background = ""; i.style.boxShadow = "0 12px 26px rgba(15,23,42,.26)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { borderRadius: "4px", boxShadow: "0 4px 8px rgba(15,23,42,.3)" } },
  { id: "glow", name: "Мягкое свечение", apply: (i) => { i.style.border = "1px solid #93c5fd"; i.style.borderRadius = "8px"; i.style.padding = ""; i.style.background = ""; i.style.boxShadow = "0 0 18px rgba(24,90,189,.38)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { borderRadius: "4px", border: "1px solid #60a5fa", boxShadow: "0 0 6px rgba(24,90,189,.55)" } },
  { id: "oval", name: "Овал", apply: (i) => { i.style.border = "2px solid #fff"; i.style.borderRadius = "50%"; i.style.padding = ""; i.style.background = ""; i.style.boxShadow = "0 4px 12px rgba(0,0,0,.22)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { borderRadius: "50%", border: "1.5px solid #94a3b8", boxShadow: "0 2px 4px rgba(0,0,0,.18)" } },
  { id: "warmFrame", name: "Тёплая карточка", apply: (i) => { i.style.border = "1px solid #f59e0b"; i.style.borderRadius = "6px"; i.style.padding = "5px"; i.style.background = "#fffbeb"; i.style.boxShadow = "0 6px 14px rgba(180,83,9,.18)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "1.5px solid #d97706", borderRadius: "3px", background: "#fffbeb" } },
  { id: "indigoFrame", name: "Рамка индиго", apply: (i) => { i.style.border = "2px solid #4338ca"; i.style.borderRadius = "6px"; i.style.padding = "4px"; i.style.background = "#eef2ff"; i.style.boxShadow = "0 6px 16px rgba(67,56,202,.2)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "2px solid #4338ca", borderRadius: "3px", background: "#eef2ff" } },
  { id: "slateFrame", name: "Тёмная галерея", apply: (i) => { i.style.border = "1px solid #0f172a"; i.style.borderRadius = "2px"; i.style.padding = "6px"; i.style.background = "#1e293b"; i.style.boxShadow = "0 8px 20px rgba(15,23,42,.32)"; i.style.outline = ""; i.style.outlineOffset = ""; }, preview: { border: "2px solid #0f172a", background: "#334155", padding: "2px" } },
];
const IMG_FILTERS: { id: string; name: string; css: string }[] = [
  { id: "orig", name: "Норма", css: "" },
  { id: "bw", name: "Ч/Б", css: "grayscale(1) contrast(1.08)" },
  { id: "sepia", name: "Сепия", css: "sepia(0.85)" },
  { id: "warm", name: "Тёплый", css: "sepia(0.28) saturate(1.24) brightness(1.04)" },
  { id: "vivid", name: "Яркий", css: "contrast(1.16) saturate(1.26)" },
  { id: "cool", name: "Холодный", css: "hue-rotate(16deg) saturate(0.92) brightness(1.03)" },
];
function ImageTab({ c }: { c: AppCtx }) {
  const img = c.selImg;
  const set = (fn: (i: HTMLImageElement) => void) => { if (img) { fn(img); c.ed.bump(); } };
  const maxW = c.pageDims.w - (c.page.margins.l + c.page.margins.r) * CM;
  return (
    <>
      <Group label="Стили рисунков">
        <div className="img-presets" aria-label="Стили рисунков">
          {IMG_STYLES.map((st) => (
            <button key={st.id} type="button" className="img-preset" title={st.name} onClick={() => set(st.apply)}>
              <span className="img-preset-sw" style={st.preview} />
            </button>
          ))}
        </div>
      </Group>
      <Group label="Цветокоррекция">
        <div className="img-filters" aria-label="Цветовые фильтры">
          {IMG_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={"img-filter" + ((img?.style.filter || "") === f.css ? " on" : "")}
              title={`Фильтр: ${f.name}`}
              onClick={() => set((i) => { i.style.filter = f.css; })}
            >
              {f.name}
            </button>
          ))}
        </div>
      </Group>
      <Group label="Размер">
        {[25, 50, 75, 100].map((p) => <Big key={p} icon="picture" label={p + "%"} onClick={() => set((i) => { i.style.width = Math.round((maxW * p) / 100) + "px"; i.style.height = "auto"; i.style.maxWidth = "100%"; })} />)}
      </Group>
      <Group label="Положение">
        <Big icon="alignLeft" label={"Слева\n(обтекание)"} onClick={() => set((i) => { i.style.float = "left"; i.style.margin = "4px 12px 4px 0"; i.style.display = ""; })} />
        <Big icon="alignCenter" label="По центру" onClick={() => set((i) => { i.style.float = "none"; i.style.display = "block"; i.style.margin = "4px auto"; })} />
        <Big icon="alignRight" label={"Справа\n(обтекание)"} onClick={() => set((i) => { i.style.float = "right"; i.style.margin = "4px 0 4px 12px"; i.style.display = ""; })} />
        <Big icon="justify" label={"В тексте"} onClick={() => set((i) => { i.style.float = "none"; i.style.display = "inline"; i.style.margin = ""; })} />
      </Group>
      <Group label="Формат">
        <Big icon="settings" label={"Формат\nрисунка…"} onClick={c.openImageFormatModal} />
        <Big icon="layers" label={"Область\nвыделения"} active={c.selectionPane} onClick={() => c.setSelectionPane(!c.selectionPane)} />
        <Big icon="caption" label="Подпись" onClick={c.openCaptionModal} />
        <Big icon="borders" label="Граница" onClick={() => set((i) => { i.style.border = i.style.border ? "" : "2px solid #1f5fbf"; })} />
        <Big icon="orientation" label="Повернуть" onClick={() => set((i) => { const m = /rotate\((-?\d+)deg\)/.exec(i.style.transform); i.style.transform = `rotate(${((m ? +m[1] : 0) + 90) % 360}deg)`; })} />
        <Big icon="info" label={"Замещающий\nтекст"} onClick={() => c.ask("Замещающий текст", [{ key: "a", label: "Описание", value: img?.alt }]).then((r) => r && set((i) => { i.alt = r.a; }))} />
        <Big icon="trash" label="Удалить" onClick={() => { img?.remove(); c.ed.computeStats(); c.ed.bump(); }} />
      </Group>
    </>
  );
}

function HeaderFooterTab({ c }: { c: AppCtx }) {
  return (
    <>
      <Group label="Колонтитулы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="pageNum" label={"Номер\nстраницы"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 238 }}>
              <MenuItem label="Вверху страницы (справа)" onClick={() => { c.setHF({ header: `<p style="text-align:right">${fieldSpan("page")}</p>` }); close(); }} />
              <MenuItem label="Внизу страницы (по центру)" onClick={() => { c.setHF({ footer: `<p style="text-align:center">${fieldSpan("page")}</p>` }); close(); }} />
              <MenuItem label="Внизу: «Страница X из Y»" onClick={() => { c.setHF({ footer: `<p style="text-align:center">Страница ${fieldSpan("page")} из ${fieldSpan("numpages")}</p>` }); close(); }} />
            </div>
          )}
        </Pop>
        <div className="rb-col">
          <SmallRow icon="field" label="Вставить номер страницы" onClick={() => c.insertField("page")} />
          <SmallRow icon="field" label="Вставить число страниц" onClick={() => c.insertField("numpages")} />
          <SmallRow icon="field" label="Вставить дату" onClick={() => c.insertField("date")} />
        </div>
      </Group>
      <Group label="Параметры">
        <div className="rb-col">
          <label className="rb-row" style={{ gap: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={!!c.page.titlePg} onChange={(e) => c.setPage({ titlePg: e.target.checked })} />
            <span>Особый колонтитул для первой страницы</span>
          </label>
          <label className="rb-row" style={{ gap: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={!!c.page.evenOddHeaders} onChange={(e) => c.setPage({ evenOddHeaders: e.target.checked })} />
            <span>Разные для чётных и нечётных страниц</span>
          </label>
        </div>
      </Group>
      <Group label="Очистка">
        <div className="rb-col">
          <SmallRow icon="trash" label="Очистить верхний" onClick={() => c.setHF({ header: "" })} />
          <SmallRow icon="trash" label="Очистить нижний" onClick={() => c.setHF({ footer: "" })} />
        </div>
      </Group>
      <Group label="Закрыть">
        <Big icon="close" label={"Закрыть окно\nколонтитулов"} color="#c4314b" onClick={() => { c.toggleView("headers"); c.setTab("Главная"); }} />
      </Group>
    </>
  );
}

export const TABS = ["Файл", "Главная", "Вставка", "Конструктор", "Макет", "Ссылки", "Рассылки", "Рецензирование", "Вид", "Разработчик", "Справка"];

export function Ribbon({ tab, c }: { tab: string; c: AppCtx }): ReactNode {
  switch (tab) {
    case "Главная": return <Home c={c} />;
    case "Вставка": return <Insert c={c} />;
    case "Конструктор": return <Design c={c} />;
    case "Макет": return <Layout c={c} />;
    case "Ссылки": return <References c={c} />;
    case "Рассылки": return <Mailings c={c} />;
    case "Рецензирование": return <Review c={c} />;
    case "Вид": return <View c={c} />;
    case "Разработчик": return <Developer c={c} />;
    case "Справка": return <Help c={c} />;
    case "Колонтитулы": return <HeaderFooterTab c={c} />;
    case "Таблица": return <TableTab c={c} />;
    case "Рисунок": return <ImageTab c={c} />;
    case "Конструктор SmartArt": return <SADesign c={c} />;
    case "Формат": return <SAFormat c={c} />;
    case "Формат фигуры": return <ShapeFormat c={c} />;
    default: return <Home c={c} />;
  }
}
export { Chev, Sep };
