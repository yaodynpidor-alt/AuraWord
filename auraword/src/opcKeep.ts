/* OPC part preservation (DOCX-001).
 * AuraWord regenerates document.xml / styles / numbering / settings / headers / footers / notes / SmartArt / media itself. Parts it does NOT model used to be
 * silently dropped on every save. This module carries the self-contained ones through unchanged (bytes, content type, relationships, transitive targets)
 * and reports the rest as `lost`, so the UI can warn instead of pretending the save was lossless.
 *
 * Preserved here  : custom document properties, theme, font table, web settings, people, customXml items (+ itemProps), glossary document.
 * NOT preserved   : charts, embedded objects, ActiveX, VBA, ink, comments*, anything anchored from the body of document.xml (the body is rebuilt from the editor
 *                   model, so the anchor would be gone anyway) — these are listed in `lost`. */
import type JSZip from "jszip";

export interface KeptPart { path: string; data: Uint8Array; contentType: string; /** reachable only through an opaque body object: written only while that object still exists */ opaqueOnly?: boolean }
/** `path` = absolute part name, `target` = the target string to write in the source relationships part (relative to word/ for document scope) */
export interface KeptRel { scope: "root" | "document"; type: string; target: string; path: string }
/** OPC-01: a body-level object AuraWord cannot edit (chart, OLE object, VML pict …). Its XML is carried verbatim; every relationship id inside is
 *  replaced by a `{{AWREL:n}}` token and re-issued when the document is written. */
export interface OpaqueRel { token: string; type: string; external: boolean; /** raw Target as written in the source */ target: string; /** absolute part name, internal rels only */ path?: string }
export interface OpaqueObject { id: number; kind: "drawing" | "object" | "pict"; label: string; xml: string; rels: OpaqueRel[] }
/** OPC-01: fingerprint of every part of the source package, used to build the preservation ledger at save time */
export interface SourcePart { path: string; size: number; hash: string }
export const USER_DELETED = "object deleted in the editor by the user";
export type LedgerStatus = "PRESERVED VERBATIM" | "REGENERATED" | "MODIFIED" | "LOST";
export interface LedgerEntry { path: string; status: LedgerStatus; note?: string }

export interface KeptPackage {
  /** body-anchored opaque objects (charts, OLE …) keyed by data-opaque id in the editor DOM */
  opaque?: OpaqueObject[];
  sourceParts?: SourcePart[];
  parts: KeptPart[];
  rels: KeptRel[];
  lost: string[];
  /** Original word/styles.xml preserved verbatim for lossless style round-trip */
  sourceStylesXml?: string;
  /** Original word/settings.xml preserved verbatim for lossless settings round-trip */
  sourceSettingsXml?: string;
}

const RT_ROOT_OK = [/\/custom-properties$/];
const RT_DOC_OK = [/\/theme$/, /\/fontTable$/, /\/webSettings$/, /\/customXml$/, /\/relationships\/people$/, /\/glossaryDocument$/];
/** parts that AuraWord rewrites or re-creates itself: never copied, never reported as lost */
const HANDLED = [/^\[Content_Types\]\.xml$/, /^_rels\//, /^docProps\/(core|app)\.xml$/, /^docProps\/thumbnail\./, /^word\/(document|styles|numbering|settings)\.xml$/, /^word\/_rels\/document\.xml\.rels$/,
  /^word\/(header|footer)\d*\.xml$/, /^word\/(footnotes|endnotes)\.xml$/, /^word\/media\//, /^word\/diagrams\//, /^word\/_rels\/(header|footer|footnotes|endnotes)\d*\.xml\.rels$/];

const dirOf = (p: string) => p.slice(0, p.lastIndexOf("/") + 1);
/** resolve an OPC relationship target against the folder of its source part */
export function resolveTarget(sourceDir: string, target: string): string {
  const clean = target.split(/[?#]/)[0];
  if (clean.startsWith("/")) return clean.slice(1);
  const out = sourceDir.split("/").filter(Boolean);
  for (const seg of clean.split("/")) { if (seg === "..") out.pop(); else if (seg && seg !== ".") out.push(seg); }
  return out.join("/");
}
const relsPathOf = (part: string) => `${dirOf(part)}_rels/${part.slice(part.lastIndexOf("/") + 1)}.rels`;

const decodeXmlAttr = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'");
const readXmlAttr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return m ? decodeXmlAttr(m[1] ?? m[2] ?? "") : undefined;
};

function parseRels(xml: string): { id: string; type: string; target: string; external: boolean }[] {
  const out: { id: string; type: string; target: string; external: boolean }[] = [];
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (!doc.getElementsByTagName("parsererror").length) {
      for (const el of Array.from(doc.getElementsByTagNameNS("*", "Relationship"))) {
        out.push({
          id: el.getAttribute("Id") ?? "",
          type: el.getAttribute("Type") ?? "",
          target: el.getAttribute("Target") ?? "",
          external: (el.getAttribute("TargetMode") ?? "").toLowerCase() === "external",
        });
      }
      return out;
    }
  }
  for (const m of xml.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)) {
    const tag = m[0];
    out.push({
      id: readXmlAttr(tag, "Id") ?? "",
      type: readXmlAttr(tag, "Type") ?? "",
      target: readXmlAttr(tag, "Target") ?? "",
      external: (readXmlAttr(tag, "TargetMode") ?? "").toLowerCase() === "external",
    });
  }
  return out;
}
function parseContentTypes(xml: string): { over: Map<string, string>; def: Map<string, string> } {
  const over = new Map<string, string>(), def = new Map<string, string>();
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (!doc.getElementsByTagName("parsererror").length) {
      for (const el of Array.from(doc.getElementsByTagNameNS("*", "Override"))) {
        const p = el.getAttribute("PartName"), t = el.getAttribute("ContentType");
        if (p && t) over.set(p.replace(/^\//, ""), t);
      }
      for (const el of Array.from(doc.getElementsByTagNameNS("*", "Default"))) {
        const e = el.getAttribute("Extension"), t = el.getAttribute("ContentType");
        if (e && t) def.set(e.toLowerCase(), t);
      }
      return { over, def };
    }
  }
  for (const m of xml.matchAll(/<(?:\w+:)?Override\b[^>]*>/g)) {
    const p = readXmlAttr(m[0], "PartName"), t = readXmlAttr(m[0], "ContentType");
    if (p && t) over.set(p.replace(/^\//, ""), t);
  }
  for (const m of xml.matchAll(/<(?:\w+:)?Default\b[^>]*>/g)) {
    const e = readXmlAttr(m[0], "Extension"), t = readXmlAttr(m[0], "ContentType");
    if (e && t) def.set(e.toLowerCase(), t);
  }
  return { over, def };
}

export async function collectKept(zip: JSZip, opaque: OpaqueObject[] = []): Promise<KeptPackage> {
  const res: KeptPackage = { parts: [], rels: [], lost: [], opaque };
  const ctF = zip.file("[Content_Types].xml");
  const ct = parseContentTypes(ctF ? await ctF.async("string") : "");
  const ctOf = (path: string) => ct.over.get(path) ?? ct.def.get(path.split(".").pop()!.toLowerCase()) ?? "application/octet-stream";
  const seen = new Set<string>();

  const take = async (path: string): Promise<boolean> => {
    if (seen.has(path)) return true;
    const f = zip.file(path);
    if (!f) return false;
    seen.add(path);
    res.parts.push({ path, data: await f.async("uint8array"), contentType: ctOf(path) });
    // transitive: the part's own relationships (customXml/item1.xml → itemProps1.xml, glossary → its styles, …)
    const rp = relsPathOf(path), rf = zip.file(rp);
    if (rf) {
      const xml = await rf.async("string");
      res.parts.push({ path: rp, data: new TextEncoder().encode(xml), contentType: "application/vnd.openxmlformats-package.relationships+xml" });
      seen.add(rp);
      for (const r of parseRels(xml)) if (!r.external) await take(resolveTarget(dirOf(path), r.target));
    }
    return true;
  };

  const scan = async (relsPath: string, scope: "root" | "document", ok: RegExp[], baseDir: string) => {
    const f = zip.file(relsPath);
    if (!f) return;
    for (const r of parseRels(await f.async("string"))) {
      if (r.external || !ok.some((re) => re.test(r.type))) continue;
      const abs = resolveTarget(baseDir, r.target);
      if (abs === "word/theme/theme1.xml") {
        const tf = zip.file(abs);
        if (tf && /\bname\s*=\s*["']AuraWord Office["']/.test(await tf.async("string"))) { seen.add(abs); continue; }
      }
      if (await take(abs)) res.rels.push({ scope, type: r.type, path: abs, target: scope === "root" ? abs : abs.startsWith("word/") ? abs.slice(5) : "../" + abs });
    }
  };
  await scan("_rels/.rels", "root", RT_ROOT_OK, "");
  await scan("word/_rels/document.xml.rels", "document", RT_DOC_OK, "word/");

  // OPC-01: parts reachable from opaque body objects (chart → embedded workbook, OLE → embedding, VML picture → media …) are carried too
  const before = res.parts.length;
  for (const o of opaque) for (const r of o.rels) {
    if (r.external) continue;
    const abs = resolveTarget("word/", r.target);
    r.path = (await take(abs)) ? abs : undefined;
  }
  for (const p of res.parts.slice(before)) p.opaqueOnly = true;
  // everything else that is neither regenerated nor preserved is reported
  const lostGroups = new Set<string>();
  zip.forEach((path, f) => {
    if (f.dir || seen.has(path) || HANDLED.some((re) => re.test(path))) return;
    lostGroups.add(path.replace(/(word\/(charts|embeddings|activeX|ink)\/).*/i, "$1*").replace(/\d+(\.[a-z0-9]+)$/i, "N$1"));
  });
  const stF = zip.file("word/styles.xml");
  if (stF) res.sourceStylesXml = await stF.async("string");
  const seF = zip.file("word/settings.xml");
  if (seF) res.sourceSettingsXml = await seF.async("string");
  res.lost = [...lostGroups].sort();
  // an opaque object whose target part is missing from the source package cannot be carried: say so
  for (const o of opaque) if (o.rels.some((r) => !r.external && !r.path)) res.lost.push(`${o.label} (повреждённая связь)`);
  res.sourceParts = await fingerprintParts(zip);
  return res;
}

/** hooks supplied by the writer */
export interface KeepSink {
  has(path: string): boolean;
  addFile(path: string, data: Uint8Array): void;
  addContentType(part: string, type: string): void;
  addDocRel(type: string, target: string): void;
  addRootRel(type: string, target: string): void;
}
/** re-inject the preserved parts into a package being written; returns the paths actually written */
export function closureOf(k: KeptPackage, direct: Iterable<string>): Set<string> {
  const byPath = new Map(k.parts.map((p) => [p.path, p]));
  const seen = new Set<string>(), todo = [...direct];
  while (todo.length) {
    const path = todo.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    const rp = relsPathOf(path), rel = byPath.get(rp);
    if (rel) { seen.add(rp); for (const r of parseRels(new TextDecoder().decode(rel.data))) if (!r.external) todo.push(resolveTarget(dirOf(path), r.target)); }
  }
  return seen;
}
export function applyKept(k: KeptPackage | undefined | null, sink: KeepSink, opaqueUsed?: Set<string>, skipped?: string[]): string[] {
  if (!k) return [];
  const written: string[] = [];
  const ok = new Set<string>();
  for (const p of k.parts) {
    if (p.opaqueOnly && !(opaqueUsed && opaqueUsed.has(p.path))) continue; // the object that referenced it is gone
    if (sink.has(p.path)) { skipped?.push(p.path); continue; } // never overwrite something AuraWord generated itself — but never hide it either
    sink.addFile(p.path, p.data);
    if (!p.path.endsWith(".rels")) sink.addContentType("/" + p.path, p.contentType);
    ok.add(p.path); written.push(p.path);
  }
  for (const r of k.rels) {
    if (!ok.has(r.path)) continue;
    if (r.scope === "root") sink.addRootRel(r.type, r.target); else sink.addDocRel(r.type, r.target);
  }
  return written;
}

/** human readable summary of what could not be carried over (for the open-file notice) */
export function describeLost(lost: string[]): string {
  if (!lost.length) return "";
  const names: [RegExp, string][] = [[/charts/, "диаграммы"], [/embeddings/, "встроенные объекты"], [/vba/i, "макросы"], [/comments/i, "примечания (comments*.xml)"], [/activeX/i, "элементы ActiveX"], [/ink/i, "рукописный ввод"], [/printerSettings/i, "параметры принтера"]];
  const out = new Set<string>();
  for (const l of lost) out.add(names.find(([re]) => re.test(l))?.[1] ?? l);
  return [...out].join(", ");
}

/** Preserve source word/styles.xml (docDefaults, latentStyles, basedOn, table/list/custom styles),
 *  appending only fallback w:style definitions whose w:styleId is not already present. */
export function mergeStylesXml(sourceXml: string | undefined, fallbackXml: string): string {
  if (!sourceXml) return fallbackXml;
  const open = /<(\w+:)?styles\b/.exec(sourceXml);
  if (!open) return fallbackXml;
  const pfx = open[1] ?? "";
  const closeTag = `</${pfx}styles>`;
  const idx = sourceXml.lastIndexOf(closeTag);
  if (idx < 0) return fallbackXml;
  const existingIds = new Set<string>();
  const styleTagRe = new RegExp(`<${pfx}style\\b[^>]*>`, "g");
  for (const m of sourceXml.matchAll(styleTagRe)) {
    const id = readXmlAttr(m[0], pfx ? `${pfx}styleId` : "styleId") ?? readXmlAttr(m[0], "w:styleId") ?? readXmlAttr(m[0], "styleId");
    if (id) existingIds.add(id);
  }
  const extras: string[] = [];
  for (const m of fallbackXml.matchAll(/<w:style\b[^>]*>[\s\S]*?<\/w:style>/g)) {
    const openTag = /<w:style\b[^>]*>/.exec(m[0])?.[0] ?? "";
    const id = readXmlAttr(openTag, "w:styleId");
    if (id && !existingIds.has(id)) {
      const adapted = pfx === "w:" ? m[0] : m[0].replace(/<(\/?)w:/g, `<$1${pfx}`).replace(/\bw:/g, pfx);
      extras.push(adapted);
    }
  }
  if (!extras.length) return sourceXml;
  return sourceXml.slice(0, idx) + extras.join("") + sourceXml.slice(idx);
}

/** Preserve source word/settings.xml (compat, trackRevisions, evenAndOddHeaders, defaultTabStop, protection, ...),
 *  injecting AuraWord-required elements only when needed and absent. */
export function mergeSettingsXml(
  sourceXml: string | undefined,
  opts: { bg: boolean; evenOdd?: boolean; settingsNotes: string; fallbackXml: string }
): string {
  if (!sourceXml || !/<w:settings\b/.test(sourceXml) || !/<\/w:settings>/.test(sourceXml)) return opts.fallbackXml;
  let out = sourceXml;
  const insertBefore = (tag: string, re: RegExp) => {
    const idx = out.search(re);
    if (idx >= 0) out = out.slice(0, idx) + tag + out.slice(idx);
    else {
      const end = out.lastIndexOf("</w:settings>");
      if (end >= 0) out = out.slice(0, end) + tag + out.slice(end);
    }
  };
  // Strict ECMA-376 CT_Settings order:
  // displayBackgroundShape -> mirrorMargins -> trackRevisions -> defaultTabStop -> evenAndOddHeaders -> characterSpacingControl -> footnotePr -> endnotePr -> compat
  if (opts.bg && !/<w:displayBackgroundShape\b/.test(out)) {
    insertBefore("<w:displayBackgroundShape/>", /<w:(printPostScriptOverText|printFractionalCharacterWidth|printFormsData|embedTrueTypeFonts|embedSystemFonts|saveSubsetFonts|saveFormsData|mirrorMargins|alignBordersAndEdges|bordersDoNotSurroundHeader|bordersDoNotSurroundFooter|gutterAtTop|hideSpellingErrors|hideGrammaticalErrors|activeWritingStyle|proofState|formsDesign|attachedTemplate|linkStyles|stylePaneFormatFilter|stylePaneSortMethod|documentType|mailMerge|revisionView|trackRevisions|doNotTrackMoves|doNotTrackFormatting|documentProtection|autoFormatOverride|styleLockTheme|styleLockQFSet|defaultTabStop|evenAndOddHeaders|characterSpacingControl|footnotePr|endnotePr|compat|rsids|clrSchemeMapping|themeFontLang)\b|<\/w:settings>/);
  }
  if (opts.settingsNotes?.includes("<w:mirrorMargins/>") && !/<w:mirrorMargins\b/.test(out)) {
    insertBefore("<w:mirrorMargins/>", /<w:(alignBordersAndEdges|bordersDoNotSurroundHeader|bordersDoNotSurroundFooter|gutterAtTop|hideSpellingErrors|hideGrammaticalErrors|activeWritingStyle|proofState|formsDesign|attachedTemplate|linkStyles|stylePaneFormatFilter|stylePaneSortMethod|documentType|mailMerge|revisionView|trackRevisions|doNotTrackMoves|doNotTrackFormatting|documentProtection|autoFormatOverride|styleLockTheme|styleLockQFSet|defaultTabStop|evenAndOddHeaders|characterSpacingControl|footnotePr|endnotePr|compat|rsids|clrSchemeMapping|themeFontLang)\b|<\/w:settings>/);
  }
  if (opts.settingsNotes?.includes("<w:trackRevisions/>") && !/<w:trackRevisions\b/.test(out)) {
    insertBefore("<w:trackRevisions/>", /<w:(doNotTrackMoves|doNotTrackFormatting|documentProtection|autoFormatOverride|styleLockTheme|styleLockQFSet|defaultTabStop|evenAndOddHeaders|characterSpacingControl|footnotePr|endnotePr|compat|rsids|clrSchemeMapping|themeFontLang)\b|<\/w:settings>/);
  }
  if (opts.evenOdd && !/<w:evenAndOddHeaders\b/.test(out)) {
    insertBefore("<w:evenAndOddHeaders/>", /<w:(bookFoldRevPrinting|bookFoldPrinting|bookFoldPrintingSheets|drawingGridHorizontalSpacing|drawingGridVerticalSpacing|displayHorizontalDrawingGridEvery|displayVerticalDrawingGridEvery|doNotUseMarginsForDrawingGridOrigin|drawingGridHorizontalOrigin|drawingGridVerticalOrigin|doNotShadeFormData|noPunctuationKerning|characterSpacingControl|footnotePr|endnotePr|compat|rsids|clrSchemeMapping|themeFontLang)\b|<\/w:settings>/);
  }
  if (opts.settingsNotes) {
    if (opts.settingsNotes.includes("<w:footnotePr>") && !/<w:footnotePr\b/.test(out)) {
      const fm = /<w:footnotePr>[\s\S]*?<\/w:footnotePr>/.exec(opts.settingsNotes);
      if (fm) insertBefore(fm[0], /<w:(endnotePr|compat|rsids|mathPr|themeFontLang|clrSchemeMapping)\b|<\/w:settings>/);
    }
    if (opts.settingsNotes.includes("<w:endnotePr>") && !/<w:endnotePr\b/.test(out)) {
      const em = /<w:endnotePr>[\s\S]*?<\/w:endnotePr>/.exec(opts.settingsNotes);
      if (em) insertBefore(em[0], /<w:(compat|rsids|mathPr|themeFontLang|clrSchemeMapping)\b|<\/w:settings>/);
    }
  }
  return out;
}


/* ---------------- OPC-01 preservation ledger ---------------- */
/** 2×32-bit FNV-1a style fingerprint (non-cryptographic; only used to tell "same bytes" from "different bytes") */
export function fingerprint(b: Uint8Array): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ b.length;
  for (let i = 0; i < b.length; i++) { h1 = Math.imul(h1 ^ b[i], 0x01000193); h2 = Math.imul(h2 + b[i] + i, 0x85ebca6b) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0") + ":" + b.length;
}
async function fingerprintParts(zip: JSZip): Promise<SourcePart[]> {
  const out: SourcePart[] = [];
  const names: string[] = [];
  zip.forEach((p, f) => { if (!f.dir) names.push(p); });
  for (const path of names) { const b = await zip.file(path)!.async("uint8array"); out.push({ path, size: b.length, hash: fingerprint(b) }); }
  return out;
}
/** parts AuraWord rebuilds from its own model on every save (their bytes legitimately differ; they are not "lost") */
const REGENERATED_BY_DESIGN = [/^\[Content_Types\]\.xml$/, /^_rels\/\.rels$/, /^docProps\/(core|app)\.xml$/, /^word\/(document|numbering|footnotes|endnotes|comments|commentsExtended)\.xml$/, /^word\/_rels\//, /^word\/(header|footer)\d*\.xml$/, /^word\/diagrams\//, /^docProps\/thumbnail\./];
/** Compare the source package with the written one. EVERY source part gets exactly one status; nothing disappears unnoticed. */
export async function buildLedger(source: SourcePart[] | undefined, out: JSZip, deletedByUser: Set<string> = new Set()): Promise<LedgerEntry[]> {
  if (!source) return [];
  const outHash = new Map<string, string>();
  const byHash = new Map<string, string>();
  const names: string[] = [];
  out.forEach((p, f) => { if (!f.dir) names.push(p); });
  for (const p of names) { const h = fingerprint(await out.file(p)!.async("uint8array")); outHash.set(p, h); if (!byHash.has(h)) byHash.set(h, p); }
  const res: LedgerEntry[] = [];
  for (const sp of source) {
    const o = outHash.get(sp.path);
    if (o !== undefined) {
      if (o === sp.hash) res.push({ path: sp.path, status: "PRESERVED VERBATIM" });
      else if (REGENERATED_BY_DESIGN.some((re) => re.test(sp.path))) res.push({ path: sp.path, status: "REGENERATED", note: "rebuilt from the editor model" });
      else res.push({ path: sp.path, status: "MODIFIED", note: "merged / rewritten" });
      continue;
    }
    if (deletedByUser.has(sp.path)) { res.push({ path: sp.path, status: "LOST", note: USER_DELETED }); continue; }
    const moved = byHash.get(sp.hash);
    if (moved) { res.push({ path: sp.path, status: "PRESERVED VERBATIM", note: "bytes identical, stored as " + moved }); continue; }
    if (/^word\/media\//.test(sp.path)) { res.push({ path: sp.path, status: "REGENERATED", note: "picture re-embedded by the editor (removed, replaced or re-encoded)" }); continue; }
    if (REGENERATED_BY_DESIGN.some((re) => re.test(sp.path))) { res.push({ path: sp.path, status: "REGENERATED", note: "part is re-created under the same role" }); continue; }
    if (/^word\/(styles|settings)\.xml$/.test(sp.path)) { res.push({ path: sp.path, status: "MODIFIED" }); continue; }
    res.push({ path: sp.path, status: "LOST", note: "not written to the saved file" });
  }
  return res;
}
