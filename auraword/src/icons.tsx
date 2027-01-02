import { ICONS20, ICONS28, TOKENS, type Layer } from "./iconset";

// Compact outline icon set (20x20 grid). Sub-paths are separated automatically at every "M".
export const ICON_PATHS: Record<string, string> = {
  undo: "M7.5 3L3.5 7l4 4M3.5 7h8a5 5 0 0 1 0 10H8.5",
  redo: "M12.5 3l4 4-4 4M16.5 7H8.5a5 5 0 0 0 0 10h3",
  paste: "M7 3.5H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-12a1 1 0 0 0-1-1h-2 M7 2.5h6v2.5H7z M7 9h6 M7 12h6",
  cut: "M6 3l8 11 M14 3 6 14 M5 12.5a2 2 0 1 0 .01 0z M15 12.5a2 2 0 1 0 .01 0z",
  copy: "M7 7h9v10H7z M4 13V3h9",
  painter: "M4 3h10v4H4z M14 5h2v4H10v3 M9 12h2v5H9z",
  bullets: "M3.5 5h.01 M3.5 10h.01 M3.5 15h.01 M7 5h10 M7 10h10 M7 15h10",
  numbering: "M2.75 4L4.25 3.5v3M2.75 9.5h2l-2 2.5h2M2.75 14.5h2v1h-2M2.75 16.5h2v-2M7.25 4.5h10M7.25 9.5h10M7.25 14.5h10",
  multilevel: "M3 5h.01 M6 5h11 M6 10h.01 M9 10h8 M6 15h.01 M9 15h8",
  sort: "M5.25 3.5v13M2.75 14L5.25 16.5l2.5-2.5M10.25 5.5h7M10.25 9.5h5M10.25 13.5h3",
  outdent: "M3 4h14 M9 8h8 M9 12h8 M3 16h14 M6 7 3 10l3 3",
  indent: "M3 4h14 M9 8h8 M9 12h8 M3 16h14 M3 7l3 3-3 3",
  ltr: "M9.25 2.5a3.5 3.5 0 0 0 0 7H13.75M11.75 2.5v10M14.75 2.5v10M7.75 2.5h7M3.75 15.5h12M13.75 13.5l2.5 2-2.5 2",
  rtl: "M10.75 2.5a3.5 3.5 0 0 1 0 7H6.25M8.25 2.5v10M5.25 2.5v10M12.25 2.5H5.25M16.25 15.5H4.25M6.25 13.5l-2.5 2L6.25 17.5",
  pilcrow: "M9 3a3.5 3.5 0 0 0 0 7H13.5M11.5 3v14M14.5 3v14M7.5 3h7",
  alignLeft: "M3 4h14 M3 8h9 M3 12h14 M3 16h9",
  alignCenter: "M3 4h14 M5.5 8h9 M3 12h14 M5.5 16h9",
  alignRight: "M3 4h14 M8 8h9 M3 12h14 M8 16h9",
  justify: "M3 4h14 M3 8h14 M3 12h14 M3 16h14",
  lineSpacing: "M8.5 5h9M8.5 10h9M8.5 15h9M4.5 3v14M2.5 5l2-2 2 2M2.5 15l2 2 2-2",
  paraSpacing: "M3 3h14 M3 17h14 M6 7h8 M6 10h8 M6 13h8",
  borders: "M3 3h14v14H3z M3 10h14 M10 3v14",
  shading: "M2.5 6.5L8 1l6 6-5 5a1.5 1.5 0 0 1-2 0zM2.5 6.5h11.5M15.5 9.5s2 2.3 2 4a2 2 0 0 1-4 0c0-1.7 2-4 2-4z",
  highlight: "M11.5 2.25L16 6.75 8.5 14.25H4V9.75zM9 4.75l4.5 4.5",
  fontColor: "M4.2 13.75L10 2.75l5.8 11M6.2 9.85h7.6",
  grow: "M2.5 15.75L7 4.75 11.5 15.75M4.3 11.75h5.4M13.5 6.75l2-2.5L17.5 6.75",
  shrink: "M2.5 16L7 5 11.5 16M4.3 12h5.4M13.5 4l2 2.5L17.5 4",
  clear: "M2.5 16L6.2 3.5 9.9 16M3.9 12.2h4.6M11 13.5l3.5-3.5 3.2 3.2-3.3 3.3h-2.2z",
  find: "M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M12.5 12.5 17 17",
  replace: "M3 7h12.5l-3.5-3.5 M17 13H4.5l3.5 3.5",
  select: "M4.5 3.25L15.5 9.75l-5 1.5L8 16.75z",
  mic: "M10 12.5a3 3 0 0 0 3-3V5.5a3 3 0 0 0-6 0v4a3 3 0 0 0 3 3zM5 9.5a5 5 0 0 0 10 0M10 14.5v3M7 17.5h6",
  editor: "M3 17c3 0 4-3 6-3 M12 3l5 5-8 8-5 1 1-5z",
  addins: "M3 3h6v6H3z M11 3h6v6h-6z M3 11h6v6H3z M11 11h6v6h-6z",
  chevD: "M5 8l5 5 5-5",
  chevR: "M7 4l6 6-6 6",
  chevU: "M5 12l5-5 5 5",
  pageBreak: "M4 3h12v5 M4 17h12v-5 M2 10h3 M7.5 10h5 M15 10h3",
  table: "M3 4h14v12H3z M3 8h14 M3 12h14 M8 4v12 M13 4v12",
  picture: "M3 4h14v12H3z M3 14l4-4 3 3 3-4 4 5 M7 8h.01",
  object: "M2.5 3.25h8v8H2.5zM14 9.75a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z",
  link: "M8.5 12.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1 M11.5 7.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1",
  toc: "M4 3h12v14H4z M7 7h6 M7 10h6 M7 13h4",
  bookmark: "M5 3h10v14l-5-3.5L5 17z",
  video: "M2.5 5h10v10h-10z M12.5 8.5 17.5 6v8l-5-2.5",
  comment: "M3 3.5h14v10H9l-4 3v-3H3z",
  commentPlus: "M3 3.5h14v10H9l-4 3v-3H3zM10 6v5M7.5 8.5h5",
  commentDel: "M3 3.5h14v10H9l-4 3v-3H3zM8 6.5l4 4M12 6.5l-4 4",
  header: "M4 2.5h12v15H4z M4 7h12 M7 4.8h6",
  pageNum: "M4 2.5h12v15H4z M8 12.5h4 M9 10.5l-.5 4 M11.5 10.5l-.5 4",
  equation: "M3 4.5h14M7 4.5v11M13 4.5v8.5a2.5 2.5 0 0 0 2.5 2.5",
  symbol: "M3.5 16.75h4v-2.2a6 6 0 1 1 5 0v2.2h4",
  emoji: "M10 3a7 7 0 1 0 .01 0z M7 8.5h.01 M13 8.5h.01 M6.5 11.5a4 4 0 0 0 7 0",
  margins: "M5 3h10v14H5z M8 3v14 M12 3v14 M5 7h10",
  orientation: "M3.5 6.5h8v10H3.5zM13.5 3.5l3 0 0 3M16.5 3.5a6 6 0 0 0-6 3",
  size: "M5 3h10v14H5z M8 6h4 M8 9h4",
  columns: "M4 3h12v14H4z M10 3v14 M6 7h2 M6 10h2 M12 7h2 M12 10h2",
  breaks: "M4 3h12v5 M4 17h12v-5 M2 10h16",
  lineNumbers: "M2.5 4.5 4 4v3 M2.5 10h2l-2 2.5h2 M8 5h9 M8 10h9 M8 15h9 M2.5 15h2v1h-2",
  pageBorders: "M4 3h12v14H4z M6.5 5.5h7v9h-7z",
  fill: "M2.5 8.25L8 2.75l6 6-5 5a1.5 1.5 0 0 1-2 0zM2.5 8.25h11.5M15.5 11.25s2 2.3 2 4a2 2 0 0 1-4 0c0-1.7 2-4 2-4z",
  pageColor: "M2.5 8.25L8 2.75l6 6-5 5a1.5 1.5 0 0 1-2 0zM2.5 8.25h11.5M15.5 11.25s2 2.3 2 4a2 2 0 0 1-4 0c0-1.7 2-4 2-4z",
  spell: "M2.5 14.75L5.5 4.75l3 10M3.5 11.25h4M10.5 12.75l2.5 2.5L17.5 8.75",
  stats: "M4 3h12v14H4z M7 7h6 M7 10h3 M7 13h5",
  readability: "M5 3h10v14H5z M8 10l1.5 1.5L13 8",
  translate: "M3 5h8 M7 3v2 M5 5c0 3 2 5 5 6 M9 5c0 3-2 5-5 6 M11 17l3-8 3 8 M12 14.5h4",
  filter: "M3 4.5h14l-5 6v5l-4-2v-3z",
  track: "M4 3h8l4 4v10H4z M7 11l2 2 4-4",
  accept: "M4 3h8l4 4v10H4z M7 11l2 2 4-4",
  reject: "M4 3h8l4 4v10H4z M7.5 8.5l5 5 M12.5 8.5l-5 5",
  back: "M4 3h8l4 4v10H4z M10 14l-3-3 3-3",
  next: "M4 3h8l4 4v10H4z M7 14l3-3-3-3",
  markRead: "M3 4.5h14v11H3z M3 5l7 6 7-6",
  singlePage: "M5 2.5h7l3 3v12H5z M12 2.5v3h3",
  immersive: "M3.75 4h8v12H3.75zM11.75 8l3-2v8l-3-2M15.75 7c1 1.5 1 4 0 6",
  zoomSearch: "M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M12.5 12.5 17 17",
  zoom100: "M3 5h14v10H3z M6 8.5v3 M9 8.5h2v3H9z M13 8.5h2v3h-2z",
  ruler: "M2.5 7h15v6h-15z M5 7v3 M8 7v2 M11 7v3 M14 7v2",
  navigation: "M3 4h14v12H3z M8 4v12",
  footnote: "M3.5 15.5L7 4.5 10.5 15.5M4.8 11.5h4.4M13.5 4.5h3v3h-3",
  endnote: "M4 3h9l3 3v11H4z M7 13h6",
  showFn: "M4 3h9l3 3v11H4z M7 9h6 M7 12h4",
  cite: "M5 3h8a2 2 0 0 1 2 2v12H7a2 2 0 0 1-2-2zM8 7h4M8 10h4",
  help: "M10 3a7 7 0 1 0 .01 0z M8 8a2 2 0 1 1 3 1.7c-.7.5-1 .9-1 1.8 M10 14.2h.01",
  support: "M4 11V9a6 6 0 0 1 12 0v2 M3.5 10.5h2v4h-2z M14.5 10.5h2v4h-2z M14.5 14.5c0 1.5-2 2-4 2",
  feedback: "M3 3.5h10v7H8l-3 2.5V10.5H3zM12 8.5h5v6h-2v2l-2.5-2H10",
  access: "M10 3a1.5 1.5 0 1 0 .01 0z M4 7l6 1.5L16 7 M10 8.5V12 M10 12l-3 5 M10 12l3 5",
  whatsNew: "M3.5 16l3-9 6 6zM10.5 4l1 2M13.5 6l2-1M14.5 9l2 0",
  sidebar: "M3 4h14v12H3z M7.5 4v12",
  waffle: "M4 4h.01 M10 4h.01 M16 4h.01 M4 10h.01 M10 10h.01 M16 10h.01 M4 16h.01 M10 16h.01 M16 16h.01",
  search: "M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M12.5 12.5 17 17",
  settings: "M10 7a3 3 0 1 0 .01 0z M10 2v2 M10 16v2 M2 10h2 M16 10h2 M4.3 4.3l1.4 1.4 M14.3 14.3l1.4 1.4 M4.3 15.7l1.4-1.4 M14.3 5.7l1.4-1.4",
  diamond: "M3.5 8l3-4.5h7l3 4.5L10 17z M3.5 8h13 M7.5 8l2.5 9 M12.5 8 10 17",
  share: "M4 7.5v9h10v-4M8 12.5c0-4 3-6 8-6M13 3.5l3 3-3 3",
  present: "M3 10h3l2-4 3 8 2-4h4",
  pencil: "M12.5 4l3.5 3.5L7.5 16 4 16.5 4.5 13z",
  newDoc: "M10 3a7 7 0 1 0 .01 0z M10 6.5v7 M6.5 10h7",
  open: "M2.75 5h5l1.5 2h8v8h-14.5z",
  copyDoc: "M6.5 6h9v11H6.5zM4.5 14V3h8",
  exportDoc: "M4.5 10h9M10.5 7l3 3-3 3M15.5 3v14",
  print: "M5 7V3h10v4 M5 14H3V8h14v6h-2 M5 11h10v6H5z",
  rename: "M9.5 6H4a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 4 14h5.5 M13.5 6H16a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 16 14h-2.5 M11.5 3.5v13 M9.5 3.5h4 M9.5 16.5h4",
  move: "M2.75 4.5h5l1.5 2h8v9h-14.5zM12.25 11.5h4M14.25 9.5l2 2-2 2",
  history: "M4 10.5a6 6 0 1 0 2-4.5M4 3.5v3h3M10 7V10.5l2.5 2",
  trash: "M4 5.5h12M8 5.5V3.5h4v2M5.5 5.5l0.7 11h7.6l0.7-11M8.5 8.5v5M11.5 8.5v5",
  info: "M10 3a7 7 0 1 0 .01 0z M10 9v5 M10 6.5h.01",
  cloudOk: "M5.5 15a3.5 3.5 0 0 1 .5-7 5 5 0 0 1 9.5 1.5A2.8 2.8 0 0 1 15 15z M8 11l1.6 1.6L13 9",
  close: "M5 5l10 10 M15 5 5 15",
  minus: "M4 10h12",
  plus: "M10 4v12 M4 10h12",
  fitWidth: "M3 4v12 M17 4v12 M6 10h8 M8 8l-2 2 2 2 M12 8l2 2-2 2",
  page: "M5 2.5h7l3 3v12H5z",
  up: "M5 12l5-5 5 5",
  spinUp: "M6 12l4-4 4 4",
  spinDown: "M6 8l4 4 4-4",
  sidebarLeft: "M3 4h14v12H3z M7.5 4v12",
  check: "M4 10.5l4 4 8-9",
  paintDrop: "M10 3s5 5.5 5 9a5 5 0 0 1-10 0c0-3.5 5-9 5-9z",
  tableStyle: "M3 4h14v12H3z M3 8h14 M8 8v8",
  save: "M3.5 3h10l3 3v11H3.5zM6.5 3v5h6V3M6.5 17v-5h6v5",
  textbox: "M3 4h14v12H3z M6 8h8 M6 11h5",
  list: "M3 5h14 M3 10h14 M3 15h14",
  star: "M10 3l2.2 4.5 5 .7-3.6 3.5.9 5L10 14.4 5.5 16.7l.9-5L2.800 8.200l5-.7z",
  smartart: "M7.25 2.75h5.5v4h-5.5z M2.75 13.25h5v4h-5z M12.25 13.25h5v4h-5z M10 6.75v3 M5.25 13.25v-3.5h9.5v3.5",
  addShape: "M2.75 6.25h8.5v8.5h-8.5zM14.5 5.25v6M11.5 8.25h6",
  textPane: "M3 3.5h14v13H3z M7.5 3.5v13 M10.5 7h4 M10.5 10h4 M10.5 13h2.5",
  moveUp: "M10 16.5V3.5 M4 9.5L10 3.5 16 9.5",
  moveDown: "M10 3.5v13 M4 10.5l6 6 6-6",
  rtlSwap: "M4 7h12 M12.5 3.5L16 7l-3.5 3.5 M16 13H4 M7.5 9.5L4 13l3.5 3.5",
  colors: "M10 3a7 7 0 1 0 0 14c1.4 0 2-1 1.4-2-.6-1.1 0-2.1 1.2-2.1H15a2 2 0 0 0 2-2c0-4-3.2-7.9-7-7.9z M6.5 9.5h.01 M8.5 6.5h.01 M12.5 6.5h.01",
  shapes: "M3 3.5h7v7H3z M13.5 9.5l3.5 7h-7z",
  bringFront: "M7.5 7.5h9v9h-9z M3.5 12.5v-9h9",
  sendBack: "M3.5 3.5h9v9h-9z M7.5 16.5h9v-9",
  group: "M2.5 2.5h15v15h-15z M5.5 5.5h4.5v4.5H5.5z M10 10h4.5v4.5H10z",
  ungroup: "M2.5 2.5h6.5v6.5H2.5z M11 11h6.5v6.5H11z",
  flip: "M10 2.5v15 M7 5.5L2.5 14.5H7z M13 5.5l4.5 9H13z",
  rotate90: "M16.5 10a6.5 6.5 0 1 1-2.2-4.9 M16.5 3v4.2h-4.2",
  shadow: "M3 3h11v11H3z M16.5 6.5V16.5H6.5",
  cube3d: "M10 2.5l6.5 3.5v8L10 17.5 3.5 14V6z M3.5 6L10 9.5 16.5 6 M10 9.5v8",
  wrap: "M2.5 3.5h5 M2.5 7h5 M2.5 10.5h5 M2.5 16h15 M12.5 3.5h5 M12.5 7h5 M12.5 10.5h5 M8.5 4.5h3v7h-3z",
  alignObjs: "M3.5 2.5v15 M6.5 5h10v4h-10z M6.5 11.5h6v4h-6z",

  wordart: "M3 16L8 4l5 12 M4.8 12h6.4 M15.5 7v9 M13.5 7h4",
  hyperlinkOpen: "M7.5 4.5H3.5v12h12v-4M10.5 3.5h6v6M16.5 3.5l-8 8",
  mailMerge: "M3 5h14v10H3z M3 5l7 6 7-6",
  textEffects: "M3 16.25L8.2 4.75l5.2 11.5M4.8 12.25h6.8M15 3.75v4M13 5.75h4",
  layers: "M10 2.5l7.5 3.8L10 10 2.5 6.3 10 2.5zM2.5 10l7.5 3.8 7.5-3.8M2.5 13.7L10 17.5l7.5-3.8",
  design: "M3 16.5V4l12.5 12.5H3zM9.5 12.5l5.5-5.5 2 2-5.5 5.5H9.5v-2z",
  theme: "M10 3a7 7 0 1 0 0 14c1.5 0 2.5-.8 2.5-2 0-.6-.2-1.1-.6-1.5-.3-.3-.5-.8-.5-1.3 0-1 .8-1.7 1.8-1.7H15a2 2 0 0 0 2-2c0-3-3.1-5.5-7-5.5zM6.5 9.5h.01M8.5 6.5h.01M12.5 6.5h.01",
  themeFonts: "M3 15.5L7 4.5l4 11M4.4 11.8h5.2M13.5 10.5a2 2 0 0 1 4 0v5M17.5 12.5h-2a1.6 1.6 0 1 0 0 3h2",
  styleSet: "M3 4h14v3H3zM3 9.5h9M3 13h9.5M3 16.5h7.5M14.5 10.5l2.5 2.5-2.5 2.5",
  watermark: "M4 3h12v14H4zM6.5 9.5l3-3M6.5 13.5l7-7M10.5 13.5l3-3",
  envelope: "M2.5 5h15v10h-15zM2.5 5.5l7.5 5.5 7.5-5.5",
  labelTag: "M3 5h9l5 5-5 5H3zM6.5 10h.01",
  users: "M7.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 16c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4M13.5 9.5a2 2 0 1 0 0-4M14 12c1.8.3 3 1.5 3 3.5",
  mailings: "M2.5 4h11v8.5h-11zM2.5 4.6L8 8.8l5.5-4.2M6 15.5h11.5V7",
  greeting: "M4 3.5h12v13H4zM6.5 6.5h7v2.5h-7zM6.5 12h7M6.5 14.5h5",
  mergeField: "M2.5 6h15v8h-15zM7 8L5 10l2 2M13 8l2 2-2 2",
  compare: "M2.5 4h6v12h-6zM11.5 4h6v12h-6zM8.5 8.5h3M8.5 11.5h3",
  mergeDocs: "M3 3h6.5v8.5H3zM10.5 8.5H17V17h-6.5zM6.2 11.5V14h4.3",
  lock: "M5 9.5h10v7H5zM7 9.5V7a3 3 0 0 1 6 0v2.5M10 12.5v1.5",
  shield: "M10 2.5L4 5v4.5c0 4 2.5 6.8 6 8 3.5-1.2 6-4 6-8V5l-6-2.5z",
  reviewPane: "M3 3.5h14v13H3zM10 3.5v13M5 7h3M5 10h3M12 7h3M12 10h3",
  thesaurus: "M4.5 3h9.5a1.5 1.5 0 0 1 1.5 1.5v10H6.5a2 2 0 0 0-2 2V3zM4.5 16.5a2 2 0 0 1 2-2h9v2.5H6.5a2 2 0 0 1-2-2zM7.5 6.8h5M7.5 9.8h4",
  readAloud: "M2.6 7.5h3.5L10.6 4v12l-4.5-3.5H2.6zM13.6 7.5a3.5 3.5 0 0 1 0 5M15.6 5.5a6.5 6.5 0 0 1 0 9",
  developer: "M7 6l-4 4 4 4M13 6l4 4-4 4M11 4.5l-2 11",
  macro: "M4 3l12 7-12 7V3z",
  control: "M2.5 5.5h15v9h-15zM5.5 12.5l2-5 2 5M6.2 11h2.6M14.5 7.5v5",
  xmlCode: "M6.5 6.5L3 10l3.5 3.5M13.5 6.5L17 10l-3.5 3.5M11 5l-2 10",
  checkboxCtrl: "M3.25 3.25h13.5v13.5H3.25zM6.75 10l2.4 2.4L13.5 7.25",
  dateCtrl: "M3.5 5.5h13v11h-13zM3.5 9h13M7 3.5v3M13 3.5v3",
  webLayout: "M3 4.5h14v11H3zM3 7.5h14M6.5 11h7M6.5 13.5h4.5",
  outlineView: "M3.75 5.5h.01M7.25 5.5h9M6.75 10h.01M10.25 10h6M9.75 14.5h.01M13.25 14.5h3",
  draftView: "M4 3.5h12v13H4zM6.5 7h7M6.5 10h7M6.5 13h4",
  readMode: "M2.5 4.5h5.5a2 2 0 0 1 2 2v9.5a1.5 1.5 0 0 1-1.5-1.5h-6V4.5zM17.5 4.5H12a2 2 0 0 0-2 2v9.5a1.5 1.5 0 0 0 1.5-1.5h6V4.5z",
  gridlines: "M3 3h14v14H3zM3 7.7h14M3 12.3h14M7.7 3v14M12.3 3v14",
  sideToSide: "M2.5 4h6.5v12H2.5zM11 4h6.5v12H11z",
  preview: "M2.5 10s3-5 7.5-5 7.5 5 7.5 5-3 5-7.5 5-7.5-5-7.5-5zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  play: "M3.75 3.25L16.25 10 3.75 16.75V3.25z",
  pause: "M4.5 3.5h3.5v13H4.5zM12 3.5h3.5v13H12z",
  stop: "M3.5 3.5h13v13h-13z",
  user: "M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 16.5c0-3 2.5-5 6-5s6 2 6 5",
  keytips: "M2.5 5h15v10h-15zM5.5 8.5h2M9.5 8.5h2M13.5 8.5h2M5.5 11.8h9",
  dictionary: "M4 3.5h12v13H4zM7 7.5h6M7 10.5h4",
  address: "M3 4.5h14v11H3zM5.5 8.5h4.5M5.5 11.5h4M12.5 7.5h2.5v3h-2.5z",
  organizer: "M2.5 4h6v12h-6zM11.5 4h6v12h-6zM8.5 8h3M8.5 12h3",
  tellMe: "M10 2.5a4.8 4.8 0 0 0-2.8 8.7V13h5.6v-1.8A4.8 4.8 0 0 0 10 2.5zM8 15h4M8.8 17h2.4",
};

const DEFAULT_COLOR: Record<string, string> = {
  paste: "#b4651a",
  painter: "#d58a1f",
  mic: "#1a6fd1",
  editor: "#1f5fbf",
  addins: "#e0554c",
  picture: "#2a7cd6",
  header: "#e0701a",
  pageNum: "#2a7cd6",
  commentPlus: "#2f7d3c",
  commentDel: "#c43e3e",
  cloudOk: "#2f8f4d",
  newDoc: "#2f8f4d",
  open: "#c9892a",
  trash: "#c43e3e",
  video: "#2a7cd6",
  toc: "#555",
  cite: "#d04a42",
  track: "#2a7cd6",
  accept: "#2f8f4d",
  reject: "#c43e3e",
  back: "#2a7cd6",
  next: "#2a7cd6",
  spell: "#555",
  stats: "#555",
  diamond: "#8a2be2",
  share: "#1f5fbf",
  clear: "#8a3fb5",
  shading: "#555",
  textEffects: "#0f6cbd",
  layers: "#0f6cbd",
  design: "#0f6cbd",
  theme: "#0f6cbd",
  mailings: "#0f6cbd",
  developer: "#424242",
  macro: "#2f7d3c",
  shield: "#0f6cbd",
  lock: "#b4651a",
  readAloud: "#0f6cbd",
  compare: "#0f6cbd",
  mergeDocs: "#2f7d3c",
};

/** Optical stroke width in viewBox units so 28px/20px glyphs render cleanly at ≈1px screen thickness across 14–24px without non-scaling-stroke distortion. */
const strokeFor = (size: number, vb = 20) => {
  if (size <= 0) return 1;
  const targetPx = size >= 24 ? 1.0 : size >= 18 ? 1.0 : 0.96;
  return Math.max(0.9, Math.min(1.45, +((targetPx * vb) / size).toFixed(2)));
};

const DOT_RE = /^M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*h\s*\.?0*1$/i;
const TINY_ARC_RE = /^M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*a\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s+0\s+1\s+0\s+\.?0*1\s+0\s*z$/i;

function renderSubPath(raw: string, key: string | number, fill: string, stroke: string, strokeW: number, dashArray?: string) {
  const d = raw.trim();
  const dot = DOT_RE.exec(d);
  if (dot) {
    const cx = parseFloat(dot[1]);
    const cy = parseFloat(dot[2]);
    const r = Math.max(0.75, strokeW * 0.95);
    const dotFill = stroke !== "none" ? stroke : fill;
    return <circle key={key} cx={cx} cy={cy} r={r} fill={dotFill} stroke="none" />;
  }
  const arc = TINY_ARC_RE.exec(d);
  if (arc) {
    const mx = parseFloat(arc[1]);
    const my = parseFloat(arc[2]);
    const rx = Math.abs(parseFloat(arc[3]));
    const ry = Math.abs(parseFloat(arc[4]));
    if (rx > 0 && ry > 0 && Math.abs(rx - ry) < 0.05) {
      // Zero-span relative arc from top-center clockwise: center sits at (mx, my + ry)
      return <circle key={key} cx={mx} cy={my + ry} r={rx} fill={fill} stroke={stroke} strokeWidth={stroke === "none" ? undefined : strokeW} strokeDasharray={dashArray} />;
    }
  }
  return <path key={key} d={d} fill={fill} stroke={stroke} strokeWidth={stroke === "none" ? undefined : strokeW} strokeDasharray={dashArray} />;
}

/** Smooth fractional layer weight multipliers so tiny 14–16px icons stay crisp without bloated overlaps. */
const normWeight = (lw?: number) => {
  if (lw === undefined || lw === 1) return 1;
  if (lw >= 0.9 && lw <= 1.15) return 1;
  return Math.max(0.8, Math.min(1.4, lw));
};

/**
 * Renders an icon from ICONS28 / ICONS20 / ICON_PATHS. Unknown names are a developer error:
 * - console.error + visibly broken dashed box (never a silent wrong icon)
 */
function LayeredIcon({ layers, vb, size, color, sw, className }: { layers: Layer[]; vb: number; size: number; color?: string; sw?: number; className?: string }) {
  const baseW = sw !== undefined ? Math.max(0.85, (sw * vb) / size) : strokeFor(size, vb);
  const tok = (t?: string) => (t === undefined ? "none" : t === "k" ? color ?? TOKENS.k : TOKENS[t] ?? t);
  return (
    <svg className={className} width={size} height={size} viewBox={`0 0 ${vb} ${vb}`} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" style={{ flex: "none", display: "block" }}>
      {layers.map((l, i) => {
        const f = tok(l.f);
        const s = tok(l.s);
        const lw = +(baseW * normWeight(l.w)).toFixed(2);
        return l.d.split(/(?=M)/).filter(Boolean).map((p, j) => renderSubPath(p, `${i}-${j}`, f, s, lw, l.da));
      })}
    </svg>
  );
}

export function Icon({ name, size = 20, color, sw, className }: { name: string; size?: number; color?: string; sw?: number; className?: string }) {
  const big = size >= 24;
  const l28 = ICONS28[name], l20 = ICONS20[name];
  const layers = big ? l28 ?? l20 : l20 ?? l28;
  if (layers) return <LayeredIcon layers={layers} vb={layers === l28 ? 28 : 20} size={size} color={color} sw={sw} className={className} />;
  const d = ICON_PATHS[name];
  if (!d) {
    const msg = `[AuraWord] Unknown icon "${name}" (not defined in src/icons.tsx)`;
    console.error(msg);
    return <span className="icon-missing" style={{ width: size, height: size, display: "inline-block", border: "1px dashed #c4314b", borderRadius: 2, boxSizing: "border-box" }} title={msg} />;
  }
  const parts = d.split(/(?=M)/).filter(Boolean);
  const c = color ?? DEFAULT_COLOR[name] ?? "currentColor";
  const w = sw !== undefined ? Math.max(0.85, (sw * 20) / size) : strokeFor(size, 20);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke={c}
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      style={{ flex: "none", display: "block" }}
    >
      {parts.map((p, i) => renderSubPath(p, i, "none", c, w))}
    </svg>
  );
}

export const iconNames = Array.from(new Set([...Object.keys(ICON_PATHS), ...Object.keys(ICONS28), ...Object.keys(ICONS20)]));
export const hasIcon = (n: string) => n in ICON_PATHS || n in ICONS28 || n in ICONS20;
