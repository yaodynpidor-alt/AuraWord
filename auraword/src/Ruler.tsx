/* Interactive horizontal ruler styled after Microsoft Word:
 * - Slim borderless bar with gray margin zones (#d9d9d9) and crisp white text area
 * - Centered major numerals (no tick cutting through numbers), medium half-unit & short sub-unit ticks
 * - Authentic Word white-filled, dark-outlined hourglass indent markers (first-line, hanging, left, right)
 * - Double-click toggles cm ↔ inches. Every drag is one logical Undo step modifying real paragraph CSS. */
import { useEffect, useRef, useState } from "react";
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
    if (BLOCKS.includes((e as HTMLElement).tagName) && !e.classList.contains("aw-shape") && !e.classList.contains("smartart") && !e.classList.contains("pgbrk")) {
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
      <path d="M0.5 0.5H10.5V3.6L5.5 7.5L0.5 3.6Z" fill="#fff" stroke="#5a5a5a" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
function MarkerUp() {
  return (
    <svg width="11" height="8" viewBox="0 0 11 8" aria-hidden>
      <path d="M5.5 0.5L10.5 4.4V7.5H0.5V4.4Z" fill="#fff" stroke="#5a5a5a" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}
function MarkerRect() {
  return (
    <svg width="11" height="6" viewBox="0 0 11 6" aria-hidden>
      <rect x="0.5" y="0.5" width="10" height="5" fill="#fff" stroke="#5a5a5a" strokeWidth="1" />
    </svg>
  );
}

export function Ruler({ c, width }: { c: AppCtx; width: number }) {
  const { ed, page, setPage, zoom, pageDims } = c;
  const z = zoom / 100, m = page.margins;
  const [unit, setUnit] = useState<Unit>("cm");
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

  const begin = (kind: string) => (e: React.PointerEvent) => {
    if (!first) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, blocks, L, F, R, w: contentW };
  };
  const move = (e: React.PointerEvent) => {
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
    force((n) => n + 1);
  };
  const end = () => {
    if (drag.current) {
      drag.current = null;
      ed.bump();
    }
  };

  const dragMargin = (side: "l" | "r") => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).closest(".ruler")!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => {
      const x = (ev.clientX - rect.left) / z;
      const cm = side === "l" ? x / CM : (pageDims.w - x) / CM;
      const v = Math.max(0.5, Math.min(8, Math.round(cm * 10) / 10));
      setPage({ margins: { ...m, [side]: v } });
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      ed.bump();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  const unitPx = unit === "cm" ? CM : 96;
  const subDiv = unit === "cm" ? 4 : 8; // quarter-cm (2.5mm) or eighth-inch ticks like Word
  const originX = m.l * CM;
  const minK = -Math.floor((originX / unitPx) * subDiv);
  const maxK = Math.floor(((pageDims.w - originX) / unitPx) * subDiv);

  const ticks: React.ReactNode[] = [];
  for (let k = minK; k <= maxK; k++) {
    const posPx = (originX + (k / subDiv) * unitPx) * z;
    if (posPx < 2 || posPx > width - 2) continue;
    const isMajor = k % subDiv === 0;
    const isHalf = !isMajor && k % (subDiv / 2) === 0;
    if (isMajor) {
      const num = Math.abs(k / subDiv);
      if (num === 0) continue; // Word leaves the 0 margin seam clean
      ticks.push(
        <span key={k} className="ru-num" style={{ left: posPx }}>{num}</span>
      );
    } else if (isHalf) {
      ticks.push(
        <span key={k} className="ru-tick ru-tick-half" style={{ left: posPx }} />
      );
    } else {
      ticks.push(
        <span key={k} className="ru-tick ru-tick-sub" style={{ left: posPx }} />
      );
    }
  }

  return (
    <div className="ruler-wrap no-print" style={{ width }}>
      <div
        className="ruler"
        style={{ width }}
        onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")}
        title={`Линейка (${unit === "cm" ? "см" : "дюймы"}) — двойной щелчок переключает единицы`}
      >
        <div className="ruler-margin" style={{ left: 0, width: m.l * CM * z }} />
        <div className="ruler-margin" style={{ right: 0, width: m.r * CM * z }} />
        <div className="ru-edge" style={{ left: m.l * CM * z - 3 }} onPointerDown={dragMargin("l")} title="Левое поле" />
        <div className="ru-edge" style={{ left: (pageDims.w - m.r * CM) * z - 3 }} onPointerDown={dragMargin("r")} title="Правое поле" />
        {ticks}
        {first && (
          <>
            <div className="ru-m ru-first" style={{ left: x0 + (L + F) * z - 5.5 }} onPointerDown={begin("first")} onPointerMove={move} onPointerUp={end} title="Отступ первой строки">
              <MarkerFirst />
            </div>
            <div className="ru-m ru-hang" style={{ left: x0 + L * z - 5.5 }} onPointerDown={begin("hang")} onPointerMove={move} onPointerUp={end} title="Выступ">
              <MarkerUp />
            </div>
            <div className="ru-m ru-left" style={{ left: x0 + L * z - 5.5 }} onPointerDown={begin("left")} onPointerMove={move} onPointerUp={end} title="Отступ слева">
              <MarkerRect />
            </div>
            <div className="ru-m ru-right" style={{ left: x0 + (contentW - R) * z - 5.5 }} onPointerDown={begin("right")} onPointerMove={move} onPointerUp={end} title="Отступ справа">
              <MarkerUp />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
