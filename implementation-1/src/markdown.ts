/** Small, dependency-free HTML <-> Markdown converters used by the context menu (Copy as Markdown / Paste from Markdown). */

const escMd = (s: string) => s.replace(/([\\`*_[\]])/g, "\\$1");
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function inline(n: Node): string {
  if (n.nodeType === 3) return escMd((n.textContent ?? "").replace(/\s+/g, " "));
  if (n.nodeType !== 1) return "";
  const el = n as HTMLElement, tag = el.tagName.toLowerCase();
  const kids = () => Array.from(el.childNodes).map(inline).join("");
  const st = el.style;
  let out: string;
  switch (tag) {
    case "br": return "  \n";
    case "b": case "strong": out = wrap(kids(), "**"); break;
    case "i": case "em": out = wrap(kids(), "*"); break;
    case "s": case "strike": case "del": out = wrap(kids(), "~~"); break;
    case "code": out = "`" + (el.textContent ?? "") + "`"; break;
    case "a": out = `[${kids()}](${el.getAttribute("href") ?? ""})`; break;
    case "img": out = `![${el.getAttribute("alt") ?? ""}](${el.getAttribute("src")?.startsWith("data:") ? "image" : el.getAttribute("src") ?? ""})`; break;
    default: out = kids();
  }
  if (st && (tag === "span" || tag === "font")) {
    if (parseInt(st.fontWeight || "400") >= 600 || st.fontWeight === "bold") out = wrap(out, "**");
    if (st.fontStyle === "italic") out = wrap(out, "*");
    if (st.textDecorationLine?.includes("line-through")) out = wrap(out, "~~");
  }
  return out;
}
const wrap = (s: string, m: string) => (s.trim() ? s.replace(/^(\s*)(.*?)(\s*)$/s, `$1${m}$2${m}$3`) : s);

function block(el: HTMLElement, out: string[], ctx = { list: "", depth: 0 }) {
  const tag = el.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) { out.push("#".repeat(+tag[1]) + " " + inline(el).trim(), ""); return; }
  if (tag === "ul" || tag === "ol") {
    Array.from(el.children).forEach((li, i) => {
      const mark = tag === "ol" ? `${i + 1}.` : "-";
      const own = Array.from(li.childNodes).filter((c) => !(c.nodeType === 1 && /^(ul|ol)$/i.test((c as HTMLElement).tagName))).map(inline).join("").trim();
      out.push("  ".repeat(ctx.depth) + mark + " " + own);
      Array.from(li.children).filter((c) => /^(ul|ol)$/i.test(c.tagName)).forEach((c) => block(c as HTMLElement, out, { list: tag, depth: ctx.depth + 1 }));
    });
    if (!ctx.depth) out.push("");
    return;
  }
  if (tag === "table") {
    const rows = Array.from(el.querySelectorAll("tr")).map((tr) => Array.from(tr.children).map((c) => inline(c).trim().replace(/\|/g, "\\|") || " "));
    if (!rows.length) return;
    out.push("| " + rows[0].join(" | ") + " |", "| " + rows[0].map(() => "---").join(" | ") + " |");
    rows.slice(1).forEach((r) => out.push("| " + r.join(" | ") + " |"));
    out.push(""); return;
  }
  if (tag === "blockquote") { out.push("> " + inline(el).trim(), ""); return; }
  if (tag === "pre") { out.push("```", el.textContent ?? "", "```", ""); return; }
  if (tag === "hr") { out.push("---", ""); return; }
  if (/^(div|section|article|body)$/.test(tag) && Array.from(el.children).some((c) => /^(p|div|h[1-6]|ul|ol|table|blockquote|pre)$/i.test(c.tagName))) {
    Array.from(el.childNodes).forEach((c) => { if (c.nodeType === 1) block(c as HTMLElement, out, ctx); else if ((c.textContent ?? "").trim()) out.push(inline(c).trim(), ""); });
    return;
  }
  const t = inline(el).trim();
  if (t || tag === "p") out.push(t, "");
}

/** Converts a DOM fragment (e.g. the current selection contents) into Markdown. */
export function htmlToMarkdown(frag: DocumentFragment | HTMLElement): string {
  const out: string[] = [];
  const nodes = Array.from(frag.childNodes);
  let loose = "";
  const flush = () => { if (loose.trim()) out.push(loose.trim(), ""); loose = ""; };
  nodes.forEach((n) => {
    if (n.nodeType === 1 && /^(p|div|h[1-6]|ul|ol|table|blockquote|pre|hr|section)$/i.test((n as HTMLElement).tagName)) { flush(); block(n as HTMLElement, out); }
    else loose += inline(n);
  });
  flush();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function mdInline(s: string): string {
  let h = escHtml(s);
  h = h.replace(/`([^`]+)`/g, "<code>$1</code>");
  h = h.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, a, u) => (/^(https?:|data:image\/)/i.test(u) ? `<img alt="${a}" src="${u}">` : a));
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, t, u) => (/^(https?:|mailto:|#)/i.test(u) ? `<a href="${u}">${t}</a>` : t));
  h = h.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a, b) => `<b>${a ?? b}</b>`);
  h = h.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>").replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, "$1<i>$2</i>");
  h = h.replace(/~~([^~]+)~~/g, "<s>$1</s>");
  return h.replace(/\\([\\`*_[\]])/g, "$1");
}

/** Converts Markdown source to HTML understood by the editor. */
export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0, para: string[] = [];
  const flushP = () => { if (para.length) { out.push("<p>" + para.map(mdInline).join("<br>") + "</p>"); para = []; } };
  while (i < lines.length) {
    const l = lines[i];
    let m: RegExpExecArray | null;
    if (/^\s*$/.test(l)) { flushP(); i++; continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { flushP(); out.push(`<h${m[1].length}>${mdInline(m[2].trim())}</h${m[1].length}>`); i++; continue; }
    if (/^```/.test(l)) { flushP(); const buf: string[] = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push("<pre>" + escHtml(buf.join("\n")) + "</pre>"); continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { flushP(); out.push("<hr>"); i++; continue; }
    if (/^>\s?/.test(l)) { flushP(); const buf: string[] = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, "")); out.push("<blockquote>" + buf.map(mdInline).join("<br>") + "</blockquote>"); continue; }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      flushP();
      const ordered = /^\s*\d+[.)]\s+/.test(l), items: string[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, ""));
      const tg = ordered ? "ol" : "ul";
      out.push(`<${tg}>` + items.map((t) => `<li>${mdInline(t)}</li>`).join("") + `</${tg}>`);
      continue;
    }
    if (/^\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flushP();
      const cells = (s: string) => s.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      const head = cells(l); i += 2; const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push('<table style="border-collapse:collapse;width:100%"><tbody><tr>' + head.map((c) => `<td style="border:1px solid #000;padding:4px"><b>${mdInline(c)}</b></td>`).join("") + "</tr>" + rows.map((r) => "<tr>" + r.map((c) => `<td style="border:1px solid #000;padding:4px">${mdInline(c)}</td>`).join("") + "</tr>").join("") + "</tbody></table><p><br></p>");
      continue;
    }
    para.push(l.replace(/\s{2,}$/, "")); i++;
  }
  flushP();
  return out.join("");
}
