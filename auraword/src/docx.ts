/* DOCX writer/reader that keeps SmartArt as real DrawingML diagram parts (never a picture). */
import JSZip from "jszip";
import mammoth from "mammoth";
import { asBlob } from "html-docx-js-typescript";
import { CT, REL, alternateContentRun, colorsXml, dataXml, drawingXml, inlineDrawing, inlineDrawingRun, layoutXml, parseDiagram, portableGroupRun, styleXml, svgFallbackDrawingRun, EMU_PX } from "./smartart/ooxml";
import { writeDocxNative, dataUrl, type PkgApi } from "./docxWrite";
import { readDocxNative } from "./docxRead";
import { readSA, saHTML } from "./smartart/dom";
import { sigOf, type SAModel } from "./smartart/model";
import { resolve, toSVG } from "./smartart/render";
import type { DocxSmartArtMode } from "./types";

export type { DocxSmartArtMode };
export interface ExportOpts { wrapDoc: (body: string) => string; orientation: "landscape" | "portrait"; margins: { top: number; right: number; bottom: number; left: number }; pageTwips?: [number, number]; header?: string; footer?: string; headerFirst?: string; footerFirst?: string; headerEven?: string; footerEven?: string; titlePg?: boolean; evenAndOddHeaders?: boolean; title?: string; props?: import("./docProps").DocProps; appStats?: import("./docProps").AppStats; fieldValues?: import("./fields").FieldValues; kept?: import("./opcKeep").KeptPackage | null; comments?: import("./types").Comment[]; columns?: number; colWidthsCm?: number[]; colSpacingCm?: number; colSep?: boolean; bgColor?: string; borders?: boolean; pageBorderCfg?: import("./types").PageBorderConfig; lineNumbers?: boolean; lineNumRestart?: "continuous" | "newPage" | "newSection"; lineNumCountBy?: number; lineNumDistCm?: number; pageNumStart?: number; gutter?: number; mirrorMargins?: boolean; smartArtMode?: DocxSmartArtMode; docLang?: string; trackRevisions?: boolean }
const toBuf = async (b: unknown): Promise<ArrayBuffer | Uint8Array> => (b instanceof Blob ? b.arrayBuffer() : (b as Uint8Array));

async function rasterizeSvgToPng(svgXml: string, w: number, h: number): Promise<Uint8Array | undefined> {
  if (typeof document === "undefined" || typeof Image === "undefined") return undefined;
  try {
    let withNs = /xmlns=/.test(svgXml) ? svgXml : svgXml.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    if (!/xmlns:xlink=/.test(withNs)) withNs = withNs.replace("<svg", '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    let pad = 0;
    const vb = /viewBox="([^"]+)"/.exec(withNs);
    const nums = vb ? vb[1].trim().split(/[\s,]+/).map(Number) : [];
    const vw = nums.length === 4 && nums.every(Number.isFinite) ? nums[2] : w;
    const vh = nums.length === 4 && nums.every(Number.isFinite) ? nums[3] : h;
    if (/skewX\(-9\)/.test(withNs)) {
      pad = Math.max(28, Math.ceil(vh * 0.18 + vw * 0.08));
    } else if (/rotate\(-2\.5/.test(withNs)) {
      pad = Math.max(24, Math.ceil(Math.hypot(vw, vh) * 0.03 + 14));
    } else if (/overflow="visible"|class="sa-svg"|<feDropShadow|<feGaussianBlur/.test(withNs)) {
      pad = 22;
    }
    if (pad > 0) {
      if (nums.length === 4 && nums.every(Number.isFinite) && vb) {
        withNs = withNs.replace(vb[0], `viewBox="${nums[0] - pad} ${nums[1] - pad} ${nums[2] + pad * 2} ${nums[3] + pad * 2}"`);
      }
      withNs = withNs.replace(/width="[\d.]+"/, `width="${Math.round(w + pad * 2)}"`).replace(/height="[\d.]+"/, `height="${Math.round(h + pad * 2)}"`);
    }
    const b64 = btoa(unescape(encodeURIComponent(withNs)));
    const url = `data:image/svg+xml;base64,${b64}`;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = 2;
    const cw = Math.max(24, Math.min(2400, Math.round((w + pad * 2) * scale)));
    const ch = Math.max(24, Math.min(2400, Math.round((h + pad * 2) * scale)));
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, cw, ch);
    const pngUrl = canvas.toDataURL("image/png");
    const bin = atob(pngUrl.slice(pngUrl.indexOf(",") + 1));
    const out = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
    return out;
  } catch {
    return undefined;
  }
}

/** Export SmartArt in one of 3 honest DOCX modes:
 *  - "office": native ECMA-376 diagram parts (data/layout/quickStyle/colors/drawing + proper .rels)
 *  - "compat": portable editable grouped shapes (<wpg:wgp>/<wps:wsp>) + recoverable AuraWord JSON part
 *  - "visual": valid <mc:AlternateContent> with Choice (native SmartArt) and Fallback (PNG raster + embedded SVG asvg:svgBlip) */
export function smartArtPart(el: HTMLElement, pkg: PkgApi, n: number, mode: DocxSmartArtMode = "office", docLang = "ru-RU", pngMap?: Map<string, Uint8Array>): string | null {
  const m = readSA(el);
  if (!m) return null;
  if (mode === "compat") {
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
    // Preserve recoverable AuraWord model alongside portable editable shapes
    const modelJson = JSON.stringify({ ...m, imp: undefined });
    pkg.addFile(`word/diagrams/auraword_sa${n}.json`, modelJson);
    pkg.addContentType(`/word/diagrams/auraword_sa${n}.json`, "application/json");
    return portableGroupRun(m, pkg.nextDocPrId(), imgRel, docLang);
  }
  const keep = m.imp && m.imp.sig === sigOf(m) && m.imp.data && m.imp.layout && m.imp.colors && m.imp.quickStyle;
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
  const drawingHasEmbed = !!(m.imp?.drawing && /r:embed="/.test(m.imp.drawing));
  const keepDrawing = keep && !!m.imp!.drawing && /dsp:dataModelExt\b/.test(m.imp!.data!) && (!drawingHasEmbed || !!m.imp!.drawingRels);
  if (keepDrawing) {
    pkg.addFile(`word/diagrams/drawing${n}.xml`, m.imp!.drawing!);
    if (m.imp!.drawingRels) pkg.addFile(`word/diagrams/_rels/drawing${n}.xml.rels`, m.imp!.drawingRels);
  } else {
    pkg.addFile(`word/diagrams/drawing${n}.xml`, drawingXml(m, imgRel, docLang));
    if (imgRels.length) pkg.addFile(`word/diagrams/_rels/drawing${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${imgRels.join("")}</Relationships>`);
  }
  pkg.addContentType(`/word/diagrams/data${n}.xml`, CT.data); pkg.addContentType(`/word/diagrams/layout${n}.xml`, CT.layout);
  pkg.addContentType(`/word/diagrams/quickStyle${n}.xml`, CT.style); pkg.addContentType(`/word/diagrams/colors${n}.xml`, CT.colors); pkg.addContentType(`/word/diagrams/drawing${n}.xml`, CT.drawing);
  // Register document.xml.rels ONLY for the four diagram parts referenced by dgm:relIds.
  // Per ECMA-376 OPC, dsp:dataModelExt/@relId inside word/diagrams/data{n}.xml MUST resolve via word/diagrams/_rels/data{n}.xml.rels!
  const ids = { dm: pkg.addRel(REL.data, `diagrams/data${n}.xml`), lo: pkg.addRel(REL.layout, `diagrams/layout${n}.xml`), qs: pkg.addRel(REL.style, `diagrams/quickStyle${n}.xml`), cs: pkg.addRel(REL.colors, `diagrams/colors${n}.xml`) };
  const dRel = "rId1";
  pkg.addFile(`word/diagrams/data${n}.xml`, keep && /dsp:dataModelExt\b/.test(m.imp!.data!) ? m.imp!.data!.replace(/(dsp:dataModelExt[^>]*relId=")[^"]*(")/, `$1${dRel}$2`) : dataXml(m, dRel, docLang));
  pkg.addFile(`word/diagrams/_rels/data${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="${dRel}" Type="${REL.drawing}" Target="drawing${n}.xml"/></Relationships>`);
  const choiceRun = inlineDrawingRun(m, ids, pkg.nextDocPrId(), docLang);
  if (mode === "visual") {
    const svgName = `safallback${n}.svg`;
    const svgContent = toSVG(resolve(m, { exportMode: true }), m.uid, { selectable: false });
    pkg.addFile(`word/media/${svgName}`, svgContent);
    pkg.addContentType(`/word/media/${svgName}`, "image/svg+xml");
    const svgRel = pkg.addRel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", `media/${svgName}`);
    const pngBytes = pngMap?.get(`sa:${n}`) ?? pngMap?.get(el.getAttribute("data-aw-raster-key") || "");
    let pngRel: string | undefined;
    if (pngBytes && pngBytes.length > 0) {
      const pngName = `safallback${n}.png`;
      pkg.addFile(`word/media/${pngName}`, pngBytes);
      pkg.addContentType(`/word/media/${pngName}`, "image/png");
      pngRel = pkg.addRel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/image", `media/${pngName}`);
    }
    const fallbackRun = svgFallbackDrawingRun(m, svgRel, pkg.nextDocPrId(), pngRel, docLang);
    return alternateContentRun(choiceRun, fallbackRun);
  }
  return choiceRun;
}

/** Native WordprocessingML export (no altChunk). Throws (never degrades silently) if the native writer fails. */
export async function buildDocx(root: HTMLElement, o: ExportOpts): Promise<{ blob: Blob; smartarts: number; native: boolean; stats?: Record<string, number>; ledger?: import("./opcKeep").LedgerEntry[] }> {
  try {
    let n = 0;
    const mode = o.smartArtMode ?? "office";
    const docLang = o.docLang ?? "ru-RU";
    const svgPngMap = new Map<string, Uint8Array>();
    // Browser pre-pass: rasterize SmartArt fallbacks, charts, and SVG icons into crisp 2x PNGs for universal Word/WPS/LibreOffice/Docs parity
    if (typeof document !== "undefined") {
      if (mode === "visual") {
        let idx = 0;
        for (const el of Array.from(root.querySelectorAll<HTMLElement>(".smartart"))) {
          idx++;
          const m = readSA(el);
          if (!m) continue;
          const svg = toSVG(resolve(m, { exportMode: true }), m.uid, { selectable: false });
          const png = await rasterizeSvgToPng(svg, m.w, m.h);
          if (png) {
            const key = `sa:${idx}`;
            el.setAttribute("data-aw-raster-key", key);
            svgPngMap.set(key, png);
          }
        }
      }
      let ci = 0;
      for (const el of Array.from(root.querySelectorAll<HTMLElement>(".aw-chart"))) {
        const svg = el.querySelector("svg");
        if (!svg) continue;
        const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
        const w = parseFloat(el.style?.width || "") || parseFloat(svg.getAttribute("width") || "") || (vb.length === 4 ? vb[2] : 480);
        const h = parseFloat(el.style?.height || "") || parseFloat(svg.getAttribute("height") || "") || (vb.length === 4 ? vb[3] : 280);
        const png = await rasterizeSvgToPng(svg.outerHTML, w, h);
        if (png) {
          const key = `chart:${++ci}`;
          el.setAttribute("data-aw-raster-key", key);
          svgPngMap.set(key, png);
        }
      }
      let ii = 0;
      for (const img of Array.from(root.querySelectorAll<HTMLImageElement>("img"))) {
        const src = img.getAttribute("src") || "";
        const d = dataUrl(src);
        if (!d || d.ext !== "svg") continue;
        const svgText = new TextDecoder().decode(d.bytes);
        const w = parseFloat(img.style?.width || "") || parseFloat(img.getAttribute("width") || "") || 48;
        const h = parseFloat(img.style?.height || "") || parseFloat(img.getAttribute("height") || "") || w;
        const png = await rasterizeSvgToPng(svgText, w, h);
        if (png) {
          const key = `svgimg:${++ii}`;
          img.setAttribute("data-aw-raster-key", key);
          svgPngMap.set(key, png);
          svgPngMap.set(src, png);
        }
      }
    }
    const r = await writeDocxNative(root, { orientation: o.orientation, margins: o.margins, pageTwips: o.pageTwips, header: o.header, footer: o.footer, headerFirst: o.headerFirst, footerFirst: o.footerFirst, headerEven: o.headerEven, footerEven: o.footerEven, titlePg: o.titlePg, evenAndOddHeaders: o.evenAndOddHeaders, title: o.title, props: o.props, appStats: o.appStats, fieldValues: o.fieldValues, kept: o.kept, comments: o.comments, columns: o.columns, colWidthsCm: o.colWidthsCm, colSpacingCm: o.colSpacingCm, colSep: o.colSep, bgColor: o.bgColor, borders: o.borders, pageBorderCfg: o.pageBorderCfg, lineNumbers: o.lineNumbers, lineNumRestart: o.lineNumRestart, lineNumCountBy: o.lineNumCountBy, lineNumDistCm: o.lineNumDistCm, pageNumStart: o.pageNumStart, gutter: o.gutter, mirrorMargins: o.mirrorMargins, docLang, trackRevisions: o.trackRevisions, svgPngMap }, { smartArt: (el, pkg) => smartArtPart(el, pkg, ++n, mode, docLang, svgPngMap) });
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
      base.file(`word/diagrams/data${n}.xml`, keep && /dsp:dataModelExt\b/.test(m.imp!.data!) ? m.imp!.data!.replace(/(dsp:dataModelExt[^>]*relId=")[^"]*(")/, `$1${dRel}$2`) : dataXml(m, dRel));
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
const relTargets = (xml: string) => { const out: Record<string, string> = {}; xml.replace(/<Relationship\b[^>]*>/g, (tag) => { const id = /Id="([^"]+)"/.exec(tag)?.[1], t = /Target="([^"]+)"/.exec(tag)?.[1]; if (id && t) out[id] = t; return ""; }); return out; };
/** parse one w:drawing fragment that holds a dgm:relIds reference into an editable SmartArt model */
export async function loadSAFrag(frag: string, read: (id: string) => Promise<string | undefined>, readPartRel?: (ownerRelId: string, relId: string) => Promise<string | undefined>): Promise<SAModel | null> {
  const ids = /<dgm:relIds\b[^>]*>/.exec(frag)?.[0];
  if (!ids) return null;
  const g = (k: string) => new RegExp(`r:${k}="([^"]+)"`).exec(ids)?.[1] ?? "";
  const dmId = g("dm");
  const data = await read(dmId);
  if (!data) return null;
  const ext = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(frag);
  const size = ext ? { w: Math.round(+ext[1] / EMU_PX), h: Math.round(+ext[2] / EMU_PX) } : { w: 576, h: 360 };
  const alt = /<wp:docPr[^>]*descr="([^"]*)"/.exec(frag)?.[1] ?? "";
  const dRel = /dsp:dataModelExt[^>]*relId="([^"]+)"/.exec(data)?.[1] ?? /relId="([^"]+)"/.exec(data)?.[1];
  const drawing = dRel ? (readPartRel ? (await readPartRel(dmId, dRel)) : undefined) ?? (await read(dRel)) : undefined;
  const m = parseDiagram({ data, layout: await read(g("lo")), colors: await read(g("cs")), style: await read(g("qs")), drawing }, size, alt);
  if (/<wp:anchor\b/.test(frag)) m.wrap = "left";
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
      const r = await readDocxNative(buf, { smartArt: async (frag, read, readPartRel) => { const m = await loadSAFrag(frag, read, readPartRel); return m ? saHTML(m) : null; } });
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
  let sa = 0;
  const loadSA = async (frag: string): Promise<SAModel | null> => { const m = await loadSAFrag(frag, read, readPartRel); if (m) sa++; return m; };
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
