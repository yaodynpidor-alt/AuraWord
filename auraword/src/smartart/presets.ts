/* LocalStorage-backed named style presets, favorites, custom color sets, and shared Format Painter clipboard
 * for AuraWord SmartArt nodes and regular drawing shapes. */
import type { ArrowEnd, FxSpec, GradSpec, PatternSpec, TextSpec } from "./model";

export interface FormatStylePreset {
  id: string;
  name: string;
  favorite?: boolean;
  fill?: string | null;
  alpha?: number;
  grad?: GradSpec;
  pattern?: PatternSpec;
  line?: string | null;
  lineAlpha?: number;
  lineW?: number;
  dash?: string;
  headEnd?: ArrowEnd;
  tailEnd?: ArrowEnd;
  fx?: FxSpec;
  tx?: TextSpec;
}

export interface CustomColorSet {
  id: string;
  name: string;
  colors: string[];
  favorite?: boolean;
}

const PRESETS_KEY = "aw_format_presets_v1";
const COLORS_KEY = "aw_custom_color_sets_v1";

const DEFAULT_PRESETS: FormatStylePreset[] = [
  {
    id: "builtin_fluent_blue",
    name: "Акцент синий (стекло)",
    favorite: true,
    grad: { a: "#0f6cbd", b: "#115ea3", angle: 135, type: "linear" },
    line: "#ffffff",
    lineW: 1.5,
    fx: { shadow: "outer", shadowBlur: 6, shadowDist: 3, shadowAngle: 90, shadowColor: "#000000", shadowAlpha: 0.25 },
    tx: { color: "#ffffff", bold: true },
  },
  {
    id: "builtin_soft_card",
    name: "Светлая карточка",
    favorite: true,
    fill: "#f3f6fa",
    line: "#0f6cbd",
    lineW: 1.5,
    fx: { shadow: "outer", shadowBlur: 4, shadowDist: 2, shadowAngle: 90, shadowColor: "#0e2841", shadowAlpha: 0.14 },
    tx: { color: "#1e293b" },
  },
  {
    id: "builtin_outline_accent",
    name: "Контурный акцент",
    fill: "#ffffff",
    line: "#e97132",
    lineW: 2.5,
    dash: "solid",
    tx: { color: "#1e293b", bold: true },
  },
  {
    id: "builtin_hatch_note",
    name: "Штриховка",
    pattern: { kind: "diag", fg: "#156082", bg: "#eef5f9" },
    line: "#156082",
    lineW: 1.5,
    tx: { color: "#0e2841", bold: true },
  },
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}
function safeWrite(key: string, val: unknown) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(val));
  } catch { /* ignore quota errors */ }
}

export function loadPresets(): FormatStylePreset[] {
  const saved = safeRead<FormatStylePreset[] | null>(PRESETS_KEY, null);
  return saved && Array.isArray(saved) && saved.length ? saved : DEFAULT_PRESETS;
}
export function savePresets(list: FormatStylePreset[]) {
  safeWrite(PRESETS_KEY, list);
}
export function addPreset(p: Omit<FormatStylePreset, "id">): FormatStylePreset[] {
  const next = [{ ...p, id: "p_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }, ...loadPresets()];
  savePresets(next);
  return next;
}
export function deletePreset(id: string): FormatStylePreset[] {
  const next = loadPresets().filter((p) => p.id !== id);
  savePresets(next);
  return next;
}
export function togglePresetFav(id: string): FormatStylePreset[] {
  const next = loadPresets().map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p));
  savePresets(next);
  return next;
}

export function loadCustomColorSets(): CustomColorSet[] {
  return safeRead<CustomColorSet[]>(COLORS_KEY, []);
}
export function saveCustomColorSet(name: string, colors: string[]): CustomColorSet[] {
  const next = [{ id: "cs_" + Date.now().toString(36), name, colors }, ...loadCustomColorSets()];
  safeWrite(COLORS_KEY, next);
  return next;
}
export function deleteCustomColorSet(id: string): CustomColorSet[] {
  const next = loadCustomColorSets().filter((c) => c.id !== id);
  safeWrite(COLORS_KEY, next);
  return next;
}

/* Shared Format Painter clipboard (works across SmartArt shapes & aw-shape objects) */
let _painter: FormatStylePreset | null = null;
const _listeners = new Set<() => void>();
const emit = () => _listeners.forEach((fn) => fn());

export function setFormatPainter(style: FormatStylePreset | null) {
  _painter = style ? JSON.parse(JSON.stringify(style)) : null;
  emit();
}
export function getFormatPainter(): FormatStylePreset | null {
  return _painter;
}
export function subscribeFormatPainter(fn: () => void): () => void {
  _listeners.add(fn);
  return () => { _listeners.delete(fn); };
}
