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
  tier?: number;
  arrow?: boolean; // connector arrows are never selectable
  lineW?: number;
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
        if (!line && measure(w, size, bold) > maxW) { // break long word
          let cur = "";
          for (const ch of w) { if (measure(cur + ch, size, bold) > maxW && cur) { out.push(cur); cur = ch; } else cur += ch; }
          line = cur;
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
  for (let s = max; s >= Math.max(min, 9); s -= 0.5) {
    if (!words.every((x) => measure(x, s, bold) <= w + 0.5)) continue; // never break inside a word while a readable (>=9px) size fits
    const ls = wrap(text, w, s, bold);
    if (ls.length * s * 1.18 <= h) return { size: s, lines: ls };
  }
  for (let s = max; s >= min; s -= 0.5) {
    const ls = wrap(text, w, s, bold);
    if (ls.length * s * 1.18 <= h && ls.every((l) => measure(l, s, bold) <= w + 0.5)) return { size: s, lines: ls };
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
    case "round": { const r = Math.min(m * 0.1667, 40); return `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}v${f(h - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(r)}h${f(-(w - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)}v${f(-(h - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}z`; }
    case "roundTop": { const r = Math.min(m * 0.3, 14); return `M${f(x)} ${f(y + h)}V${f(y + r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}V${f(y + h)}z`; }
    case "ellipse": { const rx = w / 2, ry = h / 2; return `M${f(x)} ${f(y + ry)}a${f(rx)} ${f(ry)} 0 1 0 ${f(w)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-w)} 0z`; }
    case "chevron": { const a = Math.min(h * 0.36, w * 0.22); return P([[x, y], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x, y + h], [x + a, y + h / 2]]); }
    case "homePlate": { const a = Math.min(h * 0.38, w * 0.25); return P([[x, y], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x, y + h]]); }
    case "rightArrow": { const a = Math.min(h * 0.55, w * 0.55), t = h * 0.5, y0 = y + (h - t) / 2; return P([[x, y0], [x + w - a, y0], [x + w - a, y], [x + w, y + h / 2], [x + w - a, y + h], [x + w - a, y0 + t], [x, y0 + t]]); }
    case "leftArrow": { const a = Math.min(h * 0.55, w * 0.55), t = h * 0.5, y0 = y + (h - t) / 2; return P([[x + w, y0], [x + a, y0], [x + a, y], [x, y + h / 2], [x + a, y + h], [x + a, y0 + t], [x + w, y0 + t]]); }
    case "downArrow": { const a = Math.min(w * 0.55, h * 0.55), t = w * 0.5, x0 = x + (w - t) / 2; return P([[x0, y], [x0 + t, y], [x0 + t, y + h - a], [x + w, y + h - a], [x + w / 2, y + h], [x, y + h - a], [x0, y + h - a]]); }
    case "upArrow": { const a = Math.min(w * 0.55, h * 0.55), t = w * 0.5, x0 = x + (w - t) / 2; return P([[x0, y + h], [x0 + t, y + h], [x0 + t, y + a], [x + w, y + a], [x + w / 2, y], [x, y + a], [x0, y + a]]); }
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
  const pad = Math.max(3, m * 0.07);
  switch (s.kind) {
    case "ellipse": { const ix = s.w * 0.146, iy = s.h * 0.146; return [s.x + ix + 2, s.y + iy + 2, s.w - 2 * ix - 4, s.h - 2 * iy - 4]; }
    case "chevron": { const a = Math.min(s.h * 0.36, s.w * 0.22); return [s.x + a + 2, s.y + pad, Math.max(8, s.w - 2 * a - 4), Math.max(8, s.h - 2 * pad)]; }
    case "homePlate": { const a = Math.min(s.h * 0.38, s.w * 0.25); return [s.x + pad, s.y + pad, Math.max(8, s.w - a - 2 * pad), Math.max(8, s.h - 2 * pad)]; }
    case "triangle": return [s.x + s.w * 0.28, s.y + s.h * 0.45, s.w * 0.44, s.h * 0.5];
    case "diamond": return [s.x + s.w * 0.25, s.y + s.h * 0.25, s.w * 0.5, s.h * 0.5];
    case "hexagon": { const a = Math.min(s.w * 0.25, s.h * 0.5); return [s.x + a * 0.7, s.y + pad, s.w - 1.4 * a, s.h - 2 * pad]; }
    case "trapezoid": { const a = Math.min(s.w * 0.2, s.h * 0.6); return [s.x + a, s.y + pad, s.w - 2 * a, s.h - 2 * pad]; }
    case "rightArrow": return [s.x + pad, s.y + s.h * 0.25, s.w * 0.7, s.h * 0.5];
    case "round": return [s.x + pad + m * 0.03, s.y + pad, s.w - 2 * pad - m * 0.06, s.h - 2 * pad];
    default: return [s.x + pad, s.y + pad, s.w - 2 * pad, s.h - 2 * pad];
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
  const ro = r + th / 2, ri = r - th / 2, head = th * 0.9;
  const ang = (head / r) * (180 / Math.PI);
  const ae = a1 - ang;
  const [ox0, oy0] = polar(cx, cy, ro, a0), [ox1, oy1] = polar(cx, cy, ro, ae), [hx0, hy0] = polar(cx, cy, ro + th * 0.35, ae), [tx, ty] = polar(cx, cy, r, a1), [hx1, hy1] = polar(cx, cy, ri - th * 0.35, ae), [ix1, iy1] = polar(cx, cy, ri, ae), [ix0, iy0] = polar(cx, cy, ri, a0);
  const lg = ae - a0 > 180 ? 1 : 0;
  return `M${f(ox0)} ${f(oy0)}A${f(ro)} ${f(ro)} 0 ${lg} 1 ${f(ox1)} ${f(oy1)}L${f(hx0)} ${f(hy0)}L${f(tx)} ${f(ty)}L${f(hx1)} ${f(hy1)}L${f(ix1)} ${f(iy1)}A${f(ri)} ${f(ri)} 0 ${lg} 0 ${f(ix0)} ${f(iy0)}Z`;
}
export function gearPath(cx: number, cy: number, r: number, teeth: number, rot = 0): string {
  const ro = r, ri = r * 0.8;
  const pts: [number, number][] = [];
  for (let i = 0; i < teeth; i++) {
    const a = rot + (i * 360) / teeth, s = 360 / teeth;
    pts.push(polar(cx, cy, ri, a - s * 0.5), polar(cx, cy, ro, a - s * 0.22), polar(cx, cy, ro, a + s * 0.22), polar(cx, cy, ri, a + s * 0.5));
  }
  const hole = `M${f(cx + r * 0.32)} ${f(cy)}a${f(r * 0.32)} ${f(r * 0.32)} 0 1 0 ${f(-r * 0.64)} 0a${f(r * 0.32)} ${f(r * 0.32)} 0 1 0 ${f(r * 0.64)} 0z`;
  return P(pts) + hole;
}
