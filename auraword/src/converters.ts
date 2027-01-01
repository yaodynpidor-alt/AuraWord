/* Document format converters (client-side, offline):
 * - RTF reader & writer (Unicode \uN?, bold/italic/underline/strike, alignment, tables, headings)
 * - ODT reader & writer (valid OpenDocument ZIP via JSZip: mimetype, manifest, styles, content)
 * - DOC HTML / binary fallback text importer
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

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");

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
  const map: Record<number, string> = { 0xa8: "Ё", 0xb8: "ё", 0xb9: "№", 0xab: "«", 0xbb: "»", 0x96: "–", 0x97: "—", 0x85: "…", 0xa0: "\u00a0", 0x93: "“", 0x94: "”", 0x91: "‘", 0x92: "’", 0x95: "•" };
  return map[b] ?? String.fromCharCode(b);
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
    else if (code < 0x80) out += ch;
    else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
}

export function htmlToRtf(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const inline = (n: Node): string => {
    if (n.nodeType === 3) return rtfEscape(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    if (tag === "br") return "\\line ";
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
      const sz = /^([\d.]+)pt$/i.exec(st.fontSize || "");
      if (sz) prefix += `\\fs${Math.round(+sz[1] * 2)} `;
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
  const block = (el: HTMLElement): string => {
    const tag = el.localName;
    if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr"));
      return rows.map((tr) => {
        const cells = Array.from(tr.children).filter((c) => c.localName === "td" || c.localName === "th") as HTMLElement[];
        const w = Math.max(1200, Math.round(9000 / Math.max(1, cells.length)));
        const defs = cells.map((_, i) => `\\cellx${(i + 1) * w}`).join("");
        const body = cells.map((td) => `${Array.from(td.childNodes).map(inline).join("")}\\cell `).join("");
        return `\\trowd${defs} ${body}\\row\n`;
      }).join("");
    }
    if (tag === "ul" || tag === "ol") {
      return Array.from(el.children).map((li, i) => `\\pard\\li360 ${tag === "ol" ? `${i + 1}. ` : "• "}${Array.from(li.childNodes).map(inline).join("")}\\par\n`).join("");
    }
    const h = /^h([1-6])$/.exec(tag);
    if (h) {
      const fs = [36, 30, 26, 24, 22, 20][+h[1] - 1];
      return `\\pard${alignOf(el)}\\sb120\\sa60{\\b\\fs${fs} ${Array.from(el.childNodes).map(inline).join("")}}\\par\n`;
    }
    if (el.classList.contains("pgbrk") || el.classList.contains("secbrk")) return "\\page\n";
    return `\\pard${alignOf(el)}\\sa80\\fs22 ${Array.from(el.childNodes).map(inline).join("")}\\par\n`;
  };
  const body = Array.from(doc.body.childNodes).map((n) => (n.nodeType === 1 ? block(n as HTMLElement) : rtfEscape(n.textContent ?? ""))).join("");
  return `{\\rtf1\\ansi\\ansicpg1251\\deff0{\\fonttbl{\\f0 Calibri;}{\\f1 Times New Roman;}{\\f2 Arial;}}\n\\viewkind4\\uc1\n${body}}`;
}

export function rtfToHtml(rtf: string): string {
  interface St { b: boolean; i: boolean; u: boolean; s: boolean; align: string; skip: boolean; fs: number; uc: number }
  const init = (): St => ({ b: false, i: false, u: false, s: false, align: "", skip: false, fs: 22, uc: 1 });
  const stack: St[] = [];
  let st = init();
  let paras: string[] = [];
  let cur = "";
  let inTable = false;
  let tableRows: string[][] = [];
  let curRow: string[] = [];

  const emitText = (txt: string) => {
    if (st.skip || !txt) return;
    let s = esc(txt);
    if (st.u) s = `<u>${s}</u>`;
    if (st.s) s = `<s>${s}</s>`;
    if (st.i) s = `<em>${s}</em>`;
    if (st.b) s = `<strong>${s}</strong>`;
    cur += s;
  };
  const flushPara = () => {
    const al = st.align ? ` style="text-align:${st.align}"` : "";
    paras.push(`<p${al}>${cur || "<br>"}</p>`);
    cur = "";
  };
  const flushTable = () => {
    if (!inTable || !tableRows.length) return;
    paras.push(`<table><tbody>${tableRows.map((r) => `<tr>${r.map((c) => `<td>${c || "<br>"}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    tableRows = [];
    inTable = false;
  };

  let i = 0;
  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === "{") {
      stack.push({ ...st });
      i++;
    } else if (ch === "}") {
      st = stack.pop() ?? init();
      i++;
    } else if (ch === "\\") {
      i++;
      const next = rtf[i];
      if (!next) break;
      if (next === "\\" || next === "{" || next === "}") { emitText(next); i++; }
      else if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3);
        const byte = parseInt(hex, 16);
        if (!Number.isNaN(byte)) emitText(decodeWin1251Byte(byte));
        i += 3;
      } else if (next === "*" || next === "~") {
        if (next === "*") st.skip = true;
        else emitText("\u00a0");
        i++;
      } else if (next === "\n" || next === "\r") {
        flushPara();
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

        if (["fonttbl", "colortbl", "stylesheet", "info", "header", "footer", "pict", "themedata", "colorschememapping", "latentstyles"].includes(word)) {
          st.skip = true;
        } else if (word === "b") st.b = num !== 0;
        else if (word === "i") st.i = num !== 0;
        else if (word === "ul") st.u = num !== 0;
        else if (word === "ulnone") st.u = false;
        else if (word === "strike") st.s = num !== 0;
        else if (word === "plain") { st.b = st.i = st.u = st.s = false; st.fs = 22; }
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
          // skip replacement char(s)
          for (let k = 0; k < st.uc && i < rtf.length; k++) {
            if (rtf[i] === "\\" && rtf[i + 1] === "'") i += 4;
            else i++;
          }
        } else if (word === "par") {
          if (inTable) cur += "<br>";
          else { flushTable(); flushPara(); }
        } else if (word === "line") cur += "<br>";
        else if (word === "tab") emitText("\t");
        else if (word === "page") { flushTable(); flushPara(); paras.push('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div>'); }
        else if (word === "trowd") { inTable = true; curRow = []; }
        else if (word === "cell") { curRow.push(cur); cur = ""; }
        else if (word === "row") { if (curRow.length) tableRows.push(curRow); curRow = []; }
        else if (word === "emdash") emitText("—");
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
  return merged || "<p><br></p>";
}

/* ==================== ODT WRITER & READER ==================== */
export async function htmlToOdtBlob(html: string, title: string, props?: Partial<DocProps>): Promise<Blob> {
  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

  const inline = (n: Node): string => {
    if (n.nodeType === 3) return esc(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    if (tag === "br") return "<text:line-break/>";
    const inner = Array.from(el.childNodes).map(inline).join("");
    if (tag === "strong" || tag === "b") return `<text:span text:style-name="TBold">${inner}</text:span>`;
    if (tag === "em" || tag === "i") return `<text:span text:style-name="TItalic">${inner}</text:span>`;
    if (tag === "u") return `<text:span text:style-name="TUnder">${inner}</text:span>`;
    if (tag === "s" || tag === "strike" || tag === "del") return `<text:span text:style-name="TStrike">${inner}</text:span>`;
    if (tag === "a") return `<text:a xlink:href="${escA(el.getAttribute("href") || "#")}">${inner}</text:a>`;
    return inner;
  };
  const block = (n: Node): string => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? "").trim();
      return t ? `<text:p>${esc(t)}</text:p>` : "";
    }
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.localName;
    const h = /^h([1-6])$/.exec(tag);
    if (h) return `<text:h text:outline-level="${h[1]}">${Array.from(el.childNodes).map(inline).join("")}</text:h>`;
    if (tag === "ul" || tag === "ol") {
      return `<text:list>${Array.from(el.children).map((li) => `<text:list-item><text:p>${Array.from(li.childNodes).map(inline).join("")}</text:p></text:list-item>`).join("")}</text:list>`;
    }
    if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr"));
      const maxCols = Math.max(1, ...rows.map((r) => r.children.length));
      const cols = Array.from({ length: maxCols }, () => "<table:table-column/>").join("");
      const body = rows.map((tr) => `<table:table-row>${Array.from(tr.children).map((td) => `<table:table-cell><text:p>${Array.from(td.childNodes).map(inline).join("")}</text:p></table:table-cell>`).join("")}</table:table-row>`).join("");
      return `<table:table>${cols}${body}</table:table>`;
    }
    return `<text:p>${Array.from(el.childNodes).map(inline).join("")}</text:p>`;
  };
  const bodyXml = Array.from(doc.body.childNodes).map(block).join("") || "<text:p/>";

  zip.file("content.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="TBold" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="TItalic" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="TUnder" style:family="text"><style:text-properties style:text-underline-style="solid"/></style:style>
    <style:style style:name="TStrike" style:family="text"><style:text-properties style:text-line-through-style="solid"/></style:style>
  </office:automatic-styles>
  <office:body><office:text>${bodyXml}</office:text></office:body>
</office:document-content>`);

  zip.file("styles.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2"/>`);

  zip.file("meta.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2"><office:meta><dc:title>${esc(title)}</dc:title><dc:creator>${esc(props?.author || "AuraWord")}</dc:creator><dc:subject>${esc(props?.subject || "")}</dc:subject></office:meta></office:document-meta>`);

  zip.file("META-INF/manifest.xml", `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`);

  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.oasis.opendocument.text" });
}

export async function odtToHtml(buf: ArrayBuffer): Promise<{ html: string; title?: string }> {
  const zip = await JSZip.loadAsync(buf);
  const contentXml = await zip.file("content.xml")?.async("string");
  if (!contentXml) throw new Error("В файле ODT отсутствует content.xml");
  const doc = new DOMParser().parseFromString(contentXml, "application/xml");
  const styles: Record<string, { b?: boolean; i?: boolean; u?: boolean; s?: boolean }> = {};
  Array.from(doc.getElementsByTagName("*")).forEach((el) => {
    if (el.localName === "style") {
      const name = el.getAttribute("style:name");
      if (!name) return;
      const tp = Array.from(el.children).find((c) => c.localName === "text-properties");
      if (!tp) return;
      styles[name] = {
        b: tp.getAttribute("fo:font-weight") === "bold",
        i: tp.getAttribute("fo:font-style") === "italic",
        u: !!tp.getAttribute("style:text-underline-style") && tp.getAttribute("style:text-underline-style") !== "none",
        s: !!tp.getAttribute("style:text-line-through-style") && tp.getAttribute("style:text-line-through-style") !== "none",
      };
    }
  });
  const walkInline = (n: Node): string => {
    if (n.nodeType === 3) return esc(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as Element;
    const ln = el.localName;
    if (ln === "s") return " ".repeat(Math.max(1, +(el.getAttribute("text:c") || 1)));
    if (ln === "tab") return "\t";
    if (ln === "line-break") return "<br>";
    const inner = Array.from(el.childNodes).map(walkInline).join("");
    if (ln === "span") {
      const st = styles[el.getAttribute("text:style-name") || ""];
      let out = inner;
      if (st?.u) out = `<u>${out}</u>`;
      if (st?.s) out = `<s>${out}</s>`;
      if (st?.i) out = `<em>${out}</em>`;
      if (st?.b) out = `<strong>${out}</strong>`;
      return out;
    }
    if (ln === "a") return `<a href="${escA(el.getAttribute("xlink:href") || "#")}">${inner}</a>`;
    return inner;
  };
  const walkBlock = (el: Element): string => {
    const ln = el.localName;
    if (ln === "h") {
      const lvl = Math.min(6, Math.max(1, +(el.getAttribute("text:outline-level") || 1)));
      return `<h${lvl}>${Array.from(el.childNodes).map(walkInline).join("")}</h${lvl}>`;
    }
    if (ln === "p") return `<p>${Array.from(el.childNodes).map(walkInline).join("") || "<br>"}</p>`;
    if (ln === "list") {
      const items = Array.from(el.children).filter((c) => c.localName === "list-item").map((li) => `<li>${Array.from(li.children).map((c) => (c.localName === "p" ? Array.from(c.childNodes).map(walkInline).join("") : walkBlock(c))).join("")}</li>`).join("");
      return `<ul>${items}</ul>`;
    }
    if (ln === "table") {
      const rows = Array.from(el.children).filter((c) => c.localName === "table-row").map((tr) => `<tr>${Array.from(tr.children).filter((c) => c.localName === "table-cell").map((td) => `<td>${Array.from(td.children).map(walkBlock).join("") || "<br>"}</td>`).join("")}</tr>`).join("");
      return `<table><tbody>${rows}</tbody></table>`;
    }
    return "";
  };
  const textRoot = Array.from(doc.getElementsByTagName("*")).find((el) => el.localName === "text");
  const html = textRoot ? Array.from(textRoot.children).map(walkBlock).join("") : "<p><br></p>";
  let title: string | undefined;
  const metaXml = await zip.file("meta.xml")?.async("string");
  if (metaXml) {
    const md = new DOMParser().parseFromString(metaXml, "application/xml");
    title = Array.from(md.getElementsByTagName("*")).find((el) => el.localName === "title")?.textContent || undefined;
  }
  return { html: html || "<p><br></p>", title };
}

/* ==================== DOC FALLBACK IMPORT ==================== */
export function docBufferToHtml(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 64));
  // Many .doc files are actually RTF or Word HTML!
  if (head.trimStart().startsWith("{\\rtf")) return rtfToHtml(new TextDecoder("latin1").decode(bytes));
  if (/<html|<!doctype|<meta/i.test(new TextDecoder("utf-8").decode(bytes.slice(0, 256)))) {
    return new TextDecoder("utf-8").decode(bytes);
  }
  // Best-effort readable run extraction from OLE2 binary .doc
  const asciiRuns: string[] = [];
  let cur = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b < 127) || b === 10 || b === 13) cur += String.fromCharCode(b);
    else {
      if (cur.trim().length >= 8) asciiRuns.push(cur.trim());
      cur = "";
    }
  }
  if (cur.trim().length >= 8) asciiRuns.push(cur.trim());
  const cleaned = asciiRuns.filter((s) => !/^(Root Entry|WordDocument|SummaryInformation|Normal\.dot|Microsoft|Times New Roman|Calibri)/i.test(s));
  return cleaned.length
    ? cleaned.map((l) => `<p>${esc(l)}</p>`).join("")
    : "<p>Не удалось извлечь текст из бинарного файла .doc. Сохраните его в формате .docx и откройте снова.</p>";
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
