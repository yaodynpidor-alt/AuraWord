/* SmartArt data model, outline operations, colour schemes, SmartArt styles, WordArt styles.
 * Pure TypeScript (no DOM) so that it can be unit-tested in Node. */

export type ArrowEnd = "none" | "triangle" | "open" | "oval" | "diamond";
export interface GradStop { offset: number; color: string; alpha?: number }
export interface PatternSpec { kind: "hatch" | "diag" | "cross" | "dots" | "grid"; fg: string; bg?: string }
export interface ImgSpec { scale?: number; cropX?: number; cropY?: number; posX?: number; posY?: number; border?: string; borderW?: number; bg?: string }
export interface GeomOverride { dx?: number; dy?: number; dw?: number; dh?: number; rot?: number; z?: number; pad?: number }
export interface ConnStyle { line?: string | null; lineW?: number; dash?: string; headEnd?: ArrowEnd; tailEnd?: ArrowEnd; alpha?: number }
export interface FxSpec {
  shadow?: "outer" | "inner";
  shadowBlur?: number; shadowDist?: number; shadowAngle?: number; shadowColor?: string; shadowAlpha?: number;
  glow?: string; glowSize?: number; glowAlpha?: number;
  soft?: number;
  bevel?: "soft" | "hard";
  reflection?: boolean; reflAlpha?: number;
  rotX?: number; rotY?: number; rotZ?: number; depth?: number; persp?: number;
}
export interface TextSpec {
  color?: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean;
  size?: number; font?: string; wa?: string; outline?: string;
  ta?: "l" | "c" | "r"; va?: "t" | "m" | "b";
  lh?: number; spaceAfter?: number; indent?: number;
  list?: "none" | "bullet" | "number";
  dir?: "horz" | "vert";
  shadow?: boolean; glow?: string; grad?: [string, string];
}
export interface GradSpec { a: string; b: string; angle: number; type?: "linear" | "radial"; stops?: GradStop[] }
export interface SANode {
  id: string;
  text: string;
  children: SANode[];
  fill?: string | null; // null = "no fill"
  alpha?: number; // fill opacity 0..1 (Word: fill transparency = 1 - alpha)
  grad?: GradSpec; // linear or radial gradient fill (2+ stops, overrides `fill` colour)
  pattern?: PatternSpec; // SVG/DrawingML pattern fill
  line?: string | null;
  lineAlpha?: number; // stroke opacity 0..1
  lineW?: number;
  dash?: string;
  headEnd?: ArrowEnd;
  tailEnd?: ArrowEnd;
  fx?: FxSpec;
  tx?: TextSpec;
  img?: string;
  imgSpec?: ImgSpec;
  geom?: GeomOverride;
  shape?: string; // "Change shape"
  asst?: boolean; // org-chart assistant (dgm:pt type="asst"): drawn beside the parent's stem, between the parent and its regular children
}
export interface SAImportedMedia {
  relId: string;
  target: string;
  type: string;
  ext: string;
  ct: string;
  b64: string;
}
export interface SAImported {
  /** original package parts of a DOCX made by Word, kept verbatim for re-export */
  data?: string; layout?: string; colors?: string; quickStyle?: string; drawing?: string;
  drawingRels?: string;
  drawingMedia?: SAImportedMedia[];
  layoutId?: string; colorsId?: string; styleId?: string;
  sig?: string;
}
export interface SAModel {
  v: 1;
  uid: string;
  layout: string;
  colors: string;
  style: string;
  rtl: boolean;
  w: number;
  h: number;
  wrap: string;
  alt?: string;
  rot?: number;
  nodes: SANode[];
  connStyle?: ConnStyle;
  preserveGeom?: boolean;
  imp?: SAImported;
  warn?: string;
}

let _id = 0;
export const nid = () => "n" + Date.now().toString(36) + (++_id).toString(36);
export const uid = () => Math.random().toString(36).slice(2, 8);
export const mkNode = (text = "", children: SANode[] = []): SANode => ({ id: nid(), text, children });

/* ---------------- outline (flat) view ---------------- */
export interface FlatItem { node: SANode; level: number; parentId: string | null; idx: number }
/** Raw tree-order flattening (used by layout/structure mutations). */
export function flatten(nodes: SANode[]): FlatItem[] {
  const out: FlatItem[] = [];
  const walk = (list: SANode[], level: number, parent: string | null) => list.forEach((n, i) => { out.push({ node: n, level, parentId: parent, idx: i }); walk(n.children, level + 1, n.id); });
  walk(nodes, 1, null);
  return out;
}
/**
 * Word Text Pane outline order: regular children appear first, assistant shapes (asst: true)
 * appear AFTER regular siblings in the Text Pane even though visually rendered above them.
 */
export function outlineRows(nodes: SANode[]): FlatItem[] {
  const out: FlatItem[] = [];
  const walk = (list: SANode[], level: number, parent: string | null) => {
    const regular = list.filter((n) => !n.asst);
    const assts = list.filter((n) => !!n.asst);
    [...regular, ...assts].forEach((n, i) => {
      out.push({ node: n, level, parentId: parent, idx: i });
      walk(n.children, level + 1, n.id);
    });
  };
  walk(nodes, 1, null);
  return out;
}
export function maxDepthOf(nodes: SANode[]): number {
  let d = 0;
  const walk = (list: SANode[], lvl: number) => list.forEach((n) => { if (lvl > d) d = lvl; walk(n.children, lvl + 1); });
  walk(nodes, 1);
  return d;
}
export function countAssistants(nodes: SANode[]): number {
  let c = 0;
  const walk = (list: SANode[]) => list.forEach((n) => { if (n.asst) c++; walk(n.children); });
  walk(nodes);
  return c;
}
export function countNodes(nodes: SANode[]): number {
  let c = 0;
  const walk = (list: SANode[]) => list.forEach((n) => { c++; walk(n.children); });
  walk(nodes);
  return c;
}
type Row = { node: SANode; level: number };
const toRows = (nodes: SANode[]): Row[] => flatten(nodes).map((f) => ({ node: f.node, level: f.level }));
function fromRows(rows: Row[]): SANode[] {
  const roots: SANode[] = [];
  const stack: { n: SANode; level: number }[] = [];
  for (const r of rows) {
    const n: SANode = { ...r.node, children: [] };
    let lvl = Math.max(1, r.level);
    // a level may only be one deeper than the previous item
    const prev = stack[stack.length - 1];
    if (!prev) lvl = 1;
    else if (lvl > prev.level + 1) lvl = prev.level + 1;
    while (stack.length && stack[stack.length - 1].level >= lvl) stack.pop();
    if (stack.length) stack[stack.length - 1].n.children.push(n); else roots.push(n);
    stack.push({ n, level: lvl });
  }
  return roots;
}
const subtreeEnd = (rows: Row[], i: number) => { let j = i + 1; while (j < rows.length && rows[j].level > rows[i].level) j++; return j; };
export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** Insert `newNode` directly above `targetId`, making `targetId` (and its entire subtree) a child of `newNode`. */
function wrapAbove(list: SANode[], targetId: string, newNode: SANode): { list: SANode[]; found: boolean; blocked?: boolean } {
  let found = false;
  let blocked = false;
  const next = list.map((n) => {
    if (n.id === targetId) {
      found = true;
      if (n.asst) { blocked = true; return n; }
      return { ...newNode, children: [clone(n)] };
    }
    if (n.children.length) {
      const sub = wrapAbove(n.children, targetId, newNode);
      if (sub.found) {
        found = true;
        if (sub.blocked) blocked = true;
        return sub.blocked ? n : { ...n, children: sub.list };
      }
    }
    return n;
  });
  return { list: found && !blocked ? next : list, found, blocked };
}

/** Append an assistant child after existing regular children and assistants (Text Pane order). */
function appendAssistant(list: SANode[], parentId: string, asstNode: SANode): { list: SANode[]; found: boolean; blocked?: boolean } {
  let found = false;
  let blocked = false;
  const next = list.map((n) => {
    if (n.id === parentId) {
      found = true;
      if (n.asst) { blocked = true; return n; }
      return { ...n, children: [...n.children, asstNode] };
    }
    if (n.children.length) {
      const sub = appendAssistant(n.children, parentId, asstNode);
      if (sub.found) {
        found = true;
        if (sub.blocked) blocked = true;
        return sub.blocked ? n : { ...n, children: sub.list };
      }
    }
    return n;
  });
  return { list: found && !blocked ? next : list, found, blocked };
}

export type Mutation = { nodes: SANode[]; sel: string | null };
export const ops = {
  addShape(nodes: SANode[], sel: string | null, where: "after" | "before" | "above" | "below" = "after"): Mutation {
    const rows = toRows(nodes);
    const nn = mkNode("");
    if (!rows.length) return { nodes: [nn], sel: nn.id };
    let i = sel ? rows.findIndex((r) => r.node.id === sel) : rows.length - 1;
    if (i < 0) i = rows.length - 1;
    const lvl = rows[i].level;
    if (where === "after") {
      rows.splice(subtreeEnd(rows, i), 0, { node: nn, level: lvl });
      return { nodes: fromRows(rows), sel: nn.id };
    }
    if (where === "before") {
      rows.splice(i, 0, { node: nn, level: lvl });
      return { nodes: fromRows(rows), sel: nn.id };
    }
    if (where === "below") {
      rows.splice(subtreeEnd(rows, i), 0, { node: nn, level: lvl + 1 });
      return { nodes: fromRows(rows), sel: nn.id };
    }
    // Word "Add Shape Above": new shape takes the selected shape's place; selected shape and its entire subtree become children.
    const wrapped = wrapAbove(nodes, rows[i].node.id, nn);
    if (!wrapped.found || wrapped.blocked) return { nodes, sel };
    return { nodes: wrapped.list, sel: nn.id };
  },
  /** Word "Add Assistant": appended after regular siblings in structural/Text Pane order, rendered visually ABOVE them on the org-chart stem. */
  addAssistant(nodes: SANode[], sel: string | null): Mutation {
    const nn: SANode = { ...mkNode(""), asst: true };
    if (!nodes.length) return { nodes: [nn], sel: nn.id };
    const targetId = sel && findNode(nodes, sel) ? sel : nodes[0].id;
    const res = appendAssistant(nodes, targetId, nn);
    if (!res.found || res.blocked) return { nodes, sel };
    return { nodes: res.list, sel: nn.id };
  },
  addBullet(nodes: SANode[], sel: string | null): Mutation {
    const rows = toRows(nodes);
    const nn = mkNode("");
    if (!rows.length) return { nodes: [nn], sel: nn.id };
    let i = sel ? rows.findIndex((r) => r.node.id === sel) : 0;
    if (i < 0) i = 0;
    if (rows[i].node.asst) return { nodes, sel };
    rows.splice(subtreeEnd(rows, i), 0, { node: nn, level: rows[i].level + 1 });
    return { nodes: fromRows(rows), sel: nn.id };
  },
  remove(nodes: SANode[], sel: string | null): Mutation {
    const rows = toRows(nodes);
    const i = rows.findIndex((r) => r.node.id === sel);
    if (i < 0) return { nodes, sel };
    const j = subtreeEnd(rows, i);
    // children of a deleted node are promoted (Word behaviour keeps their text)
    const kids = rows.slice(i + 1, j).map((r) => ({ ...r, level: r.level - 1 }));
    rows.splice(i, j - i, ...kids);
    const nx = rows[Math.min(i, rows.length - 1)];
    return { nodes: fromRows(rows), sel: nx ? nx.node.id : null };
  },
  promote(nodes: SANode[], sel: string | null): Mutation {
    const rows = toRows(nodes);
    const i = rows.findIndex((r) => r.node.id === sel);
    if (i < 0 || rows[i].level <= 1) return { nodes, sel };
    const j = subtreeEnd(rows, i);
    for (let k = i; k < j; k++) {
      const nextNode = k === i && rows[k].level === 2 && rows[k].node.asst ? { ...rows[k].node, asst: false } : rows[k].node;
      rows[k] = { node: nextNode, level: rows[k].level - 1 };
    }
    return { nodes: fromRows(rows), sel };
  },
  demote(nodes: SANode[], sel: string | null): Mutation {
    const rows = toRows(nodes);
    const i = rows.findIndex((r) => r.node.id === sel);
    if (i <= 0 || rows[i].level > rows[i - 1].level) return { nodes, sel };
    const j = subtreeEnd(rows, i);
    for (let k = i; k < j; k++) rows[k] = { ...rows[k], level: rows[k].level + 1 };
    return { nodes: fromRows(rows), sel };
  },
  move(nodes: SANode[], sel: string | null, dir: -1 | 1): Mutation {
    const rows = toRows(nodes);
    const i = rows.findIndex((r) => r.node.id === sel);
    if (i < 0) return { nodes, sel };
    const j = subtreeEnd(rows, i);
    const block = rows.slice(i, j);
    if (dir < 0) {
      // find previous sibling (same level) start
      let p = i - 1;
      while (p >= 0 && rows[p].level > rows[i].level) p--;
      if (p < 0 || rows[p].level < rows[i].level) return { nodes, sel };
      rows.splice(i, j - i);
      rows.splice(p, 0, ...block);
    } else {
      if (j >= rows.length || rows[j].level < rows[i].level) return { nodes, sel };
      const e = subtreeEnd(rows, j);
      rows.splice(i, j - i);
      rows.splice(i + (e - j), 0, ...block);
    }
    return { nodes: fromRows(rows), sel };
  },
  /** replace whole outline from text-pane rows */
  fromOutline(rows: { node: SANode; level: number }[]): SANode[] { return fromRows(rows); },
  toOutline: toRows,
};
/** Word "Reset Shape": drops every manual shape/text/geometry customisation of ONE shape, keeps text, picture content and position in the hierarchy. */
export function resetNodeFormat(n: SANode) { delete n.fill; delete n.alpha; delete n.grad; delete n.pattern; delete n.line; delete n.lineAlpha; delete n.lineW; delete n.dash; delete n.headEnd; delete n.tailEnd; delete n.fx; delete n.tx; delete n.shape; delete n.imgSpec; delete n.geom; /* asst is structure, not formatting: kept */ }
export function findNode(nodes: SANode[], id: string | null): SANode | null {
  if (!id) return null;
  for (const n of nodes) { if (n.id === id) return n; const c = findNode(n.children, id); if (c) return c; }
  return null;
}
export function eachNode(nodes: SANode[], fn: (n: SANode, level: number) => void, level = 1) { nodes.forEach((n) => { fn(n, level); eachNode(n.children, fn, level + 1); }); }

/* ---------------- colour helpers ---------------- */
export const THEME = { dk1: "#000000", lt1: "#ffffff", dk2: "#0e2841", lt2: "#e8e8e8", accent1: "#156082", accent2: "#e97132", accent3: "#196b24", accent4: "#0f9ed5", accent5: "#a02b93", accent6: "#4ea72e" } as const;
export const ACCENTS = [THEME.accent1, THEME.accent2, THEME.accent3, THEME.accent4, THEME.accent5, THEME.accent6];
const NAMED_COLORS: Record<string, [number, number, number]> = {
  black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
  yellow: [255, 255, 0], cyan: [0, 255, 255], magenta: [255, 0, 255], gray: [128, 128, 128], grey: [128, 128, 128],
  orange: [255, 165, 0], purple: [128, 0, 128], navy: [0, 0, 128], teal: [0, 128, 128], silver: [192, 192, 192],
  maroon: [128, 0, 0], olive: [128, 128, 0], lime: [0, 255, 0], aqua: [0, 255, 255], fuchsia: [255, 0, 255],
};
const h2r = (raw: string): [number, number, number] => {
  const s = (raw || "").trim().toLowerCase();
  if (NAMED_COLORS[s]) return NAMED_COLORS[s];
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/.exec(s);
  if (rgb) return [Math.min(255, Math.max(0, +rgb[1])), Math.min(255, Math.max(0, +rgb[2])), Math.min(255, Math.max(0, +rgb[3]))];
  const clean = s.startsWith("#") ? s.slice(1) : s;
  const f = /^[0-9a-f]{3}$/.test(clean) ? clean.split("").map((c) => c + c).join("") : /^[0-9a-f]{6}/.test(clean) ? clean.slice(0, 6) : "";
  if (!f) return [68, 114, 196];
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
};
const r2h = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, Number.isFinite(v) ? v : 0))).toString(16).padStart(2, "0")).join("");
export const mix = (a: string, b: string, t: number) => { const x = h2r(a), y = h2r(b); return r2h(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); };
export const tint = (c: string, t: number) => mix(c, "#ffffff", t);
export const shade = (c: string, t: number) => mix(c, "#000000", t);
export const lum = (c: string) => { const [r, g, b] = h2r(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
export const readable = (bg: string) => (lum(bg) > 0.62 ? "#000000" : "#ffffff");

export type Role = "node" | "child" | "conn" | "bg" | "label" | "line" | "accent";
export interface Paint { fill: string | null; fill2?: string; line: string | null; text: string; opacity?: number }
export interface ColorScheme { id: string; name: string; group: string; swatch: string[]; ooxml: string; paint: (i: number, n: number, role: Role) => Paint }

function schemeFrom(id: string, name: string, group: string, ooxml: string, base: (i: number, n: number) => string, mode: "outline" | "fill" | "grad" | "transp"): ColorScheme {
  const swatch = [0, 1, 2].map((i) => base(i, 3));
  return {
    id, name, group, swatch, ooxml,
    paint(i, n, role) {
      const c = base(i, n);
      if (role === "node") {
        if (mode === "outline") return { fill: "#ffffff", line: c, text: "#000000" };
        if (mode === "transp") return { fill: c, line: "#ffffff", text: readable(c), opacity: 0.55 + 0.4 * (n > 1 ? i / (n - 1) : 1) };
        return { fill: c, line: "#ffffff", text: readable(c) };
      }
      if (role === "child") return mode === "outline" ? { fill: "#ffffff", line: c, text: "#1e293b" } : { fill: tint(c, 0.88), line: tint(c, 0.56), text: "#1e293b" };
      if (role === "conn") return { fill: tint(c, 0.35), line: null, text: "#1e293b" };
      if (role === "bg") return { fill: tint(c, 0.9), line: null, text: "#1e293b" };
      if (role === "accent") return { fill: c, line: null, text: readable(c) };
      if (role === "line") return { fill: null, line: tint(c, 0.3), text: "#1e293b" };
      return { fill: null, line: null, text: "#000000" };
    },
  };
}
const AN = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];
function buildSchemes(): ColorScheme[] {
  const out: ColorScheme[] = [];
  const P = "Основные цвета темы";
  out.push(schemeFrom("dark1", "Контур — тёмный 1", P, "dark1", () => THEME.dk1, "outline"));
  out.push(schemeFrom("dark2", "Контур — тёмный 2", P, "dark2", () => THEME.dk2, "outline"));
  out.push(schemeFrom("dark2f", "Заливка — тёмный 2", P, "dark2_fill", () => THEME.dk2, "fill"));
  const C = "Разноцветные";
  out.push(schemeFrom("colorful1", "Разноцветные — акценты", C, "colorful1", (i) => ACCENTS[1 + (i % 5)], "fill"));
  for (let k = 0; k < 4; k++) {
    const a = ACCENTS[1 + k], b = ACCENTS[2 + k];
    out.push(schemeFrom("colorful" + (k + 2), `Разноцветный диапазон — акценты ${k + 2}–${k + 3}`, C, "colorful" + (k + 2), (i, n) => mix(a, b, n > 1 ? i / (n - 1) : 0), "fill"));
  }
  AN.forEach((an, k) => {
    const ac = ACCENTS[k];
    const G = `Акцент ${k + 1}`;
    out.push(schemeFrom(`${an}_1`, `Цветной контур — акцент ${k + 1}`, G, `${an}_1`, () => ac, "outline"));
    out.push(schemeFrom(`${an}_2`, `Цветная заливка — акцент ${k + 1}`, G, `${an}_2`, () => ac, "fill"));
    out.push(schemeFrom(`${an}_3`, `Градиентный диапазон — акцент ${k + 1}`, G, `${an}_3`, (i, n) => mix(shade(ac, 0.25), tint(ac, 0.45), n > 1 ? i / (n - 1) : 0.3), "grad"));
    out.push(schemeFrom(`${an}_4`, `Градиентный цикл — акцент ${k + 1}`, G, `${an}_4`, (i, n) => { const t = n > 1 ? i / (n - 1) : 0; return mix(shade(ac, 0.25), tint(ac, 0.45), 1 - Math.abs(2 * t - 1)); }, "grad"));
    out.push(schemeFrom(`${an}_5`, `Прозрачный градиентный диапазон — акцент ${k + 1}`, G, `${an}_5`, () => ac, "transp"));
  });
  const T = "Авторские палитры";
  const themes: [string, string, string[]][] = [
    ["pal_ocean", "Океан", ["#0f4c81", "#185abd", "#0ea5e9", "#38bdf8", "#0284c7"]],
    ["pal_sunset", "Закат", ["#9f1239", "#e11d48", "#f97316", "#f59e0b", "#fbbf24"]],
    ["pal_forest", "Изумрудный лес", ["#064e3b", "#0f766e", "#059669", "#10b981", "#34d399"]],
    ["pal_lavender", "Лаванда и индиго", ["#312e81", "#4338ca", "#6366f1", "#8b5cf6", "#a78bfa"]],
    ["pal_slate", "Графит и сталь", ["#0f172a", "#334155", "#475569", "#64748b", "#94a3b8"]],
    ["pal_amber", "Тёплый янтарь", ["#78350f", "#b45309", "#d97706", "#f59e0b", "#fcd34d"]],
    ["pal_coral", "Коралл и мята", ["#be123c", "#f43f5e", "#fb7185", "#14b8a6", "#0d9488"]],
    ["pal_aurora", "Северное сияние", ["#1e3a8a", "#0284c7", "#0d9488", "#059669", "#65a30d"]],
  ];
  themes.forEach(([id, name, cols]) => {
    out.push(schemeFrom(id, name, T, "colorful1", (i) => cols[i % cols.length], "fill"));
  });
  return out;
}
export const COLOR_SCHEMES = buildSchemes();
export const schemeById = (id: string) => COLOR_SCHEMES.find((s) => s.id === id) ?? COLOR_SCHEMES.find((s) => s.id === "accent1_2")!;
export const COLOR_GROUPS = [...new Set(COLOR_SCHEMES.map((s) => s.group))];

/* ---------------- SmartArt styles ---------------- */
export interface SAStyle { id: string; name: string; group: "2-D" | "3-D"; ooxml: string; lineW: number; whiteLine: boolean; grad: 0 | 1 | 2 | 3 | 4; shadow: 0 | 1 | 2; bevel: 0 | 1 | 2; extrude: number; scene?: "birds" | "sunset"; glow?: boolean }
export const SA_STYLES: SAStyle[] = [
  { id: "simple", name: "Простая заливка", group: "2-D", ooxml: "simple1", lineW: 1.5, whiteLine: true, grad: 0, shadow: 0, bevel: 0, extrude: 0 },
  { id: "white", name: "Белый контур", group: "2-D", ooxml: "simple5", lineW: 3, whiteLine: true, grad: 0, shadow: 0, bevel: 0, extrude: 0 },
  { id: "subtle", name: "Тонкий эффект", group: "2-D", ooxml: "simple2", lineW: 1, whiteLine: true, grad: 1, shadow: 0, bevel: 0, extrude: 0 },
  { id: "moderate", name: "Умеренный эффект", group: "2-D", ooxml: "simple3", lineW: 1, whiteLine: true, grad: 2, shadow: 1, bevel: 0, extrude: 0 },
  { id: "intense", name: "Интенсивный эффект", group: "2-D", ooxml: "simple4", lineW: 1, whiteLine: true, grad: 2, shadow: 1, bevel: 2, extrude: 0 },
  { id: "polished", name: "Полированный", group: "2-D", ooxml: "3d1", lineW: 0.5, whiteLine: true, grad: 3, shadow: 1, bevel: 1, extrude: 0 },
  { id: "inset", name: "Врезка", group: "3-D", ooxml: "3d2", lineW: 1, whiteLine: true, grad: 1, shadow: 2, bevel: 1, extrude: 0 },
  { id: "cartoon", name: "Мультфильм", group: "3-D", ooxml: "3d3", lineW: 1, whiteLine: true, grad: 2, shadow: 1, bevel: 2, extrude: 0 },
  { id: "powder", name: "Пудра", group: "3-D", ooxml: "3d4", lineW: 1, whiteLine: true, grad: 1, shadow: 1, bevel: 1, extrude: 0, glow: true },
  { id: "brick", name: "Кирпичная сцена", group: "3-D", ooxml: "3d5", lineW: 1, whiteLine: true, grad: 1, shadow: 1, bevel: 1, extrude: 8 },
  { id: "flat", name: "Плоская сцена", group: "3-D", ooxml: "3d6", lineW: 1, whiteLine: true, grad: 0, shadow: 1, bevel: 0, extrude: 5 },
  { id: "metal", name: "Металлическая сцена", group: "3-D", ooxml: "3d7", lineW: 1, whiteLine: false, grad: 4, shadow: 1, bevel: 1, extrude: 6 },
  { id: "sunset", name: "Закатная сцена", group: "3-D", ooxml: "3d8", lineW: 1, whiteLine: true, grad: 2, shadow: 1, bevel: 1, extrude: 7, scene: "sunset" },
  { id: "birds", name: "Вид сверху", group: "3-D", ooxml: "3d9", lineW: 1, whiteLine: true, grad: 1, shadow: 1, bevel: 1, extrude: 9, scene: "birds" },
];
export const styleById = (id: string) => SA_STYLES.find((s) => s.id === id) ?? SA_STYLES[0];

/* ---------------- WordArt styles (also used by textbox / WordArt objects) ---------------- */
export interface WAStyle { id: string; name: string; fill: string | string[]; stroke?: string; sw?: number; shadow?: boolean; glow?: string; italic?: boolean; bold?: boolean }
export const WORDART: WAStyle[] = [
  { id: "wa1", name: "Заливка — чёрный, контур", fill: "#000000", stroke: "#ffffff", sw: 0.5, shadow: true },
  { id: "wa2", name: "Заливка — акцент 1, тень", fill: THEME.accent1, shadow: true },
  { id: "wa3", name: "Заливка — акцент 2, тень", fill: THEME.accent2, shadow: true },
  { id: "wa4", name: "Градиент — акцент 1", fill: [THEME.accent1, "#7fc4e0"], bold: true },
  { id: "wa5", name: "Градиент — акцент 2", fill: [THEME.accent2, "#f7c6a6"], bold: true },
  { id: "wa6", name: "Контур — акцент 1", fill: "#ffffff", stroke: THEME.accent1, sw: 1 },
  { id: "wa7", name: "Контур — акцент 2", fill: "#ffffff", stroke: THEME.accent2, sw: 1 },
  { id: "wa8", name: "Контур — чёрный", fill: "#ffffff", stroke: "#000000", sw: 1 },
  { id: "wa9", name: "Заливка — белый, свечение", fill: "#ffffff", glow: THEME.accent1, bold: true },
  { id: "wa10", name: "Заливка — акцент 4", fill: THEME.accent4, bold: true },
  { id: "wa11", name: "Заливка — акцент 5, курсив", fill: THEME.accent5, italic: true, bold: true },
  { id: "wa12", name: "Градиент — радуга", fill: [THEME.accent2, THEME.accent5, THEME.accent4], bold: true },
  { id: "wa13", name: "Изумрудный акцент, тень", fill: "#0f766e", shadow: true, bold: true },
  { id: "wa14", name: "Градиент — закат", fill: ["#e11d48", "#f97316", "#fbbf24"], bold: true },
  { id: "wa15", name: "Неоновое свечение", fill: "#0ea5e9", glow: "#38bdf8", bold: true },
  { id: "wa16", name: "Графит — контур", fill: "#ffffff", stroke: "#334155", sw: 1.1, bold: true },
];
export const waById = (id?: string) => WORDART.find((w) => w.id === id);

/* ---------------- shape effect presets ---------------- */
export const SHAPE_FILLS = ["#156082", "#e97132", "#196b24", "#0f9ed5", "#a02b93", "#4ea72e", "#ffc000", "#c00000", "#7030a0", "#00b0f0", "#92d050", "#ffffff", "#d9d9d9", "#7f7f7f", "#000000", "#0e2841"];
export const defaultModel = (layout: string, nodes: SANode[], colors = "accent1_2", style = "simple"): SAModel => ({ v: 1, uid: uid(), layout, colors, style, rtl: false, w: 576, h: 360, wrap: "inline", nodes });

export const sigOf = (m: SAModel) => JSON.stringify([m.layout, m.colors, m.style, m.rtl, Math.round(m.w), Math.round(m.h), m.connStyle ?? null, m.nodes]);
