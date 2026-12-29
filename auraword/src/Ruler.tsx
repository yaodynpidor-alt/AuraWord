/* Interactive horizontal ruler styled after Microsoft Word 365:
 * - Pixel-snapped SVG track with soft margin zones, crisp 1px margin seams, centered numerals, and hairline sub-ticks
 * - Always-visible authentic Word hourglass indent markers (first-line, hanging, left, right)
 * - Dashed vertical guide line and live measurement tooltip while dragging margins or indents
 * - Double-click toggles cm ↔ inches. Every drag commits one logical Undo step modifying paragraph CSS. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CM, type AppCtx } from "./types";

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

const fmtVal = (px: number, unit: Unit) => {
  const v = unit === "cm" ? px / CM : px / 96;
  return `${v.toFixed(unit === "cm" ? 2 : 2).replace(".", ",")} ${unit === "cm" ? "см" : "дюйм"}`;
};

const H = 20;

export function Ruler({ c, width }: { c: AppCtx; width: number }) {
  const { ed, page, setPage, zoom, pageDims } = c;
  const z = zoom / 100;
  const m = page.margins;
  const [unit, setUnit] = useState<Unit>("cm");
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
  const contentW = pageDims.w - (m.l + m.r) * CM;
  const x0 = m.l * CM * z;
  const step = unit === "cm" ? CM / 10 : 96 / 16;
  const snap = (v: number) => Math.round(v / step) * step;

  const begin = (kind: string) => (e: ReactPointerEvent) => {
    if (!first) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, blocks, L, F, R, w: contentW };
    const startPx = kind === "first" ? L + F : kind === "right" ? contentW - R : L;
    setGuide({ x: x0 + startPx * z, label: fmtVal(kind === "right" ? R : startPx, unit) });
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
    setGuide({ x: Math.max(0, Math.min(width, x0 + px * z)), label: fmtVal(shownVal, unit) });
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
      setGuide({ x: gx, label: fmtVal(v * CM, unit) });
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

  const leftM = Math.max(0, Math.min(width, m.l * CM * z));
  const rightM = Math.max(0, Math.min(width, m.r * CM * z));
  const rightSeam = width - rightM;
  const seamL = Math.round(leftM) + 0.5;
  const seamR = Math.round(rightSeam) - 0.5;

  const unitPx = unit === "cm" ? CM : 96;
  const subDiv = unit === "cm" ? 4 : 8;
  const originX = m.l * CM;
  const minK = -Math.floor((originX / unitPx) * subDiv);
  const maxK = Math.floor(((pageDims.w - originX) / unitPx) * subDiv);

  const svgTicks: ReactNode[] = [];
  for (let k = minK; k <= maxK; k++) {
    const rawX = (originX + (k / subDiv) * unitPx) * z;
    if (rawX < 4 || rawX > width - 4) continue;
    const isMajor = k % subDiv === 0;
    const isHalf = !isMajor && k % (subDiv / 2) === 0;
    const isQuarter = !isMajor && !isHalf && (subDiv === 4 || k % 2 === 0);
    const snapX = Math.round(rawX) + 0.5;
    if (isMajor) {
      const num = Math.abs(k / subDiv);
      if (num === 0) continue;
      if (Math.abs(rawX - leftM) < 8 || Math.abs(rawX - rightSeam) < 8) continue;
      svgTicks.push(
        <text key={`n${k}`} x={rawX} y={H / 2 + 0.5} className="ru-svg-num">
          {num}
        </text>
      );
    } else if (isHalf) {
      svgTicks.push(
        <line key={`h${k}`} x1={snapX} y1={6.5} x2={snapX} y2={13.5} stroke="#727272" strokeWidth="1" shapeRendering="crispEdges" />
      );
    } else if (isQuarter) {
      svgTicks.push(
        <line key={`q${k}`} x1={snapX} y1={8.5} x2={snapX} y2={11.5} stroke="#a6a6a6" strokeWidth="1" shapeRendering="crispEdges" />
      );
    } else {
      svgTicks.push(
        <line key={`e${k}`} x1={snapX} y1={9.5} x2={snapX} y2={10.5} stroke="#bdbdbd" strokeWidth="1" shapeRendering="crispEdges" />
      );
    }
  }

  const mCls = first ? "" : " muted";
  const firstLeft = x0 + (L + F) * z - 5.5;
  const hangLeft = x0 + L * z - 5.5;
  const rightLeft = x0 + (contentW - R) * z - 5.5;

  return (
    <div className="ruler-wrap no-print" style={{ width }}>
      <div
        className="ruler"
        style={{ width }}
        onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")}
        title={`Линейка (${unit === "cm" ? "см" : "дюймы"}) — двойной щелчок переключает единицы`}
      >
        <svg className="ruler-svg" width={width} height={H} viewBox={`0 0 ${width} ${H}`} aria-hidden>
          <rect x="0.5" y="0.5" width={Math.max(0, width - 1)} height={H - 1} rx="1.5" fill="#d9d9d9" stroke="#c0c0c0" strokeWidth="1" shapeRendering="crispEdges" />
          <rect x={leftM} y="1" width={Math.max(0, rightSeam - leftM)} height={H - 2} fill="#ffffff" />
          {leftM > 1 && <line x1={seamL} y1="1" x2={seamL} y2={H - 1} stroke="#b3b3b3" strokeWidth="1" shapeRendering="crispEdges" />}
          {rightM > 1 && <line x1={seamR} y1="1" x2={seamR} y2={H - 1} stroke="#b3b3b3" strokeWidth="1" shapeRendering="crispEdges" />}
          {svgTicks}
        </svg>

        <div className="ru-edge" style={{ left: leftM - 3 }} onPointerDown={dragMargin("l")} title="Левое поле" />
        <div className="ru-edge" style={{ left: rightSeam - 3 }} onPointerDown={dragMargin("r")} title="Правое поле" />

        <div className={"ru-m ru-first" + mCls} style={{ left: firstLeft }} onPointerDown={begin("first")} onPointerMove={move} onPointerUp={end} title="Отступ первой строки">
          <MarkerFirst />
        </div>
        <div className={"ru-m ru-hang" + mCls} style={{ left: hangLeft }} onPointerDown={begin("hang")} onPointerMove={move} onPointerUp={end} title="Выступ">
          <MarkerUp />
        </div>
        <div className={"ru-m ru-left" + mCls} style={{ left: hangLeft }} onPointerDown={begin("left")} onPointerMove={move} onPointerUp={end} title="Отступ слева">
          <MarkerRect />
        </div>
        <div className={"ru-m ru-right" + mCls} style={{ left: rightLeft }} onPointerDown={begin("right")} onPointerMove={move} onPointerUp={end} title="Отступ справа">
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
