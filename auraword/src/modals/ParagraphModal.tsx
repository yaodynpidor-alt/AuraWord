import { useEffect, useMemo, useState } from "react";
import type { AppCtx } from "../types";
import { Icon } from "../icons";

const PX_CM = 37.7953;
const MIX = "__mixed";
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export interface TabStop {
  pos: number; // cm
  align: "left" | "center" | "right" | "decimal" | "bar";
  leader: "none" | "dots" | "dash" | "line";
}

export function parseTabsAttr(raw: string | null): TabStop[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((t) => typeof t.pos === "number") : [];
  } catch { return []; }
}

interface ParaState {
  align: string;
  dir: string;
  outline: string;
  left: string;
  right: string;
  special: string;
  by: string;
  before: string;
  after: string;
  lmode: string;
  lval: string;
  ctxSpace: boolean;
  widow: boolean;
  kn: boolean;
  kl: boolean;
  pb: boolean;
  supLn: boolean;
  noHyph: boolean;
}

function readPara(el: HTMLElement): ParaState {
  const cs = getComputedStyle(el);
  const st = el.style;
  const ta = st.textAlign || cs.textAlign;
  const ti = parseFloat(cs.textIndent) / PX_CM || 0;
  const lhInline = st.lineHeight;
  const rule = el.getAttribute("data-lh-rule");
  let lmode = "single";
  let lval = "1";
  if (lhInline && /^[\d.]+$/.test(lhInline)) {
    lval = lhInline;
    lmode = lhInline === "1" ? "single" : lhInline === "1.5" ? "1.5" : lhInline === "2" ? "double" : "multiple";
  } else if (lhInline && /(pt|px)$/.test(lhInline)) {
    lmode = rule === "atLeast" ? "atLeast" : "exact";
    lval = String(round(lhInline.endsWith("px") ? parseFloat(lhInline) * 0.75 : parseFloat(lhInline), 1));
  } else {
    const ratio = round(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), 2);
    if (ratio && Number.isFinite(ratio)) {
      lval = String(ratio);
      lmode = ratio === 1 ? "single" : ratio === 1.5 ? "1.5" : ratio === 2 ? "double" : "multiple";
    }
  }
  const tagOutline = /^H([1-6])$/.exec(el.tagName)?.[1] || "0";
  return {
    align: ta === "center" ? "center" : ta === "right" || ta === "end" ? "right" : ta === "justify" ? "justify" : "left",
    dir: cs.direction === "rtl" ? "rtl" : "ltr",
    outline: el.getAttribute("data-outline") ?? tagOutline,
    left: String(round(parseFloat(cs.marginLeft) / PX_CM || 0)),
    right: String(round(parseFloat(cs.marginRight) / PX_CM || 0)),
    special: ti > 0.005 ? "first" : ti < -0.005 ? "hanging" : "none",
    by: String(round(Math.abs(ti)) || 1.25),
    before: String(round(parseFloat(cs.marginTop) * 0.75 || 0, 1)),
    after: String(round(parseFloat(cs.marginBottom) * 0.75 || 0, 1)),
    lmode,
    lval,
    ctxSpace: el.getAttribute("data-ctx-space") === "1",
    widow: el.getAttribute("data-widow") !== "0",
    kn: st.breakAfter === "avoid" || st.pageBreakAfter === "avoid",
    kl: st.breakInside === "avoid" || st.pageBreakInside === "avoid",
    pb: st.breakBefore === "page" || st.pageBreakBefore === "always",
    supLn: el.getAttribute("data-sup-ln") === "1",
    noHyph: el.getAttribute("data-no-hyph") === "1",
  };
}

export function ParagraphModal({ ctx, onClose, onOpenBorders }: { ctx: AppCtx; onClose: () => void; onOpenBorders?: () => void }) {
  const { ed } = ctx;
  const [tab, setTab] = useState<"indents" | "breaks" | "tabs">("indents");

  const captured = useMemo(() => {
    const blocks = ed.selectedBlocks();
    const firstTabs = blocks[0] ? parseTabsAttr(blocks[0].getAttribute("data-tabs")) : [];
    if (!blocks.length) {
      const def: ParaState = {
        align: "left", dir: "ltr", outline: "0", left: "0", right: "0", special: "none", by: "1.25",
        before: "0", after: "8", lmode: "multiple", lval: "1.08", ctxSpace: false,
        widow: true, kn: false, kl: false, pb: false, supLn: false, noHyph: false,
      };
      return { blocks, init: def, tabs: firstTabs, mixed: new Set<string>() };
    }
    const all = blocks.map(readPara);
    const mixed = new Set<string>();
    const init = { ...all[0] };
    (Object.keys(init) as (keyof ParaState)[]).forEach((k) => {
      if (!all.every((x) => x[k] === all[0][k])) {
        mixed.add(k);
        if (typeof init[k] === "string") (init as unknown as Record<string, string>)[k] = MIX;
      }
    });
    return { blocks, init, tabs: firstTabs, mixed };
  }, []);

  const [st, setSt] = useState<ParaState>(captured.init);
  const [tabs, setTabs] = useState<TabStop[]>(captured.tabs);
  const [tabsDirty, setTabsDirty] = useState(false);
  const [newPos, setNewPos] = useState("2");
  const [newAlign, setNewAlign] = useState<TabStop["align"]>("left");
  const [newLeader, setNewLeader] = useState<TabStop["leader"]>("none");
  const [selTabIdx, setSelTabIdx] = useState<number>(-1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const up = <K extends keyof ParaState>(k: K, v: ParaState[K]) => setSt((p) => ({ ...p, [k]: v }));

  const addTab = () => {
    const pos = round(parseFloat(newPos.replace(",", ".")), 2);
    if (!Number.isFinite(pos) || pos < 0 || pos > 30) return;
    const next = [...tabs.filter((t) => Math.abs(t.pos - pos) > 0.05), { pos, align: newAlign, leader: newLeader }]
      .sort((a, b) => a.pos - b.pos);
    setTabs(next);
    setTabsDirty(true);
    setSelTabIdx(next.findIndex((t) => t.pos === pos));
  };

  const removeTab = () => {
    if (selTabIdx < 0) return;
    setTabs((p) => p.filter((_, i) => i !== selTabIdx));
    setSelTabIdx(-1);
    setTabsDirty(true);
  };

  const clearTabs = () => {
    setTabs([]);
    setSelTabIdx(-1);
    setTabsDirty(true);
  };

  const apply = () => {
    if (!captured.blocks.length) {
      ctx.toast("Установите курсор в абзац");
      onClose();
      return;
    }
    const init = captured.init;
    const ch = <K extends keyof ParaState>(k: K) => st[k] !== init[k];

    ed.batch(() => ed.applyBlock((e) => {
      const set = (k: string, v: string) => ((e.style as unknown as Record<string, string>)[k] = v);
      if (ch("align") && st.align !== MIX) set("textAlign", st.align);
      if (ch("dir") && st.dir !== MIX) {
        set("direction", st.dir);
        e.setAttribute("dir", st.dir);
      }
      if (ch("outline") && st.outline !== MIX) {
        if (st.outline === "0") e.removeAttribute("data-outline");
        else e.setAttribute("data-outline", st.outline);
      }
      if (ch("left") && st.left !== MIX) set("marginLeft", (+st.left || 0) + "cm");
      if (ch("right") && st.right !== MIX) set("marginRight", (+st.right || 0) + "cm");
      if ((ch("special") || ch("by")) && st.special !== MIX) {
        const cur = readPara(e);
        const sp = st.special;
        const by = Math.abs(st.by === MIX ? +cur.by || 0 : +st.by || 0);
        set("textIndent", sp === "first" ? `${by}cm` : sp === "hanging" ? `${-by}cm` : "0cm");
      }
      if (ch("before") && st.before !== MIX) set("marginTop", (+st.before || 0) + "pt");
      if (ch("after") && st.after !== MIX) set("marginBottom", (+st.after || 0) + "pt");
      if (ch("lmode") || ch("lval")) {
        const cur = readPara(e);
        const mode = st.lmode === MIX ? cur.lmode : st.lmode;
        const v = st.lval === MIX ? +cur.lval || 1 : +st.lval || 1;
        e.removeAttribute("data-lh-rule");
        if (mode === "single") set("lineHeight", "1");
        else if (mode === "1.5") set("lineHeight", "1.5");
        else if (mode === "double") set("lineHeight", "2");
        else if (mode === "multiple") set("lineHeight", String(v));
        else {
          set("lineHeight", `${v}pt`);
          if (mode === "atLeast") e.setAttribute("data-lh-rule", "atLeast");
        }
      }
      if (ch("ctxSpace")) {
        if (st.ctxSpace) e.setAttribute("data-ctx-space", "1");
        else e.removeAttribute("data-ctx-space");
      }
      if (ch("widow")) {
        if (st.widow) e.removeAttribute("data-widow");
        else e.setAttribute("data-widow", "0");
      }
      if (ch("kn")) set("breakAfter", st.kn ? "avoid" : "");
      if (ch("kl")) set("breakInside", st.kl ? "avoid" : "");
      if (ch("pb")) set("breakBefore", st.pb ? "page" : "");
      if (ch("supLn")) {
        if (st.supLn) e.setAttribute("data-sup-ln", "1");
        else e.removeAttribute("data-sup-ln");
      }
      if (ch("noHyph")) {
        if (st.noHyph) e.setAttribute("data-no-hyph", "1");
        else e.removeAttribute("data-no-hyph");
      }
      if (tabsDirty) {
        if (tabs.length) {
          e.setAttribute("data-tabs", JSON.stringify(tabs));
          e.style.tabSize = `${Math.max(1, tabs[0].pos)}cm`;
        } else {
          e.removeAttribute("data-tabs");
          e.style.removeProperty("tab-size");
        }
      }
    }));
    onClose();
  };

  const numVal = (v: string) => (v === MIX ? "" : v);
  const alignLabels: Record<TabStop["align"], string> = { left: "По левому краю", center: "По центру", right: "По правому краю", decimal: "По разделителю", bar: "С чертой" };
  const leaderLabels: Record<TabStop["leader"], string> = { none: "(нет)", dots: "……", dash: "----", line: "____" };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 540 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Абзац</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="aw-mtabs">
          <button className={tab === "indents" ? "is-active" : ""} onClick={() => setTab("indents")}>Отступы и интервалы</button>
          <button className={tab === "breaks" ? "is-active" : ""} onClick={() => setTab("breaks")}>Положение на странице</button>
          <button className={tab === "tabs" ? "is-active" : ""} onClick={() => setTab("tabs")}>Табуляция</button>
        </div>

        <div className="modal-body" style={{ gap: 10, maxHeight: "66vh", overflow: "auto" }}>
          {captured.mixed.size > 0 && (
            <div className="aw-hint-banner">Выделено несколько абзацев с разными параметрами — пустые поля и «(разные)» останутся без изменений.</div>
          )}

          {tab === "indents" && (
            <>
              <div className="aw-fieldset grid grid-cols-12 gap-2.5 items-center text-[12px]">
                <div className="aw-fieldset-title">Общие</div>
                <label className="col-span-4 aw-lbl">Выравнивание:</label>
                <select className="col-span-8 aw-inp" value={st.align} onChange={(e) => up("align", e.target.value)}>
                  {st.align === MIX && <option value={MIX}>(разные)</option>}
                  <option value="left">По левому краю</option>
                  <option value="center">По центру</option>
                  <option value="right">По правому краю</option>
                  <option value="justify">По ширине</option>
                </select>
                <label className="col-span-4 aw-lbl">Уровень:</label>
                <select className="col-span-8 aw-inp" value={st.outline} onChange={(e) => up("outline", e.target.value)}>
                  {st.outline === MIX && <option value={MIX}>(разные)</option>}
                  <option value="0">Основной текст</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={String(n)}>Уровень {n}</option>)}
                </select>
                <label className="col-span-4 aw-lbl">Направление:</label>
                <select className="col-span-8 aw-inp" value={st.dir} onChange={(e) => up("dir", e.target.value)}>
                  {st.dir === MIX && <option value={MIX}>(разные)</option>}
                  <option value="ltr">Слева направо</option>
                  <option value="rtl">Справа налево</option>
                </select>
              </div>

              <div className="aw-fieldset grid grid-cols-12 gap-2.5 items-center text-[12px]">
                <div className="aw-fieldset-title">Отступы</div>
                <label className="col-span-3 aw-lbl">Слева (см):</label>
                <input type="number" step={0.25} className="col-span-3 aw-inp" value={numVal(st.left)} placeholder={st.left === MIX ? "разные" : ""} onChange={(e) => up("left", e.target.value)} />
                <label className="col-span-3 aw-lbl">Первая строка:</label>
                <select className="col-span-3 aw-inp" value={st.special} onChange={(e) => up("special", e.target.value)}>
                  {st.special === MIX && <option value={MIX}>(разные)</option>}
                  <option value="none">(нет)</option>
                  <option value="first">Отступ</option>
                  <option value="hanging">Выступ</option>
                </select>
                <label className="col-span-3 aw-lbl">Справа (см):</label>
                <input type="number" step={0.25} className="col-span-3 aw-inp" value={numVal(st.right)} placeholder={st.right === MIX ? "разные" : ""} onChange={(e) => up("right", e.target.value)} />
                <label className="col-span-3 aw-lbl">на (см):</label>
                <input type="number" step={0.25} className="col-span-3 aw-inp" disabled={st.special === "none"} value={numVal(st.by)} onChange={(e) => up("by", e.target.value)} />
              </div>

              <div className="aw-fieldset grid grid-cols-12 gap-2.5 items-center text-[12px]">
                <div className="aw-fieldset-title">Интервалы</div>
                <label className="col-span-3 aw-lbl">Перед (пт):</label>
                <input type="number" step={1} className="col-span-3 aw-inp" value={numVal(st.before)} placeholder={st.before === MIX ? "разные" : ""} onChange={(e) => up("before", e.target.value)} />
                <label className="col-span-3 aw-lbl">Междустрочный:</label>
                <select className="col-span-3 aw-inp" value={st.lmode} onChange={(e) => {
                  const m = e.target.value;
                  up("lmode", m);
                  if (m === "single") up("lval", "1");
                  else if (m === "1.5") up("lval", "1.5");
                  else if (m === "double") up("lval", "2");
                  else if (m === "atLeast" || m === "exact") up("lval", "14");
                  else if (m === "multiple") up("lval", "1.15");
                }}>
                  {st.lmode === MIX && <option value={MIX}>(разные)</option>}
                  <option value="single">Одинарный</option>
                  <option value="1.5">1,5 строки</option>
                  <option value="double">Двойной</option>
                  <option value="atLeast">Минимум</option>
                  <option value="exact">Точно</option>
                  <option value="multiple">Множитель</option>
                </select>
                <label className="col-span-3 aw-lbl">После (пт):</label>
                <input type="number" step={1} className="col-span-3 aw-inp" value={numVal(st.after)} placeholder={st.after === MIX ? "разные" : ""} onChange={(e) => up("after", e.target.value)} />
                <label className="col-span-3 aw-lbl">Значение {st.lmode === "atLeast" || st.lmode === "exact" ? "(пт)" : ""}:</label>
                <input type="number" step={0.05} className="col-span-3 aw-inp" disabled={["single", "1.5", "double"].includes(st.lmode)} value={numVal(st.lval)} onChange={(e) => up("lval", e.target.value)} />
                <label className="col-span-12 flex items-center gap-2 pt-1">
                  <input type="checkbox" checked={st.ctxSpace} onChange={(e) => up("ctxSpace", e.target.checked)} />
                  Не добавлять интервал между абзацами одного стиля
                </label>
              </div>
            </>
          )}

          {tab === "breaks" && (
            <div className="aw-fieldset flex flex-col gap-2.5 text-[12px]">
              <div className="aw-fieldset-title">Разбивка на страницы</div>
              <label className="flex items-center gap-2"><input type="checkbox" checked={st.widow} onChange={(e) => up("widow", e.target.checked)} />Запрет висячих строк (Widow/Orphan control)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={st.kn} onChange={(e) => up("kn", e.target.checked)} />Не отрывать от следующего (Keep with next)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={st.kl} onChange={(e) => up("kl", e.target.checked)} />Не разрывать абзац (Keep lines together)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={st.pb} onChange={(e) => up("pb", e.target.checked)} />С новой страницы (Page break before)</label>
              <div className="border-t border-[#e6e6e6] pt-2 mt-1 flex flex-col gap-2">
                <div className="aw-lbl font-semibold">Исключения форматирования</div>
                <label className="flex items-center gap-2"><input type="checkbox" checked={st.supLn} onChange={(e) => up("supLn", e.target.checked)} />Запретить нумерацию строк</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={st.noHyph} onChange={(e) => up("noHyph", e.target.checked)} />Запретить автоматический перенос слов</label>
              </div>
            </div>
          )}

          {tab === "tabs" && (
            <div className="grid grid-cols-12 gap-3 text-[12px]">
              <div className="col-span-5 flex flex-col gap-1.5">
                <label className="aw-lbl">Позиция (см):</label>
                <input className="aw-inp" value={newPos} onChange={(e) => setNewPos(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addTab(); }} />
                <select className="aw-inp" size={7} style={{ height: 155 }} value={selTabIdx} onChange={(e) => setSelTabIdx(Number(e.target.value))}>
                  {tabs.map((t, i) => (
                    <option key={`${t.pos}-${i}`} value={i}>{String(t.pos).replace(".", ",")} см ({alignLabels[t.align]})</option>
                  ))}
                </select>
              </div>
              <div className="col-span-7 flex flex-col gap-2.5">
                <div className="aw-fieldset flex flex-col gap-1">
                  <div className="aw-fieldset-title">Выравнивание</div>
                  {(Object.keys(alignLabels) as TabStop["align"][]).map((a) => (
                    <label key={a} className="flex items-center gap-2">
                      <input type="radio" name="tabAlign" checked={newAlign === a} onChange={() => setNewAlign(a)} />
                      {alignLabels[a]}
                    </label>
                  ))}
                </div>
                <div className="aw-fieldset flex flex-col gap-1">
                  <div className="aw-fieldset-title">Заполнитель</div>
                  {(Object.keys(leaderLabels) as TabStop["leader"][]).map((l) => (
                    <label key={l} className="flex items-center gap-2">
                      <input type="radio" name="tabLeader" checked={newLeader === l} onChange={() => setNewLeader(l)} />
                      {leaderLabels[l]}
                    </label>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <button className="btn" onClick={addTab}>Установить</button>
                  <button className="btn" disabled={selTabIdx < 0} onClick={removeTab}>Удалить</button>
                  <button className="btn" disabled={!tabs.length} onClick={clearTabs}>Удалить все</button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          {onOpenBorders && (
            <button className="btn mr-auto" onClick={() => { onClose(); onOpenBorders(); }}>Границы и заливка...</button>
          )}
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={apply}>ОК</button>
        </div>
      </div>
    </div>
  );
}
