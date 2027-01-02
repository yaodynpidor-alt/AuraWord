import type { Ed } from "./useEditor";
import type { SA } from "./smartart/useSmartArt";
import type { ShapesApi } from "./shapes/useShapes";
import type { ReactNode } from "react";

export type MenuEntry =
  | { sep: true }
  | { label: ReactNode; icon?: string; hint?: string; onClick?: () => void; disabled?: boolean; checked?: boolean; danger?: boolean; ref?: boolean; sub?: MenuEntry[]; header?: boolean; swatches?: { color: string; title: string; onPick: () => void }[] };

export type PageSize = "A4" | "A3" | "A5" | "Letter" | "Legal";
export type SectionBreakKind = "nextPage" | "continuous" | "evenPage" | "oddPage";
export interface HFState {
  header: string;
  footer: string;
  firstHeader?: string;
  firstFooter?: string;
  evenHeader?: string;
  evenFooter?: string;
}
export interface PageBgConfig {
  kind: "solid" | "gradient" | "pattern" | "image";
  value: string;
}
export interface PageBorderConfig {
  sides: { t: boolean; r: boolean; b: boolean; l: boolean };
  style: "single" | "double" | "dashed" | "dotted" | "thick" | "dotDash" | "triple";
  color: string;
  widthPt: number;
  spacePt: number;
  firstOnly?: boolean;
  art?: string;
}
export interface WatermarkConfig {
  kind: "none" | "text" | "image";
  text?: string;
  color?: string;
  font?: string;
  sizePt?: number;
  opacity?: number;
  diagonal?: boolean;
  image?: string;
}
export interface PageSettings {
  size: PageSize;
  /** Portrait [widthCm, heightCm] when the document uses a non-preset OOXML w:pgSz */
  customCm?: [number, number];
  landscape: boolean;
  margins: { t: number; r: number; b: number; l: number }; // cm
  gutter?: number; // cm (w:gutter)
  mirrorMargins?: boolean; // w:mirrorMargins
  columns: number; // 1..12 (kept number so arbitrary counts work)
  colWidthsCm?: number[];
  colSpacingCm?: number;
  colSep?: boolean; // w:sep
  color: string;
  pageBg?: PageBgConfig;
  borders: boolean;
  pageBorderCfg?: PageBorderConfig;
  lineNumbers: boolean;
  lineNumRestart?: "continuous" | "newPage" | "newSection";
  lineNumCountBy?: number;
  lineNumDistCm?: number;
  pageNumStart?: number;
  hyphens?: "none" | "auto";
  watermark?: WatermarkConfig;
  /** Different first-page header/footer (w:titlePg) */
  titlePg?: boolean;
  /** Different odd and even page headers/footers (w:evenAndOddHeaders) */
  evenOddHeaders?: boolean;
  /** Header/footer distance from page edge in cm (w:pgMar/@w:header, @w:footer) */
  headerDistCm?: number;
  footerDistCm?: number;
  /** Paper source / tray metadata */
  paperSource?: string;
}
export const PAGE_CM: Record<PageSize, [number, number]> = {
  A4: [21, 29.7],
  A3: [29.7, 42],
  A5: [14.8, 21],
  Letter: [21.59, 27.94],
  Legal: [21.59, 35.56],
};
/** Exact CSS px per cm at 96 dpi (2.54 cm/in). */
export const CM = 96 / 2.54;
/** Exact OOXML twips per cm (1440 twips/in / 2.54 cm/in). */
export const TWIPS_PER_CM = 1440 / 2.54;

/** Portrait [width, height] in cm for a PageSettings value (honors custom w:pgSz). */
export function pageCmOf(page: Pick<PageSettings, "size" | "customCm">): [number, number] {
  if (page.customCm && Number.isFinite(page.customCm[0]) && Number.isFinite(page.customCm[1]) && page.customCm[0] >= 2 && page.customCm[1] >= 2) {
    return page.customCm;
  }
  return PAGE_CM[page.size];
}

/** Match OOXML page dimensions (in cm) to the nearest preset within tolerance, or preserve as customCm. */
export function matchPageSize(wCm: number, hCm: number, explicitLandscape?: boolean): { size: PageSize; landscape: boolean; customCm?: [number, number] } {
  const validW = Number.isFinite(wCm) && wCm >= 2 ? wCm : 21;
  const validH = Number.isFinite(hCm) && hCm >= 2 ? hCm : 29.7;
  const landscape = explicitLandscape !== undefined ? explicitLandscape : validW > validH;
  const pW = Math.min(validW, validH);
  const pH = Math.max(validW, validH);
  const TOL = 0.25;
  for (const [k, [pw, ph]] of Object.entries(PAGE_CM) as [PageSize, [number, number]][]) {
    if (Math.abs(pW - pw) <= TOL && Math.abs(pH - ph) <= TOL) {
      return { size: k, landscape };
    }
  }
  return { size: "A4", landscape, customCm: [+pW.toFixed(2), +pH.toFixed(2)] };
}

export type DocViewMode = "print" | "web" | "outline" | "draft" | "read";

export interface ViewState {
  ruler: boolean;
  vRuler?: boolean;
  gridlines?: boolean;
  sideToSide?: boolean;
  viewMode?: DocViewMode;
  nav: boolean;
  headers: boolean;
  footnotes: boolean;
  marks: boolean;
  comments: boolean;
  immersive: boolean;
}
export interface Comment {
  id: string;
  text: string;
  quote: string;
  author: string;
  initials?: string;
  time: string;
  resolved?: boolean;
  assignee?: string;
  reactions?: Record<string, number>;
  /** ISO 8601 timestamp (written to w:date); `time` is the localized display string */
  iso?: string;
  replies: { text: string; time: string; author?: string; iso?: string }[];
}
export interface Field {
  key: string;
  label: string;
  value?: string;
  type?: "text" | "number" | "textarea" | "select" | "check" | "color" | "group";
  options?: { v: string; l: string }[];
  /** on a "group" field: lay the dialog out in two columns from here on */
  cols?: 2;
  /** span both columns of a two-column dialog */
  wide?: boolean;
  /** unit shown right of a number input */
  unit?: string;
  step?: number;
}
export type DictState = "ready" | "listening" | "processing" | "paused" | "error";
export interface Dictation {
  state: DictState;
  lang: string;
  setLang: (l: string) => void;
  toggle: () => void;
  pause: () => void;
  interim: string;
  error: string;
}
export interface AppCtx {
  insertField: (kind: import("./fields").FieldKind) => void;
  ed: Ed;
  page: PageSettings;
  setPage: (p: Partial<PageSettings>) => void;
  pageDims: { w: number; h: number };
  pages: number;
  view: ViewState;
  toggleView: (k: keyof ViewState) => void;
  toast: (m: string) => void;
  ask: (title: string, fields: Field[], ok?: string) => Promise<Record<string, string> | null>;
  info: (title: string, body: React.ReactNode) => void;
  tracking: boolean;
  setTracking: (b: boolean) => void;
  markup: string;
  setMarkup: (m: string) => void;
  comments: Comment[];
  addComment: () => void;
  deleteComment: (id: string | "all") => void;
  stepComment: (d: 1 | -1) => void;
  zoom: number;
  setZoom: (z: number) => void;
  fitWidth: () => void;
  dict: Dictation;
  openFind: (replace?: boolean) => void;
  ctxKind: "table" | "image" | null;
  selImg: HTMLImageElement | null;
  spell: boolean;
  setSpell: (b: boolean) => void;
  hf: HFState;
  setHF: (h: Partial<HFState>) => void;
  mode: "edit" | "review" | "view";
  setTab: (t: string) => void;
  sa: SA;
  commentAct: (id: string, act: "delete" | "resolve" | "reply" | "goto") => void;
  openMenu: (x: number, y: number, items: MenuEntry[], mini?: boolean) => void;
  sh: ShapesApi;
  /** open the equation editor (new equation at the caret, or edit an existing .aw-math element) */
  openEquation: (el?: HTMLElement | null) => void;
  formatPane: boolean;
  setFormatPane: (b: boolean) => void;
  docxMode: DocxSmartArtMode;
  setDocxMode: (m: DocxSmartArtMode) => void;
  stylesPane: boolean;
  setStylesPane: (b: boolean) => void;
  openFontModal: () => void;
  openSymbolModal: (tab?: "symbols" | "emoji") => void;
  openParagraphModal: () => void;
  openBordersModal: () => void;
  openListModal: (tab?: "bullets" | "numbers" | "multi") => void;
  openDropCapModal: () => void;
  openStyleModal: (style?: import("./stylesStore").DocStyle) => void;
  openOrganizerModal: () => void;
  openAutoCorrectModal: () => void;
  openColumnsModal: () => void;
  openPageSetupModal: () => void;
  openPageBgBorderModal: (tab?: "bg" | "border") => void;
  openWatermarkModal: () => void;
  openGoToModal: () => void;
  openPasteSpecialModal: () => void;
  clipboardPane: boolean;
  setClipboardPane: (b: boolean) => void;
  openAdvFindModal: (replace?: boolean) => void;
  openInsertTableModal: () => void;
  openConvertTextTableModal: () => void;
  openTablePropsModal: () => void;
  openTableSortModal: () => void;
  openTableFormulaModal: () => void;
  openBackstage: (tab?: "new" | "open" | "save" | "print" | "info" | "options") => void;
  openImageFormatModal: () => void;
  selectionPane: boolean;
  setSelectionPane: (b: boolean) => void;
  openChartModal: (el?: HTMLElement | null) => void;
  openInkModal: () => void;
  openIconsModal: () => void;
  openTocOptionsModal: () => void;
  openCrossRefModal: () => void;
  openCaptionModal: () => void;
  openSourceManagerModal: () => void;
  openInsertFieldModal: () => void;
  openIndexEntryModal: () => void;
  openToaModal: () => void;
  openFootnoteOptionsModal: () => void;
  openBookmarksModal: () => void;
  updateAllFields: () => void;
  insertTextFromFile: () => void;
  insertMediaFile: () => void;
  captureScreenClip: () => void;
  newWindowTab: () => void;
  splitView: boolean;
  setSplitView: (b: boolean) => void;
  compareView: boolean;
  setCompareView: (b: boolean) => void;
  syncScroll: boolean;
  setSyncScroll: (b: boolean) => void;
  openDocsCount: number;
  readOnly: boolean;
  setReadOnly: (b: boolean) => void;
  // Section 8: Review, Proofing, Accessibility & Protection
  reviewerName: string;
  reviewerInitials: string;
  reviewPane: boolean;
  setReviewPane: (b: boolean) => void;
  openCompareModal: () => void;
  openRestrictModal: () => void;
  openLockTrackingModal: () => void;
  openEditorPane: () => void;
  openThesaurusModal: () => void;
  openAccessibilityModal: () => void;
  readAloudActive: boolean;
  toggleReadAloud: () => void;
  trackingLocked: boolean;
  restrictMode: import("./docStore").RestrictMode;
  // Section 9: Mailings
  mailPreview: boolean;
  setMailPreview: (b: boolean) => void;
  mailIndex: number;
  setMailIndex: (n: number) => void;
  mailCount: number;
  openMailRecipientsModal: () => void;
  openMailRulesModal: () => void;
  openMailFinishModal: () => void;
  openEnvelopesModal: (tab?: "envelope" | "label") => void;
  insertMailField: (kind: "address" | "greeting" | "field", fieldName?: string) => void;
  mailFields: string[];
  // Section 10: Developer
  designMode: boolean;
  setDesignMode: (b: boolean) => void;
  xmlPane: boolean;
  setXmlPane: (b: boolean) => void;
  insertContentControl: (kind: import("./developer").ControlKind) => void;
  openControlPropsModal: () => void;
  openMacrosModal: () => void;
  openAddinsModal: () => void;
  // Section 11: View & Workspace
  setViewMode: (m: DocViewMode) => void;
  openZoomModal: () => void;
  openHelpModal: () => void;
  openTellMe: () => void;
  // Section 12: Design & Themes
  activeThemeId: string;
  activeStyleSetId: string;
  applyTheme: (themeId: string) => void;
  applyStyleSet: (setId: string) => void;
  openThemeEditorModal: (tab?: "colors" | "fonts" | "effects") => void;
  setDefaultTheme: () => void;
  // Section 13: Localization & Mail merge mode
  uiLang: import("./i18n").UiLang;
  setUiLang: (lang: import("./i18n").UiLang) => void;
  mailMode: "letters" | "email" | "catalog";
  setMailMode: (m: "letters" | "email" | "catalog") => void;
}
export type DocxSmartArtMode = "office" | "compat" | "visual";

