import { findNode, mix, readable, schemeById, shade, styleById, tint, waById, type FxSpec, type SAModel, type SANode, type WAStyle } from "./model";
import { layoutById, sampleNodes, visibleNodes, type LayoutDef } from "./layouts";
import { FF, fit, pathOf, textBox, type Shp } from "./shapes";

export interface RText { lines: string[]; size: number; color: string; bold: boolean; italic: boolean; underline: boolean; strike: boolean; font?: string; ta: "l" | "c" | "r"; va: "t" | "m" | "b"; x: number; y0: number; lh: number; placeholder: boolean; wa?: WAStyle; outline?: string; box: [number, number, number, number] }
export interface RItem {
  s: Shp; d: string; tf: string; fill: string | null; stops?: [number, string][]; line: string | null; lw: number; dash?: string; opacity: number; fillAlpha: number; gradAngle?: number;
  fx: FxSpec; extrude: number; bevel: number; shadow: number; text: RText | null; img?: string; picPlaceholder: boolean; avatarInitials?: string; exportMode?: boolean; selectable: boolean;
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
    if (nd?.shape && nd.shape !== s.kind && ["rect", "round", "ellipse", "roundTop", "hexagon", "diamond", "triangle", "trapezoid", "chevron", "homePlate"].includes(s.kind) && ["node", "child", "accent"].includes(s.role)) s = { ...s, kind: nd.shape, tb: undefined };
    let p = scheme.paint(s.ci, n, s.role);
    if (o.thumb) p = s.role === "node" || s.role === "accent" ? { fill: "#b4c2d6", line: "#ffffff", text: "#000" } : s.role === "child" ? { fill: "#e1e8f1", line: "#b4c2d6", text: "#000" } : s.role === "conn" ? { fill: "#cfd9e6", line: null, text: "#000" } : s.role === "bg" ? { fill: "#e9eef5", line: null, text: "#000" } : { fill: null, line: "#8fa0b8", text: "#000" };
    let fill = p.fill, line = p.line;
    let lw = s.role === "line" ? (s.lineW ?? 1.75) : fill && p.line === "#ffffff" ? style.lineW : p.line ? Math.max(style.lineW, fill === "#ffffff" ? 1.75 : 1) : 0;
    if (style.id === "white" && fill && s.role !== "line") lw = 3;
    if (fill && line === "#ffffff" && !style.whiteLine) line = shade(fill, 0.35);
    let opacity = (p.opacity ?? 1) * (s.op ?? 1);
    const fx: FxSpec = { ...(nd?.fx ?? {}) };
    if (nd) {
      if (nd.fill !== undefined) fill = nd.fill;
      if (nd.line !== undefined) line = nd.line;
      if (nd.lineW !== undefined) lw = nd.lineW;
      if (nd.fill && !nd.tx?.color) p = { ...p, text: readable(nd.fill) };
      if (nd.grad && !nd.tx?.color) p = { ...p, text: readable(nd.grad.a) };
    }
    const colored = !!fill && fill.toLowerCase() !== "#ffffff" && ["node", "child", "accent", "conn"].includes(s.role);
    let stops: [number, string][] | undefined;
    if (fill && colored && !(nd && nd.fill)) {
      const g = style.grad;
      if (g === 1) stops = [[0, tint(fill, 0.2)], [1, fill]];
      else if (g === 2) stops = [[0, tint(fill, 0.35)], [0.55, fill], [1, shade(fill, 0.12)]];
      else if (g === 3) stops = [[0, tint(fill, 0.32)], [0.5, tint(fill, 0.08)], [0.5, shade(fill, 0.1)], [1, fill]];
      else if (g === 4) stops = [[0, tint(fill, 0.6)], [0.45, fill], [0.5, shade(fill, 0.2)], [1, tint(fill, 0.35)]];
    }
    let gradAngle: number | undefined;
    if (nd?.grad && ["node", "child", "accent", "conn", "bg"].includes(s.role)) { stops = [[0, nd.grad.a], [1, nd.grad.b]]; gradAngle = nd.grad.angle; fill = nd.grad.a; }
    const fillAlpha = nd?.alpha !== undefined ? Math.max(0, Math.min(1, nd.alpha)) : 1;
    const sel = !!s.nid && !s.arrow;
    const hasShadow = style.shadow && ["node", "child", "accent"].includes(s.role) && fill ? style.shadow : 0;
    let text: RText | null = null;
    if (!s.noText && !o.noText) {
      const [tx, ty, tw, th] = textBox(s);
      const bullets = (s.bullets ?? []).map((b) => b.trim()).filter(Boolean).map((b) => "•  " + b);
      const main = (s.text ?? "").length ? s.text!.split("\n") : [];
      let lines = [...main, ...bullets];
      let placeholder = false;
      if (!lines.length && s.nid && !(nd && nd.img && s.pic) && !o.exportMode && !s.bullets?.length) { lines = ["[Текст]"]; placeholder = true; }
      if (s.pic && !placeholder && !lines.length) lines = [];
      if (lines.length) {
        const t = nd?.tx ?? {};
        const bold = t.bold ?? !!s.bold;
        const roleCap = s.role === "label" ? 15 : s.role === "child" ? 14 : s.bullets?.length ? 15 : 19;
        const maxSz = t.size ? t.size : Math.min(roleCap, Math.max(9, th * 0.36));
        let fr = fit(lines, Math.max(4, tw), Math.max(4, th), maxSz, t.size ? Math.min(t.size, 5) : 9, bold);
        if (!t.size && fr.size === 9 && (fr.lines.length * fr.size * 1.18 > th || fr.lines.some((ln) => ln.length > 0 && ln.length * fr.size * 0.52 > tw + 2))) {
          fr = fit(lines, Math.max(4, tw), Math.max(4, th), 9, 5, bold);
        }
        const wa = waById(t.wa);
        const ta = t.ta ?? s.ta ?? "c";
        const rtl = m.rtl ? (ta === "l" ? "r" : ta === "r" ? "l" : "c") : ta;
        const lh = fr.size * 1.18;
        const va = t.va ?? s.va ?? "m";
        const hTot = fr.lines.length * lh;
        const yTop = va === "t" ? ty : va === "b" ? ty + th - hTot : ty + (th - hTot) / 2;
        const color = t.color ?? (placeholder ? mix(p.text, fill ?? "#ffffff", 0.35) : p.text);
        text = { lines: fr.lines, size: fr.size, color, bold: bold || !!wa?.bold, italic: !!t.italic || !!wa?.italic, underline: !!t.underline, strike: !!t.strike, font: t.font, ta: rtl as "l" | "c" | "r", va, x: rtl === "l" ? tx + 2 : rtl === "r" ? tx + tw - 2 : tx + tw / 2, y0: yTop + fr.size * 0.92, lh, placeholder, wa, outline: t.outline, box: [tx, ty, tw, th] };
        if (!t.size) (bySize[s.role] ??= []).push(fr.size);
      }
    }
    // mirror (right-to-left) applies to geometry only
    let tf = "";
    if (m.rtl) tf += `translate(${W} 0) scale(-1 1) `;
    if (s.rot) tf += `rotate(${rnd(s.rot)} ${rnd(s.x + s.w / 2)} ${rnd(s.y + s.h / 2)})`;
    const avatarInitials = !!s.pic && !nd?.img && m.layout === "hierPic" && nd?.text?.trim()
      ? nd.text.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("")
      : undefined;
    items.push({ s, d: pathOf(s), tf: tf.trim(), fill, stops, line, lw, dash: dashArray(nd?.dash, lw), opacity, fillAlpha, gradAngle, fx, extrude: style.extrude && fill && ["node", "child", "accent"].includes(s.role) ? style.extrude : 0, bevel: style.bevel && fill && ["node", "child", "accent"].includes(s.role) ? style.bevel : 0, shadow: hasShadow, text, img: nd?.img, picPlaceholder: !!s.pic && !nd?.img, avatarInitials, exportMode: !!o.exportMode, selectable: sel });
  }
  // equal font sizes inside one role (Word's primFontSz "equ")
  for (const it of items) {
    if (!it.text || it.text.placeholder) continue;
    const arr = bySize[it.s.role];
    if (arr && arr.length > 1 && !(it.s.nid && findNode(m.nodes, it.s.nid)?.tx?.size)) {
      const mn = Math.min(...arr.filter((x) => x > 4));
      if (mn < it.text.size) { it.text.size = mn; it.text.lh = mn * 1.18; const [, ty, , th] = it.text.box; const hTot = it.text.lines.length * it.text.lh; const va = it.text.va; it.text.y0 = (va === "t" ? ty : va === "b" ? ty + th - hTot : ty + (th - hTot) / 2) + mn * 0.92; }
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
  const grad = (stops: [number, string][], angle = 90) => {
    const key = stops.map((x) => x.join("@")).join("|") + "#" + angle;
    let id = gradIds.get(key);
    if (!id) { id = `${u}g${gradIds.size}`; gradIds.set(key, id); defs.push(`<linearGradient id="${id}" x1="${rnd(0.5 - Math.cos((angle * Math.PI) / 180) / 2)}" y1="${rnd(0.5 - Math.sin((angle * Math.PI) / 180) / 2)}" x2="${rnd(0.5 + Math.cos((angle * Math.PI) / 180) / 2)}" y2="${rnd(0.5 + Math.sin((angle * Math.PI) / 180) / 2)}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`); }
    return id;
  };
  const filters = new Set<string>();
  const filt = (kind: string, arg = ""): string => {
    const id = `${u}f_${kind}${arg ? "_" + arg.replace(/[^a-z0-9]/gi, "") : ""}`;
    if (filters.has(id)) return id;
    filters.add(id);
    if (kind === "sh") defs.push(`<filter id="${id}" x="-20%" y="-20%" width="145%" height="160%"><feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity=".38"/></filter>`);
    if (kind === "ish") defs.push(`<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feOffset dx="0" dy="3" in="SourceAlpha" result="o"/><feGaussianBlur in="o" stdDeviation="2.5" result="b"/><feComposite in="SourceAlpha" in2="b" operator="out" result="inv"/><feFlood flood-color="#000" flood-opacity=".55" result="c"/><feComposite in="c" in2="inv" operator="in" result="sh"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/></feMerge></filter>`);
    if (kind === "glow") defs.push(`<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/><feFlood flood-color="${arg}" flood-opacity=".7"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
    if (kind === "soft") defs.push(`<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="erode" radius="${+arg * 0.7}" result="e"/><feGaussianBlur in="e" stdDeviation="${arg}" result="b"/><feComposite in="SourceGraphic" in2="b" operator="in"/></filter>`);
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
    const fid = fx.glow ? filt("glow", fx.glow) : fx.soft ? filt("soft", String(fx.soft)) : (fx.shadow ?? (it.shadow === 1 ? "outer" : it.shadow === 2 ? "inner" : "")) === "outer" ? filt("sh") : (fx.shadow ?? (it.shadow === 2 ? "inner" : "")) === "inner" ? filt("ish") : "";
    const fillAttr = it.fill === null ? "none" : it.stops ? `url(#${grad(it.stops, it.gradAngle ?? 90)})` : it.fill;
    const base = `fill="${fillAttr}"${it.line ? ` stroke="${it.line}" stroke-width="${it.lw}" stroke-linejoin="round"${it.dash ? ` stroke-dasharray="${it.dash}"` : ""}` : ""}${it.opacity < 1 ? ` opacity="${rnd(it.opacity)}"` : ""}${it.fillAlpha < 1 ? ` fill-opacity="${rnd(it.fillAlpha)}"` : ""}`;
    const ex = fx.bevel ? 0 : it.extrude;
    if (ex) for (let e = Math.min(ex, 9); e > 0; e -= 1.5) parts.push(`<path d="${it.d}"${tfA ? ` transform="${it.tf} translate(${rnd(e * 0.45)} ${rnd(e)})"` : ` transform="translate(${rnd(e * 0.45)} ${rnd(e)})"`} fill="${shade(it.fill ?? "#888", 0.38)}"/>`);
    if (fx.reflection && it.fill) parts.push(`<path d="${it.d}" transform="${it.tf ? it.tf + " " : ""}translate(0 ${rnd(2 * s.y + s.h + 3)}) scale(1 -1)" fill="${it.fill}" opacity=".22"/>`);
    if (s.role === "line" || s.kind === "line") parts.push(`<path d="${it.d}"${tfA} fill="none" stroke="${it.line ?? "#888"}" stroke-width="${it.lw || 1.5}" stroke-linecap="round" stroke-linejoin="round"${it.opacity < 1 ? ` opacity="${it.opacity}"` : ""}/>`);
    else {
      parts.push(`<path d="${it.d}"${tfA} ${base}${fid ? ` filter="url(#${fid})"` : ""}/>`);
      const bev = fx.bevel === "hard" ? 2 : fx.bevel === "soft" ? 1 : it.bevel;
      if (bev && it.fill) {
        const cid = `${u}c${k}`, bg = grad([[0, "#ffffff"], [0.5, "#ffffff"], [0.5, "#000000"], [1, "#000000"]]);
        defs.push(`<clipPath id="${cid}"><path d="${it.d}"${tfA}/></clipPath>`);
        parts.push(`<path d="${it.d}"${tfA} fill="none" stroke="url(#${bg})" stroke-opacity="${bev === 2 ? 0.38 : 0.22}" stroke-width="${bev === 2 ? 7 : 4}" clip-path="url(#${cid})"/>`);
      }
      if (it.img || it.picPlaceholder) {
        if (it.img) {
          const cid = `${u}i${k}`;
          defs.push(`<clipPath id="${cid}"><path d="${it.d}"${tfA}/></clipPath>`);
          parts.push(`<image href="${esc(it.img)}" x="${rnd(s.x)}" y="${rnd(s.y)}" width="${rnd(s.w)}" height="${rnd(s.h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${cid})"/>`);
        } else if (it.avatarInitials) {
          const cx = s.x + s.w / 2, cy = s.y + s.h / 2, fs = Math.max(9, Math.min(s.w, s.h) * 0.38);
          const px = r.W && it.tf.startsWith("translate") ? r.W - cx : cx;
          parts.push(`<text x="${rnd(px)}" y="${rnd(cy + fs * 0.35)}" font-family="${FF.replace(/"/g, "'")}" font-size="${rnd(fs)}" font-weight="600" text-anchor="middle" fill="#fff" fill-opacity=".95" style="pointer-events:none;user-select:none">${esc(it.avatarInitials)}</text>`);
        } else if (!it.exportMode) {
          // Subtle edit-state frame/camera outline (never masquerades as an actual inserted photo).
          const cx = s.x + s.w / 2, cy = s.y + s.h / 2, q = Math.min(s.w, s.h) * 0.24;
          const px = r.W && it.tf.startsWith("translate") ? r.W - cx : cx;
          parts.push(`<g fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="${rnd(Math.max(1.2, q * 0.12))}" stroke-linecap="round" stroke-linejoin="round"><rect x="${rnd(px - q)}" y="${rnd(cy - q * 0.72)}" width="${rnd(q * 2)}" height="${rnd(q * 1.44)}" rx="${rnd(q * 0.22)}"/><circle cx="${rnd(px + q * 0.44)}" cy="${rnd(cy - q * 0.26)}" r="${rnd(q * 0.16)}"/><path d="M${rnd(px - q * 0.72)} ${rnd(cy + q * 0.48)}L${rnd(px - q * 0.16)} ${rnd(cy - q * 0.08)}L${rnd(px + q * 0.26)} ${rnd(cy + q * 0.28)}L${rnd(px + q * 0.56)} ${rnd(cy + q * 0.02)}L${rnd(px + q * 0.78)} ${rnd(cy + q * 0.48)}"/></g>`);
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
        if (wa.glow) flt = ` filter="url(#${filt("glow", wa.glow)})"`;
      }
      if (t.outline) stroke = ` stroke="${t.outline}" stroke-width="0.8" paint-order="stroke"`;
      const anchor = t.ta === "l" ? "start" : t.ta === "r" ? "end" : "middle";
      const tspans = t.lines.map((ln, i) => `<tspan x="${rnd(t.x)}" y="${rnd(t.y0 + i * t.lh)}">${esc(ln.replace(/ {2,}/g, (x) => "\u00a0".repeat(x.length))) || "\u00a0"}</tspan>`).join("");
      const textEl = `<text font-family="${t.font ? esc(t.font) + "," : ""}${FF.replace(/"/g, "'")}" font-size="${rnd(t.size)}" text-anchor="${anchor}" fill="${fillT}"${stroke}${flt}${t.bold ? ' font-weight="700"' : ""}${t.italic ? ' font-style="italic"' : ""}${t.underline || t.strike ? ` text-decoration="${[t.underline ? "underline" : "", t.strike ? "line-through" : ""].filter(Boolean).join(" ")}"` : ""}${t.placeholder ? ' opacity=".7"' : ""} style="pointer-events:none;user-select:none">${tspans}</text>`;
      if (r.overlayText) textLayer.push(textEl);
      else parts.push(textEl);
    }
    if (it.selectable && opts.selectable !== false) {
      const x = s.x, y = s.y, w = s.w, h = s.h;
      const bx = it.tf.startsWith("translate") ? r.W - x - w : x;
      parts.push(`<rect class="sa-sel" x="${rnd(bx)}" y="${rnd(y)}" width="${rnd(w)}" height="${rnd(h)}"/>`);
    }
    body.push(`<g class="sa-shp"${s.nid && !s.arrow ? ` data-nid="${s.nid}"` : ""}>${parts.join("")}</g>`);
  }
  if (textLayer.length) body.push(`<g class="sa-text-layer" style="pointer-events:none">${textLayer.join("")}</g>`);
  let scene = "";
  if (r.scene === "birds") scene = ` transform="translate(${rnd(r.W * 0.06)} 0) skewX(-9) scale(1 .96)"`;
  if (r.scene === "sunset") scene = ` transform="rotate(-2.5 ${r.W / 2} ${r.H / 2})"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sa-svg" width="${r.W}" height="${r.H}" viewBox="0 0 ${r.W} ${r.H}" role="img"><defs>${defs.join("")}</defs><rect class="sa-bg" width="${r.W}" height="${r.H}" fill="transparent"/><g${scene}>${body.join("")}</g></svg>`;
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
