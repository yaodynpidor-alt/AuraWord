/* Floating-object model stored in the editor DOM as  <div class="aw-shape" data-*>  (single source of truth = data-* attributes;
 * the SVG preview is regenerated from them). Groups are <div class="aw-shape aw-group"> with child shapes (coordinates relative to the group). */
import { shapeSVG, shapeBevelSVG, isLinePrst } from "./geometry";

export type Wrap = "front" | "behind" | "inline" | "left" | "right";
export interface D3 { rx: number; ry: number; rz: number; depth: number; bevel: number; mat: string; light: string; persp: number }
export interface ShapeProps {
  prst: string; x: number; y: number; w: number; h: number; rot: number; fill: string; line: string; lw: number; dash: string; head: string; tail: string;
  wrap: Wrap; z: number; flipH: boolean; flipV: boolean; alt: string; name: string; opacity: number; shadow: boolean; tx: boolean; pts?: string; d3?: D3; group?: boolean;
  /** ECMA-376 ST_TextShapeType preset name for WordArt text warp (e.g. textArchUp, textWave1). */
  txWarp?: string;
  /** Serialized a:avLst guide list for a:prstTxWarp (e.g. "adj=10800000"). */
  txWarpAdj?: string;
  /** Serialized a:avLst guide list for a:prstGeom (shape adjustment handles). */
  geomAdj?: string;
  /** Original a:custGeom XML when custom geometry includes curves/arcs/subpaths. */
  custGeom?: string;
  /** Serialized linear/path gradient fill metadata for lossless a:gradFill round-trip. */
  grad?: string;
  /** wps:bodyPr attributes preserved on round-trip. */
  bodyAnchor?: string;
  bodyVert?: string;
  bodyRot?: number;
  bodyIns?: string;
  bodyWrap?: string;
  fromWordArt?: boolean;
  autofit?: string;
}
export const DEFAULT_D3: D3 = { rx: 0, ry: 0, rz: 0, depth: 0, bevel: 0, mat: "matte", light: "threePt", persp: 0 };
export const MATERIALS: [string, string][] = [["matte", "Матовый"], ["warmMatte", "Тёплый матовый"], ["plastic", "Пластик"], ["metal", "Металл"], ["dkEdge", "Тёмный край"], ["softEdge", "Мягкий край"], ["flat", "Плоский"], ["softmetal", "Мягкий металл"], ["clear", "Прозрачный"], ["powder", "Пудра"], ["translucentPowder", "Полупрозрачная пудра"]];
export const LIGHTS: [string, string][] = [["threePt", "Три точки"], ["balanced", "Сбалансированное"], ["soft", "Мягкое"], ["harsh", "Резкое"], ["flood", "Заливающее"], ["contrasting", "Контрастное"], ["morning", "Утро"], ["sunrise", "Рассвет"], ["sunset", "Закат"], ["chilly", "Прохладное"], ["freezing", "Морозное"], ["flat", "Плоское"], ["twoPt", "Две точки"], ["glow", "Свечение"], ["brightRoom", "Яркая комната"]];
/** Word's "3-D Rotation" presets (camera angles in degrees) */
export const D3_PRESETS: { name: string; rx: number; ry: number; rz: number; persp: number }[] = [
  { name: "Без поворота", rx: 0, ry: 0, rz: 0, persp: 0 },
  { name: "Изометрия, влево, вверх", rx: 35, ry: -45, rz: 0, persp: 0 },
  { name: "Изометрия, вправо, вверх", rx: 35, ry: 45, rz: 0, persp: 0 },
  { name: "Диметрия, сверху", rx: 20, ry: -25, rz: 0, persp: 0 },
  { name: "Перспектива, влево", rx: 0, ry: -30, rz: 0, persp: 45 },
  { name: "Перспектива, вправо", rx: 0, ry: 30, rz: 0, persp: 45 },
  { name: "Перспектива, сверху", rx: 30, ry: 0, rz: 0, persp: 45 },
  { name: "Перспектива, снизу", rx: -30, ry: 0, rz: 0, persp: 45 },
];

export const PX_EMU = 9525;
export const isShape = (n: Node | null | undefined): boolean => !!n && (n as HTMLElement).classList?.contains("aw-shape");
const num = (v: string | undefined, d: number) => { const n = parseFloat(v ?? ""); return isFinite(n) ? n : d; };

export function readShape(el: HTMLElement): ShapeProps {
  const d = el.dataset;
  let d3: D3 | undefined;
  if (d.d3) { const [rx, ry, rz, depth, bevel, mat, light, persp] = d.d3.split(","); d3 = { rx: num(rx, 0), ry: num(ry, 0), rz: num(rz, 0), depth: num(depth, 0), bevel: num(bevel, 0), mat: mat || "matte", light: light || "threePt", persp: num(persp, 0) }; }
  return {
    prst: d.prst ?? "rect", x: num(d.x, 0), y: num(d.y, 0), w: num(d.w, 120), h: num(d.h, 80), rot: num(d.rot, 0), fill: d.fill ?? "#4472c4", line: d.line ?? "#2f528f", lw: num(d.lw, 1.5), dash: d.dash ?? "solid",
    head: d.head ?? "none", tail: d.tail ?? "none", wrap: (d.wrap as Wrap) ?? "front", z: num(d.z, 1), flipH: d.fliph === "1", flipV: d.flipv === "1", alt: d.alt ?? "", name: d.name ?? "", opacity: num(d.op, 100),
    shadow: d.shadow === "1", tx: d.tx === "1", pts: d.pts, d3, group: el.classList.contains("aw-group"),
    txWarp: d.txwarp || undefined, txWarpAdj: d.txwarpAdj || undefined, geomAdj: d.geomAdj || undefined,
    custGeom: d.custGeom || undefined, grad: d.grad || undefined,
    bodyAnchor: d.bodyAnchor || undefined, bodyVert: d.bodyVert || undefined,
    bodyRot: d.bodyRot !== undefined ? num(d.bodyRot, 0) : undefined,
    bodyIns: d.bodyIns || undefined, bodyWrap: d.bodyWrap || undefined,
    fromWordArt: d.fromWordart === "1" ? true : undefined, autofit: d.autofit || undefined,
  };
}
export function writeShape(el: HTMLElement, p: Partial<ShapeProps>) {
  const set = (k: string, v: string | number | boolean | undefined | null) => { if (v === undefined) return; if (v === null || v === false || v === "") el.removeAttribute("data-" + k); else el.setAttribute("data-" + k, v === true ? "1" : String(typeof v === "number" ? +v.toFixed(2) : v)); };
  if (p.prst !== undefined) el.setAttribute("data-prst", p.prst);
  for (const k of ["x", "y", "w", "h", "rot", "lw", "z"] as const) if (p[k] !== undefined) el.setAttribute("data-" + k, String(+(p[k] as number).toFixed(2)));
  for (const k of ["fill", "line", "dash", "head", "tail", "wrap", "alt", "name", "pts"] as const) if (p[k] !== undefined) set(k, p[k]);
  if (p.opacity !== undefined) set("op", p.opacity === 100 ? "" : p.opacity);
  if (p.flipH !== undefined) set("fliph", p.flipH); if (p.flipV !== undefined) set("flipv", p.flipV);
  if (p.shadow !== undefined) set("shadow", p.shadow); if (p.tx !== undefined) set("tx", p.tx);
  if ("d3" in p) { const t = p.d3; if (!t || (!t.rx && !t.ry && !t.rz && !t.depth && !t.persp && !t.bevel)) el.removeAttribute("data-d3"); else el.setAttribute("data-d3", [t.rx, t.ry, t.rz, t.depth, t.bevel, t.mat, t.light, t.persp].join(",")); }
  if ("txWarp" in p) set("txwarp", p.txWarp ?? "");
  if ("txWarpAdj" in p) set("txwarp-adj", p.txWarpAdj ?? "");
  if ("geomAdj" in p) set("geom-adj", p.geomAdj ?? "");
  if ("custGeom" in p) set("cust-geom", p.custGeom ?? "");
  if ("grad" in p) set("grad", p.grad ?? "");
  if ("bodyAnchor" in p) set("body-anchor", p.bodyAnchor ?? "");
  if ("bodyVert" in p) set("body-vert", p.bodyVert ?? "");
  if ("bodyRot" in p) set("body-rot", p.bodyRot ?? "");
  if ("bodyIns" in p) set("body-ins", p.bodyIns ?? "");
  if ("bodyWrap" in p) set("body-wrap", p.bodyWrap ?? "");
  if ("fromWordArt" in p) set("from-wordart", p.fromWordArt ?? false);
  if ("autofit" in p) set("autofit", p.autofit ?? "");
}

const shade = (hex: string, k: number) => {
  const s = (hex || "").trim();
  let m = /^#?([0-9a-f]{6})$/i.exec(s);
  let h = m ? m[1] : "";
  if (!h) {
    m = /^#?([0-9a-f]{3})$/i.exec(s);
    if (m) h = m[1].split("").map((ch) => ch + ch).join("");
  }
  if (!h) return hex;
  const n = parseInt(h, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
};
const shadeSide = (hex: string, k: number) => {
  const s = (hex || "").trim();
  let m = /^#?([0-9a-f]{6})$/i.exec(s);
  let h = m ? m[1] : "";
  if (!h) {
    m = /^#?([0-9a-f]{3})$/i.exec(s);
    if (m) h = m[1].split("").map((ch) => ch + ch).join("");
  }
  if (!h) return hex;
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // Lift very dark fills softly instead of crushing extruded side walls to pure black
  if (lum < 0.16) {
    const t = Math.max(0.1, Math.min(0.32, (k - 0.5) * 0.6));
    const c = [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v + (255 - v) * t))));
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  return shade(hex, k);
};

export const TX_WARP_OPTIONS: [string, string][] = [
  ["", "Нет (обычный текст)"],
  ["textArchUp", "Дуга вверх"],
  ["textArchDown", "Дуга вниз"],
  ["textCircle", "Круг"],
  ["textButton", "Кнопка"],
  ["textCurveUp", "Кривая вверх"],
  ["textCurveDown", "Кривая вниз"],
  ["textWave1", "Волна 1"],
  ["textWave2", "Волна 2"],
  ["textDoubleWave1", "Двойная волна"],
  ["textWave4", "Волна 4"],
  ["textSlantUp", "Наклон вверх"],
  ["textSlantDown", "Наклон вниз"],
  ["textTriangle", "Треугольник вверх"],
  ["textTriangleInverted", "Треугольник вниз"],
  ["textChevron", "Шеврон вверх"],
  ["textChevronInverted", "Шеврон вниз"],
  ["textInflate", "Раздувание"],
  ["textDeflate", "Сжатие"],
  ["textInflateBottom", "Раздувание снизу"],
  ["textDeflateBottom", "Сжатие снизу"],
  ["textInflateTop", "Раздувание сверху"],
  ["textDeflateTop", "Сжатие сверху"],
  ["textDeflateInflate", "Вогнуто-выпуклый"],
  ["textDeflateInflateDeflate", "Двойное сжатие"],
  ["textCanUp", "Цилиндр вверх"],
  ["textCanDown", "Цилиндр вниз"],
  ["textArchUpPour", "Дуга вверх (заливка)"],
  ["textArchDownPour", "Дуга вниз (заливка)"],
  ["textCirclePour", "Круг (заливка)"],
  ["textButtonPour", "Кнопка (заливка)"],
  ["textRingInside", "Кольцо внутри"],
  ["textRingOutside", "Кольцо снаружи"],
  ["textFadeRight", "Затухание вправо"],
  ["textFadeLeft", "Затухание влево"],
  ["textFadeUp", "Затухание вверх"],
  ["textFadeDown", "Затухание вниз"],
  ["textCascadeUp", "Каскад вверх"],
  ["textCascadeDown", "Каскад вниз"],
  ["textStop", "Остановка"],
  ["textPlain", "Простой WordArt"],
  ["textNoShape", "Без фигуры"],
];

/** Honest browser-SVG preview fidelity classification for every ECMA-376 ST_TextShapeType preset.
 *  All 41 presets preserve their exact OOXML <a:prstTxWarp> + <a:avLst> round-trip without loss. */
export type TxWarpRenderMode = "none" | "path" | "transform" | "envelope-approx";
export const TX_WARP_RENDER_MODE: Record<string, TxWarpRenderMode> = {
  textNoShape: "none",
  textPlain: "none",
  textArchUp: "path",
  textArchDown: "path",
  textArchUpPour: "path",
  textArchDownPour: "path",
  textCircle: "path",
  textCirclePour: "path",
  textButton: "path",
  textButtonPour: "path",
  textRingInside: "path",
  textRingOutside: "path",
  textCurveUp: "path",
  textCurveDown: "path",
  textCanUp: "path",
  textCanDown: "path",
  textWave1: "path",
  textWave2: "path",
  textDoubleWave1: "path",
  textWave4: "path",
  textSlantUp: "transform",
  textSlantDown: "transform",
  textCascadeUp: "envelope-approx",
  textCascadeDown: "envelope-approx",
  textFadeRight: "envelope-approx",
  textFadeLeft: "envelope-approx",
  textFadeUp: "envelope-approx",
  textFadeDown: "envelope-approx",
  textTriangle: "envelope-approx",
  textTriangleInverted: "envelope-approx",
  textChevron: "envelope-approx",
  textChevronInverted: "envelope-approx",
  textStop: "envelope-approx",
  textInflate: "envelope-approx",
  textDeflate: "envelope-approx",
  textInflateBottom: "envelope-approx",
  textDeflateBottom: "envelope-approx",
  textInflateTop: "envelope-approx",
  textDeflateTop: "envelope-approx",
  textDeflateInflate: "envelope-approx",
  textDeflateInflateDeflate: "envelope-approx",
};

/** Default primary a:avLst guide name & value range for a given ST_TextShapeType preset. */
export function txWarpAdjSpec(prst: string): { name: string; min: number; max: number; step: number; def: number; label: string } {
  if (/^textArch(Up|Down)(Pour)?$|^textCircle(Pour)?$|^textButton(Pour)?$/i.test(prst)) {
    return { name: "adj", min: 0, max: 21600000, step: 150000, def: 10800000, label: "Угол дуги" };
  }
  if (/^textWave|textDoubleWave/i.test(prst)) {
    return { name: "adj1", min: 0, max: 25000, step: 500, def: 12500, label: "Амплитуда" };
  }
  if (/^textCurve|^textCan|^textFade|^textCascade|^textSlant|^textTriangle|^textChevron|^textInflate|^textDeflate|^textStop/i.test(prst)) {
    return { name: "adj", min: 0, max: 100000, step: 1000, def: 50000, label: "Интенсивность" };
  }
  return { name: "adj", min: 0, max: 100000, step: 1000, def: 50000, label: "Параметр" };
}

/** Read a numeric guide value from serialized a:avLst (e.g. "adj=val 10800000;adj2=val 5000"). */
export function getTxWarpAdjNum(raw: string | undefined, name: string, fallback: number): number {
  if (!raw) return fallback;
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    if (k !== name) continue;
    const v = part.slice(eq + 1).trim().replace(/^val\s+/i, "");
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

/** Update (or insert) one guide value in serialized a:avLst while preserving any other guides. */
export function setTxWarpAdjNum(raw: string | undefined, name: string, value: number): string {
  const entries = (raw || "").split(";").map((s) => s.trim()).filter(Boolean);
  const formatted = `${name}=val ${Math.round(value)}`;
  let replaced = false;
  const out = entries.map((e) => {
    const eq = e.indexOf("=");
    if (eq > 0 && e.slice(0, eq).trim() === name) { replaced = true; return formatted; }
    return e;
  });
  if (!replaced) out.push(formatted);
  return out.join(";");
}

const escSvg = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
let warpSeq = 0;

/** Normalized vertical envelope [top, bottom] (0..1 of box height) + optional horizontal scale/skew per char at t in [0..1]. */
function envelopeAt(prst: string, t: number, k: number): { top: number; bot: number; sx?: number; skewX?: number } {
  const s = Math.sin(Math.PI * t); // 0 -> 1 -> 0
  const m = 1 - Math.abs(2 * t - 1); // triangle 0 -> 1 -> 0
  const strength = Math.max(0.2, Math.min(1, k));
  switch (prst) {
    case "textFadeRight": {
      const half = 0.5 - 0.34 * t * strength;
      return { top: 0.5 - half, bot: 0.5 + half };
    }
    case "textFadeLeft": {
      const half = 0.5 - 0.34 * (1 - t) * strength;
      return { top: 0.5 - half, bot: 0.5 + half };
    }
    case "textFadeUp": {
      // Perspective receding upward: text leans inward toward top center
      return { top: 0.14, bot: 0.90, sx: 1 - 0.24 * strength, skewX: (t - 0.5) * 28 * strength };
    }
    case "textFadeDown": {
      // Perspective receding downward: text leans inward toward bottom center
      return { top: 0.10, bot: 0.86, sx: 1 - 0.24 * strength, skewX: -(t - 0.5) * 28 * strength };
    }
    case "textTriangle":
      return { top: 0.06 + 0.56 * (1 - m) * strength, bot: 0.94 };
    case "textTriangleInverted":
      return { top: 0.06, bot: 0.94 - 0.56 * (1 - m) * strength };
    case "textChevron": {
      const peak = 0.38 * (1 - m) * strength;
      return { top: 0.08 + peak, bot: 0.54 + peak };
    }
    case "textChevronInverted": {
      const dip = 0.38 * m * strength;
      return { top: 0.08 + dip, bot: 0.54 + dip };
    }
    case "textStop": {
      const chamfer = t < 0.25 ? (0.25 - t) / 0.25 : t > 0.75 ? (t - 0.75) / 0.25 : 0;
      const inset = 0.30 * chamfer * strength;
      return { top: 0.08 + inset, bot: 0.92 - inset };
    }
    case "textInflate": {
      const pinch = 0.30 * (1 - s) * strength;
      return { top: 0.04 + pinch, bot: 0.96 - pinch };
    }
    case "textDeflate": {
      const pinch = 0.30 * s * strength;
      return { top: 0.04 + pinch, bot: 0.96 - pinch };
    }
    case "textInflateBottom":
      return { top: 0.08, bot: 0.58 + 0.38 * s * strength };
    case "textDeflateBottom":
      return { top: 0.08, bot: 0.92 - 0.40 * s * strength };
    case "textInflateTop":
      return { top: 0.42 - 0.38 * s * strength, bot: 0.92 };
    case "textDeflateTop":
      return { top: 0.08 + 0.40 * s * strength, bot: 0.92 };
    case "textDeflateInflate": {
      // Mid-pinched top + arched bottom wave (distinct from symmetric textDeflate)
      const wave = 0.28 * s * strength;
      return { top: 0.08 + wave, bot: 0.92 - 0.14 * Math.sin(Math.PI * t) * strength + 0.10 * Math.cos(Math.PI * t) * strength };
    }
    case "textDeflateInflateDeflate": {
      // Double-pinched three-lobe envelope
      const lobe = 0.22 * (0.5 - 0.5 * Math.cos(4 * Math.PI * t)) * strength;
      return { top: 0.06 + lobe, bot: 0.94 - lobe };
    }
    case "textCascadeUp": {
      const shift = (1 - t) * 0.32 * strength;
      return { top: 0.08 + shift, bot: 0.92 - 0.12 * (1 - t) * strength };
    }
    case "textCascadeDown": {
      const shift = t * 0.32 * strength;
      return { top: 0.08 + shift, bot: 0.92 - 0.12 * t * strength };
    }
    default:
      return { top: 0.1, bot: 0.9 };
  }
}

/** Build an SVG preview of warped WordArt text (shared by live editor renderShape and PNG fallback export).
 *  Every one of the 41 ECMA-376 ST_TextShapeType presets yields a distinct, directionally accurate preview. */
export function buildTxWarpSvg(opts: {
  text: string; w: number; h: number; txWarp: string; txWarpAdj?: string;
  color: string; fontSize?: number; fontFamily?: string; bold?: boolean; italic?: boolean; uid?: string;
}): string {
  const w = Math.max(24, opts.w || 180);
  const h = Math.max(18, opts.h || 64);
  const txt = (opts.text || "").replace(/\s+/g, " ").trim();
  if (!txt) return "";
  const prst = opts.txWarp;
  const isPour = /Pour$/i.test(prst);
  const fs = Math.max(8, Math.min(96, opts.fontSize || Math.round(Math.min(h * (isPour ? 0.5 : 0.42), isPour ? 40 : 34))));
  const ff = (opts.fontFamily || "Aptos Display, Aptos, Calibri, Arial, sans-serif").replace(/"/g, "'");
  const fw = opts.bold ? "700" : "400";
  const fstyle = opts.italic ? "italic" : "normal";
  const col = opts.color || "#000000";
  const id = (opts.uid || `awp${++warpSeq}`).replace(/[^A-Za-z0-9_-]/g, "");
  const textAttrs = `font-family="${escSvg(ff)}" font-size="${fs}" font-weight="${fw}" font-style="${fstyle}" fill="${escSvg(col)}"`;
  const padX = Math.max(6, w * 0.05);
  const midX = w / 2, midY = h / 2;

  // 1. Plain / no warp
  if (prst === "textPlain" || prst === "textNoShape" || !prst) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible"><text x="${midX}" y="${midY}" text-anchor="middle" dominant-baseline="central" ${textAttrs}>${escSvg(txt)}</text></svg>`;
  }

  // 2. Baseline <textPath> warps (18 presets)
  if (/^textArchUp(Pour)?$|^textArchDown(Pour)?$|^textCircle(Pour)?$|^textButton(Pour)?$|^textRing(Inside|Outside)$/i.test(prst)) {
    const rawAdj = getTxWarpAdjNum(opts.txWarpAdj, "adj", 10800000);
    const bend = Math.max(0.2, Math.min(1.0, Math.abs(rawAdj) / 21600000 || 0.5));
    const isDown = /ArchDown|RingInside/i.test(prst);
    const isRingIn = prst === "textRingInside";
    const isRingOut = prst === "textRingOutside";
    const isCircle = /Circle/i.test(prst);
    const isButton = /Button/i.test(prst);
    const rx = Math.max(12, w * (isRingIn ? 0.35 : isRingOut ? 0.46 : isButton ? 0.43 : 0.44));
    const ry = Math.max(10, isCircle ? h * (isPour ? 0.42 : 0.36) : isRingIn ? h * 0.24 : isRingOut ? h * 0.46 : h * (0.28 + bend * 0.52));
    const cy = isDown ? midY - ry * (isRingIn ? 0.2 : 0.45) : midY + ry * (isRingOut ? 0.52 : isButton ? 0.36 : 0.45);
    const d = isButton
      ? `M ${(midX - rx).toFixed(1)},${(cy + ry * 0.1).toFixed(1)} C ${(midX - rx * 0.7).toFixed(1)},${(cy - ry * 0.95).toFixed(1)} ${(midX + rx * 0.7).toFixed(1)},${(cy - ry * 0.95).toFixed(1)} ${(midX + rx).toFixed(1)},${(cy + ry * 0.1).toFixed(1)}`
      : `M ${(midX - rx).toFixed(1)},${cy.toFixed(1)} A ${rx.toFixed(1)},${ry.toFixed(1)} 0 0 ${isDown ? 0 : 1} ${(midX + rx).toFixed(1)},${cy.toFixed(1)}`;
    const bandAttrs = isPour ? ` textLength="${Math.round(w * 0.82)}" lengthAdjust="spacingAndGlyphs"` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible"><defs><path id="${id}" d="${d}"/></defs><text ${textAttrs} dominant-baseline="central"><textPath href="#${id}" startOffset="50%" text-anchor="middle"${bandAttrs}>${escSvg(txt)}</textPath></text></svg>`;
  }
  if (prst === "textCurveUp" || prst === "textCurveDown" || prst === "textCanUp" || prst === "textCanDown") {
    const rawAdj = getTxWarpAdjNum(opts.txWarpAdj, "adj", 50000);
    const k = Math.max(0.15, Math.min(1, rawAdj / 100000));
    const isCan = /^textCan/i.test(prst);
    const isUp = /Up$/i.test(prst);
    const amp = h * (isCan ? 0.36 : 0.48) * k * (isUp ? -1 : 1);
    const endY = isCan ? midY - amp * 0.55 : midY - amp * 0.35;
    const ctrlY = isCan ? midY + amp * 1.15 : midY + amp * 1.45;
    const d = `M ${padX.toFixed(1)},${endY.toFixed(1)} Q ${midX.toFixed(1)},${ctrlY.toFixed(1)} ${(w - padX).toFixed(1)},${endY.toFixed(1)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible"><defs><path id="${id}" d="${d}"/></defs><text ${textAttrs} dominant-baseline="central"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${escSvg(txt)}</textPath></text></svg>`;
  }
  if (prst === "textWave1" || prst === "textWave2" || prst === "textDoubleWave1" || prst === "textWave4") {
    const rawAdj = getTxWarpAdjNum(opts.txWarpAdj, "adj1", 12500);
    const k = Math.max(0.15, Math.min(1.2, rawAdj / 12500));
    const amp = h * 0.28 * k;
    const dbl = prst === "textDoubleWave1" || prst === "textWave4";
    const inv = prst === "textWave2" || prst === "textWave4" ? -1 : 1;
    const d = dbl
      ? `M ${padX.toFixed(1)},${midY.toFixed(1)} C ${(w * 0.22).toFixed(1)},${(midY - amp * inv).toFixed(1)} ${(w * 0.36).toFixed(1)},${(midY + amp * inv).toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)} C ${(w * 0.64).toFixed(1)},${(midY - amp * inv).toFixed(1)} ${(w * 0.78).toFixed(1)},${(midY + amp * inv).toFixed(1)} ${(w - padX).toFixed(1)},${midY.toFixed(1)}`
      : `M ${padX.toFixed(1)},${midY.toFixed(1)} C ${(w * 0.3).toFixed(1)},${(midY - amp * 1.5 * inv).toFixed(1)} ${(w * 0.7).toFixed(1)},${(midY + amp * 1.5 * inv).toFixed(1)} ${(w - padX).toFixed(1)},${midY.toFixed(1)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible"><defs><path id="${id}" d="${d}"/></defs><text ${textAttrs} dominant-baseline="central"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${escSvg(txt)}</textPath></text></svg>`;
  }

  // 3. Pure affine skew transforms (2 presets)
  if (prst === "textSlantUp" || prst === "textSlantDown") {
    const rawAdj = getTxWarpAdjNum(opts.txWarpAdj, "adj", 50000);
    const deg = +(Math.max(4, Math.min(20, (rawAdj / 50000) * 11))).toFixed(1) * (prst === "textSlantUp" ? -1 : 1);
    const tf = `translate(${midX},${midY}) skewY(${deg}) translate(${-midX},${-midY})`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible"><g transform="${tf}"><text x="${midX}" y="${midY}" text-anchor="middle" dominant-baseline="central" ${textAttrs}>${escSvg(txt)}</text></g></svg>`;
  }

  // 4. Per-character vertical envelope warps (19 presets — honest approximation of ECMA-376 quad glyph warp)
  const chars = Array.from(txt);
  const rawAdj = getTxWarpAdjNum(opts.txWarpAdj, "adj", 50000);
  const k = Math.max(0.2, Math.min(1, rawAdj / 50000 * 0.85));
  const innerW = Math.max(16, w - padX * 2);
  const n = chars.length;
  const glyphs = chars.map((ch, idx) => {
    const t = n <= 1 ? 0.5 : idx / (n - 1);
    const cx = padX + (n <= 1 ? innerW / 2 : (idx + 0.5) * (innerW / n));
    const env = envelopeAt(prst, t, k);
    const topPx = env.top * h;
    const botPx = env.bot * h;
    const envH = Math.max(6, botPx - topPx);
    const cy = (topPx + botPx) / 2;
    const sy = Math.max(0.28, Math.min(1.65, envH / Math.max(8, fs * 0.92)));
    const sx = env.sx ?? 1;
    const skew = env.skewX ? ` skewX(${env.skewX.toFixed(1)})` : "";
    const tf = `translate(${cx.toFixed(1)},${cy.toFixed(1)})${skew} scale(${sx.toFixed(2)},${sy.toFixed(2)})`;
    return `<g transform="${tf}"><text x="0" y="0" text-anchor="middle" dominant-baseline="central" ${textAttrs}>${escSvg(ch === " " ? "\u00A0" : ch)}</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible" data-warp-mode="envelope-approx">${glyphs}</svg>`;
}

/** Extract primary visual text style from a shape's .aw-st DOM for WordArt SVG preview & PNG fallback. */
export function extractShapeTextStyle(st: HTMLElement | null, fallbackColor: string): { text: string; color: string; fontSize?: number; fontFamily?: string; bold: boolean; italic: boolean } {
  if (!st) return { text: "", color: fallbackColor, bold: false, italic: false };
  const text = (st.textContent || "").replace(/\u200b/g, "").trim();
  const sample = st.querySelector<HTMLElement>("span,strong,b,em,i,p") ?? st;
  const spans = Array.from(st.querySelectorAll<HTMLElement>("span,p,strong,b,em,i"));
  let color = fallbackColor;
  let fontSize: number | undefined;
  let fontFamily: string | undefined;
  let bold = !!st.querySelector("strong,b");
  let italic = !!st.querySelector("em,i");
  for (const el of [sample, ...spans]) {
    if (el.style?.color && color === fallbackColor) color = el.style.color;
    if (el.style?.fontSize && !fontSize) {
      const m = /^([\d.]+)\s*(pt|px)$/i.exec(el.style.fontSize.trim());
      if (m) fontSize = m[2].toLowerCase() === "pt" ? Math.round(+m[1] * (4 / 3)) : Math.round(+m[1]);
    }
    if (el.style?.fontFamily && !fontFamily) fontFamily = el.style.fontFamily;
    if (el.style?.fontWeight && /^(bold|[6-9]00)$/i.test(el.style.fontWeight.trim())) bold = true;
    if (el.style?.fontStyle && /^italic$/i.test(el.style.fontStyle.trim())) italic = true;
  }
  return { text, color, fontSize, fontFamily, bold, italic };
}

/** (re)build the visual of one shape / group from its data-* attributes */
export function renderShape(el: HTMLElement) {
  const p = readShape(el);
  el.classList.add("aw-shape"); el.setAttribute("contenteditable", "false"); el.removeAttribute("draggable");
  el.classList.remove("w-front", "w-behind", "w-inline", "w-left", "w-right"); el.classList.add("w-" + p.wrap);
  const st = el.style;
  st.width = p.w + "px"; st.height = p.h + "px";
  if (p.wrap === "front" || p.wrap === "behind") { st.left = p.x + "px"; st.top = p.y + "px"; } else { st.left = ""; st.top = ""; }
  st.zIndex = String(p.wrap === "behind" ? -100 + p.z : 1 + p.z);
  const sy = p.flipV ? -1 : 1, sx = p.flipH ? -1 : 1;
  st.transform = p.rot ? `rotate(${p.rot}deg)` : "";
  if (p.group) { el.classList.remove("has-warp"); el.querySelector(":scope > .aw-warp")?.remove(); el.querySelectorAll(":scope > .aw-shape").forEach((c) => renderShape(c as HTMLElement)); return; }
  let sv = el.querySelector(":scope > .aw-sv") as HTMLElement | null;
  if (!sv) { sv = document.createElement("div"); sv.className = "aw-sv"; sv.setAttribute("contenteditable", "false"); el.insertBefore(sv, el.firstChild); }
  const one = (fill: string, line: string) => shapeSVG({ prst: p.prst, w: p.w, h: p.h, fill, line, lw: p.lw, dash: p.dash, head: p.head, tail: p.tail, opacity: p.opacity, pts: p.pts });
  let html = one(p.fill, p.line);
  const d3 = p.d3;
  sv.style.transform = ""; sv.style.transformStyle = ""; sv.style.filter = "";
  if (d3) {
    const layers = d3.depth > 0 ? Math.min(48, Math.max(1, Math.ceil(d3.depth))) : 0;
    const stepZ = layers > 0 ? d3.depth / layers : 0;
    const bright = d3.light === "brightRoom" || d3.light === "flood" || d3.light === "balanced" || d3.light === "soft";
    const darkRig = d3.light === "harsh" || d3.light === "contrasting";
    const baseHi = bright ? 0.9 : darkRig ? 0.78 : 0.84;
    const span = bright ? 0.14 : darkRig ? 0.22 : 0.16;
    const back = Array.from({ length: layers }, (_, i) => {
      const k = baseHi - (i / Math.max(1, layers)) * span;
      const sf = p.fill === "none" ? "none" : shadeSide(p.fill, k);
      const sl = p.fill !== "none" ? sf : p.line === "none" ? "none" : shadeSide(p.line, Math.max(0.68, k));
      return `<div class="aw-ex" style="transform:translateZ(${+(-(i + 1) * stepZ).toFixed(2)}px)">${one(sf, sl)}</div>`;
    }).join("");
    const bevHtml = d3.bevel > 0 && p.fill !== "none" && !isLinePrst(p.prst)
      ? `<div class="aw-ex" style="transform:translateZ(0.2px)">${shapeBevelSVG({ prst: p.prst, w: p.w, h: p.h, bevel: d3.bevel, mat: d3.mat, light: d3.light })}</div>`
      : "";
    html = back + `<div class="aw-ex" style="transform:translateZ(0)">${html}</div>` + bevHtml;
    sv.style.transformStyle = "preserve-3d";
    const fov = Math.min(120, Math.max(5, d3.persp || 0));
    const perspPx = d3.persp > 0
      ? Math.max(220, Math.min(2600, Math.round((Math.max(p.w, p.h, 180) * 1.1) / Math.tan((fov * Math.PI) / 360))))
      : 2400;
    sv.style.transform = `perspective(${perspPx}px) rotateX(${d3.rx}deg) rotateY(${d3.ry}deg) rotateZ(${d3.rz}deg)`;
    sv.dataset.is3d = "1";
  } else delete sv.dataset.is3d;
  if (sx < 0 || sy < 0) html = `<div class="aw-ex" style="${d3 ? "transform-style:preserve-3d;" : ""}transform:scale(${sx},${sy});position:absolute;inset:0">${html}</div>`;
  sv.innerHTML = html;
  sv.style.filter = "";
  el.style.filter = p.shadow ? "drop-shadow(3px 4px 3px rgba(0,0,0,.4))" : "";
  if (!isLinePrst(p.prst)) {
    let t = el.querySelector(":scope > .aw-st") as HTMLElement | null;
    if (!t) { t = document.createElement("div"); t.className = "aw-st"; t.setAttribute("contenteditable", "true"); t.innerHTML = "<p><br></p>"; el.appendChild(t); }
    t.classList.toggle("tx", p.tx);
    const baseTextColor = p.tx || p.fill === "none" ? "#000" : contrast(p.fill);
    t.style.color = baseTextColor;
    // Apply preserved bodyPr alignment, vertical direction, and insets
    if (p.bodyAnchor === "t") t.style.justifyContent = "flex-start";
    else if (p.bodyAnchor === "b") t.style.justifyContent = "flex-end";
    else if (p.bodyAnchor === "ctr") t.style.justifyContent = "center";
    else t.style.justifyContent = "";
    if (p.bodyVert && /^(vert|eaVert|wordArtVert)/.test(p.bodyVert)) t.style.writingMode = "vertical-rl";
    else if (p.bodyVert === "vert270") t.style.writingMode = "vertical-lr";
    else t.style.writingMode = "";
    if (p.bodyIns) {
      const ins = p.bodyIns.split(",").map((v) => Math.max(0, Math.round((parseInt(v, 10) || 0) / PX_EMU)));
      if (ins.length === 4) t.style.padding = `${ins[1]}px ${ins[2]}px ${ins[3]}px ${ins[0]}px`;
    } else t.style.padding = "";
    t.style.transform = p.bodyRot ? `rotate(${p.bodyRot}deg)` : "";

    // Render live WordArt warp SVG layer when a:prstTxWarp is present
    const hasWarp = !!p.txWarp && p.txWarp !== "textNoShape";
    const ts = hasWarp ? extractShapeTextStyle(t, baseTextColor) : null;
    const warpSvg = hasWarp && ts?.text
      ? buildTxWarpSvg({ text: ts.text, w: p.w, h: p.h, txWarp: p.txWarp!, txWarpAdj: p.txWarpAdj, color: ts.color, fontSize: ts.fontSize, fontFamily: ts.fontFamily, bold: ts.bold, italic: ts.italic })
      : "";
    let warpDiv = el.querySelector(":scope > .aw-warp") as HTMLElement | null;
    if (warpSvg) {
      if (!warpDiv) { warpDiv = document.createElement("div"); warpDiv.className = "aw-warp"; warpDiv.setAttribute("contenteditable", "false"); el.insertBefore(warpDiv, t); }
      warpDiv.innerHTML = warpSvg;
      el.classList.add("has-warp");
    } else {
      warpDiv?.remove();
      el.classList.remove("has-warp");
    }
  } else {
    el.classList.remove("has-warp");
    el.querySelector(":scope > .aw-warp")?.remove();
    el.querySelector(":scope > .aw-st")?.remove();
  }
  el.setAttribute("aria-label", p.alt || p.name || "Фигура");
}
const contrast = (raw: string) => {
  const s = (raw || "").trim();
  let r: number, g: number, b: number;
  const m6 = /^#?([0-9a-f]{6})$/i.exec(s);
  const m3 = /^#?([0-9a-f]{3})$/i.exec(s);
  const mr = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
  if (m6) { const n = parseInt(m6[1], 16); r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255; }
  else if (m3) { const h = m3[1]; r = parseInt(h[0] + h[0], 16); g = parseInt(h[1] + h[1], 16); b = parseInt(h[2] + h[2], 16); }
  else if (mr) { r = +mr[1]; g = +mr[2]; b = +mr[3]; }
  else return "#000";
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#000" : "#fff";
};

let seq = 0;
export function nextZ(root: HTMLElement): number { let z = 0; root.querySelectorAll<HTMLElement>(":scope .aw-shape").forEach((e) => { z = Math.max(z, num(e.dataset.z, 0)); }); return z + 1; }
export function createShape(root: HTMLElement, o: Partial<ShapeProps> & { prst: string; text?: string }): HTMLElement {
  const el = document.createElement("div");
  el.className = "aw-shape";
  const line = isLinePrst(o.prst);
  const p: ShapeProps = { x: 0, y: 0, w: 120, h: 80, rot: 0, fill: line ? "none" : "#4472c4", line: line ? "#2f528f" : "#2f528f", lw: line ? 2.25 : 1.5, dash: "solid", head: "none", tail: o.prst === "straightConnector1" ? "triangle" : "none", wrap: "front", z: nextZ(root), flipH: false, flipV: false, alt: "", name: "", opacity: 100, shadow: false, tx: false, ...o } as ShapeProps;
  p.name = p.name || `Фигура ${++seq}`;
  writeShape(el, p);
  if (!line) { const t = document.createElement("div"); t.className = "aw-st"; t.setAttribute("contenteditable", "true"); t.innerHTML = o.text ? `<p>${o.text}</p>` : "<p><br></p>"; el.appendChild(t); }
  renderShape(el);
  return el;
}
export const shapeBox = (el: HTMLElement) => { const p = readShape(el); return { x: p.x, y: p.y, w: p.w, h: p.h }; };
export function topShape(n: Node | null, root: HTMLElement): HTMLElement | null {
  let e: HTMLElement | null = n instanceof HTMLElement ? n : n?.parentElement ?? null, found: HTMLElement | null = null;
  while (e && e !== root) { if (isShape(e)) found = e; e = e.parentElement; }
  return found;
}
/** every shape in document order that is not inside a group */
export const allShapes = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>(".aw-shape")).filter((e) => !e.parentElement?.closest(".aw-group"));

/** group several top-level shapes (absolute ones) into one object; children keep their visual position */
export function groupShapes(root: HTMLElement, els: HTMLElement[]): HTMLElement | null {
  const items = els.filter((e) => ["front", "behind"].includes(readShape(e).wrap));
  if (items.length < 2) return null;
  const bs = items.map((e) => { const p = readShape(e); const r = bboxRot(p); return { e, p, r }; });
  const x0 = Math.min(...bs.map((b) => b.r.x)), y0 = Math.min(...bs.map((b) => b.r.y)), x1 = Math.max(...bs.map((b) => b.r.x + b.r.w)), y1 = Math.max(...bs.map((b) => b.r.y + b.r.h));
  const g = document.createElement("div"); g.className = "aw-shape aw-group";
  writeShape(g, { prst: "group", x: x0, y: y0, w: x1 - x0, h: y1 - y0, wrap: "front", z: Math.max(...bs.map((b) => b.p.z)), name: `Группа ${++seq}` });
  const first = items[0]; first.parentNode?.insertBefore(g, first);
  bs.sort((a, b) => a.p.z - b.p.z).forEach((b) => { writeShape(b.e, { x: b.p.x - x0, y: b.p.y - y0 }); g.appendChild(b.e); });
  renderShape(g); void root;
  return g;
}
export function ungroup(g: HTMLElement): HTMLElement[] {
  const gp = readShape(g); const out: HTMLElement[] = [];
  Array.from(g.querySelectorAll(":scope > .aw-shape")).forEach((c) => { const el = c as HTMLElement; const p = readShape(el); writeShape(el, { x: p.x + gp.x, y: p.y + gp.y, wrap: gp.wrap }); g.parentNode?.insertBefore(el, g); renderShape(el); out.push(el); });
  g.remove();
  return out;
}
/** axis-aligned bounds of a rotated box */
export function bboxRot(p: { x: number; y: number; w: number; h: number; rot: number }) {
  const a = (p.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const bw = p.w * c + p.h * s, bh = p.w * s + p.h * c, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
}
export function clone(el: HTMLElement, dx = 16, dy = 16): HTMLElement {
  const c = el.cloneNode(true) as HTMLElement; const p = readShape(el);
  writeShape(c, { x: p.x + dx, y: p.y + dy, z: p.z + 1 }); renderShape(c); el.after(c); return c;
}
