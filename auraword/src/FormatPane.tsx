/* Unified Fluent Format Pane for AuraWord.
 * Adapts to the active selection:
 *  - SmartArt (explicit switcher: whole diagram vs selected shape(s))
 *  - Drawing shapes / lines / text boxes (.aw-shape)
 *  - Embedded images (<img>)
 *  - Tables (<table> / <td> / <th> at caret)
 *  - Empty / opaque embedded object hint
 * Every control mutates real document state and participates in Undo/Redo. */
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { CM, type AppCtx } from "./types";
import { FONTS, SIZES } from "./useEditor";
import {
  COLOR_SCHEMES, SA_STYLES, SHAPE_FILLS, WORDART, findNode, type ArrowEnd, type GradStop, type PatternSpec, type SANode,
} from "./smartart/model";
import { DASHES } from "./smartart/render";
import { SHAPE_KINDS, pickImage } from "./smartart/ui";
import {
  addPreset, deleteCustomColorSet, deletePreset, getFormatPainter, loadCustomColorSets, loadPresets,
  saveCustomColorSet, setFormatPainter, subscribeFormatPainter, togglePresetFav,
  type CustomColorSet, type FormatStylePreset,
} from "./smartart/presets";
import { DEFAULT_D3, LIGHTS, MATERIALS, TX_WARP_OPTIONS, TX_WARP_RENDER_MODE, getTxWarpAdjNum, readShape, setTxWarpAdjNum, txWarpAdjSpec, type Wrap } from "./shapes/model";
import { shapeName } from "./shapes/geometry";
import { formatGlyphs } from "./ui";
import { tr, useUiLang } from "./i18n";

const ARROW_OPTS: [ArrowEnd, string][] = [
  ["none", "Нет"],
  ["triangle", "Стрелка"],
  ["open", "Открытая"],
  ["oval", "Овал"],
  ["diamond", "Ромб"],
];
const PATTERN_OPTS: [PatternSpec["kind"], string][] = [
  ["hatch", "Линии"],
  ["diag", "Диагональ"],
  ["cross", "Косая сетка"],
  ["grid", "Клетка"],
  ["dots", "Точки"],
];
const SHAPE_WRAPS: [Wrap, string][] = [
  ["inline", "В тексте"],
  ["left", "Слева"],
  ["right", "Справа"],
  ["front", "Перед текстом"],
  ["behind", "За текстом"],
];

function Section({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="fp-sec">
      <button type="button" className="fp-sec-h" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name={open ? "chevD" : "chevR"} size={11} color="#616161" />
        <span>{title}</span>
      </button>
      {open && <div className="fp-sec-b">{children}</div>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fp-row">
      <span className="fp-lbl">{label}</span>
      <div className="fp-ctl">{children}</div>
    </div>
  );
}

function ColorSwatchRow({ value, onPick, allowNone = true }: { value?: string | null; onPick: (c: string | null) => void; allowNone?: boolean }) {
  const cur = value && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : "#0f6cbd";
  return (
    <div className="fp-color-ctl">
      <input type="color" className="fp-clr" value={cur} onChange={(e) => onPick(e.target.value)} title="Выбрать произвольный цвет" />
      <span className="fp-clr-hex">{value === null ? "Нет" : value || "Авто"}</span>
      {allowNone && <button type="button" className="fp-mini-btn" onClick={() => onPick(null)}>Нет</button>}
    </div>
  );
}

function activeTableAndCell(ed: AppCtx["ed"]): { tbl: HTMLTableElement; cell: HTMLTableCellElement | null } | null {
  const root = ed.ref.current;
  const sel = window.getSelection();
  if (!root || !sel?.anchorNode || !root.contains(sel.anchorNode)) return null;
  const el = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as HTMLElement);
  const cell = el?.closest<HTMLTableCellElement>("td,th") ?? null;
  const tbl = cell?.closest<HTMLTableElement>("table") ?? el?.closest<HTMLTableElement>("table") ?? null;
  return tbl && root.contains(tbl) ? { tbl, cell } : null;
}

function rgbToHex(rgb: string): string {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb);
  if (!m) return /^#/.test(rgb) ? rgb : "#000000";
  return "#" + [m[1], m[2], m[3]].map((x) => Math.max(0, Math.min(255, +x)).toString(16).padStart(2, "0")).join("");
}

export function FormatPane({ c }: { c: AppCtx }) {
  const [hasPainter, setHasPainter] = useState(!!getFormatPainter());
  const [, bumpUI] = useState(0);
  useEffect(() => subscribeFormatPainter(() => setHasPainter(!!getFormatPainter())), []);
  if (!c.formatPane) return null;

  const hasSA = !!c.sa.el && !!c.sa.model;
  const hasShape = c.sh.sel.length > 0 && c.sh.sel[0]?.isConnected;
  const hasImg = !!c.selImg && c.selImg.isConnected && !hasSA && !hasShape;
  const tblInfo = !hasSA && !hasShape && !hasImg ? activeTableAndCell(c.ed) : null;

  let subtitle = "Нет выбранного объекта";
  if (hasSA) subtitle = c.sa.selNode ? (c.sa.multi.length ? `SmartArt: фигуры (${c.sa.multi.length + 1})` : "SmartArt: фигура") : "SmartArt: весь рисунок";
  else if (hasShape) subtitle = `Фигура: ${shapeName(readShape(c.sh.sel[0]).prst)}`;
  else if (hasImg) subtitle = "Рисунок";
  else if (tblInfo) subtitle = "Таблица";

  return (
    <aside className="pane pane-right fmt-pane no-print" role="complementary" aria-label="Формат объекта">
      <div className="pane-head">
        <div>
          <b>Формат</b>
          <div className="fp-sub">{subtitle}</div>
        </div>
        <button type="button" className="x" title="Закрыть панель формата" aria-label="Закрыть панель формата" onClick={() => c.setFormatPane(false)}>
          <Icon name="close" size={14} />
        </button>
      </div>
      <div className="pane-body fp-body">
        {hasSA && <SmartArtFormatBody c={c} hasPainter={hasPainter} />}
        {!hasSA && hasShape && <ShapeFormatBody c={c} hasPainter={hasPainter} onChange={() => bumpUI((x) => x + 1)} />}
        {hasImg && <ImageFormatBody c={c} onChange={() => bumpUI((x) => x + 1)} />}
        {tblInfo && <TableFormatBody c={c} tbl={tblInfo.tbl} cell={tblInfo.cell} onChange={() => bumpUI((x) => x + 1)} />}
        {!hasSA && !hasShape && !hasImg && !tblInfo && (
          <div className="fp-empty">
            <p>Выберите объект в документе, чтобы настроить его оформление:</p>
            <ul>
              <li>рисунок SmartArt или отдельную фигуру;</li>
              <li>обычную фигуру, линию или надпись;</li>
              <li>изображение;</li>
              <li>ячейку таблицы.</li>
            </ul>
            <p className="fp-note">Для нераспознанных встроенных объектов (диаграммы Word, OLE и т. д.) исходный XML сохраняется без изменений.</p>
          </div>
        )}
      </div>
    </aside>
  );
}

/* ================= 1. SmartArt Format ================= */
function SmartArtFormatBody({ c, hasPainter }: { c: AppCtx; hasPainter: boolean }) {
  const uiLang = useUiLang();
  const fg = formatGlyphs(uiLang);
  const sa = c.sa, m = sa.model!;
  const [presets, setPresets] = useState<FormatStylePreset[]>(() => loadPresets());
  const [favOnly, setFavOnly] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [colorSets, setColorSets] = useState<CustomColorSet[]>(() => loadCustomColorSets());
  const [csName, setCsName] = useState("");

  const hasSel = !!sa.selNode;
  const selNode: SANode | null = hasSel ? findNode(m.nodes, sa.selNode!) : null;
  const refNode: SANode | null = selNode ?? m.nodes[0] ?? null;
  const fx = refNode?.fx ?? {};
  const tx = refNode?.tx ?? {};
  const geom = refNode?.geom ?? {};
  const cs = m.connStyle ?? {};
  const imgSpec = refNode?.imgSpec ?? {};

  const grad = refNode?.grad ?? { a: "#0f6cbd", b: "#7fc4e0", angle: 90, type: "linear" as const };
  const stops: GradStop[] = grad.stops && grad.stops.length >= 2
    ? grad.stops
    : [{ offset: 0, color: grad.a }, { offset: 1, color: grad.b }];

  const updateGrad = (next: Partial<typeof grad>, nextStops?: GradStop[]) => {
    const st = nextStops ?? stops;
    sa.patchNodes({
      grad: {
        a: st[0]?.color ?? grad.a,
        b: st[st.length - 1]?.color ?? grad.b,
        angle: next.angle ?? grad.angle,
        type: next.type ?? grad.type ?? "linear",
        stops: st,
      },
    });
  };

  const shownPresets = favOnly ? presets.filter((p) => p.favorite) : presets;

  return (
    <div>
      {/* Target scope switcher */}
      <div className="fp-scope" role="group" aria-label="Область применения">
        <button type="button" className={!hasSel ? "on" : ""} onClick={() => sa.selectNode(null)}>Весь рисунок</button>
        <button type="button" className={hasSel ? "on" : ""} onClick={() => { if (!hasSel && m.nodes[0]) sa.selectNode(m.nodes[0].id); }}>
          {sa.multi.length ? `Фигуры (${sa.multi.length + 1})` : "Выбранная фигура"}
        </button>
      </div>

      {/* Format Painter & Reset */}
      <div className="fp-actions-bar">
        <button type="button" className="btn fp-btn" onClick={sa.copyFormat} title="Скопировать формат">Копировать формат</button>
        <button type="button" className="btn fp-btn" disabled={!hasPainter} onClick={sa.applyFormat} title="Применить скопированный формат">Применить</button>
      </div>

      {/* Styles & Presets */}
      <Section title="Стили, пресеты и палитры" defaultOpen={!hasSel}>
        <Row label="Палитра">
          <select className="fp-sel" value={m.colors} onChange={(e) => sa.setColors(e.target.value)}>
            {COLOR_SCHEMES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Row>
        <Row label="Стиль">
          <select className="fp-sel" value={m.style} onChange={(e) => sa.setStyle(e.target.value)}>
            {SA_STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Row>
        <div className="fp-subhead">
          <span>Сохранённые пресеты</span>
          <label className="fp-chk"><input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> Избранные</label>
        </div>
        <div className="fp-preset-list">
          {shownPresets.map((p) => (
            <div key={p.id} className="fp-preset-row">
              <button type="button" className="fp-preset-apply" onClick={() => sa.applyPreset(p)} title="Применить пресет">
                <span className="fp-preset-dot" style={{ background: p.grad ? `linear-gradient(135deg, ${p.grad.a}, ${p.grad.b})` : p.fill ?? "#fff", borderColor: p.line ?? "#c8c8c8" }} />
                <span>{p.name}</span>
              </button>
              <button type="button" className={"fp-ico-btn" + (p.favorite ? " fav" : "")} title="Избранное" onClick={() => setPresets(togglePresetFav(p.id))}>★</button>
              <button type="button" className="fp-ico-btn" title="Удалить пресет" onClick={() => setPresets(deletePreset(p.id))}>×</button>
            </div>
          ))}
          {!shownPresets.length && <div className="fp-note">Нет пресетов по выбранному фильтру.</div>}
        </div>
        <div className="fp-inline-form">
          <input className="inp fp-inp" placeholder="Имя пресета…" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
          <button type="button" className="btn fp-btn" onClick={() => {
            const snap = sa.currentStyleSnapshot(presetName.trim() || `Стиль ${presets.length + 1}`);
            if (!snap) return;
            const { id: _id, ...rest } = snap; void _id;
            setPresets(addPreset(rest));
            setPresetName("");
            c.toast("Пресет сохранён");
          }}>Сохранить</button>
        </div>

        <div className="fp-subhead"><span>Мои цветовые наборы</span></div>
        {colorSets.map((csItem) => (
          <div key={csItem.id} className="fp-preset-row">
            <span className="fp-swatches-mini">
              {csItem.colors.map((cl, idx) => (
                <button key={idx} type="button" className="fp-sw" style={{ background: cl }} title={cl} onClick={() => sa.patchNodes({ fill: cl, grad: null, pattern: null })} />
              ))}
            </span>
            <span className="fp-note" style={{ flex: 1, margin: 0 }}>{csItem.name}</span>
            <button type="button" className="fp-ico-btn" title="Удалить набор" onClick={() => setColorSets(deleteCustomColorSet(csItem.id))}>×</button>
          </div>
        ))}
        <div className="fp-inline-form">
          <input className="inp fp-inp" placeholder="Название набора…" value={csName} onChange={(e) => setCsName(e.target.value)} />
          <button type="button" className="btn fp-btn" onClick={() => {
            const clr = refNode?.fill || "#0f6cbd";
            setColorSets(saveCustomColorSet(csName.trim() || "Набор", [clr, "#156082", "#e97132", "#196b24"]));
            setCsName("");
          }}>+ Набор</button>
        </div>
        <div className="fp-actions-bar" style={{ marginTop: 6 }}>
          <button type="button" className="btn fp-btn" disabled={!hasSel} onClick={sa.resetShape}>Сброс фигуры</button>
          <button type="button" className="btn fp-btn" onClick={sa.reset}>Сброс рисунка</button>
        </div>
      </Section>

      {/* Fill */}
      <Section title="Заливка" defaultOpen>
        <div className="fp-swatches">
          {SHAPE_FILLS.map((cl) => (
            <button key={cl} type="button" className="fp-sw" style={{ background: cl }} title={cl} onClick={() => sa.patchNodes({ fill: cl, grad: null, pattern: null })} />
          ))}
        </div>
        <Row label="Цвет заливки">
          <ColorSwatchRow value={refNode?.fill} onPick={(cl) => sa.patchNodes({ fill: cl, grad: null, pattern: null })} />
        </Row>
        <Row label="Прозрачность">
          <input type="range" min={0} max={100} value={Math.round((1 - (refNode?.alpha ?? 1)) * 100)} onChange={(e) => sa.patchNodes({ alpha: +e.target.value ? 1 - +e.target.value / 100 : null })} />
          <span className="fp-val">{Math.round((1 - (refNode?.alpha ?? 1)) * 100)}%</span>
        </Row>
        <div className="fp-subhead">
          <span>Градиент</span>
          <button type="button" className="fp-mini-btn" onClick={() => sa.patchNodes({ grad: refNode?.grad ? null : { a: "#0f6cbd", b: "#7fc4e0", angle: 90, type: "linear", stops: [{ offset: 0, color: "#0f6cbd" }, { offset: 1, color: "#7fc4e0" }] } })}>
            {refNode?.grad ? "Убрать" : "Включить"}
          </button>
        </div>
        {refNode?.grad && (
          <div className="fp-group-box">
            <Row label="Тип">
              <select className="fp-sel" value={grad.type ?? "linear"} onChange={(e) => updateGrad({ type: e.target.value as "linear" | "radial" })}>
                <option value="linear">Линейный</option>
                <option value="radial">Радиальный</option>
              </select>
            </Row>
            {(grad.type ?? "linear") === "linear" && (
              <Row label="Угол">
                <input type="range" min={0} max={360} value={grad.angle} onChange={(e) => updateGrad({ angle: +e.target.value })} />
                <span className="fp-val">{Math.round(grad.angle)}°</span>
              </Row>
            )}
            {stops.map((st, idx) => (
              <div key={idx} className="fp-stop-row">
                <input type="color" className="fp-clr" value={st.color} onChange={(e) => {
                  const next = stops.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x));
                  updateGrad({}, next);
                }} />
                <input type="range" min={0} max={100} value={Math.round(st.offset * 100)} onChange={(e) => {
                  const next = stops.map((x, i) => (i === idx ? { ...x, offset: +e.target.value / 100 } : x));
                  updateGrad({}, next);
                }} />
                <span className="fp-val">{Math.round(st.offset * 100)}%</span>
                {stops.length > 2 && (
                  <button type="button" className="fp-ico-btn" onClick={() => updateGrad({}, stops.filter((_, i) => i !== idx))}>×</button>
                )}
              </div>
            ))}
            {stops.length < 5 && (
              <button type="button" className="fp-mini-btn" onClick={() => updateGrad({}, [...stops, { offset: 0.5, color: "#ffc000" }].sort((a, b) => a.offset - b.offset))}>+ Точка градиента</button>
            )}
          </div>
        )}
        <div className="fp-subhead">
          <span>Узор</span>
          <button type="button" className="fp-mini-btn" onClick={() => sa.patchNodes({ pattern: refNode?.pattern ? null : { kind: "diag", fg: "#0f6cbd", bg: "#f3f6fa" } })}>
            {refNode?.pattern ? "Убрать" : "Включить"}
          </button>
        </div>
        {refNode?.pattern && (
          <div className="fp-group-box">
            <Row label="Вид">
              <select className="fp-sel" value={refNode.pattern.kind} onChange={(e) => sa.patchNodes({ pattern: { ...refNode.pattern!, kind: e.target.value as PatternSpec["kind"] } })}>
                {PATTERN_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Row>
            <Row label="Штрих">
              <ColorSwatchRow allowNone={false} value={refNode.pattern.fg} onPick={(cl) => cl && sa.patchNodes({ pattern: { ...refNode.pattern!, fg: cl } })} />
            </Row>
            <Row label="Фон">
              <ColorSwatchRow value={refNode.pattern.bg ?? null} onPick={(cl) => sa.patchNodes({ pattern: { ...refNode.pattern!, bg: cl ?? undefined } })} />
            </Row>
          </div>
        )}
      </Section>

      {/* Stroke & Independent Connectors */}
      <Section title="Контур и соединители">
        <Row label="Цвет линии">
          <ColorSwatchRow value={refNode?.line} onPick={(cl) => sa.patchNodes({ line: cl })} />
        </Row>
        <Row label="Прозрачн.">
          <input type="range" min={0} max={100} value={Math.round((1 - (refNode?.lineAlpha ?? 1)) * 100)} onChange={(e) => sa.patchNodes({ lineAlpha: +e.target.value ? 1 - +e.target.value / 100 : null })} />
          <span className="fp-val">{Math.round((1 - (refNode?.lineAlpha ?? 1)) * 100)}%</span>
        </Row>
        <Row label="Толщина">
          <input type="number" className="inp fp-num" min={0} max={16} step={0.25} value={+(Math.round((refNode?.lineW ?? 1.5) * 0.75 * 100) / 100)} onChange={(e) => sa.patchNodes({ lineW: Math.max(0, +e.target.value) / 0.75 })} />
          <span className="fp-val">пт</span>
        </Row>
        <Row label="Тип линии">
          <select className="fp-sel" value={refNode?.dash ?? "solid"} onChange={(e) => sa.patchNodes({ dash: e.target.value === "solid" ? null : e.target.value })}>
            {DASHES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
        <Row label="Начало">
          <select className="fp-sel" value={refNode?.headEnd ?? "none"} onChange={(e) => sa.patchNodes({ headEnd: e.target.value as ArrowEnd })}>
            {ARROW_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
        <Row label="Конец">
          <select className="fp-sel" value={refNode?.tailEnd ?? "none"} onChange={(e) => sa.patchNodes({ tailEnd: e.target.value as ArrowEnd })}>
            {ARROW_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
        <div className="fp-subhead">
          <span>Линии и стрелки схемы</span>
          {m.connStyle && <button type="button" className="fp-mini-btn" onClick={() => sa.setConnStyle(null)}>Сброс</button>}
        </div>
        <Row label="Цвет">
          <ColorSwatchRow value={cs.line} onPick={(cl) => sa.setConnStyle({ line: cl })} />
        </Row>
        <Row label="Толщина">
          <input type="number" className="inp fp-num" min={0.5} max={12} step={0.25} value={+(Math.round((cs.lineW ?? 1.75) * 0.75 * 100) / 100)} onChange={(e) => sa.setConnStyle({ lineW: Math.max(0.5, +e.target.value) / 0.75 })} />
          <span className="fp-val">пт</span>
        </Row>
        <Row label="Штрих">
          <select className="fp-sel" value={cs.dash ?? "solid"} onChange={(e) => sa.setConnStyle({ dash: e.target.value === "solid" ? undefined : e.target.value })}>
            {DASHES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
        <Row label="Начало">
          <select className="fp-sel" value={cs.headEnd ?? "none"} onChange={(e) => sa.setConnStyle({ headEnd: e.target.value === "none" ? undefined : (e.target.value as ArrowEnd) })}>
            {ARROW_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
        <Row label="Конец">
          <select className="fp-sel" value={cs.tailEnd ?? "none"} onChange={(e) => sa.setConnStyle({ tailEnd: e.target.value === "none" ? undefined : (e.target.value as ArrowEnd) })}>
            {ARROW_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
      </Section>

      {/* Effects & 3D */}
      <Section title="Эффекты и 3D">
        <Row label="Тень">
          <select className="fp-sel" value={fx.shadow ?? ""} onChange={(e) => sa.patchNodes({ fx: { shadow: (e.target.value || undefined) as "outer" | "inner" | undefined } })}>
            <option value="">Нет</option>
            <option value="outer">Внешняя</option>
            <option value="inner">Внутренняя</option>
          </select>
        </Row>
        {fx.shadow === "outer" && (
          <div className="fp-group-box">
            <Row label="Цвет тени"><ColorSwatchRow allowNone={false} value={fx.shadowColor ?? "#000000"} onPick={(cl) => cl && sa.patchNodes({ fx: { shadowColor: cl } })} /></Row>
            <Row label="Размытие"><input type="range" min={0} max={20} value={fx.shadowBlur ?? 3} onChange={(e) => sa.patchNodes({ fx: { shadowBlur: +e.target.value } })} /><span className="fp-val">{fx.shadowBlur ?? 3}</span></Row>
            <Row label="Смещение"><input type="range" min={0} max={24} value={fx.shadowDist ?? 4} onChange={(e) => sa.patchNodes({ fx: { shadowDist: +e.target.value } })} /><span className="fp-val">{fx.shadowDist ?? 4}</span></Row>
            <Row label="Угол"><input type="range" min={0} max={360} value={fx.shadowAngle ?? 56} onChange={(e) => sa.patchNodes({ fx: { shadowAngle: +e.target.value } })} /><span className="fp-val">{fx.shadowAngle ?? 56}°</span></Row>
            <Row label="Непрозр."><input type="range" min={0} max={100} value={Math.round((fx.shadowAlpha ?? 0.38) * 100)} onChange={(e) => sa.patchNodes({ fx: { shadowAlpha: +e.target.value / 100 } })} /><span className="fp-val">{Math.round((fx.shadowAlpha ?? 0.38) * 100)}%</span></Row>
          </div>
        )}
        <Row label="Свечение">
          <ColorSwatchRow value={fx.glow ?? null} onPick={(cl) => sa.patchNodes({ fx: { glow: cl ?? undefined } })} />
        </Row>
        {fx.glow && (
          <div className="fp-group-box">
            <Row label="Размер"><input type="range" min={1} max={18} value={fx.glowSize ?? 5} onChange={(e) => sa.patchNodes({ fx: { glowSize: +e.target.value } })} /><span className="fp-val">{fx.glowSize ?? 5}</span></Row>
            <Row label="Непрозр."><input type="range" min={10} max={100} value={Math.round((fx.glowAlpha ?? 0.7) * 100)} onChange={(e) => sa.patchNodes({ fx: { glowAlpha: +e.target.value / 100 } })} /><span className="fp-val">{Math.round((fx.glowAlpha ?? 0.7) * 100)}%</span></Row>
          </div>
        )}
        <Row label="Сглажив.">
          <input type="range" min={0} max={12} step={0.5} value={fx.soft ?? 0} onChange={(e) => sa.patchNodes({ fx: { soft: +e.target.value || undefined } })} />
          <span className="fp-val">{fx.soft ?? 0}</span>
        </Row>
        <Row label="Рельеф">
          <select className="fp-sel" value={fx.bevel ?? ""} onChange={(e) => sa.patchNodes({ fx: { bevel: (e.target.value || undefined) as "soft" | "hard" | undefined } })}>
            <option value="">Нет</option>
            <option value="soft">Мягкий</option>
            <option value="hard">Жёсткий</option>
          </select>
        </Row>
        <Row label="Отражение">
          <label className="fp-chk"><input type="checkbox" checked={!!fx.reflection} onChange={(e) => sa.patchNodes({ fx: { reflection: e.target.checked || undefined } })} /> Вкл.</label>
          {fx.reflection && <input type="range" min={5} max={80} value={Math.round((fx.reflAlpha ?? 0.22) * 100)} onChange={(e) => sa.patchNodes({ fx: { reflAlpha: +e.target.value / 100 } })} />}
        </Row>
        <div className="fp-subhead"><span>Объём и 3D-поворот</span></div>
        <Row label="Глубина"><input type="range" min={0} max={18} value={fx.depth ?? 0} onChange={(e) => sa.patchNodes({ fx: { depth: +e.target.value || undefined } })} /><span className="fp-val">{fx.depth ?? 0}</span></Row>
        <Row label="Поворот X"><input type="range" min={-60} max={60} value={fx.rotX ?? 0} onChange={(e) => sa.patchNodes({ fx: { rotX: +e.target.value || undefined } })} /><span className="fp-val">{fx.rotX ?? 0}°</span></Row>
        <Row label="Поворот Y"><input type="range" min={-60} max={60} value={fx.rotY ?? 0} onChange={(e) => sa.patchNodes({ fx: { rotY: +e.target.value || undefined } })} /><span className="fp-val">{fx.rotY ?? 0}°</span></Row>
        <Row label="Поворот Z"><input type="range" min={-180} max={180} value={fx.rotZ ?? 0} onChange={(e) => sa.patchNodes({ fx: { rotZ: +e.target.value || undefined } })} /><span className="fp-val">{fx.rotZ ?? 0}°</span></Row>
        <div className="fp-actions-bar" style={{ marginTop: 4 }}>
          <button type="button" className="btn fp-btn" onClick={sa.clearEffects}>Убрать эффекты</button>
        </div>
      </Section>

      {/* Geometry */}
      <Section title="Геометрия и позиция">
        <Row label="Форма">
          <select className="fp-sel" value={refNode?.shape ?? ""} onChange={(e) => sa.patchNodes({ shape: e.target.value || undefined })}>
            <option value="">По макету</option>
            {SHAPE_KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </Row>
        <div className="fp-grid2">
          <label>dX<input type="number" className="inp fp-num" value={geom.dx ?? 0} onChange={(e) => sa.patchNodes({ geom: { dx: +e.target.value || undefined } })} /></label>
          <label>dY<input type="number" className="inp fp-num" value={geom.dy ?? 0} onChange={(e) => sa.patchNodes({ geom: { dy: +e.target.value || undefined } })} /></label>
          <label>dW<input type="number" className="inp fp-num" value={geom.dw ?? 0} onChange={(e) => sa.patchNodes({ geom: { dw: +e.target.value || undefined } })} /></label>
          <label>dH<input type="number" className="inp fp-num" value={geom.dh ?? 0} onChange={(e) => sa.patchNodes({ geom: { dh: +e.target.value || undefined } })} /></label>
          <label>Угол °<input type="number" className="inp fp-num" value={geom.rot ?? 0} onChange={(e) => sa.patchNodes({ geom: { rot: +e.target.value || undefined } })} /></label>
          <label>Слой Z<input type="number" className="inp fp-num" value={geom.z ?? 0} onChange={(e) => sa.patchNodes({ geom: { z: +e.target.value || undefined } })} /></label>
          <label>Отступ<input type="number" className="inp fp-num" min={0} max={40} value={geom.pad ?? 0} onChange={(e) => sa.patchNodes({ geom: { pad: +e.target.value || undefined } })} /></label>
        </div>
        <div className="fp-actions-bar" style={{ marginTop: 4 }}>
          <button type="button" className="btn fp-btn" onClick={sa.resetGeom}>Сбросить смещение</button>
        </div>
      </Section>

      {/* Text & WordArt */}
      <Section title="Текст и WordArt">
        <Row label="Шрифт">
          <select className="fp-sel" value={tx.font ?? ""} onChange={(e) => sa.patchNodes({ tx: { font: e.target.value || undefined } })}>
            <option value="">Авто (по теме)</option>
            {FONTS.map((f) => <option key={f.label} value={f.stack}>{f.label}</option>)}
          </select>
        </Row>
        <Row label="Размер">
          <select className="fp-sel" value={tx.size ? String(Math.round(tx.size * 0.75 * 2) / 2) : ""} onChange={(e) => sa.patchNodes({ tx: { size: e.target.value ? +e.target.value / 0.75 : undefined } })}>
            <option value="">Авто</option>
            {SIZES.map((s) => <option key={s} value={String(s)}>{s} пт</option>)}
          </select>
        </Row>
        <Row label="Цвет"><ColorSwatchRow value={tx.color ?? null} onPick={(cl) => sa.patchNodes({ tx: { color: cl ?? undefined, wa: undefined } })} /></Row>
        <Row label="Начертание">
          <div className="fp-btn-group">
            <button type="button" className={tx.bold ? "on" : ""} title={tr(uiLang, "Полужирный")} onClick={() => sa.patchNodes({ tx: { bold: !tx.bold } })}><b>{fg.bold}</b></button>
            <button type="button" className={tx.italic ? "on" : ""} title={tr(uiLang, "Курсив")} onClick={() => sa.patchNodes({ tx: { italic: !tx.italic } })}><i>{fg.italic}</i></button>
            <button type="button" className={tx.underline ? "on" : ""} title={tr(uiLang, "Подчеркнутый")} onClick={() => sa.patchNodes({ tx: { underline: !tx.underline } })}><u>{fg.underline}</u></button>
            <button type="button" className={tx.strike ? "on" : ""} title={tr(uiLang, "Зачеркнутый")} onClick={() => sa.patchNodes({ tx: { strike: !tx.strike } })}><s>S</s></button>
          </div>
        </Row>
        <Row label="Выравн.">
          <div className="fp-btn-group">
            <button type="button" className={(tx.ta ?? "c") === "l" ? "on" : ""} title={tr(uiLang, "По левому краю")} onClick={() => sa.patchNodes({ tx: { ta: "l" } })}>L</button>
            <button type="button" className={(tx.ta ?? "c") === "c" ? "on" : ""} title={tr(uiLang, "По центру")} onClick={() => sa.patchNodes({ tx: { ta: "c" } })}>C</button>
            <button type="button" className={(tx.ta ?? "c") === "r" ? "on" : ""} title={tr(uiLang, "По правому краю")} onClick={() => sa.patchNodes({ tx: { ta: "r" } })}>R</button>
            <span className="fp-sep-v" />
            <button type="button" className={(tx.va ?? "m") === "t" ? "on" : ""} title={tr(uiLang, "По верху")} onClick={() => sa.patchNodes({ tx: { va: "t" } })}>T</button>
            <button type="button" className={(tx.va ?? "m") === "m" ? "on" : ""} title={tr(uiLang, "По середине")} onClick={() => sa.patchNodes({ tx: { va: "m" } })}>M</button>
            <button type="button" className={(tx.va ?? "m") === "b" ? "on" : ""} title={tr(uiLang, "По низу")} onClick={() => sa.patchNodes({ tx: { va: "b" } })}>B</button>
          </div>
        </Row>
        <Row label="Интервал"><input type="number" className="inp fp-num" min={0.8} max={3} step={0.1} value={tx.lh ?? 1.18} onChange={(e) => sa.patchNodes({ tx: { lh: +e.target.value || undefined } })} /></Row>
        <Row label="После абз."><input type="number" className="inp fp-num" min={0} max={24} step={1} value={tx.spaceAfter ?? 0} onChange={(e) => sa.patchNodes({ tx: { spaceAfter: +e.target.value || undefined } })} /><span className="fp-val">px</span></Row>
        <Row label="Отступ"><input type="number" className="inp fp-num" min={0} max={48} step={2} value={tx.indent ?? 0} onChange={(e) => sa.patchNodes({ tx: { indent: +e.target.value || undefined } })} /><span className="fp-val">px</span></Row>
        <Row label="Список">
          <select className="fp-sel" value={tx.list ?? "none"} onChange={(e) => sa.patchNodes({ tx: { list: e.target.value === "none" ? undefined : (e.target.value as "bullet" | "number") } })}>
            <option value="none">Без списка</option>
            <option value="bullet">Маркированный</option>
            <option value="number">Нумерованный</option>
          </select>
        </Row>
        <Row label="Направл.">
          <select className="fp-sel" value={tx.dir ?? "horz"} onChange={(e) => sa.patchNodes({ tx: { dir: e.target.value === "horz" ? undefined : "vert" } })}>
            <option value="horz">Горизонтально</option>
            <option value="vert">Вертикально</option>
          </select>
        </Row>
        <Row label="Контур тк."><ColorSwatchRow value={tx.outline ?? null} onPick={(cl) => sa.patchNodes({ tx: { outline: cl ?? undefined } })} /></Row>
        <Row label="Свечен. тк."><ColorSwatchRow value={tx.glow ?? null} onPick={(cl) => sa.patchNodes({ tx: { glow: cl ?? undefined } })} /></Row>
        <Row label="Тень текста"><label className="fp-chk"><input type="checkbox" checked={!!tx.shadow} onChange={(e) => sa.patchNodes({ tx: { shadow: e.target.checked || undefined } })} /> Вкл.</label></Row>
        <Row label="Градиент">
          <button type="button" className="fp-mini-btn" onClick={() => sa.patchNodes({ tx: { grad: tx.grad ? undefined : ["#0f6cbd", "#e97132"] } })}>{tx.grad ? "Убрать" : "Задать"}</button>
          {tx.grad && (
            <>
              <input type="color" className="fp-clr" value={tx.grad[0]} onChange={(e) => sa.patchNodes({ tx: { grad: [e.target.value, tx.grad![1]] } })} />
              <input type="color" className="fp-clr" value={tx.grad[1]} onChange={(e) => sa.patchNodes({ tx: { grad: [tx.grad![0], e.target.value] } })} />
            </>
          )}
        </Row>
        <Row label="WordArt">
          <select className="fp-sel" value={tx.wa ?? ""} onChange={(e) => sa.patchNodes({ tx: { wa: e.target.value || undefined } })}>
            <option value="">Нет</option>
            {WORDART.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Row>
      </Section>

      {/* Node Image */}
      <Section title="Изображение фигуры">
        <div className="fp-actions-bar">
          <button type="button" className="btn fp-btn" disabled={!hasSel} onClick={() => sa.selNode && pickImage(sa, sa.selNode)}>{selNode?.img ? "Заменить" : "Вставить"}</button>
          <button type="button" className="btn fp-btn" disabled={!selNode?.img} onClick={() => sa.patchNodes({ img: undefined, imgSpec: null })}>Удалить</button>
        </div>
        {selNode?.img && (
          <div className="fp-group-box">
            <Row label="Масштаб"><input type="range" min={50} max={250} value={Math.round((imgSpec.scale ?? 1) * 100)} onChange={(e) => sa.patchNodes({ imgSpec: { scale: +e.target.value / 100 } })} /><span className="fp-val">{Math.round((imgSpec.scale ?? 1) * 100)}%</span></Row>
            <Row label="Обрезка X"><input type="range" min={-80} max={80} value={imgSpec.cropX ?? 0} onChange={(e) => sa.patchNodes({ imgSpec: { cropX: +e.target.value } })} /><span className="fp-val">{imgSpec.cropX ?? 0}</span></Row>
            <Row label="Обрезка Y"><input type="range" min={-80} max={80} value={imgSpec.cropY ?? 0} onChange={(e) => sa.patchNodes({ imgSpec: { cropY: +e.target.value } })} /><span className="fp-val">{imgSpec.cropY ?? 0}</span></Row>
            <Row label="Сдвиг X"><input type="range" min={-80} max={80} value={imgSpec.posX ?? 0} onChange={(e) => sa.patchNodes({ imgSpec: { posX: +e.target.value } })} /><span className="fp-val">{imgSpec.posX ?? 0}</span></Row>
            <Row label="Сдвиг Y"><input type="range" min={-80} max={80} value={imgSpec.posY ?? 0} onChange={(e) => sa.patchNodes({ imgSpec: { posY: +e.target.value } })} /><span className="fp-val">{imgSpec.posY ?? 0}</span></Row>
            <Row label="Рамка"><ColorSwatchRow value={imgSpec.border ?? null} onPick={(cl) => sa.patchNodes({ imgSpec: { border: cl ?? undefined } })} /></Row>
            <Row label="Толщ. рамки"><input type="number" className="inp fp-num" min={0} max={12} value={imgSpec.borderW ?? 2} onChange={(e) => sa.patchNodes({ imgSpec: { borderW: +e.target.value } })} /></Row>
            <Row label="Фон"><ColorSwatchRow value={imgSpec.bg ?? null} onPick={(cl) => sa.patchNodes({ imgSpec: { bg: cl ?? undefined } })} /></Row>
          </div>
        )}
      </Section>
    </div>
  );
}

/* ================= 2. Regular Shape Format ================= */
function ShapeFormatBody({ c, hasPainter, onChange }: { c: AppCtx; hasPainter: boolean; onChange: () => void }) {
  const sh = c.sh;
  const p = readShape(sh.sel[0]);
  const d3 = p.d3 ?? DEFAULT_D3;

  const copy = () => {
    setFormatPainter({
      id: "sh", name: "Фигура",
      fill: p.fill === "none" ? null : p.fill,
      alpha: p.opacity / 100,
      line: p.line === "none" ? null : p.line,
      lineW: p.lw,
      dash: p.dash,
      headEnd: (p.head || "none") as ArrowEnd,
      tailEnd: (p.tail || "none") as ArrowEnd,
      fx: p.shadow ? { shadow: "outer" } : undefined,
    });
    c.toast("Формат фигуры скопирован");
  };
  const apply = () => {
    const fp = getFormatPainter();
    if (!fp) return;
    sh.patch({
      fill: fp.fill === null ? "none" : fp.fill ?? fp.grad?.a ?? p.fill,
      opacity: fp.alpha !== undefined ? Math.round(fp.alpha * 100) : p.opacity,
      line: fp.line === null ? "none" : fp.line ?? p.line,
      lw: fp.lineW ?? p.lw,
      dash: fp.dash ?? p.dash,
      head: fp.headEnd ?? p.head,
      tail: fp.tailEnd ?? p.tail,
      shadow: !!fp.fx?.shadow,
    });
    onChange();
  };

  return (
    <div>
      <div className="fp-actions-bar">
        <button type="button" className="btn fp-btn" onClick={copy}>Копировать формат</button>
        <button type="button" className="btn fp-btn" disabled={!hasPainter} onClick={apply}>Применить</button>
      </div>
      <Section title="Заливка и контур" defaultOpen>
        <div className="fp-swatches">
          {SHAPE_FILLS.map((cl) => (
            <button key={cl} type="button" className="fp-sw" style={{ background: cl }} onClick={() => { sh.patch({ fill: cl }); onChange(); }} />
          ))}
        </div>
        <Row label="Заливка"><ColorSwatchRow value={p.fill === "none" ? null : p.fill} onPick={(cl) => { sh.patch({ fill: cl ?? "none" }); onChange(); }} /></Row>
        <Row label="Непрозр."><input type="range" min={0} max={100} value={p.opacity} onChange={(e) => { sh.patch({ opacity: +e.target.value }); onChange(); }} /><span className="fp-val">{p.opacity}%</span></Row>
        <Row label="Контур"><ColorSwatchRow value={p.line === "none" ? null : p.line} onPick={(cl) => { sh.patch({ line: cl ?? "none" }); onChange(); }} /></Row>
        <Row label="Толщина"><input type="number" className="inp fp-num" min={0} max={16} step={0.25} value={p.lw} onChange={(e) => { sh.patch({ lw: +e.target.value }); onChange(); }} /><span className="fp-val">пт</span></Row>
        <Row label="Штрих">
          <select className="fp-sel" value={p.dash} onChange={(e) => { sh.patch({ dash: e.target.value }); onChange(); }}>
            <option value="solid">Сплошная</option>
            <option value="dash">Штриховая</option>
            <option value="dot">Пунктирная</option>
          </select>
        </Row>
        <Row label="Начало">
          <select className="fp-sel" value={p.head} onChange={(e) => { sh.patch({ head: e.target.value }); onChange(); }}>
            {ARROW_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
        <Row label="Конец">
          <select className="fp-sel" value={p.tail} onChange={(e) => { sh.patch({ tail: e.target.value }); onChange(); }}>
            {ARROW_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Row>
      </Section>
      <Section title="Эффекты и 3D">
        <Row label="Тень"><label className="fp-chk"><input type="checkbox" checked={p.shadow} onChange={(e) => { sh.patch({ shadow: e.target.checked }); onChange(); }} /> Внешняя тень</label></Row>
        <Row label="Поворот X"><input type="range" min={-60} max={60} value={d3.rx} onChange={(e) => { sh.patch({ d3: { ...d3, rx: +e.target.value } }); onChange(); }} /><span className="fp-val">{d3.rx}°</span></Row>
        <Row label="Поворот Y"><input type="range" min={-60} max={60} value={d3.ry} onChange={(e) => { sh.patch({ d3: { ...d3, ry: +e.target.value } }); onChange(); }} /><span className="fp-val">{d3.ry}°</span></Row>
        <Row label="Поворот Z"><input type="range" min={-180} max={180} value={d3.rz} onChange={(e) => { sh.patch({ d3: { ...d3, rz: +e.target.value } }); onChange(); }} /><span className="fp-val">{d3.rz}°</span></Row>
        <Row label="Перспектива"><input type="range" min={0} max={120} value={d3.persp} onChange={(e) => { sh.patch({ d3: { ...d3, persp: +e.target.value } }); onChange(); }} /><span className="fp-val">{d3.persp}°</span></Row>
        <Row label="Глубина"><input type="range" min={0} max={40} value={d3.depth} onChange={(e) => { sh.patch({ d3: { ...d3, depth: +e.target.value } }); onChange(); }} /><span className="fp-val">{d3.depth} пт</span></Row>
        <Row label="Фаска"><input type="range" min={0} max={16} value={d3.bevel} onChange={(e) => { sh.patch({ d3: { ...d3, bevel: +e.target.value } }); onChange(); }} /><span className="fp-val">{d3.bevel} пт</span></Row>
        <Row label="Материал">
          <select className="fp-sel" value={d3.mat} onChange={(e) => { sh.patch({ d3: { ...d3, mat: e.target.value } }); onChange(); }}>
            {MATERIALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Row>
        <Row label="Свет">
          <select className="fp-sel" value={d3.light} onChange={(e) => { sh.patch({ d3: { ...d3, light: e.target.value } }); onChange(); }}>
            {LIGHTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Row>
      </Section>
      <Section title="WordArt / Деформация" defaultOpen={!!(p.txWarp || p.fromWordArt)}>
        <Row label="Преобразование">
          <select
            className="fp-sel"
            value={p.txWarp ?? ""}
            onChange={(e) => {
              const next = e.target.value || undefined;
              sh.patch({ txWarp: next, txWarpAdj: next ? p.txWarpAdj : undefined, ...(next ? { fromWordArt: true } : {}) });
              onChange();
            }}
          >
            {TX_WARP_OPTIONS.map(([v, l]) => <option key={v || "none"} value={v}>{l}</option>)}
            {p.txWarp && !TX_WARP_OPTIONS.some(([v]) => v === p.txWarp) && <option value={p.txWarp}>{p.txWarp}</option>}
          </select>
        </Row>
        {p.txWarp && p.txWarp !== "textNoShape" && (() => {
          const spec = txWarpAdjSpec(p.txWarp);
          const curVal = getTxWarpAdjNum(p.txWarpAdj, spec.name, spec.def);
          return (
            <Row label={spec.label}>
              <input
                type="range"
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={Math.max(spec.min, Math.min(spec.max, curVal))}
                onChange={(e) => {
                  sh.patch({ txWarpAdj: setTxWarpAdjNum(p.txWarpAdj, spec.name, +e.target.value) });
                  onChange();
                }}
              />
              <span className="fp-val">{spec.name === "adj" && spec.max > 100000 ? `${Math.round(curVal / 60000)}°` : curVal}</span>
            </Row>
          );
        })()}
        {p.txWarp && TX_WARP_RENDER_MODE[p.txWarp] === "envelope-approx" && (
          <div className="text-[11px] text-[#616161]" style={{ margin: "2px 0 6px" }}>
            Предпросмотр в браузере приблизительный (посимвольная огибающая). OOXML <code>a:prstTxWarp</code> и <code>a:avLst</code> сохраняются без потерь.
          </div>
        )}
        <Row label="WordArt">
          <label className="fp-chk">
            <input type="checkbox" checked={!!p.fromWordArt} onChange={(e) => { sh.patch({ fromWordArt: e.target.checked || undefined }); onChange(); }} />
            Помечать как WordArt
          </label>
        </Row>
        <Row label="Верт. выравн.">
          <select className="fp-sel" value={p.bodyAnchor ?? ""} onChange={(e) => { sh.patch({ bodyAnchor: e.target.value || undefined }); onChange(); }}>
            <option value="">По умолчанию</option>
            <option value="t">Сверху</option>
            <option value="ctr">По центру</option>
            <option value="b">Снизу</option>
          </select>
        </Row>
        {(p.txWarp || p.txWarpAdj || p.fromWordArt) && (
          <div className="fp-actions-bar" style={{ marginTop: 4 }}>
            <button type="button" className="btn fp-btn" onClick={() => { sh.patch({ txWarp: undefined, txWarpAdj: undefined, fromWordArt: undefined }); onChange(); }}>Сбросить WordArt</button>
          </div>
        )}
      </Section>
      <Section title="Размер и положение">
        <div className="fp-grid2">
          <label>Ширина (см)<input type="number" className="inp fp-num" step={0.1} value={+(p.w / CM).toFixed(2)} onChange={(e) => { sh.patch({ w: Math.max(0.2, +e.target.value) * CM }); onChange(); }} /></label>
          <label>Высота (см)<input type="number" className="inp fp-num" step={0.1} value={+(p.h / CM).toFixed(2)} onChange={(e) => { sh.patch({ h: Math.max(0.1, +e.target.value) * CM }); onChange(); }} /></label>
          <label>Поворот °<input type="number" className="inp fp-num" value={Math.round(p.rot)} onChange={(e) => { sh.patch({ rot: +e.target.value || 0 }); onChange(); }} /></label>
          <label>Слой Z<input type="number" className="inp fp-num" value={p.z} onChange={(e) => { sh.patch({ z: +e.target.value || 1 }); onChange(); }} /></label>
        </div>
        <Row label="Обтекание">
          <select className="fp-sel" value={p.wrap} onChange={(e) => { sh.setWrap(e.target.value as Wrap); onChange(); }}>
            {SHAPE_WRAPS.map(([w, l]) => <option key={w} value={w}>{l}</option>)}
          </select>
        </Row>
        <div className="fp-actions-bar" style={{ marginTop: 4 }}>
          <button type="button" className="btn fp-btn" onClick={() => sh.order("front")}>Вперёд</button>
          <button type="button" className="btn fp-btn" onClick={() => sh.order("back")}>Назад</button>
          <button type="button" className="btn fp-btn" onClick={() => sh.rotate(90)}>+90°</button>
        </div>
      </Section>
    </div>
  );
}

/* ================= 3. Image Format ================= */
function ImageFormatBody({ c, onChange }: { c: AppCtx; onChange: () => void }) {
  const img = c.selImg!;
  const st = img.style;
  const w = Math.round(img.getBoundingClientRect().width / Math.max(0.1, c.zoom / 100));
  const h = Math.round(img.getBoundingClientRect().height / Math.max(0.1, c.zoom / 100));
  const op = Math.round((st.opacity ? parseFloat(st.opacity) : 1) * 100);
  const rad = parseInt(st.borderRadius || "0", 10) || 0;
  const bw = parseInt(st.borderWidth || "0", 10) || 0;
  const bc = st.borderColor ? rgbToHex(st.borderColor) : "#0f6cbd";

  const mutateImg = (fn: () => void) => { fn(); c.ed.bump(); onChange(); };
  const replace = () => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*";
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => mutateImg(() => { img.src = String(r.result); });
      r.readAsDataURL(f);
    };
    inp.click();
  };

  return (
    <Section title="Параметры рисунка" defaultOpen>
      <div className="fp-grid2">
        <label>Ширина px<input type="number" className="inp fp-num" value={w} onChange={(e) => mutateImg(() => { st.maxWidth = "none"; st.width = Math.max(16, +e.target.value) + "px"; })} /></label>
        <label>Высота px<input type="number" className="inp fp-num" value={h} onChange={(e) => mutateImg(() => { st.maxWidth = "none"; st.height = Math.max(16, +e.target.value) + "px"; })} /></label>
      </div>
      <Row label="Непрозр."><input type="range" min={10} max={100} value={op} onChange={(e) => mutateImg(() => { st.opacity = String(+e.target.value / 100); })} /><span className="fp-val">{op}%</span></Row>
      <Row label="Рамка"><ColorSwatchRow value={bw ? bc : null} onPick={(cl) => mutateImg(() => { st.border = cl ? `${Math.max(1, bw)}px solid ${cl}` : "none"; })} /></Row>
      <Row label="Толщ. рамки"><input type="number" className="inp fp-num" min={0} max={16} value={bw} onChange={(e) => mutateImg(() => { const v = Math.max(0, +e.target.value); st.border = v ? `${v}px solid ${bc}` : "none"; })} /></Row>
      <Row label="Скругление"><input type="range" min={0} max={60} value={rad} onChange={(e) => mutateImg(() => { st.borderRadius = +e.target.value ? `${e.target.value}px` : ""; })} /><span className="fp-val">{rad}px</span></Row>
      <Row label="Тень"><label className="fp-chk"><input type="checkbox" checked={!!st.boxShadow && st.boxShadow !== "none"} onChange={(e) => mutateImg(() => { st.boxShadow = e.target.checked ? "0 4px 12px rgba(0,0,0,.28)" : ""; })} /> Вкл.</label></Row>
      <Row label="Описание"><input className="inp fp-inp" value={img.alt} onChange={(e) => mutateImg(() => { img.alt = e.target.value; })} placeholder="Замещающий текст" /></Row>
      <div className="fp-actions-bar" style={{ marginTop: 6 }}>
        <button type="button" className="btn fp-btn" onClick={replace}>Заменить</button>
        <button type="button" className="btn fp-btn" onClick={() => mutateImg(() => img.remove())}>Удалить</button>
      </div>
    </Section>
  );
}

/* ================= 4. Table Format ================= */
function TableFormatBody({ c, tbl, cell, onChange }: { c: AppCtx; tbl: HTMLTableElement; cell: HTMLTableCellElement | null; onChange: () => void }) {
  const cells = Array.from(tbl.querySelectorAll<HTMLTableCellElement>("td,th"));
  const ref = cell ?? cells[0];
  const bg = ref?.style.backgroundColor ? rgbToHex(ref.style.backgroundColor) : null;
  const bdClr = ref?.style.borderColor ? rgbToHex(ref.style.borderColor) : "#000000";
  const bdW = ref?.style.borderWidth ? parseFloat(ref.style.borderWidth) : 1;
  const pad = ref?.style.padding ? parseFloat(ref.style.padding) : 5;
  const mutate = (fn: () => void) => { fn(); c.ed.bump(); onChange(); };

  return (
    <Section title="Оформление таблицы" defaultOpen>
      <Row label="Фон ячейки"><ColorSwatchRow value={bg} onPick={(cl) => mutate(() => { if (cell) cell.style.backgroundColor = cl ?? ""; else cells.forEach((x) => { x.style.backgroundColor = cl ?? ""; }); })} /></Row>
      <Row label="Фон всей"><ColorSwatchRow value={null} onPick={(cl) => mutate(() => { cells.forEach((x) => { x.style.backgroundColor = cl ?? ""; }); })} /></Row>
      <Row label="Цвет границ"><ColorSwatchRow value={bdClr} onPick={(cl) => mutate(() => { cells.forEach((x) => { x.style.borderColor = cl ?? "transparent"; x.style.borderStyle = cl ? "solid" : "none"; }); })} /></Row>
      <Row label="Толщ. гран."><input type="number" className="inp fp-num" min={0} max={8} step={0.5} value={bdW} onChange={(e) => mutate(() => { const v = Math.max(0, +e.target.value); cells.forEach((x) => { x.style.borderWidth = v + "px"; x.style.borderStyle = v ? "solid" : "none"; }); })} /><span className="fp-val">px</span></Row>
      <Row label="Отступ"><input type="number" className="inp fp-num" min={0} max={24} value={pad} onChange={(e) => mutate(() => { cells.forEach((x) => { x.style.padding = Math.max(0, +e.target.value) + "px"; }); })} /><span className="fp-val">px</span></Row>
      <Row label="Выравн.">
        <div className="fp-btn-group">
          <button type="button" onClick={() => mutate(() => { (cell ? [cell] : cells).forEach((x) => { x.style.textAlign = "left"; }); })}>Л</button>
          <button type="button" onClick={() => mutate(() => { (cell ? [cell] : cells).forEach((x) => { x.style.textAlign = "center"; }); })}>Ц</button>
          <button type="button" onClick={() => mutate(() => { (cell ? [cell] : cells).forEach((x) => { x.style.textAlign = "right"; }); })}>П</button>
          <span className="fp-sep-v" />
          <button type="button" onClick={() => mutate(() => { (cell ? [cell] : cells).forEach((x) => { x.style.verticalAlign = "top"; }); })}>В</button>
          <button type="button" onClick={() => mutate(() => { (cell ? [cell] : cells).forEach((x) => { x.style.verticalAlign = "middle"; }); })}>С</button>
          <button type="button" onClick={() => mutate(() => { (cell ? [cell] : cells).forEach((x) => { x.style.verticalAlign = "bottom"; }); })}>Н</button>
        </div>
      </Row>
      <div className="fp-actions-bar" style={{ marginTop: 6 }}>
        <button type="button" className="btn fp-btn" onClick={() => mutate(() => { tbl.className = "wt"; })}>Сетка</button>
        <button type="button" className="btn fp-btn" onClick={() => mutate(() => { tbl.className = "wt banded"; })}>Чередование</button>
        <button type="button" className="btn fp-btn" onClick={() => mutate(() => { tbl.className = "wt modern"; })}>Современная</button>
      </div>
    </Section>
  );
}
