import type { PageSettings } from "./types";

/**
 * Server-side DOCX import preparation.
 *
 * Mammoth (DOCX -> HTML) drops comments, footnotes/endnotes, tracked
 * insertions/deletions and bookmarks. Before handing the buffer to Mammoth
 * we rewrite `word/document.xml`:
 *  - every such construct is replaced by a marker run whose text is a token
 *    like `§CM12§` carrying a character style "AuraWord Mark";
 *  - footnote/endnote bodies are appended to the document body as
 *    paragraphs with paragraph styles "AuraWord Footnote"/"AuraWord Endnote".
 * Afterwards Mammoth output is post-processed (`postProcessHtml`) turning
 * the marker spans back into real editor markup
 * (`span.aw-comment`, `ins.aw-ins`, `del.aw-del`, `sup.aw-fn`, bookmarks)
 * and returning structured comments/footnotes to the client.
 * All functions here are pure string operations (no DOM), so they are
 * unit-testable without a browser.
 */

export type OrigComment = { author: string; date: string; text: string };
export type OrigRevision = { seq: number; kind: "ins" | "del"; author: string; date: string };
export type ImportedComment = OrigComment & { id: number; quote: string };
export type ImportedNote = { id: number; kind: "footnote" | "endnote"; text: string };

export type PreparedDocx = {
  documentXml: string;
  stylesXml: string;
  page: Partial<PageSettings>;
  revisions: OrigRevision[];
  warnings: string[];
  ctx: {
    comments: Map<string, OrigComment>;
    noteTexts: Map<string, string>; // `${kind}:${origId}` -> plain text
  };
};

export const IMPORT_STYLE_MAP: string[] = [
  "p[style-name='Title'] => h1.title:fresh",
  "p[style-name='Subtitle'] => p.subtitle:fresh",
  "p[style-name='Quote'] => blockquote:fresh",
  "p[style-name='Intense Quote'] => blockquote.intense:fresh",
  "p[style-name='Caption'] => p.caption:fresh",
  "p[style-name='No Spacing'] => p.nospace:fresh",
  "p[style-name='Heading 7'] => p.aw-h7:fresh",
  "p[style-name='Heading 8'] => p.aw-h8:fresh",
  "p[style-name='Heading 9'] => p.aw-h9:fresh",
  "r[style-name='AuraWord Mark'] => span.aw-mark:fresh",
  "p[style-name='AuraWord Footnote'] => p.aw-footnote-para:fresh",
  "p[style-name='AuraWord Endnote'] => p.aw-endnote-para:fresh",
  "u => u",
  "strike => s",
];

const TOKEN_RE = /§\/?(?:CM|FN|EN|INS|DEL|BM|FNT|ENT)[^§]*§/g;

export function decodeXmlEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function escapeXmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeXmlAttr(s: string): string {
  return escapeXmlText(s).replace(/"/g, "&quot;");
}

function attr(tagAttrs: string, name: string): string {
  const m = tagAttrs.match(new RegExp(`\\bw:${name}="([^"]*)"`)) ?? tagAttrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decodeXmlEntities(m[1]) : "";
}

/** Plain text of every `<w:p>` in a fragment (w:t contents, tabs/breaks honoured). */
export function paragraphTexts(xml: string): string[] {
  const out: string[] = [];
  const re = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const inner = m[1]
      .replace(/<w:tab\b[^>]*(?:\/>|>[\s\S]*?<\/w:tab>)/g, "\t")
      .replace(/<w:br\b[^>]*(?:\/>|>[\s\S]*?<\/w:br>)/g, "\n")
      .replace(/<w:cr\b[^>]*(?:\/>|>[\s\S]*?<\/w:cr>)/g, "\n");
    const texts: string[] = [];
    const tre = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let t: RegExpExecArray | null;
    while ((t = tre.exec(inner))) texts.push(decodeXmlEntities(t[1]));
    out.push(texts.join(""));
  }
  return out;
}

function rawParagraphs(xml: string): string[] {
  return xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
}

const twipsToCm = (twips: number) => Math.round((twips / 1440) * 2.54 * 100) / 100;

const PAGE_KNOWN: [PageSettings["size"], number, number][] = [
  ["A4", 11906, 16838],
  ["Letter", 12240, 15840],
  ["Legal", 12240, 20160],
  ["A3", 16838, 23811],
];

export function parseSection(xml: string): Partial<PageSettings> {
  const page: Partial<PageSettings> = {};
  const pgSzMatches = [...xml.matchAll(/<w:pgSz\b([^>]*)\/?>/g)];
  const pgSz = pgSzMatches.length ? pgSzMatches[pgSzMatches.length - 1][1] : "";
  const w = parseInt(attr(pgSz, "w"), 10) || 0;
  const h = parseInt(attr(pgSz, "h"), 10) || 0;
  if (w && h) {
    const orient = attr(pgSz, "orient") === "landscape" ? "landscape" : "portrait";
    page.orientation = orient;
    const [pw, ph] = orient === "landscape" ? [h, w] : [w, h];
    let best = PAGE_KNOWN[0];
    let bestDiff = Infinity;
    for (const [name, kw, kh] of PAGE_KNOWN) {
      const d = Math.abs(kw - pw) + Math.abs(kh - ph);
      if (d < bestDiff) { bestDiff = d; best = [name, kw, kh]; }
    }
    page.size = best[0];
  }
  const mar = xml.match(/<w:pgMar\b([^>]*)\/?>/)?.[1] ?? "";
  const margins: PageSettings["margins"] = { top: 2.54, bottom: 2.54, left: 2.54, right: 2.54 };
  let hasMargins = false;
  for (const side of ["top", "right", "bottom", "left"] as const) {
    const v = parseInt(attr(mar, side), 10);
    if (Number.isFinite(v) && v >= 0) { margins[side] = twipsToCm(v); hasMargins = true; }
  }
  if (hasMargins) page.margins = margins;
  const cols = parseInt(attr(xml.match(/<w:cols\b([^>]*)\/?>/)?.[1] ?? "", "num"), 10);
  if (Number.isFinite(cols) && cols >= 1 && cols <= 4) page.columns = cols;
  return page;
}

function tokenRun(token: string): string {
  return `<w:r><w:rPr><w:rStyle w:val="AwMark"/></w:rPr><w:t xml:space="preserve">${token}</w:t></w:r>`;
}

function injectStrike(inner: string): string {
  return inner.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, (run) => {
    if (/<w:strike\b/.test(run)) return run;
    if (/<w:rPr\s*\/>/.test(run)) return run.replace(/<w:rPr\s*\/>/, "<w:rPr><w:strike/></w:rPr>");
    if (/<w:rPr\b[^>]*>/.test(run)) return run.replace(/(<w:rPr\b[^>]*>)/, "$1<w:strike/>");
    return run.replace(/(<w:r\b[^>]*>)/, "$1<w:rPr><w:strike/></w:rPr>");
  });
}

function tagNoteParagraphs(paras: string[], styleId: string, token: string): string {
  let firstDone = false;
  return paras.map((p) => {
    let out = p;
    if (/<w:pPr\b[^>]*>/.test(out)) out = out.replace(/(<w:pPr\b[^>]*>)/, `$1<w:pStyle w:val="${styleId}"/>`);
    else out = out.replace(/(<w:p\b[^>]*>)/, `$1<w:pPr><w:pStyle w:val="${styleId}"/></w:pPr>`);
    if (!firstDone) {
      firstDone = true;
      out = /<\/w:pPr>/.test(out)
        ? out.replace(/(<\/w:pPr>)/, `$1${token}`)
        : out.replace(/(<w:p\b[^>]*>)/, `$1${token}`);
    }
    return out;
  }).join("");
}

export function prepareParts(parts: Map<string, string>): PreparedDocx {
  const warnings: string[] = [];
  const documentXml0 = parts.get("word/document.xml") ?? "";
  const comments = new Map<string, OrigComment>();
  const commentsXml = parts.get("word/comments.xml") ?? "";
  if (commentsXml) {
    for (const m of commentsXml.matchAll(/<w:comment\b([^>]*)>([\s\S]*?)<\/w:comment>/g)) {
      const id = attr(m[1], "id");
      if (!id) continue;
      comments.set(id, {
        author: attr(m[1], "author") || "Автор",
        date: attr(m[1], "date"),
        text: paragraphTexts(m[2]).join("\n").trim(),
      });
    }
  }

  const noteTexts = new Map<string, string>();
  const appendParas: string[] = [];
  const collectNotes = (xml: string, kind: "footnote" | "endnote", tag: string, styleId: string, prefix: string) => {
    if (!xml) return;
    for (const m of xml.matchAll(new RegExp(`<w:${tag}\\b([^>]*)>([\\s\\S]*?)</w:${tag}>`, "g"))) {
      const attrs = m[1];
      const id = attr(attrs, "id");
      const type = attr(attrs, "type");
      if (!id || type === "separator" || type === "continuationSeparator" || type === "continuationNotice") continue;
      const text = paragraphTexts(m[2]).join("\n").trim();
      noteTexts.set(`${kind}:${id}`, text);
      const paras = rawParagraphs(m[2]);
      if (paras.length) appendParas.push(tagNoteParagraphs(paras, styleId, tokenRun(`§${prefix}${id}§`)));
    }
  };
  collectNotes(parts.get("word/footnotes.xml") ?? "", "footnote", "footnote", "AwFootnote", "FNT");
  collectNotes(parts.get("word/endnotes.xml") ?? "", "endnote", "endnote", "AwEndnote", "ENT");

  let xml = documentXml0;
  xml = xml.replace(/<w:(?:ins|del)\b[^>]*\/>/g, "");
  // Tempered segments keep each match inside a single <w:r> run.
  xml = xml.replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:commentReference\b(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, "");
  xml = xml.replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:footnoteReference\b[^>]*w:id="(\d+)"(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, (_m, id: string) => tokenRun(`§FN${id}§`));
  xml = xml.replace(/<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:endnoteReference\b[^>]*w:id="(\d+)"(?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, (_m, id: string) => tokenRun(`§EN${id}§`));
  xml = xml.replace(/<w:commentRangeStart\b[^>]*w:id="(\d+)"[^>]*(?:\/>|>[\s\S]*?<\/w:commentRangeStart>)/g, (_m, id: string) => tokenRun(`§CM${id}§`));
  xml = xml.replace(/<w:commentRangeEnd\b[^>]*w:id="(\d+)"[^>]*(?:\/>|>[\s\S]*?<\/w:commentRangeEnd>)/g, (_m, id: string) => tokenRun(`§/CM${id}§`));
  xml = xml.replace(/<w:bookmarkStart\b[^>]*w:name="([^"]+)"[^>]*(?:\/>|>[\s\S]*?<\/w:bookmarkStart>)/g, (_m, name: string) => tokenRun(`§BM${encodeURIComponent(name)}§`));
  xml = xml.replace(/<w:bookmarkEnd\b[^>]*\/>/g, "");

  const revisions: OrigRevision[] = [];
  let revSeq = 0;
  xml = xml.replace(/<w:ins\b([^>]*)>([\s\S]*?)<\/w:ins>/g, (_m, attrs: string, inner: string) => {
    const seq = ++revSeq;
    revisions.push({ seq, kind: "ins", author: attr(attrs, "author") || "Автор", date: attr(attrs, "date") });
    return `${tokenRun(`§INS${seq}§`)}${inner}${tokenRun(`§/INS${seq}§`)}`;
  });
  xml = xml.replace(/<w:del\b([^>]*)>([\s\S]*?)<\/w:del>/g, (_m, attrs: string, inner: string) => {
    const seq = ++revSeq;
    revisions.push({ seq, kind: "del", author: attr(attrs, "author") || "Автор", date: attr(attrs, "date") });
    const cleaned = injectStrike(
      inner.replace(/<w:delInstrText\b[^>]*>[\s\S]*?<\/w:delInstrText>/g, "").replace(/<w:delText\b/g, "<w:t").replace(/<\/w:delText>/g, "</w:t>"),
    );
    return `${tokenRun(`§DEL${seq}§`)}${cleaned}${tokenRun(`§/DEL${seq}§`)}`;
  });
  if (revisions.length) warnings.push(`Обнаружено исправлений (Track Changes): ${revisions.length} — они показаны как вставки/удаления; примите или отклоните их в редакторе.`);

  if (appendParas.length && xml.includes("</w:body>")) xml = xml.replace("</w:body>", appendParas.join("") + "</w:body>");

  const styleDefs =
    `<w:style w:type="character" w:styleId="AwMark"><w:name w:val="AuraWord Mark"/></w:style>` +
    `<w:style w:type="paragraph" w:styleId="AwFootnote"><w:name w:val="AuraWord Footnote"/></w:style>` +
    `<w:style w:type="paragraph" w:styleId="AwEndnote"><w:name w:val="AuraWord Endnote"/></w:style>`;
  let stylesXml = parts.get("word/styles.xml") ?? "";
  if (stylesXml.includes("</w:styles>")) stylesXml = stylesXml.replace("</w:styles>", styleDefs + "</w:styles>");
  else stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${styleDefs}</w:styles>`;

  const page = parseSection(documentXml0);
  const headerTexts: string[] = [];
  const footerTexts: string[] = [];
  for (const key of [...parts.keys()].sort()) {
    if (/^word\/header\d*\.xml$/.test(key)) headerTexts.push(...paragraphTexts(parts.get(key) ?? ""));
    if (/^word\/footer\d*\.xml$/.test(key)) footerTexts.push(...paragraphTexts(parts.get(key) ?? ""));
  }
  const header = headerTexts.map((t) => t.trim()).filter(Boolean).join(" ").trim();
  const footer = footerTexts.map((t) => t.trim()).filter(Boolean).join(" ").trim();
  if (header) page.header = header;
  if (footer) page.footer = footer;

  return { documentXml: xml, stylesXml, page, revisions, warnings, ctx: { comments, noteTexts } };
}

function decodeHtml(s: string): string {
  return decodeXmlEntities(s.replace(/&#39;/g, "'"));
}

function stripTags(html: string): string {
  return decodeHtml(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, ""));
}

const MARK_SPAN = (token: string) => new RegExp(`<span[^>]*class="[^"]*aw-mark[^"]*"[^>]*>${token}<\\/span>`, "g");

export function postProcessHtml(
  htmlIn: string,
  prep: PreparedDocx,
): { html: string; comments: ImportedComment[]; notes: ImportedNote[] } {
  let html = htmlIn;
  const noteEntries = new Map<string, string>(); // `${kind}:${origId}` -> text
  const extractNoteParas = (cls: string, kind: "footnote" | "endnote", prefix: string) => {
    const re = new RegExp(`<p[^>]*class="[^"]*${cls}[^"]*"[^>]*>([\\s\\S]*?)</p>`, "g");
    const found: { orig: string; text: string }[] = [];
    html = html.replace(re, (_m, inner: string) => {
      const tok = inner.match(new RegExp(`§${prefix}(\\d+)§`));
      const text = stripTags(inner.replace(MARK_SPAN(`§${prefix}[^§]*§`), "")).replace(TOKEN_RE, "").trim();
      if (tok) { found.push({ orig: tok[1], text }); noteEntries.set(`${kind}:${tok[1]}`, text); }
      return "";
    });
    return found;
  };
  extractNoteParas("aw-footnote-para", "footnote", "FNT");
  extractNoteParas("aw-endnote-para", "endnote", "ENT");

  // Placeholders survive the regex passes below without touching real text.
  const PH = (s: string) => `\u0001${s}\u0002`;
  html = html.replace(MARK_SPAN("§CM(\\d+)§"), (_m, id: string) => PH(`CM${id}`));
  html = html.replace(MARK_SPAN("§/CM(\\d+)§"), (_m, id: string) => PH(`/CM${id}`));
  for (const r of prep.revisions) {
    html = html.replace(MARK_SPAN(`§${r.kind.toUpperCase()}${r.seq}§`), PH(`${r.kind.toUpperCase()}${r.seq}`));
    html = html.replace(MARK_SPAN(`§/${r.kind.toUpperCase()}${r.seq}§`), PH(`/${r.kind.toUpperCase()}${r.seq}`));
  }

  const comments: ImportedComment[] = [];
  const commentSeq = new Map<string, number>();
  html = html.replace(/\u0001CM(\d+)\u0002([\s\S]*?)\u0001\/CM\1\u0002/g, (_m, orig: string, inner: string) => {
    let seq = commentSeq.get(orig);
    if (seq == null) {
      seq = commentSeq.size + 1;
      commentSeq.set(orig, seq);
      const meta = prep.ctx.comments.get(orig);
      comments.push({
        id: seq,
        author: meta?.author || "Автор",
        date: meta?.date || new Date().toISOString(),
        text: meta?.text || "",
        quote: stripTags(inner).slice(0, 80),
      });
    }
    return `<span class="aw-comment" data-cid="${seq}">${inner}</span>`;
  });
  html = html.replace(/\u0001\/?CM\d+\u0002/g, "");

  const revBySeq = new Map(prep.revisions.map((r) => [r.seq, r]));
  html = html.replace(/\u0001(INS|DEL)(\d+)\u0002([\s\S]*?)\u0001\/(?:INS|DEL)\2\u0002/g, (_m, kind: string, seqS: string, inner: string) => {
    const rev = revBySeq.get(Number(seqS));
    const tag = kind === "INS" ? "ins" : "del";
    const cls = kind === "INS" ? "aw-ins" : "aw-del";
    const author = escapeXmlAttr(rev?.author || "Автор");
    const date = escapeXmlAttr(rev?.date || "");
    return `<${tag} class="${cls}" data-author="${author}" data-date="${date}">${inner}</${tag}>`;
  });
  html = html.replace(/\u0001\/?(?:INS|DEL)\d+\u0002/g, "");

  const notes: ImportedNote[] = [];
  let globalNoteSeq = 0;
  const displayByKind: Record<string, number> = { footnote: 0, endnote: 0 };
  const convertMarkers = (kind: "footnote" | "endnote", code: string) => {
    html = html.replace(MARK_SPAN(`§${code}(\\d+)§`), (_m, orig: string) => {
      const id = ++globalNoteSeq;
      const n = ++displayByKind[kind];
      notes.push({ id, kind, text: noteEntries.get(`${kind}:${orig}`) ?? prep.ctx.noteTexts.get(`${kind}:${orig}`) ?? "" });
      const anchor = kind === "footnote" ? "fn" : "en";
      return `<sup class="aw-fn" data-fn="${id}" data-kind="${kind}"><a href="#${anchor}-${n}">${n}</a></sup>`;
    });
  };
  convertMarkers("footnote", "FN");
  convertMarkers("endnote", "EN");

  html = html.replace(MARK_SPAN("§BM([^§]*)§"), (_m, name: string) => {
    const decoded = (() => { try { return decodeURIComponent(name); } catch { return name; } })();
    const id = "bm-" + decoded.replace(/[^\w-]/g, "_");
    return `<a data-bookmark="${escapeXmlAttr(decoded)}" id="${id}"></a>`;
  });
  html = html.replace(/<span[^>]*class="[^"]*aw-mark[^"]*"[^>]*>([\s\S]*?)<\/span>/g, "$1");
  html = html.replace(TOKEN_RE, "");
  return { html, comments, notes };
}
