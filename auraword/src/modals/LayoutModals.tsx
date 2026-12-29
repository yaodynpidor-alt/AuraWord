/* Layout & Page Setup Modals:
 * - ColumnsModal: arbitrary 1..12 columns, presets (1/2/3/Left/Right), custom widths & spacing, separator line, apply scope
 * - PageSetupModal: margins, mirror margins, gutter, custom paper size cm, orientation, line numbering, page numbering start, hyphenation, apply scope
 * - PageBgBorderModal: Page background (solid/gradient/pattern/image) + 4-side Page Borders (style/color/width/distance/firstPageOnly)
 * - WatermarkModal: None / Text (gallery & custom) / Image upload, opacity, diagonal/horizontal, color
 */
import { useEffect, useState, type ReactNode } from "react";
import { PAGE_CM, pageCmOf, type AppCtx, type PageBgConfig, type PageBorderConfig, type PageSettings, type PageSize, type WatermarkConfig } from "../types";
import { activeSectionIndex, applySectionPagePatch, getSectionPage } from "../sections";
import { Icon } from "../icons";

function ModalFrame({ title, onClose, width = 520, footer, children }: { title: string; onClose: () => void; width?: number; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" style={{ width, maxWidth: "95vw" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-h">
          <span>{title}</span>
          <button className="ib" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button>
        </div>
        <div className="modal-b" style={{ maxHeight: "72vh", overflowY: "auto" }}>{children}</div>
        <div className="modal-f">{footer}</div>
      </div>
    </div>
  );
}

type Scope = "section" | "forward" | "document";

function ScopeSelect({ value, onChange, hasSections }: { value: Scope; onChange: (s: Scope) => void; hasSections: boolean }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginTop: 10 }}>
      <span style={{ color: "var(--muted)" }}>Применить к:</span>
      <select className="sel" value={value} onChange={(e) => onChange(e.target.value as Scope)}>
        <option value="document">всему документу</option>
        {hasSections && <option value="section">этому разделу</option>}
        {hasSections && <option value="forward">до конца документа</option>}
      </select>
    </label>
  );
}

function activeSecInfo(c: AppCtx): { idx: number; pg: PageSettings; hasSections: boolean } {
  const root = c.ed.ref.current;
  if (!root) return { idx: 0, pg: c.page, hasSections: false };
  const idx = activeSectionIndex(root);
  const brks = root.querySelectorAll(":scope > .secbrk").length;
  return { idx, pg: getSectionPage(root, c.page, idx), hasSections: brks > 0 };
}

/* ==================== 1. ColumnsModal ==================== */
export function ColumnsModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const { idx, pg, hasSections } = activeSecInfo(c);
  const [wCm, hCm] = pageCmOf(pg);
  const contentCm = Math.max(4, (pg.landscape ? hCm : wCm) - pg.margins.l - pg.margins.r - (pg.gutter ?? 0));

  const [count, setCount] = useState(Math.max(1, pg.columns || 1));
  const [spacing, setSpacing] = useState(pg.colSpacingCm ?? 1.0);
  const [equal, setEqual] = useState(!(pg.colWidthsCm && pg.colWidthsCm.length === pg.columns));
  const [sep, setSep] = useState(!!pg.colSep);
  const [scope, setScope] = useState<Scope>(hasSections ? "section" : "document");
  const [widths, setWidths] = useState<number[]>(() => {
    if (pg.colWidthsCm && pg.colWidthsCm.length === Math.max(1, pg.columns)) return pg.colWidthsCm;
    const n = Math.max(1, pg.columns || 1);
    const w = Math.max(1, +((contentCm - (n - 1) * spacing) / n).toFixed(2));
    return Array.from({ length: n }, () => w);
  });

  const syncEqualWidths = (n: number, sp: number) => {
    const w = Math.max(1, +((contentCm - (n - 1) * sp) / n).toFixed(2));
    setWidths(Array.from({ length: n }, () => w));
  };

  const applyPreset = (kind: "1" | "2" | "3" | "left" | "right") => {
    const sp = spacing;
    if (kind === "1") { setCount(1); setEqual(true); syncEqualWidths(1, sp); }
    else if (kind === "2") { setCount(2); setEqual(true); syncEqualWidths(2, sp); }
    else if (kind === "3") { setCount(3); setEqual(true); syncEqualWidths(3, sp); }
    else if (kind === "left") {
      setCount(2); setEqual(false);
      const avail = Math.max(2, contentCm - sp);
      setWidths([+(avail * 0.34).toFixed(2), +(avail * 0.66).toFixed(2)]);
    } else {
      setCount(2); setEqual(false);
      const avail = Math.max(2, contentCm - sp);
      setWidths([+(avail * 0.66).toFixed(2), +(avail * 0.34).toFixed(2)]);
    }
  };

  const onApply = () => {
    const n = Math.max(1, Math.min(12, count));
    const patch: Partial<PageSettings> = {
      columns: n,
      colSpacingCm: Math.max(0, spacing),
      colSep: sep,
      colWidthsCm: equal || n === 1 ? undefined : widths.slice(0, n),
    };
    const root = c.ed.ref.current;
    if (root) applySectionPagePatch(root, c.page, c.setPage, scope, patch, idx);
    else c.setPage(patch);
    c.ed.bump();
    c.toast(`Колонки: ${n}`);
    onClose();
  };

  return (
    <ModalFrame
      title="Колонки"
      onClose={onClose}
      width={480}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={onApply}>ОК</button>
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, marginBottom: 12 }}>
        {([["1", "Одна"], ["2", "Две"], ["3", "Три"], ["left", "Слева"], ["right", "Справа"]] as const).map(([k, lbl]) => (
          <button key={k} className="btn" style={{ flexDirection: "column", padding: "8px 4px", fontSize: 11 }} onClick={() => applyPreset(k)}>
            <div style={{ display: "flex", gap: 2, height: 18, width: 32, marginBottom: 3 }}>
              {k === "1" && <div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} />}
              {k === "2" && <><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /></>}
              {k === "3" && <><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /></>}
              {k === "left" && <><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /><div style={{ flex: 2, background: "var(--accent)", opacity: 0.4 }} /></>}
              {k === "right" && <><div style={{ flex: 2, background: "var(--accent)", opacity: 0.4 }} /><div style={{ flex: 1, background: "var(--accent)", opacity: 0.4 }} /></>}
            </div>
            {lbl}
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <label className="fld">
          <span>Число колонок (1–12)</span>
          <input
            type="number" min={1} max={12} value={count}
            onChange={(e) => {
              const n = Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1));
              setCount(n);
              if (equal) syncEqualWidths(n, spacing);
              else setWidths((prev) => Array.from({ length: n }, (_, i) => prev[i] ?? +(Math.max(1, (contentCm - (n - 1) * spacing) / n)).toFixed(2)));
            }}
          />
        </label>
        <label className="fld">
          <span>Промежуток (см)</span>
          <input
            type="number" min={0} max={5} step={0.1} value={spacing}
            onChange={(e) => {
              const sp = Math.max(0, parseFloat(e.target.value) || 0);
              setSpacing(sp);
              if (equal) syncEqualWidths(count, sp);
            }}
          />
        </label>
      </div>
      <div style={{ display: "flex", gap: 16, marginTop: 10, fontSize: 12 }}>
        <label><input type="checkbox" checked={equal} onChange={(e) => { setEqual(e.target.checked); if (e.target.checked) syncEqualWidths(count, spacing); }} /> Колонки одинаковой ширины</label>
        <label><input type="checkbox" checked={sep} onChange={(e) => setSep(e.target.checked)} /> Разделитель</label>
      </div>
      {count > 1 && !equal && (
        <div style={{ marginTop: 10, border: "1px solid var(--border)", borderRadius: 4, padding: 8, maxHeight: 150, overflowY: "auto" }}>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 6 }}>Ширина каждой колонки (см), доступно {contentCm.toFixed(1)} см</div>
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, fontSize: 12 }}>
              <span style={{ width: 80 }}>Колонка {i + 1}:</span>
              <input
                type="number" min={0.5} step={0.1} value={widths[i] ?? 4} style={{ width: 90 }}
                onChange={(e) => {
                  const v = Math.max(0.5, parseFloat(e.target.value) || 1);
                  setWidths((prev) => prev.map((w, idx2) => (idx2 === i ? v : w)));
                }}
              />
              <span>см</span>
            </div>
          ))}
        </div>
      )}
      <ScopeSelect value={scope} onChange={setScope} hasSections={hasSections} />
    </ModalFrame>
  );
}

/* ==================== 2. PageSetupModal ==================== */
export function PageSetupModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const { idx, pg, hasSections } = activeSecInfo(c);
  const [tab, setTab] = useState<"margins" | "paper" | "layout">("margins");
  const [margins, setMargins] = useState({ ...pg.margins });
  const [gutter, setGutter] = useState(pg.gutter ?? 0);
  const [mirror, setMirror] = useState(!!pg.mirrorMargins);
  const [size, setSize] = useState<PageSize | "custom">(pg.customCm ? "custom" : pg.size);
  const [initW, initH] = pageCmOf(pg);
  const [wCm, setWCm] = useState(initW);
  const [hCm, setHCm] = useState(initH);
  const [landscape, setLandscape] = useState(pg.landscape);
  const [paperSource, setPaperSource] = useState(pg.paperSource ?? "По умолчанию");
  const [lnOn, setLnOn] = useState(pg.lineNumbers);
  const [lnRestart, setLnRestart] = useState<"continuous" | "newPage" | "newSection">(pg.lineNumRestart ?? "continuous");
  const [lnCountBy, setLnCountBy] = useState(pg.lineNumCountBy ?? 1);
  const [lnDist, setLnDist] = useState(pg.lineNumDistCm ?? 0.5);
  const [pgStart, setPgStart] = useState(pg.pageNumStart ? String(pg.pageNumStart) : "");
  const [hyphens, setHyphens] = useState<"none" | "auto">(pg.hyphens ?? "none");
  const [titlePg, setTitlePg] = useState(!!pg.titlePg);
  const [evenOdd, setEvenOdd] = useState(!!pg.evenOddHeaders);
  const [scope, setScope] = useState<Scope>(hasSections ? "section" : "document");

  const onApply = () => {
    const patch: Partial<PageSettings> = {
      margins: { t: Math.max(0.2, margins.t), r: Math.max(0.2, margins.r), b: Math.max(0.2, margins.b), l: Math.max(0.2, margins.l) },
      gutter: Math.max(0, gutter),
      mirrorMargins: mirror,
      landscape,
      paperSource,
      lineNumbers: lnOn,
      lineNumRestart: lnRestart,
      lineNumCountBy: Math.max(1, lnCountBy),
      lineNumDistCm: Math.max(0, lnDist),
      pageNumStart: pgStart.trim() ? Math.max(0, parseInt(pgStart, 10) || 1) : undefined,
      hyphens,
      titlePg,
      evenOddHeaders: evenOdd,
    };
    if (size === "custom") {
      patch.size = "A4";
      patch.customCm = [Math.max(5, Math.min(100, wCm)), Math.max(5, Math.min(100, hCm))];
    } else {
      patch.size = size;
      patch.customCm = undefined;
    }
    const root = c.ed.ref.current;
    if (root) applySectionPagePatch(root, c.page, c.setPage, scope, patch, idx);
    else c.setPage(patch);
    c.ed.bump();
    c.toast("Параметры страницы обновлены");
    onClose();
  };

  return (
    <ModalFrame
      title="Параметры страницы"
      onClose={onClose}
      width={500}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={onApply}>ОК</button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginBottom: 12 }}>
        {([["margins", "Поля"], ["paper", "Размер бумаги"], ["layout", "Источник и нумерация"]] as const).map(([k, l]) => (
          <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === "margins" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="fld"><span>Верхнее (см)</span><input type="number" step={0.1} value={margins.t} onChange={(e) => setMargins({ ...margins, t: parseFloat(e.target.value) || 0 })} /></label>
            <label className="fld"><span>Нижнее (см)</span><input type="number" step={0.1} value={margins.b} onChange={(e) => setMargins({ ...margins, b: parseFloat(e.target.value) || 0 })} /></label>
            <label className="fld"><span>{mirror ? "Внутреннее (см)" : "Левое (см)"}</span><input type="number" step={0.1} value={margins.l} onChange={(e) => setMargins({ ...margins, l: parseFloat(e.target.value) || 0 })} /></label>
            <label className="fld"><span>{mirror ? "Внешнее (см)" : "Правое (см)"}</span><input type="number" step={0.1} value={margins.r} onChange={(e) => setMargins({ ...margins, r: parseFloat(e.target.value) || 0 })} /></label>
            <label className="fld"><span>Переплёт (см)</span><input type="number" min={0} step={0.1} value={gutter} onChange={(e) => setGutter(parseFloat(e.target.value) || 0)} /></label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, fontSize: 12 }}>
            <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
            Зеркальные поля (для двусторонней печати)
          </label>
          <div style={{ display: "flex", gap: 16, marginTop: 12, fontSize: 12 }}>
            <label><input type="radio" checked={!landscape} onChange={() => setLandscape(false)} /> Книжная</label>
            <label><input type="radio" checked={landscape} onChange={() => setLandscape(true)} /> Альбомная</label>
          </div>
        </div>
      )}

      {tab === "paper" && (
        <div style={{ display: "grid", gap: 10 }}>
          <label className="fld">
            <span>Формат</span>
            <select
              className="sel"
              value={size}
              onChange={(e) => {
                const v = e.target.value as PageSize | "custom";
                setSize(v);
                if (v !== "custom") {
                  const [pw, ph] = PAGE_CM[v];
                  setWCm(pw);
                  setHCm(ph);
                }
              }}
            >
              <option value="A4">A4 (21 × 29,7 см)</option>
              <option value="A3">A3 (29,7 × 42 см)</option>
              <option value="A5">A5 (14,8 × 21 см)</option>
              <option value="Letter">Letter (21,59 × 27,94 см)</option>
              <option value="Legal">Legal (21,59 × 35,56 см)</option>
              <option value="custom">Другой размер…</option>
            </select>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="fld"><span>Ширина (см)</span><input type="number" step={0.1} min={5} max={100} value={wCm} onChange={(e) => { setSize("custom"); setWCm(parseFloat(e.target.value) || 21); }} /></label>
            <label className="fld"><span>Высота (см)</span><input type="number" step={0.1} min={5} max={100} value={hCm} onChange={(e) => { setSize("custom"); setHCm(parseFloat(e.target.value) || 29.7); }} /></label>
          </div>
          <label className="fld">
            <span>Подача бумаги</span>
            <select className="sel" value={paperSource} onChange={(e) => setPaperSource(e.target.value)}>
              <option>По умолчанию</option>
              <option>Лоток 1</option>
              <option>Лоток 2</option>
              <option>Ручная подача</option>
            </select>
          </label>
        </div>
      )}

      {tab === "layout" && (
        <div style={{ display: "grid", gap: 10, fontSize: 12 }}>
          <label><input type="checkbox" checked={titlePg} onChange={(e) => setTitlePg(e.target.checked)} /> Особый колонтитул для первой страницы</label>
          <label><input type="checkbox" checked={evenOdd} onChange={(e) => setEvenOdd(e.target.checked)} /> Различные колонтитулы для чётных и нечётных страниц</label>
          <label className="fld">
            <span>Начать нумерацию страниц с (пусто = продолжить)</span>
            <input type="number" min={0} placeholder="Авто" value={pgStart} onChange={(e) => setPgStart(e.target.value)} />
          </label>
          <label className="fld">
            <span>Расстановка переносов</span>
            <select className="sel" value={hyphens} onChange={(e) => setHyphens(e.target.value as "none" | "auto")}>
              <option value="none">Нет</option>
              <option value="auto">Авто (CSS hyphens)</option>
            </select>
          </label>
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
            <label><input type="checkbox" checked={lnOn} onChange={(e) => setLnOn(e.target.checked)} /> Нумерация строк</label>
            {lnOn && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 8 }}>
                <label className="fld">
                  <span>Перезапуск</span>
                  <select className="sel" value={lnRestart} onChange={(e) => setLnRestart(e.target.value as any)}>
                    <option value="continuous">Непрерывно</option>
                    <option value="newPage">На каждой стр.</option>
                    <option value="newSection">В каждом разд.</option>
                  </select>
                </label>
                <label className="fld"><span>Шаг</span><input type="number" min={1} max={100} value={lnCountBy} onChange={(e) => setLnCountBy(Math.max(1, parseInt(e.target.value, 10) || 1))} /></label>
                <label className="fld"><span>От текста (см)</span><input type="number" min={0} step={0.1} value={lnDist} onChange={(e) => setLnDist(parseFloat(e.target.value) || 0)} /></label>
              </div>
            )}
          </div>
        </div>
      )}

      <ScopeSelect value={scope} onChange={setScope} hasSections={hasSections} />
    </ModalFrame>
  );
}

/* ==================== 3. PageBgBorderModal ==================== */
const GRADIENTS = [
  "linear-gradient(135deg, #ffffff 0%, #e0ecff 100%)",
  "linear-gradient(180deg, #fff8eb 0%, #fde6c4 100%)",
  "linear-gradient(135deg, #ecfdf5 0%, #bbf7d0 100%)",
  "linear-gradient(135deg, #fdf2f8 0%, #fbcfe8 100%)",
  "linear-gradient(180deg, #f3f4f6 0%, #d1d5db 100%)",
  "radial-gradient(circle, #ffffff 0%, #dbeafe 100%)",
];
const PATTERNS = [
  { label: "Сетка", val: "repeating-linear-gradient(0deg, #e5e7eb 0 1px, transparent 1px 20px), repeating-linear-gradient(90deg, #e5e7eb 0 1px, transparent 1px 20px) #ffffff" },
  { label: "Точки", val: "radial-gradient(#cbd5e1 1px, transparent 1px) 0 0 / 16px 16px #ffffff" },
  { label: "Линии", val: "repeating-linear-gradient(0deg, transparent 0 23px, #dbeafe 23px 24px) #ffffff" },
  { label: "Диагональ", val: "repeating-linear-gradient(45deg, transparent 0 12px, #f1f5f9 12px 14px) #ffffff" },
];

export function PageBgBorderModal({ c, initialTab = "bg", onClose }: { c: AppCtx; initialTab?: "bg" | "border"; onClose: () => void }) {
  const { idx, pg, hasSections } = activeSecInfo(c);
  const [tab, setTab] = useState<"bg" | "border">(initialTab);
  const [bgKind, setBgKind] = useState<PageBgConfig["kind"]>(pg.pageBg?.kind ?? "solid");
  const [bgVal, setBgVal] = useState(pg.pageBg?.value ?? pg.color ?? "#ffffff");

  const defCfg: PageBorderConfig = pg.pageBorderCfg ?? {
    sides: { t: pg.borders, r: pg.borders, b: pg.borders, l: pg.borders },
    style: "single",
    color: "#000000",
    widthPt: 1,
    spacePt: 24,
    firstOnly: false,
  };
  const [bSides, setBSides] = useState(defCfg.sides);
  const [bStyle, setBStyle] = useState<PageBorderConfig["style"]>(defCfg.style);
  const [bColor, setBColor] = useState(defCfg.color);
  const [bWidth, setBWidth] = useState(defCfg.widthPt);
  const [bSpace, setBSpace] = useState(defCfg.spacePt);
  const [bFirstOnly, setBFirstOnly] = useState(!!defCfg.firstOnly);
  const [scope, setScope] = useState<Scope>("document");

  const onPickImg = (file?: File) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => { if (typeof r.result === "string") { setBgKind("image"); setBgVal(r.result); } };
    r.readAsDataURL(file);
  };

  const onApply = () => {
    const anySide = bSides.t || bSides.r || bSides.b || bSides.l;
    const patch: Partial<PageSettings> = {
      color: bgKind === "solid" ? bgVal : "#ffffff",
      pageBg: bgKind === "solid" && bgVal.toLowerCase() === "#ffffff" ? undefined : { kind: bgKind, value: bgVal },
      borders: anySide,
      pageBorderCfg: anySide ? { sides: bSides, style: bStyle, color: bColor, widthPt: bWidth, spacePt: bSpace, firstOnly: bFirstOnly } : undefined,
    };
    const root = c.ed.ref.current;
    if (root) applySectionPagePatch(root, c.page, c.setPage, scope, patch, idx);
    else c.setPage(patch);
    c.toast("Фон и границы страницы применены");
    onClose();
  };

  return (
    <ModalFrame
      title="Фон и границы страницы"
      onClose={onClose}
      width={500}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={onApply}>ОК</button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--border)", marginBottom: 12 }}>
        <button className={"tab" + (tab === "bg" ? " on" : "")} onClick={() => setTab("bg")}>Цвет и фон</button>
        <button className={"tab" + (tab === "border" ? " on" : "")} onClick={() => setTab("border")}>Границы страницы</button>
      </div>

      {tab === "bg" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, fontSize: 12 }}>
            {(["solid", "gradient", "pattern", "image"] as const).map((k) => (
              <label key={k}><input type="radio" checked={bgKind === k} onChange={() => setBgKind(k)} /> {k === "solid" ? "Цвет" : k === "gradient" ? "Градиент" : k === "pattern" ? "Узор" : "Изображение"}</label>
            ))}
          </div>
          {bgKind === "solid" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(bgVal) ? bgVal : "#ffffff"} onChange={(e) => setBgVal(e.target.value)} />
              <button className="btn" onClick={() => setBgVal("#ffffff")}>Без цвета (белый)</button>
            </div>
          )}
          {bgKind === "gradient" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {GRADIENTS.map((g) => (
                <button key={g} onClick={() => setBgVal(g)} style={{ height: 42, background: g, border: bgVal === g ? "2px solid var(--accent)" : "1px solid var(--border)", borderRadius: 4, cursor: "pointer" }} />
              ))}
            </div>
          )}
          {bgKind === "pattern" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
              {PATTERNS.map((p) => (
                <button key={p.label} onClick={() => setBgVal(p.val)} style={{ height: 44, background: p.val, border: bgVal === p.val ? "2px solid var(--accent)" : "1px solid var(--border)", borderRadius: 4, cursor: "pointer", fontSize: 11, fontWeight: 600 }}>
                  {p.label}
                </button>
              ))}
            </div>
          )}
          {bgKind === "image" && (
            <div style={{ display: "grid", gap: 8 }}>
              <input type="file" accept="image/*" onChange={(e) => onPickImg(e.target.files?.[0])} />
              {bgVal && bgVal.startsWith("data:") && <img src={bgVal} alt="Предпросмотр фона" style={{ maxHeight: 120, border: "1px solid var(--border)", borderRadius: 4 }} />}
            </div>
          )}
        </div>
      )}

      {tab === "border" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 12, fontSize: 12 }}>
            <label><input type="checkbox" checked={bSides.t} onChange={(e) => setBSides({ ...bSides, t: e.target.checked })} /> Сверху</label>
            <label><input type="checkbox" checked={bSides.r} onChange={(e) => setBSides({ ...bSides, r: e.target.checked })} /> Справа</label>
            <label><input type="checkbox" checked={bSides.b} onChange={(e) => setBSides({ ...bSides, b: e.target.checked })} /> Снизу</label>
            <label><input type="checkbox" checked={bSides.l} onChange={(e) => setBSides({ ...bSides, l: e.target.checked })} /> Слева</label>
            <button className="btn" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => setBSides({ t: true, r: true, b: true, l: true })}>Все</button>
            <button className="btn" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => setBSides({ t: false, r: false, b: false, l: false })}>Нет</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
            <label className="fld">
              <span>Стиль</span>
              <select className="sel" value={bStyle} onChange={(e) => setBStyle(e.target.value as any)}>
                <option value="single">Сплошная</option>
                <option value="double">Двойная</option>
                <option value="dashed">Штриховая</option>
                <option value="dotted">Пунктир</option>
                <option value="thick">Толстая</option>
                <option value="triple">Тройная</option>
              </select>
            </label>
            <label className="fld"><span>Цвет</span><input type="color" value={bColor} onChange={(e) => setBColor(e.target.value)} /></label>
            <label className="fld"><span>Толщина (pt)</span><input type="number" min={0.5} max={12} step={0.5} value={bWidth} onChange={(e) => setBWidth(parseFloat(e.target.value) || 1)} /></label>
            <label className="fld"><span>Отступ (pt)</span><input type="number" min={0} max={72} value={bSpace} onChange={(e) => setBSpace(parseFloat(e.target.value) || 0)} /></label>
          </div>
          <label style={{ fontSize: 12 }}><input type="checkbox" checked={bFirstOnly} onChange={(e) => setBFirstOnly(e.target.checked)} /> Только на первой странице раздела</label>
        </div>
      )}

      <ScopeSelect value={scope} onChange={setScope} hasSections={hasSections} />
    </ModalFrame>
  );
}

/* ==================== 4. WatermarkModal ==================== */
const WM_PRESETS = ["КОНФИДЕНЦИАЛЬНО", "ОБРАЗЕЦ", "ЧЕРНОВИК", "НЕ КОПИРОВАТЬ", "СРОЧНО", "СЕКРЕТНО"];

export function WatermarkModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const wm = c.page.watermark ?? { kind: "none" };
  const [kind, setKind] = useState<WatermarkConfig["kind"]>(wm.kind);
  const [text, setText] = useState(wm.text ?? "ОБРАЗЕЦ");
  const [color, setColor] = useState(wm.color ?? "#a0a0a0");
  const [opacity, setOpacity] = useState(wm.opacity ?? 0.3);
  const [diagonal, setDiagonal] = useState(wm.diagonal !== false);
  const [sizePt, setSizePt] = useState(wm.sizePt ?? 72);
  const [image, setImage] = useState(wm.image ?? "");

  const onPickImg = (file?: File) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => { if (typeof r.result === "string") { setKind("image"); setImage(r.result); } };
    r.readAsDataURL(file);
  };

  const onApply = () => {
    c.setPage({
      watermark: kind === "none" ? undefined : { kind, text, color, opacity, diagonal, sizePt, image: kind === "image" ? image : undefined },
    });
    c.toast(kind === "none" ? "Подложка удалена" : "Подложка применена");
    onClose();
  };

  return (
    <ModalFrame
      title="Подложка (водяной знак)"
      onClose={onClose}
      width={460}
      footer={
        <>
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={onApply}>ОК</button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 14, fontSize: 12, marginBottom: 10 }}>
        <label><input type="radio" checked={kind === "none"} onChange={() => setKind("none")} /> Без подложки</label>
        <label><input type="radio" checked={kind === "text"} onChange={() => setKind("text")} /> Текст</label>
        <label><input type="radio" checked={kind === "image"} onChange={() => setKind("image")} /> Рисунок</label>
      </div>
      {kind === "text" && (
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {WM_PRESETS.map((p) => (
              <button key={p} className="btn" style={{ fontSize: 11, padding: "2px 8px" }} onClick={() => setText(p)}>{p}</button>
            ))}
          </div>
          <label className="fld"><span>Текст</span><input type="text" value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <label className="fld"><span>Размер (pt)</span><input type="number" min={16} max={180} value={sizePt} onChange={(e) => setSizePt(parseInt(e.target.value, 10) || 72)} /></label>
            <label className="fld"><span>Цвет</span><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>
            <label className="fld"><span>Прозрачность</span><input type="range" min={0.05} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(parseFloat(e.target.value))} /></label>
          </div>
          <div style={{ display: "flex", gap: 14, fontSize: 12 }}>
            <label><input type="radio" checked={diagonal} onChange={() => setDiagonal(true)} /> По диагонали</label>
            <label><input type="radio" checked={!diagonal} onChange={() => setDiagonal(false)} /> По горизонтали</label>
          </div>
        </div>
      )}
      {kind === "image" && (
        <div style={{ display: "grid", gap: 8 }}>
          <input type="file" accept="image/*" onChange={(e) => onPickImg(e.target.files?.[0])} />
          <label className="fld"><span>Прозрачность ({Math.round(opacity * 100)}%)</span><input type="range" min={0.05} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(parseFloat(e.target.value))} /></label>
          {image && <img src={image} alt="Подложка" style={{ maxHeight: 120, opacity, border: "1px solid var(--border)", borderRadius: 4 }} />}
        </div>
      )}
    </ModalFrame>
  );
}
