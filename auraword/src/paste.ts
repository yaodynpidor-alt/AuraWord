/* Unified Word-compatible paste formatting & preferences (PASTE-001).
 * Modes:
 *   keep  — Keep Source Formatting
 *   merge — Merge Formatting (preserve structure, tables, images, links, semantic emphasis; strip foreign font/size/color/bg/spacing)
 *   dest  — Use Destination Styles (strip all inline styles; keep semantic headings, lists, tables, links, images)
 *   text  — Keep Text Only
 */

export type PasteMode = "keep" | "merge" | "dest" | "text";

export interface PastePrefs {
  withinDoc: PasteMode;
  fromOtherApps: PasteMode;
  keepBulletsAndNumbers: boolean;
  showPasteOptionsButton: boolean;
}

export const DEFAULT_PASTE_PREFS: PastePrefs = {
  withinDoc: "keep",
  fromOtherApps: "keep",
  keepBulletsAndNumbers: true,
  showPasteOptionsButton: true,
};

const PREFS_KEY = "auraword.pastePrefs.v1";

export function loadPastePrefs(): PastePrefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PREFS_KEY) : null;
    if (!raw) return { ...DEFAULT_PASTE_PREFS };
    const p = JSON.parse(raw) as Partial<PastePrefs>;
    const ok = (v: unknown): v is PasteMode => v === "keep" || v === "merge" || v === "dest" || v === "text";
    return {
      withinDoc: ok(p.withinDoc) ? p.withinDoc : DEFAULT_PASTE_PREFS.withinDoc,
      fromOtherApps: ok(p.fromOtherApps) ? p.fromOtherApps : DEFAULT_PASTE_PREFS.fromOtherApps,
      keepBulletsAndNumbers: typeof p.keepBulletsAndNumbers === "boolean" ? p.keepBulletsAndNumbers : DEFAULT_PASTE_PREFS.keepBulletsAndNumbers,
      showPasteOptionsButton: typeof p.showPasteOptionsButton === "boolean" ? p.showPasteOptionsButton : DEFAULT_PASTE_PREFS.showPasteOptionsButton,
    };
  } catch {
    return { ...DEFAULT_PASTE_PREFS };
  }
}

export function savePastePrefs(prefs: PastePrefs): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch { /* ignore storage quota errors */ }
}

const KEEP_TABLE_CSS = new Set(["border", "border-top", "border-right", "border-bottom", "border-left", "border-collapse", "border-color", "border-style", "border-width", "width", "height", "vertical-align", "text-align"]);
const KEEP_IMG_CSS = new Set(["width", "height", "max-width", "float"]);

function parseCss(style: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const decl of style.split(";")) {
    const idx = decl.indexOf(":");
    if (idx < 0) continue;
    const k = decl.slice(0, idx).trim().toLowerCase();
    const v = decl.slice(idx + 1).trim();
    if (k && v) out.set(k, v);
  }
  return out;
}

function serializeCss(map: Map<string, string>): string {
  return [...map.entries()].map(([k, v]) => `${k}:${v}`).join(";");
}

function isBoldWeight(v: string): boolean {
  const lw = v.toLowerCase();
  if (lw === "bold" || lw === "bolder") return true;
  const n = parseInt(lw, 10);
  return Number.isFinite(n) && n >= 600;
}

/** Semantic Merge Formatting:
 *  - Promotes inline CSS emphasis (font-weight:bold, font-style:italic, underline, line-through) into semantic tags
 *    so emphasis survives even after foreign font-family / font-size / color / background-color are dropped.
 *  - Keeps headings, lists (unless keepBulletsAndNumbers === false), tables (with geometry/borders/alignment),
 *    images (with dimensions), hyperlinks, sub/sup/code.
 *  - In "dest" (Use Destination Styles) mode, removes all inline style attributes on text/blocks as well. */
export function transformPasteHtml(
  sanitizedHtml: string,
  mode: PasteMode,
  opts: { keepBulletsAndNumbers?: boolean; internal?: boolean } = {}
): string {
  if (mode === "keep") return sanitizedHtml;
  const keepLists = opts.keepBulletsAndNumbers !== false;
  if (typeof DOMParser === "undefined") return sanitizedHtml;
  const doc = new DOMParser().parseFromString(`<body>${sanitizedHtml}</body>`, "text/html");
  const body = doc.body;

  const wrapTag = (el: HTMLElement, tagName: string) => {
    const wrapper = doc.createElement(tagName);
    while (el.firstChild) wrapper.appendChild(el.firstChild);
    el.appendChild(wrapper);
  };

  const walk = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    // Recurse over a snapshot so structural rewrites are safe.
    for (const child of [...el.childNodes]) walk(child);

    const styleAttr = el.getAttribute("style") || "";
    const css = styleAttr ? parseCss(styleAttr) : new Map<string, string>();

    if (mode === "merge") {
      // Promote semantic emphasis from inline CSS before stripping foreign typography/color.
      const fw = css.get("font-weight");
      const fs = css.get("font-style");
      const td = css.get("text-decoration") || css.get("text-decoration-line") || "";
      const isTextContainer = tag === "span" || tag === "font" || tag === "p" || tag === "div" || tag === "li" || tag === "td" || tag === "th";
      if (isTextContainer && !["strong", "b", "em", "i", "u", "s", "del"].includes(tag)) {
        if (fw && isBoldWeight(fw) && !el.closest("strong,b,h1,h2,h3,h4,h5,h6,th")) wrapTag(el, "strong");
        if (fs && fs.toLowerCase() === "italic" && !el.closest("em,i")) wrapTag(el, "em");
        if (/\bunderline\b/i.test(td) && !el.closest("u")) wrapTag(el, "u");
        if (/\bline-through\b/i.test(td) && !el.closest("s,del,strike")) wrapTag(el, "s");
      }
      if (tag === "table" || tag === "thead" || tag === "tbody" || tag === "tr" || tag === "td" || tag === "th") {
        const kept = new Map<string, string>();
        for (const [k, v] of css) if (KEEP_TABLE_CSS.has(k)) kept.set(k, v);
        if (kept.size) el.setAttribute("style", serializeCss(kept)); else el.removeAttribute("style");
      } else if (tag === "img") {
        const kept = new Map<string, string>();
        for (const [k, v] of css) if (KEEP_IMG_CSS.has(k)) kept.set(k, v);
        if (kept.size) el.setAttribute("style", serializeCss(kept)); else el.removeAttribute("style");
      } else if (tag === "p" || tag === "div" || /^h[1-6]$/.test(tag) || tag === "li") {
        const align = css.get("text-align");
        if (align && /^(left|right|center|justify)$/i.test(align)) el.setAttribute("style", `text-align:${align.toLowerCase()}`);
        else el.removeAttribute("style");
      } else {
        el.removeAttribute("style");
      }
    } else if (mode === "dest") {
      if (tag === "img") {
        const kept = new Map<string, string>();
        for (const [k, v] of css) if (k === "width" || k === "height") kept.set(k, v);
        if (kept.size) el.setAttribute("style", serializeCss(kept)); else el.removeAttribute("style");
      } else {
        el.removeAttribute("style");
      }
      el.removeAttribute("class");
      el.removeAttribute("color");
      el.removeAttribute("face");
      el.removeAttribute("size");
    }

    if (tag === "font") {
      const frag = doc.createDocumentFragment();
      while (el.firstChild) frag.appendChild(el.firstChild);
      el.replaceWith(frag);
    } else if (tag === "span" && !el.attributes.length) {
      const frag = doc.createDocumentFragment();
      while (el.firstChild) frag.appendChild(el.firstChild);
      el.replaceWith(frag);
    } else if (!keepLists && (tag === "ul" || tag === "ol")) {
      const frag = doc.createDocumentFragment();
      for (const li of [...el.children]) {
        if (li.tagName.toLowerCase() === "li") {
          const p = doc.createElement("p");
          while (li.firstChild) p.appendChild(li.firstChild);
          frag.appendChild(p);
        }
      }
      el.replaceWith(frag);
    }
  };

  for (const child of [...body.childNodes]) walk(child);
  return body.innerHTML;
}

export function extractPlainTextFromHtml(html: string): string {
  if (typeof DOMParser === "undefined") return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return (doc.body.textContent ?? "").replace(/\u00a0/g, " ");
}
