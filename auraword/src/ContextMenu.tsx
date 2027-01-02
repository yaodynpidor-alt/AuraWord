import { sanitizeClipboardHtml, sanitizeExternal, linkHref } from "./sanitize";
import { topShape, readShape } from "./shapes/model";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { FONTS, SIZES, STYLES } from "./useEditor";
import { PALETTE, Sq, formatGlyphs } from "./ui";
import { isRtlLang, tr, useUiLang } from "./i18n";
import { CM, type AppCtx, type MenuEntry } from "./types";
import { cellsOfSelection as ribbonCellsOfSelection, openParagraphDialog, tableOp } from "./Ribbon";
import { fontDialog } from "./dialogs";
import { readSA } from "./smartart/dom";
import { findNode } from "./smartart/model";
import { LAYOUTS } from "./smartart/layouts";
import { SHAPE_KINDS, pickImage } from "./smartart/ui";
import { DASHES } from "./smartart/render";
import { esc } from "./useEditor";
import { htmlToMarkdown, markdownToHtml } from "./markdown";

/* =============================== menu component =============================== */
function List({ items, x, y, onClose, closeAll, depth = 0, parentRef, side, onPlace, minTop = 4 }: { items: MenuEntry[]; x: number; y: number; onClose: () => void; closeAll?: () => void; depth?: number; parentRef?: React.RefObject<HTMLDivElement | null>; side?: { left: number; right: number }; onPlace?: (left: number, top: number) => void; minTop?: number }) {
  const uiLang = useUiLang();
  const rtl = isRtlLang(uiLang);
  const isRef = items.some((it) => !("sep" in it) && it.ref);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState<number | null>(null);
  const idxs = items.map((it, i) => (("sep" in it) || it.header || it.disabled ? -1 : i)).filter((i) => i >= 0);
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    let left = side && rtl ? side.left - r.width + 2 : x;
    let top = y;
    if (left + r.width > window.innerWidth - 4) left = side ? side.left - r.width + 2 : Math.max(4, window.innerWidth - r.width - 4);
    if (left < 4) left = side ? Math.min(window.innerWidth - r.width - 4, side.right - 2) : 4;
    if (top + r.height > window.innerHeight - 4) top = Math.max(minTop, window.innerHeight - r.height - 4);
    setPos({ left, top }); onPlace?.(left, top);
    ref.current!.focus({ preventScroll: true });
  }, [x, y, rtl]);
  const act = (i: number) => {
    const it = items[i];
    if (!it || "sep" in it || it.disabled) return;
    if (it.sub) { setOpen(i); return; }
    (closeAll ?? onClose)();
    it.onClick?.();
  };
  const key = (e: React.KeyboardEvent) => {
    const k = e.key;
    const move = (d: number) => { const p = idxs.indexOf(active); setActive(idxs[(p + d + idxs.length) % idxs.length]); };
    const openKey = rtl ? "ArrowLeft" : "ArrowRight";
    const closeKey = rtl ? "ArrowRight" : "ArrowLeft";
    if (k === "ArrowDown") { e.preventDefault(); e.stopPropagation(); move(1); }
    else if (k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); move(-1); }
    else if (k === "Home") { e.preventDefault(); setActive(idxs[0]); } else if (k === "End") { e.preventDefault(); setActive(idxs[idxs.length - 1]); }
    else if (k === openKey) { const it = items[active]; if (it && !("sep" in it) && it.sub) { e.preventDefault(); e.stopPropagation(); setOpen(active); } }
    else if (k === closeKey) { if (depth > 0) { e.preventDefault(); e.stopPropagation(); parentRef?.current?.focus(); onClose(); } }
    else if (k === "Enter" || k === " ") { e.preventDefault(); e.stopPropagation(); act(active); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); if (open !== null) { setOpen(null); ref.current?.focus(); } else if (depth > 0) { parentRef?.current?.focus(); onClose(); } else onClose(); }
    else if (k === "Tab") e.preventDefault();
  };
  return (
    <>
      <div ref={ref} className={"ctx-menu" + (isRef ? " ref" : "")} dir={rtl ? "rtl" : "ltr"} tabIndex={-1} role="menu" style={{ left: pos.left, top: pos.top, maxHeight: `calc(100vh - ${Math.max(minTop, 4) + 4}px)` }} onKeyDown={key} onMouseDown={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
        {items.map((it, i) => {
          if ("sep" in it) return <div key={i} className="ctx-sep" role="separator" />;
          if (it.header) return <div key={i} className="ctx-head">{typeof it.label === "string" ? tr(uiLang, it.label) : it.label}</div>;
          if (it.swatches) return <div key={i} className="ctx-swatches" role="group">{it.swatches.map((s) => <button key={s.color + s.title} className="color-cell" title={tr(uiLang, s.title)} aria-label={tr(uiLang, s.title)} style={{ background: s.color }} onClick={() => { (closeAll ?? onClose)(); s.onPick(); }} />)}</div>;
          const lbl = typeof it.label === "string" ? tr(uiLang, it.label) : it.label;
          return (
            <div key={i} role="menuitem" title={typeof lbl === "string" ? lbl : undefined} aria-disabled={it.disabled} aria-haspopup={it.sub ? "menu" : undefined} className={"ctx-item" + (active === i ? " active" : "") + (it.disabled ? " disabled" : "") + (it.danger ? " danger" : "")}
              onMouseEnter={() => { if (!it.disabled) { setActive(i); setOpen(it.sub ? i : null); ref.current?.focus({ preventScroll: true }); } }} onClick={() => act(i)}>
              <span className="ci">{it.icon ? <Icon name={it.icon} size={16} color={it.danger ? "#c4314b" : "#424242"} /> : it.checked ? <Icon name="check" size={14} /> : null}</span>
              <span className="cl">{lbl}</span>
              {it.hint && <span className="ch">{tr(uiLang, it.hint)}</span>}
              {it.sub && isRef && <span className="cdiv" />}{it.sub && <Icon name="chevR" size={isRef ? 13 : 12} color="#616161" className={"cc" + (rtl ? " rot180" : "")} />}
            </div>
          );
        })}
      </div>
      {open !== null && (() => { const it = items[open]; if (!it || "sep" in it || !it.sub) return null; const r = ref.current!.getBoundingClientRect(); const row = ref.current!.children[open] as HTMLElement; const rr = row.getBoundingClientRect(); return <List items={it.sub} x={rtl ? r.left : r.right - 2} y={rr.top - 4} depth={depth + 1} closeAll={closeAll ?? onClose} parentRef={ref} side={{ left: r.left, right: r.right }} onClose={() => { setOpen(null); }} />; })()}
    </>
  );
}
export function CtxMenuHost({ c, menu, close }: { c: AppCtx; menu: { x: number; y: number; items: MenuEntry[]; mini: boolean } | null; close: () => void }) {
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const rtl = isRtlLang(c.uiLang);
  useEffect(() => {
    if (!menu) return;
    const d = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".ctx-menu,.mini-tb")) close(); };
    const s = () => close();
    document.addEventListener("mousedown", d, true); window.addEventListener("blur", s); window.addEventListener("resize", s);
    return () => { document.removeEventListener("mousedown", d, true); window.removeEventListener("blur", s); window.removeEventListener("resize", s); };
  }, [menu, close]);
  if (!menu) return null;
  // Mini Toolbar sits cleanly above the clicked line (MINI_H + 10px gap); the menu starts below the line to avoid overlapping text glyphs.
  const my = menu.mini ? Math.max(menu.y + 12, 4 + MINI_H + 10) : menu.y;
  const mx = rtl ? Math.max(4, menu.x - 302) : menu.x;
  return (
    <div className="ctx-layer no-print">
      {menu.mini && place && <MiniToolbar c={c} x={place.left} y={place.top - MINI_H - 10} />}
      <List key={menu.x + "," + menu.y} items={menu.items} x={mx} y={my} minTop={menu.mini ? 4 + MINI_H + 10 : 4} onClose={close} onPlace={(left, top) => setPlace((p) => (p && p.left === left && p.top === top ? p : { left, top }))} />
    </div>
  );
}
const MINI_H = 74;

/* =============================== mini toolbar =============================== */
/** Mini Toolbar — 302px wide (exact match to .ctx-menu.ref), compact 2-row Fluent layout. */
export function MiniToolbar({ c, x, y }: { c: AppCtx; x: number; y: number }) {
  const { ed, uiLang } = c, f = ed.fmt;
  const g = formatGlyphs(uiLang);
  const L = (s: string) => tr(uiLang, s);
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState({ left: x, top: y });
  const [open, setOpen] = useState<string | null>(null);
  const [lastFont, setLastFont] = useState("#c4314b"), [lastHl, setLastHl] = useState("#ffe000");
  useLayoutEffect(() => {
    const w = ref.current?.offsetWidth ?? 302;
    const h = ref.current?.offsetHeight ?? MINI_H;
    setP({
      left: Math.max(4, Math.min(x, window.innerWidth - w - 4)),
      top: Math.max(4, Math.min(y, window.innerHeight - h - 4)),
    });
  }, [x, y]);
  const fontShown = f.font.includes("(") ? f.font.replace(/\(.*$/, "(...") : f.font;
  const palettePop = (key: string, onPick: (col: string) => void) =>
    open === key && (
      <div className="mt-menu mt-pal" role="group">
        <div className="grid grid-cols-10 gap-[3px] p-2">
          {PALETTE.flat().slice(0, 60).map((col) => (
            <button key={col} className="color-cell" style={{ background: col }} title={col} onClick={() => { onPick(col); setOpen(null); }} />
          ))}
        </div>
      </div>
    );
  return (
    <div
      ref={ref}
      className="mini-tb"
      style={{ left: p.left, top: p.top }}
      onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("select,input")) e.preventDefault(); }}
      role="toolbar"
      aria-label={L("Мини-панель инструментов")}
    >
      <div className="mt-row">
        <div className="mt-combo">
          <label className="mt-cell mt-font" title={L("Шрифт")}>
            <span className="mt-txt">{fontShown}</span>
            <Icon name="chevD" size={11} color="#616161" sw={1.1} />
            <select aria-label={L("Шрифт")} value={FONTS.find((q) => q.label === f.font)?.label ?? ""} onChange={(e) => { const fo = FONTS.find((q) => q.label === e.target.value); if (fo) ed.setFont(fo.stack); }}>
              {!FONTS.some((q) => q.label === f.font) && <option value="">{f.font}</option>}
              {FONTS.map((q) => <option key={q.label}>{q.label}</option>)}
            </select>
          </label>
          <label className="mt-cell mt-size" title={L("Размер шрифта")}>
            <span className="mt-txt">{f.size}</span>
            <Icon name="chevD" size={11} color="#616161" sw={1.1} />
            <select aria-label={L("Размер шрифта")} value={String(f.size)} onChange={(e) => ed.setSize(+e.target.value)}>
              {!SIZES.includes(f.size) && <option>{f.size}</option>}
              {SIZES.map((q) => <option key={q}>{q}</option>)}
            </select>
          </label>
        </div>
        <button className="mt-b" title={L("Увеличить размер")} aria-label={L("Увеличить размер")} onClick={() => ed.bumpSize(1)}><Icon name="grow" size={15} color="#242424" /></button>
        <button className="mt-b" title={L("Уменьшить размер")} aria-label={L("Уменьшить размер")} onClick={() => ed.bumpSize(-1)}><Icon name="shrink" size={15} color="#242424" /></button>
        <div className="mt-split">
          <button className="mt-b mt-main" title={L("Цвет шрифта")} aria-label={L("Цвет шрифта")} onClick={() => ed.exec("foreColor", lastFont)}>
            <Icon name="fontColor" size={15} color="#242424" />
            <span className="mt-bar" style={{ background: lastFont }} />
          </button>
          <button className="mt-b mt-chev" title={L("Цвета шрифта")} aria-label={L("Цвета шрифта")} onClick={() => setOpen(open === "fc" ? null : "fc")}>
            <Icon name="chevD" size={10} color="#616161" sw={1.1} />
          </button>
          {palettePop("fc", (col) => { setLastFont(col); ed.exec("foreColor", col); })}
        </div>
        <div className="mt-split">
          <button className="mt-b mt-main" title={L("Цвет выделения")} aria-label={L("Цвет выделения")} onClick={() => ed.exec("hiliteColor", lastHl)}>
            <Icon name="mtHighlight" size={15} />
          </button>
          <button className="mt-b mt-chev" title={L("Цвета выделения")} aria-label={L("Цвета выделения")} onClick={() => setOpen(open === "hl" ? null : "hl")}>
            <Icon name="chevD" size={10} color="#616161" sw={1.1} />
          </button>
          {palettePop("hl", (col) => { setLastHl(col); ed.exec("hiliteColor", col); })}
        </div>
      </div>

      <div className="mt-row">
        <button className={"mt-b mt-ch" + (f.bold ? " on" : "")} title={L("Полужирный")} aria-label={L("Полужирный")} aria-pressed={f.bold || undefined} onClick={() => ed.exec("bold")}><b>{g.bold}</b></button>
        <button className={"mt-b mt-ch" + (f.italic ? " on" : "")} title={L("Курсив")} aria-label={L("Курсив")} aria-pressed={f.italic || undefined} onClick={() => ed.exec("italic")}><i>{g.italic}</i></button>
        <button className={"mt-b mt-ch" + (f.underline ? " on" : "")} title={L("Подчёркнутый")} aria-label={L("Подчёркнутый")} aria-pressed={f.underline || undefined} onClick={() => ed.exec("underline")}><u>{g.underline}</u></button>
        <button className={"mt-b mt-ch" + (f.strike ? " on" : "")} title={L("Зачёркнутый")} aria-label={L("Зачёркнутый")} aria-pressed={f.strike || undefined} onClick={() => ed.exec("strikeThrough")}><s>ab</s></button>
        <button className="mt-b" title={L("Формат по образцу")} aria-label={L("Формат по образцу")} onClick={() => ed.startPainter()}><Icon name="mtBrush" size={15} /></button>
        <span className="mt-sep" />
        <div className="mt-split">
          <button className={"mt-b mt-main" + (f.ul ? " on" : "")} title={L("Маркеры")} aria-label={L("Маркеры")} aria-pressed={f.ul || undefined} onClick={() => ed.exec("insertUnorderedList")}>
            <Icon name="mtBullets" size={15} color="#242424" />
          </button>
          <button className="mt-b mt-chev" title={L("Варианты списков")} aria-label={L("Варианты списков")} onClick={() => setOpen(open === "ul" ? null : "ul")}>
            <Icon name="chevD" size={10} color="#616161" sw={1.1} />
          </button>
          {open === "ul" && (
            <div className="mt-menu" style={{ width: 196 }}>
              <button className="menu-item" onClick={() => { ed.exec("insertUnorderedList"); setOpen(null); }}><span className="mi-label">{L("Маркированный список")}</span></button>
              <button className="menu-item" onClick={() => { ed.exec("insertOrderedList"); setOpen(null); }}><span className="mi-label">{L("Нумерованный список")}</span></button>
            </div>
          )}
        </div>
        <button className={"mt-b" + (f.ol ? " on" : "")} title={L("Нумерация")} aria-label={L("Нумерация")} aria-pressed={f.ol || undefined} onClick={() => ed.exec("insertOrderedList")}><Icon name="numbering" size={15} color="#242424" /></button>
        <span className="mt-sep" />
        <div className="mt-split">
          <button className="mt-b mt-main" title={L("Стили")} aria-label={L("Стили")} onClick={() => setOpen(open === "st" ? null : "st")}>
            <Icon name="mtStyles" size={15} />
          </button>
          <button className="mt-b mt-chev" title={L("Выбрать стиль")} aria-label={L("Выбрать стиль")} onClick={() => setOpen(open === "st" ? null : "st")}>
            <Icon name="chevD" size={10} color="#616161" sw={1.1} />
          </button>
          {open === "st" && (
            <div className="mt-menu mt-right" style={{ width: 200, maxHeight: 280, overflowY: "auto" }}>
              {STYLES.map((q) => (
                <button key={q.id} className="menu-item" onClick={() => { c.ed.applyStyle(q.id); setOpen(null); }}>
                  <span className="mi-label">{L(q.label)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="mt-b" title={L("Создать примечание")} aria-label={L("Создать примечание")} onClick={() => c.addComment()}><Icon name="ctxComment" size={15} color="#242424" /></button>
      </div>
    </div>
  );
}
export { Sq };

/* =============================== helpers =============================== */
const cmToPx = (v: number) => v * CM;
const elOf = (n: Node | null) => (n ? (n.nodeType === 3 ? n.parentElement : (n as HTMLElement)) : null);
const curList = () => elOf(window.getSelection()?.anchorNode ?? null)?.closest("ul,ol") as HTMLElement | null;
const selectNodeRange = (n: Node) => { const r = document.createRange(); r.selectNode(n); const s = window.getSelection()!; s.removeAllRanges(); s.addRange(r); };
const caretIn = (n: Node) => { const r = document.createRange(); r.selectNodeContents(n); r.collapse(true); const s = window.getSelection()!; s.removeAllRanges(); s.addRange(r); };
const sep: MenuEntry = { sep: true };
const sw = (list: string[], onPick: (c: string) => void, prefix = ""): MenuEntry => ({ label: "", swatches: list.map((color) => ({ color, title: prefix + color, onPick: () => onPick(color) })) });
const COLORS = PALETTE[0].concat(PALETTE[1].slice(0, 6));
const bump = (c: AppCtx) => { c.ed.computeStats(); c.ed.bump(); c.ed.refresh(); };

function applyListType(c: AppCtx, tag: "ul" | "ol", type: string) {
  c.ed.restore();
  let list = curList();
  if (list && list.tagName.toLowerCase() !== tag) {
    const n = document.createElement(tag);
    n.innerHTML = list.innerHTML; n.setAttribute("style", list.getAttribute("style") ?? "");
    list.replaceWith(n); list = n; caretIn(n.querySelector("li") ?? n);
  } else if (!list) { c.ed.exec(tag === "ul" ? "insertUnorderedList" : "insertOrderedList"); list = curList(); }
  if (list) list.style.listStyleType = type;
  bump(c);
}
function splitListAt(li: HTMLElement): HTMLElement {
  const list = li.parentElement as HTMLElement;
  if (list.firstElementChild === li) return list;
  const n = document.createElement(list.tagName.toLowerCase());
  n.setAttribute("style", list.getAttribute("style") ?? "");
  const kids = Array.from(list.children); const i = kids.indexOf(li);
  kids.slice(i).forEach((k) => n.appendChild(k));
  list.after(n);
  return n;
}
function listMenu(c: AppCtx, li: HTMLElement | null): MenuEntry[] {
  const list = li?.parentElement as HTMLElement | null;
  const isOl = list?.tagName === "OL";
  const num = (t: string, l: string): MenuEntry => ({ label: l, checked: list?.style.listStyleType === t, onClick: () => applyListType(c, "ol", t) });
  const bul = (t: string, l: string): MenuEntry => ({ label: l, checked: list?.style.listStyleType === t, onClick: () => applyListType(c, "ul", t) });
  return [
    { label: "Настроить отступы в списке…", icon: "indent", onClick: () => {
      if (!list) return;
      const ml = parseFloat(list.style.marginLeft || "0") / CM || 0, pl = (parseFloat(getComputedStyle(list).paddingLeft) || 0) / CM;
      c.ask("Настройка отступов в списке", [{ key: "b", label: "Положение маркера или номера (см)", value: String(Math.round(ml * 100) / 100), type: "number" }, { key: "t", label: "Положение текста (см)", value: String(Math.round((ml + pl) * 100) / 100), type: "number" }]).then((r) => { if (!r) return; const b = +r.b, t = Math.max(+r.t, b); list.style.marginLeft = cmToPx(b) + "px"; list.style.paddingLeft = cmToPx(t - b) + "px"; bump(c); });
    } },
    { label: "Повысить уровень списка (вложить)", icon: "indent", onClick: () => c.ed.exec("indent") },
    { label: "Понизить уровень списка", icon: "outdent", onClick: () => c.ed.exec("outdent") },
    sep,
    { label: "Начать заново с 1", disabled: !isOl, onClick: () => { if (!li) return; const n = splitListAt(li); n.setAttribute("start", "1"); bump(c); } },
    { label: "Продолжить нумерацию", disabled: !isOl, onClick: () => {
      if (!list || !li) return;
      let p = list.previousElementSibling as HTMLElement | null;
      while (p && p.tagName !== "OL") p = p.previousElementSibling as HTMLElement | null;
      if (!p) { c.toast("Нет предыдущего нумерованного списка"); return; }
      const n = splitListAt(li);
      n.setAttribute("start", String((parseInt(p.getAttribute("start") || "1") || 1) + p.children.length)); bump(c);
    } },
    { label: "Задать начальное значение…", disabled: !isOl, onClick: () => { if (!li) return; c.ask("Начальное значение", [{ key: "v", label: "Начать с номера", value: String(list?.getAttribute("start") ?? 1), type: "number" }]).then((r) => { if (!r) return; splitListAt(li).setAttribute("start", String(Math.max(1, Math.round(+r.v)))); bump(c); }); } },
    sep,
    { label: "Маркеры", icon: "bullets", sub: [bul("disc", "● Круг"), bul("circle", "○ Окружность"), bul("square", "■ Квадрат"), bul("disclosure-closed", "▸ Стрелка")] },
    { label: "Нумерация", icon: "numbering", sub: [num("decimal", "1, 2, 3"), num("lower-alpha", "a, b, c"), num("upper-alpha", "A, B, C"), num("lower-roman", "i, ii, iii"), num("upper-roman", "I, II, III"), num("decimal-leading-zero", "01, 02, 03")] },
    { label: "Удалить список", icon: "trash", onClick: () => c.ed.exec(isOl ? "insertOrderedList" : "insertUnorderedList") },
  ];
}

/* ---- dialogs ---- */
export { fontDialog };
function hyperlinkDialog(c: AppCtx, a?: HTMLAnchorElement | null) {
  c.ed.restore();
  const t = a ? a.textContent ?? "" : window.getSelection()?.toString() ?? "";
  c.ask(a ? "Изменение гиперссылки" : "Вставка гиперссылки", [{ key: "t", label: "Текст", value: t }, { key: "u", label: "Адрес", value: a?.getAttribute("href") ?? "https://" }]).then((r) => {
    if (!r || !r.u) return;
    const h = linkHref(r.u);
    if (!h) { c.toast("Недопустимый адрес ссылки: разрешены http(s), mailto, tel и внутренние #ссылки"); return; }
    if (a) { a.setAttribute("href", h); if (r.t) a.textContent = r.t; bump(c); } else c.ed.insertHTML(`<a href="${esc(h)}">${esc(r.t || r.u)}</a>`);
  });
}
const pxToCm = (v: number) => Math.round((v / CM) * 100) / 100;
function sizeDialog(c: AppCtx, el: HTMLElement, after: (w: number, h: number) => void, extra?: (r: Record<string, string>) => void) {
  const w = el.offsetWidth, h = el.offsetHeight, rot = parseFloat(/rotate\((-?[\d.]+)deg\)/.exec(el.style.transform)?.[1] ?? "0");
  c.ask("Размер и положение", [{ key: "w", label: "Ширина (см)", type: "number", value: String(pxToCm(w)) }, { key: "h", label: "Высота (см)", type: "number", value: String(pxToCm(h)) }, { key: "lock", label: "Сохранять пропорции", type: "check", value: "1" }, { key: "rot", label: "Поворот (°)", type: "number", value: String(rot) }]).then((r) => {
    if (!r) return;
    let nw = cmToPx(+r.w), nh = cmToPx(+r.h);
    if (r.lock) { if (Math.abs(nw - w) > 0.5 && Math.abs(nh - h) < 0.5) nh = (nw * h) / w; else if (Math.abs(nh - h) > 0.5 && Math.abs(nw - w) < 0.5) nw = (nh * w) / h; }
    after(Math.max(20, nw), Math.max(20, nh));
    extra?.(r);
    if (!el.classList.contains("smartart")) { const tr = el.style.transform.replace(/rotate\([^)]*\)\s*/, ""); el.style.transform = (+r.rot ? `rotate(${r.rot}deg) ` : "") + tr; }
    bump(c);
  });
}
const WRAPS: [string, string, string][] = [["inline", "В тексте", "justify"], ["square-left", "Квадрат (слева)", "alignLeft"], ["square-right", "Квадрат (справа)", "alignRight"], ["tight", "По контуру", "alignLeft"], ["through", "Сквозное", "alignLeft"], ["topbottom", "Сверху и снизу", "alignCenter"], ["behind", "За текстом", "back"], ["front", "Перед текстом", "next"]];
export function applyWrap(el: HTMLElement, mode: string) {
  el.setAttribute("data-wrap", mode);
  ["float", "display", "margin", "position", "zIndex", "marginBottom"].forEach((k) => ((el.style as unknown as Record<string, string>)[k] = ""));
  if (mode === "behind" || mode === "front") el.style.marginBottom = -el.offsetHeight + "px";
}
function wrapMenu(c: AppCtx, el: HTMLElement): MenuEntry[] {
  return WRAPS.map(([k, l]) => ({ label: l, checked: (el.getAttribute("data-wrap") ?? "inline") === k, onClick: () => { applyWrap(el, k); bump(c); } }));
}
function posMenu(c: AppCtx, el: HTMLElement): MenuEntry[] {
  return [["Слева сверху (квадрат)", "square-left"], ["Справа сверху (квадрат)", "square-right"], ["По центру (сверху и снизу)", "topbottom"], ["В тексте", "inline"]].map(([l, k]) => ({ label: l, onClick: () => { applyWrap(el, k); bump(c); } }));
}
const order = (c: AppCtx, el: HTMLElement, front: boolean) => { el.style.position = el.style.position || "relative"; el.style.zIndex = front ? "5" : "-1"; bump(c); };
const download = (url: string, name: string) => { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); };
const openExternal = (url: string) => { const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.click(); };
function transformOf(el: HTMLElement, patch: { rot?: number; fx?: boolean; fy?: boolean }) {
  const d = { rot: +(el.dataset.rot ?? 0), fx: el.dataset.fx === "1", fy: el.dataset.fy === "1" };
  if (patch.rot !== undefined) d.rot = (d.rot + patch.rot + 360) % 360;
  if (patch.fx) d.fx = !d.fx; if (patch.fy) d.fy = !d.fy;
  el.dataset.rot = String(d.rot); el.dataset.fx = d.fx ? "1" : ""; el.dataset.fy = d.fy ? "1" : "";
  el.style.transform = `rotate(${d.rot}deg) scale(${d.fx ? -1 : 1}, ${d.fy ? -1 : 1})`;
}

/* =============================== menu builders =============================== */
const clip = (c: AppCtx, hasObj?: HTMLElement): MenuEntry[] => [
  { label: "Вырезать", icon: "cut", hint: "Ctrl+X", onClick: () => { if (hasObj) selectNodeRange(hasObj); c.ed.cut(); } },
  { label: "Копировать", icon: "copy", hint: "Ctrl+C", onClick: () => { if (hasObj) selectNodeRange(hasObj); c.ed.copy(); } },
  { label: "Вставить", icon: "paste", hint: "Ctrl+V", onClick: () => c.ed.paste(false) },
  { label: "Объединить форматирование", icon: "paste", onClick: () => c.ed.paste("merge") },
  { label: "Вставить только текст", icon: "paste", hint: "Ctrl+Shift+V", onClick: () => c.ed.paste("text") },
];
/* ---- Text context menu: structure/order/disabled states exactly as in Reference 08 ---- */
const withRef = (items: MenuEntry[]): MenuEntry[] => items.map((i) => ("sep" in i ? i : { ...i, ref: true, sub: i.sub ? withRef(i.sub) : undefined }));
const selFragment = () => { const s = window.getSelection(); return s && s.rangeCount && !s.isCollapsed ? s.getRangeAt(0).cloneContents() : null; };
async function pasteFormatted(c: AppCtx, merge: boolean) {
  c.ed.restore();
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      if (it.types.includes("text/html")) { const html = await (await it.getType("text/html")).text(); c.ed.insertHTML(sanitizeClipboardHtml(html, merge)); return; }
    }
  } catch { /* fall through to plain text */ }
  c.ed.paste(true);
}
async function copyMarkdown(c: AppCtx) {
  const f = selFragment();
  if (!f) return;
  const md = htmlToMarkdown(f);
  try { await navigator.clipboard.writeText(md); c.toast("Скопировано как Markdown"); } catch { c.toast("Нет доступа к буферу обмена"); }
}
async function pasteMarkdown(c: AppCtx) {
  c.ed.restore();
  try {
    const t = await navigator.clipboard.readText();
    if (!t.trim()) { c.toast("Буфер обмена пуст"); return; }
    c.ed.insertHTML(sanitizeExternal(markdownToHtml(t)));
  } catch { c.toast("Нет доступа к буферу обмена. Используйте Ctrl+V"); }
}
const LANGS: [string, string][] = [["ru", "Русский"], ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["de", "Deutsch"], ["fr", "Français"], ["es", "Español"], ["it", "Italiano"], ["uk", "Українська"], ["pl", "Polski"]];
function proofLangDialog(c: AppCtx) {
  c.ed.restore();
  const cur = (elOf(window.getSelection()?.anchorNode ?? null)?.closest("[lang]") as HTMLElement | null)?.lang || "ru";
  c.ask("Язык проверки правописания", [{ key: "l", label: "Пометить выделенный текст как:", type: "select", value: LANGS.some(([v]) => v === cur) ? cur : "ru", options: LANGS.map(([v, l]) => ({ v, l })) }]).then((r) => {
    if (!r) return;
    c.ed.restore();
    const s = window.getSelection();
    if (s && s.rangeCount && !s.isCollapsed) c.ed.insertHTML(`<span lang="${r.l}">${esc(s.toString())}</span>`);
    else c.ed.applyBlock((el) => el.setAttribute("lang", r.l));
    c.toast("Язык проверки: " + (LANGS.find(([v]) => v === r.l)?.[1] ?? r.l));
  });
}
function textMenu(c: AppCtx, t: HTMLElement): MenuEntry[] {
  const s = window.getSelection(), sel = s && !s.isCollapsed ? s.toString().trim() : "";
  const a = t.closest("a[href]") as HTMLAnchorElement | null;
  const linkSub: MenuEntry[] = [{ label: "Вставить ссылку…", icon: "ctxLink", hint: "Ctrl+K", onClick: () => hyperlinkDialog(c) }];
  if (a) linkSub.unshift(
    { label: "Открыть гиперссылку", icon: "hyperlinkOpen", onClick: () => openExternal(a.href) },
    { label: "Изменить гиперссылку…", icon: "link", onClick: () => hyperlinkDialog(c, a) },
    { label: "Копировать гиперссылку", icon: "copy", onClick: () => navigator.clipboard?.writeText(a.href).then(() => c.toast("Адрес скопирован")) },
    { label: "Удалить гиперссылку", icon: "trash", onClick: () => { selectNodeRange(a); c.ed.exec("unlink"); } }, sep);
  const li = t.closest("li") as HTMLElement | null;
  const listGroup: MenuEntry[] = li ? [...listMenu(c, li).filter((i) => !("sep" in i) && typeof i.label === "string" && ["Настроить отступы в списке…", "Начать заново с 1", "Продолжить нумерацию", "Задать начальное значение…", "Маркеры", "Нумерация"].includes(i.label)), sep] : [];
  return withRef([
    { label: "Вырезать", icon: "ctxCut", hint: "Ctrl+X", disabled: !sel, onClick: () => c.ed.cut() },
    { label: "Копировать", icon: "ctxCopy", hint: "Ctrl+C", disabled: !sel, onClick: () => c.ed.copy() },
    { label: "Копировать как Markdown", icon: "ctxCopyMd", disabled: !sel, onClick: () => copyMarkdown(c) },
    { label: "Вставить", icon: "ctxPaste", hint: "Ctrl+V", onClick: () => pasteFormatted(c, false) },
    { label: "Вставить только текст", icon: "ctxPasteText", onClick: () => c.ed.paste(true) },
    { label: "Вставить с объединением форматирования…", icon: "ctxPasteMerge", onClick: () => pasteFormatted(c, true) },
    { label: "Вставить из Markdown", icon: "ctxPasteMd", onClick: () => pasteMarkdown(c) },
    sep,
    { label: "Перевод", icon: "ctxTranslate", sub: [
      { label: "Перевести выделенный фрагмент (Google Translate)…", icon: "ctxTranslate", disabled: !sel, onClick: () => {
        void c.ask("Внешний перевод", [{ key: "ok", label: `Выделенный фрагмент (${sel.length} симв.) будет передан во внешнюю службу translate.google.com. Продолжить?`, type: "group" }], "Открыть перевод").then((r) => {
          if (r) openExternal("https://translate.google.com/?sl=auto&tl=ru&text=" + encodeURIComponent(sel));
        });
      } },
    ] },
    sep,
    { label: "Задать язык проверки правописания", icon: "ctxSpell", onClick: () => proofLangDialog(c) },
    { label: "Параметры абзаца", icon: "ctxParaOpts", onClick: () => openParagraphDialog(c) },
    sep,
    ...listGroup,
    { label: "Ссылка", icon: "ctxLink", sub: linkSub },
    { label: "Создать примечание", icon: "ctxComment", onClick: () => c.addComment() },
  ]);
}
function markerMenu(c: AppCtx, li: HTMLElement): MenuEntry[] { return [...listMenu(c, li)]; }

const cellsOfSelection = ribbonCellsOfSelection;
function tableMenu(c: AppCtx, t: HTMLElement): MenuEntry[] {
  const cell = (t.closest("td,th") as HTMLTableCellElement | null) ?? null, table = t.closest("table") as HTMLTableElement;
  if (cell) caretIn(cell.contains(window.getSelection()?.anchorNode ?? null) ? window.getSelection()!.anchorNode! : cell);
  const op = (o: string) => () => tableOp(c, o);
  const align = (v: string, h: string, l: string): MenuEntry => ({ label: l, onClick: () => { cellsOfSelection().forEach((x) => { x.style.verticalAlign = v; x.style.textAlign = h; }); bump(c); } });
  const dir = (l: string, wm: string, tr = ""): MenuEntry => ({ label: l, onClick: () => { cellsOfSelection().forEach((x) => { x.style.writingMode = wm; x.style.transform = tr; }); bump(c); } });
  const delCells = (): MenuEntry[] => [
    { label: "Со сдвигом влево", onClick: () => {
      if (!cell) return;
      const row = cell.parentElement as HTMLTableRowElement | null;
      if (!row) return;
      if ((cell.colSpan || 1) > 1) { cell.colSpan -= 1; }
      else { cell.remove(); if (!row.cells.length) row.remove(); if (!table.rows.length) table.remove(); }
      bump(c);
    } },
    { label: "Удалить строку целиком", onClick: op("delRow") }, { label: "Удалить столбец целиком", onClick: op("delCol") }];
  return [
    ...clip(c), sep,
    { label: "Добавить", icon: "plus", sub: [{ label: "Столбцы слева", onClick: op("colLeft") }, { label: "Столбцы справа", onClick: op("colRight") }, { label: "Строки выше", onClick: op("rowAbove") }, { label: "Строки ниже", onClick: op("rowBelow") }] },
    { label: "Удалить ячейки", icon: "trash", sub: delCells(), disabled: !cell },
    { label: "Удалить строки", onClick: op("delRow"), disabled: !cell }, { label: "Удалить столбцы", onClick: op("delCol"), disabled: !cell }, { label: "Удалить таблицу", icon: "trash", danger: true, onClick: op("delTable") },
    sep,
    { label: "Выделить", sub: [{ label: "Ячейку", onClick: () => cell && selectNodeRange(cell.firstChild ?? cell) }, { label: "Строку", onClick: () => cell && selectNodeRange(cell.parentElement!) }, { label: "Таблицу", onClick: () => selectNodeRange(table) }] },
    { label: "Объединить ячейки", icon: "table", onClick: op("merge"), disabled: !cell }, { label: "Разделить ячейку", onClick: op("split"), disabled: !cell },
    { label: "Строка заголовка", onClick: op("header"), disabled: !cell },
    sep,
    { label: "Выравнивание содержимого ячеек", sub: [align("top", "left", "Сверху слева"), align("top", "center", "Сверху по центру"), align("top", "right", "Сверху справа"), align("middle", "left", "По центру слева"), align("middle", "center", "По центру"), align("middle", "right", "По центру справа"), align("bottom", "left", "Снизу слева"), align("bottom", "center", "Снизу по центру"), align("bottom", "right", "Снизу справа")] },
    { label: "Автоподбор", sub: [{ label: "По содержимому", onClick: op("autofitContent") }, { label: "По ширине окна", onClick: op("autofitWindow") }, { label: "Фиксированная ширина столбцов", onClick: op("autofitFixed") }, { label: "Выровнять ширину столбцов", onClick: op("distCols") }, { label: "Выровнять высоту строк", onClick: op("distRows") }] },
    { label: "Направление текста", sub: [dir("Горизонтально", "horizontal-tb"), dir("Повернуть на 90°", "vertical-rl"), dir("Повернуть на 270°", "sideways-lr")] },
    { label: "Границы и заливка…", icon: "borders", onClick: () => bordersDialog(c, table, cell) },
    { label: "Свойства таблицы…", icon: "tableStyle", onClick: () => tablePropsDialog(c, table) },
    { label: "Табличные стили", sub: [{ label: "Сетка", onClick: op("grid") }, { label: "Без границ", onClick: op("none") }, { label: "Полосы", onClick: op("banded") }, { label: "Современная", onClick: op("modern") }] },
  ];
}
function bordersDialog(c: AppCtx, table: HTMLTableElement, cell: HTMLTableCellElement | null) {
  c.ask("Границы и заливка", [
    { key: "scope", label: "Применить к", type: "select", value: "table", options: [{ v: "table", l: "Таблице" }, { v: "cell", l: "Выделенным ячейкам" }] },
    { key: "preset", label: "Границы", type: "select", value: "all", options: [{ v: "all", l: "Все" }, { v: "box", l: "Внешние" }, { v: "inside", l: "Внутренние" }, { v: "top", l: "Верхняя" }, { v: "bottom", l: "Нижняя" }, { v: "left", l: "Левая" }, { v: "right", l: "Правая" }, { v: "none", l: "Нет" }] },
    { key: "style", label: "Тип линии", type: "select", value: "solid", options: [{ v: "solid", l: "Сплошная" }, { v: "dashed", l: "Штриховая" }, { v: "dotted", l: "Пунктирная" }, { v: "double", l: "Двойная" }] },
    { key: "w", label: "Толщина (пт)", type: "number", value: "1" }, { key: "col", label: "Цвет", type: "color", value: "#000000" }, { key: "fill", label: "Заливка (пусто — нет)", type: "color", value: "" },
  ]).then((r) => {
    if (!r) return;
    const b = `${r.w}pt ${r.style} ${r.col}`;
    const cells = r.scope === "cell" ? cellsOfSelection() : Array.from(table.querySelectorAll<HTMLTableCellElement>("td,th"));
    void cell;
    const rows = Array.from(table.rows), nr = rows.length;
    cells.forEach((x) => {
      const ri = (x.parentElement as HTMLTableRowElement).rowIndex, ci = x.cellIndex, nc = x.parentElement!.children.length;
      const sides = { top: ri === 0, bottom: ri === nr - 1, left: ci === 0, right: ci === nc - 1 };
      const set = (side: "Top" | "Bottom" | "Left" | "Right", on: boolean) => ((x.style as unknown as Record<string, string>)["border" + side] = on ? b : r.preset === "none" ? "none" : (x.style as unknown as Record<string, string>)["border" + side]);
      if (r.preset === "all") (["Top", "Bottom", "Left", "Right"] as const).forEach((s) => set(s, true));
      else if (r.preset === "box") (["top", "bottom", "left", "right"] as const).forEach((s) => set((s[0].toUpperCase() + s.slice(1)) as "Top", sides[s]));
      else if (r.preset === "inside") (["top", "bottom", "left", "right"] as const).forEach((s) => set((s[0].toUpperCase() + s.slice(1)) as "Top", !sides[s]));
      else if (r.preset === "none") x.style.border = "none";
      else set((r.preset[0].toUpperCase() + r.preset.slice(1)) as "Top", true);
      if (r.fill) x.style.backgroundColor = r.fill;
    });
    table.style.borderCollapse = "collapse"; bump(c);
  });
}
function tablePropsDialog(c: AppCtx, table: HTMLTableElement) {
  c.ask("Свойства таблицы", [
    { key: "wm", label: "Ширина", type: "select", value: table.style.width.endsWith("%") ? "pct" : table.style.width ? "px" : "auto", options: [{ v: "auto", l: "Авто" }, { v: "pct", l: "В процентах" }, { v: "px", l: "В сантиметрах" }] },
    { key: "wv", label: "Значение ширины (% или см)", type: "number", value: "100" },
    { key: "al", label: "Выравнивание таблицы", type: "select", value: "left", options: [{ v: "left", l: "Слева" }, { v: "center", l: "По центру" }, { v: "right", l: "Справа" }] },
    { key: "pad", label: "Поля ячеек (пикс.)", type: "number", value: String(parseInt(getComputedStyle(table.querySelector("td,th") ?? table).paddingTop) || 4) },
    { key: "rh", label: "Минимальная высота строк (см, 0 — авто)", type: "number", value: "0" },
  ]).then((r) => {
    if (!r) return;
    table.style.width = r.wm === "auto" ? "auto" : r.wm === "pct" ? r.wv + "%" : cmToPx(+r.wv) + "px";
    table.style.marginLeft = r.al === "left" ? "0" : "auto"; table.style.marginRight = r.al === "right" ? "0" : "auto";
    if (r.al === "left") table.style.marginRight = "auto";
    table.querySelectorAll<HTMLElement>("td,th").forEach((x) => { x.style.padding = r.pad + "px"; if (+r.rh) x.style.height = cmToPx(+r.rh) + "px"; });
    bump(c);
  });
}

function pictureMenu(c: AppCtx, img: HTMLImageElement): MenuEntry[] {
  return [
    ...clip(c, img), sep,
    { label: "Изменить рисунок…", icon: "picture", onClick: () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => { const f = i.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { img.src = String(r.result); bump(c); }; r.readAsDataURL(f); }; i.click(); } },
    { label: "Сохранить как рисунок…", icon: "save", onClick: () => download(img.src, (img.alt || "рисунок") + ".png") },
    sep,
    { label: "Обтекание текстом", icon: "justify", sub: wrapMenu(c, img) },
    { label: "Положение", icon: "pageBorders", sub: posMenu(c, img) },
    { label: "Порядок", sub: [{ label: "На передний план", onClick: () => order(c, img, true) }, { label: "На задний план", onClick: () => order(c, img, false) }] },
    { label: "Поворот и отражение", icon: "orientation", sub: [{ label: "Повернуть вправо на 90°", onClick: () => { transformOf(img, { rot: 90 }); bump(c); } }, { label: "Повернуть влево на 90°", onClick: () => { transformOf(img, { rot: -90 }); bump(c); } }, { label: "Отразить слева направо", onClick: () => { transformOf(img, { fx: true }); bump(c); } }, { label: "Отразить сверху вниз", onClick: () => { transformOf(img, { fy: true }); bump(c); } }] },
    { label: "Размер и положение…", icon: "size", onClick: () => sizeDialog(c, img, (w, h) => { img.style.width = w + "px"; img.style.height = h + "px"; img.style.maxWidth = "none"; }) },
    { label: "Формат рисунка…", icon: "picture", onClick: () => pictureFormat(c, img) },
    { label: "Изменить замещающий текст…", icon: "info", onClick: () => c.ask("Замещающий текст", [{ key: "a", label: "Описание", value: img.alt, type: "textarea" }]).then((r) => { if (r) { img.alt = r.a; bump(c); } }) },
    { label: "Сбросить рисунок", onClick: () => { ["width", "height", "filter", "border", "borderRadius", "boxShadow", "transform", "opacity"].forEach((k) => ((img.style as unknown as Record<string, string>)[k] = "")); img.style.maxWidth = "100%"; img.removeAttribute("data-rot"); bump(c); } },
  ];
}
function pictureFormat(c: AppCtx, img: HTMLImageElement) {
  c.ask("Формат рисунка", [
    { key: "bc", label: "Цвет границы", type: "color", value: "#156082" }, { key: "bw", label: "Толщина границы (пикс., 0 — нет)", type: "number", value: String(parseFloat(img.style.borderWidth) || 0) },
    { key: "rad", label: "Скругление углов (пикс.)", type: "number", value: String(parseFloat(img.style.borderRadius) || 0) },
    { key: "sh", label: "Тень", type: "check", value: img.style.boxShadow ? "1" : "" },
    { key: "br", label: "Яркость (%)", type: "number", value: "100" }, { key: "ct", label: "Контрастность (%)", type: "number", value: "100" }, { key: "op", label: "Непрозрачность (%)", type: "number", value: String(Math.round((parseFloat(img.style.opacity || "1") || 1) * 100)) },
    { key: "gs", label: "Оттенки серого", type: "check", value: "" },
  ]).then((r) => {
    if (!r) return;
    img.style.border = +r.bw ? `${r.bw}px solid ${r.bc}` : ""; img.style.borderRadius = +r.rad ? r.rad + "px" : "";
    img.style.boxShadow = r.sh ? "3px 4px 8px rgba(0,0,0,.35)" : ""; img.style.opacity = String(Math.max(0, Math.min(100, +r.op)) / 100);
    img.style.filter = `brightness(${r.br}%) contrast(${r.ct}%)${r.gs ? " grayscale(1)" : ""}`; bump(c);
  });
}

const SHAPES: [string, string][] = [["rect", "Прямоугольник"], ["round", "Скруглённый прямоугольник"], ["ellipse", "Овал"], ["diamond", "Ромб"], ["triangle", "Треугольник"], ["hexagon", "Шестиугольник"]];
export function setShapeKind(el: HTMLElement, k: string) { el.setAttribute("data-shape", k); }
function shapeMenu(c: AppCtx, box: HTMLElement): MenuEntry[] {
  const wordart = box.classList.contains("wordart");
  const setS = (k: string, v: string) => { (box.style as unknown as Record<string, string>)[k] = v; bump(c); };
  return [
    ...clip(c, box), sep,
    { label: "Изменить текст", icon: "pencil", onClick: () => { box.focus(); caretIn(box); } },
    { label: "Добавить текст", icon: "textbox", disabled: !!box.textContent?.trim(), onClick: () => { box.innerHTML = "<p>Текст</p>"; caretIn(box); bump(c); } },
    sep,
    { label: "Заливка", icon: "fill", sub: [sw(COLORS, (col) => setS("background", col)), { label: "Нет заливки", onClick: () => setS("background", "transparent") }] },
    { label: "Контур", icon: "pencil", sub: [sw(COLORS, (col) => setS("border", `2px solid ${col}`)), { label: "Нет контура", onClick: () => setS("border", "none") }, { label: "Пунктир", onClick: () => setS("borderStyle", "dashed") }] },
    { label: "Эффекты", icon: "star", sub: [{ label: "Тень", onClick: () => setS("boxShadow", "3px 4px 8px rgba(0,0,0,.35)") }, { label: "Свечение", onClick: () => setS("boxShadow", "0 0 12px #0f9ed5") }, { label: "Без эффектов", onClick: () => setS("boxShadow", "none") }] },
    { label: "Изменить фигуру", icon: "shapes", sub: SHAPES.map(([k, n]) => ({ label: n, checked: (box.getAttribute("data-shape") ?? "rect") === k, onClick: () => { setShapeKind(box, k); bump(c); } })) },
    ...(wordart ? [{ label: "Стили WordArt", icon: "wordart", sub: [{ label: "Контурный", onClick: () => { box.style.webkitTextStroke = "1px #156082"; box.style.color = "#fff"; bump(c); } }, { label: "С тенью", onClick: () => { box.style.textShadow = "2px 3px 3px #0006"; bump(c); } }, { label: "Градиент", onClick: () => { box.style.background = "linear-gradient(#e97132,#a02b93)"; box.style.webkitBackgroundClip = "text"; box.style.color = "transparent"; bump(c); } }] } as MenuEntry] : []),
    sep,
    { label: "Обтекание текстом", icon: "justify", sub: wrapMenu(c, box) },
    { label: "На передний план", onClick: () => order(c, box, true) }, { label: "На задний план", onClick: () => order(c, box, false) },
    sep,
    { label: "Размер и положение…", icon: "size", onClick: () => sizeDialog(c, box, (w, h) => { box.style.width = w + "px"; box.style.minHeight = h + "px"; }) },
    { label: "Формат фигуры…", icon: "shapes", onClick: () => c.ask("Формат фигуры", [{ key: "fill", label: "Заливка", type: "color", value: "#ffffff" }, { key: "lc", label: "Цвет контура", type: "color", value: "#000000" }, { key: "lw", label: "Толщина контура (пикс.)", type: "number", value: "1" }, { key: "sh", label: "Тень", type: "check", value: "" }, { key: "tc", label: "Цвет текста", type: "color", value: "#000000" }]).then((r) => { if (!r) return; box.style.background = r.fill; box.style.border = `${r.lw}px solid ${r.lc}`; box.style.boxShadow = r.sh ? "3px 4px 8px rgba(0,0,0,.35)" : ""; box.style.color = r.tc; bump(c); }) },
    { label: "Изменить замещающий текст…", icon: "info", onClick: () => c.ask("Замещающий текст", [{ key: "a", label: "Описание", value: box.getAttribute("aria-label") ?? "", type: "textarea" }]).then((r) => { if (r) { box.setAttribute("aria-label", r.a); bump(c); } }) },
    { label: "Удалить фигуру", icon: "trash", danger: true, onClick: () => { box.remove(); bump(c); } },
  ];
}

function smartartMenu(c: AppCtx, el: HTMLElement, nid: string | null): MenuEntry[] {
  const sa = c.sa;
  sa.select(el, nid);
  const m = readSA(el)!;
  const n = nid ? findNode(m.nodes, nid) : null;
  const L = sa.layout;
  const fills = [sw(COLORS, (col) => sa.patchNodes({ fill: col, grad: null })), { label: "Нет заливки", onClick: () => sa.patchNodes({ fill: null }) }, sep, { label: "Прозрачность", sub: [0, 25, 50, 75].map((p) => ({ label: `${p} %`, checked: Math.round((1 - (n?.alpha ?? 1)) * 100) === p, onClick: () => sa.patchNodes({ alpha: p ? 1 - p / 100 : null }) })) }, { label: "Градиентная заливка", sub: [["Светлый — вниз", "#ffffff", "#156082", 90], ["Тёмный — вниз", "#156082", "#0e2841", 90], ["Вправо", "#e97132", "#ffc000", 0], ["Диагональ", "#0f9ed5", "#a02b93", 45], ["Без градиента", "", "", 0]].map(([l, a, b, g]) => ({ label: String(l), onClick: () => sa.patchNodes({ grad: a ? { a: String(a), b: String(b), angle: +g } : null }) })) }];
  const objItems: MenuEntry[] = [
    { label: "Обтекание текстом", icon: "justify", sub: ([["inline", "В тексте"], ["center", "По центру"], ["left", "Квадрат — слева"], ["right", "Квадрат — справа"], ["topbottom", "Сверху и снизу"], ["behind", "За текстом"], ["front", "Перед текстом"]] as [string, string][]).map(([k, l]) => ({ label: l, checked: m.wrap === k, onClick: () => sa.setWrap(k) })) },
    { label: "Размер и положение…", icon: "size", onClick: () => sizeDialog(c, el, (w, h) => sa.setSize(w, h), (r) => { sa.setRot(+r.rot); }) },
    { label: "Формат объекта (замещающий текст)…", icon: "info", onClick: () => c.ask("Формат объекта SmartArt", [{ key: "a", label: "Замещающий текст", type: "textarea", value: m.alt ?? "" }]).then((r) => r && sa.setAlt(r.a)) },
  ];
  return [
    ...clip(c, el), sep,
    { label: "Изменить текст", icon: "pencil", disabled: !n, onClick: () => window.dispatchEvent(new CustomEvent("sa-edit", { detail: nid })) },
    { label: "Область текста", icon: "textPane", checked: sa.textPane, onClick: () => sa.setTextPane(!sa.textPane) },
    sep,
    { label: "Добавить фигуру", icon: "addShape", sub: [{ label: "Добавить фигуру после", disabled: !sa.can.add, onClick: () => sa.addShape("after") }, { label: "Добавить фигуру перед", disabled: !sa.can.addBefore, onClick: () => sa.addShape("before") }, { label: "Добавить фигуру выше", disabled: !sa.can.addAbove, onClick: () => sa.addShape("above") }, { label: "Добавить фигуру ниже", disabled: !sa.can.addBelow, onClick: () => sa.addShape("below") }, { label: "Добавить помощника", disabled: !sa.can.assistant, onClick: () => sa.addAssistant() }] },
    { label: "Добавить маркер", icon: "bullets", onClick: () => sa.addBullet() },
    { label: "Повысить уровень", icon: "outdent", disabled: !sa.can.promote, onClick: () => sa.promote() }, { label: "Понизить уровень", icon: "indent", disabled: !sa.can.demote, onClick: () => sa.demote() },
    { label: "Переместить вверх", icon: "moveUp", disabled: !sa.can.up, onClick: () => sa.move(-1) }, { label: "Переместить вниз", icon: "moveDown", disabled: !sa.can.down, onClick: () => sa.move(1) },
    { label: "Вставить рисунок в фигуру…", icon: "picture", disabled: !n, onClick: () => nid && pickImage(sa, nid) },
    { label: "Удалить фигуру", icon: "trash", disabled: !sa.can.remove, onClick: () => sa.remove() },
    sep,
    { label: "Изменить фигуру", icon: "shapes", disabled: !n, sub: SHAPE_KINDS.map(([k, l]) => ({ label: l, checked: n?.shape === k, onClick: () => sa.patchNodes({ shape: k }) })) },
    { label: "Сбросить фигуру", icon: "history", disabled: !n, onClick: () => sa.resetShape() },
    { label: "Заливка фигуры", icon: "fill", sub: fills },
    { label: "Контур фигуры", icon: "pencil", sub: [sw(COLORS, (col) => sa.patchNodes({ line: col })), { label: "Нет контура", onClick: () => sa.patchNodes({ line: null }) }, { label: "Толщина", sub: [0.5, 1, 2.25, 3, 4.5, 6].map((w) => ({ label: `${String(w).replace(".", ",")} пт`, onClick: () => sa.patchNodes({ lineW: w / 0.75 }) })) }, { label: "Тип линии", sub: DASHES.map(([k, l]) => ({ label: l, checked: (n?.dash ?? "solid") === k, onClick: () => sa.patchNodes({ dash: k === "solid" ? null : k }) })) }] },
    { label: "Эффекты фигуры", icon: "star", sub: [{ label: "Внешняя тень", onClick: () => sa.patchNodes({ fx: { shadow: "outer" } }) }, { label: "Свечение", onClick: () => sa.patchNodes({ fx: { glow: "#0f9ed5" } }) }, { label: "Рельеф", onClick: () => sa.patchNodes({ fx: { bevel: "soft" } }) }, { label: "Без эффектов", onClick: () => sa.clearEffects() }] },
    { label: "Формат фигуры…", icon: "shapes", disabled: !n, onClick: () => c.ask("Формат фигуры SmartArt", [{ key: "fill", label: "Заливка (пусто — по схеме)", type: "color", value: n?.fill ?? "" }, { key: "line", label: "Контур (пусто — по схеме)", type: "color", value: n?.line ?? "" }, { key: "lw", label: "Толщина контура (пикс.)", type: "number", value: String(n?.lineW ?? 1) }, { key: "tc", label: "Цвет текста (пусто — авто)", type: "color", value: n?.tx?.color ?? "" }, { key: "sz", label: "Размер текста (пикс., 0 — авто)", type: "number", value: String(n?.tx?.size ?? 0) }]).then((r) => { if (!r) return; sa.patchNodes({ fill: r.fill || undefined, line: r.line || undefined, lineW: +r.lw, tx: { color: r.tc || undefined, size: +r.sz || undefined } }); }) },
    sep,
    { label: "Изменить макет…", icon: "smartart", sub: [...LAYOUTS.filter((l) => l.cat === L?.cat).slice(0, 8).map((l) => ({ label: l.name, checked: m.layout === l.id, onClick: () => sa.setLayout(l.id) })), sep, { label: "Другие макеты…", onClick: () => sa.setGallery("change") }] },
    { label: "Справа налево", icon: "rtlSwap", checked: m.rtl, onClick: () => sa.toggleRtl() },
    { label: "Сбросить рисунок", icon: "history", onClick: () => sa.reset() },
    ...objItems,
    { label: "Удалить SmartArt", icon: "trash", danger: true, onClick: () => sa.deleteObject() },
  ];
}

export function buildMenu(c: AppCtx, t: HTMLElement): MenuEntry[] | null {
  const root = c.ed.ref.current;
  if (!root) return null;
  const hf = t.closest(".hf-edit,.hf");
  if (hf) return [...clip(c), sep, { label: "Редактировать колонтитул", icon: "pencil", onClick: () => (hf.closest(".hf-edit") as HTMLElement | null)?.focus() }, { label: "Вставить номер страницы", icon: "pageNum", onClick: () => c.insertField("page") }, { label: "Удалить верхний колонтитул", icon: "trash", onClick: () => c.setHF({ header: "" }) }, { label: "Удалить нижний колонтитул", icon: "trash", onClick: () => c.setHF({ footer: "" }) }];
  if (!root.contains(t)) return null;
  const eq = t.closest<HTMLElement>(".aw-math");
  if (eq) return [{ label: "Изменить уравнение…", icon: "equation", hint: "Двойной щелчок", onClick: () => c.openEquation(eq) }, sep, ...clip(c), sep, { label: "Удалить уравнение", icon: "trash", onClick: () => { eq.remove(); bump(c); } }];
  const aws = topShape(t, root);
  if (aws) {
    if (!c.sh.sel.includes(aws)) c.sh.select([aws]);
    const grp = aws.classList.contains("aw-group");
    return [
      { label: "Формат фигуры", icon: "shapes", onClick: () => c.setTab("Формат фигуры") },
      { label: "Добавить текст", icon: "textbox", disabled: grp, onClick: () => { const st = aws.querySelector<HTMLElement>(":scope > .aw-st"); if (st) { aws.classList.add("ed"); st.focus(); } } },
      sep,
      { label: "Порядок", icon: "bringFront", sub: [{ label: "На передний план", onClick: () => c.sh.order("front") }, { label: "Переместить вперёд", onClick: () => c.sh.order("forward") }, { label: "На задний план", onClick: () => c.sh.order("back") }, { label: "Переместить назад", onClick: () => c.sh.order("backward") }] },
      { label: "Обтекание текстом", icon: "wrap", sub: [["inline", "В тексте"], ["left", "Квадрат, слева"], ["right", "Квадрат, справа"], ["front", "Перед текстом"], ["behind", "За текстом"]].map(([w, l]) => ({ label: l, checked: readShape(aws).wrap === w, onClick: () => c.sh.setWrap(w as never) })) },
      { label: "Группировать", icon: "group", disabled: c.sh.sel.length < 2, onClick: () => c.sh.group() },
      { label: "Разгруппировать", icon: "ungroup", disabled: !grp, onClick: () => c.sh.ungroup() },
      { label: "Повернуть / отразить", icon: "rotate90", sub: [{ label: "Повернуть вправо на 90°", onClick: () => c.sh.rotate(90) }, { label: "Повернуть влево на 90°", onClick: () => c.sh.rotate(-90) }, { label: "Отразить слева направо", onClick: () => c.sh.flip("h") }, { label: "Отразить сверху вниз", onClick: () => c.sh.flip("v") }] },
      sep,
      { label: "Дублировать", icon: "copyDoc", hint: "Ctrl+D", onClick: () => c.sh.duplicate() },
      { label: "Удалить", icon: "trash", hint: "Del", danger: true, onClick: () => c.sh.remove() },
    ];
  }
  const sa = t.closest<HTMLElement>(".smartart");
  if (sa) return smartartMenu(c, sa, (t.closest("[data-nid]") as HTMLElement | null)?.getAttribute("data-nid") ?? null);
  if (t.tagName === "IMG") return pictureMenu(c, t as HTMLImageElement);
  const tb = t.closest<HTMLElement>(".textbox");
  if (tb && t === tb) return shapeMenu(c, tb);
  const pgf = t.closest<HTMLElement>("[data-field]");
  if (pgf) return [...clip(c), sep, { label: "Обновить поле", onClick: () => c.ed.bump() }, { label: "Удалить поле", icon: "trash", onClick: () => { pgf.remove(); bump(c); } }];
  const fn = t.closest<HTMLElement>("sup.fnref,sup.enref");
  if (fn) {
    const kind = fn.classList.contains("fnref") ? "fn" : "en";
    const roman = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
    return [
      ...clip(c), sep,
      { label: "Перейти к сноске", onClick: () => root.querySelector(`.${kind}-area .note-item:nth-of-type(${fn.dataset.n})`)?.scrollIntoView({ block: "center" }) },
      { label: "Удалить сноску", icon: "trash", onClick: () => {
        const refs = Array.from(root.querySelectorAll<HTMLElement>(`sup.${kind}ref`));
        const items = Array.from(root.querySelectorAll<HTMLElement>(`.${kind}-area .note-item`));
        const idx = refs.indexOf(fn);
        if (idx >= 0) items[idx]?.remove();
        fn.remove();
        const remRefs = Array.from(root.querySelectorAll<HTMLElement>(`sup.${kind}ref`));
        const remItems = Array.from(root.querySelectorAll<HTMLElement>(`.${kind}-area .note-item`));
        remRefs.forEach((rEl, i) => {
          const n = i + 1;
          const mk = kind === "fn" ? String(n) : roman[i] ?? String(n);
          rEl.dataset.n = String(n);
          rEl.textContent = mk;
          const s = remItems[i]?.querySelector("sup");
          if (s) s.textContent = mk;
        });
        if (!remRefs.length) root.querySelector(`.${kind}-area`)?.remove();
        bump(c);
      } },
    ];
  }
  const cm = t.closest<HTMLElement>(".cm");
  if (cm) { const id = cm.dataset.cid!; return [{ label: "Перейти к примечанию", icon: "comment", onClick: () => c.commentAct(id, "goto") }, { label: "Ответить", icon: "commentPlus", onClick: () => c.commentAct(id, "reply") }, { label: "Решить примечание", icon: "accept", onClick: () => c.commentAct(id, "resolve") }, { label: "Удалить примечание", icon: "commentDel", danger: true, onClick: () => c.commentAct(id, "delete") }, sep, ...clip(c)]; }
  const cell = t.closest("td,th") ?? (t.tagName === "TABLE" || t.tagName === "TR" || t.tagName === "TBODY" ? t.closest("table")?.querySelector("td,th") : null);
  if (cell) return tableMenu(c, (cell as HTMLElement));
  const ol = t.tagName === "OL" || t.tagName === "UL" ? t : null;
  if (ol) { const li = ol.querySelector("li") as HTMLElement | null; return [...clip(c), sep, ...listMenu(c, li)]; }
  return textMenu(c, t);
}
/** is the click on a list marker (outside the li text box)? */
export function markerTarget(e: MouseEvent, t: HTMLElement): HTMLElement | null {
  const li = (t.closest("li") ?? (t.tagName === "UL" || t.tagName === "OL" ? Array.from(t.children).find((x) => { const r = x.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; }) : null)) as HTMLElement | null;
  if (!li) return null;
  const r = li.getBoundingClientRect();
  return e.clientX < r.left ? li : null;
}
export { markerMenu };
