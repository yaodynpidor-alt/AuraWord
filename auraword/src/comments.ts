/* Real DOCX comments (DOCX-002): word/comments.xml + word/commentsExtended.xml (threads / resolved) + commentRangeStart/End/commentReference anchors in document.xml.
 * Before this module comments only existed in React state: they were NOT written to the file and were counted as "unsupported" on import. */
import type { Comment } from "./types";

export const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const W14 = "http://schemas.microsoft.com/office/word/2010/wordml", W15 = "http://schemas.microsoft.com/office/word/2012/wordml";
export const CT_COMMENTS = "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml";
export const CT_COMMENTS_EXT = "application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml";
export const REL_COMMENTS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments";
export const REL_COMMENTS_EXT = "http://schemas.microsoft.com/office/2011/relationships/commentsExtended";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isoNow = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
// eslint-disable-next-line no-control-regex
const xmlSafe = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
export const initialsOf = (a: string) => (a.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase() || "A");
const paraId = (i: number) => (0x10000000 + i).toString(16).toUpperCase().padStart(8, "0");

/** one Word comment entry: a top-level comment or a reply (parent = index of the top-level entry) */
export interface OutComment { id: number; text: string; author: string; iso: string; parent?: number; done?: boolean }

/** allocate Word ids for a comment and its replies (in the order Word expects: parent first) */
export function flattenComment(c: Comment, next: () => number): OutComment[] {
  const first = next();
  const out: OutComment[] = [{ id: first, text: c.text, author: c.author || "AuraWord", iso: c.iso || isoNow(), done: !!c.resolved }];
  for (const r of c.replies) out.push({ id: next(), text: r.text, author: r.author || c.author || "AuraWord", iso: r.iso || isoNow(), parent: first, done: !!c.resolved });
  return out;
}
export function rangeXml(ids: number[], inner: string): string {
  return ids.map((i) => `<w:commentRangeStart w:id="${i}"/>`).join("") + inner + ids.map((i) => `<w:commentRangeEnd w:id="${i}"/>`).join("") + ids.map((i) => `<w:r><w:commentReference w:id="${i}"/></w:r>`).join("");
}
export function commentsXml(list: OutComment[]): string {
  const body = list.map((c, i) => {
    const paras = xmlSafe(c.text).split(/\r?\n/);
    const ps = paras.map((t, k) => `<w:p${k === paras.length - 1 ? ` w14:paraId="${paraId(i)}"` : ""}>${k === 0 ? '<w:r><w:annotationRef/></w:r>' : ""}<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`).join("");
    return `<w:comment w:id="${c.id}" w:author="${esc(c.author)}" w:date="${c.iso}" w:initials="${esc(initialsOf(c.author))}">${ps}</w:comment>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:comments xmlns:w="${W_NS}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="${W14}" mc:Ignorable="w14">${body}</w:comments>`;
}
export function commentsExtendedXml(list: OutComment[]): string {
  const idx = new Map(list.map((c, i) => [c.id, i]));
  const items = list.map((c, i) => `<w15:commentEx w15:paraId="${paraId(i)}"${c.parent !== undefined ? ` w15:paraIdParent="${paraId(idx.get(c.parent)!)}"` : ""} w15:done="${c.done ? 1 : 0}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w15:commentsEx xmlns:w15="${W15}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w15">${items}</w15:commentsEx>`;
}

/* ---------------- import ---------------- */
export interface ReadComments { list: Comment[]; /** Word comment id → editor id (top-level only; replies have no range of their own in the editor) */ anchors: Map<string, string>; replyIds: Set<string> }
const attr = (e: Element, n: string, ns = W_NS) => {
  const pref = ns === W15 ? "w15:" : ns === W14 ? "w14:" : "w:";
  return e.getAttributeNS(ns, n) ?? e.getAttribute(pref + n) ?? undefined;
};
export const fmtTime = (iso: string, locale?: string): string => { const d = new Date(iso); const loc = locale || (typeof document !== "undefined" ? document.documentElement.lang : "") || undefined; return isNaN(+d) ? "" : d.toLocaleString(loc, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }); };

export function readComments(commentsXmlText: string | undefined, extXmlText: string | undefined, parse: (x: string) => Document): ReadComments {
  const res: ReadComments = { list: [], anchors: new Map(), replyIds: new Set() };
  if (!commentsXmlText) return res;
  const doc = parse(commentsXmlText);
  const ext = extXmlText ? parse(extXmlText) : null;
  const exInfo = new Map<string, { parent?: string; done: boolean }>();
  if (ext) for (const e of Array.from(ext.getElementsByTagNameNS("*", "commentEx"))) { const id = attr(e, "paraId", W15); if (id) exInfo.set(id, { parent: attr(e, "paraIdParent", W15), done: attr(e, "done", W15) === "1" }); }
  type Raw = { id: string; text: string; author: string; iso: string; paraId?: string };
  const raws: Raw[] = [];
  for (const c of Array.from(doc.getElementsByTagNameNS(W_NS, "comment"))) {
    const paras = Array.from(c.getElementsByTagNameNS(W_NS, "p"));
    const text = paras.map((p) => {
      let s = "";
      for (const el of Array.from(p.getElementsByTagName("*"))) {
        if (el.localName === "t") s += el.textContent ?? "";
        else if (el.localName === "tab") s += "\t";
        else if (el.localName === "br" || el.localName === "cr") s += "\n";
      }
      return s;
    }).join("\n").trim();
    const last = paras[paras.length - 1];
    raws.push({ id: attr(c, "id") ?? "", text, author: attr(c, "author") ?? "", iso: attr(c, "date") ?? "", paraId: last ? attr(last, "paraId", W14) : undefined });
  }
  const byPara = new Map(raws.filter((r) => r.paraId).map((r) => [r.paraId!, r]));
  const parentOf = (r: Raw): Raw | undefined => { const p = r.paraId ? exInfo.get(r.paraId)?.parent : undefined; return p ? byPara.get(p) : undefined; };
  const top = new Map<string, Comment>();
  for (const r of raws) {
    if (parentOf(r)) continue;
    const c: Comment = { id: "w" + r.id, text: r.text, quote: "", author: r.author, time: fmtTime(r.iso), iso: r.iso || undefined, resolved: r.paraId ? exInfo.get(r.paraId)?.done : false, replies: [] };
    top.set(r.id, c); res.list.push(c); res.anchors.set(r.id, c.id);
  }
  for (const r of raws) {
    const p = parentOf(r);
    if (!p) continue;
    res.replyIds.add(r.id);
    (top.get(p.id) ?? [...top.values()][0])?.replies.push({ text: r.text, time: fmtTime(r.iso), author: r.author, iso: r.iso || undefined });
  }
  return res;
}
