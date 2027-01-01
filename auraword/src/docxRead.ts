/* Native WordprocessingML reader: document.xml (+styles, numbering, rels, media) → editor HTML.
 * Handles files written by AuraWord and by Microsoft Word (direct formatting, paragraph/character styles, lists, tables, images,
 * hyperlinks, tracked changes, page setup, header/footer text). Features that are not mapped are counted in `stats.unsupported`. */
import JSZip from "jszip";
import { NSW } from "./docxWrite";
import { shapeFromDrawing } from "./shapes/ooxml";
import { fromOMML, toLatex, ommlLossless } from "./math/math";
import { eqSpanFromAst } from "./math/equation";
import { hfOoxmlToHtml } from "./fields";
import { readProps, type DocProps } from "./docProps";
import { captureDrawing } from "./drawingKeep";

export interface ReadHooks { smartArt?: (frag: string, read: (relId: string) => Promise<string | undefined>, readPartRel?: (ownerRelId: string, relId: string) => Promise<string | undefined>, customModelB64?: string) => Promise<string | null> }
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
import type { Comment } from "./types";
const W = NSW.w;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");
const kids = (e: Element | null | undefined, n: string) => (e ? Array.from(e.children).filter((c) => c.localName === n) : []);
const kid = (e: Element | null | undefined, n: string) => kids(e, n)[0] as Element | undefined;
const wa = (e: Element | null | undefined, n: string) => (e ? e.getAttributeNS(W, n) ?? e.getAttribute("w:" + n) : null) ?? null;
const onOff = (e: Element | undefined) => !!e && !["0", "false", "off"].includes((wa(e, "val") ?? "true").toLowerCase());
const HLX: Record<string, string> = { yellow: "#ffff00", green: "#00ff00", cyan: "#00ffff", magenta: "#ff00ff", blue: "#0000ff", red: "#ff0000", darkBlue: "#000080", darkCyan: "#008080", darkGreen: "#008000", darkMagenta: "#800080", darkRed: "#800000", darkYellow: "#808000", darkGray: "#808080", lightGray: "#c0c0c0", black: "#000000", white: "#ffffff" };

interface RP { b?: boolean; i?: boolean; u?: boolean; ul?: string; ulc?: string; dstrike?: boolean; pos?: number; fx?: string[]; strike?: boolean; sup?: boolean; sub?: boolean; color?: string; bg?: string; font?: string; pt?: number; spc?: number; scale?: number; kern?: number; caps?: boolean; smallCaps?: boolean; vanish?: boolean }
interface PP { jc?: string; indL?: number; indR?: number; first?: number; hanging?: number; before?: number; after?: number; line?: number; lineRule?: string; bidi?: boolean; noWidow?: boolean; ctxSpace?: boolean; supLn?: boolean; noHyph?: boolean; outlineLvl?: number; tabsJson?: string; shd?: string; box?: string; bottom?: string; bd?: string[]; pageBreakBefore?: boolean; keepLines?: boolean; keepNext?: boolean }
function rpOf(r: Element | undefined): RP {
  const o: RP = {};
  if (!r) return o;
  const b = kid(r, "b"); if (b) o.b = onOff(b);
  const i = kid(r, "i"); if (i) o.i = onOff(i);
  const u = kid(r, "u"); if (u) { const uv = wa(u, "val") ?? "single"; o.u = uv !== "none"; if (o.u && uv !== "single") o.ul = uv; const uc = wa(u, "color"); if (o.u && uc && uc !== "auto" && /^[0-9a-fA-F]{6}$/.test(uc)) o.ulc = "#" + uc.toLowerCase(); }
  const s = kid(r, "strike") ?? kid(r, "dstrike"); if (s) o.strike = onOff(s);
  if (kid(r, "dstrike") && onOff(kid(r, "dstrike"))) o.dstrike = true;
  const fx = ["outline", "shadow", "emboss", "imprint"].filter((f) => kid(r, f) && onOff(kid(r, f))); if (fx.length) o.fx = fx;
  const pos = wa(kid(r, "position"), "val"); if (pos && +pos) o.pos = +pos / 2;
  const va = wa(kid(r, "vertAlign"), "val"); if (va) { o.sup = va === "superscript"; o.sub = va === "subscript"; }
  const c = wa(kid(r, "color"), "val"); if (c && c !== "auto" && /^[0-9a-fA-F]{6}$/.test(c)) o.color = "#" + c.toLowerCase();
  const h = wa(kid(r, "highlight"), "val"); if (h && HLX[h]) o.bg = HLX[h];
  const sh = kid(r, "shd"); const f = wa(sh, "fill"); if (f && f !== "auto" && /^[0-9a-fA-F]{6}$/.test(f) && !o.bg) o.bg = "#" + f.toLowerCase();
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
function ppOf(p: Element | undefined): PP {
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
  const f = wa(kid(p, "shd"), "fill"); if (f && f !== "auto" && /^[0-9a-fA-F]{6}$/.test(f)) o.shd = "#" + f.toLowerCase();
  const bd = kid(p, "pBdr");
  if (bd) {
    const CSS: Record<string, string> = { single: "solid", dashed: "dashed", dotted: "dotted", double: "double", thick: "solid", dotDash: "dashed", dash: "dashed" };
    o.bd = (["top", "left", "bottom", "right"] as const).flatMap((s) => {
      const e = kid(bd, s); const v = wa(e, "val") ?? "";
      if (!e || ["nil", "none", ""].includes(v)) return [];
      const c = wa(e, "color"); const sz = parseInt(wa(e, "sz") ?? "4", 10) || 4;
      return [`border-${s}:${Math.max(0.5, Math.round((sz / 8) * 100) / 100)}pt ${CSS[v] ?? "solid"} ${c && c !== "auto" ? "#" + c : "#000"}`];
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
  if (relsF) Array.from(parse(await relsF.async("string")).getElementsByTagName("Relationship")).forEach((r) => { rels[r.getAttribute("Id")!] = { target: r.getAttribute("Target")!, ext: r.getAttribute("TargetMode") === "External", type: r.getAttribute("Type") ?? "" }; });
  const partPath = (t: string) => (t.startsWith("/") ? t.slice(1) : "word/" + t);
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
    const m = rx.match(new RegExp(`<Relationship\\b[^>]*\\bId="${relId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>`));
    const target = m?.[0]?.match(/\bTarget="([^"]+)"/)?.[1];
    if (!target) return undefined;
    const tf = zip.file(resolveRelPath(ownerPath, target));
    return tf ? await tf.async("string") : undefined;
  };
  const stats = { paragraphs: 0, tables: 0, images: 0, lists: 0, unsupported: 0, smartart: 0, shapes: 0, equations: 0, opaque: 0 };
  /** OPC-01: carry an object AuraWord cannot edit (chart, OLE, VML pict, unknown DrawingML) verbatim; the editor shows a non-editable chip at the same position */
  const captureOpaque = (el: Element, kind: OpaqueObject["kind"]): string => {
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
    stats.opaque++;
    return `<span class="aw-opaque" contenteditable="false" data-opaque="${id}" title="${escA(label + " — сохраняется без изменений, редактирование не поддерживается")}">${esc("⟦" + label + "⟧")}</span>`;
  };

  /* footnotes / endnotes (word/footnotes.xml, word/endnotes.xml): id → inline HTML. They come back as <sup class="fnref"> + a note list, the editor's own note model */
  const bmNames = new Set(Array.from(doc.getElementsByTagNameNS(W, "bookmarkStart")).map((e) => e.getAttributeNS(W, "name") ?? e.getAttribute("w:name") ?? ""));
  let cmts: ReadComments = { list: [], anchors: new Map(), replyIds: new Set() };
  try { cmts = readComments(await zip.file("word/comments.xml")?.async("string"), await zip.file("word/commentsExtended.xml")?.async("string"), parse); } catch { /* a damaged comments part never blocks opening */ }
  const noteText: Record<"fn" | "en", Map<string, string>> = { fn: new Map(), en: new Map() };
  for (const [k, part, tag] of [["fn", "word/footnotes.xml", "footnote"], ["en", "word/endnotes.xml", "endnote"]] as const) {
    const nf = zip.file(part);
    if (!nf) continue;
    try {
      for (const n of Array.from(parse(await nf.async("string")).getElementsByTagNameNS(W, tag))) {
        if (wa(n, "type") && wa(n, "type") !== "normal") continue;
        const paras = Array.from(n.getElementsByTagNameNS(W, "p")).map((pp) => {
          let h = "";
          for (const r of Array.from(pp.getElementsByTagNameNS(W, "r"))) {
            if (kid(r, "footnoteRef") || kid(r, "endnoteRef")) continue;
            const rp = kid(r, "rPr");
            let t = kids(r, "t").map((x) => esc(x.textContent ?? "")).join("") + (kid(r, "tab") ? " " : "");
            if (!t) continue;
            if (rp && onOff(kid(rp, "u"))) t = `<u>${t}</u>`;
            if (rp && onOff(kid(rp, "i"))) t = `<i>${t}</i>`;
            if (rp && onOff(kid(rp, "b"))) t = `<b>${t}</b>`;
            h += t;
          }
          return h.trim();
        }).filter(Boolean);
        noteText[k].set(wa(n, "id") ?? "", paras.join("<br>"));
      }
    } catch { /* a damaged notes part must not block opening the document */ }
  }
  const noteRefs: Record<"fn" | "en", string[]> = { fn: [], en: [] };
  const noteMark = (k: "fn" | "en", n: number) => (k === "en" ? ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"][n - 1] ?? String(n) : String(n));

  /* styles */
  type St = { name: string; basedOn?: string; ppr?: Element; rpr?: Element; type: string };
  const styles = new Map<string, St>();
  const sF = zip.file("word/styles.xml");
  if (sF) Array.from(parse(await sF.async("string")).getElementsByTagNameNS(W, "style")).forEach((s) => { const id = wa(s, "styleId"); if (id) styles.set(id, { name: wa(kid(s, "name"), "val") ?? id, basedOn: wa(kid(s, "basedOn"), "val") ?? undefined, ppr: kid(s, "pPr"), rpr: kid(s, "rPr"), type: wa(s, "type") ?? "paragraph" }); });
  const chain = (id: string | undefined): St[] => { const out: St[] = []; let g = 0; while (id && styles.has(id) && g++ < 12) { out.unshift(styles.get(id)!); id = styles.get(id)!.basedOn; } return out; };
  const headingLevel = (id: string | undefined): number => { for (const s of chain(id)) { const m = /^heading (\d)$/i.exec(s.name); if (m) return Math.min(6, +m[1]); if (/^title$/i.test(s.name)) return 1; } return 0; };
  const styleP = (id: string | undefined): PP => Object.assign({}, ...chain(id).map((s) => ppOf(s.ppr)));
  const styleR = (id: string | undefined): RP => Object.assign({}, ...chain(id).map((s) => rpOf(s.rpr)));

  /* numbering */
  const absFmt = new Map<string, { fmt: string; start: number }>(); // "abs:lvl"
  const numAbs = new Map<string, { abs: string; start: Map<number, number> }>();
  const nF = zip.file("word/numbering.xml");
  if (nF) {
    const nd = parse(await nF.async("string"));
    Array.from(nd.getElementsByTagNameNS(W, "abstractNum")).forEach((a) => kids(a, "lvl").forEach((l) => absFmt.set(`${wa(a, "abstractNumId")}:${wa(l, "ilvl")}`, { fmt: wa(kid(l, "numFmt"), "val") ?? "decimal", start: +(wa(kid(l, "start"), "val") ?? 1) })));
    Array.from(nd.getElementsByTagNameNS(W, "num")).forEach((n) => { const st = new Map<number, number>(); kids(n, "lvlOverride").forEach((o) => { const s = wa(kid(o, "startOverride"), "val"); if (s) st.set(+(wa(o, "ilvl") ?? 0), +s); }); numAbs.set(wa(n, "numId")!, { abs: wa(kid(n, "abstractNumId"), "val")!, start: st }); });
  }

  /* media + SmartArt pre-pass (async work must happen before the synchronous conversion) */
  const imgData = new Map<string, string>();
  for (const b of Array.from(doc.getElementsByTagNameNS(NSW.a, "blip"))) {
    const id = b.getAttributeNS(NSW.r, "embed") ?? b.getAttribute("r:embed"); if (!id || imgData.has(id) || !rels[id]) continue;
    const f = zip.file(partPath(rels[id].target)); if (!f) continue;
    const ext = rels[id].target.split(".").pop()!.toLowerCase();
    const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "png" ? "image/png" : ext === "gif" ? "image/gif" : ext === "bmp" ? "image/bmp" : ext === "svg" ? "image/svg+xml" : "";
    if (mime) imgData.set(id, `data:${mime};base64,${await f.async("base64")}`);
  }
  const saHtml = new Map<Element, string>();
  const saTableHtml = new Map<Element, string>();
  if (hooks.smartArt) {
    const saCustomModels = new Map<string, string>();
    const saModelNids = new Map<string, Set<string>>();
    const decodeModelNids = (b64: string): Set<string> => {
      const ids = new Set<string>();
      try {
        const bin = atob(b64);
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
      if (!/^customXml\/item\d+\.xml$/i.test(path) || file.dir) continue;
      const txt = await file.async("string");
      const mm = /<aw:smartArtModel\b[^>]*\bindex="(\d+)"[^>]*>([\s\S]*?)<\/aw:smartArtModel>/.exec(txt);
      if (mm) {
        const b64 = mm[2].trim();
        saCustomModels.set(mm[1], b64);
        saModelNids.set(mm[1], decodeModelNids(b64));
      }
    }
    const usedCustomIndices = new Set<string>();
    const consumedDrawings = new Set<Element>();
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
    const hasBodyTextOutsideTxbx = (rootEl: Element): boolean => {
      for (const tEl of Array.from(rootEl.getElementsByTagNameNS(W, "t"))) {
        if (!(tEl.textContent || "").trim()) continue;
        let p: Node | null = tEl.parentNode;
        let inTxbx = false;
        while (p && p !== rootEl) {
          if (p.nodeType === 1 && (p as Element).localName === "txbxContent") { inTxbx = true; break; }
          p = p.parentNode;
        }
        if (!inTxbx) return true;
      }
      return false;
    };
    const serializeTableAsGroupFrag = (tbl: Element, drawings: Element[], idx: string): string => {
      const tp = kid(tbl, "tblPr");
      const tr = kids(tbl, "tr")[0];
      const wTw = +(wa(kid(tp, "tblW"), "w") ?? 0);
      const hTw = +(wa(kid(kid(tr, "trPr"), "trHeight"), "val") ?? 0);
      const cx = Math.max(9525, Math.round((wTw > 0 ? wTw : 8640) * 635));
      const cy = Math.max(9525, Math.round((hTw > 0 ? hTw : 5400) * 635));
      const ser = new XMLSerializer();
      const wspsXml: string[] = [];
      for (const d of drawings) {
        const dpDescr = d.getElementsByTagNameNS(NSW.wp, "docPr")[0]?.getAttribute("descr") || "";
        for (const wsp of Array.from(d.getElementsByTagNameNS("*", "wsp"))) {
          const clone = wsp.cloneNode(true) as Element;
          if (dpDescr) {
            const cNvPr = kids(clone, "cNvPr")[0];
            if (cNvPr && !cNvPr.getAttribute("descr")) cNvPr.setAttribute("descr", dpDescr);
          }
          wspsXml.push(ser.serializeToString(clone));
        }
      }
      return `<w:drawing xmlns:w="${W}" xmlns:wp="${NSW.wp}" xmlns:a="${NSW.a}" xmlns:r="${NSW.r}" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="AuraWordSmartArt_${idx}" descr=""/><wpg:wgp>${wspsXml.join("")}</wpg:wgp></wp:inline></w:drawing>`;
    };

    // 1. Scan 1x1 borderless SmartArt shape tables (ungrouped portableShapesTable compat mode).
    const unmatchedTables: { tbl: Element; drawings: Element[] }[] = [];
    if (saCustomModels.size > 0) {
      for (const tbl of Array.from(doc.getElementsByTagNameNS(W, "tbl"))) {
        const rows = kids(tbl, "tr");
        if (rows.length !== 1) continue;
        const tcs = kids(rows[0], "tc");
        if (tcs.length !== 1) continue;
        const tc = tcs[0];
        if (hasBodyTextOutsideTxbx(tc)) continue;
        const drawings = Array.from(tc.getElementsByTagNameNS(W, "drawing"));
        if (!drawings.length) continue;
        if (drawings.some((d) => d.getElementsByTagNameNS("*", "relIds").length > 0 || d.getElementsByTagNameNS("*", "wgp").length > 0)) continue;
        if (!drawings.some((d) => d.getElementsByTagNameNS("*", "wsp").length > 0)) continue;

        let mIdx: string | undefined;
        const tableNids = new Set<string>();
        for (const d of drawings) {
          const dp = d.getElementsByTagNameNS(NSW.wp, "docPr")[0];
          const nm = dp?.getAttribute("name") || "";
          if (!mIdx) {
            const hit = /(?:AuraWordSmartArt_|safallback)(\d+)(?:_s\d+)?/i.exec(nm)?.[1];
            if (hit && saCustomModels.has(hit) && !usedCustomIndices.has(hit)) mIdx = hit;
          }
          const dDescr = dp?.getAttribute("descr") || "";
          const dm = /^aw-nid:(.+)$/.exec(dDescr)?.[1];
          if (dm) tableNids.add(dm);
          for (const el of Array.from(d.getElementsByTagNameNS("*", "cNvPr"))) {
            const cm = /^aw-nid:(.+)$/.exec(el.getAttribute("descr") || "")?.[1];
            if (cm) tableNids.add(cm);
          }
        }
        if (!mIdx) mIdx = pickBestByNids(tableNids);
        const customB64 = mIdx && !usedCustomIndices.has(mIdx) ? saCustomModels.get(mIdx) : undefined;
        if (mIdx && customB64) {
          usedCustomIndices.add(mIdx);
          drawings.forEach((d) => consumedDrawings.add(d));
          const frag = serializeTableAsGroupFrag(tbl, drawings, mIdx);
          const html = await hooks.smartArt(frag, readRel, readPartRel, customB64);
          if (html) saTableHtml.set(tbl, html);
        } else {
          unmatchedTables.push({ tbl, drawings });
        }
      }
    }

    // 2. Scan native dgm:*, grouped wpg:wgp, and static PNG SmartArt drawings.
    const allDrawings = Array.from(doc.getElementsByTagNameNS(W, "drawing"));
    const unmatchedWpg: Element[] = [];
    for (const d of allDrawings) {
      if (consumedDrawings.has(d)) continue;
      const rEl = d.getElementsByTagNameNS("*", "relIds")[0];
      if (rEl) {
        const dmId = rEl.getAttributeNS(NSW.r, "dm") || rEl.getAttribute("r:dm") || "";
        const dmTarget = dmId && rels[dmId]?.target ? rels[dmId].target : "";
        const dmIdx = /data(\d+)\.xml$/i.exec(dmTarget)?.[1];
        const customB64 = dmIdx ? saCustomModels.get(dmIdx) : undefined;
        if (dmIdx && customB64) usedCustomIndices.add(dmIdx);
        const html = await hooks.smartArt(new XMLSerializer().serializeToString(d), readRel, readPartRel, customB64);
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
          const html = await hooks.smartArt(new XMLSerializer().serializeToString(d), readRel, readPartRel, customB64);
          if (html) saHtml.set(d, html);
        } else if (d.getElementsByTagNameNS("*", "wgp").length > 0) {
          unmatchedWpg.push(d);
        }
      }
    }
    // Last-resort recovery when a suite both renames wp:docPr and strips all descr attributes on a single SmartArt diagram.
    const unusedIndices = Array.from(saCustomModels.keys()).filter((k) => !usedCustomIndices.has(k));
    if (unusedIndices.length === 1 && unmatchedTables.length === 1 && unmatchedWpg.length === 0) {
      const idx = unusedIndices[0];
      const { tbl, drawings } = unmatchedTables[0];
      const customB64 = saCustomModels.get(idx);
      if (customB64) {
        const html = await hooks.smartArt(serializeTableAsGroupFrag(tbl, drawings, idx), readRel, readPartRel, customB64);
        if (html) saTableHtml.set(tbl, html);
      }
    } else if (unusedIndices.length === 1 && unmatchedWpg.length === 1 && unmatchedTables.length === 0) {
      const idx = unusedIndices[0];
      const d = unmatchedWpg[0];
      const customB64 = saCustomModels.get(idx);
      if (customB64) {
        const html = await hooks.smartArt(new XMLSerializer().serializeToString(d), readRel, readPartRel, customB64);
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
  const drawingsOf = (r: Element): Element[] => Array.from(r.children).flatMap((x) => (x.localName === "drawing" ? [x] : x.localName === "AlternateContent" ? Array.from(kid(x, "Choice")?.children ?? []).filter((d) => d.localName === "drawing") : []));
  const isShapeDrawing = (d: Element) => Array.from(d.getElementsByTagName("*")).some((e) => e.localName === "wsp" || e.localName === "wgp");
  const shapeOnly = (p: Element) => {
    let has = false;
    for (const k of Array.from(p.children)) {
      if (k.localName === "pPr") continue;
      if (k.localName !== "r") return false;
      for (const x of Array.from(k.children)) { if (x.localName === "rPr") continue; const ds = drawingsOf(k); if ((x.localName === "drawing" || x.localName === "AlternateContent") && ds.length && ds.every(isShapeDrawing)) has = true; else return false; }
    }
    return has;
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
    Object.assign(rp, rpOf(kid(r, "rPr")));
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
          const blip = c.getElementsByTagNameNS(NSW.a, "blip")[0];
          const id = blip?.getAttributeNS(NSW.r, "embed") ?? blip?.getAttribute("r:embed");
          const src = id ? imgData.get(id) : undefined;
          if (!src) { parts.push({ html: captureOpaque(c, "drawing"), blocks: [] }); break; }
          const ext = c.getElementsByTagNameNS(NSW.wp, "extent")[0];
          const dp = c.getElementsByTagNameNS(NSW.wp, "docPr")[0];
          const wpx = ext ? Math.round(+ext.getAttribute("cx")! / 9525) : 0, hpx = ext ? Math.round(+ext.getAttribute("cy")! / 9525) : 0;
          stats.images++;
          const anchorEl = c.getElementsByTagNameNS(NSW.wp, "anchor")[0];
          const extraAttrs: string[] = [];
          const imgCss: string[] = [];
          if (wpx) { imgCss.push(`width:${wpx}px`); imgCss.push(`height:${hpx}px`); }
          if (anchorEl) {
            const behindDoc = anchorEl.getAttribute("behindDoc") === "1";
            const hasSquare = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapSquare").length > 0;
            const hasTight = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapTight").length > 0;
            const hasNone = anchorEl.getElementsByTagNameNS(NSW.wp, "wrapNone").length > 0;
            const wrapMode = hasTight ? "tight" : hasSquare ? "square" : hasNone ? (behindDoc ? "behind" : "infront") : "square";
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
          // IMG-01: keep the ORIGINAL wp:anchor / wp:inline so a re-save does not rebuild it from the simplified model
          const hostEl = anchorEl ?? c.getElementsByTagNameNS(NSW.wp, "inline")[0];
          if (hostEl) {
            const attr = (n: string) => new RegExp(`${n}="([^"]*)"`).exec(extraAttrs.join(" "))?.[1] ?? "";
            const al0 = attr("data-align-h");
            extraAttrs.push(captureDrawing(hostEl, { kind: anchorEl ? "anchor" : "inline", w: wpx, h: hpx, wrap: attr("data-wrap"), alignH: al0, posX: attr("data-pos-x"), posY: attr("data-pos-y") }).trim());
          }
          const attrStr = extraAttrs.filter(Boolean).length ? " " + extraAttrs.filter(Boolean).join(" ") : "";
          const styleStr = imgCss.length ? ` style="${imgCss.join(";")}"` : "";
          parts.push({ html: `<img src="${src}" alt="${escA(dp?.getAttribute("descr") ?? "")}"${attrStr}${styleStr}>`, blocks: [] });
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
              const blip = d.getElementsByTagNameNS(NSW.a, "blip")[0];
              const id = blip?.getAttributeNS(NSW.r, "embed") ?? blip?.getAttribute("r:embed");
              const src = id ? imgData.get(id) : undefined;
              if (src) {
                const ext = d.getElementsByTagNameNS(NSW.wp, "extent")[0];
                const w = ext ? Math.round(+(ext.getAttribute("cx") ?? 0) / 9525) : 0;
                const h = ext ? Math.round(+(ext.getAttribute("cy") ?? 0) / 9525) : 0;
                const dp = d.getElementsByTagNameNS(NSW.wp, "docPr")[0];
                const st = w && h ? ` style="width:${w}px;height:${h}px"` : "";
                parts.push({ html: `<img src="${src}" alt="${escA(dp?.getAttribute("descr") ?? "")}"${st}>`, blocks: [] });
                handled = true;
              }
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
      for (const c of Array.from(el.children)) {
        switch (c.localName) {
          case "r": {
            for (const part of runHtml(c, base, ctx)) {
              if (part.breakKind) { pieces.push(seg.pop()!); pieces.push(`\u0001<div class="${part.breakKind === "page" ? "pgbrk" : "colbrk"}" contenteditable="false"${part.breakKind === "column" ? ' style="break-after:column"' : ""}><span>${part.breakKind === "page" ? "Разрыв страницы" : "Разрыв столбца"}</span></div>`); seg.push(""); }
              else if (part.blocks.length) { pieces.push(seg.pop()!); part.blocks.forEach((b) => pieces.push("\u0001" + b)); seg.push(""); }
              else seg[seg.length - 1] += part.html;
            }
            break;
          }
          case "hyperlink": {
            const id = c.getAttributeNS(NSW.r, "id") ?? c.getAttribute("r:id"), an = wa(c, "anchor");
            const href = id && rels[id] ? rels[id].target : an ? (bmNames.has(an) ? "#bm-" : "#") + an : "";
            const before = seg[seg.length - 1]; seg[seg.length - 1] = "";
            walk(c, ctx);
            const inner = seg[seg.length - 1]; seg[seg.length - 1] = before + (href ? `<a href="${escA(href)}">${inner}</a>` : inner);
            break;
          }
          case "ins": case "del": {
            const before = seg[seg.length - 1]; seg[seg.length - 1] = "";
            walk(c, { ...ctx, del: c.localName === "del" });
            const inner = seg[seg.length - 1];
            // REV-01: keep the ORIGINAL revision id / author / date so a re-save does not rewrite history
            const rv = revAttrs(c);
            seg[seg.length - 1] = before + `<${c.localName} class="tc"${rv}>${inner}</${c.localName}>`;
            break;
          }
          case "sdt": { const sc = kid(c, "sdtContent"); if (sc) walk(sc, ctx); break; }
          case "smartTag": case "fldSimple": case "customXml": walk(c, ctx); break;
          case "bookmarkStart": { const nm = wa(c, "name"); if (nm && !/^_GoBack$/.test(nm)) seg[seg.length - 1] += `<a data-bm="${escA(nm)}" id="bm-${escA(nm)}"${nm.startsWith("_") ? ' data-bm-hidden="1"' : ""}></a>`; break; }
          case "commentRangeStart": { const cid = cmts.anchors.get(wa(c, "id") ?? ""); if (cid) { seg[seg.length - 1] += `<span class="cm" data-cid="${cid}">`; openCm.push(wa(c, "id")!); } break; }
          case "commentRangeEnd": { const i = openCm.indexOf(wa(c, "id") ?? ""); if (i >= 0) { openCm.splice(i, 1); seg[seg.length - 1] += "</span>"; } break; }
          case "AlternateContent": { const ch = kid(c, "Choice"); if (ch) walk(ch, ctx); break; }
          case "oMath": seg[seg.length - 1] += mathSpan(c, false); break;
          case "oMathPara": for (const om of kids(c, "oMath")) seg[seg.length - 1] += mathSpan(om, true); break;
          default: break;
        }
      }
    };
    walk(p, {});
    for (let i = openCm.length; i > 0; i--) seg[seg.length - 1] += "</span>"; // a range that ends in a later paragraph is closed at the end of this one
    html = seg.join("");
    pieces.push(html);
    return { html: "", blocks: pieces };
  }

  function paragraph(p: Element, inCell = false): { html: string; list?: { numId: string; lvl: number } ; inner: string; plain: boolean; css: string; tag: string } | { raw: string } {
    stats.paragraphs++;
    const ppr = kid(p, "pPr");
    const sid = wa(kid(ppr, "pStyle"), "val") ?? undefined;
    const hl = headingLevel(sid);
    const pp: PP = { ...(hl ? {} : styleP(sid)), ...ppOf(ppr) };
    const base: RP = hl ? {} : styleR(sid);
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
    const f = na ? absFmt.get(`${na.abs}:${lvl}`) : undefined;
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

  function cellBlocks(tc: Element): string {
    const saveOut = out.splice(0, out.length), saveStack = olStack; olStack = [];
    body(tc, true);
    const inner = out.splice(0, out.length).join(""); out.push(...saveOut); olStack = saveStack;
    const m = /^<p( style="([^"]*)")?>((?:(?!<\/?p[ >]).)*)<\/p>$/s.exec(inner);
    return m ? m[3] : inner.replace(/<p>/g, '<p style="margin:0">').replace(/<p style="/g, '<p style="margin:0;');
  }
  function table(t: Element) {
    stats.tables++;
    closeAll();
    const tp = kid(t, "tblPr"), tb = kid(tp, "tblBorders");
    const none = !!tb && ["top", "left", "bottom", "right", "insideH", "insideV"].every((s) => { const e = kid(tb, s); return !e || ["nil", "none"].includes(wa(e, "val") ?? ""); });
    const grid = kids(kid(t, "tblGrid"), "gridCol").map((g) => +(wa(g, "w") ?? 0) / 15);
    type Cell = { el: Element; c: number; cs: number; rs: number; r: number };
    const rows = kids(t, "tr");
    const cells: Cell[] = [], ownerAt = new Map<number, Cell>();
    rows.forEach((tr, r) => {
      let c = 0;
      kids(tr, "trPr").forEach(() => 0);
      for (const tc of kids(tr, "tc")) {
        const tcp = kid(tc, "tcPr"), cs = +(wa(kid(tcp, "gridSpan"), "val") ?? 1), vm = kid(tcp, "vMerge");
        if (vm && (wa(vm, "val") ?? "continue") === "continue") { const o = ownerAt.get(c); if (o) o.rs++; c += cs; continue; }
        const cell: Cell = { el: tc, c, cs, rs: 1, r }; cells.push(cell); for (let k = 0; k < cs; k++) ownerAt.set(c + k, cell); c += cs;
      }
    });
    let h = `<table class="wt${none ? " none" : ""}"><tbody>`;
    let inHead = false;
    rows.forEach((tr, r) => {
      const hdr = !!kid(kid(tr, "trPr"), "tblHeader");
      if (hdr && !inHead && r === 0) { h = h.replace("<tbody>", "<thead>"); inHead = true; }
      if (!hdr && inHead) { h += "</thead><tbody>"; inHead = false; }
      const hh = wa(kid(kid(tr, "trPr"), "trHeight"), "val");
      h += `<tr${hh ? ` style="height:${px(+hh / 15)}"` : ""}>`;
      for (const cell of cells.filter((x) => x.r === r)) {
        const tcp = kid(cell.el, "tcPr");
        const fill = wa(kid(tcp, "shd"), "fill"), va = wa(kid(tcp, "vAlign"), "val");
        const w = r === 0 && cell.cs === 1 && grid[cell.c] ? grid[cell.c] : 0;
        const css = [fill && fill !== "auto" ? `background-color:#${fill.toLowerCase()}` : "", va === "center" ? "vertical-align:middle" : va === "bottom" ? "vertical-align:bottom" : "", w ? `width:${px(w)}` : ""].filter(Boolean).join(";");
        h += `<td${cell.cs > 1 ? ` colspan="${cell.cs}"` : ""}${cell.rs > 1 ? ` rowspan="${cell.rs}"` : ""}${css ? ` style="${css}"` : ""}>${cellBlocks(cell.el) || "<br>"}</td>`;
      }
      h += "</tr>";
    });
    h += inHead ? "</thead><tbody></tbody></table>" : "</tbody></table>";
    out.push(h.replace("<thead><tr", "<thead><tr"));
    out.push("<p><br></p>");
  }
  function txbxHtml(tb: Element): string {
    const saved = olStack; olStack = [];
    const mark = out.length; body(tb, true);
    const html = out.splice(mark).join("");
    olStack = saved; return html;
  }
  function body(parent: Element, inCell = false) {
    for (const c of Array.from(parent.children)) {
      switch (c.localName) {
        case "p": {
          if (shapeOnly(c)) { closeAll(); for (const r of Array.from(c.children).filter((k) => k.localName === "r")) for (const d of drawingsOf(r)) { const sa = saHtml.get(d); if (sa) { stats.smartart++; out.push(sa); continue; } const shp = shapeFromDrawing(d, txbxHtml, place, ++zc); if (shp) { stats.shapes++; out.push(shp); } } break; }
          const r = paragraph(c, inCell);
          if ("raw" in r) { closeAll(); out.push(r.raw); break; }
          if (r.list) { const li = r.css; emitListItem(r.list.numId, r.list.lvl, r.inner, li); }
          else { closeAll(); out.push(r.html); }
          break;
        }
        case "tbl": { const sa = saTableHtml.get(c); if (sa) { closeAll(); stats.smartart++; out.push(sa); break; } table(c); break; }
        case "sdt": { const sc = kid(c, "sdtContent"); if (sc) body(sc, inCell); break; }
        case "customXml": case "ins": body(c, inCell); break;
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
      meta.w = +(wTw / 567).toFixed(2);
      meta.h = +(hTw / 567).toFixed(2);
    }
    if (mar) {
      meta.margins = {
        t: +(+(wa(mar, "top") ?? 1134) / 567).toFixed(2),
        r: +(+(wa(mar, "right") ?? 1134) / 567).toFixed(2),
        b: +(+(wa(mar, "bottom") ?? 1134) / 567).toFixed(2),
        l: +(+(wa(mar, "left") ?? 1134) / 567).toFixed(2),
      };
      const gut = +(wa(mar, "gutter") ?? 0);
      if (gut > 0) meta.gutter = +(gut / 567).toFixed(2);
    }
    const cols = kid(s, "cols");
    if (cols) {
      const n = +(wa(cols, "num") ?? 1);
      if (n > 1) meta.columns = Math.min(12, n);
      const sp = wa(cols, "space");
      if (sp) meta.colSpacingCm = +(+(sp) / 567).toFixed(2);
      if (wa(cols, "sep") === "1" || wa(cols, "sep") === "true" || (cols.getAttributeNS(W, "sep") !== null && wa(cols, "sep") !== "0")) meta.colSep = true;
      const colKids = kids(cols, "col");
      if (colKids.length >= 2) {
        meta.colWidthsCm = colKids.map((ck) => +(+(wa(ck, "w") ?? 0) / 567).toFixed(2));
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
      if (dist && +dist > 0) meta.lineNumDistCm = +(+(dist) / 567).toFixed(2);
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
  const area = (k: "fn" | "en") => noteRefs[k].length ? `<div class="${k}-area">${k === "en" ? '<p class="note-head">Концевые сноски</p>' : "<hr>"}${noteRefs[k].map((t, i) => `<p class="note-item"><sup>${noteMark(k, i + 1)}</sup> ${t}</p>`).join("")}</div>` : "";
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
    for (const c of cmts.list) { const m = new RegExp(`<span class="cm" data-cid="${c.id}">([\\s\\S]*?)</span>`).exec(res.html); c.quote = m ? m[1].replace(/<[^>]*>/g, "").slice(0, 120) : ""; }
    res.comments = cmts.list;
  }
  try { res.kept = await collectKept(zip, opaque); } catch { /* preservation is best-effort; the document itself is already read */ }
  return res;
}
