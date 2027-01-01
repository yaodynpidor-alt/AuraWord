import { findNode, lum, mix, readable, schemeById, shade, styleById, tint, waById, type FxSpec, type SAModel, type SANode, type WAStyle } from "./model";
import { layoutById, sampleNodes, visibleNodes, type LayoutDef } from "./layouts";
import { FF, fit, pathOf, textBox, type Shp } from "./shapes";

export interface RText {
  lines: string[]; size: number; color: string; bold: boolean; italic: boolean; underline: boolean; strike: boolean;
  font?: string; ta: "l" | "c" | "r"; va: "t" | "m" | "b"; x: number; y0: number; lh: number;
  spaceAfter?: number; indent?: number; dir?: "horz" | "vert";
  placeholder: boolean; wa?: WAStyle; outline?: string; shadow?: boolean; glow?: string; grad?: [string, string];
  box: [number, number, number, number];
}
export interface RItem {
  s: Shp; d: string; tf: string; fill: string | null; stops?: [number, string, number?][]; gradType?: "linear" | "radial";
  pattern?: import("./model").PatternSpec;
  line: string | null; lw: number; lineAlpha: number; dash?: string; rawDash?: string;
  headEnd?: import("./model").ArrowEnd; tailEnd?: import("./model").ArrowEnd;
  opacity: number; fillAlpha: number; gradAngle?: number;
  fx: FxSpec; extrude: number; bevel: number; shadow: number;
  exVec?: [number, number]; textTf?: string;
  text: RText | null; img?: string; imgSpec?: import("./model").ImgSpec;
  zOrder: number;
  picPlaceholder: boolean; avatarInitials?: string; exportMode?: boolean; selectable: boolean;
}
export interface LegibilityWarning { nid?: string; text: string; size: number; role: string }
export interface Resolved { W: number; H: number; items: RItem[]; n: number; scene?: string; hidden: number; legibilityWarnings: LegibilityWarning[]; lowTextCount: number; overlayText?: boolean }
export interface RenderOpts { thumb?: boolean; colors?: string; style?: string; nodes?: SANode[]; noText?: boolean; exportMode?: boolean }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rnd = (n: number) => Math.round(n * 100) / 100;
/** DrawingML preset dash names (a:prstDash) → SVG stroke-dasharray, scaled by line width like Word; legacy numeric lists pass through */
export const DASHES: [string, string, number[]][] = [["solid", "Сплошная линия", []], ["sysDot", "Квадратные точки", [1, 1]], ["sysDash", "Тире (короткое)", [3, 1]], ["dash", "Пунктир", [4, 3]], ["dashDot", "Штрихпунктир", [4, 3, 1, 3]], ["lgDash", "Длинные штрихи", [8, 3]], ["lgDashDot", "Длинный штрихпунктир", [8, 3, 1, 3]]];
export function dashArray(d: string | undefined, lw: number): string | undefined {
  if (!d || d === "solid") return undefined;
  const p = DASHES.find((x) => x[0] === d);
  if (!p) return d;
  const k = Math.max(1, lw);
  return p[2].map((v) => rnd(v * k)).join(",");
}

export function resolve(m: SAModel, o: RenderOpts = {}): Resolved {
  const L = layoutById(m.layout), W = m.w, H = m.h;
  const all = o.nodes ?? m.nodes;
  const vis = visibleNodes(L, all);
  const n = Math.max(1, vis.length);
  let shapes = vis.length ? L.build({ nodes: vis, W, H }) : [];
  const scheme = schemeById(o.colors ?? m.colors), style = styleById(o.style ?? m.style);
  const nodeMap = new Map<string, SANode>();
  const reg = (list: SANode[]) => list.forEach((x) => { nodeMap.set(x.id, x); reg(x.children); });
  reg(all);
  const items: RItem[] = [];
  const bySize: Record<string, number[]> = {};
  shapes = shapes.filter((s) => !(Number.isNaN(s.x) || Number.isNaN(s.y)));
  for (let s of shapes) {
    const nd = s.nid ? nodeMap.get(s.nid) : undefined;
    // Apply per-node geometry overrides (dx, dy, dw, dh, rot, z, pad)
    if (nd?.geom && !s.arrow && s.role !== "line") {
      const g = nd.geom;
      const sx = s.x + (g.dx ?? 0), sy = s.y + (g.dy ?? 0);
      const sw = Math.max(12, s.w + (g.dw ?? 0)), sh = Math.max(12, s.h + (g.dh ?? 0));
      const pad = g.pad ?? 0;
      const tb: [number, number, number, number] | undefined = s.tb
        ? [s.tb[0] + (g.dx ?? 0) + pad, s.tb[1] + (g.dy ?? 0) + pad, Math.max(8, s.tb[2] + (g.dw ?? 0) - 2 * pad), Math.max(8, s.tb[3] + (g.dh ?? 0) - 2 * pad)]
        : pad ? [sx + pad, sy + pad, Math.max(8, sw - 2 * pad), Math.max(8, sh - 2 * pad)] : undefined;
      s = { ...s, x: sx, y: sy, w: sw, h: sh, rot: (s.rot ?? 0) + (g.rot ?? 0), tb };
    }
    if (nd?.shape && nd.shape !== s.kind && ["rect", "round", "ellipse", "roundTop", "hexagon", "diamond", "triangle", "trapezoid", "chevron", "homePlate"].includes(s.kind) && ["node", "child", "accent"].includes(s.role)) s = { ...s, kind: nd.shape, tb: undefined };
    let p = scheme.paint(s.ci, n, s.role);
    if (o.thumb) p = s.role === "node" || s.role === "accent" ? { fill: "#b4c2d6", line: "#ffffff", text: "#000" } : s.role === "child" ? { fill: "#e1e8f1", line: "#b4c2d6", text: "#000" } : s.role === "conn" ? { fill: "#cfd9e6", line: null, text: "#000" } : s.role === "bg" ? { fill: "#e9eef5", line: null, text: "#000" } : { fill: null, line: "#8fa0b8", text: "#000" };
    let fill = p.fill, line = p.line;
    let lw = s.role === "line" ? (s.lineW ?? 1.75) : fill && p.line === "#ffffff" ? style.lineW : p.line ? Math.max(style.lineW, fill === "#ffffff" ? 1.75 : 1) : 0;
    let lineAlpha = s.lineAlpha ?? 1;
    let rawDash = s.dash;
    let headEnd = s.headEnd;
    let tailEnd = s.tailEnd;
    // Apply diagram-level connector styling independently for lines & connectors
    if ((s.role === "line" || s.role === "conn") && m.connStyle) {
      const cs = m.connStyle;
      if (cs.line !== undefined) { line = cs.line; if (s.role === "conn" && cs.line) fill = cs.line; }
      if (cs.lineW !== undefined) lw = cs.lineW;
      if (cs.dash !== undefined) rawDash = cs.dash;
      if (cs.alpha !== undefined) lineAlpha = Math.max(0, Math.min(1, cs.alpha));
      if (s.role === "line" && cs.headEnd) headEnd = cs.headEnd;
      if (s.role === "line" && cs.tailEnd) tailEnd = cs.tailEnd;
    }
    if (style.id === "white" && fill && s.role !== "line") lw = 3;
    if (fill && line === "#ffffff" && !style.whiteLine) line = shade(fill, 0.35);
    let opacity = (p.opacity ?? 1) * (s.op ?? 1);
    const fx: FxSpec = { ...(nd?.fx ?? {}) };
    if (nd) {
      if (nd.fill !== undefined) fill = nd.fill;
      if (nd.line !== undefined) line = nd.line;
      if (nd.lineW !== undefined) lw = nd.lineW;
      if (nd.lineAlpha !== undefined) lineAlpha = Math.max(0, Math.min(1, nd.lineAlpha));
      if (nd.dash !== undefined) rawDash = nd.dash;
      if (nd.headEnd !== undefined) headEnd = nd.headEnd;
      if (nd.tailEnd !== undefined) tailEnd = nd.tailEnd;
      if (nd.fill && !nd.tx?.color) p = { ...p, text: readable(nd.fill) };
      if (nd.grad && !nd.tx?.color) p = { ...p, text: readable(nd.grad.stops?.[0]?.color ?? nd.grad.a) };
    }
    const colored = !!fill && fill.toLowerCase() !== "#ffffff" && ["node", "child", "accent", "conn"].includes(s.role);
    let stops: [number, string, number?][] | undefined;
    let gradType: "linear" | "radial" | undefined;
    if (fill && colored && !(nd && nd.pattern)) {
      const g = style.grad;
      if (g === 1) stops = [[0, tint(fill, 0.2)], [1, fill]];
      else if (g === 2) stops = [[0, tint(fill, 0.35)], [0.55, fill], [1, shade(fill, 0.12)]];
      else if (g === 3) stops = [[0, tint(fill, 0.32)], [0.5, tint(fill, 0.08)], [0.5, shade(fill, 0.1)], [1, fill]];
      else if (g === 4) stops = [[0, tint(fill, 0.6)], [0.45, fill], [0.5, shade(fill, 0.2)], [1, tint(fill, 0.35)]];
    }
    let gradAngle: number | undefined;
    if (nd?.grad && !nd.pattern && ["node", "child", "accent", "conn", "bg"].includes(s.role)) {
      if (nd.grad.stops && nd.grad.stops.length >= 2) {
        stops = [...nd.grad.stops].sort((a, b) => a.offset - b.offset).map((st) => [Math.max(0, Math.min(1, st.offset)), st.color, st.alpha]);
      } else {
        stops = [[0, nd.grad.a], [1, nd.grad.b]];
      }
      gradAngle = nd.grad.angle;
      gradType = nd.grad.type ?? "linear";
      fill = stops[0][1];
    }
    const fillAlpha = nd?.alpha !== undefined ? Math.max(0, Math.min(1, nd.alpha)) : 1;
    const sel = !!s.nid && !s.arrow;
    const hasShadow = style.shadow && ["node", "child", "accent"].includes(s.role) && fill ? style.shadow : 0;
    if (style.glow && !fx.glow && fill && ["node", "child", "accent"].includes(s.role)) {
      fx.glow = tint(fill, 0.35);
      fx.glowSize = 4;
      fx.glowAlpha = 0.55;
    }
    let text: RText | null = null;
    if (!s.noText && !o.noText) {
      const [tx, ty, tw, th] = textBox(s);
      const t = nd?.tx ?? {};
      const listMode = t.list;
      const rawBullets = (s.bullets ?? []).map((b) => b.trim()).filter(Boolean);
      const bullets = listMode === "number"
        ? rawBullets.map((b, i) => `${i + 1}.  ${b}`)
        : rawBullets.map((b) => "•  " + b);
      let main = (s.text ?? "").length ? s.text!.split("\n") : [];
      if (listMode === "bullet" && main.length && !s.bullets?.length) main = main.map((ln) => (ln.trim() ? "•  " + ln : ln));
      if (listMode === "number" && main.length && !s.bullets?.length) main = main.map((ln, i) => (ln.trim() ? `${i + 1}.  ${ln}` : ln));
      let lines = [...main, ...bullets];
      let placeholder = false;
      if (!lines.length && s.nid && !s.noPlaceholder && !(nd && nd.img && s.pic) && !o.exportMode && !s.bullets?.length) { lines = ["[Текст]"]; placeholder = true; }
      if (s.pic && !placeholder && !lines.length) lines = [];
      if (lines.length) {
        const bold = t.bold ?? !!s.bold;
        const indentPx = Math.max(0, t.indent ?? 0);
        const effW = Math.max(8, tw - indentPx);
        const roleCap = s.role === "label" ? 15 : s.role === "child" ? 14 : s.bullets?.length ? 15 : 19;
        const maxSz = t.size ? t.size : Math.min(roleCap, Math.max(9, th * 0.36));
        let fr = fit(lines, effW, Math.max(8, th), maxSz, t.size ? Math.min(t.size, 5) : 9, bold);
        if (!t.size && fr.size === 9 && (fr.lines.length * fr.size * 1.18 > th || fr.lines.some((ln) => ln.length > 0 && ln.length * fr.size * 0.52 > effW + 2))) {
          fr = fit(lines, effW, Math.max(8, th), 9, 7.5, bold);
        }
        const wa = waById(t.wa);
        const ta = t.ta ?? s.ta ?? "c";
        const rtl = m.rtl ? (ta === "l" ? "r" : ta === "r" ? "l" : "c") : ta;
        const lhMult = t.lh && t.lh > 0.7 ? t.lh : 1.18;
        const lh = fr.size * lhMult;
        const spaceAfter = Math.max(0, t.spaceAfter ?? 0);
        const va = t.va ?? s.va ?? "m";
        const hTot = fr.lines.length * lh + Math.max(0, fr.lines.length - 1) * spaceAfter;
        const yTop = va === "t" ? ty : va === "b" ? ty + th - hTot : ty + (th - hTot) / 2;
        const color = t.color ?? (placeholder ? mix(p.text, fill ?? "#ffffff", 0.35) : p.text);
        text = {
          lines: fr.lines, size: fr.size, color, bold: bold || !!wa?.bold, italic: !!t.italic || !!wa?.italic,
          underline: !!t.underline, strike: !!t.strike, font: t.font, ta: rtl as "l" | "c" | "r", va,
          x: rtl === "l" ? tx + 2 + indentPx : rtl === "r" ? tx + tw - 2 : tx + tw / 2,
          y0: yTop + fr.size * 0.92, lh, spaceAfter, indent: indentPx, dir: t.dir,
          placeholder, wa, outline: t.outline, shadow: t.shadow, glow: t.glow, grad: t.grad,
          box: [tx, ty, tw, th],
        };
        if (!t.size) (bySize[s.role] ??= []).push(fr.size);
      }
    }
    // mirror (right-to-left) applies to geometry only
    let tf = "";
    let textTf = "";
    let exVec: [number, number] | undefined;
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    const tcx = m.rtl ? W - cx : cx;
    if (m.rtl) tf += `translate(${W} 0) scale(-1 1) `;
    if (s.rot) {
      tf += `rotate(${rnd(s.rot)} ${rnd(cx)} ${rnd(cy)})`;
      textTf += `rotate(${rnd(m.rtl ? -s.rot : s.rot)} ${rnd(tcx)} ${rnd(cy)})`;
    }
    // Exact 3x3 rotation matrix R = Rx(rotX) * Ry(rotY) * Rz(rotZ) for node 3D fx
    if (fx.rotX || fx.rotY || fx.rotZ) {
      const rx = ((fx.rotX ?? 0) * Math.PI) / 180;
      const ry = ((fx.rotY ?? 0) * Math.PI) / 180;
      const rz = ((fx.rotZ ?? 0) * Math.PI) / 180;
      const crx = Math.cos(rx), srx = Math.sin(rx);
      const cry = Math.cos(ry), sry = Math.sin(ry);
      const crz = Math.cos(rz), srz = Math.sin(rz);
      const a = cry * crz;
      const b = srx * sry * crz + crx * srz;
      const c = -cry * srz;
      const d = -srx * sry * srz + crx * crz;
      const e = sry;
      const f = -srx * cry;
      const mTf = (px: number, py: number, flipX = false) =>
        `translate(${rnd(px)} ${rnd(py)}) matrix(${rnd(a)} ${rnd(flipX ? -b : b)} ${rnd(flipX ? -c : c)} ${rnd(d)} 0 0) translate(${rnd(-px)} ${rnd(-py)})`;
      tf += (tf ? " " : "") + mTf(cx, cy, false);
      textTf += (textTf ? " " : "") + mTf(tcx, cy, m.rtl);
      exVec = [m.rtl ? e : -e, -f];
    }
    const avatarInitials = !!s.pic && !nd?.img && m.layout === "hierPic" && nd?.text?.trim()
      ? nd.text.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("")
      : undefined;
    const zOrder = nd?.geom?.z ?? 0;
    const extrude = fx.depth ? Math.min(40, Math.round(fx.depth)) : style.extrude && fill && ["node", "child", "accent"].includes(s.role) ? style.extrude : 0;
    items.push({
      s, d: pathOf(s), tf: tf.trim(), fill, stops, gradType, pattern: nd?.pattern,
      line, lw, lineAlpha, dash: dashArray(rawDash, lw), rawDash, headEnd, tailEnd,
      opacity, fillAlpha, gradAngle, fx, extrude, exVec, textTf: textTf.trim() || undefined,
      bevel: style.bevel && fill && ["node", "child", "accent"].includes(s.role) ? style.bevel : 0,
      shadow: hasShadow, text, img: nd?.img, imgSpec: nd?.imgSpec, zOrder,
      picPlaceholder: !!s.pic && !nd?.img, avatarInitials, exportMode: !!o.exportMode, selectable: sel,
    });
  }
  // Stable sort honoring manual z-order overrides
  if (items.some((it) => it.zOrder !== 0)) items.sort((a, b) => a.zOrder - b.zOrder);
  // equal font sizes inside one role (Word's primFontSz "equ")
  for (const it of items) {
    if (!it.text || it.text.placeholder) continue;
    const arr = bySize[it.s.role];
    if (arr && arr.length > 1 && !(it.s.nid && findNode(m.nodes, it.s.nid)?.tx?.size)) {
      const mn = Math.min(...arr.filter((x) => x > 4));
      if (mn < it.text.size) { it.text.size = mn; it.text.lh = mn * (findNode(m.nodes, it.s.nid ?? "")?.tx?.lh ?? 1.18); const [, ty, , th] = it.text.box; const hTot = it.text.lines.length * it.text.lh + Math.max(0, it.text.lines.length - 1) * (it.text.spaceAfter ?? 0); const va = it.text.va; it.text.y0 = (va === "t" ? ty : va === "b" ? ty + th - hTot : ty + (th - hTot) / 2) + mn * 0.92; }
    }
  }
  if (m.rtl) for (const it of items) if (it.text) { const t = it.text; const [bx, , bw] = t.box; const mx = W - (bx + bw); t.x = t.ta === "l" ? mx + 2 : t.ta === "r" ? mx + bw - 2 : mx + bw / 2; }
  const legibilityWarnings: LegibilityWarning[] = [];
  if (!o.thumb && !o.noText) {
    for (const it of items) {
      if (!it.text || it.text.placeholder) continue;
      if (it.text.size < 9) legibilityWarnings.push({ nid: it.s.nid, text: it.text.lines.join(" ").slice(0, 40), size: it.text.size, role: it.s.role });
    }
  }
  const overlayText = m.layout === "venn1" || m.layout === "vennLinear" || m.layout === "vennStacked" || m.layout === "radialVenn";
  return { W, H, items, n, scene: style.scene, hidden: Math.max(0, all.length - vis.length), legibilityWarnings, lowTextCount: legibilityWarnings.length, overlayText };
}

/** serialise a resolved diagram to inline SVG markup (stored in the document and re-created from data-sa on load) */
export function toSVG(r: Resolved, uid: string, opts: { selectable?: boolean } = {}): string {
  const u = `sa${uid}_`;
  const defs: string[] = [];
  const gradIds = new Map<string, string>();
  const grad = (stops: [number, string, number?][], angle = 90, type: "linear" | "radial" = "linear") => {
    const key = type + ":" + stops.map((x) => x.join("@")).join("|") + "#" + angle;
    let id = gradIds.get(key);
    if (!id) {
      id = `${u}g${gradIds.size}`;
      gradIds.set(key, id);
      const stopXml = stops.map(([o, c, a]) => `<stop offset="${rnd(o)}" stop-color="${esc(c)}"${a !== undefined && a < 1 ? ` stop-opacity="${rnd(a)}"` : ""}/>`).join("");
      if (type === "radial") {
        defs.push(`<radialGradient id="${id}" cx="50%" cy="50%" r="60%">${stopXml}</radialGradient>`);
      } else {
        defs.push(`<linearGradient id="${id}" x1="${rnd(0.5 - Math.cos((angle * Math.PI) / 180) / 2)}" y1="${rnd(0.5 - Math.sin((angle * Math.PI) / 180) / 2)}" x2="${rnd(0.5 + Math.cos((angle * Math.PI) / 180) / 2)}" y2="${rnd(0.5 + Math.sin((angle * Math.PI) / 180) / 2)}">${stopXml}</linearGradient>`);
      }
    }
    return id;
  };
  const patIds = new Map<string, string>();
  const pattern = (pat: import("./model").PatternSpec) => {
    const key = `${pat.kind}|${pat.fg}|${pat.bg ?? ""}`;
    let id = patIds.get(key);
    if (!id) {
      id = `${u}p${patIds.size}`;
      patIds.set(key, id);
      const bg = pat.bg ? `<rect width="10" height="10" fill="${esc(pat.bg)}"/>` : "";
      let fg = "";
      if (pat.kind === "hatch") fg = `<path d="M0 5h10" stroke="${esc(pat.fg)}" stroke-width="1.4"/>`;
      else if (pat.kind === "diag") fg = `<path d="M-2 10L10 -2M0 12L12 0" stroke="${esc(pat.fg)}" stroke-width="1.4"/>`;
      else if (pat.kind === "cross") fg = `<path d="M0 0L10 10M10 0L0 10" stroke="${esc(pat.fg)}" stroke-width="1.2"/>`;
      else if (pat.kind === "grid") fg = `<path d="M0 5h10M5 0v10" stroke="${esc(pat.fg)}" stroke-width="1.1"/>`;
      else fg = `<circle cx="3" cy="3" r="1.4" fill="${esc(pat.fg)}"/><circle cx="8" cy="8" r="1.4" fill="${esc(pat.fg)}"/>`;
      defs.push(`<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse">${bg}${fg}</pattern>`);
    }
    return id;
  };
  const markerIds = new Map<string, string>();
  const marker = (kind: import("./model").ArrowEnd, color: string, isStart: boolean) => {
    if (!kind || kind === "none") return "";
    const key = `${kind}|${color}|${isStart ? "s" : "e"}`;
    let id = markerIds.get(key);
    if (!id) {
      id = `${u}m${markerIds.size}`;
      markerIds.set(key, id);
      const orient = isStart ? "auto-start-reverse" : "auto";
      let shape = "";
      if (kind === "triangle") shape = `<path d="M0 0L10 5L0 10z" fill="${esc(color)}"/>`;
      else if (kind === "open") shape = `<path d="M1 1L9 5L1 9" fill="none" stroke="${esc(color)}" stroke-width="1.6" stroke-linecap="round"/>`;
      else if (kind === "oval") shape = `<circle cx="5" cy="5" r="3.6" fill="${esc(color)}"/>`;
      else if (kind === "diamond") shape = `<path d="M5 0.5L9.5 5L5 9.5L0.5 5z" fill="${esc(color)}"/>`;
      defs.push(`<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="${orient}">${shape}</marker>`);
    }
    return id;
  };
  const hashKey = (str: string) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  };
  const toHexColor = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    const s = raw.trim();
    if (/^#[0-9a-f]{3}$/i.test(s)) return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
    if (m) return "#" + [m[1], m[2], m[3]].map((v) => Math.max(0, Math.min(255, +v)).toString(16).padStart(2, "0")).join("");
    return null;
  };
  const filters = new Set<string>();
  const dropShadow = (dx: string | number, dy: string | number, blur: string | number, clr: string, alpha: string | number) =>
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/><feOffset in="b" dx="${dx}" dy="${dy}" result="o"/><feFlood flood-color="${esc(clr)}" flood-opacity="${alpha}" result="c"/><feComposite in="c" in2="o" operator="in" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge>`;
  const filt = (kind: string, arg = ""): string => {
    const id = `${u}f_${kind}${arg ? "_" + hashKey(arg) : ""}`;
    if (filters.has(id)) return id;
    filters.add(id);
    if (kind === "sh") defs.push(`<filter id="${id}" x="-25%" y="-25%" width="155%" height="170%">${dropShadow(2, 3, 2.5, "#000", ".38")}</filter>`);
    if (kind === "cish") {
      const [dx, dy, blur, clr, alpha] = arg.split("|");
      defs.push(`<filter id="${id}" x="-35%" y="-35%" width="180%" height="190%">${dropShadow(dx, dy, blur, clr, alpha)}</filter>`);
    }
    if (kind === "ish") defs.push(`<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feOffset dx="0" dy="3" in="SourceAlpha" result="o"/><feGaussianBlur in="o" stdDeviation="2.5" result="b"/><feComposite in="SourceAlpha" in2="b" operator="out" result="inv"/><feFlood flood-color="#000" flood-opacity=".32" result="c"/><feComposite in="c" in2="inv" operator="in" result="sh"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/></feMerge></filter>`);
    if (kind === "glow") {
      const [clr, rad, alpha] = arg.split("|");
      defs.push(`<filter id="${id}" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="${rad || 5}" result="b"/><feFlood flood-color="${esc(clr)}" flood-opacity="${alpha || ".7"}"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
    }
    if (kind === "soft") defs.push(`<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%"><feMorphology in="SourceAlpha" operator="erode" radius="${+arg * 0.7}" result="e"/><feGaussianBlur in="e" stdDeviation="${arg}" result="b"/><feComposite in="SourceGraphic" in2="b" operator="in"/></filter>`);
    return id;
  };
  const composeFx = (fx: FxSpec, fallbackShadow: number): string => {
    const shMode = fx.shadow ?? (fallbackShadow === 1 ? "outer" : fallbackShadow === 2 ? "inner" : "");
    const hasCustomOuter = shMode === "outer" && (fx.shadowBlur !== undefined || fx.shadowDist !== undefined || fx.shadowAngle !== undefined || fx.shadowColor || fx.shadowAlpha !== undefined);
    const activeCount = (fx.glow ? 1 : 0) + (fx.soft ? 1 : 0) + (shMode === "outer" || shMode === "inner" ? 1 : 0);
    if (activeCount === 0) return "";
    if (activeCount === 1) {
      if (fx.glow) return filt("glow", `${fx.glow}|${rnd(fx.glowSize ?? 5)}|${rnd(fx.glowAlpha ?? 0.7)}`);
      if (fx.soft) return filt("soft", String(fx.soft));
      if (hasCustomOuter) {
        const dist = fx.shadowDist ?? 3.6, ang = ((fx.shadowAngle ?? 56) * Math.PI) / 180;
        const dx = rnd(Math.cos(ang) * dist), dy = rnd(Math.sin(ang) * dist);
        return filt("cish", `${dx}|${dy}|${rnd(fx.shadowBlur ?? 2.5)}|${fx.shadowColor ?? "#000000"}|${rnd(fx.shadowAlpha ?? 0.38)}`);
      }
      return filt(shMode === "outer" ? "sh" : "ish");
    }
    const sig = JSON.stringify([shMode, fx.shadowBlur, fx.shadowDist, fx.shadowAngle, fx.shadowColor, fx.shadowAlpha, fx.glow, fx.glowSize, fx.glowAlpha, fx.soft]);
    const id = `${u}fx_${hashKey(sig)}`;
    if (filters.has(id)) return id;
    filters.add(id);
    const ops: string[] = [];
    let cur = "SourceGraphic";
    let curAlpha = "SourceAlpha";
    if (fx.soft) {
      const sr = rnd(fx.soft);
      ops.push(`<feMorphology in="${curAlpha}" operator="erode" radius="${rnd(fx.soft * 0.7)}" result="se"/>`);
      ops.push(`<feGaussianBlur in="se" stdDeviation="${sr}" result="sb"/>`);
      ops.push(`<feComposite in="${cur}" in2="sb" operator="in" result="sg"/>`);
      cur = "sg";
      curAlpha = "sb";
    }
    const under: string[] = [];
    if (shMode === "outer") {
      const dist = fx.shadowDist ?? 3.6, ang = ((fx.shadowAngle ?? 56) * Math.PI) / 180;
      const dx = hasCustomOuter ? rnd(Math.cos(ang) * dist) : 2;
      const dy = hasCustomOuter ? rnd(Math.sin(ang) * dist) : 3;
      const blur = hasCustomOuter ? rnd(fx.shadowBlur ?? 2.5) : 2.5;
      const clr = hasCustomOuter ? fx.shadowColor ?? "#000000" : "#000000";
      const alpha = hasCustomOuter ? rnd(fx.shadowAlpha ?? 0.38) : 0.38;
      ops.push(`<feGaussianBlur in="${curAlpha}" stdDeviation="${blur}" result="shb"/>`);
      ops.push(`<feOffset in="shb" dx="${dx}" dy="${dy}" result="sho"/>`);
      ops.push(`<feFlood flood-color="${esc(clr)}" flood-opacity="${alpha}" result="shc"/>`);
      ops.push(`<feComposite in="shc" in2="sho" operator="in" result="sh"/>`);
      under.push(`<feMergeNode in="sh"/>`);
    }
    if (fx.glow) {
      const rad = rnd(fx.glowSize ?? 5), alpha = rnd(fx.glowAlpha ?? 0.7);
      ops.push(`<feGaussianBlur in="${curAlpha}" stdDeviation="${rad}" result="glb"/>`);
      ops.push(`<feFlood flood-color="${esc(fx.glow)}" flood-opacity="${alpha}" result="glc"/>`);
      ops.push(`<feComposite in="glc" in2="glb" operator="in" result="gl"/>`);
      under.push(`<feMergeNode in="gl"/>`);
    }
    let innerNode = "";
    if (shMode === "inner") {
      ops.push(`<feOffset dx="0" dy="3" in="${curAlpha}" result="io"/>`);
      ops.push(`<feGaussianBlur in="io" stdDeviation="2.5" result="ib"/>`);
      ops.push(`<feComposite in="${curAlpha}" in2="ib" operator="out" result="iinv"/>`);
      ops.push(`<feFlood flood-color="#000" flood-opacity=".32" result="ic"/>`);
      ops.push(`<feComposite in="ic" in2="iinv" operator="in" result="ish"/>`);
      innerNode = `<feMergeNode in="ish"/>`;
    }
    ops.push(`<feMerge>${under.join("")}<feMergeNode in="${cur}"/>${innerNode}</feMerge>`);
    defs.push(`<filter id="${id}" x="-45%" y="-45%" width="190%" height="200%">${ops.join("")}</filter>`);
    return id;
  };
  const body: string[] = [];
  const textLayer: string[] = [];
  let k = 0;
  for (const it of r.items) {
    const { s } = it;
    k++;
    const parts: string[] = [];
    const tfA = it.tf ? ` transform="${it.tf}"` : "";
    const fx = it.fx;
    const fid = composeFx(fx, it.shadow);
    const flatGradFallback = it.stops && (s.w < 0.5 || s.h < 0.5) ? it.stops[0]?.[1] ?? it.fill : null;
    const fillAttr = it.pattern
      ? `url(#${pattern(it.pattern)})`
      : it.fill === null
        ? "none"
        : flatGradFallback
          ? flatGradFallback
          : it.stops
            ? `url(#${grad(it.stops, it.gradAngle ?? 90, it.gradType ?? "linear")})`
            : it.fill;
    const strokeAlphaA = it.lineAlpha < 1 ? ` stroke-opacity="${rnd(it.lineAlpha)}"` : "";
    const base = `fill="${fillAttr}"${it.line ? ` stroke="${it.line}" stroke-width="${it.lw}" stroke-linejoin="round"${strokeAlphaA}${it.dash ? ` stroke-dasharray="${it.dash}"` : ""}` : ""}${it.opacity < 1 ? ` opacity="${rnd(it.opacity)}"` : ""}${it.fillAlpha < 1 ? ` fill-opacity="${rnd(it.fillAlpha)}"` : ""}`;
    const ex = it.extrude;
    const baseHex = toHexColor(it.fill) ?? toHexColor(it.stops?.[0]?.[1]) ?? "#4472c4";
    if (ex) {
      const hasVec = it.exVec && Math.hypot(it.exVec[0], it.exVec[1]) >= 0.04;
      const vx = hasVec ? it.exVec![0] : 0.45;
      const vy = hasVec ? it.exVec![1] : 1;
      const maxEx = Math.min(ex, 40);
      const isDark = lum(baseHex) < 0.16;
      for (let e = maxEx; e > 0; e -= 1) {
        const t = e / maxEx;
        const dx = rnd(e * vx), dy = rnd(e * vy);
        const exTf = it.tf ? `translate(${dx} ${dy}) ${it.tf}` : `translate(${dx} ${dy})`;
        const sideClr = isDark ? tint(baseHex, 0.14 + (1 - t) * 0.14) : shade(baseHex, 0.14 + t * 0.16);
        parts.push(`<path d="${it.d}" transform="${exTf}" fill="${sideClr}" stroke="${sideClr}" stroke-width="0.6" stroke-linejoin="round"/>`);
      }
    }
    if (fx.reflection && (it.fill || it.pattern)) {
      const reflY = s.y + s.h + 3;
      const reflH = Math.max(4, s.h * 0.55);
      const rMid = `${u}rm${k}`;
      const rGid = `${u}rg${k}`;
      defs.push(`<linearGradient id="${rGid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${rnd(fx.reflAlpha ?? 0.34)}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
      defs.push(`<mask id="${rMid}" maskUnits="userSpaceOnUse" x="${rnd(s.x - s.w * 0.6)}" y="${rnd(reflY - 2)}" width="${rnd(s.w * 2.2)}" height="${rnd(reflH + 4)}"><rect x="${rnd(s.x - s.w * 0.6)}" y="${rnd(reflY)}" width="${rnd(s.w * 2.2)}" height="${rnd(reflH)}" fill="url(#${rGid})"/></mask>`);
      const reflTf = `translate(0 ${rnd(2 * (s.y + s.h) + 3)}) scale(1 -1)${it.tf ? " " + it.tf : ""}`;
      parts.push(`<g mask="url(#${rMid})"><path d="${it.d}" transform="${reflTf}" fill="${fillAttr}"/></g>`);
    }
    if (s.role === "line" || s.kind === "line") {
      const mClr = it.line ?? "#888";
      const ms = it.headEnd ? ` marker-start="url(#${marker(it.headEnd, mClr, true)})"` : "";
      const me = it.tailEnd ? ` marker-end="url(#${marker(it.tailEnd, mClr, false)})"` : "";
      parts.push(`<path d="${it.d}"${tfA} fill="none" stroke="${mClr}" stroke-width="${it.lw || 1.5}" stroke-linecap="round" stroke-linejoin="round"${strokeAlphaA}${it.dash ? ` stroke-dasharray="${it.dash}"` : ""}${it.opacity < 1 ? ` opacity="${it.opacity}"` : ""}${ms}${me}/>`);
    } else {
      parts.push(`<path d="${it.d}"${tfA} ${base}${fid ? ` filter="url(#${fid})"` : ""}/>`);
      const bev = fx.bevel === "hard" ? 2 : fx.bevel === "soft" ? 1 : it.bevel;
      if (bev && (it.fill || it.stops)) {
        const cid = `${u}c${k}`;
        const rimStops: [number, string, number][] = bev === 2
          ? [[0, "#ffffff", 0.62], [0.32, "#ffffff", 0.18], [0.5, "#ffffff", 0], [0.7, "#000000", 0.1], [1, "#000000", 0.26]]
          : [[0, "#ffffff", 0.54], [0.36, "#ffffff", 0.14], [0.52, "#ffffff", 0], [0.74, "#000000", 0.06], [1, "#000000", 0.18]];
        const sheenStops: [number, string, number][] = [[0, "#ffffff", bev === 2 ? 0.3 : 0.26], [0.42, "#ffffff", 0], [1, "#ffffff", 0]];
        const bg = grad(rimStops, 90);
        const sg = grad(sheenStops, 90);
        defs.push(`<clipPath id="${cid}"><path d="${it.d}"${tfA}/></clipPath>`);
        parts.push(`<path d="${it.d}"${tfA} fill="none" stroke="url(#${bg})" stroke-width="${bev === 2 ? 8 : 6}" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#${cid})"/>`);
        parts.push(`<path d="${it.d}"${tfA} fill="url(#${sg})" clip-path="url(#${cid})"/>`);
      }
      if (it.img || it.picPlaceholder) {
        const isMirrored = it.tf.includes("scale(-1 1)");
        if (it.img) {
          const cid = `${u}i${k}`, is = it.imgSpec;
          defs.push(`<clipPath id="${cid}"><path d="${it.d}"${tfA}/></clipPath>`);
          const sc = is?.scale ?? 1, ox = (is?.posX ?? 0) + (is?.cropX ?? 0), oy = (is?.posY ?? 0) + (is?.cropY ?? 0);
          const iw = s.w * sc, ih = s.h * sc;
          const ixBase = s.x + (s.w - iw) / 2 + ox, iy = s.y + (s.h - ih) / 2 + oy;
          const ix = isMirrored ? r.W - (ixBase + iw) : ixBase;
          if (is?.bg) parts.push(`<path d="${it.d}"${tfA} fill="${esc(is.bg)}"/>`);
          const imgTf = !isMirrored && it.tf ? ` transform="${it.tf}"` : isMirrored && it.textTf ? ` transform="${it.textTf}"` : "";
          parts.push(`<image href="${esc(it.img)}" xlink:href="${esc(it.img)}" x="${rnd(ix)}" y="${rnd(iy)}" width="${rnd(iw)}" height="${rnd(ih)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${cid})"${imgTf}/>`);
          if (is?.border) parts.push(`<path d="${it.d}"${tfA} fill="none" stroke="${esc(is.border)}" stroke-width="${rnd(is.borderW ?? 2)}"/>`);
        } else if (it.avatarInitials) {
          const cx = s.x + s.w / 2, cy = s.y + s.h / 2, fs = Math.max(9, Math.min(s.w, s.h) * 0.38);
          const px = r.W && isMirrored ? r.W - cx : cx;
          const avTf = it.textTf ? ` transform="${it.textTf}"` : "";
          parts.push(`<text${avTf} x="${rnd(px)}" y="${rnd(cy + fs * 0.35)}" font-family="${FF.replace(/"/g, "'")}" font-size="${rnd(fs)}" font-weight="600" text-anchor="middle" fill="#fff" fill-opacity=".95" style="pointer-events:none;user-select:none">${esc(it.avatarInitials)}</text>`);
        } else if (!it.exportMode) {
          const cx = s.x + s.w / 2, cy = s.y + s.h / 2, q = Math.min(s.w, s.h) * 0.24;
          const px = r.W && isMirrored ? r.W - cx : cx;
          const phTf = it.textTf ? ` transform="${it.textTf}"` : "";
          parts.push(`<g${phTf} fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="${rnd(Math.max(1.2, q * 0.12))}" stroke-linecap="round" stroke-linejoin="round"><rect x="${rnd(px - q)}" y="${rnd(cy - q * 0.72)}" width="${rnd(q * 2)}" height="${rnd(q * 1.44)}" rx="${rnd(q * 0.22)}"/><circle cx="${rnd(px + q * 0.44)}" cy="${rnd(cy - q * 0.26)}" r="${rnd(q * 0.16)}"/><path d="M${rnd(px - q * 0.72)} ${rnd(cy + q * 0.48)}L${rnd(px - q * 0.16)} ${rnd(cy - q * 0.08)}L${rnd(px + q * 0.26)} ${rnd(cy + q * 0.28)}L${rnd(px + q * 0.56)} ${rnd(cy + q * 0.02)}L${rnd(px + q * 0.78)} ${rnd(cy + q * 0.48)}"/></g>`);
        }
      }
    }
    const t = it.text;
    if (t) {
      const wa = t.wa;
      let fillT = t.color, stroke = "", flt = "";
      if (wa) {
        fillT = Array.isArray(wa.fill) ? `url(#${grad(wa.fill.map((c, i, a) => [a.length > 1 ? i / (a.length - 1) : 0, c] as [number, string]))})` : wa.fill;
        if (wa.stroke) stroke = ` stroke="${wa.stroke}" stroke-width="${wa.sw ?? 0.8}" paint-order="stroke"`;
        if (wa.shadow) flt = ` filter="url(#${filt("sh")})"`;
        if (wa.glow) flt = ` filter="url(#${filt("glow", `${wa.glow}|4|0.7`)})"`;
      }
      if (t.grad) fillT = `url(#${grad([[0, t.grad[0]], [1, t.grad[1]]], 0)})`;
      if (t.outline) stroke = ` stroke="${t.outline}" stroke-width="0.8" paint-order="stroke"`;
      if (t.shadow) flt = ` filter="url(#${filt("sh")})"`;
      if (t.glow) flt = ` filter="url(#${filt("glow", `${t.glow}|4|0.75`)})"`;
      const anchor = t.ta === "l" ? "start" : t.ta === "r" ? "end" : "middle";
      const stepY = t.lh + (t.spaceAfter ?? 0);
      const tspans = t.lines.map((ln, i) => `<tspan x="${rnd(t.x)}" y="${rnd(t.y0 + i * stepY)}">${esc(ln.replace(/ {2,}/g, (x) => "\u00a0".repeat(x.length))) || "\u00a0"}</tspan>`).join("");
      const tcx = r.W && it.tf.includes("scale(-1 1)") ? r.W - (t.box[0] + t.box[2] / 2) : t.box[0] + t.box[2] / 2;
      const tcy = t.box[1] + t.box[3] / 2;
      const rotVert = t.dir === "vert" ? `rotate(-90 ${rnd(tcx)} ${rnd(tcy)})` : "";
      const fullTextTf = [it.textTf ?? "", rotVert].filter(Boolean).join(" ");
      const textTfA = fullTextTf ? ` transform="${fullTextTf}"` : "";
      const textEl = `<text${textTfA} font-family="${t.font ? esc(t.font) + "," : ""}${FF.replace(/"/g, "'")}" font-size="${rnd(t.size)}" text-anchor="${anchor}" fill="${fillT}"${stroke}${flt}${t.bold ? ' font-weight="700"' : ""}${t.italic ? ' font-style="italic"' : ""}${t.underline || t.strike ? ` text-decoration="${[t.underline ? "underline" : "", t.strike ? "line-through" : ""].filter(Boolean).join(" ")}"` : ""}${t.placeholder ? ' opacity=".7"' : ""} style="pointer-events:none;user-select:none">${tspans}</text>`;
      if (r.overlayText) textLayer.push(textEl);
      else parts.push(textEl);
    }
    if (it.selectable && opts.selectable !== false) {
      const x = s.x, y = s.y, w = s.w, h = s.h;
      const bx = it.tf.includes("scale(-1 1)") ? r.W - x - w : x;
      const selTf = it.textTf ? ` transform="${it.textTf}"` : "";
      parts.push(`<rect class="sa-sel"${selTf} x="${rnd(bx)}" y="${rnd(y)}" width="${rnd(w)}" height="${rnd(h)}" fill="none" stroke="none" display="none"/>`);
    }
    body.push(`<g class="sa-shp"${s.nid && !s.arrow ? ` data-nid="${s.nid}"` : ""}>${parts.join("")}</g>`);
  }
  if (textLayer.length) body.push(`<g class="sa-text-layer" style="pointer-events:none">${textLayer.join("")}</g>`);
  let scene = "";
  if (r.scene === "birds") scene = ` transform="translate(${rnd(r.W * 0.06)} 0) skewX(-9) scale(1 .96)"`;
  if (r.scene === "sunset") scene = ` transform="rotate(-2.5 ${r.W / 2} ${r.H / 2})"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" class="sa-svg" width="${r.W}" height="${r.H}" viewBox="0 0 ${r.W} ${r.H}" overflow="visible" role="img"><defs>${defs.join("")}</defs><rect class="sa-bg" width="${r.W}" height="${r.H}" fill="transparent"/><g${scene}>${body.join("")}</g></svg>`;
}

export const renderModel = (m: SAModel) => toSVG(resolve(m), m.uid);

/* ---------- gallery thumbnails / preview ---------- */
const thumbCache = new Map<string, string>();
export function thumbSVG(l: LayoutDef, w = 74, h = 56): string {
  const key = `${l.id}:${w}x${h}`;
  const c = thumbCache.get(key);
  if (c) return c;
  const m = { v: 1 as const, uid: "t" + l.id, layout: l.id, colors: "accent1_2", style: "simple", rtl: false, w: 320, h: Math.round(320 * (h / w)), wrap: "inline", nodes: sampleNodes(l) };
  const r = resolve(m, { thumb: true, noText: true });
  const svg = toSVG(r, m.uid, { selectable: false }).replace(/width="\d+" height="\d+"/, `width="${w}" height="${h}"`);
  thumbCache.set(key, svg);
  return svg;
}
export function previewSVG(l: LayoutDef, colors: string, style: string, w = 320, h = 220): string {
  const m = { v: 1 as const, uid: "p" + l.id, layout: l.id, colors, style, rtl: false, w, h, wrap: "inline", nodes: sampleNodes(l) };
  return toSVG(resolve(m), m.uid, { selectable: false });
}
export function swatchSVG(colors: string, style: string, w = 64, h = 44): string {
  const l = layoutById("default");
  const m = { v: 1 as const, uid: `s${colors}${style}`.replace(/\W/g, ""), layout: "default", colors, style, rtl: false, w: 240, h: Math.round(240 * (h / w)), wrap: "inline", nodes: sampleNodes(l).slice(0, 3) };
  const r = resolve(m, { noText: true });
  return toSVG(r, m.uid, { selectable: false }).replace(/width="\d+" height="\d+"/, `width="${w}" height="${h}"`);
}
