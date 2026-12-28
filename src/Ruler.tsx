/* Interactive horizontal ruler: page margins, first-line / hanging / left / right indent markers of the paragraph(s) in the selection,
 * cm ↔ inch units. Every drag is one logical operation (one Undo step) and changes the real paragraph properties (margin-left, text-indent,
 * margin-right → w:ind in DOCX) – there is no separate "ruler state". */
import { useEffect, useRef, useState } from "react";
import { CM, type AppCtx } from "./types";

const BLOCKS = "P,H1,H2,H3,H4,H5,H6,LI,BLOCKQUOTE,PRE,DIV";
function selectedBlocks(root: HTMLElement): HTMLElement[] {
  const s = window.getSelection(); if (!s || !s.rangeCount || !root.contains(s.anchorNode)) return [];
  const r = s.getRangeAt(0);
  const top = (n: Node) => { let e: Node | null = n; while (e && e.parentNode !== root) e = e.parentNode; return e as HTMLElement | null; };
  const a = top(r.startContainer), b = top(r.endContainer); if (!a || !b) return [];
  const out: HTMLElement[] = []; let e: Element | null = a as Element;
  while (e) { if (BLOCKS.includes((e as HTMLElement).tagName) && !e.classList.contains("aw-shape") && !e.classList.contains("smartart") && !e.classList.contains("pgbrk")) out.push(e as HTMLElement); if (e === b) break; e = e.nextElementSibling; }
  return out;
}
type Unit = "cm" | "in";
export function Ruler({ c, width }: { c: AppCtx; width: number }) {
  const { ed, page, setPage, zoom, pageDims } = c;
  const z = zoom / 100, m = page.margins;
  const [unit, setUnit] = useState<Unit>("cm");
  const [, force] = useState(0);
  const drag = useRef<null | { kind: string; blocks: HTMLElement[]; L: number; F: number; R: number; w: number }>(null);
  useEffect(() => { const h = () => force((n) => n + 1); document.addEventListener("selectionchange", h); return () => document.removeEventListener("selectionchange", h); }, []);
  const root = ed.ref.current;
  const blocks = root ? selectedBlocks(root) : [];
  const first = blocks[0];
  const cs = first ? getComputedStyle(first) : null;
  const L = cs ? parseFloat(cs.marginLeft) + (first.tagName === "LI" ? 0 : 0) : 0, F = cs ? parseFloat(cs.textIndent) || 0 : 0, R = cs ? parseFloat(cs.marginRight) : 0;
  const contentW = pageDims.w - (m.l + m.r) * CM;
  const x0 = m.l * CM * z;
  const step = unit === "cm" ? CM / 10 : 96 / 16;
  const snap = (v: number) => Math.round(v / step) * step;

  const begin = (kind: string) => (e: React.PointerEvent) => {
    if (!first) return; e.preventDefault(); e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind, blocks, L, F, R, w: contentW };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const rect = (e.currentTarget as HTMLElement).closest(".ruler")!.getBoundingClientRect();
    const px = snap((e.clientX - rect.left) / z - m.l * CM); // position inside the text column
    d.blocks.forEach((b) => {
      if (d.kind === "first") { b.style.textIndent = Math.round(px - d.L) + "px"; }
      else if (d.kind === "left") { const nl = Math.max(0, px); b.style.marginLeft = Math.round(nl) + "px"; }
      else if (d.kind === "hang") { const nl = Math.max(0, px); b.style.marginLeft = Math.round(nl) + "px"; b.style.textIndent = Math.round(d.L + d.F - nl) + "px"; }
      else if (d.kind === "right") { b.style.marginRight = Math.max(0, Math.round(d.w - px)) + "px"; }
    });
    force((n) => n + 1);
  };
  const end = () => { if (drag.current) { drag.current = null; ed.bump(); } };
  const dragMargin = (side: "l" | "r") => (e: React.PointerEvent) => {
    e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).closest(".ruler")!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => { const x = (ev.clientX - rect.left) / z; const cm = side === "l" ? x / CM : (pageDims.w - x) / CM; const v = Math.max(0.5, Math.min(8, Math.round(cm * 10) / 10)); setPage({ margins: { ...m, [side]: v } }); };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); ed.bump(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  const unitPx = unit === "cm" ? CM : 96;
  const ticks = Math.floor(pageDims.w / unitPx);
  const lbl = (i: number) => { const v = Math.abs(i - Math.round(m.l * CM / unitPx)); return v; };
  return (
    <div className="ruler-wrap no-print" style={{ width }}>
      <div className="ruler" style={{ width }} onDoubleClick={() => setUnit(unit === "cm" ? "in" : "cm")} title={`Линейка (${unit === "cm" ? "см" : "дюймы"}) — двойной щелчок переключает единицы`}>
        <div className="ruler-margin" style={{ width: m.l * CM * z }} />
        <div className="ruler-margin" style={{ right: 0, width: m.r * CM * z }} />
        <div className="ru-edge" style={{ left: m.l * CM * z - 2 }} onPointerDown={dragMargin("l")} title="Левое поле" />
        <div className="ru-edge" style={{ left: (pageDims.w - m.r * CM) * z - 2 }} onPointerDown={dragMargin("r")} title="Правое поле" />
        {Array.from({ length: ticks * 2 + 2 }, (_, i) => { const half = i % 2; const pos = (i * unitPx) / 2; if (pos > pageDims.w) return null; return <span key={i} className={"ruler-tick" + (half ? " half" : "")} style={{ left: pos * z }}>{!half && i > 0 && lbl(i / 2) > 0 ? lbl(i / 2) : ""}</span>; })}
        {first && (
          <>
            <div className="ru-m ru-first" style={{ left: x0 + (L + F) * z - 5 }} onPointerDown={begin("first")} onPointerMove={move} onPointerUp={end} title="Отступ первой строки" />
            <div className="ru-m ru-hang" style={{ left: x0 + L * z - 5 }} onPointerDown={begin("hang")} onPointerMove={move} onPointerUp={end} title="Выступ" />
            <div className="ru-m ru-left" style={{ left: x0 + L * z - 5 }} onPointerDown={begin("left")} onPointerMove={move} onPointerUp={end} title="Отступ слева" />
            <div className="ru-m ru-right" style={{ left: x0 + (contentW - R) * z - 5 }} onPointerDown={begin("right")} onPointerMove={move} onPointerUp={end} title="Отступ справа" />
          </>
        )}
      </div>
    </div>
  );
}
