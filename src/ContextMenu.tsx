import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { FONTS, SIZES, STYLES } from "./useEditor";
import { PALETTE, Sq } from "./ui";
import { CM, type AppCtx, type MenuEntry } from "./types";
import { currentCell, openParagraphDialog, tableOp } from "./Ribbon";
import { readSA } from "./smartart/dom";
import { findNode } from "./smartart/model";
import { LAYOUTS } from "./smartart/layouts";
import { SHAPE_KINDS, pickImage } from "./smartart/ui";
import { esc } from "./useEditor";
import { htmlToMarkdown, markdownToHtml, mergeFormatting } from "./markdown";

/* =============================== menu component =============================== */
function List({ items, x, y, onClose, closeAll, depth = 0, parentRef, side }: { items: MenuEntry[]; x: number; y: number; onClose: () => void; closeAll?: () => void; depth?: number; parentRef?: React.RefObject<HTMLDivElement | null>; side?: { left: number; right: number } }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState<number | null>(null);
  const idxs = items.map((it, i) => (("sep" in it) || it.header || it.disabled ? -1 : i)).filter((i) => i >= 0);
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    let left = x, top = y;
    if (left + r.width > window.innerWidth - 4) left = side ? side.left - r.width + 2 : Math.max(4, window.innerWidth - r.width - 4);
    if (top + r.height > window.innerHeight - 4) top = Math.max(4, window.innerHeight - r.height - 4);
    setPos({ left, top });
    ref.current!.focus({ preventScroll: true });
  }, [x, y]);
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
    if (k === "ArrowDown") { e.preventDefault(); e.stopPropagation(); move(1); }
    else if (k === "ArrowUp") { e.preventDefault(); e.stopPropagation(); move(active < 0 ? -1 : -1 + 0); }
    else if (k === "Home") { e.preventDefault(); setActive(idxs[0]); } else if (k === "End") { e.preventDefault(); setActive(idxs[idxs.length - 1]); }
    else if (k === "ArrowRight") { const it = items[active]; if (it && !("sep" in it) && it.sub) { e.preventDefault(); e.stopPropagation(); setOpen(active); } }
    else if (k === "ArrowLeft") { if (depth > 0) { e.preventDefault(); e.stopPropagation(); parentRef?.current?.focus(); onClose(); } }
    else if (k === "Enter" || k === " ") { e.preventDefault(); e.stopPropagation(); act(active); }
    else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); if (open !== null) { setOpen(null); ref.current?.focus(); } else if (depth > 0) { parentRef?.current?.focus(); onClose(); } else onClose(); }
    else if (k === "Tab") e.preventDefault();
  };
  return (
    <>
      <div ref={ref} className="ctx-menu" tabIndex={-1} role="menu" style={{ left: pos.left, top: pos.top }} onKeyDown={key} onMouseDown={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
        {items.map((it, i) => {
          if ("sep" in it) return <div key={i} className="ctx-sep" role="separator" />;
          if (it.header) return <div key={i} className="ctx-head">{it.label}</div>;
          if (it.swatches) return <div key={i} className="ctx-swatches" role="group">{it.swatches.map((s) => <button key={s.color + s.title} className="color-cell" title={s.title} aria-label={s.title} style={{ background: s.color }} onClick={() => { (closeAll ?? onClose)(); s.onPick(); }} />)}</div>;
          return (
            <div key={i} role="menuitem" aria-disabled={it.disabled} aria-haspopup={it.sub ? "menu" : undefined} className={"ctx-item" + (active === i ? " active" : "") + (it.disabled ? " disabled" : "") + (it.danger ? " danger" : "") + (it.split ? " split" : "")}
              onMouseEnter={() => { if (!it.disabled) { setActive(i); setOpen(it.sub ? i : null); ref.current?.focus({ preventScroll: true }); } }} onClick={() => act(i)}>
              <span className="ci">{it.icon ? <Icon name={it.icon} size={16} color={it.danger ? "#c4314b" : "#424242"} /> : it.checked ? <Icon name="check" size={14} /> : null}</span>
              <span className="cl" style={it.trunc ? { maxWidth: 232, flex: "none" } : undefined} title={typeof it.label === "string" && it.trunc ? it.label : undefined}>{it.label}</span>
              {it.trunc && <span style={{ flex: 1 }} />}
              {it.hint && <span className="ch">{it.hint}</span>}
              {it.sub && <Icon name="chevR" size={12} color="#616161" className="cc" />}
            </div>
          );
        })}
      </div>
      {open !== null && (() => { const it = items[open]; if (!it || "sep" in it || !it.sub) return null; const r = ref.current!.getBoundingClientRect(); const row = ref.current!.children[open] as HTMLElement; const rr = row.getBoundingClientRect(); return <List items={it.sub} x={r.right - 2} y={rr.top - 4} depth={depth + 1} closeAll={closeAll ?? onClose} parentRef={ref} side={{ left: r.left, right: r.right }} onClose={() => { setOpen(null); }} />; })()}
    </>
  );
}
export function CtxMenuHost({ c, menu, close }: { c: AppCtx; menu: { x: number; y: number; items: MenuEntry[]; mini: boolean } | null; close: () => void }) {
  useEffect(() => {
    if (!menu) return;
    const d = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".ctx-menu,.mini-tb")) close(); };
    const s = () => close();
    document.addEventListener("mousedown", d, true); window.addEventListener("blur", s); window.addEventListener("resize", s);
    return () => { document.removeEventListener("mousedown", d, true); window.removeEventListener("blur", s); window.removeEventListener("resize", s); };
  }, [menu, close]);
  if (!menu) return null;
  return (
    <div className="ctx-layer no-print">
      {menu.mini && <MiniToolbar c={c} x={menu.x - 1} y={Math.max(4, menu.y - 42)} />}
      <List key={menu.x + "," + menu.y} items={menu.items} x={menu.x} y={menu.y} onClose={close} />
    </div>
  );
}

/* =============================== mini toolbar =============================== */
export function MiniToolbar({ c, x, y }: { c: AppCtx; x: number; y: number }) {
  const { ed } = c, f = ed.fmt;
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState({ left: x, top: y });
  useLayoutEffect(() => { const w = ref.current?.offsetWidth ?? 572; setP({ left: Math.max(4, Math.min(x, window.innerWidth - w - 4)), top: Math.max(4, y) }); }, [x, y]);
  const B = (t: string, on: boolean, fn: () => void, icon?: string, txt?: React.ReactNode, cls = "") => <button key={t} className={"mt-b" + (on ? " on" : "") + (cls ? " " + cls : "")} title={t} aria-label={t} aria-pressed={on} onClick={fn}>{icon ? <Icon name={icon} size={16} color="#242424" /> : txt}</button>;
  const fontVal = FONTS.find((x) => x.label === f.font)?.label ?? f.font;
  return (
    <div ref={ref} className="mini-tb" style={{ left: p.left, top: p.top }} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("select,input")) e.preventDefault(); }} role="toolbar" aria-label="Мини-панель инструментов">
      <div className="mt-combo mt-font" title="Шрифт"><span>{fontVal}</span><Icon name="chevD" size={10} color="#424242" />
        <select className="mt-native" aria-label="Шрифт" value={FONTS.find((x) => x.label === f.font)?.label ?? ""} onChange={(e) => { const fo = FONTS.find((x) => x.label === e.target.value); if (fo) ed.setFont(fo.stack); }}>{!FONTS.some((x) => x.label === f.font) && <option value="">{f.font}</option>}{FONTS.map((x) => <option key={x.label}>{x.label}</option>)}</select></div>
      <div className="mt-combo mt-size" title="Размер шрифта"><span>{f.size}</span><Icon name="chevD" size={10} color="#424242" />
        <select className="mt-native" aria-label="Размер шрифта" value={String(f.size)} onChange={(e) => ed.setSize(+e.target.value)}>{!SIZES.includes(f.size) && <option>{f.size}</option>}{SIZES.map((s) => <option key={s}>{s}</option>)}</select></div>
      {B("Полужирный", f.bold, () => ed.exec("bold"), undefined, <span className="mt-bold">Ж</span>)}
      {B("Курсив", f.italic, () => ed.exec("italic"), undefined, <span className="mt-it">К</span>)}
      {B("Подчёркнутый", f.underline, () => ed.exec("underline"), undefined, <span className="mt-ul">Ч</span>)}
      <MiniSplit title="Цвет шрифта" icon="fontColor" bar="#ff0000" onMain={() => ed.exec("foreColor", "#ff0000")} menu={(close) => <MiniPalette onPick={(col) => { ed.exec("foreColor", col); close(); }} />} />
      <MiniSplit title="Цвет выделения текста" icon="highlight" bar="#ffff00" onMain={() => ed.exec("hiliteColor", "#ffff00")} menu={(close) => <MiniPalette onPick={(col) => { ed.exec("hiliteColor", col); close(); }} />} />
      {B("Формат по образцу", false, () => ed.startPainter(), "painter")}
      <span className="mt-sep" style={{ margin: "0 4.5px 0 7px" }} />
      <MiniSplit title="Маркеры" icon="bullets" on={f.ul} onMain={() => ed.exec("insertUnorderedList")} menu={(close) => (<div style={{ width: 170 }}>{([["disc", "Круглый"], ["circle", "Окружность"], ["square", "Квадрат"]] as const).map(([t, l]) => <button key={t} className="menu-item" onClick={() => { applyListType(c, "ul", t); close(); }}><span className="mi-label">{l}</span></button>)}</div>)} />
      <span className="mt-sep" style={{ margin: "0 1.5px 0 2px" }} />
      <MiniSplit title="Стили" icon="styleA" menuOnMain menu={(close) => (<div style={{ width: 170 }}>{STYLES.map((st) => <button key={st.id} className="menu-item" onClick={() => { ed.applyStyle(st.id); close(); }}><span className="mi-label">{st.label}</span></button>)}</div>)} />
      <span className="mt-sep" style={{ margin: "0 1.5px 0 3px" }} />
      {B("Создать примечание", false, () => c.addComment(), "commentPlus")}
    </div>
  );
}
function MiniPalette({ onPick }: { onPick: (c: string) => void }) {
  return <div className="grid grid-cols-12 gap-[3px] p-2" style={{ width: 188 }}>{PALETTE.flat().map((col) => <button key={col} className="color-cell" style={{ background: col }} title={col} onClick={() => onPick(col)} />)}</div>;
}
/** icon button + separate chevron button (like the ribbon split buttons); the chevron opens `menu` */
function MiniSplit({ title, icon, bar, on, onMain, menuOnMain, menu }: { title: string; icon: string; bar?: string; on?: boolean; onMain?: () => void; menuOnMain?: boolean; menu: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="mt-pop">
      <button className={"mt-b" + (on ? " on" : "")} title={title} aria-label={title} onClick={() => (menuOnMain ? setOpen(!open) : onMain?.())}><Icon name={icon} size={16} color="#242424" />{bar && <span className="mt-bar" style={{ background: bar }} />}</button>
      <button className="mt-b chev" title={title + " — параметры"} aria-label={title + " — параметры"} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="chevD" size={10} color="#424242" /></button>
      {open && <div className="mt-menu">{menu(() => setOpen(false))}</div>}
    </span>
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
function fontDialog(c: AppCtx) {
  const f = c.ed.fmt;
  c.ask("Шрифт", [
    { key: "font", label: "Шрифт", type: "select", value: f.font, options: FONTS.map((x) => ({ v: x.label, l: x.label })) },
    { key: "size", label: "Размер (пт)", type: "number", value: String(f.size) },
    { key: "b", label: "Полужирный", type: "check", value: f.bold ? "1" : "" }, { key: "i", label: "Курсив", type: "check", value: f.italic ? "1" : "" },
    { key: "u", label: "Подчёркнутый", type: "check", value: f.underline ? "1" : "" }, { key: "s", label: "Зачёркнутый", type: "check", value: f.strike ? "1" : "" },
    { key: "sup", label: "Надстрочный", type: "check", value: f.sup ? "1" : "" }, { key: "sub", label: "Подстрочный", type: "check", value: f.sub ? "1" : "" },
    { key: "col", label: "Цвет текста", type: "color", value: "#000000" }, { key: "hl", label: "Цвет выделения (пусто — нет)", type: "color", value: "" },
  ], "ОК").then((r) => {
    if (!r) return;
    const fo = FONTS.find((x) => x.label === r.font); if (fo && r.font !== f.font) c.ed.setFont(fo.stack);
    if (+r.size && +r.size !== f.size) c.ed.setSize(+r.size);
    (["b", "i", "u", "s", "sup", "sub"] as const).forEach((k) => { const cmd = { b: "bold", i: "italic", u: "underline", s: "strikeThrough", sup: "superscript", sub: "subscript" }[k]; const cur = { b: f.bold, i: f.italic, u: f.underline, s: f.strike, sup: f.sup, sub: f.sub }[k]; if (!!r[k] !== cur) c.ed.exec(cmd); });
    if (r.col && r.col !== "#000000") c.ed.exec("foreColor", r.col);
    if (r.hl) c.ed.exec("hiliteColor", r.hl);
  });
}
function hyperlinkDialog(c: AppCtx, a?: HTMLAnchorElement | null) {
  c.ed.restore();
  const t = a ? a.textContent ?? "" : window.getSelection()?.toString() ?? "";
  c.ask(a ? "Изменение гиперссылки" : "Вставка гиперссылки", [{ key: "t", label: "Текст", value: t }, { key: "u", label: "Адрес", value: a?.getAttribute("href") ?? "https://" }]).then((r) => {
    if (!r || !r.u) return;
    if (a) { a.setAttribute("href", r.u); if (r.t) a.textContent = r.t; bump(c); } else c.ed.insertHTML(`<a href="${esc(r.u)}">${esc(r.t || r.u)}</a>`);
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
  { label: "Вставить только текст", icon: "paste", onClick: () => c.ed.paste(true) },
];
function paragraphItems(c: AppCtx): MenuEntry[] {
  const f = c.ed.fmt, ex = (cmd: string) => () => c.ed.exec(cmd);
  const spacing = (v: number): MenuEntry => ({ label: String(v).replace(".", ","), onClick: () => c.ed.applyBlock((el) => (el.style.lineHeight = String(v))) });
  return [
    { label: "Шрифт…", icon: "fontColor", hint: "Ctrl+D", onClick: () => fontDialog(c) },
    { label: "Абзац…", icon: "paraSpacing", onClick: () => openParagraphDialog(c) },
    { label: "Выравнивание", icon: "alignLeft", sub: [{ label: "По левому краю", icon: "alignLeft", checked: f.align === "left", onClick: ex("justifyLeft") }, { label: "По центру", icon: "alignCenter", checked: f.align === "center", onClick: ex("justifyCenter") }, { label: "По правому краю", icon: "alignRight", checked: f.align === "right", onClick: ex("justifyRight") }, { label: "По ширине", icon: "justify", checked: f.align === "justify", onClick: ex("justifyFull") }] },
    { label: "Отступы", icon: "indent", sub: [{ label: "Увеличить отступ", icon: "indent", onClick: ex("indent") }, { label: "Уменьшить отступ", icon: "outdent", onClick: ex("outdent") }] },
    { label: "Междустрочный интервал", icon: "lineSpacing", sub: [1, 1.15, 1.5, 2, 2.5, 3].map(spacing) },
    { label: "Интервалы до и после абзаца", icon: "paraSpacing", sub: [{ label: "Добавить интервал перед абзацем (12 пт)", onClick: () => c.ed.applyBlock((el) => (el.style.marginTop = "12pt")) }, { label: "Удалить интервал перед абзацем", onClick: () => c.ed.applyBlock((el) => (el.style.marginTop = "0")) }, { label: "Добавить интервал после абзаца (12 пт)", onClick: () => c.ed.applyBlock((el) => (el.style.marginBottom = "12pt")) }, { label: "Удалить интервал после абзаца", onClick: () => c.ed.applyBlock((el) => (el.style.marginBottom = "0")) }] },
    sep,
    { label: "Маркеры", icon: "bullets", sub: [{ label: "● Круг", onClick: () => applyListType(c, "ul", "disc") }, { label: "○ Окружность", onClick: () => applyListType(c, "ul", "circle") }, { label: "■ Квадрат", onClick: () => applyListType(c, "ul", "square") }] },
    { label: "Нумерация", icon: "numbering", sub: [{ label: "1, 2, 3", onClick: () => applyListType(c, "ol", "decimal") }, { label: "a, b, c", onClick: () => applyListType(c, "ol", "lower-alpha") }, { label: "I, II, III", onClick: () => applyListType(c, "ol", "upper-roman") }] },
    { label: "Стили", icon: "paintDrop", sub: STYLES.map((s) => ({ label: s.label, checked: f.style === s.id, onClick: () => c.ed.applyStyle(s.id) })) },
  ];
}
const selText = () => { const s = window.getSelection(); return s && !s.isCollapsed ? s.toString() : ""; };
function copyMarkdown(c: AppCtx) {
  const s = window.getSelection();
  if (!s || s.isCollapsed || !s.rangeCount) return;
  const box = document.createElement("div"); box.appendChild(s.getRangeAt(0).cloneContents());
  const md = htmlToMarkdown(box.innerHTML);
  (navigator.clipboard?.writeText(md) ?? Promise.reject()).then(() => c.toast("Скопировано как Markdown"), () => c.toast("Нет доступа к буферу обмена"));
}
function pasteMarkdown(c: AppCtx) {
  (navigator.clipboard?.readText() ?? Promise.reject()).then((t) => { if (t) c.ed.insertHTML(markdownToHtml(t)); }, () => c.toast("Нет доступа к буферу обмена"));
}
async function pasteMerge(c: AppCtx) {
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) if (it.types.includes("text/html")) { const html = await (await it.getType("text/html")).text(); c.ed.insertHTML(mergeFormatting(html)); return; }
    c.ed.paste(true);
  } catch { c.ed.paste(true); }
}
function textMenu(c: AppCtx, t: HTMLElement): MenuEntry[] {
  const sel = selText().trim();
  const a = t.closest("a[href]") as HTMLAnchorElement | null;
  const li = t.closest("li") as HTMLElement | null;
  const out: MenuEntry[] = [
    { label: "Вырезать", icon: "cut", hint: "Ctrl+X", disabled: !sel, onClick: () => c.ed.cut() },
    { label: "Копировать", icon: "copy", hint: "Ctrl+C", disabled: !sel, onClick: () => c.ed.copy() },
    { label: "Copy as Markdown", icon: "copyMd", disabled: !sel, onClick: () => copyMarkdown(c) },
    { label: "Вставить", icon: "paste", hint: "Ctrl+V", onClick: () => c.ed.paste(false) },
    { label: "Вставить только текст", icon: "pasteText", onClick: () => c.ed.paste(true) },
    { label: "Вставить с объединением форматирования", trunc: true, icon: "pasteMerge", onClick: () => { void pasteMerge(c); } },
    { label: "Вставить из Markdown", icon: "pasteMd", onClick: () => pasteMarkdown(c) },
    sep,
  ];
  const extra: MenuEntry[] = [];
  if (a) extra.push({ label: "Открыть гиперссылку", icon: "hyperlinkOpen", onClick: () => window.open(a.href, "_blank", "noopener") }, { label: "Изменить гиперссылку…", icon: "link", onClick: () => hyperlinkDialog(c, a) }, { label: "Копировать гиперссылку", icon: "copy", onClick: () => navigator.clipboard?.writeText(a.href).then(() => c.toast("Адрес скопирован")) }, { label: "Удалить гиперссылку", icon: "trash", onClick: () => { selectNodeRange(a); c.ed.exec("unlink"); } });
  const pItems = paragraphItems(c).filter((i) => !("sep" in i) && i.label !== "Абзац…");
  if (!sel && li) extra.push(...pItems.filter((i) => !("sep" in i) && (i.label === "Маркеры" || i.label === "Нумерация")));
  if (sel) extra.push(...pItems, { label: `Найти в документе «${sel.slice(0, 24)}${sel.length > 24 ? "…" : ""}»`, icon: "find", onClick: () => c.openFind(false) }, { label: "Поиск в Интернете", icon: "search", onClick: () => window.open("https://www.bing.com/search?q=" + encodeURIComponent(sel), "_blank", "noopener") });
  if (li) extra.push(...listMenu(c, li).filter((i) => !("sep" in i) && typeof i.label === "string" && ["Настроить отступы в списке…", "Начать заново с 1", "Продолжить нумерацию", "Задать начальное значение…"].includes(i.label)));
  if (extra.length) out.push(...extra, sep);
  const root = c.ed.ref.current;
  out.push(
    { label: "Перевод", icon: "translateC", split: true, sub: [
      { label: "Перевести выделенный фрагмент (внешняя служба)", disabled: !sel, onClick: () => window.open("https://translate.google.com/?sl=auto&tl=ru&text=" + encodeURIComponent(sel), "_blank", "noopener") },
      { label: "Перевести документ (внешняя служба)", onClick: () => window.open("https://translate.google.com/?sl=auto&tl=ru&text=" + encodeURIComponent((root?.innerText ?? "").slice(0, 4500)), "_blank", "noopener") },
    ] },
    sep,
    { label: "Задать язык проверки правописания", icon: "spellLang", onClick: () => { c.ask("Язык проверки правописания", [{ key: "l", label: "Код языка (ru, en, de, fr…)", value: root?.lang || "ru" }]).then((r) => { if (r?.l && root) { root.lang = r.l.trim(); root.spellcheck = true; c.toast("Язык проверки: " + r.l.trim()); } }); } },
    { label: "Параметры абзаца", icon: "paraOpts", onClick: () => openParagraphDialog(c) },
    sep,
    { label: "Ссылка", icon: "link", split: true, sub: [
      { label: "Вставить ссылку…", icon: "link", hint: "Ctrl+K", onClick: () => hyperlinkDialog(c) },
      { label: "Удалить ссылку", icon: "trash", disabled: !a, onClick: () => { if (a) { selectNodeRange(a); c.ed.exec("unlink"); } } },
    ] },
    { label: "Создать примечание", icon: "commentPlus", onClick: () => c.addComment() },
  );
  return out;
}
function markerMenu(c: AppCtx, li: HTMLElement): MenuEntry[] { return [...listMenu(c, li)]; }

function cellsOfSelection(): HTMLTableCellElement[] {
  const s = window.getSelection(); const cur = currentCell();
  if (!s || !s.rangeCount || !cur) return cur ? [cur] : [];
  const r = s.getRangeAt(0); const t = cur.closest("table")!;
  const cs = Array.from(t.querySelectorAll<HTMLTableCellElement>("td,th")).filter((x) => r.intersectsNode(x));
  return cs.length ? cs : [cur];
}
function tableMenu(c: AppCtx, t: HTMLElement): MenuEntry[] {
  const cell = (t.closest("td,th") as HTMLTableCellElement | null) ?? null, table = t.closest("table") as HTMLTableElement;
  if (cell) caretIn(cell.contains(window.getSelection()?.anchorNode ?? null) ? window.getSelection()!.anchorNode! : cell);
  const op = (o: string) => () => tableOp(c, o);
  const align = (v: string, h: string, l: string): MenuEntry => ({ label: l, onClick: () => { cellsOfSelection().forEach((x) => { x.style.verticalAlign = v; x.style.textAlign = h; }); bump(c); } });
  const dir = (l: string, wm: string, tr = ""): MenuEntry => ({ label: l, onClick: () => { cellsOfSelection().forEach((x) => { x.style.writingMode = wm; x.style.transform = tr; }); bump(c); } });
  const delCells = (): MenuEntry[] => [
    { label: "Со сдвигом влево", onClick: () => { const x = cell; if (x) { x.remove(); bump(c); } } },
    { label: "Удалить строку целиком", onClick: op("delRow") }, { label: "Удалить столбец целиком", onClick: op("delCol") }];
  return [
    ...clip(c), sep,
    { label: "Добавить", icon: "plus", sub: [{ label: "Столбцы слева", onClick: op("colLeft") }, { label: "Столбцы справа", onClick: op("colRight") }, { label: "Строки выше", onClick: op("rowAbove") }, { label: "Строки ниже", onClick: op("rowBelow") }] },
    { label: "Удалить ячейки", icon: "trash", sub: delCells(), disabled: !cell },
    { label: "Удалить строки", onClick: op("delRow"), disabled: !cell }, { label: "Удалить столбцы", onClick: op("delCol"), disabled: !cell }, { label: "Удалить таблицу", icon: "trash", danger: true, onClick: op("delTable") },
    sep,
    { label: "Выделить", sub: [{ label: "Ячейку", onClick: () => cell && selectNodeRange(cell.firstChild ?? cell) }, { label: "Строку", onClick: () => cell && selectNodeRange(cell.parentElement!) }, { label: "Таблицу", onClick: () => selectNodeRange(table) }] },
    { label: "Объединить ячейки (с правой)", icon: "table", onClick: op("merge"), disabled: !cell }, { label: "Разделить ячейки", onClick: op("split"), disabled: !cell },
    { label: "Строка заголовка", onClick: op("header"), disabled: !cell },
    sep,
    { label: "Выравнивание содержимого ячеек", sub: [align("top", "left", "Сверху слева"), align("top", "center", "Сверху по центру"), align("top", "right", "Сверху справа"), align("middle", "left", "По центру слева"), align("middle", "center", "По центру"), align("middle", "right", "По центру справа"), align("bottom", "left", "Снизу слева"), align("bottom", "center", "Снизу по центру"), align("bottom", "right", "Снизу справа")] },
    { label: "Автоподбор", sub: [{ label: "По содержимому", onClick: () => { table.style.width = "auto"; table.style.tableLayout = "auto"; bump(c); } }, { label: "По ширине окна", onClick: () => { table.style.width = "100%"; table.style.tableLayout = "auto"; bump(c); } }, { label: "Фиксированная ширина столбцов", onClick: () => { table.style.tableLayout = "fixed"; bump(c); } }, { label: "Выровнять ширину столбцов", onClick: () => { const n = table.rows[0]?.cells.length || 1; table.style.tableLayout = "fixed"; Array.from(table.rows[0]?.cells ?? []).forEach((x) => (x.style.width = 100 / n + "%")); bump(c); } }, { label: "Выровнять высоту строк", onClick: () => { const h = Math.max(...Array.from(table.rows).map((r) => r.offsetHeight)); Array.from(table.rows).forEach((r) => Array.from(r.cells).forEach((x) => (x.style.height = h + "px"))); bump(c); } }] },
    { label: "Направление текста", sub: [dir("Горизонтально", "horizontal-tb"), dir("Повернуть на 90°", "vertical-rl"), dir("Повернуть на 270°", "sideways-lr")] },
    { label: "Границы и заливка…", icon: "borders", onClick: () => bordersDialog(c, table, cell) },
    { label: "Свойства таблицы…", icon: "tableStyle", onClick: () => tablePropsDialog(c, table) },
    { label: "Табличные стили", sub: [{ label: "Сетка", onClick: op("grid") }, { label: "Без границ", onClick: op("none") }, { label: "Полосы", onClick: op("banded") }, { label: "Современная", onClick: op("modern") }] },
    ...(cell?.closest("li") ? [] : []),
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
    { label: "Сгруппировать", disabled: true, hint: "не реализовано" }, { label: "Разгруппировать", disabled: true, hint: "не реализовано" },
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
  const fills = [sw(COLORS, (col) => sa.patchNodes({ fill: col })), { label: "Нет заливки", onClick: () => sa.patchNodes({ fill: null }) }];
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
    { label: "Добавить фигуру", icon: "addShape", sub: [{ label: "Добавить фигуру после", onClick: () => sa.addShape("after") }, { label: "Добавить фигуру перед", onClick: () => sa.addShape("before") }, { label: "Добавить фигуру выше", disabled: !n, onClick: () => sa.addShape("above") }, { label: "Добавить фигуру ниже", disabled: !n, onClick: () => sa.addShape("below") }] },
    { label: "Добавить маркер", icon: "bullets", onClick: () => sa.addBullet() },
    { label: "Повысить уровень", icon: "outdent", disabled: !n, onClick: () => sa.promote() }, { label: "Понизить уровень", icon: "indent", disabled: !n, onClick: () => sa.demote() },
    { label: "Переместить вверх", icon: "moveUp", disabled: !n, onClick: () => sa.move(-1) }, { label: "Переместить вниз", icon: "moveDown", disabled: !n, onClick: () => sa.move(1) },
    { label: "Вставить рисунок в фигуру…", icon: "picture", disabled: !n, onClick: () => nid && pickImage(sa, nid) },
    { label: "Удалить фигуру", icon: "trash", disabled: !n || (!!L && m.nodes.length <= L.min && m.nodes.some((x) => x.id === nid)), onClick: () => sa.remove() },
    sep,
    { label: "Изменить фигуру", icon: "shapes", disabled: !n, sub: SHAPE_KINDS.map(([k, l]) => ({ label: l, checked: n?.shape === k, onClick: () => sa.patchNodes({ shape: k }) })) },
    { label: "Сбросить фигуру", icon: "history", onClick: () => sa.resetShape() },
    { label: "Заливка фигуры", icon: "fill", sub: fills },
    { label: "Контур фигуры", icon: "pencil", sub: [sw(COLORS, (col) => sa.patchNodes({ line: col })), { label: "Нет контура", onClick: () => sa.patchNodes({ line: null }) }, { label: "Толщина 3 пт", onClick: () => sa.patchNodes({ lineW: 4 }) }] },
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
  if (hf) return [...clip(c), sep, { label: "Редактировать колонтитул", icon: "pencil", onClick: () => (hf.closest(".hf-edit") as HTMLElement | null)?.focus() }, { label: "Вставить номер страницы", icon: "pageNum", onClick: () => c.ed.insertHTML('<span data-field="page">1</span>') }, { label: "Удалить верхний колонтитул", icon: "trash", onClick: () => c.setHF({ header: "" }) }, { label: "Удалить нижний колонтитул", icon: "trash", onClick: () => c.setHF({ footer: "" }) }];
  if (!root.contains(t)) return null;
  const sa = t.closest<HTMLElement>(".smartart");
  if (sa) return smartartMenu(c, sa, (t.closest("[data-nid]") as HTMLElement | null)?.getAttribute("data-nid") ?? null);
  if (t.tagName === "IMG") return pictureMenu(c, t as HTMLImageElement);
  const tb = t.closest<HTMLElement>(".textbox");
  if (tb && t === tb) return shapeMenu(c, tb);
  const pgf = t.closest<HTMLElement>("[data-field='page']");
  if (pgf) return [...clip(c), sep, { label: "Обновить поле", onClick: () => c.ed.bump() }, { label: "Удалить номер страницы", icon: "trash", onClick: () => { pgf.remove(); bump(c); } }];
  const fn = t.closest<HTMLElement>("sup.fnref,sup.enref");
  if (fn) return [...clip(c), sep, { label: "Перейти к сноске", onClick: () => root.querySelector(`.${fn.classList.contains("fnref") ? "fn" : "en"}-area .note-item:nth-of-type(${fn.dataset.n})`)?.scrollIntoView({ block: "center" }) }, { label: "Удалить сноску", icon: "trash", onClick: () => { const n = fn.dataset.n; root.querySelectorAll(`.${fn.classList.contains("fnref") ? "fn" : "en"}-area .note-item`)[+(n ?? 1) - 1]?.remove(); fn.remove(); bump(c); } }];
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
