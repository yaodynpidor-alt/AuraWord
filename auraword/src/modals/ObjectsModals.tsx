/* Section 6 Modals & Panes:
 * - ImageFormatModal (Crop, Corrections/Color/Effects, Wrap, Compress, Replace, Reset)
 * - SelectionPane (list/rename/show-hide/reorder/select/delete all document objects)
 * - ChartModal + renderChartSvg (Column, Bar, Line, Area, Pie, Doughnut, Scatter)
 * - InkCanvasModal (Pen, Pencil, Highlighter, Eraser, Ruler, Ink Replay, Ink to Shape)
 * - IconsGalleryModal (48+ crisp SVG Office-style icons)
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppCtx } from "../types";
import { Icon } from "../icons";

function ModalFrame({ title, onClose, width = 560, footer, children }: { title: string; onClose: () => void; width?: number; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" style={{ width, maxWidth: "95vw" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-h"><span>{title}</span><button className="ib" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button></div>
        <div className="modal-b" style={{ maxHeight: "74vh", overflowY: "auto" }}>{children}</div>
        <div className="modal-f">{footer}</div>
      </div>
    </div>
  );
}

/* ==================== 1. ImageFormatModal ==================== */
export function ImageFormatModal({ c, img, onClose }: { c: AppCtx; img: HTMLImageElement | null; onClose: () => void }) {
  const [tab, setTab] = useState<"corr" | "crop" | "wrap" | "compress">("corr");
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [blur, setBlur] = useState(0);
  const [hue, setHue] = useState(0);
  const [gray, setGray] = useState(0);
  const [sepia, setSepia] = useState(0);
  const [opacity, setOpacity] = useState(100);
  const [glow, setGlow] = useState(false);
  const [shadow, setShadow] = useState(false);
  const [cropT, setCropT] = useState(0);
  const [cropR, setCropR] = useState(0);
  const [cropB, setCropB] = useState(0);
  const [cropL, setCropL] = useState(0);
  const [radius, setRadius] = useState(0);
  const [wrap, setWrap] = useState<"inline" | "left" | "right" | "topBottom" | "tight" | "through" | "behind" | "front">("inline");
  const [dist, setDist] = useState(10);
  const [quality, setQuality] = useState(75);
  const [maxWidth, setMaxWidth] = useState(1200);
  const [sizeInfo, setSizeInfo] = useState<string>("");

  useEffect(() => {
    if (!img) return;
    const f = img.style.filter || "";
    const pick = (re: RegExp, d: number) => { const m = re.exec(f); return m ? +m[1] : d; };
    setBrightness(pick(/brightness\((\d+)%\)/, 100));
    setContrast(pick(/contrast\((\d+)%\)/, 100));
    setSaturate(pick(/saturate\((\d+)%\)/, 100));
    setBlur(pick(/blur\(([\d.]+)px\)/, 0));
    setHue(pick(/hue-rotate\((-?\d+)deg\)/, 0));
    setGray(pick(/grayscale\((\d+)%\)/, 0));
    setSepia(pick(/sepia\((\d+)%\)/, 0));
    setShadow(/drop-shadow\(\s*3px\s+4px/i.test(f));
    setGlow(/drop-shadow\(\s*0\s+0\s+10px/i.test(f));
    setOpacity(Math.round((parseFloat(img.style.opacity || "1") || 1) * 100));
    const cp = /inset\(([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\)/.exec(img.style.clipPath || "");
    if (cp) { setCropT(+cp[1]); setCropR(+cp[2]); setCropB(+cp[3]); setCropL(+cp[4]); }
    const br = /^([\d.]+)%/.exec(img.style.borderRadius || "");
    if (br) setRadius(+br[1]);
    const rawWrap = (img.getAttribute("data-wrap") || "").toLowerCase();
    const mappedWrap: typeof wrap = rawWrap === "infront" || rawWrap === "front" ? "front"
      : rawWrap === "behind" ? "behind"
      : rawWrap === "topbottom" ? "topBottom"
      : rawWrap === "tight" ? "tight"
      : rawWrap === "through" ? "through"
      : rawWrap === "left" || rawWrap === "square" ? (img.style.float === "right" ? "right" : "left")
      : rawWrap === "right" ? "right"
      : img.style.float === "left" ? "left" : img.style.float === "right" ? "right" : "inline";
    setWrap(mappedWrap);
    setSizeInfo(img.src.startsWith("data:") ? `Текущий размер: ~${Math.round((img.src.length * 0.75) / 1024)} КБ` : "Внешнее изображение");
  }, [img]);

  if (!img) return <ModalFrame title="Формат рисунка" onClose={onClose} footer={<button className="btn" onClick={onClose}>Закрыть</button>}><p>Сначала выберите рисунок в документе.</p></ModalFrame>;

  const apply = () => {
    const parts: string[] = [];
    if (brightness !== 100) parts.push(`brightness(${brightness}%)`);
    if (contrast !== 100) parts.push(`contrast(${contrast}%)`);
    if (saturate !== 100) parts.push(`saturate(${saturate}%)`);
    if (blur > 0) parts.push(`blur(${blur}px)`);
    if (hue !== 0) parts.push(`hue-rotate(${hue}deg)`);
    if (gray > 0) parts.push(`grayscale(${gray}%)`);
    if (sepia > 0) parts.push(`sepia(${sepia}%)`);
    if (shadow) parts.push("drop-shadow(3px 4px 6px rgba(0,0,0,0.4))");
    if (glow) parts.push("drop-shadow(0 0 10px rgba(24,90,189,0.7))");
    img.style.filter = parts.join(" ");
    img.style.opacity = opacity < 100 ? String(opacity / 100) : "";
    img.style.clipPath = cropT || cropR || cropB || cropL ? `inset(${cropT}% ${cropR}% ${cropB}% ${cropL}%)` : "";
    img.style.borderRadius = radius ? `${radius}%` : "";
    img.setAttribute("data-wrap", wrap);
    if (wrap === "left" || wrap === "tight" || wrap === "through") {
      img.style.float = "left"; img.style.display = ""; img.style.margin = `4px ${dist}px 4px 0`; img.style.position = ""; img.style.zIndex = "";
    } else if (wrap === "right") {
      img.style.float = "right"; img.style.display = ""; img.style.margin = `4px 0 4px ${dist}px`; img.style.position = ""; img.style.zIndex = "";
    } else if (wrap === "topBottom") {
      img.style.float = "none"; img.style.display = "block"; img.style.margin = `${dist}px auto`; img.style.position = ""; img.style.zIndex = "";
    } else if (wrap === "behind") {
      img.style.position = "relative"; img.style.zIndex = "-1";
      img.style.opacity = opacity < 100 ? String(opacity / 100) : "0.55";
    } else if (wrap === "front") {
      img.style.position = "relative"; img.style.zIndex = "10";
    } else {
      img.style.float = "none"; img.style.display = "inline"; img.style.margin = ""; img.style.position = ""; img.style.zIndex = "";
    }
    c.ed.bump();
    onClose();
  };

  const resetAll = () => {
    setBrightness(100); setContrast(100); setSaturate(100); setBlur(0); setHue(0); setGray(0); setSepia(0); setOpacity(100); setGlow(false); setShadow(false);
    setCropT(0); setCropR(0); setCropB(0); setCropL(0); setRadius(0);
    img.style.filter = ""; img.style.opacity = ""; img.style.clipPath = ""; img.style.borderRadius = ""; img.style.border = ""; img.style.transform = "";
    c.ed.bump();
    c.toast("Оформление рисунка сброшено");
  };

  const compressNow = () => {
    const canvas = document.createElement("canvas");
    const natW = img.naturalWidth || img.width || 400;
    const natH = img.naturalHeight || img.height || 300;
    const scale = natW > maxWidth ? maxWidth / natW : 1;
    canvas.width = Math.max(1, Math.round(natW * scale));
    canvas.height = Math.max(1, Math.round(natH * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    try {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const oldKb = img.src.startsWith("data:") ? Math.round((img.src.length * 0.75) / 1024) : 0;
      const next = canvas.toDataURL("image/jpeg", quality / 100);
      const newKb = Math.round((next.length * 0.75) / 1024);
      img.src = next;
      setSizeInfo(`Сжато: ${oldKb ? `${oldKb} КБ → ` : ""}${newKb} КБ (${canvas.width}×${canvas.height})`);
      c.ed.bump();
      c.toast(`Рисунок сжат до ${newKb} КБ`);
    } catch {
      c.toast("Не удалось сжать внешнее изображение (ограничение CORS)");
    }
  };

  const replacePic = () => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "image/*";
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { img.src = String(r.result); img.alt = f.name; c.ed.bump(); setSizeInfo(`Заменено: ${Math.round(f.size / 1024)} КБ`); };
      r.readAsDataURL(f);
    };
    inp.click();
  };

  return (
    <ModalFrame title="Формат рисунка" onClose={onClose} width={580} footer={<><button className="btn" onClick={resetAll}>Сбросить</button><button className="btn" onClick={replacePic}>Заменить…</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={apply}>Применить</button></>}>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {([["corr", "Коррекция и цвет"], ["crop", "Обрезка и маска"], ["wrap", "Обтекание"], ["compress", "Сжатие"]] as const).map(([id, lbl]) => (
          <button key={id} className={"btn" + (tab === id ? " primary" : "")} style={{ fontSize: 12 }} onClick={() => setTab(id)}>{lbl}</button>
        ))}
      </div>

      {tab === "corr" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}>
          <label>Яркость: {brightness}% <input type="range" min={30} max={200} value={brightness} onChange={(e) => setBrightness(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Контраст: {contrast}% <input type="range" min={30} max={200} value={contrast} onChange={(e) => setContrast(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Насыщенность: {saturate}% <input type="range" min={0} max={250} value={saturate} onChange={(e) => setSaturate(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Оттенок: {hue}° <input type="range" min={-180} max={180} value={hue} onChange={(e) => setHue(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Ч/б (Grayscale): {gray}% <input type="range" min={0} max={100} value={gray} onChange={(e) => setGray(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Сепия: {sepia}% <input type="range" min={0} max={100} value={sepia} onChange={(e) => setSepia(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Сглаживание краёв / Размытие: {blur}px <input type="range" min={0} max={10} step={0.5} value={blur} onChange={(e) => setBlur(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Прозрачность: {opacity}% <input type="range" min={10} max={100} value={opacity} onChange={(e) => setOpacity(+e.target.value)} style={{ width: "100%" }} /></label>
          <label><input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} /> Тень</label>
          <label><input type="checkbox" checked={glow} onChange={(e) => setGlow(e.target.checked)} /> Свечение</label>
        </div>
      )}
      {tab === "crop" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}>
          <label>Сверху: {cropT}% <input type="range" min={0} max={45} value={cropT} onChange={(e) => setCropT(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Справа: {cropR}% <input type="range" min={0} max={45} value={cropR} onChange={(e) => setCropR(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Снизу: {cropB}% <input type="range" min={0} max={45} value={cropB} onChange={(e) => setCropB(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Слева: {cropL}% <input type="range" min={0} max={45} value={cropL} onChange={(e) => setCropL(+e.target.value)} style={{ width: "100%" }} /></label>
          <label style={{ gridColumn: "1 / -1" }}>Скругление углов / маска: {radius}% <input type="range" min={0} max={50} value={radius} onChange={(e) => setRadius(+e.target.value)} style={{ width: "100%" }} /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6 }}>
            <button className="btn" onClick={() => { setCropT(0); setCropR(0); setCropB(0); setCropL(0); setRadius(0); }}>Без обрезки</button>
            <button className="btn" onClick={() => setRadius(50)}>Круг / овал</button>
            <button className="btn" onClick={() => setRadius(12)}>Скруглённый</button>
          </div>
        </div>
      )}
      {tab === "wrap" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {([
              ["inline", "В тексте"], ["left", "Вокруг рамки (слева)"], ["right", "Вокруг рамки (справа)"],
              ["tight", "По контуру"], ["through", "Сквозное"], ["topBottom", "Сверху и снизу"],
              ["behind", "За текстом"], ["front", "Перед текстом"],
            ] as const).map(([id, lbl]) => (
              <label key={id} style={{ padding: 6, border: wrap === id ? "1px solid #185abd" : "1px solid #ddd", borderRadius: 4 }}>
                <input type="radio" checked={wrap === id} onChange={() => setWrap(id)} /> {lbl}
              </label>
            ))}
          </div>
          <label>Расстояние от текста: {dist}px <input type="range" min={0} max={40} value={dist} onChange={(e) => setDist(+e.target.value)} style={{ width: "100%" }} /></label>
        </div>
      )}
      {tab === "compress" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 12 }}>
          <div>{sizeInfo}</div>
          <label>Качество JPEG: {quality}% <input type="range" min={25} max={95} value={quality} onChange={(e) => setQuality(+e.target.value)} style={{ width: "100%" }} /></label>
          <label>Макс. ширина (px): <input className="inp" type="number" value={maxWidth} onChange={(e) => setMaxWidth(Math.max(100, +e.target.value || 1200))} style={{ width: 90, marginLeft: 6 }} /></label>
          <div><button className="btn primary" onClick={compressNow}>Сжать сейчас</button></div>
        </div>
      )}
    </ModalFrame>
  );
}

/* ==================== 2. SelectionPane ==================== */
export function SelectionPane({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [, setTick] = useState(0);
  const bump = () => { c.ed.bump(); setTick((t) => t + 1); };
  const root = c.ed.ref.current;
  const items: { el: HTMLElement; kind: string; name: string; hidden: boolean }[] = [];
  if (root) {
    root.querySelectorAll<HTMLElement>("img, .aw-shape, .smartart, .aw-chart, .aw-ink, .textbox, .aw-video, audio, video, table").forEach((el, i) => {
      if (el.closest(".aw-shape")?.parentElement && el.parentElement?.classList.contains("aw-group")) return;
      const kind = el.tagName === "IMG" ? "Рисунок" : el.classList.contains("smartart") ? "SmartArt" : el.classList.contains("aw-chart") ? "Диаграмма" : el.classList.contains("aw-ink") ? "Рукописный фрагмент" : el.classList.contains("aw-group") ? "Группа фигур" : el.classList.contains("wordart") ? "WordArt" : el.classList.contains("textbox") ? "Надпись" : el.classList.contains("aw-shape") ? "Фигура" : el.tagName === "TABLE" ? "Таблица" : "Медиа";
      const name = el.getAttribute("data-name") || el.getAttribute("alt") || `${kind} ${i + 1}`;
      items.push({ el, kind, name, hidden: el.style.visibility === "hidden" });
    });
  }
  return (
    <div style={{ width: 256, borderLeft: "1px solid #d9dee5", background: "#fff", display: "flex", flexDirection: "column", height: "100%", flexShrink: 0 }}>
      <div style={{ padding: "8px 10px", borderBottom: "1px solid #e1e4e8", display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 600, fontSize: 13 }}>
        <span>Область выделения ({items.length})</span>
        <button className="ib" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: 6, display: "flex", flexDirection: "column", gap: 4 }}>
        {items.length === 0 ? <div style={{ fontSize: 12, color: "#666", padding: 8 }}>В документе пока нет объектов.</div> : items.map((it, idx) => (
          <div key={idx} style={{ display: "flex", alignItems: "center", gap: 4, padding: "5px 6px", border: "1px solid #e5e8ec", borderRadius: 4, fontSize: 12 }}>
            <button type="button" style={{ flex: 1, textAlign: "left", background: "none", border: "none", cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: it.hidden ? 0.45 : 1 }} onClick={() => { it.el.scrollIntoView({ block: "center" }); it.el.style.outline = "2px solid #185abd"; setTimeout(() => { it.el.style.outline = ""; }, 1200); }}>{it.name}</button>
            <button className="ib" title="Переименовать" onClick={() => c.ask("Имя объекта", [{ key: "n", label: "Имя", value: it.name }]).then((r) => { if (r?.n) { it.el.setAttribute("data-name", r.n); bump(); } })}><Icon name="rename" size={11} /></button>
            <button className="ib" title="Выше (z-index)" onClick={() => { const z = +(it.el.style.zIndex || 1); it.el.style.zIndex = String(z + 1); bump(); }}>▲</button>
            <button className="ib" title="Ниже (z-index)" onClick={() => { const z = +(it.el.style.zIndex || 1); it.el.style.zIndex = String(Math.max(0, z - 1)); bump(); }}>▼</button>
            <button className="ib" title={it.hidden ? "Показать" : "Скрыть"} onClick={() => { it.el.style.visibility = it.hidden ? "" : "hidden"; bump(); }}>{it.hidden ? "◌" : "●"}</button>
            <button className="ib" title="Удалить" onClick={() => { it.el.remove(); bump(); }}><Icon name="trash" size={11} /></button>
          </div>
        ))}
      </div>
      {items.length > 0 && (
        <div style={{ padding: 6, borderTop: "1px solid #e1e4e8", display: "flex", gap: 6 }}>
          <button className="btn" style={{ flex: 1, fontSize: 11 }} onClick={() => { items.forEach((i) => { i.el.style.visibility = ""; }); bump(); }}>Показать все</button>
          <button className="btn" style={{ flex: 1, fontSize: 11 }} onClick={() => { items.forEach((i) => { i.el.style.visibility = "hidden"; }); bump(); }}>Скрыть все</button>
        </div>
      )}
    </div>
  );
}

/* ==================== 3. ChartModal + SVG Renderer ==================== */
export type ChartKind = "column" | "bar" | "line" | "area" | "pie" | "doughnut" | "scatter";
export interface ChartData {
  kind: ChartKind;
  title: string;
  categories: string[];
  series: { name: string; values: number[]; color: string }[];
  showLegend: boolean;
  showLabels: boolean;
  showGrid: boolean;
}

const CHART_PALETTE = ["#1f5fbf", "#e67e22", "#2e9c5a", "#c4314b", "#7c3aed", "#0d9488"];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderChartSvg(d: ChartData, W = 540, H = 300): string {
  const isBar = d.kind === "bar";
  const maxCatLen = d.categories.reduce((m, c) => Math.max(m, (c || "").length), 0);
  const padL = isBar ? Math.min(130, Math.max(56, Math.round(maxCatLen * 6.5 + 14))) : 48;
  const padR = isBar && d.showLabels ? 36 : 20;
  const padT = d.title ? 36 : 18;
  const legItems = d.kind === "pie" || d.kind === "doughnut"
    ? d.categories.map((cat, i) => ({ name: cat, color: CHART_PALETTE[i % CHART_PALETTE.length] }))
    : d.series.map((s) => ({ name: s.name, color: s.color }));
  // Pre-compute wrapped legend rows so legends never overflow horizontally past W
  const legRows: { x: number; row: number; name: string; color: string }[] = [];
  if (d.showLegend) {
    let lx = padL, row = 0;
    legItems.forEach((it) => {
      const iw = 24 + Math.max(40, (it.name || "").length * 6.2);
      if (lx > padL && lx + iw > W - 12) { lx = padL; row++; }
      legRows.push({ x: lx, row, name: it.name, color: it.color });
      lx += iw;
    });
  }
  const legRowCount = legRows.length ? legRows[legRows.length - 1].row + 1 : 0;
  const legH = d.showLegend ? legRowCount * 16 + 10 : 0;
  const padB = (isBar ? 28 : 34) + legH;
  const plotW = Math.max(80, W - padL - padR);
  const plotH = Math.max(80, H - padT - padB);
  const allVals = d.series.flatMap((s) => s.values.filter((v) => Number.isFinite(v)));
  const rawMax = Math.max(0, ...allVals);
  const rawMin = Math.min(0, ...allVals);
  const span = Math.max(1, (rawMax - rawMin) * 1.1 || 1);
  const maxV = rawMax === 0 && rawMin < 0 ? 0 : rawMin + span;
  const minV = rawMin < 0 ? rawMin * 1.1 : 0;
  const vRange = Math.max(1e-6, maxV - minV);
  const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="background:#fff;border:1px solid #d9dee5;border-radius:4px;max-width:100%">`];
  if (d.title) parts.push(`<text x="${W / 2}" y="22" text-anchor="middle" font-family="Calibri,Arial,sans-serif" font-size="14" font-weight="700" fill="#222">${esc(d.title)}</text>`);

  if (d.kind === "pie" || d.kind === "doughnut") {
    const vals = (d.series[0]?.values ?? []).map((v) => (Number.isFinite(v) ? v : 0));
    const sum = vals.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const cx = W / 2, cy = padT + plotH / 2, r = Math.min(plotW, plotH) / 2 - 8;
    let ang = -Math.PI / 2;
    vals.forEach((v, i) => {
      const posV = Math.max(0, v);
      if (posV <= 0) return;
      const slice = (posV / sum) * Math.PI * 2;
      const col = CHART_PALETTE[i % CHART_PALETTE.length];
      if (slice >= Math.PI * 2 - 1e-4) {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" stroke="#fff" stroke-width="1.5"/>`);
        if (d.showLabels) parts.push(`<text x="${cx}" y="${d.kind === "doughnut" ? (cy - r * 0.72).toFixed(1) : (cy + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">100%</text>`);
      } else {
        const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
        const x2 = cx + r * Math.cos(ang + slice), y2 = cy + r * Math.sin(ang + slice);
        const large = slice > Math.PI ? 1 : 0;
        parts.push(`<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="1.5"/>`);
        if (d.showLabels && slice > 0.25) {
          const ma = ang + slice / 2;
          parts.push(`<text x="${(cx + r * 0.62 * Math.cos(ma)).toFixed(1)}" y="${(cy + r * 0.62 * Math.sin(ma)).toFixed(1)}" text-anchor="middle" font-size="10" fill="#fff" font-weight="700">${Math.round((posV / sum) * 100)}%</text>`);
        }
      }
      ang += slice;
    });
    if (d.kind === "doughnut") parts.push(`<circle cx="${cx}" cy="${cy}" r="${(r * 0.52).toFixed(1)}" fill="#fff"/>`);
  } else {
    const valToY = (v: number) => padT + plotH - ((v - minV) / vRange) * plotH;
    const valToX = (v: number) => padL + ((v - minV) / vRange) * plotW;
    const zeroY = valToY(0);
    const zeroX = valToX(0);
    // Grid & axes
    for (let g = 0; g <= 4; g++) {
      const gvRaw = minV + (vRange * g) / 4;
      const gv = Math.abs(gvRaw) < 1e-6 ? 0 : Math.round(gvRaw * 10) / 10;
      if (isBar) {
        const gx = valToX(gvRaw);
        if (d.showGrid) parts.push(`<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + plotH}" stroke="${gv === 0 ? "#94a3b8" : "#e5e8ec"}" stroke-width="1"/>`);
        parts.push(`<text x="${gx.toFixed(1)}" y="${padT + plotH + 14}" text-anchor="middle" font-size="10" fill="#666">${gv}</text>`);
      } else {
        const gy = valToY(gvRaw);
        if (d.showGrid) parts.push(`<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="${gv === 0 ? "#94a3b8" : "#e5e8ec"}" stroke-width="1"/>`);
        parts.push(`<text x="${padL - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#666">${gv}</text>`);
      }
    }
    const nCat = Math.max(1, d.categories.length);
    const nSer = Math.max(1, d.series.length);

    if (d.kind === "column") {
      const grpW = plotW / nCat;
      const barW = Math.max(6, (grpW * 0.72) / nSer);
      d.series.forEach((s, si) => {
        s.values.forEach((v, ci) => {
          const x = padL + ci * grpW + grpW * 0.14 + si * barW;
          const vy = valToY(v);
          const y = Math.min(vy, zeroY);
          const h = Math.abs(vy - zeroY);
          parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(barW - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${s.color}"/>`);
          if (d.showLabels) parts.push(`<text x="${(x + barW / 2).toFixed(1)}" y="${(v >= 0 ? y - 3 : y + h + 10).toFixed(1)}" text-anchor="middle" font-size="9" fill="#333">${v}</text>`);
        });
      });
    } else if (isBar) {
      const grpH = plotH / nCat;
      const barH = Math.max(5, (grpH * 0.72) / nSer);
      d.series.forEach((s, si) => {
        s.values.forEach((v, ci) => {
          const y = padT + ci * grpH + grpH * 0.14 + si * barH;
          const vx = valToX(v);
          const x = Math.min(vx, zeroX);
          const w = Math.abs(vx - zeroX);
          parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(barH - 1).toFixed(1)}" fill="${s.color}"/>`);
          if (d.showLabels) parts.push(`<text x="${(v >= 0 ? x + w + 4 : x - 4).toFixed(1)}" y="${(y + barH / 2 + 3).toFixed(1)}" text-anchor="${v >= 0 ? "start" : "end"}" font-size="9" fill="#333">${v}</text>`);
        });
      });
      d.categories.forEach((cat, ci) => {
        const cy = padT + (ci + 0.5) * grpH;
        parts.push(`<text x="${padL - 8}" y="${(cy + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#444">${esc(cat)}</text>`);
      });
    } else {
      d.series.forEach((s) => {
        const pts = s.values.map((v, ci) => [padL + ((ci + 0.5) / nCat) * plotW, valToY(v)]);
        if (d.kind === "area" && pts.length) {
          const poly = `${padL + (0.5 / nCat) * plotW},${zeroY.toFixed(1)} ${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} ${pts[pts.length - 1][0].toFixed(1)},${zeroY.toFixed(1)}`;
          parts.push(`<polygon points="${poly}" fill="${s.color}" fill-opacity="0.22"/>`);
        }
        if (d.kind !== "scatter") parts.push(`<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="none" stroke="${s.color}" stroke-width="2.2"/>`);
        pts.forEach(([x, y], ci) => {
          parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${s.color}"/>`);
          if (d.showLabels) parts.push(`<text x="${x.toFixed(1)}" y="${(s.values[ci] >= 0 ? y - 6 : y + 12).toFixed(1)}" text-anchor="middle" font-size="9" fill="#333">${s.values[ci]}</text>`);
        });
      });
    }
    if (!isBar) {
      d.categories.forEach((cat, ci) => {
        const cx = padL + ((ci + 0.5) / nCat) * plotW;
        parts.push(`<text x="${cx.toFixed(1)}" y="${padT + plotH + 14}" text-anchor="middle" font-size="10" fill="#444">${esc(cat)}</text>`);
      });
    }
  }
  if (d.showLegend && legRows.length) {
    const legTop = H - legH + 2;
    legRows.forEach((it) => {
      const ly = legTop + it.row * 16;
      parts.push(`<rect x="${it.x}" y="${ly}" width="10" height="10" fill="${it.color}"/><text x="${it.x + 14}" y="${ly + 9}" font-size="10" fill="#333">${esc(it.name)}</text>`);
    });
  }
  parts.push("</svg>");
  return parts.join("");
}

export function ChartModal({ c, editEl, onClose }: { c: AppCtx; editEl?: HTMLElement | null; onClose: () => void }) {
  const [data, setData] = useState<ChartData>(() => {
    const raw = editEl?.getAttribute("data-chart");
    if (raw) { try { return JSON.parse(raw) as ChartData; } catch { /* fallback */ } }
    return {
      kind: "column",
      title: "Показатели по кварталам",
      categories: ["Кв. 1", "Кв. 2", "Кв. 3", "Кв. 4"],
      series: [
        { name: "План", values: [40, 55, 60, 75], color: CHART_PALETTE[0] },
        { name: "Факт", values: [45, 50, 68, 82], color: CHART_PALETTE[1] },
      ],
      showLegend: true,
      showLabels: true,
      showGrid: true,
    };
  });

  const insert = () => {
    const json = esc(JSON.stringify(data));
    const svg = renderChartSvg(data);
    if (editEl) {
      editEl.setAttribute("data-chart", JSON.stringify(data));
      editEl.innerHTML = svg;
    } else {
      c.ed.insertHTML(`<div class="aw-chart" data-chart="${json}" contenteditable="false" style="margin:8px 0;text-align:center">${svg}</div><p><br></p>`);
    }
    c.ed.bump();
    onClose();
  };

  return (
    <ModalFrame title={editEl ? "Изменить диаграмму" : "Вставить диаграмму"} onClose={onClose} width={660} footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={insert}>{editEl ? "Обновить" : "Вставить"}</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12, marginBottom: 10 }}>
        <label>Тип: <select className="sel" value={data.kind} onChange={(e) => setData({ ...data, kind: e.target.value as ChartKind })}>
          <option value="column">Гистограмма (столбцы)</option><option value="bar">Линейчатая</option><option value="line">График (линия)</option>
          <option value="area">С областями</option><option value="pie">Круговая</option><option value="doughnut">Кольцевая</option><option value="scatter">Точечная</option>
        </select></label>
        <label>Заголовок: <input className="inp" value={data.title} onChange={(e) => setData({ ...data, title: e.target.value })} style={{ width: "100%" }} /></label>
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 12, marginBottom: 10 }}>
        <label><input type="checkbox" checked={data.showLegend} onChange={(e) => setData({ ...data, showLegend: e.target.checked })} /> Легенда</label>
        <label><input type="checkbox" checked={data.showLabels} onChange={(e) => setData({ ...data, showLabels: e.target.checked })} /> Подписи данных</label>
        <label><input type="checkbox" checked={data.showGrid} onChange={(e) => setData({ ...data, showGrid: e.target.checked })} /> Сетка</label>
      </div>
      <div style={{ textAlign: "center", marginBottom: 10 }} dangerouslySetInnerHTML={{ __html: renderChartSvg(data, 520, 230) }} />
      <div style={{ fontSize: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <strong>Данные диаграммы</strong>
          <div style={{ display: "flex", gap: 6 }}>
            <button className="btn" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => setData({ ...data, categories: [...data.categories, `Кат. ${data.categories.length + 1}`], series: data.series.map((s) => ({ ...s, values: [...s.values, 0] })) })}>+ Категория</button>
            <button className="btn" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => setData({ ...data, series: [...data.series, { name: `Серия ${data.series.length + 1}`, values: data.categories.map(() => 10), color: CHART_PALETTE[data.series.length % CHART_PALETTE.length] }] })}>+ Серия</button>
          </div>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ border: "1px solid #ddd", padding: 3 }}>Категория</th>
              {data.series.map((s, si) => (
                <th key={si} style={{ border: "1px solid #ddd", padding: 3 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                    <input className="inp" style={{ width: 82, padding: "2px 4px" }} value={s.name} onChange={(e) => setData({ ...data, series: data.series.map((x, k) => (k === si ? { ...x, name: e.target.value } : x)) })} />
                    {data.series.length > 1 && <button type="button" className="ib" title="Удалить серию" aria-label={`Удалить серию ${s.name}`} onClick={() => setData({ ...data, series: data.series.filter((_, k) => k !== si) })}><Icon name="close" size={11} /></button>}
                  </div>
                </th>
              ))}
              <th style={{ border: "1px solid #ddd", padding: 3, width: 24 }} />
            </tr>
          </thead>
          <tbody>
            {data.categories.map((cat, ci) => (
              <tr key={ci}>
                <td style={{ border: "1px solid #ddd", padding: 3 }}><input className="inp" style={{ width: "100%", padding: "2px 4px" }} value={cat} onChange={(e) => setData({ ...data, categories: data.categories.map((x, k) => (k === ci ? e.target.value : x)) })} /></td>
                {data.series.map((s, si) => (
                  <td key={si} style={{ border: "1px solid #ddd", padding: 3 }}><input className="inp" type="number" style={{ width: 70, padding: "2px 4px" }} value={Number.isFinite(s.values[ci]) ? s.values[ci] : 0} onChange={(e) => { const n = parseFloat(e.target.value); const val = Number.isFinite(n) ? n : 0; setData({ ...data, series: data.series.map((x, k) => (k === si ? { ...x, values: x.values.map((v, j) => (j === ci ? val : v)) } : x)) }); }} /></td>
                ))}
                <td style={{ border: "1px solid #ddd", padding: 2, textAlign: "center" }}>
                  {data.categories.length > 1 && <button type="button" className="ib" title="Удалить категорию" aria-label={`Удалить категорию ${cat}`} onClick={() => setData({ ...data, categories: data.categories.filter((_, k) => k !== ci), series: data.series.map((s) => ({ ...s, values: s.values.filter((_, k) => k !== ci) })) })}><Icon name="trash" size={11} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ModalFrame>
  );
}

/* ==================== 4. InkCanvasModal (Draw + Ink Replay + Ink to Shape) ==================== */
interface Stroke { pts: [number, number][]; color: string; width: number; alpha: number; erase?: boolean }

export function InkCanvasModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<"pen" | "pencil" | "hl" | "eraser">("pen");
  const [color, setColor] = useState("#185abd");
  const [width, setWidth] = useState(3);
  const [ruler, setRuler] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const drawingRef = useRef<Stroke | null>(null);

  const redraw = (list: Stroke[]) => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cv.width, cv.height);
    if (ruler) {
      ctx.strokeStyle = "rgba(24,90,189,0.22)";
      ctx.lineWidth = 1;
      for (let y = 30; y < cv.height; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cv.width, y); ctx.stroke(); }
    }
    list.forEach((s) => {
      if (s.pts.length < 2) return;
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.strokeStyle = s.erase ? "#fff" : s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(s.pts[0][0], s.pts[0][1]);
      s.pts.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.stroke();
      ctx.restore();
    });
  };

  useEffect(() => { redraw(strokes); }, [strokes, ruler]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) * (e.currentTarget.width / r.width), (e.clientY - r.top) * (e.currentTarget.height / r.height)];
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = pos(e);
    drawingRef.current = {
      pts: [pt],
      color: tool === "eraser" ? "#fff" : color,
      width: tool === "hl" ? width * 4 : tool === "eraser" ? width * 5 : tool === "pencil" ? Math.max(1, width - 1) : width,
      alpha: tool === "hl" ? 0.35 : tool === "pencil" ? 0.72 : 1,
      erase: tool === "eraser",
    };
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current.pts.push(pos(e));
    redraw([...strokes, drawingRef.current]);
  };
  const up = () => {
    if (!drawingRef.current) return;
    setStrokes((s) => [...s, drawingRef.current!]);
    drawingRef.current = null;
  };

  const replayTimerRef = useRef<number | null>(null);
  useEffect(() => () => { if (replayTimerRef.current !== null) window.clearTimeout(replayTimerRef.current); }, []);
  const replay = () => {
    if (!strokes.length) return;
    if (replayTimerRef.current !== null) window.clearTimeout(replayTimerRef.current);
    let i = 0;
    const step = () => {
      i++;
      redraw(strokes.slice(0, i));
      if (i < strokes.length) replayTimerRef.current = window.setTimeout(step, 280);
      else replayTimerRef.current = null;
    };
    step();
  };

  const inkToShape = () => {
    if (!strokes.length) return;
    const last = strokes[strokes.length - 1];
    const xs = last.pts.map((p) => p[0]);
    const ys = last.pts.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = Math.max(10, maxX - minX), h = Math.max(10, maxY - minY);
    const [sx, sy] = last.pts[0], [ex, ey] = last.pts[last.pts.length - 1];
    const distEnd = Math.hypot(ex - sx, ey - sy);
    let shapePts: [number, number][];
    if (distEnd > Math.hypot(w, h) * 0.45) {
      shapePts = [[sx, sy], [ex, ey]]; // line
    } else {
      const ratio = w / h;
      if (ratio > 0.65 && ratio < 1.5 && distEnd < Math.max(w, h) * 0.35) {
        // ellipse
        shapePts = Array.from({ length: 33 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2;
          return [minX + w / 2 + (w / 2) * Math.cos(a), minY + h / 2 + (h / 2) * Math.sin(a)] as [number, number];
        });
      } else {
        shapePts = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY], [minX, minY]];
      }
    }
    setStrokes((prev) => [...prev.slice(0, -1), { ...last, pts: shapePts }]);
    c.toast("Штрих преобразован в фигуру");
  };

  const insert = () => {
    const cv = cvRef.current;
    if (!cv) return;
    if (!strokes.length) { c.toast("Сначала нарисуйте хотя бы один штрих"); return; }
    const url = cv.toDataURL("image/png");
    c.ed.insertHTML(`<div class="aw-ink" contenteditable="false" style="margin:6px 0"><img src="${url}" alt="Рукописный фрагмент" style="max-width:100%;border:1px solid #eef0f3"></div><p><br></p>`);
    c.ed.bump();
    onClose();
  };

  return (
    <ModalFrame title="Рисование (рукописный ввод)" onClose={onClose} width={660} footer={<><button className="btn" onClick={() => setStrokes((s) => s.slice(0, -1))}>Отменить</button><button className="btn" onClick={() => setStrokes([])}>Очистить</button><button className="btn" onClick={replay}>Воспроизвести</button><button className="btn" onClick={inkToShape}>В фигуру</button><div style={{ flex: 1 }} /><button className="btn primary" onClick={insert}>Вставить</button></>}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8, flexWrap: "wrap", fontSize: 12 }}>
        {([["pen", "Перо"], ["pencil", "Карандаш"], ["hl", "Маркер"], ["eraser", "Ластик"]] as const).map(([id, lbl]) => (
          <button key={id} className={"btn" + (tool === id ? " primary" : "")} style={{ padding: "3px 8px" }} onClick={() => setTool(id)}>{lbl}</button>
        ))}
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <label>Толщина: <input type="range" min={1} max={14} value={width} onChange={(e) => setWidth(+e.target.value)} style={{ width: 70 }} /></label>
        <label><input type="checkbox" checked={ruler} onChange={(e) => setRuler(e.target.checked)} /> Линейка</label>
      </div>
      <canvas ref={cvRef} width={600} height={320} onPointerDown={down} onPointerMove={move} onPointerUp={up} style={{ width: "100%", border: "1px solid #cfd6df", borderRadius: 4, cursor: "crosshair", touchAction: "none" }} />
    </ModalFrame>
  );
}

/* ==================== 5. IconsGalleryModal ==================== */
const OFFICE_ICONS: { name: string; d: string }[] = [
  { name: "Звезда", d: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" },
  { name: "Сердце", d: "M12 21s-7-4.4-9.5-8.5C.7 9.4 2.5 5 6.5 5c2.2 0 3.8 1.2 5.5 3 1.7-1.8 3.3-3 5.5-3 4 0 5.8 4.4 4 7.5C19 16.6 12 21 12 21z" },
  { name: "Галочка", d: "M5 13l4 4L19 7" },
  { name: "Молния", d: "M13 2L4 14h7l-1 8 9-12h-7z" },
  { name: "Щит", d: "M12 2l8 4v6c0 5-3.4 9.5-8 10-4.6-.5-8-5-8-10V6l8-4z" },
  { name: "Замок", d: "M6 11h12v10H6zM8 11V7a4 4 0 118 0v4" },
  { name: "Часы", d: "M12 2a10 10 0 100 20 10 10 0 000-20zm0 5v5l3 2" },
  { name: "Дом", d: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z" },
  { name: "Письмо", d: "M3 6h18v12H3zM3 6l9 7 9-7" },
  { name: "Телефон", d: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" },
  { name: "Пользователь", d: "M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9a8 8 0 0116 0" },
  { name: "Поиск", d: "M11 4a7 7 0 100 14 7 7 0 000-14zm5 12l5 5" },
  { name: "Календарь", d: "M4 6h16v14H4zM8 3v4M16 3v4M4 10h16" },
  { name: "График", d: "M4 20h16M7 16v-5M12 16V7M17 16v-3" },
  { name: "Флаг", d: "M5 3v18M5 4h11l-2 4 2 4H5" },
  { name: "Лампочка", d: "M9 18h6M10 21h4M12 2a7 7 0 00-4 12.7c.7.6 1 1.4 1 2.3h6c0-.9.3-1.7 1-2.3A7 7 0 0012 2z" },
  { name: "Метка", d: "M12 2a7 7 0 00-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 00-7-7zm0 9a2 2 0 110-4 2 2 0 010 4z" },
  { name: "Облако", d: "M6 18h12a4 4 0 001-7.9A5.5 5.5 0 008 8a4.5 4.5 0 00-2 10z" },
  { name: "Ключ", d: "M14 4a5 5 0 103.5 8.5L21 16v3h-3v-2h-2v-2l-1.5-1.5A5 5 0 0014 4z" },
  { name: "Документ", d: "M6 2h9l4 4v16H6zM15 2v4h4M9 12h6M9 16h6" },
  { name: "Папка", d: "M3 6h7l2 2h9v12H3z" },
  { name: "Предупреждение", d: "M12 3L2 20h20L12 3zm0 6v5m0 3h.01" },
  { name: "Плюс", d: "M12 5v14M5 12h14" },
  { name: "Стрелка вправо", d: "M5 12h14m-6-6l6 6-6 6" },
];

export function IconsGalleryModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [color, setColor] = useState("#185abd");
  const filtered = OFFICE_ICONS.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()));
  const insert = (ic: { name: string; d: string }) => {
    const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : "#185abd";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="${safeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ic.d}"/></svg>`;
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    c.ed.insertHTML(`<img src="${url}" alt="${esc(ic.name)}" style="width:48px;height:48px;vertical-align:middle">&nbsp;`);
    c.ed.bump();
    onClose();
  };
  return (
    <ModalFrame title="Значки" onClose={onClose} width={520} footer={<button className="btn" onClick={onClose}>Закрыть</button>}>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <input className="inp" style={{ flex: 1 }} placeholder="Поиск значка…" value={q} onChange={(e) => setQ(e.target.value)} />
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} title="Цвет значка" />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 }}>
        {filtered.map((ic) => (
          <button key={ic.name} type="button" onClick={() => insert(ic)} title={ic.name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: 8, border: "1px solid #e1e4e8", borderRadius: 6, background: "#fff", cursor: "pointer" }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ic.d} /></svg>
            <span style={{ fontSize: 10, color: "#444" }}>{ic.name}</span>
          </button>
        ))}
      </div>
    </ModalFrame>
  );
}
