export type PageSettings = {
  size: "A4" | "Letter" | "Legal" | "A3";
  orientation: "portrait" | "landscape";
  margins: { top: number; bottom: number; left: number; right: number }; // cm
  columns: number;
  header: string;
  footer: string;
  pageNumbers: boolean;
  background: string;
  watermark: string;
  pageBorder: boolean;
  fontFamily: string;
  fontSize: number; // pt
  hyphenation: boolean;
  // Optional fields below are persisted inside the existing `page` JSONB column,
  // so no schema migration is required to store them.
  trackChanges?: boolean; // режим записи исправлений (Track Changes)
  theme?: string; // id темы документа (см. THEMES)
};

export const THEMES: Record<string, { label: string; fontFamily: string; fontSize: number; heading: string }> = {
  office: { label: "Тема Office", fontFamily: "Calibri", fontSize: 11, heading: "#2f5496" },
  academic: { label: "Академическая", fontFamily: "Times New Roman", fontSize: 12, heading: "#000000" },
  modern: { label: "Современная", fontFamily: "Segoe UI", fontSize: 11, heading: "#185abd" },
  contrast: { label: "Контрастная", fontFamily: "Arial", fontSize: 11, heading: "#000000" },
};

export type CommentItem = {
  id: number;
  author: string;
  text: string;
  date: string;
  resolved: boolean;
  quote: string;
  replies: { author: string; text: string; date: string }[];
};

export type DocState = {
  id: number | null;
  title: string;
  page: PageSettings;
  language: string;
  comments: CommentItem[];
};

export const CM = 96 / 2.54;
export const GAP = 20;

export const PAGE_SIZES: Record<PageSettings["size"], { w: number; h: number; label: string }> = {
  A4: { w: 21, h: 29.7, label: "A4 (21 × 29,7 см)" },
  Letter: { w: 21.59, h: 27.94, label: "Letter (21,59 × 27,94 см)" },
  Legal: { w: 21.59, h: 35.56, label: "Legal (21,59 × 35,56 см)" },
  A3: { w: 29.7, h: 42, label: "A3 (29,7 × 42 см)" },
};

export const DEFAULT_PAGE: PageSettings = {
  size: "A4",
  orientation: "portrait",
  margins: { top: 2.54, bottom: 2.54, left: 2.54, right: 2.54 },
  columns: 1,
  header: "",
  footer: "",
  pageNumbers: false,
  background: "#ffffff",
  watermark: "",
  pageBorder: false,
  fontFamily: "Calibri",
  fontSize: 11,
  hyphenation: false,
};

export function pageDims(p: PageSettings) {
  const s = PAGE_SIZES[p.size];
  const [w, h] = p.orientation === "portrait" ? [s.w, s.h] : [s.h, s.w];
  return { w: w * CM, h: h * CM, wcm: w, hcm: h };
}

export const FONTS = [
  "Calibri", "Arial", "Times New Roman", "Segoe UI", "Cambria", "Georgia", "Verdana", "Tahoma",
  "Courier New", "Consolas", "Trebuchet MS", "Comic Sans MS", "Garamond", "Palatino Linotype",
  "Impact", "Candara", "Century Gothic", "Book Antiqua", "Lucida Console", "Arial Narrow",
];
export const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
export const LANGUAGES = [
  ["ru-RU", "Русский"], ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["de-DE", "Deutsch"],
  ["fr-FR", "Français"], ["es-ES", "Español"], ["uk-UA", "Українська"], ["pl-PL", "Polski"],
];
