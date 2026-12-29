/* DrawingML SmartArt (ECMA-376 Part 1 §21.4 "diagram") export / import.
 * Export writes: dataModel (editable structure), layoutDef, styleDef (quickStyle), colorsDef and a cached drawing (dsp) so that
 * the graphic stays a *diagram*, never a bitmap. AuraWord additionally stores its exact model in an extLst entry for lossless round-trip.
 * Import reads data/layout/colors/quickStyle (+extent) from packages produced by Word and maps them onto the AuraWord engine. */
import { ACCENTS, COLOR_SCHEMES, SA_STYLES, THEME, defaultModel, mkNode, schemeById, styleById, uid, type SAModel, type SANode } from "./model";
import { LAYOUTS, layoutById, layoutByWordId, sampleNodes, type Cat, type LayoutDef } from "./layouts";
import { resolve, DASHES, type RItem } from "./render";

export const NS = {
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  dgm: "http://schemas.openxmlformats.org/drawingml/2006/diagram",
  dsp: "http://schemas.microsoft.com/office/drawing/2008/diagram",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
};
export const CT = {
  data: "application/vnd.openxmlformats-officedocument.drawingml.diagramData+xml",
  layout: "application/vnd.openxmlformats-officedocument.drawingml.diagramLayout+xml",
  style: "application/vnd.openxmlformats-officedocument.drawingml.diagramStyle+xml",
  colors: "application/vnd.openxmlformats-officedocument.drawingml.diagramColors+xml",
  drawing: "application/vnd.ms-office.drawingml.diagramDrawing+xml",
};
export const REL = {
  data: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramData",
  layout: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramLayout",
  style: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramQuickStyle",
  colors: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/diagramColors",
  drawing: "http://schemas.microsoft.com/office/2007/relationships/diagramDrawing",
};
const URN = "urn:microsoft.com/office/officeart/2005/8";
const EMU = 9525;
const X = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hex = (c: string) => c.replace("#", "").toUpperCase();
const guid = (seed: string) => {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < seed.length; i++) { h1 = Math.imul(h1 ^ seed.charCodeAt(i), 16777619); h2 = Math.imul(h2 + seed.charCodeAt(i), 2654435761); }
  const p = (n: number, l: number) => (n >>> 0).toString(16).toUpperCase().padStart(l, "0").slice(-l);
  return `{${p(h1, 8)}-${p(h2, 4)}-4${p(h1 ^ h2, 3)}-A${p(h2, 3)}-${p(h1, 8)}${p(h2 ^ h1, 4)}}`;
};
const catOf = (c: Cat) => c;
export const layoutUrn = (id: string) => { const l = layoutById(id); return l.wordId ? `${URN}/layout/${l.wordId}` : `urn:auraword/layout/${id}`; };
const colorsUrn = (id: string) => `${URN}/colors/${schemeById(id).ooxml}`;
const styleUrn = (id: string) => `${URN}/quickstyle/${styleById(id).ooxml}`;

const solid = (c: string) => `<a:solidFill><a:srgbClr val="${hex(c)}"/></a:solidFill>`;
const prstDash = (d: string): string => DASHES.find((x) => x[0] === d)?.[0] ?? (d.startsWith("1") ? "sysDot" : "dash");
const fillXml = (c: string, alpha?: number) => (alpha !== undefined && alpha < 1 ? `<a:solidFill><a:srgbClr val="${hex(c)}"><a:alpha val="${Math.round(alpha * 100000)}"/></a:srgbClr></a:solidFill>` : solid(c));
const PATT_PRST: Record<string, string> = { hatch: "ltHorz", diag: "ltUpDiag", cross: "diagCross", grid: "smGrid", dots: "pct25" };
const ARROW_OOXML: Record<string, string> = { triangle: "triangle", open: "arrow", oval: "oval", diamond: "diamond" };
const srgbWithAlpha = (c: string, alpha?: number) => (alpha !== undefined && alpha < 1 ? `<a:srgbClr val="${hex(c)}"><a:alpha val="${Math.round(Math.max(0, Math.min(1, alpha)) * 100000)}"/></a:srgbClr>` : `<a:srgbClr val="${hex(c)}"/>`);
function gradFillXml(g: { a: string; b: string; angle: number; type?: "linear" | "radial"; stops?: { offset: number; color: string; alpha?: number }[] }, alpha?: number): string {
  const raw = g.stops && g.stops.length >= 2
    ? [...g.stops].sort((a, b) => a.offset - b.offset)
    : [{ offset: 0, color: g.a, alpha }, { offset: 1, color: g.b, alpha }];
  const gs = raw.map((st) => `<a:gs pos="${Math.round(Math.max(0, Math.min(1, st.offset)) * 100000)}">${srgbWithAlpha(st.color, st.alpha ?? alpha)}</a:gs>`).join("");
  const geom = g.type === "radial"
    ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>'
    : `<a:lin ang="${Math.round(g.angle * 60000)}" scaled="0"/>`;
  return `<a:gradFill rotWithShape="1"><a:gsLst>${gs}</a:gsLst>${geom}</a:gradFill>`;
}
function pattFillXml(p: { kind: string; fg: string; bg?: string }): string {
  return `<a:pattFill prst="${PATT_PRST[p.kind] ?? "ltUpDiag"}"><a:fgClr>${solid(p.fg).replace(/^<a:solidFill>|<\/a:solidFill>$/g, "")}</a:fgClr><a:bgClr>${p.bg ? solid(p.bg).replace(/^<a:solidFill>|<\/a:solidFill>$/g, "") : '<a:srgbClr val="FFFFFF"><a:alpha val="0"/></a:srgbClr>'}</a:bgClr></a:pattFill>`;
}
function lnEndsXml(head?: string, tail?: string): string {
  let out = "";
  if (head && ARROW_OOXML[head]) out += `<a:headEnd type="${ARROW_OOXML[head]}" w="med" len="med"/>`;
  if (tail && ARROW_OOXML[tail]) out += `<a:tailEnd type="${ARROW_OOXML[tail]}" w="med" len="med"/>`;
  return out;
}
function nodeSpPr(n: SANode): string {
  const parts: string[] = [];
  if (n.pattern) parts.push(pattFillXml(n.pattern));
  else if (n.grad) parts.push(gradFillXml(n.grad, n.alpha));
  else if (n.fill !== undefined) parts.push(n.fill ? fillXml(n.fill, n.alpha) : "<a:noFill/>");
  if (n.line !== undefined || n.lineW !== undefined || n.dash || n.lineAlpha !== undefined || n.headEnd || n.tailEnd) {
    parts.push(`<a:ln w="${Math.round((n.lineW ?? 1) * EMU)}">${n.line === null ? "<a:noFill/>" : n.line ? fillXml(n.line, n.lineAlpha) : ""}${n.dash && n.dash !== "solid" ? `<a:prstDash val="${prstDash(n.dash)}"/>` : ""}${lnEndsXml(n.headEnd, n.tailEnd)}</a:ln>`);
  }
  const fx: string[] = [];
  if (n.fx?.shadow === "outer") {
    const blur = Math.round((n.fx.shadowBlur ?? 4) * 12700);
    const dist = Math.round((n.fx.shadowDist ?? 3) * 12700);
    const dir = Math.round((((n.fx.shadowAngle ?? 45) % 360 + 360) % 360) * 60000);
    const alpha = Math.round((n.fx.shadowAlpha ?? 0.4) * 100000);
    const clr = n.fx.shadowColor ? `<a:srgbClr val="${hex(n.fx.shadowColor)}"><a:alpha val="${alpha}"/></a:srgbClr>` : `<a:prstClr val="black"><a:alpha val="${alpha}"/></a:prstClr>`;
    fx.push(`<a:outerShdw blurRad="${blur}" dist="${dist}" dir="${dir}" algn="tl" rotWithShape="0">${clr}</a:outerShdw>`);
  }
  if (n.fx?.shadow === "inner") fx.push('<a:innerShdw blurRad="63500" dist="50800" dir="13500000"><a:prstClr val="black"><a:alpha val="50000"/></a:prstClr></a:innerShdw>');
  if (n.fx?.glow) fx.push(`<a:glow rad="${Math.round((n.fx.glowSize ?? 8) * 12700)}"><a:srgbClr val="${hex(n.fx.glow)}"><a:alpha val="${Math.round((n.fx.glowAlpha ?? 0.6) * 100000)}"/></a:srgbClr></a:glow>`);
  if (n.fx?.soft) fx.push(`<a:softEdge rad="${Math.round(n.fx.soft * 12700)}"/>`);
  if (n.fx?.reflection) fx.push(`<a:reflection blurRad="6350" stA="${Math.round((n.fx.reflAlpha ?? 0.5) * 100000)}" endA="300" endPos="55000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/>`);
  if (fx.length) parts.push(`<a:effectLst>${fx.join("")}</a:effectLst>`); // schema order: outerShdw, innerShdw, glow, reflection, softEdge — keep one effectLst
  if (n.fx?.rotX || n.fx?.rotY || n.fx?.rotZ) {
    parts.push(`<a:scene3d><a:camera prst="${n.fx.persp ? "perspectiveFront" : "orthographicFront"}"><a:rot lat="${Math.round((n.fx.rotX ?? 0) * 60000)}" lon="${Math.round((n.fx.rotY ?? 0) * 60000)}" rev="${Math.round((n.fx.rotZ ?? 0) * 60000)}"/></a:camera><a:lightRig rig="threePt" dir="t"/></a:scene3d>`);
  }
  if (n.fx?.bevel || n.fx?.depth) {
    const bev = n.fx.bevel ? `<a:bevelT w="${n.fx.bevel === "hard" ? 127000 : 63500}" h="${n.fx.bevel === "hard" ? 127000 : 63500}" prst="${n.fx.bevel === "hard" ? "angle" : "circle"}"/>` : "";
    const ext = n.fx.depth ? ` extrusionH="${Math.round(n.fx.depth * 12700)}"` : "";
    parts.push(`<a:sp3d${ext}>${bev}</a:sp3d>`);
  }
  return parts.length ? `<dgm:spPr>${parts.join("")}</dgm:spPr>` : "<dgm:spPr/>";
}
function runProps(n: SANode): string {
  const t = n.tx ?? {};
  const a = [`lang="ru-RU"`];
  if (t.bold) a.push('b="1"'); if (t.italic) a.push('i="1"'); if (t.underline) a.push('u="sng"'); if (t.strike) a.push('strike="sngStrike"'); if (t.size) a.push(`sz="${Math.round(t.size * 75)}"`);
  const tfx = [
    t.shadow ? '<a:outerShdw blurRad="38100" dist="25400" dir="2700000"><a:prstClr val="black"><a:alpha val="45000"/></a:prstClr></a:outerShdw>' : "",
    t.glow ? `<a:glow rad="63500"><a:srgbClr val="${hex(t.glow)}"><a:alpha val="65000"/></a:srgbClr></a:glow>` : "",
  ].filter(Boolean).join("");
  const fillPart = t.grad ? gradFillXml({ a: t.grad[0], b: t.grad[1], angle: 0 }) : (t.color ? solid(t.color) : "");
  const kids = (t.outline ? `<a:ln w="9525">${solid(t.outline)}</a:ln>` : "") + fillPart + (tfx ? `<a:effectLst>${tfx}</a:effectLst>` : "") + (t.font ? `<a:latin typeface="${X(t.font)}"/>` : "");
  return `<a:rPr ${a.join(" ")}${kids ? `>${kids}</a:rPr>` : "/>"}`;
}
function pProps(n: SANode): string {
  const t = n.tx;
  if (!t) return "";
  const attrs: string[] = [];
  if (t.ta) attrs.push(`algn="${t.ta === "l" ? "l" : t.ta === "r" ? "r" : "ctr"}"`);
  if (t.indent) attrs.push(`marL="${Math.round(t.indent * EMU)}"`);
  const kids: string[] = [];
  if (t.lh && t.lh > 0.7) kids.push(`<a:lnSpc><a:spcPct val="${Math.round(t.lh * 100000)}"/></a:lnSpc>`);
  if (t.spaceAfter) kids.push(`<a:spcAft><a:spcPts val="${Math.round(t.spaceAfter * 75)}"/></a:spcAft>`);
  if (t.list === "bullet") kids.push('<a:buChar char="•"/>');
  else if (t.list === "number") kids.push('<a:buAutoNum type="arabicPeriod"/>');
  if (!attrs.length && !kids.length) return "";
  return `<a:pPr${attrs.length ? " " + attrs.join(" ") : ""}${kids.length ? `>${kids.join("")}</a:pPr>` : "/>"}`;
}

/* ---------------- export ---------------- */
export function dataXml(m: SAModel, drawingRelId: string): string {
  const L = layoutById(m.layout);
  const docId = guid("doc" + m.uid);
  const pts: string[] = [], cx: string[] = [];
  pts.push(`<dgm:pt modelId="${docId}" type="doc"><dgm:prSet loTypeId="${layoutUrn(m.layout)}" loCatId="${catOf(L.cat)}" qsTypeId="${styleUrn(m.style)}" qsCatId="simple" csTypeId="${colorsUrn(m.colors)}" csCatId="accent1" phldr="0"/><dgm:spPr/><dgm:t><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ru-RU"/></a:p></dgm:t></dgm:pt>`);
  const empty = `<dgm:t><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ru-RU"/></a:p></dgm:t>`;
  const walk = (list: SANode[], parent: string) => list.forEach((n, i) => {
    const id = guid("n" + n.id), cxn = guid("c" + n.id), pt = guid("p" + n.id), st = guid("s" + n.id);
    const paras = (n.text || "").split("\n").map((ln) => (ln ? `<a:p>${pProps(n)}<a:r>${runProps(n)}<a:t>${X(ln)}</a:t></a:r></a:p>` : `<a:p><a:endParaRPr lang="ru-RU"/></a:p>`)).join("");
    pts.push(`<dgm:pt modelId="${id}"${n.asst ? ' type="asst"' : ""}><dgm:prSet${n.text ? "" : ' phldrT="[Текст]"'} custT="${n.tx?.size ? 1 : 0}"/>${nodeSpPr(n)}<dgm:t><a:bodyPr/><a:lstStyle/>${paras}</dgm:t></dgm:pt>`);
    pts.push(`<dgm:pt modelId="${pt}" type="parTrans" cxnId="${cxn}"><dgm:prSet/><dgm:spPr/>${empty}</dgm:pt>`);
    pts.push(`<dgm:pt modelId="${st}" type="sibTrans" cxnId="${cxn}"><dgm:prSet/><dgm:spPr/>${empty}</dgm:pt>`);
    cx.push(`<dgm:cxn modelId="${cxn}" srcId="${parent}" destId="${id}" srcOrd="${i}" destOrd="0" parTransId="${pt}" sibTransId="${st}"/>`);
    walk(n.children, id);
  });
  walk(m.nodes, docId);
  const ext = btoa(unescape(encodeURIComponent(JSON.stringify({ ...m, imp: undefined }))));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:dataModel xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}"><dgm:ptLst>${pts.join("")}</dgm:ptLst><dgm:cxnLst>${cx.join("")}</dgm:cxnLst><dgm:bg/><dgm:whole/><dgm:extLst><a:ext uri="http://schemas.microsoft.com/office/drawing/2008/diagram"><dsp:dataModelExt xmlns:dsp="${NS.dsp}" relId="${drawingRelId}" minVer="http://schemas.openxmlformats.org/drawingml/2006/diagram"/></a:ext><a:ext uri="urn:auraword:smartart:1"><aw:model xmlns:aw="urn:auraword:smartart">${ext}</aw:model></a:ext></dgm:extLst></dgm:dataModel>`;
}

const DEFAULT_LAYOUT_BODY = `<dgm:title val=""/><dgm:desc val=""/><dgm:catLst><dgm:cat type="list" pri="400"/></dgm:catLst><dgm:sampData><dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"><dgm:prSet phldr="1"/></dgm:pt><dgm:pt modelId="2"><dgm:prSet phldr="1"/></dgm:pt><dgm:pt modelId="3"><dgm:prSet phldr="1"/></dgm:pt></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="4" srcId="0" destId="1" srcOrd="0" destOrd="0"/><dgm:cxn modelId="5" srcId="0" destId="2" srcOrd="1" destOrd="0"/><dgm:cxn modelId="6" srcId="0" destId="3" srcOrd="2" destOrd="0"/></dgm:cxnLst><dgm:bg/><dgm:whole/></dgm:dataModel></dgm:sampData><dgm:styleData><dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"/><dgm:pt modelId="2"/></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="3" srcId="0" destId="1" srcOrd="0" destOrd="0"/><dgm:cxn modelId="4" srcId="0" destId="2" srcOrd="1" destOrd="0"/></dgm:cxnLst><dgm:bg/><dgm:whole/></dgm:dataModel></dgm:styleData><dgm:clrData><dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"/><dgm:pt modelId="2"/><dgm:pt modelId="3"/><dgm:pt modelId="4"/></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="5" srcId="0" destId="1" srcOrd="0" destOrd="0"/><dgm:cxn modelId="6" srcId="0" destId="2" srcOrd="1" destOrd="0"/><dgm:cxn modelId="7" srcId="0" destId="3" srcOrd="2" destOrd="0"/><dgm:cxn modelId="8" srcId="0" destId="4" srcOrd="3" destOrd="0"/></dgm:cxnLst><dgm:bg/><dgm:whole/></dgm:dataModel></dgm:clrData><dgm:layoutNode name="diagram"><dgm:varLst><dgm:dir/><dgm:resizeHandles val="exact"/></dgm:varLst><dgm:choose name="Name0"><dgm:if name="Name1" func="var" arg="dir" op="equ" val="norm"><dgm:alg type="snake"><dgm:param type="grDir" val="tL"/><dgm:param type="flowDir" val="row"/><dgm:param type="contDir" val="sameDir"/><dgm:param type="off" val="ctr"/></dgm:alg></dgm:if><dgm:else name="Name2"><dgm:alg type="snake"><dgm:param type="grDir" val="tR"/><dgm:param type="flowDir" val="row"/><dgm:param type="contDir" val="sameDir"/><dgm:param type="off" val="ctr"/></dgm:alg></dgm:else></dgm:choose><dgm:shape xmlns:r="${NS.r}" r:blip=""><dgm:adjLst/></dgm:shape><dgm:presOf/><dgm:constrLst><dgm:constr type="w" for="ch" forName="node" refType="w"/><dgm:constr type="h" for="ch" forName="node" refType="w" refFor="ch" refForName="node" fact="0.6"/><dgm:constr type="w" for="ch" forName="sibTrans" refType="w" refFor="ch" refForName="node" fact="0.1"/><dgm:constr type="sp" refType="w" refFor="ch" refForName="sibTrans"/><dgm:constr type="primFontSz" for="ch" forName="node" op="equ" val="65"/></dgm:constrLst><dgm:ruleLst/><dgm:forEach name="Name3" axis="ch" ptType="node"><dgm:layoutNode name="node"><dgm:varLst><dgm:bulletEnabled val="1"/></dgm:varLst><dgm:alg type="tx"/><dgm:shape xmlns:r="${NS.r}" type="rect" r:blip=""><dgm:adjLst/></dgm:shape><dgm:presOf axis="desOrSelf" ptType="node"/><dgm:constrLst><dgm:constr type="lMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="rMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="tMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="bMarg" refType="primFontSz" fact="0.3"/></dgm:constrLst><dgm:ruleLst><dgm:rule type="primFontSz" val="9"/></dgm:ruleLst></dgm:layoutNode><dgm:forEach name="Name4" axis="followSib" ptType="sibTrans" cnt="1"><dgm:layoutNode name="sibTrans"><dgm:alg type="sp"/><dgm:shape xmlns:r="${NS.r}" r:blip=""><dgm:adjLst/></dgm:shape><dgm:presOf/><dgm:constrLst/><dgm:ruleLst/></dgm:layoutNode></dgm:forEach></dgm:forEach></dgm:layoutNode>`;
/* ---- real layoutDef trees ----------------------------------------------------------------------------------------------------------------------
 * Every layout gets its own dgm:layoutDef: the algorithm family (lin / snake / cycle / hierChild / pyra / composite) is chosen from the layout's category
 * AND from the geometry the AuraWord engine actually produces for the layout's sample data (flow direction, grid, ring), and the node / connector shape types
 * are taken from the engine's own shapes. This is an approximation of Word's built-in definitions (not a copy of them): Word recomputes the diagram from this
 * file, but whether Word's result matches AuraWord's cached drawing has NOT been verified in Microsoft Word. */
const PRST_OF = (kind: string, fallback: string) => PRST[kind] ?? fallback;
type Geo = { alg: "lin" | "snake" | "cycle" | "hier" | "pyra" | "matrix"; vertical: boolean; node: string; conn: string | null; bullets: boolean; picture: boolean };
export function layoutGeometry(L: LayoutDef): Geo {
  const sample = sampleNodes(L, "Текст"), shapes = L.build({ nodes: sample, W: 480, H: 360 });
  const nodes = shapes.filter((q) => q.role === "node" || q.role === "child" || q.role === "accent");
  const conn = shapes.find((q) => q.role === "conn" && q.kind !== "line");
  const cs = nodes.map((q) => [q.x + q.w / 2, q.y + q.h / 2] as const);
  const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
  const spanX = Math.max(...xs) - Math.min(...xs), spanY = Math.max(...ys) - Math.min(...ys);
  const rows = new Set(ys.map((y) => Math.round(y / 12))).size, cols = new Set(xs.map((x) => Math.round(x / 12))).size;
  const cx = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length), cy = ys.reduce((a, b) => a + b, 0) / Math.max(1, ys.length);
  const radii = cs.map((c) => Math.hypot(c[0] - cx, c[1] - cy)), meanR = radii.reduce((a, b) => a + b, 0) / Math.max(1, radii.length);
  const ring = cs.length >= 3 && meanR > 20 && radii.filter((r) => Math.abs(r - meanR) < meanR * 0.18).length >= cs.length - 1;
  const firstNode = shapes.find((q) => q.role === "node");
  let alg: Geo["alg"] = "snake";
  if (L.cat === "hierarchy") alg = "hier";
  else if (L.cat === "pyramid") alg = "pyra";
  else if (L.cat === "matrix") alg = "matrix";
  else if (L.cat === "cycle" || (L.cat === "relationship" && (ring || radii.some((r, i) => i > 0 && r < 1)))) alg = "cycle";
  else if (rows > 1 && cols > 1) alg = "snake";
  else alg = "lin";
  return { alg, vertical: spanY > spanX, node: PRST_OF(firstNode?.kind ?? "rect", "rect"), conn: conn ? PRST_OF(conn.kind, "rightArrow") : null, bullets: L.depth > 1, picture: shapes.some((q) => q.pic) };
}
const SH = (type: string, adj = "") => `<dgm:shape${type ? ` type="${type}"` : ""} r:blip=""><dgm:adjLst>${adj}</dgm:adjLst></dgm:shape>`;
const MARG = '<dgm:constr type="tMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="bMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="lMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="rMarg" refType="primFontSz" fact="0.3"/>';
const FONTRULE = '<dgm:rule type="primFontSz" val="9"/>';
const textNode = (name: string, geo: Geo, h = "0.6", lbl = "node1") => `<dgm:layoutNode name="${name}" styleLbl="${lbl}"><dgm:varLst><dgm:bulletEnabled val="${geo.bullets ? "1" : "0"}"/></dgm:varLst><dgm:alg type="tx"/>${SH(geo.node, geo.node === "roundRect" ? '<dgm:adj idx="1" val="0.1"/>' : "")}<dgm:presOf axis="desOrSelf" ptType="node"/><dgm:constrLst><dgm:constr type="h" refType="w" fact="${h}"/>${MARG}</dgm:constrLst><dgm:ruleLst>${FONTRULE}</dgm:ruleLst></dgm:layoutNode>`;
const connNode = (geo: Geo, lbl = "sibTrans2D1") => `<dgm:forEach name="Name5" axis="followSib" ptType="sibTrans" cnt="1"><dgm:layoutNode name="sibTrans" styleLbl="${lbl}"><dgm:alg type="conn"/>${SH(geo.conn ?? "rightArrow")}<dgm:presOf axis="self"/><dgm:constrLst><dgm:constr type="h" refType="w" fact="0.62"/><dgm:constr type="connDist"/><dgm:constr type="begPad" refType="connDist" fact="0.25"/><dgm:constr type="endPad" refType="connDist" fact="0.22"/></dgm:constrLst><dgm:ruleLst/><dgm:layoutNode name="connectorText"><dgm:alg type="tx"><dgm:param type="autoTxRot" val="grav"/></dgm:alg>${SH(geo.conn ?? "rightArrow").replace("<dgm:shape ", '<dgm:shape hideGeom="1" ')}<dgm:presOf axis="self"/><dgm:constrLst><dgm:constr type="lMarg"/><dgm:constr type="rMarg"/><dgm:constr type="tMarg"/><dgm:constr type="bMarg"/></dgm:constrLst><dgm:ruleLst/></dgm:layoutNode></dgm:layoutNode></dgm:forEach>`;
const dirChoose = (a: (rtl: boolean) => string) => `<dgm:choose name="Name1"><dgm:if name="Name2" func="var" arg="dir" op="equ" val="norm">${a(false)}</dgm:if><dgm:else name="Name3">${a(true)}</dgm:else></dgm:choose>`;
const ROOT_VARS = '<dgm:varLst><dgm:dir/><dgm:resizeHandles val="exact"/></dgm:varLst>';
function hierLevel(geo: Geo, depth: number, max: number): string {
  const kidsXml = depth + 1 < max ? `<dgm:forEach name="Lvl${depth + 1}" axis="ch" ptType="node">${hierLevel(geo, depth + 1, max)}</dgm:forEach>` : "";
  return `<dgm:layoutNode name="hierRoot${depth}" styleLbl="node${Math.min(depth, 4)}"><dgm:varLst><dgm:chPref val="1"/></dgm:varLst><dgm:alg type="hierRoot"/>${SH("")}<dgm:presOf/><dgm:constrLst><dgm:constr type="w" refType="w"/><dgm:constr type="h" refType="w" fact="0.3"/></dgm:constrLst><dgm:ruleLst/>`
    + `<dgm:layoutNode name="rootComposite${depth}"><dgm:alg type="composite"/>${SH("")}<dgm:presOf/><dgm:constrLst><dgm:constr type="l" for="ch" forName="rootText${depth}"/><dgm:constr type="t" for="ch" forName="rootText${depth}"/><dgm:constr type="w" for="ch" forName="rootText${depth}" refType="w"/><dgm:constr type="h" for="ch" forName="rootText${depth}" refType="h"/></dgm:constrLst><dgm:ruleLst/>`
    + `<dgm:layoutNode name="rootText${depth}" styleLbl="node${Math.min(depth, 4)}"><dgm:varLst><dgm:chPref val="3"/></dgm:varLst><dgm:alg type="tx"/>${SH(geo.node)}<dgm:presOf axis="self"/><dgm:constrLst>${MARG}</dgm:constrLst><dgm:ruleLst>${FONTRULE}</dgm:ruleLst></dgm:layoutNode></dgm:layoutNode>`
    + (kidsXml ? `<dgm:layoutNode name="hierChild${depth}"><dgm:alg type="hierChild"/>${SH("")}<dgm:presOf/><dgm:constrLst><dgm:constr type="sibSp" refType="w" fact="0.1"/><dgm:constr type="w" for="ch" forName="hierRoot${depth + 1}" refType="w"/></dgm:constrLst><dgm:ruleLst/>${kidsXml}</dgm:layoutNode>` : "")
    + `</dgm:layoutNode>`;
}
function layoutTree(L: LayoutDef, geo: Geo): string {
  const root = (alg: string, constr: string, body: string) => `<dgm:layoutNode name="diagram">${ROOT_VARS}${alg}${SH("")}<dgm:presOf/><dgm:constrLst>${constr}<dgm:constr type="primFontSz" for="des" forName="node" op="equ" val="65"/></dgm:constrLst><dgm:ruleLst/>${body}</dgm:layoutNode>`;
  switch (geo.alg) {
    case "lin": {
      const d = geo.vertical;
      const alg = dirChoose((rtl) => `<dgm:alg type="lin"><dgm:param type="linDir" val="${d ? "fromT" : rtl ? "fromR" : "fromL"}"/></dgm:alg>`);
      const constr = d
        ? '<dgm:constr type="h" for="ch" forName="node" refType="h"/><dgm:constr type="w" for="ch" forName="node" refType="h" fact="1.6"/><dgm:constr type="h" for="ch" forName="sibTrans" refType="h" refFor="ch" refForName="node" fact="0.4"/>'
        : '<dgm:constr type="w" for="ch" forName="node" refType="w"/><dgm:constr type="h" for="ch" forName="node" refType="w" refFor="ch" refForName="node" fact="0.6"/><dgm:constr type="w" for="ch" forName="sibTrans" refType="w" refFor="ch" refForName="node" fact="0.4"/>';
      return root(alg, constr, `<dgm:forEach name="Name4" axis="ch" ptType="node">${textNode("node", geo, d ? "0.5" : "0.6", geo.picture ? "fgImgPlace1" : "node1")}${geo.conn ? connNode(geo) : '<dgm:forEach name="Name5" axis="followSib" ptType="sibTrans" cnt="1"><dgm:layoutNode name="sibTrans"><dgm:alg type="sp"/>' + SH("") + '<dgm:presOf/><dgm:constrLst><dgm:constr type="w" refType="w" fact="0.1"/></dgm:constrLst><dgm:ruleLst/></dgm:layoutNode></dgm:forEach>'}</dgm:forEach>`);
    }
    case "snake": {
      const alg = dirChoose((rtl) => `<dgm:alg type="snake"><dgm:param type="grDir" val="${rtl ? "tR" : "tL"}"/><dgm:param type="flowDir" val="row"/><dgm:param type="contDir" val="sameDir"/><dgm:param type="off" val="ctr"/></dgm:alg>`);
      return root(alg, '<dgm:constr type="w" for="ch" forName="node" refType="w"/><dgm:constr type="h" for="ch" forName="node" refType="w" refFor="ch" refForName="node" fact="0.6"/><dgm:constr type="w" for="ch" forName="sibTrans" refType="w" refFor="ch" refForName="node" fact="0.1"/>',
        `<dgm:forEach name="Name4" axis="ch" ptType="node">${textNode("node", geo, "0.6", geo.picture ? "fgImgPlace1" : "node1")}${geo.conn ? connNode(geo) : '<dgm:forEach name="Name5" axis="followSib" ptType="sibTrans" cnt="1"><dgm:layoutNode name="sibTrans"><dgm:alg type="sp"/>' + SH("") + '<dgm:presOf/><dgm:constrLst/><dgm:ruleLst/></dgm:layoutNode></dgm:forEach>'}</dgm:forEach>`);
    }
    case "cycle": {
      const alg = dirChoose((rtl) => `<dgm:alg type="cycle"><dgm:param type="stAng" val="0"/><dgm:param type="spanAng" val="${rtl ? "-360" : "360"}"/><dgm:param type="rotPath" val="none"/></dgm:alg>`);
      return root(alg, '<dgm:constr type="w" for="ch" forName="node" refType="w" fact="0.3"/><dgm:constr type="h" for="ch" forName="node" refType="w" refFor="ch" refForName="node" fact="0.6"/><dgm:constr type="diam" for="ch" forName="sibTrans" refType="w"/>',
        `<dgm:forEach name="Name4" axis="ch" ptType="node">${textNode("node", geo, geo.node === "ellipse" ? "1" : "0.6")}${geo.conn ? connNode(geo, "sibTrans2D1") : ""}</dgm:forEach>`);
    }
    case "hier": {
      const max = Math.max(1, L.depth);
      const alg = L.asst
        ? '<dgm:alg type="hierChild"><dgm:param type="chAlign" val="ctr"/><dgm:param type="secLinDir" val="fromT"/></dgm:alg>'
        : geo.vertical
          ? '<dgm:alg type="hierChild"><dgm:param type="chAlign" val="ctr"/></dgm:alg>'
          : '<dgm:alg type="hierChild"><dgm:param type="chAlign" val="l"/></dgm:alg>';
      return `<dgm:layoutNode name="diagram">${ROOT_VARS}${dirChoose(() => alg)}${SH("")}<dgm:presOf/><dgm:constrLst><dgm:constr type="w" for="ch" forName="hierRoot0" refType="w"/><dgm:constr type="primFontSz" for="des" forName="rootText0" op="equ" val="65"/></dgm:constrLst><dgm:ruleLst/><dgm:forEach name="Lvl0" axis="ch" ptType="node">${hierLevel(geo, 0, max)}</dgm:forEach></dgm:layoutNode>`;
    }
    case "pyra": {
      const inv = /inv/i.test(L.id);
      const alg = `<dgm:alg type="pyra"><dgm:param type="linDir" val="${inv ? "fromB" : "fromT"}"/><dgm:param type="txDir" val="${inv ? "fromB" : "fromT"}"/></dgm:alg>`;
      return root(alg, '<dgm:constr type="w" for="ch" forName="node" refType="w"/><dgm:constr type="h" for="ch" forName="node" refType="h"/>', `<dgm:forEach name="Name4" axis="ch" ptType="node">${textNode("node", { ...geo, node: "trapezoid" }, "0.3")}</dgm:forEach>`);
    }
    default: { // matrix: composite with four quadrants addressed by st/cnt
      const q = [0, 1, 2, 3].map((i) => `<dgm:constr type="l" for="ch" forName="quad${i + 1}" refType="w" fact="${i % 2 ? 0.51 : 0}"/><dgm:constr type="t" for="ch" forName="quad${i + 1}" refType="h" fact="${i > 1 ? 0.51 : 0}"/><dgm:constr type="w" for="ch" forName="quad${i + 1}" refType="w" fact="0.49"/><dgm:constr type="h" for="ch" forName="quad${i + 1}" refType="h" fact="0.49"/>`).join("");
      return root('<dgm:alg type="composite"/>', q, [0, 1, 2, 3].map((i) => `<dgm:forEach name="Q${i + 1}" axis="ch" ptType="node" st="${i + 1}" cnt="1">${textNode("quad" + (i + 1), geo, "0.6")}</dgm:forEach>`).join(""));
    }
  }
}
export function layoutXml(m: SAModel): string {
  const L = layoutById(m.layout), geo = layoutGeometry(L);
  const desc = L.wordId
    ? `[AuraWord structural approximation for Word ID: ${L.wordId}; NOT verified against a Word-created layoutDef] ${L.desc}`
    : `[AuraWord custom layout: ${L.id}] ${L.desc}`;
  const head = DEFAULT_LAYOUT_BODY.slice(0, DEFAULT_LAYOUT_BODY.indexOf("<dgm:layoutNode")).replace('<dgm:title val=""/><dgm:desc val=""/>', `<dgm:title val="${X(L.name)}"/><dgm:desc val="${X(desc)}"/>`).replace('type="list"', `type="${L.cat}"`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:layoutDef xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}" xmlns:r="${NS.r}" uniqueId="${layoutUrn(m.layout)}">${head}${layoutTree(L, geo)}</dgm:layoutDef>`;
}
const LBLS = ["node0", "lnNode1", "vennNode1", "alignNode1", "node1", "node2", "node3", "node4", "fgImgPlace1", "alignImgPlace1", "bgImgPlace1", "sibTrans2D1", "fgSibTrans2D1", "bgSibTrans2D1", "sibTrans1D1", "callout", "asst0", "asst1", "asst2", "asst3", "asst4", "parChTrans2D1", "parChTrans2D2", "parChTrans2D3", "parChTrans2D4", "parChTrans1D1", "parChTrans1D2", "parChTrans1D3", "parChTrans1D4", "fgAcc1", "conFgAcc1", "alignAcc1", "trAlignAcc1", "bgAcc1", "solidFgAcc1", "solidAlignAcc1", "solidBgAcc1", "fgAccFollowNode1", "alignAccFollowNode1", "bgAccFollowNode1", "fgAcc0", "fgAcc2", "bgShp", "dkBgShp", "trBgShp", "fgShp", "revTx"];
export function colorsXml(m: SAModel): string {
  const sc = schemeById(m.colors);
  const m1 = /^accent(\d)_(\d)$/.exec(sc.id), colorful = /^colorful(\d)$/.exec(sc.id);
  const clr = (v: string, extra = "") => `<a:schemeClr val="${v}">${extra}</a:schemeClr>`;
  let fill: string, line: string, txf: string, meth = "repeat";
  if (m1) { const a = "accent" + m1[1], k = +m1[2]; fill = k === 1 ? clr("lt1") : clr(a, k === 5 ? '<a:alpha val="60000"/>' : ""); line = k === 1 ? clr(a) : clr("lt1"); txf = k === 1 ? clr("dk1") : clr("lt1"); }
  else if (colorful) { const k = +colorful[1]; meth = k === 1 ? "repeat" : "cycle"; fill = k === 1 ? [2, 3, 4, 5, 6].map((i) => clr("accent" + i)).join("") : clr("accent" + k) + clr("accent" + (k + 1)); line = clr("lt1"); txf = clr("lt1"); }
  else if (sc.id === "dark2f") { fill = clr("dk2"); line = clr("lt1"); txf = clr("lt1"); }
  else { const d = sc.id === "dark1" ? "dk1" : "dk2"; fill = clr("lt1"); line = clr(d); txf = clr("dk1"); }
  const lbls = LBLS.map((n) => `<dgm:styleLbl name="${n}"><dgm:fillClrLst meth="${meth}">${fill}</dgm:fillClrLst><dgm:linClrLst meth="repeat">${line}</dgm:linClrLst><dgm:effectClrLst/><dgm:txLinClrLst/><dgm:txFillClrLst meth="repeat">${txf}</dgm:txFillClrLst><dgm:txEffectClrLst/></dgm:styleLbl>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:colorsDef xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}" uniqueId="${colorsUrn(m.colors)}"><dgm:title val=""/><dgm:desc val=""/><dgm:catLst><dgm:cat type="accent1" pri="11200"/></dgm:catLst>${lbls}</dgm:colorsDef>`;
}
export function styleXml(m: SAModel): string {
  const s = styleById(m.style), z = '<a:scrgbClr r="0" g="0" b="0"/>';
  const sp3d = s.bevel ? `<dgm:sp3d><a:bevelT w="${s.bevel === 2 ? 127000 : 63500}" h="${s.bevel === 2 ? 127000 : 63500}"/>${s.extrude ? `` : ""}</dgm:sp3d>` : s.extrude ? `<dgm:sp3d extrusionH="${s.extrude * 12700}"/>` : "<dgm:sp3d/>";
  const lbls = LBLS.map((n) => `<dgm:styleLbl name="${n}"><dgm:scene3d><a:camera prst="orthographicFront"/><a:lightRig rig="threePt" dir="t"/></dgm:scene3d>${sp3d}<dgm:txPr/><dgm:style><a:lnRef idx="${s.lineW >= 3 ? 3 : s.lineW >= 1 ? 2 : 1}">${z}</a:lnRef><a:fillRef idx="${s.grad >= 2 ? 3 : s.grad ? 2 : 1}">${z}</a:fillRef><a:effectRef idx="${s.shadow ? 2 : 0}">${z}</a:effectRef><a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef></dgm:style></dgm:styleLbl>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:styleDef xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}" uniqueId="${styleUrn(m.style)}"><dgm:title val=""/><dgm:desc val=""/><dgm:catLst><dgm:cat type="simple" pri="10100"/></dgm:catLst><dgm:scene3d><a:camera prst="orthographicFront"/><a:lightRig rig="threePt" dir="t"/></dgm:scene3d>${lbls}</dgm:styleDef>`;
}

/* --- SVG path flattening for custGeom --- */
type Pt = [number, number];
function arcPts(x1: number, y1: number, rx: number, ry: number, phi: number, fa: number, fs: number, x2: number, y2: number): Pt[] {
  if (!rx || !ry) return [[x2, y2]];
  const p = (phi * Math.PI) / 180, c = Math.cos(p), s = Math.sin(p);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + s * dy, yp = -s * dx + c * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
  const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den)), cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(6, Math.ceil(Math.abs(dt) / (Math.PI / 18))), out: Pt[] = [];
  for (let i = 1; i <= n; i++) { const t = t1 + (dt * i) / n; out.push([c * rx * Math.cos(t) - s * ry * Math.sin(t) + cx, s * rx * Math.cos(t) + c * ry * Math.sin(t) + cy]); }
  return out;
}
export function flatten(d: string): { pts: Pt[]; closed: boolean }[] {
  const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const subs: { pts: Pt[]; closed: boolean }[] = [];
  let cur: { pts: Pt[]; closed: boolean } | null = null, x = 0, y = 0, sx = 0, sy = 0, cmd = "", i = 0;
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case "M": { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; subs.push(cur); cmd = rel ? "l" : "L"; break; }
      case "L": { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; cur?.pts.push([x, y]); break; }
      case "H": { const nx = num(); x = rel ? x + nx : nx; cur?.pts.push([x, y]); break; }
      case "V": { const ny = num(); y = rel ? y + ny : ny; cur?.pts.push([x, y]); break; }
      case "A": { const rx = num(), ry = num(), ph = num(), fa = num(), fs = num(), nx = num(), ny = num(); const ex = rel ? x + nx : nx, ey = rel ? y + ny : ny; arcPts(x, y, rx, ry, ph, fa, fs, ex, ey).forEach((p) => cur?.pts.push(p)); x = ex; y = ey; break; }
      case "Z": if (cur) cur.closed = true; x = sx; y = sy; cmd = "M"; i = i; break;
      default: i++;
    }
  }
  return subs.filter((s) => s.pts.length > 1);
}
const PRST: Record<string, string> = { rect: "rect", round: "roundRect", ellipse: "ellipse", chevron: "chevron", homePlate: "homePlate", rightArrow: "rightArrow", leftArrow: "leftArrow", upArrow: "upArrow", downArrow: "downArrow", triangle: "triangle", diamond: "diamond", hexagon: "hexagon", trapezoid: "trapezoid", plus: "mathPlus", minus: "mathMinus", equals: "mathEqual", roundTop: "round2SameRect" };

function spXml(it: RItem, m: SAModel, k: number, imgRel: ((src: string) => string | null) | undefined, claimedNodes: Set<string>): string {
  const s = it.s;
  let geom: string, ox = s.x, oy = s.y, w = s.w, h = s.h, rot = s.rot ?? 0;
  const prst = PRST[s.kind];
  if (!prst || m.rtl) {
    const subs = flatten(it.d);
    if (!subs.length) return "";
    const all = subs.flatMap((q) => q.pts);
    const x0 = Math.min(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), x1 = Math.max(...all.map((p) => p[0])), y1 = Math.max(...all.map((p) => p[1]));
    ox = x0; oy = y0; w = Math.max(1, x1 - x0); h = Math.max(1, y1 - y0); rot = 0;
    const open = s.kind === "line" || s.role === "line";
    const e = (v: number) => Math.round(v * EMU);
    const paths = subs.map((q) => `<a:moveTo><a:pt x="${e(q.pts[0][0] - x0)}" y="${e(q.pts[0][1] - y0)}"/></a:moveTo>${q.pts.slice(1).map((p) => `<a:lnTo><a:pt x="${e(p[0] - x0)}" y="${e(p[1] - y0)}"/></a:lnTo>`).join("")}${q.closed && !open ? "<a:close/>" : ""}`).join("");
    geom = `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${e(w)}" h="${e(h)}"${open ? ' fill="none"' : ""}>${paths}</a:path></a:pathLst></a:custGeom>`;
  } else geom = `<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>`;
  const fa = it.opacity * it.fillAlpha;
  const blip = it.img && imgRel ? imgRel(it.img) : null; // picture fill: a:blipFill + relationship to word/media (never a flattened bitmap of the whole diagram)
  const crop = it.imgSpec ? (() => {
    const cx = Math.round(((it.imgSpec.cropX ?? 0) / 100) * 10000);
    const cy = Math.round(((it.imgSpec.cropY ?? 0) / 100) * 10000);
    return cx || cy ? `<a:srcRect l="${Math.max(0, cx)}" t="${Math.max(0, cy)}" r="${Math.max(0, -cx)}" b="${Math.max(0, -cy)}"/>` : "<a:srcRect/>";
  })() : "<a:srcRect/>";
  const fill = blip ? `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${blip}"/>${crop}<a:stretch><a:fillRect/></a:stretch></a:blipFill>`
    : it.pattern ? pattFillXml(it.pattern)
    : it.fill === null ? "<a:noFill/>"
    : it.stops ? `<a:gradFill rotWithShape="1"><a:gsLst>${it.stops.map(([o, c, a]) => `<a:gs pos="${Math.round(o * 100000)}">${srgbWithAlpha(c, a ?? fa)}</a:gs>`).join("")}</a:gsLst>${it.gradType === "radial" ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>' : `<a:lin ang="${Math.round((it.gradAngle ?? 90) * 60000)}" scaled="0"/>`}</a:gradFill>`
    : fillXml(it.fill, fa);
  const ln = it.line ? `<a:ln w="${Math.round(it.lw * EMU)}">${fillXml(it.line, it.lineAlpha)}${it.dash ? `<a:prstDash val="${prstDash(it.dash)}"/>` : ""}${lnEndsXml(it.headEnd, it.tailEnd)}</a:ln>` : "<a:ln><a:noFill/></a:ln>";
  const t = it.text;
  const tb = t?.box ?? [s.x, s.y, s.w, s.h];
  const vert = t?.dir === "vert" ? "vert270" : "horz";
  const body = t && !t.placeholder ? t.lines.map((ln) => `<a:p><a:pPr algn="${t.ta === "l" ? "l" : t.ta === "r" ? "r" : "ctr"}"${t.indent ? ` marL="${Math.round(t.indent * EMU)}"` : ""}/>` + `<a:r><a:rPr lang="ru-RU" sz="${Math.round(t.size * 75)}" kern="1200"${t.bold ? ' b="1"' : ""}${t.italic ? ' i="1"' : ""}${t.underline ? ' u="sng"' : ""}${t.strike ? ' strike="sngStrike"' : ""}>${t.grad ? gradFillXml({ a: t.grad[0], b: t.grad[1], angle: 0 }) : solid(t.color)}${t.font ? `<a:latin typeface="${X(t.font)}"/>` : ""}</a:rPr><a:t>${X(ln)}</a:t></a:r></a:p>`).join("") : "<a:p><a:endParaRPr lang=\"ru-RU\"/></a:p>";
  const e = (v: number) => Math.round(Number.isFinite(v) ? v * EMU : 0);
  const shapeId = k + 2;
  const shapeName = `${s.role === "line" ? "Connector" : s.role === "accent" ? "Accent" : s.role === "conn" ? "Arrow" : "Shape"} ${shapeId}`;
  // Tie the primary shape for each logical node directly to its dgm:pt modelId so persisted drawing stays linked to dataModel.
  let modelId = guid(`sp_${m.uid}_${shapeId}`);
  if (s.nid && !s.arrow && (s.role === "node" || s.role === "child" || s.role === "label" || (s.role === "accent" && s.pic))) {
    if (!claimedNodes.has(s.nid)) { modelId = guid("n" + s.nid); claimedNodes.add(s.nid); }
    else modelId = guid(`sp_${s.nid}_${shapeId}`);
  }
  const txX = e(tb[0]), txY = e(tb[1]), txW = Math.max(EMU, e(tb[2])), txH = Math.max(EMU, e(tb[3]));
  const oxE = e(ox), oyE = e(oy), wE = Math.max(s.kind === "line" || s.role === "line" ? 0 : EMU, e(w)), hE = Math.max(s.kind === "line" || s.role === "line" ? 0 : EMU, e(h));
  return `<dsp:sp modelId="${modelId}"><dsp:nvSpPr><dsp:cNvPr id="${shapeId}" name="${X(shapeName)}"/><dsp:cNvSpPr/></dsp:nvSpPr><dsp:spPr><a:xfrm${rot ? ` rot="${Math.round(rot * 60000)}"` : ""}><a:off x="${oxE}" y="${oyE}"/><a:ext cx="${wE}" cy="${hE}"/></a:xfrm>${geom}${fill}${ln}</dsp:spPr><dsp:style><a:lnRef idx="2"><a:scrgbClr r="0" g="0" b="0"/></a:lnRef><a:fillRef idx="1"><a:scrgbClr r="0" g="0" b="0"/></a:fillRef><a:effectRef idx="0"><a:scrgbClr r="0" g="0" b="0"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef></dsp:style><dsp:txBody><a:bodyPr spcFirstLastPara="0" vert="${vert}" wrap="square" lIns="45720" tIns="45720" rIns="45720" bIns="45720" numCol="1" spcCol="1270" anchor="${t?.va === "t" ? "t" : t?.va === "b" ? "b" : "ctr"}" anchorCtr="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${body}</dsp:txBody><dsp:txXfrm><a:off x="${txX}" y="${txY}"/><a:ext cx="${txW}" cy="${txH}"/></dsp:txXfrm></dsp:sp>`;
}
export function drawingXml(m: SAModel, imgRel?: (src: string) => string | null): string {
  const r = resolve(m, { exportMode: true });
  const claimed = new Set<string>();
  const sps = r.items.map((it, i) => (it.s.noText && !it.fill && !it.line ? "" : spXml(it, m, i, imgRel, claimed))).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dsp:drawing xmlns:dgm="${NS.dgm}" xmlns:dsp="${NS.dsp}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><dsp:spTree><dsp:nvGrpSpPr><dsp:cNvPr id="1" name="Diagram"/><dsp:cNvGrpSpPr/></dsp:nvGrpSpPr><dsp:grpSpPr/>${sps}</dsp:spTree></dsp:drawing>`;
}
/** Portable editable grouped DrawingML shapes (<wpg:wgp> / <wps:wsp>) for "Совместимость" DOCX export mode */
export function portableGroupRun(m: SAModel, docPrId: number, imgRel?: (src: string) => string | null): string {
  const r = resolve(m, { exportMode: true });
  const e = (v: number) => Math.round(Number.isFinite(v) ? v * EMU : 0);
  const wE = Math.max(EMU, e(m.w)), hE = Math.max(EMU, e(m.h));
  const claimed = new Set<string>();
  const wsps = r.items.map((it, i) => {
    if (it.s.noText && !it.fill && !it.line) return "";
    const dsp = spXml(it, m, i, imgRel, claimed);
    if (!dsp) return "";
    return dsp
      .replace(/^<dsp:sp modelId="[^"]*">/, "<wps:wsp>")
      .replace(/<\/dsp:sp>$/, "</wps:wsp>")
      .replace(/<dsp:nvSpPr><dsp:cNvPr ([^>]*)\/><dsp:cNvSpPr\/><\/dsp:nvSpPr>/, '<wps:cNvPr $1/><wps:cNvSpPr/>')
      .replace(/<dsp:spPr>/g, "<wps:spPr>").replace(/<\/dsp:spPr>/g, "</wps:spPr>")
      .replace(/<dsp:style>/g, "<wps:style>").replace(/<\/dsp:style>/g, "</wps:style>")
      .replace(/<dsp:txBody>/g, "<wps:txbx><w:txbxContent><w:p>").replace(/<\/dsp:txBody>/g, "</w:p></w:txbxContent></wps:txbx>")
      .replace(/<wps:txbx><w:txbxContent><w:p><a:bodyPr[\s\S]*?<a:lstStyle\/>([\s\S]*?)<\/w:p><\/w:txbxContent><\/wps:txbx>/, (_m, inner: string) => {
        const paras = Array.from(inner.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)).map((x) => x[1]);
        const text = paras.length ? paras.map((t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join("") : "<w:p/>";
        return `<wps:txbx><w:txbxContent>${text}</w:txbxContent></wps:txbx><wps:bodyPr lIns="45720" tIns="45720" rIns="45720" bIns="45720" anchor="ctr"/>`;
      })
      .replace(/<dsp:txXfrm>[\s\S]*?<\/dsp:txXfrm>/g, "");
  }).join("");
  const WPG = "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup";
  const WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${wE}" cy="${hE}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="Схема ${docPrId}" descr="${X(m.alt ?? "")}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${WPG}"><wpg:wgp xmlns:wpg="${WPG}" xmlns:wps="${WPS}" xmlns:r="${NS.r}"><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wE}" cy="${hE}"/><a:chOff x="0" y="0"/><a:chExt cx="${wE}" cy="${hE}"/></a:xfrm></wpg:grpSpPr>${wsps}</wpg:wgp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
/** Valid DrawingML picture fallback run referencing an embedded SVG visual part (for mc:Fallback, zero duplicate rendering) */
export function svgFallbackDrawingRun(m: SAModel, svgRelId: string, docPrId: number): string {
  const wE = Math.max(EMU, Math.round(m.w * EMU)), hE = Math.max(EMU, Math.round(m.h * EMU));
  const PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${wE}" cy="${hE}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="Схема ${docPrId}" descr="${X(m.alt ?? "")}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NS.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}" xmlns:r="${NS.r}"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="SmartArt_${docPrId}.svg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${svgRelId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wE}" cy="${hE}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
/** Valid OOXML mc:AlternateContent wrapper so readers show EITHER Choice (native SmartArt) OR Fallback (embedded SVG), never both */
export function alternateContentRun(choiceRun: string, fallbackRun: string): string {
  return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="dgm">${choiceRun}</mc:Choice><mc:Fallback>${fallbackRun}</mc:Fallback></mc:AlternateContent>`;
}
/** run-level drawing (w:r) that references the five diagram parts */
export function inlineDrawingRun(m: SAModel, ids: { dm: string; lo: string; qs: string; cs: string }, docPrId: number): string {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${Math.round(m.w * EMU)}" cy="${Math.round(m.h * EMU)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="Схема ${docPrId}" descr="${X(m.alt ?? "")}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${NS.dgm}"><dgm:relIds xmlns:dgm="${NS.dgm}" xmlns:r="${NS.r}" r:dm="${ids.dm}" r:lo="${ids.lo}" r:qs="${ids.qs}" r:cs="${ids.cs}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
export function inlineDrawing(m: SAModel, ids: { dm: string; lo: string; qs: string; cs: string }, docPrId: number): string {
  const jc = m.wrap === "center" ? '<w:pPr><w:jc w:val="center"/></w:pPr>' : m.wrap === "right" ? '<w:pPr><w:jc w:val="right"/></w:pPr>' : "";
  return `<w:p>${jc}${inlineDrawingRun(m, ids, docPrId)}</w:p>`;
}

/* ---------------- import ---------------- */
const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");
const kids = (el: Element, name: string) => Array.from(el.children).filter((c) => c.localName === name);
const all = (el: Element | Document, name: string) => Array.from(el.getElementsByTagNameNS("*", name));
const suffix = (u: string | null | undefined) => (u ?? "").split("/").pop() ?? "";
const CAT_DEFAULT: Record<string, string> = { list: "default", process: "process1", cycle: "cycle2", hierarchy: "hierarchy1", relationship: "venn1", matrix: "matrix3", pyramid: "pyramid1", picture: "picAccent" };
const PATT_FROM_PRST: Record<string, "hatch" | "diag" | "cross" | "dots" | "grid"> = {
  ltHorz: "hatch", horz: "hatch", dkHorz: "hatch", narHorz: "hatch",
  ltUpDiag: "diag", ltDnDiag: "diag", dkUpDiag: "diag", dkDnDiag: "diag", wdUpDiag: "diag", wdDnDiag: "diag",
  diagCross: "cross", lgConfetti: "dots",
  smGrid: "grid", lgGrid: "grid", dotGrid: "grid",
  pct5: "dots", pct10: "dots", pct20: "dots", pct25: "dots", pct30: "dots", pct50: "dots",
};
const ARROW_FROM_OOXML: Record<string, "triangle" | "open" | "oval" | "diamond"> = {
  triangle: "triangle", stealth: "triangle",
  arrow: "open",
  oval: "oval",
  diamond: "diamond",
};
function alphaOf(el: Element | null): number | undefined {
  if (!el) return;
  const a = el.getElementsByTagNameNS("*", "alpha")[0];
  if (!a) return;
  const raw = a.getAttribute("val");
  if (raw === null) return;
  const v = +raw / 100000;
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : undefined;
}
function clrOf(el: Element | null): string | undefined {
  if (!el) return;
  const s = el.getElementsByTagNameNS("*", "srgbClr")[0];
  if (s) return "#" + s.getAttribute("val");
  const sc = el.getElementsByTagNameNS("*", "schemeClr")[0];
  const v = sc?.getAttribute("val");
  if (v && v in THEME) return (THEME as Record<string, string>)[v];
  if (v === "tx1") return THEME.dk1; if (v === "bg1") return THEME.lt1;
  if (v && /^accent\d$/.test(v)) return ACCENTS[+v.slice(6) - 1];
}
export function parseDiagram(p: { data: string; layout?: string; colors?: string; style?: string; drawing?: string }, size: { w: number; h: number }, alt = ""): SAModel {
  const dd = parse(p.data);
  // AuraWord's own lossless model
  const aw = all(dd, "model")[0];
  if (aw?.textContent) {
    try {
      const m = JSON.parse(decodeURIComponent(escape(atob(aw.textContent.trim())))) as SAModel;
      if (m && m.v === 1 && layoutById(m.layout)) { m.imp = undefined; m.w = size.w || m.w; m.h = size.h || m.h; if (alt) m.alt = alt; return m; }
    } catch { /* fall through to standard import */ }
  }
  const ptEls = all(dd, "pt"), byId = new Map<string, Element>();
  let docId = "";
  ptEls.forEach((pt) => { byId.set(pt.getAttribute("modelId")!, pt); if (pt.getAttribute("type") === "doc") docId = pt.getAttribute("modelId")!; });
  const doc = byId.get(docId);
  const pr = doc ? kids(doc, "prSet")[0] : undefined;
  const cxns = all(dd, "cxn").filter((c) => !c.getAttribute("type") || c.getAttribute("type") === "parOf");
  const childrenOf = (id: string) => cxns.filter((c) => c.getAttribute("srcId") === id).sort((a, b) => +(a.getAttribute("srcOrd") ?? 0) - +(b.getAttribute("srcOrd") ?? 0)).map((c) => c.getAttribute("destId")!);
  const build = (id: string): SANode | null => {
    const pt = byId.get(id);
    const ptType = pt?.getAttribute("type");
    if (!pt || (ptType && ptType !== "node" && ptType !== "asst")) return null;
    const t = kids(pt, "t")[0];
    const text = t ? all(t, "p").map((q) => all(q, "t").map((x) => x.textContent ?? "").join("")).join("\n").replace(/\n+$/, "") : "";
    const n = mkNode(text, childrenOf(id).map(build).filter(Boolean) as SANode[]);
    if (ptType === "asst") n.asst = true;
    const sp = kids(pt, "spPr")[0];
    if (sp) {
      const f = kids(sp, "solidFill")[0];
      if (f) {
        n.fill = clrOf(f);
        const al = alphaOf(f);
        if (al !== undefined && al < 1) n.alpha = al;
      }
      const pf = kids(sp, "pattFill")[0];
      if (pf) {
        const prst = pf.getAttribute("prst") ?? "ltUpDiag";
        const fgEl = kids(pf, "fgClr")[0] ?? null;
        const bgEl = kids(pf, "bgClr")[0] ?? null;
        const fg = clrOf(fgEl);
        if (fg) {
          const bgAlpha = alphaOf(bgEl);
          const bg = bgAlpha === 0 ? undefined : clrOf(bgEl);
          n.pattern = { kind: PATT_FROM_PRST[prst] ?? "diag", fg, ...(bg ? { bg } : {}) };
        }
      }
      const gf = kids(sp, "gradFill")[0];
      if (gf) {
        const gsEls = all(gf, "gs");
        const lin = all(gf, "lin")[0];
        const pathEl = all(gf, "path")[0];
        const isRadial = pathEl?.getAttribute("path") === "circle";
        const parsedStops = gsEls
          .map((g) => {
            const c = clrOf(g);
            if (!c) return null;
            const offset = Math.max(0, Math.min(1, +(g.getAttribute("pos") ?? 0) / 100000));
            const sa = alphaOf(g);
            return sa !== undefined && sa < 1 ? { offset, color: c, alpha: sa } : { offset, color: c };
          })
          .filter((x): x is { offset: number; color: string; alpha?: number } => !!x)
          .sort((a, b) => a.offset - b.offset);
        if (parsedStops.length >= 2) {
          const ca = parsedStops[0].color;
          const cb = parsedStops[parsedStops.length - 1].color;
          const hasMultiOrStopAlpha = parsedStops.length > 2 || parsedStops.some((s) => s.alpha !== undefined);
          n.grad = {
            a: ca,
            b: cb,
            angle: lin ? +(lin.getAttribute("ang") ?? 5400000) / 60000 : 90,
            ...(isRadial ? { type: "radial" as const } : {}),
            ...(hasMultiOrStopAlpha ? { stops: parsedStops } : {}),
          };
          if (!n.alpha && parsedStops.every((s) => s.alpha !== undefined && s.alpha === parsedStops[0].alpha)) {
            n.alpha = parsedStops[0].alpha;
          }
        }
      }
      if (kids(sp, "noFill")[0]) n.fill = null;
      const ln = kids(sp, "ln")[0];
      if (ln) {
        const lf = kids(ln, "solidFill")[0];
        if (lf) {
          n.line = clrOf(lf);
          const la = alphaOf(lf);
          if (la !== undefined && la < 1) n.lineAlpha = la;
        }
        if (kids(ln, "noFill")[0]) n.line = null;
        const lw = ln.getAttribute("w");
        if (lw) n.lineW = +lw / EMU;
        const pd = kids(ln, "prstDash")[0];
        if (pd && pd.getAttribute("val") !== "solid") n.dash = pd.getAttribute("val")!;
        const he = kids(ln, "headEnd")[0]?.getAttribute("type");
        if (he && ARROW_FROM_OOXML[he]) n.headEnd = ARROW_FROM_OOXML[he];
        const te = kids(ln, "tailEnd")[0]?.getAttribute("type");
        if (te && ARROW_FROM_OOXML[te]) n.tailEnd = ARROW_FROM_OOXML[te];
      }
      const fxObj: NonNullable<SANode["fx"]> = {};
      const eLst = kids(sp, "effectLst")[0];
      if (eLst) {
        const os = kids(eLst, "outerShdw")[0];
        if (os) {
          fxObj.shadow = "outer";
          if (os.getAttribute("blurRad")) fxObj.shadowBlur = +os.getAttribute("blurRad")! / 12700;
          if (os.getAttribute("dist")) fxObj.shadowDist = +os.getAttribute("dist")! / 12700;
          if (os.getAttribute("dir")) fxObj.shadowAngle = +os.getAttribute("dir")! / 60000;
          const sc = clrOf(os);
          if (sc) fxObj.shadowColor = sc;
          const sa = alphaOf(os);
          if (sa !== undefined) fxObj.shadowAlpha = sa;
        }
        if (!os && kids(eLst, "innerShdw")[0]) fxObj.shadow = "inner";
        const gl = kids(eLst, "glow")[0];
        if (gl) {
          const gc = clrOf(gl);
          if (gc) fxObj.glow = gc;
          if (gl.getAttribute("rad")) fxObj.glowSize = +gl.getAttribute("rad")! / 12700;
          const ga = alphaOf(gl);
          if (ga !== undefined) fxObj.glowAlpha = ga;
        }
        const se = kids(eLst, "softEdge")[0];
        if (se?.getAttribute("rad")) fxObj.soft = +se.getAttribute("rad")! / 12700;
        const rf = kids(eLst, "reflection")[0];
        if (rf) {
          fxObj.reflection = true;
          if (rf.getAttribute("stA")) fxObj.reflAlpha = +rf.getAttribute("stA")! / 100000;
        }
      }
      const s3d = kids(sp, "scene3d")[0];
      if (s3d) {
        const cam = kids(s3d, "camera")[0];
        if (cam?.getAttribute("prst") === "perspectiveFront") fxObj.persp = 600;
        const rot = cam ? kids(cam, "rot")[0] : undefined;
        if (rot) {
          const lat = +(rot.getAttribute("lat") ?? 0) / 60000;
          const lon = +(rot.getAttribute("lon") ?? 0) / 60000;
          const rev = +(rot.getAttribute("rev") ?? 0) / 60000;
          if (lat) fxObj.rotX = lat;
          if (lon) fxObj.rotY = lon;
          if (rev) fxObj.rotZ = rev;
        }
      }
      const sp3d = kids(sp, "sp3d")[0];
      if (sp3d) {
        const extH = sp3d.getAttribute("extrusionH");
        if (extH) fxObj.depth = +extH / 12700;
        const bev = kids(sp3d, "bevelT")[0];
        if (bev) fxObj.bevel = bev.getAttribute("prst") === "angle" ? "hard" : "soft";
      }
      if (Object.keys(fxObj).length) n.fx = fxObj;
    }
    const rp = t ? all(t, "rPr")[0] : undefined;
    const pp = t ? all(t, "pPr")[0] : undefined;
    if (rp || pp) {
      const tx: NonNullable<SANode["tx"]> = {};
      if (rp) {
        if (rp.getAttribute("b") === "1") tx.bold = true;
        if (rp.getAttribute("i") === "1") tx.italic = true;
        if (rp.getAttribute("u") && rp.getAttribute("u") !== "none") tx.underline = true;
        if (rp.getAttribute("strike") && rp.getAttribute("strike") !== "noStrike") tx.strike = true;
        const c = clrOf(kids(rp, "solidFill")[0] ?? null);
        if (c) tx.color = c;
        const rgf = kids(rp, "gradFill")[0];
        if (rgf) {
          const gs = all(rgf, "gs");
          const ca = clrOf(gs[0] ?? null), cb = clrOf(gs[gs.length - 1] ?? null);
          if (ca && cb) tx.grad = [ca, cb];
        }
        const rln = kids(rp, "ln")[0];
        if (rln) { const oc = clrOf(kids(rln, "solidFill")[0] ?? null); if (oc) tx.outline = oc; }
        const refx = kids(rp, "effectLst")[0];
        if (refx) {
          if (kids(refx, "outerShdw")[0]) tx.shadow = true;
          const rgl = kids(refx, "glow")[0];
          if (rgl) { const rgc = clrOf(rgl); if (rgc) tx.glow = rgc; }
        }
        if (rp.getAttribute("sz")) tx.size = +rp.getAttribute("sz")! / 75;
        const fnt = rp.getElementsByTagNameNS("*", "latin")[0]?.getAttribute("typeface");
        if (fnt) tx.font = fnt;
      }
      if (pp) {
        const al2 = pp.getAttribute("algn");
        if (al2 === "l" || al2 === "r" || al2 === "ctr") tx.ta = al2 === "ctr" ? "c" : al2;
        if (pp.getAttribute("marL")) tx.indent = +pp.getAttribute("marL")! / EMU;
        const lnSpcPct = kids(pp, "lnSpc")[0] && all(kids(pp, "lnSpc")[0], "spcPct")[0]?.getAttribute("val");
        if (lnSpcPct) tx.lh = +lnSpcPct / 100000;
        const spcAftPts = kids(pp, "spcAft")[0] && all(kids(pp, "spcAft")[0], "spcPts")[0]?.getAttribute("val");
        if (spcAftPts) tx.spaceAfter = +spcAftPts / 75;
        if (kids(pp, "buChar")[0]) tx.list = "bullet";
        else if (kids(pp, "buAutoNum")[0]) tx.list = "number";
      }
      if (Object.keys(tx).length) n.tx = tx;
    }
    return n;
  };
  const nodes = childrenOf(docId).map(build).filter(Boolean) as SANode[];
  // layout resolution
  const loId = suffix(pr?.getAttribute("loTypeId")) || suffix(p.layout ? parse(p.layout).documentElement.getAttribute("uniqueId") : "");
  let lay = layoutByWordId(loId) ?? (pr?.getAttribute("loTypeId")?.startsWith("urn:auraword/layout/") ? LAYOUTS.find((l) => l.id === loId) : undefined);
  let warn: string | undefined;
  if (!lay) {
    const cat = pr?.getAttribute("loCatId") || (p.layout ? all(parse(p.layout), "cat")[0]?.getAttribute("type") : "") || "list";
    lay = layoutById(CAT_DEFAULT[cat] ?? "default");
    warn = `Макет Word «${loId || "?"}» не входит в каталог AuraWord — использован ближайший макет «${lay.name}». Структура и текст сохранены; оригинальный макет сохранён в файле.`;
  }
  const csId = suffix(pr?.getAttribute("csTypeId")), qsId = suffix(pr?.getAttribute("qsTypeId"));
  const colors = COLOR_SCHEMES.find((c) => c.ooxml === csId)?.id ?? "accent1_2";
  const style = SA_STYLES.find((s) => s.ooxml === qsId)?.id ?? "simple";
  const m = defaultModel(lay.id, nodes.length ? nodes : [mkNode("")], colors, style);
  m.w = size.w || m.w; m.h = size.h || m.h; m.uid = uid(); m.alt = alt;
  m.imp = { data: p.data, layout: p.layout, colors: p.colors, quickStyle: p.style, drawing: p.drawing, layoutId: loId, colorsId: csId, styleId: qsId };
  if (warn) m.warn = warn;
  return m;
}
export const EMU_PX = EMU;
