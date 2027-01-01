/* DrawingML WordprocessingShape / WordprocessingGroup  ⇄  AuraWord floating objects.
 * Export = real <wp:anchor|wp:inline> + <wps:wsp> (preset geometry, fill, ln, effectLst, scene3d, sp3d, txbx) or <wpg:wgp>. Never a picture. */
import { readShape, isShape, type ShapeProps, type Wrap, type D3, writeShape, renderShape, DEFAULT_D3, PX_EMU, buildTxWarpSvg, extractShapeTextStyle } from "./model";
import { isLinePrst, shapeSVG, shapeBevelSVG } from "./geometry";

export const NS = {
  wps: "http://schemas.microsoft.com/office/word/2010/wordprocessingShape",
  wpg: "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const emu = (px: number) => Math.round(px * PX_EMU);
const hex = (c: string) => {
  const s = (c || "").trim();
  let m = /^#?([0-9a-f]{6})$/i.exec(s);
  if (m) return m[1].toUpperCase();
  m = /^#?([0-9a-f]{3})$/i.exec(s);
  if (m) return m[1].split("").map((ch) => ch + ch).join("").toUpperCase();
  m = /^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(s);
  if (m) return [m[1], m[2], m[3]].map((v) => Math.max(0, Math.min(255, +v)).toString(16).padStart(2, "0")).join("").toUpperCase();
  return "4472C4";
};
const VALID_LIGHTS = new Set(["legacyFlat1", "legacyFlat2", "legacyFlat3", "legacyFlat4", "legacyNormal1", "legacyNormal2", "legacyNormal3", "legacyNormal4", "legacyHarsh1", "legacyHarsh2", "legacyHarsh3", "legacyHarsh4", "threePt", "balanced", "soft", "harsh", "flood", "contrasting", "morning", "sunrise", "sunset", "chilly", "freezing", "flat", "twoPt", "glow", "brightRoom"]);
const VALID_MATS = new Set(["legacyMatte", "legacyPlastic", "legacyMetal", "legacyWireframe", "matte", "plastic", "metal", "warmMatte", "translucentPowder", "powder", "dkEdge", "softEdge", "clear", "flat", "softmetal"]);
const DASH: Record<string, string> = { solid: "solid", dash: "dash", dot: "sysDot" };
const HEAD: Record<string, string> = { triangle: "triangle", open: "arrow", oval: "oval", diamond: "diamond" };
const norm360 = (d: number) => ((Math.round((Number.isFinite(d) ? d : 0) * 60000) % 21600000) + 21600000) % 21600000;

function scene3d(d: D3): string {
  const rig = VALID_LIGHTS.has(d.light) ? d.light : "threePt";
  const fov = Math.max(60000, Math.min(10800000, Math.round(d.persp * 60000)));
  const cam = d.persp
    ? `<a:camera prst="perspectiveFront" fov="${fov}"><a:rot lat="${norm360(d.rx)}" lon="${norm360(d.ry)}" rev="${norm360(d.rz)}"/></a:camera>`
    : `<a:camera prst="orthographicFront"><a:rot lat="${norm360(d.rx)}" lon="${norm360(d.ry)}" rev="${norm360(d.rz)}"/></a:camera>`;
  return `<a:scene3d>${cam}<a:lightRig rig="${rig}" dir="t"/></a:scene3d>`;
}
const sp3d = (d: D3, fillColor?: string, lineColor?: string) => {
  const mat = VALID_MATS.has(d.mat) ? d.mat : "matte";
  const bev = d.bevel ? `<a:bevelT w="${Math.round(d.bevel * 12700)}" h="${Math.round(d.bevel * 12700)}" prst="circle"/>` : "";
  const sideBase = fillColor && fillColor !== "none" ? fillColor : lineColor && lineColor !== "none" ? lineColor : "";
  const extClr = d.depth && sideBase ? `<a:extrusionClr><a:srgbClr val="${hex(sideBase)}"/></a:extrusionClr>` : "";
  return `<a:sp3d${d.depth ? ` extrusionH="${Math.round(d.depth * 12700)}"` : ""} prstMaterial="${mat}">${bev}${extClr}</a:sp3d>`;
};

const VALID_TX_WARPS = new Set([
  "textNoShape", "textPlain", "textStop", "textTriangle", "textTriangleInverted",
  "textChevron", "textChevronInverted", "textRingInside", "textRingOutside",
  "textArchUp", "textArchDown", "textCircle", "textButton",
  "textArchUpPour", "textArchDownPour", "textCirclePour", "textButtonPour",
  "textCurveUp", "textCurveDown", "textCanUp", "textCanDown",
  "textWave1", "textWave2", "textDoubleWave1", "textWave4",
  "textInflate", "textDeflate", "textInflateBottom", "textDeflateBottom",
  "textInflateTop", "textDeflateTop", "textDeflateInflate", "textDeflateInflateDeflate",
  "textFadeRight", "textFadeLeft", "textFadeUp", "textFadeDown",
  "textSlantUp", "textSlantDown", "textCascadeUp", "textCascadeDown",
]);
const serializeAvLst = (avEl: Element | undefined): string | undefined => {
  if (!avEl) return undefined;
  const gds = Array.from(avEl.children)
    .filter((c) => c.localName === "gd")
    .map((c) => {
      const name = (c.getAttribute("name") || "").trim();
      const fmla = (c.getAttribute("fmla") || "").trim();
      return name && fmla ? `${name}=${fmla}` : "";
    })
    .filter(Boolean);
  return gds.length ? gds.join(";") : undefined;
};
const avLstXml = (raw: string | undefined): string => {
  if (!raw) return "<a:avLst/>";
  const gds = raw.split(";").map((pair) => {
    const eq = pair.indexOf("=");
    if (eq <= 0) return "";
    const name = pair.slice(0, eq).trim();
    const fmla = pair.slice(eq + 1).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || !fmla) return "";
    return `<a:gd name="${esc(name)}" fmla="${esc(fmla)}"/>`;
  }).filter(Boolean);
  return gds.length ? `<a:avLst>${gds.join("")}</a:avLst>` : "<a:avLst/>";
};
const sanitizeCustGeomXml = (raw: string | undefined): string | null => {
  if (!raw) return null;
  const s = raw.trim();
  if (!/^<(?:a:)?custGeom\b/.test(s) || !/<\/(?:a:)?custGeom>$/.test(s)) return null;
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(s.includes("xmlns:a=") ? s : s.replace(/^<a:custGeom\b/, `<a:custGeom xmlns:a="${NS.a}"`), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) return null;
  }
  return s.replace(/\s+xmlns:a="[^"]*"/g, "");
};
const gradFillXml = (raw: string | undefined): string | null => {
  if (!raw) return null;
  const [angRaw, stopsRaw] = raw.split("|");
  if (!stopsRaw) return null;
  const stops = stopsRaw.split(",").map((s) => {
    const [posS, clrS, alphaS] = s.split(":");
    const pos = Math.max(0, Math.min(100000, Math.round(Number(posS))));
    const clr = (clrS || "").replace("#", "").toUpperCase();
    if (!Number.isFinite(pos) || !/^[0-9A-F]{6}$/.test(clr)) return "";
    const aNum = alphaS !== undefined ? Math.max(0, Math.min(100000, Math.round(Number(alphaS) * 1000))) : 100000;
    const inner = aNum < 100000 ? `<a:alpha val="${aNum}"/>` : "";
    return `<a:gs pos="${pos}"><a:srgbClr val="${clr}">${inner}</a:srgbClr></a:gs>`;
  }).filter(Boolean);
  if (stops.length < 2) return null;
  const ang = Number.isFinite(Number(angRaw)) ? Math.round(Number(angRaw)) : 5400000;
  return `<a:gradFill rotWithShape="1"><a:gsLst>${stops.join("")}</a:gsLst><a:lin ang="${ang}" scaled="0"/></a:gradFill>`;
};
const VALID_BODY_ANCHORS = new Set(["t", "ctr", "b", "just", "dist"]);
const VALID_BODY_VERTS = new Set(["horz", "vert", "vert270", "wordArtVert", "eaVert", "mongolianVert", "wordArtVertRtl"]);
const VALID_BODY_WRAPS = new Set(["square", "none"]);

function buildBodyPrXml(p: ShapeProps): string {
  const rot = p.bodyRot ? norm360(p.bodyRot) : 0;
  const vert = p.bodyVert && VALID_BODY_VERTS.has(p.bodyVert) ? p.bodyVert : "horz";
  const wrap = p.bodyWrap && VALID_BODY_WRAPS.has(p.bodyWrap) ? p.bodyWrap : "square";
  const anchor = p.bodyAnchor && VALID_BODY_ANCHORS.has(p.bodyAnchor) ? p.bodyAnchor : (p.tx ? "t" : "ctr");
  let lIns = 91440, tIns = 45720, rIns = 91440, bIns = 45720;
  if (p.bodyIns) {
    const parts = p.bodyIns.split(",").map((v) => parseInt(v, 10));
    if (parts.length === 4 && parts.every((v) => Number.isFinite(v) && v >= 0)) {
      [lIns, tIns, rIns, bIns] = parts;
    }
  }
  const fwa = p.fromWordArt ? ' fromWordArt="1"' : "";
  // ECMA-376 CT_TextBodyProperties sequence: prstTxWarp MUST precede autofit elements.
  const warpXml = p.txWarp && VALID_TX_WARPS.has(p.txWarp)
    ? `<a:prstTxWarp prst="${p.txWarp}">${avLstXml(p.txWarpAdj)}</a:prstTxWarp>`
    : "";
  const afXml = p.autofit === "shape" ? "<a:spAutoFit/>" : p.autofit === "norm" ? "<a:normAutofit/>" : "<a:noAutofit/>";
  return `<wps:bodyPr rot="${rot}" vert="${vert}" wrap="${wrap}" lIns="${lIns}" tIns="${tIns}" rIns="${rIns}" bIns="${bIns}"${fwa} anchor="${anchor}" anchorCtr="0">${warpXml}${afXml}</wps:bodyPr>`;
}

function geomXml(p: ShapeProps): string {
  const rawCust = sanitizeCustGeomXml(p.custGeom);
  if (rawCust) return rawCust;
  if (p.prst === "custom" && p.pts) {
    const pts = p.pts.split(" ").map((s) => s.split(",").map(Number));
    const W = emu(p.w), H = emu(p.h);
    const path = pts.map((q, i) => `<a:${i ? "lnTo" : "moveTo"}><a:pt x="${emu(q[0])}" y="${emu(q[1])}"/></a:${i ? "lnTo" : "moveTo"}>`).join("");
    return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${W}" h="${H}" fill="none">${path}</a:path></a:pathLst></a:custGeom>`;
  }
  return `<a:prstGeom prst="${p.prst}">${avLstXml(p.geomAdj)}</a:prstGeom>`;
}
function spPr(p: ShapeProps, x: number, y: number): string {
  const rot = p.rot ? ` rot="${norm360(p.rot)}"` : "", fl = (p.flipH ? ' flipH="1"' : "") + (p.flipV ? ' flipV="1"' : "");
  const alpha = p.opacity < 100 ? `<a:alpha val="${Math.round(p.opacity * 1000)}"/>` : "";
  const gradXml = p.fill !== "none" ? gradFillXml(p.grad) : null;
  const fill = p.fill === "none" ? "<a:noFill/>" : (gradXml ?? `<a:solidFill><a:srgbClr val="${hex(p.fill)}">${alpha}</a:srgbClr></a:solidFill>`);
  const ln = p.line === "none" ? "<a:ln><a:noFill/></a:ln>" : `<a:ln w="${Math.round(p.lw * 12700)}"><a:solidFill><a:srgbClr val="${hex(p.line)}"/></a:solidFill><a:prstDash val="${DASH[p.dash] ?? "solid"}"/><a:round/>${HEAD[p.head] ? `<a:headEnd type="${HEAD[p.head]}"/>` : ""}${HEAD[p.tail] ? `<a:tailEnd type="${HEAD[p.tail]}"/>` : ""}</a:ln>`;
  const fx = p.shadow ? `<a:effectLst><a:outerShdw blurRad="50800" dist="38100" dir="2700000" algn="tl" rotWithShape="0"><a:prstClr val="black"><a:alpha val="40000"/></a:prstClr></a:outerShdw></a:effectLst>` : "";
  const d3 = p.d3 ? scene3d(p.d3) + sp3d(p.d3, p.fill, p.line) : "";
  return `<wps:spPr><a:xfrm${rot}${fl}><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(p.w)}" cy="${emu(p.h)}"/></a:xfrm>${geomXml(p)}${fill}${ln}${fx}${d3}</wps:spPr>`;
}
/** <wps:wsp> for one shape. `content` = already converted <w:p> children of the text box (or null) */
export function wspXml(el: HTMLElement, content: string | null, x: number, y: number, id: number): string {
  const p = readShape(el);
  const line = isLinePrst(p.prst);
  const hasText = !line && !!content;
  const styleBlock = '<wps:style><a:lnRef idx="0"><a:schemeClr val="accent1"/></a:lnRef><a:fillRef idx="0"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></wps:style>';
  const descrAttr = p.alt ? ` descr="${esc(p.alt)}"` : "";
  return `<wps:wsp><wps:cNvPr id="${id}" name="${esc(p.name || "Фигура")}"${descrAttr}/>${line ? "<wps:cNvCnPr/>" : `<wps:cNvSpPr${p.tx ? ' txBox="1"' : ""}/>`}${spPr(p, x, y)}${styleBlock}${hasText ? `<wps:txbx><w:txbxContent>${content}</w:txbxContent></wps:txbx>` : ""}${buildBodyPrXml(p)}</wps:wsp>`;
}
function shapeHexShade(c: string, k: number): string {
  const h = hex(c);
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.16 && k < 1) {
    const t = Math.max(0.1, Math.min(0.32, (k - 0.5) * 0.6));
    return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v + (255 - v) * t))).toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function singleShapeSvgInner(el: HTMLElement): string {
  const p = readShape(el);
  const w = Math.max(1, p.w), h = Math.max(1, p.h);
  const one = (fill: string, line: string) => shapeSVG({ prst: p.prst, w, h, fill, line, lw: p.lw, dash: p.dash, head: p.head, tail: p.tail, opacity: p.opacity, pts: p.pts });
  const parts: string[] = [];
  if (p.d3 && p.d3.depth > 0) {
    const steps = Math.min(28, Math.max(2, Math.ceil(p.d3.depth)));
    const dx = Math.sin(((p.d3.ry || -20) * Math.PI) / 180) * p.d3.depth * 0.6;
    const dy = Math.sin(((p.d3.rx || 18) * Math.PI) / 180) * p.d3.depth * 0.6 + p.d3.depth * 0.35;
    for (let i = steps; i >= 1; i--) {
      const f = i / steps;
      const k = 0.86 - f * 0.18;
      const sf = p.fill === "none" ? "none" : shapeHexShade(p.fill, k);
      const sl = p.fill !== "none" ? sf : p.line === "none" ? "none" : shapeHexShade(p.line, Math.max(0.68, k));
      parts.push(`<g transform="translate(${(dx * f).toFixed(2)},${(dy * f).toFixed(2)})">${one(sf, sl)}</g>`);
    }
  }
  parts.push(one(p.fill, p.line));
  if (p.d3 && p.d3.bevel > 0 && p.fill !== "none" && !isLinePrst(p.prst)) {
    parts.push(shapeBevelSVG({ prst: p.prst, w, h, bevel: p.d3.bevel, mat: p.d3.mat, light: p.d3.light }));
  }
  const st = el.querySelector(":scope > .aw-st") as HTMLElement | null;
  const txt = st?.textContent?.trim();
  if (txt && !isLinePrst(p.prst)) {
    const col = p.tx || p.fill === "none" ? "#000000" : (() => {
      const hVal = hex(p.fill), n = parseInt(hVal, 16);
      return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? "#000000" : "#FFFFFF";
    })();
    if (p.txWarp && p.txWarp !== "textNoShape") {
      const ts = extractShapeTextStyle(st, col);
      const warpDoc = buildTxWarpSvg({ text: ts.text, w, h, txWarp: p.txWarp, txWarpAdj: p.txWarpAdj, color: ts.color, fontSize: ts.fontSize, fontFamily: ts.fontFamily, bold: ts.bold, italic: ts.italic });
      const inner = warpDoc.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
      if (inner) parts.push(inner);
    } else {
      const lines = txt.split(/\n+/);
      const fs = 14, lh = 18;
      const startY = (h - (lines.length - 1) * lh) / 2;
      parts.push(lines.map((ln, idx) => `<text x="${w / 2}" y="${(startY + idx * lh).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="Calibri,Arial,sans-serif" font-size="${fs}" fill="${col}">${esc(ln)}</text>`).join(""));
    }
  }
  const xf: string[] = [];
  if (p.rot) xf.push(`rotate(${p.rot} ${w / 2} ${h / 2})`);
  if (p.flipH || p.flipV) xf.push(`translate(${p.flipH ? w : 0} ${p.flipV ? h : 0}) scale(${p.flipH ? -1 : 1} ${p.flipV ? -1 : 1})`);
  return xf.length ? `<g transform="${xf.join(" ")}">${parts.join("")}</g>` : parts.join("");
}
/** Render a shape or group (including 3D extrusion, bevel, shadow, rotation, text) into a self-contained SVG for crisp 2x PNG fallback rasterization. */
export function shapeToFlatSvg(el: HTMLElement): { svg: string; w: number; h: number; pad: number } {
  const p = readShape(el);
  const w = Math.max(2, Math.round(p.w || 120));
  const h = Math.max(2, Math.round(p.h || 80));
  const pad = Math.max(
    p.shadow ? 12 : 4,
    p.d3 ? Math.ceil(Math.abs(p.d3.depth || 0) + Math.abs(p.d3.bevel || 0) + 16) : 0,
    p.rot ? Math.ceil(Math.hypot(w, h) * 0.15) : 0,
  );
  const body = p.group
    ? Array.from(el.querySelectorAll(":scope > .aw-shape")).map((k) => {
        const ke = k as HTMLElement;
        const kp = readShape(ke);
        return `<g transform="translate(${kp.x},${kp.y})">${singleShapeSvgInner(ke)}</g>`;
      }).join("")
    : singleShapeSvgInner(el);
  const filterDef = p.shadow ? `<defs><filter id="sh" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="3" dy="4" stdDeviation="3" flood-color="#000000" flood-opacity="0.38"/></filter></defs>` : "";
  const wrapAttr = p.shadow ? ` filter="url(#sh)"` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + pad * 2}" height="${h + pad * 2}" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}">${filterDef}<g${wrapAttr}>${body}</g></svg>`;
  return { svg, w: w + pad * 2, h: h + pad * 2, pad };
}
export interface ShapeFallback {
  pngRelId: string;
  svgRelId?: string;
  picId: number;
}
/** whole <w:drawing> (or <mc:AlternateContent> with PNG fallback) for a top-level shape or group (ids via nextId) */
export function shapeDrawing(el: HTMLElement, textOf: (st: HTMLElement) => string, nextId: () => number, fallback?: ShapeFallback): string {
  const p = readShape(el);
  const docId = nextId();
  const isLine = isLinePrst(p.prst);
  const cxE = isLine ? Math.max(0, emu(p.w)) : Math.max(PX_EMU, emu(p.w || 1));
  const cyE = isLine ? Math.max(0, emu(p.h)) : Math.max(PX_EMU, emu(p.h || 1));
  const finalCx = cxE === 0 && cyE === 0 ? PX_EMU : cxE;
  let graphic: string;
  if (p.group) {
    const kids = Array.from(el.querySelectorAll(":scope > .aw-shape")) as HTMLElement[];
    const gRot = p.rot ? ` rot="${norm360(p.rot)}"` : "";
    const gFl = (p.flipH ? ' flipH="1"' : "") + (p.flipV ? ' flipV="1"' : "");
    graphic = `<a:graphicData uri="${NS.wpg}"><wpg:wgp><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm${gRot}${gFl}><a:off x="0" y="0"/><a:ext cx="${finalCx}" cy="${cyE}"/><a:chOff x="0" y="0"/><a:chExt cx="${finalCx}" cy="${cyE}"/></a:xfrm></wpg:grpSpPr>${kids.map((k) => { const kp = readShape(k); const st = k.querySelector(":scope > .aw-st") as HTMLElement | null; return wspXml(k, st ? textOf(st) : null, kp.x, kp.y, nextId()); }).join("")}</wpg:wgp></a:graphicData>`;
  } else {
    const st = el.querySelector(":scope > .aw-st") as HTMLElement | null;
    graphic = `<a:graphicData uri="${NS.wps}">${wspXml(el, st ? textOf(st) : null, 0, 0, nextId())}</a:graphicData>`;
  }
  const ext = `<wp:extent cx="${finalCx}" cy="${cyE}"/>`;
  const eff = (() => {
    const bRot = p.rot ? Math.round(emu(Math.abs(p.w - p.h) / 2 * Math.abs(Math.sin((p.rot * Math.PI) / 90)))) : 0;
    const b3d = p.d3 ? Math.round((p.d3.depth + p.d3.bevel + (Math.abs(p.d3.rx) + Math.abs(p.d3.ry) ? 16 : 0)) * 12700) : 0;
    const bShd = p.shadow ? 114300 : 0;
    const b = Math.max(bRot, b3d, bShd);
    return `<wp:effectExtent l="${b}" t="${b}" r="${b}" b="${b}"/>`;
  })();
  const docPr = `<wp:docPr id="${docId}" name="${esc(p.name || "Фигура")}" descr="${esc(p.alt)}"/>`;
  const tail = `${docPr}<wp:cNvGraphicFramePr/><a:graphic>${graphic}</a:graphic>`;
  const wrapHost = (innerExt: string, innerEff: string, innerTail: string) => {
    if (p.wrap === "inline" && !p.group) return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${innerExt}${innerEff}${innerTail}</wp:inline></w:drawing>`;
    if (p.wrap === "inline" && p.group) {
      return `<w:drawing><wp:anchor distT="57150" distB="57150" distL="0" distR="0" simplePos="0" relativeHeight="${251658240 + Math.max(0, p.z) * 1024}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>center</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>${innerExt}${innerEff}<wp:wrapTopAndBottom/>${innerTail}</wp:anchor></w:drawing>`;
    }
    const floatSide = p.wrap === "left" || p.wrap === "right";
    const posH = floatSide ? `<wp:positionH relativeFrom="column"><wp:align>${p.wrap}</wp:align></wp:positionH>` : `<wp:positionH relativeFrom="margin"><wp:posOffset>${emu(p.x)}</wp:posOffset></wp:positionH>`;
    const posV = floatSide ? `<wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>` : `<wp:positionV relativeFrom="margin"><wp:posOffset>${emu(p.y)}</wp:posOffset></wp:positionV>`;
    const wrap = floatSide ? '<wp:wrapSquare wrapText="bothSides"/>' : "<wp:wrapNone/>";
    return `<w:drawing><wp:anchor distT="0" distB="0" distL="${floatSide ? 114300 : 0}" distR="${floatSide ? 114300 : 0}" simplePos="0" relativeHeight="${251658240 + Math.max(0, p.z) * 1024}" behindDoc="${p.wrap === "behind" ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${posH}${posV}${innerExt}${innerEff}${wrap}${innerTail}</wp:anchor></w:drawing>`;
  };
  const nativeDrawing = wrapHost(ext, eff, tail);
  if (!fallback) return nativeDrawing;
  const PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";
  const ASVG = "http://schemas.microsoft.com/office/drawing/2016/svg/main";
  const fbDocId = nextId();
  const blip = fallback.svgRelId
    ? `<a:blip r:embed="${fallback.pngRelId}"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="${ASVG}" r:embed="${fallback.svgRelId}"/></a:ext></a:extLst></a:blip>`
    : `<a:blip r:embed="${fallback.pngRelId}"/>`;
  const fbTail = `<wp:docPr id="${fbDocId}" name="${esc(p.name || "Фигура")}" descr="${esc(p.alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NS.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="${fallback.picId}" name="shape_${fallback.picId}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>${blip}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${finalCx}" cy="${cyE}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  const fbDrawing = wrapHost(ext, `<wp:effectExtent l="0" t="0" r="0" b="0"/>`, fbTail);
  const req = p.group ? "wpg" : "wps";
  const nsDecl = p.group ? `xmlns:wpg="${NS.wpg}" xmlns:wps="${NS.wps}"` : `xmlns:wps="${NS.wps}"`;
  return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice ${nsDecl} Requires="${req}">${nativeDrawing}</mc:Choice><mc:Fallback>${fbDrawing}</mc:Fallback></mc:AlternateContent>`;
}

/* ------------------------------------------------------------------ reader */
const ln = (e: Element) => e.localName;
const ch = (e: Element | null | undefined, n: string) => (e ? Array.from(e.children).find((c) => ln(c) === n) : undefined);
const att = (e: Element | null | undefined, n: string) => e?.getAttribute(n) ?? null;
export interface Placement { margins: { l: number; t: number }; contentW: number; contentH: number }
const px = (v: string | null) => (v ? Math.round(+v / PX_EMU) : 0);
const PRST_CLR: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", cyan: "#00ffff", magenta: "#ff00ff",
  gray: "#808080", grey: "#808080", darkGray: "#a9a9a9", dkGray: "#a9a9a9", lightGray: "#d3d3d3", ltGray: "#d3d3d3", silver: "#c0c0c0",
  navy: "#000080", orange: "#ffa500", purple: "#800080", brown: "#a52a2a", teal: "#008080", olive: "#808000", maroon: "#800000", lime: "#00ff00",
};
const hex6 = (v: string | null) => (v && /^[0-9a-fA-F]{6}$/.test(v) ? "#" + v.toLowerCase() : null);
const applyMods = (hex: string, cEl: Element): string => {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lumMod = att(ch(cEl, "lumMod"), "val"), lumOff = att(ch(cEl, "lumOff"), "val");
  if (lumMod || lumOff) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn), d = mx - mn;
    let h = 0, s = 0, l = (mx + mn) / 2;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : mx === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
      h /= 6;
    }
    if (lumMod) l *= +lumMod / 100000;
    if (lumOff) l += +lumOff / 100000;
    l = Math.max(0, Math.min(1, l));
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = (t: number) => {
      const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (u < 1 / 6) return p + (q - p) * 6 * u;
      if (u < 1 / 2) return q;
      if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
      return p;
    };
    r = Math.round(f(h + 1 / 3) * 255); g = Math.round(f(h) * 255); b = Math.round(f(h - 1 / 3) * 255);
  }
  const shade = att(ch(cEl, "shade"), "val");
  if (shade) { const f = +shade / 100000; r = Math.round(r * f); g = Math.round(g * f); b = Math.round(b * f); }
  const tint = att(ch(cEl, "tint"), "val");
  if (tint) { const f = +tint / 100000; r = Math.round(255 - (255 - r) * f); g = Math.round(255 - (255 - g) * f); b = Math.round(255 - (255 - b) * f); }
  const cl = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");
  return "#" + cl(r) + cl(g) + cl(b);
};
const colorOf = (fillParent: Element | undefined): { color: string; alpha: number } | "none" | null => {
  if (!fillParent) return null;
  if (ch(fillParent, "noFill")) return "none";
  const sf = ch(fillParent, "solidFill");
  const gf = !sf ? ch(fillParent, "gradFill") : undefined;
  const gs = gf ? ch(ch(gf, "gsLst"), "gs") : undefined;
  const holder = sf ?? gs;
  if (!holder) return null;
  const c = ch(holder, "srgbClr"); const hv = hex6(att(c, "val"));
  if (c && hv) { const al = att(ch(c, "alpha"), "val"); return { color: applyMods(hv, c), alpha: al ? +al / 1000 : 100 }; }
  const sys = ch(holder, "sysClr"); const svLast = hex6(att(sys, "lastClr"));
  if (sys && svLast) { const al = att(ch(sys, "alpha"), "val"); return { color: applyMods(svLast, sys), alpha: al ? +al / 1000 : 100 }; }
  const pr = ch(holder, "prstClr"); const pv = att(pr, "val");
  if (pr && pv && PRST_CLR[pv]) { const al = att(ch(pr, "alpha"), "val"); return { color: applyMods(PRST_CLR[pv], pr), alpha: al ? +al / 1000 : 100 }; }
  const sc = ch(holder, "schemeClr"); const sv = att(sc, "val");
  const SCHEME: Record<string, string> = { accent1: "#4472c4", accent2: "#ed7d31", accent3: "#a5a5a5", accent4: "#ffc000", accent5: "#5b9bd5", accent6: "#70ad47", tx1: "#000000", bg1: "#ffffff", dk1: "#000000", lt1: "#ffffff", tx2: "#44546a", bg2: "#e7e6e6" };
  if (sc && sv) { const al = att(ch(sc, "alpha"), "val"); return { color: applyMods(SCHEME[sv] ?? "#4472c4", sc), alpha: al ? +al / 1000 : 100 }; }
  return null;
};
function parseGradMeta(fillParent: Element | undefined): string | undefined {
  const gf = fillParent ? ch(fillParent, "gradFill") : undefined;
  const gsLst = ch(gf, "gsLst");
  if (!gf || !gsLst) return undefined;
  const stops = Array.from(gsLst.children).filter((c) => ln(c) === "gs").map((gs) => {
    const pos = Math.max(0, Math.min(100000, Math.round(+(att(gs, "pos") ?? 0) || 0)));
    const srgb = ch(gs, "srgbClr");
    const sys = ch(gs, "sysClr");
    const pr = ch(gs, "prstClr");
    const sc = ch(gs, "schemeClr");
    let base: string | null = null;
    let cEl: Element | undefined;
    if (srgb && hex6(att(srgb, "val"))) { base = hex6(att(srgb, "val")); cEl = srgb; }
    else if (sys && hex6(att(sys, "lastClr"))) { base = hex6(att(sys, "lastClr")); cEl = sys; }
    else if (pr && PRST_CLR[att(pr, "val") ?? ""]) { base = PRST_CLR[att(pr, "val")!]; cEl = pr; }
    else if (sc && att(sc, "val")) {
      const SCHEME: Record<string, string> = { accent1: "#4472c4", accent2: "#ed7d31", accent3: "#a5a5a5", accent4: "#ffc000", accent5: "#5b9bd5", accent6: "#70ad47", tx1: "#000000", bg1: "#ffffff", dk1: "#000000", lt1: "#ffffff", tx2: "#44546a", bg2: "#e7e6e6" };
      base = SCHEME[att(sc, "val")!] ?? "#4472c4";
      cEl = sc;
    }
    if (!base || !cEl) return "";
    const resolved = applyMods(base, cEl).replace("#", "");
    const al = att(ch(cEl, "alpha"), "val");
    const alphaPct = al ? Math.round((+al / 1000) * 100) / 100 : 100;
    return alphaPct < 100 ? `${pos}:${resolved}:${alphaPct}` : `${pos}:${resolved}`;
  }).filter(Boolean);
  if (stops.length < 2) return undefined;
  const ang = +(att(ch(gf, "lin"), "ang") ?? 5400000) || 5400000;
  return `${Math.round(ang)}|${stops.join(",")}`;
}
function parseWsp(wsp: Element, textHtml: (txbxContent: Element) => string, dx = 0, dy = 0): { props: Partial<ShapeProps>; html: string } | null {
  const sp = ch(wsp, "spPr"); if (!sp) return null;
  const xf = ch(sp, "xfrm"); const off = ch(xf, "off"), ext = ch(xf, "ext");
  const prstG = ch(sp, "prstGeom"); const cust = ch(sp, "custGeom");
  let prst = att(prstG, "prst") ?? "rect"; let pts: string | undefined; let custGeom: string | undefined;
  const geomAdj = serializeAvLst(ch(prstG, "avLst"));
  if (cust) {
    // Keep polyline directly for editable simple polygons; preserve full a:custGeom XML for curves/arcs/subpaths.
    const path = ch(ch(cust, "pathLst"), "path");
    const list = path ? Array.from(path.children).filter((c) => ["moveTo", "lnTo"].includes(ln(c))).map((c) => ch(c, "pt")).filter(Boolean) as Element[] : [];
    const paths = ch(cust, "pathLst") ? Array.from(ch(cust, "pathLst")!.children).filter((c) => ln(c) === "path") : [];
    if (paths.length === 1 && list.length > 1 && path && Array.from(path.children).every((c) => ["moveTo", "lnTo"].includes(ln(c)))) {
      prst = "custom"; pts = list.map((q) => `${px(att(q, "x"))},${px(att(q, "y"))}`).join(" ");
    } else {
      prst = "rect";
      if (typeof XMLSerializer !== "undefined") {
        custGeom = new XMLSerializer().serializeToString(cust).replace(/\s+xmlns:a="[^"]*"/g, "");
      }
    }
  }
  const fill = colorOf(sp); const lnE = ch(sp, "ln"); const line = lnE ? colorOf(lnE) : null;
  const grad = parseGradMeta(sp);
  const isTxBox = att(ch(wsp, "cNvSpPr"), "txBox") === "1";
  const bodyPr = ch(wsp, "bodyPr");
  const txWarpEl = ch(bodyPr, "prstTxWarp");
  const rawTxWarp = att(txWarpEl, "prst") ?? undefined;
  const txWarp = rawTxWarp && VALID_TX_WARPS.has(rawTxWarp) ? rawTxWarp : undefined;
  const txWarpAdj = txWarp ? serializeAvLst(ch(txWarpEl, "avLst")) : undefined;
  const bodyAnchor = att(bodyPr, "anchor") ?? undefined;
  const bodyVert = att(bodyPr, "vert") ?? undefined;
  const bodyRotRaw = att(bodyPr, "rot");
  const bodyRot = bodyRotRaw ? Math.round((+bodyRotRaw / 60000) * 100) / 100 : undefined;
  const bodyWrap = att(bodyPr, "wrap") ?? undefined;
  const fromWordArt = att(bodyPr, "fromWordArt") === "1" ? true : undefined;
  const lIns = att(bodyPr, "lIns"), tIns = att(bodyPr, "tIns"), rIns = att(bodyPr, "rIns"), bIns = att(bodyPr, "bIns");
  const bodyIns = lIns !== null || tIns !== null || rIns !== null || bIns !== null
    ? `${lIns ?? 91440},${tIns ?? 45720},${rIns ?? 91440},${bIns ?? 45720}`
    : undefined;
  const autofit = ch(bodyPr, "spAutoFit") ? "shape" : ch(bodyPr, "normAutofit") ? "norm" : undefined;
  const d: Partial<ShapeProps> = {
    prst, x: px(att(off, "x")) + dx, y: px(att(off, "y")) + dy, w: Math.max(1, px(att(ext, "cx"))), h: Math.max(1, px(att(ext, "cy"))),
    rot: xf?.getAttribute("rot") ? Math.round((+xf.getAttribute("rot")! / 60000) * 100) / 100 : 0, flipH: xf?.getAttribute("flipH") === "1", flipV: xf?.getAttribute("flipV") === "1", pts,
    geomAdj, custGeom, grad,
    fill: fill === "none" ? "none" : fill ? fill.color : prst === "line" || isLinePrst(prst) || isTxBox ? "none" : "#4472c4", opacity: fill && fill !== "none" ? fill.alpha : 100,
    line: line === "none" ? "none" : line ? line.color : isTxBox ? "none" : "#2f528f", lw: lnE?.getAttribute("w") ? +lnE.getAttribute("w")! / 12700 : 1,
    dash: ({ dash: "dash", sysDash: "dash", sysDot: "dot", dot: "dot" } as Record<string, string>)[att(ch(lnE, "prstDash"), "val") ?? ""] ?? "solid",
    head: ({ triangle: "triangle", arrow: "open", stealth: "triangle", oval: "oval", diamond: "diamond" } as Record<string, string>)[att(ch(lnE, "headEnd"), "type") ?? ""] ?? "none",
    tail: ({ triangle: "triangle", arrow: "open", stealth: "triangle", oval: "oval", diamond: "diamond" } as Record<string, string>)[att(ch(lnE, "tailEnd"), "type") ?? ""] ?? "none",
    shadow: !!ch(ch(sp, "effectLst"), "outerShdw"),
    name: att(ch(wsp, "cNvPr"), "name") ?? "", alt: att(ch(wsp, "cNvPr"), "descr") ?? "", tx: isTxBox,
    txWarp, txWarpAdj, bodyAnchor, bodyVert, bodyRot, bodyIns, bodyWrap, fromWordArt, autofit,
  };
  const sc = ch(sp, "scene3d"), s3 = ch(sp, "sp3d");
  if (sc || s3) {
    const cam = ch(sc, "camera"); const rot = ch(cam, "rot");
    const camPrst = att(cam, "prst") ?? "orthographicFront";
    const CAM_PRESET: Record<string, [number, number, number, number]> = {
      isometricTopUp: [35, -45, 0, 0], isometricTopDown: [35, 45, 0, 0],
      isometricBottomUp: [-35, -45, 0, 0], isometricBottomDown: [-35, 45, 0, 0],
      isometricLeftUp: [35, -45, 0, 0], isometricRightUp: [35, 45, 0, 0],
      isometricLeftDown: [-35, -45, 0, 0], isometricRightDown: [-35, 45, 0, 0],
      isometricOffAxis1Left: [20, -25, 0, 0], isometricOffAxis1Right: [20, 25, 0, 0], isometricOffAxis1Top: [25, 0, 0, 0],
      isometricOffAxis2Left: [-20, -25, 0, 0], isometricOffAxis2Right: [-20, 25, 0, 0], isometricOffAxis2Top: [25, 0, 0, 0],
      perspectiveLeft: [0, -30, 0, 45], perspectiveRight: [0, 30, 0, 45],
      perspectiveAbove: [30, 0, 0, 45], perspectiveBelow: [-30, 0, 0, 45],
      perspectiveAboveLeftFacing: [20, -30, 0, 45], perspectiveAboveRightFacing: [20, 30, 0, 45],
      perspectiveContrastingLeftFacing: [15, -35, 0, 45], perspectiveContrastingRightFacing: [15, 35, 0, 45],
      perspectiveHeroicLeftFacing: [-20, -35, 0, 50], perspectiveHeroicRightFacing: [-20, 35, 0, 50],
      perspectiveRelaxed: [12, 0, 0, 35], perspectiveRelaxedModerately: [20, 0, 0, 40],
    };
    const presetAngles = CAM_PRESET[camPrst];
    const deg = (v: string | null) => { const n = (((+(v ?? 0) / 60000) % 360) + 360) % 360; return n > 180 ? n - 360 : n; };
    const fovRaw = att(cam, "fov");
    const persp = camPrst.startsWith("perspective")
      ? Math.max(1, Math.min(179, fovRaw ? +fovRaw / 60000 : presetAngles?.[3] || 45))
      : 0;
    d.d3 = {
      ...DEFAULT_D3,
      rx: rot ? deg(att(rot, "lat")) : (presetAngles?.[0] ?? 0),
      ry: rot ? deg(att(rot, "lon")) : (presetAngles?.[1] ?? 0),
      rz: rot ? deg(att(rot, "rev")) : (presetAngles?.[2] ?? 0),
      persp,
      depth: s3 ? +(att(s3, "extrusionH") ?? 0) / 12700 : 0,
      bevel: s3 && ch(s3, "bevelT") ? +(att(ch(s3, "bevelT"), "w") ?? 76200) / 12700 : 0,
      mat: att(s3, "prstMaterial") ?? "matte",
      light: att(ch(sc, "lightRig"), "rig") ?? "threePt",
    };
  }
  const tb = ch(ch(wsp, "txbx"), "txbxContent");
  return { props: d, html: tb ? textHtml(tb) : "" };
}
const attrs = (p: Partial<ShapeProps>) => { const el = document.createElement("div"); el.className = "aw-shape"; writeShape(el, p); return el; };
/** <w:drawing> containing wps:wsp / wpg:wgp  →  HTML of an aw-shape (null when the drawing is not a shape) */
export function shapeFromDrawing(drawing: Element, textHtml: (txbxContent: Element) => string, place: Placement, z: number): string | null {
  const all = Array.from(drawing.getElementsByTagName("*"));
  const wgp = all.find((e) => ln(e) === "wgp" || ln(e) === "wpc"), wsp = all.find((e) => ln(e) === "wsp");
  if (!wsp && !wgp) return null;
  // Mixed group/canvas containing pictures, charts, or OLE objects must stay opaque so inner media/relationships are never dropped.
  if (wgp && Array.from(wgp.getElementsByTagName("*")).some((e) => ln(e) === "pic" || ln(e) === "graphicFrame")) return null;
  const host = ch(drawing, "anchor") ?? ch(drawing, "inline"); if (!host) return null;
  const ext = ch(host, "extent");
  let wrap: Wrap = "inline", x = 0, y = 0;
  if (host.localName === "anchor") {
    if (ch(host, "wrapTopAndBottom")) {
      wrap = "inline";
    } else {
      wrap = att(host, "behindDoc") === "1" ? "behind" : "front";
      if (ch(host, "wrapSquare") || ch(host, "wrapTight") || ch(host, "wrapThrough")) wrap = "front";
      const W = px(att(ext, "cx")), H = px(att(ext, "cy"));
      const pos = (n: "positionH" | "positionV", size: number, content: number) => {
        const e = ch(host, n); const rf = att(e, "relativeFrom") ?? "margin"; const al = ch(e, "align")?.textContent; const off = ch(e, "posOffset")?.textContent;
        let v = off ? Math.round(+off / PX_EMU) : 0;
        if (al) v = al === "center" ? (content - size) / 2 : al === "right" || al === "bottom" || al === "outside" ? content - size : 0;
        if (rf === "page" && !al) v -= n === "positionH" ? place.margins.l : place.margins.t;
        return v;
      };
      x = pos("positionH", W, place.contentW); y = pos("positionV", H, place.contentH);
    }
  }
  const holder = attrs({});
  if (wgp) {
    const gx = ch(ch(wgp, "grpSpPr"), "xfrm"); const gext = ch(gx, "ext"); const cext = ch(gx, "chExt"), coff = ch(gx, "chOff");
    const W = px(att(gext, "cx")) || px(att(ext, "cx")), H = px(att(gext, "cy")) || px(att(ext, "cy"));
    const cxPx = px(att(cext, "cx")), cyPx = px(att(cext, "cy"));
    const sx = cxPx > 0 ? W / cxPx : 1, sy = cyPx > 0 ? H / cyPx : 1;
    const gRot = gx?.getAttribute("rot") ? Math.round((+gx.getAttribute("rot")! / 60000) * 100) / 100 : 0;
    writeShape(holder, { prst: "group", x, y, w: W, h: H, rot: gRot, flipH: gx?.getAttribute("flipH") === "1", flipV: gx?.getAttribute("flipV") === "1", wrap: wrap === "inline" ? "inline" : wrap, z, name: att(ch(host, "docPr"), "name") ?? "Группа", alt: att(ch(host, "docPr"), "descr") ?? "" });
    holder.classList.add("aw-group");
    let n = 0;
    const collect = (container: Element, baseX: number, baseY: number, scaleX: number, scaleY: number, chOffX: number, chOffY: number) => {
      for (const k of Array.from(container.children)) {
        const tag = ln(k);
        if (tag === "wsp") {
          const r = parseWsp(k, textHtml, -chOffX, -chOffY);
          if (!r) continue;
          const c = attrs({
            ...r.props,
            x: Math.round(baseX + (r.props.x ?? 0) * scaleX),
            y: Math.round(baseY + (r.props.y ?? 0) * scaleY),
            w: Math.max(1, Math.round((r.props.w ?? 10) * scaleX)),
            h: Math.max(1, Math.round((r.props.h ?? 10) * scaleY)),
            wrap: "front",
            z: z + ++n,
          });
          c.dataset.html = r.html;
          holder.appendChild(c);
        } else if (tag === "wgp") {
          const subXf = ch(ch(k, "grpSpPr"), "xfrm");
          const subOff = ch(subXf, "off"), subExt = ch(subXf, "ext");
          const subChOff = ch(subXf, "chOff"), subChExt = ch(subXf, "chExt");
          const subW = px(att(subExt, "cx")), subH = px(att(subExt, "cy"));
          const subChW = px(att(subChExt, "cx")), subChH = px(att(subChExt, "cy"));
          const nx = baseX + (px(att(subOff, "x")) - chOffX) * scaleX;
          const ny = baseY + (px(att(subOff, "y")) - chOffY) * scaleY;
          const nsx = scaleX * (subW > 0 && subChW > 0 ? subW / subChW : 1);
          const nsy = scaleY * (subH > 0 && subChH > 0 ? subH / subChH : 1);
          collect(k, nx, ny, nsx, nsy, px(att(subChOff, "x")), px(att(subChOff, "y")));
        }
      }
    };
    collect(wgp, 0, 0, sx, sy, px(att(coff, "x")), px(att(coff, "y")));
    if (n === 0) return null;
  } else {
    const r = parseWsp(wsp!, textHtml); if (!r) return null;
    Object.assign(r.props, { x, y, wrap, z, w: r.props.w || px(att(ext, "cx")), h: r.props.h || px(att(ext, "cy")), alt: att(ch(host, "docPr"), "descr") || r.props.alt || "" });
    writeShape(holder, r.props); holder.dataset.html = r.html;
    
  }
  const finish = (e: HTMLElement) => {
    const html = e.dataset.html ?? ""; delete e.dataset.html;
    if (!e.classList.contains("aw-group")) {
      let st = e.querySelector(":scope > .aw-st") as HTMLElement | null;
      if (html && !isLinePrst(readShape(e).prst)) {
        if (!st) { st = document.createElement("div"); st.className = "aw-st"; st.setAttribute("contenteditable", "true"); e.appendChild(st); }
        st.innerHTML = html;
      }
      renderShape(e);
    }
  };
  holder.querySelectorAll<HTMLElement>(".aw-shape").forEach(finish); finish(holder); if (holder.classList.contains("aw-group")) renderShape(holder);
  return holder.outerHTML;
}
export { isShape };
