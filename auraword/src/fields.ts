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
  const t: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let s = "";
  for (const [v, r] of t) while (n >= v) { s += r; n -= v; }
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
    case "date": return fmtDate(now);
    case "time": return fmtTime(now);
    case "savedate": { const d = v.modified ?? now; return `${fmtDate(d)} ${fmtTime(d)}`; }
    case "createdate": { const d = v.created ?? now; return `${fmtDate(d)} ${fmtTime(d)}`; }
    case "filename": return v.filename;
    case "title": return v.title;
    case "author": return v.author;
    case "subject": return v.subject;
    case "keywords": return v.keywords;
    case "comments": return v.comments;
  }
}

export const fieldSpan = (kind: FieldKind, cached = "", sw = ""): string => `<span data-field="${kind}"${sw ? ` data-fswitch="${escA(sw)}"` : ""} contenteditable="false">${esc(cached || (kind === "page" ? "1" : kind === "numpages" ? "1" : BY_KIND.get(kind)!.label))}</span>`;

/** update cached results of all fields inside an HTML fragment (used for page rendering and before export) */
export function fillFields(html: string, v: FieldValues): string {
  if (!html.includes("data-field")) return html;
  return html.replace(/<span\b([^>]*\bdata-field="([a-z]+)"[^>]*)>[^<]*<\/span>/g, (all, attrs: string, kind: string) => {
    if (!KINDS.has(kind)) return all;
    const sw = /data-fswitch="([^"]*)"/.exec(attrs)?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, "&") ?? null;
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
    const kind = e.getAttribute("data-field");
    if (tag === "span" && kind && KINDS.has(kind)) {
      fields++;
      const def = BY_KIND.get(kind as FieldKind)!;
      const sw = e.getAttribute("data-fswitch") ?? "";
      const base = def.instr + (sw ? " " + sw : "");
      return fieldRuns(base, fieldValue(kind as FieldKind, v, sw), f);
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
const kindOfInstr = (instr: string): { kind: FieldKind; sw: string } | null => {
  const t = instr.trim();
  for (const [re, k] of FIELD_BY_INSTR) if (re.test(t)) { const m = /\\\*\s*(roman|ROMAN|alphabetic|ALPHABETIC|arabic)/.exec(t); return { kind: k, sw: m && m[1] !== "arabic" ? `\\* ${m[1]}` : "" }; }
  return null;
};
const JC_CSS: Record<string, string> = { center: "center", right: "right", end: "right", both: "justify", left: "left", start: "left" };

/** header/footer XML → editor HTML. Complex fields and fldSimple become data-field spans; unknown fields keep their cached text. */
export function hfOoxmlToHtml(xml: string): { html: string; fields: number } {
  const d = new DOMParser().parseFromString(xml, "application/xml");
  let fields = 0;
  const paras = Array.from(d.getElementsByTagNameNS(W, "p"));
  const out: string[] = [];
  for (const p of paras) {
    let html = "";
    // state machine for complex fields
    let depth = 0, instr = "", phase: "none" | "instr" | "result" = "none", cached = "";
    const flushField = () => {
      const k = kindOfInstr(instr);
      if (k) { fields++; html += fieldSpan(k.kind, cached, k.sw); } else html += esc(cached);
      instr = ""; cached = ""; phase = "none";
    };
    const emitRun = (r: Element) => {
      const rp = Array.from(r.children).find((c) => c.localName === "rPr");
      const on = (n: string) => { const e = rp && Array.from(rp.children).find((c) => c.localName === n); return !!e && !["0", "false", "off"].includes((wattr(e, "val") ?? "true").toLowerCase()); };
      const col = rp && Array.from(rp.children).find((c) => c.localName === "color");
      const szE = rp && Array.from(rp.children).find((c) => c.localName === "sz");
      let txt = "";
      for (const c of Array.from(r.children)) {
        if (c.localName === "fldChar") {
          const t = wattr(c, "fldCharType");
          if (t === "begin") { depth++; instr = ""; cached = ""; phase = "instr"; }
          else if (t === "separate") phase = "result";
          else if (t === "end") { if (depth > 0) { depth--; flushField(); } }
        } else if (c.localName === "instrText") { if (phase === "instr") instr += c.textContent ?? ""; }
        else if (c.localName === "t") { if (phase === "instr") continue; txt += esc(c.textContent ?? ""); if (phase === "result") cached += c.textContent ?? ""; }
        else if (c.localName === "tab") txt += "\t";
        else if (c.localName === "br") txt += "<br>";
      }
      if (phase === "result" || !txt) return;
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
    const ppr = Array.from(p.children).find((c) => c.localName === "pPr");
    const jc = ppr && Array.from(ppr.children).find((c) => c.localName === "jc");
    const al = JC_CSS[wattr(jc, "val") ?? ""];
    out.push(`<p${al ? ` style="text-align:${al}"` : ""}>${html || "<br>"}</p>`);
  }
  const html = out.join("");
  return { html: /^(<p><br><\/p>)*$/.test(html) ? "" : html, fields };
}
