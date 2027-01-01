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
const norm360 = (d: number) => ((Math.round((Number.isFinite(d) ? d : 0) * 60000) % 21600000) + 21600000) % 21600000;
const SA_VALID_MATS = new Set(["legacyMatte", "legacyPlastic", "legacyMetal", "legacyWireframe", "matte", "plastic", "metal", "warmMatte", "translucentPowder", "powder", "dkEdge", "softEdge", "clear", "flat", "softmetal"]);
const materialOfStyle = (styleId?: string) => {
  if (styleId === "metal") return "metal";
  if (styleId === "powder") return "powder";
  if (styleId === "polished" || styleId === "cartoon") return "plastic";
  if (styleId === "flat") return "flat";
  return "matte";
};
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
    : `<a:lin ang="${norm360(g.angle)}" scaled="0"/>`;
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
function nodeSpPr(n: SANode, fallbackFill?: string | null): string {
  const parts: string[] = [];
  if (n.pattern) parts.push(pattFillXml(n.pattern));
  else if (n.grad) parts.push(gradFillXml(n.grad, n.alpha));
  else if (n.fill !== undefined) parts.push(n.fill ? fillXml(n.fill, n.alpha) : "<a:noFill/>");
  if (n.line !== undefined || n.lineW !== undefined || n.dash || n.lineAlpha !== undefined || n.headEnd || n.tailEnd) {
    parts.push(`<a:ln w="${Math.round((n.lineW ?? 1) * EMU)}">${n.line === null ? "<a:noFill/>" : n.line ? fillXml(n.line, n.lineAlpha) : ""}${n.dash && n.dash !== "solid" ? `<a:prstDash val="${prstDash(n.dash)}"/>` : ""}${lnEndsXml(n.headEnd, n.tailEnd)}</a:ln>`);
  }
  const fx: string[] = [];
  // ECMA-376 CT_EffectList order: glow, innerShdw, outerShdw, reflection, softEdge
  if (n.fx?.glow) fx.push(`<a:glow rad="${Math.round((n.fx.glowSize ?? 8) * 12700)}"><a:srgbClr val="${hex(n.fx.glow)}"><a:alpha val="${Math.round((n.fx.glowAlpha ?? 0.6) * 100000)}"/></a:srgbClr></a:glow>`);
  if (n.fx?.shadow === "inner") fx.push('<a:innerShdw blurRad="63500" dist="50800" dir="13500000"><a:prstClr val="black"><a:alpha val="32000"/></a:prstClr></a:innerShdw>');
  if (n.fx?.shadow === "outer") {
    const blur = Math.round((n.fx.shadowBlur ?? 4) * 12700);
    const dist = Math.round((n.fx.shadowDist ?? 3) * 12700);
    const dir = Math.round((((n.fx.shadowAngle ?? 45) % 360 + 360) % 360) * 60000);
    const alpha = Math.round((n.fx.shadowAlpha ?? 0.4) * 100000);
    const clr = n.fx.shadowColor ? `<a:srgbClr val="${hex(n.fx.shadowColor)}"><a:alpha val="${alpha}"/></a:srgbClr>` : `<a:prstClr val="black"><a:alpha val="${alpha}"/></a:prstClr>`;
    fx.push(`<a:outerShdw blurRad="${blur}" dist="${dist}" dir="${dir}" algn="tl" rotWithShape="0">${clr}</a:outerShdw>`);
  }
  if (n.fx?.reflection) fx.push(`<a:reflection blurRad="6350" stA="${Math.round((n.fx.reflAlpha ?? 0.5) * 100000)}" endA="300" endPos="55000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/>`);
  if (n.fx?.soft) fx.push(`<a:softEdge rad="${Math.round(n.fx.soft * 12700)}"/>`);
  if (fx.length) parts.push(`<a:effectLst>${fx.join("")}</a:effectLst>`);
  if (n.fx?.rotX || n.fx?.rotY || n.fx?.rotZ || n.fx?.bevel || n.fx?.depth || n.fx?.persp) {
    const hasPersp = !!n.fx?.persp;
    const cam = hasPersp
      ? `<a:camera prst="perspectiveFront" fov="${Math.max(60000, Math.min(10800000, Math.round((n.fx.persp ?? 45) * 60000)))}"><a:rot lat="${norm360(n.fx.rotX ?? 0)}" lon="${norm360(n.fx.rotY ?? 0)}" rev="${norm360(n.fx.rotZ ?? 0)}"/></a:camera>`
      : `<a:camera prst="orthographicFront"><a:rot lat="${norm360(n.fx.rotX ?? 0)}" lon="${norm360(n.fx.rotY ?? 0)}" rev="${norm360(n.fx.rotZ ?? 0)}"/></a:camera>`;
    parts.push(`<a:scene3d>${cam}<a:lightRig rig="balanced" dir="t"/></a:scene3d>`);
  }
  if (n.fx?.bevel || n.fx?.depth) {
    const bev = n.fx.bevel ? `<a:bevelT w="${n.fx.bevel === "hard" ? 127000 : 63500}" h="${n.fx.bevel === "hard" ? 127000 : 63500}" prst="${n.fx.bevel === "hard" ? "angle" : "softRound"}"/>` : "";
    const ext = n.fx.depth ? ` extrusionH="${Math.round(n.fx.depth * 12700)}"` : "";
    const extBase = n.fill || n.grad?.stops?.[0]?.color || n.grad?.a || fallbackFill || null;
    const extClr = n.fx.depth && extBase ? `<a:extrusionClr><a:srgbClr val="${hex(extBase)}"/></a:extrusionClr>` : "";
    parts.push(`<a:sp3d${ext} prstMaterial="matte">${bev}${extClr}</a:sp3d>`);
  }
  return parts.length ? `<dgm:spPr>${parts.join("")}</dgm:spPr>` : "<dgm:spPr/>";
}
function runProps(n: SANode, lang = "ru-RU"): string {
  const t = n.tx ?? {};
  const a = [`lang="${X(lang)}"`];
  if (t.bold) a.push('b="1"'); if (t.italic) a.push('i="1"'); if (t.underline) a.push('u="sng"'); if (t.strike) a.push('strike="sngStrike"'); if (t.size) a.push(`sz="${Math.round(t.size * 75)}"`);
  const tfx = [
    t.glow ? `<a:glow rad="63500"><a:srgbClr val="${hex(t.glow)}"><a:alpha val="65000"/></a:srgbClr></a:glow>` : "",
    t.shadow ? '<a:outerShdw blurRad="38100" dist="25400" dir="2700000"><a:prstClr val="black"><a:alpha val="45000"/></a:prstClr></a:outerShdw>' : "",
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
export function dataXml(m: SAModel, drawingRelId: string, docLang = "ru-RU"): string {
  const L = layoutById(m.layout);
  const docId = guid("doc" + m.uid);
  const lang = X(docLang || "ru-RU");
  const phText = lang.toLowerCase().startsWith("ru") ? "[Текст]" : "[Text]";
  const pts: string[] = [], cx: string[] = [];
  pts.push(`<dgm:pt modelId="${docId}" type="doc"><dgm:prSet loTypeId="${layoutUrn(m.layout)}" loCatId="${catOf(L.cat)}" qsTypeId="${styleUrn(m.style)}" qsCatId="simple" csTypeId="${colorsUrn(m.colors)}" csCatId="accent1" phldr="0"/><dgm:spPr/><dgm:t><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="${lang}"/></a:p></dgm:t></dgm:pt>`);
  const empty = `<dgm:t><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="${lang}"/></a:p></dgm:t>`;
  const scheme = schemeById(m.colors);
  const walk = (list: SANode[], parent: string) => list.forEach((n, i) => {
    const id = guid("n" + n.id), cxn = guid("c" + n.id), pt = guid("p" + n.id), st = guid("s" + n.id);
    const paras = (n.text || "").split("\n").map((ln) => (ln ? `<a:p>${pProps(n)}<a:r>${runProps(n, docLang)}<a:t>${X(ln)}</a:t></a:r></a:p>` : `<a:p><a:endParaRPr lang="${lang}"/></a:p>`)).join("");
    const fallbackFill = scheme.paint(i, list.length, "node").fill;
    pts.push(`<dgm:pt modelId="${id}"${n.asst ? ' type="asst"' : ""}><dgm:prSet${n.text ? "" : ` phldrT="${phText}"`} custT="${n.tx && Object.keys(n.tx).length ? 1 : 0}"/>${nodeSpPr(n, fallbackFill)}<dgm:t><a:bodyPr/><a:lstStyle/>${paras}</dgm:t></dgm:pt>`);
    pts.push(`<dgm:pt modelId="${pt}" type="parTrans" cxnId="${cxn}"><dgm:prSet/><dgm:spPr/>${empty}</dgm:pt>`);
    pts.push(`<dgm:pt modelId="${st}" type="sibTrans" cxnId="${cxn}"><dgm:prSet/><dgm:spPr/>${empty}</dgm:pt>`);
    cx.push(`<dgm:cxn modelId="${cxn}" srcId="${parent}" destId="${id}" srcOrd="${i}" destOrd="0" parTransId="${pt}" sibTransId="${st}"/>`);
    walk(n.children, id);
  });
  walk(m.nodes, docId);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:dataModel xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}"><dgm:ptLst>${pts.join("")}</dgm:ptLst><dgm:cxnLst>${cx.join("")}</dgm:cxnLst><dgm:bg/><dgm:whole/><dgm:extLst><a:ext uri="http://schemas.microsoft.com/office/drawing/2008/diagram"><dsp:dataModelExt xmlns:dsp="${NS.dsp}" relId="${drawingRelId}" minVer="http://schemas.openxmlformats.org/drawingml/2006/diagram"/></a:ext></dgm:extLst></dgm:dataModel>`;
}
export function smartArtModelB64(m: SAModel): string {
  const extBytes = new TextEncoder().encode(JSON.stringify({ ...m, imp: undefined }));
  let extBin = "";
  for (let bi = 0; bi < extBytes.length; bi++) extBin += String.fromCharCode(extBytes[bi]);
  return btoa(extBin);
}
export function customXmlItemForSmartArt(m: SAModel, idx: number): { itemXml: string; propsXml: string; relsXml: string; storeId: string } {
  const storeId = guid(`auraword-sa-${idx}-${m.uid}`);
  const b64 = smartArtModelB64(m);
  const itemXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<aw:smartArtModel xmlns:aw="urn:auraword:smartart" index="${idx}" uid="${X(m.uid)}">${b64}</aw:smartArtModel>`;
  const propsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<ds:datastoreItem xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml" ds:itemID="${storeId}"><ds:schemaRefs><ds:schemaRef ds:uri="urn:auraword:smartart"/></ds:schemaRefs></ds:datastoreItem>`;
  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps${idx}.xml"/></Relationships>`;
  return { itemXml, propsXml, relsXml, storeId };
}

const DEFAULT_LAYOUT_BODY = `<dgm:title val=""/><dgm:desc val=""/><dgm:catLst><dgm:cat type="list" pri="400"/></dgm:catLst><dgm:sampData><dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"><dgm:prSet phldr="1"/></dgm:pt><dgm:pt modelId="2"><dgm:prSet phldr="1"/></dgm:pt><dgm:pt modelId="3"><dgm:prSet phldr="1"/></dgm:pt></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="4" srcId="0" destId="1" srcOrd="0" destOrd="0"/><dgm:cxn modelId="5" srcId="0" destId="2" srcOrd="1" destOrd="0"/><dgm:cxn modelId="6" srcId="0" destId="3" srcOrd="2" destOrd="0"/></dgm:cxnLst><dgm:bg/><dgm:whole/></dgm:dataModel></dgm:sampData><dgm:styleData><dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"/><dgm:pt modelId="2"/></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="3" srcId="0" destId="1" srcOrd="0" destOrd="0"/><dgm:cxn modelId="4" srcId="0" destId="2" srcOrd="1" destOrd="0"/></dgm:cxnLst><dgm:bg/><dgm:whole/></dgm:dataModel></dgm:styleData><dgm:clrData><dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"/><dgm:pt modelId="1"/><dgm:pt modelId="2"/><dgm:pt modelId="3"/><dgm:pt modelId="4"/></dgm:ptLst><dgm:cxnLst><dgm:cxn modelId="5" srcId="0" destId="1" srcOrd="0" destOrd="0"/><dgm:cxn modelId="6" srcId="0" destId="2" srcOrd="1" destOrd="0"/><dgm:cxn modelId="7" srcId="0" destId="3" srcOrd="2" destOrd="0"/><dgm:cxn modelId="8" srcId="0" destId="4" srcOrd="3" destOrd="0"/></dgm:cxnLst><dgm:bg/><dgm:whole/></dgm:dataModel></dgm:clrData><dgm:layoutNode name="diagram"><dgm:varLst><dgm:dir/><dgm:resizeHandles val="exact"/></dgm:varLst><dgm:choose name="Name0"><dgm:if name="Name1" func="var" arg="dir" op="equ" val="norm"><dgm:alg type="snake"><dgm:param type="grDir" val="tL"/><dgm:param type="flowDir" val="row"/><dgm:param type="contDir" val="sameDir"/><dgm:param type="off" val="ctr"/></dgm:alg></dgm:if><dgm:else name="Name2"><dgm:alg type="snake"><dgm:param type="grDir" val="tR"/><dgm:param type="flowDir" val="row"/><dgm:param type="contDir" val="sameDir"/><dgm:param type="off" val="ctr"/></dgm:alg></dgm:else></dgm:choose><dgm:shape><dgm:adjLst/></dgm:shape><dgm:presOf/><dgm:constrLst><dgm:constr type="w" for="ch" forName="node" refType="w"/><dgm:constr type="h" for="ch" forName="node" refType="w" refFor="ch" refForName="node" fact="0.6"/><dgm:constr type="w" for="ch" forName="sibTrans" refType="w" refFor="ch" refForName="node" fact="0.1"/><dgm:constr type="sp" refType="w" refFor="ch" refForName="sibTrans"/><dgm:constr type="primFontSz" for="ch" forName="node" op="equ" val="65"/></dgm:constrLst><dgm:ruleLst/><dgm:forEach name="Name3" axis="ch" ptType="node"><dgm:layoutNode name="node"><dgm:varLst><dgm:bulletEnabled val="1"/></dgm:varLst><dgm:alg type="tx"/><dgm:shape type="rect"><dgm:adjLst/></dgm:shape><dgm:presOf axis="desOrSelf" ptType="node"/><dgm:constrLst><dgm:constr type="lMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="rMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="tMarg" refType="primFontSz" fact="0.3"/><dgm:constr type="bMarg" refType="primFontSz" fact="0.3"/></dgm:constrLst><dgm:ruleLst><dgm:rule type="primFontSz" val="9"/></dgm:ruleLst></dgm:layoutNode><dgm:forEach name="Name4" axis="followSib" ptType="sibTrans" cnt="1"><dgm:layoutNode name="sibTrans"><dgm:alg type="sp"/><dgm:shape><dgm:adjLst/></dgm:shape><dgm:presOf/><dgm:constrLst/><dgm:ruleLst/></dgm:layoutNode></dgm:forEach></dgm:forEach></dgm:layoutNode>`;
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
  const spanX = xs.length ? Math.max(...xs) - Math.min(...xs) : 0, spanY = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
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
const SH = (type: string, adj = "") => `<dgm:shape${type ? ` type="${type}"` : ""}><dgm:adjLst>${adj}</dgm:adjLst></dgm:shape>`;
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
  const srgb = (c: string) => `<a:srgbClr val="${hex(c)}"/>`;
  let fill: string, line: string, txf: string, meth = "repeat";
  if (m1) {
    const a = "accent" + m1[1], k = +m1[2];
    if (k === 3 || k === 4) {
      fill = [0, 1, 2, 3, 4].map((i) => srgb(sc.paint(i, 5, "node").fill ?? "#4472c4")).join("");
      line = clr("lt1");
      txf = clr("lt1");
      meth = k === 3 ? "span" : "cycle";
    } else {
      fill = k === 1 ? clr("lt1") : clr(a, k === 5 ? '<a:alpha val="60000"/>' : "");
      line = k === 1 ? clr(a) : clr("lt1");
      txf = k === 1 ? clr("dk1") : clr("lt1");
    }
  } else if (sc.id.startsWith("pal_")) {
    fill = [0, 1, 2, 3, 4].map((i) => srgb(sc.paint(i, 5, "node").fill ?? "#4472c4")).join("");
    line = clr("lt1");
    txf = clr("lt1");
    meth = "repeat";
  } else if (colorful) { const k = +colorful[1]; meth = k === 1 ? "repeat" : "cycle"; fill = k === 1 ? [2, 3, 4, 5, 6].map((i) => clr("accent" + i)).join("") : clr("accent" + k) + clr("accent" + (k + 1)); line = clr("lt1"); txf = clr("lt1"); }
  else if (sc.id === "dark2f") { fill = clr("dk2"); line = clr("lt1"); txf = clr("lt1"); }
  else { const d = sc.id === "dark1" ? "dk1" : "dk2"; fill = clr("lt1"); line = clr(d); txf = clr("dk1"); }
  const lbls = LBLS.map((n) => `<dgm:styleLbl name="${n}"><dgm:fillClrLst meth="${meth}">${fill}</dgm:fillClrLst><dgm:linClrLst meth="repeat">${line}</dgm:linClrLst><dgm:effectClrLst/><dgm:txLinClrLst/><dgm:txFillClrLst meth="repeat">${txf}</dgm:txFillClrLst><dgm:txEffectClrLst/></dgm:styleLbl>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:colorsDef xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}" uniqueId="${colorsUrn(m.colors)}"><dgm:title val=""/><dgm:desc val=""/><dgm:catLst><dgm:cat type="accent1" pri="11200"/></dgm:catLst>${lbls}</dgm:colorsDef>`;
}
export function styleXml(m: SAModel): string {
  const s = styleById(m.style);
  const sc = schemeById(m.colors);
  const baseMatch = /^accent(\d)_/.exec(sc.id);
  const baseScheme = baseMatch ? `accent${baseMatch[1]}` : sc.id === "dark2f" ? "dk2" : "accent1";
  const z = `<a:schemeClr val="${baseScheme}"/>`;
  const mat = materialOfStyle(s.id);
  const safeMat = SA_VALID_MATS.has(mat) ? mat : "matte";
  const camXml = s.scene === "birds"
    ? `<a:camera prst="isometricTopUp"><a:rot lat="${norm360(35)}" lon="${norm360(315)}" rev="0"/></a:camera><a:lightRig rig="balanced" dir="t"/>`
    : s.scene === "sunset"
      ? `<a:camera prst="perspectiveAbove"><a:rot lat="${norm360(18)}" lon="${norm360(345)}" rev="${norm360(-3)}"/></a:camera><a:lightRig rig="sunset" dir="t"/>`
      : `<a:camera prst="orthographicFront"/><a:lightRig rig="balanced" dir="t"/>`;
  const extClrStyle = s.extrude ? `<a:extrusionClr>${z}</a:extrusionClr>` : "";
  const sp3d = s.bevel
    ? `<dgm:sp3d${s.extrude ? ` extrusionH="${s.extrude * 12700}"` : ""} prstMaterial="${safeMat}"><a:bevelT w="${s.bevel === 2 ? 127000 : 63500}" h="${s.bevel === 2 ? 127000 : 63500}" prst="${s.bevel === 2 ? "softRound" : "circle"}"/>${extClrStyle}</dgm:sp3d>`
    : s.extrude ? `<dgm:sp3d extrusionH="${s.extrude * 12700}" prstMaterial="${safeMat}">${extClrStyle}</dgm:sp3d>` : "<dgm:sp3d/>";
  const isOutline = (baseMatch && sc.id.endsWith("_1")) || sc.id === "dark1" || sc.id === "dark2";
  const fontClr = isOutline ? '<a:schemeClr val="dk1"/>' : '<a:schemeClr val="lt1"/>';
  const lbls = LBLS.map((n) => `<dgm:styleLbl name="${n}"><dgm:scene3d>${camXml}</dgm:scene3d>${sp3d}<dgm:txPr/><dgm:style><a:lnRef idx="${s.lineW >= 3 ? 3 : s.lineW >= 1 ? 2 : 1}">${z}</a:lnRef><a:fillRef idx="${s.grad >= 2 ? 3 : s.grad ? 2 : 1}">${z}</a:fillRef><a:effectRef idx="${s.shadow ? 2 : 0}">${z}</a:effectRef><a:fontRef idx="minor">${fontClr}</a:fontRef></dgm:style></dgm:styleLbl>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dgm:styleDef xmlns:dgm="${NS.dgm}" xmlns:a="${NS.a}" uniqueId="${styleUrn(m.style)}"><dgm:title val=""/><dgm:desc val=""/><dgm:catLst><dgm:cat type="simple" pri="10100"/></dgm:catLst><dgm:scene3d>${camXml}</dgm:scene3d>${lbls}</dgm:styleDef>`;
}

/* --- SVG path flattening for custGeom --- */
type Pt = [number, number];
function arcPts(x1: number, y1: number, rx: number, ry: number, phi: number, fa: number, fs: number, x2: number, y2: number): Pt[] {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry || (Math.abs(x1 - x2) < 1e-6 && Math.abs(y1 - y2) < 1e-6)) return [[x2, y2]];
  const p = (phi * Math.PI) / 180, c = Math.cos(p), s = Math.sin(p);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + s * dy, yp = -s * dx + c * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
  if (den <= 1e-12) return [[x2, y2]];
  const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den)), cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(12, Math.ceil(Math.abs(dt) / (Math.PI / 36))), out: Pt[] = [];
  for (let i = 1; i <= n; i++) { const t = t1 + (dt * i) / n; out.push([c * rx * Math.cos(t) - s * ry * Math.sin(t) + cx, s * rx * Math.cos(t) + c * ry * Math.sin(t) + cy]); }
  return out;
}
function cubicPts(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, steps = 10): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, mt = 1 - t;
    out.push([
      mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3,
      mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3,
    ]);
  }
  return out;
}
function quadPts(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, steps = 8): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, mt = 1 - t;
    out.push([
      mt * mt * x0 + 2 * mt * t * x1 + t * t * x2,
      mt * mt * y0 + 2 * mt * t * y1 + t * t * y2,
    ]);
  }
  return out;
}
export function flatten(d: string): { pts: Pt[]; closed: boolean }[] {
  const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const subs: { pts: Pt[]; closed: boolean }[] = [];
  let cur: { pts: Pt[]; closed: boolean } | null = null, x = 0, y = 0, sx = 0, sy = 0, lastCx = 0, lastCy = 0, prevCmd = "", cmd = "", i = 0;
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase();
    const up = cmd.toUpperCase();
    switch (up) {
      case "M": { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; subs.push(cur); cmd = rel ? "l" : "L"; break; }
      case "L": { const nx = num(), ny = num(); x = rel ? x + nx : nx; y = rel ? y + ny : ny; cur?.pts.push([x, y]); break; }
      case "H": { const nx = num(); x = rel ? x + nx : nx; cur?.pts.push([x, y]); break; }
      case "V": { const ny = num(); y = rel ? y + ny : ny; cur?.pts.push([x, y]); break; }
      case "C": {
        const x1 = rel ? x + num() : num(), y1 = rel ? y + num() : num();
        const x2 = rel ? x + num() : num(), y2 = rel ? y + num() : num();
        const ex = rel ? x + num() : num(), ey = rel ? y + num() : num();
        cubicPts(x, y, x1, y1, x2, y2, ex, ey).forEach((p) => cur?.pts.push(p));
        lastCx = x2; lastCy = y2; x = ex; y = ey; break;
      }
      case "S": {
        const x1 = prevCmd === "C" || prevCmd === "S" ? 2 * x - lastCx : x;
        const y1 = prevCmd === "C" || prevCmd === "S" ? 2 * y - lastCy : y;
        const x2 = rel ? x + num() : num(), y2 = rel ? y + num() : num();
        const ex = rel ? x + num() : num(), ey = rel ? y + num() : num();
        cubicPts(x, y, x1, y1, x2, y2, ex, ey).forEach((p) => cur?.pts.push(p));
        lastCx = x2; lastCy = y2; x = ex; y = ey; break;
      }
      case "Q": {
        const x1 = rel ? x + num() : num(), y1 = rel ? y + num() : num();
        const ex = rel ? x + num() : num(), ey = rel ? y + num() : num();
        quadPts(x, y, x1, y1, ex, ey).forEach((p) => cur?.pts.push(p));
        lastCx = x1; lastCy = y1; x = ex; y = ey; break;
      }
      case "T": {
        const x1 = prevCmd === "Q" || prevCmd === "T" ? 2 * x - lastCx : x;
        const y1 = prevCmd === "Q" || prevCmd === "T" ? 2 * y - lastCy : y;
        const ex = rel ? x + num() : num(), ey = rel ? y + num() : num();
        quadPts(x, y, x1, y1, ex, ey).forEach((p) => cur?.pts.push(p));
        lastCx = x1; lastCy = y1; x = ex; y = ey; break;
      }
      case "A": { const rx = num(), ry = num(), ph = num(), fa = num(), fs = num(), nx = num(), ny = num(); const ex = rel ? x + nx : nx, ey = rel ? y + ny : ny; arcPts(x, y, rx, ry, ph, fa, fs, ex, ey).forEach((p) => cur?.pts.push(p)); x = ex; y = ey; break; }
      case "Z": if (cur) cur.closed = true; x = sx; y = sy; cmd = "M"; break;
      default: i++;
    }
    prevCmd = up;
  }
  return subs.filter((s) => s.pts.length > 1);
}
const PRST: Record<string, string> = { rect: "rect", round: "roundRect", ellipse: "ellipse", chevron: "chevron", homePlate: "homePlate", rightArrow: "rightArrow", leftArrow: "leftArrow", upArrow: "upArrow", downArrow: "downArrow", triangle: "triangle", diamond: "diamond", hexagon: "hexagon", trapezoid: "trapezoid", plus: "mathPlus", minus: "mathMinus", equals: "mathEqual", roundTop: "round2SameRect" };

function presetAvLst(kind: string, w: number, h: number): string {
  const m = Math.max(1, Math.min(w, h));
  const v = (n: number) => Math.max(0, Math.min(100000, Math.round(n)));
  switch (kind) {
    case "round": { const r = Math.min(m * 0.14, 14); return `<a:avLst><a:gd name="adj" fmla="val ${v((r / m) * 100000)}"/></a:avLst>`; }
    case "roundTop": { const r = Math.min(m * 0.22, 10); return `<a:avLst><a:gd name="adj1" fmla="val ${v((r / m) * 100000)}"/><a:gd name="adj2" fmla="val 0"/></a:avLst>`; }
    case "chevron":
    case "homePlate": { const a = Math.min(h * 0.3, w * 0.17); return `<a:avLst><a:gd name="adj" fmla="val ${v((a / m) * 100000)}"/></a:avLst>`; }
    case "rightArrow":
    case "leftArrow": { const a = Math.min(h * 0.44, w * 0.38); return `<a:avLst><a:gd name="adj1" fmla="val 46000"/><a:gd name="adj2" fmla="val ${v((a / m) * 100000)}"/></a:avLst>`; }
    case "upArrow":
    case "downArrow": { const a = Math.min(w * 0.44, h * 0.38); return `<a:avLst><a:gd name="adj1" fmla="val 46000"/><a:gd name="adj2" fmla="val ${v((a / m) * 100000)}"/></a:avLst>`; }
    case "hexagon": return "<a:avLst/>"; // avoid MS Office 0x80070570 error when adj is emitted without mandatory vf/hf guides
    case "trapezoid": { const a = Math.min(w * 0.2, h * 0.6); return `<a:avLst><a:gd name="adj" fmla="val ${v((a / m) * 100000)}"/></a:avLst>`; }
    case "plus": return `<a:avLst><a:gd name="adj1" fmla="val 34000"/></a:avLst>`;
    case "minus": return `<a:avLst><a:gd name="adj1" fmla="val 34000"/></a:avLst>`;
    case "equals": return `<a:avLst><a:gd name="adj1" fmla="val 26000"/><a:gd name="adj2" fmla="val 24000"/></a:avLst>`;
    default: return "<a:avLst/>";
  }
}

function spGeometryAndFill(it: RItem, m: SAModel, imgRel?: (src: string) => string | null): { geom: string; fill: string; ln: string; ox: number; oy: number; w: number; h: number; rot: number } | null {
  const s = it.s;
  let geom: string, ox = s.x, oy = s.y, w = s.w, h = s.h, rot = s.rot ?? 0;
  const prst = PRST[s.kind];
  if (!prst || m.rtl) {
    const subs = flatten(it.d);
    if (!subs.length) return null;
    const all = subs.flatMap((q) => q.pts);
    const x0 = Math.min(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), x1 = Math.max(...all.map((p) => p[0])), y1 = Math.max(...all.map((p) => p[1]));
    const rawW = x1 - x0;
    ox = m.rtl ? m.w - x1 : x0;
    oy = y0;
    w = Math.max(1, rawW);
    h = Math.max(1, y1 - y0);
    rot = m.rtl ? -rot : rot;
    const open = s.kind === "line" || s.role === "line";
    const e = (v: number) => Math.round(v * EMU);
    const px = (xv: number) => (m.rtl ? w - (xv - x0) : xv - x0);
    const paths = subs.map((q) => `<a:moveTo><a:pt x="${e(px(q.pts[0][0]))}" y="${e(q.pts[0][1] - y0)}"/></a:moveTo>${q.pts.slice(1).map((p) => `<a:lnTo><a:pt x="${e(px(p[0]))}" y="${e(p[1] - y0)}"/></a:lnTo>`).join("")}${q.closed && !open ? "<a:close/>" : ""}`).join("");
    geom = `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${e(w)}" h="${e(h)}"${open ? ' fill="none"' : ""}>${paths}</a:path></a:pathLst></a:custGeom>`;
  } else geom = `<a:prstGeom prst="${prst}">${presetAvLst(s.kind, w, h)}</a:prstGeom>`;
  const fa = it.opacity * it.fillAlpha;
  const blip = it.img && imgRel ? imgRel(it.img) : null;
  const crop = it.imgSpec ? (() => {
    const cx = Math.round(((it.imgSpec.cropX ?? 0) / 100) * 10000);
    const cy = Math.round(((it.imgSpec.cropY ?? 0) / 100) * 10000);
    return cx || cy ? `<a:srcRect l="${Math.max(0, cx)}" t="${Math.max(0, cy)}" r="${Math.max(0, -cx)}" b="${Math.max(0, -cy)}"/>` : "<a:srcRect/>";
  })() : "<a:srcRect/>";
  const fill = blip ? `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${blip}"/>${crop}<a:stretch><a:fillRect/></a:stretch></a:blipFill>`
    : it.pattern ? pattFillXml(it.pattern)
    : it.fill === null ? "<a:noFill/>"
    : it.stops ? `<a:gradFill rotWithShape="1"><a:gsLst>${it.stops.map(([o, c, a]) => `<a:gs pos="${Math.round(o * 100000)}">${srgbWithAlpha(c, a ?? fa)}</a:gs>`).join("")}</a:gsLst>${it.gradType === "radial" ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>' : `<a:lin ang="${norm360(it.gradAngle ?? 90)}" scaled="0"/>`}</a:gradFill>`
    : fillXml(it.fill, fa);
  const dashName = it.rawDash && it.rawDash !== "solid" ? prstDash(it.rawDash) : it.dash ? prstDash(it.dash) : "";
  const ln = it.line ? `<a:ln w="${Math.round(it.lw * EMU)}">${fillXml(it.line, it.lineAlpha)}${dashName ? `<a:prstDash val="${dashName}"/>` : ""}${lnEndsXml(it.headEnd, it.tailEnd)}</a:ln>` : "<a:ln><a:noFill/></a:ln>";
  return { geom, fill, ln, ox, oy, w, h, rot };
}

function spEffectsAnd3d(it: RItem, m: SAModel): string {
  const s = it.s;
  const fx = it.fx;
  const st = styleById(m.style);
  const fxParts: string[] = [];
  // ECMA-376 CT_EffectList order: glow, innerShdw, outerShdw, reflection, softEdge
  if (fx.glow) fxParts.push(`<a:glow rad="${Math.round((fx.glowSize ?? 6) * 12700)}"><a:srgbClr val="${hex(fx.glow)}"><a:alpha val="${Math.round(Math.max(0, Math.min(1, fx.glowAlpha ?? 0.65)) * 100000)}"/></a:srgbClr></a:glow>`);
  if (fx.shadow === "inner" || (it.shadow === 2 && !fx.shadow)) {
    fxParts.push('<a:innerShdw blurRad="63500" dist="50800" dir="13500000"><a:prstClr val="black"><a:alpha val="32000"/></a:prstClr></a:innerShdw>');
  }
  if (fx.shadow === "outer") {
    const blur = Math.round((fx.shadowBlur ?? 4) * 12700);
    const dist = Math.round((fx.shadowDist ?? 3) * 12700);
    const dir = norm360(fx.shadowAngle ?? 45);
    const alpha = Math.round(Math.max(0, Math.min(1, fx.shadowAlpha ?? 0.4)) * 100000);
    const clr = fx.shadowColor ? `<a:srgbClr val="${hex(fx.shadowColor)}"><a:alpha val="${alpha}"/></a:srgbClr>` : `<a:prstClr val="black"><a:alpha val="${alpha}"/></a:prstClr>`;
    fxParts.push(`<a:outerShdw blurRad="${blur}" dist="${dist}" dir="${dir}" algn="tl" rotWithShape="0">${clr}</a:outerShdw>`);
  } else if (it.shadow === 1 && !fx.shadow) {
    fxParts.push('<a:outerShdw blurRad="50800" dist="38100" dir="2700000" algn="tl" rotWithShape="0"><a:prstClr val="black"><a:alpha val="38000"/></a:prstClr></a:outerShdw>');
  }
  if (fx.reflection) fxParts.push(`<a:reflection blurRad="6350" stA="${Math.round(Math.max(0, Math.min(1, fx.reflAlpha ?? 0.35)) * 100000)}" endA="300" endPos="55000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/>`);
  if (fx.soft) fxParts.push(`<a:softEdge rad="${Math.round(fx.soft * 12700)}"/>`);
  const effXml = fxParts.length ? `<a:effectLst>${fxParts.join("")}</a:effectLst>` : "";

  const is3dEligible = ["node", "child", "accent"].includes(s.role);
  const depthPt = fx.depth ?? (is3dEligible && st.extrude ? st.extrude : 0);
  const bevLvl = fx.bevel === "hard" ? 2 : fx.bevel === "soft" ? 1 : (is3dEligible ? it.bevel : 0);
  const hasRot = !!(fx.rotX || fx.rotY || fx.rotZ || fx.persp);
  // Keep connectors/lines coplanar with scene3d diagrams (birds/sunset) so arrows stay attached to tilted nodes.
  const hasScene = (is3dEligible || s.role === "conn" || s.role === "line") && !!st.scene;
  const needsTiltForExtrude = is3dEligible && !hasRot && !st.scene && depthPt > 0;
  let sceneXml = "";
  let sp3dXml = "";
  if (hasRot || depthPt > 0 || bevLvl > 0 || hasScene) {
    let cam = `<a:camera prst="orthographicFront"><a:rot lat="${norm360(fx.rotX ?? 0)}" lon="${norm360(fx.rotY ?? 0)}" rev="${norm360(fx.rotZ ?? 0)}"/></a:camera>`;
    let rig = "balanced";
    if (fx.persp) {
      cam = `<a:camera prst="perspectiveFront" fov="${Math.max(60000, Math.min(10800000, Math.round(fx.persp * 60000)))}"><a:rot lat="${norm360(fx.rotX ?? 0)}" lon="${norm360(fx.rotY ?? 0)}" rev="${norm360(fx.rotZ ?? 0)}"/></a:camera>`;
    } else if (!hasRot && hasScene) {
      if (st.scene === "birds") cam = `<a:camera prst="isometricTopUp"><a:rot lat="${norm360(35)}" lon="${norm360(315)}" rev="0"/></a:camera>`;
      else if (st.scene === "sunset") { cam = `<a:camera prst="perspectiveAbove"><a:rot lat="${norm360(18)}" lon="${norm360(345)}" rev="${norm360(-3)}"/></a:camera>`; rig = "sunset"; }
    } else if (needsTiltForExtrude) {
      // Give brick/flat/metal extruded styles a slight angle so extrusion is actually visible in Word/WPS.
      const lat = st.id === "brick" ? 22 : st.id === "flat" ? 18 : 12;
      const lon = st.id === "brick" ? 342 : st.id === "flat" ? 345 : 348;
      cam = `<a:camera prst="orthographicFront"><a:rot lat="${norm360(lat)}" lon="${norm360(lon)}" rev="0"/></a:camera>`;
    }
    sceneXml = `<a:scene3d>${cam}<a:lightRig rig="${rig}" dir="t"/></a:scene3d>`;
    if (depthPt > 0 || bevLvl > 0) {
      const mat = materialOfStyle(st.id);
      const bevPrst = fx.bevel === "hard" ? "angle" : bevLvl === 2 ? "softRound" : "circle";
      const bev = bevLvl > 0 ? `<a:bevelT w="${bevLvl === 2 ? 127000 : 63500}" h="${bevLvl === 2 ? 127000 : 63500}" prst="${bevPrst}"/>` : "";
      const extBase = it.fill ?? it.stops?.[0]?.[1] ?? null;
      const extClr = depthPt > 0 && extBase ? `<a:extrusionClr><a:srgbClr val="${hex(extBase)}"/></a:extrusionClr>` : "";
      sp3dXml = `<a:sp3d${depthPt > 0 ? ` extrusionH="${Math.round(depthPt * 12700)}"` : ""} prstMaterial="${mat}">${bev}${extClr}</a:sp3d>`;
    }
  }
  return effXml + sceneXml + sp3dXml;
}

function spXml(it: RItem, m: SAModel, k: number, imgRel: ((src: string) => string | null) | undefined, claimedNodes: Set<string>, docLang = "ru-RU"): string {
  const s = it.s;
  const g = spGeometryAndFill(it, m, imgRel);
  if (!g) return "";
  const { geom, fill, ln, ox, oy, w, h, rot } = g;
  const t = it.text;
  const tb = t?.box ?? [s.x, s.y, s.w, s.h];
  const tbX = m.rtl ? m.w - (tb[0] + tb[2]) : tb[0];
  const vert = t?.dir === "vert" ? "vert270" : "horz";
  const lang = X(docLang || "ru-RU");
  const hasTx = !!(t && !t.placeholder && t.lines.some((lnText) => lnText.length > 0));
  const lnPct = t && t.lh && t.size ? Math.round(Math.max(0.9, Math.min(2.2, t.lh / t.size)) * 100000) : 115000;
  const spcAft = t && t.spaceAfter ? `<a:spcAft><a:spcPts val="${Math.round(t.spaceAfter * 75)}"/></a:spcAft>` : "";
  const body = hasTx && t ? t.lines.map((line) => `<a:p><a:pPr algn="${t.ta === "l" ? "l" : t.ta === "r" ? "r" : "ctr"}"${t.indent ? ` marL="${Math.round(t.indent * EMU)}"` : ""}><a:lnSpc><a:spcPct val="${lnPct}"/></a:lnSpc>${spcAft}</a:pPr>` + `<a:r><a:rPr lang="${lang}" sz="${Math.round(t.size * 75)}" kern="1200"${t.bold ? ' b="1"' : ""}${t.italic ? ' i="1"' : ""}${t.underline ? ' u="sng"' : ""}${t.strike ? ' strike="sngStrike"' : ""}>${t.grad ? gradFillXml({ a: t.grad[0], b: t.grad[1], angle: 0 }) : solid(t.color)}${t.font ? `<a:latin typeface="${X(t.font)}"/>` : ""}</a:rPr><a:t>${X(line)}</a:t></a:r></a:p>`).join("") : `<a:p><a:endParaRPr lang="${lang}"/></a:p>`;
  const e = (v: number) => Math.round(Number.isFinite(v) ? v * EMU : 0);
  const shapeId = k + 2;
  const shapeName = `${s.role === "line" ? "Connector" : s.role === "accent" ? "Accent" : s.role === "conn" ? "Arrow" : "Shape"} ${shapeId}`;
  // Tie the primary shape for each logical node directly to its dgm:pt modelId so persisted drawing stays linked to dataModel.
  let modelId = guid(`sp_${m.uid}_${shapeId}`);
  if (s.nid && !s.arrow && (s.role === "node" || s.role === "child" || s.role === "label" || (s.role === "accent" && s.pic))) {
    if (!claimedNodes.has(s.nid)) { modelId = guid("n" + s.nid); claimedNodes.add(s.nid); }
    else modelId = guid(`sp_${s.nid}_${shapeId}`);
  }
  let txCx = tbX + tb[2] / 2;
  let txCy = tb[1] + tb[3] / 2;
  if (rot) {
    const shCx = ox + w / 2, shCy = oy + h / 2;
    const rad = (rot * Math.PI) / 180;
    const dx = txCx - shCx, dy = txCy - shCy;
    txCx = shCx + dx * Math.cos(rad) - dy * Math.sin(rad);
    txCy = shCy + dx * Math.sin(rad) + dy * Math.cos(rad);
  }
  const txX = e(txCx - tb[2] / 2), txY = e(txCy - tb[3] / 2), txW = Math.max(EMU, e(tb[2])), txH = Math.max(EMU, e(tb[3]));
  const oxE = e(ox), oyE = e(oy), wE = Math.max(s.kind === "line" || s.role === "line" ? 0 : EMU, e(w)), hE = Math.max(s.kind === "line" || s.role === "line" ? 0 : EMU, e(h));
  const rotAttr = rot ? ` rot="${norm360(rot)}"` : "";
  const fx3d = spEffectsAnd3d(it, m);
  // idx="0" tells Word/WPS/LibreOffice to honor explicit spPr fill/line/effect instead of replacing them with black theme defaults.
  const styleBlock = '<dsp:style><a:lnRef idx="0"><a:schemeClr val="accent1"/></a:lnRef><a:fillRef idx="0"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></dsp:style>';
  const txXfrm = hasTx ? `<dsp:txXfrm${rotAttr}><a:off x="${txX}" y="${txY}"/><a:ext cx="${txW}" cy="${txH}"/></dsp:txXfrm>` : `<dsp:txXfrm${rotAttr}><a:off x="${oxE}" y="${oyE}"/><a:ext cx="${wE}" cy="${hE}"/></dsp:txXfrm>`;
  // dsp:txXfrm already carries the padded inner text box tb — avoid double-padding text inside Word/WPS.
  const ins = hasTx ? "0" : "45720";
  return `<dsp:sp modelId="${modelId}"><dsp:nvSpPr><dsp:cNvPr id="${shapeId}" name="${X(shapeName)}"/><dsp:cNvSpPr/></dsp:nvSpPr><dsp:spPr><a:xfrm${rotAttr}><a:off x="${oxE}" y="${oyE}"/><a:ext cx="${wE}" cy="${hE}"/></a:xfrm>${geom}${fill}${ln}${fx3d}</dsp:spPr>${styleBlock}<dsp:txBody><a:bodyPr spcFirstLastPara="0" vert="${vert}" wrap="square" lIns="${ins}" tIns="${ins}" rIns="${ins}" bIns="${ins}" numCol="1" spcCol="1270" anchor="${t?.va === "t" ? "t" : t?.va === "b" ? "b" : "ctr"}" anchorCtr="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${body}</dsp:txBody>${txXfrm}</dsp:sp>`;
}
export function drawingXml(m: SAModel, imgRel?: (src: string) => string | null, docLang = "ru-RU"): string {
  const r = resolve(m, { exportMode: true });
  const claimed = new Set<string>();
  const e = (v: number) => Math.round(Number.isFinite(v) ? v * EMU : 0);
  const wE = Math.max(EMU, e(m.w)), hE = Math.max(EMU, e(m.h));
  const sps = r.items.map((it, i) => (it.s.noText && !it.fill && !it.line ? "" : spXml(it, m, i, imgRel, claimed, docLang))).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<dsp:drawing xmlns:dgm="${NS.dgm}" xmlns:dsp="${NS.dsp}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><dsp:spTree><dsp:nvGrpSpPr><dsp:cNvPr id="1" name="Diagram"/><dsp:cNvGrpSpPr/></dsp:nvGrpSpPr><dsp:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wE}" cy="${hE}"/><a:chOff x="0" y="0"/><a:chExt cx="${wE}" cy="${hE}"/></a:xfrm></dsp:grpSpPr>${sps}</dsp:spTree></dsp:drawing>`;
}
const diagramName = (docPrId: number, docLang?: string) => ((docLang || "ru-RU").toLowerCase().startsWith("ru") ? `Схема ${docPrId}` : `Diagram ${docPrId}`);
function saEffectExtent(m: SAModel): string {
  const st = styleById(m.style);
  const maxDepth = m.nodes.reduce((acc, n) => {
    let d = Math.max(acc, n.fx?.depth ?? 0);
    if (n.children.length) n.children.forEach((c) => { d = Math.max(d, c.fx?.depth ?? 0); });
    return d;
  }, st.extrude || 0);
  const has3d = st.scene || st.extrude || m.nodes.some((n) => n.fx?.rotX || n.fx?.rotY || n.fx?.rotZ || n.fx?.depth || n.fx?.bevel);
  const px = st.scene === "birds" ? Math.ceil(m.h * 0.14 + maxDepth + 16) : st.scene === "sunset" ? Math.ceil(Math.hypot(m.w, m.h) * 0.03 + maxDepth + 16) : has3d ? Math.ceil(maxDepth + 20) : st.shadow ? 12 : 0;
  const e = Math.round(px * EMU);
  return `<wp:effectExtent l="${e}" t="${e}" r="${e}" b="${e}"/>`;
}

type BuiltSAItem = {
  wspXml: (offX: number, offY: number) => string;
  oxE: number;
  oyE: number;
  wSp: number;
  hSp: number;
  isTextLayer: boolean;
  shapeName: string;
  nidDescrVal: string;
  shapeId: number;
};

function buildSmartArtShapes(m: SAModel, docPrId: number, imgRel?: (src: string) => string | null, nextId?: () => number): { items: BuiltSAItem[]; wE: number; hE: number; allocId: () => number } {
  const r = resolve(m, { exportMode: true });
  const e = (v: number) => Math.round(Number.isFinite(v) ? v * EMU : 0);
  const wE = Math.max(EMU, e(m.w || 320)), hE = Math.max(EMU, e(m.h || 200));
  const normTx = (v: string) => v.replace(/\s+/g, " ").trim();
  const byNid = new Map(flatNodes(m.nodes).map((n) => [n.id, n]));
  const hasTxItem = (it: (typeof r.items)[number]) => {
    const isLine = it.s.kind === "line" || it.s.role === "line";
    return !isLine && !!(it.text && !it.text.placeholder && it.text.lines.some((lnText) => lnText.length > 0));
  };
  // Layouts like cycleSeg/pie emit both a numbered slice (role="node") and a label box (role="child") for the same nid.
  // Only tag the real node text shape with aw-nid; tag decorative numbers/headers with aw-deco.
  const childTxNids = new Set<string>();
  for (const it of r.items) {
    if (hasTxItem(it) && it.s.nid && it.s.role === "child") childTxNids.add(it.s.nid);
  }
  const isRealNodeText = (it: (typeof r.items)[number]): boolean => {
    if (!hasTxItem(it) || !it.s.nid) return false;
    const nd = byNid.get(it.s.nid);
    if (!nd || it.s.role === "accent") return false;
    if (childTxNids.has(it.s.nid) && it.s.role !== "child") return false;
    const hasOwnText = normTx(nd.text || "").length > 0;
    const hasBulletText = (nd.children || []).some((c) => normTx(c.text || "").length > 0);
    return hasOwnText || hasBulletText;
  };
  let localShapeId = docPrId + 1;
  const allocId = () => (nextId ? nextId() : localShapeId++);
  const styleBlock = '<wps:style><a:lnRef idx="0"><a:schemeClr val="accent1"/></a:lnRef><a:fillRef idx="0"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="tx1"/></a:fontRef></wps:style>';
  const bgItems: BuiltSAItem[] = [];
  const txItems: BuiltSAItem[] = [];
  const WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";

  for (const it of r.items) {
    if (it.s.noText && !it.fill && !it.line) continue;
    const g = spGeometryAndFill(it, m, imgRel);
    if (!g) continue;
    const s = it.s;
    const { geom, fill, ln, ox, oy, w, h, rot } = g;
    const shapeId = allocId();
    const shapeName = `${s.role === "line" ? "Connector" : s.role === "accent" ? "Accent" : s.role === "conn" ? "Arrow" : "Shape"} ${shapeId}`;
    const oxE = e(ox), oyE = e(oy), wSp = Math.max(s.kind === "line" || s.role === "line" ? 0 : EMU, e(w)), hSp = Math.max(s.kind === "line" || s.role === "line" ? 0 : EMU, e(h));
    const isLine = s.kind === "line" || s.role === "line";
    const t = it.text;
    const hasTx = hasTxItem(it);
    let txbx = "";
    let lIns = 45720, tIns = 45720, rIns = 45720, bIns = 45720;
    let tbX = 0;
    if (hasTx && t) {
      tbX = m.rtl ? m.w - (t.box[0] + t.box[2]) : t.box[0];
      lIns = Math.max(0, Math.min(Math.round(wSp * 0.45), e(tbX - ox)));
      tIns = Math.max(0, Math.min(Math.round(hSp * 0.45), e(t.box[1] - oy)));
      rIns = Math.max(0, Math.min(Math.round(wSp * 0.45), e(ox + w - (tbX + t.box[2]))));
      bIns = Math.max(0, Math.min(Math.round(hSp * 0.45), e(oy + h - (t.box[1] + t.box[3]))));
      const jc = t.ta === "l" ? "left" : t.ta === "r" ? "right" : "center";
      const ind = t.indent ? `<w:ind w:left="${Math.round(t.indent * 15)}"/>` : "";
      const linePct = Math.round(Math.max(0.9, Math.min(2.0, t.lh && t.size ? t.lh / t.size : 1.15)) * 240);
      const afterTw = Math.round((t.spaceAfter ?? 0) * 15);
      // Strict ECMA-376 CT_PPr order: spacing -> ind -> jc
      const pPr = `<w:pPr><w:spacing w:before="0" w:after="${afterTw}" w:line="${linePct}" w:lineRule="auto"/>${ind}<w:jc w:val="${jc}"/></w:pPr>`;
      const rPrParts: string[] = [];
      if (t.font) rPrParts.push(`<w:rFonts w:ascii="${X(t.font)}" w:hAnsi="${X(t.font)}" w:cs="${X(t.font)}"/>`);
      if (t.bold) rPrParts.push("<w:b/><w:bCs/>");
      if (t.italic) rPrParts.push("<w:i/><w:iCs/>");
      if (t.strike) rPrParts.push("<w:strike/>");
      if (t.color) rPrParts.push(`<w:color w:val="${hex(t.color)}"/>`);
      if (t.size) { const hp = Math.max(2, Math.round(t.size * 1.5)); rPrParts.push(`<w:sz w:val="${hp}"/><w:szCs w:val="${hp}"/>`); }
      if (t.underline) rPrParts.push('<w:u w:val="single"/>');
      const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
      const paras = t.lines.map((line) => `<w:p>${pPr}${line ? `<w:r>${rPr}<w:t xml:space="preserve">${X(line)}</w:t></w:r>` : ""}</w:p>`).join("");
      txbx = `<wps:txbx><w:txbxContent>${paras}</w:txbxContent></wps:txbx>`;
    }
    const vert = t?.dir === "vert" ? "vert270" : "horz";
    const anchor = t?.va === "t" ? "t" : t?.va === "b" ? "b" : "ctr";
    const rotAttr = rot ? ` rot="${norm360(rot)}"` : "";
    const fx3d = spEffectsAnd3d(it, m);
    const isTextOnly = hasTx && it.fill === null && !it.line;
    const cNvPrKind = isLine ? "<wps:cNvCnPr/>" : `<wps:cNvSpPr${isTextOnly ? ' txBox="1"' : ""}/>`;
    const nidDescrVal = hasTx ? (isRealNodeText(it) && s.nid ? `aw-nid:${s.nid}` : "aw-deco") : "";
    const nidDescr = nidDescrVal ? ` descr="${X(nidDescrVal)}"` : "";
    // Avoid crushed text boxes inside non-rectangular/wedge/gear/arrow shapes by emitting a transparent overlay textbox at t.box.
    const needsOverlay = hasTx && !!t && (lIns + rIns > wSp * 0.5 || tIns + bIns > hSp * 0.5);
    if (needsOverlay && t) {
      const baseBodyPr = `<wps:bodyPr rot="0" spcFirstLastPara="0" vertOverflow="overflow" horzOverflow="overflow" vert="${vert}" wrap="square" lIns="45720" tIns="45720" rIns="45720" bIns="45720" numCol="1" spcCol="0" rtlCol="0" fromWordArt="0" anchor="${anchor}" anchorCtr="0" forceAA="0" compatLnSpc="1"><a:noAutofit/></wps:bodyPr>`;
      const baseCNv = isLine ? "<wps:cNvCnPr/>" : "<wps:cNvSpPr/>";
      bgItems.push({
        wspXml: (x, y) => `<wps:wsp xmlns:wps="${WPS}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><wps:cNvPr id="${shapeId}" name="${X(shapeName)}"/>${baseCNv}<wps:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${wSp}" cy="${hSp}"/></a:xfrm>${geom}${fill}${ln}${fx3d}</wps:spPr>${styleBlock}${baseBodyPr}</wps:wsp>`,
        oxE, oyE, wSp, hSp, isTextLayer: false, shapeName, nidDescrVal: "", shapeId,
      });
      const ovId = allocId();
      const ovX = e(tbX), ovY = e(t.box[1]);
      const ovW = Math.max(EMU, e(t.box[2])), ovH = Math.max(EMU, e(t.box[3]));
      const ovPadX = Math.min(28575, Math.round(ovW * 0.08));
      const ovPadY = Math.min(19050, Math.round(ovH * 0.08));
      const ovName = `TextBox ${ovId}`;
      const ovBodyPr = `<wps:bodyPr rot="0" spcFirstLastPara="0" vertOverflow="overflow" horzOverflow="overflow" vert="${vert}" wrap="square" lIns="${ovPadX}" tIns="${ovPadY}" rIns="${ovPadX}" bIns="${ovPadY}" numCol="1" spcCol="0" rtlCol="0" fromWordArt="0" anchor="${anchor}" anchorCtr="0" forceAA="0" compatLnSpc="1"><a:noAutofit/></wps:bodyPr>`;
      txItems.push({
        wspXml: (x, y) => `<wps:wsp xmlns:wps="${WPS}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><wps:cNvPr id="${ovId}" name="${X(ovName)}"${nidDescr}/><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${ovW}" cy="${ovH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr>${styleBlock}${txbx}${ovBodyPr}</wps:wsp>`,
        oxE: ovX, oyE: ovY, wSp: ovW, hSp: ovH, isTextLayer: true, shapeName: ovName, nidDescrVal, shapeId: ovId,
      });
      continue;
    }
    const bodyPr = `<wps:bodyPr rot="0" spcFirstLastPara="0" vertOverflow="overflow" horzOverflow="overflow" vert="${vert}" wrap="square" lIns="${lIns}" tIns="${tIns}" rIns="${rIns}" bIns="${bIns}" numCol="1" spcCol="0" rtlCol="0" fromWordArt="0" anchor="${anchor}" anchorCtr="0" forceAA="0" compatLnSpc="1"><a:noAutofit/></wps:bodyPr>`;
    const entry: BuiltSAItem = {
      wspXml: (x, y) => `<wps:wsp xmlns:wps="${WPS}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><wps:cNvPr id="${shapeId}" name="${X(shapeName)}"${nidDescr}/>${cNvPrKind}<wps:spPr><a:xfrm${rotAttr}><a:off x="${x}" y="${y}"/><a:ext cx="${wSp}" cy="${hSp}"/></a:xfrm>${geom}${fill}${ln}${fx3d}</wps:spPr>${styleBlock}${txbx}${bodyPr}</wps:wsp>`,
      oxE, oyE, wSp, hSp, isTextLayer: hasTx, shapeName, nidDescrVal, shapeId,
    };
    // Keep ALL background shapes and connectors strictly behind ALL text-bearing shapes so connectors never steal mouse clicks.
    if (hasTx) txItems.push(entry); else bgItems.push(entry);
  }
  return { items: [...bgItems, ...txItems], wE, hE, allocId };
}

/** Ungrouped, directly clickable DrawingML shapes inside a fixed borderless 1x1 table (<w:tbl>).
 *  Avoids WPS Writer's <wpg:wgp> group editing lockup AND lets MS Word/WPS/LibreOffice/ONLYOFFICE edit every block on the first click without Ungroup. */
export function portableShapesTable(m: SAModel, docPrId: number, imgRel?: (src: string) => string | null, docLang = "ru-RU", nextId?: () => number, name?: string): string {
  const { items, wE, hE, allocId } = buildSmartArtShapes(m, docPrId, imgRel, nextId);
  const WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
  const prefix = name || diagramName(docPrId, docLang);
  const wTw = Math.max(240, Math.round(wE / 635));
  const hTw = Math.max(240, Math.round(hE / 635));
  const jcTbl = m.wrap === "left" ? "left" : m.wrap === "right" ? "right" : "center";
  const baseRelH = 251658240 + (docPrId % 100000) * 1024;
  const anchorRuns = items.map((it, idx) => {
    const dpId = allocId();
    const relH = baseRelH + idx * 1024;
    const descrAttr = it.nidDescrVal ? ` descr="${X(it.nidDescrVal)}"` : "";
    const dpName = `${prefix}_s${idx + 1}`;
    const wsp = it.wspXml(0, 0);
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${relH}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>${it.oxE}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${it.oyE}</wp:posOffset></wp:positionV><wp:extent cx="${it.wSp}" cy="${it.hSp}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${dpId}" name="${X(dpName)}"${descrAttr}/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${WPS}">${wsp}</a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
  }).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${wTw}" w:type="dxa"/><w:jc w:val="${jcTbl}"/><w:tblBorders><w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${wTw}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${hTw}" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="${wTw}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>${anchorRuns}</w:p></w:tc></w:tr></w:tbl>`;
}

/** Portable editable grouped DrawingML shapes (<wpg:wgp> / <wps:wsp>) preserving rich run formatting, real text insets, 3D/effects, and valid <wps:bodyPr>. */
export function portableGroupRun(m: SAModel, docPrId: number, imgRel?: (src: string) => string | null, docLang = "ru-RU", nextId?: () => number, name?: string): string {
  const { items, wE, hE, allocId } = buildSmartArtShapes(m, docPrId, imgRel, nextId);
  const wsps = items.map((it) => it.wspXml(it.oxE, it.oyE)).join("");
  const WPG = "http://schemas.microsoft.com/office/word/2010/wordprocessingGroup";
  const WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
  const grpName = name || diagramName(docPrId, docLang);
  const grpNvId = allocId();
  const relH = 251658240 + (docPrId % 100000) * 1024;
  return `<w:r><w:drawing><wp:anchor distT="57150" distB="57150" distL="0" distR="0" simplePos="0" relativeHeight="${relH}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>center</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${wE}" cy="${hE}"/>${saEffectExtent(m)}<wp:wrapTopAndBottom/><wp:docPr id="${docPrId}" name="${X(grpName)}" descr="${X(m.alt ?? "")}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${WPG}"><wpg:wgp xmlns:wpg="${WPG}" xmlns:wps="${WPS}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><wpg:cNvPr id="${grpNvId}" name="${X(grpName)}"/><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wE}" cy="${hE}"/><a:chOff x="0" y="0"/><a:chExt cx="${wE}" cy="${hE}"/></a:xfrm></wpg:grpSpPr>${wsps}</wpg:wgp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
}
/** Valid DrawingML picture run using PNG raster primary blip (optionally with asvg:svgBlip extension) for universal Word/WPS/LibreOffice/Google Docs/Pages parity. */
export function svgFallbackDrawingRun(m: SAModel, pngRelId: string, docPrId: number, svgRelId?: string, docLang = "ru-RU", picId?: number, opts?: { name?: string; cxPx?: number; cyPx?: number }): string {
  const pxW = opts?.cxPx && Number.isFinite(opts.cxPx) && opts.cxPx > 0 ? opts.cxPx : (Number.isFinite(m.w) && m.w > 0 ? m.w : 320);
  const pxH = opts?.cyPx && Number.isFinite(opts.cyPx) && opts.cyPx > 0 ? opts.cyPx : (Number.isFinite(m.h) && m.h > 0 ? m.h : 200);
  const wE = Math.max(EMU, Math.round(pxW * EMU));
  const hE = Math.max(EMU, Math.round(pxH * EMU));
  const PIC = "http://schemas.openxmlformats.org/drawingml/2006/picture";
  const ASVG = "http://schemas.microsoft.com/office/drawing/2016/svg/main";
  const blip = svgRelId
    ? `<a:blip r:embed="${pngRelId}"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="${ASVG}" r:embed="${svgRelId}"/></a:ext></a:extLst></a:blip>`
    : `<a:blip r:embed="${pngRelId}"/>`;
  const imgName = opts?.name ? `${opts.name}.png` : `SmartArt_${docPrId}.png`;
  const docName = opts?.name || diagramName(docPrId, docLang);
  const cNvId = picId ?? docPrId + 1;
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${wE}" cy="${hE}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${X(docName)}" descr="${X(m.alt ?? "")}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NS.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}" xmlns:r="${NS.r}"><pic:nvPicPr><pic:cNvPr id="${cNvId}" name="${X(imgName)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>${blip}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wE}" cy="${hE}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
/** Valid OOXML mc:AlternateContent wrapper placed inside <w:r> (matching Word native output) with xmlns:dgm/xmlns:wpg in scope. */
export function alternateContentRun(choiceRun: string, fallbackRun: string, requires = "dgm", nsAttr = `xmlns:dgm="${NS.dgm}"`): string {
  const unwrapR = (s: string) => s.replace(/^<w:r\b[^>]*>/, "").replace(/<\/w:r>$/, "");
  return `<w:r><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice ${nsAttr} Requires="${requires}">${unwrapR(choiceRun)}</mc:Choice><mc:Fallback>${unwrapR(fallbackRun)}</mc:Fallback></mc:AlternateContent></w:r>`;
}
/** run-level drawing (w:r) that references the five diagram parts */
export function inlineDrawingRun(m: SAModel, ids: { dm: string; lo: string; qs: string; cs: string }, docPrId: number, docLang = "ru-RU"): string {
  const cx = Math.max(EMU, Math.round((Number.isFinite(m.w) && m.w > 0 ? m.w : 320) * EMU));
  const cy = Math.max(EMU, Math.round((Number.isFinite(m.h) && m.h > 0 ? m.h : 200) * EMU));
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>${saEffectExtent(m)}<wp:docPr id="${docPrId}" name="${X(diagramName(docPrId, docLang))}" descr="${X(m.alt ?? "")}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NS.a}"><a:graphicData uri="${NS.dgm}"><dgm:relIds xmlns:dgm="${NS.dgm}" xmlns:r="${NS.r}" r:dm="${ids.dm}" r:lo="${ids.lo}" r:qs="${ids.qs}" r:cs="${ids.cs}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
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
function flatNodes(list: SANode[]): SANode[] {
  const out: SANode[] = [];
  const walk = (arr: SANode[]) => arr.forEach((n) => { out.push(n); if (n.children.length) walk(n.children); });
  walk(list);
  return out;
}
function wmlTextOfTxbx(txbx: Element): string {
  const ps = Array.from(txbx.getElementsByTagNameNS("*", "p"));
  return ps
    .map((p) =>
      Array.from(p.getElementsByTagNameNS("*", "t"))
        .map((t) => t.textContent ?? "")
        .join(""),
    )
    .join("\n")
    .replace(/\n+$/, "");
}
function hexNorm(c: string | undefined): string {
  return (c || "").trim().replace(/^#/, "").toUpperCase();
}
function dmlFillColor(parent: Element | null | undefined): string | null | undefined {
  if (!parent) return undefined;
  if (kids(parent, "noFill")[0]) return null;
  const sf = kids(parent, "solidFill")[0];
  if (sf) return clrOf(sf);
  const gf = kids(parent, "gradFill")[0];
  if (gf) {
    const gs = all(gf, "gs")[0];
    if (gs) return clrOf(gs);
  }
  return undefined;
}
function expectedNodeNids(m: SAModel): Set<string> {
  const r = resolve(m, { exportMode: true });
  const normTx = (v: string) => v.replace(/\s+/g, " ").trim();
  const byNid = new Map(flatNodes(m.nodes).map((n) => [n.id, n]));
  const hasTxItem = (it: (typeof r.items)[number]) => {
    const isLine = it.s.kind === "line" || it.s.role === "line";
    return !isLine && !!(it.text && !it.text.placeholder && it.text.lines.some((lnText) => lnText.length > 0));
  };
  const childTxNids = new Set<string>();
  for (const it of r.items) {
    if (hasTxItem(it) && it.s.nid && it.s.role === "child") childTxNids.add(it.s.nid);
  }
  const out = new Set<string>();
  for (const it of r.items) {
    if (!hasTxItem(it) || !it.s.nid) continue;
    const nd = byNid.get(it.s.nid);
    if (!nd || it.s.role === "accent") continue;
    if (childTxNids.has(it.s.nid) && it.s.role !== "child") continue;
    const hasOwnText = normTx(nd.text || "").length > 0;
    const hasBulletText = (nd.children || []).some((c) => normTx(c.text || "").length > 0);
    if (hasOwnText || hasBulletText) out.add(it.s.nid);
  }
  return out;
}
/** Merge edits made inside WPS/Word (<wpg:wgp>/<wps:wsp>) back into the lossless customXml SAModel.
 *  Returns "changed-structure" when the user added/removed/ungrouped shapes so the caller imports the live group shapes instead of stale customXml. */
export function syncSmartArtFromGroupXml(m: SAModel, drawingFrag: string): SAModel | "changed-structure" {
  if (!/<(?:\w+:)?wgp\b|<(?:\w+:)?wsp\b/.test(drawingFrag)) return m;
  let doc = parse(drawingFrag);
  if (doc.getElementsByTagName("parsererror").length) {
    doc = parse(
      `<root xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">${drawingFrag}</root>`,
    );
  }
  const wsps = all(doc.documentElement, "wsp");
  if (!wsps.length) return m;
  // Extract only non-decorative shapes carrying actual text boxes (ignore empty txbx that WPS adds to arrows/connectors).
  const live = wsps
    .map((wsp) => {
      const txbx = all(wsp, "txbxContent")[0];
      if (!txbx) return null;
      const cNvPr = kids(wsp, "cNvPr")[0];
      const descr = cNvPr?.getAttribute("descr") ?? "";
      if (descr === "aw-deco") return null;
      const text = wmlTextOfTxbx(txbx);
      const nidMatch = /^aw-nid:(.+)$/.exec(descr)?.[1];
      if (!nidMatch && text.trim().length === 0) return null;
      const spPr = kids(wsp, "spPr")[0];
      const fill = dmlFillColor(spPr);
      const ln = spPr ? kids(spPr, "ln")[0] : undefined;
      const line = ln ? dmlFillColor(ln) : undefined;
      const lwAttr = ln?.getAttribute("w");
      const lineW = lwAttr ? Math.round((+lwAttr / EMU) * 100) / 100 : undefined;
      const rPr = all(txbx, "rPr")[0];
      let txColor: string | undefined, txBold: boolean | undefined, txItalic: boolean | undefined, txSize: number | undefined, txFont: string | undefined;
      if (rPr) {
        const cEl = kids(rPr, "color")[0];
        const cv = cEl?.getAttribute("val");
        if (cv && /^[0-9a-f]{6}$/i.test(cv)) txColor = "#" + cv.toUpperCase();
        if (kids(rPr, "b")[0]) txBold = kids(rPr, "b")[0].getAttribute("val") !== "0";
        if (kids(rPr, "i")[0]) txItalic = kids(rPr, "i")[0].getAttribute("val") !== "0";
        const szEl = kids(rPr, "sz")[0];
        const sv = szEl?.getAttribute("val");
        if (sv && +sv > 0) txSize = Math.round((+sv / 1.5) * 10) / 10;
        const fnt = kids(rPr, "rFonts")[0];
        const ft = fnt?.getAttribute("w:ascii") ?? fnt?.getAttribute("ascii") ?? fnt?.getAttribute("w:hAnsi") ?? fnt?.getAttribute("hAnsi");
        if (ft) txFont = ft;
      }
      return { text, nid: nidMatch, fill, line, lineW, txColor, txBold, txItalic, txSize, txFont };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  const nodes = flatNodes(m.nodes);
  const byNid = new Map(nodes.map((n) => [n.id, n]));
  const hasAnyNid = live.some((x) => !!x.nid && byNid.has(x.nid));

  // If the user only had nodes with text and the shape count changed in WPS/Word, fall back to live shape import so no added/deleted shapes are lost.
  const nonEmptyNodes = nodes.filter((n) => (n.text || "").trim().length > 0);
  if (!hasAnyNid) {
    const targetNodes = live.length === nodes.length ? nodes : live.length === nonEmptyNodes.length ? nonEmptyNodes : null;
    if (!targetNodes) return "changed-structure";
    let changed = false;
    targetNodes.forEach((n, idx) => {
      const sh = live[idx];
      if ((n.text || "").replace(/\s+/g, " ").trim() !== sh.text.replace(/\s+/g, " ").trim()) {
        n.text = sh.text;
        changed = true;
      }
      if (sh.fill && sh.fill !== null && hexNorm(n.fill ?? undefined) !== hexNorm(sh.fill) && !n.grad && !n.img) {
        n.fill = sh.fill;
        changed = true;
      }
      if (sh.txColor && hexNorm(n.tx?.color) !== hexNorm(sh.txColor)) {
        n.tx = { ...(n.tx ?? {}), color: sh.txColor };
        changed = true;
      }
      if (sh.txFont && (n.tx?.font || "") !== sh.txFont) {
        n.tx = { ...(n.tx ?? {}), font: sh.txFont };
        changed = true;
      }
      if (sh.txBold !== undefined && !!n.tx?.bold !== sh.txBold) {
        n.tx = { ...(n.tx ?? {}), bold: sh.txBold };
        changed = true;
      }
      if (sh.txItalic !== undefined && !!n.tx?.italic !== sh.txItalic) {
        n.tx = { ...(n.tx ?? {}), italic: sh.txItalic };
        changed = true;
      }
    });
    if (changed) m.imp = undefined;
    return m;
  }

  // Matched by stable aw-nid markers written by AuraWord.
  // Compute expected exported nids before mutating m.nodes so layouts that display only a subset of nodes (balance1/arrOpp/arrCounter) remain SmartArt.
  const expectedNids = expectedNodeNids(m);
  if (live.some((sh) => !sh.nid && sh.text.trim().length > 0)) return "changed-structure";
  const seenNids = new Set<string>();
  let changed = false;
  for (const sh of live) {
    if (!sh.nid) continue;
    const n = byNid.get(sh.nid);
    if (!n || seenNids.has(sh.nid)) continue;
    seenNids.add(sh.nid);
    if ((n.text || "").replace(/\s+/g, " ").trim() !== sh.text.replace(/\s+/g, " ").trim()) {
      n.text = sh.text;
      changed = true;
    }
    if (sh.fill && sh.fill !== null && !n.grad && !n.img && n.fill && hexNorm(n.fill) !== hexNorm(sh.fill)) {
      n.fill = sh.fill;
      changed = true;
    }
    if (sh.txColor && hexNorm(n.tx?.color) !== hexNorm(sh.txColor)) {
      n.tx = { ...(n.tx ?? {}), color: sh.txColor };
      changed = true;
    }
    if (sh.txFont && (n.tx?.font || "") !== sh.txFont) {
      n.tx = { ...(n.tx ?? {}), font: sh.txFont };
      changed = true;
    }
    if (sh.txBold !== undefined && !!n.tx?.bold !== sh.txBold) {
      n.tx = { ...(n.tx ?? {}), bold: sh.txBold };
      changed = true;
    }
    if (sh.txItalic !== undefined && !!n.tx?.italic !== sh.txItalic) {
      n.tx = { ...(n.tx ?? {}), italic: sh.txItalic };
      changed = true;
    }
  }
  // If an expected node shape was deleted in WPS/Word, fall back to live shape import.
  if (expectedNids.size > 0) {
    for (const eid of expectedNids) {
      if (!seenNids.has(eid)) return "changed-structure";
    }
  }
  if (changed) m.imp = undefined;
  return m;
}
function liveDataTexts(dd: Document): string[] | null {
  const ptEls = all(dd, "pt");
  if (!ptEls.length) return null;
  const byId = new Map<string, Element>();
  let docId = "";
  ptEls.forEach((pt) => { byId.set(pt.getAttribute("modelId")!, pt); if (pt.getAttribute("type") === "doc") docId = pt.getAttribute("modelId")!; });
  if (!docId) return null;
  const cxns = all(dd, "cxn").filter((c) => !c.getAttribute("type") || c.getAttribute("type") === "parOf");
  const childrenOf = (id: string) => cxns.filter((c) => c.getAttribute("srcId") === id).sort((a, b) => +(a.getAttribute("srcOrd") ?? 0) - +(b.getAttribute("srcOrd") ?? 0)).map((c) => c.getAttribute("destId")!);
  const out: string[] = [];
  const walk = (id: string) => {
    const pt = byId.get(id);
    const ptType = pt?.getAttribute("type");
    if (!pt || (ptType && ptType !== "node" && ptType !== "asst")) return;
    const t = kids(pt, "t")[0];
    out.push(t ? all(t, "p").map((q) => all(q, "t").map((x) => x.textContent ?? "").join("")).join("\n").replace(/\n+$/, "") : "");
    childrenOf(id).forEach(walk);
  };
  childrenOf(docId).forEach(walk);
  return out;
}
export function parseDiagram(p: { data: string; layout?: string; colors?: string; style?: string; drawing?: string }, size: { w: number; h: number }, alt = "", customModelB64?: string): SAModel {
  const dd = parse(p.data);
  // AuraWord's own lossless model (preferred: linked customXml/item{n}.xml; legacy fallback: embedded <aw:model> in old files)
  const rawModel = (customModelB64 || "").trim() || (all(dd, "model")[0]?.textContent?.trim() ?? "");
  if (rawModel) {
    try {
      const bin = atob(rawModel);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const m = JSON.parse(new TextDecoder().decode(bytes)) as SAModel;
      if (m && m.v === 1 && layoutById(m.layout)) {
        // Check if Word/WPS modified the live dgm:dataModel relative to our customXml snapshot.
        const liveTexts = liveDataTexts(dd);
        const snapNodes = flatNodes(m.nodes);
        if (liveTexts && liveTexts.length > 0) {
          if (liveTexts.length !== snapNodes.length) {
            throw new Error("structure-changed"); // fall through to full dgm:dataModel parse
          }
          let modified = false;
          for (let i = 0; i < liveTexts.length; i++) {
            if ((snapNodes[i].text || "").replace(/\s+/g, " ").trim() !== liveTexts[i].replace(/\s+/g, " ").trim()) {
              snapNodes[i].text = liveTexts[i];
              modified = true;
            }
          }
          m.imp = modified ? undefined : m.imp;
        } else {
          m.imp = undefined;
        }
        m.w = size.w || m.w; m.h = size.h || m.h; if (alt) m.alt = alt; return m;
      }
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
        if (cam?.getAttribute("prst")?.startsWith("perspective")) {
          const fovAttr = cam.getAttribute("fov");
          fxObj.persp = fovAttr ? Math.max(1, Math.min(179, +fovAttr / 60000)) : 45;
        }
        const rot = cam ? kids(cam, "rot")[0] : undefined;
        if (rot) {
          const wrapDeg = (v: string | null) => { const n = (((+(v ?? 0) / 60000) % 360) + 360) % 360; return n > 180 ? n - 360 : n; };
          const lat = wrapDeg(rot.getAttribute("lat"));
          const lon = wrapDeg(rot.getAttribute("lon"));
          const rev = wrapDeg(rot.getAttribute("rev"));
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
