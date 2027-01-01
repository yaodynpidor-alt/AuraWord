/* Word fields in headers / footers.
 * Editor representation:  <span data-field="page" [data-fswitch='\* roman'] contenteditable="false">1</span>  (value = cached result)
 * DOCX representation:    complex field  fldChar begin / instrText " PAGE \* roman " / fldChar separate / cached result / fldChar end
 * Fields therefore stay updatable in Microsoft Word, and fields written by Word are read back as fields (not as plain text). */

export type FieldKind = "page" | "numpages" | "section" | "sectionpages" | "date" | "time" | "filename" | "title" | "author" | "savedate" | "createdate" | "subject" | "keywords" | "comments";

export interface FieldDef { kind: FieldKind; instr: string; label: string; group: "Нумерация" | "Дата и время" | "Сведения о документе" }
export const FIELDS: FieldDef[] = [
  { kind: "page", instr: "PAGE", label: "Номер страницы", group: "Нумерация" },
  { kind: "numpages", instr: "NUMPAGES", label: "Число страниц", group: "Нумерация" },
  { kind: "section", instr: "SECTION", label: "Номер раздела", group: "Нумерация" },
  { kind: "sectionpages", instr: "SECTIONPAGES", label: "Число страниц в разделе", group: "Нумерация" },
  { kind: "date", instr: 'DATE \\@ "dd.MM.yyyy"', label: "Дата", group: "Дата и время" },
  { kind: "time", instr: 'TIME \\@ "HH:mm"', label: "Время", group: "Дата и время" },
  { kind: "savedate", instr: 'SAVEDATE \\@ "dd.MM.yyyy HH:mm"', label: "Дата сохранения", group: "Дата и время" },
  { kind: "createdate", instr: 'CREATEDATE \\@ "dd.MM.yyyy HH:mm"', label: "Дата создания", group: "Дата и время" },
  { kind: "filename", instr: "FILENAME", label: "Имя файла", group: "Сведения о документе" },
  { kind: "title", instr: "TITLE", label: "Название", group: "Сведения о документе" },
  { kind: "author", instr: "AUTHOR", label: "Автор", group: "Сведения о документе" },
  { kind: "subject", instr: "SUBJECT", label: "Тема", group: "Сведения о документе" },
  { kind: "keywords", instr: "KEYWORDS", label: "Ключевые слова", group: "Сведения о документе" },
  { kind: "comments", instr: "COMMENTS", label: "Комментарии", group: "Сведения о документе" },
];
const BY_KIND = new Map(FIELDS.map((f) => [f.kind, f]));
const KINDS = new Set<string>(FIELDS.map((f) => f.kind));

export interface FieldValues { page: number; numpages: number; section: number; sectionpages: number; filename: string; title: string; author: string; subject: string; keywords: string; comments: string; created?: Date; modified?: Date; now?: Date }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");
const pad = (n: number) => String(n).padStart(2, "0");
const fmtDate = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
const fmtTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function roman(n: number, lower: boolean): string {
  if (!Number.isFinite(n) || n <= 0) return String(n);
  let k = Math.floor(n);
  const t: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  for (const [v, r] of t) while (k >= v) { s += r; k -= v; }
  return lower ? s.toLowerCase() : s;
}
function alpha(n: number, lower: boolean): string {
  let s = "";
  const base = lower ? 97 : 65;
  const k = Math.max(1, n);
  const len = Math.floor((k - 1) / 26) + 1, ch = String.fromCharCode(base + ((k - 1) % 26));
  s = ch.repeat(len);
  return s;
}
/** apply a field's \* general-format switch (PAGEFORMAT: arabic / roman / ROMAN / alphabetic / ALPHABETIC) to a number */
export function formatNumber(n: number, sw: string | null | undefined): string {
  const m = /\\\*\s*(\S+)/.exec(sw ?? "");
  switch (m?.[1]) {
    case "roman": return roman(n, true);
    case "ROMAN": return roman(n, false);
    case "alphabetic": return alpha(n, true);
    case "ALPHABETIC": return alpha(n, false);
    default: return String(n);
  }
}
export function fieldValue(kind: FieldKind, v: FieldValues, sw?: string | null): string {
  const now = v.now ?? new Date();
  switch (kind) {
    case "page": return formatNumber(v.page, sw);
    case "numpages": return formatNumber(v.numpages, sw);
    case "section": return formatNumber(v.section, sw);
    case "sectionpages": return formatNumber(v.sectionpages, sw);
    case "date": return sw && /\\@/.test(sw) ? formatCustomDate(now, sw) : fmtDate(now);
    case "time": return sw && /\\@/.test(sw) ? formatCustomDate(now, sw) : fmtTime(now);
    case "savedate": { const d = v.modified ?? now; return sw && /\\@/.test(sw) ? formatCustomDate(d, sw) : `${fmtDate(d)} ${fmtTime(d)}`; }
    case "createdate": { const d = v.created ?? now; return sw && /\\@/.test(sw) ? formatCustomDate(d, sw) : `${fmtDate(d)} ${fmtTime(d)}`; }
    case "filename": return v.filename;
    case "title": return v.title;
    case "author": return v.author;
    case "subject": return v.subject;
    case "keywords": return v.keywords;
    case "comments": return v.comments;
  }
}

export function defaultFieldSwitch(kind: string): string {
  const k = kind.toLowerCase();
  if (k === "date") return '\\@ "dd.MM.yyyy"';
  if (k === "time") return '\\@ "HH:mm"';
  if (k === "savedate" || k === "createdate") return '\\@ "dd.MM.yyyy HH:mm"';
  if (k === "printdate") return '\\@ "dd.MM.yyyy"';
  return "";
}

export const fieldSpan = (kind: FieldKind, cached = "", sw = ""): string => `<span data-field="${kind}"${sw ? ` data-fswitch="${escA(sw)}"` : ""} contenteditable="false">${esc(cached || (kind === "page" ? "1" : kind === "numpages" ? "1" : BY_KIND.get(kind)!.label))}</span>`;

/** Remove only PAGE/NUMPAGES fields (and empty "Страница X из Y" wrapper text) from header/footer HTML, keeping all other content intact. */
export function stripPageNumFields(html: string): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  doc.body.querySelectorAll<HTMLElement>('span[data-field="page"], span[data-field="numpages"]').forEach((sp) => {
    const p = sp.parentElement;
    sp.remove();
    if (p && p !== doc.body) {
      const rest = (p.textContent || "").replace(/\u00a0/g, " ").trim();
      if (!rest || /^(страница|page|стр\.?)(\s+(из|of|\/))?$/i.test(rest)) {
        if (!p.querySelector("img,span[data-field]")) p.remove();
      }
    }
  });
  const out = doc.body.innerHTML.trim();
  return /^(<p[^>]*>(\s|<br\s*\/?>|&nbsp;)*<\/p>)*$/i.test(out) ? "" : out;
}

/** update cached results of all fields inside an HTML fragment (used for page rendering and before export) */
export function fillFields(html: string, v: FieldValues): string {
  if (!html.includes("data-field")) return html;
  return html.replace(/<span\b([^>]*\bdata-field\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*)>([\s\S]*?)<\/span>/gi, (all, attrs: string, dq: string | undefined, sq: string | undefined) => {
    const kind = (dq ?? sq ?? "").trim().toLowerCase();
    if (!KINDS.has(kind)) return all;
    const swM = /data-fswitch\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const sw = swM ? (swM[1] ?? swM[2] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&") : null;
    return `<span${attrs}>${esc(fieldValue(kind as FieldKind, v, sw))}</span>`;
  });
}

/* ------------------------------------------------------------------ HTML → WordprocessingML (w:p list with real fields) ------------------------------------------------------------------ */
const W_JC: Record<string, string> = { left: "left", start: "left", center: "center", right: "right", end: "right", justify: "both" };
interface RunFmt { b?: boolean; i?: boolean; u?: boolean; s?: boolean; color?: string; sz?: number; font?: string }
const rpr = (f: RunFmt) => {
  const x = (f.font ? `<w:rFonts w:ascii="${escA(f.font)}" w:hAnsi="${escA(f.font)}" w:cs="${escA(f.font)}"/>` : "") + (f.b ? "<w:b/>" : "") + (f.i ? "<w:i/>" : "") + (f.s ? "<w:strike/>" : "") + (f.color ? `<w:color w:val="${f.color}"/>` : "") + (f.sz ? `<w:sz w:val="${f.sz}"/><w:szCs w:val="${f.sz}"/>` : "") + (f.u ? '<w:u w:val="single"/>' : "");
  return x ? `<w:rPr>${x}</w:rPr>` : "";
};
const run = (inner: string, f: RunFmt) => `<w:r>${rpr(f)}${inner}</w:r>`;
const textRun = (t: string, f: RunFmt) => (t ? run(`<w:t xml:space="preserve">${esc(t)}</w:t>`, f) : "");
const hex = (c: string): string | undefined => {
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim()) ?? /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c.trim());
  if (m) return (m.length === 4 ? m[1] + m[1] + m[2] + m[2] + m[3] + m[3] : m[1]).toUpperCase();
  const r = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(c.trim());
  return r ? [r[1], r[2], r[3]].map((n) => (+n).toString(16).padStart(2, "0")).join("").toUpperCase() : undefined;
};

/** complex field with instruction and cached result — Word can update it (F9) */
export function fieldRuns(instr: string, cached: string, f: RunFmt = {}): string {
  return run('<w:fldChar w:fldCharType="begin"/>', f) + run(`<w:instrText xml:space="preserve"> ${esc(instr)} </w:instrText>`, f) + run('<w:fldChar w:fldCharType="separate"/>', f) + textRun(cached, f) + run('<w:fldChar w:fldCharType="end"/>', f);
}

export function hfHtmlToOoxml(html: string, v: FieldValues): { xml: string; fields: number } {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  let fields = 0;
  const inline = (n: Node, f: RunFmt): string => {
    if (n.nodeType === 3) return textRun((n.textContent ?? "").replace(/\u00a0/g, " "), f);
    if (n.nodeType !== 1) return "";
    const e = n as HTMLElement, tag = e.localName;
    if (tag === "br") return run("<w:br/>", f);
    const kind = (e.getAttribute("data-field") || "").trim();
    if (tag === "span" && kind) {
      const kl = kind.toLowerCase();
      const sw = (e.getAttribute("data-fswitch") ?? "").trim();
      if (KINDS.has(kl)) {
        fields++;
        const def = BY_KIND.get(kl as FieldKind)!;
        const word = def.instr.split(/\s+/)[0];
        const effSw = sw || defaultFieldSwitch(kl);
        const base = effSw ? `${word} ${effSw}` : word;
        return fieldRuns(base, fieldValue(kl as FieldKind, v, effSw), f);
      }
      if (kl === "=" || kl === "formula" || EXTENDED_BODY_FIELDS.has(kl)) {
        fields++;
        const word = kl === "formula" ? "=" : kind.toUpperCase();
        const instr = sw ? `${word} ${sw}` : word;
        return fieldRuns(instr, e.textContent ?? "", f);
      }
    }
    const g: RunFmt = { ...f };
    if (tag === "b" || tag === "strong") g.b = true;
    if (tag === "i" || tag === "em") g.i = true;
    if (tag === "u") g.u = true;
    if (tag === "s" || tag === "strike" || tag === "del") g.s = true;
    const st = e.style;
    if (st) {
      if (st.fontWeight === "bold" || +st.fontWeight >= 600) g.b = true;
      if (st.fontStyle === "italic") g.i = true;
      if (/underline/.test(st.textDecorationLine || st.textDecoration)) g.u = true;
      if (/line-through/.test(st.textDecorationLine || st.textDecoration)) g.s = true;
      if (st.color) { const c = hex(st.color); if (c) g.color = c; }
      const px = /^([\d.]+)(pt|px)$/.exec(st.fontSize || "");
      if (px) g.sz = Math.round((px[2] === "pt" ? +px[1] : +px[1] * 0.75) * 2);
      if (st.fontFamily) g.font = st.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    }
    return Array.from(e.childNodes).map((c) => inline(c, g)).join("");
  };
  const para = (e: HTMLElement): string => {
    const jc = W_JC[e.style?.textAlign || e.getAttribute("align") || ""];
    const ppr = `<w:pPr><w:pStyle w:val="Normal"/>${jc ? `<w:jc w:val="${jc}"/>` : ""}</w:pPr>`;
    return `<w:p>${ppr}${Array.from(e.childNodes).map((c) => inline(c, {})).join("")}</w:p>`;
  };
  const out: string[] = [];
  let loose: Node[] = [];
  const flush = () => {
    if (loose.some((n) => (n.textContent ?? "").trim() || (n as HTMLElement).localName === "span")) { const d = document.createElement("p"); loose.forEach((n) => d.appendChild(n.cloneNode(true))); out.push(para(d)); }
    loose = [];
  };
  for (const n of Array.from(doc.body.childNodes)) {
    if (n.nodeType === 1 && /^(p|div|h[1-6])$/.test((n as Element).localName)) { flush(); out.push(para(n as HTMLElement)); } else loose.push(n);
  }
  flush();
  return { xml: out.join("") || "<w:p/>", fields };
}

/* ------------------------------------------------------------------ WordprocessingML (header/footer part) → HTML ------------------------------------------------------------------ */
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const wattr = (e: Element | null | undefined, n: string) => (e ? e.getAttributeNS(W, n) ?? e.getAttribute("w:" + n) : null) ?? null;
const FIELD_BY_INSTR: [RegExp, FieldKind][] = [[/^PAGE\b/i, "page"], [/^NUMPAGES\b/i, "numpages"], [/^SECTIONPAGES\b/i, "sectionpages"], [/^SECTION\b/i, "section"], [/^DATE\b/i, "date"], [/^TIME\b/i, "time"], [/^SAVEDATE\b/i, "savedate"], [/^CREATEDATE\b/i, "createdate"], [/^FILENAME\b/i, "filename"], [/^TITLE\b/i, "title"], [/^AUTHOR\b/i, "author"], [/^SUBJECT\b/i, "subject"], [/^KEYWORDS\b/i, "keywords"], [/^COMMENTS\b/i, "comments"]];
const EXTENDED_BODY_FIELDS = new Set([
  "page", "numpages", "section", "sectionpages", "pageref", "seq", "listnum",
  "date", "time", "savedate", "createdate", "printdate", "edittime",
  "filename", "filesize", "title", "author", "lastsavedby", "subject", "keywords", "comments",
  "numwords", "numchars", "docproperty", "template",
  "ref", "noteref", "styleref", "username", "userinitials", "symbol", "mergefield", "if", "quote", "fillin", "info", "revnum",
  "hyperlink", "toc", "index", "xe", "toa", "ta", "citation", "bibliography", "advance", "gotobutton", "formula",
]);
export function parseBodyFieldInstr(instr: string): { kind: string; sw: string } | null {
  const t = instr.trim();
  if (!t) return null;
  if (t.startsWith("=")) return { kind: "=", sw: t.slice(1).trim() };
  const m = /^([A-Za-z]+)(?:\s+([\s\S]*))?$/.exec(t);
  if (!m) return null;
  const k = m[1].toLowerCase();
  if (!EXTENDED_BODY_FIELDS.has(k)) return null;
  return { kind: k, sw: (m[2] ?? "").trim() };
}
const kindOfInstr = (instr: string): { kind: FieldKind; sw: string } | null => {
  const t = instr.trim();
  for (const [re, k] of FIELD_BY_INSTR) {
    if (re.test(t)) {
      const rest = t.replace(re, "").trim();
      const parts: string[] = [];
      const dt = /\\@\s*"[^"]*"/.exec(rest);
      if (dt) parts.push(dt[0]);
      const fmt = /\\\*\s*(roman|ROMAN|alphabetic|ALPHABETIC|arabic|Upper|Lower|FirstCap|Caps)/i.exec(rest);
      if (fmt && fmt[1].toLowerCase() !== "arabic") parts.push(`\\* ${fmt[1]}`);
      return { kind: k, sw: parts.join(" ") };
    }
  }
  return null;
};
const JC_CSS: Record<string, string> = { center: "center", right: "right", end: "right", both: "justify", left: "left", start: "left" };

/** header/footer XML → editor HTML. Complex fields (including nested fields) and fldSimple become data-field spans; unknown fields keep their cached text. */
export function hfOoxmlToHtml(xml: string): { html: string; fields: number } {
  const d = new DOMParser().parseFromString(xml, "application/xml");
  let fields = 0;
  const paras = Array.from(d.getElementsByTagNameNS(W, "p"));
  const out: string[] = [];
  for (const p of paras) {
    let html = "";
    const fstack: Array<{ instr: string; phase: "instr" | "result"; cached: string }> = [];
    const curField = () => (fstack.length ? fstack[fstack.length - 1] : null);
    const flushField = () => {
      const top = fstack.pop();
      if (!top) return;
      const k = kindOfInstr(top.instr);
      const rendered = k ? (fields++, fieldSpan(k.kind, top.cached, k.sw)) : esc(top.cached);
      const parent = curField();
      if (!parent) html += rendered;
      else if (parent.phase === "result") parent.cached += top.cached;
      else parent.instr += top.cached;
    };
    const emitRun = (r: Element) => {
      const rp = Array.from(r.children).find((c) => c.localName === "rPr");
      const on = (n: string) => { const e = rp && Array.from(rp.children).find((c) => c.localName === n); return !!e && !["0", "false", "off"].includes((wattr(e, "val") ?? "true").toLowerCase()); };
      const col = rp && Array.from(rp.children).find((c) => c.localName === "color");
      const szE = rp && Array.from(rp.children).find((c) => c.localName === "sz");
      let txt = "";
      for (const c of Array.from(r.children)) {
        const active = curField();
        if (c.localName === "fldChar") {
          const t = wattr(c, "fldCharType");
          if (t === "begin") fstack.push({ instr: "", phase: "instr", cached: "" });
          else if (t === "separate") { if (active) active.phase = "result"; }
          else if (t === "end") flushField();
        } else if (c.localName === "instrText") {
          if (active && active.phase === "instr") active.instr += c.textContent ?? "";
        } else if (c.localName === "t") {
          const raw = c.textContent ?? "";
          if (active) {
            if (active.phase === "result") active.cached += raw;
          } else {
            txt += esc(raw);
          }
        } else if (c.localName === "tab") {
          if (active && active.phase === "result") active.cached += "\t";
          else if (!active) txt += "\t";
        } else if (c.localName === "br") {
          if (!active) txt += "<br>";
        }
      }
      if (!txt) return;
      let s = txt;
      if (on("u") || (rp && Array.from(rp.children).some((c) => c.localName === "u" && wattr(c, "val") !== "none"))) s = `<u>${s}</u>`;
      if (on("i")) s = `<i>${s}</i>`;
      if (on("b")) s = `<b>${s}</b>`;
      const css: string[] = [];
      const cv = wattr(col, "val"); if (cv && /^[0-9a-fA-F]{6}$/.test(cv)) css.push(`color:#${cv}`);
      const sz = wattr(szE, "val"); if (sz && +sz > 0) css.push(`font-size:${+sz / 2}pt`);
      html += css.length ? `<span style="${css.join(";")}">${s}</span>` : s;
    };
    const walk = (n: Element) => {
      for (const c of Array.from(n.children)) {
        if (c.localName === "r") emitRun(c);
        else if (c.localName === "fldSimple") {
          const k = kindOfInstr(wattr(c, "instr") ?? "");
          const cache = Array.from(c.getElementsByTagNameNS(W, "t")).map((t) => t.textContent ?? "").join("");
          if (k) { fields++; html += fieldSpan(k.kind, cache, k.sw); } else html += esc(cache);
        } else if (["hyperlink", "smartTag", "sdt", "sdtContent", "ins"].includes(c.localName)) walk(c);
      }
    };
    walk(p);
    while (fstack.length) flushField();
    const ppr = Array.from(p.children).find((c) => c.localName === "pPr");
    const jc = ppr && Array.from(ppr.children).find((c) => c.localName === "jc");
    const al = JC_CSS[wattr(jc, "val") ?? ""];
    out.push(`<p${al ? ` style="text-align:${al}"` : ""}>${html || "<br>"}</p>`);
  }
  const html = out.join("");
  return { html: /^(<p><br><\/p>)*$/.test(html) ? "" : html, fields };
}

/* ------------------------------------------------------------------ Extended Word Fields Catalog (Insert Field modal & F9 updater) ------------------------------------------------------------------ */
export type ExtendedFieldGroup = "Нумерация" | "Дата и время" | "Сведения о документе" | "Ссылки и указатели" | "Пользователь и прочее";
export interface ExtendedFieldDef {
  id: string;
  instr: string;
  label: string;
  desc: string;
  group: ExtendedFieldGroup;
  defaultSwitch?: string;
}

export const EXTENDED_FIELDS: ExtendedFieldDef[] = [
  // Нумерация
  { id: "PAGE", instr: "PAGE", label: "Номер страницы", desc: "Номер текущей страницы.", group: "Нумерация" },
  { id: "NUMPAGES", instr: "NUMPAGES", label: "Число страниц", desc: "Общее количество страниц в документе.", group: "Нумерация" },
  { id: "SECTION", instr: "SECTION", label: "Номер раздела", desc: "Номер текущего раздела.", group: "Нумерация" },
  { id: "SECTIONPAGES", instr: "SECTIONPAGES", label: "Страниц в разделе", desc: "Число страниц в текущем разделе.", group: "Нумерация" },
  { id: "PAGEREF", instr: "PAGEREF", label: "Ссылка на страницу (PAGEREF)", desc: "Номер страницы, на которой находится закладка.", group: "Нумерация" },
  { id: "SEQ", instr: "SEQ", label: "Порядковый номер (SEQ)", desc: "Автоматическая нумерация рисунков, таблиц и формул.", group: "Нумерация", defaultSwitch: "Figure" },
  { id: "LISTNUM", instr: "LISTNUM", label: "Номер списка (LISTNUM)", desc: "Вставляет очередной номер многоуровневого списка.", group: "Нумерация" },
  // Дата и время
  { id: "DATE", instr: "DATE", label: "Дата", desc: "Текущая дата.", group: "Дата и время", defaultSwitch: '\\@ "dd.MM.yyyy"' },
  { id: "TIME", instr: "TIME", label: "Время", desc: "Текущее время.", group: "Дата и время", defaultSwitch: '\\@ "HH:mm"' },
  { id: "SAVEDATE", instr: "SAVEDATE", label: "Дата сохранения", desc: "Дата последнего сохранения документа.", group: "Дата и время", defaultSwitch: '\\@ "dd.MM.yyyy HH:mm"' },
  { id: "CREATEDATE", instr: "CREATEDATE", label: "Дата создания", desc: "Дата создания документа.", group: "Дата и время", defaultSwitch: '\\@ "dd.MM.yyyy HH:mm"' },
  { id: "PRINTDATE", instr: "PRINTDATE", label: "Дата печати", desc: "Дата последней печати документа.", group: "Дата и время", defaultSwitch: '\\@ "dd.MM.yyyy"' },
  { id: "EDITTIME", instr: "EDITTIME", label: "Время правки", desc: "Общее время редактирования (мин).", group: "Дата и время" },
  // Сведения о документе
  { id: "FILENAME", instr: "FILENAME", label: "Имя файла", desc: "Имя файла документа.", group: "Сведения о документе" },
  { id: "FILESIZE", instr: "FILESIZE", label: "Размер файла", desc: "Приблизительный размер документа в КБ.", group: "Сведения о документе" },
  { id: "TITLE", instr: "TITLE", label: "Название", desc: "Свойство «Название» из сведений о документе.", group: "Сведения о документе" },
  { id: "AUTHOR", instr: "AUTHOR", label: "Автор", desc: "Автор документа.", group: "Сведения о документе" },
  { id: "LASTSAVEDBY", instr: "LASTSAVEDBY", label: "Кем сохранён", desc: "Пользователь, сохранивший документ последним.", group: "Сведения о документе" },
  { id: "SUBJECT", instr: "SUBJECT", label: "Тема", desc: "Тема документа.", group: "Сведения о документе" },
  { id: "KEYWORDS", instr: "KEYWORDS", label: "Ключевые слова", desc: "Ключевые слова документа.", group: "Сведения о документе" },
  { id: "COMMENTS", instr: "COMMENTS", label: "Примечания", desc: "Описание документа.", group: "Сведения о документе" },
  { id: "NUMWORDS", instr: "NUMWORDS", label: "Число слов", desc: "Количество слов в документе.", group: "Сведения о документе" },
  { id: "NUMCHARS", instr: "NUMCHARS", label: "Число знаков", desc: "Количество символов в документе.", group: "Сведения о документе" },
  { id: "DOCPROPERTY", instr: "DOCPROPERTY", label: "Свойство документа", desc: "Произвольное или стандартное свойство (Company, Manager и др.).", group: "Сведения о документе", defaultSwitch: "Company" },
  { id: "TEMPLATE", instr: "TEMPLATE", label: "Шаблон", desc: "Имя шаблона, на основе которого создан документ.", group: "Сведения о документе" },
  // Ссылки и указатели
  { id: "REF", instr: "REF", label: "Перекрёстная ссылка (REF)", desc: "Вставляет текст закладки.", group: "Ссылки и указатели" },
  { id: "NOTEREF", instr: "NOTEREF", label: "Ссылка на сноску (NOTEREF)", desc: "Вставляет метку существующей сноски.", group: "Ссылки и указатели" },
  { id: "HYPERLINK", instr: "HYPERLINK", label: "Гиперссылка", desc: "Переход по адресу URL или закладке.", group: "Ссылки и указатели" },
  { id: "TOC", instr: "TOC", label: "Оглавление (TOC)", desc: "Автоматически обновляемое оглавление.", group: "Ссылки и указатели", defaultSwitch: '\\o "1-3" \\h' },
  { id: "INDEX", instr: "INDEX", label: "Предметный указатель (INDEX)", desc: "Собирает записи XE в алфавитный указатель.", group: "Ссылки и указатели" },
  { id: "XE", instr: "XE", label: "Запись указателя (XE)", desc: "Скрытая метка элемента предметного указателя.", group: "Ссылки и указатели" },
  { id: "TOA", instr: "TOA", label: "Таблица ссылок (TOA)", desc: "Собирает записи TA по категориям.", group: "Ссылки и указатели" },
  { id: "TA", instr: "TA", label: "Элемент таблицы ссылок (TA)", desc: "Скрытая метка ссылки для TOA.", group: "Ссылки и указатели" },
  { id: "CITATION", instr: "CITATION", label: "Ссылка на источник (CITATION)", desc: "Динамическая цитата из диспетчера источников.", group: "Ссылки и указатели" },
  { id: "BIBLIOGRAPHY", instr: "BIBLIOGRAPHY", label: "Список литературы", desc: "Обновляемая библиография по источникам документа.", group: "Ссылки и указатели" },
  { id: "STYLEREF", instr: "STYLEREF", label: "Ссылка на стиль (STYLEREF)", desc: "Текст ближайшего заголовка указанного уровня.", group: "Ссылки и указатели", defaultSwitch: '"Heading 1"' },
  // Пользователь и прочее
  { id: "USERNAME", instr: "USERNAME", label: "Имя пользователя", desc: "Имя из параметров Word Options.", group: "Пользователь и прочее" },
  { id: "USERINITIALS", instr: "USERINITIALS", label: "Инициалы", desc: "Инициалы пользователя.", group: "Пользователь и прочее" },
  { id: "SYMBOL", instr: "SYMBOL", label: "Символ (SYMBOL)", desc: "Символ по десятичному коду Unicode.", group: "Пользователь и прочее", defaultSwitch: "169" },
  { id: "FORMULA", instr: "=", label: "Формула (=)", desc: "Простое вычисление арифметического выражения.", group: "Пользователь и прочее", defaultSwitch: "2+2" },
  { id: "MERGEFIELD", instr: "MERGEFIELD", label: "Поле слияния", desc: "Заполнитель для слияния данных.", group: "Пользователь и прочее", defaultSwitch: "Имя" },
  { id: "IF", instr: "IF", label: "Условие (IF)", desc: "Условный вывод текста.", group: "Пользователь и прочее", defaultSwitch: '1 = 1 "Да" "Нет"' },
  { id: "QUOTE", instr: "QUOTE", label: "Буквальный текст (QUOTE)", desc: "Вставляет заданный текст как поле.", group: "Пользователь и прочее" },
  { id: "FILLIN", instr: "FILLIN", label: "Запрос (FILLIN)", desc: "Поле-приглашение для заполнения.", group: "Пользователь и прочее" },
  { id: "INFO", instr: "INFO", label: "Инфо-поле (INFO)", desc: "Служебные сведения о документе.", group: "Пользователь и прочее", defaultSwitch: "numwords" },
  { id: "ADVANCE", instr: "ADVANCE", label: "Смещение (ADVANCE)", desc: "Позиционирование последующего текста.", group: "Пользователь и прочее" },
  { id: "REVNUM", instr: "REVNUM", label: "Номер редакции", desc: "Номер текущей версии/правки документа.", group: "Пользователь и прочее" },
  { id: "GOTOBUTTON", instr: "GOTOBUTTON", label: "Кнопка перехода", desc: "Интерактивный переход к закладке.", group: "Пользователь и прочее" },
];

export function formatCustomDate(d: Date, pattern: string): string {
  const m = /\\@\s*"([^"]+)"/.exec(pattern);
  if (!m) return fmtDate(d);
  return m[1]
    .replace(/yyyy/g, String(d.getFullYear()))
    .replace(/yy/g, String(d.getFullYear()).slice(-2))
    .replace(/MM/g, pad(d.getMonth() + 1))
    .replace(/dd/g, pad(d.getDate()))
    .replace(/HH/g, pad(d.getHours()))
    .replace(/mm/g, pad(d.getMinutes()))
    .replace(/ss/g, pad(d.getSeconds()));
}

export function applyTextCaseSwitch(text: string, sw: string): string {
  const m = /\\\*\s*(Upper|Lower|FirstCap|Caps)/i.exec(sw);
  if (!m) return text;
  const k = m[1].toLowerCase();
  if (k === "upper") return text.toUpperCase();
  if (k === "lower") return text.toLowerCase();
  if (k === "firstcap") return text ? text[0].toUpperCase() + text.slice(1) : text;
  if (k === "caps") return text.replace(/(^|\s)([^\s])/g, (_, a, b) => a + b.toUpperCase());
  return text;
}

export interface ExtraFieldCtx {
  words?: number;
  chars?: number;
  sizeKb?: number;
  userName?: string;
  initials?: string;
  templateName?: string;
  docProps?: Record<string, string>;
}

/** Update every [data-field] span inside a DOM root (used by F9 Update All Fields). */
export function updateBodyFieldSpans(root: HTMLElement, v: FieldValues, extra: ExtraFieldCtx = {}): number {
  let count = 0;
  root.querySelectorAll<HTMLElement>("[data-field]").forEach((el) => {
    const rawKind = (el.getAttribute("data-field") || "").trim();
    const kind = rawKind.toLowerCase();
    const sw = el.getAttribute("data-fswitch") || "";
    const now = v.now ?? new Date();
    let res: string | null = null;
    if (KINDS.has(kind)) {
      if ((kind === "date" || kind === "time" || kind === "savedate" || kind === "createdate") && /\\@/.test(sw)) {
        const d = kind === "savedate" ? v.modified ?? now : kind === "createdate" ? v.created ?? now : now;
        res = formatCustomDate(d, sw);
      } else res = fieldValue(kind as FieldKind, v, sw);
    } else if (kind === "printdate") res = formatCustomDate(now, sw);
    else if (kind === "edittime") res = "1 мин";
    else if (kind === "numwords") res = formatNumber(extra.words ?? 0, sw);
    else if (kind === "numchars") res = formatNumber(extra.chars ?? 0, sw);
    else if (kind === "filesize") res = `${Math.max(1, Math.round(extra.sizeKb ?? 1))} КБ`;
    else if (kind === "lastsavedby") res = v.author || extra.userName || "Автор";
    else if (kind === "username") res = extra.userName || v.author || "Автор";
    else if (kind === "userinitials") res = extra.initials || (extra.userName || "А").slice(0, 2).toUpperCase();
    else if (kind === "template") res = extra.templateName || "Normal.dotm";
    else if (kind === "docproperty") {
      const key = sw.replace(/["']/g, "").trim();
      res = extra.docProps?.[key] ?? "";
    } else if (kind === "symbol") {
      const code = parseInt(sw, 10);
      if (Number.isFinite(code) && code > 0) res = String.fromCodePoint(code);
    } else if (kind === "styleref") {
      const h = root.querySelector("h1, h2, h3");
      res = h?.textContent?.trim() ?? "";
    } else if (kind === "quote") {
      res = sw.replace(/^["']|["']$/g, "");
    } else if (kind === "revnum") {
      res = "1";
    } else if (kind === "info" && /numwords/i.test(sw)) {
      res = String(extra.words ?? 0);
    } else if (kind === "=" || kind === "formula") {
      const val = evalSafeArith(sw);
      if (val !== null && Number.isFinite(val)) res = String(+val.toFixed(4));
    }
    if (res !== null) {
      el.textContent = applyTextCaseSwitch(res, sw);
      count++;
    }
  });
  return count;
}

/** Safe recursive-descent arithmetic evaluator (supports +, -, *, /, unary +/-, parentheses, decimals; no eval/Function). */
export function evalSafeArith(raw: string): number | null {
  const s = (raw || "").replace(/\s+/g, "");
  if (!s || !/^[0-9+\-*/().]+$/.test(s)) return null;
  let i = 0;
  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (s[i] === "+" || s[i] === "-") {
      const op = s[i++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const parseTerm = (): number | null => {
    let left = parseFactor();
    if (left === null) return null;
    while (s[i] === "*" || s[i] === "/") {
      const op = s[i++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === "/" && right === 0) return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  };
  const parseFactor = (): number | null => {
    if (s[i] === "+") { i++; return parseFactor(); }
    if (s[i] === "-") { i++; const v = parseFactor(); return v === null ? null : -v; }
    if (s[i] === "(") {
      i++;
      const v = parseExpr();
      if (v === null || s[i] !== ")") return null;
      i++;
      return v;
    }
    const start = i;
    let dots = 0;
    while (i < s.length && ((s[i] >= "0" && s[i] <= "9") || s[i] === ".")) {
      if (s[i] === ".") dots++;
      if (dots > 1) return null;
      i++;
    }
    if (i === start) return null;
    const n = parseFloat(s.slice(start, i));
    return Number.isFinite(n) ? n : null;
  };
  const result = parseExpr();
  return i === s.length && result !== null && Number.isFinite(result) ? result : null;
}

