/* Interactive horizontal & vertical rulers styled after Microsoft Word 365:
 * - Both rulers share identical native SVG geometry (no CSS rotation blur):
 *   pixel-snapped margin zones, crisp 1px margin seams, upright centered numerals, hairline sub-ticks
 * - Always-visible authentic Word hourglass indent markers (first-line, hanging, left, right)
 * - Dashed guide line and live measurement tooltip while dragging margins, indents, or tab stops
 * - Corner tab-stop selector always sits cleanly outside the ruler track
 * - Double-click toggles cm ↔ inches. Every drag commits one logical Undo step. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CM, type AppCtx } from "./types";
import { parseTabsAttr, type TabStop } from "./modals/ParagraphModal";
import { t, tr, unitSuffix, type UiLang } from "./i18n";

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
    <svg width="11" height="7" viewBox="0 0 11 7" aria-hidden>
      <path d="M5.5 0.5L10.5 3.8V6.5H0.5V3.8Z" fill="#fff" stroke="#505050" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
function MarkerRect() {
  return (
    <svg width="11" height="4" viewBox="0 0 11 4" aria-hidden>
      <rect x="0.5" y="0.5" width="10" height="3" rx="0.5" fill="#fff" stroke="#505050" strokeWidth="1" />
    </svg>
  );
}

const fmtVal = (px: number, unit: Unit, lang: UiLang) => {
  const v = unit === "cm" ? px / CM : px / 96;
  const fixed = v.toFixed(2);
  const num = lang === "en" || lang === "ja" || lang === "ko" || lang === "zh" || lang === "ar" ? fixed : fixed.replace(".", ",");
  return `${num} ${unitSuffix(lang, unit)}`;
};

const H = 20;
const GUTTER = 8;
const R_BG = "#d9d9d9";
const R_BORDER = "#c0c0c0";
const R_SEAM = "#b0b0b0";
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

/** Shared native SVG ruler track renderer for both horizontal and vertical orientations.
 *  Zero CSS rotation ensures pixel-identical crisp edges, borders, font weight, and shadow alignment. */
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
  const len = Math.max(0, Math.round(length));
  const rawStart = Math.max(0, Math.min(len, marginStart * CM * z));
  const rawEnd = Math.max(0, Math.min(len, marginEnd * CM * z));
  const startPx = Math.round(rawStart);
  const endPx = Math.max(startPx, Math.round(len - rawEnd));
  const activeLen = Math.max(0, endPx - startPx);

  const unitPx = unit === "cm" ? CM : 96;
  const subDiv = unit === "cm" ? 4 : 8;
  const origin = marginStart * CM;
  const minK = -Math.floor((origin / unitPx) * subDiv);
  const maxK = Math.floor(((dimLength - origin) / unitPx) * subDiv);

  const svgTicks: ReactNode[] = [];
  for (let k = minK; k <= maxK; k++) {
    const rawPos = (origin + (k / subDiv) * unitPx) * z;
    if (rawPos < 5 || rawPos > len - 5) continue;
    const isMajor = k % subDiv === 0;
    const isHalf = !isMajor && k % (subDiv / 2) === 0;
    const isQuarter = !isMajor && !isHalf && (subDiv === 4 || k % 2 === 0);
    const px = Math.round(rawPos);

    if (isMajor) {
      const num = Math.abs(k / subDiv);
      if (num === 0) continue;
      if (Math.abs(px - startPx) < 9 || Math.abs(px - endPx) < 9) continue;
      svgTicks.push(
        <text
          key={`n${k}`}
          x={vertical ? H / 2 : px + 0.5}
          y={vertical ? px + 0.5 : H / 2}
          className="ru-svg-num"
        >
          {num}
        </text>
      );
    } else if (isHalf) {
      svgTicks.push(
        vertical
          ? <rect key={`h${k}`} x={6} y={px} width={8} height={1} fill={R_HALF} />
          : <rect key={`h${k}`} x={px} y={6} width={1} height={8} fill={R_HALF} />
      );
    } else if (isQuarter) {
      svgTicks.push(
        vertical
          ? <rect key={`q${k}`} x={8} y={px} width={4} height={1} fill={R_QUARTER} />
          : <rect key={`q${k}`} x={px} y={8} width={1} height={4} fill={R_QUARTER} />
      );
    } else {
      svgTicks.push(
        vertical
          ? <rect key={`e${k}`} x={9} y={px} width={2} height={1} fill={R_MINOR} />
          : <rect key={`e${k}`} x={px} y={9} width={1} height={2} fill={R_MINOR} />
      );
    }
  }

  const w = vertical ? H : len;
  const h = vertical ? len : H;

  return (
    <svg className="ruler-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {/* Margin background track */}
      <rect x="0" y="0" width={w} height={h} fill={R_BG} />
      {/* Active white printable region */}
      {activeLen > 0 && (
        vertical
          ? <rect x="1" y={startPx} width={H - 2} height={activeLen} fill="#ffffff" />
          : <rect x={startPx} y="1" width={activeLen} height={H - 2} fill="#ffffff" />
      )}
      {/* Exact 1px integer-aligned outer frame (no sub-pixel blur or double rounding) */}
      <rect x="0" y="0" width={w} height={1} fill={R_BORDER} />
      <rect x="0" y={Math.max(0, h - 1)} width={w} height={1} fill={R_BORDER} />
      <rect x="0" y="0" width={1} height={h} fill={R_BORDER} />
      <rect x={Math.max(0, w - 1)} y="0" width={1} height={h} fill={R_BORDER} />
      {/* Exact 1px integer-aligned margin boundary seams */}
      {startPx > 1 && (
        vertical
          ? <rect x="1" y={startPx} width={H - 2} height={1} fill={R_SEAM} />
          : <rect x={startPx} y="1" width={1} height={H - 2} fill={R_SEAM} />
      )}
      {len - endPx > 1 && (
        vertical
          ? <rect x="1" y={endPx - 1} width={H - 2} height={1} fill={R_SEAM} />
          : <rect x={endPx - 1} y="1" width={1} height={H - 2} fill={R_SEAM} />
      )}
      {svgTicks}
    </svg>
  );
}

export function Ruler({ c, width, hasVRuler = false }: { c: AppCtx; width: number; hasVRuler?: boolean }) {
  const { ed, page, setPage, zoom, pageDims, uiLang } = c;
  const z = zoom / 100;
  const m = page.margins;
  const gutterCm = page.gutter ?? 0;
  const leftTotalCm = m.l + gutterCm;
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
  const wPx = Math.round(width);
  const contentW = pageDims.w - (leftTotalCm + m.r) * CM;
  const x0 = leftTotalCm * CM * z;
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
    const px = snap((e.clientX - rect.left) / z - leftTotalCm * CM);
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
    setGuide({ x: Math.max(0, Math.min(wPx, x0 + px * z)), label: fmtVal(shownVal, unit, uiLang) });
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
      const cm = side === "l" ? x / CM - gutterCm : (pageDims.w - x) / CM;
      const v = Math.max(0.5, Math.min(8, Math.round(cm * 10) / 10));
      setPage({ margins: { ...m, [side]: v } });
      const gx = side === "l" ? (v + gutterCm) * CM * z : (pageDims.w - v * CM) * z;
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
      const px = Math.max(0, Math.min(contentW, snap((ev.clientX - rect.left) / z - leftTotalCm * CM)));
      const cm = +(px / CM).toFixed(2);
      curTabs = curTabs.map((tb, i) => (i === idx ? { ...tb, pos: cm } : tb));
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
    const px = snap((e.clientX - rect.left) / z - leftTotalCm * CM);
    if (px < 4 || px > contentW - 4) return;
    const cm = +(px / CM).toFixed(2);
    if (tabs.some((tb) => Math.abs(tb.pos - cm) < 0.25)) return;
    saveTabs([...tabs, { pos: cm, align: tabType, leader: "none" }], blocks);
  };

  const leftM = Math.round(Math.max(0, Math.min(wPx, leftTotalCm * CM * z)));
  const rightM = Math.round(Math.max(0, Math.min(wPx, m.r * CM * z)));
  const rightSeam = wPx - rightM;
  const mCls = first ? "" : " muted";
  const firstLeft = x0 + (L + F) * z - 5.5;
  const hangLeft = x0 + L * z - 5.5;
  const rightLeft = x0 + (contentW - R) * z - 5.5;

  const tabBtnTitle = `${tr(uiLang, "Тип табуляции")}: ${tr(uiLang, TAB_LABELS[tabType])}`;

  return (
    <div className="ruler-wrap no-print" style={{ width: wPx, position: "relative" }}>
      <div
        className="ruler ruler-h"
        style={{ width: wPx }}
        onClick={onRulerClick}
        onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")}
        title={`${t(uiLang, "rulerHint")} (${unitSuffix(uiLang, unit)})`}
      >
        <RulerTrack length={wPx} marginStart={leftTotalCm} marginEnd={m.r} dimLength={pageDims.w} zoom={zoom} unit={unit} />

        {/* Corner tab-stop selector: docks above vertical ruler when visible, or flush left of horizontal ruler */}
        <button
          type="button"
          className="ru-tab-btn"
          style={{ position: "absolute", left: -(H + (hasVRuler ? GUTTER : 4)), top: 0, width: H, height: H }}
          onClick={(e) => { e.stopPropagation(); setTabType(TAB_TYPES[(TAB_TYPES.indexOf(tabType) + 1) % TAB_TYPES.length]); }}
          title={tabBtnTitle}
          aria-label={tabBtnTitle}
        >
          {TAB_GLYPHS[tabType]}
        </button>

        {tabs.map((tb, idx) => (
          <div
            key={`${idx}-${tb.pos}`}
            className="ru-tab-m"
            style={{ position: "absolute", left: x0 + tb.pos * CM * z - 5, top: 3, width: 10, height: 14, fontSize: 11, fontWeight: 700, color: "#1f2937", cursor: "ew-resize", textAlign: "center", lineHeight: "14px", zIndex: 5, userSelect: "none" }}
            onPointerDown={dragTab(idx)}
            title={`${tr(uiLang, TAB_LABELS[tb.align])} · ${fmtVal(tb.pos * CM, unit, uiLang)}`}
          >
            {TAB_GLYPHS[tb.align]}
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
            <div className="ru-tip" style={{ left: Math.max(24, Math.min(wPx - 24, guide.x)) }}>
              {guide.label}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Native vertical ruler matching the horizontal .ruler bar pixel-for-pixel (no CSS rotation). */
export function VerticalRuler({ c, height }: { c: AppCtx; height: number }) {
  const { ed, page, setPage, zoom, pageDims, pages, uiLang } = c;
  const z = zoom / 100;
  const ph = pageDims.h * z;
  const totalH = Math.round(height);
  const m = page.margins;
  const [unit, setUnit] = useRulerUnit();
  const [guide, setGuide] = useState<null | { y: number; label: string }>(null);
  const pageCount = Math.max(1, pages || 1);

  const getSectionForPage = (p: number): { el: HTMLElement | null; margins: typeof m } => {
    const root = ed.ref.current;
    if (!root) return { el: null, margins: m };
    const secs = Array.from(root.querySelectorAll<HTMLElement>(".secbrk[data-sec-page]"));
    if (!secs.length) return { el: null, margins: m };
    const pageTopUnscaled = p * pageDims.h;
    let active: HTMLElement | null = null;
    for (const sec of secs) {
      const top = sec.offsetTop;
      if (top <= pageTopUnscaled + 16) active = sec;
      else break;
    }
    if (!active) return { el: null, margins: m };
    try {
      const sp = JSON.parse(active.getAttribute("data-sec-page") || "{}");
      if (sp.margins && typeof sp.margins === "object") {
        return {
          el: active,
          margins: {
            t: typeof sp.margins.t === "number" ? sp.margins.t : m.t,
            b: typeof sp.margins.b === "number" ? sp.margins.b : m.b,
            l: typeof sp.margins.l === "number" ? sp.margins.l : m.l,
            r: typeof sp.margins.r === "number" ? sp.margins.r : m.r,
          },
        };
      }
    } catch { /* ignore malformed JSON */ }
    return { el: active, margins: m };
  };

  const dragMarginV = (side: "t" | "b", baseY: number, pageIdx: number) => (e: ReactPointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).closest(".vruler")!.getBoundingClientRect();
    const secInfo = getSectionForPage(pageIdx);
    const mv = (ev: PointerEvent) => {
      const y = (ev.clientY - rect.top - baseY) / z;
      const cm = side === "t" ? y / CM : (pageDims.h - y) / CM;
      const v = Math.max(0.5, Math.min(8, Math.round(cm * 10) / 10));
      if (secInfo.el) {
        try {
          const sp = JSON.parse(secInfo.el.getAttribute("data-sec-page") || "{}");
          sp.margins = { ...secInfo.margins, [side]: v };
          secInfo.el.setAttribute("data-sec-page", JSON.stringify(sp));
          ed.bump();
        } catch {
          setPage({ margins: { ...m, [side]: v } });
        }
      } else {
        setPage({ margins: { ...m, [side]: v } });
      }
      const gy = baseY + (side === "t" ? v * CM * z : (pageDims.h - v * CM) * z);
      setGuide({ y: Math.max(0, Math.min(totalH, gy)), label: fmtVal(v * CM, unit, uiLang) });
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
      style={{ width: H, height: totalH, position: "absolute", left: -(H + GUTTER), top: 0 }}
      onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")}
      title={`${t(uiLang, "vrulerHint")} (${unitSuffix(uiLang, unit)})`}
    >
      {Array.from({ length: pageCount }, (_, p) => {
        const baseY = Math.round(p * ph);
        const nextY = p === pageCount - 1 ? totalH : Math.round((p + 1) * ph);
        if (baseY >= totalH) return null;
        const barH = Math.max(0, nextY - baseY);
        const pm = getSectionForPage(p).margins;
        const topM = Math.round(Math.max(0, Math.min(barH, pm.t * CM * z)));
        const botM = Math.round(Math.max(0, Math.min(barH, pm.b * CM * z)));
        const botSeam = Math.max(topM, barH - botM);
        return (
          <div
            key={`vp-${p}`}
            className="ruler ruler-v"
            style={{ width: H, height: barH, position: "absolute", left: 0, top: baseY }}
          >
            <RulerTrack length={barH} marginStart={pm.t} marginEnd={pm.b} dimLength={pageDims.h} zoom={zoom} unit={unit} vertical />
            <div className="ru-edge-v" style={{ top: topM - 3 }} onPointerDown={dragMarginV("t", baseY, p)} title={t(uiLang, "topMargin")} />
            <div className="ru-edge-v" style={{ top: botSeam - 3 }} onPointerDown={dragMarginV("b", baseY, p)} title={t(uiLang, "bottomMargin")} />
          </div>
        );
      })}

      {guide && (
        <>
          <div className="ru-guide-v" style={{ top: Math.round(guide.y), left: H + GUTTER, width: Math.round(pageDims.w * z) }} />
          <div className="ru-tip-v" style={{ top: Math.max(12, Math.min(totalH - 12, guide.y)) }}>
            {guide.label}
          </div>
        </>
      )}
    </div>
  );
}
