import { placeCaretFromPoint, isFreeSheetClick } from "./caret";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { MenuItem, MenuSep, Pop, saveFeedbackLocally } from "./ui";
import { useEditor, esc } from "./useEditor";
import { Ribbon, TABS, addNote, insertToc, statsInfo, tableHTML } from "./Ribbon";
import { CtxMenuHost, MiniToolbar, buildMenu, fontDialog, markerMenu, markerTarget } from "./ContextMenu";
import { buildDocx, readDocx } from "./docx";
import { useSmartArt } from "./smartart/useSmartArt";
import { Ruler, VerticalRuler } from "./Ruler";
import { WindowControls } from "./WindowControls";
import { isDesktop, desktopReadPath, desktopPickOpen, desktopPickSave, desktopWrite, desktopInitialFile, desktopOnClose, desktopPaginateDocument, recoveryWrite, recoveryList, recoveryRead, recoveryRemove, recoveryRemoveSync, type RecoveryMeta } from "./desktop";
import { sanitizeExternal, sanitizeInternal, linkHref } from "./sanitize";
import { describeLost, USER_DELETED, type KeptPackage } from "./opcKeep";
import { embedExternalImages } from "./images";
import { fillFields, fieldSpan, type FieldKind, type FieldValues } from "./fields";
import { emptyProps, type DocProps } from "./docProps";
import { newId, signature, parseSnapshot, historyKeyFor, versionStore, recents, hasFsAccess, pickSaveHandle, pickOpenHandle, type DocSnapshot, type FsHandle } from "./session";
import { paginateEditorDOM, buildRustDocumentModel, geometryPx, hfForPage, buildPrintPageCss, pageOfCaret, captureZoomAnchor, restoreZoomScroll, type LayoutResult, type ZoomScrollAnchor } from "./pagination";
import { pageBgCss, pageBorderSideCss } from "./sections";
import { useShapes } from "./shapes/useShapes";
import { ShapeOverlay, EquationDialog } from "./shapes/ShapeUI";
import { eqSpan, updateEq } from "./math/equation";
import type { MathFormat } from "./math/math";
import { SADialog, TextPane, SAOverlays, Handles } from "./smartart/ui";
import { FormatPane } from "./FormatPane";
import { StylesPane } from "./StylesPane";
import { FontModal } from "./modals/FontModal";
import { SymbolModal } from "./modals/SymbolModal";
import { ParagraphModal } from "./modals/ParagraphModal";
import { BordersModal } from "./modals/BordersModal";
import { ListModal } from "./modals/ListModal";
import { DropCapModal } from "./modals/DropCapModal";
import { StyleEditorModal, StyleOrganizerModal } from "./modals/StyleModal";
import { ColumnsModal, PageSetupModal, PageBgBorderModal, WatermarkModal } from "./modals/LayoutModals";
import { GoToModal, PasteSpecialModal, ClipboardPane, AdvFindModal } from "./modals/EditingModals";
import { InsertTableModal, ConvertTextTableModal, TablePropsModal, TableSortModal, TableFormulaModal } from "./modals/TableModals";
import { FileBackstageModal, type BackstageTab } from "./modals/FileBackstageModal";
import { ImageFormatModal, SelectionPane, ChartModal, InkCanvasModal, IconsGalleryModal } from "./modals/ObjectsModals";
import { TocOptionsModal, CrossRefModal, CaptionModal, SourceManagerModal, InsertFieldModal, IndexEntryModal, ToaModal, FootnoteOptionsModal, BookmarksModal } from "./modals/ReferencesModals";
import { ReviewPane, CompareModal, LockTrackingModal, RestrictEditingModal, EditorProofPane, ThesaurusModal, AccessibilityModal, ReadAloudBar } from "./modals/ReviewModals";
import { MailRecipientsModal, MailRulesModal, MailFinishModal, EnvelopesLabelsModal } from "./modals/MailingsModals";
import { ControlPropsModal, XmlMappingPane, MacrosModal, AddinsModal } from "./modals/DeveloperModals";
import { ThemeEditorModal } from "./modals/DesignModals";
import { ZoomModal, HelpModal } from "./modals/ViewModals";
import { mailStore, renderMergeHtml, type MailDataset } from "./mailings";
import { buildControlHtml, syncXmlToEditor, xmlStore, type ControlKind } from "./developer";
import { applyFullTheme, designStore, injectDocStyleSet } from "./designThemes";
import { normalStore, optionsStore, encryptDocumentJson, decryptDocumentJson, type DocTemplate, type ProtectionState, type WordOptions } from "./docStore";
import { exportHtmlBlob, exportTxtBlob, htmlToRtf, rtfToHtmlWithMeta, htmlToOdtBlob, odtToHtml, docBufferToHtmlWithMeta, detectBinaryDocFormat, pdfBufferToHtml, exportVisualPdf, type TextEncoding } from "./converters";
import { DEFAULT_NOTE_OPTS, updateAllDocumentFields, type CiteStyle, type NoteOptions } from "./references";
import { AutoCorrectModal } from "./autocorrect";
import { applyDocTheme, applyThemeFontsCss, loadDocThemeId } from "./fonts";
import { injectStyleSheet, type DocStyle } from "./stylesStore";
import { FormattingMarks } from "./FormattingMarks";
import { TableTools } from "./TableTools";
import { CM, TWIPS_PER_CM, matchPageSize, pageCmOf, type DocViewMode, type DocxSmartArtMode, type HFState, type MenuEntry, type AppCtx, type Comment, type DictState, type Dictation, type Field, type PageSettings, type ViewState } from "./types";
import { UI_LANG_OPTIONS, UiLangContext, dictStateLabel, isRtlLang, t, tabLabel, tr, useUiLang, type UiLang } from "./i18n";
import { installDomI18n } from "./i18nDom";

const LS_DOC = "auraword.doc";
const DEFAULT_PAGE: PageSettings = { size: "A4", landscape: false, margins: { t: 2.54, r: 2.54, b: 2.54, l: 2.54 }, columns: 1, color: "#ffffff", borders: false, lineNumbers: false };

/* ---------------- Dictation (Web Speech API) ---------------- */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRec = any;
function useDictation(insert: (t: string) => void, charBefore: () => string, toast: (m: string) => void): Dictation {
  const rec = useRef<AnyRec>(null);
  const want = useRef(false);
  const [state, setState] = useState<DictState>("ready");
  const [lang, setLangState] = useState<Dictation["lang"]>("ru-RU");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const started = useRef(false);
  const startT = useRef<number | undefined>(undefined);
  const langRef = useRef(lang);
  langRef.current = lang;

  const stopRec = useCallback(() => {
    want.current = false;
    try {
      rec.current?.abort();
    } catch {
      /* ignore */
    }
    rec.current = null;
  }, []);

  const start = useCallback(() => {
    const w = window as AnyRec;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setState("error");
      setError("Распознавание речи не поддерживается в этом браузере. Используйте Chrome или Edge.");
      toast("Диктовка недоступна: браузер не поддерживает распознавание речи");
      return;
    }
    stopRec();
    const r = new SR();
    r.lang = langRef.current;
    r.continuous = true;
    r.interimResults = true;
    started.current = false;
    window.clearTimeout(startT.current);
    r.onstart = () => {
      started.current = true;
      window.clearTimeout(startT.current);
      setState("listening");
      setError("");
    };
    r.onspeechend = () => setState((s) => (s === "listening" ? "processing" : s));
    r.onspeechstart = () => setState("listening");
    r.onresult = (e: AnyRec) => {
      let im = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const t: string = res[0].transcript;
        if (res.isFinal) {
          let text = t.trim();
          if (!text) continue;
          const prev = charBefore();
          if (!prev || /[.!?\n]\s*$/.test(prev)) text = text.charAt(0).toUpperCase() + text.slice(1);
          if (prev && !/\s$/.test(prev)) text = " " + text;
          insert(text);
          setState("listening");
        } else im += t;
      }
      setInterim(im);
    };
    r.onerror = (e: AnyRec) => {
      const m: Record<string, string> = {
        "not-allowed": "Доступ к микрофону запрещён. Разрешите использование микрофона в настройках.",
        "service-not-allowed": "Доступ к службе распознавания запрещён.",
        "audio-capture": "Микрофон не найден. Подключите устройство записи.",
        network: "Нет сети: для распознавания требуется подключение к службе речи.",
        "language-not-supported": "Выбранный язык не поддерживается.",
      };
      if (e.error === "no-speech" || e.error === "aborted") return;
      want.current = false;
      setState("error");
      setError(m[e.error] || "Ошибка распознавания: " + e.error);
      toast(m[e.error] || "Ошибка распознавания: " + e.error);
    };
    r.onend = () => {
      setInterim("");
      if (want.current && rec.current === r) {
        try {
          r.start();
        } catch {
          /* ignore */
        }
      } else if (rec.current === r) {
        rec.current = null;
        setState((s) => (s === "paused" || s === "error" ? s : "ready"));
      }
    };
    rec.current = r;
    want.current = true;
    setState("processing");
    setInterim("");
    startT.current = window.setTimeout(() => {
      if (!started.current && want.current) {
        stopRec();
        setState("error");
        setError("Не удалось запустить распознавание речи (нет доступа к микрофону или службе речи).");
      }
    }, 7000);
    try {
      r.start();
    } catch (err) {
      setState("error");
      setError(String(err));
    }
  }, [insert, charBefore, stopRec, toast]);

  useEffect(() => {
    const off = () => stopRec();
    window.addEventListener("beforeunload", off);
    return () => {
      window.removeEventListener("beforeunload", off);
      stopRec();
    };
  }, [stopRec]);

  return {
    state,
    lang,
    interim,
    error,
    setLang: (l) => {
      setLangState(l);
      langRef.current = l;
      if (want.current) start();
    },
    toggle: () => {
      if (state === "listening" || state === "processing" || state === "paused") {
        stopRec();
        setState("ready");
        setInterim("");
      } else start();
    },
    pause: () => {
      if (state === "paused") start();
      else if (state === "listening" || state === "processing") {
        stopRec();
        setState("paused");
        setInterim("");
      }
    },
  };
}

/* ---------------- Waffle quick actions ---------------- */
const WAFFLE_ACTIONS = [
  { id: "new", label: "Новый документ", color: "#185abd", glyph: "W" },
  { id: "open", label: "Открыть файл", color: "#0f6cbd", glyph: "↗" },
  { id: "save", label: "Сохранить DOCX", color: "#107c41", glyph: "↓" },
  { id: "print", label: "Печать / PDF", color: "#424242", glyph: "⎙" },
  { id: "find", label: "Найти и заменить", color: "#7a5cf0", glyph: "⌕" },
  { id: "table", label: "Вставить таблицу", color: "#0f8a7c", glyph: "▦" },
  { id: "equation", label: "Уравнение", color: "#7719aa", glyph: "π" },
  { id: "templates", label: "Шаблоны", color: "#d24726", glyph: "◫" },
  { id: "versions", label: "Журнал версий", color: "#2564cf", glyph: "↺" },
  { id: "autocorrect", label: "Автозамена", color: "#5059c9", glyph: "Aa" },
  { id: "settings", label: "Параметры", color: "#1677c9", glyph: "⚙" },
  { id: "help", label: "Справка", color: "#2b7cd3", glyph: "?" },
] as const;

export default function App() {
  const [tab, setTabRaw] = useState("Главная");
  const [collapsed, setCollapsed] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastT = useRef<number | undefined>(undefined);
  const uiLangRef = useRef<UiLang>("ru");
  const toast = useCallback((m: string) => {
    setToastMsg(tr(uiLangRef.current, m));
    window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);
  const ed = useEditor(toast);
  const sa = useSmartArt(ed, toast);
  const [menu, setMenu] = useState<null | { x: number; y: number; items: MenuEntry[]; mini: boolean }>(null);
  const [mini, setMini] = useState<null | { x: number; y: number }>(null);
  const [selBox, setSelBox] = useState<HTMLElement | null>(null);
  const [selObj, setSelObj] = useState<HTMLElement | null>(null);
  const [selTable, setSelTable] = useState<HTMLTableElement | null>(null);
  const openMenu = useCallback((x: number, y: number, items: MenuEntry[], withMini = false) => { setMini(null); setMenu({ x, y, items, mini: withMini }); }, []);
  const closeMenu = useCallback(() => setMenu(null), []);

  const [title, setTitle] = useState("Документ 1");
  const [page, setPageState] = useState<PageSettings>(DEFAULT_PAGE);
  const setPage = (p: Partial<PageSettings>) => setPageState((s) => ({ ...s, ...p }));
  const [view, setView] = useState<ViewState>({ ruler: false, vRuler: false, gridlines: false, sideToSide: false, viewMode: "print", nav: false, headers: false, footnotes: false, marks: false, comments: false, immersive: false });
  const toggleView = (k: keyof ViewState) => {
    if (k === "nav") {
      setLeftPane((p) => (p === "nav" ? null : "nav"));
      return;
    }
    setView((v) => ({ ...v, [k]: !v[k] }));
  };
  const [zoom, rawSetZoom] = useState(100);
  const zoomRef = useRef(100);
  const viewModeRef = useRef<DocViewMode>("print");
  const pendingZoomAnchorRef = useRef<ZoomScrollAnchor | null>(null);
  const [tracking, setTrackingState] = useState(false);
  const [markup, setMarkup] = useState("all");
  const [spell, setSpell] = useState(true);
  const [mode, setMode] = useState<"edit" | "review" | "view">("edit");
  const [hf, setHFState] = useState<HFState>({ header: "", footer: "" });
  const setHF = (h: Partial<HFState>) => setHFState((s) => ({ ...s, ...h }));
  const [comments, setComments] = useState<Comment[]>([]);
  const [ctxKind, setCtxKind] = useState<"table" | "image" | null>(null);
  const [selImg, setSelImg] = useState<HTMLImageElement | null>(null);
  const [leftPane, setLeftPane] = useState<null | "nav" | "find">(null);
  const [replaceMode, setReplaceMode] = useState(false);
  const [formatPane, setFormatPane] = useState(false);
  const [docxMode, setDocxMode] = useState<DocxSmartArtMode>("compat");
  const [saveState, setSaveState] = useState<"saved" | "dirty">("saved");
  const [fileDirty, setFileDirty] = useState(false);
  /* ---- document session: the file the user is working on ---- */
  const [props, setProps] = useState<DocProps>(emptyProps);
  const [docPath, setDocPath] = useState<string | null>(null); // desktop path of the current .docx (null = never saved / imported from another format)
  const handleRef = useRef<FsHandle | null>(null); // browser: File System Access handle of the current file
  /** parts of the opened DOCX that AuraWord does not model; written back unchanged on save (DOCX-001) */
  const keptRef = useRef<KeptPackage | null>(null);
  const clearedSourceCommentsRef = useRef(false);
  const docId = useRef(newId()); // AutoRecover identity of this document
  const loadingRef = useRef(false); // set while a document is being replaced (not a user edit)
  const recoveredRef = useRef(false);
  const cleanSig = useRef("");
  const [unsaved, setUnsaved] = useState<null | { resolve: (r: "save" | "discard" | "cancel") => void }>(null);
  const [recoverList, setRecoverList] = useState<RecoveryMeta[] | null>(null);
  const [recentTick, setRecentTick] = useState(0);
  void recentTick;
  const [pages, setPages] = useState(1);

  const pageDims = useMemo(() => {
    const g = geometryPx(page);
    return { w: g.pw, h: g.ph };
  }, [page.size, page.customCm, page.landscape, page.margins.l, page.margins.r, page.margins.t, page.margins.b, page.gutter]);

  useEffect(() => {
    let styleEl = document.getElementById("aw-print-page") as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "aw-print-page";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildPrintPageCss(page);
  }, [page]);

  /* ---- floating objects (shapes, text boxes, groups) + equation editor ---- */
  const sh = useShapes(ed, zoom, () => ({ w: pageDims.w - (page.margins.l + page.margins.r) * CM, h: pageDims.h - (page.margins.t + page.margins.b) * CM }), (n) => {
    if (n > 0) {
      sa.select(null);
      setSelImg(null);
      setSelBox(null);
      setSelObj(null);
      setSelTable(null);
      setCtxKind(null);
      const r = ed.ref.current;
      r?.querySelectorAll(".sel").forEach((el) => el.classList.remove("sel"));
      r?.querySelectorAll("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel").forEach((c) => c.classList.remove("aw-cell-sel"));
    }
    setTabRaw((t) => (n ? "Формат фигуры" : t === "Формат фигуры" ? "Главная" : t));
  });
  const [eqState, setEqState] = useState<null | { el: HTMLElement | null; src: string; fmt: MathFormat | "auto"; display: boolean }>(null);
  const openEquation = (el?: HTMLElement | null) => {
    if (el) setEqState({ el, src: el.getAttribute("data-src") ?? el.textContent ?? "", fmt: (el.getAttribute("data-fmt") as MathFormat) || "auto", display: el.getAttribute("data-display") === "1" });
    else setEqState({ el: null, src: window.getSelection()?.toString().trim() || "", fmt: "auto", display: false });
  };

  /* ---- modals ---- */
  const [askState, setAskState] = useState<null | { title: string; fields: Field[]; ok: string; resolve: (v: Record<string, string> | null) => void; values: Record<string, string> }>(null);
  const ask = useCallback(
    (titleText: string, fields: Field[], ok = "ОК") =>
      new Promise<Record<string, string> | null>((resolve) => {
        const lang = uiLangRef.current;
        const localizedFields = fields.map((f) => ({
          ...f,
          label: tr(lang, f.label),
          unit: f.unit ? tr(lang, f.unit) : f.unit,
          options: f.options?.map((o) => ({ ...o, l: tr(lang, o.l) })),
        }));
        setAskState({
          title: tr(lang, titleText),
          fields: localizedFields,
          ok: tr(lang, ok),
          resolve,
          values: Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])),
        });
      }),
    []
  );
  /* Esc closes the settings dialog wherever the focus is (also when no field is focused) */
  useEffect(() => {
    if (!askState) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); askState.resolve(null); setAskState(null); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [askState]);
  const [infoState, setInfoState] = useState<null | { title: string; body: ReactNode }>(null);
  const info = useCallback((titleText: string, body: ReactNode) => {
    const lang = uiLangRef.current;
    setInfoState({ title: tr(lang, titleText), body: typeof body === "string" ? tr(lang, body) : body });
  }, []);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [stylesPane, setStylesPane] = useState(false);
  const [fontModalOpen, setFontModalOpen] = useState(false);
  const [symbolModal, setSymbolModal] = useState<null | "symbols" | "emoji">(null);
  const [paraModalOpen, setParaModalOpen] = useState(false);
  const [bordersModalOpen, setBordersModalOpen] = useState(false);
  const [listModal, setListModal] = useState<null | "bullets" | "numbers" | "multi">(null);
  const [dropCapModalOpen, setDropCapModalOpen] = useState(false);
  const [styleModal, setStyleModal] = useState<null | { editing?: DocStyle }>(null);
  const [organizerOpen, setOrganizerOpen] = useState(false);
  const [autoCorrectOpen, setAutoCorrectOpen] = useState(false);
  const [columnsModalOpen, setColumnsModalOpen] = useState(false);
  const [pageSetupModalOpen, setPageSetupModalOpen] = useState(false);
  const [pageBgBorderModal, setPageBgBorderModal] = useState<null | "bg" | "border">(null);
  const [watermarkModalOpen, setWatermarkModalOpen] = useState(false);
  const [goToModalOpen, setGoToModalOpen] = useState(false);
  const [pasteSpecialOpen, setPasteSpecialOpen] = useState(false);
  const [clipboardPane, setClipboardPane] = useState(false);
  const [advFindModal, setAdvFindModal] = useState<null | { replace: boolean }>(null);
  const [insertTableOpen, setInsertTableOpen] = useState(false);
  const [convertTblOpen, setConvertTblOpen] = useState(false);
  const [tablePropsOpen, setTablePropsOpen] = useState(false);
  const [tableSortOpen, setTableSortOpen] = useState(false);
  const [tableFormulaOpen, setTableFormulaOpen] = useState(false);
  const [backstageTab, setBackstageTab] = useState<BackstageTab | null>(null);
  const [imageFormatOpen, setImageFormatOpen] = useState(false);
  const [selectionPane, setSelectionPane] = useState(false);
  const [chartModal, setChartModal] = useState<null | { el?: HTMLElement | null }>(null);
  const [inkModalOpen, setInkModalOpen] = useState(false);
  const [iconsModalOpen, setIconsModalOpen] = useState(false);
  const [tocOptionsOpen, setTocOptionsOpen] = useState(false);
  const [crossRefOpen, setCrossRefOpen] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [sourceMgrOpen, setSourceMgrOpen] = useState(false);
  const [insertFieldOpen, setInsertFieldOpen] = useState(false);
  const [indexEntryOpen, setIndexEntryOpen] = useState(false);
  const [toaOpen, setToaOpen] = useState(false);
  const [footnoteOptsOpen, setFootnoteOptsOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [citeStyle, setCiteStyle] = useState<CiteStyle>("gost");
  const [noteOpts, setNoteOpts] = useState<NoteOptions>(DEFAULT_NOTE_OPTS);
  const [wordOptions, setWordOptions] = useState<WordOptions>(() => optionsStore.load());
  const [protection, setProtection] = useState<ProtectionState>({ readOnly: false, finalized: false, protectedView: false });
  const [splitView, setSplitView] = useState(false);
  const [compareView, setCompareView] = useState(false);
  const [syncScroll, setSyncScroll] = useState(true);
  const [openDocs, setOpenDocs] = useState<{ id: string; title: string; html: string; page: Partial<PageSettings>; hf: HFState; props: DocProps; comments: Comment[]; path: string | null }[]>([]);
  // Section 8: Review, Proofing, Accessibility & Protection
  const [reviewPane, setReviewPane] = useState(false);
  const [editorPane, setEditorPane] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [restrictOpen, setRestrictOpen] = useState(false);
  const [lockTrackOpen, setLockTrackOpen] = useState(false);
  const [thesaurusOpen, setThesaurusOpen] = useState(false);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  // Section 9: Mailings
  const [mailDs, setMailDsState] = useState<MailDataset>(() => mailStore.load());
  const setMailDs = (d: MailDataset) => { setMailDsState(d); mailStore.save(d); };
  const [mailPreview, setMailPreview] = useState(false);
  const [mailMode, setMailMode] = useState<"letters" | "email" | "catalog">("letters");
  const [mailIndex, setMailIndex] = useState(0);
  const [mailRecipOpen, setMailRecipOpen] = useState(false);
  const [mailRulesOpen, setMailRulesOpen] = useState(false);
  const [mailFinishOpen, setMailFinishOpen] = useState(false);
  const [envelopesTab, setEnvelopesTab] = useState<null | "envelope" | "label">(null);
  // Section 10: Developer
  const [designMode, setDesignMode] = useState(false);
  const [xmlPane, setXmlPane] = useState(false);
  const [selSdtEl, setSelSdtEl] = useState<HTMLElement | null>(null);
  const [ctrlPropsOpen, setCtrlPropsOpen] = useState(false);
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [addinsOpen, setAddinsOpen] = useState(false);
  // Section 11: View & Workspace
  const [zoomOpen, setZoomOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [navSubTab, setNavSubTab] = useState<"headings" | "pages" | "results">("headings");
  const [navQuery, setNavQuery] = useState("");
  const [keyTipsOn, setKeyTipsOn] = useState(false);
  // Section 12: Design & Themes
  const [activeThemeId, setActiveThemeId] = useState<string>(() => designStore.getActiveThemeId() || loadDocThemeId());
  const [activeStyleSetId, setActiveStyleSetId] = useState<string>(() => designStore.getActiveStyleSetId() || "default");
  const [themeEditorTab, setThemeEditorTab] = useState<null | "colors" | "fonts" | "effects">(null);

  const compareScrollRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<LayoutResult | null>(null);
  const [caretLoc, setCaretLoc] = useState({ pageNumber: 1, sectionIndex: 0, lineNumber: 1 });

  const setTab = (t: string) => {
    setTabRaw(t);
    if (collapsed && t !== "Файл") setCollapsed(false);
  };

  /* ---- start-up: blank document, AutoRecover check, file passed by Windows ("Open with" / double click) ---- */
  useEffect(() => {
    applyDocTheme(loadDocThemeId());
    applyFullTheme(activeThemeId);
    injectDocStyleSet(activeStyleSetId);
    applyThemeFontsCss();
    injectStyleSheet();
    ed.setHTML("<p><br></p>", true);
    document.execCommand("defaultParagraphSeparator", false, "p");
    (async () => {
      try {
        // migrate the old single-slot localStorage autosave into a proper recovery entry instead of silently loading or dropping it
        const raw = localStorage.getItem(LS_DOC);
        if (raw) {
          const d = JSON.parse(raw);
          if (d?.html && String(d.html).replace(/<[^>]*>|\s|&nbsp;/g, "")) {
            const snap: DocSnapshot = { v: 1, html: d.html, title: d.title || "Восстановленный документ", comments: d.comments || [], hf: d.hf || { header: "", footer: "" }, page: d.page || DEFAULT_PAGE, props: emptyProps(), path: null };
            await recoveryWrite("legacy" + newId().slice(0, 10), snap.title, null, JSON.stringify(snap));
          }
          localStorage.removeItem(LS_DOC);
        }
      } catch { /* a broken legacy slot must not block start-up */ }
      try {
        const l = await recoveryList();
        if (l.corrupt.length) toast(`Обнаружено повреждённых копий восстановления: ${l.corrupt.length} (не удалены автоматически — сохранены для осмотра)`);
        const mine = l.entries.filter((e) => e.id !== docId.current);
        if (mine.length) setRecoverList(mine);
      } catch (e) { toast("Не удалось проверить копии автовосстановления: " + String(e)); }
      if (isDesktop()) { const p = await desktopInitialFile(); if (p) void openPath(p, true); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const normHtml = (h: string) => h.replace(/ class="([^"]*)"/g, (_m, c: string) => { const k = c.split(/\s+/).filter((x) => x && !["sel", "ed", "hover", "focus"].includes(x)).join(" "); return k ? ` class="${k}"` : ""; });
  const sigNow = (ov?: { title?: string }) => signature([normHtml(ed.getHTML()), ov?.title ?? title, comments, hf, page, props]);
  const currentSnap = (ov?: { title?: string; path?: string | null }): DocSnapshot => ({ v: 1, html: ed.getHTML(), title: ov?.title ?? title, comments, hf, page, props, path: ov?.path !== undefined ? ov.path : docPath });

  /** dirty-state + AutoRecover. "Dirty" = the document differs from what is on disk (signature), not "somebody touched it" */
  const firstVersion = useRef(true);
  useEffect(() => {
    if (firstVersion.current) { firstVersion.current = false; cleanSig.current = sigNow(); return; }
    if (loadingRef.current) {
      loadingRef.current = false;
      if (recoveredRef.current) { recoveredRef.current = false; cleanSig.current = "recovered-unsaved"; setFileDirty(true); setSaveState("dirty"); } else { cleanSig.current = sigNow(); setFileDirty(false); setSaveState("saved"); }
      return;
    }
    setFileDirty(true);
    setSaveState("dirty");
    const t = window.setTimeout(async () => {
      const dirty = sigNow() !== cleanSig.current;
      setFileDirty(dirty);
      try {
        if (dirty) await recoveryWrite(docId.current, title, docPath, JSON.stringify(currentSnap()));
        else await recoveryRemove(docId.current);
        setSaveState(dirty ? "dirty" : "saved");
      } catch (e) {
        toast("Автовосстановление не сохранено: " + (e instanceof Error ? e.message : String(e)));
      }
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ed.version, title, comments, hf, page, props]);

  const snapshot = useCallback((ov?: { title?: string; path?: string | null }) => {
    const key = historyKeyFor(docId.current, ov?.path !== undefined ? ov.path : docPath);
    versionStore.push(key, currentSnap(ov), ed.stats.words);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, comments, hf, page, props, docPath, ed.stats.words]);

  /* leaving the page / closing the window */
  const dirtyRef = useRef<() => boolean>(() => false);
  const guardRef = useRef<() => Promise<boolean>>(async () => true);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (!isDesktop() && dirtyRef.current()) { e.preventDefault(); e.returnValue = ""; } };
    const hide = () => { if (!dirtyRef.current()) recoveryRemoveSync(docId.current); };
    window.addEventListener("beforeunload", h);
    window.addEventListener("pagehide", hide);
    let off: (() => void) | undefined;
    if (isDesktop()) desktopOnClose(async () => { if (!(await guardRef.current())) return false; await recoveryRemove(docId.current).catch(() => {}); return true; }).then((u) => { off = u; }).catch(() => {});
    return () => { window.removeEventListener("beforeunload", h); window.removeEventListener("pagehide", hide); off?.(); };
  }, []);

  /* ---- deterministic pagination measurement ---- */
  const innerRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [sectionPages, setSectionPages] = useState<number[]>([1]);
  useEffect(() => {
    const el = innerRef.current;
    const edEl = ed.ref.current;
    if (!el || !edEl) return;
    let cancelled = false;
    const calc = () => {
      const runTs = () => {
        if (cancelled) return;
        try {
          const res = paginateEditorDOM(edEl, page);
          layoutRef.current = res;
          setPages(Math.max(1, res.pageCount));
          setSectionPages(res.sectionPageCounts);
          setCaretLoc(pageOfCaret(edEl, res));
        } catch {
          setPages(Math.max(1, Math.ceil((el.offsetHeight - 2) / pageDims.h)));
        }
      };
      if (isDesktop()) {
        const payload = buildRustDocumentModel(edEl, page, { id: docId.current, title, header: hf.header, footer: hf.footer });
        desktopPaginateDocument(payload).then((res) => {
          if (cancelled) return;
          if (res) {
            try {
              const tsRes = paginateEditorDOM(edEl, page);
              layoutRef.current = tsRes;
              setCaretLoc(pageOfCaret(edEl, tsRes));
            } catch { /* ignore caret lookup fallback */ }
            setPages(res.pageCount);
            setSectionPages(res.sectionPageCounts);
          } else {
            runTs();
          }
        });
      } else {
        runTs();
      }
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => { cancelled = true; ro.disconnect(); };
  }, [page, pageDims.h, ed.version, title, hf.header, hf.footer]);

  /* Visually push content after explicit page/section breaks to the next sheet top (non-destructive: leaves innerHTML/Undo untouched).
   * Uses untransformed offsetTop/offsetHeight coordinates relative to `pgEl` so CSS zoom transforms never affect break placement. */
  useEffect(() => {
    const edEl = ed.ref.current;
    const pgEl = pageRef.current;
    if (!edEl || !pgEl) return;
    const offsetTopRelativeTo = (node: HTMLElement, ancestor: HTMLElement): number => {
      let y = 0;
      let cur: HTMLElement | null = node;
      while (cur && cur !== ancestor) {
        y += cur.offsetTop;
        const parent = cur.offsetParent as HTMLElement | null;
        if (!parent || !ancestor.contains(parent) && parent !== ancestor) break;
        cur = parent;
      }
      return y;
    };
    const applyBreakOffsets = () => {
      const breaks = Array.from(edEl.querySelectorAll<HTMLElement>(".pgbrk, .secbrk:not([data-break='continuous'])"));
      breaks.forEach((b) => { b.style.marginBottom = ""; });
      if (!breaks.length) return;
      const topPad = page.margins.t * CM;
      const ph = pageDims.h;
      for (const b of breaks) {
        const relTop = offsetTopRelativeTo(b, pgEl);
        const pageIdx = Math.max(0, Math.floor(relTop / ph));
        const nextPageContentTop = (pageIdx + 1) * ph + topPad;
        const curBottom = relTop + b.offsetHeight;
        const gap = Math.max(14, Math.ceil(nextPageContentTop - curBottom));
        b.style.marginBottom = `${gap}px`;
      }
    };
    const raf = requestAnimationFrame(applyBreakOffsets);
    return () => cancelAnimationFrame(raf);
  }, [page.margins.t, pageDims.h, ed.version, ed.ref]);

  /* ---- selection context (table / image) ---- */
  useEffect(() => {
    const h = () => {
      const s = window.getSelection();
      const root = ed.ref.current;
      if (!s || !s.anchorNode || !root || !root.contains(s.anchorNode)) return;
      const el = (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : (s.anchorNode as HTMLElement)) as HTMLElement;
      const hasCellSel = !!ed.ref.current?.querySelector("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel");
      setCtxKind(el.closest("td,th") || hasCellSel ? "table" : null);
    };
    document.addEventListener("selectionchange", h);
    return () => document.removeEventListener("selectionchange", h);
  }, [ed.ref]);
  useEffect(() => {
    if (
      (tab === "Таблица" && ctxKind !== "table") ||
      (tab === "Рисунок" && !selImg) ||
      ((tab === "Конструктор SmartArt" || tab === "Формат") && !sa.el) ||
      (tab === "Формат фигуры" && !sh.sel.length) ||
      (tab === "Колонтитулы" && !view.headers)
    ) setTabRaw("Главная");
  }, [ctxKind, selImg, tab, sa.el, sh.sel.length, view.headers]);
  useEffect(() => {
    if (view.headers) setTabRaw("Колонтитулы");
  }, [view.headers]);

  /** mousedown on the white sheet outside the contenteditable (margins, free space below the text) → nearest valid caret position */
  const onSheetMouseDown = (e: React.MouseEvent) => {
    const root = ed.ref.current;
    if (!root || mode === "view" || !isFreeSheetClick(root, e)) return;
    e.preventDefault();
    setMini(null); setMenu(null);
    if (sa.el) sa.select(null);
    setSelBox(null);
    setSelObj(null);
    setSelTable(null);
    root.querySelectorAll("img.sel,.sel").forEach((i) => i.classList.remove("sel"));
    root.querySelectorAll("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel").forEach((c) => c.classList.remove("aw-cell-sel"));
    setSelImg(null);
    placeCaretFromPoint(root, e.clientX, e.clientY);
  };

  const onEditorClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    setMini(null);
    const root = ed.ref.current;
    root?.querySelectorAll(".pgbrk.sel,.colbrk.sel,.secbrk.sel,.toc.sel,[data-toc].sel,.aw-math.sel,.eq.sel,.aw-video.sel,iframe.sel,.aw-opaque.sel,[data-opaque].sel,.aw-field.sel,[data-field].sel,.textbox.sel,.wordart.sel,img.sel").forEach((el) => el.classList.remove("sel"));
    setSelTable(null);
    const saEl = t.closest<HTMLElement>(".smartart");
    if (saEl) {
      sa.select(saEl, (t.closest("[data-nid]") as HTMLElement | null)?.getAttribute("data-nid") ?? null, e.ctrlKey || e.shiftKey || e.metaKey);
      if (tab !== "Конструктор SmartArt" && tab !== "Формат") setTabRaw("Конструктор SmartArt");
    } else if (sa.el) sa.select(null);
    const box = t.closest<HTMLElement>(".textbox");
    setSelBox(box);
    if (box) box.classList.add("sel");
    const obj = !saEl && t.tagName !== "IMG" ? t.closest<HTMLElement>(".pgbrk,.colbrk,.secbrk,.toc,[data-toc],.aw-math,.eq,.aw-video,iframe,.aw-opaque,[data-opaque],.aw-field,[data-field]") : null;
    if (obj && root?.contains(obj)) { obj.classList.add("sel"); setSelObj(obj); }
    else setSelObj(null);
    if (t.tagName === "IMG") {
      t.classList.add("sel");
      setSelImg(t as HTMLImageElement);
      setCtxKind("image");
      setTabRaw("Рисунок");
    } else {
      setSelImg(null);
    }
    const a = t.closest("a") as HTMLAnchorElement | null;
    if (a && (e.ctrlKey || e.metaKey) && a.href) {
      const link = document.createElement("a");
      link.href = a.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    }
    const cm = t.closest(".cm") as HTMLElement | null;
    if (cm) {
      setView((v) => ({ ...v, comments: true }));
      setActiveComment(cm.dataset.cid || null);
    }
    const repAdd = t.closest(".aw-sdt-rep-add") as HTMLElement | null;
    if (repAdd) {
      const repHost = repAdd.closest<HTMLElement>(".aw-sdt[data-sdt-kind='repeating']");
      if (repHost) {
        const items = repHost.querySelectorAll<HTMLElement>(".aw-sdt-rep-item");
        const last = items[items.length - 1];
        if (last) {
          const clone = last.cloneNode(true) as HTMLElement;
          clone.textContent = "Новый элемент";
          repHost.insertBefore(clone, repAdd);
          ed.bump();
        }
      }
      return;
    }
    const sdt = t.closest<HTMLElement>(".aw-sdt");
    root?.querySelectorAll(".aw-sdt.sel").forEach((el) => el.classList.remove("sel"));
    if (sdt) {
      sdt.classList.add("sel");
      setSelSdtEl(sdt);
      const kind = sdt.getAttribute("data-sdt-kind");
      if (kind === "checkBox" && !designMode) {
        const cur = sdt.textContent?.trim();
        sdt.textContent = cur === "☑" ? "☐" : "☑";
        sdt.setAttribute("data-sdt-checked", cur === "☑" ? "0" : "1");
        ed.bump();
      } else if (kind === "picture" && !designMode) {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.accept = "image/*";
        inp.onchange = () => {
          const f = inp.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            sdt.innerHTML = `<img src="${reader.result}" alt="Изображение" style="max-width:100%;max-height:240px;display:inline-block" />`;
            ed.bump();
          };
          reader.readAsDataURL(f);
        };
        inp.click();
      }
    } else {
      setSelSdtEl(null);
    }
  };

  /* ---- tracking / mode ---- */
  const setTracking = (b: boolean) => {
    if (protection.lockTracking && !b) {
      setLockTrackOpen(true);
      toast("Отслеживание заблокировано паролем");
      return;
    }
    setTrackingState(b);
    ed.setTracking(b);
    toast(b ? "Отслеживание изменений включено" : "Отслеживание изменений выключено");
  };
  const applyMode = (m: "edit" | "review" | "view") => {
    setMode(m);
    if (m === "review") setTracking(true);
    if (m === "edit" && tracking) {
      setTrackingState(false);
      ed.setTracking(false);
    }
  };

  /* ---- comments ---- */
  const [activeComment, setActiveComment] = useState<string | null>(null);
  const lastHfKeyRef = useRef<keyof HFState | null>(null);
  const addComment = () => {
    ed.restore();
    const s = window.getSelection();
    // caret without a selection: anchor the comment to the word under the caret (as Word does)
    if (s && s.rangeCount && s.isCollapsed && ed.ref.current?.contains(s.anchorNode)) {
      try { (s as any).modify("move", "backward", "word"); (s as any).modify("extend", "forward", "word"); } catch { /* ignore */ }
    }
    if (!s || !s.rangeCount || s.isCollapsed) {
      toast("Выделите фрагмент текста, чтобы добавить примечание");
      return;
    }
    const quote = s.toString().slice(0, 120);
    ask("Новое примечание", [{ key: "t", label: "Текст примечания", type: "textarea" }], "Опубликовать").then((r) => {
      if (!r || !r.t) return;
      const id = "c" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
      const sel = window.getSelection();
      if (!sel) return;
      ed.restore();
      try {
        const range = sel.getRangeAt(0);
        const startEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : (range.startContainer as HTMLElement);
        const endEl = range.endContainer.nodeType === 3 ? range.endContainer.parentElement : (range.endContainer as HTMLElement);
        const startBlock = startEl?.closest("p,li,h1,h2,h3,h4,h5,h6,td,th,div");
        const endBlock = endEl?.closest("p,li,h1,h2,h3,h4,h5,h6,td,th,div");
        const span = document.createElement("span");
        span.className = "cm";
        span.dataset.cid = id;
        if (startBlock && endBlock && startBlock === endBlock) {
          span.appendChild(range.extractContents());
          range.insertNode(span);
        } else {
          // Cross-block selection: wrap only within the start block to avoid invalid <span><p>...</p></span> DOM
          const endRange = document.createRange();
          endRange.setStart(range.startContainer, range.startOffset);
          endRange.setEnd(startBlock ?? range.startContainer, (startBlock ?? range.startContainer).childNodes.length);
          span.appendChild(endRange.extractContents());
          endRange.insertNode(span);
        }
      } catch {
        ed.insertHTML(`<span class="cm" data-cid="${id}">${esc(quote)}</span>`);
      }
      clearedSourceCommentsRef.current = false;
      setComments((l) => [...l, { id, text: r.t, quote, author: wordOptions.general.userName || props.author || "Автор", initials: wordOptions.general.initials || "А", iso: new Date().toISOString().replace(/\.\d+Z$/, "Z"), time: new Date().toLocaleString(wordOptions.language.docLang || wordOptions.language.uiLang, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }), replies: [] }]);
      setView((v) => ({ ...v, comments: true }));
      setActiveComment(id);
      ed.bump();
    });
  };
  const deleteComment = (id: string | "all") => {
    const root = ed.ref.current;
    const ids = id === "all" ? comments.map((c) => c.id) : [id];
    ids.forEach((i) => {
      const sp = root?.querySelector<HTMLElement>(`.cm[data-cid="${i}"]`);
      if (sp) {
        const p = sp.parentNode!;
        while (sp.firstChild) p.insertBefore(sp.firstChild, sp);
        p.removeChild(sp);
      }
    });
    const next = id === "all" ? [] : comments.filter((c) => c.id !== id);
    if (next.length === 0) clearedSourceCommentsRef.current = true;
    setComments(next);
    ed.bump();
  };
  const gotoComment = (id: string) => {
    setActiveComment(id);
    ed.ref.current?.querySelector(`.cm[data-cid="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const stepComment = (d: 1 | -1) => {
    if (!comments.length) return;
    const i = comments.findIndex((c) => c.id === activeComment);
    const n = (i + d + comments.length) % comments.length;
    gotoComment(comments[n].id);
    setView((v) => ({ ...v, comments: true }));
  };

  /* ---- dictation ---- */
  const charBefore = useCallback(() => {
    const s = window.getSelection();
    ed.restore();
    if (!s || !s.rangeCount) return "";
    const r = s.getRangeAt(0);
    if (r.startContainer.nodeType === 3 && r.startOffset > 0) return (r.startContainer.textContent || "").slice(Math.max(0, r.startOffset - 2), r.startOffset);
    return "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const insertDict = useCallback((t: string) => ed.exec("insertText", t), [ed]);
  const dict = useDictation(insertDict, charBefore, toast);

  /* ---- zoom (anchored scroll so changing zoom never jumps to another page) ---- */
  const canvasRef = useRef<HTMLDivElement>(null);
  const pageOuterRef = useRef<HTMLDivElement>(null);
  viewModeRef.current = view.viewMode ?? "print";
  const applyZoom = useCallback((nextOrFn: number | ((z: number) => number), anchorClient?: { x: number; y: number }) => {
    const prev = zoomRef.current;
    const rawNext = typeof nextOrFn === "function" ? nextOrFn(prev) : nextOrFn;
    const next = Math.max(10, Math.min(400, Math.round(rawNext)));
    if (next === prev) return;
    const cv = canvasRef.current;
    const outer = pageOuterRef.current;
    if (cv && outer && viewModeRef.current !== "web" && !pendingZoomAnchorRef.current) {
      const cr = cv.getBoundingClientRect();
      const or = outer.getBoundingClientRect();
      const outerTop = or.top - cr.top + cv.scrollTop;
      const outerLeft = or.left - cr.left + cv.scrollLeft;
      pendingZoomAnchorRef.current = captureZoomAnchor({
        scrollTop: cv.scrollTop,
        scrollLeft: cv.scrollLeft,
        clientWidth: cv.clientWidth,
        clientHeight: cv.clientHeight,
        outerTop,
        outerLeft,
        scale: prev / 100,
        anchorOffsetX: anchorClient ? anchorClient.x - cr.left : undefined,
        anchorOffsetY: anchorClient ? anchorClient.y - cr.top : undefined,
      });
    }
    zoomRef.current = next;
    rawSetZoom(next);
  }, []);
  const setZoom = useCallback((z: number) => applyZoom(z), [applyZoom]);
  useLayoutEffect(() => {
    const anchor = pendingZoomAnchorRef.current;
    if (!anchor) return;
    pendingZoomAnchorRef.current = null;
    const cv = canvasRef.current;
    const outer = pageOuterRef.current;
    if (!cv || !outer || viewModeRef.current === "web") return;
    const cr = cv.getBoundingClientRect();
    const or = outer.getBoundingClientRect();
    const outerTop = or.top - cr.top + cv.scrollTop;
    const outerLeft = or.left - cr.left + cv.scrollLeft;
    const { scrollTop, scrollLeft } = restoreZoomScroll({
      anchor,
      outerTop,
      outerLeft,
      scale: zoom / 100,
      clientWidth: cv.clientWidth,
      clientHeight: cv.clientHeight,
      scrollWidth: cv.scrollWidth,
      scrollHeight: cv.scrollHeight,
    });
    cv.scrollTop = scrollTop;
    cv.scrollLeft = scrollLeft;
  }, [zoom]);
  const fitWidth = () => {
    const w = (canvasRef.current?.clientWidth ?? 1000) - 48;
    setZoom(Math.max(10, Math.min(400, Math.floor((w / pageDims.w) * 100))));
  };

  /* ---- files ---- */
  const exportHtml = () => {
    const root = ed.ref.current!.cloneNode(true) as HTMLElement;
    root.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
    root.querySelectorAll(".sa-sel").forEach((n) => n.remove());
    root.querySelectorAll("img.sel, .smartart.sel, .sa-shp.sel").forEach((n) => n.classList.remove("sel"));
    return root.innerHTML;
  };
  const wrapDoc = (body: string) => {
    const m = page.margins;
    const [wCm, hCm] = pageCmOf(page);
    const sizeCss = page.customCm ? `${page.landscape ? hCm : wCm}cm ${page.landscape ? wCm : hCm}cm` : `${page.size} ${page.landscape ? "landscape" : "portrait"}`;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:${sizeCss};margin:${m.t}cm ${m.r}cm ${m.b}cm ${m.l}cm}body{font-family:Aptos,Calibri,Arial,sans-serif;font-size:12pt}table{border-collapse:collapse}td,th{border:1px solid #000;padding:4px 8px}</style></head><body>${body}</body></html>`;
  };
  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
  const fieldVals = (k: number): FieldValues => ({
    page: k + 1, numpages: pages, section: 1, sectionpages: sectionPages[0] ?? pages, filename: docPath ? baseName(docPath) : handleRef.current?.name ?? title + ".docx",
    title: props.title || title, author: props.author, subject: props.subject, keywords: props.keywords, comments: props.comments,
    created: props.created ? new Date(props.created) : undefined, modified: new Date(),
  });
  /** build the DOCX package. Throws when the native writer fails — there is no silent fallback to a lossy or mislabelled format. */
  const buildBytes = async () => {
    const m = page.margins;
    const clone = ed.ref.current!.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("[contenteditable]:not(.smartart)").forEach((n) => n.removeAttribute("contenteditable"));
    clone.querySelectorAll(".sa-sel").forEach((n) => n.remove());
    clone.querySelectorAll("img.sel, .smartart.sel, .sa-shp.sel").forEach((n) => n.classList.remove("sel"));
    const emb = await embedExternalImages(clone); // the package must be self-contained: no links to temporary / remote images
    const [pw, ph] = pageCmOf(page);
    const nowIso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const r = await buildDocx(clone, {
      columns: page.columns,
      colWidthsCm: page.colWidthsCm,
      colSpacingCm: page.colSpacingCm,
      colSep: page.colSep,
      bgColor: page.color,
      borders: page.borders,
      pageBorderCfg: page.pageBorderCfg,
      lineNumbers: page.lineNumbers,
      lineNumRestart: page.lineNumRestart,
      lineNumCountBy: page.lineNumCountBy,
      lineNumDistCm: page.lineNumDistCm,
      pageNumStart: page.pageNumStart,
      gutter: page.gutter,
      mirrorMargins: page.mirrorMargins,
      headerDistCm: page.headerDistCm,
      footerDistCm: page.footerDistCm,
      clearSourceComments: clearedSourceCommentsRef.current,
      titlePg: page.titlePg, evenAndOddHeaders: page.evenOddHeaders,
      comments, kept: keptRef.current, wrapDoc, title,
      header: hf.header, footer: hf.footer,
      headerFirst: hf.firstHeader, footerFirst: hf.firstFooter,
      headerEven: hf.evenHeader, footerEven: hf.evenFooter,
      fieldValues: fieldVals(0),
      props: { ...props, title: props.title || title, modified: nowIso },
      appStats: { pages, words: ed.stats.words, characters: ed.stats.charsNoSpace, charactersWithSpaces: ed.stats.chars, paragraphs: ed.stats.paras },
      pageTwips: [Math.round(pw * TWIPS_PER_CM), Math.round(ph * TWIPS_PER_CM)], orientation: page.landscape ? "landscape" : "portrait",
      margins: { top: Math.round(m.t * TWIPS_PER_CM), right: Math.round(m.r * TWIPS_PER_CM), bottom: Math.round(m.b * TWIPS_PER_CM), left: Math.round(m.l * TWIPS_PER_CM) },
      smartArtMode: docxMode,
      docLang: wordOptions.language.docLang,
      trackRevisions: tracking,
      watermark: page.watermark,
    });
    return { ...r, bytes: new Uint8Array(await r.blob.arrayBuffer()), imagesFailed: emb.failed };
  };
  const markSaved = (ov?: { title?: string; path?: string | null }) => {
    cleanSig.current = sigNow(ov);
    setFileDirty(false);
    setSaveState("saved");
    recoveryRemove(docId.current).catch(() => {});
    snapshot(ov);
  };
  /** Save (current file) / Save As… / Save a Copy… — dirty state is cleared ONLY after the write succeeded */
  const saveCore = async (mode: "save" | "saveAs" | "copy"): Promise<boolean> => {
    try {
      const fname = (title.replace(/[\\/:*?"<>|]+/g, "_").replace(/\.docx$/i, "") || "Document") + ".docx";
      const built = await buildBytes();
      let where = "";
      let savedOv: { title?: string; path?: string | null } | undefined;
      if (isDesktop()) {
        let path = docPath;
        if (mode !== "save" || !path) {
          const p = await desktopPickSave(path ? baseName(path) : fname);
          if (!p) return false;
          path = /\.docx$/i.test(p) ? p : p + ".docx";
        }
        await desktopWrite(path, built.bytes);
        where = path;
        if (mode !== "copy") {
          const nextTitle = baseName(path).replace(/\.docx$/i, "");
          savedOv = { title: nextTitle, path };
          setDocPath(path); handleRef.current = null; setTitle(nextTitle); recents.add(path); setRecentTick((x) => x + 1);
        }
      } else if (hasFsAccess()) {
        let h = handleRef.current;
        let useDownload = false;
        if (mode !== "save" || !h) {
          try {
            h = await pickSaveHandle(fname);
          } catch (e) {
            const name = (e as DOMException)?.name;
            const msg = e instanceof Error ? e.message : String(e);
            if (name === "AbortError") return false;
            if (name === "SecurityError" || name === "NotAllowedError" || /Cross origin sub frames|file picker/i.test(msg)) {
              useDownload = true;
            } else {
              throw e;
            }
          }
        }
        if (useDownload || !h) {
          download(built.blob, fname);
          where = fname + " (папка загрузок браузера)";
        } else {
          const w = await h.createWritable();
          await w.write(built.bytes);
          await w.close();
          where = h.name;
          if (mode !== "copy") {
            const nextTitle = h.name.replace(/\.docx$/i, "");
            savedOv = { title: nextTitle, path: null };
            handleRef.current = h; setTitle(nextTitle);
          }
        }
      } else {
        download(built.blob, fname);
        where = fname + " (папка загрузок браузера)";
      }
      if (mode !== "copy") markSaved(savedOv);
      const { stats, smartarts } = built;
      const loss = [stats?.unsupported ? `элементов без точного аналога в Word (упрощены): ${stats.unsupported}` : "", built.imagesFailed.length ? `не удалось встроить изображений: ${built.imagesFailed.length} (${built.imagesFailed[0]})` : "", built.ledger?.some((e) => e.status === "LOST" && e.note !== USER_DELETED) ? `не записаны части исходного пакета: ${describeLost(built.ledger.filter((e) => e.status === "LOST" && e.note !== USER_DELETED).map((e) => e.path))}` : ""].filter(Boolean).join("; ");
      const saModeLabel = docxMode === "compat" ? "векторные фигуры" : docxMode === "office" ? "dgm:*" : "PNG";
      const extra = [stats?.shapes ? `фигур: ${stats.shapes}` : "", stats?.equations ? `формул OMML: ${stats.equations}` : "", smartarts ? `SmartArt: ${smartarts}, режим: ${saModeLabel}` : "", stats?.fields ? `полей: ${stats.fields}` : ""].filter(Boolean).join(", ");
      toast(loss ? `Сохранено ${where} С ПОТЕРЯМИ: ${loss}` : `${mode === "copy" ? "Копия сохранена" : "Документ сохранён"}: ${where}${extra ? " (" + extra + ")" : ""}`);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      info("Документ НЕ сохранён", <div><p>{msg}</p><p className="mt-2 text-[#616161]">Изменения остаются в окне и не помечены как сохранённые. Выберите другое имя или папку (Файл ▸ Сохранить как), либо сохраните содержимое как .html / .txt через Файл ▸ Экспорт.</p></div>);
      return false;
    }
  };
  const saveDocx = () => saveCore("save");
  const saveAs = () => saveCore("saveAs");
  const saveCopy = () => saveCore("copy");
  /** non-DOCX export: system dialog on desktop, download in a browser. Never pretends to be a Word format. */
  const exportFile = async (name: string, ext: "html" | "txt", blob: Blob) => {
    try {
      if (isDesktop()) {
        const p = await desktopPickSave(name, [{ name: ext === "html" ? "Веб-страница" : "Текст", extensions: [ext] }]);
        if (!p) return;
        await desktopWrite(p, new Uint8Array(await blob.arrayBuffer()));
        toast("Экспортировано: " + p);
      } else { download(blob, name); toast("Экспортировано: " + name); }
    } catch (e) { info("Экспорт не выполнен", <p>{String(e instanceof Error ? e.message : e)}</p>); }
  };
  const saveHtml = () => exportFile(title + ".html", "html", new Blob([wrapDoc(exportHtml())], { type: "text/html" }));

  const isDirty = () => sigNow() !== cleanSig.current;
  dirtyRef.current = isDirty;
  /** true = the caller may replace / close the document (saved, or the user chose "Don't save") */
  const guard = async (): Promise<boolean> => {
    if (!isDirty()) return true;
    const r = await new Promise<"save" | "discard" | "cancel">((resolve) => setUnsaved({ resolve }));
    setUnsaved(null);
    if (r === "cancel") return false;
    if (r === "save") return saveCore("save");
    return true;
  };
  guardRef.current = guard;

  /** put a document into the editor and reset EVERYTHING that belongs to the previous one (page setup, header/footer, comments, undo history, properties, file identity) */
  const resetTo = (o: { kept?: KeptPackage | null; html: string; title: string; page?: Partial<PageSettings>; hf?: HFState; props?: Partial<DocProps>; comments?: Comment[]; path?: string | null; handle?: FsHandle | null; id?: string; recovered?: boolean }) => {
    recoveryRemove(docId.current).catch(() => {});
    loadingRef.current = true;
    recoveredRef.current = !!o.recovered;
    ed.setHTML(o.html, true);
    setComments(o.comments ?? []);
    setPageState({ ...DEFAULT_PAGE, ...(o.page ?? {}) });
    setHFState({
      header: sanitizeInternal(o.hf?.header ?? ""),
      footer: sanitizeInternal(o.hf?.footer ?? ""),
      ...(o.hf?.firstHeader ? { firstHeader: sanitizeInternal(o.hf.firstHeader) } : {}),
      ...(o.hf?.firstFooter ? { firstFooter: sanitizeInternal(o.hf.firstFooter) } : {}),
      ...(o.hf?.evenHeader ? { evenHeader: sanitizeInternal(o.hf.evenHeader) } : {}),
      ...(o.hf?.evenFooter ? { evenFooter: sanitizeInternal(o.hf.evenFooter) } : {}),
    });
    setProps({ ...emptyProps(), ...(o.props ?? {}) });
    setTitle(o.title);
    setDocPath(o.path ?? null);
    handleRef.current = o.handle ?? null;
    keptRef.current = o.kept ?? null;
    clearedSourceCommentsRef.current = false;
    docId.current = o.id ?? newId();
    setTrackingState(false);
    ed.bump();
  };
  const loadFile = async (f: File, path: string | null, handle: FsHandle | null) => {
    try {
      let html = "";
      let kept: KeptPackage | null = null, cms: Comment[] | undefined;
      let pg: Partial<PageSettings> | undefined, hfo: HFState | undefined, pr: Partial<DocProps> | undefined;
      const isDocxExt = /\.(docx|docm|dotx|dotm)$/i.test(f.name);
      const isEnc = /\.awenc$/i.test(f.name);
      const isRtf = /\.rtf$/i.test(f.name);
      const isOdt = /\.(odt|ott)$/i.test(f.name);
      const isDocBin = /\.(doc|wps|wpt)$/i.test(f.name);
      const isPdf = /\.pdf$/i.test(f.name);
      let isDocx = isDocxExt;
      let isFallback = false;
      let fallbackReason = "";
      let importWarnings: string[] = [];
      let detFormat: string | null = null;
      if (isEnc) {
        const pwRes = await ask("Расшифровка документа", [{ key: "pw", label: "Пароль на открытие", type: "text" }], "Открыть");
        if (!pwRes?.pw) return;
        const plain = await decryptDocumentJson(await f.text(), pwRes.pw);
        const snap = parseSnapshot(plain);
        resetTo({ html: snap.html, title: snap.title, page: snap.page as Partial<PageSettings>, hf: snap.hf, props: snap.props, comments: snap.comments as Comment[], path: null });
        toast("Зашифрованный документ успешно открыт");
        return;
      } else if (isDocBin) {
        const ab = await f.arrayBuffer();
        const kind = detectBinaryDocFormat(ab);
        detFormat = kind;
        if (kind === "ooxml") {
          isDocx = true;
          const r = await readDocx(ab);
          html = r.html;
          isFallback = r.fallback === "mammoth";
          fallbackReason = r.fallbackReason ?? "";
          if (r.page) {
            const matched = r.page.w && r.page.h ? matchPageSize(r.page.w, r.page.h, r.page.landscape) : { size: "A4" as const, landscape: r.page.landscape };
            pg = {
              size: matched.size,
              landscape: matched.landscape,
              ...(matched.customCm ? { customCm: matched.customCm } : {}),
              ...(r.page.columns ? { columns: r.page.columns } : {}),
              ...(r.page.colWidthsCm ? { colWidthsCm: r.page.colWidthsCm } : {}),
              ...(r.page.colSpacingCm ? { colSpacingCm: r.page.colSpacingCm } : {}),
              ...(r.page.colSep ? { colSep: true } : {}),
              ...(r.page.color ? { color: r.page.color } : {}),
              ...(r.page.borders ? { borders: true } : {}),
              ...(r.page.pageBorderCfg ? { pageBorderCfg: r.page.pageBorderCfg } : {}),
              ...(r.page.lineNumbers ? { lineNumbers: true } : {}),
              ...(r.page.lineNumRestart ? { lineNumRestart: r.page.lineNumRestart } : {}),
              ...(r.page.lineNumCountBy ? { lineNumCountBy: r.page.lineNumCountBy } : {}),
              ...(r.page.lineNumDistCm ? { lineNumDistCm: r.page.lineNumDistCm } : {}),
              ...(r.page.pageNumStart !== undefined ? { pageNumStart: r.page.pageNumStart } : {}),
              ...(r.page.gutter ? { gutter: r.page.gutter } : {}),
              ...(r.page.mirrorMargins ? { mirrorMargins: true } : {}),
              ...(r.page.headerDistCm !== undefined ? { headerDistCm: r.page.headerDistCm } : {}),
              ...(r.page.footerDistCm !== undefined ? { footerDistCm: r.page.footerDistCm } : {}),
              ...(r.page.titlePg ? { titlePg: true } : {}),
              ...(r.page.evenOddHeaders ? { evenOddHeaders: true } : {}),
              ...(r.page.margins ? { margins: { t: +r.page.margins.t.toFixed(2), r: +r.page.margins.r.toFixed(2), b: +r.page.margins.b.toFixed(2), l: +r.page.margins.l.toFixed(2) } } : {}),
            };
          }
          hfo = {
            header: r.header ?? "",
            footer: r.footer ?? "",
            ...(r.headerFirst ? { firstHeader: r.headerFirst } : {}),
            ...(r.footerFirst ? { firstFooter: r.footerFirst } : {}),
            ...(r.headerEven ? { evenHeader: r.headerEven } : {}),
            ...(r.footerEven ? { evenFooter: r.footerEven } : {}),
          };
          pr = r.props;
          kept = r.kept ?? null;
          cms = r.comments;
          importWarnings.push(`Файл ${f.name} содержит OOXML-пакет; сохранение запишет копию в формате .docx.`);
        } else {
          const conv = docBufferToHtmlWithMeta(ab);
          html = conv.kind === "html" ? sanitizeExternal(conv.html) : sanitizeInternal(conv.html);
          importWarnings.push(...conv.warnings);
        }
      } else if (isDocxExt) {
        const r = await readDocx(await f.arrayBuffer());
        html = r.html;
        isFallback = r.fallback === "mammoth";
        fallbackReason = r.fallbackReason ?? "";
        if (r.page) {
          const matched = r.page.w && r.page.h ? matchPageSize(r.page.w, r.page.h, r.page.landscape) : { size: "A4" as const, landscape: r.page.landscape };
          pg = {
            size: matched.size,
            landscape: matched.landscape,
            ...(matched.customCm ? { customCm: matched.customCm } : {}),
            ...(r.page.columns ? { columns: r.page.columns } : {}),
            ...(r.page.colWidthsCm ? { colWidthsCm: r.page.colWidthsCm } : {}),
            ...(r.page.colSpacingCm ? { colSpacingCm: r.page.colSpacingCm } : {}),
            ...(r.page.colSep ? { colSep: true } : {}),
            ...(r.page.color ? { color: r.page.color } : {}),
            ...(r.page.borders ? { borders: true } : {}),
            ...(r.page.pageBorderCfg ? { pageBorderCfg: r.page.pageBorderCfg } : {}),
            ...(r.page.lineNumbers ? { lineNumbers: true } : {}),
            ...(r.page.lineNumRestart ? { lineNumRestart: r.page.lineNumRestart } : {}),
            ...(r.page.lineNumCountBy ? { lineNumCountBy: r.page.lineNumCountBy } : {}),
            ...(r.page.lineNumDistCm ? { lineNumDistCm: r.page.lineNumDistCm } : {}),
            ...(r.page.pageNumStart !== undefined ? { pageNumStart: r.page.pageNumStart } : {}),
            ...(r.page.gutter ? { gutter: r.page.gutter } : {}),
            ...(r.page.mirrorMargins ? { mirrorMargins: true } : {}),
            ...(r.page.headerDistCm !== undefined ? { headerDistCm: r.page.headerDistCm } : {}),
            ...(r.page.footerDistCm !== undefined ? { footerDistCm: r.page.footerDistCm } : {}),
            ...(r.page.titlePg ? { titlePg: true } : {}),
            ...(r.page.evenOddHeaders ? { evenOddHeaders: true } : {}),
            ...(r.page.margins ? { margins: { t: +r.page.margins.t.toFixed(2), r: +r.page.margins.r.toFixed(2), b: +r.page.margins.b.toFixed(2), l: +r.page.margins.l.toFixed(2) } } : {}),
          };
        }
        hfo = {
          header: r.header ?? "",
          footer: r.footer ?? "",
          ...(r.headerFirst ? { firstHeader: r.headerFirst } : {}),
          ...(r.footerFirst ? { firstFooter: r.footerFirst } : {}),
          ...(r.headerEven ? { evenHeader: r.headerEven } : {}),
          ...(r.footerEven ? { evenFooter: r.footerEven } : {}),
        };
        pr = r.props;
        kept = r.kept ?? null;
        cms = r.comments;
        if (/\.docm$/i.test(f.name)) importWarnings.push("Файл .docm содержит макросы: AuraWord сохраняет документ без макросов в .docx (привязка к исходному файлу снята).");
        if (r.native && r.unsupported) toast(`Открыто; объектов без поддержки (формулы, надписи, сноски и т. п.): ${r.unsupported}`);
        else if (r.warnings && !isFallback) toast(`Открыто с предупреждениями: ${r.warnings} (часть форматирования может быть утрачена)`);
        else if (r.smartarts) toast(`Открыт файл; SmartArt импортирован как редактируемые объекты: ${r.smartarts}`);
      } else if (isRtf) {
        const rr = rtfToHtmlWithMeta(await f.text());
        html = sanitizeInternal(rr.html);
        importWarnings.push(...rr.warnings);
      } else if (isOdt) {
        const odt = await odtToHtml(await f.arrayBuffer());
        html = sanitizeInternal(odt.html);
        if (odt.title) pr = { title: odt.title };
        if (odt.warnings?.length) importWarnings.push(...odt.warnings);
      } else if (isPdf) {
        html = sanitizeExternal(pdfBufferToHtml(await f.arrayBuffer()));
        importWarnings.push("Импорт PDF выполняет упрощённое извлечение текста из открытых потоков. Вёрстка, таблицы и изображения не восстанавливаются.");
      } else if (/\.html?$/i.test(f.name)) {
        html = sanitizeExternal(await f.text()); // allowlist sanitizer: scripts, handlers, javascript: URLs, SVG, forms, embeds never reach the editor
      } else html = (await f.text()).split(/\r?\n/).map((l) => `<p>${l ? esc(l) : "<br>"}</p>`).join("");
      const name = f.name.replace(/\.[^.]+$/, "");
      // Detach path/handle for templates, macro-enabled .docm, non-DOCX formats, and lossy fallback imports so Save cannot overwrite the original file.
      const saveTarget = isDocxExt && !isFallback && !/\.(docm|dotx|dotm)$/i.test(f.name) && detFormat !== "ooxml";
      resetTo({ html, title: name, page: pg, hf: hfo, props: { ...(pr ?? {}), title: pr?.title ?? "" }, path: saveTarget ? path : null, handle: saveTarget ? handle : null, kept: isFallback ? null : kept, comments: cms });
      if (!isDocx && wordOptions.trust.protectedViewExternal) {
        setProtection({ readOnly: true, finalized: false, protectedView: true, protectedReason: `Файл ${f.name} открыт из внешнего формата в защищённом просмотре.` });
      } else {
        setProtection({ readOnly: false, finalized: false, protectedView: false });
      }
      if (isFallback) {
        info("Импорт выполнен в упрощённом режиме", <div><p>Нативный парсер DOCX не смог прочитать этот файл ({fallbackReason || "неподдерживаемая структура"}).</p><p className="mt-2 text-[#616161]">Документ открыт через резервный импорт (часть разметки, полей или колонтитулов могла быть утрачена). Привязка к исходному файлу снята, чтобы вы случайно не перезаписали оригинал: используйте «Сохранить как».</p></div>);
      } else if (kept?.lost.length) info("Часть содержимого файла не поддерживается", <div><p>AuraWord не может сохранить: {describeLost(kept.lost)}.</p><p className="mt-2 text-[#616161]">При сохранении этот файл будет записан без перечисленных частей. Сохраните документ под новым именем (Файл ▸ Сохранить как), чтобы не потерять оригинал.</p></div>);
      else if (importWarnings.length) {
        info("Предупреждения при импорте " + f.name, <ul className="list-disc pl-5 space-y-1">{importWarnings.map((w, idx) => <li key={idx}>{w}</li>)}</ul>);
      }
      if (!isDocx) {
        const extImgs = ed.ref.current?.querySelectorAll("img[src^='http'], img[src^='https']")?.length ?? 0;
        if (extImgs > 0) {
          toast(`В импортированном файле найдены внешние изображения (${extImgs}). Автозагрузка отключена для приватности.`);
        }
      }
      if (path && saveTarget) { recents.add(path, f.size); setRecentTick((x) => x + 1); }
      if (!isDocx) toast(`Импортировано из ${f.name}. «Сохранить» запишет документ в новый .docx.`);
      else if (isFallback) toast("Открыто в упрощённом режиме: " + f.name);
      else if (detFormat === "ooxml") toast(`Открыт ${f.name} (OOXML-пакет). «Сохранить» запишет новый .docx.`);
      else toast("Открыт файл " + f.name);
    } catch (e) {
      info("Не удалось открыть файл", <p>{String(e instanceof Error ? e.message : e)}</p>);
    }
  };
  const openPath = async (p: string, skipGuard = false) => {
    if (!skipGuard && !(await guard())) return;
    try { await loadFile(await desktopReadPath(p, toast), p, null); }
    catch (e) { recents.remove(p); setRecentTick((x) => x + 1); info("Не удалось открыть файл", <p>{String(e instanceof Error ? e.message : e)}</p>); }
  };
  const openFile = async () => {
    try {
      if (isDesktop()) { const p = await desktopPickOpen(); if (p) await openPath(p); return; }
      if (hasFsAccess()) {
        let h: FsHandle | null = null;
        try {
          h = await pickOpenHandle();
        } catch (e) {
          const name = (e as DOMException)?.name;
          const msg = e instanceof Error ? e.message : String(e);
          if (name === "AbortError") return;
          if (!(name === "SecurityError" || name === "NotAllowedError" || /Cross origin sub frames|file picker/i.test(msg))) throw e;
        }
        if (h) {
          if (!(await guard())) return;
          await loadFile(await h.getFile(), null, h);
          return;
        }
      }
    } catch (e) { toast("Не удалось открыть файл: " + String(e)); return; }
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".docx,.dotx,.dotm,.doc,.rtf,.odt,.html,.htm,.txt,.md,.pdf,.awenc";
    i.onchange = async () => { const f = i.files?.[0]; if (f && (await guard())) void loadFile(f, null, null); };
    i.click();
  };
  const newDoc = async () => {
    if (!(await guard())) return;
    resetTo({ html: "<p><br></p>", title: "Документ 1" });
  };
  const restoreRecovery = async (m: RecoveryMeta) => {
    try {
      if (!(await guard())) return;
      const snap = parseSnapshot(await recoveryRead(m.id));
      resetTo({ html: snap.html, title: snap.title, page: snap.page as Partial<PageSettings>, hf: snap.hf, props: snap.props, comments: snap.comments as Comment[], path: snap.path, id: m.id, recovered: true });
      setRecoverList((l) => (l ?? []).filter((x) => x.id !== m.id));
      toast("Документ восстановлен. Сохраните его, чтобы не потерять изменения.");
    } catch (e) { info("Не удалось восстановить документ", <div><p>{String(e instanceof Error ? e.message : e)}</p><p className="mt-2 text-[#616161]">Копия восстановления НЕ удалена, чтобы вы могли проверить её вручную.</p></div>); }
  };
  const dropRecovery = async (id: string) => { await recoveryRemove(id).catch(() => {}); setRecoverList((l) => (l ?? []).filter((x) => x.id !== id)); };
  const openRecovery = async () => { try { const l = await recoveryList(); setRecoverList(l.entries.filter((e) => e.id !== docId.current)); if (!l.entries.some((e) => e.id !== docId.current)) toast("Восстанавливаемых документов нет"); } catch (e) { toast(String(e)); } };
  const insertField = (kind: FieldKind) => {
    const a = document.activeElement as HTMLElement | null;
    const hfEl = a?.closest?.(".hf-edit") as HTMLElement | null;
    if (hfEl) {
      document.execCommand("insertHTML", false, fieldSpan(kind));
      const key = (hfEl.getAttribute("data-hf") || "footer") as keyof HFState;
      setHF({ [key]: hfEl.innerHTML });
      return;
    }
    if (!ed.ref.current?.contains(a) && view.headers && lastHfKeyRef.current) {
      const key = lastHfKeyRef.current;
      const cur = hf[key] || "";
      setHF({ [key]: cur ? cur.replace(/<\/p>\s*$/i, ` ${fieldSpan(kind)}</p>`) : `<p>${fieldSpan(kind)}</p>` });
      return;
    }
    if (ed.ref.current) {
      ed.insertHTML(fieldSpan(kind) + "&nbsp;");
      return;
    }
    setHF({ footer: hf.footer + `<p style="text-align:center">${fieldSpan(kind)}</p>` });
    toast("Поле вставлено в нижний колонтитул");
  };
  const printDoc = () => setTimeout(() => window.print(), 50);

  /* ---- find pane ---- */
  const openFind = (rep = false) => {
    setLeftPane("find");
    setReplaceMode(rep);
    setTimeout(() => document.getElementById("find-input")?.focus(), 30);
  };

  /* ---- ribbon horizontal scroll arrows ---- */
  const ribbonBodyRef = useRef<HTMLDivElement>(null);
  const [rbScroll, setRbScroll] = useState({ left: false, right: false });
  const syncRbScroll = useCallback(() => {
    const el = ribbonBodyRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 2) {
      setRbScroll({ left: false, right: false });
      return;
    }
    if (document.documentElement.dir === "rtl") {
      const scrolledFromRight = Math.abs(el.scrollLeft);
      setRbScroll({ left: scrolledFromRight < maxScroll - 2, right: scrolledFromRight > 2 });
    } else {
      setRbScroll({ left: el.scrollLeft > 2, right: el.scrollLeft < maxScroll - 2 });
    }
  }, []);
  useEffect(() => {
    syncRbScroll();
    window.addEventListener("resize", syncRbScroll);
    const id = window.setTimeout(syncRbScroll, 80);
    return () => { window.removeEventListener("resize", syncRbScroll); window.clearTimeout(id); };
  }, [tab, collapsed, ctxKind, selImg, sa.el, sh.sel.length, view.headers, syncRbScroll]);

  /* ---- keyboard ---- */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const inField = !!(document.activeElement as HTMLElement | null)?.closest("input,textarea,select");
      const inEdFocus = !!ed.ref.current?.contains(document.activeElement);
      if (e.ctrlKey && !e.shiftKey && !e.altKey) {
        if (k === "s" || e.code === "KeyS") { e.preventDefault(); void saveDocx(); }
        else if (k === "o" || e.code === "KeyO") { e.preventDefault(); void openFile(); }
        else if (k === "p" || e.code === "KeyP") { e.preventDefault(); printDoc(); }
        else if (k === "f" || e.code === "KeyF") { e.preventDefault(); openFind(false); }
        else if (k === "h" || e.code === "KeyH") { e.preventDefault(); openFind(true); }
        else if (k === "g" || e.code === "KeyG") { e.preventDefault(); setGoToModalOpen(true); }
        else if (k === "d" || e.code === "KeyD") {
          if (sh.sel.length && !inField) { e.preventDefault(); sh.duplicate(); }
          else if (inEdFocus) { e.preventDefault(); fontDialog(ctx); }
        }
        else if (k === "k" || e.code === "KeyK") {
          e.preventDefault();
          if (!inEdFocus) return;
          const sel = window.getSelection();
          const anchorNode = sel?.anchorNode ?? null;
          const existingA = (anchorNode?.nodeType === 1 ? anchorNode as Element : anchorNode?.parentElement)?.closest("a[href]") as HTMLAnchorElement | null;
          const inA = existingA && ed.ref.current?.contains(existingA) ? existingA : null;
          ask(inA ? "Изменить гиперссылку" : "Гиперссылка", [
            { key: "t", label: "Текст", value: inA ? (inA.textContent || "") : (sel?.toString() || "") },
            { key: "u", label: "Адрес", value: inA ? (inA.getAttribute("href") || "https://") : "https://" },
          ]).then((r) => {
            if (!r?.u) return;
            const h = linkHref(r.u);
            if (!h) { toast("Недопустимый адрес ссылки: разрешены http(s), mailto, tel и внутренние #ссылки"); return; }
            if (inA) {
              inA.setAttribute("href", h);
              inA.setAttribute("rel", "noopener noreferrer");
              if (r.t) inA.textContent = r.t;
              ed.bump();
            } else {
              ed.insertHTML(`<a href="${esc(h)}" rel="noopener noreferrer">${esc(r.t || r.u)}</a>`);
            }
          });
        }
        else if (e.code === "Equal" && inEdFocus) { e.preventDefault(); ed.exec("subscript"); }
        else if (e.code === "KeyL" && inEdFocus) { e.preventDefault(); ed.exec("justifyLeft"); }
        else if (e.code === "KeyE" && inEdFocus) { e.preventDefault(); ed.exec("justifyCenter"); }
        else if (e.code === "KeyR" && inEdFocus) { e.preventDefault(); ed.exec("justifyRight"); }
        else if (e.code === "KeyJ" && inEdFocus) { e.preventDefault(); ed.exec("justifyFull"); }
        else if (e.key === "Enter") { e.preventDefault(); ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><p><br></p>'); }
      }
      if (e.ctrlKey && e.altKey && !e.shiftKey && (k === "v" || e.code === "KeyV")) {
        e.preventDefault();
        setPasteSpecialOpen(true);
      }
      if (e.key === "F4" && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        ed.repeatLastAction();
      }
      if (e.ctrlKey && e.shiftKey && !e.altKey) {
        if (e.code === "KeyS") { e.preventDefault(); void saveAs(); }
        else if (e.code === "Digit8" || e.key === "*") { e.preventDefault(); toggleView("marks"); }
        else if ((e.code === "Period" || e.key === ">") && inEdFocus) { e.preventDefault(); ed.bumpSize(1); }
        else if ((e.code === "Comma" || e.key === "<") && inEdFocus) { e.preventDefault(); ed.bumpSize(-1); }
        else if ((e.code === "Equal" || e.key === "+") && inEdFocus) { e.preventDefault(); ed.exec("superscript"); }
      }
      if (e.key === "F12" && !e.ctrlKey && !e.altKey) { e.preventDefault(); void (e.shiftKey ? saveDocx() : saveAs()); }
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        const sel = window.getSelection(), root = ed.ref.current;
        if (sa.el || (root && (root.contains(document.activeElement) || (sel?.anchorNode && root.contains(sel.anchorNode))))) {
          e.preventDefault();
          const anchor = sa.el ?? (selImg ?? (sel?.anchorNode ? (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as HTMLElement)) : root));
          let r = sa.el ? sa.el.getBoundingClientRect() : sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : (root as HTMLElement).getBoundingClientRect();
          if (!r.width && !r.height && anchor) r = (anchor as HTMLElement).getBoundingClientRect();
          showCtx(r.left + 4, r.bottom + 2, anchor as HTMLElement);
        }
      }
      if (sa.el && !inField && !menu) {
        if ((e.key === "Delete" || e.key === "Backspace") && !askState) { e.preventDefault(); if (e.shiftKey || !sa.selNode || !sa.can.remove) sa.deleteObject(); else sa.remove(); }
        if (e.ctrlKey && !e.altKey && (k === "z" || k === "я") && !e.shiftKey) { e.preventDefault(); ed.undo(); }
        if (e.ctrlKey && !e.altKey && (k === "y" || k === "н" || ((k === "z" || k === "я") && e.shiftKey))) { e.preventDefault(); ed.redo(); }
      } else if (!inField && !menu && !askState && (e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (selTable && selTable.isConnected) {
          e.preventDefault();
          selTable.remove();
          setSelTable(null);
          ed.computeStats();
          ed.bump();
        } else if (selImg && selImg.isConnected) {
          e.preventDefault();
          selImg.remove();
          setSelImg(null);
          setCtxKind(null);
          ed.computeStats();
          ed.bump();
        } else if (selObj && selObj.isConnected) {
          e.preventDefault();
          const wrapP = selObj.parentElement?.tagName === "P" && selObj.parentElement !== ed.ref.current && selObj.parentElement.children.length === 1 && !selObj.parentElement.textContent?.replace(/\u200b/g, "").trim() ? selObj.parentElement : null;
          (wrapP ?? selObj).remove();
          setSelObj(null);
          ed.computeStats();
          ed.bump();
        } else if (selBox && selBox.isConnected) {
          const sl = window.getSelection();
          const hasText = !!selBox.textContent?.replace(/\u200b/g, "").trim();
          const editingInside = !!(hasText && sl && sl.isCollapsed && sl.anchorNode && selBox.contains(sl.anchorNode) && sl.anchorNode.nodeType === 3);
          if (!editingInside) {
            e.preventDefault();
            selBox.remove();
            setSelBox(null);
            ed.computeStats();
            ed.bump();
          }
        } else {
          const selCells = ed.ref.current?.querySelectorAll<HTMLTableCellElement>("table.wt td.aw-cell-sel, table.wt th.aw-cell-sel");
          if (selCells && selCells.length > 0) {
            e.preventDefault();
            selCells.forEach((cell) => { cell.innerHTML = "<br>"; });
            ed.computeStats();
            ed.bump();
          }
        }
      }
      if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === "=" || e.code === "Equal")) { e.preventDefault(); if (!askState) openEquation(null); }
      if (e.key === "F9" && !e.ctrlKey && !e.altKey) { e.preventDefault(); updateAllFieldsNow(); }
      if (e.key === "Escape") { setMini(null); setKeyTipsOn(false); if (ed.painterOn) ed.stopPainter(); }
      if (e.altKey && (k === "q" || k === "й" || k === "ы")) { e.preventDefault(); setKeyTipsOn(false); document.getElementById("cmd-search")?.focus(); }
      if (e.key === "Escape" && view.immersive) toggleView("immersive");
      if (e.key === "Alt" && !e.ctrlKey && !e.shiftKey && !e.metaKey && !e.repeat && !inField) {
        setKeyTipsOn((prev) => !prev);
      } else if (keyTipsOn && !e.ctrlKey && !e.metaKey && !inField) {
        const ktMap: Record<string, string> = { f: "Файл", h: "Главная", n: "Вставка", g: "Конструктор", p: "Макет", s: "Ссылки", m: "Рассылки", r: "Рецензирование", w: "Вид", l: "Разработчик", y: "Справка" };
        const hit = ktMap[k];
        if (hit && (hit === "Файл" || !(wordOptions.ribbon.hiddenTabs ?? []).includes(hit))) {
          e.preventDefault();
          setKeyTipsOn(false);
          if (hit === "Файл") setBackstageTab("info");
          else setTab(hit);
        }
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const w = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      applyZoom((z) => z + (e.deltaY < 0 ? 10 : -10), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", w, { passive: false });
    return () => el.removeEventListener("wheel", w);
  }, [applyZoom]);

  const effectiveView: ViewState = { ...view, nav: leftPane === "nav" };
  const replyNow = () => new Date().toLocaleString(wordOptions.language.docLang || wordOptions.language.uiLang, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const ctx: AppCtx = {
    ed, page, setPage, pageDims, pages, view: effectiveView, toggleView, toast, ask, info, tracking, setTracking, markup, setMarkup,
    comments, addComment, deleteComment, stepComment, zoom, setZoom, fitWidth, dict, openFind, ctxKind, selImg,
    spell, setSpell, hf, setHF, mode, setTab, sa, openMenu, commentAct, sh, openEquation, insertField,
    formatPane, setFormatPane, docxMode, setDocxMode,
    stylesPane, setStylesPane,
    openFontModal: () => setFontModalOpen(true),
    openSymbolModal: (t = "symbols") => setSymbolModal(t),
    openParagraphModal: () => setParaModalOpen(true),
    openBordersModal: () => setBordersModalOpen(true),
    openListModal: (t = "bullets") => setListModal(t),
    openDropCapModal: () => setDropCapModalOpen(true),
    openStyleModal: (editing) => setStyleModal({ editing }),
    openOrganizerModal: () => setOrganizerOpen(true),
    openAutoCorrectModal: () => setAutoCorrectOpen(true),
    openColumnsModal: () => setColumnsModalOpen(true),
    openPageSetupModal: () => setPageSetupModalOpen(true),
    openPageBgBorderModal: (t = "bg") => setPageBgBorderModal(t),
    openWatermarkModal: () => setWatermarkModalOpen(true),
    openGoToModal: () => setGoToModalOpen(true),
    openPasteSpecialModal: () => setPasteSpecialOpen(true),
    clipboardPane,
    setClipboardPane,
    openAdvFindModal: (replace = false) => setAdvFindModal({ replace }),
    openInsertTableModal: () => setInsertTableOpen(true),
    openConvertTextTableModal: () => setConvertTblOpen(true),
    openTablePropsModal: () => setTablePropsOpen(true),
    openTableSortModal: () => setTableSortOpen(true),
    openTableFormulaModal: () => setTableFormulaOpen(true),
    openBackstage: (t = "info") => setBackstageTab(t),
    openImageFormatModal: () => setImageFormatOpen(true),
    selectionPane,
    setSelectionPane,
    openChartModal: (el = null) => setChartModal({ el }),
    openInkModal: () => setInkModalOpen(true),
    openIconsModal: () => setIconsModalOpen(true),
    openTocOptionsModal: () => setTocOptionsOpen(true),
    openCrossRefModal: () => setCrossRefOpen(true),
    openCaptionModal: () => setCaptionOpen(true),
    openSourceManagerModal: () => setSourceMgrOpen(true),
    openInsertFieldModal: () => setInsertFieldOpen(true),
    openIndexEntryModal: () => setIndexEntryOpen(true),
    openToaModal: () => setToaOpen(true),
    openFootnoteOptionsModal: () => setFootnoteOptsOpen(true),
    openBookmarksModal: () => setBookmarksOpen(true),
    updateAllFields: () => updateAllFieldsNow(),
    insertTextFromFile: () => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = ".txt,.md,.html,.htm,.rtf,.odt,.ott,.docx,.docm,.doc,.wps,.wpt";
      inp.onchange = async () => {
        const f = inp.files?.[0];
        if (!f) return;
        try {
          if (/\.(docx|docm)$/i.test(f.name)) {
            const res = await readDocx(await f.arrayBuffer());
            ed.insertHTML(sanitizeInternal(res.html));
            const notes: string[] = [];
            if (res.comments?.length) notes.push(`примечания пропущены: ${res.comments.length}`);
            if (res.unsupported) notes.push(`неподдерживаемых объектов: ${res.unsupported}`);
            if (res.kept?.lost.length) notes.push(`не сохраняемые части: ${describeLost(res.kept.lost)}`);
            toast(notes.length ? `Вставлено из ${f.name} (${notes.join("; ")})` : `Вставлен текст из ${f.name}`);
          } else if (/\.(doc|wps|wpt)$/i.test(f.name)) {
            const ab = await f.arrayBuffer();
            if (detectBinaryDocFormat(ab) === "ooxml") {
              const res = await readDocx(ab);
              ed.insertHTML(sanitizeInternal(res.html));
              toast(`Вставлен текст из ${f.name} (OOXML-пакет)`);
            } else {
              const conv = docBufferToHtmlWithMeta(ab);
              ed.insertHTML(conv.kind === "html" ? sanitizeExternal(conv.html) : sanitizeInternal(conv.html));
              toast(conv.warnings.length ? `Вставлено из ${f.name}: ${conv.warnings[0]}` : `Вставлен текст из ${f.name}`);
            }
          } else if (/\.(odt|ott)$/i.test(f.name)) {
            const res = await odtToHtml(await f.arrayBuffer());
            ed.insertHTML(sanitizeInternal(res.html));
            toast(res.warnings?.length ? `Вставлено из ${f.name} (${res.warnings[0]})` : `Вставлен текст из ${f.name}`);
          } else if (/\.rtf$/i.test(f.name)) {
            const rr = rtfToHtmlWithMeta(await f.text());
            ed.insertHTML(sanitizeInternal(rr.html));
            toast(rr.warnings.length ? `Вставлено из ${f.name} (${rr.warnings[0]})` : `Вставлен текст из ${f.name}`);
          } else if (/\.html?$/i.test(f.name)) {
            ed.insertHTML(sanitizeExternal(await f.text()));
            toast(`Вставлен текст из ${f.name}`);
          } else {
            const h = (await f.text()).split(/\r?\n/).map((l) => `<p>${l ? esc(l) : "<br>"}</p>`).join("");
            ed.insertHTML(h);
            toast(`Вставлен текст из ${f.name}`);
          }
          ed.bump();
        } catch (err) { toast("Ошибка чтения файла: " + String(err)); }
      };
      inp.click();
    },
    insertMediaFile: () => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "audio/*,video/*";
      inp.onchange = () => {
        const f = inp.files?.[0];
        if (!f) return;
        const maxBytes = 15 * 1024 * 1024;
        if (f.size > maxBytes) {
          toast("Файл слишком большой для встраивания (макс. 15 МБ). Используйте ссылку на видео или облачное хранилище.");
          return;
        }
        const isVid = f.type.startsWith("video/");
        const sizeMb = (f.size / (1024 * 1024)).toFixed(1);
        const kind = isVid ? "video" : "audio";
        const cls = isVid ? "aw-video" : "aw-audio";
        const icon = isVid ? "▶" : "♪";
        const label = `${isVid ? "Видео" : "Аудио"}: ${f.name} (${sizeMb} МБ)`;
        ed.insertHTML(`<div class="${cls}" data-media-kind="${kind}" data-media-name="${esc(f.name)}" data-media-size="${f.size}" contenteditable="false" style="margin:6px 0;padding:10px 14px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa"><span>${icon} ${esc(label)}</span></div><p><br></p>`);
        ed.bump();
        toast(`Добавлена метка медиафайла «${f.name}». В DOCX сохраняется как текстовая ссылка-заполнитель.`);
      };
      inp.click();
    },
    captureScreenClip: async () => {
      let stream: MediaStream | null = null;
      try {
        const md = navigator.mediaDevices as MediaDevices & { getDisplayMedia?: (o: MediaStreamConstraints) => Promise<MediaStream> };
        if (!md?.getDisplayMedia) { toast("Захват экрана не поддерживается в этом браузере"); return; }
        stream = await md.getDisplayMedia({ video: true });
        const video = document.createElement("video");
        video.srcObject = stream;
        video.muted = true;
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("timeout")), 4000);
          video.onloadedmetadata = () => { window.clearTimeout(timer); resolve(); };
          video.onerror = () => { window.clearTimeout(timer); reject(new Error("video")); };
        });
        await video.play();
        if (!video.videoWidth || !video.videoHeight) {
          toast("Не удалось получить кадр экрана");
          return;
        }
        const cv = document.createElement("canvas");
        cv.width = video.videoWidth;
        cv.height = video.videoHeight;
        cv.getContext("2d")?.drawImage(video, 0, 0);
        ed.insertHTML(`<img src="${cv.toDataURL("image/png")}" alt="Снимок экрана" style="max-width:100%"><p><br></p>`);
        ed.bump();
        toast("Снимок экрана вставлен");
      } catch {
        toast("Захват экрана отменён или недоступен");
      } finally {
        stream?.getTracks().forEach((t) => t.stop());
      }
    },
    newWindowTab: () => {
      const snap = { id: docId.current, title, html: ed.ref.current?.innerHTML || "<p><br></p>", page, hf, props, comments, path: docPath };
      setOpenDocs((prev) => {
        const exists = prev.some((d) => d.id === snap.id);
        const list = exists ? prev.map((d) => (d.id === snap.id ? snap : d)) : [...prev, snap];
        const nid = newId();
        const n = normalStore.load();
        const blank = { id: nid, title: `Документ ${list.length + 1}`, html: "<p><br></p>", page: n.page, hf: { header: n.hf?.header || "", footer: n.hf?.footer || "" }, props: emptyProps(), comments: [], path: null };
        resetTo({ id: blank.id, title: blank.title, html: blank.html, page: blank.page, hf: blank.hf, props: blank.props, comments: [], path: null });
        return [...list, blank];
      });
      toast("Открыт новый документ во вкладке");
    },
    splitView,
    setSplitView,
    compareView,
    setCompareView,
    syncScroll,
    setSyncScroll,
    openDocsCount: Math.max(1, openDocs.length),
    readOnly: protection.readOnly,
    setReadOnly: (b: boolean) => setProtection((p) => ({ ...p, readOnly: b, finalized: b ? p.finalized : false })),
    // Section 8: Review, Proofing, Accessibility & Protection
    reviewerName: wordOptions.general.userName || props.author || "Автор",
    reviewerInitials: wordOptions.general.initials || "А",
    reviewPane,
    setReviewPane,
    openCompareModal: () => setCompareOpen(true),
    openRestrictModal: () => setRestrictOpen(true),
    openLockTrackingModal: () => setLockTrackOpen(true),
    openEditorPane: () => setEditorPane(true),
    openThesaurusModal: () => setThesaurusOpen(true),
    openAccessibilityModal: () => setA11yOpen(true),
    readAloudActive: readAloud,
    toggleReadAloud: () => setReadAloud((v) => !v),
    trackingLocked: !!protection.lockTracking,
    restrictMode: protection.restrictMode ?? "none",
    // Section 9: Mailings
    mailPreview,
    setMailPreview,
    mailIndex,
    setMailIndex,
    mailCount: mailDs.records.filter((r) => r.selected).length,
    openMailRecipientsModal: () => setMailRecipOpen(true),
    openMailRulesModal: () => setMailRulesOpen(true),
    openMailFinishModal: () => setMailFinishOpen(true),
    openEnvelopesModal: (t = "envelope") => setEnvelopesTab(t),
    insertMailField: (kind, fieldName) => {
      if (kind === "address") {
        ed.insertHTML(`<span class="aw-merge-field" contenteditable="false" data-merge-block="address">«Блок_адреса»</span>&nbsp;`);
      } else if (kind === "greeting") {
        ed.insertHTML(`<span class="aw-merge-field" contenteditable="false" data-merge-block="greeting">«Строка_приветствия»</span>&nbsp;`);
      } else if (fieldName) {
        ed.insertHTML(`<span class="aw-merge-field" contenteditable="false" data-merge-field="${esc(fieldName)}">«${esc(fieldName)}»</span>&nbsp;`);
      }
      ed.bump();
    },
    mailFields: mailDs.columns,
    // Section 10: Developer
    designMode,
    setDesignMode,
    xmlPane,
    setXmlPane,
    insertContentControl: (kind: ControlKind) => {
      ed.insertHTML(buildControlHtml(kind) + "&nbsp;");
      ed.bump();
      if (xmlPane && ed.ref.current) {
        syncXmlToEditor(ed.ref.current, xmlStore.load());
      }
    },
    openControlPropsModal: () => {
      if (!selSdtEl || !selSdtEl.isConnected) {
        toast("Сначала выберите элемент управления в документе");
        return;
      }
      setCtrlPropsOpen(true);
    },
    openMacrosModal: () => setMacrosOpen(true),
    openAddinsModal: () => setAddinsOpen(true),
    // Section 11: View & Workspace
    setViewMode: (m: DocViewMode) => {
      if (m === "read") {
        setView((v) => ({ ...v, immersive: true, viewMode: "print" }));
        return;
      }
      setView((v) => ({ ...v, viewMode: m, immersive: false }));
    },
    openZoomModal: () => setZoomOpen(true),
    openHelpModal: () => setHelpOpen(true),
    openTellMe: () => document.getElementById("cmd-search")?.focus(),
    // Section 12: Design & Themes
    activeThemeId,
    activeStyleSetId,
    applyTheme: (themeId: string) => {
      setActiveThemeId(themeId);
      applyFullTheme(themeId);
      toast("Тема документа применена");
    },
    applyStyleSet: (setId: string) => {
      setActiveStyleSetId(setId);
      injectDocStyleSet(setId);
      toast("Набор стилей применён");
    },
    uiLang: wordOptions.language.uiLang,
    setUiLang: (nextLang: UiLang) => {
      const matchedDocLang = UI_LANG_OPTIONS.find((o) => o.code === nextLang)?.docLang ?? wordOptions.language.docLang;
      const next: WordOptions = {
        ...wordOptions,
        language: { ...wordOptions.language, uiLang: nextLang, docLang: matchedDocLang },
      };
      optionsStore.save(next);
      setWordOptions(next);
      dict.setLang(matchedDocLang);
    },
    mailMode,
    setMailMode,
    openThemeEditorModal: (t = "colors") => setThemeEditorTab(t),
    setDefaultTheme: () => {
      designStore.setDefaultTheme(activeThemeId, activeStyleSetId);
      toast("Текущая тема сохранена как тема по умолчанию");
    },
  };
  function updateAllFieldsNow() {
    const root = ed.ref.current;
    if (!root) return;
    const vals: FieldValues = { page: pageNum, numpages: pages, section: caretLoc.sectionIndex + 1, sectionpages: pages, filename: docPath ? baseName(docPath) : title, title: props.title || title, author: props.author || wordOptions.general.userName, subject: props.subject, keywords: props.keywords, comments: props.comments };
    const r = updateAllDocumentFields(root, vals, { words: ed.stats.words, chars: ed.stats.chars, sizeKb: Math.max(1, Math.round(root.innerHTML.length / 1024)), userName: wordOptions.general.userName, initials: wordOptions.general.initials, templateName: "Normal.dotm", docProps: { Company: props.company, Manager: props.manager || "", ...(props.customProps ?? {}) } }, citeStyle, pageDims.h);
    ed.bump();
    toast(`Обновлено (F9): полей ${r.fields}, оглавлений ${r.tocs}, подписей ${r.caps}, ссылок ${r.xrefs}, цитат ${r.cites}`);
  }
  const createFromTemplate = (t: DocTemplate) => {
    const n = normalStore.load();
    resetTo({ html: t.html, title: t.id === "blank" ? n.defaultTitle : t.name, page: { ...n.page, ...(t.page ?? {}) }, hf: { header: t.hf?.header ?? n.hf?.header ?? "", footer: t.hf?.footer ?? n.hf?.footer ?? "" }, props: emptyProps(), comments: [], path: null });
    setProtection({ readOnly: false, finalized: false, protectedView: false });
    toast(`Создан документ по шаблону «${t.name}»`);
  };
  const exportFormatNow = async (fmt: "doc" | "odt" | "rtf" | "html" | "html-filtered" | "txt" | "pdf", o: { encoding: TextEncoding; crlf: boolean; pdfRange: "all" | "current" | "custom"; pdfCustom: string; pdfBookmarks: boolean; pdfTagged: boolean; pdfPageNums: boolean }) => {
    try {
      const body = exportHtml();
      const base = title.replace(/[\\/:*?"<>|]+/g, "_") || "Document";
      let blob: Blob;
      let ext = fmt === "html-filtered" ? "html" : fmt;
      if (fmt === "rtf") blob = new Blob([htmlToRtf(body)], { type: "application/rtf" });
      else if (fmt === "odt") blob = await htmlToOdtBlob(body, title, props, { page, header: hf.header, footer: hf.footer });
      else if (fmt === "doc") blob = exportHtmlBlob(body, title, { encoding: "utf-8" });
      else if (fmt === "html") blob = exportHtmlBlob(body, title, { encoding: o.encoding });
      else if (fmt === "html-filtered") blob = exportHtmlBlob(body, title, { filtered: true, encoding: o.encoding });
      else if (fmt === "txt") blob = exportTxtBlob(ed.getText(), { encoding: o.encoding, crlf: o.crlf });
      else blob = await exportVisualPdf(pageRef.current, body, { title, page, props, docLang: wordOptions.language.docLang, totalPages: pages, range: o.pdfRange, currentPage: pageNum, customRange: o.pdfCustom, bookmarks: o.pdfBookmarks, tagged: o.pdfTagged, pageNumbers: o.pdfPageNums });
      download(blob, `${base}.${ext}`);
      toast(`Экспортировано: ${base}.${ext}`);
    } catch (e) { toast("Ошибка экспорта: " + String(e)); }
  };
  const saveEncryptedNow = async (pw: string) => {
    try {
      const snap: DocSnapshot = { v: 1, html: ed.ref.current?.innerHTML || "", title, comments, hf, page, props, path: null };
      const blob = await encryptDocumentJson(JSON.stringify(snap), pw);
      download(blob, `${title.replace(/[\\/:*?"<>|]+/g, "_") || "Document"}.awenc`);
      toast("Сохранено в зашифрованном формате .awenc (AES-256-GCM)");
    } catch (e) { toast("Ошибка шифрования: " + String(e)); }
  };
  const switchToDocTab = (id: string) => {
    if (id === docId.current) return;
    const cur = { id: docId.current, title, html: ed.ref.current?.innerHTML || "<p><br></p>", page, hf, props, comments, path: docPath };
    const next = openDocs.find((d) => d.id === id);
    if (!next) return;
    setOpenDocs((prev) => prev.map((d) => (d.id === cur.id ? cur : d)));
    resetTo({ id: next.id, title: next.title, html: next.html, page: next.page, hf: next.hf, props: next.props, comments: next.comments, path: next.path });
  };
  const closeDocTab = (id: string) => {
    const rest = openDocs.filter((d) => d.id !== id);
    setOpenDocs(rest);
    if (id === docId.current) {
      if (rest.length) {
        const next = rest[0];
        resetTo({ id: next.id, title: next.title, html: next.html, page: next.page, hf: next.hf, props: next.props, comments: next.comments, path: next.path });
      } else {
        void newDoc();
      }
    }
  };
  function commentAct(id: string, act: "delete" | "resolve" | "reply" | "goto") {
    if (act === "delete") deleteComment(id);
    else if (act === "goto") gotoComment(id);
    else if (act === "resolve") setComments((l) => l.map((x) => (x.id === id ? { ...x, resolved: !x.resolved } : x)));
    else ask("Ответ", [{ key: "t", label: "Ваш ответ", type: "textarea" }], "Ответить").then((r) => r?.t && setComments((l) => l.map((x) => (x.id === id ? { ...x, replies: [...x.replies, { text: r.t, time: replyNow() }] } : x))));
  }
  function showCtx(x: number, y: number, t: HTMLElement, ev?: MouseEvent) {
    const root = ed.ref.current;
    if (t.tagName === "IMG" && root?.contains(t)) { root.querySelectorAll("img.sel").forEach((i) => i.classList.remove("sel")); t.classList.add("sel"); setSelImg(t as HTMLImageElement); setCtxKind("image"); }
    const marker = ev && root?.contains(t) ? markerTarget(ev, t) : null;
    const items = marker ? [...markerMenu(ctx, marker)] : buildMenu(ctx, t);
    if (!items) return;
    // Reference 08: the Mini Toolbar accompanies the text context menu, also when the selection is collapsed
    const withMini = !!(root && root.contains(t) && !marker && items.some((i) => !("sep" in i) && i.ref));
    openMenu(x, y, items, withMini);
  }

  /* ---- command search ---- */
  const [cmdQ, setCmdQ] = useState("");
  const [cmdOpen, setCmdOpen] = useState(false);
  const uiLang: UiLang = wordOptions.language.uiLang;
  uiLangRef.current = uiLang;

  const commands: [string, () => void][] = [
    ["Полужирный", () => ed.exec("bold")], ["Курсив", () => ed.exec("italic")], ["Подчеркнутый", () => ed.exec("underline")],
    ["Зачеркнутый", () => ed.exec("strikeThrough")], ["По центру", () => ed.exec("justifyCenter")], ["По ширине", () => ed.exec("justifyFull")],
    ["Маркированный список", () => ed.exec("insertUnorderedList")], ["Нумерованный список", () => ed.exec("insertOrderedList")],
    ["Вставить таблицу 3×3", () => ed.insertHTML(tableHTML(3, 3))], ["Вставить оглавление", () => insertToc(ctx)], ["Вставить сноску", () => addNote(ctx, "fn")],
    ["Найти", () => openFind(false)], ["Заменить", () => openFind(true)], ["Статистика", () => statsInfo(ctx)],
    ["Создать примечание", addComment], ["Диктовать", dict.toggle], ["Печать", printDoc], ["Сохранить как DOCX", saveDocx], ["Открыть файл", openFile], ["Создать документ", newDoc],
    ["Альбомная ориентация", () => setPage({ landscape: true })], ["Книжная ориентация", () => setPage({ landscape: false })],
    ["Показать линейку", () => toggleView("ruler")], ["Масштаб 100%", () => setZoom(100)], ["Отменить", () => ed.exec("undo")], ["Повторить", () => ed.exec("redo")],
    ["Принять все изменения", () => ed.resolve(true, true)], ["Отклонить все изменения", () => ed.resolve(false, true)], ["Иммерсивное средство чтения", () => toggleView("immersive")],
  ];
  const localizedCommands: [string, () => void][] = commands.map(([n, f]) => [tr(uiLang, n), f]);
  const cmdQNorm = cmdQ.toLowerCase();
  const cmdRes = cmdQNorm
    ? localizedCommands.filter(([label], idx) => label.toLowerCase().includes(cmdQNorm) || commands[idx][0].toLowerCase().includes(cmdQNorm)).slice(0, 8)
    : localizedCommands.slice(0, 8);

  /* ---- page overlays ---- */
  const m = page.margins;
  const zoomF = zoom / 100;
  const fillPage = (html: string, k: number) => fillFields(html, fieldVals(k));
  const headings = Array.from(ed.ref.current?.querySelectorAll<HTMLElement>("h1,h2,h3") ?? []);
  void ed.version;

  const pageNum = Math.min(pages, Math.max(1, caretLoc.pageNumber));
  const [, force] = useState(0);
  useEffect(() => {
    const onSel = () => {
      const edEl = ed.ref.current;
      const lr = layoutRef.current;
      if (edEl && lr) {
        const next = pageOfCaret(edEl, lr);
        setCaretLoc((prev) => (prev.pageNumber === next.pageNumber && prev.sectionIndex === next.sectionIndex && prev.lineNumber === next.lineNumber ? prev : next));
      }
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, [ed.ref]);

  const docLang = wordOptions.language.docLang;
  useEffect(() => {
    document.documentElement.lang = uiLang;
    document.documentElement.dir = isRtlLang(uiLang) ? "rtl" : "ltr";
    const id = window.setTimeout(syncRbScroll, 40);
    const cleanup = installDomI18n(uiLang);
    return () => { window.clearTimeout(id); cleanup(); };
  }, [uiLang, syncRbScroll]);
  const prevDocLangRef = useRef<string | null>(null);
  useEffect(() => {
    if (docLang && prevDocLangRef.current !== docLang) {
      prevDocLangRef.current = docLang;
      dict.setLang(docLang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docLang]);

  const hiddenTabs = new Set(wordOptions.ribbon.hiddenTabs ?? []);
  useEffect(() => {
    if (tab !== "Файл" && TABS.includes(tab) && (wordOptions.ribbon.hiddenTabs ?? []).includes(tab)) {
      setTab("Главная");
    }
  }, [tab, wordOptions.ribbon.hiddenTabs]);

  const tabsToShow = [...TABS.filter((tb) => tb === "Файл" || !hiddenTabs.has(tb)), ...(view.headers ? ["Колонтитулы"] : []), ...(ctxKind === "table" ? ["Таблица"] : []), ...(selImg ? ["Рисунок"] : []), ...(sa.el ? ["Конструктор SmartArt", "Формат"] : []), ...(sh.sel.length ? ["Формат фигуры"] : [])];
  const KEYTIP_LABELS: Record<string, string> = { "Файл": "F", "Главная": "H", "Вставка": "N", "Конструктор": "G", "Макет": "P", "Ссылки": "S", "Рассылки": "M", "Рецензирование": "R", "Вид": "W", "Разработчик": "L", "Справка": "Y" };
  const langLabel = UI_LANG_OPTIONS.find((o) => o.docLang === docLang)?.label ?? docLang;

  return (
    <UiLangContext.Provider value={uiLang}>
    <div className="app" dir={isRtlLang(uiLang) ? "rtl" : "ltr"} onContextMenu={(e) => { const t = e.target as HTMLElement; if (t.closest("input,textarea,select")) return; e.preventDefault(); if (t.closest(".ctx-menu,.mini-tb")) return; showCtx(e.clientX, e.clientY, t, e.nativeEvent); }} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("input,select,textarea,[contenteditable='true']")) e.preventDefault(); }}>
      {/* ===== title bar ===== */}
      <header className={"topbar no-print" + (isDesktop() ? " desktop" : "")} data-tauri-drag-region>
        <Pop trigger={({ toggle }) => (
          <button className="waffle" onClick={toggle} title={tr(uiLang, "Меню AuraWord")}><Icon name="waffle" size={20} color="#424242" /></button>
        )}>
          {(close) => (
            <div className="waffle-pop">
              <div className="waffle-search"><Icon name="search" size={14} color="#616161" /><span>{tr(uiLang, "Быстрые действия AuraWord")}</span></div>
              <div className="waffle-grid">
                {WAFFLE_ACTIONS.map((a) => (
                  <button key={a.id} className="waffle-app" onClick={() => {
                    if (a.id === "new") void newDoc();
                    else if (a.id === "open") void openFile();
                    else if (a.id === "save") void saveDocx();
                    else if (a.id === "print") printDoc();
                    else if (a.id === "find") openFind(true);
                    else if (a.id === "table") setInsertTableOpen(true);
                    else if (a.id === "equation") openEquation();
                    else if (a.id === "templates") setBackstageTab("new");
                    else if (a.id === "versions") setVersionsOpen(true);
                    else if (a.id === "autocorrect") setAutoCorrectOpen(true);
                    else if (a.id === "settings") setBackstageTab("options");
                    else if (a.id === "help") setHelpOpen(true);
                    close();
                  }}>
                    <span className="app-tile" style={{ background: a.color }}>{a.glyph}</span><span>{tr(uiLang, a.label)}</span>
                  </button>
                ))}
              </div>
              <div className="waffle-sep" />
              <div className="waffle-grid">
                <button className="waffle-app" onClick={() => { void newDoc(); close(); }}>
                  <span className="doc-tile"><span className="doc-sheet" style={{ background: "#185abd33" }} /><span className="doc-badge" style={{ background: "#185abd" }} /></span><span>{tr(uiLang, "Документ")}</span>
                </button>
                <button className="waffle-app" onClick={() => { void exportFormatNow("pdf", { encoding: "utf-8", crlf: false, pdfRange: "all", pdfCustom: "", pdfBookmarks: true, pdfTagged: true, pdfPageNums: true }); close(); }}>
                  <span className="doc-tile"><span className="doc-sheet" style={{ background: "#d2472633" }} /><span className="doc-badge" style={{ background: "#d24726" }} /></span><span>PDF</span>
                </button>
                <button className="waffle-app" onClick={() => { void exportFormatNow("html", { encoding: "utf-8", crlf: false, pdfRange: "all", pdfCustom: "", pdfBookmarks: false, pdfTagged: false, pdfPageNums: false }); close(); }}>
                  <span className="doc-tile"><span className="doc-sheet" style={{ background: "#0f8a7c33" }} /><span className="doc-badge" style={{ background: "#0f8a7c" }} /></span><span>HTML</span>
                </button>
                <button className="waffle-app" onClick={() => { setBackstageTab("save"); close(); }}>
                  <span className="app-tile outline"><Icon name="exportDoc" size={24} color="#555" /></span><span>{tr(uiLang, "Экспорт")}</span>
                </button>
              </div>
            </div>
          )}
        </Pop>
        <span className="word-logo"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient id="aw-w1" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#41a5ee" /><stop offset="1" stopColor="#2b7cd3" /></linearGradient>
            <linearGradient id="aw-w2" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#2b7cd3" /><stop offset="1" stopColor="#185abd" /></linearGradient>
            <linearGradient id="aw-w3" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#1e6bd6" /><stop offset="1" stopColor="#0e3a85" /></linearGradient>
          </defs>
          <rect x="6" y="2.5" width="15.5" height="5" rx="1.6" fill="url(#aw-w1)" />
          <rect x="6" y="7" width="15.5" height="5" fill="url(#aw-w2)" />
          <rect x="6" y="12" width="15.5" height="5" fill="#185abd" />
          <rect x="6" y="16.5" width="15.5" height="5" rx="1.6" fill="#103f91" />
          <rect x="2" y="5.5" width="13" height="13" rx="3" fill="url(#aw-w3)" style={{ filter: "drop-shadow(0 1px 2px rgba(10,36,86,.35))" }} />
          <rect x="2.5" y="6" width="12" height="12" rx="2.5" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="0.75" />
          <path d="M4.8 8.8l1.6 6.4h1.3l1.1-4.1 1.1 4.1h1.3l1.6-6.4h-1.4l-.9 4.3-1.1-4.3H8.2l-1.1 4.3-.9-4.3z" fill="#fff" />
        </svg></span>
        <button className="doc-title" onClick={() => ask(t(uiLang, "renameTitle"), [{ key: "n", label: t(uiLang, "docName"), value: title }]).then((r) => r?.n && setTitle(r.n))} title={(docPath ?? title) + " — " + t(uiLang, "renameTitle")}>{title}{fileDirty ? " •" : ""}</button>
        <span className="save-ic" title={saveState === "dirty" ? t(uiLang, "unsavedHint") : docPath ? t(uiLang, "savedFileHint") : t(uiLang, "noUnsavedHint")}><Icon name="cloudOk" size={18} color={saveState === "dirty" ? "#c27b00" : "#2f8f4d"} /></span>
        <div className="cmd-search-wrap">
          <div className="cmd-search">
            <Icon name="search" size={15} color="#616161" />
            <input id="cmd-search" placeholder={t(uiLang, "searchPlaceholder")} value={cmdQ} onChange={(e) => setCmdQ(e.target.value)} onFocus={() => setCmdOpen(true)} onBlur={() => setTimeout(() => setCmdOpen(false), 150)} />
          </div>
          {cmdOpen && (
            <div className="cmd-list">
              {cmdRes.length ? cmdRes.map(([n, f]) => <button key={n} className="menu-item" onMouseDown={(e) => { e.preventDefault(); f(); setCmdQ(""); setCmdOpen(false); }}><span className="mi-label">{n}</span></button>) : <div className="menu-head">{t(uiLang, "nothingFound")}</div>}
            </div>
          )}
        </div>
        <div className="flex-1 self-stretch" data-tauri-drag-region />
        <Pop align="right" trigger={({ toggle }) => <button className="top-icon" onClick={toggle} title={t(uiLang, "settings")}><Icon name="settings" size={20} color="#424242" /></button>}>
          {(close) => (
            <div style={{ width: 238 }}>
              <div className="menu-head">{t(uiLang, "uiLanguage")}</div>
              <div style={{ padding: "2px 8px 6px" }}>
                <select
                  className="rb-select"
                  style={{ width: "100%" }}
                  value={uiLang}
                  onChange={(e) => ctx.setUiLang(e.target.value as UiLang)}
                  aria-label={t(uiLang, "uiLanguage")}
                >
                  {UI_LANG_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.label} ({o.short})
                    </option>
                  ))}
                </select>
              </div>
              <MenuSep />
              <div className="menu-head">{t(uiLang, "settings")}</div>
              <MenuItem label={t(uiLang, "spellCheckTyping")} checked={spell} onClick={() => setSpell(!spell)} />
              <MenuItem label={t(uiLang, "formattingMarks")} checked={view.marks} onClick={() => toggleView("marks")} />
              <MenuItem label={t(uiLang, "ruler")} checked={view.ruler} onClick={() => toggleView("ruler")} />
              <MenuItem label={t(uiLang, "vRuler")} checked={!!view.vRuler} onClick={() => toggleView("vRuler")} />
              <MenuItem label={t(uiLang, "titlePg")} checked={!!page.titlePg} onClick={() => setPage({ titlePg: !page.titlePg })} />
              <MenuItem label={t(uiLang, "evenOddHf")} checked={!!page.evenOddHeaders} onClick={() => setPage({ evenOddHeaders: !page.evenOddHeaders })} />
              <MenuItem label={t(uiLang, "autoCorrect")} onClick={() => { setAutoCorrectOpen(true); close(); }} />
              <MenuItem icon="settings" label={t(uiLang, "moreOptions")} onClick={() => { setBackstageTab("options"); close(); }} />
              <MenuSep />
              <MenuItem icon="trash" label={t(uiLang, "clearLocalData")} onClick={() => { localStorage.removeItem(LS_DOC); versionStore.clearAll(); toast(t(uiLang, "localDataCleared")); close(); }} />
            </div>
          )}
        </Pop>
        {isDesktop() && <WindowControls />}
      </header>

      {/* ===== tabs ===== */}
      <nav className="tabs no-print">
        <div className="tabs-l">
          {tabsToShow.map((tb) =>
            tb === "Файл" ? (
              <button key={tb} className="tab" style={{ position: "relative" }} onClick={() => setBackstageTab("info")}>
                {tabLabel(uiLang, tb)}
                {keyTipsOn && KEYTIP_LABELS[tb] && <span className="keytip-badge">{KEYTIP_LABELS[tb]}</span>}
              </button>
            ) : (
              <button key={tb} className={"tab" + (tab === tb ? " active" : "") + (tb === "Таблица" || tb === "Рисунок" || tb === "Конструктор SmartArt" || tb === "Формат" || tb === "Формат фигуры" || tb === "Колонтитулы" ? " ctx" : "")} style={{ position: "relative" }} onClick={() => setTab(tb)}>
                {tabLabel(uiLang, tb)}
                {keyTipsOn && KEYTIP_LABELS[tb] && <span className="keytip-badge">{KEYTIP_LABELS[tb]}</span>}
              </button>
            )
          )}
        </div>
        <div className="tabs-r">
          <button className={"pill" + (formatPane ? " on" : "")} onClick={() => setFormatPane(!formatPane)} title={t(uiLang, "format")}><Icon name="formatPane" size={14} color="#242424" />{t(uiLang, "format")}</button>
          <button className={"pill" + (view.comments ? " on" : "")} onClick={() => toggleView("comments")}><Icon name="comment" size={14} color="#242424" />{t(uiLang, "comments")}</button>
          <Pop align="right" trigger={({ toggle }) => <button className="pill" onClick={toggle}><Icon name={mode === "view" ? "immersive" : "pencil"} size={14} color="#242424" />{{ edit: t(uiLang, "modeEdit"), review: t(uiLang, "modeReview"), view: t(uiLang, "modeView") }[mode]}<Icon name="chevD" size={10} /></button>}>
            {(close) => (
              <div style={{ width: 238 }}>
                <MenuItem icon="pencil" label={<span><b>{t(uiLang, "modeEdit")}</b><br /><span className="text-[11px] text-[#616161]">{t(uiLang, "modeEditDesc")}</span></span>} checked={false} onClick={() => { applyMode("edit"); close(); }} />
                <MenuItem icon="track" label={<span><b>{t(uiLang, "modeReview")}</b><br /><span className="text-[11px] text-[#616161]">{t(uiLang, "modeReviewDesc")}</span></span>} onClick={() => { applyMode("review"); close(); }} />
                <MenuItem icon="immersive" label={<span><b>{t(uiLang, "modeView")}</b><br /><span className="text-[11px] text-[#616161]">{t(uiLang, "modeViewDesc")}</span></span>} onClick={() => { applyMode("view"); close(); }} />
              </div>
            )}
          </Pop>
          <Pop align="right" trigger={({ toggle }) => <button className="pill primary" onClick={toggle}><Icon name="share" size={14} color="#fff" />{t(uiLang, "share")}<Icon name="chevD" size={10} color="#fff" /></button>}>
            {(close) => (
              <div style={{ width: 238 }}>
                <MenuItem icon="exportDoc" label={t(uiLang, "downloadDocx")} onClick={() => { saveDocx(); close(); }} />
                <MenuItem icon="exportDoc" label={t(uiLang, "downloadHtml")} onClick={() => { saveHtml(); close(); }} />
                <MenuItem icon="copy" label={t(uiLang, "copyText")} onClick={() => { navigator.clipboard?.writeText(ed.getText()); toast(t(uiLang, "textCopied")); close(); }} />
                <MenuItem icon="print" label={t(uiLang, "printPdf")} onClick={() => { printDoc(); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </nav>

      {/* ===== ribbon ===== */}
      {!collapsed && (
        <section className="ribbon no-print" role="toolbar">
          {rbScroll.left && (
            <button className="rb-scroll-btn left" aria-label={tr(uiLang, "Прокрутить ленту влево")} onClick={() => ribbonBodyRef.current?.scrollBy({ left: -240, behavior: "smooth" })}>
              <Icon name="chevR" size={14} className="rot180" />
            </button>
          )}
          <div className="ribbon-body" ref={ribbonBodyRef} onScroll={syncRbScroll}>{tab !== "Файл" && <Ribbon tab={tab} c={ctx} />}</div>
          {rbScroll.right && (
            <button className="rb-scroll-btn right" aria-label={tr(uiLang, "Прокрутить ленту вправо")} onClick={() => ribbonBodyRef.current?.scrollBy({ left: 240, behavior: "smooth" })}>
              <Icon name="chevR" size={14} />
            </button>
          )}
          <button className="ribbon-collapse" onClick={() => setCollapsed(true)} title={t(uiLang, "collapseRibbon")}><Icon name="chevD" size={12} /></button>
        </section>
      )}
      {collapsed && <button className="ribbon-expand no-print" onClick={() => setCollapsed(false)} title={t(uiLang, "expandRibbon")}><Icon name="chevU" size={12} /></button>}

      {/* ===== body ===== */}
      <div className="body">
        {leftPane && (
          <aside className="pane pane-left no-print">
            <div className="pane-head"><b>{leftPane === "nav" ? t(uiLang, "navigation") : t(uiLang, "findReplace")}</b><button className="x" onClick={() => setLeftPane(null)}><Icon name="close" size={14} /></button></div>
            {leftPane === "nav" ? (
              <div className="pane-body" style={{ display: "flex", flexDirection: "column" }}>
                <div className="nav-tabs">
                  <button type="button" className={navSubTab === "headings" ? "active" : ""} onClick={() => setNavSubTab("headings")}>{t(uiLang, "navHeadings")}</button>
                  <button type="button" className={navSubTab === "pages" ? "active" : ""} onClick={() => setNavSubTab("pages")}>{t(uiLang, "navPages")}</button>
                  <button type="button" className={navSubTab === "results" ? "active" : ""} onClick={() => setNavSubTab("results")}>{t(uiLang, "navResults")}</button>
                </div>
                {navSubTab === "headings" && (
                  <div style={{ flex: 1, overflowY: "auto" }}>
                    {headings.length ? headings.map((h, i) => (
                      <button key={i} className="nav-item" style={{ paddingLeft: 8 + (Number(h.tagName[1]) - 1) * 14 }} onClick={() => h.scrollIntoView({ block: "start", behavior: "smooth" })}>{h.textContent || "(…)"}</button>
                    )) : <p className="text-[12px] text-[#616161] p-2">{t(uiLang, "navEmptyHeadings")}</p>}
                  </div>
                )}
                {navSubTab === "pages" && (
                  <div style={{ flex: 1, overflowY: "auto", padding: 8, display: "flex", flexDirection: "column", gap: 8 }}>
                    {Array.from({ length: pages }, (_, pi) => (
                      <button
                        key={pi}
                        type="button"
                        className={"nav-page-card" + (pageNum === pi + 1 ? " active" : "")}
                        onClick={() => {
                          if (canvasRef.current) canvasRef.current.scrollTo({ top: pi * pageDims.h * zoomF, behavior: "smooth" });
                        }}
                      >
                        <div className="nav-page-thumb">{t(uiLang, "pageShort")} {pi + 1}</div>
                        <span className="text-[11px] text-[#616161]">{t(uiLang, "pageWord")} {pi + 1}</span>
                      </button>
                    ))}
                  </div>
                )}
                {navSubTab === "results" && (
                  <div style={{ flex: 1, overflowY: "auto", padding: 8 }}>
                    <input className="inp" placeholder={t(uiLang, "navSearchPh")} value={navQuery} onChange={(e) => setNavQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && navQuery && ed.findNext(navQuery, false, e.shiftKey)} />
                    {navQuery.trim() ? (() => {
                      const txt = ed.ref.current?.textContent || "";
                      const q = navQuery.toLowerCase();
                      const low = txt.toLowerCase();
                      const hits: string[] = [];
                      let pos = 0;
                      while (hits.length < 30 && (pos = low.indexOf(q, pos)) !== -1) {
                        const s = Math.max(0, pos - 24);
                        const e2 = Math.min(txt.length, pos + q.length + 28);
                        hits.push((s > 0 ? "…" : "") + txt.slice(s, e2).replace(/\s+/g, " ") + (e2 < txt.length ? "…" : ""));
                        pos += q.length;
                      }
                      return (
                        <div className="mt-2 flex flex-col gap-1">
                          <div className="text-[11px] text-[#616161]">{t(uiLang, "foundCount")}: {ed.countMatches(navQuery, false)}</div>
                          {hits.map((sn, idx) => (
                            <button key={idx} type="button" className="nav-item" style={{ fontSize: 11, textAlign: "left" }} onClick={() => ed.findNext(navQuery, false)}>{sn}</button>
                          ))}
                        </div>
                      );
                    })() : <p className="text-[12px] text-[#616161] mt-2">{t(uiLang, "navEmptyResults")}</p>}
                  </div>
                )}
              </div>
            ) : (
              <FindPane ed={ed} replaceMode={replaceMode} setReplaceMode={setReplaceMode} toast={toast} />
            )}
          </aside>
        )}
        <button className="nav-toggle no-print" onClick={() => setLeftPane(leftPane === "nav" ? null : "nav")} title={tr(uiLang, "Навигация по документу")}><Icon name="sidebarLeft" size={18} color="#242424" /></button>

        <div className={`canvas${view.viewMode && view.viewMode !== "print" ? ` view-${view.viewMode}` : ""}`} ref={canvasRef} onScroll={() => { force((n) => n + 1); setMini(null); }}>
          {view.ruler && <Ruler c={ctx} width={pageDims.w * zoomF} hasVRuler={!!view.vRuler} />}
          {mailPreview && (() => {
            const inc = mailDs.records.filter((r) => r.selected);
            const rec = inc[Math.min(mailIndex, Math.max(0, inc.length - 1))];
            return (
              <div className="no-print" style={{ flex: "none", margin: "0 0 8px", padding: "5px 12px", width: pageDims.w * zoomF, maxWidth: "100%", boxSizing: "border-box", background: "#eef5fc", border: "1px solid #b8d3ea", borderRadius: 4, fontSize: 12, color: "var(--ink)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <span>{rec ? tr(uiLang, `Предпросмотр слияния — запись ${Math.min(mailIndex + 1, inc.length)} из ${inc.length}`) : tr(uiLang, "Предпросмотр слияния: нет подключённых получателей")}</span>
                <button type="button" className="aw-chip" onClick={() => setMailPreview(false)}>{tr(uiLang, "Закрыть предпросмотр")}</button>
              </div>
            );
          })()}
          <div className="canvas-row">
          {view.vRuler && <VerticalRuler c={ctx} height={pages * pageDims.h * zoomF} />}
          <div ref={pageOuterRef} className="page-outer" style={{ width: pageDims.w * zoomF, height: pages * pageDims.h * zoomF }}>
            <div className="page-scale" style={{ width: pageDims.w, transform: `scale(${zoomF})` }}>
              <div
                ref={pageRef}
                className={"page" + (page.borders && !page.pageBorderCfg ? " bordered" : "") + (view.gridlines ? " gridlines" : "")}
                style={{
                  width: pageDims.w,
                  minHeight: pages * pageDims.h,
                  background: pageBgCss(page),
                }}
                onMouseDown={onSheetMouseDown}
              >
                {page.pageBorderCfg && Array.from({ length: pages }, (_, bk) => {
                  if (page.pageBorderCfg!.firstOnly && bk > 0) return null;
                  const spPx = Math.max(0, Math.round((page.pageBorderCfg!.spacePt ?? 24) * (96 / 72)));
                  return (
                    <div
                      key={`pb-${bk}`}
                      className="page-bdr-ov"
                      aria-hidden
                      style={{
                        position: "absolute",
                        top: bk * pageDims.h + spPx,
                        left: spPx,
                        width: Math.max(0, pageDims.w - spPx * 2),
                        height: Math.max(0, pageDims.h - spPx * 2),
                        borderTop: pageBorderSideCss(page.pageBorderCfg!, "t"),
                        borderRight: pageBorderSideCss(page.pageBorderCfg!, "r"),
                        borderBottom: pageBorderSideCss(page.pageBorderCfg!, "b"),
                        borderLeft: pageBorderSideCss(page.pageBorderCfg!, "l"),
                        boxSizing: "border-box",
                        pointerEvents: "none",
                        zIndex: 2,
                      }}
                    />
                  );
                })}
                {page.watermark && page.watermark.kind !== "none" && Array.from({ length: pages }, (_, wk) => (
                  <div
                    key={`wm-${wk}`}
                    data-wm="1"
                    aria-hidden
                    style={{
                      position: "absolute",
                      top: wk * pageDims.h,
                      left: 0,
                      width: pageDims.w,
                      height: pageDims.h,
                      display: "grid",
                      placeItems: "center",
                      pointerEvents: "none",
                      overflow: "hidden",
                      zIndex: 0,
                    }}
                  >
                    {page.watermark?.kind === "text" ? (
                      <span
                        style={{
                          fontSize: `${page.watermark.sizePt ?? 72}pt`,
                          fontWeight: 700,
                          color: page.watermark.color ?? "#a0a0a0",
                          opacity: page.watermark.opacity ?? 0.3,
                          transform: page.watermark.diagonal !== false ? "rotate(-35deg)" : "none",
                          whiteSpace: "nowrap",
                          userSelect: "none",
                        }}
                      >
                        {page.watermark.text}
                      </span>
                    ) : page.watermark?.image ? (
                      <img src={page.watermark.image} alt="" style={{ maxWidth: "70%", maxHeight: "70%", opacity: page.watermark.opacity ?? 0.3, userSelect: "none" }} />
                    ) : null}
                  </div>
                ))}
                <FormattingMarks editorRef={ed.ref} pageRef={pageRef} active={view.marks} zoom={zoomF} version={ed.version} />
                <div ref={innerRef} className="page-inner" style={{ position: "relative", zIndex: 1, padding: `${m.t * CM}px ${m.r * CM}px ${m.b * CM}px ${(m.l + (page.gutter ?? 0)) * CM}px` }}>
                  {mailPreview && (() => {
                    const inc = mailDs.records.filter((r) => r.selected);
                    const rec = inc[Math.min(mailIndex, Math.max(0, inc.length - 1))];
                    if (!rec) return null;
                    return (
                      <div
                        className="editor"
                        dir={docLang.startsWith("ar") ? "rtl" : "ltr"}
                        style={{
                          position: "absolute",
                          inset: 0,
                          padding: `${m.t * CM}px ${m.r * CM}px ${m.b * CM}px ${(m.l + (page.gutter ?? 0)) * CM}px`,
                          background: "transparent",
                          zIndex: 5,
                          pointerEvents: "auto",
                        }}
                        dangerouslySetInnerHTML={{ __html: sanitizeInternal(renderMergeHtml(ed.ref.current?.innerHTML || "", mailDs, rec)) }}
                      />
                    );
                  })()}
                  <div
                    ref={ed.ref}
                    className={`editor ${page.lineNumbers ? "ln" : ""} ${view.marks ? "marks" : ""} mk-${markup}${designMode ? " design-mode" : ""}`}
                    style={{
                      columnCount: page.columns,
                      columnGap: `${page.colSpacingCm ?? 1}cm`,
                      columnRule: page.colSep && page.columns > 1 ? "1px solid #cbd5e1" : undefined,
                      hyphens: page.hyphens === "auto" ? "auto" : "none",
                      visibility: mailPreview && mailDs.records.some((r) => r.selected) ? "hidden" : undefined,
                    }}
                    contentEditable={mode !== "view" && !protection.readOnly && protection.restrictMode !== "readonly" && protection.restrictMode !== "comments"}
                    suppressContentEditableWarning
                    spellCheck={spell}
                    onClick={onEditorClick}
                    onDoubleClick={(e) => { const ch = (e.target as HTMLElement).closest<HTMLElement>(".aw-chart"); if (ch) { e.preventDefault(); setChartModal({ el: ch }); return; } const mt = (e.target as HTMLElement).closest<HTMLElement>(".aw-math"); if (mt) { e.preventDefault(); openEquation(mt); return; } const g = (e.target as HTMLElement).closest("[data-nid]"); if (g && sa.el) window.dispatchEvent(new CustomEvent("sa-edit", { detail: g.getAttribute("data-nid") })); }}
                    onMouseDown={() => { setMini(null); setMenu(null); }}
                    onMouseUp={(e) => { if (e.button !== 0) return; setTimeout(() => { const s = window.getSelection(); const r = ed.ref.current; if (s && r && !s.isCollapsed && s.rangeCount && r.contains(s.anchorNode) && s.toString().trim() && !(s.anchorNode as HTMLElement).closest?.(".smartart")) { const b = s.getRangeAt(0).getBoundingClientRect(); const y = b.top >= 92 ? b.top - 84 : Math.min(window.innerHeight - 84, b.bottom + 8); setMini({ x: b.left, y }); } }, 15); }}
                    onKeyUp={() => undefined}
                    data-placeholder={ed.empty ? tr(uiLang, "Начните вводить текст…") : ""}
                    lang={docLang.slice(0, 2)}
                    dir={docLang.startsWith("ar") ? "rtl" : "ltr"}
                  />
                </div>
                {(hf.header || (page.titlePg && hf.firstHeader)) && <div className="hf-print hf-print-h" dangerouslySetInnerHTML={{ __html: fillPage(hf.header || hf.firstHeader || "", 0) }} />}
                {(hf.footer || (page.titlePg && hf.firstFooter)) && <div className="hf-print hf-print-f" dangerouslySetInnerHTML={{ __html: fillPage(hf.footer || hf.firstFooter || "", 0) }} />}
                {Array.from({ length: pages }, (_, k) => {
                  const slot = hfForPage(hf, page, k + 1, k + 1);
                  const editKeyH = slot.slot === "first" ? "firstHeader" : slot.slot === "even" ? "evenHeader" : "header";
                  const editKeyF = slot.slot === "first" ? "firstFooter" : slot.slot === "even" ? "evenFooter" : "footer";
                  const lblH = tr(uiLang, slot.slot === "first" ? "Верхний колонтитул (1-я стр.)" : slot.slot === "even" ? "Верхний колонтитул (чётная стр.)" : "Верхний колонтитул");
                  const lblF = tr(uiLang, slot.slot === "first" ? "Нижний колонтитул (1-я стр.)" : slot.slot === "even" ? "Нижний колонтитул (чётная стр.)" : "Нижний колонтитул");
                  const editableSlot = (slot.slot === "first" && k === 0) || (slot.slot === "even" && k === 1) || (slot.slot === "default" && (k === 0 || (page.titlePg && k === 1)));
                  return (
                    <div key={k} className="no-print">
                      {k > 0 && <div className="page-sep no-print" style={{ top: k * pageDims.h }}><span>{t(uiLang, "pageWord")} {k + 1}</span></div>}
                      {(slot.header || view.headers) && (
                        <div className={"hf hf-h" + (view.headers ? " show" : "")} style={{ top: k * pageDims.h + 40, left: (m.l + (page.gutter ?? 0)) * CM, right: m.r * CM }}>
                          {editableSlot && view.headers ? (
                            <div className="hf-edit" data-hf={editKeyH} data-ph={lblH} contentEditable suppressContentEditableWarning onFocus={() => { lastHfKeyRef.current = editKeyH; }} onBlur={(e) => setHF({ [editKeyH]: e.currentTarget.innerHTML })} dangerouslySetInnerHTML={{ __html: slot.header }} />
                          ) : (
                            <div dangerouslySetInnerHTML={{ __html: fillPage(slot.header, k) }} />
                          )}
                        </div>
                      )}
                      {(slot.footer || view.headers) && (
                        <div className={"hf hf-f" + (view.headers ? " show" : "")} style={{ top: (k + 1) * pageDims.h - 40 - 28, left: (m.l + (page.gutter ?? 0)) * CM, right: m.r * CM }}>
                          {editableSlot && view.headers ? (
                            <div className="hf-edit" data-hf={editKeyF} data-ph={lblF} contentEditable suppressContentEditableWarning onFocus={() => { lastHfKeyRef.current = editKeyF; }} onBlur={(e) => setHF({ [editKeyF]: e.currentTarget.innerHTML })} dangerouslySetInnerHTML={{ __html: slot.footer }} />
                          ) : (
                            <div dangerouslySetInnerHTML={{ __html: fillPage(slot.footer, k) }} />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          </div>
        </div>

        {view.comments && (
          <aside className="pane pane-right no-print">
            <div className="pane-head"><b>{t(uiLang, "comments")}</b><button className="x" onClick={() => toggleView("comments")}><Icon name="close" size={14} /></button></div>
            <div className="pane-body">
              {!comments.length && <p className="text-[12px] text-[#616161] p-2">{tr(uiLang, "Нет примечаний. Выделите текст и нажмите «Создать примечание».")}</p>}
              {comments.map((c) => (
                <div key={c.id} className={"cm-card" + (activeComment === c.id ? " active" : "") + (c.resolved ? " resolved" : "")} onClick={() => gotoComment(c.id)}>
                  <div className="cm-head">
                    <span className="cm-av">{c.initials || c.author.slice(0, 2).toUpperCase()}</span>
                    <div>
                      <b>{c.author}</b>
                      <div className="cm-time">{c.time}</div>
                    </div>
                  </div>
                  {c.assignee && <div className="text-[11px] text-[#0f6cbd] mt-1">{tr(uiLang, `Назначено: @${c.assignee}`)}</div>}
                  <div className="cm-quote">«{c.quote}»</div>
                  <div className="cm-text">{c.text}</div>
                  {c.replies.map((r, i) => <div key={i} className="cm-reply"><b>{r.author || wordOptions.general.userName || tr(uiLang, "Вы")}:</b> {r.text}</div>)}
                  <div className="flex items-center gap-1 mt-1" onClick={(e) => e.stopPropagation()}>
                    {["👍", "✅", "❓"].map((em) => (
                      <button
                        key={em}
                        type="button"
                        className={"aw-chip" + (c.reactions?.[em] ? " is-active" : "")}
                        style={{ padding: "1px 6px", fontSize: 11 }}
                        onClick={() => setComments((l) => l.map((x) => (x.id === c.id ? { ...x, reactions: { ...(x.reactions ?? {}), [em]: ((x.reactions ?? {})[em] ?? 0) + 1 } } : x)))}
                      >
                        {em}{c.reactions?.[em] ? ` ${c.reactions[em]}` : ""}
                      </button>
                    ))}
                  </div>
                  <div className="cm-actions">
                    <button onClick={(e) => { e.stopPropagation(); ask("Ответ", [{ key: "t", label: "Ваш ответ (поддерживаются @упоминания)", type: "textarea" }], "Ответить").then((r) => r?.t && setComments((l) => l.map((x) => (x.id === c.id ? { ...x, replies: [...x.replies, { text: r.t, time: replyNow(), author: wordOptions.general.userName || tr(uiLang, "Автор") }] } : x)))); }}>{tr(uiLang, "Ответить")}</button>
                    <button onClick={(e) => { e.stopPropagation(); ask("Назначить примечание", [{ key: "u", label: "Имя или @упоминание", value: c.assignee || "" }], "Назначить").then((r) => r && setComments((l) => l.map((x) => (x.id === c.id ? { ...x, assignee: r.u.replace(/^@/, "").trim() || undefined } : x)))); }}>@</button>
                    <button onClick={(e) => { e.stopPropagation(); setComments((l) => l.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x))); }}>{tr(uiLang, c.resolved ? "Открыть" : "Решить")}</button>
                    <button onClick={(e) => { e.stopPropagation(); deleteComment(c.id); }}>{tr(uiLang, "Удалить")}</button>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
        {reviewPane && <ReviewPane c={ctx} onClose={() => setReviewPane(false)} />}
        {editorPane && <EditorProofPane c={ctx} onClose={() => setEditorPane(false)} />}
        {xmlPane && <XmlMappingPane c={ctx} onClose={() => setXmlPane(false)} />}
        {stylesPane && (
          <StylesPane
            ctx={ctx}
            onClose={() => setStylesPane(false)}
            onEditStyle={(st) => setStyleModal({ editing: st })}
            onOpenOrganizer={() => setOrganizerOpen(true)}
          />
        )}
        {clipboardPane && <ClipboardPane c={ctx} onClose={() => setClipboardPane(false)} />}
        {selectionPane && <SelectionPane c={ctx} onClose={() => setSelectionPane(false)} />}
        <FormatPane c={ctx} />
      </div>
      {(protection.protectedView || protection.finalized || (protection.readOnly && !protection.protectedView) || (protection.restrictMode && protection.restrictMode !== "none")) && (
        <div className="no-print" style={{ position: "fixed", bottom: 32, left: "50%", transform: "translateX(-50%)", zIndex: 900, background: protection.protectedView ? "#fff4ce" : "#f0f6fc", border: `1px solid ${protection.protectedView ? "#d97706" : "var(--accent)"}`, borderRadius: 6, padding: "6px 14px", fontSize: 12, display: "flex", alignItems: "center", gap: 10, boxShadow: "0 2px 10px rgba(0,0,0,0.12)" }}>
          <span>{protection.protectedView ? tr(uiLang, `Защищённый просмотр: ${protection.protectedReason || "внешний файл"}`) : protection.finalized ? tr(uiLang, "Документ помечен как окончательный (только чтение).") : protection.restrictMode && protection.restrictMode !== "none" ? tr(uiLang, `Ограничение редактирования: ${protection.restrictMode === "readonly" ? "только чтение" : protection.restrictMode === "comments" ? "только примечания" : protection.restrictMode === "forms" ? "заполнение форм" : "отслеживание изменений"}.`) : tr(uiLang, "Документ открыт только для чтения.")}</span>
          {!protection.editPasswordHash && (
            <button className="btn primary" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => setProtection({ readOnly: false, finalized: false, protectedView: false, restrictMode: "none" })}>{tr(uiLang, "Разрешить редактирование")}</button>
          )}
        </div>
      )}
      {openDocs.length > 1 && (
        <div className="no-print" style={{ position: "fixed", bottom: 30, left: 10, zIndex: 800, display: "flex", gap: 4, background: "rgba(255,255,255,0.96)", padding: "3px 6px", borderRadius: 6, border: "1px solid var(--line)", boxShadow: "0 2px 8px rgba(0,0,0,0.08)", fontSize: 11.5 }}>
          {openDocs.map((d) => (
            <span key={d.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "1px 6px", borderRadius: 3, background: d.id === docId.current ? "var(--accent)" : "#eef0f3", color: d.id === docId.current ? "#fff" : "#242424", cursor: "pointer" }} onClick={() => switchToDocTab(d.id)}>
              <span>{d.title}</span>
              <button type="button" style={{ border: "none", background: "transparent", color: "inherit", cursor: "pointer", padding: 0 }} onClick={(e) => { e.stopPropagation(); closeDocTab(d.id); }}>×</button>
            </span>
          ))}
        </div>
      )}
      {(splitView || (compareView && openDocs.length > 1)) && (
        <div className="no-print" ref={compareScrollRef} style={{ position: "fixed", right: 12, bottom: 42, width: "min(440px, 42vw)", height: "38vh", background: "#fff", border: "1px solid var(--accent)", borderRadius: 6, boxShadow: "0 4px 18px rgba(0,0,0,0.16)", zIndex: 850, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ background: "var(--accent)", color: "#fff", padding: "4px 10px", fontSize: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{compareView && openDocs.length > 1 ? tr(uiLang, `Сравнение: ${(openDocs.find((d) => d.id !== docId.current) ?? openDocs[0]).title}`) : tr(uiLang, "Разделённое окно")}</span>
            <button type="button" style={{ border: "none", background: "transparent", color: "#fff", cursor: "pointer" }} onClick={() => { setSplitView(false); setCompareView(false); }}>×</button>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 14, fontSize: 12 }} onScroll={(e) => { if (syncScroll && canvasRef.current) canvasRef.current.scrollTop = e.currentTarget.scrollTop; }} dangerouslySetInnerHTML={{ __html: compareView && openDocs.length > 1 ? (openDocs.find((d) => d.id !== docId.current) ?? openDocs[0]).html : (ed.ref.current?.innerHTML || "") }} />
        </div>
      )}

      {/* ===== status bar ===== */}
      <footer className="statusbar no-print">
        <div className="sb-left">
          {wordOptions.statusBar?.showPage !== false && (
            <span style={{ cursor: "pointer" }} onClick={() => setGoToModalOpen(true)} title="Ctrl+G">
              {t(uiLang, "pageWord")} {pageNum} {t(uiLang, "ofWord")} {pages} · {t(uiLang, "sectionWord")} {caretLoc.sectionIndex + 1} · {t(uiLang, "lineWord")} {caretLoc.lineNumber}
            </span>
          )}
          {wordOptions.statusBar?.showWords !== false && <span>{t(uiLang, "wordsLabel")}: {ed.stats.words}</span>}
          {wordOptions.statusBar?.showChars && <span>{t(uiLang, "charsLabel")}: {ed.stats.chars}</span>}
          {wordOptions.statusBar?.showLines && <span>{t(uiLang, "parasLabel")}: {ed.stats.paras}</span>}
          {wordOptions.statusBar?.showLang !== false && (
            <span style={{ cursor: "pointer" }} onClick={() => setBackstageTab("options")} title={t(uiLang, "uiLanguage")}>
              {langLabel}
            </span>
          )}
          {wordOptions.statusBar?.showSpell !== false && <span>{spell ? t(uiLang, "spellOn") : t(uiLang, "spellOff")}</span>}
          {wordOptions.statusBar?.showReadability && <span>{t(uiLang, "readability")}: {ed.stats.words ? Math.max(10, Math.min(100, Math.round(100 - ed.stats.charsNoSpace / Math.max(1, ed.stats.words) * 6))) : 100}%</span>}
          <Pop trigger={({ toggle }) => <button type="button" className="sb-btn" title={t(uiLang, "sbCustomize")} onClick={toggle} style={{ padding: "0 4px", fontSize: 11 }}>⋯</button>}>
            {() => {
              const sb = wordOptions.statusBar ?? { showPage: true, showWords: true, showChars: false, showLines: false, showLang: true, showSpell: true, showViewMode: true, showReadability: false };
              const flip = (k: keyof typeof sb) => {
                const next = { ...wordOptions, statusBar: { ...sb, [k]: !sb[k] } };
                optionsStore.save(next);
                setWordOptions(next);
              };
              return (
                <div style={{ width: 238 }}>
                  <div className="menu-head">{t(uiLang, "statusBarMenu")}</div>
                  <MenuItem label={t(uiLang, "sbPage")} checked={sb.showPage} onClick={() => flip("showPage")} />
                  <MenuItem label={t(uiLang, "sbWords")} checked={sb.showWords} onClick={() => flip("showWords")} />
                  <MenuItem label={t(uiLang, "sbChars")} checked={sb.showChars} onClick={() => flip("showChars")} />
                  <MenuItem label={t(uiLang, "sbParas")} checked={sb.showLines} onClick={() => flip("showLines")} />
                  <MenuItem label={t(uiLang, "sbLang")} checked={sb.showLang} onClick={() => flip("showLang")} />
                  <MenuItem label={t(uiLang, "sbSpell")} checked={sb.showSpell} onClick={() => flip("showSpell")} />
                  <MenuItem label={t(uiLang, "sbReadability")} checked={sb.showReadability} onClick={() => flip("showReadability")} />
                  <MenuItem label={t(uiLang, "sbViewMode")} checked={sb.showViewMode} onClick={() => flip("showViewMode")} />
                </div>
              );
            }}
          </Pop>
        </div>
        <div className="flex-1" />
        <div className="sb-right">
          {wordOptions.statusBar?.showViewMode !== false && (
            <span className="sb-view" role="img" aria-label={t(uiLang, "rbViews")} title={`${view.viewMode ?? "print"}`}><Icon name="page" size={16} color="#242424" /></span>
          )}
          <button className="sb-btn" onClick={() => setZoom(Math.max(10, zoom - 10))} title={t(uiLang, "zoomOut")}><Icon name="minus" size={18} color="#424242" /></button>
          <input type="range" className="sb-slider" min={10} max={400} value={zoom} onChange={(e) => setZoom(+e.target.value)} style={{ ["--p" as string]: `${((zoom - 10) / 390) * 100}%` }} />
          <button className="sb-btn" onClick={() => setZoom(Math.min(400, zoom + 10))} title={t(uiLang, "zoomIn")}><Icon name="plus" size={18} color="#424242" /></button>
          <button className="sb-zoom" onClick={() => setZoomOpen(true)} title={t(uiLang, "rbZoom")}>{zoom}%</button>
          <button className="sb-fit" onClick={fitWidth}><Icon name="fitWidth" size={16} color="#424242" />{t(uiLang, "fitWidth")}</button>
          <button className="sb-feedback" onClick={() => ask(t(uiLang, "localFeedback"), [{ key: "t", label: t(uiLang, "localFeedback"), type: "textarea" }], t(uiLang, "bsSaveBtn")).then((r) => r?.t && toast(saveFeedbackLocally(r.t)))}>{t(uiLang, "localFeedback")}</button>
        </div>
      </footer>

      {/* ===== dictation pill ===== */}
      {dict.state !== "ready" && (
        <div className={"dict-pill no-print " + dict.state}>
          <span className={"mic-dot" + (dict.state === "listening" ? " pulse" : "")}><Icon name="mic" size={16} color="#fff" /></span>
          <div className="dict-txt">
            <b>{dictStateLabel(uiLang, dict.state)}</b> · {langLabel} · <span className="text-[11px] text-[#616161]">{t(uiLang, "dictNetNote")}</span>
            <div className="dict-int">{dict.state === "error" ? dict.error : dict.interim || (dict.state === "listening" ? t(uiLang, "dictSpeak") : "")}</div>
          </div>
          {dict.state !== "error" && <button onClick={dict.pause}>{dict.state === "paused" ? t(uiLang, "dictResume") : t(uiLang, "dictPause")}</button>}
          <button onClick={dict.toggle}>{dict.state === "error" ? t(uiLang, "dictClose") : t(uiLang, "dictStop")}</button>
        </div>
      )}

      <CtxMenuHost c={ctx} menu={menu} close={closeMenu} />
      {ed.pasteOptions && (
        <PasteOptionsPopover
          uiLang={uiLang}
          opts={ed.pasteOptions}
          prefs={ed.pastePrefs}
          onApply={(m) => ed.applyPasteMode(m)}
          onSetDefault={(m) => ed.setPastePrefs(ed.pasteOptions?.internal ? { withinDoc: m } : { fromOtherApps: m })}
          onDismiss={ed.dismissPasteOptions}
        />
      )}
      {mini && !menu && <div className="ctx-layer no-print"><MiniToolbar c={ctx} x={mini.x} y={mini.y} /></div>}
      <SADialog c={ctx} />
      <TextPane c={ctx} />
      <SAOverlays c={ctx} />
      <TableTools editorRef={ed.ref} ed={ed} zoom={zoom} disabled={mode === "view"} selectedTable={selTable} onSelectTable={setSelTable} />
      <ShapeOverlay sh={sh} />
      {eqState && (
        <EquationDialog init={{ src: eqState.src, fmt: eqState.fmt, display: eqState.display, editing: !!eqState.el }} onCancel={() => setEqState(null)}
          onOk={(src, fmt, display) => {
            const st = eqState; setEqState(null);
            if (st.el && st.el.isConnected) { updateEq(st.el, src, fmt, display); ed.bump(); }
            else { ed.restore(); ed.insertHTML(eqSpan(src, fmt, display) + "&nbsp;"); }
          }} />
      )}
      {selImg && selImg.isConnected && !sa.el && <Handles el={selImg} zoom={zoom} root={ed.ref.current} lock onResize={(w, h) => { selImg.style.width = Math.round(w) + "px"; selImg.style.height = Math.round(h) + "px"; selImg.style.maxWidth = "none"; ed.bump(); }} />}
      {selBox && selBox.isConnected && !sa.el && !selImg && <Handles el={selBox} zoom={zoom} root={ed.ref.current} onResize={(w, h) => { selBox.style.width = Math.round(w) + "px"; selBox.style.minHeight = Math.round(h) + "px"; ed.bump(); }} />}
      {toastMsg && <div className="toast no-print">{toastMsg}</div>}

      {/* ===== immersive reader ===== */}
      {view.immersive && <Immersive uiLang={uiLang} docLang={wordOptions.language.docLang} html={ed.getHTML()} close={() => toggleView("immersive")} />}

      {/* ===== ask modal ===== */}
      {askState && (
        <div className="modal-back" onMouseDown={(e) => e.stopPropagation()}>
          <form className={"modal" + (askState.fields.some((f) => f.cols === 2) ? " dlg-2col" : "")} role="dialog" aria-modal="true" aria-label={askState.title}
            onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); askState.resolve(null); setAskState(null); } }}
            onSubmit={(e) => { e.preventDefault(); askState.resolve(askState.values); setAskState(null); }}>
            <div className="modal-h">{askState.title}</div>
            <div className={"modal-b" + (askState.fields.some((f) => f.cols === 2) ? " cols2" : "")}>
              {askState.fields.map((f, i) => f.type === "group" ? (
                <div key={f.key} className="field-group">{f.label}</div>
              ) : (
                <label key={f.key} className={"field" + (f.type === "check" ? " check" : "") + (f.wide ? " wide" : "")}>
                  {f.type === "check" ? (
                    <><input type="checkbox" checked={!!askState.values[f.key]} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.checked ? "1" : "" } })} /><span>{f.label}</span></>
                  ) : (
                    <>
                      <span>{f.label}</span>
                      {f.type === "textarea" ? (
                        <textarea autoFocus={i === 0} rows={4} value={askState.values[f.key]} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.value } })} />
                      ) : f.type === "select" ? (
                        <select autoFocus={i === 0} value={askState.values[f.key]} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.value } })}>{f.options?.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
                      ) : f.type === "color" ? (
                        <span className="clr-row"><input type="color" value={askState.values[f.key] || "#000000"} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.value } })} /><button type="button" className="btn" onClick={() => setAskState({ ...askState, values: { ...askState.values, [f.key]: "" } })}>{tr(uiLang, "Нет")}</button><span className="clr-v">{askState.values[f.key] || tr(uiLang, "не задан")}</span></span>
                      ) : (
                        <span className={f.unit ? "inp-unit" : "inp-plain"}><input autoFocus={i === 0} type={f.type === "number" ? "number" : "text"} step={f.step ?? "any"} value={askState.values[f.key]} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.value } })} />{f.unit && <em>{f.unit}</em>}</span>
                      )}
                    </>
                  )}
                </label>
              ))}
            </div>
            <div className="modal-f">
              <button type="button" className="btn" onClick={() => { askState.resolve(null); setAskState(null); }}>{tr(uiLang, "Отмена")}</button>
              <button type="submit" className="btn primary">{askState.ok}</button>
            </div>
          </form>
        </div>
      )}
      {infoState && (
        <div className="modal-back" onMouseDown={(e) => e.stopPropagation()} onClick={() => setInfoState(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-h">{infoState.title}</div>
            <div className="modal-b text-[13px]">{infoState.body}</div>
            <div className="modal-f"><button className="btn primary" onClick={() => setInfoState(null)}>{tr(uiLang, "Закрыть")}</button></div>
          </div>
        </div>
      )}
      {/* ===== unsaved changes ===== */}
      {unsaved && (
        <div className="modal-back" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-label={tr(uiLang, "Несохранённые изменения")} style={{ width: 460 }} onKeyDown={(e) => { if (e.key === "Escape") unsaved.resolve("cancel"); }}>
            <div className="modal-h">AuraWord</div>
            <div className="modal-b"><p className="text-[14px]">{tr(uiLang, `Сохранить изменения в документе «${title}»?`)}</p><p className="text-[12px] text-[#616161] mt-2">{tr(uiLang, "Если не сохранить, изменения будут потеряны.")}</p></div>
            <div className="modal-f">
              <button className="btn primary" autoFocus onClick={() => unsaved.resolve("save")}>{tr(uiLang, "Сохранить")}</button>
              <button className="btn" onClick={() => unsaved.resolve("discard")}>{tr(uiLang, "Не сохранять")}</button>
              <button className="btn" onClick={() => unsaved.resolve("cancel")}>{tr(uiLang, "Отмена")}</button>
            </div>
          </div>
        </div>
      )}
      {/* ===== AutoRecover ===== */}
      {recoverList && recoverList.length > 0 && (
        <div className="modal-back" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={tr(uiLang, "Восстановление документов")} style={{ width: 560 }}>
            <div className="modal-h">{tr(uiLang, "Восстановление документов")}</div>
            <div className="modal-b" style={{ maxHeight: 340, overflowY: "auto" }}>
              <p className="text-[13px] mb-2">{tr(uiLang, "AuraWord был закрыт без сохранения. Найдены копии автовосстановления:")}</p>
              {recoverList.map((m) => (
                <div key={m.id} className="ver-row"><span title={m.path ?? ""}><b>{m.title}</b> · {new Date(m.saved_at * 1000).toLocaleString(docLang || uiLang)}{m.path ? " · " + m.path.split(/[\\/]/).pop() : ""}</span>
                  <span className="flex gap-2"><button className="btn" onClick={() => void restoreRecovery(m)}>{tr(uiLang, "Восстановить")}</button><button className="btn" onClick={() => void dropRecovery(m.id)}>{tr(uiLang, "Удалить")}</button></span></div>
              ))}
            </div>
            <div className="modal-f"><button className="btn" onClick={() => { recoverList.forEach((m) => void dropRecovery(m.id)); }}>{tr(uiLang, "Удалить все")}</button><button className="btn primary" onClick={() => setRecoverList(null)}>{tr(uiLang, "Решить позже")}</button></div>
          </div>
        </div>
      )}
      {versionsOpen && (
        <div className="modal-back" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal" style={{ width: 520 }}>
            <div className="modal-h">{tr(uiLang, `Журнал версий — ${title}`)}</div>
            <div className="modal-b" style={{ maxHeight: 320, overflowY: "auto" }}>
              {(() => {
                const key = historyKeyFor(docId.current, docPath);
                const list = versionStore.list(key);
                if (!list.length) return <p className="text-[13px] text-[#616161]">{tr(uiLang, "Для этого документа версий пока нет. Версия создаётся изолированно при каждом сохранении в DOCX.")}</p>;
                return list.map((v, i) => (
                  <div key={i} className="ver-row">
                    <span>{new Date(v.t).toLocaleString(docLang || uiLang)} · {t(uiLang, "wordsLabel")}: {v.words} · «{v.title}»</span>
                    <button className="btn" onClick={() => {
                      snapshot();
                      resetTo({
                        html: v.snap.html,
                        title: v.snap.title,
                        page: v.snap.page as Partial<PageSettings>,
                        hf: v.snap.hf,
                        props: v.snap.props,
                        comments: v.snap.comments as Comment[],
                        path: v.snap.path ?? docPath,
                        id: docId.current,
                        recovered: true,
                      });
                      setVersionsOpen(false);
                      toast("Полный снимок версии восстановлен");
                    }}>{tr(uiLang, "Восстановить")}</button>
                  </div>
                ));
              })()}
            </div>
            <div className="modal-f">
              <button className="btn" onClick={() => { versionStore.clear(historyKeyFor(docId.current, docPath)); setVersionsOpen(false); toast("История этого документа очищена"); }}>{tr(uiLang, "Очистить историю")}</button>
              <button className="btn primary" onClick={() => setVersionsOpen(false)}>{tr(uiLang, "Закрыть")}</button>
            </div>
          </div>
        </div>
      )}
      {fontModalOpen && <FontModal ctx={ctx} onClose={() => setFontModalOpen(false)} />}
      {symbolModal && <SymbolModal ctx={ctx} initialTab={symbolModal} onClose={() => setSymbolModal(null)} />}
      {paraModalOpen && <ParagraphModal ctx={ctx} onClose={() => setParaModalOpen(false)} onOpenBorders={() => setBordersModalOpen(true)} />}
      {bordersModalOpen && <BordersModal ctx={ctx} onClose={() => setBordersModalOpen(false)} />}
      {listModal && <ListModal ctx={ctx} initialTab={listModal} onClose={() => setListModal(null)} />}
      {dropCapModalOpen && <DropCapModal ctx={ctx} onClose={() => setDropCapModalOpen(false)} />}
      {styleModal && <StyleEditorModal ctx={ctx} editing={styleModal.editing} onClose={() => setStyleModal(null)} />}
      {organizerOpen && <StyleOrganizerModal ctx={ctx} onClose={() => setOrganizerOpen(false)} />}
      {autoCorrectOpen && <AutoCorrectModal ctx={ctx} onClose={() => setAutoCorrectOpen(false)} />}
      {columnsModalOpen && <ColumnsModal c={ctx} onClose={() => setColumnsModalOpen(false)} />}
      {pageSetupModalOpen && <PageSetupModal c={ctx} onClose={() => setPageSetupModalOpen(false)} />}
      {pageBgBorderModal && <PageBgBorderModal c={ctx} initialTab={pageBgBorderModal} onClose={() => setPageBgBorderModal(null)} />}
      {watermarkModalOpen && <WatermarkModal c={ctx} onClose={() => setWatermarkModalOpen(false)} />}
      {goToModalOpen && <GoToModal c={ctx} layout={layoutRef.current} onClose={() => setGoToModalOpen(false)} />}
      {pasteSpecialOpen && <PasteSpecialModal c={ctx} onClose={() => setPasteSpecialOpen(false)} />}
      {advFindModal && <AdvFindModal c={ctx} initialReplace={advFindModal.replace} onClose={() => setAdvFindModal(null)} />}
      {insertTableOpen && <InsertTableModal c={ctx} onClose={() => setInsertTableOpen(false)} />}
      {convertTblOpen && <ConvertTextTableModal c={ctx} onClose={() => setConvertTblOpen(false)} />}
      {tablePropsOpen && <TablePropsModal c={ctx} onClose={() => setTablePropsOpen(false)} />}
      {tableSortOpen && <TableSortModal c={ctx} onClose={() => setTableSortOpen(false)} />}
      {tableFormulaOpen && <TableFormulaModal c={ctx} onClose={() => setTableFormulaOpen(false)} />}
      {backstageTab && (
        <FileBackstageModal
          c={ctx}
          a={{
            tab: backstageTab,
            onClose: () => setBackstageTab(null),
            title,
            dirty: fileDirty,
            docPath,
            desktop: isDesktop(),
            recent: recents.list(),
            onRefreshRecent: () => setRecentTick((x) => x + 1),
            onOpenRecent: (p) => void openPath(p),
            onOpenFile: openFile,
            onOpenTemplateFile: openFile,
            onCreateFromTemplate: createFromTemplate,
            onSaveDocx: saveDocx,
            onSaveAsDocx: saveAs,
            onSaveCopy: saveCopy,
            onExportFormat: exportFormatNow,
            onSaveEncrypted: saveEncryptedNow,
            onPrint: printDoc,
            onRecovery: openRecovery,
            onVersions: () => setVersionsOpen(true),
            onStats: () => statsInfo(ctx),
            props,
            onUpdateProps: (next) => setProps(next),
            protection,
            onUpdateProtection: setProtection,
            options: wordOptions,
            onUpdateOptions: (next) => { optionsStore.save(next); setWordOptions(next); setSpell(next.proofing.spellCheck); },
            docxMode,
            onSetDocxMode: (md) => { setDocxMode(md); toast("Режим DOCX SmartArt: " + md); },
            currentPage: pageNum,
            allTabs: TABS,
          }}
        />
      )}
      {imageFormatOpen && <ImageFormatModal c={ctx} img={selImg} onClose={() => setImageFormatOpen(false)} />}
      {chartModal && <ChartModal c={ctx} editEl={chartModal.el} onClose={() => setChartModal(null)} />}
      {inkModalOpen && <InkCanvasModal c={ctx} onClose={() => setInkModalOpen(false)} />}
      {iconsModalOpen && <IconsGalleryModal c={ctx} onClose={() => setIconsModalOpen(false)} />}
      {tocOptionsOpen && <TocOptionsModal c={ctx} onClose={() => setTocOptionsOpen(false)} />}
      {crossRefOpen && <CrossRefModal c={ctx} onClose={() => setCrossRefOpen(false)} />}
      {captionOpen && <CaptionModal c={ctx} onClose={() => setCaptionOpen(false)} />}
      {sourceMgrOpen && <SourceManagerModal c={ctx} citeStyle={citeStyle} setCiteStyle={setCiteStyle} onClose={() => setSourceMgrOpen(false)} />}
      {insertFieldOpen && <InsertFieldModal c={ctx} onUpdateAll={updateAllFieldsNow} onClose={() => setInsertFieldOpen(false)} />}
      {indexEntryOpen && <IndexEntryModal c={ctx} onClose={() => setIndexEntryOpen(false)} />}
      {toaOpen && <ToaModal c={ctx} onClose={() => setToaOpen(false)} />}
      {footnoteOptsOpen && <FootnoteOptionsModal c={ctx} opts={noteOpts} setOpts={setNoteOpts} onClose={() => setFootnoteOptsOpen(false)} />}
      {bookmarksOpen && <BookmarksModal c={ctx} onClose={() => setBookmarksOpen(false)} />}
      {readAloud && <ReadAloudBar text={ed.getText()} onClose={() => setReadAloud(false)} />}
      {compareOpen && <CompareModal c={ctx} onClose={() => setCompareOpen(false)} />}
      {lockTrackOpen && <LockTrackingModal c={ctx} protection={protection} setProtection={setProtection} onClose={() => setLockTrackOpen(false)} />}
      {restrictOpen && <RestrictEditingModal c={ctx} protection={protection} setProtection={setProtection} onClose={() => setRestrictOpen(false)} />}
      {thesaurusOpen && <ThesaurusModal c={ctx} onClose={() => setThesaurusOpen(false)} />}
      {a11yOpen && <AccessibilityModal c={ctx} onClose={() => setA11yOpen(false)} />}
      {mailRecipOpen && <MailRecipientsModal c={ctx} ds={mailDs} setDs={setMailDs} onClose={() => setMailRecipOpen(false)} />}
      {mailRulesOpen && <MailRulesModal c={ctx} ds={mailDs} onClose={() => setMailRulesOpen(false)} />}
      {mailFinishOpen && <MailFinishModal c={ctx} ds={mailDs} onClose={() => setMailFinishOpen(false)} />}
      {envelopesTab && <EnvelopesLabelsModal c={ctx} initialTab={envelopesTab} onClose={() => setEnvelopesTab(null)} />}
      {ctrlPropsOpen && <ControlPropsModal c={ctx} el={selSdtEl} onClose={() => setCtrlPropsOpen(false)} />}
      {macrosOpen && <MacrosModal c={ctx} onClose={() => setMacrosOpen(false)} />}
      {addinsOpen && <AddinsModal c={ctx} onClose={() => setAddinsOpen(false)} />}
      {themeEditorTab && <ThemeEditorModal c={ctx} initialTab={themeEditorTab} onClose={() => setThemeEditorTab(null)} />}
      {zoomOpen && <ZoomModal c={ctx} onClose={() => setZoomOpen(false)} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
    </UiLangContext.Provider>
  );
}

/* ---------------- sub components ---------------- */
function FindPane({ ed, replaceMode, setReplaceMode, toast }: { ed: ReturnType<typeof useEditor>; replaceMode: boolean; setReplaceMode: (b: boolean) => void; toast: (m: string) => void }) {
  const uiLang = useUiLang();
  const [q, setQ] = useState("");
  const [r, setR] = useState("");
  const [cs, setCs] = useState(false);
  const count = useMemo(() => ed.countMatches(q, cs), [q, cs, ed.version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pane-body p-3 text-[13px]">
      <input id="find-input" className="inp" placeholder={tr(uiLang, "Найти в документе")} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ed.findNext(q, cs, e.shiftKey)} />
      <div className="flex items-center gap-2 my-2">
        <button className="btn btn-icon" title={tr(uiLang, "Предыдущее совпадение")} aria-label={tr(uiLang, "Предыдущее совпадение")} onClick={() => ed.findNext(q, cs, true)}><Icon name="chevU" size={16} /></button>
        <button className="btn btn-icon" title={tr(uiLang, "Следующее совпадение")} aria-label={tr(uiLang, "Следующее совпадение")} onClick={() => ed.findNext(q, cs)}><Icon name="chevD" size={16} /></button>
        <span className="text-[#616161]">{q ? `${t(uiLang, "foundCount")}: ${count}` : ""}</span>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={cs} onChange={(e) => setCs(e.target.checked)} />{tr(uiLang, "Учитывать регистр")}</label>
      <label className="flex items-center gap-2 mt-1"><input type="checkbox" checked={replaceMode} onChange={(e) => setReplaceMode(e.target.checked)} />{tr(uiLang, "Заменить")}</label>
      {replaceMode && (
        <div className="mt-2">
          <input className="inp" placeholder={tr(uiLang, "Заменить на")} value={r} onChange={(e) => setR(e.target.value)} />
          <div className="flex gap-2 mt-2">
            <button className="btn" onClick={() => ed.replaceOne(q, r, cs)}>{tr(uiLang, "Заменить")}</button>
            <button className="btn" onClick={() => toast(`Заменено: ${ed.replaceAll(q, r, cs)}`)}>{tr(uiLang, "Заменить все")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function PasteOptionsPopover({
  uiLang,
  opts,
  prefs,
  onApply,
  onSetDefault,
  onDismiss,
}: {
  uiLang: UiLang;
  opts: import("./useEditor").PasteOptionsState;
  prefs: import("./paste").PastePrefs;
  onApply: (m: import("./paste").PasteMode) => void;
  onSetDefault: (m: import("./paste").PasteMode) => void;
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [hoverMode, setHoverMode] = useState<import("./paste").PasteMode | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onDismiss(); return; }
      if (!open) return;
      const k = e.key.toLowerCase();
      if (k === "k") { e.preventDefault(); onApply("keep"); setOpen(false); }
      else if (k === "m") { e.preventDefault(); onApply("merge"); setOpen(false); }
      else if (k === "d") { e.preventDefault(); onApply("dest"); setOpen(false); }
      else if (k === "t") { e.preventDefault(); onApply("text"); setOpen(false); }
    };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onDismiss();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown, true);
    };
  }, [open, onApply, onDismiss]);

  const items: { mode: import("./paste").PasteMode; key: string; label: string; glyph: ReactNode }[] = [
    {
      mode: "keep", key: "K", label: t(uiLang, "pasteKeep"),
      glyph: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <rect x="4" y="5.5" width="16" height="15.5" rx="2" fill="#fff" stroke="#bdbdbd" />
          <path d="M9 3h6a1 1 0 0 1 1 1v2.5H8V4a1 1 0 0 1 1-1z" fill="#f3f3f3" stroke="#8a8a8a" />
          <path d="M8.8 17.5l3-8 3 8M9.9 15h3.8" stroke="#424242" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17" cy="16.2" r="3" fill="#0f6cbd" />
          <path d="M15.8 16.2h2.4M17 15v2.4" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      mode: "merge", key: "M", label: t(uiLang, "pasteMerge"),
      glyph: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <rect x="4" y="5.5" width="16" height="15.5" rx="2" fill="#fff" stroke="#bdbdbd" />
          <path d="M9 3h6a1 1 0 0 1 1 1v2.5H8V4a1 1 0 0 1 1-1z" fill="#f3f3f3" stroke="#8a8a8a" />
          <path d="M8.2 17.4l2.7-7.4 2.7 7.4M9.2 15h3.4" stroke="#424242" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14.2 12.2h4.2M16.7 10.2l2 2-2 2" stroke="#0f6cbd" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      mode: "dest", key: "D", label: t(uiLang, "pasteDest"),
      glyph: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <rect x="4" y="5.5" width="16" height="15.5" rx="2" fill="#fff" stroke="#bdbdbd" />
          <path d="M9 3h6a1 1 0 0 1 1 1v2.5H8V4a1 1 0 0 1 1-1z" fill="#f3f3f3" stroke="#8a8a8a" />
          <path d="M8 10.3h8M8 13.7h5.2M8 17h6.8" stroke="#424242" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      mode: "text", key: "T", label: t(uiLang, "pasteText"),
      glyph: (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <rect x="4" y="5.5" width="16" height="15.5" rx="2" fill="#fff" stroke="#bdbdbd" />
          <path d="M9 3h6a1 1 0 0 1 1 1v2.5H8V4a1 1 0 0 1 1-1z" fill="#f3f3f3" stroke="#8a8a8a" />
          <text x="12" y="17.3" textAnchor="middle" fontSize="10.8" fontWeight="600" fontFamily="Segoe UI, sans-serif" fill="#424242">A</text>
        </svg>
      ),
    },
  ];
  const curDef = opts.internal ? prefs.withinDoc : prefs.fromOtherApps;
  const activeItem = items.find((i) => i.mode === (hoverMode ?? opts.mode)) ?? items[0];
  const maxLeft = Math.max(8, window.innerWidth - (open ? 256 : 56));
  const maxTop = Math.max(8, window.innerHeight - (open ? 180 : 46));
  return (
    <div
      ref={rootRef}
      className="paste-opts-float no-print"
      style={{ top: Math.min(maxTop, Math.max(8, opts.top)), left: Math.min(maxLeft, Math.max(8, opts.left)) }}
      onMouseDown={(e) => e.stopPropagation()}
      role="region"
      aria-label={t(uiLang, "pasteOptions")}
    >
      <button
        type="button"
        className={"po-badge" + (open ? " open" : "")}
        title={`${t(uiLang, "pasteOptions")} (Ctrl) · Esc`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="ctxPaste" size={14} color="#424242" />
        <span className="po-ctrl">Ctrl</span>
      </button>
      {open && (
        <div role="menu" className="po-pop" data-active-mode={activeItem.mode}>
          <div className="po-head">
            <span>{t(uiLang, "pasteOptions")}</span>
            <button type="button" className="po-x" title={t(uiLang, "bsClose")} aria-label={t(uiLang, "bsClose")} onClick={onDismiss}>
              <Icon name="close" size={11} />
            </button>
          </div>
          <div className="po-tiles" onMouseLeave={() => setHoverMode(null)}>
            {items.map((it) => {
              const active = opts.mode === it.mode;
              return (
                <button
                  key={it.mode}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  data-mode={it.mode}
                  title={`${it.label} (${it.key})`}
                  className={"po-tile" + (active ? " is-cur" : "")}
                  onMouseEnter={() => setHoverMode(it.mode)}
                  onFocus={() => setHoverMode(it.mode)}
                  onClick={() => { onApply(it.mode); setOpen(false); }}
                >
                  {it.glyph}
                  <span className="po-tile-k">{it.key}</span>
                </button>
              );
            })}
          </div>
          <div className="po-desc" data-mode={activeItem.mode}>
            <span className="po-desc-t">{activeItem.label}</span>
            <span className="po-desc-k">{activeItem.key}</span>
          </div>
          <div className="po-sep" role="separator" />
          <button
            type="button"
            role="menuitem"
            className={"po-def" + (curDef === opts.mode ? " is-def" : "")}
            onClick={() => { onSetDefault(opts.mode); onDismiss(); }}
          >
            <Icon name={curDef === opts.mode ? "check" : "settings"} size={13} color="#424242" />
            <span>{curDef === opts.mode ? t(uiLang, "pasteDefaultActive") : t(uiLang, "pasteSetDefault")}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function Immersive({ uiLang, docLang, html, close }: { uiLang: UiLang; docLang: string; html: string; close: () => void }) {
  const [size, setSize] = useState(22);
  const [speaking, setSpeaking] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const speak = () => {
    const s = window.speechSynthesis;
    if (!s) return;
    if (speaking) { s.cancel(); setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(ref.current?.innerText || "");
    u.lang = docLang || "ru-RU";
    u.onend = () => setSpeaking(false);
    s.speak(u);
    setSpeaking(true);
  };
  return (
    <div className="immersive" onMouseDown={(e) => e.stopPropagation()}>
      <div className="imm-bar">
        <button className="btn" onClick={speak}>{speaking ? t(uiLang, "immStop") : t(uiLang, "immRead")}</button>
        <button className="btn" onClick={() => setSize((s) => Math.max(14, s - 2))}>A−</button>
        <button className="btn" onClick={() => setSize((s) => Math.min(44, s + 2))}>A+</button>
        <div className="flex-1" />
        <button className="btn primary" onClick={close}>{t(uiLang, "immClose")}</button>
      </div>
      <div className="imm-body"><div ref={ref} className="imm-text editor" style={{ fontSize: size }} dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}
