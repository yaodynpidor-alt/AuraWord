/* Document font catalog, Local Font Access API enumeration, font fallbacks/substitution,
 * Document Theme Fonts, and Office-style 10×6 Theme Color palettes. */

export interface FontEntry {
  family: string;
  label: string;
  stack: string;
  category: "sans" | "serif" | "mono" | "display" | "symbol" | "local";
  system?: boolean;
}

export const CURATED_FONTS: FontEntry[] = [
  // Без засечек (Sans-serif)
  { family: "Aptos", label: "Aptos (основной текст)", stack: 'Aptos, Calibri, "Segoe UI", Arial, sans-serif', category: "sans", system: true },
  { family: "Aptos Display", label: "Aptos Display (заголовки)", stack: '"Aptos Display", Aptos, Calibri, "Segoe UI", sans-serif', category: "sans", system: true },
  { family: "Arial", label: "Arial", stack: "Arial, Helvetica, sans-serif", category: "sans", system: true },
  { family: "Arial Narrow", label: "Arial Narrow", stack: '"Arial Narrow", Arial, sans-serif', category: "sans" },
  { family: "Calibri", label: "Calibri", stack: 'Calibri, Carlito, "Segoe UI", sans-serif', category: "sans", system: true },
  { family: "Candara", label: "Candara", stack: 'Candara, "Segoe UI", sans-serif', category: "sans" },
  { family: "Corbel", label: "Corbel", stack: 'Corbel, "Segoe UI", sans-serif', category: "sans" },
  { family: "Franklin Gothic Medium", label: "Franklin Gothic Medium", stack: '"Franklin Gothic Medium", "Arial Narrow", Arial, sans-serif', category: "sans" },
  { family: "Gill Sans", label: "Gill Sans", stack: '"Gill Sans", "Gill Sans MT", Calibri, sans-serif', category: "sans" },
  { family: "Helvetica", label: "Helvetica", stack: 'Helvetica, Arial, sans-serif', category: "sans" },
  { family: "Inter", label: "Inter", stack: 'Inter, "Segoe UI", Arial, sans-serif', category: "sans" },
  { family: "Liberation Sans", label: "Liberation Sans", stack: '"Liberation Sans", Arial, sans-serif', category: "sans" },
  { family: "Lucida Sans Unicode", label: "Lucida Sans Unicode", stack: '"Lucida Sans Unicode", "Lucida Grande", sans-serif', category: "sans" },
  { family: "Noto Sans", label: "Noto Sans", stack: '"Noto Sans", "Segoe UI", Arial, sans-serif', category: "sans" },
  { family: "Open Sans", label: "Open Sans", stack: '"Open Sans", "Segoe UI", Arial, sans-serif', category: "sans" },
  { family: "Roboto", label: "Roboto", stack: 'Roboto, "Segoe UI", Arial, sans-serif', category: "sans" },
  { family: "Segoe UI", label: "Segoe UI", stack: '"Segoe UI", Tahoma, sans-serif', category: "sans", system: true },
  { family: "Segoe UI Light", label: "Segoe UI Light", stack: '"Segoe UI Light", "Segoe UI", sans-serif', category: "sans" },
  { family: "Segoe UI Semibold", label: "Segoe UI Semibold", stack: '"Segoe UI Semibold", "Segoe UI", sans-serif', category: "sans" },
  { family: "Tahoma", label: "Tahoma", stack: "Tahoma, Geneva, sans-serif", category: "sans", system: true },
  { family: "Trebuchet MS", label: "Trebuchet MS", stack: '"Trebuchet MS", Helvetica, sans-serif', category: "sans", system: true },
  { family: "Verdana", label: "Verdana", stack: "Verdana, Geneva, sans-serif", category: "sans", system: true },
  { family: "Yu Gothic UI", label: "Yu Gothic UI", stack: '"Yu Gothic UI", "Segoe UI", sans-serif', category: "sans" },

  // С засечками (Serif)
  { family: "Book Antiqua", label: "Book Antiqua", stack: '"Book Antiqua", Palatino, Georgia, serif', category: "serif" },
  { family: "Bookman Old Style", label: "Bookman Old Style", stack: '"Bookman Old Style", Georgia, serif', category: "serif" },
  { family: "Cambria", label: "Cambria", stack: "Cambria, Georgia, serif", category: "serif", system: true },
  { family: "Constantia", label: "Constantia", stack: "Constantia, Georgia, serif", category: "serif" },
  { family: "Garamond", label: "Garamond", stack: 'Garamond, "Times New Roman", serif', category: "serif" },
  { family: "Georgia", label: "Georgia", stack: "Georgia, serif", category: "serif", system: true },
  { family: "Liberation Serif", label: "Liberation Serif", stack: '"Liberation Serif", "Times New Roman", serif', category: "serif" },
  { family: "Noto Serif", label: "Noto Serif", stack: '"Noto Serif", Georgia, serif', category: "serif" },
  { family: "Palatino Linotype", label: "Palatino Linotype", stack: '"Palatino Linotype", "Book Antiqua", Palatino, serif', category: "serif" },
  { family: "Sylfaen", label: "Sylfaen", stack: 'Sylfaen, Georgia, serif', category: "serif" },
  { family: "Times New Roman", label: "Times New Roman", stack: '"Times New Roman", Times, serif', category: "serif", system: true },

  // Моноширинные (Monospace)
  { family: "Cascadia Code", label: "Cascadia Code", stack: '"Cascadia Code", Consolas, monospace', category: "mono" },
  { family: "Cascadia Mono", label: "Cascadia Mono", stack: '"Cascadia Mono", Consolas, monospace', category: "mono" },
  { family: "Consolas", label: "Consolas", stack: "Consolas, Menlo, monospace", category: "mono", system: true },
  { family: "Courier New", label: "Courier New", stack: '"Courier New", Courier, monospace', category: "mono", system: true },
  { family: "Fira Code", label: "Fira Code", stack: '"Fira Code", Consolas, monospace', category: "mono" },
  { family: "JetBrains Mono", label: "JetBrains Mono", stack: '"JetBrains Mono", Consolas, monospace', category: "mono" },
  { family: "Lucida Console", label: "Lucida Console", stack: '"Lucida Console", Monaco, monospace', category: "mono" },
  { family: "Menlo", label: "Menlo", stack: 'Menlo, Monaco, Consolas, monospace', category: "mono" },
  { family: "Source Code Pro", label: "Source Code Pro", stack: '"Source Code Pro", Consolas, monospace', category: "mono" },

  // Декоративные и рукописные (Display / Cursive)
  { family: "Comic Sans MS", label: "Comic Sans MS", stack: '"Comic Sans MS", cursive', category: "display", system: true },
  { family: "Gabriola", label: "Gabriola", stack: 'Gabriola, Georgia, cursive', category: "display" },
  { family: "Impact", label: "Impact", stack: 'Impact, "Arial Black", sans-serif', category: "display" },
  { family: "Ink Free", label: "Ink Free", stack: '"Ink Free", "Comic Sans MS", cursive', category: "display" },
  { family: "Lucida Handwriting", label: "Lucida Handwriting", stack: '"Lucida Handwriting", cursive', category: "display" },
  { family: "Mistral", label: "Mistral", stack: 'Mistral, cursive', category: "display" },
  { family: "Segoe Print", label: "Segoe Print", stack: '"Segoe Print", "Comic Sans MS", cursive', category: "display" },
  { family: "Segoe Script", label: "Segoe Script", stack: '"Segoe Script", cursive', category: "display" },

  // Символьные (Symbol)
  { family: "Cambria Math", label: "Cambria Math", stack: '"Cambria Math", Cambria, serif', category: "symbol" },
  { family: "Segoe UI Symbol", label: "Segoe UI Symbol", stack: '"Segoe UI Symbol", "Segoe UI", sans-serif', category: "symbol" },
  { family: "Segoe UI Emoji", label: "Segoe UI Emoji", stack: '"Segoe UI Emoji", "Apple Color Emoji", sans-serif', category: "symbol" },
  { family: "Symbol", label: "Symbol", stack: 'Symbol, "Segoe UI Symbol", serif', category: "symbol" },
  { family: "Wingdings", label: "Wingdings", stack: 'Wingdings, "Segoe UI Symbol", sans-serif', category: "symbol" },
];

export const FONT_CATEGORY_LABELS: Record<FontEntry["category"], string> = {
  sans: "Без засечек",
  serif: "С засечками",
  mono: "Моноширинные",
  display: "Рукописные и декоративные",
  symbol: "Символьные и математические",
  local: "Установленные в системе",
};

let cachedLocalFonts: FontEntry[] | null = null;
let localFontPromise: Promise<FontEntry[]> | null = null;

interface LocalFontData { family: string; fullName?: string; style?: string }
type QueryLocalFontsFn = () => Promise<LocalFontData[]>;

export function canEnumerateLocalFonts(): boolean {
  return typeof window !== "undefined" && typeof (window as unknown as { queryLocalFonts?: QueryLocalFontsFn }).queryLocalFonts === "function";
}

export async function loadLocalFonts(force = false): Promise<FontEntry[]> {
  if (!force && cachedLocalFonts) return cachedLocalFonts;
  if (!force && localFontPromise) return localFontPromise;
  if (!canEnumerateLocalFonts()) return [];
  const fn = (window as unknown as { queryLocalFonts: QueryLocalFontsFn }).queryLocalFonts;
  localFontPromise = fn()
    .then((list) => {
      const seen = new Set(CURATED_FONTS.map((f) => f.family.toLowerCase()));
      const extra: FontEntry[] = [];
      for (const item of list) {
        const fam = (item.family || "").trim();
        if (!fam || seen.has(fam.toLowerCase())) continue;
        seen.add(fam.toLowerCase());
        const qFam = /\s/.test(fam) ? `"${fam}"` : fam;
        extra.push({ family: fam, label: fam, stack: `${qFam}, "Segoe UI", Arial, sans-serif`, category: "local" });
      }
      extra.sort((a, b) => a.label.localeCompare(b.label, "ru"));
      cachedLocalFonts = extra;
      return extra;
    })
    .catch(() => {
      localFontPromise = null;
      return [];
    });
  return localFontPromise;
}

export function getAllFonts(local: FontEntry[] = cachedLocalFonts || []): FontEntry[] {
  return local.length ? [...CURATED_FONTS, ...local] : CURATED_FONTS;
}

/** Quick heuristic check whether a font family is likely available in the current browser canvas. */
export function isFontAvailable(family: string): boolean {
  if (typeof document === "undefined") return true;
  const clean = family.replace(/["']/g, "").trim();
  if (!clean) return false;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return true;
  const sample = "mmmmmmmmmmlliWWWW1234567890АБВГД";
  const measure = (font: string) => { ctx.font = `24px ${font}`; return ctx.measureText(sample).width; };
  const baseMono = measure("monospace");
  const baseSans = measure("sans-serif");
  const baseSerif = measure("serif");
  const q = `"${clean}"`;
  return measure(`${q}, monospace`) !== baseMono || measure(`${q}, sans-serif`) !== baseSans || measure(`${q}, serif`) !== baseSerif;
}

/* ---------------- Document Font Substitutions & Theme Fonts ---------------- */
export interface FontSubRule { from: string; to: string }
export interface ThemeFonts { heading: string; body: string; fallback: string }

const SUBS_KEY = "aura.fontSubs";
const THEME_KEY = "aura.docTheme";
const THEME_FONTS_KEY = "aura.themeFonts";

export const DEFAULT_THEME_FONTS: ThemeFonts = {
  heading: "Aptos Display",
  body: "Aptos",
  fallback: '"Segoe UI", Arial, sans-serif',
};

export function loadFontSubs(): FontSubRule[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SUBS_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((r) => r && r.from && r.to) : [];
  } catch { return []; }
}

export function saveFontSubs(rules: FontSubRule[]) {
  try { localStorage.setItem(SUBS_KEY, JSON.stringify(rules)); } catch { /* ignore */ }
}

export function loadThemeFonts(): ThemeFonts {
  try {
    const raw = JSON.parse(localStorage.getItem(THEME_FONTS_KEY) || "null");
    if (raw && raw.heading && raw.body) return { ...DEFAULT_THEME_FONTS, ...raw };
  } catch { /* ignore */ }
  return { ...DEFAULT_THEME_FONTS };
}

export function saveThemeFonts(tf: ThemeFonts) {
  try { localStorage.setItem(THEME_FONTS_KEY, JSON.stringify(tf)); } catch { /* ignore */ }
  applyThemeFontsCss(tf);
}

export function resolveFontStack(familyOrLabel: string, subs = loadFontSubs(), tf = loadThemeFonts()): string {
  const clean = familyOrLabel.replace(/["']/g, "").trim();
  const rule = subs.find((r) => r.from.toLowerCase() === clean.toLowerCase());
  const target = rule ? rule.to : clean;
  const known = getAllFonts().find(
    (f) => f.label.toLowerCase() === target.toLowerCase() || f.family.toLowerCase() === target.toLowerCase()
  );
  if (known) {
    const fb = tf.fallback || "sans-serif";
    return known.stack.includes(fb) ? known.stack : `${known.stack}, ${fb}`;
  }
  const q = /\s/.test(target) ? `"${target}"` : target;
  return `${q}, ${tf.fallback || '"Segoe UI", Arial, sans-serif'}`;
}

export function applyThemeFontsCss(tf = loadThemeFonts()) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const headStack = resolveFontStack(tf.heading, [], tf);
  const bodyStack = resolveFontStack(tf.body, [], tf);
  root.style.setProperty("--aw-font-heading", headStack);
  root.style.setProperty("--aw-font-body", bodyStack);
  root.style.setProperty("--aw-font-fallback", tf.fallback || '"Segoe UI", Arial, sans-serif');
}

/* ---------------- Document Color Themes (10×6 tint/shade matrix) ---------------- */
export interface ColorTheme {
  id: string;
  name: string;
  colors: [string, string, string, string, string, string, string, string, string, string];
  /** [light1, dark1, light2, dark2, accent1..accent6] */
  names: string[];
}

export const COLOR_THEMES: ColorTheme[] = [
  {
    id: "office2024",
    name: "Office 2024",
    colors: ["#ffffff", "#000000", "#e8e8e8", "#0e2841", "#156082", "#e97132", "#196b24", "#0f9ed5", "#a02b93", "#4ea72e"],
    names: ["Белый, фон 1", "Чёрный, текст 1", "Светло-серый, фон 2", "Тёмно-синий, текст 2", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
  {
    id: "auraword",
    name: "AuraWord",
    colors: ["#ffffff", "#242424", "#f0f4f8", "#103b5c", "#0f6cbd", "#c4314b", "#107c10", "#008272", "#5c2d91", "#ca5010"],
    names: ["Белый, фон 1", "Графит, текст 1", "Холодный, фон 2", "Глубокий синий, текст 2", "Синий акцент", "Малиновый акцент", "Зелёный акцент", "Бирюзовый акцент", "Фиолетовый акцент", "Терракота акцент"],
  },
  {
    id: "ocean",
    name: "Океан",
    colors: ["#ffffff", "#102a43", "#d9e2ec", "#243b53", "#0b69a3", "#1992d4", "#2bb0ed", "#14919b", "#0e7c86", "#486581"],
    names: ["Белый", "Бездна", "Пена", "Сланцевый", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
  {
    id: "forest",
    name: "Лес",
    colors: ["#ffffff", "#1b2e1b", "#e8f0e6", "#2c4a2e", "#2d6a4f", "#52b788", "#95d5b2", "#7f5539", "#b08968", "#40916c"],
    names: ["Белый", "Хвоя", "Мох", "Дуб", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
  {
    id: "sunset",
    name: "Закат",
    colors: ["#ffffff", "#2b1b17", "#fdf0e6", "#4a2511", "#d94e1f", "#f08a24", "#f4b942", "#9e2a2b", "#540b0e", "#e09f3e"],
    names: ["Белый", "Уголь", "Крем", "Кора", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
  {
    id: "graphite",
    name: "Графит",
    colors: ["#ffffff", "#18181b", "#ececef", "#3f3f46", "#52525b", "#71717a", "#2563eb", "#0891b2", "#a1a1aa", "#27272a"],
    names: ["Белый", "Оникс", "Сталь", "Графит", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
  {
    id: "plum",
    name: "Слива",
    colors: ["#ffffff", "#241623", "#f3ebf2", "#472d4c", "#7c3f8a", "#a663cc", "#d88c9a", "#5f0f40", "#9a031e", "#6f2dbd"],
    names: ["Белый", "Ежевика", "Лаванда", "Баклажан", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
  {
    id: "paper",
    name: "Тёплая бумага",
    colors: ["#fffdf8", "#2d241c", "#f1eadc", "#524234", "#8c5a3c", "#b07d62", "#6b705c", "#a5a58d", "#cb997e", "#7f4f24"],
    names: ["Бумага", "Тушь", "Пергамент", "Сепия", "Акцент 1", "Акцент 2", "Акцент 3", "Акцент 4", "Акцент 5", "Акцент 6"],
  },
];

export const STANDARD_COLORS = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];

const hexToRgb = (h: string): [number, number, number] => {
  const c = h.replace("#", "");
  const n = c.length === 3 ? c.split("").map((x) => x + x).join("") : c.padEnd(6, "0");
  return [parseInt(n.slice(0, 2), 16) || 0, parseInt(n.slice(2, 4), 16) || 0, parseInt(n.slice(4, 6), 16) || 0];
};
const rgbToHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** Compute Office-like tint/shade for a base hex color. factor > 0 lightens, < 0 darkens. */
export function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  if (factor >= 0) return rgbToHex(r + (255 - r) * factor, g + (255 - g) * factor, b + (255 - b) * factor);
  const k = 1 + factor;
  return rgbToHex(r * k, g * k, b * k);
}

/** Generate 5 tint/shade rows matching Microsoft Word's 10×6 Theme Colors grid. */
export function themeMatrix(theme: ColorTheme): { color: string; label: string }[][] {
  const baseRow = theme.colors.map((c, i) => ({ color: c, label: theme.names[i] }));
  const rows: { color: string; label: string }[][] = [baseRow];
  const factorsByCol = (c: string, colIdx: number): [number, string][] => {
    if (colIdx === 0) return [[-0.05, "Темнее на 5%"], [-0.15, "Темнее на 15%"], [-0.25, "Темнее на 25%"], [-0.35, "Темнее на 35%"], [-0.5, "Темнее на 50%"]];
    if (colIdx === 1) return [[0.5, "Светлее на 50%"], [0.35, "Светлее на 35%"], [0.25, "Светлее на 25%"], [0.15, "Светлее на 15%"], [0.05, "Светлее на 5%"]];
    void c;
    return [[0.8, "Светлее на 80%"], [0.6, "Светлее на 60%"], [0.4, "Светлее на 40%"], [-0.25, "Темнее на 25%"], [-0.5, "Темнее на 50%"]];
  };
  for (let r = 0; r < 5; r++) {
    rows.push(theme.colors.map((c, i) => {
      const [f, desc] = factorsByCol(c, i)[r];
      return { color: shadeHex(c, f), label: `${theme.names[i]}, ${desc}` };
    }));
  }
  return rows;
}

export function loadDocThemeId(): string {
  try { return localStorage.getItem(THEME_KEY) || "office2024"; } catch { return "office2024"; }
}

export function getDocTheme(id?: string): ColorTheme {
  const tid = id || loadDocThemeId();
  return COLOR_THEMES.find((t) => t.id === tid) || COLOR_THEMES[0];
}

export function applyDocTheme(themeId: string) {
  const theme = getDocTheme(themeId);
  try { localStorage.setItem(THEME_KEY, theme.id); } catch { /* ignore */ }
  if (typeof document !== "undefined") {
    const r = document.documentElement;
    theme.colors.forEach((c, i) => r.style.setProperty(`--aw-theme-${i}`, c));
  }
  return theme;
}

/* ---------------- Underline, Text Effects & Gradient Presets ---------------- */
export const UNDERLINE_STYLES: { v: string; l: string; css: string; thick?: string }[] = [
  { v: "none", l: "(нет)", css: "none" },
  { v: "single", l: "Одинарное", css: "solid" },
  { v: "double", l: "Двойное", css: "double" },
  { v: "thick", l: "Толстое", css: "solid", thick: "2.2px" },
  { v: "dotted", l: "Точечное", css: "dotted" },
  { v: "dash", l: "Штриховое", css: "dashed" },
  { v: "dotDash", l: "Штрихпунктирное", css: "dashed" },
  { v: "dotDotDash", l: "Штрих-две-точки", css: "dotted" },
  { v: "wave", l: "Волнистое", css: "wavy" },
  { v: "wavyDouble", l: "Двойное волнистое", css: "wavy", thick: "2px" },
];

export const TEXT_EFFECTS: { v: string; l: string; cssText: string }[] = [
  { v: "", l: "(нет)", cssText: "" },
  { v: "shadow", l: "Тень", cssText: "text-shadow: 1.5px 1.5px 2.5px rgba(0,0,0,0.42);" },
  { v: "outline", l: "Контур", cssText: "-webkit-text-stroke: 0.7px currentColor; color: transparent;" },
  { v: "glow", l: "Свечение", cssText: "text-shadow: 0 0 6px rgba(15,108,189,0.75), 0 0 12px rgba(15,108,189,0.45);" },
  { v: "reflection", l: "Отражение", cssText: "-webkit-box-reflect: below -2px linear-gradient(transparent 45%, rgba(0,0,0,0.28));" },
  { v: "emboss", l: "Рельеф", cssText: "text-shadow: 1px 1px 0 #fff, -1px -1px 0 #808080;" },
  { v: "imprint", l: "Утопленный", cssText: "text-shadow: -1px -1px 0 #fff, 1px 1px 0 #808080;" },
];

export const TEXT_GRADIENTS: { id: string; label: string; css: string }[] = [
  { id: "", label: "Без градиента", css: "" },
  { id: "ocean", label: "Океан", css: "linear-gradient(90deg, #0f4761, #0f9ed5)" },
  { id: "sunset", label: "Закат", css: "linear-gradient(90deg, #c4314b, #f08a24)" },
  { id: "forest", label: "Изумруд", css: "linear-gradient(90deg, #196b24, #4ea72e)" },
  { id: "berry", label: "Фиолетовый", css: "linear-gradient(90deg, #5c2d91, #a02b93)" },
  { id: "gold", label: "Золото", css: "linear-gradient(180deg, #f4c430, #b87300)" },
  { id: "steel", label: "Сталь", css: "linear-gradient(180deg, #8b95a5, #24292f)" },
];

export function applyTextEffectToSpan(sp: HTMLElement, fx: string) {
  sp.style.removeProperty("text-shadow");
  sp.style.removeProperty("-webkit-text-stroke");
  sp.style.removeProperty("-webkit-box-reflect");
  if (!fx) { sp.removeAttribute("data-fx"); return; }
  sp.setAttribute("data-fx", fx);
  if (fx === "shadow") sp.style.textShadow = "1.5px 1.5px 2.5px rgba(0,0,0,0.42)";
  else if (fx === "outline") sp.style.setProperty("-webkit-text-stroke", "0.7px currentColor");
  else if (fx === "glow") sp.style.textShadow = "0 0 6px rgba(15,108,189,0.75), 0 0 12px rgba(15,108,189,0.45)";
  else if (fx === "reflection") sp.style.setProperty("-webkit-box-reflect", "below -2px linear-gradient(transparent 45%, rgba(0,0,0,0.28))");
  else if (fx === "emboss") sp.style.textShadow = "1px 1px 0 #fff, -1px -1px 0 #808080";
  else if (fx === "imprint") sp.style.textShadow = "-1px -1px 0 #fff, 1px 1px 0 #808080";
}

export function applyTextGradientToSpan(sp: HTMLElement, gradIdOrCss: string) {
  if (!gradIdOrCss) {
    sp.removeAttribute("data-tgrad");
    sp.style.removeProperty("background-image");
    sp.style.removeProperty("-webkit-background-clip");
    sp.style.removeProperty("background-clip");
    sp.style.removeProperty("-webkit-text-fill-color");
    return;
  }
  const preset = TEXT_GRADIENTS.find((g) => g.id === gradIdOrCss);
  const css = preset ? preset.css : gradIdOrCss;
  sp.setAttribute("data-tgrad", preset ? preset.id : css);
  sp.style.backgroundImage = css;
  sp.style.setProperty("-webkit-background-clip", "text");
  sp.style.backgroundClip = "text";
  sp.style.setProperty("-webkit-text-fill-color", "transparent");
}

export function buildOpenTypeString(opts: { ligatures?: string; numSpacing?: string; numForms?: string; stylSet?: string }): string {
  const parts: string[] = [];
  if (opts.ligatures === "none") parts.push('"liga" 0', '"clig" 0', '"dlig" 0');
  else if (opts.ligatures === "standard") parts.push('"liga" 1', '"clig" 1');
  else if (opts.ligatures === "contextual") parts.push('"liga" 1', '"clig" 1', '"calt" 1');
  else if (opts.ligatures === "historical") parts.push('"liga" 1', '"dlig" 1', '"hlig" 1');
  else if (opts.ligatures === "all") parts.push('"liga" 1', '"clig" 1', '"calt" 1', '"dlig" 1', '"hlig" 1');

  if (opts.numSpacing === "proportional") parts.push('"pnum" 1');
  else if (opts.numSpacing === "tabular") parts.push('"tnum" 1');

  if (opts.numForms === "lining") parts.push('"lnum" 1');
  else if (opts.numForms === "oldstyle") parts.push('"onum" 1');

  if (opts.stylSet && opts.stylSet !== "none") parts.push(`"${opts.stylSet}" 1`);
  return parts.join(", ");
}

/* ---------------- Custom Symbol Shortcuts ---------------- */
export interface SymbolShortcut { combo: string; char: string; label?: string }
const SYM_SC_KEY = "aura.symbolShortcuts";
const SYM_RECENT_KEY = "aura.recentSymbols";

export function loadSymbolShortcuts(): SymbolShortcut[] {
  try {
    const arr = JSON.parse(localStorage.getItem(SYM_SC_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter((x) => x && x.combo && x.char) : [];
  } catch { return []; }
}

export function saveSymbolShortcuts(list: SymbolShortcut[]) {
  try { localStorage.setItem(SYM_SC_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

export function matchSymbolShortcut(e: KeyboardEvent): string | null {
  const list = loadSymbolShortcuts();
  if (!list.length) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (["Control", "Alt", "Shift", "Meta"].includes(k)) return null;
  parts.push(k);
  const combo = parts.join("+");
  const found = list.find((s) => s.combo.toLowerCase() === combo.toLowerCase());
  return found ? found.char : null;
}

export function loadRecentSymbols(): string[] {
  try {
    const arr = JSON.parse(localStorage.getItem(SYM_RECENT_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : ["©", "®", "™", "€", "₽", "—", "…", "«", "»", "±", "×", "÷", "→", "≤", "≥", "№"];
  } catch {
    return ["©", "®", "™", "€", "₽", "—", "…", "«", "»", "±", "×", "÷", "→", "≤", "≥", "№"];
  }
}

export function pushRecentSymbol(ch: string): string[] {
  const cur = loadRecentSymbols().filter((x) => x !== ch);
  cur.unshift(ch);
  const next = cur.slice(0, 24);
  try { localStorage.setItem(SYM_RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
