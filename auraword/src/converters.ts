/* Document format converters (client-side, offline):
 * - RTF reader & writer (codepages, colortbl/fonttbl, Unicode \uN?, bold/italic/underline/strike/sup/sub, alignment,
 *   colors, font sizes/families, tables with merges, headings, lists, fields, hyperlinks, bookmarks, embedded PNG/JPEG)
 * - ODT / OTT reader & writer (valid OpenDocument 1.2 ZIP via JSZip: uncompressed mimetype, manifest, styles with
 *   inheritance & page layout, content, Pictures/* images, native ODF MathML formulas, table spans/headers, lists,
 *   fields, bookmarks, page breaks, annotations)
 * - DOC / WPS / WPT smart magic-byte detector (OOXML/ZIP, RTF, HTML, legacy OLE2 binary UTF-16LE + ASCII fallback)
 * - HTML (full / filtered) & TXT exporters with encoding (UTF-8 / UTF-8 BOM / Windows-1251)
 * - Native PDF 1.4 exporter (page range, metadata /Info, bookmark /Outlines, optional /StructTreeRoot tags)
 * - Lightweight PDF text extractor for import
 */
import JSZip from "jszip";
import type { DocProps } from "./docProps";
import { pageCmOf, type PageSettings } from "./types";
import { readShape } from "./shapes/model";
import { readSA } from "./smartart/dom";
import { resolve as resolveSA, toSVG as saToSVG } from "./smartart/render";
import { shapeSVG, shapeBevelSVG } from "./shapes/geometry";
import { parseMath, guessFormat, mathMLDoc, mathText, type MathFormat } from "./math/math";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");

/* ==================== SECURITY & SHARED HELPERS ==================== */
/** Strict allowlist for imported/exported hyperlinks: permits only #, http(s):, mailto:, tel:. */
function safeConverterHref(raw: string): string {
  const cleaned = (raw || "").trim();
  if (!cleaned) return "";
  const norm = cleaned.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "").toLowerCase();
  if (norm.startsWith("#") || /^(https?:|mailto:|tel:)/.test(norm)) return cleaned;
  return "";
}

function safeBookmarkId(raw: string): string {
  const s = (raw || "").trim().replace(/[^A-Za-z0-9_\u0400-\u04FF-]/g, "_").slice(0, 64);
  return s && /^[A-Za-z_\u0400-\u04FF]/.test(s) ? s : s ? `bm_${s}` : "";
}

function parseCssColorToRgb(raw: string): [number, number, number] | null {
  const s = (raw || "").trim().toLowerCase();
  if (!s || s === "transparent" || s === "inherit" || s === "initial" || s === "none") return null;
  const m6 = /^#([0-9a-f]{6})$/.exec(s);
  if (m6) {
    const n = parseInt(m6[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m3 = /^#([0-9a-f]{3})$/.exec(s);
  if (m3) {
    const h = m3[1];
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  const mr = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(s);
  if (mr) {
    if (mr[4] !== undefined && parseFloat(mr[4]) <= 0.01) return null;
    return [Math.min(255, +mr[1]), Math.min(255, +mr[2]), Math.min(255, +mr[3])];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

function parseCssFontSizePt(raw: string): number | null {
  const s = (raw || "").trim().toLowerCase();
  const m = /^([\d.]+)\s*(pt|px|em|rem|cm|mm|in)?$/.exec(s);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (!Number.isFinite(v) || v <= 0) return null;
  const u = m[2] || "pt";
  if (u === "pt") return v;
  if (u === "px") return v * 0.75;
  if (u === "cm") return v * 28.3465;
  if (u === "mm") return v * 2.83465;
  if (u === "in") return v * 72;
  return v * 11;
}

function cleanFontFamily(raw: string): string {
  const first = (raw || "").split(",")[0]?.trim() || "";
  return first.replace(/^["']|["']$/g, "").trim();
}

function mimeToExt(mime: string): string {
  const m = mime.toLowerCase();
  if (m === "image/png") return "png";
  if (m === "image/jpeg" || m === "image/jpg") return "jpg";
  if (m === "image/gif") return "gif";
  if (m === "image/webp") return "webp";
  if (m === "image/bmp") return "bmp";
  if (m === "image/svg+xml") return "svg";
  return "png";
}

function pathToImageMime(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "bmp") return "image/bmp";
  if (ext === "svg") return "image/svg+xml";
  return "image/png";
}

function parseDataUrlBytes(url: string): { mime: string; ext: string; bytes: Uint8Array } | null {
  const m = /^data:(image\/[a-z0-9+.-]+);base64,([\s\S]+)$/i.exec((url || "").trim());
  if (!m) return null;
  const mime = m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
  const b64 = m[2].replace(/\s+/g, "");
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { mime, ext: mimeToExt(mime), bytes };
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  const hex = new Array<string>(bytes.length);
  for (let i = 0; i < bytes.length; i++) hex[i] = bytes[i].toString(16).padStart(2, "0");
  return hex.join("");
}

function hexToBase64(hex: string): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, "");
  if (clean.length < 2) return "";
  const len = clean.length >> 1;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  let bin = "";
  const CHUNK = 8192;
  for (let i = 0; i < out.length; i += CHUNK) {
    bin += String.fromCharCode(...out.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

function normalizeZipPath(raw: string): string | null {
  const stripped = (raw || "").split("#")[0].split("?")[0].replace(/\\/g, "/").trim();
  if (!stripped || stripped.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(stripped)) return null;
  const parts: string[] = [];
  for (const seg of stripped.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.length ? parts.join("/") : null;
}

function parseDimToCm(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const m = /^\s*([\d.]+)\s*(cm|mm|in|pt|pc|px)?\s*$/i.exec(raw);
  if (!m) return null;
  const v = parseFloat(m[1]);
  if (!Number.isFinite(v) || v <= 0) return null;
  const u = (m[2] || "px").toLowerCase();
  if (u === "cm") return v;
  if (u === "mm") return v / 10;
  if (u === "in") return v * 2.54;
  if (u === "pt") return (v / 72) * 2.54;
  if (u === "pc") return (v / 6) * 2.54;
  return (v / 96) * 2.54;
}

function elemDimsCm(el: HTMLElement, fallbackWcm: number, fallbackHcm: number): { w: number; h: number } {
  const wAttr = el.getAttribute("width");
  const hAttr = el.getAttribute("height");
  const wCm = parseDimToCm(el.style?.width) ?? parseDimToCm(wAttr) ?? fallbackWcm;
  const hCm = parseDimToCm(el.style?.height) ?? parseDimToCm(hAttr) ?? fallbackHcm;
  return {
    w: Math.max(0.2, Math.min(20, wCm)),
    h: Math.max(0.2, Math.min(27, hCm)),
  };
}

function extractEqInfo(el: HTMLElement): { src: string; fmt: MathFormat; display: boolean } {
  const src = el.getAttribute("data-src") || el.textContent?.trim() || "";
  const fmtAttr = el.getAttribute("data-fmt");
  const fmt: MathFormat = fmtAttr === "latex" || fmtAttr === "linear" ? fmtAttr : guessFormat(src);
  const display = el.classList.contains("eq-blk") || el.getAttribute("data-display") === "1";
  return { src, fmt, display };
}

/* ==================== ENCODING HELPERS ==================== */
export type TextEncoding = "utf-8" | "utf-8-bom" | "windows-1251";

export function encodeText(text: string, encoding: TextEncoding): Uint8Array {
  if (encoding === "utf-8") return new TextEncoder().encode(text);
  if (encoding === "utf-8-bom") {
    const body = new TextEncoder().encode(text);
    const out = new Uint8Array(3 + body.length);
    out.set([0xef, 0xbb, 0xbf], 0);
    out.set(body, 3);
    return out;
  }
  // Windows-1251 mapping for Cyrillic + ASCII
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c >= 0x0410 && c <= 0x044f) bytes.push(c - 0x0350);
    else if (c === 0x0401) bytes.push(0xa8);
    else if (c === 0x0451) bytes.push(0xb8);
    else if (c === 0x2116) bytes.push(0xb9);
    else if (c === 0x00ab) bytes.push(0xab);
    else if (c === 0x00bb) bytes.push(0xbb);
    else if (c === 0x2013) bytes.push(0x96);
    else if (c === 0x2014) bytes.push(0x97);
    else if (c === 0x2026) bytes.push(0x85);
    else if (c === 0x00a0) bytes.push(0xa0);
    else bytes.push(0x3f);
  }
  return new Uint8Array(bytes);
}

function decodeWin1251Byte(b: number): string {
  if (b < 0x80) return String.fromCharCode(b);
  if (b >= 0xc0 && b <= 0xff) return String.fromCharCode(b + 0x0350);
  const map: Record<number, string> = {
    0xa8: "Ё", 0xb8: "ё", 0xb9: "№", 0xab: "«", 0xbb: "»",
    0x96: "–", 0x97: "—", 0x85: "…", 0xa0: "\u00a0",
    0x93: "“", 0x94: "”", 0x91: "‘", 0x92: "’", 0x95: "•",
    0x84: "„", 0x82: "‚", 0x88: "€", 0x89: "‰", 0xa9: "©", 0xae: "®", 0x99: "™",
  };
  return map[b] ?? String.fromCharCode(b);
}

function decodeWin1252Byte(b: number): string {
  if (b < 0x80 || b >= 0xa0) return String.fromCharCode(b);
  const map: Record<number, string> = {
    0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡",
    0x88: "ˆ", 0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž",
    0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—",
    0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
  };
  return map[b] ?? String.fromCharCode(b);
}

function decodeRtfByte(b: number, codepage: number): string {
  if (b < 0x80) return String.fromCharCode(b);
  if (codepage === 1252) return decodeWin1252Byte(b);
  if (codepage === 1251) return decodeWin1251Byte(b);
  try {
    return new TextDecoder(`windows-${codepage}`).decode(new Uint8Array([b]));
  } catch {
    return decodeWin1251Byte(b);
  }
}

/* ==================== HTML / TXT EXPORT ==================== */
export function exportHtmlBlob(html: string, title: string, opts: { filtered?: boolean; encoding?: TextEncoding } = {}): Blob {
  const clean = opts.filtered
    ? html
        .replace(/\s+data-[a-z0-9_-]+="[^"]*"/gi, "")
        .replace(/\s+contenteditable="[^"]*"/gi, "")
        .replace(/\s+class="[^"]*"/gi, "")
    : html;
  const charset = opts.encoding === "windows-1251" ? "windows-1251" : "utf-8";
  const doc = `<!doctype html>\n<html lang="ru">\n<head>\n<meta charset="${charset}">\n<title>${esc(title)}</title>\n${opts.filtered ? "" : `<style>body{font-family:Calibri,Arial,sans-serif;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.45;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4px 6px}img{max-width:100%;height:auto}</style>\n`}</head>\n<body>\n${clean}\n</body>\n</html>`;
  const bytes = encodeText(doc, opts.encoding ?? "utf-8");
  return new Blob([bytes as BlobPart], { type: `text/html;charset=${charset}` });
}

export function exportTxtBlob(text: string, opts: { encoding?: TextEncoding; crlf?: boolean } = {}): Blob {
  const norm = opts.crlf ? text.replace(/\r?\n/g, "\r\n") : text.replace(/\r\n/g, "\n");
  const bytes = encodeText(norm, opts.encoding ?? "utf-8");
  const charset = opts.encoding === "windows-1251" ? "windows-1251" : "utf-8";
  return new Blob([bytes as BlobPart], { type: `text/plain;charset=${charset}` });
}

/* ==================== RTF WRITER & READER ==================== */
function rtfEscape(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (ch === "\\" || ch === "{" || ch === "}") out += "\\" + ch;
    else if (ch === "\t") out += "\\tab ";
    else if (code < 0x80) out += ch;
    else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

const RTF_FIELD_MAP: Record<string, string> = {
  page: "PAGE",
  numpages: "NUMPAGES",
  date: "DATE",
  time: "TIME",
  title: "TITLE",
  author: "AUTHOR",
  subject: "SUBJECT",
  keywords: "KEYWORDS",
  filename: "FILENAME",
  section: "SECTION",
  sectionpages: "SECTIONPAGES",
  numwords: "NUMWORDS",
  numchars: "NUMCHARS",
};

export function htmlToRtf(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const fonts: string[] = ["Calibri", "Times New Roman", "Arial"];
  const fontIdx = (name: string): number => {
    const clean = cleanFontFamily(name);
    if (!clean) return 0;
    const key = clean.toLowerCase();
    const found = fonts.findIndex((f) => f.toLowerCase() === key);
    if (found >= 0) return found;
    fonts.push(clean);
    return fonts.length - 1;
  };
  const colors: [number, number, number][] = [];
  const colorIdx = (raw: string): number => {
    const rgb = parseCssColorToRgb(raw);
    if (!rgb) return 0;
    const found = colors.findIndex((c) => c[0] === rgb[0] && c[1] === rgb[1] && c[2] === rgb[2]);
    if (found >= 0) return found + 1;
    colors.push(rgb);
    return colors.length;
  };

  const emitImgRtf = (img: HTMLImageElement): string => {
    const src = img.getAttribute("src") || "";
    const parsed = parseDataUrlBytes(src);
    if (parsed && (parsed.mime === "image/png" || parsed.mime === "image/jpeg")) {
      const dims = elemDimsCm(img, 8, 5);
      const wTw = Math.round(dims.w * 566.929);
      const hTw = Math.round(dims.h * 566.929);
      const blip = parsed.mime === "image/jpeg" ? "\\jpegblip" : "\\pngblip";
      return `{\\pict${blip}\\picwgoal${wTw}\\pichgoal${hTw} ${bytesToHex(parsed.bytes)}}`;
    }
    const alt = img.getAttribute("alt") || "изображение";
    return `{\\i [${rtfEscape(alt)}]}`;
  };

  const inline = (n: Node): string => {
    if (n.nodeType === 3) return rtfEscape(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    if (tag === "br") return "\\line ";
    if (tag === "img") return emitImgRtf(el as HTMLImageElement);
    if (el.classList.contains("eq") || el.hasAttribute("data-eq")) {
      const { src, fmt } = extractEqInfo(el);
      let txt = el.textContent?.trim() || src;
      if (src) {
        try { txt = mathText(parseMath(src, fmt)) || txt; } catch { /* keep visible text */ }
      }
      return `{\\i ${rtfEscape(txt)}}`;
    }
    if (tag === "span" && el.hasAttribute("data-field")) {
      const kind = (el.getAttribute("data-field") || "").toLowerCase();
      const instr = RTF_FIELD_MAP[kind];
      const shown = rtfEscape(el.textContent ?? "");
      if (instr) return `{\\field{\\*\\fldinst ${instr}}{\\fldrslt ${shown}}}`;
      return shown;
    }
    if (tag === "a") {
      const bmName = el.getAttribute("data-bm") || "";
      const safeBm = bmName ? safeBookmarkId(bmName).replace(/[^A-Za-z0-9_]/g, "_") : "";
      const inner = Array.from(el.childNodes).map(inline).join("");
      const href = safeConverterHref(el.getAttribute("href") || "");
      let out = inner;
      if (href) {
        const escapedHref = href.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        out = `{\\field{\\*\\fldinst HYPERLINK "${rtfEscape(escapedHref)}"}{\\fldrslt ${inner || rtfEscape(href)}}}`;
      }
      if (safeBm) out = `{\\*\\bkmkstart ${safeBm}}${out}{\\*\\bkmkend ${safeBm}}`;
      return out;
    }
    const inner = Array.from(el.childNodes).map(inline).join("");
    if (tag === "strong" || tag === "b") return `{\\b ${inner}}`;
    if (tag === "em" || tag === "i") return `{\\i ${inner}}`;
    if (tag === "u") return `{\\ul ${inner}}`;
    if (tag === "s" || tag === "strike" || tag === "del") return `{\\strike ${inner}}`;
    if (tag === "sup") return `{\\super ${inner}}`;
    if (tag === "sub") return `{\\sub ${inner}}`;
    let prefix = "";
    const st = el.style;
    if (st) {
      if (st.fontWeight === "bold" || +st.fontWeight >= 600) prefix += "\\b ";
      if (st.fontStyle === "italic") prefix += "\\i ";
      if (/underline/.test(st.textDecorationLine || st.textDecoration)) prefix += "\\ul ";
      if (/line-through/.test(st.textDecorationLine || st.textDecoration)) prefix += "\\strike ";
      if (st.verticalAlign === "super") prefix += "\\super ";
      else if (st.verticalAlign === "sub") prefix += "\\sub ";
      const pt = parseCssFontSizePt(st.fontSize || "");
      if (pt) prefix += `\\fs${Math.max(8, Math.round(pt * 2))} `;
      if (st.fontFamily) {
        const fi = fontIdx(st.fontFamily);
        if (fi > 0) prefix += `\\f${fi} `;
      }
      if (st.color) {
        const ci = colorIdx(st.color);
        if (ci > 0) prefix += `\\cf${ci} `;
      }
      if (st.backgroundColor) {
        const bi = colorIdx(st.backgroundColor);
        if (bi > 0) prefix += `\\chcbpat${bi}\\cb${bi} `;
      }
    }
    return prefix ? `{${prefix}${inner}}` : inner;
  };

  const alignOf = (el: HTMLElement) => {
    const a = el.style?.textAlign;
    if (a === "center") return "\\qc ";
    if (a === "right") return "\\qr ";
    if (a === "justify") return "\\qj ";
    return "\\ql ";
  };

  const cellContentRtf = (cell: HTMLElement): string => {
    const parts: string[] = [];
    for (const ch of Array.from(cell.childNodes)) {
      if (ch.nodeType === 1 && /^(p|div|h[1-6])$/.test((ch as HTMLElement).localName)) {
        parts.push(Array.from(ch.childNodes).map(inline).join(""));
      } else parts.push(inline(ch));
    }
    return parts.join("\\line ");
  };

  const emitTableRtf = (table: HTMLTableElement): string => {
    const rows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
    if (!rows.length) return "";
    // Build logical grid to represent colSpan / rowSpan cleanly with \clmgf/\clmrg and \clvmgf/\clvmrg
    type Slot = { el?: HTMLElement; hFirst?: boolean; hCont?: boolean; vFirst?: boolean; vCont?: boolean };
    const grid: Slot[][] = rows.map(() => []);
    let maxCols = 0;
    for (let r = 0; r < rows.length; r++) {
      let c = 0;
      const cells = Array.from(rows[r].children).filter((x) => x.localName === "td" || x.localName === "th") as HTMLElement[];
      for (const td of cells) {
        while (grid[r][c]) c++;
        const cs = Math.max(1, Math.min(32, parseInt(td.getAttribute("colspan") || "1", 10) || 1));
        const rs = Math.max(1, Math.min(rows.length - r, parseInt(td.getAttribute("rowspan") || "1", 10) || 1));
        for (let dr = 0; dr < rs; dr++) {
          for (let dc = 0; dc < cs; dc++) {
            grid[r + dr][c + dc] = {
              el: dr === 0 && dc === 0 ? td : undefined,
              hFirst: cs > 1 && dc === 0,
              hCont: dc > 0,
              vFirst: rs > 1 && dr === 0,
              vCont: dr > 0,
            };
          }
        }
        c += cs;
        if (c > maxCols) maxCols = c;
      }
    }
    if (!maxCols) return "";
    const colW = Math.max(800, Math.round(9360 / maxCols));
    return rows.map((tr, r) => {
      const isHdr = tr.parentElement?.localName === "thead";
      let defs = "";
      let body = "";
      for (let c = 0; c < maxCols; c++) {
        const slot = grid[r][c] ?? {};
        let cd = "\\clbrdrt\\brdrs\\brdrw10\\clbrdrl\\brdrs\\brdrw10\\clbrdrb\\brdrs\\brdrw10\\clbrdrr\\brdrs\\brdrw10";
        if (slot.hFirst) cd += "\\clmgf";
        else if (slot.hCont) cd += "\\clmrg";
        if (slot.vFirst) cd += "\\clvmgf";
        else if (slot.vCont) cd += "\\clvmrg";
        if (slot.el?.style?.backgroundColor) {
          const bi = colorIdx(slot.el.style.backgroundColor);
          if (bi > 0) cd += `\\clcbpat${bi}`;
        }
        defs += `${cd}\\cellx${(c + 1) * colW}`;
        body += `\\pard\\intbl${slot.el ? alignOf(slot.el) : ""}${slot.el ? cellContentRtf(slot.el) : ""}\\cell `;
      }
      return `\\trowd\\trgaph108${isHdr ? "\\trhdr" : ""}${defs} ${body}\\row\n`;
    }).join("");
  };

  const emitList = (list: HTMLElement, depth: number): string => {
    const ordered = list.localName === "ol";
    const startNum = ordered ? Math.max(1, parseInt(list.getAttribute("start") || "1", 10) || 1) : 1;
    let out = "";
    Array.from(list.children).forEach((li, i) => {
      if (li.localName !== "li") return;
      const inlineParts: string[] = [];
      const nested: string[] = [];
      for (const ch of Array.from(li.childNodes)) {
        if (ch.nodeType === 1 && ((ch as HTMLElement).localName === "ul" || (ch as HTMLElement).localName === "ol")) {
          nested.push(emitList(ch as HTMLElement, depth + 1));
        } else inlineParts.push(inline(ch));
      }
      const indent = 360 * (depth + 1);
      const bullet = ordered ? `${startNum + i}. ` : "• ";
      out += `\\pard\\li${indent}\\fs22 ${bullet}${inlineParts.join("")}\\par\n${nested.join("")}`;
    });
    return out;
  };

  const block = (n: Node): string => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? "").trim();
      return t ? `\\pard\\sa80\\fs22 ${rtfEscape(t)}\\par\n` : "";
    }
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    if (tag === "table") return emitTableRtf(el as HTMLTableElement);
    if (tag === "ul" || tag === "ol") return emitList(el, 0);
    const h = /^h([1-6])$/.exec(tag);
    if (h) {
      const lvl = +h[1];
      const fs = [36, 30, 26, 24, 22, 20][lvl - 1];
      return `\\pard${alignOf(el)}\\outlinelevel${lvl - 1}\\sb120\\sa60{\\b\\fs${fs} ${Array.from(el.childNodes).map(inline).join("")}}\\par\n`;
    }
    if (el.classList.contains("pgbrk") || el.classList.contains("secbrk")) return "\\page\n";
    if (el.classList.contains("aw-chart")) {
      let titleTxt = "Диаграмма";
      try { const d = JSON.parse(el.getAttribute("data-chart") || "{}"); if (d?.title) titleTxt = `Диаграмма: ${d.title}`; } catch { /* ignore */ }
      return `\\pard\\sa80\\fs22{\\i [${rtfEscape(titleTxt)}]}\\par\n`;
    }
    if (el.classList.contains("smartart")) {
      const m = readSA(el);
      const txts = m?.nodes?.map((x) => x.text).filter(Boolean).join(" → ") || "";
      return `\\pard\\sa80\\fs22{\\i [SmartArt${txts ? `: ${rtfEscape(txts)}` : ""}]}\\par\n`;
    }
    if (el.classList.contains("aw-video") || el.classList.contains("aw-audio")) {
      return `\\pard\\sa80\\fs22{\\i [${rtfEscape(el.textContent?.trim() || "Медиафайл")}]}\\par\n`;
    }
    if (tag === "div" && !el.classList.contains("aw-shape") && !el.classList.contains("aw-tb") && !el.classList.contains("eq-blk")) {
      const hasBlockChild = Array.from(el.children).some((c) => /^(p|div|table|ul|ol|h[1-6])$/.test(c.localName));
      if (hasBlockChild) return Array.from(el.childNodes).map(block).join("");
    }
    return `\\pard${alignOf(el)}\\sa80\\fs22 ${Array.from(el.childNodes).map(inline).join("")}\\par\n`;
  };

  // Run body pass first so fonttbl and colortbl collect every dynamically used font/color.
  const body = Array.from(doc.body.childNodes).map(block).join("");
  const fonttbl = `{\\fonttbl${fonts.map((f, i) => `{\\f${i} ${rtfEscape(f)};}`).join("")}}`;
  const colortbl = colors.length ? `{\\colortbl;${colors.map(([r, g, b]) => `\\red${r}\\green${g}\\blue${b};`).join("")}}` : "";
  return `{\\rtf1\\ansi\\ansicpg1251\\deff0${fonttbl}${colortbl}\n\\viewkind4\\uc1\n${body}}`;
}

export function rtfToHtmlWithMeta(rtf: string): { html: string; warnings: string[] } {
  const warnings = new Set<string>();
  const colorTable: (string | null)[] = [null];
  const fontTable: Record<number, string> = {};
  let codepage = 1251;

  interface CellMeta { colSpan: number; rowSpan: number; bg?: string; hFirst?: boolean; hCont?: boolean; vFirst?: boolean; vCont?: boolean }
  interface St {
    b: boolean; i: boolean; u: boolean; s: boolean; sup: boolean; sub: boolean;
    cf: number; cb: number; f: number; fs: number;
    align: string; skip: boolean; uc: number;
    mode: "normal" | "colortbl" | "fonttbl" | "fldinst" | "fldrslt" | "pict" | "bkmkstart";
    fontNum?: number;
    fontName?: string;
    pictType?: "png" | "jpeg";
    pictW?: number;
    pictH?: number;
    pictHex?: string;
    fieldId?: number;
    bkmkName?: string;
    tblBg?: number;
  }
  interface FieldCtx { instr: string; result: string }
  const fieldMap = new Map<number, FieldCtx>();
  let nextFieldId = 1;

  const init = (): St => ({
    b: false, i: false, u: false, s: false, sup: false, sub: false,
    cf: 0, cb: 0, f: 0, fs: 22, align: "", skip: false, uc: 1, mode: "normal",
  });
  const stack: St[] = [];
  let st = init();
  let colorBuf = "";
  let paras: string[] = [];
  let cur = "";
  let inTable = false;
  let tableRows: { html: string; meta: CellMeta }[][] = [];
  let curRow: { html: string; meta: CellMeta }[] = [];
  let curRowDefs: { bg?: string; hFirst?: boolean; hCont?: boolean; vFirst?: boolean; vCont?: boolean }[] = [];
  let pendingDef: { bg?: string; hFirst?: boolean; hCont?: boolean; vFirst?: boolean; vCont?: boolean } = {};

  const activeField = (): FieldCtx | null => (st.fieldId ? fieldMap.get(st.fieldId) ?? null : null);

  const appendHtml = (frag: string) => {
    if (!frag) return;
    const fc = activeField();
    if (fc && st.mode === "fldrslt") { fc.result += frag; return; }
    cur += frag;
  };

  const emitText = (txt: string) => {
    if (!txt) return;
    if (st.mode === "colortbl") { colorBuf += txt; return; }
    if (st.mode === "fonttbl") { st.fontName = (st.fontName ?? "") + txt; return; }
    if (st.skip) return;
    if (st.mode === "pict") { st.pictHex = (st.pictHex ?? "") + txt; return; }
    if (st.mode === "bkmkstart") { st.bkmkName = (st.bkmkName ?? "") + txt; return; }
    if (st.mode === "fldinst") {
      const fc = activeField();
      if (fc) fc.instr += txt;
      return;
    }
    let s = esc(txt);
    const styles: string[] = [];
    if (st.cf > 0 && colorTable[st.cf]) styles.push(`color:${colorTable[st.cf]}`);
    if (st.cb > 0 && colorTable[st.cb]) styles.push(`background-color:${colorTable[st.cb]}`);
    if (st.fs && st.fs !== 22) styles.push(`font-size:${(st.fs / 2).toFixed(1).replace(/\.0$/, "")}pt`);
    if (st.f > 0 && fontTable[st.f]) styles.push(`font-family:${escA(fontTable[st.f])}`);
    if (styles.length) s = `<span style="${styles.join(";")}">${s}</span>`;
    if (st.sub) s = `<sub>${s}</sub>`;
    else if (st.sup) s = `<sup>${s}</sup>`;
    if (st.u) s = `<u>${s}</u>`;
    if (st.s) s = `<s>${s}</s>`;
    if (st.i) s = `<em>${s}</em>`;
    if (st.b) s = `<strong>${s}</strong>`;
    appendHtml(s);
  };

  const flushPara = () => {
    const al = st.align ? ` style="text-align:${st.align}"` : "";
    paras.push(`<p${al}>${cur || "<br>"}</p>`);
    cur = "";
  };

  const flushTable = () => {
    if (!inTable || !tableRows.length) return;
    // Resolve horizontal (\clmgf/\clmrg) and vertical (\clvmgf/\clvmrg) cell merges
    const rows = tableRows;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        const cell = rows[r][c];
        if (cell.meta.hFirst) {
          let span = 1;
          while (c + span < rows[r].length && rows[r][c + span].meta.hCont) span++;
          cell.meta.colSpan = span;
        }
        if (cell.meta.vFirst) {
          let rspan = 1;
          while (r + rspan < rows.length && rows[r + rspan][c]?.meta.vCont) rspan++;
          cell.meta.rowSpan = rspan;
        }
      }
    }
    const htmlRows = rows.map((row) => {
      const cells = row
        .filter((cell) => !cell.meta.hCont && !cell.meta.vCont)
        .map((cell) => {
          const attrs: string[] = [];
          if (cell.meta.colSpan > 1) attrs.push(`colspan="${cell.meta.colSpan}"`);
          if (cell.meta.rowSpan > 1) attrs.push(`rowspan="${cell.meta.rowSpan}"`);
          if (cell.meta.bg) attrs.push(`style="background-color:${cell.meta.bg}"`);
          return `<td${attrs.length ? " " + attrs.join(" ") : ""}>${cell.html || "<br>"}</td>`;
        }).join("");
      return `<tr>${cells}</tr>`;
    }).join("");
    paras.push(`<table><tbody>${htmlRows}</tbody></table>`);
    tableRows = [];
    inTable = false;
  };

  const commitColorTableEntries = () => {
    const parts = colorBuf.split(";");
    for (let k = 0; k < parts.length - 1; k++) {
      const entry = parts[k].trim();
      if (!entry) { colorTable.push(null); continue; }
      const r = /\\red(\d+)/.exec(entry);
      const g = /\\green(\d+)/.exec(entry);
      const b = /\\blue(\d+)/.exec(entry);
      if (r && g && b) colorTable.push(rgbToHex(+r[1], +g[1], +b));
      else colorTable.push(null);
    }
    colorBuf = parts[parts.length - 1] ?? "";
  };

  const SKIP_DESTS = new Set([
    "stylesheet", "info", "header", "footer", "headerl", "headerr", "headerf", "footerl", "footerr", "footerf",
    "themedata", "colorschememapping", "latentstyles", "listtable", "listoverridetable", "rsidtbl",
    "generator", "operator", "creatim", "revtim", "printim", "panose", "xmlnstbl", "datastore", "pgptbl",
    "nonshppict", "picprop",
  ]);
  const HIGHLIGHT_COLORS: Record<number, string> = {
    1: "#000000", 2: "#0000ff", 3: "#00ffff", 4: "#00ff00", 5: "#ff00ff", 6: "#ff0000",
    7: "#ffff00", 8: "#ffffff", 9: "#000080", 10: "#008080", 11: "#008000", 12: "#800080",
    13: "#800000", 14: "#808000", 15: "#808080", 16: "#c0c0c0",
  };

  let i = 0;
  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === "{") {
      stack.push({ ...st });
      i++;
    } else if (ch === "}") {
      const closing = st;
      st = stack.pop() ?? init();
      if (closing.mode === "colortbl") {
        if (colorBuf.includes(";")) commitColorTableEntries();
        colorBuf = "";
      } else if (closing.mode === "fonttbl" && closing.fontNum !== undefined && closing.fontName) {
        const clean = closing.fontName.replace(/;.*$/, "").trim();
        if (clean) fontTable[closing.fontNum] = clean;
      } else if (closing.mode === "pict" && st.mode !== "pict") {
        if (closing.pictType && closing.pictHex) {
          const b64 = hexToBase64(closing.pictHex);
          if (b64) {
            const mime = closing.pictType === "jpeg" ? "image/jpeg" : "image/png";
            const szStyle: string[] = [];
            if (closing.pictW) szStyle.push(`width:${(closing.pictW / 15).toFixed(0)}px`);
            if (closing.pictH) szStyle.push(`height:${(closing.pictH / 15).toFixed(0)}px`);
            appendHtml(`<img src="data:${mime};base64,${b64}" alt=""${szStyle.length ? ` style="${szStyle.join(";")}"` : ""}>`);
          }
        } else {
          warnings.add("Часть встроенных изображений RTF (WMF/EMF/BMP) не поддерживается и была пропущена.");
        }
      } else if (closing.mode === "bkmkstart" && closing.bkmkName) {
        const bid = safeBookmarkId(closing.bkmkName.trim());
        if (bid) appendHtml(`<a id="${escA(bid)}" data-bm="${escA(closing.bkmkName.trim())}"></a>`);
      } else if (closing.fieldId && closing.fieldId !== st.fieldId) {
        // Closing the outer {\field ...} group
        const fc = fieldMap.get(closing.fieldId);
        fieldMap.delete(closing.fieldId);
        if (fc) {
          const instr = fc.instr.trim();
          const hMatch = /HYPERLINK\s+(?:"([^"]+)"|(\S+))/i.exec(instr);
          const fMatch = /^\s*(PAGE|NUMPAGES|DATE|TIME|TITLE|AUTHOR|SUBJECT|KEYWORDS|FILENAME|SECTION|SECTIONPAGES|NUMWORDS|NUMCHARS)\b/i.exec(instr);
          if (hMatch) {
            const href = safeConverterHref(hMatch[1] ?? hMatch[2] ?? "");
            if (href) appendHtml(`<a href="${escA(href)}">${fc.result || esc(href)}</a>`);
            else appendHtml(fc.result);
          } else if (fMatch) {
            const kind = fMatch[1].toLowerCase();
            appendHtml(`<span data-field="${kind}">${fc.result}</span>`);
          } else {
            appendHtml(fc.result);
          }
        }
      }
      i++;
    } else if (ch === "\\") {
      i++;
      const next = rtf[i];
      if (!next) break;
      if (next === "\\" || next === "{" || next === "}") { emitText(next); i++; }
      else if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3);
        const byte = parseInt(hex, 16);
        if (!Number.isNaN(byte)) emitText(decodeRtfByte(byte, codepage));
        i += 3;
      } else if (next === "*") {
        // Peek ahead: keep \* groups that represent fldinst, bkmkstart, or Word's shppict wrapper.
        const peek = rtf.slice(i + 1, i + 24);
        if (!/^\s*\\(fldinst|bkmkstart|shppict)\b/.test(peek)) st.skip = true;
        i++;
      } else if (next === "~") {
        emitText("\u00a0");
        i++;
      } else if (next === "\n" || next === "\r") {
        if (!st.skip && st.mode === "normal") flushPara();
        i++;
      } else if (/[a-zA-Z]/.test(next)) {
        let word = "";
        while (i < rtf.length && /[a-zA-Z]/.test(rtf[i])) word += rtf[i++];
        let numStr = "";
        if (rtf[i] === "-") numStr += rtf[i++];
        while (i < rtf.length && /[0-9]/.test(rtf[i])) numStr += rtf[i++];
        const hasNum = numStr.length > 0;
        const num = hasNum ? parseInt(numStr, 10) : 1;
        if (rtf[i] === " ") i++;

        if (word === "colortbl") { st.mode = "colortbl"; st.skip = false; colorBuf = ""; continue; }
        if (st.mode === "colortbl") { colorBuf += `\\${word}${hasNum ? numStr : ""}`; continue; }
        if (word === "fonttbl") { st.mode = "fonttbl"; st.skip = false; continue; }
        if (st.mode === "fonttbl") {
          if (word === "f" && hasNum) { st.fontNum = num; st.fontName = ""; }
          continue;
        }
        if (word === "pict") { st.mode = "pict"; st.skip = false; st.pictHex = ""; continue; }
        if (st.mode === "pict") {
          if (word === "pngblip") st.pictType = "png";
          else if (word === "jpegblip") st.pictType = "jpeg";
          else if (word === "picwgoal" && hasNum) st.pictW = num;
          else if (word === "pichgoal" && hasNum) st.pictH = num;
          continue;
        }
        if (word === "field") {
          const fid = nextFieldId++;
          fieldMap.set(fid, { instr: "", result: "" });
          st.fieldId = fid;
          continue;
        }
        if (word === "fldinst") { st.mode = "fldinst"; st.skip = false; continue; }
        if (word === "fldrslt") { st.mode = "fldrslt"; st.skip = false; continue; }
        if (word === "bkmkstart") { st.mode = "bkmkstart"; st.skip = false; st.bkmkName = ""; continue; }
        if (st.mode === "fldinst") {
          const fc = activeField();
          if (fc && word === "u" && hasNum) {
            const cp = num < 0 ? num + 65536 : num;
            fc.instr += String.fromCharCode(cp);
            for (let k = 0; k < st.uc && i < rtf.length; k++) {
              if (rtf[i] === "\\" && rtf[i + 1] === "'") i += 4;
              else i++;
            }
          }
          continue;
        }
        if (st.mode === "bkmkstart") continue;

        if (SKIP_DESTS.has(word)) {
          if (word === "header" || word === "footer") warnings.add("Колонтитулы RTF при импорте пропускаются.");
          st.skip = true;
        } else if (word === "ansicpg" && hasNum) codepage = num;
        else if (word === "b") st.b = num !== 0;
        else if (word === "i") st.i = num !== 0;
        else if (word === "ul") st.u = num !== 0;
        else if (word === "ulnone") st.u = false;
        else if (word === "strike") st.s = num !== 0;
        else if (word === "super") { st.sup = true; st.sub = false; }
        else if (word === "sub") { st.sub = true; st.sup = false; }
        else if (word === "nosupersub") { st.sup = false; st.sub = false; }
        else if (word === "cf" && hasNum) st.cf = num;
        else if ((word === "cb" || word === "chcbpat") && hasNum) st.cb = num;
        else if (word === "highlight" && hasNum) {
          const hcol = HIGHLIGHT_COLORS[num];
          if (hcol) {
            let idx = colorTable.indexOf(hcol);
            if (idx < 0) { idx = colorTable.length; colorTable.push(hcol); }
            st.cb = idx;
          } else st.cb = 0;
        } else if (word === "f" && hasNum) st.f = num;
        else if (word === "plain") { st.b = st.i = st.u = st.s = st.sup = st.sub = false; st.cf = st.cb = 0; st.fs = 22; }
        else if (word === "pard") { st.align = ""; }
        else if (word === "ql") st.align = "left";
        else if (word === "qc") st.align = "center";
        else if (word === "qr") st.align = "right";
        else if (word === "qj") st.align = "justify";
        else if (word === "fs" && hasNum) st.fs = num;
        else if (word === "uc" && hasNum) st.uc = Math.max(0, num);
        else if (word === "u" && hasNum) {
          const cp = num < 0 ? num + 65536 : num;
          emitText(String.fromCharCode(cp));
          for (let k = 0; k < st.uc && i < rtf.length; k++) {
            if (rtf[i] === "\\" && rtf[i + 1] === "'") i += 4;
            else i++;
          }
        } else if (word === "par") {
          if (inTable) cur += "<br>";
          else { flushTable(); flushPara(); }
        } else if (word === "line") appendHtml("<br>");
        else if (word === "tab") emitText("\t");
        else if (word === "page") {
          flushTable(); flushPara();
          paras.push('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>');
        } else if (word === "trowd") {
          inTable = true; curRow = []; curRowDefs = []; pendingDef = {};
        } else if (word === "clmgf") pendingDef.hFirst = true;
        else if (word === "clmrg") pendingDef.hCont = true;
        else if (word === "clvmgf") pendingDef.vFirst = true;
        else if (word === "clvmrg") pendingDef.vCont = true;
        else if (word === "clcbpat" && hasNum) { pendingDef.bg = colorTable[num] ?? undefined; }
        else if (word === "cellx") { curRowDefs.push(pendingDef); pendingDef = {}; }
        else if (word === "cell") {
          const def = curRowDefs[curRow.length] ?? {};
          curRow.push({ html: cur, meta: { colSpan: 1, rowSpan: 1, ...def } });
          cur = "";
        } else if (word === "row") {
          if (curRow.length) tableRows.push(curRow);
          curRow = []; curRowDefs = []; pendingDef = {};
        } else if (word === "emdash") emitText("—");
        else if (word === "endash") emitText("–");
        else if (word === "lquote") emitText("‘");
        else if (word === "rquote") emitText("’");
        else if (word === "ldblquote") emitText("“");
        else if (word === "rdblquote") emitText("”");
        else if (word === "bullet") emitText("•");
      } else {
        i++;
      }
    } else if (ch === "\r" || ch === "\n") {
      i++;
    } else if (st.mode === "colortbl" && ch === ";") {
      colorBuf += ";";
      commitColorTableEntries();
      i++;
    } else {
      emitText(ch);
      i++;
    }
  }
  flushTable();
  if (cur) flushPara();
  const merged = paras
    .join("")
    .replace(/<\/strong><strong>/g, "")
    .replace(/<\/em><em>/g, "")
    .replace(/<\/u><u>/g, "")
    .replace(/<\/s><s>/g, "");
  return { html: merged || "<p><br></p>", warnings: Array.from(warnings) };
}

export function rtfToHtml(rtf: string): string {
  return rtfToHtmlWithMeta(rtf).html;
}

/* ==================== ODT / OTT WRITER & READER ==================== */
export async function htmlToOdtBlob(
  html: string,
  title: string,
  props?: Partial<DocProps>,
  opts?: { page?: PageSettings; header?: string; footer?: string },
): Promise<Blob> {
  const zip = new JSZip();
  // ODF 1.2 requires uncompressed `mimetype` as the very first ZIP entry.
  zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

  const manifestEntries: { path: string; mime: string }[] = [
    { path: "/", mime: "application/vnd.oasis.opendocument.text" },
    { path: "content.xml", mime: "text/xml" },
    { path: "styles.xml", mime: "text/xml" },
    { path: "meta.xml", mime: "text/xml" },
  ];
  const autoStyles: string[] = [
    `<style:style style:name="TBold" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>`,
    `<style:style style:name="TItalic" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>`,
    `<style:style style:name="TUnder" style:family="text"><style:text-properties style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"/></style:style>`,
    `<style:style style:name="TStrike" style:family="text"><style:text-properties style:text-line-through-style="solid"/></style:style>`,
    `<style:style style:name="TSup" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style>`,
    `<style:style style:name="TSub" style:family="text"><style:text-properties style:text-position="sub 58%"/></style:style>`,
    `<style:style style:name="PBreak" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style>`,
    `<style:style style:name="TCellDef" style:family="table-cell"><style:table-cell-properties fo:padding="0.12cm" fo:border="0.5pt solid #888888"/></style:style>`,
    `<text:list-style style:name="LBullet"><text:list-level-style-bullet text:level="1" text:bullet-char="•"><style:list-level-properties text:space-before="0.4cm" text:min-label-width="0.4cm"/></text:list-level-style-bullet></text:list-style>`,
    `<text:list-style style:name="LNum"><text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix="."><style:list-level-properties text:space-before="0.4cm" text:min-label-width="0.5cm"/></text:list-level-style-number></text:list-style>`,
  ];
  const textStyleMap = new Map<string, string>();
  const paraStyleMap = new Map<string, string>();
  const cellStyleMap = new Map<string, string>();
  let styleSeq = 1;
  let imgSeq = 1;
  let objSeq = 1;

  const getTextStyle = (attrs: string): string => {
    if (!attrs) return "";
    let name = textStyleMap.get(attrs);
    if (!name) {
      name = `T${styleSeq++}`;
      textStyleMap.set(attrs, name);
      autoStyles.push(`<style:style style:name="${name}" style:family="text"><style:text-properties ${attrs}/></style:style>`);
    }
    return name;
  };
  const getParaStyle = (attrs: string): string => {
    if (!attrs) return "";
    let name = paraStyleMap.get(attrs);
    if (!name) {
      name = `P${styleSeq++}`;
      paraStyleMap.set(attrs, name);
      autoStyles.push(`<style:style style:name="${name}" style:family="paragraph"><style:paragraph-properties ${attrs}/></style:style>`);
    }
    return name;
  };
  const getCellStyle = (bgHex?: string): string => {
    if (!bgHex) return "TCellDef";
    let name = cellStyleMap.get(bgHex);
    if (!name) {
      name = `Cell${styleSeq++}`;
      cellStyleMap.set(bgHex, name);
      autoStyles.push(`<style:style style:name="${name}" style:family="table-cell"><style:table-cell-properties fo:padding="0.12cm" fo:border="0.5pt solid #888888" fo:background-color="${bgHex}"/></style:style>`);
    }
    return name;
  };

  const packBinaryImage = (bytes: Uint8Array, mime: string, ext: string, wCm: number, hCm: number): string => {
    const path = `Pictures/img${imgSeq++}.${ext}`;
    zip.file(path, bytes);
    manifestEntries.push({ path, mime });
    return `<draw:frame draw:name="Img${imgSeq}" text:anchor-type="as-char" svg:width="${wCm.toFixed(2)}cm" svg:height="${hCm.toFixed(2)}cm"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
  };

  const packSvgMarkup = (svgStr: string, wCm: number, hCm: number): string => {
    let cleanSvg = svgStr.trim();
    if (!/xmlns=/.test(cleanSvg)) cleanSvg = cleanSvg.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
    const bytes = new TextEncoder().encode(cleanSvg);
    return packBinaryImage(bytes, "image/svg+xml", "svg", wCm, hCm);
  };

  const packOdfFormula = (src: string, fmt: MathFormat, display: boolean): string => {
    try {
      const mml = mathMLDoc(parseMath(src, fmt), display);
      const objName = `Object ${objSeq++}`;
      zip.file(`${objName}/content.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n${mml}`);
      manifestEntries.push({ path: `${objName}/`, mime: "application/vnd.oasis.opendocument.formula" });
      manifestEntries.push({ path: `${objName}/content.xml`, mime: "text/xml" });
      const wCm = Math.max(1.2, Math.min(14, src.length * 0.28));
      const hCm = display ? 1.1 : 0.7;
      return `<draw:frame draw:name="${objName}" text:anchor-type="as-char" svg:width="${wCm.toFixed(2)}cm" svg:height="${hCm.toFixed(2)}cm"><draw:object xlink:href="./${objName}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
    } catch {
      return esc(src);
    }
  };

  const inline = (n: Node): string => {
    if (n.nodeType === 3) return esc(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    if (tag === "br") return "<text:line-break/>";
    if (tag === "img") {
      const src = el.getAttribute("src") || "";
      const parsed = parseDataUrlBytes(src);
      if (parsed) {
        const d = elemDimsCm(el as HTMLImageElement, 8, 5);
        return packBinaryImage(parsed.bytes, parsed.mime, parsed.ext, d.w, d.h);
      }
      return esc(`[${el.getAttribute("alt") || "Изображение"}]`);
    }
    if (el.classList.contains("eq") || el.hasAttribute("data-eq")) {
      const { src, fmt, display } = extractEqInfo(el);
      if (src) return packOdfFormula(src, fmt, display);
      return esc(el.textContent ?? "");
    }
    if (tag === "span" && el.hasAttribute("data-field")) {
      const kind = (el.getAttribute("data-field") || "").toLowerCase();
      const shown = esc(el.textContent ?? "");
      if (kind === "page") return `<text:page-number text:select-page="current">${shown}</text:page-number>`;
      if (kind === "numpages") return `<text:page-count>${shown}</text:page-count>`;
      if (kind === "date") return `<text:date>${shown}</text:date>`;
      if (kind === "time") return `<text:time>${shown}</text:time>`;
      if (kind === "title") return `<text:title>${shown}</text:title>`;
      if (kind === "author") return `<text:author-name>${shown}</text:author-name>`;
      if (kind === "subject") return `<text:subject>${shown}</text:subject>`;
      if (kind === "keywords") return `<text:keywords>${shown}</text:keywords>`;
      if (kind === "filename") return `<text:file-name>${shown}</text:file-name>`;
      return shown;
    }
    const inner = Array.from(el.childNodes).map(inline).join("");
    if (tag === "strong" || tag === "b") return `<text:span text:style-name="TBold">${inner}</text:span>`;
    if (tag === "em" || tag === "i") return `<text:span text:style-name="TItalic">${inner}</text:span>`;
    if (tag === "u") return `<text:span text:style-name="TUnder">${inner}</text:span>`;
    if (tag === "s" || tag === "strike" || tag === "del") return `<text:span text:style-name="TStrike">${inner}</text:span>`;
    if (tag === "sup") return `<text:span text:style-name="TSup">${inner}</text:span>`;
    if (tag === "sub") return `<text:span text:style-name="TSub">${inner}</text:span>`;
    if (tag === "a") {
      const bmName = el.getAttribute("data-bm") || el.getAttribute("id") || "";
      const bmXml = bmName ? `<text:bookmark text:name="${escA(bmName)}"/>` : "";
      const href = safeConverterHref(el.getAttribute("href") || "");
      return href ? `${bmXml}<text:a xlink:type="simple" xlink:href="${escA(href)}">${inner || esc(href)}</text:a>` : `${bmXml}${inner}`;
    }
    const st = el.style;
    if (st) {
      const attrs: string[] = [];
      if (st.fontWeight === "bold" || +st.fontWeight >= 600) attrs.push('fo:font-weight="bold"');
      if (st.fontStyle === "italic") attrs.push('fo:font-style="italic"');
      if (/underline/.test(st.textDecorationLine || st.textDecoration)) attrs.push('style:text-underline-style="solid"');
      if (/line-through/.test(st.textDecorationLine || st.textDecoration)) attrs.push('style:text-line-through-style="solid"');
      if (st.verticalAlign === "super") attrs.push('style:text-position="super 58%"');
      else if (st.verticalAlign === "sub") attrs.push('style:text-position="sub 58%"');
      const rgb = parseCssColorToRgb(st.color || "");
      if (rgb) attrs.push(`fo:color="${rgbToHex(...rgb)}"`);
      const bg = parseCssColorToRgb(st.backgroundColor || "");
      if (bg) attrs.push(`fo:background-color="${rgbToHex(...bg)}"`);
      const pt = parseCssFontSizePt(st.fontSize || "");
      if (pt) attrs.push(`fo:font-size="${pt.toFixed(1).replace(/\.0$/, "")}pt"`);
      const ff = cleanFontFamily(st.fontFamily || "");
      if (ff) attrs.push(`fo:font-family="'${escA(ff)}'"`);
      if (attrs.length) return `<text:span text:style-name="${getTextStyle(attrs.join(" "))}">${inner}</text:span>`;
    }
    return inner;
  };

  const paraAttrsFor = (el: HTMLElement): string => {
    const a = el.style?.textAlign;
    const align = a === "center" ? "center" : a === "right" ? "end" : a === "justify" ? "justify" : a === "left" ? "start" : "";
    return align ? `fo:text-align="${align}"` : "";
  };

  const cellBlocksXml = (td: HTMLElement): string => {
    const hasBlock = Array.from(td.children).some((c) => /^(p|div|h[1-6]|ul|ol|table)$/.test(c.localName));
    if (hasBlock) return Array.from(td.childNodes).map(block).join("") || "<text:p/>";
    return `<text:p>${Array.from(td.childNodes).map(inline).join("")}</text:p>`;
  };

  const emitTableOdt = (table: HTMLTableElement): string => {
    const allRows = Array.from(table.querySelectorAll("tr")).filter((tr) => tr.closest("table") === table);
    if (!allRows.length) return "";
    type Slot = { el?: HTMLElement; cs?: number; rs?: number; covered?: boolean };
    const grid: Slot[][] = allRows.map(() => []);
    let maxCols = 0;
    for (let r = 0; r < allRows.length; r++) {
      let c = 0;
      const cells = Array.from(allRows[r].children).filter((x) => x.localName === "td" || x.localName === "th") as HTMLElement[];
      for (const td of cells) {
        while (grid[r][c]) c++;
        const cs = Math.max(1, Math.min(32, parseInt(td.getAttribute("colspan") || "1", 10) || 1));
        const rs = Math.max(1, Math.min(allRows.length - r, parseInt(td.getAttribute("rowspan") || "1", 10) || 1));
        for (let dr = 0; dr < rs; dr++) {
          for (let dc = 0; dc < cs; dc++) {
            grid[r + dr][c + dc] = dr === 0 && dc === 0 ? { el: td, cs, rs } : { covered: true };
          }
        }
        c += cs;
        if (c > maxCols) maxCols = c;
      }
    }
    const cols = `<table:table-column table:number-columns-repeated="${Math.max(1, maxCols)}"/>`;
    const rowXml = (r: number) => {
      let cellsXml = "";
      for (let c = 0; c < maxCols; c++) {
        const slot = grid[r][c];
        if (!slot) { cellsXml += `<table:table-cell table:style-name="TCellDef"><text:p/></table:table-cell>`; continue; }
        if (slot.covered) { cellsXml += `<table:covered-table-cell/>`; continue; }
        const td = slot.el!;
        const bgRgb = parseCssColorToRgb(td.style?.backgroundColor || "");
        const stName = getCellStyle(bgRgb ? rgbToHex(...bgRgb) : undefined);
        const spanAttrs = `${(slot.cs ?? 1) > 1 ? ` table:number-columns-spanned="${slot.cs}"` : ""}${(slot.rs ?? 1) > 1 ? ` table:number-rows-spanned="${slot.rs}"` : ""}`;
        cellsXml += `<table:table-cell table:style-name="${stName}"${spanAttrs}>${cellBlocksXml(td)}</table:table-cell>`;
      }
      return `<table:table-row>${cellsXml}</table:table-row>`;
    };
    const hdrRows: string[] = [];
    const bodyRows: string[] = [];
    allRows.forEach((tr, r) => {
      if (tr.parentElement?.localName === "thead") hdrRows.push(rowXml(r));
      else bodyRows.push(rowXml(r));
    });
    return `<table:table>${cols}${hdrRows.length ? `<table:table-header-rows>${hdrRows.join("")}</table:table-header-rows>` : ""}${bodyRows.join("")}</table:table>`;
  };

  const emitListOdt = (list: HTMLElement): string => {
    const stName = list.localName === "ol" ? "LNum" : "LBullet";
    const items = Array.from(list.children).filter((c) => c.localName === "li").map((li) => {
      const innerParts: string[] = [];
      let pBuf = "";
      const flushPBuf = () => {
        if (pBuf) { innerParts.push(`<text:p>${pBuf}</text:p>`); pBuf = ""; }
      };
      for (const ch of Array.from(li.childNodes)) {
        if (ch.nodeType === 1 && ((ch as HTMLElement).localName === "ul" || (ch as HTMLElement).localName === "ol")) {
          flushPBuf();
          innerParts.push(emitListOdt(ch as HTMLElement));
        } else pBuf += inline(ch);
      }
      flushPBuf();
      return `<text:list-item>${innerParts.join("") || "<text:p/>"}</text:list-item>`;
    }).join("");
    return `<text:list text:style-name="${stName}">${items}</text:list>`;
  };

  const block = (n: Node): string => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? "").trim();
      return t ? `<text:p>${esc(t)}</text:p>` : "";
    }
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    if (el.classList.contains("pgbrk") || el.classList.contains("secbrk")) {
      return `<text:p text:style-name="PBreak"/>`;
    }
    if (el.classList.contains("eq-blk")) {
      const { src, fmt } = extractEqInfo(el);
      if (src) return `<text:p>${packOdfFormula(src, fmt, true)}</text:p>`;
      return `<text:p>${esc(el.textContent ?? "")}</text:p>`;
    }
    if (el.classList.contains("aw-chart")) {
      const svg = el.querySelector("svg");
      if (svg) {
        const d = elemDimsCm(el, 12, 7.5);
        return `<text:p>${packSvgMarkup(new XMLSerializer().serializeToString(svg), d.w, d.h)}</text:p>`;
      }
      return `<text:p>[Диаграмма]</text:p>`;
    }
    if (el.classList.contains("smartart")) {
      const m = readSA(el);
      if (m) {
        try {
          const svgStr = saToSVG(resolveSA(m, { exportMode: true }), m.uid, { selectable: false });
          const d = elemDimsCm(el, 13, 6.5);
          return `<text:p>${packSvgMarkup(svgStr, d.w, d.h)}</text:p>`;
        } catch { /* fallback to text below */ }
      }
      return `<text:p>${esc(el.textContent?.trim() || "[SmartArt]")}</text:p>`;
    }
    if (el.classList.contains("aw-video") || el.classList.contains("aw-audio")) {
      return `<text:p>[${esc(el.textContent?.trim() || "Медиафайл")}]</text:p>`;
    }
    const h = /^h([1-6])$/.exec(tag);
    if (h) {
      const pSt = getParaStyle(paraAttrsFor(el));
      return `<text:h text:outline-level="${h[1]}"${pSt ? ` text:style-name="${pSt}"` : ""}>${Array.from(el.childNodes).map(inline).join("")}</text:h>`;
    }
    if (tag === "ul" || tag === "ol") return emitListOdt(el);
    if (tag === "table") return emitTableOdt(el as HTMLTableElement);
    if (tag === "div" && !el.classList.contains("aw-shape") && !el.classList.contains("aw-tb")) {
      const hasBlockChild = Array.from(el.children).some((c) => /^(p|div|table|ul|ol|h[1-6])$/.test(c.localName));
      if (hasBlockChild) return Array.from(el.childNodes).map(block).join("");
    }
    const pSt = getParaStyle(paraAttrsFor(el));
    return `<text:p${pSt ? ` text:style-name="${pSt}"` : ""}>${Array.from(el.childNodes).map(inline).join("")}</text:p>`;
  };

  const bodyXml = Array.from(doc.body.childNodes).map(block).join("") || "<text:p/>";

  zip.file("content.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2">
  <office:automatic-styles>${autoStyles.join("")}</office:automatic-styles>
  <office:body><office:text>${bodyXml}</office:text></office:body>
</office:document-content>`);

  const pg = opts?.page;
  const rawDim = pg ? pageCmOf(pg) : [21, 29.7];
  const pgW = pg?.landscape ? Math.max(rawDim[0], rawDim[1]) : rawDim[0];
  const pgH = pg?.landscape ? Math.min(rawDim[0], rawDim[1]) : rawDim[1];
  const mt = pg?.margins?.t ?? 2.54;
  const mr = pg?.margins?.r ?? 2.54;
  const mb = pg?.margins?.b ?? 2.54;
  const ml = pg?.margins?.l ?? 2.54;
  const hfXml = (raw?: string, tag?: "header" | "footer") => {
    if (!raw || !tag) return "";
    const hd = new DOMParser().parseFromString(`<body>${raw}</body>`, "text/html");
    const txt = Array.from(hd.body.childNodes).map((c) => (c.nodeType === 1 ? inline(c) : esc(c.textContent ?? ""))).join("");
    return txt ? `<style:${tag}><text:p>${txt}</text:p></style:${tag}>` : "";
  };
  zip.file("styles.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:page-layout style:name="Mpm1">
      <style:page-layout-properties fo:page-width="${pgW.toFixed(2)}cm" fo:page-height="${pgH.toFixed(2)}cm" style:print-orientation="${pg?.landscape ? "landscape" : "portrait"}" fo:margin-top="${mt.toFixed(2)}cm" fo:margin-bottom="${mb.toFixed(2)}cm" fo:margin-left="${ml.toFixed(2)}cm" fo:margin-right="${mr.toFixed(2)}cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="Mpm1">${hfXml(opts?.header, "header")}${hfXml(opts?.footer, "footer")}</style:master-page>
  </office:master-styles>
</office:document-styles>`);

  zip.file("meta.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2"><office:meta><dc:title>${esc(title)}</dc:title><dc:creator>${esc(props?.author || "AuraWord")}</dc:creator><dc:subject>${esc(props?.subject || "")}</dc:subject></office:meta></office:document-meta>`);

  zip.file("META-INF/manifest.xml", `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
${manifestEntries.map((e) => `  <manifest:file-entry manifest:full-path="${escA(e.path)}" manifest:media-type="${escA(e.mime)}"/>`).join("\n")}
</manifest:manifest>`);

  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.oasis.opendocument.text" });
}

interface OdtStyleDef {
  parent?: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  color?: string;
  bg?: string;
  fontSize?: string;
  fontFamily?: string;
  pos?: "super" | "sub";
  align?: string;
  breakBefore?: boolean;
  breakAfter?: boolean;
  cellBg?: string;
}

export async function odtToHtml(buf: ArrayBuffer): Promise<{ html: string; title?: string; warnings?: string[] }> {
  const zip = await JSZip.loadAsync(buf);
  const contentXml = await zip.file("content.xml")?.async("string");
  if (!contentXml) throw new Error("В файле ODT отсутствует content.xml");
  const warnings = new Set<string>();
  const parser = new DOMParser();
  const doc = parser.parseFromString(contentXml, "application/xml");
  const stylesXml = await zip.file("styles.xml")?.async("string");
  const stylesDoc = stylesXml ? parser.parseFromString(stylesXml, "application/xml") : null;

  const rawStyles: Record<string, OdtStyleDef> = {};
  const listOrdered: Record<string, boolean> = {};

  const collectStyles = (root: Document) => {
    Array.from(root.getElementsByTagName("*")).forEach((el) => {
      if (el.localName === "style") {
        const name = el.getAttribute("style:name");
        if (!name) return;
        const def: OdtStyleDef = { parent: el.getAttribute("style:parent-style-name") || undefined };
        for (const ch of Array.from(el.children)) {
          if (ch.localName === "text-properties") {
            const fw = ch.getAttribute("fo:font-weight");
            if (fw) def.b = fw === "bold" || +fw >= 600;
            const fs = ch.getAttribute("fo:font-style");
            if (fs) def.i = fs === "italic" || fs === "oblique";
            const ul = ch.getAttribute("style:text-underline-style");
            if (ul) def.u = ul !== "none";
            const st = ch.getAttribute("style:text-line-through-style");
            if (st) def.s = st !== "none";
            const col = ch.getAttribute("fo:color");
            if (col) def.color = col;
            const bg = ch.getAttribute("fo:background-color");
            if (bg && bg !== "transparent") def.bg = bg;
            const fsz = ch.getAttribute("fo:font-size");
            if (fsz) def.fontSize = fsz;
            const ff = ch.getAttribute("style:font-name") || ch.getAttribute("fo:font-family");
            if (ff) def.fontFamily = cleanFontFamily(ff);
            const pos = ch.getAttribute("style:text-position") || "";
            if (/^super\b|^[1-9]\d*%/.test(pos)) def.pos = "super";
            else if (/^sub\b|^-\d+%/.test(pos)) def.pos = "sub";
          } else if (ch.localName === "paragraph-properties") {
            const al = ch.getAttribute("fo:text-align");
            if (al === "center" || al === "justify" || al === "left" || al === "right") def.align = al;
            else if (al === "start") def.align = "left";
            else if (al === "end") def.align = "right";
            if (ch.getAttribute("fo:break-before") === "page") def.breakBefore = true;
            if (ch.getAttribute("fo:break-after") === "page") def.breakAfter = true;
          } else if (ch.localName === "table-cell-properties") {
            const bg = ch.getAttribute("fo:background-color");
            if (bg && bg !== "transparent") def.cellBg = bg;
          }
        }
        rawStyles[name] = def;
      } else if (el.localName === "list-style") {
        const name = el.getAttribute("style:name");
        if (!name) return;
        const firstLvl = Array.from(el.children).find((c) => c.localName === "list-level-style-number" || c.localName === "list-level-style-bullet");
        if (firstLvl) listOrdered[name] = firstLvl.localName === "list-level-style-number";
      }
    });
  };
  if (stylesDoc) collectStyles(stylesDoc);
  collectStyles(doc);

  const resolveStyle = (name: string | null | undefined): OdtStyleDef => {
    if (!name) return {};
    const chain: OdtStyleDef[] = [];
    const seen = new Set<string>();
    let cur: string | undefined = name;
    while (cur && !seen.has(cur) && rawStyles[cur]) {
      seen.add(cur);
      chain.unshift(rawStyles[cur]);
      cur = rawStyles[cur].parent;
    }
    return Object.assign({}, ...chain);
  };

  const loadZipImageDataUrl = async (href: string): Promise<string | null> => {
    const safePath = normalizeZipPath(href);
    if (!safePath) return null;
    const file = zip.file(safePath);
    if (!file) return null;
    const b64 = await file.async("base64");
    const mime = pathToImageMime(safePath);
    return `data:${mime};base64,${b64}`;
  };

  const loadZipObjectText = async (href: string): Promise<{ text: string; isMath: boolean } | null> => {
    const safeDir = normalizeZipPath(href);
    if (!safeDir) return null;
    const xmlStr = await zip.file(`${safeDir}/content.xml`)?.async("string");
    if (!xmlStr) return null;
    const od = parser.parseFromString(xmlStr, "application/xml");
    const isMath = od.documentElement.localName === "math";
    const text = (od.documentElement.textContent || "").replace(/\s+/g, " ").trim();
    return { text, isMath };
  };

  const applyTextStyle = (inner: string, st: OdtStyleDef): string => {
    let out = inner;
    const css: string[] = [];
    if (st.color) css.push(`color:${escA(st.color)}`);
    if (st.bg) css.push(`background-color:${escA(st.bg)}`);
    if (st.fontSize) css.push(`font-size:${escA(st.fontSize)}`);
    if (st.fontFamily) css.push(`font-family:${escA(st.fontFamily)}`);
    if (css.length) out = `<span style="${css.join(";")}">${out}</span>`;
    if (st.pos === "super") out = `<sup>${out}</sup>`;
    else if (st.pos === "sub") out = `<sub>${out}</sub>`;
    if (st.u) out = `<u>${out}</u>`;
    if (st.s) out = `<s>${out}</s>`;
    if (st.i) out = `<em>${out}</em>`;
    if (st.b) out = `<strong>${out}</strong>`;
    return out;
  };

  const walkInline = async (n: Node): Promise<string> => {
    if (n.nodeType === 3) return esc(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as Element;
    const ln = el.localName;
    if (ln === "s") return " ".repeat(Math.max(1, Math.min(200, +(el.getAttribute("text:c") || 1))));
    if (ln === "tab") return "\t";
    if (ln === "line-break") return "<br>";
    if (ln === "page-number") return `<span data-field="page">${esc(el.textContent ?? "1")}</span>`;
    if (ln === "page-count") return `<span data-field="numpages">${esc(el.textContent ?? "1")}</span>`;
    if (ln === "date") return `<span data-field="date">${esc(el.textContent ?? "")}</span>`;
    if (ln === "time") return `<span data-field="time">${esc(el.textContent ?? "")}</span>`;
    if (ln === "title") return `<span data-field="title">${esc(el.textContent ?? "")}</span>`;
    if (ln === "author-name") return `<span data-field="author">${esc(el.textContent ?? "")}</span>`;
    if (ln === "subject") return `<span data-field="subject">${esc(el.textContent ?? "")}</span>`;
    if (ln === "keywords") return `<span data-field="keywords">${esc(el.textContent ?? "")}</span>`;
    if (ln === "file-name") return `<span data-field="filename">${esc(el.textContent ?? "")}</span>`;
    if (ln === "bookmark" || ln === "bookmark-start") {
      const bmName = el.getAttribute("text:name") || "";
      const bid = safeBookmarkId(bmName);
      return bid ? `<a id="${escA(bid)}" data-bm="${escA(bmName)}"></a>` : "";
    }
    if (ln === "note") {
      const bodyEl = Array.from(el.children).find((c) => c.localName === "note-body");
      const citeEl = Array.from(el.children).find((c) => c.localName === "note-citation");
      const noteTxt = (bodyEl?.textContent || "").replace(/\s+/g, " ").trim();
      warnings.add("Сноски ODT преобразованы во встроенный текст в скобках.");
      return `<sup>${esc(citeEl?.textContent || "*")}</sup>${noteTxt ? ` <span>[${esc(noteTxt)}]</span>` : ""}`;
    }
    if (ln === "annotation") {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      warnings.add("Примечания (annotations) ODT вставлены как встроенный текст.");
      return txt ? ` <span>[Прим.: ${esc(txt)}]</span>` : "";
    }
    if (ln === "frame") {
      const imgEl = Array.from(el.children).find((c) => c.localName === "image");
      const objEl = Array.from(el.children).find((c) => c.localName === "object");
      const tbEl = Array.from(el.children).find((c) => c.localName === "text-box");
      if (imgEl) {
        const href = imgEl.getAttribute("xlink:href") || "";
        const dataUrl = await loadZipImageDataUrl(href);
        if (dataUrl) {
          const w = el.getAttribute("svg:width");
          const h = el.getAttribute("svg:height");
          const css: string[] = ["max-width:100%"];
          if (w) css.push(`width:${escA(w)}`);
          if (h) css.push(`height:${escA(h)}`);
          return `<img src="${dataUrl}" alt="" style="${css.join(";")}">`;
        }
        warnings.add("Не удалось прочитать одно из встроенных изображений ODT.");
        return "[Изображение]";
      }
      if (objEl) {
        const href = objEl.getAttribute("xlink:href") || "";
        const obj = await loadZipObjectText(href);
        if (obj) {
          if (obj.isMath) warnings.add("Формулы ODT (MathML) импортированы как текстовое представление.");
          else warnings.add("Встроенный объект ODT импортирован как текстовое представление.");
          return obj.text ? `<span class="eq" data-src="${escA(obj.text)}">${esc(obj.text)}</span>` : "";
        }
        return "[Объект]";
      }
      if (tbEl) {
        const tbBlocks = (await Promise.all(Array.from(tbEl.children).map(walkBlock))).join("");
        return `<div style="border:1px solid #bbb;padding:6px 8px;margin:4px 0">${tbBlocks}</div>`;
      }
      return "";
    }
    if (ln === "math") {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      warnings.add("Встроенные формулы MathML импортированы как текстовое представление.");
      return txt ? `<span class="eq" data-src="${escA(txt)}">${esc(txt)}</span>` : "";
    }
    const inner = (await Promise.all(Array.from(el.childNodes).map(walkInline))).join("");
    if (ln === "span") {
      return applyTextStyle(inner, resolveStyle(el.getAttribute("text:style-name")));
    }
    if (ln === "a") {
      const href = safeConverterHref(el.getAttribute("xlink:href") || "");
      return href ? `<a href="${escA(href)}">${inner || esc(href)}</a>` : inner;
    }
    return inner;
  };

  const walkTableRow = async (tr: Element, isHeader: boolean): Promise<string> => {
    const tag = isHeader ? "th" : "td";
    const cells: string[] = [];
    for (const child of Array.from(tr.children)) {
      if (child.localName === "covered-table-cell") continue;
      if (child.localName !== "table-cell") continue;
      const repeat = Math.max(1, Math.min(64, parseInt(child.getAttribute("table:number-columns-repeated") || "1", 10) || 1));
      const cs = Math.max(1, parseInt(child.getAttribute("table:number-columns-spanned") || "1", 10) || 1);
      const rs = Math.max(1, parseInt(child.getAttribute("table:number-rows-spanned") || "1", 10) || 1);
      const st = resolveStyle(child.getAttribute("table:style-name"));
      const content = (await Promise.all(Array.from(child.children).map(walkBlock))).join("") || "<br>";
      // Skip trailing huge empty repeats
      if (repeat > 8 && content === "<br>") continue;
      const attrs: string[] = [];
      if (cs > 1) attrs.push(`colspan="${cs}"`);
      if (rs > 1) attrs.push(`rowspan="${rs}"`);
      if (st.cellBg) attrs.push(`style="background-color:${escA(st.cellBg)}"`);
      const cellHtml = `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>${content}</${tag}>`;
      for (let k = 0; k < repeat; k++) cells.push(cellHtml);
    }
    return cells.length ? `<tr>${cells.join("")}</tr>` : "";
  };

  const walkBlock = async (el: Element): Promise<string> => {
    const ln = el.localName;
    if (ln === "h") {
      const lvl = Math.min(6, Math.max(1, +(el.getAttribute("text:outline-level") || 1)));
      const st = resolveStyle(el.getAttribute("text:style-name"));
      const pre = st.breakBefore ? '<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>' : "";
      const post = st.breakAfter ? '<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>' : "";
      const al = st.align ? ` style="text-align:${st.align}"` : "";
      const inner = (await Promise.all(Array.from(el.childNodes).map(walkInline))).join("");
      return `${pre}<h${lvl}${al}>${applyTextStyle(inner, st)}</h${lvl}>${post}`;
    }
    if (ln === "p") {
      const st = resolveStyle(el.getAttribute("text:style-name"));
      const pre = st.breakBefore ? '<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>' : "";
      const post = st.breakAfter ? '<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>' : "";
      const al = st.align ? ` style="text-align:${st.align}"` : "";
      const inner = (await Promise.all(Array.from(el.childNodes).map(walkInline))).join("") || "<br>";
      return `${pre}<p${al}>${inner}</p>${post}`;
    }
    if (ln === "list") {
      const ordered = !!listOrdered[el.getAttribute("text:style-name") || ""];
      const tag = ordered ? "ol" : "ul";
      const items: string[] = [];
      for (const li of Array.from(el.children)) {
        if (li.localName !== "list-item") continue;
        const parts: string[] = [];
        for (const c of Array.from(li.children)) {
          if (c.localName === "p") parts.push((await Promise.all(Array.from(c.childNodes).map(walkInline))).join(""));
          else parts.push(await walkBlock(c));
        }
        items.push(`<li>${parts.join("")}</li>`);
      }
      return `<${tag}>${items.join("")}</${tag}>`;
    }
    if (ln === "table") {
      const headRows: string[] = [];
      const bodyRows: string[] = [];
      for (const ch of Array.from(el.children)) {
        if (ch.localName === "table-header-rows") {
          for (const tr of Array.from(ch.children)) {
            if (tr.localName === "table-row") headRows.push(await walkTableRow(tr, true));
          }
        } else if (ch.localName === "table-row") {
          const rep = Math.max(1, Math.min(200, parseInt(ch.getAttribute("table:number-rows-repeated") || "1", 10) || 1));
          const rHtml = await walkTableRow(ch, false);
          if (rep > 10 && !rHtml.replace(/<[^>]+>/g, "").trim()) continue;
          for (let k = 0; k < rep; k++) bodyRows.push(rHtml);
        }
      }
      return `<table>${headRows.length ? `<thead>${headRows.join("")}</thead>` : ""}<tbody>${bodyRows.join("")}</tbody></table>`;
    }
    if (ln === "section") {
      return (await Promise.all(Array.from(el.children).map(walkBlock))).join("");
    }
    return "";
  };

  const textRoot = Array.from(doc.getElementsByTagName("*")).find((el) => el.localName === "text");
  const html = textRoot ? (await Promise.all(Array.from(textRoot.children).map(walkBlock))).join("") : "<p><br></p>";
  let title: string | undefined;
  const metaXml = await zip.file("meta.xml")?.async("string");
  if (metaXml) {
    const md = parser.parseFromString(metaXml, "application/xml");
    title = Array.from(md.getElementsByTagName("*")).find((el) => el.localName === "title")?.textContent || undefined;
  }
  return { html: html || "<p><br></p>", title, ...(warnings.size ? { warnings: Array.from(warnings) } : {}) };
}

/* ==================== DOC / WPS / WPT DETECTION & FALLBACK IMPORT ==================== */
export type BinaryDocFormat = "ooxml" | "rtf" | "html" | "ole2" | "unknown";

export function detectBinaryDocFormat(buf: ArrayBuffer): BinaryDocFormat {
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return "ooxml";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 && bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1
  ) {
    return "ole2";
  }
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 256)).trimStart();
  if (head.startsWith("{\\rtf")) return "rtf";
  if (/^<(?:!doctype|html|head|meta|body|xml)/i.test(head) || /<html\b/i.test(head)) return "html";
  return "unknown";
}

function isReadableCharCode(c: number): boolean {
  return (
    (c >= 0x20 && c <= 0x7e) ||
    (c >= 0x0400 && c <= 0x04ff) ||
    c === 0x00a0 || c === 0x00ab || c === 0x00bb ||
    c === 0x2013 || c === 0x2014 || c === 0x2018 || c === 0x2019 ||
    c === 0x201c || c === 0x201d || c === 0x2022 || c === 0x2026 || c === 0x2116 ||
    c === 0x000a || c === 0x000d || c === 0x0009
  );
}

const OLE_NOISE_RE = /^(Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|CompObj|Data|1Table|0Table|ObjectPool|MsoDataStore|Normal\.dot|Microsoft|Times New Roman|Calibri|Arial|Courier New|Symbol|Wingdings|Cambria|Segoe|WPS Writer|Kingsoft)/i;

export function docBufferToHtmlWithMeta(buf: ArrayBuffer): { html: string; kind: Exclude<BinaryDocFormat, "ooxml">; warnings: string[] } {
  const bytes = new Uint8Array(buf);
  const fmt = detectBinaryDocFormat(buf);
  if (fmt === "rtf") {
    const r = rtfToHtmlWithMeta(new TextDecoder("latin1").decode(bytes));
    return { html: r.html, kind: "rtf", warnings: r.warnings };
  }
  if (fmt === "html") {
    const sniff = new TextDecoder("latin1").decode(bytes.slice(0, 512));
    const isWin1251 = /charset\s*=\s*["']?windows-1251/i.test(sniff);
    const html = new TextDecoder(isWin1251 ? "windows-1251" : "utf-8").decode(bytes);
    return { html, kind: "html", warnings: [] };
  }
  // Best-effort readable run extraction from legacy OLE2 binary .doc / .wps / .wpt:
  // Scan UTF-16LE runs first (preserves Cyrillic & Unicode text stored by Word/WPS), then ASCII fallback.
  const utf16Runs: string[] = [];
  let uBuf = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (isReadableCharCode(code)) {
      uBuf += String.fromCharCode(code);
    } else {
      const t = uBuf.trim();
      if (t.length >= 10 && /[A-Za-z\u0400-\u04FF]{3,}/.test(t) && !OLE_NOISE_RE.test(t)) utf16Runs.push(t);
      uBuf = "";
    }
  }
  if (uBuf.trim().length >= 10 && !OLE_NOISE_RE.test(uBuf.trim())) utf16Runs.push(uBuf.trim());

  const warnings = [
    "Файл использует устаревший бинарный формат OLE2 (.doc / .wps / .wpt). Выполнено резервное извлечение текста; форматирование, таблицы, изображения и объекты «Вставки» могли быть утрачены. Для полного сохранения пересохраните документ в .docx или .odt.",
  ];

  if (utf16Runs.length) {
    const paras = utf16Runs.flatMap((r) => r.split(/\r?\n+/)).map((l) => l.trim()).filter(Boolean);
    return { html: paras.map((l) => `<p>${esc(l)}</p>`).join(""), kind: "ole2", warnings };
  }

  const asciiRuns: string[] = [];
  let cur = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b < 127) || b === 10 || b === 13) cur += String.fromCharCode(b);
    else {
      const t = cur.trim();
      if (t.length >= 8 && !OLE_NOISE_RE.test(t)) asciiRuns.push(t);
      cur = "";
    }
  }
  if (cur.trim().length >= 8 && !OLE_NOISE_RE.test(cur.trim())) asciiRuns.push(cur.trim());
  const html = asciiRuns.length
    ? asciiRuns.map((l) => `<p>${esc(l)}</p>`).join("")
    : "<p>Не удалось извлечь текст из бинарного файла .doc/.wps. Сохраните его в формате .docx и откройте снова.</p>";
  return { html, kind: fmt === "ole2" ? "ole2" : "unknown", warnings };
}

export function docBufferToHtml(buf: ArrayBuffer): string {
  return docBufferToHtmlWithMeta(buf).html;
}

/* ==================== LIGHTWEIGHT PDF TEXT EXTRACTOR ==================== */
export function pdfBufferToHtml(buf: ArrayBuffer): string {
  const raw = new TextDecoder("latin1").decode(new Uint8Array(buf));
  const chunks: string[] = [];
  const re = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([^\]]+)\]\s*TJ/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const rawStr = m[1] ?? (m[2] ? m[2].replace(/\(([^()]*)\)/g, "$1").replace(/-?\d+(\.\d+)?/g, " ") : "");
    const decoded = rawStr.replace(/\\n/g, "\n").replace(/\\r/g, "").replace(/\\\(/g, "(").replace(/\\\)/g, ")").replace(/\\\\/g, "\\").trim();
    if (decoded) chunks.push(decoded);
  }
  if (!chunks.length) {
    return "<p>Текст PDF не найден в открытых потоках (возможно, файл сжат или является сканом).</p>";
  }
  return chunks.join(" ").split(/\n{2,}|\r\n\r\n/).map((p) => `<p>${esc(p.trim())}</p>`).join("");
}

/* ==================== NATIVE PDF 1.4 EXPORTER ==================== */
export interface PdfExportOptions {
  title: string;
  page: PageSettings;
  props?: Partial<DocProps>;
  docLang?: string;
  range?: "all" | "current" | "custom";
  currentPage?: number;
  customRange?: string; // e.g. "1-3,5"
  bookmarks?: boolean;
  tagged?: boolean;
  pageNumbers?: boolean;
}

function parsePageRange(spec: string, total: number): number[] {
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!m) continue;
    const a = Math.max(1, Math.min(total, +m[1]));
    const b = m[2] ? Math.max(1, Math.min(total, +m[2])) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(i);
  }
  return out.size ? Array.from(out).sort((a, b) => a - b) : Array.from({ length: total }, (_, i) => i + 1);
}

// Convert UTF-16 string to PDF Hex UTF-16BE string so Cyrillic & Unicode render safely!
function pdfUtf16Hex(s: string): string {
  let out = "FEFF";
  for (let i = 0; i < s.length; i++) out += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  return `<${out}>`;
}

const pdfEnc = new TextEncoder();
const asciiBytes = (s: string) => pdfEnc.encode(s);

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function assemblePdfBinary(objs: Uint8Array[], catalogId: number, infoId: number): Blob {
  const chunks: Uint8Array[] = [];
  let pos = 0;
  const push = (b: Uint8Array) => { chunks.push(b); pos += b.length; };
  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
  const offsets: number[] = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(pos);
    push(asciiBytes(`${i + 1} 0 obj\n`));
    push(objs[i]);
    push(asciiBytes("\nendobj\n"));
  }
  const xrefPos = pos;
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  push(asciiBytes(xref));
  return new Blob([concatBytes(chunks) as BlobPart], { type: "application/pdf" });
}

function normalizePdfLang(lang?: string): string {
  const l = (lang || "ru-RU").replace(/[^A-Za-z0-9-]/g, "");
  return l || "en-US";
}

function dataUrlToBytes(url: string): Uint8Array {
  const idx = url.indexOf(",");
  const b64 = idx >= 0 ? url.slice(idx + 1) : url;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

export function shadeHex(hex: string, k: number): string {
  const s = (hex || "").trim();
  const m6 = /^#?([0-9a-f]{6})$/i.exec(s);
  const m3 = /^#?([0-9a-f]{3})$/i.exec(s);
  const mr = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
  let r: number, g: number, b: number;
  if (m6) { const n = parseInt(m6[1], 16); r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255; }
  else if (m3) { const h = m3[1]; r = parseInt(h[0] + h[0], 16); g = parseInt(h[1] + h[1], 16); b = parseInt(h[2] + h[2], 16); }
  else if (mr) { r = +mr[1]; g = +mr[2]; b = +mr[3]; }
  else return hex || "#4472c4";
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.16 && k < 1) {
    const lift = Math.max(0.1, Math.min(0.32, (k - 0.5) * 0.6));
    const c = [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v + (255 - v) * lift))));
    return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  const c = [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/** Exact 3x3 rotation matrix R = Rx(rx) * Ry(ry) * Rz(rz) matching CSS rotateX(rx) rotateY(ry) rotateZ(rz). */
function rotMatrix3D(rxDeg: number, ryDeg: number, rzDeg: number): [number, number, number, number, number, number, number, number, number] {
  const rx = (rxDeg * Math.PI) / 180, ry = (ryDeg * Math.PI) / 180, rz = (rzDeg * Math.PI) / 180;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // Rx * Ry:
  // [ cy,       0,     sy    ]
  // [ sx*sy,    cx,   -sx*cy ]
  // [ -cx*sy,   sx,    cx*cy ]
  // (Rx * Ry) * Rz:
  return [
    cy * cz,             -cy * sz,             sy,
    sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy,
    -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz,  cx * cy,
  ];
}

/** Projects an .aw-shape (including exact 3D rotation, extrusion depth, bevel, shadow, outer 2D rot, flip, and styled text) into a flat pure SVG so PDF export never drops CSS preserve-3d layers. */
function renderShapeToFlatSvg(el: HTMLElement): { url: string; w: number; h: number } | null {
  try {
    const p = readShape(el);
    if (p.group) return null;
    const d3 = p.d3;
    const rx = d3?.rx ?? 0, ry = d3?.ry ?? 0, rz = d3?.rz ?? 0;
    const depth = d3 ? Math.max(0, Math.min(60, d3.depth || 0)) : 0;
    const bevel = d3 ? Math.max(0, Math.min(18, d3.bevel || 0)) : 0;
    const w = Math.max(1, Math.round(p.w));
    const h = Math.max(1, Math.round(p.h));
    const hw = w / 2, hh = h / 2;
    const R = d3 ? rotMatrix3D(rx, ry, rz) : rotMatrix3D(0, 0, 0);
    // Optional perspective factor along depth so perspective shapes match preview depth cue
    const fov = d3 && d3.persp > 0 ? Math.min(120, Math.max(5, d3.persp)) : 0;
    const focal = fov > 0 ? Math.max(220, Math.min(2600, (Math.max(w, h, 180) * 1.1) / Math.tan((fov * Math.PI) / 360))) : 0;
    const outerRad = (p.rot * Math.PI) / 180;
    const oCos = Math.cos(outerRad), oSin = Math.sin(outerRad);
    const projCorner = (lx: number, ly: number, lz: number): [number, number] => {
      const fx = p.flipH ? -lx : lx;
      const fy = p.flipV ? -ly : ly;
      const x1 = R[0] * fx + R[1] * fy + R[2] * lz;
      const y1 = R[3] * fx + R[4] * fy + R[5] * lz;
      const z1 = R[6] * fx + R[7] * fy + R[8] * lz;
      const sc = focal > 0 ? focal / Math.max(80, focal - z1) : 1;
      const px = x1 * sc, py = y1 * sc;
      return [px * oCos - py * oSin, px * oSin + py * oCos];
    };
    // Exact bounding box across all 8 corners of the extruded 3D box
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const lx of [-hw, hw]) {
      for (const ly of [-hh, hh]) {
        for (const lz of [0, -depth]) {
          const [cxp, cyp] = projCorner(lx, ly, lz);
          if (cxp < minX) minX = cxp;
          if (cxp > maxX) maxX = cxp;
          if (cyp < minY) minY = cyp;
          if (cyp > maxY) maxY = cyp;
        }
      }
    }
    const margin = Math.ceil(Math.max(10, bevel + (p.shadow ? 12 : 4) + p.lw * 2));
    const halfW = Math.ceil(Math.max(Math.abs(minX), Math.abs(maxX), hw)) + margin;
    const halfH = Math.ceil(Math.max(Math.abs(minY), Math.abs(maxY), hh)) + margin;
    const W = halfW * 2;
    const H = halfH * 2;
    const cx = halfW, cy = halfH;

    // Exact 2x2 face projection matrix (with local flip applied BEFORE 3D rotation)
    const sxFlip = p.flipH ? -1 : 1;
    const syFlip = p.flipV ? -1 : 1;
    const ma = R[0] * sxFlip;
    const mb = R[3] * sxFlip;
    const mc = R[1] * syFlip;
    const md = R[4] * syFlip;
    // Screen-space extrusion vector for local -Z axis (per 1px of depth)
    const exDx = -R[2];
    const exDy = -R[5];
    const exLen = Math.hypot(exDx, exDy);
    // Keep slight visual edge when viewing perfectly head-on with depth > 0
    const stepX = exLen < 0.04 && depth > 0 ? 0.35 : exDx;
    const stepY = exLen < 0.04 && depth > 0 ? 0.65 : exDy;
    const frontFacing = R[8] >= 0;

    const innerBody = (fill: string, line: string) =>
      shapeSVG({ prst: p.prst, w, h, fill, line, lw: p.lw, dash: p.dash, head: p.head, tail: p.tail, opacity: p.opacity, pts: p.pts })
        .replace(/^<svg[^>]*>/i, "")
        .replace(/<\/svg>\s*$/i, "");

    const layers: string[] = [];
    const totalLayers = d3 && depth > 0 ? Math.min(30, Math.max(1, Math.round(depth / 1.5))) : 0;
    const stepDepth = totalLayers > 0 ? depth / totalLayers : 0;
    const faceMat = (tx: number, ty: number, sc = 1) =>
      `matrix(${+(ma * sc).toFixed(4)} ${+(mb * sc).toFixed(4)} ${+(mc * sc).toFixed(4)} ${+(md * sc).toFixed(4)} ${+tx.toFixed(2)} ${+ty.toFixed(2)}) translate(${-hw} ${-hh})`;

    const pushLayer = (i: number) => {
      const zOff = -i * stepDepth;
      const sc = focal > 0 ? focal / Math.max(80, focal - zOff * R[8]) : 1;
      const lx = i * stepDepth * stepX * sc;
      const ly = i * stepDepth * stepY * sc;
      const k = 0.68 + (1 - i / Math.max(1, totalLayers)) * 0.2;
      const sf = p.fill === "none" ? "none" : shadeHex(p.fill, k);
      const sl = p.fill !== "none" ? sf : p.line === "none" ? "none" : shadeHex(p.line, Math.max(0.68, k));
      layers.push(`<g transform="${faceMat(lx, ly, sc)}">${innerBody(sf, sl)}</g>`);
    };

    const frontBev = bevel > 0 && p.fill !== "none"
      ? shapeBevelSVG({ prst: p.prst, w, h, bevel, mat: d3?.mat, light: d3?.light, inner: true })
      : "";

    const stEl = el.querySelector(":scope > .aw-st") as HTMLElement | null;
    const rawParas = stEl ? Array.from(stEl.querySelectorAll("p")).map((n) => (n.textContent || "").trim()) : [];
    const lines = rawParas.length ? rawParas.filter(Boolean) : ((stEl?.textContent || "").trim() ? (stEl!.textContent || "").trim().split(/\r?\n/) : []);
    let textSvg = "";
    if (lines.length) {
      const cs = stEl && typeof window !== "undefined" ? (() => { try { return window.getComputedStyle(stEl); } catch { return null; } })() : null;
      const fontSize = parseFloat(stEl?.style?.fontSize || cs?.fontSize || "") || 14;
      const fontFamily = (stEl?.style?.fontFamily || cs?.fontFamily || "Segoe UI,Aptos,Arial,sans-serif").replace(/"/g, "'");
      const fontWeight = stEl?.style?.fontWeight || cs?.fontWeight || "400";
      const fontStyle = stEl?.style?.fontStyle || cs?.fontStyle || "normal";
      const align = stEl?.style?.textAlign || cs?.textAlign || "center";
      const txtAnchor = align === "left" || align === "start" ? "start" : align === "right" || align === "end" ? "end" : "middle";
      const txPos = txtAnchor === "start" ? 10 : txtAnchor === "end" ? w - 10 : hw;
      const txtColor = p.tx || p.fill === "none" ? "#111111" : (() => {
        const m = /^#?([0-9a-f]{6})$/i.exec(p.fill);
        if (!m) return "#111111";
        const n = parseInt(m[1], 16);
        const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
        return lum > 150 ? "#111111" : "#ffffff";
      })();
      const lh = fontSize * 1.24;
      const y0 = hh - ((lines.length - 1) * lh) / 2 + fontSize * 0.34;
      const tspans = lines.map((ln, idx) => `<tspan x="${+txPos.toFixed(1)}" y="${+(y0 + idx * lh).toFixed(1)}">${esc(ln)}</tspan>`).join("");
      // Undo horizontal/vertical flip on text so labels remain readable inside flipped shapes
      const txFlip = p.flipH || p.flipV ? ` transform="translate(${hw} ${hh}) scale(${p.flipH ? -1 : 1} ${p.flipV ? -1 : 1}) translate(${-hw} ${-hh})"` : "";
      textSvg = `<text${txFlip} font-family="${escA(fontFamily)}" font-size="${+fontSize.toFixed(1)}" font-weight="${escA(fontWeight)}" font-style="${escA(fontStyle)}" text-anchor="${txtAnchor}" fill="${escA(txtColor)}">${tspans}</text>`;
    }

    const frontFace = `<g transform="${faceMat(0, 0, 1)}">${innerBody(p.fill, p.line)}${frontBev}${textSvg}</g>`;
    let stack = "";
    if (frontFacing) {
      for (let i = totalLayers; i >= 1; i--) pushLayer(i);
      stack = layers.join("") + frontFace;
    } else {
      stack = frontFace;
      for (let i = 1; i <= totalLayers; i++) pushLayer(i);
      stack += layers.join("");
    }
    const outerTf = `translate(${cx} ${cy})${p.rot ? ` rotate(${+p.rot.toFixed(2)})` : ""}`;
    const defs = p.shadow ? `<defs><filter id="sh" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.5" result="b"/><feOffset in="b" dx="3" dy="4" result="o"/><feFlood flood-color="#000" flood-opacity=".38" result="c"/><feComposite in="c" in2="o" operator="in" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` : "";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}<g${p.shadow ? ' filter="url(#sh)"' : ""} transform="${outerTf}">${stack}</g></svg>`;
    const b64 = utf8ToBase64(svg);
    return { url: `data:image/svg+xml;base64,${b64}`, w: W, h: H };
  } catch {
    return null;
  }
}

function svgToDataUrl(svg: SVGElement, fallbackW: number, fallbackH: number): { url: string; w: number; h: number; padX: number; padY: number } {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll(".sa-sel").forEach((n) => n.remove());
  if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  if (!clone.getAttribute("xmlns:xlink")) clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  const vbRaw = (clone.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const rect = svg.getBoundingClientRect();
  const attrW = parseFloat(clone.getAttribute("width") || "") || 0;
  const attrH = parseFloat(clone.getAttribute("height") || "") || 0;
  const w = Math.max(1, Math.round(rect.width || attrW || (vbRaw.length === 4 ? vbRaw[2] : fallbackW)));
  const h = Math.max(1, Math.round(rect.height || attrH || (vbRaw.length === 4 ? vbRaw[3] : fallbackH)));
  const xmlRaw = new XMLSerializer().serializeToString(clone);
  let pad = 0;
  const vx = vbRaw.length === 4 ? vbRaw[0] : 0;
  const vy = vbRaw.length === 4 ? vbRaw[1] : 0;
  const vw = vbRaw.length === 4 ? vbRaw[2] : w;
  const vh = vbRaw.length === 4 ? vbRaw[3] : h;
  if (/skewX\(-9\)/.test(xmlRaw)) {
    pad = Math.max(28, Math.ceil(vh * 0.18 + vw * 0.08));
  } else if (/rotate\(-2\.5/.test(xmlRaw)) {
    pad = Math.max(24, Math.ceil(Math.hypot(vw, vh) * 0.03 + 14));
  } else if (clone.getAttribute("overflow") === "visible" || clone.classList.contains("sa-svg")) {
    pad = 22;
  }
  const padX = pad > 0 ? pad * (w / Math.max(1, vw)) : 0;
  const padY = pad > 0 ? pad * (h / Math.max(1, vh)) : 0;
  if (pad > 0) clone.setAttribute("viewBox", `${vx - pad} ${vy - pad} ${vw + pad * 2} ${vh + pad * 2}`);
  clone.setAttribute("width", String(w + padX * 2));
  clone.setAttribute("height", String(h + padY * 2));
  const xml = new XMLSerializer().serializeToString(clone);
  const b64 = utf8ToBase64(xml);
  return { url: `data:image/svg+xml;base64,${b64}`, w: w + padX * 2, h: h + padY * 2, padX, padY };
}

function inlineComputedStyles(src: Element, dst: Element) {
  if (!(src instanceof HTMLElement || src instanceof SVGElement) || !(dst instanceof HTMLElement || dst instanceof SVGElement)) return;
  const cs = window.getComputedStyle(src);
  if (src instanceof HTMLElement && dst instanceof HTMLElement) {
    const keep = [
      "color", "backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition", "backgroundRepeat",
      "backgroundClip", "webkitBackgroundClip", "webkitTextFillColor", "webkitTextStroke", "textShadow", "clipPath",
      "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariant",
      "textDecoration", "textAlign", "textIndent", "textTransform", "lineHeight", "letterSpacing",
      "whiteSpace", "wordBreak", "display", "position", "top", "right", "bottom", "left", "zIndex",
      "width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight", "boxSizing",
      "marginTop", "marginRight", "marginBottom", "marginLeft",
      "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
      "borderTop", "borderRight", "borderBottom", "borderLeft", "borderCollapse", "borderSpacing", "borderRadius",
      "verticalAlign", "opacity", "overflow", "boxShadow", "filter", "transform", "transformOrigin",
      "transformStyle", "perspective", "perspectiveOrigin", "backfaceVisibility",
      "columnCount", "columnGap", "columnRule", "listStyleType", "listStylePosition", "direction",
      "flexDirection", "justifyContent", "alignItems", "gap", "float",
    ] as const;
    let css = "";
    for (const p of keep) {
      const val = cs[p as keyof CSSStyleDeclaration] as string;
      if (val && val !== "initial" && val !== "normal" && val !== "none" && !(p.startsWith("margin") && val === "0px") && !(p.startsWith("padding") && val === "0px")) {
        const kebab = p.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()).replace(/^webkit-/, "-webkit-");
        css += `${kebab}:${val};`;
      } else if (p === "display" || p === "position" || p === "boxSizing" || p === "color" || p === "backgroundColor" || p === "fontFamily" || p === "fontSize" || p === "lineHeight" || p === "textAlign") {
        const kebab = p.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
        if (val) css += `${kebab}:${val};`;
      }
    }
    if (css) dst.setAttribute("style", css);
  }
  const sKids = src.children;
  const dKids = dst.children;
  for (let i = 0; i < Math.min(sKids.length, dKids.length); i++) {
    inlineComputedStyles(sKids[i], dKids[i]);
  }
}

async function renderPageElToJpeg(
  pageEl: HTMLElement,
  pageIdx: number,
  pageWpx: number,
  pageHpx: number,
  scale: number,
): Promise<{ jpeg: Uint8Array; pxW: number; pxH: number } | null> {
  try {
    const clone = pageEl.cloneNode(true) as HTMLElement;
    // Inline computed styles BEFORE removing overlay nodes so child indices match pageEl 1:1
    inlineComputedStyles(pageEl, clone);
    clone.querySelectorAll(".fm-layer, .no-print, .sa-toolbar, .shape-handles, .resize-handle, .sa-sel").forEach((n) => n.remove());
    clone.querySelectorAll(".sel").forEach((n) => n.classList.remove("sel"));
    // Replace non-data image sources with inline data URLs if possible (avoid tainting)
    clone.querySelectorAll("img").forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (/^https?:/i.test(src) && !src.startsWith(window.location.origin)) {
        img.removeAttribute("src");
      }
    });
    // Replace SmartArt nodes with clean standalone export-mode SVG images (no .sa-sel, no placeholders, no nested-SVG-in-foreignObject quirks)
    clone.querySelectorAll<HTMLElement>(".smartart[data-sa]").forEach((saEl) => {
      const m = readSA(saEl);
      if (!m) return;
      try {
        const cleanSvg = saToSVG(resolveSA(m, { exportMode: true }), m.uid, { selectable: false });
        const holder = document.createElement("div");
        holder.innerHTML = cleanSvg;
        const svgEl = holder.querySelector("svg");
        if (!svgEl) return;
        const boxW = parseFloat(saEl.style.width || "") || m.w;
        const boxH = parseFloat(saEl.style.height || "") || m.h;
        svgEl.setAttribute("width", String(boxW));
        svgEl.setAttribute("height", String(boxH));
        const { url, w, h, padX, padY } = svgToDataUrl(svgEl, boxW, boxH);
        saEl.innerHTML = `<img src="${url}" width="${w}" height="${h}" style="position:absolute;left:${-padX}px;top:${-padY}px;width:${w}px;height:${h}px;max-width:none;pointer-events:none;"/>`;
        saEl.style.overflow = "visible";
        saEl.style.outline = "none";
      } catch { /* keep cleaned DOM SVG fallback (with .sa-sel already removed) */ }
    });
    // Replace CSS preserve-3d shapes with flat projected SVGs so SVG foreignObject never collapses 3D layers
    clone.querySelectorAll<HTMLElement>(".aw-shape[data-d3]").forEach((shEl) => {
      const flat = renderShapeToFlatSvg(shEl);
      if (!flat) return;
      const p = readShape(shEl);
      const padX = (flat.w - p.w) / 2;
      const padY = (flat.h - p.h) / 2;
      shEl.innerHTML = `<img src="${flat.url}" width="${flat.w}" height="${flat.h}" style="position:absolute;left:${-padX}px;top:${-padY}px;width:${flat.w}px;height:${flat.h}px;max-width:none;pointer-events:none;"/>`;
      shEl.style.overflow = "visible";
      shEl.style.transform = "none";
      shEl.style.filter = "none";
      shEl.style.perspective = "none";
    });
    // Ensure remaining SVGs carry explicit xmlns and xmlns:xlink
    clone.querySelectorAll("svg").forEach((s) => {
      if (!s.getAttribute("xmlns")) s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      if (!s.getAttribute("xmlns:xlink")) s.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    });

    const bgColor = window.getComputedStyle(pageEl).backgroundColor || "#ffffff";
    const wrapper = document.createElement("div");
    wrapper.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
    wrapper.style.cssText = `width:${pageWpx}px;height:${pageHpx}px;overflow:hidden;position:relative;background:${bgColor};margin:0;padding:0;`;

    clone.style.position = "absolute";
    clone.style.left = "0px";
    clone.style.top = `${-pageIdx * pageHpx}px`;
    clone.style.width = `${pageWpx}px`;
    clone.style.border = "none";
    clone.style.boxShadow = "none";
    clone.style.transform = "none";
    clone.style.margin = "0";
    wrapper.appendChild(clone);

    const xml = new XMLSerializer().serializeToString(wrapper);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWpx}" height="${pageHpx}" viewBox="0 0 ${pageWpx} ${pageHpx}"><foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`;
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const img = await loadImg(svgUrl);

    const pxW = Math.round(pageWpx * scale);
    const pxH = Math.round(pageHpx * scale);
    const canvas = document.createElement("canvas");
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, pxW, pxH);
    ctx.drawImage(img, 0, 0, pxW, pxH);
    // Triggers SecurityError immediately if canvas was tainted
    const jpegUrl = canvas.toDataURL("image/jpeg", 0.92);
    return { jpeg: dataUrlToBytes(jpegUrl), pxW, pxH };
  } catch {
    return null;
  }
}

/** Structured Canvas 2D renderer supporting full Unicode (Cyrillic/CJK/Arabic), tables, SmartArt SVGs, charts, shapes & images. */
async function renderHtmlPagesToJpeg(
  html: string,
  opts: PdfExportOptions,
  keepNums: number[],
): Promise<{ pages: { pageNo: number; jpeg: Uint8Array; pxW: number; pxH: number }[]; totalPages: number; headings: { pageNo: number; title: string; lvl: number }[] }> {
  const [wCm, hCm] = pageCmOf(opts.page);
  const pxPerCm = 37.7953;
  const pageWpx = Math.round(opts.page.landscape ? hCm * pxPerCm : wCm * pxPerCm);
  const pageHpx = Math.round(opts.page.landscape ? wCm * pxPerCm : hCm * pxPerCm);
  const scale = 2;
  const ml = opts.page.margins.l * pxPerCm;
  const mr = opts.page.margins.r * pxPerCm;
  const mt = opts.page.margins.t * pxPerCm;
  const mb = opts.page.margins.b * pxPerCm;
  const usableW = Math.max(180, pageWpx - ml - mr);

  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  type Op =
    | { k: "text"; text: string; size: number; bold: boolean; italic: boolean; color: string; align: CanvasTextAlign; xOff: number; h: number; headingLvl?: number }
    | { k: "gap"; h: number }
    | { k: "img"; img: HTMLImageElement; w: number; h: number; align: CanvasTextAlign }
    | { k: "tableRow"; cells: string[]; colW: number[]; header: boolean; h: number; fontPx: number }
    | { k: "break" };

  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d")!;
  const fontStr = (size: number, bold: boolean, italic: boolean) => `${italic ? "italic " : ""}${bold ? "700 " : "400 "}${size}px "Segoe UI", Aptos, Calibri, Arial, sans-serif`;

  const wrapCanvas = (text: string, size: number, bold: boolean, italic: boolean, maxW: number): string[] => {
    mctx.font = fontStr(size, bold, italic);
    const words = text.replace(/\s+/g, " ").trim().split(" ");
    const out: string[] = [];
    let cur = "";
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (mctx.measureText(cand).width > maxW && cur) {
        out.push(cur);
        cur = w;
      } else cur = cand;
    }
    if (cur) out.push(cur);
    return out.length ? out : [""];
  };

  const ops: Op[] = [];
  const collectBlock = async (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (el.classList.contains("pgbrk") || el.classList.contains("secbrk")) { ops.push({ k: "break" }); return; }
    if (el.classList.contains("smartart") || el.classList.contains("aw-chart") || el.classList.contains("aw-shape")) {
      if (el.classList.contains("aw-shape")) {
        const flat = renderShapeToFlatSvg(el as HTMLElement);
        if (flat) {
          try {
            const img = await loadImg(flat.url);
            const fitScale = Math.min(1, usableW / Math.max(1, flat.w));
            ops.push({ k: "img", img, w: flat.w * fitScale, h: flat.h * fitScale, align: "center" });
            ops.push({ k: "gap", h: 10 });
            return;
          } catch { /* fall through */ }
        }
      }
      if (el.classList.contains("smartart")) {
        const m = readSA(el as HTMLElement);
        if (m) {
          try {
            const cleanSvg = saToSVG(resolveSA(m, { exportMode: true }), m.uid, { selectable: false });
            const holder = document.createElement("div");
            holder.innerHTML = cleanSvg;
            const svgEl = holder.querySelector("svg");
            if (svgEl) {
              const { url, w, h } = svgToDataUrl(svgEl, m.w || usableW, m.h || 220);
              const img = await loadImg(url);
              const fitScale = Math.min(1, usableW / Math.max(1, w));
              ops.push({ k: "img", img, w: w * fitScale, h: h * fitScale, align: "center" });
              ops.push({ k: "gap", h: 10 });
              return;
            }
          } catch { /* fall through to DOM svg */ }
        }
      }
      const svg = el.querySelector("svg");
      if (svg) {
        try {
          const { url, w, h } = svgToDataUrl(svg, usableW, 220);
          const img = await loadImg(url);
          const fitScale = Math.min(1, usableW / Math.max(1, w));
          ops.push({ k: "img", img, w: w * fitScale, h: h * fitScale, align: "center" });
          ops.push({ k: "gap", h: 10 });
          return;
        } catch { /* fall through */ }
      }
      const imgEl = el.querySelector("img");
      if (imgEl?.getAttribute("src")) {
        try {
          const img = await loadImg(imgEl.getAttribute("src")!);
          const fitScale = Math.min(1, usableW / Math.max(1, img.naturalWidth || usableW));
          ops.push({ k: "img", img, w: (img.naturalWidth || usableW) * fitScale, h: (img.naturalHeight || 160) * fitScale, align: "center" });
          ops.push({ k: "gap", h: 10 });
          return;
        } catch { /* fall through */ }
      }
    }
    if (tag === "img" && el.getAttribute("src")) {
      try {
        const img = await loadImg(el.getAttribute("src")!);
        const ew = parseFloat((el as HTMLElement).style?.width || "") || parseFloat(el.getAttribute("width") || "") || img.naturalWidth || 200;
        const eh = parseFloat((el as HTMLElement).style?.height || "") || parseFloat(el.getAttribute("height") || "") || ((img.naturalHeight || 150) * ew) / Math.max(1, img.naturalWidth || 200);
        const fit = Math.min(1, usableW / Math.max(1, ew));
        ops.push({ k: "img", img, w: ew * fit, h: eh * fit, align: "left" });
        ops.push({ k: "gap", h: 8 });
        return;
      } catch { /* ignore */ }
    }
    if (tag === "table") {
      const trs = Array.from(el.querySelectorAll("tr"));
      if (!trs.length) return;
      const spanOf = (c: Element) => Math.max(1, parseInt(c.getAttribute("colspan") || "1", 10) || 1);
      const ncols = Math.max(1, ...trs.map((r) => Array.from(r.children).reduce((acc, c) => acc + spanOf(c), 0)));
      const unitW = usableW / ncols;
      for (const tr of trs) {
        const rowCells = Array.from(tr.children);
        const cells = rowCells.map((c) => (c.textContent || "").trim());
        const colW = rowCells.map((c) => spanOf(c) * unitW);
        const isHdr = tr.parentElement?.tagName === "THEAD" || rowCells[0]?.tagName === "TH";
        let maxLines = 1;
        for (let ci = 0; ci < cells.length; ci++) {
          maxLines = Math.max(maxLines, wrapCanvas(cells[ci], 13, isHdr, false, colW[ci] - 12).length);
        }
        ops.push({ k: "tableRow", cells, colW, header: isHdr, h: Math.max(24, maxLines * 17 + 10), fontPx: 13 });
      }
      ops.push({ k: "gap", h: 10 });
      return;
    }
    if (tag === "ul" || tag === "ol") {
      const lis = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === "li");
      lis.forEach((li, idx) => {
        const prefix = tag === "ol" ? `${idx + 1}. ` : "• ";
        const lines = wrapCanvas(prefix + (li.textContent || "").trim(), 15, false, false, usableW - 22);
        lines.forEach((ln) => ops.push({ k: "text", text: ln, size: 15, bold: false, italic: false, color: "#111111", align: "left", xOff: 18, h: 21 }));
      });
      ops.push({ k: "gap", h: 6 });
      return;
    }
    const hMatch = /^h([1-6])$/.exec(tag);
    if (hMatch) {
      const lvl = +hMatch[1];
      const sz = [26, 21, 18, 16, 15, 14][lvl - 1];
      const lines = wrapCanvas(el.textContent || "", sz, true, false, usableW);
      lines.forEach((ln, idx) => ops.push({ k: "text", text: ln, size: sz, bold: true, italic: false, color: lvl <= 3 ? "#0F4761" : "#222222", align: "left", xOff: 0, h: Math.round(sz * 1.35), headingLvl: idx === 0 ? lvl : undefined }));
      ops.push({ k: "gap", h: 6 });
      return;
    }
    // Generic block: emit embedded SVGs/images inline if mixed, otherwise text
    const nestedSvg = el.querySelector(":scope > svg, :scope > .smartart, :scope > .aw-chart, :scope > .aw-shape");
    if (nestedSvg) {
      for (const ch of Array.from(el.children)) await collectBlock(ch);
      return;
    }
    const txt = (el.textContent || "").trim();
    if (!txt) { ops.push({ k: "gap", h: 10 }); return; }
    const st = (el as HTMLElement).style;
    const align: CanvasTextAlign = st?.textAlign === "center" ? "center" : st?.textAlign === "right" ? "right" : "left";
    const bold = !!(el.querySelector("b,strong") && el.textContent === el.querySelector("b,strong")?.textContent);
    const italic = !!(el.querySelector("i,em") && el.textContent === el.querySelector("i,em")?.textContent);
    const color = st?.color || "#111111";
    const lines = wrapCanvas(txt, 15, bold, italic, usableW);
    lines.forEach((ln) => ops.push({ k: "text", text: ln, size: 15, bold, italic, color, align, xOff: 0, h: 21 }));
    ops.push({ k: "gap", h: 7 });
  };

  for (const el of Array.from(doc.body.children)) await collectBlock(el);

  const pageOps: Op[][] = [[]];
  let y = mt;
  for (const op of ops) {
    if (op.k === "break") { pageOps.push([]); y = mt; continue; }
    if (y + op.h > pageHpx - mb && pageOps[pageOps.length - 1].length > 0) {
      pageOps.push([]);
      y = mt;
    }
    pageOps[pageOps.length - 1].push(op);
    y += op.h;
  }

  const totalPages = pageOps.length;
  const activeNums = keepNums.length ? keepNums.filter((n) => n >= 1 && n <= totalPages) : Array.from({ length: totalPages }, (_, i) => i + 1);
  const headings: { pageNo: number; title: string; lvl: number }[] = [];
  const pagesOut: { pageNo: number; jpeg: Uint8Array; pxW: number; pxH: number }[] = [];

  for (const pn of activeNums) {
    const canvas = document.createElement("canvas");
    canvas.width = pageWpx * scale;
    canvas.height = pageHpx * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.fillStyle = opts.page.color && /^#/.test(opts.page.color) ? opts.page.color : "#ffffff";
    ctx.fillRect(0, 0, pageWpx, pageHpx);

    // Draw page borders (honoring pageBorderCfg.spacePt and firstOnly)
    const bCfg = opts.page.pageBorderCfg;
    if (bCfg && (!bCfg.firstOnly || pn === 1)) {
      const sp = Math.max(0, (bCfg.spacePt ?? 24) * (96 / 72));
      const bw = Math.max(1, (bCfg.widthPt ?? 1) * (96 / 72));
      ctx.save();
      ctx.strokeStyle = bCfg.color || "#333333";
      ctx.lineWidth = bw;
      if (bCfg.style === "dashed") ctx.setLineDash([bw * 4, bw * 2.5]);
      else if (bCfg.style === "dotted") ctx.setLineDash([bw, bw * 2]);
      const bx0 = sp, by0 = sp, bx1 = pageWpx - sp, by1 = pageHpx - sp;
      ctx.beginPath();
      if (bCfg.sides.t) { ctx.moveTo(bx0, by0); ctx.lineTo(bx1, by0); }
      if (bCfg.sides.r) { ctx.moveTo(bx1, by0); ctx.lineTo(bx1, by1); }
      if (bCfg.sides.b) { ctx.moveTo(bx0, by1); ctx.lineTo(bx1, by1); }
      if (bCfg.sides.l) { ctx.moveTo(bx0, by0); ctx.lineTo(bx0, by1); }
      ctx.stroke();
      ctx.restore();
    } else if (opts.page.borders && !bCfg) {
      ctx.save();
      ctx.strokeStyle = "#333333";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, pageWpx - 48, pageHpx - 48);
      ctx.restore();
    }

    // Draw text watermark in fallback Canvas 2D renderer
    const wm = opts.page.watermark;
    if (wm && wm.kind === "text" && wm.text) {
      ctx.save();
      ctx.translate(pageWpx / 2, pageHpx / 2);
      if (wm.diagonal !== false) ctx.rotate((-35 * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0.05, Math.min(1, wm.opacity ?? 0.3));
      ctx.fillStyle = wm.color || "#a0a0a0";
      const wmPx = Math.round((wm.sizePt ?? 72) * (96 / 72));
      ctx.font = `700 ${wmPx}px Calibri, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(wm.text, 0, 0);
      ctx.restore();
    }

    let cy = mt;
    for (const op of pageOps[pn - 1]) {
      if (op.k === "gap") { cy += op.h; continue; }
      if (op.k === "text") {
        ctx.font = fontStr(op.size, op.bold, op.italic);
        ctx.fillStyle = op.color;
        ctx.textAlign = op.align;
        ctx.textBaseline = "top";
        const tx = op.align === "center" ? ml + usableW / 2 : op.align === "right" ? ml + usableW : ml + op.xOff;
        ctx.fillText(op.text, tx, cy);
        if (op.headingLvl) headings.push({ pageNo: pn, title: op.text, lvl: op.headingLvl });
        cy += op.h;
      } else if (op.k === "img") {
        const ix = op.align === "center" ? ml + (usableW - op.w) / 2 : ml;
        ctx.drawImage(op.img, ix, cy, op.w, op.h);
        cy += op.h;
      } else if (op.k === "tableRow") {
        let cx = ml;
        for (let ci = 0; ci < op.colW.length; ci++) {
          const cw = op.colW[ci];
          if (op.header) {
            ctx.fillStyle = "#e8eff5";
            ctx.fillRect(cx, cy, cw, op.h);
          }
          ctx.strokeStyle = "#8a8a8a";
          ctx.lineWidth = 1;
          ctx.strokeRect(cx, cy, cw, op.h);
          const lines = wrapCanvas(op.cells[ci] ?? "", op.fontPx, op.header, false, cw - 12);
          ctx.font = fontStr(op.fontPx, op.header, false);
          ctx.fillStyle = "#111111";
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          lines.forEach((ln, li) => ctx.fillText(ln, cx + 6, cy + 5 + li * 17));
          cx += cw;
        }
        cy += op.h;
      }
    }

    if (opts.pageNumbers !== false) {
      ctx.font = fontStr(12, false, false);
      ctx.fillStyle = "#595959";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${pn} / ${totalPages}`, pageWpx / 2, pageHpx - Math.max(20, mb / 2));
    }

    const jpegUrl = canvas.toDataURL("image/jpeg", 0.92);
    pagesOut.push({ pageNo: pn, jpeg: dataUrlToBytes(jpegUrl), pxW: canvas.width, pxH: canvas.height });
  }
  return { pages: pagesOut, totalPages, headings };
}

function buildImagePagesPdf(
  rendered: { pageNo: number; jpeg: Uint8Array; pxW: number; pxH: number }[],
  pageW: number,
  pageH: number,
  opts: PdfExportOptions,
  headings: { pageNo: number; title: string; lvl: number }[],
): Blob {
  const objs: Uint8Array[] = [];
  const addObj = (b: Uint8Array | string) => { objs.push(typeof b === "string" ? asciiBytes(b) : b); return objs.length; };
  const pagesObjId = addObj("");
  const pageIds: number[] = [];
  const pageIdByNo = new Map<number, number>();

  for (const pg of rendered) {
    const imgHeader = asciiBytes(`<< /Type /XObject /Subtype /Image /Width ${pg.pxW} /Height ${pg.pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.jpeg.length} >>\nstream\n`);
    const imgId = addObj(concatBytes([imgHeader, pg.jpeg, asciiBytes("\nendstream")]));
    const stream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(`<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pid);
    pageIdByNo.set(pg.pageNo, pid);
  }
  objs[pagesObjId - 1] = asciiBytes(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);

  let outlinesRef = "";
  const outlineItems = (opts.bookmarks !== false ? headings : []).filter((h) => pageIdByNo.has(h.pageNo));
  if (outlineItems.length) {
    const outId = addObj("");
    const itemIds: number[] = outlineItems.map(() => addObj(""));
    outlineItems.forEach((it, i) => {
      const prev = i > 0 ? `/Prev ${itemIds[i - 1]} 0 R ` : "";
      const next = i < itemIds.length - 1 ? `/Next ${itemIds[i + 1]} 0 R ` : "";
      objs[itemIds[i] - 1] = asciiBytes(`<< /Title ${pdfUtf16Hex(it.title)} /Parent ${outId} 0 R ${prev}${next}/Dest [${pageIdByNo.get(it.pageNo)} 0 R /FitH ${pageH}] >>`);
    });
    objs[outId - 1] = asciiBytes(`<< /Type /Outlines /First ${itemIds[0]} 0 R /Last ${itemIds[itemIds.length - 1]} 0 R /Count ${itemIds.length} >>`);
    outlinesRef = ` /Outlines ${outId} 0 R /PageMode /UseOutlines`;
  }

  let tagRef = "";
  if (opts.tagged !== false) {
    const structId = addObj(`<< /Type /StructTreeRoot /K [] >>`);
    tagRef = ` /MarkInfo << /Marked true >> /StructTreeRoot ${structId} 0 R`;
  }
  const lang = normalizePdfLang(opts.docLang);
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R /Lang (${lang})${outlinesRef}${tagRef} >>`);
  const infoId = addObj(`<< /Title ${pdfUtf16Hex(opts.title)} /Author ${pdfUtf16Hex(opts.props?.author || "AuraWord")} /Subject ${pdfUtf16Hex(opts.props?.subject || "")} /Keywords ${pdfUtf16Hex(opts.props?.keywords || "")} /Creator ${pdfUtf16Hex("AuraWord")} /Producer ${pdfUtf16Hex("AuraWord PDF 1.4")} >>`);
  return assemblePdfBinary(objs, catalogId, infoId);
}

/** High-fidelity visual PDF 1.4 export preserving SmartArt SVGs, charts, shapes, images, tables, styles & full Unicode. */
export async function exportVisualPdf(pageEl: HTMLElement | null, html: string, opts: PdfExportOptions & { totalPages?: number }): Promise<Blob> {
  if (typeof document === "undefined") return exportNativePdf(html, opts);
  const [wCm, hCm] = pageCmOf(opts.page);
  const ptPerCm = 28.3465;
  const pxPerCm = 37.7953;
  const pageW = +(opts.page.landscape ? hCm * ptPerCm : wCm * ptPerCm).toFixed(2);
  const pageH = +(opts.page.landscape ? wCm * ptPerCm : hCm * ptPerCm).toFixed(2);
  const pageWpx = Math.round(opts.page.landscape ? hCm * pxPerCm : wCm * pxPerCm);
  const pageHpx = Math.round(opts.page.landscape ? wCm * pxPerCm : hCm * pxPerCm);

  // Extract headings for bookmarks
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const allHeadings = Array.from(doc.body.querySelectorAll("h1,h2,h3,h4,h5,h6")).map((el, i) => ({
    pageNo: 1 + Math.min(Math.max(0, (opts.totalPages ?? 1) - 1), Math.floor(i / 4)),
    title: (el.textContent || "").trim(),
    lvl: +el.tagName[1],
  })).filter((h) => h.title);

  // Primary path: pixel-exact capture of the live .page DOM (keeps SmartArt, shapes, charts, equations, headers/footers, fonts)
  if (pageEl && typeof XMLSerializer !== "undefined") {
    const totalPages = Math.max(1, opts.totalPages ?? Math.round(pageEl.scrollHeight / Math.max(1, pageHpx)));
    const keepNums = opts.range === "current"
      ? [Math.max(1, Math.min(totalPages, opts.currentPage ?? 1))]
      : opts.range === "custom" && opts.customRange
      ? parsePageRange(opts.customRange, totalPages)
      : Array.from({ length: totalPages }, (_, i) => i + 1);
    const rendered: { pageNo: number; jpeg: Uint8Array; pxW: number; pxH: number }[] = [];
    let ok = true;
    for (const pn of keepNums) {
      const r = await renderPageElToJpeg(pageEl, pn - 1, pageWpx, pageHpx, 2);
      if (!r) { ok = false; break; }
      rendered.push({ pageNo: pn, ...r });
    }
    if (ok && rendered.length) {
      return buildImagePagesPdf(rendered, pageW, pageH, opts, allHeadings);
    }
  }

  // Fallback path: structured Canvas 2D renderer with native Unicode fonts + direct SVG/image compositing
  try {
    const estTotal = Math.max(1, opts.totalPages ?? 1);
    const preKeep = opts.range === "current"
      ? [Math.max(1, Math.min(estTotal, opts.currentPage ?? 1))]
      : opts.range === "custom" && opts.customRange
      ? parsePageRange(opts.customRange, estTotal)
      : [];
    const res = await renderHtmlPagesToJpeg(html, opts, preKeep);
    if (res.pages.length) {
      return buildImagePagesPdf(res.pages, pageW, pageH, opts, res.headings);
    }
  } catch { /* fall through to Node text PDF */ }

  return exportNativePdf(html, opts);
}

// Transliterate fallback strictly for headless non-browser Type1 Helvetica export
const CYR_MAP: Record<string, string> = {
  а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"yo",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"kh",ц:"ts",ч:"ch",ш:"sh",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya",
  А:"A",Б:"B",В:"V",Г:"G",Д:"D",Е:"E",Ё:"Yo",Ж:"Zh",З:"Z",И:"I",Й:"Y",К:"K",Л:"L",М:"M",Н:"N",О:"O",П:"P",Р:"R",С:"S",Т:"T",У:"U",Ф:"F",Х:"Kh",Ц:"Ts",Ч:"Ch",Ш:"Sh",Щ:"Sch",Ъ:"",Ы:"Y",Ь:"",Э:"E",Ю:"Yu",Я:"Ya",
  "—":"-","–":"-","«":'"',"»":'"',"„":'"',"“":'"',"”":'"',"…":"...","№":"No.","\u00a0":" ","•":"*",
};
const pdfAscii = (s: string) => s.split("").map((c) => CYR_MAP[c] ?? (c.charCodeAt(0) < 128 ? c : "?")).join("").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

export function exportNativePdf(html: string, opts: PdfExportOptions): Blob {
  const [wCm, hCm] = pageCmOf(opts.page);
  const ptPerCm = 28.3465;
  const pageW = +(opts.page.landscape ? hCm * ptPerCm : wCm * ptPerCm).toFixed(2);
  const pageH = +(opts.page.landscape ? wCm * ptPerCm : hCm * ptPerCm).toFixed(2);
  const ml = opts.page.margins.l * ptPerCm;
  const mr = opts.page.margins.r * ptPerCm;
  const mt = opts.page.margins.t * ptPerCm;
  const mb = opts.page.margins.b * ptPerCm;
  const usableW = Math.max(120, pageW - ml - mr);

  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  interface Line { text: string; size: number; bold: boolean; headingLvl?: number; pageBreak?: boolean }
  const lines: Line[] = [];

  const wrap = (text: string, size: number, bold = false, headingLvl?: number) => {
    const avgCharW = size * (bold ? 0.56 : 0.5);
    const maxChars = Math.max(18, Math.floor(usableW / avgCharW));
    const words = text.replace(/\s+/g, " ").trim().split(" ");
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length > maxChars) {
        if (cur) lines.push({ text: cur, size, bold, headingLvl });
        cur = w;
        headingLvl = undefined;
      } else cur = (cur + " " + w).trim();
    }
    if (cur) lines.push({ text: cur, size, bold, headingLvl });
  };

  Array.from(doc.body.children).forEach((el) => {
    const h = /^H([1-6])$/.exec(el.tagName);
    if (el.classList.contains("pgbrk") || el.classList.contains("secbrk")) {
      lines.push({ text: "", size: 11, bold: false, pageBreak: true });
    } else if (el.classList.contains("smartart")) {
      const m = readSA(el as HTMLElement);
      const texts = m
        ? (() => {
            const out: string[] = [];
            const walk = (list: typeof m.nodes) => list.forEach((n) => { if (n.text?.trim()) out.push(n.text.trim()); walk(n.children); });
            walk(m.nodes);
            return out;
          })()
        : Array.from(el.querySelectorAll("text")).map((t) => (t.textContent || "").trim()).filter((t) => t && t !== "[Текст]" && t !== "[Text]");
      wrap(texts.length ? `[SmartArt: ${texts.join(" -> ")}]` : "[SmartArt]", 10, true);
      lines.push({ text: "", size: 6, bold: false });
    } else if (h) {
      const lvl = +h[1];
      wrap(el.textContent || "", [20, 16, 14, 12, 11, 10][lvl - 1], true, lvl);
      lines.push({ text: "", size: 6, bold: false });
    } else if (el.tagName === "TABLE") {
      Array.from(el.querySelectorAll("tr")).forEach((tr) => {
        const row = Array.from(tr.children).map((c) => (c.textContent || "").trim()).join("  |  ");
        wrap(row, 10, tr.parentElement?.tagName === "THEAD");
      });
      lines.push({ text: "", size: 6, bold: false });
    } else {
      const txt = (el.textContent || "").trim();
      if (txt) wrap(txt, 11, false);
      lines.push({ text: "", size: 5, bold: false });
    }
  });

  // Paginate lines
  const allPages: { lines: Line[]; headings: { title: string; lvl: number }[] }[] = [{ lines: [], headings: [] }];
  let y = pageH - mt;
  for (const ln of lines) {
    if (ln.pageBreak) {
      allPages.push({ lines: [], headings: [] });
      y = pageH - mt;
      continue;
    }
    const step = ln.size * 1.38;
    if (y - step < mb && allPages[allPages.length - 1].lines.length) {
      allPages.push({ lines: [], headings: [] });
      y = pageH - mt;
    }
    const pg = allPages[allPages.length - 1];
    pg.lines.push(ln);
    if (ln.headingLvl && ln.text) pg.headings.push({ title: ln.text, lvl: ln.headingLvl });
    y -= step;
  }

  const keepNums = opts.range === "current"
    ? [Math.max(1, Math.min(allPages.length, opts.currentPage ?? 1))]
    : opts.range === "custom" && opts.customRange
    ? parsePageRange(opts.customRange, allPages.length)
    : allPages.map((_, i) => i + 1);
  const pages = keepNums.map((n) => ({ pageNo: n, ...allPages[n - 1] }));

  // Build PDF objects with exact byte lengths
  const objs: Uint8Array[] = [];
  const addObj = (body: string) => { objs.push(asciiBytes(body)); return objs.length; };

  const fontReg = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBold = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pagesObjId = addObj("");
  const pageIds: number[] = [];
  const outlineItems: { title: string; pageId: number }[] = [];

  for (const pg of pages) {
    let stream = "BT\n";
    let cy = pageH - mt;
    for (const ln of pg.lines) {
      const step = ln.size * 1.38;
      if (ln.text) {
        stream += `/${ln.bold ? "F2" : "F1"} ${ln.size} Tf\n1 0 0 1 ${ml.toFixed(1)} ${(cy - ln.size).toFixed(1)} Tm\n(${pdfAscii(ln.text)}) Tj\n`;
      }
      cy -= step;
    }
    if (opts.pageNumbers !== false) {
      stream += `/F1 9 Tf\n1 0 0 1 ${(pageW / 2 - 12).toFixed(1)} ${(Math.max(16, mb / 2)).toFixed(1)} Tm\n(${pg.pageNo} / ${allPages.length}) Tj\n`;
    }
    stream += "ET\n";
    const sBytes = asciiBytes(stream);
    const contentId = addObj(`<< /Length ${sBytes.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(`<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontReg} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pid);
    if (opts.bookmarks !== false) {
      for (const h of pg.headings) outlineItems.push({ title: h.title, pageId: pid });
    }
  }
  objs[pagesObjId - 1] = asciiBytes(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);

  let outlinesRef = "";
  if (outlineItems.length) {
    const outId = addObj("");
    const itemIds: number[] = [];
    for (let i = 0; i < outlineItems.length; i++) itemIds.push(addObj(""));
    outlineItems.forEach((it, i) => {
      const prev = i > 0 ? `/Prev ${itemIds[i - 1]} 0 R ` : "";
      const next = i < itemIds.length - 1 ? `/Next ${itemIds[i + 1]} 0 R ` : "";
      objs[itemIds[i] - 1] = asciiBytes(`<< /Title ${pdfUtf16Hex(it.title)} /Parent ${outId} 0 R ${prev}${next}/Dest [${it.pageId} 0 R /FitH ${pageH}] >>`);
    });
    objs[outId - 1] = asciiBytes(`<< /Type /Outlines /First ${itemIds[0]} 0 R /Last ${itemIds[itemIds.length - 1]} 0 R /Count ${itemIds.length} >>`);
    outlinesRef = ` /Outlines ${outId} 0 R /PageMode /UseOutlines`;
  }

  let tagRef = "";
  if (opts.tagged !== false) {
    const structId = addObj(`<< /Type /StructTreeRoot /K [] >>`);
    tagRef = ` /MarkInfo << /Marked true >> /StructTreeRoot ${structId} 0 R`;
  }

  const lang = normalizePdfLang(opts.docLang);
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R /Lang (${lang})${outlinesRef}${tagRef} >>`);
  const infoId = addObj(`<< /Title ${pdfUtf16Hex(opts.title)} /Author ${pdfUtf16Hex(opts.props?.author || "AuraWord")} /Subject ${pdfUtf16Hex(opts.props?.subject || "")} /Keywords ${pdfUtf16Hex(opts.props?.keywords || "")} /Creator ${pdfUtf16Hex("AuraWord")} /Producer ${pdfUtf16Hex("AuraWord Native PDF 1.4")} >>`);
  return assemblePdfBinary(objs, catalogId, infoId);
}
