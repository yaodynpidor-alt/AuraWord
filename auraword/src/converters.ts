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
    : "<p>Не удалось извлечь текст из бинарного файла .doc. Сохраните его в Microsoft Word как .docx и откройте снова.</p>";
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

// Transliterate fallback for built-in PDF Helvetica Type1 if non-ASCII; full Unicode kept in metadata & outline!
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

  // Build PDF objects
  const objs: string[] = [];
  const addObj = (body: string) => { objs.push(body); return objs.length; };

  const fontReg = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBold = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pagesObjId = addObj(""); // placeholder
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
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(`<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontReg} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pid);
    if (opts.bookmarks !== false) {
      for (const h of pg.headings) outlineItems.push({ title: h.title, pageId: pid });
    }
  }
  objs[pagesObjId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let outlinesRef = "";
  if (outlineItems.length) {
    const outId = addObj("");
    const itemIds: number[] = [];
    for (let i = 0; i < outlineItems.length; i++) itemIds.push(addObj(""));
    outlineItems.forEach((it, i) => {
      const prev = i > 0 ? `/Prev ${itemIds[i - 1]} 0 R ` : "";
      const next = i < itemIds.length - 1 ? `/Next ${itemIds[i + 1]} 0 R ` : "";
      objs[itemIds[i] - 1] = `<< /Title ${pdfUtf16Hex(it.title)} /Parent ${outId} 0 R ${prev}${next}/Dest [${it.pageId} 0 R /FitH ${pageH}] >>`;
    });
    objs[outId - 1] = `<< /Type /Outlines /First ${itemIds[0]} 0 R /Last ${itemIds[itemIds.length - 1]} 0 R /Count ${itemIds.length} >>`;
    outlinesRef = ` /Outlines ${outId} 0 R /PageMode /UseOutlines`;
  }

  let tagRef = "";
  if (opts.tagged !== false) {
    const structId = addObj(`<< /Type /StructTreeRoot /K [] >>`);
    tagRef = ` /MarkInfo << /Marked true >> /StructTreeRoot ${structId} 0 R`;
  }

  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjId} 0 R /Lang (ru-RU)${outlinesRef}${tagRef} >>`);
  const infoId = addObj(`<< /Title ${pdfUtf16Hex(opts.title)} /Author ${pdfUtf16Hex(opts.props?.author || "AuraWord")} /Subject ${pdfUtf16Hex(opts.props?.subject || "")} /Keywords ${pdfUtf16Hex(opts.props?.keywords || "")} /Creator ${pdfUtf16Hex("AuraWord")} /Producer ${pdfUtf16Hex("AuraWord Native PDF 1.4")} >>`);

  // Assemble PDF binary with xref table
  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [0];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) pdf += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}
