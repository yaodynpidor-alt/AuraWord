/* Semantic Styles Store: live CSS generation (<style data-aw-styles>) resolving `basedOn` chains,
 * Next Paragraph Style, shortcuts, priorities, visibility, template library, Style Inspector diff,
 * and JSON export/import. Persists document styles & templates in localStorage. */

import { STYLES, type StyleDef } from "./useEditor";

export type DocStyleType = "paragraph" | "character" | "linked";

export interface DocStyle {
  id: string;
  name: string;
  type: DocStyleType;
  tag: string;
  basedOn?: string;
  nextStyle?: string;
  priority: number;
  visible: boolean;
  shortcut?: string;
  template?: string;
  outlineLevel?: number; // 0=body, 1..9=levels
  list?: "ul" | "ol";
  css: Record<string, string>;
  builtin?: boolean;
}

const DOC_STYLES_KEY = "aura.docStyles";
const TEMPLATE_LIB_KEY = "aura.styleTemplates";

const DEFAULT_OUTLINE: Record<string, number> = {
  h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6, h7: 7, h8: 8, h9: 9,
};

function defaultNext(s: StyleDef): string {
  if (s.group === "head") return "normal";
  return s.id;
}

function defaultBasedOn(s: StyleDef): string | undefined {
  if (s.id === "normal") return undefined;
  return "normal";
}

function seedFromBuiltins(): DocStyle[] {
  return STYLES.map((s, idx) => ({
    id: s.id,
    name: s.label,
    type: s.group === "emph" ? "character" : s.group === "head" ? "linked" : "paragraph",
    tag: s.tag,
    basedOn: defaultBasedOn(s),
    nextStyle: defaultNext(s),
    priority: s.id === "normal" ? 1 : s.id === "nospace" ? 2 : s.group === "head" ? 10 + idx : 30 + idx,
    visible: ["normal", "nospace", "h1", "h2", "h3", "h4", "title", "subtitle", "emphasis", "strong", "quote", "intquote", "caption", "code"].includes(s.id),
    outlineLevel: DEFAULT_OUTLINE[s.id] ?? 0,
    list: s.list,
    css: { ...s.css },
    builtin: true,
  }));
}

let cachedStyles: DocStyle[] | null = null;
const listeners = new Set<() => void>();

export function subscribeStyles(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  injectStyleSheet(getStyles());
  listeners.forEach((fn) => fn());
}

export function getStyles(): DocStyle[] {
  if (cachedStyles) return cachedStyles;
  try {
    const raw = JSON.parse(localStorage.getItem(DOC_STYLES_KEY) || "null");
    if (Array.isArray(raw) && raw.length) {
      cachedStyles = raw;
      return cachedStyles;
    }
  } catch { /* ignore */ }
  cachedStyles = seedFromBuiltins();
  return cachedStyles;
}

export function setStyles(next: DocStyle[]) {
  cachedStyles = next;
  try { localStorage.setItem(DOC_STYLES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  emit();
}

export function resetStylesToDefault() {
  cachedStyles = seedFromBuiltins();
  try { localStorage.removeItem(DOC_STYLES_KEY); } catch { /* ignore */ }
  emit();
}

export function getStyleById(id: string): DocStyle | undefined {
  return getStyles().find((s) => s.id === id);
}

/** Resolve effective CSS properties by walking the `basedOn` chain (cycle-safe). */
export function resolveStyleCss(styleOrId: DocStyle | string, list = getStyles()): Record<string, string> {
  const s = typeof styleOrId === "string" ? list.find((x) => x.id === styleOrId) : styleOrId;
  if (!s) return {};
  const chain: DocStyle[] = [];
  const seen = new Set<string>();
  let cur: DocStyle | undefined = s;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.basedOn ? list.find((x) => x.id === cur!.basedOn) : undefined;
  }
  const merged: Record<string, string> = {};
  for (const item of chain) Object.assign(merged, item.css);
  return merged;
}

const camelToKebab = (k: string) => k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());

/** Generate semantic CSS rules for all document styles so editing a style immediately updates the whole document. */
export function generateStylesCss(list = getStyles()): string {
  const lines: string[] = [];
  for (const s of list) {
    const resolved = resolveStyleCss(s, list);
    const decls = Object.entries(resolved)
      .filter(([, v]) => v !== "" && v != null)
      .map(([k, v]) => `  ${camelToKebab(k)}: ${v};`)
      .join("\n");
    if (!decls) continue;
    const escId = s.id.replace(/["\\]/g, "\\$&");
    if (s.type === "character") {
      lines.push(`.doc span[data-cstyle="${escId}"], .doc [data-style="${escId}"] {\n${decls}\n}`);
    } else {
      lines.push(`.doc [data-style="${escId}"] {\n${decls}\n}`);
    }
  }
  return lines.join("\n");
}

export function injectStyleSheet(list = getStyles()) {
  if (typeof document === "undefined") return;
  let el = document.querySelector<HTMLStyleElement>('style[data-aw-styles="1"]');
  if (!el) {
    el = document.createElement("style");
    el.setAttribute("data-aw-styles", "1");
    document.head.appendChild(el);
  }
  el.textContent = generateStylesCss(list);
}

/* ---------------- CRUD Operations ---------------- */
export function upsertStyle(style: DocStyle) {
  const list = getStyles();
  const idx = list.findIndex((x) => x.id === style.id);
  const next = idx >= 0 ? list.map((x, i) => (i === idx ? style : x)) : [...list, style];
  setStyles(next);
}

export function renameStyle(id: string, newName: string) {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const next = getStyles().map((s) => (s.id === id ? { ...s, name: trimmed } : s));
  setStyles(next);
}

export function deleteStyle(id: string): boolean {
  const list = getStyles();
  const target = list.find((s) => s.id === id);
  if (!target || target.id === "normal") return false;
  const next = list
    .filter((s) => s.id !== id)
    .map((s) => ({
      ...s,
      basedOn: s.basedOn === id ? target.basedOn || "normal" : s.basedOn,
      nextStyle: s.nextStyle === id ? "normal" : s.nextStyle,
    }));
  setStyles(next);
  return true;
}

export function toggleStyleVisibility(id: string) {
  setStyles(getStyles().map((s) => (s.id === id ? { ...s, visible: !s.visible } : s)));
}

export function makeUniqueStyleId(name: string): string {
  const base = "u_" + (name.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, "_").replace(/^_|_$/g, "") || "style");
  const ids = new Set(getStyles().map((s) => s.id));
  if (!ids.has(base)) return base;
  let i = 2;
  while (ids.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

/* ---------------- Read Selection Formatting / Inspector ---------------- */
const EXTRACT_PROPS = [
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "color", "backgroundColor",
  "textAlign", "lineHeight", "letterSpacing", "marginTop", "marginBottom",
  "marginLeft", "marginRight", "textIndent", "textTransform", "fontVariantCaps",
  "borderTop", "borderBottom", "borderLeft", "borderRight", "paddingTop", "paddingBottom",
] as const;

export function extractInlineCss(el: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  const st = el.style;
  for (const p of EXTRACT_PROPS) {
    const val = (st as unknown as Record<string, string>)[p];
    if (val && val !== "none" && val !== "normal" && val !== "initial") {
      out[p] = val;
    }
  }
  return out;
}

export function extractComputedSnapshot(el: HTMLElement): Record<string, string> {
  const cs = getComputedStyle(el);
  const out: Record<string, string> = {
    fontFamily: cs.fontFamily,
    fontSize: `${Math.round(parseFloat(cs.fontSize) * 0.75 * 10) / 10}pt`,
    fontWeight: cs.fontWeight,
    fontStyle: cs.fontStyle,
    color: cs.color,
    textAlign: cs.textAlign,
    lineHeight: cs.lineHeight,
    marginTop: `${Math.round(parseFloat(cs.marginTop) * 0.75)}pt`,
    marginBottom: `${Math.round(parseFloat(cs.marginBottom) * 0.75)}pt`,
  };
  if (parseFloat(cs.marginLeft) > 0.5) out.marginLeft = `${Math.round(parseFloat(cs.marginLeft) * 0.75)}pt`;
  if (Math.abs(parseFloat(cs.textIndent)) > 0.5) out.textIndent = `${Math.round(parseFloat(cs.textIndent) * 0.75)}pt`;
  if (cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") out.backgroundColor = cs.backgroundColor;
  return out;
}

export function createStyleFromElement(name: string, el: HTMLElement, type: DocStyleType = "paragraph"): DocStyle {
  const css = extractComputedSnapshot(el);
  const tag = type === "character" ? "span" : /^h[1-6]$/i.test(el.tagName) ? el.tagName.toLowerCase() : "p";
  const st: DocStyle = {
    id: makeUniqueStyleId(name),
    name: name.trim(),
    type,
    tag,
    basedOn: "normal",
    nextStyle: type === "paragraph" ? undefined : undefined,
    priority: 50,
    visible: true,
    outlineLevel: Number(el.getAttribute("data-outline") || 0),
    css,
  };
  st.nextStyle = st.id;
  upsertStyle(st);
  return st;
}

export function updateStyleFromElement(id: string, el: HTMLElement) {
  const target = getStyleById(id);
  if (!target) return;
  const css = extractComputedSnapshot(el);
  upsertStyle({ ...target, css });
}

export interface StyleDiffRow { prop: string; label: string; styleVal: string; directVal: string }

const PROP_LABELS: Record<string, string> = {
  fontFamily: "Шрифт",
  fontSize: "Размер",
  fontWeight: "Насыщенность",
  fontStyle: "Курсив",
  color: "Цвет текста",
  backgroundColor: "Заливка",
  textAlign: "Выравнивание",
  lineHeight: "Междустрочный",
  letterSpacing: "Интервал знаков",
  marginTop: "Отступ сверху",
  marginBottom: "Отступ снизу",
  marginLeft: "Отступ слева",
  marginRight: "Отступ справа",
  textIndent: "Красная строка",
  textTransform: "Регистр",
  fontVariantCaps: "Капитель",
};

export function compareStyleDiff(styleId: string, el: HTMLElement): StyleDiffRow[] {
  const resolved = resolveStyleCss(styleId);
  const inline = extractInlineCss(el);
  const keys = Array.from(new Set([...Object.keys(inline)]));
  return keys
    .filter((k) => inline[k] && inline[k] !== resolved[k])
    .map((k) => ({
      prop: k,
      label: PROP_LABELS[k] || k,
      styleVal: resolved[k] || "(по умолчанию)",
      directVal: inline[k],
    }));
}

/** Apply a semantic style to a block element, preserving clean data-style + removing conflicting inline CSS so edits to the style propagate live! */
export function applySemanticStyleToBlock(el: HTMLElement, style: DocStyle, root?: HTMLElement): HTMLElement {
  let target = el;
  const wantTag = style.type === "character" ? el.tagName.toLowerCase() : style.tag || "p";
  if (style.type !== "character" && el.tagName.toLowerCase() !== wantTag && !el.closest("td,th") && el.tagName !== "LI") {
    const repl = document.createElement(wantTag);
    while (el.firstChild) repl.appendChild(el.firstChild);
    el.replaceWith(repl);
    target = repl;
  }
  target.setAttribute("data-style", style.id);
  if (style.outlineLevel) target.setAttribute("data-outline", String(style.outlineLevel));
  else if (style.outlineLevel === 0) target.removeAttribute("data-outline");
  // Clear direct overrides that belong to the style so future style edits propagate automatically
  const allKeys = new Set<string>();
  getStyles().forEach((s) => Object.keys(s.css).forEach((k) => allKeys.add(k)));
  allKeys.forEach((k) => ((target.style as unknown as Record<string, string>)[k] = ""));
  void root;
  return target;
}

export function matchStyleShortcut(e: KeyboardEvent): DocStyle | null {
  const list = getStyles().filter((s) => s.shortcut);
  if (!list.length) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (["Control", "Alt", "Shift", "Meta"].includes(k)) return null;
  parts.push(k);
  const combo = parts.join("+").toLowerCase();
  return list.find((s) => s.shortcut?.toLowerCase() === combo) || null;
}

/* ---------------- Template Library (Organizer) ---------------- */
export interface StyleTemplate {
  id: string;
  name: string;
  updatedAt: number;
  styles: DocStyle[];
}

export function loadTemplateLibrary(): StyleTemplate[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TEMPLATE_LIB_KEY) || "[]");
    if (Array.isArray(raw) && raw.length) return raw;
  } catch { /* ignore */ }
  return [
    {
      id: "tpl-standard",
      name: "Стандартный (Normal.dotx)",
      updatedAt: Date.now(),
      styles: seedFromBuiltins(),
    },
    {
      id: "tpl-academic",
      name: "Академический (ГОСТ)",
      updatedAt: Date.now(),
      styles: [
        { id: "normal", name: "Обычный", type: "paragraph", tag: "p", priority: 1, visible: true, css: { fontFamily: '"Times New Roman", serif', fontSize: "14pt", lineHeight: "1.5", textAlign: "justify", textIndent: "1.25cm", marginBottom: "0pt" } },
        { id: "h1", name: "Заголовок 1", type: "linked", tag: "h1", basedOn: "normal", nextStyle: "normal", priority: 10, visible: true, outlineLevel: 1, css: { fontWeight: "700", textAlign: "center", textTransform: "uppercase", textIndent: "0cm", marginTop: "12pt", marginBottom: "12pt" } },
        { id: "h2", name: "Заголовок 2", type: "linked", tag: "h2", basedOn: "normal", nextStyle: "normal", priority: 11, visible: true, outlineLevel: 2, css: { fontWeight: "700", textAlign: "left", marginTop: "12pt", marginBottom: "6pt" } },
        { id: "caption", name: "Подпись", type: "paragraph", tag: "p", basedOn: "normal", nextStyle: "normal", priority: 20, visible: true, css: { fontSize: "12pt", textAlign: "center", textIndent: "0cm", marginTop: "6pt", marginBottom: "12pt" } },
      ],
    },
  ];
}

export function saveTemplateLibrary(tpls: StyleTemplate[]) {
  try { localStorage.setItem(TEMPLATE_LIB_KEY, JSON.stringify(tpls)); } catch { /* ignore */ }
}

export function exportStylesJson(list = getStyles()): string {
  return JSON.stringify({ format: "auraword-styles-v1", styles: list }, null, 2);
}

export function importStylesJson(json: string): DocStyle[] | null {
  try {
    const parsed = JSON.parse(json);
    const arr = Array.isArray(parsed) ? parsed : parsed?.styles;
    if (!Array.isArray(arr)) return null;
    const valid = arr.filter((s) => s && typeof s.id === "string" && typeof s.name === "string" && s.css);
    return valid.length ? valid : null;
  } catch { return null; }
}
