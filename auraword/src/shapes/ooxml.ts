/* DrawingML WordprocessingShape / WordprocessingGroup  ⇄  AuraWord floating objects.
 * Export = real <wp:anchor|wp:inline> + <wps:wsp> (preset geometry, fill, ln, effectLst, scene3d, sp3d, txbx) or <wpg:wgp>. Never a picture. */
import { readShape, isShape, type ShapeProps, type Wrap, type D3, writeShape, renderShape, DEFAULT_D3, PX_EMU } from "./model";
import { isLinePrst } from "./geometry";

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
const darkenHex = (c: string, factor = 0.62) => {
  const n = parseInt(hex(c), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, "0")).join("").toUpperCase();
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
  const extClr = d.depth && sideBase ? `<a:extrusionClr><a:srgbClr val="${darkenHex(sideBase, 0.62)}"/></a:extrusionClr>` : "";
  return `<a:sp3d${d.depth ? ` extrusionH="${Math.round(d.depth * 12700)}"` : ""} prstMaterial="${mat}">${bev}${extClr}</a:sp3d>`;
};

function geomXml(p: ShapeProps): string {
  if (p.prst === "custom" && p.pts) {
    const pts = p.pts.split(" ").map((s) => s.split(",").map(Number));
    const W = emu(p.w), H = emu(p.h);
    const path = pts.map((q, i) => `<a:${i ? "lnTo" : "moveTo"}><a:pt x="${emu(q[0])}" y="${emu(q[1])}"/></a:${i ? "lnTo" : "moveTo"}>`).join("");
    return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${W}" h="${H}" fill="none">${path}</a:path></a:pathLst></a:custGeom>`;
  }
  return `<a:prstGeom prst="${p.prst}"><a:avLst/></a:prstGeom>`;
}
function spPr(p: ShapeProps, x: number, y: number): string {
  const rot = p.rot ? ` rot="${norm360(p.rot)}"` : "", fl = (p.flipH ? ' flipH="1"' : "") + (p.flipV ? ' flipV="1"' : "");
  const alpha = p.opacity < 100 ? `<a:alpha val="${p.opacity * 1000}"/>` : "";
  const fill = p.fill === "none" ? "<a:noFill/>" : `<a:solidFill><a:srgbClr val="${hex(p.fill)}">${alpha}</a:srgbClr></a:solidFill>`;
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
  return `<wps:wsp><wps:cNvPr id="${id}" name="${esc(p.name || "Фигура")}"/>${line ? "<wps:cNvCnPr/>" : `<wps:cNvSpPr${p.tx ? ' txBox="1"' : ""}/>`}${spPr(p, x, y)}${styleBlock}${hasText ? `<wps:txbx><w:txbxContent>${content}</w:txbxContent></wps:txbx>` : ""}<wps:bodyPr rot="0" vert="horz" wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${p.tx ? "t" : "ctr"}" anchorCtr="0"><a:noAutofit/></wps:bodyPr></wps:wsp>`;
}
/** whole <w:drawing> for a top-level shape or group (ids via nextId) */
export function shapeDrawing(el: HTMLElement, textOf: (st: HTMLElement) => string, nextId: () => number): string {
  const p = readShape(el);
  const docId = nextId();
  let graphic: string;
  if (p.group) {
    const kids = Array.from(el.querySelectorAll(":scope > .aw-shape")) as HTMLElement[];
    const W = emu(p.w), H = emu(p.h);
    graphic = `<a:graphicData uri="${NS.wpg}"><wpg:wgp><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${W}" cy="${H}"/><a:chOff x="0" y="0"/><a:chExt cx="${W}" cy="${H}"/></a:xfrm></wpg:grpSpPr>${kids.map((k) => { const kp = readShape(k); const st = k.querySelector(":scope > .aw-st") as HTMLElement | null; return wspXml(k, st ? textOf(st) : null, kp.x, kp.y, nextId()); }).join("")}</wpg:wgp></a:graphicData>`;
  } else {
    const st = el.querySelector(":scope > .aw-st") as HTMLElement | null;
    graphic = `<a:graphicData uri="${NS.wps}">${wspXml(el, st ? textOf(st) : null, 0, 0, docId)}</a:graphicData>`;
  }
  const ext = `<wp:extent cx="${emu(p.w)}" cy="${emu(p.h)}"/>`;
  const eff = (() => {
    const bRot = p.rot ? Math.round(emu(Math.abs(p.w - p.h) / 2 * Math.abs(Math.sin((p.rot * Math.PI) / 90)))) : 0;
    const b3d = p.d3 ? Math.round((p.d3.depth + p.d3.bevel + (Math.abs(p.d3.rx) + Math.abs(p.d3.ry) ? 16 : 0)) * 12700) : 0;
    const bShd = p.shadow ? 114300 : 0;
    const b = Math.max(bRot, b3d, bShd);
    return `<wp:effectExtent l="${b}" t="${b}" r="${b}" b="${b}"/>`;
  })();
  const docPr = `<wp:docPr id="${docId}" name="${esc(p.name || "Фигура")}" descr="${esc(p.alt)}"/>`;
  const tail = `${docPr}<wp:cNvGraphicFramePr/><a:graphic>${graphic}</a:graphic>`;
  if (p.wrap === "inline") return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${ext}${eff}${tail}</wp:inline></w:drawing>`;
  const floatSide = p.wrap === "left" || p.wrap === "right";
  const posH = floatSide ? `<wp:positionH relativeFrom="column"><wp:align>${p.wrap}</wp:align></wp:positionH>` : `<wp:positionH relativeFrom="margin"><wp:posOffset>${emu(p.x)}</wp:posOffset></wp:positionH>`;
  const posV = floatSide ? `<wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>` : `<wp:positionV relativeFrom="margin"><wp:posOffset>${emu(p.y)}</wp:posOffset></wp:positionV>`;
  const wrap = floatSide ? '<wp:wrapSquare wrapText="bothSides"/>' : "<wp:wrapNone/>";
  return `<w:drawing><wp:anchor distT="0" distB="0" distL="${floatSide ? 114300 : 0}" distR="${floatSide ? 114300 : 0}" simplePos="0" relativeHeight="${251658240 + Math.max(0, p.z) * 1024}" behindDoc="${p.wrap === "behind" ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${posH}${posV}${ext}${eff}${wrap}${tail}</wp:anchor></w:drawing>`;
}

/* ------------------------------------------------------------------ reader */
const ln = (e: Element) => e.localName;
const ch = (e: Element | null | undefined, n: string) => (e ? Array.from(e.children).find((c) => ln(c) === n) : undefined);
const att = (e: Element | null | undefined, n: string) => e?.getAttribute(n) ?? null;
export interface Placement { margins: { l: number; t: number }; contentW: number; contentH: number }
const px = (v: string | null) => (v ? Math.round(+v / PX_EMU) : 0);
const colorOf = (fillParent: Element | undefined): { color: string; alpha: number } | "none" | null => {
  if (!fillParent) return null;
  if (ch(fillParent, "noFill")) return "none";
  const sf = ch(fillParent, "solidFill"); if (!sf) return null;
  const c = ch(sf, "srgbClr"); const v = att(c, "val");
  const al = c ? att(ch(c, "alpha"), "val") : null;
  if (v) return { color: "#" + v.toLowerCase(), alpha: al ? +al / 1000 : 100 };
  const sc = ch(sf, "schemeClr"); const sv = att(sc, "val");
  const SCHEME: Record<string, string> = { accent1: "#4472c4", accent2: "#ed7d31", accent3: "#a5a5a5", accent4: "#ffc000", accent5: "#5b9bd5", accent6: "#70ad47", tx1: "#000000", bg1: "#ffffff", dk1: "#000000", lt1: "#ffffff", tx2: "#44546a", bg2: "#e7e6e6" };
  return sv ? { color: SCHEME[sv] ?? "#4472c4", alpha: 100 } : null;
};
function parseWsp(wsp: Element, textHtml: (txbxContent: Element) => string, dx = 0, dy = 0): { props: Partial<ShapeProps>; html: string } | null {
  const sp = ch(wsp, "spPr"); if (!sp) return null;
  const xf = ch(sp, "xfrm"); const off = ch(xf, "off"), ext = ch(xf, "ext");
  const prstG = ch(sp, "prstGeom"); const cust = ch(sp, "custGeom");
  let prst = att(prstG, "prst") ?? "rect"; let pts: string | undefined;
  if (cust) { // custom geometry: keep polyline of the first path, otherwise degrade to the bounding rectangle
    const path = ch(ch(cust, "pathLst"), "path");
    const list = path ? Array.from(path.children).filter((c) => ["moveTo", "lnTo"].includes(ln(c))).map((c) => ch(c, "pt")).filter(Boolean) as Element[] : [];
    if (list.length > 1 && path && Array.from(path.children).every((c) => ["moveTo", "lnTo"].includes(ln(c)))) { prst = "custom"; pts = list.map((q) => `${px(att(q, "x"))},${px(att(q, "y"))}`).join(" "); } else prst = "rect";
  }
  const fill = colorOf(sp); const lnE = ch(sp, "ln"); const line = lnE ? colorOf(lnE) : null;
  const d: Partial<ShapeProps> = {
    prst, x: px(att(off, "x")) + dx, y: px(att(off, "y")) + dy, w: Math.max(1, px(att(ext, "cx"))), h: Math.max(1, px(att(ext, "cy"))),
    rot: xf?.getAttribute("rot") ? Math.round((+xf.getAttribute("rot")! / 60000) * 100) / 100 : 0, flipH: xf?.getAttribute("flipH") === "1", flipV: xf?.getAttribute("flipV") === "1", pts,
    fill: fill === "none" ? "none" : fill ? fill.color : prst === "line" || isLinePrst(prst) ? "none" : "#4472c4", opacity: fill && fill !== "none" ? fill.alpha : 100,
    line: line === "none" ? "none" : line ? line.color : "#2f528f", lw: lnE?.getAttribute("w") ? +lnE.getAttribute("w")! / 12700 : 1,
    dash: ({ dash: "dash", sysDash: "dash", sysDot: "dot", dot: "dot" } as Record<string, string>)[att(ch(lnE, "prstDash"), "val") ?? ""] ?? "solid",
    head: ({ triangle: "triangle", arrow: "open", stealth: "triangle", oval: "oval", diamond: "diamond" } as Record<string, string>)[att(ch(lnE, "headEnd"), "type") ?? ""] ?? "none",
    tail: ({ triangle: "triangle", arrow: "open", stealth: "triangle", oval: "oval", diamond: "diamond" } as Record<string, string>)[att(ch(lnE, "tailEnd"), "type") ?? ""] ?? "none",
    shadow: !!ch(ch(sp, "effectLst"), "outerShdw"),
    name: att(ch(wsp, "cNvPr"), "name") ?? "", tx: att(ch(wsp, "cNvSpPr"), "txBox") === "1",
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
      bevel: s3 && ch(s3, "bevelT") ? +(att(ch(s3, "bevelT"), "w") ?? 0) / 12700 : 0,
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
  const wgp = all.find((e) => ln(e) === "wgp"), wsp = all.find((e) => ln(e) === "wsp");
  if (!wsp && !wgp) return null;
  const host = ch(drawing, "anchor") ?? ch(drawing, "inline"); if (!host) return null;
  const ext = ch(host, "extent");
  let wrap: Wrap = "inline", x = 0, y = 0;
  if (host.localName === "anchor") {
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
  const holder = attrs({});
  if (wgp) {
    const gx = ch(ch(wgp, "grpSpPr"), "xfrm"); const gext = ch(gx, "ext"); const cext = ch(gx, "chExt"), coff = ch(gx, "chOff");
    const W = px(att(gext, "cx")), H = px(att(gext, "cy"));
    const sx = cext && +att(cext, "cx")! ? W / px(att(cext, "cx")) : 1, sy = cext && +att(cext, "cy")! ? H / px(att(cext, "cy")) : 1;
    writeShape(holder, { prst: "group", x, y, w: W, h: H, wrap: wrap === "inline" ? "inline" : wrap, z, name: att(ch(host, "docPr"), "name") ?? "Группа" });
    holder.classList.add("aw-group");
    let n = 0;
    for (const k of Array.from(wgp.children).filter((c) => ln(c) === "wsp")) {
      const r = parseWsp(k, textHtml, -px(att(coff, "x")), -px(att(coff, "y"))); if (!r) continue;
      const c = attrs({ ...r.props, x: Math.round((r.props.x ?? 0) * sx), y: Math.round((r.props.y ?? 0) * sy), w: Math.round((r.props.w ?? 10) * sx), h: Math.round((r.props.h ?? 10) * sy), wrap: "front", z: z + ++n });
      c.dataset.html = r.html; holder.appendChild(c);
    }
  } else {
    const r = parseWsp(wsp!, textHtml); if (!r) return null;
    Object.assign(r.props, { x, y, wrap, z, w: r.props.w || px(att(ext, "cx")), h: r.props.h || px(att(ext, "cy")), alt: att(ch(host, "docPr"), "descr") ?? "" });
    writeShape(holder, r.props); holder.dataset.html = r.html;
    
  }
  const finish = (e: HTMLElement) => { const html = e.dataset.html ?? ""; delete e.dataset.html; if (!e.classList.contains("aw-group")) { renderShape(e); const st = e.querySelector(":scope > .aw-st"); if (st && html) st.innerHTML = html; } };
  holder.querySelectorAll<HTMLElement>(".aw-shape").forEach(finish); finish(holder); if (holder.classList.contains("aw-group")) renderShape(holder);
  return holder.outerHTML;
}
export { isShape };
