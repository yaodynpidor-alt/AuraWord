"use client";
import { useRef, useState } from "react";
import { CM, pageDims } from "@/lib/types";
import type { App } from "./AuraWord";

type Drag = "left" | "first" | "right" | null;

export function Ruler({ app }: { app: App }) {
  const { doc, zoom, indents } = app;
  const d = pageDims(doc.page);
  const m = doc.page.margins;
  const W = d.w * zoom;
  const ml = m.left * CM * zoom;
  const mr = m.right * CM * zoom;
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ kind: Drag; left: number; first: number; right: number } | null>(null);
  const cur = drag ?? { kind: null as Drag, ...indents };
  const leftX = ml + cur.left * zoom;
  const firstX = leftX + cur.first * zoom;
  const rightX = W - mr - cur.right * zoom;

  const ticks = [];
  const cmPx = CM * zoom;
  for (let i = -Math.floor(m.left); i <= Math.floor(d.wcm - m.left); i++) {
    const x = ml + i * cmPx;
    if (x < 0 || x > W) continue;
    ticks.push(<line key={"t" + i} x1={x} x2={x} y1={13} y2={19} stroke="var(--text2)" />);
    if (i !== 0 && zoom > 0.4) ticks.push(<text key={"n" + i} x={x} y={11} fontSize={9} textAnchor="middle" fill="var(--text2)">{Math.abs(i)}</text>);
    const hx = x + cmPx / 2;
    if (hx < W && hx > 0) ticks.push(<line key={"h" + i} x1={hx} x2={hx} y1={15} y2={18} stroke="var(--text2)" />);
  }

  const start = (kind: Drag) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    setDrag({ kind, ...indents });
  };
  const posOf = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return (e.clientX - r.left) / zoom;
  };
  const snap = (v: number) => Math.round(v / (CM / 10)) * (CM / 10);
  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const xp = posOf(e);
    const rel = snap(xp - m.left * CM);
    if (drag.kind === "left") setDrag({ ...drag, first: drag.first + drag.left - rel, left: Math.max(0, rel) });
    else if (drag.kind === "first") setDrag({ ...drag, first: rel - drag.left });
    else if (drag.kind === "right") setDrag({ ...drag, right: Math.max(0, snap(d.w - m.right * CM - xp)) });
  };
  const end = () => {
    if (!drag) return;
    const v = drag;
    setDrag(null);
    if (v.kind === "right") app.act.setIndentFromRuler({ right: v.right });
    else app.act.setIndentFromRuler({ left: v.left, first: v.first });
  };

  return (
    <div style={{ position: "sticky", top: 0, zIndex: 5, height: 24, background: "var(--ribbon)", borderBottom: "1px solid var(--line)" }} aria-label="Горизонтальная линейка" role="group" onMouseDown={(e) => e.preventDefault()}>
      <svg ref={svg} width={W} height={24} style={{ display: "block", margin: "0 auto", userSelect: "none" }} onPointerMove={move} onPointerUp={end}>
        <rect x={0} y={4} width={W} height={16} fill="var(--input)" />
        <rect x={0} y={4} width={ml} height={16} fill="var(--line)" />
        <rect x={W - mr} y={4} width={mr} height={16} fill="var(--line)" />
        {ticks}
        <g style={{ cursor: "ew-resize" }}>
          <polygon points={`${firstX - 5},2 ${firstX + 5},2 ${firstX},9`} fill="var(--accent)" onPointerDown={start("first")}><title>Отступ первой строки</title></polygon>
          <polygon points={`${leftX - 5},22 ${leftX + 5},22 ${leftX},15`} fill="var(--accent)" onPointerDown={start("left")}><title>Выступ / отступ слева</title></polygon>
          <polygon points={`${rightX - 5},22 ${rightX + 5},22 ${rightX},15`} fill="var(--accent)" onPointerDown={start("right")}><title>Отступ справа</title></polygon>
        </g>
      </svg>
    </div>
  );
}
