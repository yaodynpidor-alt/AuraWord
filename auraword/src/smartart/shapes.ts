import type { Role } from "./model";

/** one drawable primitive produced by a layout algorithm (absolute px inside the diagram canvas) */
export interface Shp {
  nid?: string; // owning SANode id (selectable / text-editable when set)
  kind: string; // rect round ellipse chevron homePlate rightArrow triangle poly path line hexagon diamond ...
  x: number; y: number; w: number; h: number;
  rot?: number;
  role: Role;
  ci: number; // colour index inside the scheme
  text?: string;
  bullets?: string[];
  fs?: number; // max font size
  pts?: [number, number][];
  d?: string;
  tb?: [number, number, number, number]; // explicit text box
  ta?: "l" | "c" | "r";
  va?: "t" | "m" | "b";
  pic?: boolean; // picture placeholder / image holder
  op?: number; // extra opacity
  bold?: boolean;
  noText?: boolean;
  noPlaceholder?: boolean;
  tier?: number;
  arrow?: boolean; // connector arrows are never selectable
  lineW?: number;
  lineAlpha?: number;
  dash?: string;
  headEnd?: "none" | "triangle" | "open" | "oval" | "diamond";
  tailEnd?: "none" | "triangle" | "open" | "oval" | "diamond";
}

export const FF = "Aptos, Calibri, 'Segoe UI', Arial, sans-serif";
let ctx: CanvasRenderingContext2D | null | undefined;
export function measure(t: string, size: number, bold = false): number {
  if (ctx === undefined) {
    try { ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null; } catch { ctx = null; }
  }
  if (!ctx) return t.length * size * 0.52;
  ctx.font = `${bold ? 700 : 400} ${size}px ${FF}`;
  return ctx.measureText(t).width;
}
export function wrap(text: string, maxW: number, size: number, bold = false): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (measure(test, size, bold) <= maxW || !line) {
        if (!line && measure(w, size, bold) > maxW) { // break ultra-long RU/DE word with clean hyphen
          const parts = w.split(/(-|–|_|\/)/);
          if (parts.length > 1) {
            let cur = "";
            for (const p of parts) {
              if (measure(cur + p, size, bold) > maxW && cur) { out.push(cur); cur = p; }
              else cur += p;
            }
            line = cur;
          } else {
            let cur = "";
            const hyphenW = measure("-", size, bold);
            for (let ci = 0; ci < w.length; ci++) {
              const ch = w[ci];
              const reserve = ci < w.length - 1 ? hyphenW : 0;
              if (measure(cur + ch, size, bold) + reserve > maxW && cur.length >= 2) {
                out.push(cur + "-");
                cur = ch;
              } else cur += ch;
            }
            line = cur;
          }
        } else line = test;
      } else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}
export function fit(lines: string[], w: number, h: number, max: number, min = 5, bold = false): { size: number; lines: string[] } {
  const text = lines.join("\n");
  const words = text.split(/\s+/).filter(Boolean);
  const floor = Math.max(min, 9);
  for (let s = max; s >= floor; s -= 0.5) {
    if (!words.every((x) => measure(x, s, bold) <= w)) continue; // match wrap()'s exact <= maxW check so words are never chopped mid-word
    const ls = wrap(text, w, s, bold);
    if (ls.length * s * 1.18 <= h) return { size: s, lines: ls };
  }
  for (let s = max; s >= min; s -= 0.5) {
    const ls = wrap(text, w, s, bold);
    if (ls.length * s * 1.18 <= h && ls.every((l) => measure(l, s, bold) <= w)) return { size: s, lines: ls };
  }
  return { size: min, lines: wrap(text, w, min, bold) };
}

const f = (n: number) => Math.round(n * 100) / 100;
const P = (pts: [number, number][]) => "M" + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join("L") + "Z";
export function pathOf(s: Shp): string {
  const { x, y, w, h } = s;
  const m = Math.min(w, h);
  switch (s.kind) {
    case "rect": return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
    case "round": { const r = Math.min(m * 0.14, 14); return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}v${f(h - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(r)}h${f(-(w - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)}v${f(-(h - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}z`; }
    case "roundTop": { const r = Math.min(m * 0.22, 10); return `M${f(x)} ${f(y + h)}V${f(y + r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}V${f(y + h)}z`; }
    case "ellipse": { const rx = w / 2, ry = h / 2; return `M${f(x)} ${f(y + ry)}a${f(rx)} ${f(ry)} 0 1 0 ${f(w)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-w)} 0z`; }
    case "chevron": { const a = Math.min(h * 0.30, w * 0.17); return P([[x, y], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x, y + h], [x + a, y + h / 2]]); }
    case "homePlate": { const a = Math.min(h * 0.30, w * 0.17); return P([[x, y], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x, y + h]]); }
    case "rightArrow": { const a = Math.min(h * 0.44, w * 0.38), t = h * 0.46, y0 = y + (h - t) / 2; return P([[x, y0], [x + w - a, y0], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x + w - a, y0 + t], [x, y0 + t]]); }
    case "leftArrow": { const a = Math.min(h * 0.44, w * 0.38), t = h * 0.46, y0 = y + (h - t) / 2; return P([[x + w, y0], [x + a, y0], [x + a, y], [x, y + h / 2], [x + a, y + h], [x + a, y0 + t], [x + w, y0 + t]]); }
    case "downArrow": { const a = Math.min(w * 0.44, h * 0.38), t = w * 0.46, x0 = x + (w - t) / 2; return P([[x0, y], [x0 + t, y], [x0 + t, y + h - a], [x + w, y + h - a], [x + w / 2, y + h], [x, y + h - a], [x0, y + h - a]]); }
    case "upArrow": { const a = Math.min(w * 0.44, h * 0.38), t = w * 0.46, x0 = x + (w - t) / 2; return P([[x0, y + h], [x0 + t, y + h], [x0 + t, y + a], [x + w, y + a], [x + w / 2, y], [x, y + a], [x0, y + a]]); }
    case "triangle": return P([[x + w / 2, y], [x + w, y + h], [x, y + h]]);
    case "triDown": return P([[x, y], [x + w, y], [x + w / 2, y + h]]);
    case "diamond": return P([[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]]);
    case "hexagon": { const a = Math.min(w * 0.25, h * 0.5); return P([[x + a, y], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x + a, y + h], [x, y + h / 2]]); }
    case "trapezoid": { const a = Math.min(w * 0.2, h * 0.6); return P([[x + a, y], [x + w - a, y], [x + w, y + h], [x, y + h]]); }
    case "plus": { const t = m * 0.34; return P([[x + w / 2 - t / 2, y], [x + w / 2 + t / 2, y], [x + w / 2 + t / 2, y + h / 2 - t / 2], [x + w, y + h / 2 - t / 2], [x + w, y + h / 2 + t / 2], [x + w / 2 + t / 2, y + h / 2 + t / 2], [x + w / 2 + t / 2, y + h], [x + w / 2 - t / 2, y + h], [x + w / 2 - t / 2, y + h / 2 + t / 2], [x, y + h / 2 + t / 2], [x, y + h / 2 - t / 2], [x + w / 2 - t / 2, y + h / 2 - t / 2]]); }
    case "minus": { const t = m * 0.34; return P([[x, y + h / 2 - t / 2], [x + w, y + h / 2 - t / 2], [x + w, y + h / 2 + t / 2], [x, y + h / 2 + t / 2]]); }
    case "equals": { const t = h * 0.26; return `M${f(x)} ${f(y + h * 0.12)}h${f(w)}v${f(t)}h${f(-w)}zM${f(x)} ${f(y + h * 0.62)}h${f(w)}v${f(t)}h${f(-w)}z`; }
    case "line": return "M" + (s.pts ?? []).map((p) => `${f(p[0])} ${f(p[1])}`).join("L");
    case "poly": return P(s.pts ?? []);
    case "path": return s.d ?? "";
    default: return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
  }
}
/** default text box (absolute) of a shape */
export function textBox(s: Shp): [number, number, number, number] {
  if (s.tb) return s.tb;
  const m = Math.min(s.w, s.h);
  const pad = Math.max(4, m * 0.085);
  switch (s.kind) {
    case "ellipse": { const ix = s.w * 0.146, iy = s.h * 0.146; return [s.x + ix + 2, s.y + iy + 2, Math.max(8, s.w - 2 * ix - 4), Math.max(8, s.h - 2 * iy - 4)]; }
    case "chevron": { const a = Math.min(s.h * 0.30, s.w * 0.17); return [s.x + a + 3, s.y + pad, Math.max(8, s.w - 2 * a - 6), Math.max(8, s.h - 2 * pad)]; }
    case "homePlate": { const a = Math.min(s.h * 0.30, s.w * 0.17); return [s.x + pad, s.y + pad, Math.max(8, s.w - a - 2 * pad), Math.max(8, s.h - 2 * pad)]; }
    case "triangle": return [s.x + s.w * 0.28, s.y + s.h * 0.45, s.w * 0.44, s.h * 0.5];
    case "diamond": return [s.x + s.w * 0.25, s.y + s.h * 0.25, s.w * 0.5, s.h * 0.5];
    case "hexagon": { const a = Math.min(s.w * 0.25, s.h * 0.5); return [s.x + a * 0.7, s.y + pad, s.w - 1.4 * a, s.h - 2 * pad]; }
    case "trapezoid": { const a = Math.min(s.w * 0.2, s.h * 0.6); return [s.x + a, s.y + pad, s.w - 2 * a, s.h - 2 * pad]; }
    case "rightArrow": { const a = Math.min(s.h * 0.44, s.w * 0.38), t = s.h * 0.46; return [s.x + pad, s.y + (s.h - t) / 2 + 2, Math.max(8, s.w - a - pad - 2), Math.max(8, t - 4)]; }
    case "leftArrow": { const a = Math.min(s.h * 0.44, s.w * 0.38), t = s.h * 0.46; return [s.x + a + 2, s.y + (s.h - t) / 2 + 2, Math.max(8, s.w - a - pad - 2), Math.max(8, t - 4)]; }
    case "upArrow": { const a = Math.min(s.w * 0.44, s.h * 0.38), t = s.w * 0.46, px = Math.max(4, t * 0.08); return [s.x + (s.w - t) / 2 + px, s.y + a + 2, Math.max(8, t - 2 * px), Math.max(8, s.h - a - pad - 2)]; }
    case "downArrow": { const a = Math.min(s.w * 0.44, s.h * 0.38), t = s.w * 0.46, px = Math.max(4, t * 0.08); return [s.x + (s.w - t) / 2 + px, s.y + pad, Math.max(8, t - 2 * px), Math.max(8, s.h - a - pad - 2)]; }
    case "round": return [s.x + pad + m * 0.025, s.y + pad, Math.max(8, s.w - 2 * pad - m * 0.05), Math.max(8, s.h - 2 * pad)];
    default: return [s.x + pad, s.y + pad, Math.max(8, s.w - 2 * pad), Math.max(8, s.h - 2 * pad)];
  }
}
export const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos(((deg - 90) * Math.PI) / 180), cy + r * Math.sin(((deg - 90) * Math.PI) / 180)];
/** ring sector (block arc) path between angles (deg, clockwise from 12 o'clock) */
export function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, r1, a0), [x1, y1] = polar(cx, cy, r1, a1), [x2, y2] = polar(cx, cy, r0, a1), [x3, y3] = polar(cx, cy, r0, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  const inner = r0 > 0.5 ? `L${f(x2)} ${f(y2)}A${f(r0)} ${f(r0)} 0 ${large} 0 ${f(x3)} ${f(y3)}Z` : `L${f(cx)} ${f(cy)}Z`;
  return `M${f(x0)} ${f(y0)}A${f(r1)} ${f(r1)} 0 ${large} 1 ${f(x1)} ${f(y1)}${inner}`;
}
/** arrow on a ring (curved block arrow) */
export function ringArrow(cx: number, cy: number, r: number, th: number, a0: number, a1: number): string {
  const span = a1 - a0;
  if (span <= 2 || r <= 1) return "";
  const safeTh = Math.max(2, Math.min(th, r * 1.4));
  const ro = r + safeTh / 2, ri = Math.max(1, r - safeTh / 2);
  const maxHeadAng = Math.max(4, span * 0.42);
  const ang = Math.min(maxHeadAng, (safeTh * 0.92 / Math.max(1, r)) * (180 / Math.PI));
  const ae = a1 - ang;
  const flare = Math.min(safeTh * 0.34, Math.max(0, ri * 0.8));
  const [ox0, oy0] = polar(cx, cy, ro, a0), [ox1, oy1] = polar(cx, cy, ro, ae), [hx0, hy0] = polar(cx, cy, ro + flare, ae), [tx, ty] = polar(cx, cy, r, a1), [hx1, hy1] = polar(cx, cy, ri - flare, ae), [ix1, iy1] = polar(cx, cy, ri, ae), [ix0, iy0] = polar(cx, cy, ri, a0);
  const lg = ae - a0 > 180 ? 1 : 0;
  return `M${f(ox0)} ${f(oy0)}A${f(ro)} ${f(ro)} 0 ${lg} 1 ${f(ox1)} ${f(oy1)}L${f(hx0)} ${f(hy0)}L${f(tx)} ${f(ty)}L${f(hx1)} ${f(hy1)}L${f(ix1)} ${f(iy1)}A${f(ri)} ${f(ri)} 0 ${lg} 0 ${f(ix0)} ${f(iy0)}Z`;
}
/** Smooth curved arrow following an ellipse centered at (cx, cy) with radii (rx, ry), clockwise from 12 o'clock. */
export function ellipseRingArrow(cx: number, cy: number, rx: number, ry: number, th: number, a0: number, a1: number): string {
  const span = a1 - a0;
  if (span <= 2 || Math.min(rx, ry) <= 4) return "";
  if (Math.abs(rx - ry) < 1) return ringArrow(cx, cy, rx, th, a0, a1);
  const safeTh = Math.max(2, Math.min(th, Math.min(rx, ry) * 0.85));
  const flare = Math.min(safeTh * 0.34, Math.max(0, Math.min(rx, ry) * 0.4));
  const headDeg = Math.min(Math.max(4, span * 0.38), (safeTh * 1.15 / Math.max(10, (rx + ry) * 0.5)) * (180 / Math.PI));
  const ae = a1 - headDeg;
  const ptAt = (deg: number, offset: number): [number, number] => {
    const rad = ((deg - 90) * Math.PI) / 180;
    const vx = rx * Math.cos(rad), vy = ry * Math.sin(rad);
    // Outward normal to the ellipse at parameter rad
    const nx = Math.cos(rad) / Math.max(1, rx), ny = Math.sin(rad) / Math.max(1, ry);
    const nl = Math.hypot(nx, ny) || 1;
    return [cx + vx + (nx / nl) * offset, cy + vy + (ny / nl) * offset];
  };
  const steps = Math.max(6, Math.ceil((ae - a0) / 8));
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((ae - a0) * i) / steps;
    outer.push(ptAt(a, safeTh / 2));
    inner.push(ptAt(a, -safeTh / 2));
  }
  const headOut = ptAt(ae, safeTh / 2 + flare);
  const tip = ptAt(a1, 0);
  const headIn = ptAt(ae, -safeTh / 2 - flare);
  const fmt = (p: [number, number]) => `${f(p[0])} ${f(p[1])}`;
  return `M${fmt(outer[0])}` + outer.slice(1).map((p) => `L${fmt(p)}`).join("") + `L${fmt(headOut)}L${fmt(tip)}L${fmt(headIn)}` + inner.reverse().map((p) => `L${fmt(p)}`).join("") + "Z";
}
/** Intersection of ray from rectangle center (cx, cy) along (dx, dy) with rectangle [w x h]. */
export function rayRectExit(cx: number, cy: number, w: number, h: number, dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [cx, cy];
  const ux = dx / len, uy = dy / len;
  const hw = Math.max(0.5, w / 2), hh = Math.max(0.5, h / 2);
  const tx = Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 1e-6 ? hh / Math.abs(uy) : Infinity;
  const t = Math.min(tx, ty);
  return [cx + ux * t, cy + uy * t];
}
/** Intersection of ray from ellipse center (cx, cy) along (dx, dy) with ellipse radii (rx, ry). */
export function rayEllipseExit(cx: number, cy: number, rx: number, ry: number, dx: number, dy: number): [number, number] {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [cx, cy];
  const ux = dx / len, uy = dy / len;
  const a = Math.max(0.5, rx), b = Math.max(0.5, ry);
  const t = 1 / Math.hypot(ux / a, uy / b);
  return [cx + ux * t, cy + uy * t];
}
export function gearPath(cx: number, cy: number, r: number, teeth: number, rot = 0, withHole = true): string {
  const ro = r, ri = r * 0.83;
  const pts: [number, number][] = [];
  const s = 360 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = rot + i * s;
    pts.push(
      polar(cx, cy, ri, a - s * 0.36),
      polar(cx, cy, ri, a - s * 0.25),
      polar(cx, cy, ro, a - s * 0.16),
      polar(cx, cy, ro, a + s * 0.16),
      polar(cx, cy, ri, a + s * 0.25),
      polar(cx, cy, ri, a + s * 0.36),
    );
  }
  if (!withHole) return P(pts);
  const hole = `M${f(cx + r * 0.32)} ${f(cy)}a${f(r * 0.32)} ${f(r * 0.32)} 0 1 0 ${f(-r * 0.64)} 0a${f(r * 0.32)} ${f(r * 0.32)} 0 1 0 ${f(r * 0.64)} 0z`;
  return P(pts) + hole;
}
