/* HTML sanitizer (allowlist). Everything that enters the editor from outside — opened .html files, clipboard HTML, recovery payloads,
 * HTML produced by the DOCX readers — passes through here BEFORE it is placed into the live DOM.
 *
 *  external: strict. Only text-document markup; no class / data-* / id / contenteditable, no SVG / MathML / forms / media.
 *  internal: the same plus the structures AuraWord itself generates (SmartArt, shapes, equations, tracked changes, comments,
 *            page breaks, fields). Tags and attributes are still allowlisted; URLs and styles are still filtered.
 * The input is parsed with DOMParser (inert document: no script execution, no resource loading). */

const HTML_TAGS = new Set("a abbr b bdi bdo big blockquote br caption cite code col colgroup dd del dfn div dl dt em figcaption figure font h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s samp small span strike strong sub sup table tbody td tfoot th thead tr tt u ul var wbr".split(" "));
/** unsafe elements are removed together with their content */
const DROP_WITH_CONTENT = new Set("script style iframe frame frameset object embed applet link meta base template noscript noembed noframes xmp plaintext title head form input button textarea select option optgroup datalist audio video source track canvas portal dialog slot param map area".split(" "));
const SVG_TAGS = new Set("svg g path rect circle ellipse line polyline polygon text tspan textpath defs lineargradient radialgradient stop clippath pattern image filter fegaussianblur feoffset femerge femergenode feflood fecomposite fecolormatrix feblend fedropshadow femorphology marker mask symbol title desc".split(" "));
const MATH_TAGS = new Set("math mrow mi mo mn ms mtext mfrac msqrt mroot msub msup msubsup munder mover munderover mtable mtr mtd mfenced mspace mstyle mpadded menclose semantics mphantom mmultiscripts mprescripts none".split(" "));

const GLOBAL_ATTRS = new Set(["style", "title", "lang", "dir", "align", "valign", "width", "height", "colspan", "rowspan", "start", "type", "reversed", "value", "color", "face", "size", "bgcolor", "border", "cellpadding", "cellspacing", "nowrap", "scope", "headers", "abbr", "span", "datetime", "cite"]);
const TAG_ATTRS: Record<string, string[]> = { a: ["href"], img: ["src", "alt"] };
const INTERNAL_ATTRS = new Set(["class", "contenteditable", "draggable", "id", "role", "tabindex", "aria-label", "aria-hidden", "spellcheck", "hidden"]);
const SAFE_CLASS = /^[A-Za-z0-9_-]+$/;
const SAFE_ID = /^\p{L}[\p{L}\p{N}_:.-]{0,80}$/u; // Unicode letters: bookmark names may be Cyrillic / German
/** data-* attributes are inert strings written by AuraWord's own subsystems (shape model, SmartArt, math…); only data-field is validated */
const DATA_NAME = /^data-[a-z0-9][a-z0-9-]*$/;
const FIELD_KINDS = new Set(["page", "numpages", "section", "sectionpages", "pageref", "seq", "listnum", "date", "time", "filename", "title", "author", "savedate", "createdate", "subject", "keywords", "comments", "printdate", "edittime", "numwords", "numchars", "filesize", "lastsavedby", "username", "userinitials", "template", "docproperty", "ref", "noteref", "hyperlink", "toc", "index", "xe", "toa", "ta", "citation", "bibliography", "symbol", "styleref", "quote", "revnum", "info", "formula", "=", "mergefield", "if", "fillin", "advance", "gotobutton"]);

const STYLE_PROPS = new Set("color background background-color font font-family font-size font-weight font-style font-variant font-variant-caps font-stretch text-decoration text-decoration-line text-decoration-color text-decoration-style text-align text-indent text-transform text-shadow line-height letter-spacing word-spacing white-space vertical-align margin margin-top margin-right margin-bottom margin-left padding padding-top padding-right padding-bottom padding-left border border-top border-right border-bottom border-left border-color border-style border-width border-collapse border-spacing width height min-width min-height max-width list-style list-style-type display float clear direction unicode-bidi writing-mode page-break-before page-break-after page-break-inside break-before break-after break-inside orphans widows tab-size opacity".split(" "));
const STYLE_PROPS_INTERNAL = new Set([...STYLE_PROPS, ...("position top left right bottom z-index transform transform-origin transform-style perspective filter mix-blend-mode box-shadow border-radius border-image background-image background-size background-position background-repeat background-clip -webkit-background-clip -webkit-text-fill-color -webkit-text-stroke -webkit-text-stroke-width -webkit-text-stroke-color -webkit-box-reflect clip-path column-count column-gap column-rule shape-outside shape-margin overflow flex-direction inset object-fit object-position backface-visibility fill fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stop-color stop-opacity paint-order pointer-events user-select dominant-baseline text-anchor vector-effect hyphens".split(" "))]);

/** true for a URL that is safe to keep for the given attribute */
export function safeUrl(raw: string, kind: "href" | "img", internal: boolean): boolean {
  const u = raw.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "").toLowerCase();
  if (!u) return false;
  if (kind === "href") return u.startsWith("#") || /^(https?:|mailto:|tel:)/.test(u);
  if (/^data:image\/(png|jpe?g|gif|webp|bmp|x-icon)[;,]/.test(u)) return true;
  if (/^https?:\/\//.test(u)) return true;
  if (internal && (/^blob:/.test(u) || /^data:image\/svg\+xml[;,]/.test(u))) return true;
  return false;
}

/** Normalises an address typed into a hyperlink dialog: returns the URL to store, or null when its scheme is not allowed
 *  (javascript:, data:, vbscript:, file: … are refused) or it has no host. Bare "www.x.y" / "x.y/z" get https://. */
export function linkHref(raw: string): string | null {
  let u = raw.trim();
  if (!u) return null;
  if (!u.startsWith("#") && !/^[a-z][a-z0-9+.-]*:/i.test(u) && /^[^\s/@]+\.[^\s/@]{2,}(\/|$)/.test(u)) u = "https://" + u;
  if (!safeUrl(u, "href", false)) return null;
  if (/^https?:\/*$/i.test(u)) return null;
  return u;
}

function cleanStyle(css: string, internal: boolean): string {
  const allowed = internal ? STYLE_PROPS_INTERNAL : STYLE_PROPS;
  const out: string[] = [];
  // split on ';' that is not inside parentheses / quotes (data: URLs contain ';')
  const decl: string[] = [];
  let depth = 0, q = "", cur = "";
  for (const ch of css) {
    if (q) { if (ch === q) q = ""; cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === "(") depth++; else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === ";" && depth === 0) { decl.push(cur); cur = ""; } else cur += ch;
  }
  decl.push(cur);
  for (const d of decl) {
    const i = d.indexOf(":");
    if (i < 1) continue;
    const prop = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim();
    if (!allowed.has(prop) && !(internal && /^--aw-[a-z0-9-]+$/.test(prop))) continue;
    const flat = val.toLowerCase().replace(/\\[0-9a-f]{1,6}\s?|\\./g, "x").replace(/\/\*.*?\*\//g, "");
    if (/expression\s*\(|javascript:|vbscript:|@import|behavio?r\s*:|-moz-binding|<|>/.test(flat)) continue;
    if (/\\/.test(val) && !internal) continue;
    const urls = flat.match(/url\s*\(\s*['"]?[^)]*/g);
    if (urls) {
      if (!internal) continue;
      if (urls.some((x) => !/url\s*\(\s*['"]?(#|data:image\/|blob:)/.test(x))) continue;
    }
    out.push(`${prop}:${val}`);
  }
  return out.join(";");
}

type Mode = "external" | "internal";

function cleanAttrs(el: Element, tag: string, ns: "html" | "svg" | "math", mode: Mode): void {
  const internal = mode === "internal";
  for (const a of Array.from(el.attributes)) {
    const n = a.name.toLowerCase(), v = a.value;
    let keep = false;
    if (!n.startsWith("data-") && /[<>]/.test(v)) { el.removeAttribute(a.name); continue; } // mXSS hardening: no markup inside ordinary attribute values
    if (n.startsWith("on") || n === "srcdoc" || n === "formaction" || n === "action" || n === "ping" || n === "background") { el.removeAttribute(a.name); continue; }
    if (ns === "html") {
      if (n === "style") { const s = cleanStyle(v, internal); if (s) el.setAttribute("style", s); else el.removeAttribute("style"); continue; }
      if (n === "href" && tag === "a") keep = safeUrl(v, "href", internal);
      else if (n === "src" && tag === "img") keep = safeUrl(v, "img", internal);
      else if (n === "alt" && tag === "img") keep = true;
      else if (n === "class" && internal) { const k = v.split(/\s+/).filter((c) => SAFE_CLASS.test(c)).join(" "); if (k) el.setAttribute("class", k); else el.removeAttribute("class"); continue; }
      else if (n === "id" && internal) keep = SAFE_ID.test(v);
      else if (n.startsWith("data-") && internal) {
        keep = DATA_NAME.test(n);
        if (n === "data-field") keep = FIELD_KINDS.has(v.trim().toLowerCase());
      } else if (internal && INTERNAL_ATTRS.has(n)) keep = n !== "class" && n !== "id";
      else if (GLOBAL_ATTRS.has(n)) keep = true;
      else if (TAG_ATTRS[tag]?.includes(n)) keep = true;
      if (n === "target") keep = false;
    } else if (internal) {
      // SVG / MathML are only ever produced by AuraWord renderers: attributes are checked for active content
      if (n === "style") { const s = cleanStyle(v, true); if (s) el.setAttribute("style", s); else el.removeAttribute("style"); continue; }
      if (n === "href" || n === "xlink:href") keep = tag === "image" ? safeUrl(v, "img", true) : v.startsWith("#");
      else keep = /^[a-z][a-z0-9:_-]*$/.test(n) && !/javascript:|data:text|<|>/i.test(v) && !/url\(\s*['"]?(?!#|data:image)/i.test(v);
    }
    if (!keep) el.removeAttribute(a.name);
  }
  if (ns === "html" && tag === "a" && el.hasAttribute("href")) el.setAttribute("rel", "noopener noreferrer");
  if (ns === "html" && tag === "img") { el.setAttribute("referrerpolicy", "no-referrer"); el.setAttribute("loading", "lazy"); }
}

function walk(parent: Node, mode: Mode, ns: "html" | "svg" | "math"): void {
  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === 3) continue;
    if (node.nodeType !== 1) { parent.removeChild(node); continue; } // comments, CDATA, processing instructions
    const el = node as Element;
    const tag = el.localName.toLowerCase();
    const isSvg = el.namespaceURI === "http://www.w3.org/2000/svg", isMath = el.namespaceURI === "http://www.w3.org/1998/Math/MathML";
    const kind: "html" | "svg" | "math" = isSvg ? "svg" : isMath ? "math" : "html";
    if (kind === "html" && DROP_WITH_CONTENT.has(tag)) { parent.removeChild(el); continue; }
    if (kind === "html" && (tag === "svg" || tag === "math")) { parent.removeChild(el); continue; }
    let ok = false;
    if (kind === "html") ok = HTML_TAGS.has(tag);
    else if (mode === "internal" && kind === "svg") ok = SVG_TAGS.has(tag);
    else if (mode === "internal" && kind === "math") ok = MATH_TAGS.has(tag);
    if (kind !== "html" && mode === "external") { parent.removeChild(el); continue; }
    if (!ok) {
      // unknown / non-text element: keep its (sanitized) children, drop the wrapper
      if (kind !== "html") { parent.removeChild(el); continue; }
      walk(el, mode, kind);
      while (el.firstChild) parent.insertBefore(el.firstChild, el);
      parent.removeChild(el);
      continue;
    }
    cleanAttrs(el, tag, kind, mode);
    if (mode === "external" && kind === "html" && tag === "span" && el.hasAttribute("data-field")) el.removeAttribute("data-field");
    walk(el, mode, kind);
  }
  void ns;
}

export function sanitizeHtml(html: string, mode: Mode = "external"): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${html}</body></html>`, "text/html");
  walk(doc.body, mode, "html");
  return doc.body.innerHTML;
}
export const sanitizeExternal = (html: string) => sanitizeHtml(html, "external");
export const sanitizeInternal = (html: string) => sanitizeHtml(html, "internal");

/** Clipboard HTML (CF_HTML / text/html) → safe fragment for the editor. Extracts the body, applies the strict external allowlist and,
 *  for "Merge formatting", drops colours / fonts / sizes so the destination formatting wins. Used by EVERY paste path (Ctrl+V, ribbon, context menu). */
export function sanitizeClipboardHtml(html: string, merge = false): string {
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  const clean = sanitizeExternal(body.replace(/<!--(Start|End)Fragment-->/gi, ""));
  if (!merge) return clean;
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${clean}</body></html>`, "text/html");
  doc.body.querySelectorAll<HTMLElement>("*").forEach((n) => {
    n.removeAttribute("style"); n.removeAttribute("face"); n.removeAttribute("color"); n.removeAttribute("size");
    if (n.tagName === "FONT" || n.tagName === "SPAN") n.replaceWith(...Array.from(n.childNodes));
  });
  return doc.body.innerHTML;
}
