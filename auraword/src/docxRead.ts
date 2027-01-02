/* Native WordprocessingML reader: document.xml (+styles, numbering, rels, media) → editor HTML.
 * Handles files written by AuraWord and by Microsoft Word (direct formatting, paragraph/character styles, lists, tables, images,
 * hyperlinks, tracked changes, page setup, header/footer text). Features that are not mapped are counted in `stats.unsupported`. */
import JSZip from "jszip";
import { NSW } from "./docxWrite";
import { shapeFromDrawing } from "./shapes/ooxml";
import { fromOMML, toLatex, ommlLossless } from "./math/math";
import { eqSpanFromAst } from "./math/equation";
import { hfOoxmlToHtml, parseBodyFieldInstr } from "./fields";
import { readProps, type DocProps } from "./docProps";
import { captureDrawing } from "./drawingKeep";
import { parseChartXml, renderChartSvg, type ChartData } from "./chartOoxml";

export interface PartRelsBundle {
  xml: string;
  media: { relId: string; target: string; type: string; ext: string; ct: string; b64: string }[];
}
export interface ReadHooks {
  smartArt?: (
    frag: string,
    read: (relId: string) => Promise<string | undefined>,
    readPartRel?: (ownerRelId: string, relId: string) => Promise<string | undefined>,
    customModelB64?: string,
    themeXml?: string,
    readPartRels?: (ownerRelId: string, relId: string) => Promise<PartRelsBundle | undefined>,
  ) => Promise<string | null>;
}
export interface ReadResult {
  html: string;
  page?: {
    columns?: number;
    colWidthsCm?: number[];
    colSpacingCm?: number;
    colSep?: boolean;
    color?: string;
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
    landscape: boolean;
    margins?: { t: number; r: number; b: number; l: number };
    w?: number;
    h?: number;
    titlePg?: boolean;
    evenOddHeaders?: boolean;
  };
  /** header / footer as editor HTML (Word fields become data-field spans) */
  header?: string; footer?: string;
  headerFirst?: string; footerFirst?: string;
  headerEven?: string; footerEven?: string;
  sectionsCount?: number;
  props?: Partial<DocProps>;
  /** parts AuraWord does not model: carried through on save (kept) / reported to the user (kept.lost) */
  kept?: KeptPackage;
  /** word/comments.xml (+commentsExtended) → the editor's comment list; anchors are <span class="cm" data-cid> in `html` */
  comments?: Comment[];
  stats: { paragraphs: number; tables: number; images: number; lists: number; unsupported: number; smartart: number; shapes: number; equations: number; opaque?: number };
}
import { collectKept, type KeptPackage, type OpaqueObject, type OpaqueRel } from "./opcKeep";
import { readComments, type ReadComments } from "./comments";
import { TWIPS_PER_CM, type Comment } from "./types";
const W = NSW.w;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");
const kids = (e: Element | null | undefined, n: string) => (e ? Array.from(e.children).filter((c) => c.localName === n) : []);
const kid = (e: Element | null | undefined, n: string) => kids(e, n)[0] as Element | undefined;
const wa = (e: Element | null | undefined, n: string) => (e ? e.getAttributeNS(W, n) ?? e.getAttribute("w:" + n) : null) ?? null;
const onOff = (e: Element | undefined) => !!e && !["0", "false", "off"].includes((wa(e, "val") ?? "true").toLowerCase());
const HLX: Record<string, string> = { yellow: "#ffff00", green: "#00ff00", cyan: "#00ffff", magenta: "#ff00ff", blue: "#0000ff", red: "#ff0000", darkBlue: "#000080", darkCyan: "#008080", darkGreen: "#008000", darkMagenta: "#800080", darkRed: "#800000", darkYellow: "#808000", darkGray: "#808080", lightGray: "#c0c0c0", black: "#000000", white: "#ffffff" };
const isHex6 = (v: string | null | undefined): v is string => !!v && /^[0-9a-fA-F]{6}$/.test(v);
const THEME_MAP_WML: Record<string, string> = {
  dark1: "dk1", light1: "lt1", dark2: "dk2", light2: "lt2",
  text1: "dk1", background1: "lt1", text2: "dk2", background2: "lt2",
  hyperlink: "hlink", followedHyperlink: "folHlink",
};
function parseWmlThemeColors(themeXml: string | undefined, parseFn: (x: string) => Document): Record<string, string> {
  const map: Record<string, string> = {
    dk1: "#000000", lt1: "#ffffff", dk2: "#0e2841", lt2: "#e8e8e8",
    accent1: "#156082", accent2: "#e97132", accent3: "#196b24",
    accent4: "#0f9ed5", accent5: "#a02b93", accent6: "#4ea72e",
    hlink: "#467886", folHlink: "#96607d",
  };
  if (!themeXml) return map;
  try {
    const td = parseFn(themeXml);
    const scheme = td.getElementsByTagNameNS("*", "clrScheme")[0];
    if (!scheme) return map;
    for (const ch of Array.from(scheme.children)) {
      const srgb = kid(ch, "srgbClr")?.getAttribute("val");
      const sys = kid(ch, "sysClr")?.getAttribute("lastClr");
      if (isHex6(srgb)) map[ch.localName] = "#" + srgb.toLowerCase();
      else if (isHex6(sys)) map[ch.localName] = "#" + sys.toLowerCase();
    }
  } catch { /* keep defaults */ }
  return map;
}
function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const c = (i: number) => Math.max(0, Math.min(255, Math.round(a[i] * (1 - t) + b[i] * t))).toString(16).padStart(2, "0");
  return `#${c(0)}${c(1)}${c(2)}`;
}
function hexToRgbW(h: string): [number, number, number] {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function applyWmlTintShade(hex: string, tint?: string | null, shade?: string | null): string {
  let rgb = hexToRgbW(hex);
  if (tint && /^[0-9a-fA-F]{1,2}$/.test(tint)) {
    const tVal = parseInt(tint, 16) / 255;
    rgb = hexToRgbW(mixRgb([255, 255, 255], rgb, tVal));
  }
  if (shade && /^[0-9a-fA-F]{1,2}$/.test(shade)) {
    const sVal = parseInt(shade, 16) / 255;
    rgb = hexToRgbW(mixRgb([0, 0, 0], rgb, sVal));
  }
  return "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
}
function resolveWmlColor(el: Element | undefined, valAttr: string, themeAttr: string, tintAttr: string, shadeAttr: string, theme: Record<string, string>): string | undefined {
  if (!el) return undefined;
  const raw = wa(el, valAttr);
  if (raw && raw.toLowerCase() !== "auto" && isHex6(raw)) return "#" + raw.toLowerCase();
  const th = wa(el, themeAttr);
  if (th && th.toLowerCase() !== "none") {
    const key = THEME_MAP_WML[th] ?? th;
    const base = theme[key];
    if (base) return applyWmlTintShade(base, wa(el, tintAttr), wa(el, shadeAttr));
  }
  return undefined;
}
function resolveWmlShd(shd: Element | undefined, theme: Record<string, string>): string | undefined {
  if (!shd) return undefined;
  const val = (wa(shd, "val") ?? "clear").toLowerCase();
  if (val === "nil") return undefined;
  const fill = resolveWmlColor(shd, "fill", "themeFill", "themeFillTint", "themeFillShade", theme);
  const fg = resolveWmlColor(shd, "color", "themeColor", "themeTint", "themeShade", theme);
  if (val === "solid") return fg ?? fill;
  const pct = /^pct(\d+)$/.exec(val);
  if (pct && fg) {
    const f = Math.max(0, Math.min(1, parseInt(pct[1], 10) / 100));
    const base = fill ? hexToRgbW(fill) : ([255, 255, 255] as [number, number, number]);
    return mixRgb(base, hexToRgbW(fg), f);
  }
  return fill;
}
const BDR_CSS: Record<string, string> = {
  single: "solid", thick: "solid", hair: "solid",
  dashed: "dashed", dash: "dashed", dashSmallGap: "dashed", dotDash: "dashed", dotDotDash: "dashed",
  dotted: "dotted",
  double: "double", triple: "double", thinThickSmallGap: "double", thickThinSmallGap: "double",
  thinThickMediumGap: "double", thickThinMediumGap: "double",
  threeDEmboss: "ridge", threeDEngrave: "groove", outset: "outset", inset: "inset",
};
type BdrSide = { none: boolean; css: string; val: string; sz: number; color: string };
function parseWmlBorderEl(e: Element | undefined, theme: Record<string, string>): BdrSide | null {
  if (!e) return null;
  const v = (wa(e, "val") ?? "").trim();
  if (!v || v === "nil" || v === "none") return { none: true, css: "none", val: "nil", sz: 0, color: "" };
  const sz = parseInt(wa(e, "sz") ?? "4", 10);
  const safeSz = Number.isFinite(sz) && sz > 0 ? sz : 4;
  const pt = Math.max(0.5, Math.round((safeSz / 8) * 100) / 100);
  const col = resolveWmlColor(e, "color", "themeColor", "themeTint", "themeShade", theme) ?? "#000000";
  const st = BDR_CSS[v] ?? "solid";
  return { none: false, css: `${pt}pt ${st} ${col}`, val: v, sz: safeSz, color: col };
}
const safeHref = (url: string): string => {
  // eslint-disable-next-line no-control-regex
  const s = url.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!s) return "";
  if (s.startsWith("#")) return s;
  if (/^(https?:|mailto:|tel:)/i.test(s)) return s;
  // Block dangerous or OS-executable schemes; allow only schemeless relative paths
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return "";
  return s;
};

interface RP { b?: boolean; i?: boolean; u?: boolean; ul?: string; ulc?: string; dstrike?: boolean; pos?: number; fx?: string[]; strike?: boolean; sup?: boolean; sub?: boolean; color?: string; bg?: string; font?: string; pt?: number; spc?: number; scale?: number; kern?: number; caps?: boolean; smallCaps?: boolean; vanish?: boolean }
interface PP { jc?: string; indL?: number; indR?: number; first?: number; hanging?: number; before?: number; after?: number; line?: number; lineRule?: string; bidi?: boolean; noWidow?: boolean; ctxSpace?: boolean; supLn?: boolean; noHyph?: boolean; outlineLvl?: number; tabsJson?: string; shd?: string; box?: string; bottom?: string; bd?: string[]; pageBreakBefore?: boolean; keepLines?: boolean; keepNext?: boolean }
function rpOf(r: Element | undefined, theme: Record<string, string> = {}): RP {
  const o: RP = {};
  if (!r) return o;
  const b = kid(r, "b"); if (b) o.b = onOff(b);
  const i = kid(r, "i"); if (i) o.i = onOff(i);
  const u = kid(r, "u"); if (u) { const uv = wa(u, "val") ?? "single"; o.u = uv !== "none"; if (o.u && uv !== "single") o.ul = uv; const uc = resolveWmlColor(u, "color", "themeColor", "themeTint", "themeShade", theme); if (o.u && uc) o.ulc = uc; }
  const s = kid(r, "strike") ?? kid(r, "dstrike"); if (s) o.strike = onOff(s);
  if (kid(r, "dstrike") && onOff(kid(r, "dstrike"))) o.dstrike = true;
  const fx = ["outline", "shadow", "emboss", "imprint"].filter((f) => kid(r, f) && onOff(kid(r, f))); if (fx.length) o.fx = fx;
  const pos = wa(kid(r, "position"), "val"); if (pos && +pos) o.pos = +pos / 2;
  const va = wa(kid(r, "vertAlign"), "val"); if (va) { o.sup = va === "superscript"; o.sub = va === "subscript"; }
  const c = resolveWmlColor(kid(r, "color"), "val", "themeColor", "themeTint", "themeShade", theme); if (c) o.color = c;
  const h = wa(kid(r, "highlight"), "val"); if (h && HLX[h]) o.bg = HLX[h];
  const shBg = resolveWmlShd(kid(r, "shd"), theme); if (shBg && !o.bg) o.bg = shBg;
  const rf = kid(r, "rFonts"); const font = wa(rf, "ascii") ?? wa(rf, "hAnsi"); if (font) o.font = font;
  const sz = wa(kid(r, "sz"), "val"); if (sz) o.pt = +sz / 2;
  const sp = wa(kid(r, "spacing"), "val"); if (sp) o.spc = +sp / 15;
  const scW = wa(kid(r, "w"), "val"); if (scW && +scW && +scW !== 100) o.scale = +scW;
  const krn = wa(kid(r, "kern"), "val"); if (krn && +krn) o.kern = +krn / 2;
  const caps = kid(r, "caps"); if (caps) o.caps = onOff(caps);
  const sc = kid(r, "smallCaps"); if (sc) o.smallCaps = onOff(sc);
  const v = kid(r, "vanish"); if (v) o.vanish = onOff(v);
  return o;
}
function ppOf(p: Element | undefined, theme: Record<string, string> = {}): PP {
  const o: PP = {};
  if (!p) return o;
  const jc = wa(kid(p, "jc"), "val"); if (jc) o.jc = jc === "both" || jc === "distribute" ? "justify" : jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : "left";
  const ind = kid(p, "ind");
  if (ind) {
    const l = wa(ind, "left") ?? wa(ind, "start"), r = wa(ind, "right") ?? wa(ind, "end"), fl = wa(ind, "firstLine"), hg = wa(ind, "hanging");
    if (l !== null) o.indL = +l / 15; if (r !== null) o.indR = +r / 15; if (fl !== null) o.first = +fl / 15; if (hg !== null) o.hanging = +hg / 15;
  }
  const sp = kid(p, "spacing");
  if (sp) { const b = wa(sp, "before"), a = wa(sp, "after"), ln = wa(sp, "line"); if (b !== null) o.before = +b / 15; if (a !== null) o.after = +a / 15; if (ln !== null) { o.line = +ln; o.lineRule = wa(sp, "lineRule") ?? "auto"; } }
  if (kid(p, "widowControl") && !onOff(kid(p, "widowControl"))) o.noWidow = true;
  if (kid(p, "bidi") && onOff(kid(p, "bidi"))) o.bidi = true;
  const shBg = resolveWmlShd(kid(p, "shd"), theme); if (shBg) o.shd = shBg;
  const bd = kid(p, "pBdr");
  if (bd) {
    o.bd = (["top", "left", "bottom", "right"] as const).flatMap((s) => {
      const parsed = parseWmlBorderEl(kid(bd, s), theme);
      return parsed && !parsed.none ? [`border-${s}:${parsed.css}`] : [];
    });
  }
  if (kid(p, "pageBreakBefore") && onOff(kid(p, "pageBreakBefore"))) o.pageBreakBefore = true;
  if (kid(p, "keepLines")) o.keepLines = onOff(kid(p, "keepLines"));
  if (kid(p, "keepNext")) o.keepNext = onOff(kid(p, "keepNext"));
  if (kid(p, "contextualSpacing") && onOff(kid(p, "contextualSpacing"))) o.ctxSpace = true;
  if (kid(p, "suppressLineNumbers") && onOff(kid(p, "suppressLineNumbers"))) o.supLn = true;
  if (kid(p, "suppressAutoHyphens") && onOff(kid(p, "suppressAutoHyphens"))) o.noHyph = true;
  const ol = wa(kid(p, "outlineLvl"), "val"); if (ol !== null && +ol >= 0 && +ol <= 8) o.outlineLvl = +ol + 1;
  const tEl = kid(p, "tabs");
  if (tEl) {
    const lMap: Record<string, string> = { dot: "dots", hyphen: "dash", underscore: "line" };
    const ts = kids(tEl, "tab").map((t) => {
      const posTw = Number(wa(t, "pos") || 0);
      const val = wa(t, "val") || "left";
      const ldr = wa(t, "leader") || "none";
      return { pos: Math.round((posTw / 566.93) * 100) / 100, align: val, leader: lMap[ldr] || "none" };
    }).filter((t) => t.pos > 0);
    if (ts.length) o.tabsJson = JSON.stringify(ts);
  }
  return o;
}
/** REV-01: w:id / w:author / w:date of a revision element → data-rev-* attributes (round-tripped verbatim by the writer) */
function revAttrs(e: Element): string {
  const id = wa(e, "id"), au = wa(e, "author"), dt = wa(e, "date");
  return (id !== null ? ` data-rev-id="${escA(id)}"` : "") + (au !== null ? ` data-rev-author="${escA(au)}"` : "") + (dt !== null ? ` data-rev-date="${escA(dt)}"` : "");
}
/** REV-01: w:rPrChange (tracked formatting change) → the old w:rPr is kept as serialized XML so it can be written back unchanged */
function fmtChangeAttrs(rPr: Element | undefined): string {
  const ch = rPr ? kid(rPr, "rPrChange") : undefined;
  if (!ch) return "";
  const old = kid(ch, "rPr");
  const oldXml = old ? new XMLSerializer().serializeToString(old) : "";
  return `${revAttrs(ch)} data-rev-old="${escA(oldXml)}"`;
}
const px = (n: number) => Math.round(n * 100) / 100 + "px";
function ppAttrs(p: PP): string {
  let a = "";
  if (p.line !== undefined && p.lineRule === "atLeast") a += ' data-lh-rule="atLeast"';
  if (p.noWidow) a += ' data-widow="0"';
  if (p.ctxSpace) a += ' data-ctx-space="1"';
  if (p.supLn) a += ' data-sup-ln="1"';
  if (p.noHyph) a += ' data-no-hyph="1"';
  if (p.outlineLvl) a += ` data-outline="${p.outlineLvl}"`;
  if (p.tabsJson) a += ` data-tabs="${escA(p.tabsJson)}"`;
  return a;
}
function ppCss(p: PP, inList: boolean): string {
  const s: string[] = [];
  if (p.jc && p.jc !== "left") s.push(`text-align:${p.jc}`);
  if (!inList) {
    if (p.indL) s.push(`margin-left:${px(p.indL)}`);
    if (p.hanging) s.push(`text-indent:${px(-p.hanging)}`); else if (p.first) s.push(`text-indent:${px(p.first)}`);
  }
  if (p.indR) s.push(`margin-right:${px(p.indR)}`);
  if (p.before !== undefined) s.push(`margin-top:${px(p.before)}`);
  if (p.after !== undefined) s.push(`margin-bottom:${px(p.after)}`);
  if (p.line !== undefined) { if (p.lineRule === "auto") s.push(`line-height:${Math.round((p.line / 240) * 1000) / 1000}`); else s.push(`line-height:${px(p.line / 15)}`); }
  if (p.bidi) s.push("direction:rtl");
  if (p.shd) s.push(`background-color:${p.shd}`);
  if (p.bd && p.bd.length) s.push(...p.bd); else if (p.box) s.push(`border:1px solid ${p.box}`); else if (p.bottom) s.push(`border-bottom:1px solid ${p.bottom}`);
  if (p.pageBreakBefore) s.push("break-before:page");
  if (p.keepLines) s.push("break-inside:avoid");
  if (p.keepNext) s.push("break-after:avoid");
  return ppAttrs(p) + (s.length ? ` style="${s.join(";")}"` : "");
}
function wrapRun(text: string, r: RP): string {
  let h = text;
  const css: string[] = [];
  if (r.color) css.push(`color:${r.color}`);
  if (r.bg) css.push(`background-color:${r.bg}`);
  if (r.font) css.push(`font-family:'${r.font}'`);
  if (r.pt) css.push(`font-size:${r.pt}pt`);
  if (r.spc) css.push(`letter-spacing:${px(r.spc)}`);
  if (r.caps) css.push("text-transform:uppercase");
  if (r.smallCaps) css.push("font-variant:small-caps");
  const at: string[] = [];
  if (r.pos) { css.push(`vertical-align:${r.pos}pt`); at.push(`data-pos="${r.pos}"`); }
  if (r.scale) { at.push(`data-scale="${r.scale}"`); css.push(`display:inline-block;transform:scaleX(${r.scale / 100})`); }
  if (r.kern) { at.push(`data-kern="${r.kern}"`); css.push("font-kerning:normal"); }
  if (r.u && r.ul) { at.push(`data-ul="${r.ul}"`); const st = ({ double: "double", dotted: "dotted", dash: "dashed", dashLong: "dashed", wave: "wavy", wavyDouble: "wavy", thick: "solid" } as Record<string, string>)[r.ul]; if (st) css.push(`text-decoration-line:underline;text-decoration-style:${st}`); if (r.ul === "thick") css.push("text-decoration-thickness:2px"); }
  if (r.u && r.ulc) { at.push(`data-ulc="${r.ulc}"`); css.push(`text-decoration-color:${r.ulc}`); }
  if (r.dstrike) at.push('data-dstrike="1"');
  if (r.vanish) at.push('data-vanish="1"');
  if (r.fx?.length) { at.push(`data-fx="${r.fx.join(" ")}"`); if (r.fx.includes("shadow")) css.push("text-shadow:1px 1px 2px rgba(0,0,0,.45)"); if (r.fx.includes("outline")) css.push("-webkit-text-stroke:0.6px currentColor"); if (r.fx.includes("emboss")) css.push("text-shadow:1px 1px 0 #fff,-1px -1px 0 #888"); if (r.fx.includes("imprint")) css.push("text-shadow:-1px -1px 0 #fff,1px 1px 0 #888"); }
  if (css.length || at.length) h = `<span${at.length ? " " + at.join(" ") : ""}${css.length ? ` style="${css.join(";")}"` : ""}>${h}</span>`;
  if (r.sup) h = `<sup>${h}</sup>`; else if (r.sub) h = `<sub>${h}</sub>`;
  if (r.strike) h = `<s>${h}</s>`;
  if (r.u) h = `<u>${h}</u>`;
  if (r.i) h = `<em>${h}</em>`;
  if (r.b) h = `<strong>${h}</strong>`;
  return h;
}
const FMT: Record<string, string> = { decimal: "decimal", lowerLetter: "lower-alpha", upperLetter: "upper-alpha", lowerRoman: "lower-roman", upperRoman: "upper-roman" };

export async function readDocxNative(buf: ArrayBuffer | Uint8Array, hooks: ReadHooks = {}): Promise<ReadResult> {
  const zip = await JSZip.loadAsync(buf);
  const docF = zip.file("word/document.xml");
  if (!docF) throw new Error("word/document.xml not found");
  const parse = (x: string) => { const d = new DOMParser().parseFromString(x, "application/xml"); if (d.getElementsByTagName("parsererror").length) throw new Error("XML parse error"); return d; };
  const doc = parse(await docF.async("string"));
  const relsF = zip.file("word/_rels/document.xml.rels");
  const rels: Record<string, { target: string; ext: boolean; type: string }> = {};
  const opaque: OpaqueObject[] = [];
  if (relsF) Array.from(parse(await relsF.async("string")).getElementsByTagNameNS("*", "Relationship")).forEach((r) => {
    const id = r.getAttribute("Id"), tgt = r.getAttribute("Target");
    if (id && tgt) rels[id] = { target: tgt, ext: r.getAttribute("TargetMode") === "External", type: r.getAttribute("Type") ?? "" };
  });
  const partPath = (t: string) => {
    const clean = t.split(/[?#]/)[0];
    const raw = clean.startsWith("/") ? clean.slice(1) : "word/" + clean;
    const out: string[] = [];
    for (const seg of raw.split("/")) {
      if (seg === "..") out.pop();
      else if (seg && seg !== ".") out.push(seg);
    }
    return out.join("/");
  };
  const resolveRelPath = (ownerPath: string, target: string) => {
    const base = target.startsWith("/") ? target.slice(1) : ownerPath.replace(/[^/]*$/, "") + target;
    return base.split("/").reduce((a: string[], seg) => { if (seg === "..") a.pop(); else if (seg && seg !== ".") a.push(seg); return a; }, []).join("/");
  };
  const readRel = async (id: string) => { const r = rels[id]; const f = r && !r.ext ? zip.file(partPath(r.target)) : null; return f ? await f.async("string") : undefined; };
  const readPartRel = async (ownerRelId: string, relId: string) => {
    const owner = rels[ownerRelId]; if (!owner || owner.ext) return undefined;
    const ownerPath = partPath(owner.target);
    const slash = ownerPath.lastIndexOf("/");
    const relsPath = slash >= 0 ? `${ownerPath.slice(0, slash)}/_rels/${ownerPath.slice(slash + 1)}.rels` : `_rels/${ownerPath}.rels`;
    const rf = zip.file(relsPath); if (!rf) return undefined;
    const rx = await rf.async("string");
    let target: string | null = null;
    try {
      const rDoc = parse(rx);
      for (const rel of Array.from(rDoc.getElementsByTagNameNS("*", "Relationship"))) {
        if (rel.getAttribute("Id") === relId) { target = rel.getAttribute("Target"); break; }
      }
    } catch {
      return undefined;
    }
    if (!target) return undefined;
    const tf = zip.file(resolveRelPath(ownerPath, target));
    return tf ? await tf.async("string") : undefined;
  };
  const MIME_BY_EXT: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp",
    svg: "image/svg+xml", tif: "image/tiff", tiff: "image/tiff", emf: "image/x-emf", wmf: "image/x-wmf", xml: "application/xml",
  };
  const readPartRels = async (ownerRelId: string, relId: string): Promise<PartRelsBundle | undefined> => {
    const owner = rels[ownerRelId];
    let targetPath: string | null = null;
    if (owner && !owner.ext) {
      const ownerPath = partPath(owner.target);
      const slash = ownerPath.lastIndexOf("/");
      const ownerRelsPath = slash >= 0 ? `${ownerPath.slice(0, slash)}/_rels/${ownerPath.slice(slash + 1)}.rels` : `_rels/${ownerPath}.rels`;
      const orf = zip.file(ownerRelsPath);
      if (orf) {
        try {
          const rDoc = parse(await orf.async("string"));
          for (const rel of Array.from(rDoc.getElementsByTagNameNS("*", "Relationship"))) {
            if (rel.getAttribute("Id") === relId && rel.getAttribute("TargetMode") !== "External") {
              const partTarget = rel.getAttribute("Target");
              if (partTarget) targetPath = resolveRelPath(ownerPath, partTarget.split(/[?#]/)[0]);
              break;
            }
          }
        } catch { /* fall back to document rels */ }
      }
    }
    if (!targetPath && rels[relId] && !rels[relId].ext) {
      targetPath = partPath(rels[relId].target);
    }
    if (!targetPath) return undefined;
    const tSlash = targetPath.lastIndexOf("/");
    const targetRelsPath = tSlash >= 0 ? `${targetPath.slice(0, tSlash)}/_rels/${targetPath.slice(tSlash + 1)}.rels` : `_rels/${targetPath}.rels`;
    const trf = zip.file(targetRelsPath); if (!trf) return undefined;
    const xml = await trf.async("string");
    const media: PartRelsBundle["media"] = [];
    try {
      const tDoc = parse(xml);
      for (const rel of Array.from(tDoc.getElementsByTagNameNS("*", "Relationship"))) {
        if (rel.getAttribute("TargetMode") === "External") continue;
        const id = rel.getAttribute("Id") ?? "", tgt = rel.getAttribute("Target") ?? "", type = rel.getAttribute("Type") ?? "";
        if (!id || !tgt) continue;
        const abs = resolveRelPath(targetPath, tgt.split(/[?#]/)[0]);
        const mf = zip.file(abs);
        if (!mf) continue;
        const ext = (abs.split(".").pop() ?? "").toLowerCase();
        const ct = MIME_BY_EXT[ext] ?? "application/octet-stream";
        const b64 = await mf.async("base64");
        media.push({ relId: id, target: tgt, type, ext, ct, b64 });
      }
    } catch { /* keep raw rels XML even if media parsing fails */ }
    return { xml, media };
  };
  const stats = { paragraphs: 0, tables: 0, images: 0, lists: 0, unsupported: 0, smartart: 0, shapes: 0, equations: 0, opaque: 0 };
  /** OPC-01: carry an object AuraWord cannot edit (chart, OLE, VML pict, unknown DrawingML) verbatim; the editor shows a non-editable chip at the same position */
  const captureOpaqueEntry = (el: Element, kind: OpaqueObject["kind"], countAsOpaque = true): { id: number; label: string } => {
    const cl = el.cloneNode(true) as Element;
    const id = opaque.length, orels: OpaqueRel[] = [];
    for (const e of [cl, ...Array.from(cl.getElementsByTagName("*"))]) for (const at of Array.from(e.attributes)) {
      if (at.namespaceURI !== NSW.r) continue;
      const rel = rels[at.value];
      if (!rel) continue; // dangling in the source package already
      const token = `{{AWREL:${id}.${orels.length}}}`;
      orels.push({ token, type: rel.type, external: rel.ext, target: rel.target });
      at.value = token;
    }
    const uri = el.getElementsByTagNameNS(NSW.a, "graphicData")[0]?.getAttribute("uri") ?? "";
    const label = kind === "object" ? "Встроенный объект (OLE)" : kind === "pict" ? "Объект VML" : /chart/i.test(uri) ? "Диаграмма" : /ink/i.test(uri) ? "Рукописный ввод" : "Графический объект";
    opaque.push({ id, kind, label, xml: new XMLSerializer().serializeToString(cl), rels: orels });
    if (countAsOpaque) stats.opaque++;
    return { id, label };
  };
  const captureOpaque = (el: Element, kind: OpaqueObject["kind"]): string => {
    const { id, label } = captureOpaqueEntry(el, kind, true);
    return `<span class="aw-opaque" contenteditable="false" data-opaque="${id}" title="${escA(label + " — сохраняется без изменений, редактирование не поддерживается")}">${esc("⟦" + label + "⟧")}</span>`;
  };

  /* theme colors (needed for styles, runs, notes, borders, table shading, and SmartArt) */
  const themeRel = Object.values(rels).find((r) => !r.ext && /\/theme$/i.test(r.type));
  const themeFile = (themeRel ? zip.file(partPath(themeRel.target)) : null) ?? zip.file("word/theme/theme1.xml");
  const themeXml = themeFile ? await themeFile.async("string").catch(() => undefined) : undefined;
  const themeColors = parseWmlThemeColors(themeXml, parse);

  const safeHrefNote = (u: string) => {
    const s = (u || "").trim();
    if (!s) return "";
    if (s.startsWith("#") || /^(https?:|mailto:|tel:)/i.test(s)) return s;
    return "";
  };
  const toLowerRoman = (num: number): string => {
    let n = Math.max(1, Math.min(3999, Math.floor(num)));
    const tbl: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
    let outR = "";
    for (const [v, s] of tbl) while (n >= v) { outR += s; n -= v; }
    return outR;
  };
  const readPartRelsMap = async (relsPath: string): Promise<Record<string, string>> => {
    const outM: Record<string, string> = {};
    const rf = zip.file(relsPath);
    if (!rf) return outM;
    try {
      const rd = parse(await rf.async("string"));
      for (const rel of Array.from(rd.getElementsByTagNameNS("*", "Relationship"))) {
        const id = rel.getAttribute("Id"), tgt = rel.getAttribute("Target");
        if (id && tgt) outM[id] = tgt;
      }
    } catch { /* ignore malformed note rels */ }
    return outM;
  };

  /* footnotes / endnotes (word/footnotes.xml, word/endnotes.xml): id → inline HTML. They come back as <sup class="fnref"> + a note list, the editor's own note model */
  const bmNames = new Set(Array.from(doc.getElementsByTagNameNS(W, "bookmarkStart")).map((e) => e.getAttributeNS(W, "name") ?? e.getAttribute("w:name") ?? ""));
  let cmts: ReadComments = { list: [], anchors: new Map(), replyIds: new Set() };
  try {
    const relValues = Object.values(rels).filter((r) => !r.ext);
    const cmRel = relValues.find((r) => /\/comments$/i.test(r.type)) ?? relValues.find((r) => /\/comments\d+$/i.test(r.type));
    const cmExtRel = relValues.find((r) => /\/commentsExtended$/i.test(r.type));
    const cmPath = cmRel ? partPath(cmRel.target) : "word/comments.xml";
    const cmExtPath = cmExtRel ? partPath(cmExtRel.target) : "word/commentsExtended.xml";
    const cmXml = await (zip.file(cmPath) ?? zip.file("word/comments.xml"))?.async("string");
    const cmExtXml = await (zip.file(cmExtPath) ?? zip.file("word/commentsExtended.xml"))?.async("string");
    cmts = readComments(cmXml, cmExtXml, parse);
  } catch { /* a damaged comments part never blocks opening */ }
  const noteText: Record<"fn" | "en", Map<string, string>> = { fn: new Map(), en: new Map() };
  for (const [k, part, tag] of [["fn", "word/footnotes.xml", "footnote"], ["en", "word/endnotes.xml", "endnote"]] as const) {
    const nf = zip.file(part);
    if (!nf) continue;
    const noteRels = await readPartRelsMap(part.replace(/^word\//, "word/_rels/") + ".rels");
    const renderNoteRun = (r: Element): string => {
      if (kid(r, "footnoteRef") || kid(r, "endnoteRef")) return "";
      const rp = rpOf(kid(r, "rPr"), themeColors);
      let t = "";
      for (const ch of Array.from(r.children)) {
        if (ch.localName === "t") t += esc(ch.textContent ?? "");
        else if (ch.localName === "tab") t += '<span style="white-space:pre">\t</span>';
        else if (ch.localName === "br") t += "<br>";
        else if (ch.localName === "noBreakHyphen") t += "-";
        else if (ch.localName === "sym") t += esc(String.fromCodePoint(parseInt(wa(ch, "char") ?? "20", 16) & 0xffff));
      }
      return t ? wrapRun(t, rp) : "";
    };
    try {
      for (const n of Array.from(parse(await nf.async("string")).getElementsByTagNameNS(W, tag))) {
        if (wa(n, "type") && wa(n, "type") !== "normal") continue;
        const paras = Array.from(n.getElementsByTagNameNS(W, "p")).map((pp) => {
          let h = "";
          for (const ch of Array.from(pp.children)) {
            if (ch.localName === "r") {
              h += renderNoteRun(ch);
            } else if (ch.localName === "hyperlink") {
              const rid = ch.getAttributeNS(NSW.r, "id") ?? ch.getAttribute("r:id");
              const anchor = wa(ch, "anchor");
              const raw = rid && noteRels[rid] ? noteRels[rid] : anchor ? `#${anchor}` : "";
              const href = safeHrefNote(raw);
              const inner = Array.from(ch.children).filter((x) => x.localName === "r").map(renderNoteRun).join("");
              h += href ? `<a href="${escA(href)}">${inner}</a>` : inner;
            }
          }
          return h.trim();
        }).filter(Boolean);
        noteText[k].set(wa(n, "id") ?? "", paras.join("<br>"));
      }
    } catch { /* a damaged notes part must not block opening the document */ }
  }
  const noteRefs: Record<"fn" | "en", string[]> = { fn: [], en: [] };
  const noteMark = (k: "fn" | "en", n: number) => (k === "en" ? toLowerRoman(n) : String(n));

  /* styles (including table styles, tblStylePr conditionals, and docDefaults) */
  type TblStyleCond = { tblPr?: Element; tcPr?: Element; pPr?: Element; rPr?: Element };
  type St = { name: string; basedOn?: string; ppr?: Element; rpr?: Element; tblPr?: Element; tcPr?: Element; cond?: Record<string, TblStyleCond>; type: string };
  const styles = new Map<string, St>();
  let docDefaultR: RP = {};
  const sF = zip.file("word/styles.xml");
  if (sF) {
    const sDoc = parse(await sF.async("string"));
    const ddR = kid(kid(sDoc.getElementsByTagNameNS(W, "docDefaults")[0], "rPrDefault"), "rPr");
    if (ddR) docDefaultR = rpOf(ddR, themeColors);
    Array.from(sDoc.getElementsByTagNameNS(W, "style")).forEach((s) => {
      const id = wa(s, "styleId");
      if (!id) return;
      const cond: Record<string, TblStyleCond> = {};
      for (const sp of kids(s, "tblStylePr")) {
        const ty = wa(sp, "type");
        if (ty) cond[ty] = { tblPr: kid(sp, "tblPr"), tcPr: kid(sp, "tcPr"), pPr: kid(sp, "pPr"), rPr: kid(sp, "rPr") };
      }
      styles.set(id, {
        name: wa(kid(s, "name"), "val") ?? id,
        basedOn: wa(kid(s, "basedOn"), "val") ?? undefined,
        ppr: kid(s, "pPr"), rpr: kid(s, "rPr"),
        tblPr: kid(s, "tblPr"), tcPr: kid(s, "tcPr"),
        cond: Object.keys(cond).length ? cond : undefined,
        type: wa(s, "type") ?? "paragraph",
      });
    });
  }
  const chain = (id: string | undefined): St[] => { const out: St[] = []; let g = 0; while (id && styles.has(id) && g++ < 12) { out.unshift(styles.get(id)!); id = styles.get(id)!.basedOn; } return out; };
  const headingLevel = (id: string | undefined): number => { for (const s of chain(id)) { const m = /^heading (\d)$/i.exec(s.name); if (m) return Math.min(6, +m[1]); if (/^title$/i.test(s.name)) return 1; } return 0; };
  const styleP = (id: string | undefined): PP => Object.assign({}, ...chain(id).map((s) => ppOf(s.ppr, themeColors)));
  const styleR = (id: string | undefined): RP => Object.assign({}, ...chain(id).map((s) => rpOf(s.rpr, themeColors)));
  void docDefaultR;

  /* numbering */
  const absFmt = new Map<string, { fmt: string; start: number }>(); // "abs:lvl"
  const numAbs = new Map<string, { abs: string; start: Map<number, number>; fmt: Map<number, { fmt: string; start: number }> }>();
  const nF = zip.file("word/numbering.xml");
  if (nF) {
    const nd = parse(await nF.async("string"));
    Array.from(nd.getElementsByTagNameNS(W, "abstractNum")).forEach((a) => kids(a, "lvl").forEach((l) => absFmt.set(`${wa(a, "abstractNumId")}:${wa(l, "ilvl")}`, { fmt: wa(kid(l, "numFmt"), "val") ?? "decimal", start: +(wa(kid(l, "start"), "val") ?? 1) })));
    Array.from(nd.getElementsByTagNameNS(W, "num")).forEach((n) => {
      const st = new Map<number, number>();
      const fm = new Map<number, { fmt: string; start: number }>();
      kids(n, "lvlOverride").forEach((o) => {
        const ilvl = +(wa(o, "ilvl") ?? 0);
        const s = wa(kid(o, "startOverride"), "val"); if (s) st.set(ilvl, +s);
        const lv = kid(o, "lvl"); if (lv) fm.set(ilvl, { fmt: wa(kid(lv, "numFmt"), "val") ?? "decimal", start: +(wa(kid(lv, "start"), "val") ?? 1) });
      });
      const nid = wa(n, "numId"), aid = wa(kid(n, "abstractNumId"), "val");
      if (nid && aid) numAbs.set(nid, { abs: aid, start: st, fmt: fm });
    });
  }

  /* media + SmartArt pre-pass (async work must happen before the synchronous conversion) */
  const imgData = new Map<string, string>();
  const isSvgBlipNode = (el: Element): boolean =>
    el.localName === "svgBlip" && (!el.namespaceURI || /svg\/main$/i.test(el.namespaceURI));
  const loadMediaByRelId = async (id: string | null | undefined) => {
    if (!id || imgData.has(id) || !rels[id]) return;
    const f = zip.file(partPath(rels[id].target));
    if (!f) return;
    const ext = (rels[id].target.split(/[?#]/)[0].split(".").pop() ?? "").toLowerCase();
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "png" ? "image/png" : ext === "gif" ? "image/gif" : ext === "bmp" ? "image/bmp" : ext === "webp" ? "image/webp" : ext === "svg" ? "image/svg+xml" : "";
    if (mime) imgData.set(id, `data:${mime};base64,${await f.async("base64")}`);
  };
  for (const b of Array.from(doc.getElementsByTagNameNS(NSW.a, "blip"))) {
    await loadMediaByRelId(b.getAttributeNS(NSW.r, "embed") ?? b.getAttribute("r:embed"));
  }
  for (const sb of Array.from(doc.getElementsByTagName("*")).filter(isSvgBlipNode)) {
    await loadMediaByRelId(sb.getAttributeNS(NSW.r, "embed") ?? sb.getAttribute("r:embed"));
  }
  const chartDataMap = new Map<string, ChartData>();
  for (const chRef of Array.from(doc.getElementsByTagName("*"))) {
    if (chRef.localName !== "chart") continue;
    const id = chRef.getAttributeNS(NSW.r, "id") ?? chRef.getAttribute("r:id");
    if (!id || chartDataMap.has(id) || !rels[id]) continue;
    const f = zip.file(partPath(rels[id].target));
    if (!f) continue;
    try {
      const parsed = parseChartXml(await f.async("string"));
      if (parsed) chartDataMap.set(id, parsed);
    } catch { /* unsupported chart stays opaque */ }
  }
  const saHtml = new Map<Element, string>();
  if (hooks.smartArt) {
    const saCustomModels = new Map<string, string>();
    const saModelNids = new Map<string, Set<string>>();
    const decodeModelNids = (b64: string): Set<string> => {
      const ids = new Set<string>();
      try {
        const bin = atob(b64.replace(/\s+/g, ""));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { nodes?: unknown[] };
        const walk = (arr: unknown[]) => {
          for (const item of arr) {
            if (!item || typeof item !== "object") continue;
            const n = item as { id?: unknown; children?: unknown[] };
            if (typeof n.id === "string" && n.id) ids.add(n.id);
            if (Array.isArray(n.children)) walk(n.children);
          }
        };
        if (Array.isArray(parsed.nodes)) walk(parsed.nodes);
      } catch {
        // Ignore malformed customXml payload; fallback handles it.
      }
      return ids;
    };
    for (const [path, file] of Object.entries(zip.files)) {
      if (!/^customXml\/[^/]+\.xml$/i.test(path) || /\/itemProps\d*\.xml$/i.test(path) || file.dir) continue;
      const txt = await file.async("string");
      const mm = /<(?:[\w-]+:)?smartArtModel\b[^>]*\bindex=["'](\d+)["'][^>]*>([\s\S]*?)<\/(?:[\w-]+:)?smartArtModel>/.exec(txt);
      if (mm) {
        const b64 = mm[2].trim();
        saCustomModels.set(mm[1], b64);
        saModelNids.set(mm[1], decodeModelNids(b64));
      }
    }
    const usedCustomIndices = new Set<string>();
    const pickBestByNids = (nids: Set<string>): string | undefined => {
      if (nids.size === 0) return undefined;
      let bestIdx: string | undefined;
      let bestScore = 0;
      for (const [idx, modelIds] of saModelNids.entries()) {
        if (usedCustomIndices.has(idx)) continue;
        let score = 0;
        for (const id of nids) if (modelIds.has(id)) score++;
        if (score > bestScore) { bestScore = score; bestIdx = idx; }
      }
      return bestIdx;
    };
    // Scan native dgm:*, canvas wpc:wpc, grouped wpg:wgp, and static PNG SmartArt drawings.
    const allDrawings = Array.from(doc.getElementsByTagNameNS(W, "drawing"));
    const unmatchedContainers: Element[] = [];
    for (const d of allDrawings) {
      const rEl = d.getElementsByTagNameNS("*", "relIds")[0];
      if (rEl) {
        const dmId = rEl.getAttributeNS(NSW.r, "dm") || rEl.getAttribute("r:dm") || "";
        const dmTarget = dmId && rels[dmId]?.target ? rels[dmId].target : "";
        const dmIdx = /data(\d+)\.xml$/i.exec(dmTarget)?.[1];
        const customB64 = dmIdx ? saCustomModels.get(dmIdx) : undefined;
        if (dmIdx && customB64) usedCustomIndices.add(dmIdx);
        const html = await hooks.smartArt(new XMLSerializer().serializeToString(d), readRel, readPartRel, customB64, themeXml, readPartRels);
        if (html) saHtml.set(d, html);
        continue;
      }
      // Portable / PNG SmartArt mode: restore lossless editable SmartArt model from linked customXml/item{N}.xml
      if (saCustomModels.size > 0) {
        const dp = d.getElementsByTagNameNS(NSW.wp, "docPr")[0];
        const cNv = d.getElementsByTagNameNS("*", "cNvPr")[0];
        const marker = `${dp?.getAttribute("name") || ""} ${cNv?.getAttribute("name") || ""}`;
        let mIdx = /(?:AuraWordSmartArt_|safallback)(\d+)/i.exec(marker)?.[1];
        if (!mIdx || !saCustomModels.has(mIdx) || usedCustomIndices.has(mIdx)) {
          // WPS/Word may rename wp:docPr to "Group 1" / "Группа 1": match via child aw-nid:* markers.
          const drawingNids = new Set<string>();
          for (const el of Array.from(d.getElementsByTagNameNS("*", "cNvPr"))) {
            const descr = el.getAttribute("descr") || "";
            const nm = /^aw-nid:(.+)$/.exec(descr)?.[1];
            if (nm) drawingNids.add(nm);
          }
          mIdx = pickBestByNids(drawingNids);
        }
        const customB64 = mIdx && !usedCustomIndices.has(mIdx) ? saCustomModels.get(mIdx) : undefined;
        if (mIdx && customB64) {
          usedCustomIndices.add(mIdx);
          const html = await hooks.smartArt(new XMLSerializer().serializeToString(d), readRel, readPartRel, customB64, themeXml, readPartRels);
          if (html) saHtml.set(d, html);
        } else if (d.getElementsByTagNameNS("*", "wpc").length > 0 || d.getElementsByTagNameNS("*", "wgp").length > 0) {
          unmatchedContainers.push(d);
        }
      }
    }
    // Last-resort recovery when a suite both renames wp:docPr and strips all descr attributes on a single SmartArt diagram.
    const unusedIndices = Array.from(saCustomModels.keys()).filter((k) => !usedCustomIndices.has(k));
    if (unusedIndices.length === 1 && unmatchedContainers.length === 1) {
      const idx = unusedIndices[0];
      const d = unmatchedContainers[0];
      const customB64 = saCustomModels.get(idx);
      if (customB64) {
        const html = await hooks.smartArt(new XMLSerializer().serializeToString(d), readRel, readPartRel, customB64, themeXml, readPartRels);
        if (html) saHtml.set(d, html);
      }
    }
  }

  /* page geometry for anchored shapes (margin/page relative offsets → editor coordinates) */
  const bodyEl0 = doc.getElementsByTagNameNS(W, "body")[0];
  const sect0 = Array.from(bodyEl0.children).filter((e) => e.localName === "sectPr").pop();
  const pgSz0 = kid(sect0, "pgSz"), pgMar0 = kid(sect0, "pgMar");
  const tpx = (v: string | null, d: number) => (+(v ?? d) || d) / 15;
  const pageW = tpx(wa(pgSz0, "w"), 11906), pageH = tpx(wa(pgSz0, "h"), 16838), mL = tpx(wa(pgMar0, "left"), 1134), mR = tpx(wa(pgMar0, "right"), 1134), mT = tpx(wa(pgMar0, "top"), 1134), mB = tpx(wa(pgMar0, "bottom"), 1134);
  const place = { margins: { l: mL, t: mT }, contentW: pageW - mL - mR, contentH: pageH - mT - mB };
  let zc = 0;
  const mathSpan = (om: Element, display: boolean) => {
    stats.equations++;
    const ast = fromOMML(om);
    return eqSpanFromAst(ast, { fmt: "latex", src: toLatex(ast), display, omml: ommlLossless(om) ? undefined : new XMLSerializer().serializeToString(om) });
  };
  const drawingsOf = (r: Element): Element[] => Array.from(r.children).flatMap((x) => {
    if (x.localName === "drawing") return [x];
    if (x.localName === "AlternateContent") {
      const chDs = Array.from(kid(x, "Choice")?.children ?? []).filter((d) => d.localName === "drawing");
      if (chDs.length) return chDs;
      return Array.from(kid(x, "Fallback")?.children ?? []).filter((d) => d.localName === "drawing");
    }
    return [];
  });
  const isShapeDrawing = (d: Element) => Array.from(d.getElementsByTagName("*")).some((e) => e.localName === "wsp" || e.localName === "wgp" || e.localName === "wpc");
  const shapeOnly = (p: Element) => {
    let has = false;
    for (const k of Array.from(p.children)) {
      if (k.localName === "pPr") continue;
      if (k.localName !== "r") return false;
      for (const x of Array.from(k.children)) { if (x.localName === "rPr") continue; const ds = drawingsOf(k); if ((x.localName === "drawing" || x.localName === "AlternateContent") && ds.length && ds.every(isShapeDrawing)) has = true; else return false; }
    }
    return has;
  };

  const drawingChartHtml = (d: Element): string | null => {
    const chRef = Array.from(d.getElementsByTagName("*")).find((e) => e.localName === "chart");
    if (!chRef) return null;
    const id = chRef.getAttributeNS(NSW.r, "id") ?? chRef.getAttribute("r:id");
    const cData = id ? chartDataMap.get(id) : undefined;
    if (!cData) return null;
    const ext = d.getElementsByTagNameNS(NSW.wp, "extent")[0];
    const wpx = ext ? Math.round(+(ext.getAttribute("cx") ?? 0) / 9525) : 540;
    const hpx = ext ? Math.round(+(ext.getAttribute("cy") ?? 0) / 9525) : 300;
    const W = Math.max(180, wpx || 540), H = Math.max(120, hpx || 300);
    const jsonAttr = escA(JSON.stringify(cData));
    // Preserve original chart XML, relationships, embedded Excel workbook, style/color parts verbatim when unmodified.
    const { id: opaqueId } = captureOpaqueEntry(d, "drawing", false);
    const anchorEl = d.getElementsByTagNameNS(NSW.wp, "anchor")[0];
    const anchorAttrs: string[] = [];
    if (anchorEl) {
      const behindDoc = anchorEl.getAttribute("behindDoc") === "1";
      const hasSquare = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapSquare").length > 0;
      const hasTight = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapTight").length > 0;
      const hasThrough = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapThrough").length > 0;
      const hasTopBottom = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapTopAndBottom").length > 0;
      const hasNone = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapNone").length > 0;
      const wrapMode = hasThrough ? "through" : hasTopBottom ? "topBottom" : hasTight ? "tight" : hasSquare ? "square" : hasNone ? (behindDoc ? "behind" : "infront") : "square";
      anchorAttrs.push(`data-wrap="${wrapMode}"`);
      const posH = anchorEl.getElementsByTagNameNS(NSW.wp, "positionH")[0];
      const alEl = posH?.getElementsByTagNameNS(NSW.wp, "align")[0];
      const poH = posH?.getElementsByTagNameNS(NSW.wp, "posOffset")[0];
      if (alEl?.textContent) {
        const al = alEl.textContent.trim();
        if (al === "left" || al === "right" || al === "center") anchorAttrs.push(`data-align-h="${al}"`);
      } else if (poH?.textContent) anchorAttrs.push(`data-pos-x="${Math.round(+poH.textContent / 9525)}"`);
      const poV = anchorEl.getElementsByTagNameNS(NSW.wp, "positionV")[0]?.getElementsByTagNameNS(NSW.wp, "posOffset")[0];
      if (poV?.textContent) anchorAttrs.push(`data-pos-y="${Math.round(+poV.textContent / 9525)}"`);
    }
    const extraA = anchorAttrs.length ? " " + anchorAttrs.join(" ") : "";
    return `<div class="aw-chart" data-chart="${jsonAttr}" data-chart-orig="${jsonAttr}" data-chart-opaque="${opaqueId}"${extraA} contenteditable="false" style="margin:8px 0;text-align:center;width:${W}px">${renderChartSvg(cData, W, H)}</div>`;
  };
  const drawingImgHtml = (d: Element): string | null => {
    const allEls = Array.from(d.getElementsByTagName("*"));
    if (allEls.some((el) => el.localName === "wgp" || el.localName === "wpc" || el.localName === "wsp" || el.localName === "graphicFrame")) return null;
    const blip = d.getElementsByTagNameNS(NSW.a, "blip")[0];
    const id = blip?.getAttributeNS(NSW.r, "embed") ?? blip?.getAttribute("r:embed");
    const pngSrc = id ? imgData.get(id) : undefined;
    const svgBlip = blip ? Array.from(blip.getElementsByTagName("*")).find(isSvgBlipNode) : undefined;
    const svgId = svgBlip?.getAttributeNS(NSW.r, "embed") ?? svgBlip?.getAttribute("r:embed");
    const svgSrc = svgId ? imgData.get(svgId) : undefined;
    const src = svgSrc ?? pngSrc;
    if (!src) return null;
    const ext = d.getElementsByTagNameNS(NSW.wp, "extent")[0];
    const dp = d.getElementsByTagNameNS(NSW.wp, "docPr")[0];
    const wpx = ext ? Math.round(+(ext.getAttribute("cx") ?? 0) / 9525) : 0;
    const hpx = ext ? Math.round(+(ext.getAttribute("cy") ?? 0) / 9525) : 0;
    stats.images++;
    const anchorEl = d.getElementsByTagNameNS(NSW.wp, "anchor")[0];
    const extraAttrs: string[] = [];
    if (svgSrc && pngSrc && pngSrc !== svgSrc) {
      extraAttrs.push(`data-png-fallback="${escA(pngSrc)}"`);
    }
    const imgCss: string[] = [];
    if (wpx) { imgCss.push(`width:${wpx}px`); imgCss.push(`height:${hpx}px`); }
    // Import crop (a:srcRect) and basic blip effects (alphaModFix, grayscl, lum)
    const blipFill = d.getElementsByTagNameNS(NSW.pic, "blipFill")[0] ?? Array.from(d.getElementsByTagName("*")).find((e) => e.localName === "blipFill");
    const srcRect = blipFill ? Array.from(blipFill.children).find((e) => e.localName === "srcRect") : undefined;
    if (srcRect) {
      const pct = (n: string) => Math.max(0, Math.min(99, Math.round((+(srcRect.getAttribute(n) ?? 0) / 1000) * 10) / 10));
      const t = pct("t"), r = pct("r"), b = pct("b"), l = pct("l");
      if (t || r || b || l) imgCss.push(`clip-path:inset(${t}% ${r}% ${b}% ${l}%)`);
    }
    const fltParts: string[] = [];
    const alphaFix = Array.from(blip.children).find((e) => e.localName === "alphaModFix");
    if (alphaFix) {
      const amt = +(alphaFix.getAttribute("amt") ?? 100000);
      if (Number.isFinite(amt) && amt >= 0 && amt < 99500) imgCss.push(`opacity:${(amt / 100000).toFixed(2)}`);
    }
    if (Array.from(blip.children).some((e) => e.localName === "grayscl")) fltParts.push("grayscale(100%)");
    const lum = Array.from(blip.children).find((e) => e.localName === "lum");
    if (lum) {
      const bv = +(lum.getAttribute("bright") ?? 0);
      const cv = +(lum.getAttribute("contrast") ?? 0);
      if (Number.isFinite(bv) && bv !== 0) fltParts.push(`brightness(${Math.max(10, Math.min(300, Math.round(100 + bv / 1000)))}%)`);
      if (Number.isFinite(cv) && cv !== 0) fltParts.push(`contrast(${Math.max(10, Math.min(300, Math.round(100 + cv / 1000)))}%)`);
    }
    if (fltParts.length) imgCss.push(`filter:${fltParts.join(" ")}`);
    if (anchorEl) {
      const behindDoc = anchorEl.getAttribute("behindDoc") === "1";
      const hasSquare = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapSquare").length > 0;
      const hasTight = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapTight").length > 0;
      const hasThrough = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapThrough").length > 0;
      const hasTopBottom = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapTopAndBottom").length > 0;
      const hasNone = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapNone").length > 0;
      const wrapMode = hasThrough ? "through" : hasTopBottom ? "topBottom" : hasTight ? "tight" : hasSquare ? "square" : hasNone ? (behindDoc ? "behind" : "infront") : "square";
      extraAttrs.push(`data-wrap="${wrapMode}"`);
      const posH = anchorEl.getElementsByTagNameNS(NSW.wp, "positionH")[0];
      const alEl = posH?.getElementsByTagNameNS(NSW.wp, "align")[0];
      const poH = posH?.getElementsByTagNameNS(NSW.wp, "posOffset")[0];
      if (alEl?.textContent) {
        const al = alEl.textContent.trim();
        if (al === "left" || al === "right" || al === "center") {
          extraAttrs.push(`data-align-h="${al}"`);
          if (al === "left" || al === "right") imgCss.push(`float:${al}`);
        }
      } else if (poH?.textContent) {
        extraAttrs.push(`data-pos-x="${Math.round(+poH.textContent / 9525)}"`);
      }
      const posV = anchorEl.getElementsByTagNameNS(NSW.wp, "positionV")[0];
      const poV = posV?.getElementsByTagNameNS(NSW.wp, "posOffset")[0];
      if (poV?.textContent) extraAttrs.push(`data-pos-y="${Math.round(+poV.textContent / 9525)}"`);
    }
    const hostEl = anchorEl ?? d.getElementsByTagNameNS(NSW.wp, "inline")[0];
    if (hostEl) {
      const attr = (n: string) => new RegExp(`${n}="([^"]*)"`).exec(extraAttrs.join(" "))?.[1] ?? "";
      const al0 = attr("data-align-h");
      extraAttrs.push(captureDrawing(hostEl, { kind: anchorEl ? "anchor" : "inline", w: wpx, h: hpx, wrap: attr("data-wrap"), alignH: al0, posX: attr("data-pos-x"), posY: attr("data-pos-y") }).trim());
    }
    const attrStr = extraAttrs.filter(Boolean).length ? " " + extraAttrs.filter(Boolean).join(" ") : "";
    const styleStr = imgCss.length ? ` style="${imgCss.join(";")}"` : "";
    return `<img src="${src}" alt="${escA(dp?.getAttribute("descr") ?? "")}"${attrStr}${styleStr}>`;
  };

  /* ---- conversion ---- */
  const counters = new Map<string, number>();
  let olStack: { numId: string; lvl: number; tag: string }[] = [];
  const out: string[] = [];
  const closeTo = (lvl: number) => { while (olStack.length && olStack[olStack.length - 1].lvl > lvl) { out.push(`</li></${olStack.pop()!.tag}>`); } };
  const closeAll = () => { while (olStack.length) out.push(`</li></${olStack.pop()!.tag}>`); };

  function runHtml(r: Element, para: RP, ctx: { del?: boolean }): { html: string; blocks: string[]; breakKind?: "page" | "column" }[] {
    const rp: RP = { ...para };
    const rs = wa(kid(r, "rPr") ? kid(kid(r, "rPr"), "rStyle") : undefined, "val");
    if (rs && !/^hyperlink$/i.test(rs)) Object.assign(rp, styleR(rs));
    Object.assign(rp, rpOf(kid(r, "rPr"), themeColors));
    const parts: { html: string; blocks: string[]; breakKind?: "page" | "column" }[] = [];
    let txt = "";
    const fmtAttrs = fmtChangeAttrs(kid(r, "rPr"));
    const flush = () => { if (txt) { const h = wrapRun(txt, rp); parts.push({ html: fmtAttrs ? `<span class="tc-fmt"${fmtAttrs}>${h}</span>` : h, blocks: [] }); txt = ""; } };
    for (const c of Array.from(r.children)) {
      switch (c.localName) {
        case "t": case "delText": txt += esc(c.textContent ?? ""); break;
        case "tab": txt += '<span style="white-space:pre">\t</span>'; break;
        case "noBreakHyphen": txt += "-"; break;
        case "sym": txt += esc(String.fromCodePoint(parseInt(wa(c, "char") ?? "20", 16) & 0xffff)); break;
        case "br": { const t = wa(c, "type"); if (t === "page" || t === "column") { flush(); parts.push({ html: "", blocks: [], breakKind: t }); } else txt += "<br>"; break; }
        case "drawing": {
          flush();
          const sa = saHtml.get(c);
          if (sa) { parts.push({ html: "", blocks: [sa] }); stats.smartart++; break; }
          const shp = shapeFromDrawing(c, txbxHtml, place, ++zc);
          if (shp) { parts.push({ html: "", blocks: [shp] }); stats.shapes++; break; }
          const chHtml = drawingChartHtml(c);
          if (chHtml) { parts.push({ html: "", blocks: [chHtml] }); break; }
          const imgHtml = drawingImgHtml(c);
          if (!imgHtml) { parts.push({ html: captureOpaque(c, "drawing"), blocks: [] }); break; }
          parts.push({ html: imgHtml, blocks: [] });
          break;
        }
        case "AlternateContent": {
          flush();
          const branches = [kid(c, "Choice"), kid(c, "Fallback")].filter(Boolean) as Element[];
          let handled = false;
          for (const br of branches) {
            const drawings = Array.from(br.children).filter((d) => d.localName === "drawing");
            for (const d of drawings) {
              const sa = saHtml.get(d);
              if (sa) { parts.push({ html: "", blocks: [sa] }); stats.smartart++; handled = true; continue; }
              const sh = shapeFromDrawing(d, txbxHtml, place, ++zc);
              if (sh) { parts.push({ html: "", blocks: [sh] }); stats.shapes++; handled = true; continue; }
              const chHtml = drawingChartHtml(d);
              if (chHtml) { parts.push({ html: "", blocks: [chHtml] }); handled = true; continue; }
              const imgHtml = drawingImgHtml(d);
              if (imgHtml) { parts.push({ html: imgHtml, blocks: [] }); handled = true; }
            }
            if (handled) break;
          }
          if (handled) break;
          for (const br of branches) {
            const picts = Array.from(br.children).filter((d) => d.localName === "pict");
            for (const pEl of picts) {
              parts.push({ html: captureOpaque(pEl, "pict"), blocks: [] });
              handled = true;
            }
            if (handled) break;
          }
          if (handled) break;
          // Preserve unhandled drawings (e.g. mixed wpg:wgp/wpc:wpc containing pictures or unknown graphicData) opaquely.
          for (const br of branches) {
            const drawings = Array.from(br.children).filter((d) => d.localName === "drawing");
            for (const d of drawings) {
              parts.push({ html: captureOpaque(d, "drawing"), blocks: [] });
              handled = true;
            }
            if (handled) break;
          }
          if (handled) break;
          stats.unsupported++; break;
        }
        case "footnoteReference": case "endnoteReference": {
          const k = c.localName === "footnoteReference" ? "fn" : "en";
          const txt = noteText[k].get(wa(c, "id") ?? "");
          if (txt === undefined) { stats.unsupported++; break; }
          noteRefs[k].push(txt);
          const n = noteRefs[k].length;
          flush();
          parts.push({ html: `<sup class="${k}ref" data-n="${n}">${noteMark(k, n)}</sup>`, blocks: [] });
          break;
        }
        case "commentReference": if (!cmts.anchors.has(wa(c, "id") ?? "") && !cmts.replyIds.has(wa(c, "id") ?? "")) stats.unsupported++; break;
        case "pict": case "object": flush(); parts.push({ html: captureOpaque(c, c.localName as "pict" | "object"), blocks: [] }); break;
        default: break;
      }
    }
    flush();
    void ctx;
    return parts;
  }

  function inlineOf(p: Element, base: RP): { html: string; blocks: string[] } {
    // returns inline html and block-level pieces (SmartArt, breaks) that must be emitted around the paragraph
    let html = "";
    const pieces: string[] = []; // sequence: paragraph html chunks and block html interleaved via markers
    const seg: string[] = [""];
    const openCm: string[] = [];
    const walk = (el: Element, ctx: { del?: boolean; link?: string }) => {
      type FldFrame = { instr: string; phase: "instr" | "result"; cachedText: string; resultHtml: string; complex: boolean };
      const fStack: FldFrame[] = [];
      const markComplex = () => { for (const f of fStack) f.complex = true; };
      const appendHtml = (s: string, plain?: string) => {
        const top = fStack[fStack.length - 1];
        if (top) {
          if (top.phase === "instr") return;
          top.resultHtml += s;
          if (plain !== undefined) top.cachedText += plain;
          else if (s) top.complex = true;
          return;
        }
        seg[seg.length - 1] += s;
      };
      const emitFieldSpan = (instr: string, cachedText: string, fallbackHtml: string) => {
        const parsed = parseBodyFieldInstr(instr);
        if (!parsed) return fallbackHtml;
        const swAttr = parsed.sw ? ` data-fswitch="${escA(parsed.sw)}"` : "";
        return `<span data-field="${escA(parsed.kind)}"${swAttr} contenteditable="false">${esc(cachedText)}</span>`;
      };
      const walkRunWithFields = (r: Element, ctxR: { del?: boolean; link?: string }) => {
        const hasFld = Array.from(r.children).some((ch) => ch.localName === "fldChar" || ch.localName === "instrText");
        if (!hasFld && fStack.length === 0) {
          for (const part of runHtml(r, base, ctxR)) {
            if (part.breakKind) { pieces.push(seg.pop()!); pieces.push(`\u0001<div class="${part.breakKind === "page" ? "pgbrk" : "colbrk"}" contenteditable="false"${part.breakKind === "column" ? ' style="break-after:column"' : ""}><span>${part.breakKind === "page" ? "Разрыв страницы" : "Разрыв столбца"}</span></div>`); seg.push(""); }
            else if (part.blocks.length) { pieces.push(seg.pop()!); part.blocks.forEach((b) => pieces.push("\u0001" + b)); seg.push(""); }
            else seg[seg.length - 1] += part.html;
          }
          return;
        }
        const rp: RP = { ...base };
        const rs = wa(kid(r, "rPr") ? kid(kid(r, "rPr"), "rStyle") : undefined, "val");
        if (rs && !/^hyperlink$/i.test(rs)) Object.assign(rp, styleR(rs));
        Object.assign(rp, rpOf(kid(r, "rPr"), themeColors));
        const fmtAttrs = fmtChangeAttrs(kid(r, "rPr"));
        let txtBuf = "";
        let plainBuf = "";
        const flushTxt = () => {
          if (!txtBuf) return;
          const h = wrapRun(txtBuf, rp);
          appendHtml(fmtAttrs ? `<span class="tc-fmt"${fmtAttrs}>${h}</span>` : h, plainBuf);
          txtBuf = "";
          plainBuf = "";
        };
        for (const ch of Array.from(r.children)) {
          if (ch.localName === "fldChar") {
            flushTxt();
            const fType = wa(ch, "fldCharType");
            if (fType === "begin") {
              markComplex();
              fStack.push({ instr: "", phase: "instr", cachedText: "", resultHtml: "", complex: false });
            } else if (fType === "separate") {
              const top = fStack[fStack.length - 1];
              if (top) top.phase = "result";
            } else if (fType === "end") {
              const done = fStack.pop();
              if (done) {
                const outFld = !done.complex ? emitFieldSpan(done.instr, done.cachedText, done.resultHtml) : done.resultHtml;
                if (fStack.length > 0) {
                  const parentFld = fStack[fStack.length - 1];
                  if (parentFld.phase === "result") { parentFld.resultHtml += outFld; parentFld.complex = true; }
                } else {
                  seg[seg.length - 1] += outFld;
                }
              }
            }
          } else if (ch.localName === "instrText") {
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") top.instr += ch.textContent ?? "";
          } else if (ch.localName === "t" || ch.localName === "delText") {
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") continue;
            const rawT = ch.textContent ?? "";
            txtBuf += esc(rawT);
            plainBuf += rawT;
          } else if (ch.localName === "tab") {
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") continue;
            flushTxt();
            appendHtml('<span style="white-space:pre">\t</span>', "\t");
          } else if (ch.localName === "noBreakHyphen") {
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") continue;
            txtBuf += "-";
            plainBuf += "-";
          } else if (ch.localName === "sym") {
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") continue;
            const symCh = String.fromCodePoint(parseInt(wa(ch, "char") ?? "20", 16) & 0xffff);
            txtBuf += esc(symCh);
            plainBuf += symCh;
          } else if (ch.localName === "br") {
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") continue;
            flushTxt();
            const bt = wa(ch, "type");
            if (bt === "page" || bt === "column") {
              markComplex();
              while (fStack.length) {
                const done = fStack.pop()!;
                seg[seg.length - 1] += done.resultHtml;
              }
              pieces.push(seg.pop()!);
              pieces.push(`\u0001<div class="${bt === "page" ? "pgbrk" : "colbrk"}" contenteditable="false"${bt === "column" ? ' style="break-after:column"' : ""}><span>${bt === "page" ? "Разрыв страницы" : "Разрыв столбца"}</span></div>`);
              seg.push("");
            } else {
              appendHtml("<br>", "\n");
              const cur = fStack[fStack.length - 1];
              if (cur) cur.complex = true;
            }
          } else if (ch.localName === "drawing" || ch.localName === "AlternateContent" || ch.localName === "footnoteReference" || ch.localName === "endnoteReference" || ch.localName === "pict" || ch.localName === "object") {
            flushTxt();
            markComplex();
            const top = fStack[fStack.length - 1];
            if (top && top.phase === "instr") continue;
            const mini = document.createElementNS(W, "r");
            const rprEl = kid(r, "rPr");
            if (rprEl) mini.appendChild(rprEl.cloneNode(true));
            mini.appendChild(ch.cloneNode(true));
            for (const part of runHtml(mini, base, ctxR)) {
              if (part.blocks.length) {
                while (fStack.length) {
                  const done = fStack.pop()!;
                  seg[seg.length - 1] += done.resultHtml;
                }
                pieces.push(seg.pop()!);
                part.blocks.forEach((b) => pieces.push("\u0001" + b));
                seg.push("");
              } else {
                appendHtml(part.html);
              }
            }
          }
        }
        flushTxt();
      };
      for (const c of Array.from(el.children)) {
        switch (c.localName) {
          case "r": {
            walkRunWithFields(c, ctx);
            break;
          }
          case "hyperlink": {
            markComplex();
            const id = c.getAttributeNS(NSW.r, "id") ?? c.getAttribute("r:id"), an = wa(c, "anchor");
            const baseTarget = id && rels[id] ? rels[id].target : "";
            const rawHref = baseTarget ? (an && !baseTarget.includes("#") ? `${baseTarget}#${an}` : baseTarget) : an ? (bmNames.has(an) ? "#bm-" : "#") + an : "";
            const href = safeHref(rawHref);
            const before = seg[seg.length - 1]; seg[seg.length - 1] = "";
            walk(c, ctx);
            const inner = seg[seg.length - 1]; seg[seg.length - 1] = before;
            appendHtml(href ? `<a href="${escA(href)}">${inner}</a>` : inner);
            break;
          }
          case "ins": case "del": {
            markComplex();
            const before = seg[seg.length - 1]; seg[seg.length - 1] = "";
            walk(c, { ...ctx, del: c.localName === "del" });
            const inner = seg[seg.length - 1]; seg[seg.length - 1] = before;
            // REV-01: keep the ORIGINAL revision id / author / date so a re-save does not rewrite history
            const rv = revAttrs(c);
            appendHtml(`<${c.localName} class="tc"${rv}>${inner}</${c.localName}>`);
            break;
          }
          case "sdt": { const sc = kid(c, "sdtContent"); if (sc) { markComplex(); walk(sc, ctx); } break; }
          case "smartTag": case "customXml": markComplex(); walk(c, ctx); break;
          case "fldSimple": {
            const instr = wa(c, "instr") ?? "";
            const parsed = parseBodyFieldInstr(instr);
            if (parsed) {
              const cached = c.textContent ?? "";
              const swAttr = parsed.sw ? ` data-fswitch="${escA(parsed.sw)}"` : "";
              appendHtml(`<span data-field="${escA(parsed.kind)}"${swAttr} contenteditable="false">${esc(cached)}</span>`, cached);
            } else {
              markComplex();
              walk(c, ctx);
            }
            break;
          }
          case "bookmarkStart": { const nm = wa(c, "name"); if (nm && !/^_GoBack$/.test(nm)) appendHtml(`<a data-bm="${escA(nm)}" id="bm-${escA(nm)}"${nm.startsWith("_") ? ' data-bm-hidden="1"' : ""}></a>`); break; }
          case "commentRangeStart": { const cid = cmts.anchors.get(wa(c, "id") ?? ""); if (cid) { appendHtml(`<span class="cm" data-cid="${cid}">`); openCm.push(wa(c, "id")!); } break; }
          case "commentRangeEnd": { const i = openCm.indexOf(wa(c, "id") ?? ""); if (i >= 0) { openCm.splice(i, 1); appendHtml("</span>"); } break; }
          case "AlternateContent": { markComplex(); const ch = kid(c, "Choice") ?? kid(c, "Fallback"); if (ch) walk(ch, ctx); break; }
          case "oMath": appendHtml(mathSpan(c, false)); break;
          case "oMathPara": for (const om of kids(c, "oMath")) appendHtml(mathSpan(om, true)); break;
          default: break;
        }
      }
      // Close any unclosed complex field frames without dropping their cached result HTML.
      while (fStack.length) {
        const done = fStack.pop()!;
        if (done.resultHtml) {
          if (fStack.length) fStack[fStack.length - 1].resultHtml += done.resultHtml;
          else seg[seg.length - 1] += done.resultHtml;
        }
      }
    };
    walk(p, {});
    for (let i = openCm.length; i > 0; i--) seg[seg.length - 1] += "</span>"; // a range that ends in a later paragraph is closed at the end of this one
    html = seg.join("");
    pieces.push(html);
    return { html: "", blocks: pieces };
  }

  function paragraph(p: Element, inCell = false, cellBaseR?: RP): { html: string; list?: { numId: string; lvl: number } ; inner: string; plain: boolean; css: string; tag: string } | { raw: string } {
    stats.paragraphs++;
    const ppr = kid(p, "pPr");
    const sid = wa(kid(ppr, "pStyle"), "val") ?? undefined;
    const hl = headingLevel(sid);
    const pp: PP = { ...(hl ? {} : styleP(sid)), ...ppOf(ppr, themeColors) };
    const base: RP = { ...(cellBaseR ?? {}), ...(hl ? {} : styleR(sid)) };
    const numPr = kid(ppr, "numPr");
    const numId = wa(kid(numPr, "numId"), "val"), lvl = +(wa(kid(numPr, "ilvl"), "val") ?? 0);
    const isList = !!numPr && !!numId && numId !== "0" && !hl && !inCell;
    const { blocks } = inlineOf(p, base);
    const tag = hl ? `h${hl}` : "p";
    const css = ppCss(pp, isList);
    // blocks: alternating paragraph chunks and \u0001-prefixed block html
    const chunks = blocks.filter((b) => b !== "" || blocks.length === 1);
    const body = chunks.map((b) => (b.startsWith("\u0001") ? b.slice(1) : null));
    const pSect = kid(ppr, "sectPr");
    let secBrk = "";
    if (pSect && !inCell) {
      const bType = (wa(kid(pSect, "type"), "val") ?? "nextPage").toLowerCase();
      const normType = bType === "continuous" ? "continuous" : bType === "evenpage" ? "evenPage" : bType === "oddpage" ? "oddPage" : "nextPage";
      const lbl = normType === "continuous" ? "Разрыв раздела (непрерывный)" : normType === "evenPage" ? "Разрыв раздела (чётная страница)" : normType === "oddPage" ? "Разрыв раздела (нечётная страница)" : "Разрыв раздела (со следующей страницы)";
      const spJson = parseSectPrToMeta(pSect);
      const secIdx = sectElsForHF.length;
      sectElsForHF.push(pSect);
      secBrk = `<div class="secbrk" data-break="${normType}" data-sec-idx="${secIdx}"${spJson ? ` data-sec-page="${escA(JSON.stringify(spJson))}"` : ""} contenteditable="false"><span>${lbl}</span></div>`;
    }
    if (body.every((b) => b === null)) {
      const inner = chunks.join("") || "<br>";
      if (secBrk) return { raw: `<${tag}${css}>${inner}</${tag}>${secBrk}` };
      return { html: `<${tag}${css}>${inner}</${tag}>`, list: isList ? { numId: numId!, lvl } : undefined, inner, plain: true, css, tag };
    }
    let html = "";
    chunks.forEach((b, i) => { html += body[i] !== null ? body[i] : b ? `<${tag}${css}>${b}</${tag}>` : ""; });
    return { raw: html + secBrk };
  }

  function openList(numId: string, lvl: number, pp: string) {
    const na = numAbs.get(numId);
    const f = na ? (na.fmt.get(lvl) ?? absFmt.get(`${na.abs}:${lvl}`)) : undefined;
    const fmt = f?.fmt ?? "decimal";
    const bullet = fmt === "bullet" || fmt === "none";
    const tag = bullet ? "ul" : "ol";
    const key = `${numId}:${lvl}`;
    const prev = counters.get(key);
    const start = prev !== undefined ? prev + 1 : na?.start.get(lvl) ?? f?.start ?? 1;
    counters.set(key, start - 1);
    stats.lists++;
    out.push(`<${tag}${!bullet && start !== 1 ? ` start="${start}"` : ""}${!bullet && FMT[fmt] && FMT[fmt] !== "decimal" ? ` style="list-style-type:${FMT[fmt]}"` : ""}><li${pp}>`);
    olStack.push({ numId, lvl, tag });
  }
  function emitListItem(numId: string, lvl: number, inner: string, css: string) {
    const top = olStack[olStack.length - 1];
    if (top && top.numId === numId && top.lvl === lvl) { out.push(`</li><li${css}>`); }
    else if (top && lvl > top.lvl) { openList(numId, lvl, css); }
    else {
      closeTo(lvl);
      const t2 = olStack[olStack.length - 1];
      if (t2 && t2.numId === numId && t2.lvl === lvl) out.push(`</li><li${css}>`);
      else { if (t2 && t2.lvl === lvl) out.push(`</li></${olStack.pop()!.tag}>`); openList(numId, lvl, css); }
    }
    const k = `${numId}:${lvl}`; counters.set(k, (counters.get(k) ?? 0) + 1);
    out.push(inner);
  }

  function cellBlocks(tc: Element, cellBaseR?: RP): string {
    const saveOut = out.splice(0, out.length), saveStack = olStack; olStack = [];
    body(tc, true, cellBaseR);
    const inner = out.splice(0, out.length).join(""); out.push(...saveOut); olStack = saveStack;
    // Unwrap a single *unstyled* paragraph to keep cell HTML lean; preserve formatting when the paragraph carries style/data attrs!
    const plain = /^<p>((?:(?!<\/?p[ >]).)*)<\/p>$/s.exec(inner);
    if (plain) return plain[1];
    return inner.replace(/<p(\s[^>]*)?>/g, (m, attrs = "") => attrs.includes('style="') ? m.replace('style="', 'style="margin:0;') : `<p${attrs} style="margin:0">`);
  }
  const marPx = (marEl: Element | undefined, side: "top" | "left" | "bottom" | "right"): number | null => {
    const e = kid(marEl, side) ?? (side === "left" ? kid(marEl, "start") : side === "right" ? kid(marEl, "end") : undefined);
    const v = wa(e, "w");
    if (v === null || v === "") return null;
    const ty = (wa(e, "type") ?? "dxa").toLowerCase();
    if (ty === "nil") return 0;
    const n = +v;
    return Number.isFinite(n) && n >= 0 ? Math.round((n / 15) * 10) / 10 : null;
  };
  const readTblBordersMap = (bdrEl: Element | undefined): Partial<Record<"top" | "left" | "bottom" | "right" | "insideH" | "insideV", BdrSide>> => {
    const m: Partial<Record<"top" | "left" | "bottom" | "right" | "insideH" | "insideV", BdrSide>> = {};
    if (!bdrEl) return m;
    for (const s of ["top", "left", "bottom", "right", "insideH", "insideV"] as const) {
      const el = kid(bdrEl, s) ?? (s === "left" ? kid(bdrEl, "start") : s === "right" ? kid(bdrEl, "end") : undefined);
      const parsed = parseWmlBorderEl(el, themeColors);
      if (parsed) m[s] = parsed;
    }
    return m;
  };
  function table(t: Element, hasNextSibling: boolean) {
    stats.tables++;
    closeAll();
    const tp = kid(t, "tblPr");
    const tblStyleId = wa(kid(tp, "tblStyle"), "val") ?? undefined;
    const tblStyleChain = tblStyleId ? chain(tblStyleId) : [];
    // Merge table-level borders: tblStyle base < direct tblPr/tblBorders
    const styleTblBdrs = Object.assign({}, ...tblStyleChain.map((s) => readTblBordersMap(kid(s.tblPr, "tblBorders"))));
    const directTblBdrs = readTblBordersMap(kid(tp, "tblBorders"));
    const mergedTblBdrs: Partial<Record<"top" | "left" | "bottom" | "right" | "insideH" | "insideV", BdrSide>> = { ...styleTblBdrs, ...directTblBdrs };
    const hasExplicitTblBdr = Object.keys(directTblBdrs).length > 0 || Object.keys(styleTblBdrs).length > 0;
    const allNone = hasExplicitTblBdr && (["top", "left", "bottom", "right", "insideH", "insideV"] as const).every((s) => !mergedTblBdrs[s] || mergedTblBdrs[s]!.none);
    // Merge table-level shading & cell margins
    const styleTblShd = tblStyleChain.map((s) => resolveWmlShd(kid(s.tblPr, "shd"), themeColors)).filter(Boolean).pop();
    const tblShd = resolveWmlShd(kid(tp, "shd"), themeColors) ?? styleTblShd;
    const styleTblMar = tblStyleChain.map((s) => kid(s.tblPr, "tblCellMar")).filter(Boolean).pop();
    const tblMar = kid(tp, "tblCellMar") ?? styleTblMar;
    // Conditional table style lookup (tblLook + tblStylePr)
    const lookEl = kid(tp, "tblLook");
    const lookBits = lookEl && wa(lookEl, "val") ? parseInt(wa(lookEl, "val")!, 16) : 0;
    const lookFlag = (attr: string, bit: number, def = false): boolean => {
      if (!lookEl) return def;
      const v = wa(lookEl, attr);
      if (v !== null) return !["0", "false", "off"].includes(v.toLowerCase());
      return lookBits ? (lookBits & bit) !== 0 : def;
    };
    const lFirstRow = lookFlag("firstRow", 0x0020);
    const lLastRow = lookFlag("lastRow", 0x0040);
    const lFirstCol = lookFlag("firstColumn", 0x0080);
    const lLastCol = lookFlag("lastColumn", 0x0100);
    const lBandH = lookEl ? !lookFlag("noHBand", 0x0200, true) : false;
    const lBandV = lookEl ? !lookFlag("noVBand", 0x0400, true) : false;
    const condOf = (condKey: string) => {
      let shd: string | undefined;
      let bdrs: Partial<Record<"top" | "left" | "bottom" | "right" | "insideH" | "insideV", BdrSide>> = {};
      let rp: RP = {};
      for (const s of tblStyleChain) {
        const cp = s.cond?.[condKey];
        if (!cp) continue;
        const cShd = resolveWmlShd(kid(cp.tcPr, "shd"), themeColors);
        if (cShd) shd = cShd;
        bdrs = { ...bdrs, ...readTblBordersMap(kid(cp.tcPr, "tcBorders")) };
        if (cp.rPr) rp = { ...rp, ...rpOf(cp.rPr, themeColors) };
      }
      return { shd, bdrs, rp };
    };
    // Table width / alignment / indent
    const tblWEl = kid(tp, "tblW");
    const tblWVal = tblWEl ? +(wa(tblWEl, "w") ?? 0) : 0;
    const tblWType = (wa(tblWEl, "type") ?? "auto").toLowerCase();
    const tblStyleCss: string[] = [];
    if (tblWType === "pct" && tblWVal > 0 && tblWVal < 5000) tblStyleCss.push(`width:${Math.round((tblWVal / 50) * 100) / 100}%`);
    else if (tblWType === "dxa" && tblWVal > 0) tblStyleCss.push(`width:${px(tblWVal / 15)}`);
    const tblJc = (wa(kid(tp, "jc"), "val") ?? "").toLowerCase();
    let tblJcAttr = "";
    if (tblJc === "center") { tblStyleCss.push("margin-left:auto", "margin-right:auto"); tblJcAttr = ' data-tbl-jc="center"'; }
    else if (tblJc === "right" || tblJc === "end") { tblStyleCss.push("margin-left:auto"); tblJcAttr = ' data-tbl-jc="right"'; }
    else {
      const indEl = kid(tp, "tblInd");
      const indW = indEl && (wa(indEl, "type") ?? "dxa") === "dxa" ? +(wa(indEl, "w") ?? 0) : 0;
      if (indW > 0) tblStyleCss.push(`margin-left:${px(indW / 15)}`);
    }
    if (tblShd) tblStyleCss.push(`background-color:${tblShd}`);
    // Grid + cell geometry (honoring gridBefore/gridAfter, gridSpan, vMerge)
    const rawGrid = kids(kid(t, "tblGrid"), "gridCol").map((g) => +(wa(g, "w") ?? 0) / 15);
    type Cell = { el: Element; c: number; cs: number; rs: number; r: number };
    const rows = kids(t, "tr");
    const cells: Cell[] = [], ownerAt = new Map<number, Cell>();
    const rowMeta = rows.map((tr) => {
      const trp = kid(tr, "trPr");
      return {
        before: Math.max(0, +(wa(kid(trp, "gridBefore"), "val") ?? 0) || 0),
        after: Math.max(0, +(wa(kid(trp, "gridAfter"), "val") ?? 0) || 0),
        hdr: !!kid(trp, "tblHeader"),
        cantSplit: !!kid(trp, "cantSplit"),
        hh: wa(kid(trp, "trHeight"), "val"),
        hRule: (wa(kid(trp, "trHeight"), "hRule") ?? "").toLowerCase(),
      };
    });
    let maxCol = rawGrid.length;
    rows.forEach((tr, r) => {
      let c = rowMeta[r].before;
      for (const tc of kids(tr, "tc")) {
        const tcp = kid(tc, "tcPr"), cs = Math.max(1, +(wa(kid(tcp, "gridSpan"), "val") ?? 1) || 1), vm = kid(tcp, "vMerge");
        if (vm && (wa(vm, "val") ?? "continue") === "continue") { const o = ownerAt.get(c); if (o) o.rs++; c += cs; continue; }
        const cell: Cell = { el: tc, c, cs, rs: 1, r }; cells.push(cell); for (let k = 0; k < cs; k++) ownerAt.set(c + k, cell); c += cs;
      }
      maxCol = Math.max(maxCol, c + rowMeta[r].after);
    });
    // Build <colgroup> from tblGrid (or fallback tcW) — works even when row 0 has colspan > 1!
    let colgroup = "";
    const colWidths = rawGrid.length ? rawGrid : Array.from({ length: maxCol }, (_, ci) => {
      const single = cells.find((cl) => cl.c === ci && cl.cs === 1);
      const tcw = kid(kid(single?.el, "tcPr"), "tcW");
      return tcw && (wa(tcw, "type") ?? "dxa") === "dxa" ? +(wa(tcw, "w") ?? 0) / 15 : 0;
    });
    const gridTotal = colWidths.reduce((a, b) => a + (b > 0 ? b : 0), 0);
    if (colWidths.length && colWidths.every((w) => w > 0) && gridTotal > 0) {
      colgroup = `<colgroup>${colWidths.map((w) => `<col style="width:${((w / gridTotal) * 100).toFixed(2)}%">`).join("")}</colgroup>`;
    }
    const tblClasses = ["wt"];
    if (allNone) tblClasses.push("none");
    // Only add opt-* classes when table has explicit non-default conditional styling
    const hasCondStyles = tblStyleChain.some((s) => !!s.cond);
    if (hasCondStyles && lFirstRow) tblClasses.push("opt-hdr");
    if (hasCondStyles && lLastRow) tblClasses.push("opt-total");
    if (hasCondStyles && lFirstCol) tblClasses.push("opt-first");
    if (hasCondStyles && lLastCol) tblClasses.push("opt-last");
    if (hasCondStyles && lBandH) tblClasses.push("opt-brows");
    if (hasCondStyles && lBandV) tblClasses.push("opt-bcols");
    const tblStyleAttr = tblStyleCss.length ? ` style="${tblStyleCss.join(";")}"` : "";
    let h = `<table class="${tblClasses.join(" ")}"${tblJcAttr}${tblStyleAttr}>${colgroup}`;
    const hasHead = rowMeta.length > 0 && rowMeta[0].hdr;
    const headEndIdx = hasHead ? rowMeta.findIndex((m) => !m.hdr) : 0;
    const splitHead = hasHead && headEndIdx > 0; // avoid empty <tbody> when all rows have tblHeader
    let inHead = false, inBody = false;
    const baseStyleTcShd = tblStyleChain.map((s) => resolveWmlShd(kid(s.tcPr, "shd"), themeColors)).filter(Boolean).pop();
    const baseStyleMar = tblStyleChain.map((s) => kid(s.tcPr, "tcMar")).filter(Boolean).pop();
    let bodyRowCounter = 0;
    rows.forEach((_tr, r) => {
      const rm = rowMeta[r];
      const wantHead = splitHead && r < headEndIdx;
      if (wantHead && !inHead) { h += "<thead>"; inHead = true; }
      if (!wantHead && inHead) { h += "</thead>"; inHead = false; }
      if (!wantHead && !inBody) { h += "<tbody>"; inBody = true; }
      if (!wantHead && !(lFirstRow && r === 0)) bodyRowCounter++;
      const trCss: string[] = [];
      if (rm.hh && +rm.hh > 0) trCss.push(`height:${px(+rm.hh / 15)}`);
      if (rm.cantSplit) trCss.push("break-inside:avoid");
      h += `<tr${rm.hh && rm.hRule === "exact" ? ' data-hrule="exact"' : ""}${trCss.length ? ` style="${trCss.join(";")}"` : ""}>`;
      if (rm.before > 0) h += `<td colspan="${rm.before}" style="border:none;background:transparent"><br></td>`;
      const isFirstRow = r === 0;
      const isLastRow = r === rows.length - 1;
      for (const cell of cells.filter((x) => x.r === r)) {
        const tcp = kid(cell.el, "tcPr");
        const isFirstCol = cell.c === 0;
        const isLastCol = cell.c + cell.cs >= maxCol;
        // Apply tblStylePr conditionals in ECMA-376 priority order (low -> high)
        const conds: string[] = [];
        if (lBandV) conds.push(cell.c % 2 === 0 ? "band1Vert" : "band2Vert");
        if (lBandH && !wantHead && !(lLastRow && isLastRow)) conds.push(bodyRowCounter % 2 === 1 ? "band1Horz" : "band2Horz");
        if (lFirstCol && isFirstCol) conds.push("firstCol");
        if (lLastCol && isLastCol) conds.push("lastCol");
        if (lFirstRow && isFirstRow) conds.push("firstRow");
        if (lLastRow && isLastRow) conds.push("lastRow");
        if (lFirstRow && lFirstCol && isFirstRow && isFirstCol) conds.push("nwCell");
        if (lFirstRow && lLastCol && isFirstRow && isLastCol) conds.push("neCell");
        if (lLastRow && lFirstCol && isLastRow && isFirstCol) conds.push("swCell");
        if (lLastRow && lLastCol && isLastRow && isLastCol) conds.push("seCell");
        let condShd: string | undefined;
        let condBdrs: Partial<Record<"top" | "left" | "bottom" | "right" | "insideH" | "insideV", BdrSide>> = {};
        let condRP: RP = {};
        for (const ck of conds) {
          const co = condOf(ck);
          if (co.shd) condShd = co.shd;
          condBdrs = { ...condBdrs, ...co.bdrs };
          condRP = { ...condRP, ...co.rp };
        }
        const fill = resolveWmlShd(kid(tcp, "shd"), themeColors) ?? condShd ?? baseStyleTcShd;
        const va = wa(kid(tcp, "vAlign"), "val");
        const directCellBdrs = readTblBordersMap(kid(tcp, "tcBorders"));
        const cellCss: string[] = [];
        if (fill) cellCss.push(`background-color:${fill}`);
        if (va === "center") cellCss.push("vertical-align:middle");
        else if (va === "bottom") cellCss.push("vertical-align:bottom");
        // Width: preserve explicit % or px on single-span cells when no colgroup was built
        if (!colgroup && cell.cs === 1) {
          const tcw = kid(tcp, "tcW");
          const wType = (wa(tcw, "type") ?? "dxa").toLowerCase();
          const wVal = +(wa(tcw, "w") ?? 0);
          if (wType === "pct" && wVal > 0) cellCss.push(`width:${Math.round((wVal / 50) * 100) / 100}%`);
          else if (wType === "dxa" && wVal > 0) cellCss.push(`width:${px(wVal / 15)}`);
          else if (rawGrid[cell.c] > 0) cellCss.push(`width:${px(rawGrid[cell.c])}`);
        }
        // Per-side borders (skip emitting redundant border CSS when table is allNone and cell has no override)
        if (!allNone || Object.keys(directCellBdrs).length > 0) {
          for (const side of ["top", "left", "bottom", "right"] as const) {
            const isOuter = (side === "top" && isFirstRow)
              || (side === "bottom" && (cell.r + cell.rs >= rows.length))
              || (side === "left" && isFirstCol)
              || (side === "right" && isLastCol);
            const fallbackKey = isOuter ? side : (side === "top" || side === "bottom" ? "insideH" : "insideV");
            const b = directCellBdrs[side] ?? condBdrs[side] ?? condBdrs[fallbackKey] ?? mergedTblBdrs[fallbackKey] ?? mergedTblBdrs[side];
            if (b && (hasExplicitTblBdr || directCellBdrs[side] || condBdrs[side])) {
              cellCss.push(`border-${side}:${b.none ? "none" : b.css}`);
            }
          }
        }
        // Per-cell / table cell padding (tcMar > tblCellMar)
        const tcMarEl = kid(tcp, "tcMar") ?? baseStyleMar;
        const pT = marPx(tcMarEl, "top") ?? marPx(tblMar, "top");
        const pR = marPx(tcMarEl, "right") ?? marPx(tblMar, "right");
        const pB = marPx(tcMarEl, "bottom") ?? marPx(tblMar, "bottom");
        const pL = marPx(tcMarEl, "left") ?? marPx(tblMar, "left");
        if (pT !== null || pR !== null || pB !== null || pL !== null) {
          // Only emit inline padding when it differs from AuraWord's default CSS (4px 8px)
          const tVal = pT ?? 4, rVal = pR ?? 8, bVal = pB ?? 4, lVal = pL ?? 8;
          if (Math.abs(tVal - 4) > 0.5 || Math.abs(bVal - 4) > 0.5 || Math.abs(rVal - 8) > 0.5 || Math.abs(lVal - 8) > 0.5) {
            cellCss.push(`padding:${tVal}px ${rVal}px ${bVal}px ${lVal}px`);
          }
        }
        if (kid(tcp, "noWrap")) cellCss.push("white-space:nowrap");
        const td = wa(kid(tcp, "textDirection"), "val");
        if (td === "btLr" || td === "tbRl") cellCss.push("writing-mode:vertical-rl");
        const cellTag = wantHead ? "th" : "td";
        const cellInner = cellBlocks(cell.el, Object.keys(condRP).length ? condRP : undefined) || "<br>";
        const fMatch = /^<p([^>]*)>\s*<span data-field="=" data-fswitch="([^"]*)" contenteditable="false">([\s\S]*?)<\/span>\s*<\/p>$/i.exec(cellInner.trim());
        const unescAttr = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
        const fAttr = fMatch ? ` data-tbl-formula="=${escA(unescAttr(fMatch[2]))}"` : "";
        const finalInner = fMatch ? (fMatch[1].trim() ? `<p${fMatch[1]}>${fMatch[3] || "<br>"}</p>` : (fMatch[3] || "<br>")) : cellInner;
        h += `<${cellTag}${cell.cs > 1 ? ` colspan="${cell.cs}"` : ""}${cell.rs > 1 ? ` rowspan="${cell.rs}"` : ""}${fAttr}${cellCss.length ? ` style="${cellCss.join(";")}"` : ""}>${finalInner}</${cellTag}>`;
      }
      if (rm.after > 0) h += `<td colspan="${rm.after}" style="border:none;background:transparent"><br></td>`;
      h += "</tr>";
    });
    h += inHead ? "</thead></table>" : "</tbody></table>";
    out.push(h);
    if (!hasNextSibling) out.push("<p><br></p>");
  }
  function txbxHtml(tb: Element): string {
    const saved = olStack; olStack = [];
    const mark = out.length; body(tb, true);
    const html = out.splice(mark).join("");
    olStack = saved; return html;
  }
  function body(parent: Element, inCell = false, cellBaseR?: RP) {
    const chList = Array.from(parent.children);
    for (let idx = 0; idx < chList.length; idx++) {
      const c = chList[idx];
      switch (c.localName) {
        case "p": {
          // ECMA-376 §17.3.1.11: merge standalone w:framePr w:dropCap paragraph back into the following paragraph.
          const fp = kid(kid(c, "pPr"), "framePr");
          const dcAttr = fp ? wa(fp, "dropCap") : null;
          if (dcAttr === "drop" || dcAttr === "margin") {
            const nextEl = chList[idx + 1];
            const dcText = (c.textContent ?? "").replace(/\r?\n/g, "");
            const dcSimple = c.getElementsByTagNameNS(W, "instrText").length === 0 && c.getElementsByTagNameNS(W, "drawing").length === 0;
            if (dcText && dcSimple && nextEl && nextEl.localName === "p" && !shapeOnly(nextEl)) {
              const nextR = paragraph(nextEl, inCell, cellBaseR);
              if (!("raw" in nextR) && !nextR.list && /^<p\b/i.test(nextR.html)) {
                const dcMode = dcAttr === "margin" ? "margin" : "dropped";
                const dcLines = Math.max(1, Math.min(10, Math.round(+(wa(fp, "lines") ?? 3) || 3)));
                const dcHSpaceTw = +(wa(fp, "hSpace") ?? 0) || 0;
                const dcDistCm = +(dcHSpaceTw / TWIPS_PER_CM).toFixed(2);
                const firstR = kid(c, "r");
                const dcRp = rpOf(kid(firstR, "rPr"), themeColors);
                const dcFont = (dcRp.font || "").trim();
                const dcFontCss = dcFont ? (/\s/.test(dcFont) ? `'${dcFont.replace(/'/g, "")}'` : dcFont) : "";
                let dcFormatted = esc(dcText);
                if (dcRp.u) dcFormatted = `<u>${dcFormatted}</u>`;
                if (dcRp.i) dcFormatted = `<em>${dcFormatted}</em>`;
                if (dcRp.b) dcFormatted = `<strong>${dcFormatted}</strong>`;
                if (dcRp.color) dcFormatted = `<span style="color:${escA(dcRp.color)}">${dcFormatted}</span>`;
                const dcCls = dcMode === "margin" ? "aw-dropcap aw-dropcap-margin" : "aw-dropcap";
                const dcData = `data-dropcap="${dcMode}" data-dropcap-lines="${dcLines}"${dcFont ? ` data-dropcap-font="${escA(dcFont)}"` : ""} data-dropcap-dist="${dcDistCm}"`;
                const dcVars = `--aw-dc-lines:${dcLines};${dcFontCss ? `--aw-dc-font:${escA(dcFontCss)};` : ""}--aw-dc-dist:${dcDistCm}cm`;
                let merged = nextR.html.replace(/^<p([^>]*)>/i, (_m, attrs: string) => {
                  const withCls = /\bclass="([^"]*)"/i.test(attrs)
                    ? attrs.replace(/\bclass="([^"]*)"/i, `class="$1 ${dcCls}"`)
                    : `${attrs} class="${dcCls}"`;
                  const withStyle = /\bstyle="([^"]*)"/i.test(withCls)
                    ? withCls.replace(/\bstyle="([^"]*)"/i, `style="$1;${dcVars}"`)
                    : `${withCls} style="${dcVars}"`;
                  return `<p${withStyle} ${dcData}>${dcFormatted}`;
                });
                closeAll();
                out.push(merged);
                idx++;
                break;
              }
            }
          }
          if (shapeOnly(c)) { closeAll(); for (const r of Array.from(c.children).filter((k) => k.localName === "r")) for (const d of drawingsOf(r)) { const sa = saHtml.get(d); if (sa) { stats.smartart++; out.push(sa); continue; } const shp = shapeFromDrawing(d, txbxHtml, place, ++zc); if (shp) { stats.shapes++; out.push(shp); continue; } out.push(`<p>${captureOpaque(d, "drawing")}</p>`); } break; }
          const r = paragraph(c, inCell, cellBaseR);
          if ("raw" in r) { closeAll(); out.push(r.raw); break; }
          if (r.list) { const li = r.css; emitListItem(r.list.numId, r.list.lvl, r.inner, li); }
          else { closeAll(); out.push(r.html); }
          break;
        }
        case "tbl": {
          const next = chList[idx + 1];
          const hasNext = !!next && next.localName !== "sectPr";
          table(c, hasNext);
          break;
        }
        case "sdt": { const sc = kid(c, "sdtContent"); if (sc) body(sc, inCell, cellBaseR); break; }
        case "customXml": case "ins": body(c, inCell, cellBaseR); break;
        default: break;
      }
    }
    closeAll();
  }
  const sectElsForHF: Element[] = [];
  function parseSectPrToMeta(s: Element): Record<string, unknown> {
    const meta: Record<string, unknown> = {};
    const sz = kid(s, "pgSz"), mar = kid(s, "pgMar");
    if (sz) {
      const wTw = +(wa(sz, "w") ?? 11906), hTw = +(wa(sz, "h") ?? 16838);
      const land = wa(sz, "orient") === "landscape" || wTw > hTw;
      meta.landscape = land;
      meta.w = +(wTw / TWIPS_PER_CM).toFixed(2);
      meta.h = +(hTw / TWIPS_PER_CM).toFixed(2);
    }
    if (mar) {
      meta.margins = {
        t: +(+(wa(mar, "top") ?? 1134) / TWIPS_PER_CM).toFixed(2),
        r: +(+(wa(mar, "right") ?? 1134) / TWIPS_PER_CM).toFixed(2),
        b: +(+(wa(mar, "bottom") ?? 1134) / TWIPS_PER_CM).toFixed(2),
        l: +(+(wa(mar, "left") ?? 1134) / TWIPS_PER_CM).toFixed(2),
      };
      const gut = +(wa(mar, "gutter") ?? 0);
      if (gut > 0) meta.gutter = +(gut / TWIPS_PER_CM).toFixed(2);
      const hdrAttr = wa(mar, "header");
      if (hdrAttr !== null && Number.isFinite(+hdrAttr)) meta.headerDistCm = +(+hdrAttr / TWIPS_PER_CM).toFixed(2);
      const ftrAttr = wa(mar, "footer");
      if (ftrAttr !== null && Number.isFinite(+ftrAttr)) meta.footerDistCm = +(+ftrAttr / TWIPS_PER_CM).toFixed(2);
    }
    const cols = kid(s, "cols");
    if (cols) {
      const n = +(wa(cols, "num") ?? 1);
      if (n > 1) meta.columns = Math.min(12, n);
      const sp = wa(cols, "space");
      if (sp) meta.colSpacingCm = +(+(sp) / TWIPS_PER_CM).toFixed(2);
      if (wa(cols, "sep") === "1" || wa(cols, "sep") === "true" || (cols.getAttributeNS(W, "sep") !== null && wa(cols, "sep") !== "0")) meta.colSep = true;
      const colKids = kids(cols, "col");
      if (colKids.length >= 2) {
        meta.colWidthsCm = colKids.map((ck) => +(+(wa(ck, "w") ?? 0) / TWIPS_PER_CM).toFixed(2));
        if (!meta.columns) meta.columns = Math.min(12, colKids.length);
      }
    }
    const pb = kid(s, "pgBorders");
    if (pb) {
      meta.borders = true;
      const sideOn = (nm: string) => { const e = kid(pb, nm); return !!e && !["nil", "none"].includes(wa(e, "val") ?? ""); };
      const sample = kid(pb, "top") ?? kid(pb, "left") ?? kid(pb, "bottom") ?? kid(pb, "right");
      const rawStyle = (sample ? wa(sample, "val") : null) ?? "single";
      const normStyle = rawStyle === "double" ? "double" : rawStyle === "dashed" ? "dashed" : rawStyle === "dotted" ? "dotted" : rawStyle === "thick" ? "thick" : rawStyle === "dotDash" ? "dotDash" : rawStyle === "triple" ? "triple" : "single";
      const rawCol = sample ? wa(sample, "color") : null;
      meta.pageBorderCfg = {
        sides: { t: sideOn("top"), r: sideOn("right"), b: sideOn("bottom"), l: sideOn("left") },
        style: normStyle,
        color: rawCol && rawCol !== "auto" && /^[0-9a-f]{6}$/i.test(rawCol) ? "#" + rawCol.toLowerCase() : "#000000",
        widthPt: sample && wa(sample, "sz") ? Math.max(0.5, +(wa(sample, "sz")!) / 8) : 1,
        spacePt: sample && wa(sample, "space") ? +(wa(sample, "space")!) : 24,
        firstOnly: wa(pb, "display") === "firstPage",
      };
    }
    const ln = kid(s, "lnNumType");
    if (ln) {
      meta.lineNumbers = true;
      const rst = wa(ln, "restart");
      if (rst === "newPage" || rst === "newSection" || rst === "continuous") meta.lineNumRestart = rst;
      const cb = wa(ln, "countBy");
      if (cb && +cb > 0) meta.lineNumCountBy = +cb;
      const dist = wa(ln, "distance");
      if (dist && +dist > 0) meta.lineNumDistCm = +(+(dist) / TWIPS_PER_CM).toFixed(2);
    }
    const pn = kid(s, "pgNumType");
    if (pn) {
      const st = wa(pn, "start");
      if (st !== null && !isNaN(+st)) meta.pageNumStart = +st;
    }
    if (kid(s, "titlePg")) meta.titlePg = true;
    return meta;
  }

  const bodyEl = doc.getElementsByTagNameNS(W, "body")[0];
  body(bodyEl);
  // an empty trailing paragraph produced after the last table is harmless; Word always needs one
  let html = out.join("");
  if (!html.trim()) html = "<p><br></p>";

  /* page setup + header/footer */
  const area = (k: "fn" | "en") => noteRefs[k].length ? `<div class="${k}-area">${k === "en" ? '<p class="note-head">Концевые сноски</p>' : "<hr>"}${noteRefs[k].map((t, i) => `<p class="note-item" data-note-id="${i + 1}"><sup>${noteMark(k, i + 1)}</sup> ${t}</p>`).join("")}</div>` : "";
  // Populate per-section HF metadata on intermediate .secbrk elements
  for (let i = 0; i < sectElsForHF.length; i++) {
    const sEl = sectElsForHF[i];
    const hfObj: Record<string, string> = {};
    let hasAnyRef = false;
    for (const k of ["header", "footer"] as const) {
      for (const variant of ["default", "first", "even"] as const) {
        const ref = kids(sEl, k + "Reference").find((e) => (wa(e, "type") ?? "default") === variant);
        const id = ref?.getAttributeNS(NSW.r, "id") ?? ref?.getAttribute("r:id");
        if (id) {
          hasAnyRef = true;
          const x = await readRel(id);
          if (x) {
            const t = hfOoxmlToHtml(x);
            if (t.html) {
              const key = variant === "default" ? k : variant === "first" ? (k === "header" ? "firstHeader" : "firstFooter") : (k === "header" ? "evenHeader" : "evenFooter");
              hfObj[key] = t.html;
            }
          }
        }
      }
    }
    const marker = `data-sec-idx="${i}"`;
    if (hasAnyRef && Object.keys(hfObj).length) {
      html = html.replace(marker, `${marker} data-sec-link="0" data-sec-hf="${escA(JSON.stringify(hfObj))}"`);
    } else if (i > 0) {
      html = html.replace(marker, `${marker} data-sec-link="1"`);
    }
  }
  const res: ReadResult = { html: html + area("fn") + area("en"), stats };
  const allSectCount = bodyEl.getElementsByTagNameNS(W, "sectPr").length;
  res.sectionsCount = Math.max(1, allSectCount);
  const sect = Array.from(bodyEl.children).filter((e) => e.localName === "sectPr").pop();
  let evenOdd = false;
  let mirrorMargins = false;
  try {
    const sf = zip.file("word/settings.xml");
    if (sf) {
      const sd = parse(await sf.async("string"));
      evenOdd = sd.getElementsByTagNameNS(W, "evenAndOddHeaders").length > 0;
      mirrorMargins = sd.getElementsByTagNameNS(W, "mirrorMargins").length > 0;
    }
  } catch { /* optional settings */ }
  if (sect) {
    const parsed = parseSectPrToMeta(sect) as unknown as NonNullable<ReadResult["page"]>;
    if (parsed.landscape !== undefined || parsed.w !== undefined) {
      res.page = { ...parsed, landscape: !!parsed.landscape };
      if (evenOdd) res.page.evenOddHeaders = true;
      if (mirrorMargins) res.page.mirrorMargins = true;
      const bgc = Array.from(bodyEl.parentElement?.children ?? []).find((e) => e.localName === "background");
      const col = bgc ? wa(bgc, "color") : undefined;
      if (col && /^[0-9a-f]{6}$/i.test(col)) res.page.color = "#" + col.toLowerCase();
    }
    for (const k of ["header", "footer"] as const) {
      for (const variant of ["default", "first", "even"] as const) {
        const ref = kids(sect, k + "Reference").find((e) => (wa(e, "type") ?? "default") === variant);
        const id = ref?.getAttributeNS(NSW.r, "id") ?? ref?.getAttribute("r:id");
        if (id) {
          const x = await readRel(id);
          if (x) {
            const t = hfOoxmlToHtml(x);
            if (t.html) {
              if (variant === "default") res[k] = t.html;
              else if (variant === "first") res[k === "header" ? "headerFirst" : "footerFirst"] = t.html;
              else res[k === "header" ? "headerEven" : "footerEven"] = t.html;
            }
          }
        }
      }
    }
  }
  try { res.props = readProps(await zip.file("docProps/core.xml")?.async("string"), await zip.file("docProps/app.xml")?.async("string"), await zip.file("docProps/custom.xml")?.async("string")); } catch { /* damaged properties never block opening */ }
  if (cmts.list.length) {
    const extractSpanText = (htmlStr: string, cid: string): string => {
      const marker = `<span class="cm" data-cid="${cid}">`;
      const start = htmlStr.indexOf(marker);
      if (start < 0) return "";
      let i = start + marker.length;
      let depth = 1;
      const openRe = /<span\b[^>]*>/gi;
      const closeRe = /<\/span>/gi;
      while (i < htmlStr.length && depth > 0) {
        openRe.lastIndex = i;
        closeRe.lastIndex = i;
        const mOpen = openRe.exec(htmlStr);
        const mClose = closeRe.exec(htmlStr);
        if (!mClose) break;
        if (mOpen && mOpen.index < mClose.index) { depth++; i = openRe.lastIndex; }
        else {
          depth--;
          if (depth === 0) return htmlStr.slice(start + marker.length, mClose.index).replace(/<[^>]*>/g, "").slice(0, 120);
          i = closeRe.lastIndex;
        }
      }
      return "";
    };
    for (const c of cmts.list) c.quote = extractSpanText(res.html, c.id);
    res.comments = cmts.list;
  }
  try { res.kept = await collectKept(zip, opaque); } catch { /* preservation is best-effort; the document itself is already read */ }
  return res;
}
