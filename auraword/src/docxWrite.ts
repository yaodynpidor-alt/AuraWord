/* Native WordprocessingML writer: editor DOM (inline-CSS HTML) → real w:p / w:r / w:tbl / numbering.xml parts.
 * Replaces the old HTML "altChunk" export for everything except what is listed in AURAWORD_FORMATTING_AUDIT.md as unsupported.
 * Pure DOM + JSZip, so it also runs in Node (jsdom) for the automated round-trip tests. */
import { rebuildDrawing } from "./drawingKeep";
import JSZip from "jszip";
import { shapeDrawing, NS as NSX } from "./shapes/ooxml";
import { writeShape, readShape, isShape } from "./shapes/model";
import { applyKept, buildLedger, closureOf, USER_DELETED, mergeSettingsXml, mergeStylesXml, type KeptPackage, type LedgerEntry } from "./opcKeep";
import { flattenComment, rangeXml, commentsXml, commentsExtendedXml, CT_COMMENTS, CT_COMMENTS_EXT, REL_COMMENTS, REL_COMMENTS_EXT, type OutComment } from "./comments";
import { CM, TWIPS_PER_CM, type Comment } from "./types";
import { hfHtmlToOoxml, defaultFieldSwitch, type FieldValues } from "./fields";
import { coreXml, appXml, customXml, emptyProps, type DocProps, type AppStats } from "./docProps";
import { toOMML, parseMath, guessFormat, NS_M, type MathFormat } from "./math/math";
import { MINIMAL_PNG_BYTES, collectDocumentFonts, buildFontTableXml, buildWatermarkParagraph, validateDocxPackage } from "./docxCompat";
import { buildChartXml, normalizeChartData, CT_CHART, REL_CHART, NS_C } from "./chartOoxml";

export interface PkgApi {
  addFile(path: string, data: string | Uint8Array): void;
  hasFile?(path: string): boolean;
  addRel(type: string, target: string, external?: boolean): string;
  addContentType(part: string, type: string): void;
  nextDocPrId(): number;
}
export interface WriteHooks { smartArt?: (el: HTMLElement, pkg: PkgApi) => string | null }
export interface WriteOpts {
  orientation: "landscape" | "portrait";
  margins: { top: number; right: number; bottom: number; left: number }; // twips
  pageTwips?: [number, number]; // portrait width,height
  /** header / footer as editor HTML (fields are exported as real Word fields) */
  header?: string; footer?: string;
  headerFirst?: string; footerFirst?: string;
  headerEven?: string; footerEven?: string;
  titlePg?: boolean; evenAndOddHeaders?: boolean;
  title?: string;
  props?: DocProps; appStats?: AppStats; fieldValues?: FieldValues;
  /** parts of the source package that AuraWord does not model (see opcKeep.ts) */
  kept?: KeptPackage | null;
  /** editor comments → word/comments.xml (+ commentsExtended for replies / resolved); anchored by <span class="cm" data-cid> in the body */
  comments?: Comment[];
  /** page setup that used to be lost on save (DOCX-005): text columns, page colour (#rrggbb), page border, line numbering */
  columns?: number;
  colWidthsCm?: number[];
  colSpacingCm?: number;
  colSep?: boolean;
  bgColor?: string;
  borders?: boolean;
  pageBorderCfg?: import("./types").PageBorderConfig;
  lineNumbers?: boolean;
  lineNumRestart?: "continuous" | "newPage" | "newSection";
  lineNumCountBy?: number;
  lineNumDistCm?: number;
  pageNumStart?: number;
  gutter?: number;
  mirrorMargins?: boolean;
  headerDistCm?: number;
  footerDistCm?: number;
  /** True only when the user explicitly deleted comments in the editor and left zero comments remaining. */
  clearSourceComments?: boolean;
  /** BCP-47 document language (e.g. "ru-RU", "en-US") for styles.xml defaults & labels */
  docLang?: string;
  /** Export <w:trackRevisions/> into word/settings.xml */
  trackRevisions?: boolean;
  /** Optional pre-rasterized PNG bytes keyed by SVG data URL or chart/shape key (populated in browser by docx.ts) */
  svgPngMap?: Map<string, Uint8Array>;
  /** Optional page watermark exported via cross-suite VML header fragment */
  watermark?: import("./types").WatermarkConfig;
}
export const NSW = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  pic: "http://schemas.openxmlformats.org/drawingml/2006/picture",
};
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// XML 1.0 forbids most control characters
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");

/* ---------------- CSS helpers ---------------- */
const NAMED: Record<string, string> = { black: "000000", white: "FFFFFF", red: "FF0000", green: "008000", blue: "0000FF", yellow: "FFFF00", orange: "FFA500", purple: "800080", gray: "808080", grey: "808080", silver: "C0C0C0", maroon: "800000", navy: "000080", teal: "008080", lime: "00FF00", aqua: "00FFFF", cyan: "00FFFF", fuchsia: "FF00FF", magenta: "FF00FF", pink: "FFC0CB", brown: "A52A2A" };
export function cssColor(v: string | null | undefined): string | null {
  if (!v) return null;
  v = v.trim().toLowerCase();
  if (!v || v === "transparent" || v === "inherit" || v === "initial" || v === "currentcolor" || v === "windowtext") return null;
  let m = /^#([0-9a-f]{6})$/.exec(v); if (m) return m[1].toUpperCase();
  m = /^#([0-9a-f]{3})$/.exec(v); if (m) return m[1].split("").map((c) => c + c).join("").toUpperCase();
  m = /^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?\s*\)$/.exec(v);
  if (m) { if (m[4] !== undefined && +m[4] === 0) return null; return [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, "0")).join("").toUpperCase(); }
  return NAMED[v] ?? null;
}
/** CSS length → px (pt = 4/3 px, cm = 37.795 px, em = 16 px); null when not absolute */
export function cssPx(v: string | null | undefined): number | null {
  if (!v) return null;
  const m = /^(-?[\d.]+)\s*(px|pt|cm|mm|in|em|rem)?$/.exec(v.trim());
  if (!m) return null;
  const n = parseFloat(m[1]);
  switch (m[2]) { case "pt": return (n * 4) / 3; case "cm": return n * CM; case "mm": return n * (CM / 10); case "in": return n * 96; case "em": case "rem": return n * 16; default: return n; }
}
const tw = (px: number) => Math.round(px * 15);

/* ---------------- run properties ---------------- */
interface RPr { b?: boolean; i?: boolean; u?: boolean; ul?: string; ulc?: string; dstrike?: boolean; pos?: number; fx?: string[]; strike?: boolean; sup?: boolean; sub?: boolean; color?: string; shd?: string; font?: string; sz?: number; spc?: number; scale?: number; kern?: number; caps?: boolean; smallCaps?: boolean; vanish?: boolean; hl?: string; link?: boolean }
/** REV-01: tracked formatting change carried from the source document (w:rPrChange) */
interface FmtChange { id: string; author: string; date: string; old: string }
function rprXml(r: RPr, chg?: FmtChange): string {
  let x = "";
  if (r.link) x += '<w:rStyle w:val="Hyperlink"/>';
  if (r.font) x += `<w:rFonts w:ascii="${esc(r.font)}" w:hAnsi="${esc(r.font)}" w:cs="${esc(r.font)}"/>`;
  if (r.b) x += "<w:b/><w:bCs/>";
  if (r.i) x += "<w:i/><w:iCs/>";
  if (r.caps) x += "<w:caps/>";
  if (r.smallCaps) x += "<w:smallCaps/>";
  if (r.dstrike) x += "<w:dstrike/>"; else if (r.strike) x += "<w:strike/>";
  for (const f of ["outline", "shadow", "emboss", "imprint"]) if (r.fx?.includes(f)) x += `<w:${f}/>`;
  if (r.vanish) x += "<w:vanish/>";
  if (r.color) x += `<w:color w:val="${r.color}"/>`;
  if (r.spc) x += `<w:spacing w:val="${r.spc}"/>`;
  if (r.scale && r.scale !== 100) x += `<w:w w:val="${Math.round(r.scale)}"/>`;
  if (r.kern) x += `<w:kern w:val="${Math.round(r.kern * 2)}"/>`;
  if (r.pos) x += `<w:position w:val="${r.pos}"/>`;
  if (r.sz) x += `<w:sz w:val="${r.sz}"/><w:szCs w:val="${r.sz}"/>`;
  if (r.hl) x += `<w:highlight w:val="${r.hl}"/>`;
  if (r.u) x += `<w:u w:val="${r.ul || "single"}"${r.ulc ? ` w:color="${r.ulc}"` : ""}/>`;
  if (r.shd) x += `<w:shd w:val="clear" w:color="auto" w:fill="${r.shd}"/>`;
  if (r.sup) x += '<w:vertAlign w:val="superscript"/>'; else if (r.sub) x += '<w:vertAlign w:val="subscript"/>';
  if (chg) x += `<w:rPrChange w:id="${esc(chg.id)}" w:author="${esc(chg.author)}" w:date="${esc(chg.date)}">${chg.old || "<w:rPr/>"}</w:rPrChange>`;
  return x ? `<w:rPr>${x}</w:rPr>` : "";
}
const HL: Record<string, string> = { FFFF00: "yellow", "00FF00": "green", "00FFFF": "cyan", FF00FF: "magenta", "0000FF": "blue", FF0000: "red", "000080": "darkBlue", "008080": "darkCyan", "008000": "darkGreen", "800080": "darkMagenta", "800000": "darkRed", "808000": "darkYellow", "808080": "darkGray", C0C0C0: "lightGray", "000000": "black" };
function rprFromEl(el: HTMLElement, base: RPr): RPr {
  const r = { ...base };
  const tag = el.tagName.toLowerCase();
  if (tag === "b" || tag === "strong") r.b = true;
  if (tag === "i" || tag === "em" || tag === "cite" || tag === "var") r.i = true;
  if (tag === "u" || tag === "ins") r.u = tag === "u" || r.u;
  if (tag === "s" || tag === "strike" || tag === "del") r.strike = true;
  if (tag === "sup") { r.sup = true; r.sub = false; }
  if (tag === "sub") { r.sub = true; r.sup = false; }
  if (tag === "code" || tag === "kbd" || tag === "samp" || tag === "tt") r.font = "Consolas";
  if (tag === "mark") r.hl = "yellow";
  if (tag === "th") r.b = true;
  if (tag === "font") {
    const c = cssColor(el.getAttribute("color")); if (c) r.color = c;
    const f = el.getAttribute("face"); if (f) r.font = f.split(",")[0].replace(/['"]/g, "").trim();
    const sz = el.getAttribute("size"); if (sz) { const pts = [0, 8, 10, 12, 14, 18, 24, 36][Math.max(1, Math.min(7, +sz))]; r.sz = pts * 2; }
  }
  const dUl = el.getAttribute?.("data-ul"); if (dUl) { r.u = true; r.ul = dUl; }
  const dUlc = cssColor(el.getAttribute?.("data-ulc")); if (dUlc) r.ulc = dUlc;
  if (el.getAttribute?.("data-dstrike") === "1") { r.dstrike = true; r.strike = true; }
  if (el.getAttribute?.("data-vanish") === "1") r.vanish = true;
  const dScale = el.getAttribute?.("data-scale"); if (dScale && +dScale) r.scale = Math.max(20, Math.min(400, +dScale));
  const dKern = el.getAttribute?.("data-kern"); if (dKern && +dKern) r.kern = Math.max(1, +dKern);
  const dPos = el.getAttribute?.("data-pos"); if (dPos && +dPos) r.pos = Math.round(+dPos * 2);
  const dFx = el.getAttribute?.("data-fx"); if (dFx) r.fx = dFx.split(/\s+/).filter(Boolean);
  const st = el.style;
  if (!st) return r;
  const fw = st.fontWeight; if (fw) r.b = fw === "bold" || fw === "bolder" || +fw >= 600;
  if (st.fontStyle) r.i = st.fontStyle === "italic" || st.fontStyle === "oblique";
  const td = (st.textDecorationLine || st.textDecoration || "").toLowerCase();
  if (td) { if (td.includes("underline")) r.u = true; if (td.includes("line-through")) r.strike = true; if (td === "none") { r.u = false; r.strike = false; } }
  const c = cssColor(st.color); if (c) r.color = c;
  const bg = cssColor(st.backgroundColor); if (bg && !isBlock(tag)) { r.hl = undefined; r.shd = bg; if (HL[bg]) { r.hl = HL[bg]; r.shd = undefined; } }
  if (st.fontFamily) r.font = st.fontFamily.split(",")[0].replace(/['"]/g, "").trim();
  const fs = cssPx(st.fontSize); if (fs) r.sz = Math.max(2, Math.round(fs * 1.5));
  const ls = cssPx(st.letterSpacing); if (ls) r.spc = tw(ls);
  if (st.textTransform === "uppercase") r.caps = true;
  if (st.fontVariant === "small-caps" || st.fontVariantCaps === "small-caps") r.smallCaps = true;
  if (st.verticalAlign === "super") { r.sup = true; r.sub = false; } else if (st.verticalAlign === "sub") { r.sub = true; r.sup = false; }
  if (st.display === "none") r.vanish = true;
  // baseline shift: vertical-align:<length> → w:position (half-points, positive = raised)
  const va = st.verticalAlign; if (va && /^-?[\d.]+(pt|px)$/.test(va)) { const pxv = cssPx(va); if (pxv) r.pos = Math.round(pxv * 1.5); }
  return r;
}

/* ---------------- paragraph properties ---------------- */
interface PInfo { style?: string; jc?: string; indL?: number; indR?: number; first?: number; hanging?: number; before?: number; after?: number; line?: number; lineRule?: string; bidi?: boolean; noWidow?: boolean; shd?: string; box?: string; bottom?: string; bd?: Partial<Record<"top" | "left", { color: string; sz: number; val: string }> & Record<"bottom" | "right", { color: string; sz: number; val: string }>>; keepNext?: boolean; keepLines?: boolean; pageBreakBefore?: boolean; ctxSpace?: boolean; supLn?: boolean; noHyph?: boolean; outlineLvl?: number; frameDrop?: { mode: string; lines: number; hSpace: number; font?: string }; anchorId?: string; num?: { id: number; lvl: number }; rpr: RPr; tabs?: string }
const BLOCK = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "table", "blockquote", "pre", "hr", "section", "article", "header", "footer", "figure", "figcaption", "address", "dl", "dd", "dt", "tbody", "thead", "tfoot", "tr", "td", "th", "main", "nav", "aside"]);
const isBlock = (t: string) => BLOCK.has(t);
function pXml(p: PInfo): string {
  let x = "";
  if (p.style) x += `<w:pStyle w:val="${p.style}"/>`;
  if (p.keepNext) x += "<w:keepNext/>";
  if (p.keepLines) x += "<w:keepLines/>";
  if (p.pageBreakBefore) x += "<w:pageBreakBefore/>";
  if (p.noWidow) x += '<w:widowControl w:val="0"/>';
  if (p.num) x += `<w:numPr><w:ilvl w:val="${p.num.lvl}"/><w:numId w:val="${p.num.id}"/></w:numPr>`;
  if (p.supLn) x += "<w:suppressLineNumbers/>";
  if (p.bd && Object.keys(p.bd).length) x += `<w:pBdr>${(["top", "left", "bottom", "right"] as const).filter((s) => p.bd![s]).map((s) => `<w:${s} w:val="${p.bd![s]!.val}" w:sz="${p.bd![s]!.sz}" w:space="${s === "left" || s === "right" ? 4 : 1}" w:color="${p.bd![s]!.color}"/>`).join("")}</w:pBdr>`;
  else if (p.box) x += `<w:pBdr>${["top", "left", "bottom", "right"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="4" w:color="${p.box}"/>`).join("")}</w:pBdr>`;
  else if (p.bottom) x += `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="${p.bottom}"/></w:pBdr>`;
  if (p.shd) x += `<w:shd w:val="clear" w:color="auto" w:fill="${p.shd}"/>`;
  if (p.tabs) x += p.tabs;
  if (p.noHyph) x += "<w:suppressAutoHyphens/>";
  if (p.bidi) x += "<w:bidi/>";
  if (p.before !== undefined || p.after !== undefined || p.line !== undefined) x += `<w:spacing${p.before !== undefined ? ` w:before="${p.before}"` : ""}${p.after !== undefined ? ` w:after="${p.after}"` : ""}${p.line !== undefined ? ` w:line="${p.line}" w:lineRule="${p.lineRule ?? "auto"}"` : ""}/>`;
  if (p.indL !== undefined || p.indR !== undefined || p.first !== undefined || p.hanging !== undefined) x += `<w:ind${p.indL !== undefined ? ` w:left="${p.indL}"` : ""}${p.indR !== undefined ? ` w:right="${p.indR}"` : ""}${p.hanging ? ` w:hanging="${p.hanging}"` : p.first ? ` w:firstLine="${p.first}"` : ""}/>`;
  if (p.ctxSpace) x += "<w:contextualSpacing/>";
  if (p.jc) x += `<w:jc w:val="${p.jc}"/>`;
  if (p.outlineLvl !== undefined && p.outlineLvl >= 0 && p.outlineLvl <= 8) x += `<w:outlineLvl w:val="${p.outlineLvl}"/>`;
  return x ? `<w:pPr>${x}</w:pPr>` : "";
}
function pFromEl(el: HTMLElement, parent: PInfo): PInfo {
  const p: PInfo = { ...parent, rpr: rprFromEl(el, parent.rpr), pageBreakBefore: false };
  const tag = el.tagName.toLowerCase();
  const h = /^h([1-6])$/.exec(tag);
  if (h) p.style = "Heading" + h[1];
  else if (tag === "blockquote") { p.style = "Quote"; }
  else if (tag === "pre") { p.rpr = { ...p.rpr, font: "Consolas" }; p.after = 0; }
  const cls = el.classList;
  if (cls?.contains("toc-title")) p.style = "TOCHeading";
  const st = el.style; if (!st) return p;
  const ta = st.textAlign; if (ta) p.jc = ta === "center" ? "center" : ta === "right" || ta === "end" ? "right" : ta === "justify" ? "both" : "left";
  const isTblEl = tag === "table" || tag === "thead" || tag === "tbody" || tag === "tfoot" || tag === "tr" || tag === "td" || tag === "th";
  const ml = cssPx(st.marginLeft) ?? (isTblEl ? null : cssPx(st.paddingLeft)); if (ml !== null) p.indL = Math.max(0, tw(ml));
  const mr = cssPx(st.marginRight); if (mr !== null) p.indR = Math.max(0, tw(mr));
  const ti = cssPx(st.textIndent); if (ti !== null) { if (ti < 0) { p.hanging = tw(-ti); p.first = undefined; } else { p.first = tw(ti); p.hanging = undefined; } }
  const mt = cssPx(st.marginTop); if (mt !== null) p.before = tw(mt);
  const mb = cssPx(st.marginBottom); if (mb !== null) p.after = tw(mb);
  const lh = st.lineHeight;
  if (lh && lh !== "normal") { if (/^[\d.]+$/.test(lh)) { p.line = Math.round(parseFloat(lh) * 240); p.lineRule = "auto"; } else if (lh.endsWith("%")) { p.line = Math.round((parseFloat(lh) / 100) * 240); p.lineRule = "auto"; } else { const px = cssPx(lh); if (px) { p.line = tw(px); p.lineRule = el.getAttribute("data-lh-rule") === "atLeast" ? "atLeast" : "exact"; } } }
  if (el.getAttribute("data-widow") === "0") p.noWidow = true;
  if (el.getAttribute("data-ctx-space") === "1") p.ctxSpace = true;
  if (el.getAttribute("data-sup-ln") === "1") p.supLn = true;
  if (el.getAttribute("data-no-hyph") === "1") p.noHyph = true;
  const dOut = el.getAttribute("data-outline");
  if (dOut && +dOut >= 1 && +dOut <= 9) p.outlineLvl = +dOut - 1;
  if (el.id) p.anchorId = el.id;
  const dDc = el.getAttribute("data-dropcap");
  if (dDc === "dropped" || dDc === "margin") {
    p.frameDrop = {
      mode: dDc,
      lines: Math.max(1, Math.min(10, Number(el.getAttribute("data-dropcap-lines") || 3))),
      hSpace: Math.round(Number(el.getAttribute("data-dropcap-dist") || 0.2) * 566.93),
      font: el.getAttribute("data-dropcap-font") || undefined,
    };
  } else {
    p.frameDrop = undefined;
  }
  const dTabs = el.getAttribute("data-tabs");
  if (dTabs) {
    try {
      const arr = JSON.parse(dTabs) as { pos: number; align: string; leader: string }[];
      if (Array.isArray(arr) && arr.length) {
        const lMap: Record<string, string> = { none: "none", dots: "dot", dash: "hyphen", line: "underscore" };
        p.tabs = `<w:tabs>${arr.map((t) => `<w:tab w:val="${esc(t.align || "left")}"${t.leader && t.leader !== "none" ? ` w:leader="${lMap[t.leader] || "dot"}"` : ""} w:pos="${Math.round((t.pos || 0) * 566.93)}"/>`).join("")}</w:tabs>`;
      }
    } catch { /* ignore */ }
  }
  if (st.direction === "rtl" || el.getAttribute("dir") === "rtl") p.bidi = true;
  if (isBlock(tag) && !isTblEl) { const bg = cssColor(st.backgroundColor); if (bg) p.shd = bg; }
  if (!isTblEl) {
    // per-side paragraph borders (CSS shorthand is expanded by the browser into the four sides)
    const VAL: Record<string, string> = { solid: "single", dashed: "dashed", dotted: "dotted", double: "double", groove: "threeDEngrave", ridge: "threeDEmboss", inset: "inset", outset: "outset" };
    const bd: NonNullable<PInfo["bd"]> = {};
    (["top", "left", "bottom", "right"] as const).forEach((side) => {
      const S = side[0].toUpperCase() + side.slice(1);
      const sty = (st as unknown as Record<string, string>)["border" + S + "Style"];
      if (!sty || sty === "none") return;
      const wpx = cssPx((st as unknown as Record<string, string>)["border" + S + "Width"]) ?? 1;
      bd[side] = { val: VAL[sty] ?? "single", sz: Math.max(2, Math.min(96, Math.round(wpx * 0.75 * 8))), color: cssColor((st as unknown as Record<string, string>)["border" + S + "Color"]) ?? "000000" };
    });
    if (Object.keys(bd).length) p.bd = bd;
  }
  const pb = st.pageBreakBefore || st.breakBefore; if (pb === "always" || pb === "page") p.pageBreakBefore = true;
  if (st.pageBreakInside === "avoid" || st.breakInside === "avoid") p.keepLines = true;
  if (st.pageBreakAfter === "avoid" || st.breakAfter === "avoid") p.keepNext = true;
  return p;
}

/* ---------------- numbering ---------------- */
type ListKind = "bullet" | "decimal" | "lowerLetter" | "upperLetter" | "lowerRoman" | "upperRoman";
const CYCLE: ListKind[] = ["decimal", "lowerLetter", "lowerRoman"];
const BULLETS = ["•", "◦", "▪"];
function listKindOf(el: HTMLElement): ListKind {
  if (el.tagName.toLowerCase() === "ul") return "bullet";
  const t = (el.style?.listStyleType || "").toLowerCase(), ty = el.getAttribute("type");
  if (t === "lower-alpha" || t === "lower-latin" || ty === "a") return "lowerLetter";
  if (t === "upper-alpha" || t === "upper-latin" || ty === "A") return "upperLetter";
  if (t === "lower-roman" || ty === "i") return "lowerRoman";
  if (t === "upper-roman" || ty === "I") return "upperRoman";
  return "decimal";
}
class Numbering {
  abstracts: ListKind[] = [];
  nums: { abs: number; start?: number }[] = [];
  create(kind: ListKind, start?: number): number {
    let a = this.abstracts.indexOf(kind); if (a < 0) { a = this.abstracts.length; this.abstracts.push(kind); }
    this.nums.push({ abs: a, start }); return this.nums.length; // numId is 1-based
  }
  xml(): string {
    const abs = this.abstracts.map((k, i) => {
      const lv = Array.from({ length: 9 }, (_, l) => {
        const fmt = k === "bullet" ? "bullet" : l === 0 ? k : CYCLE[l % 3];
        const text = k === "bullet" ? BULLETS[l % 3] : `%${l + 1}.`;
        return `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (l + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
      }).join("");
      return `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="hybridMultilevel"/>${lv}</w:abstractNum>`;
    }).join("");
    const nums = this.nums.map((n, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${n.abs}"/>${n.start && n.start !== 1 ? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="${n.start}"/></w:lvlOverride>` : ""}</w:num>`).join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="${NSW.w}">${abs}${nums}</w:numbering>`;
  }
}

/* ---------------- image header sniffing ---------------- */
function imgSize(b: Uint8Array): [number, number] | null {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50) {
    return [((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0, ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0];
  }
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49) {
    return [b[6] | (b[7] << 8), b[8] | (b[9] << 8)];
  }
  // BMP (BM header, LE int32 width at 18, signed height at 22)
  if (b.length >= 26 && b[0] === 0x42 && b[1] === 0x4d) {
    const w = (b[18] | (b[19] << 8) | (b[20] << 16) | (b[21] << 24)) >>> 0;
    const hRaw = b[22] | (b[23] << 8) | (b[24] << 16) | (b[25] << 24);
    const h = Math.abs(hRaw);
    if (w > 0 && h > 0) return [w, h];
  }
  // WebP (RIFF....WEBP with VP8X / VP8L / VP8 )
  if (b.length >= 30 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    const c0 = b[12], c1 = b[13], c2 = b[14], c3 = b[15];
    if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x58) { // VP8X
      const w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
      const h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
      if (w > 0 && h > 0) return [w, h];
    } else if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x4c) { // VP8L
      const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
      const w = 1 + (bits & 0x3fff);
      const h = 1 + ((bits >>> 14) & 0x3fff);
      if (w > 0 && h > 0) return [w, h];
    } else if (c0 === 0x56 && c1 === 0x50 && c2 === 0x38 && c3 === 0x20) { // VP8 lossy
      if (b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
        const w = (b[26] | (b[27] << 8)) & 0x3fff;
        const h = (b[28] | (b[29] << 8)) & 0x3fff;
        if (w > 0 && h > 0) return [w, h];
      }
    }
  }
  if (b[0] === 0xff && b[1] === 0xd8) { let i = 2; while (i < b.length - 9) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]]; i += 2 + ((b[i + 2] << 8) | b[i + 3]); } }
  return null;
}
export function dataUrl(src: string): { bytes: Uint8Array; ext: string; ct: string } | null {
  const s = src.trim();
  const m64 = /^data:image\/(png|jpe?g|gif|bmp|webp|svg\+xml);base64,(.*)$/is.exec(s);
  if (m64) {
    try {
      const cleanB64 = m64[2].replace(/\s+/g, "");
      const bin = typeof atob === "function" ? atob(cleanB64) : Buffer.from(cleanB64, "base64").toString("binary");
      const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const raw = m64[1].toLowerCase();
      const ext = raw === "jpeg" ? "jpg" : raw === "svg+xml" ? "svg" : raw;
      return { bytes, ext, ct: ext === "jpg" ? "image/jpeg" : ext === "svg" ? "image/svg+xml" : "image/" + ext };
    } catch { return null; }
  }
  const mSvg = /^data:image\/svg\+xml(?:;charset=[^;,]+)?,(.*)$/i.exec(s);
  if (mSvg) {
    try {
      const decoded = decodeURIComponent(mSvg[1]);
      return { bytes: new TextEncoder().encode(decoded), ext: "svg", ct: "image/svg+xml" };
    } catch { return null; }
  }
  return null;
}

/* ---------------- main writer ---------------- */
export function buildStylesXml(docLang = "ru-RU"): string {
  const lang = esc((docLang || "ru-RU").replace(/[^A-Za-z0-9-]/g, "") || "en-US");
  const h = (n: number, sz: number, before: number, after: number, color: string, font = "Aptos Display") => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:link w:val="Heading${n}Char"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}" w:line="259" w:lineRule="auto"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/><w:color w:val="${color}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="${NSW.w}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos" w:eastAsia="Aptos" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="${lang}" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>`
    + `<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>`
    + `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>`
    + `<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/></w:style>`
    + h(1, 40, 360, 80, "0F4761") + h(2, 32, 160, 80, "0F4761") + h(3, 28, 160, 80, "0F4761") + h(4, 24, 80, 40, "0F4761", "Aptos") + h(5, 24, 80, 40, "0F4761", "Aptos") + h(6, 24, 40, 0, "595959", "Aptos")
    + `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/><w:pPr><w:spacing w:after="80" w:line="240" w:lineRule="auto"/><w:contextualSpacing/></w:pPr><w:rPr><w:rFonts w:ascii="Aptos Display" w:hAnsi="Aptos Display"/><w:spacing w:val="-10"/><w:kern w:val="28"/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="11"/><w:qFormat/><w:rPr><w:color w:val="595959"/><w:spacing w:val="15"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="29"/><w:qFormat/><w:pPr><w:spacing w:before="160"/><w:ind w:left="864" w:right="864"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:iCs/><w:color w:val="404040"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="TOCHeading"><w:name w:val="TOC Heading"/><w:basedOn w:val="Heading1"/><w:next w:val="Normal"/><w:uiPriority w:val="39"/><w:qFormat/></w:style>`
    + `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:color w:val="467886"/><w:u w:val="single"/></w:rPr></w:style>`
    + `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>`
    + `<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="EndnoteText"><w:name w:val="endnote text"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>`
    + `<w:style w:type="character" w:styleId="EndnoteReference"><w:name w:val="endnote reference"/><w:basedOn w:val="DefaultParagraphFont"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>`
    + `</w:styles>`;
}
export const STYLES_XML = buildStylesXml("ru-RU");

/** Word bookmark names: ≤ 40 chars, letters / digits / underscore, must not start with a digit */
export const bmName = (n: string): string => { const x = n.replace(/[^\p{L}\p{N}_]/gu, "_").slice(0, 40); return /^[\p{L}_]/u.test(x) ? x : "_" + x.slice(0, 39); };
export async function writeDocxNative(root: HTMLElement, o: WriteOpts, hooks: WriteHooks = {}): Promise<{ data: Uint8Array; stats: Record<string, number>; ledger: LedgerEntry[] }> {
  const zip = new JSZip();
  let keptWritten: string[] = [];
  let cmN = 0, bmId = 0;
  const bmUsed = new Set<string>();
  const bmMap = new Map<string, string>();
  const uniqueBm = (raw: string): string => {
    const key = raw.trim();
    if (!key) return "_bm";
    const hit = bmMap.get(key);
    if (hit) return hit;
    const base = bmName(key);
    let cand = base, n = 2;
    while (bmUsed.has(cand.toLowerCase())) {
      const suf = "_" + n++;
      cand = base.slice(0, 40 - suf.length) + suf;
    }
    bmUsed.add(cand.toLowerCase());
    bmMap.set(key, cand);
    return cand;
  };
  const neededAnchorIds = new Set<string>();
  root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    const h = (a.getAttribute("href") || "").slice(1);
    if (h) neededAnchorIds.add(h);
  });
  const cmOut = new Map<string, OutComment[]>();
  const fileMap = new Map<string, string | Uint8Array>();
  const files: [string, string | Uint8Array][] = [];
  const rels: string[] = [];
  const ctMap = new Map<string, string>();
  const defaults = new Set<string>();
  let relN = 0, docPr = 100;
  const pkg: PkgApi = {
    addFile: (p, d) => {
      if (fileMap.has(p)) {
        const idx = files.findIndex(([q]) => q === p);
        if (idx >= 0) files[idx] = [p, d];
      } else files.push([p, d]);
      fileMap.set(p, d);
    },
    hasFile: (p) => fileMap.has(p),
    addRel: (type, target, external) => { const id = "rId" + (++relN + 10); rels.push(`<Relationship Id="${id}" Type="${type.startsWith("http") ? type : RT + type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ""}/>`); return id; },
    addContentType: (part, type) => { const norm = part.startsWith("/") ? part : "/" + part; ctMap.set(norm, type); },
    nextDocPrId: () => ++docPr,
  };
  const num = new Numbering();
  /* real footnotes / endnotes: n-th <sup class="fnref|enref"> in document order ↔ n-th <p class="note-item"> of .fn-area / .en-area */
  type NoteKind = "fn" | "en";
  const noteItems: Record<NoteKind, HTMLElement[]> = { fn: [], en: [] };
  const noteOut: Record<NoteKind, string[]> = { fn: [], en: [] };
  const noteSeen: Record<NoteKind, number> = { fn: 0, en: 0 };
  for (const k of ["fn", "en"] as NoteKind[]) noteItems[k] = Array.from(root.querySelectorAll<HTMLElement>(`.${k}-area p.note-item`));
  const stats: Record<string, number> = { paragraphs: 0, tables: 0, images: 0, lists: 0, hyperlinks: 0, smartart: 0, shapes: 0, textboxes: 0, equations: 0, unsupported: 0 };
  let media = 0, chartN = 0;
  /* Reserve paths of kept package parts & opaque-referenced media so newly generated image{N}.* never overwrite them */
  const reservedMedia = new Set<string>();
  for (const p of o.kept?.parts ?? []) {
    if (/^word\/media\//i.test(p.path)) reservedMedia.add(p.path.toLowerCase());
  }
  for (const ob of o.kept?.opaque ?? []) {
    for (const r of ob.rels) {
      if (!r.external && r.path && /^word\/media\//i.test(r.path)) reservedMedia.add(r.path.toLowerCase());
    }
  }
  const nextMedia = (ext: string): { n: number; path: string } => {
    const e = ext.toLowerCase();
    let n = ++media;
    while (reservedMedia.has(`word/media/image${n}.${e}`) || fileMap.has(`word/media/image${n}.${e}`)) n = ++media;
    const relPath = `media/image${n}.${e}`;
    reservedMedia.add(`word/${relPath}`);
    return { n, path: relPath };
  };
  /* REV-01: ids already used by imported revisions are never reused for new ones */
  const usedRev = new Set<number>();
  root.querySelectorAll("[data-rev-id]").forEach((e) => { const n = parseInt(e.getAttribute("data-rev-id") || "", 10); if (!Number.isNaN(n)) usedRev.add(n); });
  let revId = 1;
  const freshRevId = () => { while (usedRev.has(revId)) revId++; usedRev.add(revId); return revId++; };
  const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const textW = (o.orientation === "landscape" ? (o.pageTwips?.[1] ?? 16838) : (o.pageTwips?.[0] ?? 11906)) - o.margins.left - o.margins.right - Math.round((o.gutter ?? 0) * TWIPS_PER_CM);

  const mathXml = (el: HTMLElement): string => {
    stats.equations++;
    const raw = el.getAttribute("data-omml"); if (raw) return el.getAttribute("data-display") === "1" ? `<m:oMathPara>${raw}</m:oMathPara>` : raw; // imported equation that was not edited: original OMML is kept byte for byte
    const src = el.getAttribute("data-src") ?? el.textContent ?? "";
    return toOMML(parseMath(src, (el.getAttribute("data-fmt") as MathFormat) || guessFormat(src)), el.getAttribute("data-display") === "1");
  };
  const textOfBox = (st: HTMLElement) => blocks(st, { rpr: {} }) || "<w:p/>";
  const shapeRun = (el: HTMLElement) => {
    stats.shapes++;
    const rkey = el.getAttribute("data-aw-raster-key") || "";
    const pngBytes = rkey ? o.svgPngMap?.get(rkey) : undefined;
    if (pngBytes && pngBytes.length > 0) {
      const { n: nPng, path: pngPath } = nextMedia("png");
      pkg.addFile("word/" + pngPath, pngBytes); defaults.add("png");
      const pngRelId = pkg.addRel("image", pngPath);
      if (el.getAttribute("data-aw-flat-png") === "1" && pngBytes.length > 100) {
        const sp = readShape(el);
        const w = Math.max(2, sp.w || 120), h = Math.max(2, sp.h || 80);
        const pad = Math.max(
          sp.shadow ? 12 : 4,
          sp.d3 ? Math.ceil(Math.abs(sp.d3.depth || 0) + Math.abs(sp.d3.bevel || 0) + 16) : 0,
          sp.rot ? Math.ceil(Math.hypot(w, h) * 0.15) : 0,
        );
        const cx = Math.max(9525, Math.round((w + pad * 2) * 9525));
        const cy = Math.max(9525, Math.round((h + pad * 2) * 9525));
        const docId = pkg.nextDocPrId(), picId = pkg.nextDocPrId();
        const graphic = `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>`;
        const bodyPic = `<wp:docPr id="${docId}" name="${esc(sp.name || "Фигура")}" descr="${esc(sp.alt || "")}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NSW.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${NSW.a}"><a:graphicData uri="${NSW.pic}"><pic:pic xmlns:pic="${NSW.pic}"><pic:nvPicPr><pic:cNvPr id="${picId}" name="image${nPng}.png" descr="${esc(sp.alt || "")}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${pngRelId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
        if (sp.wrap === "inline") return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${graphic}${bodyPic}</wp:inline></w:drawing></w:r>`;
        const floatSide = sp.wrap === "left" || sp.wrap === "right";
        const posH = floatSide ? `<wp:positionH relativeFrom="column"><wp:align>${sp.wrap}</wp:align></wp:positionH>` : `<wp:positionH relativeFrom="margin"><wp:posOffset>${Math.round((sp.x - pad) * 9525)}</wp:posOffset></wp:positionH>`;
        const posV = floatSide ? `<wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>` : `<wp:positionV relativeFrom="margin"><wp:posOffset>${Math.round((sp.y - pad) * 9525)}</wp:posOffset></wp:positionV>`;
        const wrap = floatSide ? '<wp:wrapSquare wrapText="bothSides"/>' : "<wp:wrapNone/>";
        return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="${floatSide ? 114300 : 0}" distR="${floatSide ? 114300 : 0}" simplePos="0" relativeHeight="${251658240 + Math.max(0, sp.z) * 1024}" behindDoc="${sp.wrap === "behind" ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${posH}${posV}${graphic}${wrap}${bodyPic}</wp:anchor></w:drawing></w:r>`;
      }
      return `<w:r>${shapeDrawing(el, textOfBox, pkg.nextDocPrId, { pngRelId, picId: pkg.nextDocPrId() })}</w:r>`;
    }
    return `<w:r>${shapeDrawing(el, textOfBox, pkg.nextDocPrId)}</w:r>`;
  };
  /** legacy HTML .textbox → real wps text box (inline) */
  const isRu = (o.docLang || "ru-RU").toLowerCase().startsWith("ru");
  const picLabel = (n: number) => (isRu ? `Рисунок ${n}` : `Picture ${n}`);
  const tbLabel = () => (isRu ? "Текстовое поле" : "Text Box");
  const legacyTextbox = (el: HTMLElement): string => {
    stats.textboxes++;
    const t = document.createElement("div"); const shp = el.getAttribute("data-shape") ?? "rect";
    const prst = ({ round: "roundRect", ellipse: "ellipse", diamond: "diamond", triangle: "triangle", hexagon: "hexagon" } as Record<string, string>)[shp] ?? "rect";
    const wordart = el.classList.contains("wordart");
    const w = cssPx(el.style?.width) ?? textW / 15 / 2, h = cssPx(el.style?.minHeight) ?? 50;
    const waFill = el.getAttribute("data-wa-fill") || (el.style?.color && el.style.color !== "transparent" ? el.style.color : "") || (el.getAttribute("data-wa-grad") || "").split(",")[0] || "";
    const waWarp = wordart ? (el.getAttribute("data-txwarp") || el.getAttribute("data-wa-warp") || undefined) : undefined;
    const waWarpAdj = wordart ? (el.getAttribute("data-txwarp-adj") || undefined) : undefined;
    const bodyRotAttr = el.getAttribute("data-body-rot");
    const bodyRot = bodyRotAttr !== null ? parseFloat(bodyRotAttr) : undefined;
    writeShape(t, {
      prst, w: Math.round(Math.min(w, textW / 15)), h: Math.round(h), wrap: "inline",
      fill: wordart ? "none" : "#" + (cssColor(el.style?.backgroundColor) ?? "FFFFFF"),
      line: wordart ? "none" : "#" + (cssColor(el.style?.borderColor) ?? "333333"),
      lw: 0.75, tx: true, name: wordart ? "WordArt" : tbLabel(),
      bodyAnchor: el.getAttribute("data-body-anchor") || undefined,
      bodyVert: el.getAttribute("data-body-vert") || undefined,
      bodyRot: bodyRot !== undefined && Number.isFinite(bodyRot) ? bodyRot : undefined,
      bodyIns: el.getAttribute("data-body-ins") || undefined,
      bodyWrap: el.getAttribute("data-body-wrap") || undefined,
      autofit: el.getAttribute("data-autofit") || undefined,
      grad: el.getAttribute("data-grad") || undefined,
      ...(wordart ? { fromWordArt: true, ...(waWarp ? { txWarp: waWarp } : {}), ...(waWarpAdj ? { txWarpAdj: waWarpAdj } : {}) } : {}),
    });
    const st = document.createElement("div"); st.className = "aw-st"; st.innerHTML = el.innerHTML;
    if (wordart) {
      const innerEls = st.querySelectorAll<HTMLElement>("p,span");
      const targets = innerEls.length ? Array.from(innerEls) : [st];
      for (const tg of targets) {
        if ((!tg.style.color || tg.style.color === "transparent") && waFill) tg.style.color = waFill;
        if (!tg.style.fontWeight && el.style?.fontWeight) tg.style.fontWeight = el.style.fontWeight;
        if (!tg.style.fontStyle && el.style?.fontStyle) tg.style.fontStyle = el.style.fontStyle;
        if (!tg.style.fontSize) tg.style.fontSize = el.style?.fontSize || "32pt";
        if (!tg.style.fontFamily && el.style?.fontFamily) tg.style.fontFamily = el.style.fontFamily;
        if (!tg.style.textAlign && el.style?.textAlign) tg.style.textAlign = el.style.textAlign;
        if (!tg.getAttribute("data-fx") && (el.style?.textShadow || el.getAttribute("data-wa-stroke"))) {
          const fxs: string[] = [];
          if (el.style?.textShadow) fxs.push("shadow");
          if (el.getAttribute("data-wa-stroke")) fxs.push("outline");
          if (fxs.length) tg.setAttribute("data-fx", fxs.join(" "));
        }
      }
    }
    t.appendChild(st);
    return shapeRun(t);
  };

  /* ---- inline ---- */
  type Ctx = { track?: "ins" | "del"; fmt?: FmtChange };
  const runText = (t: string, r: RPr, c: Ctx) => {
    if (!t) return "";
    const parts = clean(t).split("\t");
    return parts.map((seg, i) => (i ? `<w:r>${rprXml(r, c.fmt)}<w:tab/></w:r>` : "") + (seg ? `<w:r>${rprXml(r, c.fmt)}<w:${c.track === "del" ? "delText" : "t"} xml:space="preserve">${esc(seg)}</w:${c.track === "del" ? "delText" : "t"}></w:r>` : "")).join("");
  };
  const ASVG_NS = "http://schemas.microsoft.com/office/drawing/2016/svg/main";
  const wrapDrawingHtml = (img: HTMLImageElement | null, cx: number, cy: number, id: number, bodyPic: string): string => {
    const graphic = `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>`;
    if (!img) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${graphic}${bodyPic}</wp:inline></w:drawing></w:r>`;
    const rawWrapAttr = (img.getAttribute("data-wrap") || "").toLowerCase();
    const wrapAttr = rawWrapAttr === "front" ? "infront" : rawWrapAttr === "topbottom" ? "topBottom" : rawWrapAttr === "inline" ? "" : rawWrapAttr;
    const cssFloat = (img.style?.cssFloat || img.style?.float || "").toLowerCase();
    const isFloat = wrapAttr === "square" || wrapAttr === "tight" || wrapAttr === "through" || wrapAttr === "topBottom" || wrapAttr === "behind" || wrapAttr === "infront" || wrapAttr === "left" || wrapAttr === "right" || cssFloat === "left" || cssFloat === "right";
    if (!isFloat) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${graphic}${bodyPic}</wp:inline></w:drawing></w:r>`;
    const behind = wrapAttr === "behind" ? "1" : "0";
    const poly = `<wp:wrapPolygon edited="0"><wp:start x="0" y="0"/><wp:lineTo x="0" y="21600"/><wp:lineTo x="21600" y="21600"/><wp:lineTo x="21600" y="0"/><wp:lineTo x="0" y="0"/></wp:wrapPolygon>`;
    const wrapXml = wrapAttr === "tight" ? `<wp:wrapTight wrapText="bothSides">${poly}</wp:wrapTight>`
      : wrapAttr === "through" ? `<wp:wrapThrough wrapText="bothSides">${poly}</wp:wrapThrough>`
      : wrapAttr === "topBottom" ? `<wp:wrapTopAndBottom/>`
      : (wrapAttr === "behind" || wrapAttr === "infront") ? `<wp:wrapNone/>`
      : `<wp:wrapSquare wrapText="bothSides"/>`;
    const alignH = (img.getAttribute("data-align-h") || (wrapAttr === "right" || cssFloat === "right" ? "right" : wrapAttr === "left" || cssFloat === "left" ? "left" : wrapAttr === "topBottom" ? "center" : "")).toLowerCase();
    const posH = (alignH === "left" || alignH === "right" || alignH === "center")
      ? `<wp:positionH relativeFrom="margin"><wp:align>${alignH}</wp:align></wp:positionH>`
      : `<wp:positionH relativeFrom="margin"><wp:posOffset>${Math.round((parseFloat(img.getAttribute("data-pos-x") || "0") || 0) * 9525)}</wp:posOffset></wp:positionH>`;
    const posV = `<wp:positionV relativeFrom="paragraph"><wp:posOffset>${Math.round((parseFloat(img.getAttribute("data-pos-y") || "0") || 0) * 9525)}</wp:posOffset></wp:positionV>`;
    return `<w:r><w:drawing><wp:anchor distT="57150" distB="57150" distL="114300" distR="114300" simplePos="0" relativeHeight="${251658240 + id}" behindDoc="${behind}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${posH}${posV}${graphic}${wrapXml}${bodyPic}</wp:anchor></w:drawing></w:r>`;
  };
  const blipEffectsXml = (img: HTMLImageElement | null): string => {
    if (!img) return "";
    const parts: string[] = [];
    const op = parseFloat(img.style?.opacity || "");
    if (Number.isFinite(op) && op >= 0 && op < 0.995) {
      parts.push(`<a:alphaModFix amt="${Math.max(0, Math.min(100000, Math.round(op * 100000)))}"/>`);
    }
    const flt = img.style?.filter || "";
    const gr = /grayscale\(\s*([\d.]+)%\s*\)/i.exec(flt);
    if (gr && +gr[1] >= 50) parts.push("<a:grayscl/>");
    const br = /brightness\(\s*([\d.]+)%\s*\)/i.exec(flt);
    const ct = /contrast\(\s*([\d.]+)%\s*\)/i.exec(flt);
    if (br || ct) {
      const clamp = (v: number) => Math.max(-100000, Math.min(100000, Math.round(v)));
      const bVal = br ? clamp((+br[1] - 100) * 1000) : 0;
      const cVal = ct ? clamp((+ct[1] - 100) * 1000) : 0;
      if (bVal !== 0 || cVal !== 0) parts.push(`<a:lum bright="${bVal}" contrast="${cVal}"/>`);
    }
    return parts.join("");
  };
  const srcRectXml = (img: HTMLImageElement | null): string => {
    if (!img) return "";
    const cp = /inset\(\s*([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\s+([\d.]+)%\s*\)/i.exec(img.style?.clipPath || "");
    if (!cp) return "";
    const clamp = (v: number) => Math.max(0, Math.min(99000, Math.round(v * 1000)));
    const t = clamp(+cp[1]), r = clamp(+cp[2]), b = clamp(+cp[3]), l = clamp(+cp[4]);
    return t || r || b || l ? `<a:srcRect l="${l}" t="${t}" r="${r}" b="${b}"/>` : "";
  };
  const emitSvgWithFallback = (svgBytes: Uint8Array, pngBytes: Uint8Array | undefined, wPx: number, hPx: number, alt: string, nameBase: string, imgEl: HTMLImageElement | null = null): string => {
    const maxW = Math.max(40, textW / 15);
    let w = Math.max(16, Number.isFinite(wPx) ? wPx : 120), h = Math.max(16, Number.isFinite(hPx) ? hPx : 80);
    if (w > maxW) { h = Math.max(16, (h * maxW) / w); w = maxW; }
    const safePng = pngBytes && pngBytes.length > 0 ? pngBytes : MINIMAL_PNG_BYTES;
    const { n: nPng, path: pngPath } = nextMedia("png");
    pkg.addFile("word/" + pngPath, safePng); defaults.add("png");
    const pngRid = pkg.addRel("image", pngPath);
    // Always preserve the original SVG vector part, its relationship, and the PNG fallback (ECMA-376 + MS-ODRAWXML asvg:svgBlip).
    const { path: svgPath } = nextMedia("svg");
    pkg.addFile("word/" + svgPath, svgBytes); defaults.add("svg");
    const svgRid = pkg.addRel("image", svgPath);
    const fx = blipEffectsXml(imgEl);
    const blip = `<a:blip r:embed="${pngRid}">${fx}<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="${ASVG_NS}" r:embed="${svgRid}"/></a:ext></a:extLst></a:blip>`;
    const extName = `image${nPng}.png`;
    const cx = Math.max(9525, Math.round(w * 9525)), cy = Math.max(9525, Math.round(h * 9525));
    const docId = pkg.nextDocPrId(), picId = pkg.nextDocPrId();
    stats.images++;
    if (imgEl?.hasAttribute("data-drawing-xml")) {
      const rawWrapAttr = (imgEl.getAttribute("data-wrap") || "").toLowerCase();
      const wrapAttr = rawWrapAttr === "front" ? "infront" : rawWrapAttr === "topbottom" ? "topBottom" : rawWrapAttr === "inline" ? "" : rawWrapAttr;
      const cssFloat = (imgEl.style?.cssFloat || imgEl.style?.float || "").toLowerCase();
      const alignNow = (imgEl.getAttribute("data-align-h") || (cssFloat === "right" ? "right" : cssFloat === "left" ? "left" : "")).toLowerCase();
      const kept = rebuildDrawing(imgEl, { w: cssPx(imgEl.style?.width) ?? w, h: cssPx(imgEl.style?.height) ?? h, wrap: wrapAttr, alignH: alignNow, posX: imgEl.getAttribute("data-pos-x") || "", posY: imgEl.getAttribute("data-pos-y") || "", alt, docPrId: docId, rid: pngRid, svgRid });
      if (kept) { stats.drawingsPreserved = (stats.drawingsPreserved ?? 0) + 1; return `<w:r><w:drawing>${kept.xml}</w:drawing></w:r>`; }
      stats.drawingsSimplified = (stats.drawingsSimplified ?? 0) + 1;
    }
    const bodyPic = `<wp:docPr id="${docId}" name="${esc(nameBase)}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NSW.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${NSW.a}"><a:graphicData uri="${NSW.pic}"><pic:pic xmlns:pic="${NSW.pic}"><pic:nvPicPr><pic:cNvPr id="${picId}" name="${extName}" descr="${esc(alt)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>${blip}${srcRectXml(imgEl)}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    return wrapDrawingHtml(imgEl, cx, cy, docId, bodyPic);
  };
  /* OPC-01: direct paths reachable from re-emitted opaque body objects (charts, OLE, VML pict) */
  const opaqueDirect: string[] = [];
  const emitOpaqueById = (opaqueId: string | null): string | null => {
    if (!opaqueId) return null;
    const ob = o.kept?.opaque?.find((x) => String(x.id) === opaqueId);
    if (!ob) return null;
    let xml = ob.xml;
    for (const r of ob.rels) {
      const target = r.external ? r.target : r.path ? (r.path.startsWith("word/") ? r.path.slice(5) : "../" + r.path) : null;
      if (target === null) { stats.unsupported++; xml = xml.split(r.token).join(""); continue; }
      if (!r.external && r.path) opaqueDirect.push(r.path);
      xml = xml.split(r.token).join(pkg.addRel(r.type, target, r.external));
    }
    stats.opaquePreserved = (stats.opaquePreserved ?? 0) + 1;
    return `<w:r>${xml}</w:r>`;
  };
  const chartRun = (el: HTMLElement): string => {
    const rawJson = el.getAttribute("data-chart");
    // Unmodified imported ChartML: emit original <w:drawing> + relationships + embedded workbook + style/color parts byte-identically.
    const chartOpaqueId = el.getAttribute("data-chart-opaque");
    if (chartOpaqueId && (rawJson ?? "") === (el.getAttribute("data-chart-orig") ?? "")) {
      const keptXml = emitOpaqueById(chartOpaqueId);
      if (keptXml) {
        stats.charts = (stats.charts ?? 0) + 1;
        return keptXml;
      }
    }
    const svg = el.querySelector("svg");
    const vb = ((svg?.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number));
    const wRaw = parseFloat(el.style?.width || "") || parseFloat(svg?.getAttribute("width") || "") || (vb.length === 4 ? vb[2] : 540);
    const hRaw = parseFloat(el.style?.height || "") || parseFloat(svg?.getAttribute("height") || "") || (vb.length === 4 ? vb[3] : 300);
    const maxW = Math.max(40, textW / 15);
    let w = Math.max(80, Number.isFinite(wRaw) ? wRaw : 540), h = Math.max(60, Number.isFinite(hRaw) ? hRaw : 300);
    if (w > maxW) { h = Math.max(60, (h * maxW) / w); w = maxW; }
    // Prefer native ECMA-376 DrawingML chart (<c:chart>) using inline strLit/numLit
    if (rawJson) {
      try {
        const parsed = normalizeChartData(JSON.parse(rawJson));
        if (parsed) {
          const chartXml = buildChartXml(parsed, o.docLang || "ru-RU");
          const cPath = `charts/chart${++chartN}.xml`;
          pkg.addFile("word/" + cPath, chartXml);
          pkg.addContentType("/word/" + cPath, CT_CHART);
          const cRid = pkg.addRel(REL_CHART, cPath);
          const cx = Math.max(9525, Math.round(w * 9525)), cy = Math.max(9525, Math.round(h * 9525));
          const docId = pkg.nextDocPrId();
          const alt = el.getAttribute("aria-label") || (parsed.title ? `${isRu ? "Диаграмма" : "Chart"}: ${parsed.title}` : (isRu ? "Диаграмма" : "Chart"));
          stats.charts = (stats.charts ?? 0) + 1;
          return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docId}" name="${esc(isRu ? "Диаграмма" : "Chart")} ${chartN}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${NSW.a}"><a:graphicData uri="${NS_C}"><c:chart xmlns:c="${NS_C}" xmlns:r="${NSW.r}" r:id="${cRid}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
        }
      } catch { /* fall through to raster fallback */ }
    }
    if (!svg) return "";
    const clone = svg.cloneNode(true) as SVGElement;
    if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (!clone.getAttribute("viewBox")) clone.setAttribute("viewBox", `0 0 ${Math.round(w)} ${Math.round(h)}`);
    clone.setAttribute("width", String(Math.round(w)));
    clone.setAttribute("height", String(Math.round(h)));
    const xml = (clone.outerHTML || "").replace(/\bcurrentColor\b/gi, "#1F2937");
    const svgBytes = new TextEncoder().encode(xml);
    const rKey = el.getAttribute("data-aw-raster-key") || "";
    const key = rawJson || xml.slice(0, 120);
    const pngBytes = (rKey ? o.svgPngMap?.get(rKey) : undefined) ?? o.svgPngMap?.get(key);
    stats.charts = (stats.charts ?? 0) + 1;
    const alt = el.getAttribute("aria-label") || (isRu ? "Диаграмма" : "Chart");
    return emitSvgWithFallback(svgBytes, pngBytes, w, h, alt, isRu ? "Диаграмма" : "Chart");
  };
  const imageRun = (img: HTMLImageElement): string => {
    const src = img.getAttribute("src") || "";
    const d = dataUrl(src);
    const alt = img.getAttribute("alt") || img.getAttribute("aria-label") || "";
    if (!d) { stats.unsupported++; return runText(`[${isRu ? "рисунок" : "image"}: ${alt || src.slice(0, 40)}]`, {}, {}); }
    if (d.ext === "svg") {
      const w = cssPx(img.style?.width) ?? (parseFloat(img.getAttribute("width") || "") || 48);
      const h = cssPx(img.style?.height) ?? (parseFloat(img.getAttribute("height") || "") || w);
      const importedFb = img.getAttribute("data-png-fallback");
      const fbDecoded = importedFb ? dataUrl(importedFb) : null;
      const pngBytes = o.svgPngMap?.get(src) ?? o.svgPngMap?.get(img.getAttribute("data-aw-raster-key") || "") ?? (fbDecoded && fbDecoded.ext !== "svg" ? fbDecoded.bytes : undefined);
      return emitSvgWithFallback(d.bytes, pngBytes, w, h, alt, picLabel(media + 1), img);
    }
    const nat = imgSize(d.bytes) ?? [200, 150];
    let w = cssPx(img.style?.width) ?? (parseFloat(img.getAttribute("width") || "") || null), h = cssPx(img.style?.height) ?? (parseFloat(img.getAttribute("height") || "") || null);
    if (w && !h) h = (w * nat[1]) / nat[0]; else if (h && !w) w = (h * nat[0]) / nat[1]; else if (!w || !h) { w = nat[0]; h = nat[1]; }
    const maxW = (textW / 15); if (w! > maxW) { h = (h! * maxW) / w!; w = maxW; }
    const { n, path } = nextMedia(d.ext);
    pkg.addFile("word/" + path, d.bytes); defaults.add(d.ext);
    const rid = pkg.addRel("image", path);
    const cx = Math.max(9525, Math.round(w! * 9525)), cy = Math.max(9525, Math.round(h! * 9525)), id = pkg.nextDocPrId(), picId = pkg.nextDocPrId();
    stats.images++;
    const fx = blipEffectsXml(img);
    const blipTag = fx ? `<a:blip r:embed="${rid}">${fx}</a:blip>` : `<a:blip r:embed="${rid}"/>`;
    const bodyPic = `<wp:docPr id="${id}" name="${picLabel(n)}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NSW.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${NSW.a}"><a:graphicData uri="${NSW.pic}"><pic:pic xmlns:pic="${NSW.pic}"><pic:nvPicPr><pic:cNvPr id="${picId}" name="image${n}.${d.ext}" descr="${esc(alt)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill>${blipTag}${srcRectXml(img)}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    const rawWrapAttr = (img.getAttribute("data-wrap") || "").toLowerCase();
    const wrapAttr = rawWrapAttr === "front" ? "infront" : rawWrapAttr === "topbottom" ? "topBottom" : rawWrapAttr === "inline" ? "" : rawWrapAttr;
    const cssFloat = (img.style?.cssFloat || img.style?.float || "").toLowerCase();
    // IMG-01: an imported drawing is written back from its ORIGINAL XML (patched only where the user changed something)
    if (img.hasAttribute("data-drawing-xml")) {
      const alignNow = (img.getAttribute("data-align-h") || (cssFloat === "right" ? "right" : cssFloat === "left" ? "left" : "")).toLowerCase();
      const kept = rebuildDrawing(img, { w: cssPx(img.style?.width) ?? w!, h: cssPx(img.style?.height) ?? h!, wrap: wrapAttr, alignH: alignNow, posX: img.getAttribute("data-pos-x") || "", posY: img.getAttribute("data-pos-y") || "", alt, docPrId: id, rid });
      if (kept) { stats.drawingsPreserved = (stats.drawingsPreserved ?? 0) + 1; return `<w:r><w:drawing>${kept.xml}</w:drawing></w:r>`; }
      stats.drawingsSimplified = (stats.drawingsSimplified ?? 0) + 1;
    }
    return wrapDrawingHtml(img, cx, cy, id, bodyPic);
  };
  /* OPC-01: re-emit an opaque body object (chart / OLE / VML pict) from its original XML with fresh relationship ids */
  const opaqueRun = (el: HTMLElement): string => {
    const outXml = emitOpaqueById(el.getAttribute("data-opaque"));
    if (!outXml) { stats.unsupported++; return ""; }
    return outXml;
  };
  const inline = (node: Node, r: RPr, c: Ctx): string => {
    if (node.nodeType === 3) { const t = (node.textContent ?? "").replace(/[ \n\r\f]+/g, " "); return runText(t, r, c); }
    if (node.nodeType !== 1) return "";
    const el = node as HTMLElement, tag = el.tagName.toLowerCase();
    if (tag === "br") return "<w:r><w:br/></w:r>";
    if (tag === "img") return imageRun(el as HTMLImageElement);
    if (tag === "script" || tag === "style" || tag === "svg" || tag === "math") return "";
    if (tag === "sup" && (el.classList.contains("fnref") || el.classList.contains("enref"))) {
      const k: NoteKind = el.classList.contains("fnref") ? "fn" : "en";
      const explicitN = el.getAttribute("data-n");
      const item = (explicitN ? noteItems[k].find((it) => it.getAttribute("data-note-id") === explicitN) : undefined) ?? noteItems[k][noteSeen[k]];
      if (item) {
        const id = ++noteSeen[k];
        const it = item.cloneNode(true) as HTMLElement;
        it.querySelector("sup")?.remove(); // the printed mark is regenerated by Word (w:footnoteRef)
        const ref = k === "fn" ? "FootnoteReference" : "EndnoteReference", txt = k === "fn" ? "FootnoteText" : "EndnoteText";
        const body = Array.from(it.childNodes).map((n) => inline(n, {}, {})).join("");
        noteOut[k].push(`<w:${k === "fn" ? "footnote" : "endnote"} w:id="${id}"><w:p><w:pPr><w:pStyle w:val="${txt}"/></w:pPr><w:r><w:rPr><w:rStyle w:val="${ref}"/></w:rPr><w:${k === "fn" ? "footnoteRef" : "endnoteRef"}/></w:r>${runText(" ", {}, {})}${body}</w:p></w:${k === "fn" ? "footnote" : "endnote"}>`);
        stats.notes = (stats.notes ?? 0) + 1;
        return `<w:r><w:rPr><w:rStyle w:val="${ref}"/></w:rPr><w:${k === "fn" ? "footnoteReference" : "endnoteReference"} w:id="${id}"/></w:r>`;
      }
    }
    if (tag === "span" && el.classList?.contains("aw-opaque")) return opaqueRun(el);
    if (el.classList?.contains("aw-math") || el.classList?.contains("eq")) return mathXml(el);
    if (isShape(el)) return shapeRun(el);
    if (el.classList?.contains("textbox")) return legacyTextbox(el);
    if (el.classList?.contains("aw-chart")) return chartRun(el);
    if (el.classList?.contains("aw-sdt")) {
      const kind = el.getAttribute("data-sdt") || "plainText";
      const alias = el.getAttribute("data-sdt-title") || "";
      const tagAttr = el.getAttribute("data-sdt-tag") || "";
      const lockEdit = el.getAttribute("data-sdt-lock-edit") === "1";
      const lockDel = el.getAttribute("data-sdt-lock-del") === "1";
      const rawOpts = (el.getAttribute("data-sdt-opts") || "").split("|").filter(Boolean);
      const idHash = Math.abs(Array.from(el.getAttribute("data-sdt-id") || String(pkg.nextDocPrId())).reduce((a, ch) => ((a << 5) - a + ch.charCodeAt(0)) | 0, 0)) % 2147483647 || pkg.nextDocPrId();
      let pr = "";
      if (alias) pr += `<w:alias w:val="${esc(alias)}"/>`;
      if (tagAttr) pr += `<w:tag w:val="${esc(tagAttr)}"/>`;
      pr += `<w:id w:val="${idHash}"/>`;
      if (lockEdit && lockDel) pr += '<w:lock w:val="sdtContentLocked"/>';
      else if (lockDel) pr += '<w:lock w:val="sdtLocked"/>';
      else if (lockEdit) pr += '<w:lock w:val="contentLocked"/>';
      if (kind === "dropDown" || kind === "comboBox") {
        const tagN = kind === "dropDown" ? "dropDownList" : "comboBox";
        pr += `<w:${tagN}>${rawOpts.map((op) => `<w:listItem w:displayText="${esc(op)}" w:value="${esc(op)}"/>`).join("")}</w:${tagN}>`;
      } else if (kind === "date") {
        pr += `<w:date><w:dateFormat w:val="dd.MM.yyyy"/></w:date>`;
      } else if (kind === "plainText") {
        pr += "<w:text/>";
      }
      const innerTxt = el.textContent || "";
      const content = `<w:sdtContent>${runText(innerTxt, rprFromEl(el, r), c)}</w:sdtContent>`;
      stats.sdts = (stats.sdts ?? 0) + 1;
      return `<w:sdt><w:sdtPr>${pr}</w:sdtPr>${content}</w:sdt>`;
    }
    if (tag === "span" && el.hasAttribute("data-field")) {
      const rawKind = (el.getAttribute("data-field") || "").toUpperCase();
      const fKind = rawKind === "FORMULA" ? "=" : rawKind;
      const rawSwitch = (el.getAttribute("data-fswitch") || "").trim();
      const fSwitch = rawSwitch || defaultFieldSwitch(fKind);
      const instr = fKind === "=" ? ` =${fSwitch} ` : ` ${fKind}${fSwitch ? " " + fSwitch : ""} `;
      const cached = el.textContent || "";
      const rpr = rprXml(rprFromEl(el, r), c.fmt);
      stats.fields = (stats.fields ?? 0) + 1;
      return `<w:r>${rpr}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rpr}<w:instrText xml:space="preserve">${esc(instr)}</w:instrText></w:r><w:r>${rpr}<w:fldChar w:fldCharType="separate"/></w:r>${runText(cached, rprFromEl(el, r), c)}<w:r>${rpr}<w:fldChar w:fldCharType="end"/></w:r>`;
    }
    if (el.classList?.contains("smartart") && hooks.smartArt) { const x = hooks.smartArt(el, pkg); if (x) { stats.smartart++; return x; } }
    const rr = rprFromEl(el, r);
    const kids = () => Array.from(el.childNodes).map((k) => inline(k, rr, c)).join("");
    if (tag === "span" && el.classList?.contains("cm")) {
      const cmt = o.comments?.find((x) => x.id === el.getAttribute("data-cid"));
      if (cmt && !cmOut.has(cmt.id)) { const flat = flattenComment(cmt, () => cmN++); cmOut.set(cmt.id, flat); stats.comments = (stats.comments ?? 0) + 1; return rangeXml(flat.map((x) => x.id), kids()); }
      return kids();
    }
    if (tag === "a" && el.hasAttribute("data-bm")) { // bookmark anchor (Insert ▸ Bookmark) → real w:bookmarkStart/End
      const id = ++bmId; stats.bookmarks = (stats.bookmarks ?? 0) + 1;
      const nm = uniqueBm(el.getAttribute("data-bm") || "bm");
      return `<w:bookmarkStart w:id="${id}" w:name="${esc(nm)}"/><w:bookmarkEnd w:id="${id}"/>`;
    }
    if (tag === "a") {
      const href = el.getAttribute("href") || "";
      if (!href) return kids();
      stats.hyperlinks++;
      const hr = { ...rr, link: true };
      const inner = Array.from(el.childNodes).map((k) => inline(k, hr, c)).join("");
      if (href.startsWith("#")) {
        const target = href.slice(1);
        const bm = Array.from(root.querySelectorAll<HTMLElement>("a[data-bm]")).find((x) => x.id === target);
        const anchorName = bm ? uniqueBm(bm.getAttribute("data-bm") || target) : uniqueBm(target);
        return `<w:hyperlink w:anchor="${esc(anchorName)}" w:history="1">${inner}</w:hyperlink>`;
      }
      return `<w:hyperlink r:id="${pkg.addRel("hyperlink", href, true)}" w:history="1">${inner}</w:hyperlink>`;
    }
    if ((tag === "ins" || tag === "del") && el.classList?.contains("tc")) {
      const inner = Array.from(el.childNodes).map((k) => inline(k, { ...r }, { track: tag })).join("");
      // REV-01: original id/author/date win; only genuinely new edits get fresh values (stamped when the edit was made, else now)
      const rid = el.getAttribute("data-rev-id"), rau = el.getAttribute("data-rev-author"), rdt = el.getAttribute("data-rev-date");
      return `<w:${tag} w:id="${rid ?? freshRevId()}" w:author="${esc(rau ?? "AuraWord")}" w:date="${esc(rdt ?? nowIso())}">${inner}</w:${tag}>`;
    }
    if (tag === "span" && el.classList?.contains("tc-fmt")) {
      const fc: FmtChange = { id: el.getAttribute("data-rev-id") ?? String(freshRevId()), author: el.getAttribute("data-rev-author") ?? "AuraWord", date: el.getAttribute("data-rev-date") ?? nowIso(), old: el.getAttribute("data-rev-old") ?? "" };
      return Array.from(el.childNodes).map((k) => inline(k, { ...r }, { ...c, fmt: fc })).join("");
    }
    if (el.classList?.contains("pgbrk")) return '<w:r><w:br w:type="page"/></w:r>';
    if (el.classList?.contains("colbrk")) return '<w:r><w:br w:type="column"/></w:r>';
    return kids();
  };

  /* ---- blocks ---- */
  const para = (nodes: Node[], p: PInfo, c: Ctx = {}) => {
    // ECMA-376 §17.3.1.11: w:framePr w:dropCap applies to a standalone paragraph immediately before the body paragraph.
    if (p.frameDrop) {
      const holder = document.createElement("div");
      nodes.forEach((n) => holder.appendChild(n.cloneNode(true)));
      const fullTxt = holder.textContent ?? "";
      const mFirst = /^\s*(\S)/u.exec(fullTxt);
      if (mFirst) {
        const firstChar = mFirst[1];
        let dcRpr: RPr = { ...p.rpr, ...(p.frameDrop.font ? { font: p.frameDrop.font.split(",")[0].replace(/['"]/g, "").trim() } : {}) };
        let removed = false;
        const stripFirst = (nd: Node, acc: RPr) => {
          if (removed) return;
          if (nd.nodeType === 3) {
            const t = nd.textContent ?? "";
            const idx = t.search(/\S/u);
            if (idx >= 0) {
              dcRpr = { ...acc, ...(p.frameDrop?.font ? { font: p.frameDrop.font.split(",")[0].replace(/['"]/g, "").trim() } : {}) };
              const ch = Array.from(t.slice(idx))[0];
              nd.textContent = t.slice(idx + ch.length);
              removed = true;
            }
            return;
          }
          const nextAcc = nd.nodeType === 1 ? rprFromEl(nd as HTMLElement, acc) : acc;
          for (const ch of Array.from(nd.childNodes)) stripFirst(ch, nextAcc);
        };
        stripFirst(holder, p.rpr);
        const dcMode = p.frameDrop.mode === "margin" ? "margin" : "drop";
        const dcPpr = `<w:pPr><w:framePr w:dropCap="${dcMode}" w:lines="${p.frameDrop.lines}" w:hSpace="${p.frameDrop.hSpace}" w:wrap="around" w:hAnchor="text" w:vAnchor="text"/></w:pPr>`;
        stats.paragraphs += 2;
        const restInner = Array.from(holder.childNodes).map((n) => inline(n, p.rpr, c)).join("");
        const anchorOpen = p.anchorId && neededAnchorIds.has(p.anchorId) ? (() => { const bid = ++bmId; const nm = uniqueBm(p.anchorId!); stats.bookmarks = (stats.bookmarks ?? 0) + 1; return [`<w:bookmarkStart w:id="${bid}" w:name="${esc(nm)}"/>`, `<w:bookmarkEnd w:id="${bid}"/>`] as const; })() : null;
        return `<w:p>${dcPpr}${runText(firstChar, dcRpr, c)}</w:p><w:p>${pXml({ ...p, frameDrop: undefined })}${anchorOpen ? anchorOpen[0] : ""}${restInner}${anchorOpen ? anchorOpen[1] : ""}</w:p>`;
      }
    }
    stats.paragraphs++;
    const anchorOpen = p.anchorId && neededAnchorIds.has(p.anchorId) ? (() => { const bid = ++bmId; const nm = uniqueBm(p.anchorId!); stats.bookmarks = (stats.bookmarks ?? 0) + 1; return [`<w:bookmarkStart w:id="${bid}" w:name="${esc(nm)}"/>`, `<w:bookmarkEnd w:id="${bid}"/>`] as const; })() : null;
    return `<w:p>${pXml(p)}${anchorOpen ? anchorOpen[0] : ""}${nodes.map((n) => inline(n, p.rpr, c)).join("")}${anchorOpen ? anchorOpen[1] : ""}</w:p>`;
  };
  const hasBlock = (el: HTMLElement) => Array.from(el.children).some((k) => isBlock(k.tagName.toLowerCase()) || k.classList.contains("pgbrk") || k.classList.contains("colbrk") || k.classList.contains("smartart") || k.classList.contains("textbox") || k.classList.contains("aw-shape") || k.classList.contains("aw-video") || k.classList.contains("aw-audio"));
  const blocks = (parent: Node, p: PInfo): string => {
    let out = "", run: Node[] = [];
    const flush = () => { if (run.some((n) => n.nodeType === 1 || (n.textContent ?? "").trim())) out += para(run, p); run = []; };
    const kids = Array.from(parent.childNodes);
    kids.forEach((n, idx) => {
      if (n.nodeType === 3) { run.push(n); return; }
      if (n.nodeType !== 1) return;
      const el = n as HTMLElement, tag = el.tagName.toLowerCase();
      const special = el.classList.contains("pgbrk") || el.classList.contains("secbrk") || el.classList.contains("colbrk") || el.classList.contains("smartart") || el.classList.contains("aw-chart") || el.classList.contains("aw-video") || el.classList.contains("aw-audio") || el.classList.contains("textbox") || el.classList.contains("aw-shape") || el.classList.contains("toc");
      if (!isBlock(tag) && !special) { run.push(n); return; }
      flush();
      const nextEl = kids.slice(idx + 1).find((k) => k.nodeType === 1 || (k.nodeType === 3 && (k.textContent ?? "").trim())) as HTMLElement | undefined;
      const needsTrailingP = !nextEl || (nextEl.nodeType === 1 && nextEl.tagName.toLowerCase() === "table");
      out += block(el, p, needsTrailingP);
    });
    flush();
    return out;
  };
  const block = (el: HTMLElement, parent: PInfo, needsTrailingP = false): string => {
    const tag = el.tagName.toLowerCase(), cl = el.classList;
    if ((cl.contains("fn-area") && noteItems.fn.length) || (cl.contains("en-area") && noteItems.en.length)) return ""; // exported as real footnotes.xml / endnotes.xml parts
    if (cl.contains("pgbrk")) { stats.paragraphs++; return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`; }
    if (cl.contains("secbrk")) {
      const bkRaw = (el.getAttribute("data-break") || "nextPage").toLowerCase();
      const bk = bkRaw === "continuous" ? "continuous" : bkRaw === "evenpage" ? "evenPage" : bkRaw === "oddpage" ? "oddPage" : "nextPage";
      let sp: Record<string, any> = {};
      try { const raw = el.getAttribute("data-sec-page"); if (raw) sp = JSON.parse(raw); } catch { /* ignore */ }
      let secHfXml = "";
      try {
        const link = el.getAttribute("data-sec-link");
        const hfRaw = el.getAttribute("data-sec-hf");
        if (link === "0" && hfRaw) {
          const hfObj = JSON.parse(hfRaw) as Record<string, string>;
          const entries: [string, "header" | "footer", "default" | "first" | "even"][] = [
            ["header", "header", "default"], ["footer", "footer", "default"],
            ["firstHeader", "header", "first"], ["firstFooter", "footer", "first"],
            ["evenHeader", "header", "even"], ["evenFooter", "footer", "even"],
          ];
          for (const [key, kind, variant] of entries) {
            if (hasHF(hfObj[key])) secHfXml += emitHFPart(kind, variant, hfObj[key]);
          }
        }
      } catch { /* ignore */ }
      stats.paragraphs++;
      stats.sections = (stats.sections ?? 1) + 1;
      return `<w:p><w:pPr>${buildSectPrXml(sp, secHfXml, "", bk)}</w:pPr></w:p>`;
    }
    if (cl.contains("colbrk")) { stats.paragraphs++; return `<w:p><w:r><w:br w:type="column"/></w:r></w:p>`; }
    if (cl.contains("smartart")) { const x = hooks.smartArt?.(el, pkg); if (x) { stats.smartart++; const wr = el.getAttribute("data-wrap"); return `<w:p>${pXml({ rpr: {}, jc: wr === "center" ? "center" : wr === "right" ? "right" : undefined })}${x}</w:p>`; } stats.unsupported++; return ""; }
    if (cl.contains("aw-chart")) { const x = chartRun(el); if (x) { stats.paragraphs++; return `<w:p>${pXml({ rpr: {}, jc: "center" })}${x}</w:p>`; } return ""; }
    if (cl.contains("aw-video") || cl.contains("aw-audio")) {
      stats.unsupported++;
      stats.paragraphs++;
      const url = el.getAttribute("data-video-url") || el.querySelector("a")?.getAttribute("href") || "";
      const name = el.getAttribute("data-media-name") || el.textContent?.trim() || (cl.contains("aw-video") ? (isRu ? "Видео" : "Video") : (isRu ? "Аудио" : "Audio"));
      if (url && /^https?:\/\//i.test(url)) {
        const rid = pkg.addRel("hyperlink", url, true);
        const lbl = cl.contains("aw-video") ? `▶ ${name}` : `♪ ${name}`;
        return `<w:p>${pXml({ rpr: {} })}<w:hyperlink r:id="${rid}" w:history="1">${runText(lbl, { link: true }, {})}</w:hyperlink></w:p>`;
      }
      const lbl = cl.contains("aw-video") ? `[${isRu ? "Видео" : "Video"}: ${name}]` : `[${isRu ? "Аудио" : "Audio"}: ${name}]`;
      return `<w:p>${pXml({ rpr: {} })}${runText(lbl, { i: true, color: "595959" }, {})}</w:p>`;
    }
    if (cl.contains("aw-shape")) { stats.paragraphs++; const wr = readShape(el).wrap; return wr === "inline" ? `<w:p>${shapeRun(el)}</w:p>` : `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>${shapeRun(el)}</w:p>`; }
    if (cl.contains("textbox")) { stats.paragraphs++; return `<w:p>${legacyTextbox(el)}</w:p>`; }
    if (tag === "hr") { stats.paragraphs++; return `<w:p>${pXml({ rpr: {}, bottom: "808080" })}</w:p>`; }
    if (tag === "table") return table(el, parent, needsTrailingP);
    if (tag === "ul" || tag === "ol") return list(el, parent, null);
    if (tag === "li") return list(el, parent, null, true);
    if (tag === "tbody" || tag === "thead" || tag === "tfoot" || tag === "tr") return blocks(el, parent);
    const p = pFromEl(el, parent);
    if (cl.contains("toc-title")) p.style = "TOCHeading";
    if (tag === "pre") { stats.paragraphs++; const lines = (el.textContent ?? "").split("\n"); return lines.map((ln) => `<w:p>${pXml(p)}${runText(ln.replace(/ /g, "\u00a0"), p.rpr, {})}</w:p>`).join(""); }
    if (hasBlock(el)) return blocks(el, p);
    // empty paragraph still occupies a line, exactly like <p><br></p>
    return para(Array.from(el.childNodes), p);
  };
  const list = (el: HTMLElement, parent: PInfo, outer: { id: number; lvl: number; kind: ListKind } | null, single = false): string => {
    const kind = single ? "bullet" : listKindOf(el);
    let id: number, lvl: number;
    if (outer && outer.kind === kind) { id = outer.id; lvl = outer.lvl + 1; }
    else { const s = parseInt(el.getAttribute("start") || "", 10); id = num.create(kind, isNaN(s) ? undefined : s); lvl = outer ? Math.min(8, outer.lvl + 1) : 0; stats.lists++; }
    const info = { id, lvl: Math.min(8, lvl), kind };
    const items = single ? [el] : (Array.from(el.children).filter((k) => k.tagName.toLowerCase() === "li") as HTMLElement[]);
    let out = "";
    for (const li of items) {
      const p = pFromEl(li, { ...parent, num: { id, lvl: info.lvl }, style: "ListParagraph" });
      // paragraph pending content of this li, split by nested lists / blocks
      let run: Node[] = [], first = true;
      const flush = () => { if (run.length && (run.some((n) => n.nodeType === 1) || run.some((n) => (n.textContent ?? "").trim())) || first) { const pp = first ? p : { ...p, num: undefined as undefined }; out += para(run, pp); first = false; } run = []; };
      li.childNodes.forEach((n) => {
        if (n.nodeType === 1) {
          const e = n as HTMLElement, t = e.tagName.toLowerCase();
          if (t === "ul" || t === "ol") { flush(); out += list(e, parent, info); return; }
          if (t === "p" || t === "div") { flush(); const pp = pFromEl(e, { ...p, num: first ? p.num : undefined }); out += para(Array.from(e.childNodes), pp); first = false; return; }
        }
        run.push(n);
      });
      if (first || run.length) flush();
    }
    return out;
  };

  /* ---- tables ---- */
  const TBL_THEMES: Record<string, { hdrBg: string; hdrColor: string; hdrBdr: string; line: string; band: string }> = {
    modern:  { hdrBg: "0F4761", hdrColor: "FFFFFF", hdrBdr: "0F4761", line: "B4C6E7", band: "F3F6FA" },
    emerald: { hdrBg: "0F766E", hdrColor: "FFFFFF", hdrBdr: "115E59", line: "99D6CD", band: "F0FDFA" },
    indigo:  { hdrBg: "4338CA", hdrColor: "FFFFFF", hdrBdr: "312E81", line: "C7D2FE", band: "EEF2FF" },
    amber:   { hdrBg: "B45309", hdrColor: "FFFFFF", hdrBdr: "78350F", line: "FDE68A", band: "FFFBEB" },
    slate:   { hdrBg: "334155", hdrColor: "FFFFFF", hdrBdr: "0F172A", line: "CBD5E1", band: "F1F5F9" },
  };
  const bValMap: Record<string, string> = { solid: "single", dashed: "dashed", dotted: "dotted", double: "double", groove: "threeDEngrave", ridge: "threeDEmboss", inset: "inset", outset: "outset", none: "nil", hidden: "nil" };
  const parseBorderCssSide = (st: CSSStyleDeclaration, side: "top" | "left" | "bottom" | "right"): { val: string; sz?: number; color?: string } | null => {
    const S = side[0].toUpperCase() + side.slice(1);
    const rec = st as unknown as Record<string, string>;
    let sty = (rec["border" + S + "Style"] || "").trim().toLowerCase();
    let wRaw = rec["border" + S + "Width"] || "";
    let cRaw = rec["border" + S + "Color"] || "";
    // Handle shorthand when jsdom does not expand borderTop/border into longhands
    if (!sty) {
      const sh = (rec["border" + S] || st.border || "").trim();
      if (sh) {
        if (/^(none|0|hidden)$/i.test(sh)) sty = "none";
        else {
          const toks = sh.split(/\s+/);
          for (const tk of toks) {
            if (!sty && tk.toLowerCase() in bValMap) sty = tk.toLowerCase();
            else if (!wRaw && /^-?[\d.]+(px|pt|cm|mm|in|em|rem)?$/i.test(tk)) wRaw = tk;
            else if (!cRaw && cssColor(tk)) cRaw = tk;
          }
          if (!sty) sty = "solid";
        }
      }
    }
    if (!sty) return null;
    if (sty === "none" || sty === "hidden") return { val: "nil" };
    const wpx = cssPx(wRaw) ?? 1;
    if (wpx <= 0) return { val: "nil" };
    return { val: bValMap[sty] ?? "single", sz: Math.max(2, Math.min(96, Math.round(wpx * 0.75 * 8))), color: cssColor(cRaw) ?? "000000" };
  };
  const bdrSideXml = (side: string, b: { val: string; sz?: number; color?: string }) =>
    b.val === "nil" || b.val === "none" ? `<w:${side} w:val="nil"/>` : `<w:${side} w:val="${b.val}" w:sz="${b.sz ?? 4}" w:space="0" w:color="${b.color ?? "000000"}"/>`;
  const parseCssPadding = (st: CSSStyleDeclaration): { t?: number; r?: number; b?: number; l?: number } => {
    const out: { t?: number; r?: number; b?: number; l?: number } = {};
    const pt = cssPx(st.paddingTop), pr = cssPx(st.paddingRight), pb = cssPx(st.paddingBottom), pl = cssPx(st.paddingLeft);
    if (pt !== null) out.t = Math.max(0, tw(pt));
    if (pr !== null) out.r = Math.max(0, tw(pr));
    if (pb !== null) out.b = Math.max(0, tw(pb));
    if (pl !== null) out.l = Math.max(0, tw(pl));
    if (out.t === undefined && out.r === undefined && out.b === undefined && out.l === undefined && st.padding) {
      const toks = st.padding.trim().split(/\s+/).map((v) => cssPx(v));
      if (toks.every((v) => v !== null)) {
        const nums = (toks as number[]).map((v) => Math.max(0, tw(v)));
        if (nums.length === 1) { out.t = out.r = out.b = out.l = nums[0]; }
        else if (nums.length === 2) { out.t = out.b = nums[0]; out.r = out.l = nums[1]; }
        else if (nums.length === 3) { out.t = nums[0]; out.r = out.l = nums[1]; out.b = nums[2]; }
        else if (nums.length >= 4) { out.t = nums[0]; out.r = nums[1]; out.b = nums[2]; out.l = nums[3]; }
      }
    }
    return out;
  };
  const table = (t: HTMLElement, _parent: PInfo, needsTrailingP = false): string => {
    stats.tables++;
    const rows = Array.from(t.querySelectorAll(":scope > tr, :scope > tbody > tr, :scope > thead > tr, :scope > tfoot > tr")) as HTMLTableRowElement[];
    const cls = t.classList;
    const none = cls.contains("none");
    const banded = cls.contains("banded");
    const themeKey = Object.keys(TBL_THEMES).find((k) => cls.contains(k));
    const theme = themeKey ? TBL_THEMES[themeKey] : null;
    const optHdr = cls.contains("opt-hdr");
    const optTotal = cls.contains("opt-total");
    const optFirst = cls.contains("opt-first");
    const optLast = cls.contains("opt-last");
    const optBRows = cls.contains("opt-brows");
    const optBCols = cls.contains("opt-bcols");
    const hasCustomOpts = optHdr || optTotal || optFirst || optLast || optBRows || optBCols;
    // grid
    const occ: boolean[][] = [];
    const cellsOf: { el: HTMLElement; r: number; c: number; cs: number; rs: number }[] = [];
    rows.forEach((tr, r) => {
      occ[r] ??= []; let c = 0;
      Array.from(tr.children).filter((k) => /^t[dh]$/i.test(k.tagName)).forEach((k) => {
        while (occ[r][c]) c++;
        const cs = Math.max(1, parseInt(k.getAttribute("colspan") || "1", 10) || 1), rs = Math.max(1, parseInt(k.getAttribute("rowspan") || "1", 10) || 1);
        for (let y = 0; y < rs; y++) { occ[r + y] ??= []; for (let x = 0; x < cs; x++) occ[r + y][c + x] = true; }
        cellsOf.push({ el: k as HTMLElement, r, c, cs, rs }); c += cs;
      });
    });
    const colEls = Array.from(t.querySelectorAll(":scope > colgroup > col")) as HTMLElement[];
    const ncols = Math.max(1, colEls.length, ...occ.map((r) => r.length));
    // Resolve table target width (respecting % and fixed absolute widths)
    const rawTblW = (t.style?.width || t.getAttribute("width") || "").trim();
    const tblWPctMatch = /^([\d.]+)%$/.exec(rawTblW);
    const tblWAbs = !tblWPctMatch ? cssPx(rawTblW) : null;
    const tblW = tblWPctMatch
      ? Math.max(600, Math.round((textW * Math.max(5, Math.min(100, parseFloat(tblWPctMatch[1])))) / 100))
      : tblWAbs && tblWAbs > 0
        ? Math.min(textW, Math.max(600, tw(tblWAbs)))
        : textW;
    // Resolve column widths from <colgroup><col> first, then single-span cells (supporting both % and absolute lengths)
    const parseColW = (raw: string | null | undefined): number | null => {
      if (!raw) return null;
      const s = raw.trim();
      const pm = /^([\d.]+)%$/.exec(s);
      if (pm) { const pct = parseFloat(pm[1]); return pct > 0 ? Math.round((tblW * pct) / 100) : null; }
      const ap = cssPx(s);
      return ap && ap > 0 ? tw(ap) : null;
    };
    const widths: (number | null)[] = Array(ncols).fill(null);
    colEls.forEach((col, i) => {
      if (i >= ncols) return;
      const w = parseColW(col.style?.width) ?? parseColW(col.getAttribute("width"));
      if (w && widths[i] === null) widths[i] = w;
    });
    cellsOf.filter((x) => x.cs === 1).forEach((x) => {
      if (widths[x.c] !== null) return;
      const w = parseColW(x.el.style?.width) ?? parseColW(x.el.getAttribute("width"));
      if (w) widths[x.c] = w;
    });
    const known = widths.reduce<number>((s, w) => s + (w ?? 0), 0), unk = widths.filter((w) => w === null).length;
    let grid: number[];
    if (unk === 0 && known > 0 && Math.abs(known - tblW) > Math.max(20, tblW * 0.01) && tblWPctMatch) {
      grid = widths.map((w) => Math.max(120, Math.round(((w ?? 0) * tblW) / known)));
    } else if (unk > 0 && known >= tblW) {
      const targetKnown = Math.max(120 * (ncols - unk), Math.round(tblW * 0.78));
      const scale = known > 0 ? targetKnown / known : 1;
      const fill = Math.max(120, Math.floor((tblW - targetKnown) / unk));
      grid = widths.map((w) => Math.max(120, Math.round(w !== null ? w * scale : fill)));
    } else {
      const fill = unk ? Math.max(120, Math.floor((tblW - known) / unk)) : 0;
      grid = widths.map((w) => Math.max(120, Math.round(w ?? fill)));
    }
    const gridSum = grid.reduce((a, b) => a + b, 0);
    // Table alignment & indent
    const mlRaw = (t.style?.marginLeft || "").trim().toLowerCase();
    const mrRaw = (t.style?.marginRight || "").trim().toLowerCase();
    const tblJc = t.getAttribute("data-tbl-jc") || (mlRaw === "auto" && mrRaw === "auto" ? "center" : mlRaw === "auto" ? "right" : "");
    const tblIndPx = mlRaw !== "auto" ? cssPx(mlRaw) : null;
    const tblIndTw = !tblJc && tblIndPx && tblIndPx > 0 ? tw(tblIndPx) : 0;
    // Table-level borders (CSS inline override > theme > none > default black grid)
    const tSides = (["top", "left", "bottom", "right"] as const).map((s) => [s, parseBorderCssSide(t.style, s)] as const);
    const hasTblInlineBdr = tSides.some(([, b]) => !!b);
    let tblBordersXml: string;
    if (hasTblInlineBdr) {
      const byS = Object.fromEntries(tSides) as Record<"top" | "left" | "bottom" | "right", { val: string; sz?: number; color?: string } | null>;
      const def = none ? { val: "nil" } : { val: "single", sz: 4, color: theme ? theme.line : "8C8C8C" };
      tblBordersXml = `<w:tblBorders>${(["top", "left", "bottom", "right"] as const).map((s) => bdrSideXml(s, byS[s] ?? def)).join("")}${bdrSideXml("insideH", def)}${bdrSideXml("insideV", none || theme ? { val: "nil" } : def)}</w:tblBorders>`;
    } else if (none) {
      tblBordersXml = '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
    } else if (theme) {
      tblBordersXml = `<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${theme.line}"/><w:right w:val="nil"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="${theme.line}"/><w:insideV w:val="nil"/></w:tblBorders>`;
    } else {
      const bcol = cssColor(t.style?.borderColor) ?? "8C8C8C";
      tblBordersXml = `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${bcol}"/>`).join("")}</w:tblBorders>`;
    }
    const tblStyleVal = none || theme || hasTblInlineBdr ? "TableNormal" : "TableGrid";
    const fRow = hasCustomOpts ? (optHdr ? 1 : 0) : (rows.some((tr) => tr.parentElement?.tagName.toLowerCase() === "thead") || !!theme ? 1 : 0);
    const lRow = optTotal ? 1 : 0;
    const fCol = hasCustomOpts ? (optFirst ? 1 : 0) : 0;
    const lCol = optLast ? 1 : 0;
    const noHB = hasCustomOpts ? (optBRows || banded ? 0 : 1) : (banded || (theme && themeKey !== "modern") ? 0 : 1);
    const noVB = optBCols ? 0 : 1;
    const lookHex = ((fRow ? 0x0020 : 0) | (lRow ? 0x0040 : 0) | (fCol ? 0x0080 : 0) | (lCol ? 0x0100 : 0) | (noHB ? 0x0200 : 0) | (noVB ? 0x0400 : 0)).toString(16).toUpperCase().padStart(4, "0");
    const tblWXml = tblWPctMatch
      ? `<w:tblW w:w="${Math.max(250, Math.min(5000, Math.round(parseFloat(tblWPctMatch[1]) * 50)))}" w:type="pct"/>`
      : `<w:tblW w:w="${gridSum}" w:type="dxa"/>`;
    const tblJcXml = tblJc === "center" || tblJc === "right" ? `<w:jc w:val="${tblJc}"/>` : "";
    const tblIndXml = tblIndTw > 0 ? `<w:tblInd w:w="${tblIndTw}" w:type="dxa"/>` : "";
    const tblBg = cssColor(t.style?.backgroundColor);
    const tblShdXml = tblBg ? `<w:shd w:val="clear" w:color="auto" w:fill="${tblBg}"/>` : "";
    const tblMarAttr = parseCssPadding(t.style);
    const cmT = tblMarAttr.t ?? 60, cmL = tblMarAttr.l ?? 120, cmB = tblMarAttr.b ?? 60, cmR = tblMarAttr.r ?? 120;
    const tblLookXml = `<w:tblLook w:val="${lookHex}" w:firstRow="${fRow}" w:lastRow="${lRow}" w:firstColumn="${fCol}" w:lastColumn="${lCol}" w:noHBand="${noHB}" w:noVBand="${noVB}"/>`;
    let x = `<w:tbl><w:tblPr><w:tblStyle w:val="${tblStyleVal}"/>${tblWXml}${tblJcXml}${tblIndXml}${tblBordersXml}${tblShdXml}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${cmT}" w:type="dxa"/><w:left w:w="${cmL}" w:type="dxa"/><w:bottom w:w="${cmB}" w:type="dxa"/><w:right w:w="${cmR}" w:type="dxa"/></w:tblCellMar>${tblLookXml}</w:tblPr><w:tblGrid>${grid.map((g) => `<w:gridCol w:w="${g}"/>`).join("")}</w:tblGrid>`;
    const byPos = new Map<string, (typeof cellsOf)[number]>(); cellsOf.forEach((c) => byPos.set(c.r + ":" + c.c, c));
    // Track tbody row index for CSS nth-child(even) banding parity
    let bodyRowIdx = 0;
    rows.forEach((tr, r) => {
      const parentTag = tr.parentElement?.tagName.toLowerCase() ?? "";
      const trCells = Array.from(tr.children).filter((k) => /^t[dh]$/i.test(k.tagName)) as HTMLElement[];
      const allTh = trCells.length > 0 && trCells.every((k) => k.tagName.toLowerCase() === "th");
      const hdr = parentTag === "thead" || (r === 0 && allTh && !rows.some((rr) => rr.parentElement?.tagName.toLowerCase() === "thead"));
      const isTbody = parentTag === "tbody" || parentTag === "table";
      if (isTbody) bodyRowIdx++;
      const isEvenBodyRow = isTbody && bodyRowIdx % 2 === 0;
      const isOptHdrRow = optHdr && r === 0;
      const isOptTotalRow = optTotal && r === rows.length - 1 && rows.length > 1;
      const hh = cssPx(tr.style?.height);
      const hRule = tr.getAttribute("data-hrule") === "exact" ? "exact" : "atLeast";
      const trBg = cssColor(tr.style?.backgroundColor);
      x += `<w:tr><w:trPr>${tr.style?.breakInside === "avoid" || tr.style?.pageBreakInside === "avoid" ? "<w:cantSplit/>" : ""}${hh ? `<w:trHeight w:val="${tw(hh)}" w:hRule="${hRule}"/>` : ""}${hdr ? "<w:tblHeader/>" : ""}</w:trPr>`;
      let c = 0;
      while (c < ncols) {
        const cell = byPos.get(r + ":" + c);
        if (cell) {
          const el = cell.el, w = grid.slice(c, c + cell.cs).reduce((a, b) => a + b, 0);
          const th = el.tagName.toLowerCase() === "th";
          const isFirstCol = c === 0;
          const isLastCol = c + cell.cs === ncols;
          const cellBgInline = cssColor(el.style?.backgroundColor);
          let bg = cellBgInline ?? trBg;
          if (!bg) {
            if (isOptHdrRow) bg = theme ? theme.hdrBg : "E9EFF7";
            else if (isOptTotalRow) bg = "F5F5F5";
            else if (th && !none) bg = theme ? theme.hdrBg : "E8E8E8";
            else if (optBRows && isEvenBodyRow) bg = theme ? theme.band : "F3F6FA";
            else if (banded && isEvenBodyRow) bg = "F3F6FA";
            else if (theme && themeKey !== "modern" && isEvenBodyRow) bg = theme.band;
            else if (optBCols && c % 2 === 1) bg = "F1F5F9";
          }
          const va = el.style?.verticalAlign;
          const sideOverrides: Partial<Record<"top" | "left" | "bottom" | "right", { val: string; sz?: number; color?: string }>> = {};
          (["top", "left", "bottom", "right"] as const).forEach((side) => {
            const parsed = parseBorderCssSide(el.style, side);
            if (parsed) sideOverrides[side] = parsed;
          });
          if (isOptHdrRow && !sideOverrides.bottom) {
            sideOverrides.bottom = { val: "single", sz: 12, color: theme ? theme.hdrBdr : "0F4761" };
          } else if (theme && (th || isOptHdrRow) && !sideOverrides.bottom) {
            sideOverrides.bottom = { val: "single", sz: 6, color: theme.hdrBdr };
          }
          if (isOptTotalRow && !sideOverrides.top) {
            sideOverrides.top = { val: "single", sz: 16, color: "444444" };
          }
          const tcBdrParts = (["top", "left", "bottom", "right"] as const).filter((s) => sideOverrides[s]).map((s) => bdrSideXml(s, sideOverrides[s]!)).join("");
          const tcBdr = tcBdrParts ? `<w:tcBorders>${tcBdrParts}</w:tcBorders>` : "";
          const pad = parseCssPadding(el.style);
          const hasPad = pad.t !== undefined || pad.r !== undefined || pad.b !== undefined || pad.l !== undefined;
          const tcMar = hasPad ? `<w:tcMar>${pad.t !== undefined ? `<w:top w:w="${pad.t}" w:type="dxa"/>` : ""}${pad.l !== undefined ? `<w:left w:w="${pad.l}" w:type="dxa"/>` : ""}${pad.b !== undefined ? `<w:bottom w:w="${pad.b}" w:type="dxa"/>` : ""}${pad.r !== undefined ? `<w:right w:w="${pad.r}" w:type="dxa"/>` : ""}</w:tcMar>` : "";
          let tcPr = `<w:tcW w:w="${w}" w:type="dxa"/>${cell.cs > 1 ? `<w:gridSpan w:val="${cell.cs}"/>` : ""}${cell.rs > 1 ? '<w:vMerge w:val="restart"/>' : ""}${tcBdr}${bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>` : ""}${tcMar}${va === "middle" || va === "bottom" ? `<w:vAlign w:val="${va === "middle" ? "center" : "bottom"}"/>` : ""}`;
          const darkHdr = !!theme && (th || isOptHdrRow) && !cellBgInline && !trBg;
          const forceBold = th || isOptHdrRow || isOptTotalRow || (optFirst && isFirstCol) || (optLast && isLastCol);
          const base: PInfo = { rpr: { ...(forceBold ? { b: true } : {}), ...(darkHdr ? { color: theme!.hdrColor } : {}) }, after: 0, line: 240, lineRule: "auto" };
          const tblFormula = (el.getAttribute("data-tbl-formula") || "").trim();
          let body: string;
          if (tblFormula && tblFormula.startsWith("=")) {
            const cachedVal = (el.textContent || "").trim();
            const cellPInfo = pFromEl(el, base);
            const rpr = rprXml(cellPInfo.rpr);
            stats.fields = (stats.fields ?? 0) + 1;
            body = `<w:p>${pXml(cellPInfo)}<w:r>${rpr}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rpr}<w:instrText xml:space="preserve"> ${esc(tblFormula)} </w:instrText></w:r><w:r>${rpr}<w:fldChar w:fldCharType="separate"/></w:r>${runText(cachedVal, cellPInfo.rpr, {})}<w:r>${rpr}<w:fldChar w:fldCharType="end"/></w:r></w:p>`;
          } else {
            body = blocks(el, pFromEl(el, base));
          }
          if (!body) body = "<w:p>" + pXml({ rpr: {}, after: 0 }) + "</w:p>";
          x += `<w:tc><w:tcPr>${tcPr}</w:tcPr>${body}</w:tc>`;
          c += cell.cs;
        } else {
          // covered by a rowspan from above → vMerge continuation
          let owner: (typeof cellsOf)[number] | undefined;
          for (const k of cellsOf) if (k.c <= c && c < k.c + k.cs && k.r < r && r < k.r + k.rs) owner = k;
          if (owner) { const w = grid.slice(owner.c, owner.c + owner.cs).reduce((a, b) => a + b, 0); x += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${owner.cs > 1 ? `<w:gridSpan w:val="${owner.cs}"/>` : ""}<w:vMerge/></w:tcPr><w:p/></w:tc>`; c += owner.cs; }
          else { x += `<w:tc><w:tcPr><w:tcW w:w="${grid[c]}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`; c++; }
        }
      }
      x += "</w:tr>";
    });
    return x + "</w:tbl>" + (needsTrailingP ? "<w:p><w:pPr><w:spacing w:after=\"0\" w:line=\"240\" w:lineRule=\"auto\"/></w:pPr></w:p>" : "");
  };

  /* ---- assemble ---- */
  const hasHF = (s?: string) => !!(s && (s.replace(/<[^>]*>|&nbsp;|\s/g, "") || /data-field|<img\b|<table\b/i.test(s)));
  const fv: FieldValues = o.fieldValues ?? { page: 1, numpages: 1, section: 1, sectionpages: 1, filename: o.title ?? "", title: o.title ?? "", author: o.props?.author ?? "", subject: o.props?.subject ?? "", keywords: o.props?.keywords ?? "", comments: o.props?.comments ?? "" };
  let hdrSeq = 1;
  let ftrSeq = 1;
  const wmActive = !!(o.watermark && o.watermark.kind !== "none" && ((o.watermark.kind === "text" && o.watermark.text) || (o.watermark.kind === "image" && o.watermark.image)));
  let wmImgPath: string | null = null;
  let wmImgExt = "png";
  if (wmActive && o.watermark?.kind === "image" && o.watermark.image) {
    const d = dataUrl(o.watermark.image);
    if (d && d.ext !== "svg") {
      wmImgExt = d.ext;
      const nWm = ++media;
      wmImgPath = `media/watermark${nWm}.${d.ext}`;
      pkg.addFile("word/" + wmImgPath, d.bytes);
      defaults.add(d.ext);
    }
  }
  const emitHFPart = (kind: "header" | "footer", variant: "default" | "first" | "even", html: string, withWatermark = false): string => {
    const seq = kind === "header" ? hdrSeq++ : ftrSeq++;
    const part = `${kind}${seq}.xml`;
    const { xml, fields } = hfHtmlToOoxml(html, fv);
    stats.fields = (stats.fields ?? 0) + fields;
    let wmXml = "";
    let vmlNs = "";
    if (withWatermark && kind === "header" && wmActive && o.watermark) {
      let wmRel: string | undefined;
      if (o.watermark.kind === "image" && wmImgPath) {
        wmRel = "rIdWm1";
        pkg.addFile(`word/_rels/${part}.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="${wmRel}" Type="${RT}image" Target="${esc(wmImgPath)}"/></Relationships>`);
        defaults.add(wmImgExt);
      }
      wmXml = buildWatermarkParagraph(o.watermark, wmRel, Math.round(textW / 20), Math.round(((o.orientation === "landscape" ? (o.pageTwips?.[0] ?? 11906) : (o.pageTwips?.[1] ?? 16838)) - o.margins.top - o.margins.bottom) / 20));
      if (wmXml) vmlNs = ` xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"`;
    }
    pkg.addFile("word/" + part, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:${kind === "header" ? "hdr" : "ftr"} xmlns:w="${NSW.w}" xmlns:r="${NSW.r}"${vmlNs}>${wmXml}${xml || "<w:p/>"}</w:${kind === "header" ? "hdr" : "ftr"}>`);
    pkg.addContentType("/word/" + part, `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml`);
    return `<w:${kind}Reference w:type="${variant}" r:id="${pkg.addRel(kind, part)}"/>`;
  };
  const buildSectPrXml = (sp: Record<string, any>, hfXml: string, extraPrefix: string, breakType?: string): string => {
    const [pwDef, phDef] = o.pageTwips ?? [11906, 16838];
    const pwS = sp.w ? Math.round(sp.w * TWIPS_PER_CM) : pwDef;
    const phS = sp.h ? Math.round(sp.h * TWIPS_PER_CM) : phDef;
    const landS = sp.landscape !== undefined ? !!sp.landscape : o.orientation === "landscape";
    const wFinal = sp.w && sp.h ? pwS : landS ? phS : pwS;
    const hFinal = sp.w && sp.h ? phS : landS ? pwS : phS;
    const m = sp.margins
      ? { top: Math.round((sp.margins.t ?? 2) * TWIPS_PER_CM), right: Math.round((sp.margins.r ?? 2) * TWIPS_PER_CM), bottom: Math.round((sp.margins.b ?? 2) * TWIPS_PER_CM), left: Math.round((sp.margins.l ?? 2) * TWIPS_PER_CM) }
      : o.margins;
    const gutTw = Math.round(((sp.gutter ?? o.gutter ?? 0) as number) * TWIPS_PER_CM);
    const hdrDistCm = sp.headerDistCm ?? o.headerDistCm;
    const ftrDistCm = sp.footerDistCm ?? o.footerDistCm;
    const hdrTw = hdrDistCm !== undefined && Number.isFinite(+hdrDistCm) ? Math.max(0, Math.round(+hdrDistCm * TWIPS_PER_CM)) : 708;
    const ftrTw = ftrDistCm !== undefined && Number.isFinite(+ftrDistCm) ? Math.max(0, Math.round(+ftrDistCm * TWIPS_PER_CM)) : 708;
    const hasBorders = sp.borders !== undefined ? !!sp.borders : !!o.borders;
    const bCfg = (sp.pageBorderCfg ?? o.pageBorderCfg) as import("./types").PageBorderConfig | undefined;
    let bdrXml = "";
    if (hasBorders || bCfg) {
      const col = (bCfg?.color || "#000000").replace("#", "").toUpperCase();
      const sz = Math.max(2, Math.round((bCfg?.widthPt ?? 1) * 8));
      const space = Math.max(0, Math.round(bCfg?.spacePt ?? 24));
      const style = bCfg?.style ?? "single";
      const sides = bCfg?.sides ?? { t: true, r: true, b: true, l: true };
      const disp = bCfg?.firstOnly ? ' w:display="firstPage"' : "";
      const mk = (s: string, on: boolean) => `<w:${s} w:val="${on ? style : "none"}"${on ? ` w:sz="${sz}" w:space="${space}" w:color="${col}"` : ""}/>`;
      bdrXml = `<w:pgBorders w:offsetFrom="page"${disp}>${mk("top", sides.t)}${mk("left", sides.l)}${mk("bottom", sides.b)}${mk("right", sides.r)}</w:pgBorders>`;
    }
    const hasLN = sp.lineNumbers !== undefined ? !!sp.lineNumbers : !!o.lineNumbers;
    const lnRestart = sp.lineNumRestart ?? o.lineNumRestart ?? "continuous";
    const lnCountBy = Math.max(1, Math.round(sp.lineNumCountBy ?? o.lineNumCountBy ?? 1));
    const lnDistTw = sp.lineNumDistCm ?? o.lineNumDistCm ? Math.round(((sp.lineNumDistCm ?? o.lineNumDistCm) as number) * TWIPS_PER_CM) : 0;
    const lnXml = hasLN ? `<w:lnNumType w:countBy="${lnCountBy}" w:restart="${lnRestart}"${lnDistTw ? ` w:distance="${lnDistTw}"` : ""}/>` : "";
    const pgNumStart = sp.pageNumStart ?? o.pageNumStart;
    const pnXml = pgNumStart !== undefined && pgNumStart !== null && Number.isFinite(+pgNumStart) ? `<w:pgNumType w:start="${Math.max(0, Math.round(+pgNumStart))}"/>` : "";
    const colsN = Math.max(1, Math.min(12, Math.round((sp.columns ?? o.columns ?? 1) as number)));
    const colSpTw = Math.round(((sp.colSpacingCm ?? o.colSpacingCm ?? 1.0) as number) * TWIPS_PER_CM);
    const colSep = sp.colSep !== undefined ? !!sp.colSep : !!o.colSep;
    const colWidths = (sp.colWidthsCm ?? o.colWidthsCm) as number[] | undefined;
    let colsXml = "";
    if (colsN > 1) {
      if (colWidths && colWidths.length === colsN) {
        colsXml = `<w:cols w:num="${colsN}" w:space="${colSpTw}" w:equalWidth="0"${colSep ? ' w:sep="1"' : ""}>${colWidths.map((cw) => `<w:col w:w="${Math.max(300, Math.round(cw * TWIPS_PER_CM))}" w:space="${colSpTw}"/>`).join("")}</w:cols>`;
      } else {
        colsXml = `<w:cols w:num="${colsN}" w:space="${colSpTw}"${colSep ? ' w:sep="1"' : ""}/>`;
      }
    } else {
      colsXml = `<w:cols w:space="708"/>`;
    }
    const titlePgXml = sp.titlePg || (!breakType && (o.titlePg || hasHF(o.headerFirst) || hasHF(o.footerFirst))) ? "<w:titlePg/>" : "";
    const typeXml = breakType ? `<w:type w:val="${breakType}"/>` : "";
    // Schema order: headerReference/footerReference, footnotePr, endnotePr, type, pgSz, pgMar, pgBorders, lnNumType, pgNumType, cols, titlePg, docGrid
    return `<w:sectPr>${hfXml}${extraPrefix}${typeXml}<w:pgSz w:w="${wFinal}" w:h="${hFinal}"${landS ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="${m.top}" w:right="${m.right}" w:bottom="${m.bottom}" w:left="${m.left}" w:header="${hdrTw}" w:footer="${ftrTw}" w:gutter="${gutTw}"/>${bdrXml}${lnXml}${pnXml}${colsXml}${titlePgXml}<w:docGrid w:linePitch="360"/></w:sectPr>`;
  };

  let body = blocks(root, { rpr: {} });
  if (!body) body = "<w:p/>";
  let hf = "";
  const wantWm = wmActive && (o.watermark?.kind === "text" || !!wmImgPath);
  if (hasHF(o.header) || wantWm) hf += emitHFPart("header", "default", o.header || "", wantWm);
  if (hasHF(o.footer)) hf += emitHFPart("footer", "default", o.footer!);
  if (hasHF(o.headerFirst)) hf += emitHFPart("header", "first", o.headerFirst!, wantWm);
  if (hasHF(o.footerFirst)) hf += emitHFPart("footer", "first", o.footerFirst!);
  if (hasHF(o.headerEven)) hf += emitHFPart("header", "even", o.headerEven!, wantWm);
  if (hasHF(o.footerEven)) hf += emitHFPart("footer", "even", o.footerEven!);
  let settingsNotes = "";
  const evenOddXml = o.evenAndOddHeaders || hasHF(o.headerEven) || hasHF(o.footerEven) ? "<w:evenAndOddHeaders/>" : "";
  const mirrorXml = o.mirrorMargins ? "<w:mirrorMargins/>" : "";
  for (const k of ["fn", "en"] as NoteKind[]) {
    if (!noteOut[k].length) continue;
    const tag = k === "fn" ? "footnote" : "endnote";
    const sep = (type: string, id: number, inner: string) => `<w:${tag} w:type="${type}" w:id="${id}"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:${inner}/></w:r></w:p></w:${tag}>`;
    pkg.addFile(`word/${tag}s.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:${tag}s xmlns:w="${NSW.w}" xmlns:r="${NSW.r}">${sep("separator", -1, "separator")}${sep("continuationSeparator", 0, "continuationSeparator")}${noteOut[k].join("")}</w:${tag}s>`);
    pkg.addContentType(`/word/${tag}s.xml`, `application/vnd.openxmlformats-officedocument.wordprocessingml.${tag}s+xml`);
    pkg.addRel(`${tag}s`, `${tag}s.xml`);
    settingsNotes += `<w:${tag}Pr><w:${tag} w:id="-1"/><w:${tag} w:id="0"/></w:${tag}Pr>`;
  }
  const allCm = [...cmOut.values()].flat();
  if (allCm.length) {
    pkg.addFile("word/comments.xml", commentsXml(allCm)); pkg.addContentType("/word/comments.xml", CT_COMMENTS); pkg.addRel(REL_COMMENTS, "comments.xml");
    pkg.addFile("word/commentsExtended.xml", commentsExtendedXml(allCm)); pkg.addContentType("/word/commentsExtended.xml", CT_COMMENTS_EXT); pkg.addRel(REL_COMMENTS_EXT, "commentsExtended.xml");
  }
  const enPr = noteOut.en.length ? '<w:endnotePr><w:numFmt w:val="lowerRoman"/></w:endnotePr>' : "";
  const bg = /^#?[0-9a-f]{6}$/i.test(o.bgColor ?? "") && !/^#?ffffff$/i.test(o.bgColor!) ? o.bgColor!.replace("#", "").toUpperCase() : "";
  const sect = buildSectPrXml({}, hf, enPr);
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="${NSW.w}" xmlns:r="${NSW.r}" xmlns:wp="${NSW.wp}" xmlns:a="${NSW.a}" xmlns:pic="${NSW.pic}" xmlns:c="${NS_C}" xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:wps="${NSX.wps}" xmlns:wpg="${NSX.wpg}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:m="${NS_M}" xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">${bg ? `<w:background w:color="${bg}"/>` : ""}<w:body>${body}${sect}</w:body></w:document>`;

  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const props: DocProps = { ...emptyProps(), ...(o.props ?? {}), title: o.props?.title || o.title || "" };
  const customXmlStr = customXml(props);
  const rootExtra: string[] = [];
  if (customXmlStr) {
    pkg.addContentType("/docProps/custom.xml", "application/vnd.openxmlformats-officedocument.custom-properties+xml");
    rootExtra.push(`<Relationship Id="rId4" Type="${RT}custom-properties" Target="docProps/custom.xml"/>`);
  }
  const RESERVED = new Set(["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/document.xml", "word/styles.xml", "word/numbering.xml", "word/settings.xml", "word/fontTable.xml", "docProps/core.xml", "docProps/app.xml", ...(customXmlStr ? ["docProps/custom.xml"] : [])]);
  const keptSkipped: string[] = [];
  const suppressKept = new Set<string>();
  if (o.clearSourceComments && !allCm.length && o.kept) {
    for (const p of o.kept.parts) {
      if (/^word\/(?:_rels\/)?comments[^/]*\.(?:xml|rels)$/i.test(p.path)) suppressKept.add(p.path);
    }
  }
  keptWritten = applyKept(o.kept, {
    has: (p) => RESERVED.has(p) || fileMap.has(p),
    addFile: (p, d) => pkg.addFile(p, d),
    addContentType: (part, type) => pkg.addContentType(part, type),
    addDocRel: (type, target) => { pkg.addRel(type, target); },
    addRootRel: (type, target) => rootExtra.push(`<Relationship Id="rIdK${rootExtra.length + 1}" Type="${type}" Target="${esc(target)}"/>`),
  }, o.kept ? closureOf(o.kept, opaqueDirect) : undefined, keptSkipped, suppressKept);
  const rid = (type: string, target: string) => pkg.addRel(type, target);
  const hasTheme = files.some(([p]) => /^word\/theme\/theme\d*\.xml$/i.test(p)) || rels.some((r) => /\/theme"/.test(r));
  if (!hasTheme) {
    const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="${NSW.a}" name="AuraWord Office">
  <a:themeElements>
    <a:clrScheme name="Office 2024">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="0E2841"/></a:dk2>
      <a:lt2><a:srgbClr val="E8E8E8"/></a:lt2>
      <a:accent1><a:srgbClr val="156082"/></a:accent1>
      <a:accent2><a:srgbClr val="E97132"/></a:accent2>
      <a:accent3><a:srgbClr val="196B24"/></a:accent3>
      <a:accent4><a:srgbClr val="0F9ED5"/></a:accent4>
      <a:accent5><a:srgbClr val="A02B93"/></a:accent5>
      <a:accent6><a:srgbClr val="4EA72E"/></a:accent6>
      <a:hlink><a:srgbClr val="467886"/></a:hlink>
      <a:folHlink><a:srgbClr val="96607D"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Aptos Display"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Aptos"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:lumMod val="110000"/><a:satMod val="105000"/><a:tint val="67000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="103000"/><a:tint val="73000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="109000"/><a:tint val="81000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>
        <a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:satMod val="103000"/><a:lumMod val="102000"/><a:tint val="94000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:satMod val="110000"/><a:lumMod val="100000"/><a:shade val="100000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="99000"/><a:satMod val="120000"/><a:shade val="78000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>
      </a:fillStyleLst>
      <a:lnStyleLst>
        <a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>
        <a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>
        <a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>
      </a:lnStyleLst>
      <a:effectStyleLst>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>
        <a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="35000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle>
      </a:effectStyleLst>
      <a:bgFillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/><a:satMod val="170000"/></a:schemeClr></a:solidFill>
        <a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="93000"/><a:satMod val="150000"/><a:shade val="98000"/><a:lumMod val="102000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:tint val="98000"/><a:satMod val="130000"/><a:shade val="90000"/><a:lumMod val="103000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="63000"/><a:satMod val="120000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>
      </a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
  <a:objectDefaults/>
  <a:extraClrSchemeLst/>
</a:theme>`;
    pkg.addFile("word/theme/theme1.xml", themeXml);
    pkg.addContentType("/word/theme/theme1.xml", "application/vnd.openxmlformats-officedocument.theme+xml");
    rid("theme", "theme/theme1.xml");
  }
  // Cross-platform font substitution table (ECMA-376 word/fontTable.xml)
  const usedFonts = collectDocumentFonts(root, o.watermark?.font ? [o.watermark.font] : []);
  const fontTableXml = buildFontTableXml(usedFonts);
  pkg.addFile("word/fontTable.xml", fontTableXml);
  pkg.addContentType("/word/fontTable.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml");
  rid("fontTable", "fontTable.xml");

  rid("styles", "styles.xml"); rid("numbering", "numbering.xml"); rid("settings", "settings.xml");
  // Ensure core Overrides are never duplicated and drop Overrides that duplicate a Default extension Content-Type
  const defaultCtFor = (ext: string) => (ext === "jpg" ? "image/jpeg" : ext === "svg" ? "image/svg+xml" : "image/" + ext);
  const defaultEntries = [...defaults].map((e) => [e.toLowerCase(), defaultCtFor(e.toLowerCase())] as const);
  const defaultLookup = new Map<string, string>(defaultEntries);
  defaultLookup.set("rels", "application/vnd.openxmlformats-package.relationships+xml");
  defaultLookup.set("xml", "application/xml");
  const coreOverrides: [string, string][] = [
    ["/word/document.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"],
    ["/word/styles.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"],
    ["/word/numbering.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"],
    ["/word/settings.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"],
    ["/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"],
    ["/docProps/app.xml", "application/vnd.openxmlformats-officedocument.extended-properties+xml"],
  ];
  for (const [pn, ct] of coreOverrides) ctMap.set(pn, ct);
  const overrideXml = [...ctMap.entries()]
    .filter(([pn, ct]) => {
      const ext = pn.includes(".") ? pn.split(".").pop()!.toLowerCase() : "";
      if (defaultLookup.get(ext) === ct) return false;
      return true;
    })
    .map(([pn, ct]) => `<Override PartName="${pn}" ContentType="${ct}"/>`)
    .join("");
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${defaultEntries.map(([e, ct]) => `<Default Extension="${e}" ContentType="${ct}"/>`).join("")}${overrideXml}</Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RT}officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${RT}extended-properties" Target="docProps/app.xml"/>${rootExtra.join("")}</Relationships>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`);
  zip.file("word/document.xml", docXml);
  zip.file("word/styles.xml", mergeStylesXml(o.kept?.sourceStylesXml, buildStylesXml(o.docLang)));
  zip.file("word/numbering.xml", num.xml());
  const trackXml = o.trackRevisions ? "<w:trackRevisions/>" : "";
  // Strict ECMA-376 CT_Settings order: displayBackgroundShape -> mirrorMargins -> trackRevisions -> defaultTabStop -> evenAndOddHeaders -> characterSpacingControl -> footnotePr -> endnotePr -> compat
  const fallbackSettings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="${NSW.w}">${bg ? "<w:displayBackgroundShape/>" : ""}${mirrorXml}${trackXml}<w:defaultTabStop w:val="720"/>${evenOddXml}<w:characterSpacingControl w:val="doNotCompress"/>${settingsNotes}<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  zip.file("word/settings.xml", mergeSettingsXml(o.kept?.sourceSettingsXml, { bg: !!bg, evenOdd: !!evenOddXml, settingsNotes: settingsNotes + mirrorXml + trackXml, fallbackXml: fallbackSettings }));
  zip.file("docProps/core.xml", coreXml(props, now));
  zip.file("docProps/app.xml", appXml(props, o.appStats));
  if (customXmlStr) zip.file("docProps/custom.xml", customXmlStr);
  for (const [p, d] of files) zip.file(p, d);
  // Pre-download OPC integrity self-check: refuse to emit a broken package
  const check = await validateDocxPackage(zip);
  if (!check.ok) {
    throw new Error("Проверка целостности пакета не пройдена: " + check.errors.slice(0, 4).join("; "));
  }
  const data = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  stats.keptParts = keptWritten.filter((p) => !p.endsWith(".rels")).length;
  if (keptSkipped.length) stats.keptCollisions = keptSkipped.length;
  const gone = new Set<string>(suppressKept);
  if (o.kept) { const used = closureOf(o.kept, opaqueDirect); for (const p of o.kept.parts) if (p.opaqueOnly && !used.has(p.path)) gone.add(p.path); }
  const ledger = await buildLedger(o.kept?.sourceParts, zip, gone);
  stats.ledgerLost = ledger.filter((e) => e.status === "LOST" && e.note !== USER_DELETED).length;
  return { data, stats, ledger };
}
