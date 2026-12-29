/* Design tab: Office Themes, Document Style Sets, Theme Effects, and Custom Themes. */
import { COLOR_THEMES, applyDocTheme, applyThemeFontsCss, saveThemeFonts, type ColorTheme, type ThemeFonts } from "./fonts";

export interface ThemeEffects {
  id: string;
  name: string;
  radiusPx: number;
  shadow: string;
  borderStyle: string;
}

export const THEME_EFFECTS: ThemeEffects[] = [
  { id: "office", name: "Office (мягкие тени)", radiusPx: 4, shadow: "0 2px 6px rgba(0,0,0,.10)", borderStyle: "1px solid rgba(0,0,0,.12)" },
  { id: "flat", name: "Плоский (без теней)", radiusPx: 0, shadow: "none", borderStyle: "1px solid rgba(0,0,0,.20)" },
  { id: "rounded", name: "Скруглённый", radiusPx: 12, shadow: "0 4px 12px rgba(0,0,0,.12)", borderStyle: "1px solid rgba(0,0,0,.08)" },
  { id: "elevated", name: "Глубокий рельеф", radiusPx: 6, shadow: "0 8px 24px rgba(0,0,0,.20)", borderStyle: "1px solid rgba(0,0,0,.06)" },
];

export interface FullTheme {
  id: string;
  name: string;
  colorThemeId: string;
  fonts: ThemeFonts;
  effectId: string;
  custom?: boolean;
  customColors?: ColorTheme["colors"];
}

export const BUILTIN_THEMES: FullTheme[] = [
  { id: "office2024", name: "Office 2024", colorThemeId: "office2024", fonts: { heading: "Aptos Display", body: "Aptos", fallback: '"Segoe UI", Arial, sans-serif' }, effectId: "office" },
  { id: "auraword", name: "AuraWord", colorThemeId: "auraword", fonts: { heading: "Segoe UI", body: "Segoe UI", fallback: "Arial, sans-serif" }, effectId: "office" },
  { id: "ocean", name: "Океан", colorThemeId: "ocean", fonts: { heading: "Georgia", body: "Calibri", fallback: "Arial, sans-serif" }, effectId: "rounded" },
  { id: "forest", name: "Лес", colorThemeId: "forest", fonts: { heading: "Cambria", body: "Calibri", fallback: "Georgia, serif" }, effectId: "office" },
  { id: "sunset", name: "Закат", colorThemeId: "sunset", fonts: { heading: "Trebuchet MS", body: "Segoe UI", fallback: "sans-serif" }, effectId: "elevated" },
  { id: "minimal", name: "Монохром", colorThemeId: "office2024", fonts: { heading: "Inter", body: "Inter", fallback: "Arial, sans-serif" }, effectId: "flat" },
  { id: "classic", name: "Классика", colorThemeId: "forest", fonts: { heading: "Times New Roman", body: "Times New Roman", fallback: "Georgia, serif" }, effectId: "flat" },
  { id: "editorial", name: "Издательская", colorThemeId: "sunset", fonts: { heading: "Palatino Linotype", body: "Georgia", fallback: "serif" }, effectId: "rounded" },
];

export interface DocStyleSet {
  id: string;
  name: string;
  description: string;
  css: string;
}

export const STYLE_SETS: DocStyleSet[] = [
  { id: "basic", name: "Базовый", description: "Стандартное оформление Office", css: "" },
  {
    id: "modern", name: "Современный", description: "Чёткие заголовки и воздушные интервалы",
    css: `.editor { line-height: 1.38; } .editor h1 { font-size: 22pt; font-weight: 700; letter-spacing: -0.02em; margin: 18pt 0 8pt; color: var(--aw-accent1, #0f6cbd); } .editor h2 { font-size: 15pt; font-weight: 600; margin: 14pt 0 6pt; color: var(--aw-dark2, #103b5c); } .editor p { margin: 0 0 9pt; }`,
  },
  {
    id: "academic", name: "Академический", description: "Классическая вёрстка с отступами и Times/Georgia",
    css: `.editor { font-family: Georgia, "Times New Roman", serif; line-height: 1.5; } .editor p { text-indent: 1.25cm; margin: 0 0 4pt; text-align: justify; } .editor h1 { font-family: Georgia, serif; font-size: 16pt; font-weight: 700; text-align: center; color: #111; margin: 16pt 0 10pt; } .editor h2 { font-family: Georgia, serif; font-size: 13pt; font-weight: 700; color: #222; margin: 12pt 0 6pt; }`,
  },
  {
    id: "ruled", name: "С разделителями", description: "Подчёркнутые заголовки разделов",
    css: `.editor h1 { border-bottom: 2px solid var(--aw-accent1, #0f6cbd); padding-bottom: 4pt; margin: 16pt 0 8pt; font-weight: 600; } .editor h2 { border-bottom: 1px solid #d0d0d0; padding-bottom: 2pt; margin: 12pt 0 6pt; color: var(--aw-dark2, #0f4761); }`,
  },
  {
    id: "compact", name: "Компактный", description: "Плотная вёрстка для отчётов и справок",
    css: `.editor { font-size: 10pt; line-height: 1.15; } .editor p { margin: 0 0 4pt; } .editor h1 { font-size: 15pt; font-weight: 700; margin: 10pt 0 4pt; } .editor h2 { font-size: 12pt; font-weight: 700; margin: 8pt 0 3pt; }`,
  },
  {
    id: "elegant", name: "Элегантный", description: "Заглавные малые заголовки с разрядкой",
    css: `.editor { line-height: 1.45; } .editor h1 { text-transform: uppercase; letter-spacing: 0.12em; font-size: 17pt; font-weight: 400; text-align: center; border-top: 1px solid var(--aw-accent1, #0f6cbd); border-bottom: 1px solid var(--aw-accent1, #0f6cbd); padding: 8pt 0; color: var(--aw-dark2, #103b5c); } .editor h2 { text-transform: uppercase; letter-spacing: 0.08em; font-size: 11.5pt; font-weight: 600; color: var(--aw-accent1, #0f6cbd); }`,
  },
  {
    id: "business", name: "Деловой", description: "Акцентная левая полоса у заголовков",
    css: `.editor h1 { border-left: 4px solid var(--aw-accent1, #0f6cbd); padding-left: 10pt; font-weight: 600; color: var(--aw-dark2, #0e2841); } .editor h2 { border-left: 3px solid var(--aw-accent2, #e97132); padding-left: 8pt; font-weight: 600; color: #242424; }`,
  },
  {
    id: "editorial", name: "Журнальный", description: "Контрастные крупные заголовки",
    css: `.editor h1 { font-family: "Palatino Linotype", Georgia, serif; font-size: 28pt; font-weight: 700; line-height: 1.05; color: #111; margin: 12pt 0 8pt; } .editor h2 { font-style: italic; font-family: Georgia, serif; font-size: 15pt; color: var(--aw-accent1, #156082); }`,
  },
];

const LS_CUSTOM_THEMES = "auraword.custom_themes.v1";
const LS_ACTIVE_THEME = "auraword.active_theme.v1";
const LS_ACTIVE_SET = "auraword.active_styleset.v1";
const LS_DEFAULT_THEME = "auraword.default_theme.v1";

export const designStore = {
  loadCustomThemes(): FullTheme[] {
    try {
      const a = JSON.parse(localStorage.getItem(LS_CUSTOM_THEMES) || "[]");
      return Array.isArray(a) ? a : [];
    } catch { return []; }
  },
  saveCustomTheme(t: FullTheme) {
    const list = designStore.loadCustomThemes().filter((x) => x.id !== t.id);
    list.unshift({ ...t, custom: true });
    try { localStorage.setItem(LS_CUSTOM_THEMES, JSON.stringify(list)); } catch { /* ignore */ }
  },
  deleteCustomTheme(id: string) {
    try { localStorage.setItem(LS_CUSTOM_THEMES, JSON.stringify(designStore.loadCustomThemes().filter((x) => x.id !== id))); } catch { /* ignore */ }
  },
  allThemes(): FullTheme[] {
    return [...BUILTIN_THEMES, ...designStore.loadCustomThemes()];
  },
  getActiveThemeId(): string {
    try { return localStorage.getItem(LS_ACTIVE_THEME) || localStorage.getItem(LS_DEFAULT_THEME) || "office2024"; } catch { return "office2024"; }
  },
  getActiveStyleSetId(): string {
    try { return localStorage.getItem(LS_ACTIVE_SET) || "basic"; } catch { return "basic"; }
  },
  setDefaultTheme(themeId: string, setId: string) {
    try {
      localStorage.setItem(LS_DEFAULT_THEME, themeId);
      localStorage.setItem(LS_ACTIVE_THEME, themeId);
      localStorage.setItem(LS_ACTIVE_SET, setId);
    } catch { /* ignore */ }
  },
};

export function applyFullTheme(themeId: string) {
  const t = designStore.allThemes().find((x) => x.id === themeId) || BUILTIN_THEMES[0];
  const ct = COLOR_THEMES.find((c) => c.id === t.colorThemeId) || COLOR_THEMES[0];
  const colors = t.customColors || ct.colors;
  const eff = THEME_EFFECTS.find((e) => e.id === t.effectId) || THEME_EFFECTS[0];

  try { localStorage.setItem(LS_ACTIVE_THEME, t.id); } catch { /* ignore */ }
  applyDocTheme(ct.id);
  saveThemeFonts(t.fonts);
  applyThemeFontsCss(t.fonts);

  if (typeof document !== "undefined") {
    const r = document.documentElement.style;
    r.setProperty("--aw-light1", colors[0]);
    r.setProperty("--aw-dark1", colors[1]);
    r.setProperty("--aw-light2", colors[2]);
    r.setProperty("--aw-dark2", colors[3]);
    r.setProperty("--aw-accent1", colors[4]);
    r.setProperty("--aw-accent2", colors[5]);
    r.setProperty("--aw-accent3", colors[6]);
    r.setProperty("--aw-accent4", colors[7]);
    r.setProperty("--aw-accent5", colors[8]);
    r.setProperty("--aw-accent6", colors[9]);
    r.setProperty("--aw-effect-radius", eff.radiusPx + "px");
    r.setProperty("--aw-effect-shadow", eff.shadow);
    r.setProperty("--aw-effect-border", eff.borderStyle);
  }
}

export function injectDocStyleSet(setId: string) {
  try { localStorage.setItem(LS_ACTIVE_SET, setId); } catch { /* ignore */ }
  if (typeof document === "undefined") return;
  const s = STYLE_SETS.find((x) => x.id === setId) || STYLE_SETS[0];
  let el = document.getElementById("aw-doc-styleset") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "aw-doc-styleset";
    document.head.appendChild(el);
  }
  el.textContent = s.css;
}
