import { useEffect, useState } from "react";
import type { AppCtx } from "../types";
import { CURATED_FONTS, resolveFontStack } from "../fonts";
import { Icon } from "../icons";

type DropMode = "none" | "dropped" | "margin";

export function DropCapModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const { ed } = ctx;
  const [mode, setMode] = useState<DropMode>("dropped");
  const [font, setFont] = useState("Georgia");
  const [lines, setLines] = useState("3");
  const [distCm, setDistCm] = useState("0.2");

  useEffect(() => {
    const bl = ed.selectedBlocks()[0];
    if (bl) {
      const cur = bl.getAttribute("data-dropcap");
      if (cur === "margin" || cur === "dropped") setMode(cur);
      else if (bl.classList.contains("aw-dropcap")) setMode("dropped");
      const curLines = bl.getAttribute("data-dropcap-lines");
      if (curLines && Number.isFinite(+curLines)) setLines(curLines);
      const curFont = bl.getAttribute("data-dropcap-font");
      if (curFont) setFont(curFont);
      const curDist = bl.getAttribute("data-dropcap-dist");
      if (curDist !== null && curDist !== "" && Number.isFinite(+curDist)) setDistCm(curDist);
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const apply = () => {
    const nLines = Math.max(1, Math.min(10, Math.round(+lines || 3)));
    const dist = Math.max(0, Math.min(5, +distCm || 0));
    ed.batch(() => ed.applyBlock((el) => {
      if (mode === "none") {
        el.classList.remove("aw-dropcap", "aw-dropcap-margin");
        el.removeAttribute("data-dropcap");
        el.removeAttribute("data-dropcap-lines");
        el.removeAttribute("data-dropcap-font");
        el.removeAttribute("data-dropcap-dist");
        el.style.removeProperty("--aw-dc-lines");
        el.style.removeProperty("--aw-dc-font");
        el.style.removeProperty("--aw-dc-dist");
      } else {
        el.classList.add("aw-dropcap");
        el.classList.toggle("aw-dropcap-margin", mode === "margin");
        el.setAttribute("data-dropcap", mode);
        el.setAttribute("data-dropcap-lines", String(nLines));
        el.setAttribute("data-dropcap-font", font);
        el.setAttribute("data-dropcap-dist", String(dist));
        el.style.setProperty("--aw-dc-lines", String(nLines));
        el.style.setProperty("--aw-dc-font", resolveFontStack(font));
        el.style.setProperty("--aw-dc-dist", `${dist}cm`);
      }
    }));
    onClose();
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 440 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Буквица</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          <div className="aw-fieldset">
            <div className="aw-fieldset-title">Положение</div>
            <div className="grid grid-cols-3 gap-2">
              {([["none", "Нет"], ["dropped", "В тексте"], ["margin", "На поле"]] as [DropMode, string][]).map(([m, lbl]) => (
                <button key={m} type="button" className={"aw-preset-btn py-3 text-center" + (mode === m ? " is-active" : "")} onClick={() => setMode(m)}>
                  <div className="text-[12px] font-medium">{lbl}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="aw-fieldset flex flex-col gap-2.5 text-[12px]">
            <div className="aw-fieldset-title">Параметры</div>
            <label className="flex items-center justify-between gap-2">
              <span className="aw-lbl">Шрифт:</span>
              <select className="aw-inp w-56" disabled={mode === "none"} value={font} onChange={(e) => setFont(e.target.value)}>
                {CURATED_FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="aw-lbl">Высота в строках:</span>
              <input type="number" className="aw-inp w-24" min={1} max={10} disabled={mode === "none"} value={lines} onChange={(e) => setLines(e.target.value)} />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="aw-lbl">Расстояние до текста (см):</span>
              <input type="number" className="aw-inp w-24" min={0} max={5} step={0.1} disabled={mode === "none"} value={distCm} onChange={(e) => setDistCm(e.target.value)} />
            </label>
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
