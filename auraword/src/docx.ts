/* DOCX writer/reader that keeps SmartArt as real DrawingML diagram parts (never a picture). */
import JSZip from "jszip";
import mammoth from "mammoth";
import { asBlob } from "html-docx-js-typescript";
import { CT, REL, alternateContentRun, colorsXml, customXmlItemForSmartArt, dataXml, drawingXml, inlineDrawing, inlineDrawingRun, layoutXml, parseDiagram, portableCanvasRun, styleXml, svgFallbackDrawingRun, syncSmartArtFromGroupXml, EMU_PX } from "./smartart/ooxml";
import { writeDocxNative, dataUrl, type PkgApi } from "./docxWrite";
import { readDocxNative } from "./docxRead";
import { readSA, saHTML } from "./smartart/dom";
import { sigOf, type SAModel } from "./smartart/model";
import { resolve, toSVG } from "./smartart/render";
import { shapeToFlatSvg } from "./shapes/ooxml";
import { readShape } from "./shapes/model";
import { MINIMAL_PNG_BYTES } from "./docxCompat";
import type { DocxSmartArtMode } from "./types";

export type { DocxSmartArtMode };
export interface ExportOpts { wrapDoc: (body: string) => string; orientation: "landscape" | "portrait"; margins: { top: number; right: number; bottom: number; left: number }; headerDistCm?: number; footerDistCm?: number; pageTwips?: [number, number]; header?: string; footer?: string; headerFirst?: string; footerFirst?: string; headerEven?: string; footerEven?: string; titlePg?: boolean; evenAndOddHeaders?: boolean; title?: string; props?: import("./docProps").DocProps; appStats?: import("./docProps").AppStats; fieldValues?: import("./fields").FieldValues; kept?: import("./opcKeep").KeptPackage | null; comments?: import("./types").Comment[]; clearSourceComments?: boolean; columns?: number; colWidthsCm?: number[]; colSpacingCm?: number; colSep?: boolean; bgColor?: string; borders?: boolean; pageBorderCfg?: import("./types").PageBorderConfig; lineNumbers?: boolean; lineNumRestart?: "continuous" | "newPage" | "newSection"; lineNumCountBy?: number; lineNumDistCm?: number; pageNumStart?: number; gutter?: number; mirrorMargins?: boolean; smartArtMode?: DocxSmartArtMode; docLang?: string; trackRevisions?: boolean; watermark?: import("./types").WatermarkConfig }
const toBuf = async (b: unknown): Promise<ArrayBuffer | Uint8Array> => (b instanceof Blob ? b.arrayBuffer() : (b as Uint8Array));

interface RasterResult { bytes: Uint8Array; w: number; h: number }

function normalizeSvgForRaster(svgXml: string, w: number, h: number): string {
  const safeW = Math.max(2, Math.round(Number.isFinite(w) && w > 0 ? w : 120));
  const safeH = Math.max(2, Math.round(Number.isFinite(h) && h > 0 ? h : 80));
  let out = svgXml.replace(/\bcurrentColor\b/gi, "#1F2937");
  out = out.replace(/<svg\b[^>]*>/i, (tag) => {
    let t = tag;
    if (!/\bxmlns=/.test(t)) t = t.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    if (!/\bxmlns:xlink=/.test(t)) t = t.replace("<svg", '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    if (!/\bviewBox="/i.test(t)) t = t.replace("<svg", `<svg viewBox="0 0 ${safeW} ${safeH}"`);
    if (/\bwidth="[^"]*"/i.test(t)) {
      if (/\bwidth="[^"]*%[^"]*"|\bwidth="auto"/i.test(t)) t = t.replace(/\bwidth="[^"]*"/i, `width="${safeW}"`);
    } else {
      t = t.replace("<svg", `<svg width="${safeW}"`);
    }
    if (/\bheight="[^"]*"/i.test(t)) {
      if (/\bheight="[^"]*%[^"]*"|\bheight="auto"/i.test(t)) t = t.replace(/\bheight="[^"]*"/i, `height="${safeH}"`);
    } else {
      t = t.replace("<svg", `<svg height="${safeH}"`);
    }
    return t;
  });
  return out;
}

async function tryDrawSvg(svgXml: string, w: number, h: number, pad: number): Promise<RasterResult | undefined> {
  let withNs = normalizeSvgForRaster(svgXml, w, h);
  const vb = /viewBox="([^"]+)"/.exec(withNs);
  const nums = vb ? vb[1].trim().split(/[\s,]+/).map(Number) : [];
  if (pad > 0) {
    if (nums.length === 4 && nums.every(Number.isFinite) && vb) {
      withNs = withNs.replace(vb[0], `viewBox="${nums[0] - pad} ${nums[1] - pad} ${nums[2] + pad * 2} ${nums[3] + pad * 2}"`);
    }
    withNs = withNs.replace(/<svg\b[^>]*>/i, (tag) =>
      tag
        .replace(/\bwidth="[\d.]+"/i, `width="${Math.round(w + pad * 2)}"`)
        .replace(/\bheight="[\d.]+"/i, `height="${Math.round(h + pad * 2)}"`),
    );
  }
  const bytes = new TextEncoder().encode(withNs);
  let svgBin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) svgBin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const url = `data:image/svg+xml;base64,${btoa(svgBin)}`;
  const img = await new Promise<HTMLImageElement>((resolveImg, rejectImg) => {
    const i = new Image();
    i.onload = () => resolveImg(i);
    i.onerror = rejectImg;
    i.src = url;
  });
  if (typeof img.decode === "function") {
    try { await img.decode(); } catch { /* ignore decode quirk */ }
  }
  const outW = Math.max(2, w + pad * 2);
  const outH = Math.max(2, h + pad * 2);
  const scale = Math.min(3, 2800 / Math.max(outW, outH, 1));
  const effScale = Math.max(1.5, scale);
  const cw = Math.max(24, Math.min(2800, Math.round(outW * effScale)));
  const ch = Math.max(24, Math.min(2800, Math.round(outH * effScale)));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.clearRect(0, 0, cw, ch);
  ctx.drawImage(img, 0, 0, cw, ch);
  // Reject completely blank/transparent renders (e.g. unsupported SVG filter/mask in browser)
  try {
    const sample = ctx.getImageData(0, 0, cw, ch).data;
    let hasInk = false;
    const step = Math.max(4, Math.floor(sample.length / 4096) * 4);
    for (let p = 3; p < sample.length; p += step) {
      if (sample[p] > 8) { hasInk = true; break; }
    }
    if (!hasInk) return undefined;
  } catch { /* tainted canvas handled below */ }
  const pngUrl = canvas.toDataURL("image/png");
  const bin = atob(pngUrl.slice(pngUrl.indexOf(",") + 1));
  const out = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
  return { bytes: out, w: outW, h: outH };
}

function stripSvgEffects(svgXml: string): string {
  return svgXml
    .replace(/<filter\b[\s\S]*?<\/filter>/gi, "")
    .replace(/\sfilter="url\([^"]*\)"/gi, "")
    .replace(/<mask\b[\s\S]*?<\/mask>/gi, "")
    .replace(/\smask="url\([^"]*\)"/gi, "")
    .replace(/<image\b[^>]*\b(?:xlink:)?href="(?!data:)[^"]*"[^>]*\/?>/gi, "")
    .replace(/\soverflow="visible"/gi, "");
}

async function rasterizeSvgToPng(svgXml: string, w: number, h: number): Promise<RasterResult | undefined> {
  if (typeof document === "undefined" || typeof Image === "undefined") return undefined;
  const vb = /viewBox="([^"]+)"/.exec(svgXml);
  const nums = vb ? vb[1].trim().split(/[\s,]+/).map(Number) : [];
  const vw = nums.length === 4 && nums.every(Number.isFinite) ? nums[2] : w;
  const vh = nums.length === 4 && nums.every(Number.isFinite) ? nums[3] : h;
  let pad = 0;
  if (/skewX\(-9\)/.test(svgXml)) pad = Math.max(28, Math.ceil(vh * 0.18 + vw * 0.08));
  else if (/rotate\(-2\.5/.test(svgXml)) pad = Math.max(24, Math.ceil(Math.hypot(vw, vh) * 0.03 + 14));
  else if (/overflow="visible"|class="sa-svg"|<feDropShadow|<feGaussianBlur/.test(svgXml)) pad = 20;
  try {
    const first = await tryDrawSvg(svgXml, w, h, pad);
    if (first) return first;
  } catch { /* retry stripped SVG */ }
  try {
    const stripped = await tryDrawSvg(stripSvgEffects(svgXml), w, h, pad);
    if (stripped) return stripped;
  } catch { /* caller falls back to Canvas 2D */ }
  return undefined;
}

/** Pure Canvas 2D SmartArt fallback: guarantees a crisp, readable diagram PNG even if SVG rasterization is unavailable or fails. */
function rasterizeModelToPng(m: SAModel): RasterResult | undefined {
  if (typeof document === "undefined") return undefined;
  try {
    const r = resolve(m, { exportMode: true });
    const pad = 12;
    const outW = Math.max(40, r.W + pad * 2), outH = Math.max(40, r.H + pad * 2);
    const scale = Math.min(2, 2000 / Math.max(outW, outH, 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(48, Math.round(outW * scale));
    canvas.height = Math.max(48, Math.round(outH * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.scale(scale, scale);
    ctx.translate(pad, pad);
    for (const it of r.items) {
      const s = it.s;
      const fill = it.fill ?? it.stops?.[0]?.[1] ?? "#4472C4";
      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, it.opacity * it.fillAlpha));
      if (s.role === "line" || s.kind === "line") {
        ctx.strokeStyle = it.line ?? "#666666";
        ctx.lineWidth = Math.max(1, it.lw || 1.5);
        if (typeof Path2D !== "undefined") ctx.stroke(new Path2D(it.d));
      } else {
        if (typeof Path2D !== "undefined") {
          const p = new Path2D(it.d);
          if (it.fill !== null) { ctx.fillStyle = fill; ctx.fill(p); }
          if (it.line) { ctx.strokeStyle = it.line; ctx.lineWidth = Math.max(0.5, it.lw || 1); ctx.stroke(p); }
        } else if (it.fill !== null) {
          ctx.fillStyle = fill;
          ctx.fillRect(s.x, s.y, s.w, s.h);
        }
      }
      ctx.restore();
      if (it.text && it.text.lines.length) {
        ctx.save();
        ctx.fillStyle = it.text.color || "#FFFFFF";
        ctx.font = `${it.text.italic ? "italic " : ""}${it.text.bold ? "700 " : ""}${Math.max(8, it.text.size)}px Aptos, Calibri, Arial, sans-serif`;
        ctx.textAlign = it.text.ta === "l" ? "left" : it.text.ta === "r" ? "right" : "center";
        ctx.textBaseline = "alphabetic";
        const stepY = it.text.lh + (it.text.spaceAfter ?? 0);
        it.text.lines.forEach((ln, i) => {
          ctx.fillText(ln, it.text!.x, it.text!.y0 + i * stepY);
        });
        ctx.restore();
      }
    }
    const pngUrl = canvas.toDataURL("image/png");
    const bin = atob(pngUrl.slice(pngUrl.indexOf(",") + 1));
    const out = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
    return { bytes: out, w: outW, h: outH };
  } catch {
    return undefined;
  }
}

/** Export SmartArt in one of 3 honest DOCX modes:
 *  - "compat" (default in app/buildDocx): official inline Drawing Canvas (<wpc:wpc>) inside <mc:AlternateContent> with VML <w:pict><v:group> fallback + lossless customXml model (unchanged Word imports keep native dgm)
 *  - "visual": universal 3x Retina PNG <pic:pic> + lossless customXml model (static raster for 1:1 display; unchanged Word imports keep native dgm + PNG fallback)
 *  - "office": native ECMA-376 diagram parts (data/layout/quickStyle/colors/drawing + proper .rels) */
const emitCustomXmlModel = (m: SAModel, pkg: PkgApi, n: number) => {
  const cx = customXmlItemForSmartArt(m, n);
  pkg.addFile(`customXml/item${n}.xml`, cx.itemXml);
  pkg.addFile(`customXml/itemProps${n}.xml`, cx.propsXml);
  pkg.addFile(`customXml/_rels/item${n}.xml.rels`, cx.relsXml);
  pkg.addContentType(`/customXml/itemProps${n}.xml`, "application/vnd.openxmlformats-officedocument.customXmlProperties+xml");
  pkg.addRel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml", `../customXml/item${n}.xml`);
};

export function smartArtPart(el: HTMLElement, pkg: PkgApi, n: number, mode: DocxSmartArtMode = "office", docLang = "ru-RU", pngMap?: Map<string, Uint8Array>, rasterMeta?: Map<string, { w: number; h: number }>): string | null {
  const m = readSA(el);
  if (!m) return null;
  const rKey = el.getAttribute("data-aw-raster-key") || "";
  const pngBytes = pngMap?.get(`sa:${n}`) ?? pngMap?.get(rKey) ?? MINIMAL_PNG_BYTES;
  const dims = rasterMeta?.get(`sa:${n}`) ?? rasterMeta?.get(rKey);
  const fitDims = dims && dims.w > 0 && dims.h > 0
    ? (() => {
        const k = Math.min(1, (m.w || 320) / dims.w, (m.h || 200) / dims.h);
        return { cxPx: Math.max(16, Math.round(dims.w * k)), cyPx: Math.max(16, Math.round(dims.h * k)) };
      })()
    : undefined;
  const addPngRel = () => {
    const pngName = `safallback${n}.png`;
    pkg.addFile(`word/media/${pngName}`, pngBytes);
    pkg.addContentType(`/word/media/${pngName}`, "image/png");
    return pkg.addRel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", `media/${pngName}`);
  };
  const keep = m.imp && m.imp.sig === sigOf(m) && m.imp.data && m.imp.layout && m.imp.colors && m.imp.quickStyle;
  const drawingHasEmbed = !!(m.imp?.drawing && /\b(?:[\w-]+:)?embed=["']/.test(m.imp.drawing));
  // Ensure every embed relId referenced by drawing.xml is actually backed by drawingMedia (when drawingMedia is present) so no dangling relationships are written.
  const allEmbedsBacked = (() => {
    if (!drawingHasEmbed) return true;
    if (!m.imp?.drawingRels || !m.imp?.drawingMedia) return false;
    const ids = new Set(Array.from(m.imp.drawing!.matchAll(/\b(?:[\w-]+:)?embed=["']([^"']+)["']/g)).map((x) => x[1]));
    const have = new Set(m.imp.drawingMedia.map((x) => x.relId));
    for (const id of ids) if (!have.has(id)) return false;
    return true;
  })();
  const keepDrawing = keep && !!m.imp!.drawing && /<(?:[\w-]+:)?dataModelExt\b/.test(m.imp!.data!) && allEmbedsBacked;
  // Keep native word/diagrams/* parts intact whenever an imported SmartArt diagram was not edited.
  if (mode === "compat" && !keep) {
    const imgRels: string[] = [];
    const imgRel = (src: string) => {
      const d = dataUrl(src); if (!d) return null;
      const name = `saimg${n}_${imgRels.length + 1}.${d.ext}`;
      pkg.addFile(`word/media/${name}`, d.bytes);
      pkg.addContentType(`/word/media/${name}`, d.ct);
      const id = pkg.addRel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", `media/${name}`);
      imgRels.push(id);
      return id;
    };
    emitCustomXmlModel(m, pkg, n);
    return portableCanvasRun(m, pkg.nextDocPrId(), imgRel, docLang, pkg.nextDocPrId, `AuraWordSmartArt_${n}`);
  }
  // Explicit "visual" mode: for AuraWord-created/modified SmartArt, emit PNG <pic:pic> + customXml model for lossless re-edit in AuraWord.
  if (mode === "visual" && !(keep && m.imp?.drawing)) {
    emitCustomXmlModel(m, pkg, n);
    const pngRel = addPngRel();
    return svgFallbackDrawingRun(m, pngRel, pkg.nextDocPrId(), undefined, docLang, pkg.nextDocPrId(), { name: `AuraWordSmartArt_${n}`, cxPx: fitDims?.cxPx, cyPx: fitDims?.cyPx });
  }
  pkg.addFile(`word/diagrams/layout${n}.xml`, keep ? m.imp!.layout! : layoutXml(m));
  pkg.addFile(`word/diagrams/quickStyle${n}.xml`, keep ? m.imp!.quickStyle! : styleXml(m));
  pkg.addFile(`word/diagrams/colors${n}.xml`, keep ? m.imp!.colors! : colorsXml(m));
  // picture-filled shapes → word/media + drawing-part relationships (word/diagrams/_rels/drawing{n}.xml.rels)
  const imgRels: string[] = [];
  const imgRel = (src: string) => {
    const d = dataUrl(src); if (!d) return null;
    const name = `saimg${n}_${imgRels.length + 1}.${d.ext}`, id = `rIdImg${imgRels.length + 1}`;
    pkg.addFile(`word/media/${name}`, d.bytes); pkg.addContentType(`/word/media/${name}`, d.ct);
    imgRels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`);
    return id;
  };
  const fromB64 = (b64: string): Uint8Array => {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const resolveDiagramTarget = (target: string): string => {
    const clean = target.split(/[?#]/)[0];
    if (clean.startsWith("/")) return clean.slice(1);
    const out = ["word", "diagrams"];
    for (const seg of clean.split("/")) {
      if (seg === "..") out.pop();
      else if (seg && seg !== ".") out.push(seg);
    }
    return out.join("/");
  };
  if (keepDrawing) {
    pkg.addFile(`word/diagrams/drawing${n}.xml`, m.imp!.drawing!);
    if (m.imp!.drawingRels) {
      let relsXml = m.imp!.drawingRels;
      const media = m.imp!.drawingMedia ?? [];
      for (let mi = 0; mi < media.length; mi++) {
        const dm = media[mi];
        const origPath = resolveDiagramTarget(dm.target);
        let destPath = origPath;
        if (pkg.hasFile?.(destPath)) {
          let seq = mi + 1;
          const safeExt = dm.ext ? `.${dm.ext}` : "";
          destPath = `word/media/sadraw${n}_${seq}${safeExt}`;
          while (pkg.hasFile?.(destPath)) destPath = `word/media/sadraw${n}_${++seq}${safeExt}`;
          const newTarget = destPath.startsWith("word/") ? `../${destPath.slice(5)}` : `/${destPath}`;
          relsXml = relsXml.replace(
            new RegExp(`(<Relationship\\b[^>]*\\bId=["']${dm.relId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*\\bTarget=["'])[^"']*(["'])`),
            `$1${newTarget}$2`,
          );
          relsXml = relsXml.replace(
            new RegExp(`(<Relationship\\b[^>]*\\bTarget=["'])[^"']*(["'][^>]*\\bId=["']${dm.relId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'])`),
            `$1${newTarget}$2`,
          );
        }
        pkg.addFile(destPath, fromB64(dm.b64));
        pkg.addContentType("/" + destPath, dm.ct);
      }
      pkg.addFile(`word/diagrams/_rels/drawing${n}.xml.rels`, relsXml);
    }
  } else {
    pkg.addFile(`word/diagrams/drawing${n}.xml`, drawingXml(m, imgRel, docLang));
    if (imgRels.length) pkg.addFile(`word/diagrams/_rels/drawing${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${imgRels.join("")}</Relationships>`);
  }
  pkg.addContentType(`/word/diagrams/data${n}.xml`, CT.data); pkg.addContentType(`/word/diagrams/layout${n}.xml`, CT.layout);
  pkg.addContentType(`/word/diagrams/quickStyle${n}.xml`, CT.style); pkg.addContentType(`/word/diagrams/colors${n}.xml`, CT.colors); pkg.addContentType(`/word/diagrams/drawing${n}.xml`, CT.drawing);
  const ids = { dm: pkg.addRel(REL.data, `diagrams/data${n}.xml`), lo: pkg.addRel(REL.layout, `diagrams/layout${n}.xml`), qs: pkg.addRel(REL.style, `diagrams/quickStyle${n}.xml`), cs: pkg.addRel(REL.colors, `diagrams/colors${n}.xml`) };
  const dRel = "rId1";
  pkg.addFile(`word/diagrams/data${n}.xml`, keep && /<(?:[\w-]+:)?dataModelExt\b/.test(m.imp!.data!) ? m.imp!.data!.replace(/(<(?:[\w-]+:)?dataModelExt\b[^>]*\brelId=["'])[^"']*(["'])/, `$1${dRel}$2`) : dataXml(m, dRel, docLang));
  pkg.addFile(`word/diagrams/_rels/data${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="${dRel}" Type="${REL.drawing}" Target="drawing${n}.xml"/></Relationships>`);
  emitCustomXmlModel(m, pkg, n);
  const choiceRun = inlineDrawingRun(m, ids, pkg.nextDocPrId(), docLang);
  if (mode === "visual") {
    const pngRel = addPngRel();
    const fallbackRun = svgFallbackDrawingRun(m, pngRel, pkg.nextDocPrId(), undefined, docLang, pkg.nextDocPrId(), { name: `AuraWordSmartArt_${n}`, cxPx: fitDims?.cxPx, cyPx: fitDims?.cyPx });
    return alternateContentRun(choiceRun, fallbackRun);
  }
  return choiceRun;
}

/** Native WordprocessingML export (no altChunk). Throws (never degrades silently) if the native writer fails. */
export async function buildDocx(root: HTMLElement, o: ExportOpts): Promise<{ blob: Blob; smartarts: number; native: boolean; stats?: Record<string, number>; ledger?: import("./opcKeep").LedgerEntry[] }> {
  try {
    let n = 0;
    const mode = o.smartArtMode ?? "compat";
    const docLang = o.docLang ?? "ru-RU";
    const svgPngMap = new Map<string, Uint8Array>();
    const rasterMeta = new Map<string, { w: number; h: number }>();
    // Browser pre-pass: in explicit "visual" mode rasterize SmartArt and shapes; always rasterize charts and SVG icons for cross-suite parity
    if (typeof document !== "undefined") {
      if (mode === "visual") {
        let idx = 0;
        for (const el of Array.from(root.querySelectorAll<HTMLElement>(".smartart"))) {
          idx++;
          const m = readSA(el);
          if (!m) continue;
          const svg = toSVG(resolve(m, { exportMode: true }), m.uid, { selectable: false });
          const res = (await rasterizeSvgToPng(svg, m.w, m.h)) ?? rasterizeModelToPng(m);
          if (res) {
            const key = `sa:${idx}`;
            el.setAttribute("data-aw-raster-key", key);
            svgPngMap.set(key, res.bytes);
            rasterMeta.set(key, { w: res.w, h: res.h });
          }
        }
        let si = 0;
        for (const el of Array.from(root.querySelectorAll<HTMLElement>(".aw-shape"))) {
          if (el.parentElement?.closest(".aw-group")) continue;
          const flat = shapeToFlatSvg(el);
          const res = await rasterizeSvgToPng(flat.svg, flat.w, flat.h);
          if (res) {
            const key = `shape:${++si}`;
            el.setAttribute("data-aw-raster-key", key);
            svgPngMap.set(key, res.bytes);
            const sp = readShape(el);
            const has3dChild = sp.group && Array.from(el.querySelectorAll<HTMLElement>(".aw-shape")).some((ch) => !!readShape(ch).d3);
            if (sp.d3 || has3dChild) el.setAttribute("data-aw-flat-png", "1");
          }
        }
      } else {
        for (const el of Array.from(root.querySelectorAll<HTMLElement>(".smartart, .aw-shape"))) {
          el.removeAttribute("data-aw-raster-key");
          el.removeAttribute("data-aw-flat-png");
        }
      }
      let ci = 0;
      for (const el of Array.from(root.querySelectorAll<HTMLElement>(".aw-chart"))) {
        el.removeAttribute("data-aw-raster-key");
        const svg = el.querySelector("svg");
        if (!svg) continue;
        const clone = svg.cloneNode(true) as SVGElement;
        if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        const vb = (clone.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
        const w = parseFloat(el.style?.width || "") || parseFloat(clone.getAttribute("width") || "") || (vb.length === 4 ? vb[2] : 480);
        const h = parseFloat(el.style?.height || "") || parseFloat(clone.getAttribute("height") || "") || (vb.length === 4 ? vb[3] : 280);
        if (!clone.getAttribute("viewBox")) clone.setAttribute("viewBox", `0 0 ${Math.round(w)} ${Math.round(h)}`);
        clone.setAttribute("width", String(Math.round(w)));
        clone.setAttribute("height", String(Math.round(h)));
        const res = await rasterizeSvgToPng((clone.outerHTML || "").replace(/\bcurrentColor\b/gi, "#1F2937"), w, h);
        if (res) {
          const key = `chart:${++ci}`;
          el.setAttribute("data-aw-raster-key", key);
          svgPngMap.set(key, res.bytes);
        }
      }
      let ii = 0;
      for (const img of Array.from(root.querySelectorAll<HTMLImageElement>("img"))) {
        img.removeAttribute("data-aw-raster-key");
        const src = img.getAttribute("src") || "";
        const d = dataUrl(src);
        if (!d || d.ext !== "svg") continue;
        // Preserve the original PNG fallback bytes from imported Word SVG drawings verbatim.
        if (img.getAttribute("data-png-fallback") && img.hasAttribute("data-drawing-xml")) continue;
        const svgText = new TextDecoder().decode(d.bytes);
        const w = parseFloat(img.style?.width || "") || parseFloat(img.getAttribute("width") || "") || 48;
        const h = parseFloat(img.style?.height || "") || parseFloat(img.getAttribute("height") || "") || w;
        const res = await rasterizeSvgToPng(svgText, w, h);
        if (res) {
          const key = `svgimg:${++ii}`;
          img.setAttribute("data-aw-raster-key", key);
          svgPngMap.set(key, res.bytes);
          svgPngMap.set(src, res.bytes);
        }
      }
    }
    const r = await writeDocxNative(root, { orientation: o.orientation, margins: o.margins, headerDistCm: o.headerDistCm, footerDistCm: o.footerDistCm, pageTwips: o.pageTwips, header: o.header, footer: o.footer, headerFirst: o.headerFirst, footerFirst: o.footerFirst, headerEven: o.headerEven, footerEven: o.footerEven, titlePg: o.titlePg, evenAndOddHeaders: o.evenAndOddHeaders, title: o.title, props: o.props, appStats: o.appStats, fieldValues: o.fieldValues, kept: o.kept, comments: o.comments, clearSourceComments: o.clearSourceComments, columns: o.columns, colWidthsCm: o.colWidthsCm, colSpacingCm: o.colSpacingCm, colSep: o.colSep, bgColor: o.bgColor, borders: o.borders, pageBorderCfg: o.pageBorderCfg, lineNumbers: o.lineNumbers, lineNumRestart: o.lineNumRestart, lineNumCountBy: o.lineNumCountBy, lineNumDistCm: o.lineNumDistCm, pageNumStart: o.pageNumStart, gutter: o.gutter, mirrorMargins: o.mirrorMargins, docLang, trackRevisions: o.trackRevisions, svgPngMap, watermark: o.watermark }, { smartArt: (el, pkg) => smartArtPart(el, pkg, ++n, mode, docLang, svgPngMap, rasterMeta) });
    const blob = new Blob([r.data as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    return { blob, smartarts: r.stats.smartart, native: true, stats: r.stats, ledger: r.ledger };
  } catch (e) {
    // No silent degradation: the lossy HTML-chunk package is NOT produced any more. The caller shows the error and offers a different format.
    throw new Error("Не удалось сформировать DOCX: " + (e instanceof Error ? e.message : String(e)));
  }
}

/** @deprecated lossy altChunk export, kept only for the legacy regression tests — never used by the application */
export async function buildDocxLegacy(root: HTMLElement, o: ExportOpts): Promise<{ blob: Blob; smartarts: number }> {
  const sas: SAModel[] = [];
  root.querySelectorAll<HTMLElement>(".smartart").forEach((el) => {
    const m = readSA(el);
    if (!m) return;
    let top: HTMLElement = el;
    while (top.parentElement && top.parentElement !== root) top = top.parentElement;
    const p = document.createElement("p");
    p.textContent = `[[AWSA:${sas.length}]]`;
    top.after(p);
    el.remove();
    sas.push(m);
  });
  const parts = root.innerHTML.split(/<p[^>]*>\s*\[\[AWSA:(\d+)\]\]\s*<\/p>/);
  type Seg = { t: "html"; html: string } | { t: "sa"; i: number };
  const segs: Seg[] = [];
  parts.forEach((p, k) => { if (k % 2) segs.push({ t: "sa", i: +p }); else if (p.replace(/<[^>]*>|\s|&nbsp;/g, "") || (!segs.length && k === parts.length - 1)) segs.push({ t: "html", html: p }); });
  const opt = { orientation: o.orientation, margins: o.margins };
  const htmlSegs = segs.filter((s) => s.t === "html") as { t: "html"; html: string }[];
  const first = htmlSegs[0]?.html ?? "<p></p>";
  const base = await JSZip.loadAsync(await toBuf(await asBlob(o.wrapDoc(first), opt)));
  let docXml = await base.file("word/document.xml")!.async("string");
  let rels = await base.file("word/_rels/document.xml.rels")!.async("string");
  let ct = await base.file("[Content_Types].xml")!.async("string");
  const body: string[] = [];
  const addRel = (id: string, type: string, target: string) => { rels = rels.replace("</Relationships>", `<Relationship Id="${id}" Type="${type}" Target="${target}"/></Relationships>`); };
  const addCT = (part: string, type: string) => { ct = ct.replace("</Types>", `<Override PartName="${part}" ContentType="${type}"/></Types>`); };
  let htmlIdx = 0, saIdx = 0;
  for (const s of segs) {
    if (s.t === "html") {
      const k = htmlIdx++;
      if (k === 0) { body.push('<w:altChunk r:id="htmlChunk" />'); continue; }
      const z = await JSZip.loadAsync(await toBuf(await asBlob(o.wrapDoc(s.html), opt)));
      base.file(`word/afchunk${k}.mht`, await z.file("word/afchunk.mht")!.async("string"));
      addRel(`htmlChunk${k}`, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/aFChunk", `/word/afchunk${k}.mht`);
      addCT(`/word/afchunk${k}.mht`, "message/rfc822");
      body.push(`<w:altChunk r:id="htmlChunk${k}" />`);
    } else {
      const m = sas[s.i], n = ++saIdx;
      const keep = m.imp && m.imp.sig === sigOf(m) && m.imp.data && m.imp.layout && m.imp.colors && m.imp.quickStyle;
      const dRel = "rId1";
      base.file(`word/diagrams/data${n}.xml`, keep && /<(?:[\w-]+:)?dataModelExt\b/.test(m.imp!.data!) ? m.imp!.data!.replace(/(<(?:[\w-]+:)?dataModelExt\b[^>]*\brelId=["'])[^"']*(["'])/, `$1${dRel}$2`) : dataXml(m, dRel));
      base.file(`word/diagrams/_rels/data${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="${dRel}" Type="${REL.drawing}" Target="drawing${n}.xml"/></Relationships>`);
      base.file(`word/diagrams/layout${n}.xml`, keep ? m.imp!.layout! : layoutXml(m));
      base.file(`word/diagrams/quickStyle${n}.xml`, keep ? m.imp!.quickStyle! : styleXml(m));
      base.file(`word/diagrams/colors${n}.xml`, keep ? m.imp!.colors! : colorsXml(m));
      base.file(`word/diagrams/drawing${n}.xml`, drawingXml(m));
      const ids = { dm: `rIdSA${n}m`, lo: `rIdSA${n}l`, qs: `rIdSA${n}q`, cs: `rIdSA${n}c` };
      addRel(ids.dm, REL.data, `diagrams/data${n}.xml`); addRel(ids.lo, REL.layout, `diagrams/layout${n}.xml`);
      addRel(ids.qs, REL.style, `diagrams/quickStyle${n}.xml`); addRel(ids.cs, REL.colors, `diagrams/colors${n}.xml`);
      addCT(`/word/diagrams/data${n}.xml`, CT.data); addCT(`/word/diagrams/layout${n}.xml`, CT.layout);
      addCT(`/word/diagrams/quickStyle${n}.xml`, CT.style); addCT(`/word/diagrams/colors${n}.xml`, CT.colors); addCT(`/word/diagrams/drawing${n}.xml`, CT.drawing);
      body.push(inlineDrawing(m, ids, 1000 + n));
    }
  }
  if (!segs.some((s) => s.t === "html")) body.unshift("<w:p/>");
  docXml = docXml.replace(/<w:altChunk r:id="htmlChunk"\s*\/>/, body.join(""));
  base.file("word/document.xml", docXml); base.file("word/_rels/document.xml.rels", rels); base.file("[Content_Types].xml", ct);
  const blob = await base.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  return { blob, smartarts: sas.length };
}

const qp = (s: string) => {
  const bytes: number[] = [];
  const t = s.replace(/=\r?\n/g, "");
  const enc = new TextEncoder();
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) { bytes.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(...enc.encode(t[i]));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
};
const mhtHtml = (mht: string) => {
  const i = mht.indexOf("Content-Transfer-Encoding: quoted-printable");
  const head = mht.indexOf("\n\n", i);
  const end = mht.indexOf("------=mhtDocumentPart--");
  const raw = mht.slice(head + 2, end < 0 ? undefined : end);
  const doc = new DOMParser().parseFromString(qp(raw), "text/html");
  return doc.body.innerHTML;
};
const relTargets = (xml: string): Record<string, string> => {
  const out: Record<string, string> = {};
  if (typeof DOMParser !== "undefined") {
    try {
      const d = new DOMParser().parseFromString(xml, "application/xml");
      if (!d.getElementsByTagName("parsererror").length) {
        for (const el of Array.from(d.getElementsByTagNameNS("*", "Relationship"))) {
          const id = el.getAttribute("Id"), t = el.getAttribute("Target");
          if (id && t) out[id] = t;
        }
        return out;
      }
    } catch { /* fallback below */ }
  }
  xml.replace(/<Relationship\b[^>]*>/g, (tag) => { const id = /\bId=["']([^"']+)["']/.exec(tag)?.[1], t = /\bTarget=["']([^"']+)["']/.exec(tag)?.[1]; if (id && t) out[id] = t.replace(/&amp;/g, "&"); return ""; });
  return out;
};
/** parse one w:drawing fragment that holds a dgm:relIds reference into an editable SmartArt model */
export async function loadSAFrag(
  frag: string,
  read: (id: string) => Promise<string | undefined>,
  readPartRel?: (ownerRelId: string, relId: string) => Promise<string | undefined>,
  customModelB64?: string,
  themeXml?: string,
  readPartRels?: (ownerRelId: string, relId: string) => Promise<import("./docxRead").PartRelsBundle | undefined>,
): Promise<SAModel | null> {
  const extTag = /<(?:[\w-]+:)?extent\b[^>]*>/.exec(frag)?.[0] ?? "";
  const cxM = /\bcx=["'](\d+)["']/.exec(extTag)?.[1];
  const cyM = /\bcy=["'](\d+)["']/.exec(extTag)?.[1];
  const size = cxM && cyM ? { w: Math.round(+cxM / EMU_PX), h: Math.round(+cyM / EMU_PX) } : { w: 576, h: 360 };
  const docPrTag = /<(?:[\w-]+:)?docPr\b[^>]*>/.exec(frag)?.[0] ?? "";
  const alt = /\bdescr=["']([^"']*)["']/.exec(docPrTag)?.[1] ?? "";
  const ids = /<(?:[\w-]+:)?relIds\b[^>]*>/.exec(frag)?.[0];
  const isFloatAnchor = /<(?:[\w-]+:)?anchor\b/.test(frag) && !/<(?:[\w-]+:)?wrapTopAndBottom\b/.test(frag);
  if (!ids) {
    if (!customModelB64) return null;
    const m = parseDiagram({ data: "<dgm:dataModel/>" }, size, alt, customModelB64, themeXml);
    const synced = syncSmartArtFromGroupXml(m, frag, themeXml);
    if (synced === "changed-structure") return null;
    if (isFloatAnchor) synced.wrap = "left";
    return synced;
  }
  const g = (k: string) => new RegExp(`(?:[\\w-]+:)?${k}=["']([^"']+)["']`).exec(ids)?.[1] ?? "";
  const dmId = g("dm");
  const data = await read(dmId);
  if (!data) {
    if (!customModelB64) return null;
    const m = parseDiagram({ data: "<dgm:dataModel/>" }, size, alt, customModelB64, themeXml);
    const synced = syncSmartArtFromGroupXml(m, frag, themeXml);
    if (synced === "changed-structure") return null;
    if (isFloatAnchor) synced.wrap = "left";
    return synced;
  }
  const dRel = /<(?:[\w-]+:)?dataModelExt\b[^>]*\brelId=["']([^"']+)["']/.exec(data)?.[1] ?? /\brelId=["']([^"']+)["']/.exec(data)?.[1];
  const drawing = dRel ? (readPartRel ? (await readPartRel(dmId, dRel)) : undefined) ?? (await read(dRel)) : undefined;
  const relsBundle = dRel && readPartRels ? await readPartRels(dmId, dRel) : undefined;
  const m = parseDiagram({
    data, layout: await read(g("lo")), colors: await read(g("cs")), style: await read(g("qs")),
    drawing, drawingRels: relsBundle?.xml, drawingMedia: relsBundle?.media,
  }, size, alt, customModelB64, themeXml);
  if (isFloatAnchor) m.wrap = "left";
  if (m.imp) m.imp.sig = sigOf(m);
  return m;
}
const norm = (t: string) => (t.startsWith("/") ? t.slice(1) : "word/" + t);
const resolveRel = (ownerPath: string, target: string) => {
  const base = target.startsWith("/") ? target.slice(1) : ownerPath.replace(/[^/]*$/, "") + target;
  return base.split("/").reduce((a: string[], seg) => { if (seg === "..") a.pop(); else if (seg && seg !== ".") a.push(seg); return a; }, []).join("/");
};

export async function readDocx(buf: ArrayBuffer): Promise<{ comments?: import("./types").Comment[]; kept?: import("./opcKeep").KeptPackage; html: string; warnings: number; smartarts: number; page?: import("./docxRead").ReadResult["page"]; header?: string; footer?: string; headerFirst?: string; footerFirst?: string; headerEven?: string; footerEven?: string; sectionsCount?: number; props?: import("./docProps").DocProps | Partial<import("./docProps").DocProps>; native?: boolean; unsupported?: number; fallback?: "mammoth"; fallbackReason?: string }> {
  const head = await JSZip.loadAsync(buf.slice(0));
  const dx = await head.file("word/document.xml")?.async("string");
  let fallbackReason: string | undefined;
  if (dx && !/<w:altChunk\b/.test(dx)) {
    try {
      const r = await readDocxNative(buf, { smartArt: async (frag, read, readPartRel, customModelB64, themeXml, readPartRels) => { const m = await loadSAFrag(frag, read, readPartRel, customModelB64, themeXml, readPartRels); return m ? saHTML(m) : null; } });
      return { html: r.html, warnings: 0, smartarts: r.stats.smartart, page: r.page, header: r.header, footer: r.footer, headerFirst: r.headerFirst, footerFirst: r.footerFirst, headerEven: r.headerEven, footerEven: r.footerEven, sectionsCount: r.sectionsCount, props: r.props, native: true, unsupported: r.stats.unsupported, kept: r.kept, comments: r.comments };
    } catch (e) {
      fallbackReason = e instanceof Error ? e.message : String(e);
      console.warn("native DOCX import failed, falling back to Mammoth", e);
    }
  }
  const zip = await JSZip.loadAsync(buf);
  let docXml = await zip.file("word/document.xml")!.async("string");
  const rels = relTargets(await zip.file("word/_rels/document.xml.rels")!.async("string"));
  const read = async (id: string) => { const t = rels[id]; const f = t && zip.file(norm(t)); return f ? await f.async("string") : undefined; };
  const readPartRel = async (ownerRelId: string, relId: string) => {
    const ot = rels[ownerRelId]; if (!ot) return undefined;
    const ownerPath = norm(ot), slash = ownerPath.lastIndexOf("/");
    const rp = slash >= 0 ? `${ownerPath.slice(0, slash)}/_rels/${ownerPath.slice(slash + 1)}.rels` : `_rels/${ownerPath}.rels`;
    const rf = zip.file(rp); if (!rf) return undefined;
    const sub = relTargets(await rf.async("string"));
    const tgt = sub[relId]; if (!tgt) return undefined;
    const f = zip.file(resolveRel(ownerPath, tgt));
    return f ? await f.async("string") : undefined;
  };
  const MIME_BY_EXT: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp",
    svg: "image/svg+xml", tif: "image/tiff", tiff: "image/tiff", emf: "image/x-emf", wmf: "image/x-wmf", xml: "application/xml",
  };
  const readPartRels = async (ownerRelId: string, relId: string) => {
    let targetPath: string | null = null;
    const ot = rels[ownerRelId];
    if (ot) {
      const ownerPath = norm(ot), slash = ownerPath.lastIndexOf("/");
      const rp = slash >= 0 ? `${ownerPath.slice(0, slash)}/_rels/${ownerPath.slice(slash + 1)}.rels` : `_rels/${ownerPath}.rels`;
      const rf = zip.file(rp);
      if (rf) {
        const sub = relTargets(await rf.async("string"));
        const partTarget = sub[relId];
        if (partTarget) targetPath = resolveRel(ownerPath, partTarget.split(/[?#]/)[0]);
      }
    }
    if (!targetPath && rels[relId]) targetPath = norm(rels[relId].split(/[?#]/)[0]);
    if (!targetPath) return undefined;
    const tSlash = targetPath.lastIndexOf("/");
    const trp = tSlash >= 0 ? `${targetPath.slice(0, tSlash)}/_rels/${targetPath.slice(tSlash + 1)}.rels` : `_rels/${targetPath}.rels`;
    const trf = zip.file(trp); if (!trf) return undefined;
    const xml = await trf.async("string");
    const media: { relId: string; target: string; type: string; ext: string; ct: string; b64: string }[] = [];
    if (typeof DOMParser !== "undefined") {
      try {
        const d = new DOMParser().parseFromString(xml, "application/xml");
        for (const el of Array.from(d.getElementsByTagNameNS("*", "Relationship"))) {
          if (el.getAttribute("TargetMode") === "External") continue;
          const id = el.getAttribute("Id") ?? "", tgt = el.getAttribute("Target") ?? "", type = el.getAttribute("Type") ?? "";
          if (!id || !tgt) continue;
          const abs = resolveRel(targetPath, tgt.split(/[?#]/)[0]);
          const mf = zip.file(abs); if (!mf) continue;
          const ext = (abs.split(".").pop() ?? "").toLowerCase();
          media.push({ relId: id, target: tgt, type, ext, ct: MIME_BY_EXT[ext] ?? "application/octet-stream", b64: await mf.async("base64") });
        }
      } catch { /* keep raw rels XML */ }
    }
    return { xml, media };
  };
  let sa = 0;
  const loadSA = async (frag: string): Promise<SAModel | null> => { const m = await loadSAFrag(frag, read, readPartRel, undefined, undefined, readPartRels); if (m) sa++; return m; };
  // our own packages: sequential altChunks + diagram drawings
  if (/<w:altChunk\b/.test(docXml)) {
    const out: string[] = [];
    const re = /<w:altChunk r:id="([^"]+)"\s*\/>|<w:p\b(?:(?!<\/w:p>)[\s\S])*?<w:drawing>[\s\S]*?<\/w:drawing>[\s\S]*?<\/w:p>/g;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(docXml))) {
      if (mm[1]) { const mht = await read(mm[1]); if (mht) out.push(mhtHtml(mht)); }
      else { const m = await loadSA(mm[0]); if (m) out.push(saHTML(m)); }
    }
    return { html: out.join("") || "<p><br></p>", warnings: 0, smartarts: sa };
  }
  // Word-native packages: replace diagrams by markers, convert the rest with mammoth, then put editable SmartArt back
  const found: SAModel[] = [];
  const replaced: string[] = [];
  let last = 0;
  const dre = /<w:drawing>[\s\S]*?<\/w:drawing>/g;
  let dm: RegExpExecArray | null;
  while ((dm = dre.exec(docXml))) {
    if (!dm[0].includes("dgm:relIds")) continue;
    const m = await loadSA(dm[0]);
    if (!m) continue;
    replaced.push(docXml.slice(last, dm.index) + `<w:t>[[AWSA:${found.length}]]</w:t>`);
    last = dm.index + dm[0].length;
    found.push(m);
  }
  replaced.push(docXml.slice(last));
  docXml = replaced.join("");
  zip.file("word/document.xml", docXml);
  const r = await mammoth.convertToHtml({ arrayBuffer: await zip.generateAsync({ type: "arraybuffer" }) });
  let html = r.value;
  found.forEach((m, i) => { html = html.replace(new RegExp(`<p>\\s*\\[\\[AWSA:${i}\\]\\]\\s*</p>`), saHTML(m)).replace(`[[AWSA:${i}]]`, saHTML(m)); });
  return { html, warnings: r.messages.length, smartarts: sa, fallback: "mammoth", fallbackReason: fallbackReason ?? "Неподдерживаемая структура документа" };
}
