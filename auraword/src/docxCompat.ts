/* Cross-suite DOCX compatibility utilities:
 * - ECMA-376 word/fontTable.xml with safe cross-platform altName/panose1/family/charset/pitch substitutions
 * - Standard VML header watermark fragment (Word, LibreOffice, OnlyOffice, WPS)
 * - Valid minimal PNG fallback bytes (ensures zero bare SVG a:blip ever leaks into a DOCX)
 * - Pre-download OPC package integrity validator (catches broken rels, duplicate CTs, orphan parts, duplicate docPr IDs, invalid extents, bare SVG blips) */
import type JSZip from "jszip";
import type { WatermarkConfig } from "./types";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Valid 1x1 transparent PNG bytes (last-resort raster fallback when Canvas 2D is unavailable or SVG rasterization fails). */
export const MINIMAL_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

/* ---------------- Cross-platform font table (ECMA-376 CT_FontsList) ---------------- */
interface FontMeta {
  altName: string;
  panose1: string;
  charset: string;
  family: "roman" | "swiss" | "modern" | "script" | "decorative" | "auto";
  pitch: "fixed" | "variable" | "default";
}

const FONT_DB: Record<string, FontMeta> = {
  "aptos": { altName: "Calibri,Arial,Liberation Sans,Noto Sans", panose1: "020F0502020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "aptos display": { altName: "Calibri,Arial,Liberation Sans,Noto Sans", panose1: "020F0502020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "calibri": { altName: "Carlito,Liberation Sans,Arial,Noto Sans", panose1: "020F0502020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "calibri light": { altName: "Carlito,Liberation Sans,Arial", panose1: "020F0302020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "cambria": { altName: "Caladea,Liberation Serif,Georgia,Times New Roman", panose1: "02040503050406030204", charset: "CC", family: "roman", pitch: "variable" },
  "times new roman": { altName: "Liberation Serif,DejaVu Serif,Noto Serif,Georgia", panose1: "02020603050405020304", charset: "CC", family: "roman", pitch: "variable" },
  "georgia": { altName: "Liberation Serif,DejaVu Serif,Times New Roman", panose1: "02040502050405020303", charset: "CC", family: "roman", pitch: "variable" },
  "palatino linotype": { altName: "Book Antiqua,URW Palladio L,Liberation Serif,Georgia", panose1: "02040502050505030304", charset: "CC", family: "roman", pitch: "variable" },
  "arial": { altName: "Liberation Sans,DejaVu Sans,Helvetica,Noto Sans", panose1: "020B0604020202020204", charset: "CC", family: "swiss", pitch: "variable" },
  "helvetica": { altName: "Arial,Liberation Sans,DejaVu Sans,Noto Sans", panose1: "020B0604020202020204", charset: "CC", family: "swiss", pitch: "variable" },
  "verdana": { altName: "DejaVu Sans,Liberation Sans,Arial", panose1: "020B0604030504040204", charset: "CC", family: "swiss", pitch: "variable" },
  "tahoma": { altName: "DejaVu Sans,Liberation Sans,Arial", panose1: "020B0604030504040204", charset: "CC", family: "swiss", pitch: "variable" },
  "trebuchet ms": { altName: "Liberation Sans,DejaVu Sans,Arial", panose1: "020B0603020202020204", charset: "CC", family: "swiss", pitch: "variable" },
  "segoe ui": { altName: "Liberation Sans,Noto Sans,Arial,Calibri", panose1: "020B0502040204020203", charset: "CC", family: "swiss", pitch: "variable" },
  "inter": { altName: "Arial,Liberation Sans,Noto Sans", panose1: "020B0502020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "roboto": { altName: "Arial,Liberation Sans,Noto Sans", panose1: "020B0502020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "open sans": { altName: "Liberation Sans,Arial,Noto Sans", panose1: "020B0502020204030204", charset: "CC", family: "swiss", pitch: "variable" },
  "consolas": { altName: "Liberation Mono,DejaVu Sans Mono,Courier New,monospace", panose1: "020B0609020204030204", charset: "CC", family: "modern", pitch: "fixed" },
  "courier new": { altName: "Liberation Mono,DejaVu Sans Mono,Consolas", panose1: "02070309020205020404", charset: "CC", family: "modern", pitch: "fixed" },
  "comic sans ms": { altName: "Liberation Sans,DejaVu Sans,Arial", panose1: "030F0702030302020204", charset: "CC", family: "script", pitch: "variable" },
  "symbol": { altName: "OpenSymbol,DejaVu Sans", panose1: "05050102010706020507", charset: "02", family: "roman", pitch: "variable" },
};

function guessFontMeta(name: string): FontMeta {
  const key = name.trim().toLowerCase();
  if (FONT_DB[key]) return FONT_DB[key];
  if (/mono|courier|consolas|code|menlo|fira/i.test(key)) {
    return { altName: "Courier New,Liberation Mono,DejaVu Sans Mono", panose1: "020B0609020204030204", charset: "CC", family: "modern", pitch: "fixed" };
  }
  if (/serif|times|georgia|garamond|palatino|cambria|baskerville|book/i.test(key)) {
    return { altName: "Times New Roman,Liberation Serif,DejaVu Serif", panose1: "02020603050405020304", charset: "CC", family: "roman", pitch: "variable" };
  }
  if (/script|brush|cursive|comic|hand/i.test(key)) {
    return { altName: "Arial,Liberation Sans,DejaVu Sans", panose1: "030F0702030302020204", charset: "CC", family: "script", pitch: "variable" };
  }
  return { altName: "Calibri,Arial,Liberation Sans,Noto Sans", panose1: "020B0604020202020204", charset: "CC", family: "swiss", pitch: "variable" };
}

function cleanFontName(raw: string): string {
  return raw.split(",")[0].replace(/['"]/g, "").trim();
}

/** Collect all font names referenced in the editor DOM, styles, shapes, and SmartArt JSON attributes. */
export function collectDocumentFonts(root: HTMLElement, extra: string[] = []): string[] {
  const set = new Set<string>([
    "Aptos",
    "Aptos Display",
    "Calibri",
    "Times New Roman",
    "Arial",
    "Consolas",
  ]);
  for (const f of extra) {
    const c = cleanFontName(f);
    if (c) set.add(c);
  }
  root.querySelectorAll<HTMLElement>("[style*='font-family'], font[face]").forEach((el) => {
    const ff = el.style?.fontFamily || el.getAttribute("face") || "";
    const c = cleanFontName(ff);
    if (c && c !== "inherit" && c !== "initial" && !/^(sans-serif|serif|monospace|cursive|fantasy|system-ui)$/i.test(c)) {
      set.add(c);
    }
  });
  root.querySelectorAll<HTMLElement>(".smartart[data-sa]").forEach((el) => {
    const raw = el.getAttribute("data-sa") || "";
    for (const m of raw.matchAll(/"font"\s*:\s*"([^"]+)"/g)) {
      const c = cleanFontName(m[1]);
      if (c) set.add(c);
    }
  });
  root.querySelectorAll<HTMLElement>("[data-dropcap-font]").forEach((el) => {
    const c = cleanFontName(el.getAttribute("data-dropcap-font") || "");
    if (c) set.add(c);
  });
  return Array.from(set).filter(Boolean);
}

/** Build ECMA-376 valid word/fontTable.xml preserving selected fonts with safe cross-platform fallbacks. */
export function buildFontTableXml(fonts: Iterable<string>): string {
  const seen = new Set<string>();
  const entries: string[] = [];
  for (const raw of fonts) {
    const name = cleanFontName(raw);
    if (!name) continue;
    const lk = name.toLowerCase();
    if (seen.has(lk)) continue;
    seen.add(lk);
    const meta = guessFontMeta(name);
    // Strict ECMA-376 CT_Font sequence: altName, panose1, charset, family, pitch
    entries.push(
      `<w:font w:name="${esc(name)}">`
      + `<w:altName w:val="${esc(meta.altName)}"/>`
      + `<w:panose1 w:val="${meta.panose1}"/>`
      + `<w:charset w:val="${meta.charset}"/>`
      + `<w:family w:val="${meta.family}"/>`
      + `<w:pitch w:val="${meta.pitch}"/>`
      + `</w:font>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${entries.join("")}</w:fonts>`;
}

/* ---------------- Cross-suite VML Watermark in Header ---------------- */
export function buildWatermarkParagraph(wm: WatermarkConfig, imgRelId?: string, contentWPt = 480, contentHPt = 680): string {
  if (!wm || wm.kind === "none") return "";
  const op = Math.max(0.05, Math.min(1, wm.opacity ?? 0.3));
  if (wm.kind === "image" && imgRelId) {
    const wPt = Math.round(Math.min(contentWPt * 0.72, 420));
    const hPt = Math.round(Math.min(contentHPt * 0.55, 420));
    return `<w:p><w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shape id="WordPictureWatermark1" o:spid="_x0000_s2050" type="#_x0000_t75" style="position:absolute;margin-left:0;margin-top:0;width:${wPt}pt;height:${hPt}pt;z-index:-251657216;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" o:allowincell="f"><v:imagedata r:id="${imgRelId}" o:title="Watermark" gain="${Math.round(op * 65536)}f" blacklevel="0"/></v:shape></w:pict></w:r></w:p>`;
  }
  if (wm.kind === "text" && wm.text) {
    const color = /^#?[0-9a-f]{6}$/i.test(wm.color ?? "") ? "#" + wm.color!.replace("#", "").toUpperCase() : "#A0A0A0";
    const font = cleanFontName(wm.font || "Arial") || "Arial";
    const szPt = Math.max(18, Math.min(144, wm.sizePt ?? 72));
    const rot = wm.diagonal !== false ? "rotation:315;" : "";
    const wPt = Math.round(Math.min(540, Math.max(220, wm.text.length * szPt * 0.58)));
    const hPt = Math.round(Math.max(80, szPt * 1.45));
    return `<w:p><w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/><v:textpath on="t" fitshape="t"/><v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles></v:shapetype><v:shape id="PowerPlusWaterMarkObject1" o:spid="_x0000_s2049" type="#_x0000_t136" style="position:absolute;margin-left:0;margin-top:0;width:${wPt}pt;height:${hPt}pt;${rot}z-index:-251658240;mso-wrap-edited:f;mso-width-percent:0;mso-height-percent:0;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" fillcolor="${color}" stroked="f" o:allowincell="f"><v:fill opacity="${op.toFixed(2)}"/><v:textpath style="font-family:&quot;${esc(font)}&quot;;font-size:${szPt}pt" string="${esc(wm.text)}"/></v:shape></w:pict></w:r></w:p>`;
  }
  return "";
}

/* ---------------- Pre-download OPC Package Integrity Validator ---------------- */
export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

function resolveOpcTarget(ownerPath: string, target: string): string {
  const base = target.startsWith("/") ? target.slice(1) : ownerPath.replace(/[^/]*$/, "") + target;
  return base.split("/").reduce<string[]>((acc, seg) => {
    if (seg === "..") acc.pop();
    else if (seg && seg !== ".") acc.push(seg);
    return acc;
  }, []).join("/");
}

function ownerOfRels(relsPath: string): string {
  if (relsPath === "_rels/.rels") return "";
  const m = /^(.*)\/_rels\/([^/]+)\.rels$/.exec(relsPath);
  if (!m) return "";
  return `${m[1]}/${m[2]}`;
}

/** Validate a generated DOCX ZIP package against core OPC / ECMA-376 invariants before returning to the user. */
export async function validateDocxPackage(zip: JSZip): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const allPaths = new Set(Object.keys(zip.files).filter((k) => !zip.files[k].dir));

  if (!allPaths.has("[Content_Types].xml")) errors.push("Отсутствует [Content_Types].xml");
  if (!allPaths.has("_rels/.rels")) errors.push("Отсутствует _rels/.rels");
  if (!allPaths.has("word/document.xml")) errors.push("Отсутствует word/document.xml");

  const readAttr = (tag: string, name: string): string | undefined => {
    const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag);
    return m ? (m[1] ?? m[2] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">") : undefined;
  };

  // 1. Validate [Content_Types].xml uniqueness & coverage
  const defaultExts = new Set<string>();
  const overrideParts = new Set<string>();
  const ctFile = zip.file("[Content_Types].xml");
  if (ctFile) {
    const ctXml = await ctFile.async("string");
    for (const m of ctXml.matchAll(/<(?:\w+:)?Default\b[^>]*>/g)) {
      const rawExt = readAttr(m[0], "Extension");
      if (!rawExt) continue;
      const ext = rawExt.toLowerCase();
      if (defaultExts.has(ext)) errors.push(`Дублируется Default Content-Type для расширения .${ext}`);
      defaultExts.add(ext);
    }
    for (const m of ctXml.matchAll(/<(?:\w+:)?Override\b[^>]*>/g)) {
      const part = readAttr(m[0], "PartName");
      if (!part) continue;
      if (overrideParts.has(part)) errors.push(`Дублируется Override Content-Type для части ${part}`);
      overrideParts.add(part);
      const norm = part.startsWith("/") ? part.slice(1) : part;
      if (!allPaths.has(norm)) errors.push(`Content-Type указывает на несуществующую часть ${part}`);
    }
    for (const p of allPaths) {
      if (p === "[Content_Types].xml" || p.endsWith(".rels")) continue;
      const ext = p.includes(".") ? p.split(".").pop()!.toLowerCase() : "";
      if (!overrideParts.has("/" + p) && !defaultExts.has(ext)) {
        errors.push(`Часть /${p} не имеет записи в [Content_Types].xml`);
      }
    }
  }

  // 2. Check no orphaned Legacy JSON diagram parts
  for (const p of allPaths) {
    if (/^word\/diagrams\/auraword_sa\d+\.json$/i.test(p)) {
      errors.push(`Обнаружена несвязанная часть ${p}`);
    }
  }

  // 3. Validate all .rels files and verify targets exist + no duplicate Ids per .rels
  const svgRelIdsByOwner = new Map<string, Set<string>>();
  for (const relsPath of allPaths) {
    if (!relsPath.endsWith(".rels")) continue;
    const owner = ownerOfRels(relsPath);
    const xml = await zip.file(relsPath)!.async("string");
    const seenIds = new Set<string>();
    for (const m of xml.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)) {
      const tag = m[0];
      const id = readAttr(tag, "Id");
      const target = readAttr(tag, "Target");
      const extMode = (readAttr(tag, "TargetMode") ?? "").toLowerCase() === "external";
      if (!id || !target) {
        errors.push(`Неполная запись Relationship в ${relsPath}`);
        continue;
      }
      if (seenIds.has(id)) errors.push(`Дублируется Id="${id}" в ${relsPath}`);
      seenIds.add(id);
      if (!extMode) {
        const resolved = resolveOpcTarget(owner, target);
        if (!allPaths.has(resolved)) {
          errors.push(`Битая ссылка ${id} -> ${target} (ожидался ${resolved}) в ${relsPath}`);
        }
        if (/\.svg$/i.test(resolved)) {
          if (!svgRelIdsByOwner.has(owner)) svgRelIdsByOwner.set(owner, new Set());
          svgRelIdsByOwner.get(owner)!.add(id);
        }
      }
    }
  }

  // 4. Validate XML well-formedness (when DOMParser is available) + docPr IDs + extent > 0 + no bare SVG a:blip
  const docXml = await zip.file("word/document.xml")?.async("string");
  if (docXml) {
    const docPrIds = new Set<string>();
    for (const m of docXml.matchAll(/<(?:\w+:)?docPr\b[^>]*>/g)) {
      const id = readAttr(m[0], "id");
      if (!id) continue;
      if (docPrIds.has(id)) errors.push(`Дублируется wp:docPr id="${id}" в document.xml`);
      docPrIds.add(id);
    }
    for (const m of docXml.matchAll(/<(?:\w+:)?extent\b[^>]*>/g)) {
      const cxStr = readAttr(m[0], "cx"), cyStr = readAttr(m[0], "cy");
      if (cxStr === undefined || cyStr === undefined) continue;
      const cx = Number(cxStr), cy = Number(cyStr);
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || cx < 0 || cy < 0 || (cx === 0 && cy === 0)) {
        errors.push(`Некорректный размер wp:extent cx="${cxStr}" cy="${cyStr}" в document.xml`);
      }
    }
    const svgIds = svgRelIdsByOwner.get("word/document.xml");
    if (svgIds && svgIds.size > 0) {
      for (const m of docXml.matchAll(/<(?:\w+:)?blip\b[^>]*>/g)) {
        const embed = readAttr(m[0], "\\w+:embed") ?? readAttr(m[0], "embed");
        if (embed && svgIds.has(embed)) {
          errors.push(`Обнаружен SVG без обязательного PNG-фоллбэка (r:embed="${embed}") в document.xml`);
        }
      }
    }
  }

  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    for (const p of allPaths) {
      if (!p.endsWith(".xml") && !p.endsWith(".rels")) continue;
      if (p.startsWith("word/media/")) continue;
      const content = await zip.file(p)!.async("string");
      const doc = parser.parseFromString(content, "application/xml");
      if (doc.getElementsByTagName("parsererror").length > 0) {
        errors.push(`Ошибка разбора XML в ${p}`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
