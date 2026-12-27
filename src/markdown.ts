// Minimal HTML <-> Markdown conversion for the context-menu commands «Copy as Markdown» / «Вставить из Markdown»,
// plus the sanitiser used by «Вставить с объединением форматирования».

export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (n: Node, depth: number): string => {
    if (n.nodeType === 3) return (n.textContent ?? "").replace(/\u200b/g, "");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const inner = () => Array.from(el.childNodes).map((c) => walk(c, depth)).join("");
    switch (el.tagName) {
      case "B": case "STRONG": { const t = inner(); return t.trim() ? `**${t}**` : t; }
      case "I": case "EM": { const t = inner(); return t.trim() ? `*${t}*` : t; }
      case "S": case "DEL": case "STRIKE": { const t = inner(); return t.trim() ? `~~${t}~~` : t; }
      case "CODE": return "`" + inner() + "`";
      case "A": return `[${inner()}](${el.getAttribute("href") ?? ""})`;
      case "BR": return "  \n";
      case "H1": case "H2": case "H3": case "H4": case "H5": case "H6": return "#".repeat(+el.tagName[1]) + " " + inner().trim() + "\n\n";
      case "P": case "DIV": return inner() + "\n\n";
      case "BLOCKQUOTE": return inner().trim().split("\n").map((l) => "> " + l).join("\n") + "\n\n";
      case "UL": case "OL": {
        const ordered = el.tagName === "OL";
        const items = Array.from(el.children).map((li, i) => {
          const body = Array.from(li.childNodes).map((c) => walk(c, depth + 1)).join("").trim();
          return "  ".repeat(depth) + (ordered ? `${i + 1}. ` : "- ") + body;
        });
        return items.join("\n") + "\n" + (depth === 0 ? "\n" : "");
      }
      case "LI": return inner();
      default: return inner();
    }
  };
  return Array.from(doc.body.childNodes).map((n) => walk(n, 0)).join("").replace(/\n{3,}/g, "\n\n").trim();
}

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function inline(s: string): string {
  let t = escHtml(s);
  t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/__([^_]+)__/g, "<b>$1</b>");
  t = t.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>").replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, "$1<i>$2</i>");
  t = t.replace(/~~([^~]+)~~/g, "<s>$1</s>");
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, a, u) => (/^(https?:|mailto:|#)/i.test(u) ? `<a href="${u}">${a}</a>` : a));
  return t;
}
export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let list: "ul" | "ol" | null = null, para: string[] = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    let m: RegExpMatchArray | null;
    if (!line.trim()) { flushPara(); closeList(); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flushPara(); closeList(); const n = Math.min(3, m[1].length); out.push(`<h${n}>${inline(m[2])}</h${n}>`); continue; }
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) { flushPara(); if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); closeList(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    closeList(); para.push(line.trim());
  }
  flushPara(); closeList();
  return out.join("");
}

/** keeps semantic formatting (bold/italic/lists/links...), drops source styles, classes, fonts and colours = "merge formatting" */
export function mergeFormatting(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const KEEP = new Set(["B", "STRONG", "I", "EM", "U", "S", "DEL", "SUB", "SUP", "A", "UL", "OL", "LI", "P", "BR", "H1", "H2", "H3"]);
  const clean = (n: Node): string => {
    if (n.nodeType === 3) return escHtml(n.textContent ?? "");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    if (["SCRIPT", "STYLE", "META", "LINK", "TITLE"].includes(el.tagName)) return "";
    const inner = Array.from(el.childNodes).map(clean).join("");
    if (!KEEP.has(el.tagName)) return el.tagName === "DIV" || el.tagName === "TR" ? inner + "<br>" : inner;
    const t = el.tagName.toLowerCase();
    if (t === "br") return "<br>";
    if (t === "a") { const h = el.getAttribute("href") ?? ""; return /^(https?:|mailto:|#)/i.test(h) ? `<a href="${escHtml(h)}">${inner}</a>` : inner; }
    return `<${t}>${inner}</${t}>`;
  };
  return Array.from(doc.body.childNodes).map(clean).join("");
}
