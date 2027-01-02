import { useEffect, useMemo, useState } from "react";
import { Big, ColorGrid, Group, MenuItem, MenuSep, Pop } from "../ui";
import { Icon } from "../icons";
import { CM, type AppCtx } from "../types";
import { SHAPE_CATS, shapeSVG, isLinePrst, shapeName } from "./geometry";
import { readShape, D3_PRESETS, LIGHTS, MATERIALS, DEFAULT_D3, TX_WARP_OPTIONS, TX_WARP_RENDER_MODE, type Wrap } from "./model";
import type { ShapesApi } from "./useShapes";
import { guessFormat, parseMath, mathMLDoc, toOMML, TEMPLATES, type MathFormat } from "../math/math";
import { PRESETS } from "../math/equation";
import { useUiLang, type UiLang } from "../i18n";

const INSERT_VERB: Record<UiLang, string> = {
  ru: "Вставить",
  en: "Insert",
  de: "Einfügen",
  fr: "Insérer",
  es: "Insertar",
  it: "Inserisci",
  pt: "Inserir",
  uk: "Вставити",
  pl: "Wstaw",
  tr: "Ekle",
  zh: "插入",
  ja: "挿入",
  ko: "삽입",
  ar: "إدراج",
};

/* ============ shape gallery (Insert → Shapes, Format → Insert shapes) ============ */
export function ShapeGallery({ sh, close }: { sh: ShapesApi; close: () => void }) {
  return (
    <div className="shape-gal" style={{ width: 372, maxHeight: 440, overflowY: "auto" }}>
      {SHAPE_CATS.map((cat) => (
        <div key={cat.cat}>
          <div className="shape-cat">{cat.cat}</div>
          <div className="shape-grid">
            {cat.items.map((s) => (
              <button key={s.prst} className="shape-cell" title={s.name} aria-label={s.name} onClick={() => { close(); sh.startDraw(s.prst); }}
                dangerouslySetInnerHTML={{ __html: shapeSVG({ prst: s.prst, w: 22, h: 18, fill: "#ffffff", line: "#41507a", lw: 1, tail: s.prst === "straightConnector1" ? "triangle" : "none" }) }} />
            ))}
          </div>
        </div>
      ))}
      <div className="shape-cat">Свободные формы</div>
      <div className="shape-grid">
        <button className="shape-cell wide" title="Рисованная кривая: нажмите и ведите мышью" onClick={() => { close(); sh.startDraw("freeform"); }}>Рисованная кривая ✎</button>
      </div>
    </div>
  );
}

/* ============ overlay: outlines, resize / rotate handles, draft rectangle ============ */
export function ShapeOverlay({ sh }: { sh: ShapesApi }) {
  void sh.tick;
  const z = sh.zoomF;
  const items = sh.sel.filter((e) => e.isConnected);
  const single = items.length === 1 && !sh.editing;
  const boxFor = (e: HTMLElement) => { const b = e.getBoundingClientRect(); const p = readShape(e); const w = p.w * z, h = p.h * z; return { left: b.left + b.width / 2 - w / 2, top: b.top + b.height / 2 - h / 2, w, h, rot: p.rot, line: isLinePrst(p.prst) }; };
  const HND: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const d = sh.draft;
  const root = sh.root();
  const rr = root?.getBoundingClientRect();
  return (
    <div className="sh-layer no-print">
      {items.map((e, i) => {
        const b = boxFor(e);
        return (
          <div key={i} className="sh-box sh-ui" style={{ left: b.left, top: b.top, width: b.w, height: b.h, transform: `rotate(${b.rot}deg)`, pointerEvents: "none" }}>
            {single && !b.line && <><span className="sh-rot-line" /><span className="sh-rot sh-ui" title="Повернуть (Shift — шаг 15°)" onPointerDown={sh.beginRotate} /></>}
            {single && HND.filter(([hx, hy]) => !(b.line && (hx === 0 || hy === 0))).map(([hx, hy]) => (
              <span key={hx + "," + hy} className="sh-h sh-ui" style={{ left: `${(hx + 1) * 50}%`, top: `${(hy + 1) * 50}%`, cursor: hx && hy ? (hx * hy > 0 ? "nwse-resize" : "nesw-resize") : hx ? "ew-resize" : "ns-resize" }} onPointerDown={(ev) => sh.beginResize(ev, hx, hy)} />
            ))}
          </div>
        );
      })}
      {d && rr && (
        d.line
          ? <svg className="sh-draft" style={{ left: 0, top: 0, width: "100vw", height: "100vh" }}><line x1={rr.left + d.x1 * z} y1={rr.top + d.y1 * z} x2={rr.left + d.x2 * z} y2={rr.top + d.y2 * z} stroke="#0f6cbd" strokeWidth={2} strokeDasharray="4 3" /></svg>
          : <div className="sh-draft-box" style={{ left: rr.left + d.x * z, top: rr.top + d.y * z, width: d.w * z, height: d.h * z }} />
      )}
    </div>
  );
}

/* ============ contextual ribbon tab «Формат фигуры» ============ */
const WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];
const WRAPS: [Wrap, string][] = [["inline", "В тексте"], ["left", "Квадрат, слева"], ["right", "Квадрат, справа"], ["front", "Перед текстом"], ["behind", "За текстом"]];
const SHAPE_PRESETS: { name: string; fill: string; line: string; lw: number; shadow: boolean; light?: boolean }[] = [
  { name: "Синий акцент", fill: "#185abd", line: "#0f3f87", lw: 1.5, shadow: true },
  { name: "Королевский индиго", fill: "#4338ca", line: "#312e81", lw: 1.5, shadow: true },
  { name: "Изумрудный", fill: "#0f766e", line: "#115e59", lw: 1.5, shadow: true },
  { name: "Янтарный акцент", fill: "#d97706", line: "#b45309", lw: 1.5, shadow: true },
  { name: "Коралловый", fill: "#e11d48", line: "#9f1239", lw: 1.5, shadow: true },
  { name: "Графит", fill: "#334155", line: "#1e293b", lw: 1.5, shadow: true },
  { name: "Нежно-голубая", fill: "#e8f2fc", line: "#0f6cbd", lw: 1.25, shadow: false, light: true },
  { name: "Мята", fill: "#ecfdf5", line: "#059669", lw: 1.25, shadow: false, light: true },
  { name: "Лаванда", fill: "#eef2ff", line: "#4f46e5", lw: 1.25, shadow: false, light: true },
  { name: "Кремовый", fill: "#fffbeb", line: "#d97706", lw: 1.25, shadow: false, light: true },
  { name: "Розовый кварц", fill: "#fff1f2", line: "#e11d48", lw: 1.25, shadow: false, light: true },
  { name: "Прозрачная с рамкой", fill: "none", line: "#334155", lw: 1.25, shadow: false, light: true },
];
const SHAPE_THEMES: { name: string; sw: string[]; fill: string; line: string }[] = [
  { name: "Океан", sw: ["#0f4c81", "#185abd", "#60a5fa"], fill: "#185abd", line: "#0f4c81" },
  { name: "Закат", sw: ["#b91c1c", "#ea580c", "#fbbf24"], fill: "#ea580c", line: "#9a3412" },
  { name: "Лес", sw: ["#064e3b", "#0f766e", "#34d399"], fill: "#0f766e", line: "#064e3b" },
  { name: "Лаванда", sw: ["#3730a3", "#6366f1", "#c4b5fd"], fill: "#6366f1", line: "#3730a3" },
  { name: "Графит", sw: ["#0f172a", "#334155", "#94a3b8"], fill: "#334155", line: "#0f172a" },
  { name: "Янтарь", sw: ["#78350f", "#d97706", "#fde68a"], fill: "#d97706", line: "#78350f" },
];
export function ShapeFormat({ c }: { c: AppCtx }) {
  const sh = c.sh;
  const first = sh.sel[0]?.isConnected ? readShape(sh.sel[0]) : null;
  const isGroup = !!first?.group;
  const sizeDlg = () => {
    if (!first) return;
    c.ask("Размер и положение", [
      { key: "w", label: "Ширина", type: "number", value: (first.w / CM).toFixed(2), unit: "см", step: 0.1 }, { key: "h", label: "Высота", type: "number", value: (first.h / CM).toFixed(2), unit: "см", step: 0.1 },
      { key: "rot", label: "Поворот", type: "number", value: String(first.rot), unit: "°" },
      { key: "x", label: "По горизонтали от поля", type: "number", value: (first.x / CM).toFixed(2), unit: "см", step: 0.1 }, { key: "y", label: "По вертикали от поля", type: "number", value: (first.y / CM).toFixed(2), unit: "см", step: 0.1 },
      { key: "alt", label: "Замещающий текст", value: first.alt },
    ]).then((r) => r && sh.patch({ w: Math.max(0.2, +r.w) * CM, h: Math.max(0.05, +r.h) * CM, rot: +r.rot || 0, x: +r.x * CM, y: +r.y * CM, alt: r.alt }));
  };
  const d3Dialog = () => {
    const t = first?.d3 ?? DEFAULT_D3;
    c.ask("Формат фигуры — объёмные эффекты", [
      { key: "g1", label: "Поворот объёмной фигуры", type: "group" },
      { key: "rx", label: "Вращение по X", type: "number", value: String(t.rx), unit: "°", step: 5 }, { key: "ry", label: "Вращение по Y", type: "number", value: String(t.ry), unit: "°", step: 5 }, { key: "rz", label: "Вращение по Z", type: "number", value: String(t.rz), unit: "°", step: 5 },
      { key: "persp", label: "Перспектива (поле зрения)", type: "number", value: String(t.persp), unit: "°", step: 5 },
      { key: "g2", label: "Объёмная фигура", type: "group" },
      { key: "depth", label: "Глубина", type: "number", value: String(t.depth), unit: "пт" }, { key: "bevel", label: "Фаска (верхняя)", type: "number", value: String(t.bevel), unit: "пт" },
      { key: "mat", label: "Материал", type: "select", value: t.mat, options: MATERIALS.map(([v, l]) => ({ v, l })) }, { key: "light", label: "Освещение", type: "select", value: t.light, options: LIGHTS.map(([v, l]) => ({ v, l })) },
    ]).then((r) => r && sh.patch({ d3: { rx: +r.rx || 0, ry: +r.ry || 0, rz: +r.rz || 0, persp: Math.max(0, Math.min(120, +r.persp || 0)), depth: Math.max(0, +r.depth || 0), bevel: Math.max(0, +r.bevel || 0), mat: r.mat, light: r.light } }));
  };
  const none = !first;
  return (
    <>
      <Group label="Вставка фигур">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="shapes" label="Фигуры" chev onClick={toggle} />}>{(close) => <ShapeGallery sh={sh} close={close} />}</Pop>
        <Big icon="textbox" label={"Надпись"} onClick={() => sh.startDraw("rect", { tx: true })} />
      </Group>
      <Group label="Стили фигур">
        <div className="sh-presets" aria-label="Экспресс-стили фигур">
          {SHAPE_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              className="sh-preset"
              title={p.name}
              disabled={none}
              style={{
                background: p.fill === "none" ? "#fff" : p.fill,
                borderColor: p.line,
                borderWidth: p.lw,
                boxShadow: p.shadow ? "0 2px 5px rgba(0,0,0,.22)" : "none",
              }}
              onClick={() => sh.patch({ fill: p.fill, line: p.line, lw: p.lw, shadow: p.shadow })}
            >
              <span style={{ color: p.light ? "#1e293b" : "#fff" }}>Аб</span>
            </button>
          ))}
        </div>
        <div className="sh-themes" aria-label="Цветовые темы фигур">
          {SHAPE_THEMES.map((t) => (
            <button
              key={t.name}
              type="button"
              className="sh-theme"
              title={`Тема: ${t.name}`}
              disabled={none}
              onClick={() => sh.patch({ fill: t.fill, line: t.line })}
            >
              {t.sw.map((col, idx) => <span key={idx} style={{ background: col }} />)}
            </button>
          ))}
        </div>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="paintDrop" label={"Заливка\nфигуры"} chev disabled={none} onClick={toggle} />}>
          {(close) => <ColorGrid close={close} noneLabel="Нет заливки" onPick={(col) => sh.patch({ fill: col ?? "none" })} />}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="borders" label={"Контур\nфигуры"} chev disabled={none} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 232 }}>
              <ColorGrid close={close} noneLabel="Нет контура" onPick={(col) => sh.patch({ line: col ?? "none" })} />
              <MenuSep />
              <div className="px-2 pb-1 text-[12px] text-[#616161]">Толщина</div>
              {WEIGHTS.map((w) => <MenuItem key={w} label={`${w} пт`} checked={first?.lw === w} onClick={() => { close(); sh.patch({ lw: w }); }} />)}
              <MenuSep />
              {[["solid", "Сплошная"], ["dash", "Штриховая"], ["dot", "Пунктирная"]].map(([v, l]) => <MenuItem key={v} label={l} checked={first?.dash === v} onClick={() => { close(); sh.patch({ dash: v }); }} />)}
              <MenuSep />
              {[["none", "Без стрелки"], ["triangle", "Стрелка"], ["open", "Открытая стрелка"], ["oval", "Овал"], ["diamond", "Ромб"]].map(([v, l]) => <MenuItem key={v} label={"Конец: " + l} checked={first?.tail === v} onClick={() => { close(); sh.patch({ tail: v }); }} />)}
              {[["none", "Без стрелки"], ["triangle", "Стрелка"]].map(([v, l]) => <MenuItem key={"h" + v} label={"Начало: " + l} checked={first?.head === v} onClick={() => { close(); sh.patch({ head: v }); }} />)}
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="cube3d" label={"Эффекты\nфигуры"} chev disabled={none} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 280 }}>
              <MenuItem icon="shadow" label="Тень" checked={!!first?.shadow} onClick={() => { close(); sh.patch({ shadow: !first?.shadow }); }} />
              <MenuSep />
              <div className="px-2 pb-1 text-[12px] text-[#616161]">Прозрачность</div>
              <div className="flex gap-1 px-2 pb-1.5 flex-wrap">
                {[100, 85, 70, 50, 30].map((op) => (
                  <button
                    key={op}
                    type="button"
                    className={"px-2 py-0.5 text-[11px] rounded border cursor-pointer " + (first?.opacity === op ? "border-[#0f6cbd] bg-[#e5f1fb] font-semibold" : "border-[#d4d4d4] bg-white hover:bg-[#f2f2f2]")}
                    onClick={() => { close(); sh.patch({ opacity: op }); }}
                  >
                    {op}%
                  </button>
                ))}
              </div>
              <MenuSep />
              <div className="px-2 pb-1 text-[12px] text-[#616161]">Поворот объёмной фигуры</div>
              {D3_PRESETS.map((p) => <MenuItem key={p.name} icon="cube3d" label={p.name} onClick={() => { close(); sh.patch({ d3: { ...(first?.d3 ?? DEFAULT_D3), rx: p.rx, ry: p.ry, rz: p.rz, persp: p.persp, depth: first?.d3?.depth || (p.rx || p.ry ? 30 : 0) } }); }} />)}
              <MenuSep />
              <MenuItem icon="cube3d" label="Параметры объёмной фигуры…" onClick={() => { close(); d3Dialog(); }} />
              <MenuItem icon="close" label="Сбросить эффекты" disabled={!first?.shadow && !first?.d3 && first?.opacity === 100} onClick={() => { close(); sh.patch({ shadow: false, opacity: 100, d3: undefined }); }} />
              <div className="px-2 pt-1 pb-2 text-[11px] text-[#616161]">В файл записываются настоящие DrawingML scene3d / sp3d; окончательный рендер выполняет Word или LibreOffice.</div>
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="wordart" label={"Эффекты\nтекста"} chev disabled={none} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 250, maxHeight: 340, overflowY: "auto" }}>
              <div className="px-2 pb-1 text-[12px] text-[#616161]">Преобразование WordArt</div>
              {TX_WARP_OPTIONS.map(([v, l]) => (
                <MenuItem
                  key={v || "none"}
                  label={v && TX_WARP_RENDER_MODE[v] === "envelope-approx" ? `${l} (прибл.)` : l}
                  checked={(first?.txWarp ?? "") === v}
                  onClick={() => {
                    close();
                    const next = v || undefined;
                    sh.patch({ txWarp: next, txWarpAdj: next ? first?.txWarpAdj : undefined, ...(next ? { fromWordArt: true } : {}) });
                  }}
                />
              ))}
              <MenuSep />
              <MenuItem label="Сбросить преобразование" disabled={!first?.txWarp && !first?.fromWordArt} onClick={() => { close(); sh.patch({ txWarp: undefined, txWarpAdj: undefined, fromWordArt: undefined }); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Упорядочение">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="wrap" label={"Обтекание\nтекстом"} chev disabled={none} onClick={toggle} />}>
          {(close) => <div style={{ width: 210 }}>{WRAPS.map(([w, l]) => <MenuItem key={w} label={l} checked={first?.wrap === w} onClick={() => { close(); sh.setWrap(w); }} />)}</div>}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="bringFront" label={"Порядок"} chev disabled={none} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 210 }}>
              <MenuItem icon="bringFront" label="На передний план" onClick={() => { close(); sh.order("front"); }} />
              <MenuItem icon="bringFront" label="Переместить вперёд" onClick={() => { close(); sh.order("forward"); }} />
              <MenuItem icon="sendBack" label="На задний план" onClick={() => { close(); sh.order("back"); }} />
              <MenuItem icon="sendBack" label="Переместить назад" onClick={() => { close(); sh.order("backward"); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="alignObjs" label="Выровнять" chev disabled={none} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              {([["left", "По левому краю"], ["center", "По центру"], ["right", "По правому краю"], ["top", "По верхнему краю"], ["middle", "По середине"], ["bottom", "По нижнему краю"]] as const).map(([k, l]) => <MenuItem key={k} label={l} onClick={() => { close(); sh.align(k); }} />)}
              <MenuSep />
              <MenuItem label="Распределить по горизонтали" disabled={sh.sel.length < 3} onClick={() => { close(); sh.align("hdist"); }} />
              <MenuItem label="Распределить по вертикали" disabled={sh.sel.length < 3} onClick={() => { close(); sh.align("vdist"); }} />
            </div>
          )}
        </Pop>
        <Big icon="group" label="Группировать" disabled={sh.sel.length < 2} onClick={sh.group} />
        <Big icon="ungroup" label={"Разгруппи-\nровать"} disabled={!isGroup} onClick={sh.ungroup} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="rotate90" label="Повернуть" chev disabled={none} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              <MenuItem icon="rotate90" label="Повернуть вправо на 90°" onClick={() => { close(); sh.rotate(90); }} />
              <MenuItem icon="rotate90" label="Повернуть влево на 90°" onClick={() => { close(); sh.rotate(-90); }} />
              <MenuItem icon="flip" label="Отразить сверху вниз" onClick={() => { close(); sh.flip("v"); }} />
              <MenuItem icon="flip" label="Отразить слева направо" onClick={() => { close(); sh.flip("h"); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Размер и правка" launcher onLauncher={sizeDlg}>
        <Big icon="move" label={"Размер и\nположение"} disabled={none} onClick={sizeDlg} />
        <Big icon="settings" label={"Формат\nобъекта"} active={c.formatPane} onClick={() => c.setFormatPane(!c.formatPane)} />
        <Big icon="copyDoc" label="Дублировать" disabled={none} onClick={sh.duplicate} />
        <Big icon="info" label={"Замещающий\nтекст"} disabled={none} onClick={() => c.ask("Замещающий текст", [{ key: "a", label: first ? shapeName(first.prst) : "", value: first?.alt }]).then((r) => r && sh.patch({ alt: r.a }))} />
        <Big icon="trash" label="Удалить" disabled={none} onClick={sh.remove} />
      </Group>
    </>
  );
}

/* ============ equation editor ============ */
function TemplateGlyph({ tex, show }: { tex: string; show: string }) {
  if (tex === "\\vec{v}") {
    return (
      <span className="eq-glyph eq-glyph-accent" aria-hidden="true">
        <svg viewBox="0 0 18 8" width="14" height="6" className="eq-glyph-svg">
          <path d="M1.5 4.8h14M11.2 1.6L15.5 4.8l-4.3 3.2" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="eq-glyph-base">v</span>
      </span>
    );
  }
  if (tex === "\\hat{x}") {
    return (
      <span className="eq-glyph eq-glyph-accent" aria-hidden="true">
        <svg viewBox="0 0 16 7" width="12" height="5" className="eq-glyph-svg">
          <path d="M2 5.4L8 1.4l6 4" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="eq-glyph-base">x</span>
      </span>
    );
  }
  if (tex === "\\overline{x}") {
    return (
      <span className="eq-glyph eq-glyph-accent" aria-hidden="true">
        <svg viewBox="0 0 16 6" width="12" height="4" className="eq-glyph-svg">
          <path d="M1.5 3h13" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
        </svg>
        <span className="eq-glyph-base">x</span>
      </span>
    );
  }
  if (tex.startsWith("\\begin{cases}")) {
    return (
      <span className="eq-glyph" aria-hidden="true">
        <svg viewBox="0 0 18 20" width="14" height="16" style={{ display: "block" }}>
          <path d="M8.5 2C6 2 5.5 3.5 5.5 6v1.8C5.5 9 4.7 9.8 3 10c1.7.2 2.5 1 2.5 2.2V14c0 2.5.5 4 3 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.5 6.5h4.5M10.5 13.5h4.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.72" />
        </svg>
      </span>
    );
  }
  if (tex === "\\binom{n}{k}") {
    return (
      <span className="eq-glyph eq-glyph-frac" aria-hidden="true">
        <span className="eq-glyph-paren">(</span>
        <span className="eq-glyph-stack"><span>n</span><span>k</span></span>
        <span className="eq-glyph-paren">)</span>
      </span>
    );
  }
  if (tex === "x_{i}") {
    return <span className="eq-glyph">x<sub>i</sub></span>;
  }
  if (tex === "x_{i}^{2}") {
    return <span className="eq-glyph eq-glyph-subsup">x<span className="eq-subsup"><span>2</span><span>i</span></span></span>;
  }
  if (tex === "\\sqrt[n]{x}") {
    return <span className="eq-glyph"><sup>n</sup>√x</span>;
  }
  return <>{show}</>;
}

export function EquationDialog({ init, onCancel, onOk }: { init: { src: string; fmt: MathFormat | "auto"; display: boolean; editing: boolean }; onCancel: () => void; onOk: (src: string, fmt: MathFormat | "auto", display: boolean) => void }) {
  const uiLang = useUiLang();
  const [src, setSrc] = useState(init.src);
  const [fmt, setFmt] = useState<MathFormat | "auto">(init.fmt);
  const [display, setDisplay] = useState(init.display);
  const ref = useMemo(() => ({ el: null as HTMLTextAreaElement | null }), []);
  const eff: MathFormat = fmt === "auto" ? guessFormat(src) : fmt;
  const prev = useMemo(() => {
    try { const ast = parseMath(src, eff); const omml = toOMML(ast); return { html: src.trim() ? mathMLDoc(ast, true) : "", err: "", omml }; } catch (e) { return { html: "", err: String(e), omml: "" }; }
  }, [src, eff]);
  useEffect(() => { ref.el?.focus(); ref.el?.setSelectionRange(src.length, src.length); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const insert = (tex: string) => {
    const t = ref.el; const a = t?.selectionStart ?? src.length, b = t?.selectionEnd ?? src.length;
    setFmt("latex"); setSrc(src.slice(0, a) + tex + src.slice(b));
    setTimeout(() => { t?.focus(); t?.setSelectionRange(a + tex.length, a + tex.length); }, 0);
  };
  return (
    <div className="modal-bg" onMouseDown={onCancel}>
      <form className="modal eq-dlg" role="dialog" aria-modal="true" aria-label="Уравнение" onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (src.trim()) onOk(src, fmt, display); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
        <div className="modal-h"><span>{init.editing ? "Изменить уравнение" : "Вставить уравнение"}</span><button type="button" className="x" onClick={onCancel} aria-label="Закрыть"><Icon name="close" size={16} /></button></div>
        <div className="modal-b">
          <div className="eq-tpl" dir="ltr">
            {TEMPLATES.map((t) => (
              <button type="button" key={t.name} className="eq-btn" title={t.name} aria-label={t.name} onClick={() => insert(t.tex)}>
                <TemplateGlyph tex={t.tex} show={t.show} />
              </button>
            ))}
          </div>
          <div className="eq-row">
            <label>Запись:&nbsp;
              <select value={fmt} onChange={(e) => setFmt(e.target.value as MathFormat | "auto")}>
                <option value="auto">Автоопределение</option><option value="latex">LaTeX</option><option value="linear">Линейная (UnicodeMath)</option>
              </select>
            </label>
            <label><input type="checkbox" checked={display} onChange={(e) => setDisplay(e.target.checked)} /> Отдельной строкой</label>
            <select value="" onChange={(e) => { const p = PRESETS[+e.target.value]; if (p) { setFmt("latex"); setSrc(p.tex); } }} aria-label="Готовые формулы">
              <option value="">Готовые формулы…</option>{PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
            </select>
          </div>
          <textarea dir="ltr" ref={(el) => { ref.el = el; }} className="eq-src" rows={3} spellCheck={false} value={src} placeholder={"Например: \\frac{a+b}{2}, x^2, \\sqrt{x}, \\sum_{i=1}^{n} i  или линейно: (a+b)/2, √(x+1), ∑_(i=1)^n i"} onChange={(e) => setSrc(e.target.value)} />
          <div className="eq-prev" dir="ltr" aria-label="Предварительный просмотр">{prev.err ? <span className="text-red-600">{prev.err}</span> : prev.html ? <span dangerouslySetInnerHTML={{ __html: prev.html }} /> : <span className="text-[#888]">Предпросмотр</span>}</div>
          <div className="text-[11px] text-[#616161] mt-1">В документ записывается структура формулы (Office Math, <bdi dir="ltr"><code dir="ltr">&lt;m:oMath&gt;</code></bdi>), а не строка текста. Греческие буквы: <bdi dir="ltr"><code dir="ltr">\alpha, \beta</code></bdi> …; операторы: <bdi dir="ltr"><code dir="ltr">\le, \ne, \to, \infty</code></bdi>.</div>
        </div>
        <div className="modal-f"><button type="button" className="btn" onClick={onCancel}>Отмена</button><button type="submit" className="btn primary" disabled={!src.trim()}>{init.editing ? "Применить" : INSERT_VERB[uiLang]}</button></div>
      </form>
    </div>
  );
}
