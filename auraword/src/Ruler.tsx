/* Interactive horizontal ruler styled after Microsoft Word 365:
 * - Pixel-snapped SVG track with soft margin zones, crisp 1px margin seams, centered numerals, and hairline sub-ticks
 * - Always-visible authentic Word hourglass indent markers (first-line, hanging, left, right)
 * - Dashed vertical guide line and live measurement tooltip while dragging margins or indents
 * - Double-click toggles cm ↔ inches. Every drag commits one logical Undo step modifying paragraph CSS. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CM, type AppCtx } from "./types";
import { parseTabsAttr, type TabStop } from "./modals/ParagraphModal";
import { t, unitSuffix, type UiLang } from "./i18n";

const TAB_TYPES: TabStop["align"][] = ["left", "center", "right", "decimal", "bar"];
const TAB_LABELS: Record<TabStop["align"], string> = {
  left: "По левому краю (L)",
  center: "По центру (┴)",
  right: "По правому краю (┘)",
  decimal: "По разделителю (┴.)",
  bar: "С чертой (│)",
};
const TAB_GLYPHS: Record<TabStop["align"], string> = { left: "∟", center: "┴", right: "┘", decimal: "┴.", bar: "│" };

const BLOCKS = "P,H1,H2,H3,H4,H5,H6,LI,BLOCKQUOTE,PRE,DIV";
function selectedBlocks(root: HTMLElement): HTMLElement[] {
  const s = window.getSelection();
  if (!s || !s.rangeCount || !root.contains(s.anchorNode)) return [];
  const r = s.getRangeAt(0);
  const top = (n: Node) => {
    let e: Node | null = n;
    while (e && e.parentNode !== root) e = e.parentNode;
    return e as HTMLElement | null;
  };
  const a = top(r.startContainer), b = top(r.endContainer);
  if (!a || !b) return [];
  const out: HTMLElement[] = [];
  let e: Element | null = a as Element;
  while (e) {
    if (
      BLOCKS.includes((e as HTMLElement).tagName) &&
      !e.classList.contains("aw-shape") &&
      !e.classList.contains("smartart") &&
      !e.classList.contains("pgbrk")
    ) {
      out.push(e as HTMLElement);
    }
    if (e === b) break;
    e = e.nextElementSibling;
  }
  return out;
}

type Unit = "cm" | "in";

function MarkerFirst() {
  return (
    <svg width="11" height="8" viewBox="0 0 11 8" aria-hidden>
      <path d="M0.5 0.5H10.5V3.7L5.5 7.5L0.5 3.7Z" fill="#fff" stroke="#505050" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
function MarkerUp() {
  return (
    <svg width="11" height="8" viewBox="0 0 11 8" aria-hidden>
      <path d="M5.5 0.5L10.5 4.3V7.5H0.5V4.3Z" fill="#fff" stroke="#505050" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
function MarkerRect() {
  return (
    <svg width="11" height="5" viewBox="0 0 11 5" aria-hidden>
      <rect x="0.5" y="0.5" width="10" height="4" rx="0.5" fill="#fff" stroke="#505050" strokeWidth="1" />
    </svg>
  );
}

const fmtVal = (px: number, unit: Unit, lang: UiLang) => {
  const v = unit === "cm" ? px / CM : px / 96;
  const num = lang === "en" ? v.toFixed(2) : v.toFixed(2).replace(".", ",");
  return `${num} ${unitSuffix(lang, unit)}`;
};

const H = 20;
const GUTTER = 8;
const R_BG = "#d9d9d9";
const R_BORDER = "#c0c0c0";
const R_SEAM = "#b3b3b3";
const R_HALF = "#727272";
const R_QUARTER = "#a6a6a6";
const R_MINOR = "#bdbdbd";

let sharedRulerUnit: Unit = "cm";
const unitListeners = new Set<(u: Unit) => void>();
function setSharedRulerUnit(u: Unit) {
  sharedRulerUnit = u;
  unitListeners.forEach((fn) => fn(u));
}
function useRulerUnit(): [Unit, (u: Unit) => void] {
  const [unit, setUnit] = useState<Unit>(sharedRulerUnit);
  useEffect(() => {
    unitListeners.add(setUnit);
    return () => { unitListeners.delete(setUnit); };
  }, []);
  return [unit, setSharedRulerUnit];
}

function RulerTrack({
  length,
  marginStart,
  marginEnd,
  dimLength,
  zoom,
  unit,
  vertical,
}: {
  length: number;
  marginStart: number;
  marginEnd: number;
  dimLength: number;
  zoom: number;
  unit: Unit;
  vertical?: boolean;
}) {
  const z = zoom / 100;
  const startM = Math.max(0, Math.min(length, marginStart * CM * z));
  const endM = Math.max(0, Math.min(length, marginEnd * CM * z));
  const endSeam = Math.max(startM, length - endM);
  const seamS = Math.round(startM) + 0.5;
  const seamE = Math.round(endSeam) - 0.5;

  const unitPx = unit === "cm" ? CM : 96;
  const subDiv = unit === "cm" ? 4 : 8;
  const origin = marginStart * CM;
  const minK = -Math.floor((origin / unitPx) * subDiv);
  const maxK = Math.floor(((dimLength - origin) / unitPx) * subDiv);

  const svgTicks: ReactNode[] = [];
  for (let k = minK; k <= maxK; k++) {
    const rawX = (origin + (k / subDiv) * unitPx) * z;
    if (rawX < 4 || rawX > length - 4) continue;
    const isMajor = k % subDiv === 0;
    const isHalf = !isMajor && k % (subDiv / 2) === 0;
    const isQuarter = !isMajor && !isHalf && (subDiv === 4 || k % 2 === 0);
    const snapX = Math.round(rawX) + 0.5;
    if (isMajor) {
      const num = Math.abs(k / subDiv);
      if (num === 0) continue;
      if (Math.abs(rawX - startM) < 8 || Math.abs(rawX - endSeam) < 8) continue;
      svgTicks.push(
        <text
          key={`n${k}`}
          x={rawX}
          y={H / 2}
          className="ru-svg-num"
          transform={vertical ? `rotate(-90 ${rawX} ${H / 2})` : undefined}
        >
          {num}
        </text>
      );
    } else if (isHalf) {
      svgTicks.push(
        <line key={`h${k}`} x1={snapX} y1={6.5} x2={snapX} y2={13.5} stroke={R_HALF} strokeWidth="1" shapeRendering="crispEdges" />
      );
    } else if (isQuarter) {
      svgTicks.push(
        <line key={`q${k}`} x1={snapX} y1={8.5} x2={snapX} y2={11.5} stroke={R_QUARTER} strokeWidth="1" shapeRendering="crispEdges" />
      );
    } else {
      svgTicks.push(
        <line key={`e${k}`} x1={snapX} y1={9.5} x2={snapX} y2={10.5} stroke={R_MINOR} strokeWidth="1" shapeRendering="crispEdges" />
      );
    }
  }

  return (
    <svg className="ruler-svg" width={length} height={H} viewBox={`0 0 ${length} ${H}`} aria-hidden>
      <rect x="0.5" y="0.5" width={Math.max(0, length - 1)} height={H - 1} rx="1.5" fill={R_BG} stroke={R_BORDER} strokeWidth="1" />
      <rect x={startM} y="1" width={Math.max(0, endSeam - startM)} height={H - 2} fill="#ffffff" />
      {startM > 1 && <line x1={seamS} y1="1" x2={seamS} y2={H - 1} stroke={R_SEAM} strokeWidth="1" shapeRendering="crispEdges" />}
      {endM > 1 && <line x1={seamE} y1="1" x2={seamE} y2={H - 1} stroke={R_SEAM} strokeWidth="1" shapeRendering="crispEdges" />}
      {svgTicks}
    </svg>
  );
}

export function Ruler({ c, width }: { c: AppCtx; width: number }) {
  const { ed, page, setPage, zoom, pageDims, uiLang } = c;
  const z = zoom / 100;
  const m = page.margins;
  const [unit, setUnit] = useRulerUnit();
  const [tabType, setTabType] = useState<TabStop["align"]>("left");
  const [guide, setGuide] = useState<null | { x: number; label: string }>(null);
  const [, force] = useState(0);
  const drag = useRef<null | { kind: string; blocks: HTMLElement[]; L: number; F: number; R: number; w: number }>(null);

  useEffect(() => {
    const h = () => force((n) => n + 1);
    document.addEventListener("selectionchange", h);
    return () => document.removeEventListener("selectionchange", h);
  }, []);

  const root = ed.ref.current;
  const blocks = root ? selectedBlocks(root) : [];
  const first = blocks[0];
  const cs = first ? getComputedStyle(first) : null;
  const L = cs ? parseFloat(cs.marginLeft) || 0 : 0;
  const F = cs ? parseFloat(cs.textIndent) || 0 : 0;
  const R = cs ? parseFloat(cs.marginRight) || 0 : 0;
  const tabs: TabStop[] = first ? parseTabsAttr(first.getAttribute("data-tabs")) : [];
  const contentW = pageDims.w - (m.l + m.r) * CM;
  const x0 = m.l * CM * z;
  const step = unit === "cm" ? CM / 10 : 96 / 16;
  const snap = (v: number) => Math.round(v / step) * step;

  const saveTabs = (list: TabStop[], targetBlocks: HTMLElement[]) => {
    const sorted = [...list].sort((a, b) => a.pos - b.pos);
    for (const b of targetBlocks) {
      if (sorted.length) b.setAttribute("data-tabs", JSON.stringify(sorted));
      else b.removeAttribute("data-tabs");
    }
    ed.bump();
    force((n) => n + 1);
  };

  const begin = (kind: string) => (e: ReactPointerEvent) => {
    if (!first) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, blocks, L, F, R, w: contentW };
    const startPx = kind === "first" ? L + F : kind === "right" ? contentW - R : L;
    setGuide({ x: x0 + startPx * z, label: fmtVal(kind === "right" ? R : startPx, unit, uiLang) });
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const rect = (e.currentTarget as HTMLElement).closest(".ruler")!.getBoundingClientRect();
    const px = snap((e.clientX - rect.left) / z - m.l * CM);
    d.blocks.forEach((b) => {
      if (d.kind === "first") {
        b.style.textIndent = Math.round(px - d.L) + "px";
      } else if (d.kind === "left") {
        b.style.marginLeft = Math.max(0, Math.round(px)) + "px";
      } else if (d.kind === "hang") {
        const nl = Math.max(0, px);
        b.style.marginLeft = Math.round(nl) + "px";
        b.style.textIndent = Math.round(d.L + d.F - nl) + "px";
      } else if (d.kind === "right") {
        b.style.marginRight = Math.max(0, Math.round(d.w - px)) + "px";
      }
    });
    const shownVal = d.kind === "right" ? Math.max(0, d.w - px) : d.kind === "first" ? px : Math.max(0, px);
    setGuide({ x: Math.max(0, Math.min(width, x0 + px * z)), label: fmtVal(shownVal, unit, uiLang) });
    force((n) => n + 1);
  };
  const end = () => {
    if (drag.current) {
      drag.current = null;
      setGuide(null);
      ed.bump();
    }
  };

  const dragMargin = (side: "l" | "r") => (e: ReactPointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).closest(".ruler")!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => {
      const x = (ev.clientX - rect.left) / z;
      const cm = side === "l" ? x / CM : (pageDims.w - x) / CM;
      const v = Math.max(0.5, Math.min(8, Math.round(cm * 10) / 10));
      setPage({ margins: { ...m, [side]: v } });
      const gx = side === "l" ? v * CM * z : (pageDims.w - v * CM) * z;
      setGuide({ x: gx, label: fmtVal(v * CM, unit, uiLang) });
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      setGuide(null);
      ed.bump();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  const dragTab = (idx: number) => (e: ReactPointerEvent) => {
    if (!first) return;
    e.preventDefault();
    e.stopPropagation();
    const rulerEl = (e.currentTarget as HTMLElement).closest(".ruler")!;
    const rect = rulerEl.getBoundingClientRect();
    const targetBlocks = [...blocks];
    let curTabs = [...tabs];
    const mv = (ev: PointerEvent) => {
      const dy = ev.clientY - rect.bottom;
      if (dy > 24) {
        setGuide({ x: ev.clientX - rect.left, label: t(uiLang, "removeTabStop") });
        return;
      }
      const px = Math.max(0, Math.min(contentW, snap((ev.clientX - rect.left) / z - m.l * CM)));
      const cm = +(px / CM).toFixed(2);
      curTabs = curTabs.map((t, i) => (i === idx ? { ...t, pos: cm } : t));
      for (const b of targetBlocks) b.setAttribute("data-tabs", JSON.stringify(curTabs));
      setGuide({ x: x0 + px * z, label: `${TAB_GLYPHS[curTabs[idx].align]} ${fmtVal(px, unit, uiLang)}` });
      force((n) => n + 1);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      setGuide(null);
      if (ev.clientY - rect.bottom > 24) {
        saveTabs(curTabs.filter((_, i) => i !== idx), targetBlocks);
      } else {
        saveTabs(curTabs, targetBlocks);
      }
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  const onRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!first || (e.target as HTMLElement).closest(".ru-m, .ru-edge, .ru-tab-btn, .ru-tab-m")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = snap((e.clientX - rect.left) / z - m.l * CM);
    if (px < 4 || px > contentW - 4) return;
    const cm = +(px / CM).toFixed(2);
    if (tabs.some((t) => Math.abs(t.pos - cm) < 0.25)) return;
    saveTabs([...tabs, { pos: cm, align: tabType, leader: "none" }], blocks);
  };

  const leftM = Math.max(0, Math.min(width, m.l * CM * z));
  const rightM = Math.max(0, Math.min(width, m.r * CM * z));
  const rightSeam = width - rightM;
  const mCls = first ? "" : " muted";
  const firstLeft = x0 + (L + F) * z - 5.5;
  const hangLeft = x0 + L * z - 5.5;
  const rightLeft = x0 + (contentW - R) * z - 5.5;

  return (
    <div className="ruler-wrap no-print" style={{ width, position: "relative" }}>
      <div
        className="ruler"
        style={{ width }}
        onClick={onRulerClick}
        onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")}
        title={`${t(uiLang, "rulerHint")} (${unitSuffix(uiLang, unit)})`}
      >
        <RulerTrack length={width} marginStart={m.l} marginEnd={m.r} dimLength={pageDims.w} zoom={zoom} unit={unit} />

        <button
          type="button"
          className="ru-tab-btn"
          style={
            c.view.vRuler
              ? { position: "absolute", left: -(H + GUTTER), top: 0, width: H, height: H }
              : { position: "absolute", left: 2, top: 1, width: 18, height: 18 }
          }
          onClick={(e) => { e.stopPropagation(); setTabType(TAB_TYPES[(TAB_TYPES.indexOf(tabType) + 1) % TAB_TYPES.length]); }}
          title={`Тип табуляции: ${TAB_LABELS[tabType]} (клик меняет)`}
        >
          {TAB_GLYPHS[tabType]}
        </button>

        {tabs.map((t, idx) => (
          <div
            key={`${idx}-${t.pos}`}
            className="ru-tab-m"
            style={{ position: "absolute", left: x0 + t.pos * CM * z - 5, top: 3, width: 10, height: 14, fontSize: 11, fontWeight: 700, color: "#1f2937", cursor: "ew-resize", textAlign: "center", lineHeight: "14px", zIndex: 5, userSelect: "none" }}
            onPointerDown={dragTab(idx)}
            title={`Табуляция ${TAB_LABELS[t.align]} на ${t.pos} см (перетащите вниз для удаления)`}
          >
            {TAB_GLYPHS[t.align]}
          </div>
        ))}

        <div className="ru-edge" style={{ left: leftM - 3 }} onPointerDown={dragMargin("l")} title={t(uiLang, "leftMargin")} />
        <div className="ru-edge" style={{ left: rightSeam - 3 }} onPointerDown={dragMargin("r")} title={t(uiLang, "rightMargin")} />

        <div className={"ru-m ru-first" + mCls} style={{ left: firstLeft }} onPointerDown={begin("first")} onPointerMove={move} onPointerUp={end} title={t(uiLang, "firstLineIndent")}>
          <MarkerFirst />
        </div>
        <div className={"ru-m ru-hang" + mCls} style={{ left: hangLeft }} onPointerDown={begin("hang")} onPointerMove={move} onPointerUp={end} title={t(uiLang, "hangingIndent")}>
          <MarkerUp />
        </div>
        <div className={"ru-m ru-left" + mCls} style={{ left: hangLeft }} onPointerDown={begin("left")} onPointerMove={move} onPointerUp={end} title={t(uiLang, "leftIndent")}>
          <MarkerRect />
        </div>
        <div className={"ru-m ru-right" + mCls} style={{ left: rightLeft }} onPointerDown={begin("right")} onPointerMove={move} onPointerUp={end} title={t(uiLang, "rightIndent")}>
          <MarkerUp />
        </div>

        {guide && (
          <>
            <div className="ru-guide" style={{ left: Math.round(guide.x) }} />
            <div className="ru-tip" style={{ left: Math.max(24, Math.min(width - 24, guide.x)) }}>
              {guide.label}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Exact vertical copy of the horizontal .ruler bar (rotated 90deg clockwise, 8px left of the page). */
export function VerticalRuler({ c, height }: { c: AppCtx; height: number }) {
  const { ed, page, setPage, zoom, pageDims, pages, uiLang } = c;
  const z = zoom / 100;
  const ph = pageDims.h * z;
  const m = page.margins;
  const [unit, setUnit] = useRulerUnit();
  const [guide, setGuide] = useState<null | { y: number; label: string }>(null);
  const pageCount = Math.max(1, pages || 1);

  const dragMarginV = (side: "t" | "b", baseY: number) => (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).closest(".vruler")!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => {
      const y = (ev.clientY - rect.top - baseY) / z;
      const cm = side === "t" ? y / CM : (pageDims.h - y) / CM;
      const v = Math.max(0.5, Math.min(8, Math.round(cm * 10) / 10));
      setPage({ margins: { ...m, [side]: v } });
      const gy = baseY + (side === "t" ? v * CM * z : (pageDims.h - v * CM) * z);
      setGuide({ y: Math.max(0, Math.min(height, gy)), label: fmtVal(v * CM, unit, uiLang) });
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      setGuide(null);
      ed.bump();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  return (
    <div
      className="vruler no-print"
      style={{ width: H, height, position: "absolute", left: -(H + GUTTER), top: 0 }}
      onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")}
      title={`${t(uiLang, "vrulerHint")} (${unitSuffix(uiLang, unit)})`}
    >
      {Array.from({ length: pageCount }, (_, p) => {
        const baseY = p * ph;
        if (baseY >= height) return null;
        const barH = Math.min(ph, height - baseY);
        const topM = Math.max(0, Math.min(barH, m.t * CM * z));
        const botM = Math.max(0, Math.min(barH, m.b * CM * z));
        const botSeam = Math.max(topM, barH - botM);
        return (
          <div
            key={`vp-${p}`}
            className="ruler"
            style={{
              width: barH,
              position: "absolute",
              left: H,
              top: baseY,
              transformOrigin: "0 0",
              transform: "rotate(90deg)",
            }}
          >
            <RulerTrack length={barH} marginStart={m.t} marginEnd={m.b} dimLength={pageDims.h} zoom={zoom} unit={unit} vertical />
            <div className="ru-edge" style={{ left: topM - 3 }} onPointerDown={dragMarginV("t", baseY)} title={t(uiLang, "topMargin")} />
            <div className="ru-edge" style={{ left: botSeam - 3 }} onPointerDown={dragMarginV("b", baseY)} title={t(uiLang, "bottomMargin")} />
          </div>
        );
      })}

      {guide && (
        <>
          <div className="ru-guide-v" style={{ top: Math.round(guide.y), left: H + GUTTER, width: Math.round(pageDims.w * z) }} />
          <div className="ru-tip-v" style={{ top: Math.max(12, Math.min(height - 12, guide.y)) }}>
            {guide.label}
          </div>
        </>
      )}
    </div>
  );
}


