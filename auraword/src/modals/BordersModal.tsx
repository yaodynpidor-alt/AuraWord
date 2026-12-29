import { useEffect, useState } from "react";
import type { AppCtx } from "../types";
import { Icon } from "../icons";

type ApplyTo = "paragraph" | "text" | "cell" | "table";
type Preset = "none" | "box" | "shadow" | "3d" | "custom";

const LINE_STYLES = [
  { v: "solid", l: "Сплошная" },
  { v: "dashed", l: "Штриховая" },
  { v: "dotted", l: "Пунктирная" },
  { v: "double", l: "Двойная" },
  { v: "groove", l: "Вдавленная (groove)" },
  { v: "ridge", l: "Выпуклая (ridge)" },
  { v: "inset", l: "Рамка внутрь (inset)" },
  { v: "outset", l: "Рамка наружу (outset)" },
];

const WIDTHS = ["0.25", "0.5", "0.75", "1", "1.5", "2.25", "3", "4.5", "6"];

const PATTERNS = [
  { v: "", l: "Нет узора" },
  { v: "pct10", l: "10% (точки)", css: "radial-gradient(#888 0.6px, transparent 0.6px) 0 0/5px 5px" },
  { v: "pct25", l: "25% (точки)", css: "radial-gradient(#666 0.9px, transparent 0.9px) 0 0/4px 4px" },
  { v: "stripeDiag", l: "Диагональные полосы", css: "repeating-linear-gradient(45deg, rgba(0,0,0,.08) 0 2px, transparent 2px 6px)" },
  { v: "stripeHorz", l: "Горизонтальные полосы", css: "repeating-linear-gradient(0deg, rgba(0,0,0,.08) 0 1px, transparent 1px 5px)" },
  { v: "grid", l: "Сетка", css: "linear-gradient(rgba(0,0,0,.08) 1px, transparent 1px) 0 0/6px 6px, linear-gradient(90deg, rgba(0,0,0,.08) 1px, transparent 1px) 0 0/6px 6px" },
];

export function BordersModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { ed } = ctx;
  const [tab, setTab] = useState<"border" | "shading">("border");
  const [applyTo, setApplyTo] = useState<ApplyTo>("paragraph");
  const [preset, setPreset] = useState<Preset>("box");
  const [style, setStyle] = useState("solid");
  const [color, setColor] = useState("#000000");
  const [width, setWidth] = useState("0.75");
  const [sides, setSides] = useState({ t: true, b: true, l: true, r: true });
  const [pad, setPad] = useState({ t: "2", b: "2", l: "4", r: "4" });
  const [shadow, setShadow] = useState(false);

  const [fill, setFill] = useState("");
  const [pattern, setPattern] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const choosePreset = (p: Preset) => {
    setPreset(p);
    if (p === "none") { setSides({ t: false, b: false, l: false, r: false }); setShadow(false); }
    else if (p === "box") { setSides({ t: true, b: true, l: true, r: true }); setShadow(false); }
    else if (p === "shadow") { setSides({ t: true, b: true, l: true, r: true }); setShadow(true); }
    else if (p === "3d") { setSides({ t: true, b: true, l: true, r: true }); setStyle("ridge"); setShadow(false); }
  };

  const toggleSide = (k: "t" | "b" | "l" | "r") => {
    setPreset("custom");
    setSides((p) => ({ ...p, [k]: !p[k] }));
  };

  const borderDecl = `${width}pt ${style} ${color}`;
  const patObj = PATTERNS.find((p) => p.v === pattern);

  const applyToEl = (el: HTMLElement) => {
    if (tab === "border" || preset !== "none" || sides.t || sides.b || sides.l || sides.r) {
      el.style.borderTop = sides.t ? borderDecl : "none";
      el.style.borderBottom = sides.b ? borderDecl : "none";
      el.style.borderLeft = sides.l ? borderDecl : "none";
      el.style.borderRight = sides.r ? borderDecl : "none";
      el.style.boxShadow = shadow ? "3px 3px 0 rgba(0,0,0,0.35)" : "";
      if (sides.t || sides.b || sides.l || sides.r) {
        el.style.paddingTop = `${+pad.t || 0}pt`;
        el.style.paddingBottom = `${+pad.b || 0}pt`;
        el.style.paddingLeft = `${+pad.l || 0}pt`;
        el.style.paddingRight = `${+pad.r || 0}pt`;
      }
    }
    if (fill) el.style.backgroundColor = fill;
    else if (tab === "shading") el.style.removeProperty("background-color");
    if (patObj?.css) {
      el.style.backgroundImage = patObj.css;
      el.setAttribute("data-shd-pat", patObj.v);
    } else if (tab === "shading") {
      el.style.removeProperty("background-image");
      el.removeAttribute("data-shd-pat");
    }
  };

  const apply = () => {
    ed.batch(() => {
      if (applyTo === "text") {
        ed.applyInline(applyToEl);
      } else if (applyTo === "cell" || applyTo === "table") {
        const sel = window.getSelection();
        const a = sel?.anchorNode;
        const el = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))) || null;
        if (applyTo === "cell") {
          const td = el?.closest("td,th") as HTMLElement | null;
          if (!td) return ctx.toast("Установите курсор в ячейку таблицы");
          applyToEl(td);
        } else {
          const tbl = el?.closest("table") as HTMLElement | null;
          if (!tbl) return ctx.toast("Установите курсор в таблицу");
          applyToEl(tbl);
        }
        ed.refresh();
        ed.bump();
      } else {
        ed.applyBlock(applyToEl);
      }
    });
    onClose();
  };

  const previewStyle: React.CSSProperties = {
    borderTop: sides.t ? borderDecl : "1px dashed #d4d4d4",
    borderBottom: sides.b ? borderDecl : "1px dashed #d4d4d4",
    borderLeft: sides.l ? borderDecl : "1px dashed #d4d4d4",
    borderRight: sides.r ? borderDecl : "1px dashed #d4d4d4",
    boxShadow: shadow ? "3px 3px 0 rgba(0,0,0,0.35)" : undefined,
    backgroundColor: fill || "#ffffff",
    backgroundImage: patObj?.css || undefined,
    padding: `${Math.min(18, +pad.t || 0)}pt ${Math.min(18, +pad.r || 0)}pt ${Math.min(18, +pad.b || 0)}pt ${Math.min(18, +pad.l || 0)}pt`,
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 600 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Границы и заливка</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="aw-mtabs">
          <button className={tab === "border" ? "is-active" : ""} onClick={() => setTab("border")}>Граница</button>
          <button className={tab === "shading" ? "is-active" : ""} onClick={() => setTab("shading")}>Заливка</button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          {tab === "border" && (
            <div className="grid grid-cols-12 gap-3 text-[12px]">
              <div className="col-span-3 flex flex-col gap-1.5">
                <div className="aw-lbl font-semibold">Тип:</div>
                {([["none", "Нет"], ["box", "Рамка"], ["shadow", "Тень"], ["3d", "Объёмная"], ["custom", "Другая"]] as [Preset, string][]).map(([p, lbl]) => (
                  <button key={p} type="button" className={"aw-preset-btn" + (preset === p ? " is-active" : "")} onClick={() => choosePreset(p)}>
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="col-span-5 flex flex-col gap-2">
                <label className="flex flex-col gap-1">
                  <span className="aw-lbl">Тип линии:</span>
                  <select className="aw-inp" size={5} style={{ height: 112 }} value={style} onChange={(e) => setStyle(e.target.value)}>
                    {LINE_STYLES.map((ls) => <option key={ls.v} value={ls.v}>{ls.l}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Цвет:</span>
                    <input type="color" className="w-full h-7 border border-[#c7c7c7] rounded" value={color} onChange={(e) => setColor(e.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="aw-lbl">Ширина (пт):</span>
                    <select className="aw-inp" value={width} onChange={(e) => setWidth(e.target.value)}>
                      {WIDTHS.map((w) => <option key={w} value={w}>{w.replace(".", ",")} пт</option>)}
                    </select>
                  </label>
                </div>
              </div>

              <div className="col-span-4 flex flex-col gap-2">
                <div className="aw-lbl font-semibold">Образец и стороны:</div>
                <div className="p-3 rounded bg-[#fafafa] border border-[#e0e0e0] flex flex-col items-center gap-2">
                  <div style={previewStyle} className="w-full h-20 flex items-center justify-center text-[11px] text-[#555]">
                    Образец текста
                  </div>
                  <div className="flex gap-1">
                    <button type="button" className={"aw-chip" + (sides.t ? " is-active" : "")} onClick={() => toggleSide("t")}>Верх</button>
                    <button type="button" className={"aw-chip" + (sides.b ? " is-active" : "")} onClick={() => toggleSide("b")}>Низ</button>
                    <button type="button" className={"aw-chip" + (sides.l ? " is-active" : "")} onClick={() => toggleSide("l")}>Лев.</button>
                    <button type="button" className={"aw-chip" + (sides.r ? " is-active" : "")} onClick={() => toggleSide("r")}>Прав.</button>
                  </div>
                </div>
                <div className="aw-lbl">Отступ от текста (пт):</div>
                <div className="grid grid-cols-4 gap-1">
                  <input className="aw-inp text-center" title="Сверху" value={pad.t} onChange={(e) => setPad((p) => ({ ...p, t: e.target.value }))} />
                  <input className="aw-inp text-center" title="Снизу" value={pad.b} onChange={(e) => setPad((p) => ({ ...p, b: e.target.value }))} />
                  <input className="aw-inp text-center" title="Слева" value={pad.l} onChange={(e) => setPad((p) => ({ ...p, l: e.target.value }))} />
                  <input className="aw-inp text-center" title="Справа" value={pad.r} onChange={(e) => setPad((p) => ({ ...p, r: e.target.value }))} />
                </div>
              </div>
            </div>
          )}

          {tab === "shading" && (
            <div className="grid grid-cols-12 gap-3 text-[12px]">
              <div className="col-span-7 flex flex-col gap-2.5">
                <label className="flex items-center gap-2">
                  <span className="aw-lbl w-24">Цвет заливки:</span>
                  <input type="color" className="w-12 h-7 border border-[#c7c7c7] rounded" value={fill || "#ffffff"} onChange={(e) => setFill(e.target.value)} />
                  <button className="aw-link-btn" onClick={() => setFill("")}>Без цвета</button>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="aw-lbl">Узор:</span>
                  <select className="aw-inp" value={pattern} onChange={(e) => setPattern(e.target.value)}>
                    {PATTERNS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
                  </select>
                </label>
              </div>
              <div className="col-span-5">
                <div className="aw-lbl mb-1">Образец:</div>
                <div style={previewStyle} className="w-full h-24 flex items-center justify-center text-[11px] text-[#555]">
                  Текст с заливкой
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-[#e6e6e6] text-[12px]">
            <span className="aw-lbl">Применить к:</span>
            <select className="aw-inp w-44" value={applyTo} onChange={(e) => setApplyTo(e.target.value as ApplyTo)}>
              <option value="paragraph">Абзацу</option>
              <option value="text">Выделенному тексту</option>
              <option value="cell">Ячейке таблицы</option>
              <option value="table">Всей таблице</option>
            </select>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={apply}>ОК</button>
        </div>
      </div>
    </div>
  );
}
