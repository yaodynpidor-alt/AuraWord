import { flatten, mkNode, type SANode } from "./model";
import { ellipseRingArrow, gearPath, polar, rayEllipseExit, rayRectExit, ringArrow, sector, type Shp } from "./shapes";
function ptsBox(pts: [number, number][]): { x: number; y: number; w: number; h: number } {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(1, Math.max(...xs) - x), h: Math.max(1, Math.max(...ys) - y) };
}
function sectorBox(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): { x: number; y: number; w: number; h: number } {
  const pts: [number, number][] = [];
  if (r0 === 0) pts.push([cx, cy]);
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 10));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(polar(cx, cy, r1, a));
    if (r0 > 0) pts.push(polar(cx, cy, r0, a));
  }
  return ptsBox(pts);
}

export type Cat = "list" | "process" | "cycle" | "hierarchy" | "relationship" | "matrix" | "pyramid" | "picture";
export const CATS: { id: Cat; name: string }[] = [
  { id: "list", name: "Список" }, { id: "process", name: "Процесс" }, { id: "cycle", name: "Цикл" }, { id: "hierarchy", name: "Иерархия" },
  { id: "relationship", name: "Отношение" }, { id: "matrix", name: "Матрица" }, { id: "pyramid", name: "Пирамида" }, { id: "picture", name: "Рисунок" },
];
export interface LCtx { nodes: SANode[]; W: number; H: number }
export type BulletMode = "inside" | "adjacent" | "none";
export type LayoutOrigin = "word-mapped" | "custom-auraword";
export interface LayoutCapabilities {
  bulletMode: BulletMode;
  supportsBullets: boolean;
  supportsImages: boolean;
  supportsAssistant: boolean;
  origin: LayoutOrigin;
  maxRoot: number;
  minRoot: number;
  maxDepth: 1 | 2 | 3;
}
export interface LayoutDef {
  id: string; name: string; cat: Cat; desc: string;
  /** uniqueId suffix of the matching built-in Word layout (urn:microsoft.com/office/officeart/2005/8/layout/<wordId>); only set when known with confidence */
  wordId?: string;
  min: number; max: number; // limits for level-1 shapes
  depth: 1 | 2 | 3; // number of outline levels the layout draws
  /** org-chart layouts: the "Add Assistant" command is available (Word enables it only for these) */
  asst?: boolean;
  /** explicit bullet rendering policy (drives ribbon Add Bullet enabled state) */
  bulletMode?: BulletMode;
  /** whether the layout has dedicated picture placeholder slots */
  supportsImages?: boolean;
  sample: { t: string; c?: string[] }[];
  build: (c: LCtx) => Shp[];
}
export const bulletsOf = (nd: SANode) => flatten(nd.children).map((f) => "    ".repeat(Math.max(0, f.level - 1)) + f.node.text);

/* -------- small builders -------- */
const N = (nd: SANode, kind: string, x: number, y: number, w: number, h: number, ci: number, o: Partial<Shp> = {}): Shp => ({ nid: nd.id, kind, x, y, w, h, role: "node", ci, text: nd.text, ...o });
const NB = (nd: SANode, kind: string, x: number, y: number, w: number, h: number, ci: number, o: Partial<Shp> = {}): Shp => N(nd, kind, x, y, w, h, ci, { bullets: bulletsOf(nd), ...o });
const C = (kind: string, x: number, y: number, w: number, h: number, ci: number, o: Partial<Shp> = {}): Shp => ({ kind, x, y, w, h, role: "conn", ci, noText: true, arrow: true, ...o });
const LINE = (pts: [number, number][], ci = 0, o: Partial<Shp> = {}): Shp => ({ kind: "line", x: 0, y: 0, w: 0, h: 0, role: "line", ci, pts, noText: true, arrow: true, ...o });
/** Draw a block arrow strictly from edge point `p0` toward edge point `p1` with exact atan2 heading. */
function arrowBetween(p0: [number, number], p1: [number, number], ci: number, o: { pad?: number; maxLen?: number; minLen?: number; maxTh?: number } = {}): Shp | null {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const dist = Math.hypot(dx, dy);
  const pad = o.pad ?? 2;
  const avail = dist - pad * 2;
  if (avail < 6) return null;
  const len = Math.max(o.minLen ?? 8, Math.min(o.maxLen ?? avail, avail));
  const th = Math.max(7, Math.min(o.maxTh ?? 18, len * 0.52));
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
  const rot = (Math.atan2(dy, dx) * 180) / Math.PI;
  return C("rightArrow", mx - len / 2, my - th / 2, len, th, ci, { rot });
}
/** Draw two parallel opposing arrows between `p0` and `p1`, offset strictly along the perpendicular normal vector. */
function doubleArrowsBetween(p0: [number, number], p1: [number, number], ci: number, o: { pad?: number; maxLen?: number; maxTh?: number } = {}): Shp[] {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const dist = Math.hypot(dx, dy);
  const pad = o.pad ?? 2;
  const avail = dist - pad * 2;
  if (avail < 8) return [];
  const len = Math.max(10, Math.min(o.maxLen ?? avail, avail));
  const singleTh = Math.max(6, Math.min((o.maxTh ?? 18) * 0.45, len * 0.34));
  const off = singleTh * 0.65;
  const nx = -dy / dist, ny = dx / dist;
  const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
  const rot = (Math.atan2(dy, dx) * 180) / Math.PI;
  return [
    C("rightArrow", mx + nx * off - len / 2, my + ny * off - singleTh / 2, len, singleTh, ci, { rot }),
    C("leftArrow", mx - nx * off - len / 2, my - ny * off - singleTh / 2, len, singleTh, ci, { rot }),
  ];
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

function gridPos(n: number, W: number, H: number, aspect: number, gapF = 0.1) {
  let best = { w: 0, c: 1, r: n };
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c);
    // total height = r*h + (r-1)*gap with h = w*aspect and gap = w*gapF  →  w <= H / (r*aspect + (r-1)*gapF)
    const w = Math.min(W / (c + (c - 1) * gapF), H / (r * aspect + (r - 1) * gapF));
    if (w > best.w) best = { w, c, r };
  }
  const w = best.w, h = w * aspect, g = w * gapF;
  const out: { x: number; y: number; w: number; h: number }[] = [];
  const y0 = (H - (best.r * h + (best.r - 1) * g)) / 2;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / best.c), inRow = Math.min(best.c, n - row * best.c);
    const x0 = (W - (inRow * w + (inRow - 1) * g)) / 2;
    out.push({ x: x0 + (i - row * best.c) * (w + g), y: y0 + row * (h + g), w, h });
  }
  return { cells: out, cols: best.c, rows: best.r, w, h, g };
}

/* ================= LIST ================= */
const blockList = (kind: string, aspect: number): LayoutDef["build"] => ({ nodes, W, H }) => gridPos(nodes.length, W, H, aspect).cells.map((p, i) => N(nodes[i], kind, p.x, p.y, p.w, p.h, i));
const vBulletList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, gap = 0.16;
  const hk = nodes.map((x) => (x.children.length ? 1 : 0));
  const totalUnits = n + sum(hk) * 1.0 + (n - 1) * gap;
  const cols = totalUnits > 8.2 || n > 6 ? 2 : 1;
  const perCol = Math.ceil(n / cols);
  const cg = 14, cw = (W - (cols - 1) * cg) / cols;
  const out: Shp[] = [];
  for (let c = 0; c < cols; c++) {
    const slice = nodes.slice(c * perCol, (c + 1) * perCol);
    if (!slice.length) continue;
    const chk = slice.map((x) => (x.children.length ? 1 : 0));
    const units = slice.length + sum(chk) * 0.92 + Math.max(0, slice.length - 1) * gap;
    const u = Math.min(H / units, cols === 1 ? 62 : 46);
    const x0 = c * (cw + cg);
    let y = (H - u * units) / 2;
    slice.forEach((nd, i) => {
      const ci = c * perCol + i;
      out.push(N(nd, "round", x0, y, cw, u, ci, { ta: "l", tb: [x0 + 10, y + 2, Math.max(12, cw - 20), Math.max(12, u - 4)] }));
      y += u;
      if (chk[i]) {
        const bh = u * 0.92;
        out.push({ nid: nd.id, kind: "rect", x: x0 + cw * 0.05, y, w: cw * 0.92, h: bh, role: "label", ci, noText: false, bullets: bulletsOf(nd), ta: "l", text: "" });
        y += bh;
      }
      y += u * gap;
    });
  }
  return out;
};
const vBlockList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cols = n > 6 ? 2 : 1, rows = Math.ceil(n / cols);
  const cg = 12, g = 8, cw = (W - (cols - 1) * cg) / cols;
  const h = Math.min((H - (rows - 1) * g) / rows, 90), y0 = (H - (rows * h + (rows - 1) * g)) / 2, out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows, x = col * (cw + cg), y = y0 + row * (h + g);
    const lw = cw * (cols > 1 ? 0.44 : 0.34);
    out.push(N(nd, "rect", x, y, lw, h, i));
    out.push({ nid: nd.id, kind: "rect", x: x + lw + 4, y, w: Math.max(12, cw - lw - 4), h, role: "child", ci: i, bullets: bulletsOf(nd), text: "", ta: "l" });
  });
  return out;
};
const vBoxList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, hasKids = nodes.some((x) => x.children.length > 0);
  const cols = n > 8 ? 3 : n > 4 ? 2 : 1, rows = Math.ceil(n / cols);
  const cg = 10, rg = 8, cw = (W - (cols - 1) * cg) / cols;
  const bandH = (H - (rows - 1) * rg) / rows;
  const ph = hasKids ? Math.max(24, Math.min(40, bandH * 0.40)) : Math.min(bandH * 0.78, 86);
  const bh = hasKids ? Math.max(18, bandH - ph) : 0;
  const out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows, x = col * (cw + cg);
    const y = row * (bandH + rg) + (hasKids ? 0 : (bandH - ph) / 2);
    out.push(N(nd, hasKids ? "roundTop" : "round", x, y, cw, ph, i, { bullets: undefined }));
    if (hasKids) out.push({ nid: nd.id, kind: "rect", x, y: y + ph, w: cw, h: bh, role: "child", ci: i, bullets: bulletsOf(nd), text: "", ta: "l", va: "t" });
  });
  return out;
};
const hBulletList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length;
  const rows = n > 6 ? 3 : n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const g = 8, rg = 10, w = (W - (cols - 1) * g) / cols, rowH = (H - (rows - 1) * rg) / rows;
  const hasKids = nodes.some((x) => x.children.length > 0);
  const hh = hasKids ? Math.min(rowH * 0.44, rows === 1 ? 66 : 56) : rowH * 0.72;
  const out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const rx = (W - (inRow * w + (inRow - 1) * g)) / 2 + c * (w + g);
    const y0 = r * (rowH + rg) + (hasKids ? 2 : (rowH - hh) / 2);
    out.push(N(nd, "roundTop", rx, y0, w, hh, i, { bullets: undefined }));
    if (hasKids) {
      out.push({ nid: nd.id, kind: "rect", x: rx, y: y0 + hh, w, h: Math.max(18, rowH - hh - 4), role: "child", ci: i, bullets: bulletsOf(nd), text: "", ta: "l", va: "t" });
    }
  });
  return out;
};
const groupedList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const hasKids = nodes.some((x) => x.children.length > 0);
  const totalAll = sum(nodes.map((x) => Math.max(1, x.children.length)));
  const cols = totalAll > 10 || nodes.length > 5 ? 2 : 1;
  const perCol = Math.ceil(nodes.length / cols), cg = 14, cw = (W - (cols - 1) * cg) / cols, g = 8, rg = 4;
  const out: Shp[] = [];
  for (let c = 0; c < cols; c++) {
    const slice = nodes.slice(c * perCol, (c + 1) * perCol);
    if (!slice.length) continue;
    const rows = slice.map((x) => Math.max(1, x.children.length)), n = slice.length;
    const total = sum(rows), rh = Math.min((H - (n - 1) * g - (total - n) * rg) / total, cols === 1 ? 64 : 50);
    const x0 = c * (cw + cg), lw = hasKids ? cw * (cols > 1 ? 0.44 : 0.34) : cw;
    let y = (H - (total * rh + (n - 1) * g + (total - n) * rg)) / 2;
    slice.forEach((nd, i) => {
      const ci = c * perCol + i, gh = rows[i] * rh + (rows[i] - 1) * rg;
      out.push(N(nd, "rect", x0, y, lw, gh, ci));
      if (hasKids) {
        const kids = nd.children.length ? nd.children : [null];
        kids.forEach((k, j) => {
          const yy = y + j * (rh + rg);
          if (k) out.push({ nid: k.id, kind: "rect", x: x0 + lw + 5, y: yy, w: Math.max(12, cw - lw - 5), h: rh, role: "child", ci, text: k.text, ta: "l" });
          else out.push({ kind: "rect", x: x0 + lw + 5, y: yy, w: Math.max(12, cw - lw - 5), h: rh, role: "child", ci, noText: true, arrow: true });
        });
      }
      y += gh + g;
    });
  }
  return out;
};
const linedList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const hasKids = nodes.some((x) => x.children.length > 0);
  const totalAll = sum(nodes.map((x) => Math.max(1, x.children.length)));
  const cols = totalAll > 10 || nodes.length > 5 ? 2 : 1;
  const perCol = Math.ceil(nodes.length / cols), cg = 16, cw = (W - (cols - 1) * cg) / cols;
  const out: Shp[] = [];
  for (let c = 0; c < cols; c++) {
    const slice = nodes.slice(c * perCol, (c + 1) * perCol);
    if (!slice.length) continue;
    const rows = slice.map((x) => Math.max(1, x.children.length)), total = sum(rows), rh = Math.min(H / total, 60);
    const x0 = c * (cw + cg), lw = hasKids ? cw * (cols > 1 ? 0.44 : 0.34) : cw;
    let y = (H - total * rh) / 2;
    slice.forEach((nd, i) => {
      const ci = c * perCol + i, gh = rows[i] * rh;
      out.push(LINE([[x0, y], [x0 + cw, y]], ci, { lineW: 2 } as Partial<Shp>));
      out.push({ nid: nd.id, kind: "rect", x: x0, y, w: lw, h: gh, role: "label", ci, text: nd.text, ta: hasKids ? "l" : "c", bold: true, va: "m" });
      nd.children.forEach((k, j) => {
        if (j) out.push(LINE([[x0 + lw + 4, y + j * rh], [x0 + cw, y + j * rh]], ci, { op: 0.5 }));
        out.push({ nid: k.id, kind: "rect", x: x0 + lw + 4, y: y + j * rh, w: Math.max(12, cw - lw - 4), h: rh, role: "label", ci, text: k.text, ta: "l", va: "m" });
      });
      y += gh;
    });
  }
  return out;
};
const colTable = (stacked: boolean): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length;
  const rows = n > 6 ? 3 : n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const g = 8, rg = 10, w = (W - (cols - 1) * g) / cols, bandH = (H - (rows - 1) * rg) / rows;
  const mk = Math.max(0, ...nodes.map((x) => x.children.length));
  const out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x = (W - (inRow * w + (inRow - 1) * g)) / 2 + c * (w + g);
    const y0 = r * (bandH + rg);
    const hh = mk ? Math.min(bandH / (mk + 1.2), 54) : Math.min(bandH * 0.82, 72);
    const kh = mk ? Math.max(14, Math.min((bandH - hh - 6 - (mk - 1) * 4) / mk, 48)) : 0;
    if (!stacked) {
      out.push(N(nd, "round", x, mk ? y0 : y0 + (bandH - hh) / 2, w, hh, i, { bullets: undefined }));
      nd.children.forEach((k, j) => out.push({ nid: k.id, kind: "rect", x, y: y0 + hh + 4 + j * (kh + 4), w, h: kh, role: "child", ci: i, text: k.text }));
    } else {
      // stackedList: keep parent clearly at top with roundTop header, soft group card backdrop, and spine-linked sub-cards.
      const spineX = x + 10;
      const topY = mk ? y0 : y0 + (bandH - hh) / 2;
      const cardH = Math.min(bandH, mk ? hh + 4 + nd.children.length * (kh + 4) : hh);
      out.push({ kind: "round", x, y: topY, w, h: cardH, role: "bg", ci: i, noText: true, arrow: true, op: 0.35 });
      out.push(N(nd, "roundTop", x, topY, w, hh, i, { bullets: undefined }));
      if (mk) {
        const lastY = topY + hh + 4 + (mk - 1) * (kh + 4) + kh / 2;
        out.push(LINE([[spineX, topY + hh], [spineX, lastY]], i, { lineW: 1.75, op: 0.65 }));
      }
      nd.children.forEach((k, j) => {
        const cy = topY + hh + 4 + j * (kh + 4);
        out.push(LINE([[spineX, cy + kh / 2], [x + 18, cy + kh / 2]], i, { lineW: 1.5, op: 0.65 }));
        out.push({ nid: k.id, kind: "round", x: x + 18, y: cy, w: Math.max(18, w - 22), h: kh, role: "child", ci: i, text: k.text });
      });
    }
  });
  return out;
};
const vChevronList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cols = n > 6 ? 2 : 1, rows = Math.ceil(n / cols);
  const cg = 12, g = Math.min(8, H / Math.max(1, rows * 5)), cwAll = (W - (cols - 1) * cg) / cols;
  const h = Math.min((H - (rows - 1) * g) / rows, 80), y0 = (H - (rows * h + (rows - 1) * g)) / 2;
  const cw = cwAll * (cols > 1 ? 0.44 : 0.3), a = Math.min(h * 0.16, 12), out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows, x = col * (cwAll + cg), y = y0 + row * (h + g);
    out.push(N(nd, "poly", x, y, cw, h, i, { pts: [[x, y], [x + cw / 2, y + a], [x + cw, y], [x + cw, y + h - a], [x + cw / 2, y + h], [x, y + h - a]], tb: [x + 2, y + a, Math.max(12, cw - 4), Math.max(12, h - 2 * a)], bullets: undefined }));
    out.push({ nid: nd.id, kind: "rect", x: x + cw + 5, y, w: Math.max(12, cwAll - cw - 5), h, role: "child", ci: i, bullets: bulletsOf(nd), text: "", ta: "l" });
  });
  return out;
};
const sqAccent: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cols = n > 6 ? 2 : 1, rows = Math.ceil(n / cols);
  const cg = 12, rg = 6, cw = (W - (cols - 1) * cg) / cols;
  const h = Math.min((H - (rows - 1) * rg) / rows, 56), y0 = (H - (rows * h + (rows - 1) * rg)) / 2, out: Shp[] = [];
  const aw = Math.max(14, Math.min(26, h * 0.55));
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows, x = col * (cw + cg), y = y0 + row * (h + rg);
    out.push({ kind: "rect", x, y, w: aw, h, role: "accent", ci: i, noText: true, arrow: true });
    out.push({ nid: nd.id, kind: "rect", x: x + aw + 4, y, w: cw - aw - 4, h, role: "child", ci: i, text: nd.text, bullets: bulletsOf(nd), ta: "l" });
  });
  return out;
};
const trapList: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length;
  const rows = n > 6 ? 3 : n > 3 ? 2 : 1, cols = Math.ceil(n / rows);
  const g = 10, rg = 12, w = (W - (cols - 1) * g) / cols, bandH = (H - (rows - 1) * rg) / rows;
  const hasKids = nodes.some((x) => x.children.length > 0);
  const hh = hasKids ? Math.min(bandH * 0.34, 58) : Math.min(bandH * 0.62, 110);
  const out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x = (W - (inRow * w + (inRow - 1) * g)) / 2 + c * (w + g);
    const y = r * (bandH + rg) + (hasKids ? 2 : (bandH - hh) / 2);
    const inset = Math.min(w * 0.08, hh * 0.22);
    out.push(N(nd, "trapezoid", x, y, w, hh, i, { bullets: undefined, tb: [x + inset + 4, y + 4, Math.max(18, w - 2 * inset - 8), Math.max(16, hh - 8)] }));
    if (hasKids) {
      out.push({ nid: nd.id, kind: "rect", x, y: y + hh + 3, w, h: Math.max(18, bandH - hh - 7), role: "child", ci: i, bullets: bulletsOf(nd), text: "", ta: "l", va: "t" });
    }
  });
  return out;
};
const vCurved: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cols = n > 6 ? 2 : 1, rows = Math.ceil(n / cols);
  const cg = 16, innerW = cols === 1 ? Math.min(W, 480) : W;
  const xBase = (W - innerW) / 2;
  const cwAll = (innerW - (cols - 1) * cg) / cols;
  const h = Math.min((H - 12) / (rows * 1.18), 64), g = (H - rows * h) / Math.max(1, rows), out: Shp[] = [];
  for (let col = 0; col < cols; col++) {
    const x0 = xBase + col * (cwAll + cg);
    const spine: [number, number][] = [];
    for (let row = 0; row < rows; row++) {
      const idx = col * rows + row;
      if (idx >= n) break;
      const y = g / 2 + row * (h + g), bulge = Math.sin((Math.PI * (row + 0.5)) / rows) * cwAll * (cols > 1 ? 0.04 : 0.06), d = Math.min(h * 0.84, cwAll * 0.14);
      spine.push([x0 + 6 + bulge + d / 2, y + h / 2]);
    }
    if (spine.length > 1) out.push(LINE(spine, col, { lineW: 3, op: 0.45 }));
  }
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows, x0 = xBase + col * (cwAll + cg);
    const y = g / 2 + row * (h + g), bulge = Math.sin((Math.PI * (row + 0.5)) / rows) * cwAll * (cols > 1 ? 0.04 : 0.06), d = Math.min(h * 0.84, cwAll * 0.14);
    const rx = x0 + 12 + d + bulge;
    out.push({ kind: "ellipse", x: x0 + 6 + bulge, y: y + (h - d) / 2, w: d, h: d, role: "accent", ci: i, text: String(i + 1), bold: true, arrow: true });
    out.push({ nid: nd.id, kind: "round", x: rx, y, w: Math.max(12, x0 + cwAll - rx), h, role: "child", ci: i, text: nd.text, bullets: bulletsOf(nd), ta: "l" });
  });
  return out;
};

/* ================= PROCESS ================= */
const basicProcess: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length;
  const rows = n > 8 ? 3 : n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const gapF = 0.22, rg = 22, w = W / (cols + (cols - 1) * gapF);
  const h = rows === 1 ? Math.min(Math.max(w * 0.65, 62), H * 0.72) : Math.min((H - (rows - 1) * rg) / rows, 88);
  const y0 = (H - (rows * h + (rows - 1) * rg)) / 2, out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), cRaw = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    // Serpentine reversal on odd rows keeps flow visually continuous with row-turn downArrows.
    const c = r % 2 === 1 ? inRow - 1 - cRaw : cRaw;
    const rw = inRow * w + Math.max(0, inRow - 1) * w * gapF;
    const x = (W - rw) / 2 + c * w * (1 + gapF), y = y0 + r * (h + rg);
    out.push(NB(nd, "rect", x, y, w, h, i));
    if (i < n - 1) {
      if (cRaw < inRow - 1) {
        const ax = r % 2 === 1 ? x - w * gapF * 0.86 : x + w + w * gapF * 0.14;
        out.push(C(r % 2 === 1 ? "leftArrow" : "rightArrow", ax, y + h / 2 - Math.min(w, h) * 0.16, w * gapF * 0.72, Math.min(w, h) * 0.32, i));
      } else {
        const aw = Math.min(20, w * 0.28);
        out.push(C("downArrow", x + (w - aw) / 2, y + h + 2, aw, Math.max(12, rg - 4), i));
      }
    }
  });
  return out;
};
const vProcess: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cols = n > 4 ? 2 : 1, rows = Math.ceil(n / cols);
  const gf = 0.24, cg = 28, h = Math.min(H / (rows + (rows - 1) * gf), 82);
  const cw = cols === 1 ? Math.min(W, h * 3.8) : (W - (cols - 1) * cg) / cols;
  const xBase = cols === 1 ? (W - cw) / 2 : 0, y0 = (H - (rows * h + (rows - 1) * h * gf)) / 2, out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows;
    const x = xBase + col * (cw + cg), y = y0 + row * h * (1 + gf);
    out.push(NB(nd, "round", x, y, cw, h, i));
    if (i < n - 1) {
      if (row < rows - 1) out.push(C("downArrow", x + cw / 2 - h * 0.2, y + h + h * gf * 0.12, h * 0.4, h * gf * 0.76, i));
      else if (col < cols - 1) {
        const nx = xBase + (col + 1) * (cw + cg), ny = y0 + h / 2;
        const midX = x + cw + cg / 2;
        const aw = Math.min(12, Math.max(8, cg * 0.42));
        out.push(LINE([[x + cw, y + h / 2], [midX, y + h / 2], [midX, ny], [nx - aw - 1, ny]], i, { lineW: 2, op: 0.7 }));
        out.push(C("rightArrow", nx - aw - 2, ny - 6, aw, 12, i));
      }
    }
  });
  return out;
};
const altFlow: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length;
  if (n > 6) {
    const cols = Math.ceil(n / 2), cg = 14, rg = 22;
    const w = (W - (cols - 1) * cg) / cols, h = Math.min((H - rg - 20) / 2, 110);
    const out: Shp[] = [];
    const arrows: Shp[] = [];
    nodes.forEach((nd, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const inRow = Math.min(cols, n - r * cols);
      const x = (W - (inRow * w + (inRow - 1) * cg)) / 2 + c * (w + cg);
      const y = (H - (2 * h + rg)) / 2 + r * (h + rg);
      out.push(NB(nd, "round", x, y, w, h, i));
      if (i < n - 1) {
        if (c < inRow - 1) {
          arrows.push(C("rightArrow", x + w + 1, y + h / 2 - 6, cg - 2, 12, i));
        } else {
          // Turn connector from end of row 0 to start of row 1
          const nextInRow = Math.min(cols, n - (r + 1) * cols);
          const nx = (W - (nextInRow * w + (nextInRow - 1) * cg)) / 2;
          const ny = y + h + rg;
          const midY = y + h + rg / 2;
          out.push(LINE([[x + w / 2, y + h], [x + w / 2, midY], [nx + w / 2, midY], [nx + w / 2, ny - 10]], i, { lineW: 1.75, op: 0.7 }));
          arrows.push(C("downArrow", nx + w / 2 - 6, ny - 12, 12, 10, i));
        }
      }
    });
    return [...out, ...arrows];
  }
  if (n === 1) {
    const w = Math.min(260, W * 0.62), h = Math.min(132, H * 0.52);
    return [NB(nodes[0], "round", (W - w) / 2, (H - h) / 2, w, h, 0)];
  }
  const gapX = n > 1 ? Math.min(n >= 5 ? 16 : 24, W * 0.042) : 0;
  const w = Math.min(180, (W - gapX * (n - 1) - 4) / Math.max(1, n));
  const h = Math.min(H * 0.40, Math.max(72, w * 0.72));
  const totalW = n * w + Math.max(0, n - 1) * gapX;
  const x0 = (W - totalW) / 2;
  const out: Shp[] = [];
  const arrows: Shp[] = [];
  const gapY = Math.min(44, Math.max(24, H * 0.13));
  nodes.forEach((nd, i) => {
    const up = i % 2 === 0;
    const x = x0 + i * (w + gapX);
    const y = up ? H / 2 - gapY / 2 - h : H / 2 + gapY / 2;
    out.push(NB(nd, "round", x, y, w, h, i));
    if (i < n - 1) {
      const nextUp = (i + 1) % 2 === 0;
      const nx = x0 + (i + 1) * (w + gapX);
      const ny = nextUp ? H / 2 - gapY / 2 - h : H / 2 + gapY / 2;
      const c0x = x + w / 2, c0y = y + h / 2;
      const c1x = nx + w / 2, c1y = ny + h / 2;
      const dx = c1x - c0x, dy = c1y - c0y;
      const p0 = rayRectExit(c0x, c0y, w, h, dx, dy);
      const p1 = rayRectExit(c1x, c1y, w, h, -dx, -dy);
      const a = arrowBetween(p0, p1, i, { pad: 2, maxLen: 46, maxTh: 16 });
      if (a) arrows.push(a);
      else out.push(LINE([p0, p1], i, { lineW: 2, op: 0.7 }));
    }
  });
  return [...out, ...arrows];
};
const chevronProc = (kind: "chev" | "closed"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length, rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const gap = cols > 1 ? Math.min(6, W / (cols * 16)) : 0, rg = 14;
  const step = (W - gap * (cols - 1)) / cols, cw = step;
  const hasKids = nodes.some((x) => x.children.length);
  const rowH = (H - (rows - 1) * rg) / rows;
  const h = hasKids ? Math.min(Math.max(cw * 0.42, 54), rowH * 0.50) : Math.min(Math.max(cw * 0.56, 62), rowH * 0.72);
  const out: Shp[] = [];
  const y0 = rows === 1 ? (hasKids ? (H - Math.min(H * 0.88, h + 116)) / 2 : (H - h) / 2) : (H - (rows * rowH + (rows - 1) * rg)) / 2;
  let prevLast: { x: number; y: number } | null = null;
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const rx = (W - (inRow * cw + (inRow - 1) * gap)) / 2 + c * (step + gap);
    const y = y0 + r * (rowH + rg) + (rows > 1 && !hasKids ? (rowH - h) / 2 : 0);
    if (r > 0 && c === 0 && prevLast) {
      const midY = y - Math.max(6, rg / 2);
      out.push(LINE([[prevLast.x, prevLast.y], [prevLast.x, midY], [rx + 10, midY], [rx + 10, y - 2]], i - 1, { lineW: 1.75, op: 0.6 }));
    }
    const a = Math.min(h * 0.20, cw * 0.12);
    const tb: [number, number, number, number] =
      kind === "closed" && i === 0
        ? [rx + 6, y + 4, Math.max(24, cw - a - 10), Math.max(20, h - 8)]
        : [rx + a + 3, y + 4, Math.max(24, cw - 2 * a - 6), Math.max(20, h - 8)];
    out.push(N(nd, kind === "closed" && i === 0 ? "homePlate" : "chevron", rx, y, cw, h, i, { bullets: undefined, tb }));
    if (nd.children.length) out.push({ nid: nd.id, kind: "rect", x: rx + 2, y: y + h + 6, w: Math.max(18, cw - 4), h: Math.max(20, (rows === 1 ? H - y - h - 10 : rowH - h - 8)), role: "label", ci: i, text: "", bullets: bulletsOf(nd), ta: "l", va: "t", noPlaceholder: true });
    if (c === inRow - 1) prevLast = { x: rx + cw * 0.5, y: y + h };
  });
  return out;
};
const blockProcess: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const bgH = rows === 1 ? Math.min(H * 0.54, 184) : Math.min(H * 0.72, 232);
  const out: Shp[] = [{ kind: "rightArrow", x: 0, y: (H - bgH) / 2, w: W, h: bgH, role: "bg", ci: 0, noText: true, arrow: true }];
  // Match shapes.ts rightArrow head length so cards never spill into the triangular tip while keeping ample shaft width.
  const arrowHead = Math.min(bgH * 0.44, W * 0.38);
  const startX = Math.max(6, W * 0.015);
  const shaftW = Math.max(40, W - arrowHead - startX - 2);
  const g = 6, rg = 10, w = (shaftW - (cols - 1) * g) / cols, h = rows === 1 ? Math.max(bgH * 0.60, 74) : Math.max(bgH * 0.42, 72);
  const y0 = (H - (rows * h + (rows - 1) * rg)) / 2;
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const rw = inRow * w + Math.max(0, inRow - 1) * g;
    out.push(NB(nd, "round", startX + (shaftW - rw) / 2 + c * (w + g), y0 + r * (h + rg), w, h, i));
  });
  return out;
};
const incArrows: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const gap = 8, rg = 14, w = (W - gap * (cols - 1)) / cols, bandH = (H - (rows - 1) * rg) / rows, out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x = (W - (inRow * w + (inRow - 1) * gap)) / 2 + c * (w + gap);
    const frac = n > 1 ? i / (n - 1) : 1;
    const h = bandH * (0.48 + 0.44 * frac);
    const a = Math.min(h * 0.28, w * 0.16);
    const y = r * (bandH + rg) + bandH - h - Math.max(2, bandH * 0.04);
    out.push(NB(nd, "homePlate", x, y, w, h, i, { ta: "c", tb: [x + 6, y + 6, Math.max(18, w - a - 12), Math.max(16, h - 12)] }));
  });
  return out;
};
const contArrow: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const out: Shp[] = [];
  const bandH = H / rows, gap = 6;
  const ah = Math.min(bandH * 0.15, 24);
  const arrowHead = Math.min(ah * 0.44, W * 0.38);
  const usableW = Math.max(60, W - arrowHead - 10);
  const stemH = Math.min(20, bandH * 0.10);
  const cardH = Math.min(bandH * 0.52, bandH - ah - stemH - 20);
  const groupH = cardH + stemH + ah;
  const topOff = Math.max(6, (bandH - groupH) / 2);
  for (let r = 0; r < rows; r++) {
    const ay = r * bandH + topOff + cardH + stemH + ah / 2;
    out.push({ kind: "rightArrow", x: 0, y: ay - ah / 2, w: W, h: ah, role: "bg", ci: 0, noText: true, arrow: true });
  }
  const w = (usableW - (cols - 1) * gap) / cols;
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x0 = Math.max(4, (usableW - (inRow * w + (inRow - 1) * gap)) / 2);
    const x = x0 + c * (w + gap), y = r * bandH + topOff;
    const ay = r * bandH + topOff + cardH + stemH + ah / 2;
    out.push(LINE([[x + w / 2, ay - 8], [x + w / 2, y + cardH]], i, { lineW: 1.5, op: 0.65 }));
    out.push({ nid: nd.id, kind: "round", x, y, w, h: cardH, role: "child", ci: i, text: nd.text, bullets: bulletsOf(nd), ta: "l", va: "m" });
    out.push({ kind: "ellipse", x: x + w / 2 - 8, y: ay - 8, w: 16, h: 16, role: "accent", ci: i, noText: true, arrow: true });
  });
  return out;
};
const procArrows: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const gap = 8, rg = 18, w = (W - gap * (cols - 1)) / cols, h = Math.min((H - (rows - 1) * rg) / rows * 0.68, 122), out: Shp[] = [];
  const y0 = (H - (rows * h + (rows - 1) * rg)) / 2;
  let prevLast: { x: number; y: number } | null = null;
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x = (W - (inRow * w + (inRow - 1) * gap)) / 2 + c * (w + gap);
    const y = y0 + r * (h + rg);
    if (r > 0 && c === 0 && prevLast) {
      const midY = y - rg / 2;
      out.push(LINE([[prevLast.x, prevLast.y + h / 2], [prevLast.x, midY], [x + 12, midY], [x + 12, y - 2]], i - 1, { lineW: 1.75, op: 0.6 }));
    }
    const a = Math.min(h * 0.30, w * 0.17);
    out.push(NB(nd, "homePlate", x, y, w, h, i, { tb: [x + 8, y + 6, Math.max(18, w - a - 14), Math.max(18, h - 12)] }));
    if (c === inRow - 1) prevLast = { x: x + w * 0.5, y: y + h / 2 };
  });
  return out;
};
const timeline = (circle: boolean): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length, ym = n === 1 ? H * 0.64 : H / 2, ah = 14;
  const arrowHead = Math.min(ah * 0.44, W * 0.38);
  const usableW = Math.max(40, W - arrowHead - 12);
  const w = usableW / n;
  const out: Shp[] = [{ kind: "rightArrow", x: 0, y: ym - ah / 2, w: W, h: ah, role: "bg", ci: 0, noText: true, arrow: true }];
  if (n === 1) {
    const cx = usableW / 2;
    const bw = Math.min(260, W * 0.56), bh = Math.min(H * 0.36, 120);
    const bx = Math.max(4, cx - bw / 2), by = ym - 24 - bh;
    out.push(LINE([[cx, ym - 9], [cx, by + bh]], 0, { lineW: 1.5, op: 0.7 }));
    out.push({ kind: "ellipse", x: cx - 9, y: ym - 9, w: 18, h: 18, role: "accent", ci: 0, noText: true, arrow: true });
    if (circle) out.push(N(nodes[0], "round", bx, by, bw, bh, 0, { bullets: bulletsOf(nodes[0]) }));
    else out.push({ nid: nodes[0].id, kind: "rect", x: bx, y: by, w: bw, h: bh, role: "label", ci: 0, text: nodes[0].text, bullets: bulletsOf(nodes[0]), va: "b", bold: false });
    return out;
  }
  const topCount = Math.ceil(n / 2), botCount = Math.floor(n / 2);
  const topW = Math.min(196, Math.max(24, (W - Math.max(0, topCount - 1) * 8 - 8) / Math.max(1, topCount)));
  const botW = botCount ? Math.min(196, Math.max(24, (W - Math.max(0, botCount - 1) * 8 - 8) / botCount)) : topW;
  nodes.forEach((nd, i) => {
    const cx = 4 + i * w + w / 2, up = i % 2 === 0;
    const rowIdx = Math.floor(i / 2), rowCnt = up ? topCount : botCount;
    const bw = Math.min(circle ? w * 1.68 : Math.min(W * 0.34, w * 1.72), up ? topW : botW);
    const slotW = (W - 8) / Math.max(1, rowCnt);
    const slotBx = 4 + rowIdx * slotW + (slotW - bw) / 2;
    const rawBx = Math.max(4, Math.min(W - bw - 4, cx - bw / 2));
    const bx = n >= 4 ? slotBx : rawBx;
    const bcx = bx + bw / 2;
    const boxY = up ? H * 0.06 : ym + H * 0.14;
    const boxH = H * 0.30;
    const edgeY = up ? boxY + boxH : boxY;
    const dotEdgeY = up ? ym - 9 : ym + 9;
    if (Math.abs(bcx - cx) < 4) {
      out.push(LINE([[cx, dotEdgeY], [cx, edgeY]], i, { lineW: 1.5, op: 0.7 }));
    } else {
      const midY = (dotEdgeY + edgeY) / 2;
      out.push(LINE([[cx, dotEdgeY], [cx, midY], [bcx, midY], [bcx, edgeY]], i, { lineW: 1.5, op: 0.7 }));
    }
    out.push({ kind: "ellipse", x: cx - 9, y: ym - 9, w: 18, h: 18, role: "accent", ci: i, noText: true, arrow: true });
    if (circle) out.push(N(nd, "round", bx, boxY, bw, boxH, i, { bullets: bulletsOf(nd) }));
    else out.push({ nid: nd.id, kind: "rect", x: bx, y: up ? H * 0.06 : ym + 22, w: bw, h: H * 0.36, role: "label", ci: i, text: nd.text, bullets: bulletsOf(nd), va: up ? "b" : "t", bold: false });
  });
  return out;
};
const steps = (up: boolean): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length;
  if (n > 6) {
    // Two-band diagonal progression so dense steps (>=7) remain wide and legible (>= 9px).
    const cols = Math.ceil(n / 2), cg = 14, rg = 22;
    const w = (W - (cols - 1) * cg) / cols, h = Math.min((H - rg - 24) / 2, 108);
    const out: Shp[] = [];
    const arrows: Shp[] = [];
    nodes.forEach((nd, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const inRow = Math.min(cols, n - r * cols);
      const x = (W - (inRow * w + (inRow - 1) * cg)) / 2 + c * (w + cg);
      const slope = inRow > 1 ? ((up ? inRow - 1 - c : c) / (inRow - 1)) * 12 : 0;
      const y = (H - (2 * h + rg + 12)) / 2 + r * (h + rg) + slope;
      out.push(NB(nd, "rect", x, y, w, h, i));
      if (i < n - 1) {
        if (c < inRow - 1) {
          arrows.push(C("rightArrow", x + w + 2, y + h / 2 - 5, cg - 4, 10, i));
        } else {
          const nextInRow = Math.min(cols, n - (r + 1) * cols);
          const nx = (W - (nextInRow * w + (nextInRow - 1) * cg)) / 2;
          const nSlope = nextInRow > 1 ? ((up ? nextInRow - 1 : 0) / (nextInRow - 1)) * 12 : 0;
          const ny = (H - (2 * h + rg + 12)) / 2 + (r + 1) * (h + rg) + nSlope;
          const midY = (y + h + ny) / 2;
          out.push(LINE([[x + w / 2, y + h], [x + w / 2, midY], [nx + w / 2, midY], [nx + w / 2, ny - 10]], i, { lineW: 1.75, op: 0.65 }));
          arrows.push(C("downArrow", nx + w / 2 - 6, ny - 12, 12, 10, i));
        }
      }
    });
    return [...out, ...arrows];
  }
  const gapX = n > 1 ? Math.min(n >= 5 ? 16 : 26, W * 0.045) : 0;
  const w = n === 1 ? Math.min(W * 0.6, 260) : (W - (n - 1) * gapX) / n;
  const h = Math.max(54, Math.min((H - 12) / (n * 0.78 + 0.3), 96));
  const stepY = n > 1 ? (H - h - 8) / (n - 1) : 0;
  const out: Shp[] = [];
  const arrows: Shp[] = [];
  nodes.forEach((nd, i) => {
    const k = up ? i : n - 1 - i;
    const x = n === 1 ? (W - w) / 2 : i * (w + gapX);
    const y = n === 1 ? (H - h) / 2 : H - 4 - h - k * stepY;
    out.push(NB(nd, "round", x, y, w, h, i));
    if (i < n - 1) {
      const nk = up ? i + 1 : n - 2 - i;
      const nx = (i + 1) * (w + gapX);
      const ny = H - 4 - h - nk * stepY;
      const mx = x + w + gapX / 2;
      const yA = y + h / 2, yB = ny + h / 2;
      const midY = (yA + yB) / 2;
      const aw = Math.min(gapX * 0.78, 16);
      const ah = Math.min(20, Math.max(12, Math.abs(stepY) * 0.46));
      if (Math.abs(yB - yA) > ah + 6) {
        const yTop = midY - ah / 2, yBot = midY + ah / 2;
        out.push(LINE([[x + w, yA], [mx, yA], [mx, up ? yBot : yTop]], i, { lineW: 2.2, op: 0.6 }));
        out.push(LINE([[mx, up ? yTop : yBot], [mx, yB], [nx, yB]], i, { lineW: 2.2, op: 0.6 }));
        arrows.push(C(up ? "upArrow" : "downArrow", mx - aw / 2, yTop, aw, ah, i));
      } else {
        const a = arrowBetween([x + w, yA], [nx, yB], i, { pad: 2, maxTh: 14 });
        if (a) arrows.push(a);
      }
    }
  });
  return [...out, ...arrows];
};
const snake = (round: boolean): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length;
  let cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * W) / (H * 1.4)))));
  if (n <= 4) cols = n <= 3 ? n : 2;
  if (n >= 5 && n <= 6) cols = 3;
  const rows = Math.ceil(n / cols), gf = 0.28, gyF = round ? 0.34 : 0.42, asp = round ? 0.66 : 0.6;
  const w = Math.min(W / (cols + (cols - 1) * gf), (H / (rows + (rows - 1) * gyF)) / asp);
  const h = w * asp, gx = w * gf, gy = h * gyF, out: Shp[] = [];
  const x0 = (W - (cols * w + (cols - 1) * gx)) / 2, y0 = (H - (rows * h + (rows - 1) * gy)) / 2;
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), cI = i % cols, c = r % 2 ? cols - 1 - cI : cI, x = x0 + c * (w + gx), y = y0 + r * (h + gy);
    // Use wide rounded pills for snake2 so long RU/DE words remain >= 9px without shrinking circles.
    out.push(NB(nd, round ? "round" : "rect", x, y, w, h, i));
    if (i < n - 1) {
      const lastInRow = cI === cols - 1;
      if (!lastInRow) out.push(C(r % 2 ? "leftArrow" : "rightArrow", r % 2 ? x - gx * 0.85 : x + w + gx * 0.15, y + h / 2 - Math.min(16, w * 0.11), gx * 0.7, Math.min(32, w * 0.22), i));
      else out.push(C("downArrow", x + w / 2 - Math.min(14, w * 0.11), y + h + gy * 0.12, Math.min(28, w * 0.22), gy * 0.76, i));
    }
  });
  return out;
};
const equation = (vertical: boolean): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length;
  if (n === 1) { const w = Math.min(W * 0.72, 280), h = Math.min(H * 0.62, 180); return [N(nodes[0], "round", (W - w) / 2, (H - h) / 2, w, h, 0)]; }
  if (vertical) {
    // Wide stacked cards for vertical equation so RU/DE terms stay readable (>= 9px).
    const gf = 0.28, availH = H - 8;
    const h = Math.min(availH / (n + (n - 1) * gf), 82);
    const g = Math.max(20, Math.min(34, h * gf + 10));
    const totalH = n * h + (n - 1) * g;
    const scale = totalH > availH ? availH / totalH : 1;
    const ch = h * scale, cg = Math.max(16, g * scale);
    const w = Math.min(W * 0.82, 420);
    const y0 = (H - (n * ch + (n - 1) * cg)) / 2;
    const out: Shp[] = [];
    nodes.forEach((nd, i) => {
      const last = i === n - 1;
      const cw = last ? Math.min(W * 0.90, w * 1.1) : w;
      const x = (W - cw) / 2, y = y0 + i * (ch + cg);
      out.push(N(nd, "round", x, y, cw, ch, i));
      if (!last) {
        const k = Math.max(12, Math.min(24, cg * 0.74));
        out.push(C(i === n - 2 ? "equals" : "plus", W / 2 - k / 2, y + ch + (cg - k) / 2, k, k, i));
      }
    });
    return out;
  }
  const maxPerLine = 4;
  if (n > maxPerLine) {
    const lines = Math.ceil(n / maxPerLine), per = Math.ceil(n / lines), gf = 0.22, lg = 14, out: Shp[] = [];
    const bw = W / (per + (per - 1) * gf), rowH = (H - (lines - 1) * lg) / lines;
    const bh = Math.min(rowH * 0.86, bw * 0.72);
    const totalH = lines * bh + (lines - 1) * lg, y0 = (H - totalH) / 2;
    nodes.forEach((nd, i) => {
      const r = Math.floor(i / per), c = i % per;
      const inRow = Math.min(per, n - r * per);
      const rw = inRow * bw + Math.max(0, inRow - 1) * bw * gf;
      const x = (W - rw) / 2 + c * bw * (1 + gf), y = y0 + r * (bh + lg);
      out.push(N(nd, "round", x, y, bw, bh, i));
      if (i < n - 1) {
        const g = bw * gf, k = Math.min(bh * 0.34, g * 0.78);
        if (c < inRow - 1) out.push(C(i === n - 2 ? "equals" : "plus", x + bw + (g - k) / 2, y + (bh - k) / 2, k, k, i));
        else out.push(C(i === n - 2 ? "equals" : "plus", W / 2 - k / 2, y + bh + (lg - k) / 2, k, k, i));
      }
    });
    return out;
  }
  const gf = 0.26, unit = W / (n + (n - 1) * gf + 0.15);
  const bw = Math.min(unit, 190), res = Math.min(unit * 1.15, 220), bh = Math.min(H * 0.66, Math.max(76, bw * 0.78)), out: Shp[] = [];
  const total = (n - 1) * bw + res + (n - 1) * bw * gf;
  let p = (W - total) / 2;
  nodes.forEach((nd, i) => {
    const last = i === n - 1, w = last ? res : bw, q = (H - bh) / 2;
    out.push(N(nd, "round", p, q, w, bh, i));
    p += w;
    if (!last) { const g = bw * gf, k = Math.max(14, Math.min(bh * 0.34, g * 0.74)); out.push(C(i === n - 2 ? "equals" : "plus", p + (g - k) / 2, (H - k) / 2, k, k, i)); p += g; }
  });
  return out;
};

/* ================= CYCLE ================= */
function ring(n: number, W: number, H: number, dF = 0.55) {
  const R0 = Math.min(W, H) / 2;
  if (n <= 1) return { cx: W / 2, cy: H / 2, R: 0, d: R0 * 1.4, R0 };
  const s = Math.sin(Math.PI / n) * 0.72;
  const maxD = (2 * (R0 - 4) * s) / (1 + s);
  const d = Math.min(R0 * dF, maxD);
  const R = R0 - d / 2 - 4;
  return { cx: W / 2, cy: H / 2, R, d, R0 };
}
const cycleBuild = (kind: "basic" | "text" | "block" | "nondir" | "cont" | "multi"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length, out: Shp[] = [];
  const cx = W / 2, cy = H / 2;
  if (n === 1) {
    const bw = Math.min(W * 0.62, 260), bh = Math.min(H * 0.44, 130);
    const nd = nodes[0];
    if (kind === "block") return [NB(nd, "rect", cx - bw / 2, cy - bh / 2, bw, bh, 0)];
    return [NB(nd, "round", cx - bw / 2, cy - bh / 2, bw, bh, 0, kind === "nondir" ? { role: "child" } : {})];
  }
  const useWide = W >= H * 1.05 || n >= 4;
  if (useWide) {
    const bw = Math.min(W * 0.30, Math.max(82, (W * 0.90) / Math.max(2, Math.ceil(n / 2) + 0.55)));
    const bh = Math.min(H * 0.24, Math.max(42, Math.min(68, (H * 0.76) / Math.max(2, Math.ceil(n / 2)))));
    const Rx = Math.max(26, W / 2 - bw / 2 - 8);
    const Ry = Math.max(24, H / 2 - bh / 2 - 8);
    const pts = nodes.map((_, i) => {
      const a = n === 2 ? (i === 0 ? 270 : 90) : (i * 360) / n, rad = ((a - 90) * Math.PI) / 180;
      return { a, rad, x: cx + Rx * Math.cos(rad), y: cy + Ry * Math.sin(rad) };
    });
    const arrows: Shp[] = [];
    if (kind === "nondir" && n > 1) {
      out.push({ kind: "ellipse", x: cx - Rx, y: cy - Ry, w: Rx * 2, h: Ry * 2, role: "line", ci: 0, noText: true, arrow: true, op: 0.65, lineW: 2.5 });
    } else if (kind === "cont" && n > 1) {
      const th = Math.max(9, Math.min(18, Math.min(Rx, Ry) * 0.22));
      for (let i = 0; i < n; i++) {
        const a0 = n === 2 ? (i === 0 ? 290 : 110) : (i * 360) / n + 14;
        const a1 = n === 2 ? (i === 0 ? 430 : 250) : ((i + 1) * 360) / n - 14;
        const ad = ellipseRingArrow(cx, cy, Rx, Ry, th, a0, a1);
        if (ad) out.push({ kind: "path", x: 0, y: 0, w: W, h: H, d: ad, role: "conn", ci: i, noText: true, arrow: true });
      }
    } else if (n > 1) {
      nodes.forEach((_, i) => {
        const p0 = pts[i], p1 = pts[(i + 1) % n];
        const dx = p1.x - p0.x, dy = p1.y - p0.y;
        const e0 = rayRectExit(p0.x, p0.y, bw, bh, dx, dy);
        const e1 = rayRectExit(p1.x, p1.y, bw, bh, -dx, -dy);
        if (kind === "multi") {
          arrows.push(...doubleArrowsBetween(e0, e1, i, { pad: 3, maxLen: 36, maxTh: 16 }));
        } else {
          const a = arrowBetween(e0, e1, i, { pad: 3, maxLen: 36, maxTh: 16 });
          if (a) arrows.push(a);
          else out.push(LINE([e0, e1], i, { lineW: 2, op: 0.7 }));
        }
      });
    }
    nodes.forEach((nd, i) => {
      const p = pts[i];
      if (kind === "basic" || kind === "cont") out.push(NB(nd, "round", p.x - bw / 2, p.y - bh / 2, bw, bh, i));
      else if (kind === "block") out.push(NB(nd, "rect", p.x - bw / 2, p.y - bh / 2, bw, bh, i));
      else out.push(N(nd, "round", p.x - bw / 2, p.y - bh / 2, bw, bh, i, kind === "nondir" ? { role: "child" } : {}));
    });
    out.push(...arrows);
    return out;
  }
  const { R, d } = ring(n, W, H, 0.56);
  const bw = d * 1.16, bh = d * 0.76;
  const pts = nodes.map((_, i) => {
    const a = n === 2 ? (i === 0 ? 270 : 90) : (i * 360) / n;
    const [px, py] = polar(cx, cy, R, a);
    return { a, x: px, y: py };
  });
  const arrows: Shp[] = [];
  if (kind === "nondir" && n > 1) {
    out.push({ kind: "path", x: cx - R, y: cy - R, w: 2 * R, h: 2 * R, d: `M${cx - R} ${cy}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`, role: "line", ci: 0, noText: true, arrow: true, op: 0.65, lineW: 2.5 });
  } else if (kind === "cont" && n > 1) {
    const th = Math.max(8, Math.min(16, R * 0.24));
    for (let i = 0; i < n; i++) {
      const a0 = n === 2 ? (i === 0 ? 295 : 115) : (i * 360) / n + 18;
      const a1 = n === 2 ? (i === 0 ? 425 : 245) : ((i + 1) * 360) / n - 18;
      const ad = ringArrow(cx, cy, R, th, a0, a1);
      if (ad) out.push({ kind: "path", x: 0, y: 0, w: W, h: H, d: ad, role: "conn", ci: i, noText: true, arrow: true });
    }
  } else if (n > 1) {
    nodes.forEach((_, i) => {
      const p0 = pts[i], p1 = pts[(i + 1) % n];
      const dx = p1.x - p0.x, dy = p1.y - p0.y;
      const e0 = rayRectExit(p0.x, p0.y, bw, bh, dx, dy);
      const e1 = rayRectExit(p1.x, p1.y, bw, bh, -dx, -dy);
      if (kind === "multi") arrows.push(...doubleArrowsBetween(e0, e1, i, { pad: 2, maxLen: 28, maxTh: 14 }));
      else {
        const a = arrowBetween(e0, e1, i, { pad: 2, maxLen: 28, maxTh: 14 });
        if (a) arrows.push(a);
      }
    });
  }
  nodes.forEach((nd, i) => {
    const p = pts[i];
    out.push(NB(nd, kind === "block" ? "rect" : "round", p.x - bw / 2, p.y - bh / 2, bw, bh, i));
  });
  out.push(...arrows);
  return out;
};
const segCycle: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cy = H / 2, gap = n > 1 ? 3.5 : 0, out: Shp[] = [];
  // For >= 3 segments on landscape canvases, use leader-linked outer label callouts to guarantee >= 9px legibility.
  const useCallouts = n >= 3 && W >= 300;
  if (useCallouts) {
    const R = Math.min(H * 0.45, W * 0.24), r0 = R * 0.40, cx = W / 2;
    const leftNodes: { nd: SANode; i: number; am: number }[] = [];
    const rightNodes: { nd: SANode; i: number; am: number }[] = [];
    nodes.forEach((nd, i) => {
      const a0 = (i * 360) / n + gap, a1 = ((i + 1) * 360) / n - gap, am = (a0 + a1) / 2;
      const bb = sectorBox(cx, cy, r0, R, a0, a1);
      out.push(N(nd, "path", bb.x, bb.y, bb.w, bb.h, i, { d: sector(cx, cy, r0, R, a0, a1), text: String(i + 1), bold: true, noText: false, noPlaceholder: true, tb: [polar(cx, cy, (r0 + R) / 2, am)[0] - 14, polar(cx, cy, (r0 + R) / 2, am)[1] - 12, 28, 24] }));
      if (am < 180) rightNodes.push({ nd, i, am }); else leftNodes.push({ nd, i, am });
    });
    const placeSide = (list: { nd: SANode; i: number; am: number }[], side: "l" | "r") => {
      if (!list.length) return;
      const cardW = Math.max(92, W / 2 - R - 24);
      const cardH = Math.min(54, (H - 12 - Math.max(0, list.length - 1) * 8) / list.length);
      const totH = list.length * cardH + (list.length - 1) * 8;
      const y0 = (H - totH) / 2;
      const sorted = [...list].sort((a, b) => polar(cx, cy, R, a.am)[1] - polar(cx, cy, R, b.am)[1]);
      sorted.forEach((it, idx) => {
        const [px, py] = polar(cx, cy, R + 2, it.am);
        const cyCard = y0 + idx * (cardH + 8) + cardH / 2;
        const xCard = side === "r" ? W - cardW - 4 : 4;
        const edgeX = side === "r" ? xCard : xCard + cardW;
        out.push(LINE([[px, py], [side === "r" ? px + 10 : px - 10, cyCard], [edgeX, cyCard]], it.i, { lineW: 1.5, op: 0.65 }));
        out.push(N(it.nd, "round", xCard, y0 + idx * (cardH + 8), cardW, cardH, it.i, { role: "child", ta: side === "r" ? "l" : "r", bullets: undefined }));
      });
    };
    placeSide(leftNodes, "l");
    placeSide(rightNodes, "r");
    return out;
  }
  const cx = W / 2, R = Math.min(W, H) / 2 - 6, r0 = R * 0.34;
  nodes.forEach((nd, i) => {
    const a0 = (i * 360) / n + gap, a1 = ((i + 1) * 360) / n - gap, am = (a0 + a1) / 2;
    const bb = n === 1 ? { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R } : sectorBox(cx, cy, r0, R, a0, a1);
    const [tx, ty] = polar(cx, cy, (R + r0) / 2, am);
    const bw = Math.max(44, (R - r0) * 1.1), bh = Math.max(28, (R - r0) * 0.62);
    out.push(N(nd, "path", bb.x, bb.y, bb.w, bb.h, i, { d: n === 1 ? sector(cx, cy, r0, R, 0, 359.9) : sector(cx, cy, r0, R, a0, a1), tb: [tx - bw / 2, ty - bh / 2, bw, bh] }));
  });
  return out;
};
const pie: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cy = H / 2, out: Shp[] = [];
  if (n >= 3 && W >= 300) {
    const R = Math.min(H * 0.45, W * 0.24), cx = W / 2;
    const leftNodes: { nd: SANode; i: number; am: number }[] = [];
    const rightNodes: { nd: SANode; i: number; am: number }[] = [];
    nodes.forEach((nd, i) => {
      const a0 = (i * 360) / n, a1 = ((i + 1) * 360) / n, am = (a0 + a1) / 2;
      const bb = sectorBox(cx, cy, 0, R, a0, a1);
      const [tx, ty] = polar(cx, cy, R * 0.58, am);
      out.push(N(nd, "path", bb.x, bb.y, bb.w, bb.h, i, { d: sector(cx, cy, 0, R, a0, a1), text: String(i + 1), bold: true, noPlaceholder: true, tb: [tx - 14, ty - 12, 28, 24] }));
      if (am < 180) rightNodes.push({ nd, i, am }); else leftNodes.push({ nd, i, am });
    });
    const placeSide = (list: { nd: SANode; i: number; am: number }[], side: "l" | "r") => {
      if (!list.length) return;
      const cardW = Math.max(92, W / 2 - R - 24);
      const cardH = Math.min(54, (H - 12 - Math.max(0, list.length - 1) * 8) / list.length);
      const y0 = (H - (list.length * cardH + (list.length - 1) * 8)) / 2;
      const sorted = [...list].sort((a, b) => polar(cx, cy, R, a.am)[1] - polar(cx, cy, R, b.am)[1]);
      sorted.forEach((it, idx) => {
        const [px, py] = polar(cx, cy, R + 2, it.am);
        const cyCard = y0 + idx * (cardH + 8) + cardH / 2;
        const xCard = side === "r" ? W - cardW - 4 : 4;
        const edgeX = side === "r" ? xCard : xCard + cardW;
        out.push(LINE([[px, py], [side === "r" ? px + 10 : px - 10, cyCard], [edgeX, cyCard]], it.i, { lineW: 1.5, op: 0.65 }));
        out.push(N(it.nd, "round", xCard, y0 + idx * (cardH + 8), cardW, cardH, it.i, { role: "child", ta: side === "r" ? "l" : "r", bullets: undefined }));
      });
    };
    placeSide(leftNodes, "l");
    placeSide(rightNodes, "r");
    return out;
  }
  const cx = W / 2, R = Math.min(W, H) / 2 - 4;
  nodes.forEach((nd, i) => {
    const a0 = (i * 360) / n, a1 = ((i + 1) * 360) / n, am = (a0 + a1) / 2;
    const bb = n === 1 ? { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R } : sectorBox(cx, cy, 0, R, a0, a1);
    const [tx, ty] = n === 1 ? [cx, cy] : polar(cx, cy, R * 0.56, am);
    const bw = Math.max(48, R * 0.72), bh = Math.max(28, R * 0.44);
    out.push(N(nd, "path", bb.x, bb.y, bb.w, bb.h, i, { d: n === 1 ? sector(cx, cy, 0, R, 0, 359.9) : sector(cx, cy, 0, R, a0, a1), tb: [tx - bw / 2, ty - bh / 2, bw, bh] }));
  });
  return out;
};
function radialItems(nodes: SANode[], maxSpokes = 8) { const c = nodes[0]; const all = c.children.length ? c.children : nodes.slice(1); return { c, around: all.slice(0, maxSpokes) }; }
const radial = (kind: "basic" | "diverge" | "venn" | "conv"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const { c, around } = radialItems(nodes, kind === "venn" ? 6 : 8), n = around.length, out: Shp[] = [];
  const R0 = Math.min(W, H) / 2, cx = W / 2, cy = H / 2;
  const centerVertical = (shapes: Shp[]) => {
    let y0 = Infinity, y1 = -Infinity;
    shapes.forEach((s) => {
      if (s.kind === "line" && s.pts?.length) {
        s.pts.forEach(([, py]) => { y0 = Math.min(y0, py); y1 = Math.max(y1, py); });
      } else {
        y0 = Math.min(y0, s.y);
        y1 = Math.max(y1, s.y + s.h);
      }
    });
    if (!isFinite(y0) || !isFinite(y1)) return shapes;
    const dy = cy - (y0 + y1) / 2;
    if (Math.abs(dy) < 2) return shapes;
    shapes.forEach((s) => {
      if (s.kind === "line" && s.pts) s.pts = s.pts.map(([px, py]) => [px, py + dy]);
      else {
        s.y += dy;
        if (s.tb) s.tb = [s.tb[0], s.tb[1] + dy, s.tb[2], s.tb[3]];
      }
    });
    return shapes;
  };
  if (kind === "venn") {
    // Wide overlapping Venn lobes around a crisp opaque center badge so long RU/DE labels stay >= 9px without obscuring center text.
    const cd = Math.min(R0 * 0.68, 124);
    const wide = W >= H * 1.25;
    const ow = n ? Math.min(wide ? W * 0.36 : R0 * 0.72, Math.max(134, (W * 0.74) / Math.max(2, n * 0.5))) : 0;
    const oh = n ? Math.min(R0 * 0.78, Math.max(96, (H * 0.64) / Math.max(2, n * 0.42))) : 0;
    const Rx = n ? Math.max(cd * 0.52 + ow * 0.24, Math.min(W / 2 - ow / 2 - 4, cd * 0.46 + ow * 0.48)) : 0;
    const Ry = n ? Math.max(cd * 0.52 + oh * 0.14, Math.min(H / 2 - oh / 2 - 4, cd * 0.42 + oh * 0.30)) : 0;
    around.forEach((nd, i) => {
      const a = n === 1 ? 90 : n === 2 ? (i === 0 ? 270 : 90) : (i * 360) / n, rad = ((a - 90) * Math.PI) / 180;
      const px = cx + Rx * Math.cos(rad);
      const py = cy + Ry * Math.sin(rad);
      const sx = px - ow / 2;
      const sy = py - oh / 2;
      const tw = Math.max(92, ow * 0.76);
      const th = Math.max(46, oh * 0.56);
      const pushX = Math.cos(rad) * ow * 0.10;
      const pushY = Math.sin(rad) * oh * 0.12;
      const tx = Math.max(sx + ow * 0.10, Math.min(sx + ow - tw - ow * 0.10, px + pushX - tw / 2));
      const ty = Math.max(sy + oh * 0.14, Math.min(sy + oh - th - oh * 0.14, py + pushY - th / 2));
      out.push({ nid: nd.id, kind: "ellipse", x: sx, y: sy, w: ow, h: oh, role: "node", ci: i + 1, text: nd.text, op: 0.64, ta: "c", tb: [tx, ty, tw, th] });
    });
    const cw = cd * 0.72, ch = cd * 0.66;
    const cxPos = n === 1 ? cx - Rx * 0.55 : cx;
    if (n === 1) {
      out[0].x += cx - cxPos;
      if (out[0].tb) out[0].tb = [out[0].tb[0] + (cx - cxPos), out[0].tb[1], out[0].tb[2], out[0].tb[3]];
      // Re-center the pair symmetrically
      const mid = ((cxPos - cd / 2) + (out[0].x + out[0].w)) / 2;
      const dx = cx - mid;
      out[0].x += dx;
      if (out[0].tb) out[0].tb = [out[0].tb[0] + dx, out[0].tb[1], out[0].tb[2], out[0].tb[3]];
      out.push({ nid: c.id, kind: "ellipse", x: cxPos + dx - cd / 2, y: cy - cd / 2, w: cd, h: cd, role: "node", ci: 0, text: c.text, op: 1, tb: [cxPos + dx - cw / 2, cy - ch / 2, cw, ch] });
      return centerVertical(out);
    }
    out.push({ nid: c.id, kind: "ellipse", x: cx - cd / 2, y: cy - cd / 2, w: cd, h: cd, role: "node", ci: 0, text: c.text, op: 1, tb: [cx - cw / 2, cy - ch / 2, cw, ch] });
    return centerVertical(out);
  }
  const cd = R0 * (kind === "conv" ? 0.66 : kind === "diverge" ? 0.68 : 0.70);
  const sw = n === 2 ? Math.min(W * 0.30, Math.max(96, (W - cd - 56) / 2)) : Math.min(W * 0.34, Math.max(120, n <= 4 ? 192 : 168));
  const sh = Math.min(H * 0.27, Math.max(46, n <= 4 ? 66 : 54));
  if (n === 1) {
    // Balanced horizontal pair for 2-node radial diagrams (center left, spoke right).
    const gap = 36, totalW = cd + gap + sw, x0 = (W - totalW) / 2;
    const cCx = x0 + cd / 2, sX = x0 + cd + gap;
    const sx0 = x0 + cd + 2, tx1 = sX - 2;
    if (kind === "basic") out.push(LINE([[sx0, cy], [tx1, cy]], 0, { lineW: 1.75 }));
    else {
      const s = Math.max(14, Math.min(24, gap * 0.72));
      out.push(C(kind === "conv" ? "leftArrow" : "rightArrow", (sx0 + tx1) / 2 - s / 2, cy - s * 0.28, s, s * 0.56, 0));
    }
    out.push({ nid: around[0].id, kind: "round", x: sX, y: cy - sh / 2, w: sw, h: sh, role: kind === "conv" ? "child" : "node", ci: 1, text: around[0].text });
    const cw = cd * 0.72, ch = cd * 0.66;
    out.push({ nid: c.id, kind: "ellipse", x: cCx - cd / 2, y: cy - cd / 2, w: cd, h: cd, role: "node", ci: 0, text: c.text, tb: [cCx - cw / 2, cy - ch / 2, cw, ch] });
    return out;
  }
  const useEllipse = W >= H * 1.05 && n >= 2;
  const Rx = useEllipse ? Math.max(cd / 2 + sw / 2 + 20, W / 2 - sw / 2 - 4) : Math.max(cd / 2 + sw / 2 + 12, R0 - sw / 2 - 4);
  const Ry = useEllipse ? Math.max(cd / 2 + sh / 2 + 12, H / 2 - sh / 2 - 4) : Math.max(cd / 2 + sh / 2 + 12, R0 - sh / 2 - 4);
  const arrows: Shp[] = [];
  around.forEach((nd, i) => {
    const a = n === 2 ? (i === 0 ? 270 : 90) : (i * 360) / n, rad = ((a - 90) * Math.PI) / 180;
    const px = cx + Rx * Math.cos(rad), py = cy + Ry * Math.sin(rad);
    const dx = px - cx, dy = py - cy;
    // Exact center-ellipse exit and spoke-rectangle exit so arrows NEVER pierce nodes or tilt off-axis on ellipses.
    const cEdge = rayEllipseExit(cx, cy, cd / 2, cd / 2, dx, dy);
    const sEdge = rayRectExit(px, py, sw, sh, -dx, -dy);
    if (kind === "basic") {
      out.push(LINE([cEdge, sEdge], i, { lineW: 1.75 }));
      out.push({ nid: nd.id, kind: "round", x: px - sw / 2, y: py - sh / 2, w: sw, h: sh, role: "node", ci: i + 1, text: nd.text });
    } else if (kind === "conv") {
      const ar = arrowBetween(sEdge, cEdge, i, { pad: 2, maxLen: 36, maxTh: 15 });
      if (ar) arrows.push(ar);
      else out.push(LINE([sEdge, cEdge], i, { lineW: 1.75 }));
      out.push({ nid: nd.id, kind: "round", x: px - sw / 2, y: py - sh / 2, w: sw, h: sh, role: "child", ci: i + 1, text: nd.text });
    } else {
      const ar = arrowBetween(cEdge, sEdge, i, { pad: 2, maxLen: 36, maxTh: 15 });
      if (ar) arrows.push(ar);
      else out.push(LINE([cEdge, sEdge], i, { lineW: 1.75 }));
      out.push({ nid: nd.id, kind: "round", x: px - sw / 2, y: py - sh / 2, w: sw, h: sh, role: "node", ci: i + 1, text: nd.text });
    }
  });
  const cw = cd * 0.72, ch = cd * 0.66;
  out.push({ nid: c.id, kind: "ellipse", x: cx - cd / 2, y: cy - cd / 2, w: cd, h: cd, role: "node", ci: 0, text: c.text, tb: [cx - cw / 2, cy - ch / 2, cw, ch] });
  out.push(...arrows);
  return centerVertical(out);
};

/* ================= HIERARCHY ================= */
interface TNode { nd: SANode; depth: number; pos: number; kids: TNode[]; asst?: boolean }
function buildTree(nodes: SANode[], maxDepth: number): { roots: TNode[]; leaves: number; levels: number } {
  let leaf = 0, levels = 1;
  const rec = (nd: SANode, depth: number, asst = false): TNode => {
    levels = Math.max(levels, depth + 1);
    const as = nd.children.filter((c) => c.asst), reg = nd.children.filter((c) => !c.asst);
    // assistants get their own lane (a leaf lane, left of the parent's regular children) and their own row; regular children move one row down
    const asstT: TNode[] = depth + 1 < maxDepth ? as.map((a) => { levels = Math.max(levels, depth + 2); return { nd: a, depth: depth + 1, pos: leaf++, kids: [], asst: true }; }) : [];
    const shift = asstT.length ? 1 : 0;
    const regT = depth + 1 < maxDepth ? reg.map((k) => rec(k, depth + 1 + shift)) : [];
    const t: TNode = { nd, depth, pos: 0, kids: [...asstT, ...regT], asst };
    t.pos = regT.length ? (regT[0].pos + regT[regT.length - 1].pos) / 2 : leaf++;
    return t;
  };
  const roots = nodes.map((r) => rec(r, 0));
  return { roots, leaves: Math.max(1, leaf), levels };
}
type TreeKind = "org" | "hier" | "nameTitle" | "half" | "picCircle" | "labeled";
const treeBuild = (kind: TreeKind, horizontal: boolean, rounded = false, depthMax = 3): LayoutDef["build"] => ({ nodes, W, H }) => {
  const { roots, leaves, levels } = buildTree(nodes, depthMax), out: Shp[] = [];
  // Wrap dense trees (> 6 leaves) OR flat hierarchies (>= 4 childless nodes) so every card stays wide and legible (>= 9px).
  const dense = (leaves > 6 && levels <= 2) || (levels === 1 && roots.length >= 4);
  if (dense && !horizontal) {
    const rootCount = roots.length;
    const rg = 10, cg = 10;
    const maxKids = Math.max(0, ...roots.map((r) => r.kids.length));
    const nodeKind = kind === "picCircle" ? "round" : rounded || kind === "hier" ? "round" : "rect";
    const drawNode = (nd: SANode, x: number, y: number, w: number, h: number, ci: number) => {
      if (kind === "nameTitle") {
        const lines = nd.text.split("\n"), title = lines[0] ?? "", sub = lines.slice(1).join(" ").trim();
        if (sub) {
          out.push(N(nd, "rect", x, y, w, h * 0.60, ci, { text: title, bullets: undefined }));
          out.push({ nid: nd.id, kind: "rect", x, y: y + h * 0.60, w, h: h * 0.40, role: "child", ci, text: sub, noPlaceholder: true });
        } else {
          out.push(N(nd, "rect", x, y, w, h, ci, { text: title, bullets: undefined }));
        }
      } else if (kind === "half") {
        const capH = Math.max(10, Math.min(14, h * 0.2));
        out.push(N(nd, "rect", x, y + capH, w, Math.max(12, h - capH), ci, { bullets: undefined }));
        out.push({ kind: "path", x: x + w * 0.25, y, w: w * 0.5, h: capH, d: `M${x + w * 0.25} ${y + capH}a${w * 0.25} ${capH} 0 0 1 ${w * 0.5} 0z`, role: "accent", ci, noText: true, arrow: true });
      } else if (kind === "picCircle") {
        const gap = Math.min(3, Math.max(1, w * 0.06));
        const d = Math.max(8, Math.min(h * 0.72, w * 0.26, Math.max(8, w - gap - 10)));
        const cx = x + d + gap;
        const cw = Math.max(10, w - d - gap);
        out.push({ nid: nd.id, kind: "ellipse", x, y: y + (h - d) / 2, w: d, h: d, role: "accent", ci, pic: true, noText: true });
        out.push(N(nd, nodeKind, cx, y + h * 0.04, cw, h * 0.92, ci, { role: "child", ta: "l", bullets: undefined, tb: [cx + Math.min(3, cw * 0.08), y + h * 0.08, Math.max(8, cw - Math.min(6, cw * 0.16)), Math.max(10, h * 0.84)] }));
      } else {
        out.push(N(nd, nodeKind, x, y, w, h, ci, { bullets: undefined }));
      }
    };
    if (maxKids === 0 && rootCount >= 4) {
      const cols = Math.min(4, Math.ceil(Math.sqrt(rootCount * (W / Math.max(1, H)))));
      const gridRows = Math.ceil(rootCount / cols);
      const cw = (W - (cols - 1) * cg) / cols;
      const ch = Math.min(82, (H - (gridRows - 1) * rg) / gridRows);
      const y0 = (H - (gridRows * ch + (gridRows - 1) * rg)) / 2;
      if (kind === "labeled") {
        out.push({ kind: "rect", x: 0, y: Math.max(0, y0 - 4), w: W, h: Math.min(H, gridRows * ch + (gridRows - 1) * rg + 8), role: "bg", ci: 0, noText: true, arrow: true });
      }
      roots.forEach((r, ri) => {
        const rr = Math.floor(ri / cols), cc = ri % cols;
        const inRow = Math.min(cols, rootCount - rr * cols);
        const rx0 = (W - (inRow * cw + (inRow - 1) * cg)) / 2;
        drawNode(r.nd, rx0 + cc * (cw + cg), y0 + rr * (ch + rg), cw, ch, ri % 6);
      });
      return out;
    }
    const hasAsst = roots.some((r) => r.kids.some((k) => k.asst));
    const colsPerRow = rootCount > 4 && (W - (rootCount - 1) * cg) / rootCount < 64 ? Math.ceil(rootCount / 2) : rootCount;
    const gRows = Math.ceil(rootCount / colsPerRow);
    const gRowGap = gRows > 1 ? 12 : 0;
    const gRowH = (H - (gRows - 1) * gRowGap) / gRows;
    const rootRowH = Math.min(kind === "nameTitle" ? 56 : 50, gRowH * (maxKids ? (gRows > 1 ? 0.38 : 0.24) : 0.45));
    const colsPerRoot = colsPerRow <= 2 ? 2 : 1;
    const subRows = maxKids ? Math.ceil(maxKids / colsPerRoot) : 0;
    const groupW = (W - (colsPerRow - 1) * cg) / colsPerRow;
    const nw = Math.min(groupW * 0.94, 150);
    const conns: [number, number][][] = [];
    const stemGap = gRows > 1 ? 10 : 16;
    const availKidsH = Math.max(20, gRowH - rootRowH - (gRows > 1 ? stemGap + 2 : hasAsst ? 14 : 18));
    const kidRg = gRows > 1 ? 5 : rg;
    const kidH = subRows ? Math.min(48, (availKidsH - Math.max(0, subRows - 1) * kidRg) / subRows) : 0;
    const kidW = Math.min((groupW - (colsPerRoot - 1) * 6) / colsPerRoot, 140);
    const blockH = rootRowH + (subRows ? stemGap + subRows * kidH + (subRows - 1) * kidRg : 0);
    const topY0 = Math.max(0, (gRowH - blockH) / 2);
    if (kind === "labeled" && gRows === 1) {
      out.push({ kind: "rect", x: 0, y: Math.max(0, topY0 - 4), w: W, h: rootRowH + 8, role: "bg", ci: 0, noText: true, arrow: true });
      if (subRows) out.push({ kind: "rect", x: 0, y: topY0 + rootRowH + stemGap - 4, w: W, h: subRows * kidH + (subRows - 1) * kidRg + 8, role: "bg", ci: 1, noText: true, arrow: true });
    }
    roots.forEach((r, ri) => {
      const gr = Math.floor(ri / colsPerRow), gc = ri % colsPerRow;
      const inRow = Math.min(colsPerRow, rootCount - gr * colsPerRow);
      const rowOffX = (W - (inRow * groupW + (inRow - 1) * cg)) / 2;
      const gx = rowOffX + gc * (groupW + cg);
      const topY = gr * (gRowH + gRowGap) + topY0;
      if (kind === "labeled" && gRows > 1 && gc === 0) {
        out.push({ kind: "rect", x: 0, y: Math.max(0, topY - 2), w: W, h: rootRowH + 4, role: "bg", ci: 0, noText: true, arrow: true });
        if (subRows) out.push({ kind: "rect", x: 0, y: topY + rootRowH + stemGap - 2, w: W, h: subRows * kidH + (subRows - 1) * kidRg + 4, role: "bg", ci: 1, noText: true, arrow: true });
      }
      const rx = gx + (groupW - nw) / 2;
      drawNode(r.nd, rx, topY, nw, rootRowH, ri % 6);
      const stemX = rx + nw / 2;
      if (r.kids.length) {
        const lastY = topY + rootRowH + stemGap + (Math.ceil(r.kids.length / colsPerRoot) - 1) * (kidH + kidRg) + kidH / 2;
        conns.push([[stemX, topY + rootRowH], [stemX, lastY]]);
        r.kids.forEach((k, ki) => {
          const sr = Math.floor(ki / colsPerRoot), sc = ki % colsPerRoot;
          const kx = gx + sc * (kidW + 6) + (groupW - (colsPerRoot * kidW + (colsPerRoot - 1) * 6)) / 2;
          const ky = topY + rootRowH + stemGap + sr * (kidH + kidRg);
          drawNode(k.nd, kx, ky, kidW, kidH, k.depth);
          conns.push([[stemX, ky + kidH / 2], [kx + kidW / 2, ky + kidH / 2]]);
        });
      }
    });
    if (!conns.length) return out;
    const lines: Shp = { kind: "path", x: 0, y: 0, w: W, h: H, d: conns.map((c) => "M" + c.map((p) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`).join("L")).join(""), role: "line", ci: 0, noText: true, arrow: true };
    return [lines, ...out];
  }
  if (dense && horizontal) {
    // Multi-column wrap in horizontal hierarchy when leaves > 6
    const rootCount = roots.length, maxKids = Math.max(0, ...roots.map((r) => r.kids.length));
    const nodeKind = rounded || kind === "hier" ? "round" : "rect";
    if (maxKids === 0 && rootCount >= 4) {
      const cols = Math.min(4, Math.ceil(Math.sqrt(rootCount * (W / Math.max(1, H)))));
      const gridRows = Math.ceil(rootCount / cols), cg = 10, rg = 10;
      const cw = (W - (cols - 1) * cg) / cols;
      const ch = Math.min(82, (H - (gridRows - 1) * rg) / gridRows);
      const y0 = (H - (gridRows * ch + (gridRows - 1) * rg)) / 2;
      if (kind === "labeled") {
        out.push({ kind: "rect", x: 0, y: Math.max(0, y0 - 4), w: W, h: Math.min(H, gridRows * ch + (gridRows - 1) * rg + 8), role: "bg", ci: 0, noText: true, arrow: true });
      }
      roots.forEach((r, ri) => {
        const rr = Math.floor(ri / cols), cc = ri % cols;
        const inRow = Math.min(cols, rootCount - rr * cols);
        const rx0 = (W - (inRow * cw + (inRow - 1) * cg)) / 2;
        out.push(N(r.nd, nodeKind, rx0 + cc * (cw + cg), y0 + rr * (ch + rg), cw, ch, ri % 6, { bullets: undefined }));
      });
      return out;
    }
    if (rootCount > 6 && maxKids > 0) {
      const gCols = 2, gRows = Math.ceil(rootCount / gCols), cg = 14, rg = 8;
      const gw = (W - (gCols - 1) * cg) / gCols, gh = (H - (gRows - 1) * rg) / gRows;
      const rw = Math.min(gw * 0.34, 96), rh = Math.min(gh * 0.84, 44);
      const availW = Math.max(60, gw - rw - 14);
      const subCols = maxKids > 2 ? 2 : 1, subRows = Math.max(1, Math.ceil(maxKids / subCols));
      const kw = (availW - (subCols - 1) * 4) / subCols;
      const kh = Math.min((gh - (subRows - 1) * 3) / subRows, 36);
      const conns: [number, number][][] = [];
      roots.forEach((r, ri) => {
        const gc = Math.floor(ri / gRows), gr = ri % gRows;
        const gx = gc * (gw + cg), gy = gr * (gh + rg), ry = gy + (gh - rh) / 2;
        out.push(N(r.nd, nodeKind, gx, ry, rw, rh, ri % 6, { bullets: undefined }));
        r.kids.forEach((k, ki) => {
          const sc = Math.floor(ki / subRows), sr = ki % subRows;
          const kx = gx + rw + 12 + sc * (kw + 4), ky = gy + sr * (kh + 3) + (gh - (subRows * kh + (subRows - 1) * 3)) / 2;
          out.push(N(k.nd, nodeKind, kx, ky, kw, kh, k.depth, { bullets: undefined }));
          if (sc === 0) conns.push([[gx + rw, ry + rh / 2], [gx + rw + 6, ry + rh / 2], [gx + rw + 6, ky + kh / 2], [kx, ky + kh / 2]]);
        });
      });
      if (!conns.length) return out;
      const lines: Shp = { kind: "path", x: 0, y: 0, w: W, h: H, d: conns.map((c) => "M" + c.map((p) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`).join("L")).join(""), role: "line", ci: 0, noText: true, arrow: true };
      return [lines, ...out];
    }
    const subCols = maxKids > 2 ? 2 : 1;
    const rg = 8, groupH = (H - (rootCount - 1) * rg) / rootCount;
    const rw = Math.min(W * 0.28, 128), rh = Math.min(groupH * 0.86, 54);
    const availW = Math.max(80, W - rw - 24);
    const kw = (availW - (subCols - 1) * 8) / subCols;
    const subRows = Math.max(1, Math.ceil(maxKids / subCols));
    const kh = Math.min((groupH - (subRows - 1) * 5) / subRows, 44);
    const conns: [number, number][][] = [];
    if (kind === "labeled") {
      out.push({ kind: "rect", x: 0, y: 0, w: rw + 8, h: H, role: "bg", ci: 0, noText: true, arrow: true });
      out.push({ kind: "rect", x: rw + 16, y: 0, w: W - rw - 16, h: H, role: "bg", ci: 1, noText: true, arrow: true });
    }
    roots.forEach((r, ri) => {
      const gy = ri * (groupH + rg), ry = gy + (groupH - rh) / 2;
      out.push(N(r.nd, nodeKind, 2, ry, rw, rh, ri % 6, { bullets: undefined }));
      r.kids.forEach((k, ki) => {
        const sc = Math.floor(ki / subRows), sr = ki % subRows;
        const kx = rw + 20 + sc * (kw + 8), ky = gy + sr * (kh + 5) + (groupH - (subRows * kh + (subRows - 1) * 5)) / 2;
        out.push(N(k.nd, nodeKind, kx, ky, kw, kh, k.depth, { bullets: undefined }));
        if (sc === 0) conns.push([[rw + 2, ry + rh / 2], [rw + 12, ry + rh / 2], [rw + 12, ky + kh / 2], [kx, ky + kh / 2]]);
      });
    });
    if (!conns.length) return out;
    const lines: Shp = { kind: "path", x: 0, y: 0, w: W, h: H, d: conns.map((c) => "M" + c.map((p) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`).join("L")).join(""), role: "line", ci: 0, noText: true, arrow: true };
    return [lines, ...out];
  }
  const lanes = leaves, L = horizontal ? W : H, T = horizontal ? H : W;
  const gapF = 0.5;
  if (horizontal && lanes > 6 && levels === 3) {
    // Multi-level horizontal hierarchy at high leaf count: wrap each column into sub-columns so height stays >= 28px.
    const byDepth: TNode[][] = [[], [], []];
    const collect = (t: TNode) => { byDepth[Math.min(2, t.depth)].push(t); t.kids.forEach(collect); };
    roots.forEach(collect);
    const colW = (W - 24) / 3;
    const nodeKind = rounded || kind === "hier" ? "round" : "rect";
    if (kind === "labeled") {
      for (let d = 0; d < 3; d++) out.push({ kind: "rect", x: d * (colW + 12), y: 0, w: colW, h: H, role: "bg", ci: d, noText: true, arrow: true });
    }
    const conns: [number, number][][] = [];
    const posMap = new Map<TNode, { x: number; y: number; w: number; h: number }>();
    for (let d = 0; d < 3; d++) {
      const list = byDepth[d];
      const subCols = list.length > 6 ? 2 : 1;
      const rows = Math.max(1, Math.ceil(list.length / subCols));
      const bw = (colW - 8 - (subCols - 1) * 6) / subCols;
      const bh = Math.min((H - 8 - (rows - 1) * 5) / rows, 48);
      const yOff = (H - (rows * bh + (rows - 1) * 5)) / 2;
      list.forEach((t, i) => {
        const sc = Math.floor(i / rows), sr = i % rows;
        const x = d * (colW + 12) + 4 + sc * (bw + 6), y = yOff + sr * (bh + 5);
        posMap.set(t, { x, y, w: bw, h: bh });
        out.push(N(t.nd, nodeKind, x, y, bw, bh, t.depth === 0 ? i % 6 : t.depth, { bullets: undefined }));
      });
    }
    const link = (t: TNode) => {
      const p = posMap.get(t);
      if (p) t.kids.forEach((k) => { const c = posMap.get(k); if (c) conns.push([[p.x + p.w, p.y + p.h / 2], [(p.x + p.w + c.x) / 2, p.y + p.h / 2], [(p.x + p.w + c.x) / 2, c.y + c.h / 2], [c.x, c.y + c.h / 2]]); link(k); });
    };
    roots.forEach(link);
    if (!conns.length) return out;
    const lines: Shp = { kind: "path", x: 0, y: 0, w: W, h: H, d: conns.map((c) => "M" + c.map((p) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`).join("L")).join(""), role: "line", ci: 0, noText: true, arrow: true };
    return [lines, ...out];
  }
  let nw: number, nh: number;
  if (horizontal) { nh = Math.min(T / (lanes * 1.25), levels === 1 ? 82 : 54); nw = Math.min(levels === 1 ? L * 0.56 : L / (levels * (1 + gapF)) * 1.05, levels === 1 ? 260 : 150); }
  else { nw = Math.min(T / (lanes * 1.15), levels === 1 ? 180 : 140); nh = Math.min(levels === 1 ? L * 0.38 : L / (levels * (1 + gapF + 0.16)), levels === 1 ? 112 : kind === "nameTitle" ? 64 : kind === "picCircle" ? 70 : 56); }
  if (kind === "picCircle") { nw = Math.max(nw, nh * 1.6); const cap = (T / lanes) * 0.96; if (nw > cap) { nw = cap; nh = Math.min(nh, nw / 1.6); } }
  const lvlStep = horizontal ? (L - nw) / Math.max(1, levels - 1) : (L - nh) / Math.max(1, levels - 1);
  const stepL = levels === 1 ? 0 : Math.min(lvlStep, (horizontal ? nw : nh) * (1 + gapF + 0.3));
  const offL = ((horizontal ? L - nw : L - nh) - stepL * (levels - 1)) / 2;
  const lanePitch = T / lanes;
  const posOf = (t: TNode) => { const lane = (t.pos + 0.5) * lanePitch; return horizontal ? { x: offL + t.depth * stepL, y: lane - nh / 2 } : { x: lane - nw / 2, y: offL + t.depth * stepL }; };
  if (kind === "labeled") for (let d = 0; d < levels; d++) { const p = offL + d * stepL; out.push(horizontal ? { kind: "rect", x: p - 4, y: 0, w: nw + 8, h: H, role: "bg", ci: d, noText: true, arrow: true } : { kind: "rect", x: 0, y: p - 4, w: W, h: nh + 8, role: "bg", ci: d, noText: true, arrow: true }); }
  let idx = 0;
  const conns: [number, number][][] = [];
  const walk = (t: TNode, parent?: TNode) => {
    const { x, y } = posOf(t), ci = t.depth === 0 ? idx++ % 6 : t.depth;
    const nodeKind = kind === "picCircle" ? "round" : rounded || kind === "hier" ? "round" : "rect";
    if (kind === "nameTitle") {
      const lines = t.nd.text.split("\n"), title = lines[0] ?? "", sub = lines.slice(1).join(" ").trim();
      if (sub) {
        out.push(N(t.nd, "rect", x, y, nw, nh * 0.62, ci, { text: title, bullets: undefined }));
        out.push({ nid: t.nd.id, kind: "rect", x, y: y + nh * 0.62, w: nw, h: nh * 0.38, role: "child", ci, text: sub, noPlaceholder: true });
      } else {
        out.push(N(t.nd, "rect", x, y, nw, nh, ci, { text: title, bullets: undefined }));
      }
    } else if (kind === "half") {
      out.push(N(t.nd, "rect", x, y + nh * 0.18, nw, nh * 0.82, ci, { bullets: undefined }));
      out.push({ kind: "path", x: x + nw * 0.3, y, w: nw * 0.4, h: nh * 0.18, d: `M${x + nw * 0.3} ${y + nh * 0.18}a${nw * 0.2} ${nh * 0.18} 0 0 1 ${nw * 0.4} 0z`, role: "accent", ci, noText: true, arrow: true });
    } else if (kind === "picCircle") {
      const gap = Math.min(4, nw * 0.08);
      const d = Math.min(nh * 0.8, nw * 0.32);
      const cardX = x + d + gap;
      const cardW = Math.max(12, nw - d - gap);
      out.push({ nid: t.nd.id, kind: "ellipse", x, y: y + (nh - d) / 2, w: d, h: d, role: "accent", ci, pic: true, noText: true });
      out.push(N(t.nd, nodeKind, cardX, y + nh * 0.05, cardW, nh * 0.9, ci, { role: "child", ta: "l", bullets: undefined, tb: [cardX + Math.min(4, cardW * 0.1), y + nh * 0.08, Math.max(10, cardW - Math.min(8, cardW * 0.2)), nh * 0.84] }));
    } else out.push(N(t.nd, nodeKind, x, y, nw, nh, ci, { bullets: undefined }));
    if (parent) {
      const a = posOf(parent), p0: [number, number] = horizontal ? [a.x + nw, a.y + nh / 2] : [a.x + nw / 2, a.y + nh], p1: [number, number] = horizontal ? [x, y + nh / 2] : [x + nw / 2, y];
      const mid = horizontal ? (p0[0] + p1[0]) / 2 : (p0[1] + p1[1]) / 2;
      if (t.asst && !horizontal) { const side: [number, number] = [x + nw / 2 < a.x + nw / 2 ? x + nw : x, y + nh / 2]; conns.push([p0, [p0[0], side[1]], side]); }
      else conns.push(horizontal ? [p0, [mid, p0[1]], [mid, p1[1]], p1] : [p0, [p0[0], mid], [p1[0], mid], p1]);
    }
    t.kids.forEach((k) => walk(k, t));
  };
  roots.forEach((r) => walk(r));
  if (!conns.length) return out;
  const lines: Shp = { kind: "path", x: 0, y: 0, w: W, h: H, d: conns.map((c) => "M" + c.map((p) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`).join("L")).join(""), role: "line", ci: 0, noText: true, arrow: true };
  return [lines, ...out];
};
const hierLevels: LayoutDef["build"] = ({ nodes, W, H }) => {
  // Horizontal multi-level: labeled header chevrons per level + tinted column bands + crisp orthogonal connectors
  const { roots, leaves, levels } = buildTree(nodes, 3), out: Shp[] = [];
  const gapC = 4, colW = (W - gapC * (levels - 1)) / levels, hh = 34;
  for (let d = 0; d < levels; d++) {
    const cx = d * (colW + gapC);
    out.push({ kind: "rect", x: cx + 2, y: hh + 6, w: Math.max(12, colW - 4), h: Math.max(12, H - hh - 10), role: "bg", ci: d, noText: true, arrow: true, op: 0.55 });
    const chevW = colW - (d < levels - 1 ? 0 : 0);
    const a = Math.min(hh * 0.28, chevW * 0.14);
    out.push({
      kind: d === 0 ? "homePlate" : "chevron",
      x: cx, y: 1, w: chevW, h: hh - 2,
      role: "accent", ci: d,
      text: `Уровень ${d + 1}`, bold: true, noText: false, noPlaceholder: true, arrow: true,
      tb: d === 0 ? [cx + 6, 3, Math.max(24, chevW - a - 10), hh - 6] : [cx + a + 4, 3, Math.max(24, chevW - 2 * a - 8), hh - 6],
    });
  }
  if (leaves > 6 || (H - hh - 8) / Math.max(1, leaves) - 6 < 24) {
    const byDepth: TNode[][] = Array.from({ length: levels }, () => []);
    const collect = (t: TNode) => { byDepth[Math.min(levels - 1, t.depth)].push(t); t.kids.forEach(collect); };
    roots.forEach(collect);
    for (let d = 0; d < levels; d++) {
      const list = byDepth[d];
      if (!list.length) continue;
      const subCols = list.length > (H < 300 ? 4 : 6) ? 2 : 1;
      const rows = Math.max(1, Math.ceil(list.length / subCols));
      const bw = (colW - 14 - (subCols - 1) * 6) / subCols;
      const bh = Math.min((H - hh - 12 - (rows - 1) * 5) / rows, 52);
      const yOff = hh + 8 + Math.max(0, (H - hh - 12 - (rows * bh + (rows - 1) * 5)) / 2);
      list.forEach((t, i) => {
        const sc = Math.floor(i / rows), sr = i % rows;
        const x = d * colW + 6 + sc * (bw + 6), y = yOff + sr * (bh + 5);
        out.push(N(t.nd, "round", x, y, bw, bh, d, { role: d ? "child" : "node", bullets: undefined }));
      });
    }
    return out;
  }
  const bh = Math.min((H - hh - 8) / leaves - 6, levels === 1 ? 84 : 44);
  const posOf = new Map<TNode, { x: number; y: number; w: number }>();
  const recordPos = (t: TNode) => {
    const x = t.depth * colW + 6, y = hh + 8 + (t.pos + 0.5) * ((H - hh - 8) / leaves) - bh / 2, w = colW - 14;
    posOf.set(t, { x, y, w });
    t.kids.forEach(recordPos);
  };
  roots.forEach(recordPos);
  // Real parent-child orthogonal connector lines across columns so the tree structure is unmistakable.
  const drawLinks = (t: TNode) => {
    const p = posOf.get(t)!;
    if (t.kids.length) {
      const py = p.y + bh / 2, midX = p.x + p.w + 4;
      const ys = t.kids.map((k) => posOf.get(k)!.y + bh / 2);
      out.push(LINE([[p.x + p.w, py], [midX, py]], t.depth, { lineW: 1.5, op: 0.65 }));
      if (ys.length > 1) out.push(LINE([[midX, Math.min(...ys)], [midX, Math.max(...ys)]], t.depth, { lineW: 1.5, op: 0.65 }));
      t.kids.forEach((k) => { const kp = posOf.get(k)!; out.push(LINE([[midX, kp.y + bh / 2], [kp.x, kp.y + bh / 2]], t.depth, { lineW: 1.5, op: 0.65 })); drawLinks(k); });
    }
  };
  roots.forEach(drawLinks);
  const walk = (t: TNode) => { const p = posOf.get(t)!; out.push(N(t.nd, "round", p.x, p.y, p.w, bh, t.depth, { role: t.depth ? "child" : "node", bullets: undefined })); t.kids.forEach(walk); };
  roots.forEach(walk);
  return out;
};

/* ================= RELATIONSHIP ================= */
const balance: LayoutDef["build"] = ({ nodes, W, H }) => {
  const out: Shp[] = [];
  const beamY = H * 0.72, beamH = 12, baseH = 10;
  const bw = Math.min(W * 0.40, 230), bh = Math.min(H * 0.56, 195), by = beamY - bh - 6;
  const fulPts: [number, number][] = [[W / 2, beamY + beamH - 2], [W / 2 + 28, H - baseH - 2], [W / 2 - 28, H - baseH - 2]];
  out.push({ kind: "round", x: W / 2 - 68, y: H - baseH - 2, w: 136, h: baseH, role: "accent", ci: 0, noText: true, arrow: true });
  out.push({ kind: "poly", ...ptsBox(fulPts), pts: fulPts, role: "accent", ci: 0, noText: true, arrow: true });
  out.push({ kind: "round", x: W * 0.06, y: beamY, w: W * 0.88, h: beamH, role: "accent", ci: 0, noText: true, arrow: true });
  out.push({ kind: "ellipse", x: W / 2 - 7, y: beamY - 1, w: 14, h: 14, role: "line", ci: 0, noText: true, arrow: true, lineW: 2, op: 0.7 });
  nodes.slice(0, 2).forEach((nd, i) => out.push(NB(nd, "round", i ? W * 0.92 - bw : W * 0.08, by, bw, bh, i, { va: "m" })));
  return out;
};
const funnel: LayoutDef["build"] = ({ nodes, W, H }) => {
  const out: Shp[] = [], items = nodes.length > 1 ? nodes.slice(0, -1) : [], last = nodes[nodes.length - 1], n = items.length;
  const gap = 8, iw = Math.min(130, (W * 0.92 - Math.max(0, n - 1) * gap) / Math.max(1, n));
  const ih = Math.min(H * 0.28, Math.max(46, iw * 0.62));
  const rowW = n * iw + Math.max(0, n - 1) * gap;
  const rimY = Math.max(ih + 16, H * 0.42), neckY = H * 0.75;
  const topW = Math.max(rowW * 0.92, W * 0.56);
  const fPts: [number, number][] = [[W / 2 - topW / 2, rimY], [W / 2 + topW / 2, rimY], [W / 2 + W * 0.08, neckY - 12], [W / 2 + W * 0.08, neckY], [W / 2 - W * 0.08, neckY], [W / 2 - W * 0.08, neckY - 12]];
  out.push({ kind: "poly", ...ptsBox(fPts), pts: fPts, role: "bg", ci: 0, noText: true, arrow: true });
  out.push({ kind: "round", x: W / 2 - topW / 2 - 4, y: rimY - 5, w: topW + 8, h: 10, role: "conn", ci: 0, noText: true, arrow: true });
  items.forEach((nd, i) => {
    const x = (W - rowW) / 2 + i * (iw + gap);
    out.push({ nid: nd.id, kind: "round", x, y: rimY - ih - 12, w: iw, h: ih, role: "node", ci: i, text: nd.text });
  });
  out.push(N(last, "round", W * 0.22, neckY + 6, W * 0.56, Math.max(40, H - neckY - 10), n, { bullets: undefined }));
  return out;
};
const gears: LayoutDef["build"] = ({ nodes, W, H }) => {
  // Exact interlocking pitch-circle positions: center distance = (ra + rb) * 0.915 with half-tooth phase offset.
  const r0 = 0.56, t0 = 12;
  const r1 = 0.42, t1 = 9;
  const r2 = 0.37, t2 = 8;
  const d01 = (r0 + r1) * 0.915, a01 = (-34 * Math.PI) / 180;
  const d02 = (r0 + r2) * 0.915, a02 = (44 * Math.PI) / 180;
  const U = [
    { x: 0, y: 0, r: r0, t: t0, rot: 0 },
    { x: Math.cos(a01) * d01, y: Math.sin(a01) * d01, r: r1, t: t1, rot: 180 / t1 + 6 },
    { x: Math.cos(a02) * d02, y: Math.sin(a02) * d02, r: r2, t: t2, rot: 180 / t2 + 12 },
  ].slice(0, Math.min(3, Math.max(1, nodes.length)));
  const x0 = Math.min(...U.map((g) => g.x - g.r)), x1 = Math.max(...U.map((g) => g.x + g.r));
  const y0 = Math.min(...U.map((g) => g.y - g.r)), y1 = Math.max(...U.map((g) => g.y + g.r));
  const u = 0.97 * Math.min(W / (x1 - x0), H / (y1 - y0));
  const ox = W / 2 - ((x0 + x1) / 2) * u, oy = H / 2 - ((y0 + y1) / 2) * u;
  const specs = U.map((g) => ({ cx: ox + g.x * u, cy: oy + g.y * u, r: g.r * u, t: g.t, rot: g.rot }));
  const out: Shp[] = [];
  nodes.slice(0, 3).forEach((nd, i) => {
    const s = specs[i];
    out.push(N(nd, "path", s.cx - s.r, s.cy - s.r, 2 * s.r, 2 * s.r, i, { d: gearPath(s.cx, s.cy, s.r, s.t, s.rot, false), tb: [s.cx - s.r * 0.62, s.cy - s.r * 0.42, s.r * 1.24, s.r * 0.84] }));
    const ir = s.r * 0.72;
    out.push({ kind: "ellipse", x: s.cx - ir, y: s.cy - ir, w: 2 * ir, h: 2 * ir, role: "line", ci: i, noText: true, arrow: true, op: 0.28, lineW: 1.5 });
  });
  return out;
};
const arrowsRel = (kind: "opposing" | "conv" | "div" | "counter"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const out: Shp[] = [];
  if (kind === "opposing" || kind === "counter") {
    const [a, b] = nodes;
    if (kind === "opposing") {
      const ah = Math.min(H * 0.36, 114), aw = Math.min(W * 0.92, 520), x0 = (W - aw) / 2, gap = Math.min(26, H * 0.08);
      if (a) out.push(NB(a, "rightArrow", x0, H / 2 - gap / 2 - ah, aw, ah, 0));
      if (b) out.push(NB(b, "leftArrow", x0, H / 2 + gap / 2, aw, ah, 1));
    } else {
      // Wide vertical opposing arrows with readable central card text boxes so long RU/DE labels fit at >= 9px.
      const aw = Math.min(W * 0.43, 240), ah = Math.min(H * 0.90, 320), gap = Math.min(28, W * 0.06), y0 = (H - ah) / 2;
      const lx = W / 2 - gap / 2 - aw, rx = W / 2 + gap / 2;
      if (a) out.push(NB(a, "upArrow", lx, y0, aw, ah, 0, { tb: [lx + 10, y0 + ah * 0.30, aw - 20, ah * 0.56] }));
      if (b) out.push(NB(b, "downArrow", rx, y0, aw, ah, 1, { tb: [rx + 10, y0 + ah * 0.14, aw - 20, ah * 0.56] }));
    }
    return out;
  }
  const items = kind === "conv" ? nodes.slice(0, -1) : nodes.slice(1), hub = kind === "conv" ? nodes[nodes.length - 1] : nodes[0], n = Math.max(1, items.length);
  const cols = n > 6 ? 2 : 1, rows = Math.ceil(n / cols);
  const rg = 8;
  const h = Math.min((H - (rows - 1) * rg) / rows, 60), y0 = (H - (rows * h + (rows - 1) * rg)) / 2;
  const hubY = H * 0.22, hubH = H * 0.56, hubCy = hubY + hubH / 2;
  const hubW = W * (cols > 1 ? 0.28 : 0.32), areaW = W * (cols > 1 ? 0.54 : 0.36);
  const iw = cols > 1 ? (areaW - 18) / 2 : areaW;
  const hx = kind === "conv" ? W - hubW : 0, ix0 = kind === "conv" ? 0 : W - areaW;
  const arrows: Shp[] = [];
  // Draw connector lines from EVERY item (including both columns when n > 6) to the hub without crossing inside boxes.
  if (cols > 1) {
    const busX = kind === "conv" ? ix0 + areaW + (hx - (ix0 + areaW)) / 2 : hubW + (ix0 - hubW) / 2;
    const ys = items.map((_, i) => y0 + (i % rows) * (h + rg) + h / 2);
    out.push(LINE([[busX, Math.min(...ys)], [busX, Math.max(...ys)]], 0, { lineW: 1.75, op: 0.6 }));
    const hubEdge = kind === "conv" ? hx : hubW;
    const headLen = Math.max(10, Math.min(18, Math.abs(hubEdge - busX) * 0.72));
    const tailX = kind === "conv" ? hubEdge - headLen - 1 : hubEdge + headLen + 1;
    out.push(LINE([[busX, hubCy], [tailX, hubCy]], 0, { lineW: 2, op: 0.75 }));
    arrows.push(C("rightArrow", kind === "conv" ? hx - headLen - 1 : hubW + 1, hubCy - 8, headLen, 16, 0));
    items.forEach((_, i) => {
      const c = Math.floor(i / rows), r = i % rows;
      const x = ix0 + c * (iw + 18), y = y0 + r * (h + rg) + h / 2;
      const innerCol = kind === "conv" ? 1 : 0;
      if (c === innerCol) {
        const ex = kind === "conv" ? x + iw : x;
        out.push(LINE([[ex, y], [busX, y]], i + 1, { lineW: 1.5, op: 0.65 }));
      } else {
        // Outer column exits from the top/bottom edge (never across the card interior) into the row gutter and bus.
        const edgeY = r === 0 ? y - h / 2 : y + h / 2;
        const stubY = r === 0 ? Math.max(2, edgeY - 3) : Math.min(H - 2, edgeY + 3);
        out.push(LINE([[x + iw / 2, edgeY], [x + iw / 2, stubY], [busX, stubY], [busX, y]], i + 1, { lineW: 1.3, op: 0.5 }));
      }
    });
  }
  out.push(N(hub, "round", hx, hubY, hubW, hubH, 0));
  items.forEach((nd, i) => {
    const c = Math.floor(i / rows), r = i % rows;
    const x = ix0 + c * (iw + 18), y = y0 + r * (h + rg);
    out.push(N(nd, "round", x, y, iw, h, i + 1, { bullets: undefined }));
    if (cols === 1) {
      // Exact angled edge-to-edge arrow connecting each item directly to the facing edge of the hub.
      const itemEdge: [number, number] = [kind === "conv" ? x + iw : x, y + h / 2];
      const hubAnchorY = Math.max(hubY + 12, Math.min(hubY + hubH - 12, y + h / 2));
      const hubEdge: [number, number] = [kind === "conv" ? hx : hx + hubW, hubAnchorY];
      const ar = arrowBetween(itemEdge, hubEdge, i + 1, { pad: 3, maxLen: Math.hypot(hubEdge[0] - itemEdge[0], hubEdge[1] - itemEdge[1]) - 6, maxTh: 18 });
      if (ar) arrows.push(ar);
      else out.push(LINE([itemEdge, hubEdge], i + 1, { lineW: 2, op: 0.75 }));
    }
  });
  out.push(...arrows);
  return out;
};
const venn = (kind: "basic" | "linear" | "stacked"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length, out: Shp[] = [];
  if (kind === "stacked") {
    if (n >= 3 && W >= 320) {
      // Stacked Venn circles on the left + clear leader-linked callout labels on the right for >= 9px legibility.
      const D = Math.min(H * 0.92, W * 0.44), cx = D / 2 + 12, cy = H / 2;
      nodes.forEach((nd, i) => {
        const d = D * (1 - (i * 0.72) / Math.max(1, n));
        out.push({ nid: nd.id, kind: "ellipse", x: cx - d / 2, y: cy + D / 2 - d, w: d, h: d, role: "node", ci: i, text: "", noPlaceholder: true, op: 0.78 });
      });
      const lh = Math.min((H - 16) / n, 56), yStart = (H - n * lh) / 2, lx0 = cx + D / 2 + 20;
      nodes.forEach((nd, i) => {
        const d = D * (1 - (i * 0.72) / Math.max(1, n));
        const ty = cy + D / 2 - d + Math.min(d * 0.25, 18);
        const ly = yStart + i * lh + lh / 2;
        out.push(LINE([[cx, ty], [lx0 - 10, ty], [lx0 - 10, ly], [lx0, ly]], i, { lineW: 1.5, op: 0.72 }));
        out.push({ kind: "ellipse", x: cx - 5, y: ty - 5, w: 10, h: 10, role: "accent", ci: i, noText: true, arrow: true });
        out.push({ nid: nd.id, kind: "round", x: lx0 + 4, y: ly - lh / 2 + 2, w: Math.max(56, W - lx0 - 10), h: Math.max(24, lh - 4), role: "child", ci: i, text: nd.text, ta: "l", va: "m" });
      });
      return out;
    }
    const D = Math.min(W, H), stepY = (D * 0.72) / Math.max(1, n);
    nodes.forEach((nd, i) => {
      const d = D * (1 - (i * 0.72) / Math.max(1, n));
      const ex = (W - D) / 2 + (D - d) / 2, ey = (H - D) / 2 + (D - d);
      const isLast = i === n - 1;
      const tbH = isLast ? d * 0.54 : Math.max(22, stepY - 10);
      const tbW = isLast ? d * 0.64 : d * 0.50;
      const tbY = isLast ? ey + (d - tbH) / 2 : ey + d * 0.08;
      out.push({ nid: nd.id, kind: "ellipse", x: ex, y: ey, w: d, h: d, role: "node", ci: i, text: nd.text, op: 0.72, tb: [ex + (d - tbW) / 2, tbY, tbW, tbH], va: "m" });
    });
    return out;
  }
  if (kind === "linear" || n <= 2) {
    const k = n >= 5 ? 0.84 : 0.76;
    const ew = Math.min(W / (n * k + (1 - k)), 240);
    const eh = Math.min(H * 0.88, ew * 1.02);
    const step = ew * k;
    const xStart = (W - (step * (n - 1) + ew)) / 2;
    nodes.forEach((nd, i) => {
      const ex = xStart + i * step, ey = (H - eh) / 2;
      const tbW = n === 1 ? ew * 0.72 : i === 0 || i === n - 1 ? ew * 0.70 : ew * (n >= 5 ? 0.66 : 0.56);
      const tbX = n === 1 ? ex + (ew - tbW) / 2 : i === 0 ? ex + ew * 0.06 : i === n - 1 ? ex + ew - ew * 0.06 - tbW : ex + (ew - tbW) / 2;
      const tbH = eh * 0.64;
      out.push({ nid: nd.id, kind: "ellipse", x: ex, y: ey, w: ew, h: eh, role: "node", ci: i, text: nd.text, op: 0.64, tb: [tbX, ey + (eh - tbH) / 2, tbW, tbH] });
    });
    return out;
  }
  // Basic Venn with 3..5 sets: render clean overlapping circles centrally with leader-linked readable label cards around.
  const cx = W / 2, cy = H / 2;
  const useOuter = n >= 3 && W >= 320;
  if (useOuter) {
    const R0 = Math.min(H * 0.44, W * 0.24);
    const d = R0 * (n === 3 ? 1.16 : 0.98);
    const R = R0 * 0.46;
    const leftNodes: { nd: SANode; i: number; a: number; px: number; py: number }[] = [];
    const rightNodes: { nd: SANode; i: number; a: number; px: number; py: number }[] = [];
    nodes.forEach((nd, i) => {
      const a = (i * 360) / n;
      const [px, py] = polar(cx, cy, R, a);
      out.push({ nid: nd.id, kind: "ellipse", x: px - d / 2, y: py - d / 2, w: d, h: d, role: "node", ci: i, text: "", noPlaceholder: true, op: 0.58 });
      if (a > 0 && a < 180) rightNodes.push({ nd, i, a, px, py });
      else if (a === 0) (i % 2 === 0 ? rightNodes : leftNodes).push({ nd, i, a, px, py });
      else leftNodes.push({ nd, i, a, px, py });
    });
    const placeSide = (list: typeof leftNodes, side: "l" | "r") => {
      if (!list.length) return;
      const cardW = Math.max(92, W / 2 - R0 - 20);
      const cardH = Math.min(54, (H - 16 - Math.max(0, list.length - 1) * 10) / list.length);
      const y0 = (H - (list.length * cardH + (list.length - 1) * 10)) / 2;
      const sorted = [...list].sort((a, b) => a.py - b.py);
      sorted.forEach((it, idx) => {
        const [ex, ey] = polar(it.px, it.py, d * 0.36, it.a);
        const cyCard = y0 + idx * (cardH + 10) + cardH / 2;
        const xCard = side === "r" ? W - cardW - 4 : 4;
        out.push(LINE([[ex, ey], [side === "r" ? xCard - 8 : xCard + cardW + 8, cyCard], [side === "r" ? xCard : xCard + cardW, cyCard]], it.i, { lineW: 1.5, op: 0.65 }));
        out.push({ nid: it.nd.id, kind: "round", x: xCard, y: y0 + idx * (cardH + 10), w: cardW, h: cardH, role: "child", ci: it.i, text: it.nd.text, ta: side === "r" ? "l" : "r" });
      });
    };
    placeSide(leftNodes, "l");
    placeSide(rightNodes, "r");
    return out;
  }
  const R0 = Math.min(W, H) / 2, d = R0 * (n === 3 ? 1.08 : 0.9), R = R0 - d / 2;
  nodes.forEach((nd, i) => {
    const a = (i * 360) / n;
    const [px, py] = polar(cx, cy, R * 0.68, a);
    const [tx, ty] = polar(cx, cy, R * 0.98, a);
    const tw = d * 0.56, th = d * 0.38;
    out.push({ nid: nd.id, kind: "ellipse", x: px - d / 2, y: py - d / 2, w: d, h: d, role: "node", ci: i, text: nd.text, op: 0.6, tb: [tx - tw / 2, ty - th / 2, tw, th] });
  });
  return out;
};
const target: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, D = Math.min(H * 0.92, W * 0.50), out: Shp[] = [], cx = D / 2 + 12, cy = H / 2;
  for (let i = 0; i < n; i++) { const d = D * (1 - i / n), x = cx - d / 2, y = cy + D / 2 - d; out.push({ nid: nodes[i].id, kind: "ellipse", x, y, w: d, h: d, role: "node", ci: i, noText: true, text: "" }); }
  const lh = Math.min((H - 16) / n, 54);
  const yStart = (H - n * lh) / 2;
  nodes.forEach((nd, i) => {
    const d = D * (1 - i / n), ty = cy + D / 2 - d + Math.min(d / 2, (D / n) * 0.52);
    const ly = yStart + i * lh + lh / 2;
    const lx0 = cx + D / 2 + 22;
    out.push(LINE([[cx, ty], [lx0 - 10, ty], [lx0 - 10, ly], [lx0, ly]], i, { lineW: 1.5, op: 0.72 }));
    out.push({ kind: "ellipse", x: cx - 5, y: ty - 5, w: 10, h: 10, role: "accent", ci: i, noText: true, arrow: true });
    out.push({ nid: nd.id, kind: "rect", x: lx0 + 4, y: ly - lh / 2 + 2, w: Math.max(24, W - lx0 - 10), h: Math.max(16, lh - 4), role: "label", ci: i, text: nd.text, ta: "l", va: "m" });
  });
  return out;
};

/* ================= MATRIX ================= */
const matrix = (kind: "basic" | "titled" | "grid" | "cycle"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const out: Shp[] = [], q = kind === "titled" ? nodes.slice(1, 5) : nodes.slice(0, 4);
  const cells = [[0, 0], [1, 0], [0, 1], [1, 1]];
  if (kind === "titled") {
    const th = q.length ? H * 0.19 : Math.min(H * 0.36, 120), g = 8;
    if (!q.length) {
      if (nodes[0]) out.push(N(nodes[0], "round", 0, (H - th) / 2, W, th, 4, { bullets: undefined }));
      return out;
    }
    const qRows = q.length <= 2 ? 1 : 2, qCols = q.length === 1 ? 1 : 2;
    const availH = H - th - g, w = (W - (qCols - 1) * g) / qCols, h = (availH - (qRows - 1) * g) / qRows, y0 = th + g;
    if (nodes[0]) out.push(N(nodes[0], "round", 0, 0, W, th, 4, { bullets: undefined }));
    q.forEach((nd, i) => out.push(NB(nd, "rect", cells[i][0] * (w + g), y0 + cells[i][1] * (h + g), w, h, i)));
    return out;
  }
  if (kind === "cycle") {
    if (q.length === 1) {
      const w = Math.min(W * 0.62, 280), h = Math.min(H * 0.48, 150);
      return [NB(q[0], "round", (W - w) / 2, (H - h) / 2, w, h, 0)];
    }
    if (q.length === 2) {
      const gap = 36, w = Math.min((W - gap) / 2, 240), h = Math.min(H * 0.48, 150), x0 = (W - (2 * w + gap)) / 2;
      out.push(NB(q[0], "round", x0, (H - h) / 2, w, h, 0));
      out.push(NB(q[1], "round", x0 + w + gap, (H - h) / 2, w, h, 1));
      out.push(C("rightArrow", x0 + w + 6, H / 2 - 12, gap - 12, 10, 0));
      out.push(C("leftArrow", x0 + w + 6, H / 2 + 2, gap - 12, 10, 1));
      return out;
    }
    const ringR = Math.max(18, Math.min(W, H) * 0.145);
    const th = Math.max(8, Math.min(16, ringR * 0.34));
    const gap = Math.min(Math.min(W, H) * 0.56, ringR * 2 + th * 1.5 + 14);
    const gapX = gap, gapY = gap;
    const w = Math.max(40, (W - gapX) / 2), h = Math.max(32, (H - gapY) / 2);
    q.forEach((nd, i) => out.push(NB(nd, "round", cells[i][0] * (w + gapX), cells[i][1] * (h + gapY), w, h, i)));
    const cx = W / 2, cy = H / 2;
    const arcs: [number, number][] = q.length === 3
      ? [[325, 395], [60, 205], [240, 305]] // bridge occupied quadrants (TL->TR->BL->TL)
      : [[325, 395], [55, 125], [145, 215], [235, 305]];
    arcs.forEach(([a0, a1], i) => {
      const d = ringArrow(cx, cy, ringR, th, a0, a1);
      if (d) out.push({ kind: "path", x: 0, y: 0, w: W, h: H, d, role: "conn", ci: i % q.length, noText: true, arrow: true });
    });
    const hub = ringR * 0.52;
    out.push({ kind: "ellipse", x: cx - hub, y: cy - hub, w: hub * 2, h: hub * 2, role: "accent", ci: 0, noText: true, arrow: true });
    return out;
  }
  const g = kind === "grid" ? 0 : 8;
  const cols = q.length <= 1 ? 1 : 2, rows = q.length <= 2 ? 1 : 2;
  const w = Math.min((W - (cols - 1) * g) / cols, ((H - (rows - 1) * g) / rows) / 0.7);
  const h = Math.min(w * 0.7, (H - (rows - 1) * g) / rows);
  const x0 = (W - (cols * w + (cols - 1) * g)) / 2, y0 = (H - (rows * h + (rows - 1) * g)) / 2;
  q.forEach((nd, i) => out.push(NB(nd, "rect", x0 + cells[i][0] * (w + g), y0 + cells[i][1] * (h + g), w, h, i, kind === "grid" ? { role: "child" } : {})));
  if (kind === "grid") {
    if (cols > 1) out.push(LINE([[W / 2, y0], [W / 2, y0 + rows * h]], 0, { lineW: 3 } as Partial<Shp>));
    if (rows > 1) out.push(LINE([[x0, H / 2], [x0 + cols * w, H / 2]], 0));
  }
  return out;
};

/* ================= PYRAMID ================= */
const pyramid = (kind: "basic" | "inv" | "seg" | "list"): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length, out: Shp[] = [], g = 3, rh = (H - (n - 1) * g) / n;
  if (kind === "list") {
    nodes.forEach((nd, i) => { const w = W * (0.35 + (0.65 * (i + 1)) / n), y = i * (rh + g); out.push(NB(nd, "rect", (W - w) / 2, y, w, rh, i)); });
    return out;
  }
  if (kind === "seg") {
    const pw = Math.min(W * 0.50, H * 1.16), pcx = 10 + pw / 2;
    const unitW = pw / n, gapS = 2, tierH = (H - (n - 1) * gapS - 8) / n, topY = 4;
    nodes.forEach((nd, i) => {
      const y0 = topY + i * (tierH + gapS), y1 = y0 + tierH;
      const topHalf = (i * unitW) / 2, botHalf = ((i + 1) * unitW) / 2;
      const cnt = 2 * i + 1;
      for (let k = 0; k < cnt; k++) {
        const up = k % 2 === 0;
        const j = Math.floor(k / 2);
        const tri: [number, number][] = up
          ? [[pcx - topHalf + j * unitW, y0], [pcx - botHalf + (j + 1) * unitW, y1], [pcx - botHalf + j * unitW, y1]]
          : [[pcx - topHalf + j * unitW, y0], [pcx - topHalf + (j + 1) * unitW, y0], [pcx - botHalf + (j + 1) * unitW, y1]];
        out.push({ kind: "poly", ...ptsBox(tri), pts: tri, role: "node", ci: i, noText: true, arrow: true });
      }
      const lx = pcx + botHalf + 10, tx = pcx + pw / 2 + 16;
      out.push(LINE([[lx - 4, (y0 + y1) / 2], [tx - 4, (y0 + y1) / 2]], i, { lineW: 1.5, op: 0.55 }));
      out.push({ nid: nd.id, kind: "rect", x: tx, y: y0, w: Math.max(24, W - tx - 6), h: tierH, role: "label", ci: i, text: nd.text, ta: "l", va: "m" });
    });
    return out;
  }
  // Use a subtle truncated apex plateau so the narrowest slice can still hold readable text (>= 9px) without vertical overflow.
  const minTopW = W * 0.22;
  const bw = (y: number) => (kind === "inv" ? minTopW + (1 - y / H) * (W - minTopW) : minTopW + (y / H) * (W - minTopW));
  nodes.forEach((nd, i) => {
    const y0 = i * (rh + g), y1 = y0 + rh, w0 = bw(y0), w1 = bw(y1), cx = W / 2;
    const pts: [number, number][] = [[cx - w0 / 2, y0], [cx + w0 / 2, y0], [cx + w1 / 2, y1], [cx - w1 / 2, y1]];
    const tw = Math.max(Math.min(w0, w1) * 0.9, (w0 + w1) * 0.5 * 0.84);
    out.push(N(nd, "poly", cx - Math.max(w0, w1) / 2, y0, Math.max(w0, w1), rh, i, { pts, tb: [cx - tw / 2, y0 + Math.max(2, rh * 0.06), tw, Math.max(14, rh * 0.88)], bullets: undefined }));
  });
  return out;
};

/* ================= PICTURE ================= */
const picAccent: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, cols = n > 6 ? 2 : 1, rows = Math.ceil(n / cols);
  const cg = 12, rg = 8, cw = (W - (cols - 1) * cg) / cols;
  const h = Math.min((H - (rows - 1) * rg) / rows, 84), y0 = (H - (rows * h + (rows - 1) * rg)) / 2, out: Shp[] = [];
  const d = Math.max(20, Math.min(h, cw * 0.28));
  nodes.forEach((nd, i) => {
    const col = Math.floor(i / rows), row = i % rows, x = col * (cw + cg), y = y0 + row * (h + rg);
    out.push({ nid: nd.id, kind: "ellipse", x, y: y + (h - d) / 2, w: d, h: d, role: "accent", ci: i, pic: true, noText: true });
    out.push(N(nd, "round", x + d + 6, y + 1, cw - d - 6, h - 2, i, { bullets: bulletsOf(nd), ta: "l" }));
  });
  return out;
};
const picCaption = (circle: boolean): LayoutDef["build"] => ({ nodes, W, H }) => {
  const n = nodes.length, rows = n > 5 ? 2 : 1, cols = Math.ceil(n / rows);
  const g = 10, rg = 10, w = (W - (cols - 1) * g) / cols, bandH = (H - (rows - 1) * rg) / rows;
  const capH = Math.max(48, Math.min(72, bandH * (rows === 1 ? 0.30 : 0.48)));
  const maxPh = Math.max(28, bandH - capH - 6);
  const pw = circle ? Math.min(w * 0.86, maxPh) : w, ph = circle ? pw : Math.min(maxPh, w * 0.72), out: Shp[] = [];
  nodes.forEach((nd, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const rx = (W - (inRow * w + (inRow - 1) * g)) / 2 + c * (w + g);
    const x = rx + (w - pw) / 2, y = r * (bandH + rg) + (bandH - ph - capH - 6) / 2;
    out.push({ nid: nd.id, kind: circle ? "ellipse" : "rect", x, y, w: pw, h: ph, role: "accent", ci: i, pic: true, noText: true });
    out.push(N(nd, "rect", rx, y + ph + 6, w, capH, i, { role: "label", bullets: undefined }));
  });
  return out;
};
const picBend: LayoutDef["build"] = ({ nodes, W, H }) => {
  const n = nodes.length, gp = gridPos(n, W, H, 1.05, 0.1);
  const out: Shp[] = [];
  const centers: { x: number; y: number; r: number; c: number }[] = [];
  const ordered = gp.cells.map((p, i) => {
    const row = Math.floor(i / gp.cols), colInRow = i % gp.cols;
    const revCol = row % 2 === 1 ? Math.min(gp.cols, n - row * gp.cols) - 1 - colInRow : colInRow;
    const target = gp.cells[row * gp.cols + revCol] ?? p;
    const d = Math.min(target.h * 0.44, target.w * 0.56);
    const ox = target.x, oy = target.y;
    const capH = Math.min(Math.max(36, target.h - d - 6), 68);
    const contentH = d + 6 + capH;
    const baseY = oy + Math.max(0, (target.h - contentH) / 2);
    centers.push({ x: ox + target.w / 2, y: baseY + d / 2, r: row, c: revCol });
    return { nd: nodes[i], i, ox, baseY, w: target.w, d, capH };
  });
  if (centers.length > 1) {
    out.push(LINE(centers.map((pt) => [pt.x, pt.y] as [number, number]), 0, { lineW: 4, op: 0.28 }));
  }
  for (const it of ordered) {
    out.push({ nid: it.nd.id, kind: "ellipse", x: it.ox + (it.w - it.d) / 2, y: it.baseY, w: it.d, h: it.d, role: "accent", ci: it.i, pic: true, noText: true });
    out.push(N(it.nd, "rect", it.ox, it.baseY + it.d + 6, it.w, it.capH, it.i, { role: "label", bullets: undefined, tb: [it.ox + 2, it.baseY + it.d + 8, Math.max(12, it.w - 4), Math.max(16, it.capH - 4)] }));
  }
  return out;
};
const picCallout: LayoutDef["build"] = ({ nodes, W, H }) => {
  const { c, around } = radialItems(nodes), n = around.length, colW = W * 0.38, D = Math.min(H * 0.72, colW * 0.92), out: Shp[] = [];
  const capH = Math.max(28, Math.min(52, H - D - 14)), topY = (H - D - 8 - capH) / 2;
  const xOff = n === 0 ? (W - colW) / 2 : 0;
  const cx = xOff + colW / 2, cy = topY + D / 2;
  const h = Math.min((H - (n - 1) * 6) / Math.max(1, n), 60), yStart = (H - (n * h + (n - 1) * 6)) / 2;
  around.forEach((_, i) => {
    const ty = yStart + i * (h + 6) + h / 2;
    const dx = colW + 14 - cx, dy = ty - cy, len = Math.max(1, Math.hypot(dx, dy));
    out.push(LINE([[cx + (dx / len) * (D / 2 + 2), cy + (dy / len) * (D / 2 + 2)], [colW + 14, ty]], i + 1, { lineW: 1.5, op: 0.6 }));
  });
  out.push({ nid: c.id, kind: "ellipse", x: xOff + (colW - D) / 2, y: topY, w: D, h: D, role: "accent", ci: 0, pic: true, noText: true });
  out.push(N(c, "round", xOff + 4, topY + D + 8, colW - 8, capH, 0, { bullets: undefined }));
  around.forEach((nd, i) => out.push(N(nd, "round", colW + 14, yStart + i * (h + 6), W - colW - 14, h, i + 1, { ta: "l" })));
  return out;
};

/* ================= CATALOGUE ================= */
const S = (n: number, c = 0): { t: string; c?: string[] }[] => Array.from({ length: n }, () => ({ t: "", c: c ? Array(c).fill("") : undefined }));
const L = (id: string, name: string, cat: Cat, desc: string, sample: LayoutDef["sample"], build: LayoutDef["build"], o: Partial<LayoutDef> = {}): LayoutDef => ({ id, name, cat, desc, sample, build, min: 1, max: 99, depth: 2, ...o });

export const LAYOUTS: LayoutDef[] = [
  // ---- list
  L("default", "Простой блочный список", "list", "Используется для отображения несгруппированной или нечастной информации. Размер блоков и текста подстраивается автоматически.", S(5), blockList("rect", 0.6), { wordId: "default", depth: 1 }),
  L("hList1", "Горизонтальный маркированный список", "list", "Для отображения нескольких групп информации. Заголовки сверху, подпункты — маркированным списком.", S(3, 2), hBulletList, { wordId: "hList1" }),
  L("vList2", "Вертикальный маркированный список", "list", "Для отображения групп информации или шагов процесса с подпунктами, расположенными под заголовками.", S(2, 2), vBulletList, { wordId: "vList2" }),
  L("vList5", "Вертикальный блочный список", "list", "Для группированных или связанных данных. Крупный блок слева, подпункты справа.", S(2, 2), vBlockList, { wordId: "vList5" }),
  L("list1", "Вертикальный список с рамками", "list", "Для групп информации с подпунктами. Заголовок накладывается на рамку с подпунктами.", S(3, 2), vBoxList, { wordId: "list1" }),
  L("lProcess2", "Сгруппированный список", "list", "Для отображения групп информации и подпунктов; уровни разделены цветом.", S(2, 3), groupedList, { wordId: "lProcess2" }),
  L("LinedList", "Список с линиями", "list", "Для крупных объёмов текста с иерархией; горизонтальные линии разделяют группы.", S(3, 2), linedList, { wordId: "LinedList" }),
  L("tableList", "Табличный список", "list", "Для отображения групп связанной информации в виде таблицы.", S(3, 3), colTable(false), {}),
  L("stackedList", "Составной список", "list", "Для групп информации с родительским заголовком сверху и соединёнными отступом подпунктами под ним.", S(3, 2), colTable(true), {}),
  L("chevron2", "Вертикальный список шевронов", "list", "Для шагов процесса с подпунктами. Шевроны указывают направление.", S(3, 2), vChevronList, { wordId: "chevron2" }),
  L("sqAccent", "Список с квадратным акцентом", "list", "Для информации без иерархии; цветной квадрат выделяет каждый элемент.", S(4), sqAccent, {}),
  L("trapList", "Список с трапециями", "list", "Для групп информации с заголовками в трапециях и подпунктами под ними.", S(3, 2), trapList, {}),
  L("vCurved", "Вертикальный изогнутый список", "list", "Для последовательного списка элементов с номерами по изогнутой линии.", S(4), vCurved, { depth: 1 }),
  // ---- process
  L("process1", "Простой процесс", "process", "Для отображения последовательности шагов. Подходит для небольшого объёма текста.", S(3), basicProcess, { wordId: "process1" }),
  L("process2", "Вертикальный процесс", "process", "Для отображения последовательности шагов сверху вниз.", S(3), vProcess, { wordId: "process2" }),
  L("altFlow", "Чередующийся поток", "process", "Для шагов процесса с чередованием положения блоков (до 5 шагов).", S(3), altFlow, { max: 5 }),
  L("chevron1", "Простой процесс из шевронов", "process", "Для шагов процесса или этапов проекта; подпункты — под шевронами.", S(3, 2), chevronProc("chev"), { wordId: "chevron1", max: 6 }),
  L("closedChevron", "Замкнутый процесс из шевронов", "process", "Для шагов процесса, где первый шаг выделен пятиугольником.", S(3), chevronProc("closed"), { max: 6 }),
  L("hProcess9", "Непрерывный блочный процесс", "process", "Для непрерывной последовательности. Блоки расположены поверх стрелки.", S(3), blockProcess, { wordId: "hProcess9", depth: 1, max: 6 }),
  L("incArrows", "Процесс из возрастающих стрелок", "process", "Для процесса, где значимость или размер шагов возрастает.", S(3), incArrows, { depth: 1, max: 6 }),
  L("contArrow", "Непрерывный стрелочный процесс", "process", "Для последовательных или связанных шагов вдоль стрелки.", S(3, 2), contArrow, { max: 6 }),
  L("procArrows", "Процесс со стрелками", "process", "Для отображения последовательных шагов в виде стрелок.", S(3), procArrows, { max: 6 }),
  L("timeline", "Простая шкала времени", "process", "Для хронологии событий вдоль линии со стрелкой.", S(4, 1), timeline(false), { wordId: "hProcess11", max: 8 }),
  L("timelineCircle", "Шкала времени с круглыми акцентами", "process", "Для хронологии с выносками, чередующимися над и под линией.", S(4), timeline(true), { max: 8 }),
  L("stepUp", "Восходящий процесс", "process", "Для шагов, ведущих вверх к цели (до 5 шагов).", S(3), steps(true), { wordId: "StepUpProcess", depth: 1, max: 5 }),
  L("stepDown", "Нисходящий процесс", "process", "Для шагов, ведущих вниз (до 5 шагов).", S(3), steps(false), { depth: 1, max: 5 }),
  L("snake1", "Простой изогнутый процесс", "process", "Для длинной последовательности шагов, переносимых на следующую строку.", S(6), snake(false), {}),
  L("snake2", "Повторяющийся изогнутый процесс", "process", "Для длинных процессов; шаги в кругах с переносом строк.", S(6), snake(true), {}),
  L("equation1", "Простое уравнение", "process", "Для отображения слагаемых, приводящих к результату (2–4 элемента).", S(3), equation(false), { depth: 1, min: 2, max: 4 }),
  L("equationV", "Вертикальное уравнение", "process", "Для вертикального отображения слагаемых и результата (2–4 элемента).", S(3), equation(true), { depth: 1, min: 2, max: 4 }),
  // ---- cycle
  L("cycle2", "Простой цикл", "cycle", "Для отображения непрерывного процесса (до 8 шагов).", S(5), cycleBuild("basic"), { wordId: "cycle2", depth: 1, max: 8 }),
  L("cycleBlock", "Блочный цикл", "cycle", "Для непрерывного процесса, шаги в блоках (до 8 шагов).", S(5), cycleBuild("block"), { depth: 1, max: 8 }),
  L("cycleNon", "Ненаправленный цикл", "cycle", "Для связанных элементов без направления (до 8 элементов).", S(5), cycleBuild("nondir"), { depth: 1, max: 8 }),
  L("cycleCont", "Непрерывный цикл", "cycle", "Для непрерывного процесса, стрелки образуют кольцо (до 8 шагов).", S(5), cycleBuild("cont"), { depth: 1, max: 8 }),
  L("cycleMulti", "Разнонаправленный цикл", "cycle", "Для связей в обоих направлениях между этапами (до 8 шагов).", S(5), cycleBuild("multi"), { depth: 1, max: 8 }),
  L("cycleSeg", "Сегментированный цикл", "cycle", "Для частей целого, образующих цикл (до 7 сегментов).", S(3), segCycle, { depth: 1, max: 7 }),
  L("pie", "Составная круговая диаграмма", "cycle", "Для равных частей целого (не количественная диаграмма без числовых значений).", S(4), pie, { depth: 1, max: 7 }),
  L("radial1", "Простая радиальная", "cycle", "Для связи до 8 элементов с центральной идеей (первый элемент — центр).", S(1, 4).map((x) => ({ ...x, c: ["", "", "", ""] })), radial("basic"), { wordId: "radial1", min: 1, max: 9 }),
  L("radialDiv", "Расходящаяся радиальная", "cycle", "Для до 8 элементов, расходящихся от центральной идеи.", [{ t: "", c: ["", "", "", ""] }], radial("diverge"), { max: 9 }),
  L("radialVenn", "Радиальная диаграмма Венна", "cycle", "Для пересечения до 6 элементов с центральной идеей.", [{ t: "", c: ["", "", "", ""] }], radial("venn"), { max: 7 }),
  // ---- hierarchy
  L("orgChart1", "Организационная диаграмма", "hierarchy", "Для отображения иерархических отношений сверху вниз.", [{ t: "", c: ["", ""] }], treeBuild("org", false), { asst: true, wordId: "orgChart1", depth: 3 }),
  L("hierarchy1", "Иерархия", "hierarchy", "Для многоуровневой иерархии со скруглёнными блоками.", [{ t: "", c: ["", ""] }], treeBuild("hier", false), { wordId: "hierarchy1", depth: 3 }),
  L("orgNameTitle", "Организационная диаграмма с должностями", "hierarchy", "Для иерархии с именем и должностью в каждом блоке (должность — вторая строка).", [{ t: "", c: ["", ""] }], treeBuild("nameTitle", false), { asst: true, depth: 3 }),
  L("orgHalf", "Организационная диаграмма с полукругами", "hierarchy", "Для иерархии, где блоки отмечены полукруглым акцентом.", [{ t: "", c: ["", ""] }], treeBuild("half", false), { asst: true, depth: 3 }),
  L("hierPic", "Иерархия с круглыми рисунками", "hierarchy", "Для иерархии с рисунками людей или объектов (при отсутствии фото — инициалы).", [{ t: "", c: ["", ""] }], treeBuild("picCircle", false, true, 2), { asst: true, depth: 2 }),
  L("hierLabeled", "Иерархия с подписями уровней", "hierarchy", "Для иерархии, где уровни выделены цветными полосами.", [{ t: "", c: ["", ""] }], treeBuild("labeled", false, false), { depth: 3 }),
  L("hierH", "Горизонтальная иерархия", "hierarchy", "Для иерархии слева направо.", [{ t: "", c: ["", ""] }], treeBuild("hier", true), { wordId: "hierarchy2", depth: 3 }),
  L("hierHOrg", "Горизонтальная организационная диаграмма", "hierarchy", "Для организационной структуры слева направо.", [{ t: "", c: ["", ""] }], treeBuild("org", true), { asst: true, depth: 3 }),
  L("hierHLab", "Горизонтальная иерархия с подписями", "hierarchy", "Для иерархии слева направо с выделенными уровнями.", [{ t: "", c: ["", ""] }], treeBuild("labeled", true), { depth: 3 }),
  L("hierMulti", "Горизонтальная многоуровневая иерархия", "hierarchy", "Для отображения уровней дерева слева направо со связями и заголовками.", [{ t: "", c: ["", ""] }], hierLevels, { depth: 3 }),
  // ---- relationship
  L("balance1", "Баланс", "relationship", "Для сравнения или противопоставления двух идей; подпункты — на чашах весов.", S(2, 2), balance, { wordId: "balance1", max: 2, min: 2 }),
  L("funnel1", "Воронка", "relationship", "Для отображения того, как элементы объединяются в результат (последний элемент).", S(4), funnel, { wordId: "funnel1", depth: 1, max: 5, min: 2 }),
  L("gear1", "Шестерёнки", "relationship", "Для отображения взаимосвязанных идей. Не более трёх шестерёнок.", S(3), gears, { wordId: "gear1", depth: 1, max: 3 }),
  L("arrOpp", "Противоположные стрелки", "relationship", "Для двух противоположных идей.", S(2), arrowsRel("opposing"), { max: 2, min: 2 }),
  L("arrConv", "Сходящиеся стрелки", "relationship", "Для идей, сходящихся к центральной (последний элемент).", S(4), arrowsRel("conv"), { depth: 1, min: 2, max: 8 }),
  L("arrDiv", "Расходящиеся стрелки", "relationship", "Для идей, расходящихся от центральной (первый элемент).", S(4), arrowsRel("div"), { depth: 1, min: 2, max: 8 }),
  L("arrCounter", "Стрелки противовеса", "relationship", "Для двух противодействующих сил или идей.", S(2), arrowsRel("counter"), { max: 2, min: 2 }),
  L("venn1", "Простая диаграмма Венна", "relationship", "Для пересечения областей идей (до 5 множеств).", S(3), venn("basic"), { wordId: "venn1", depth: 1, max: 5 }),
  L("vennLinear", "Линейная диаграмма Венна", "relationship", "Для последовательных перекрывающихся идей (до 5 множеств).", S(3), venn("linear"), { depth: 1, max: 5 }),
  L("vennStacked", "Вложенные круги (составной Венн)", "relationship", "Для вложенных идей, где каждая следующая содержится в предыдущей (до 5 уровней).", S(3), venn("stacked"), { depth: 1, max: 5 }),
  L("target1", "Простая мишень", "relationship", "Для идей, вложенных друг в друга по уровню детализации.", S(3), target, { depth: 1, max: 6 }),
  L("radialConv", "Сходящаяся радиальная", "relationship", "Для элементов, сходящихся к центральной идее.", [{ t: "", c: ["", "", "", ""] }], radial("conv"), { max: 9 }),
  // ---- matrix
  L("matrix3", "Простая матрица", "matrix", "Для связи четырёх частей с целым. Не более четырёх блоков.", S(4), matrix("basic"), { wordId: "matrix3", max: 4 }),
  L("matrix1", "Матрица с заголовком", "matrix", "Для четырёх квадрантов вокруг центральной идеи (первый элемент — заголовок).", S(5), matrix("titled"), { wordId: "matrix1", max: 5, depth: 1 }),
  L("matrix2", "Сетка", "matrix", "Для связи четырёх квадрантов, разделённых осями.", S(4), matrix("grid"), { max: 4 }),
  L("matrixCycle", "Циклическая матрица", "matrix", "Для связи четырёх частей вокруг центра.", S(4), matrix("cycle"), { max: 4, depth: 1 }),
  // ---- pyramid
  L("pyramid1", "Простая пирамида", "pyramid", "Для отображения пропорциональных или иерархических отношений «снизу вверх».", S(3), pyramid("basic"), { wordId: "pyramid1", depth: 1, max: 8 }),
  L("pyramidInv", "Перевёрнутая пирамида", "pyramid", "Для отображения отношений «сверху вниз» с сужением к вершине.", S(3), pyramid("inv"), { depth: 1, max: 8 }),
  L("pyramidSeg", "Сегментированная пирамида", "pyramid", "Для пирамиды из сегментов с подписями справа.", S(3), pyramid("seg"), { depth: 1, max: 6 }),
  L("pyramidList", "Список-пирамида", "pyramid", "Для иерархического списка с растущими уровнями.", S(4), pyramid("list"), { depth: 1, max: 8 }),
  // ---- picture
  L("picAccent", "Список с акцентными рисунками", "picture", "Для текста с сопровождающими рисунками в кругах.", S(3), picAccent, { depth: 1, max: 8 }),
  L("picCaption", "Рисунки с подписями", "picture", "Для набора рисунков с подписью под каждым.", S(3), picCaption(false), { depth: 1, max: 8 }),
  L("picCaptionCircle", "Круглые рисунки с подписями", "picture", "Для набора круглых рисунков с подписями.", S(3), picCaption(true), { depth: 1, max: 8 }),
  L("picBend", "Изогнутый список с рисунками", "picture", "Для рисунков с подписями, переносимых на новую строку.", S(6), picBend, { depth: 1, max: 8 }),
  L("picCallout", "Круглый рисунок с выносками", "picture", "Для центрального рисунка и связанных пунктов (первый элемент — рисунок).", [{ t: "", c: ["", "", ""] }], picCallout, { max: 9 }),
];
/** Safe migration table for deprecated / merged layout IDs so older documents never lose data. */
export const LAYOUT_ALIASES: Record<string, string> = {
  cycle1: "cycle2",
  circleRel: "radial1",
  picTitled: "picCaption",
};
export const migrateLayoutId = (id: string) => LAYOUT_ALIASES[id] ?? id;
export const layoutById = (id: string) => { const m = migrateLayoutId(id); return LAYOUTS.find((l) => l.id === m) ?? LAYOUTS[0]; };
export const layoutByWordId = (w: string) => LAYOUTS.find((l) => l.wordId === w);
/** Explicit per-layout capability matrix (drives Add Bullet, Add Assistant, Picture picker, and layout-switch warnings). */
const BULLET_INSIDE_IDS = new Set([
  "process1", "process2", "altFlow", "snake1", "snake2", "cycle2", "cycleBlock", "balance1", "arrOpp", "arrCounter", "matrix3", "matrix2", "pyramidList",
]);
const BULLET_ADJACENT_IDS = new Set([
  "hList1", "vList2", "vList5", "list1", "lProcess2", "LinedList", "tableList", "stackedList", "chevron2", "sqAccent", "trapList",
  "chevron1", "closedChevron", "contArrow", "procArrows", "timeline", "timelineCircle", "radial1", "radialDiv", "radialVenn", "circleRel", "radialConv", "picCallout",
]);
export function layoutCapabilities(L: LayoutDef): LayoutCapabilities {
  const supportsImages = L.supportsImages ?? (L.cat === "picture" || L.id === "hierPic");
  let bulletMode: BulletMode = L.bulletMode ?? "none";
  if (!L.bulletMode && L.depth > 1 && L.cat !== "hierarchy") {
    if (BULLET_ADJACENT_IDS.has(L.id)) bulletMode = "adjacent";
    else if (BULLET_INSIDE_IDS.has(L.id)) bulletMode = "inside";
  }
  return {
    bulletMode,
    supportsBullets: bulletMode !== "none",
    supportsImages,
    supportsAssistant: !!L.asst,
    origin: L.wordId ? "word-mapped" : "custom-auraword",
    maxRoot: L.max,
    minRoot: L.min,
    maxDepth: L.depth,
  };
}
export const sampleNodes = (l: LayoutDef, text = ""): SANode[] => l.sample.map((s) => mkNode(text ? text : s.t, (s.c ?? []).map((c) => mkNode(c))));
/** nodes actually drawn by a layout; extra level-1 nodes beyond `max` stay in the model but are not drawn (as in Word) */
export const visibleNodes = (l: LayoutDef, nodes: SANode[]) => nodes.slice(0, l.max);
export const layoutCount = () => LAYOUTS.length;
