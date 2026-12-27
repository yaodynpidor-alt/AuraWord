// Multi-layer (multi-colour) icons for AuraWord, 20x20 grid. One entry per icon, drawn individually from the reference screenshots.
// Layer: d = path data (sub-paths start with M), c = stroke colour (default currentColor), f = fill colour, sw = stroke-width multiplier.
export type Layer = { d: string; c?: string; f?: string; sw?: number };

const BLUE = "#2a7cd6", GREEN = "#2f8f4d", RED = "#c43e3e", ORANGE = "#c27a2c", DARK = "#424242", WHITE = "#ffffff";
const CLIP = "M7 3.5H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-12a1 1 0 0 0-1-1h-2 M7 2.5h6v2.5H7z";
const PAGE = "M4 2.5h8l4 4V17H4z M12 2.5v4h4";
const PAGEB = "M2.5 2.5h8l4 4V17h-12z M10.5 2.5v4h4"; // page shifted left so that page+badge ink is centred on x=10
const CLOUD = "M2.5 3h13v9.5H8.5l-3.5 3v-3H2.5z";
const badge = (cx: number, cy: number, col: string): Layer => ({ d: `M${cx} ${cy - 3.5}a3.5 3.5 0 1 0 .01 0z`, c: col, f: col });

export const ICON_LAYERS: Record<string, Layer[]> = {
  // ---- Вставка
  object: [{ d: "M4 3.5h7.5l3 3V16H4z M11.5 3.5v3h3" }, { d: "M8.8 15.2l.6-2.4 5.6-5.6 1.8 1.8-5.6 5.6z", c: BLUE }],
  // ---- Ссылки / Вид
  footnote: [{ d: "M2 15.5L5.5 5 9 15.5 M3.3 12h4.4" }, { d: "M11 7.5v8 M11 11.2c.6-.7 1.4-1 2.2-1a2.5 2.5 0 0 1 0 5c-.8 0-1.6-.3-2.2-1" }, { d: "M15.2 3.3l1.2-.8v5" }],
  refresh: [{ d: "M16 9a6 6 0 0 0-11-2.7 M4 11a6 6 0 0 0 11 2.7 M4.8 3v3.6h3.6 M15.2 17v-3.6h-3.6", c: GREEN }],
  // ---- Рецензирование
  spell: [{ d: "M2 9.5L4.5 3 7 9.5 M3 7.3h3 M8.8 3v6.5h1.7a1.6 1.6 0 0 0 0-3.2H8.8 M10.3 6.3a1.5 1.5 0 0 0 0-3.3H8.8 M17.8 4.4a2.6 2.6 0 0 0-4.5.9v2.4a2.6 2.6 0 0 0 4.5.9" }, { d: "M5.5 14.2l3 3 7-7.2", c: GREEN, sw: 1.2 }],
  stats: [{ d: "M10 3.5h7 M13 6.5h4 M3 3.5h4" }, { d: "M3.5 12.2l1.5-.8v5.3 M7.8 12.4a1.6 1.6 0 0 1 3 .6c0 1.2-3 2.3-3 3.8h3.2 M13 11.8h3.4l-1.8 2.2a1.9 1.9 0 1 1-1.6 3" }],
  readability: [{ d: "M8 2.8a1.6 1.6 0 1 0 .01 0z M3 7l5 1.2L13 7 M8 8.2v4.3 M8 12.5l-2.4 4.8 M8 12.5l2.4 4.8" }, badge(15, 15, BLUE), { d: "M13.3 15.1l1.3 1.3 2.2-2.4", c: WHITE }],
  commentPrev: [{ d: CLOUD }, badge(15, 14.5, BLUE), { d: "M16.5 14.5h-3.6 M14.2 12.9l-1.6 1.6 1.6 1.6", c: WHITE }],
  commentNext: [{ d: CLOUD }, badge(15, 14.5, BLUE), { d: "M13.5 14.5h3.6 M15.8 12.9l1.6 1.6-1.6 1.6", c: WHITE }],
  commentDel: [{ d: CLOUD }, badge(15, 14.5, RED), { d: "M13.4 12.9l3.2 3.2 M16.6 12.9l-3.2 3.2", c: WHITE }],
  track: [{ d: PAGE }, { d: "M7.5 14.4l.5-2 4.4-4.4 1.5 1.5-4.4 4.4z", c: BLUE }],
  accept: [{ d: PAGEB }, badge(14, 15, GREEN), { d: "M12.3 15.1l1.3 1.3 2.2-2.4", c: WHITE }],
  reject: [{ d: PAGEB }, badge(14, 15, RED), { d: "M12.4 13.5l3.2 3.2 M15.6 13.5l-3.2 3.2", c: WHITE }],
  back: [{ d: PAGEB }, badge(14, 15, BLUE), { d: "M15.7 15h-3.6 M13.4 13.4L11.8 15l1.6 1.6", c: WHITE }],
  next: [{ d: PAGEB }, badge(14, 15, BLUE), { d: "M12.3 15h3.6 M14.6 13.4l1.6 1.6-1.6 1.6", c: WHITE }],
  // ---- Справка
  whatsNew: [{ d: "M9 4.2a4.3 4.3 0 0 0-4.3 4.3v3L3.2 14.2h11.6l-1.5-2.7v-3A4.3 4.3 0 0 0 9 4.2z M7.2 16.6a1.9 1.9 0 0 0 3.6 0" }, { d: "M14.2 5l1.2-1.5 M15.4 7.2l1.8-.5 M12 3.2l.1-1.4", c: BLUE }],
  // ---- Контекстное меню / мини-панель
  pasteText: [{ d: CLIP, c: ORANGE }, { d: "M7.3 15L10 8l2.7 7 M8.2 12.6h3.6", c: "#1f5fbf" }],
  pasteMerge: [{ d: CLIP, c: ORANGE }, badge(13.5, 15, BLUE), { d: "M13.5 13.6v2.8 M12.1 15h2.8", c: WHITE }],
  pasteMd: [{ d: CLIP, c: DARK }, { d: "M6.5 15.5v-5l1.7 2 1.7-2v5 M13 10.5v5 M11.6 14l1.4 1.5 1.4-1.5", c: BLUE }],
  copyMd: [{ d: "M7 7h9v10H7z M4 13V3h9", c: DARK }, { d: "M8.5 14.5v-4l1.3 1.5 1.3-1.5v4 M13.6 10.5v4 M12.6 13.4l1 1.1 1-1.1", c: BLUE }],
  spellLang: [{ d: "M4 3h9v14H4z M6.3 8.5l1.6 1.6 3-3.4", c: DARK }, { d: "M14.5 11.2a3.3 3.3 0 1 0 .01 0z M11.2 14.5h6.6 M14.5 11.2c-1.4 1.8-1.4 4.8 0 6.6 M14.5 11.2c1.4 1.8 1.4 4.8 0 6.6", c: BLUE }],
  paraOpts: [{ d: "M2.5 5h6 M2.5 9h4 M2.5 13h6 M12 3.5a3 3 0 0 0 0 6h4 M14 3.5v12 M16.5 3.5v12", c: DARK }],
  translateC: [{ d: "M3 13l3-8 3 8 M4.1 10.5h3.8", c: BLUE }, { d: "M11 6h6 M14 4v2 M12 6c.5 3 2 4.5 4.5 5.5 M16 6c-.5 3-2 4.5-4.5 5.5", c: GREEN }],
  styleA: [{ d: "M2.5 15.5L6.5 4.5l4 11 M3.9 12h5.2", c: "#1f5fbf" }, { d: "M11.5 14.5l4.8-4.8 1.8 1.8-4.8 4.8-2.3.5z", c: BLUE }],
};
