import { placeCaretFromPoint, isFreeSheetClick } from "./caret";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { MenuItem, MenuSep, Pop, saveFeedbackLocally } from "./ui";
import { useEditor, esc } from "./useEditor";
import { Ribbon, TABS, addNote, insertToc, statsInfo, tableHTML } from "./Ribbon";
import { CtxMenuHost, MiniToolbar, buildMenu, fontDialog, markerMenu, markerTarget } from "./ContextMenu";
import { buildDocx, readDocx } from "./docx";
import { useSmartArt } from "./smartart/useSmartArt";
import { Ruler } from "./Ruler";
import { isDesktop, desktopOpen, desktopSave } from "./desktop";
import { useShapes } from "./shapes/useShapes";
import { ShapeOverlay, EquationDialog } from "./shapes/ShapeUI";
import { eqSpan, updateEq } from "./math/equation";
import type { MathFormat } from "./math/math";
import { SADialog, TextPane, SAOverlays, Handles } from "./smartart/ui";
import { CM, PAGE_CM, type MenuEntry, type AppCtx, type Comment, type DictState, type Dictation, type Field, type PageSettings, type ViewState } from "./types";

const LS_DOC = "auraword.doc";
const LS_VER = "auraword.versions";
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

/* ---------------- Waffle apps ---------------- */
const APPS: [string, string, string][] = [
  ["Copilot", "#7a5cf0", "✦"], ["Outlook", "#0f6cbd", "O"], ["OneDrive", "#2d9cdb", "☁"], ["Clipchamp", "#7b3fb5", "▶"], ["Designer", "#d9405b", "D"],
  ["Word", "#185abd", "W"], ["Excel", "#107c41", "X"], ["PowerPoint", "#d24726", "P"], ["OneNote", "#7719aa", "N"], ["Forms", "#0f8a7c", "F"],
  ["Календарь", "#1677c9", "▦"], ["To Do", "#2564cf", "✔"], ["Teams", "#5059c9", "T"],
];

export default function App() {
  const [tab, setTabRaw] = useState("Главная");
  const [collapsed, setCollapsed] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastT = useRef<number | undefined>(undefined);
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);
  const ed = useEditor(toast);
  const sa = useSmartArt(ed, toast);
  const [menu, setMenu] = useState<null | { x: number; y: number; items: MenuEntry[]; mini: boolean }>(null);
  const [mini, setMini] = useState<null | { x: number; y: number }>(null);
  const [selBox, setSelBox] = useState<HTMLElement | null>(null);
  const openMenu = useCallback((x: number, y: number, items: MenuEntry[], withMini = false) => { setMini(null); setMenu({ x, y, items, mini: withMini }); }, []);
  const closeMenu = useCallback(() => setMenu(null), []);

  const [title, setTitle] = useState("Document 1");
  const [page, setPageState] = useState<PageSettings>(DEFAULT_PAGE);
  const setPage = (p: Partial<PageSettings>) => setPageState((s) => ({ ...s, ...p }));
  const [view, setView] = useState<ViewState>({ ruler: false, nav: false, headers: false, footnotes: false, marks: false, comments: false, immersive: false });
  const toggleView = (k: keyof ViewState) => setView((v) => ({ ...v, [k]: !v[k] }));
  const [zoom, setZoom] = useState(100);
  const [tracking, setTrackingState] = useState(false);
  const [markup, setMarkup] = useState("all");
  const [spell, setSpell] = useState(true);
  const [mode, setMode] = useState<"edit" | "review" | "view">("edit");
  const [hf, setHFState] = useState({ header: "", footer: "" });
  const setHF = (h: Partial<{ header: string; footer: string }>) => setHFState((s) => ({ ...s, ...h }));
  const [comments, setComments] = useState<Comment[]>([]);
  const [ctxKind, setCtxKind] = useState<"table" | "image" | null>(null);
  const [selImg, setSelImg] = useState<HTMLImageElement | null>(null);
  const [leftPane, setLeftPane] = useState<null | "nav" | "find">(null);
  const [replaceMode, setReplaceMode] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "dirty">("saved");
  const [fileDirty, setFileDirty] = useState(false);
  const [pages, setPages] = useState(1);

  const pageDims = useMemo(() => {
    const [w, h] = PAGE_CM[page.size];
    return page.landscape ? { w: Math.round(h * CM), h: Math.round(w * CM) } : { w: Math.round(w * CM), h: Math.round(h * CM) };
  }, [page.size, page.landscape]);

  /* ---- floating objects (shapes, text boxes, groups) + equation editor ---- */
  const sh = useShapes(ed, zoom, () => ({ w: pageDims.w - (page.margins.l + page.margins.r) * CM, h: pageDims.h - (page.margins.t + page.margins.b) * CM }), (n) => setTabRaw((t) => (n ? "Формат фигуры" : t === "Формат фигуры" ? "Главная" : t)));
  const [eqState, setEqState] = useState<null | { el: HTMLElement | null; src: string; fmt: MathFormat | "auto"; display: boolean }>(null);
  const openEquation = (el?: HTMLElement | null) => {
    if (el) setEqState({ el, src: el.getAttribute("data-src") ?? el.textContent ?? "", fmt: (el.getAttribute("data-fmt") as MathFormat) || "auto", display: el.getAttribute("data-display") === "1" });
    else setEqState({ el: null, src: window.getSelection()?.toString().trim() || "", fmt: "auto", display: false });
  };

  /* ---- modals ---- */
  const [askState, setAskState] = useState<null | { title: string; fields: Field[]; ok: string; resolve: (v: Record<string, string> | null) => void; values: Record<string, string> }>(null);
  const ask = useCallback(
    (t: string, fields: Field[], ok = "ОК") =>
      new Promise<Record<string, string> | null>((resolve) => {
        setAskState({ title: t, fields, ok, resolve, values: Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])) });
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
  const info = useCallback((t: string, body: ReactNode) => setInfoState({ title: t, body }), []);
  const [versionsOpen, setVersionsOpen] = useState(false);

  const setTab = (t: string) => {
    setTabRaw(t);
    if (collapsed && t !== "Файл") setCollapsed(false);
  };

  /* ---- load / autosave ---- */
  useEffect(() => {
    let loaded = false;
    try {
      const raw = localStorage.getItem(LS_DOC);
      if (raw) {
        const d = JSON.parse(raw);
        ed.setHTML(d.html || "");
        if (d.title) setTitle(d.title);
        if (d.comments) setComments(d.comments);
        if (d.hf) setHFState(d.hf);
        if (d.page) setPageState({ ...DEFAULT_PAGE, ...d.page });
        loaded = true;
      }
    } catch {
      /* ignore */
    }
    if (!loaded) ed.setHTML("<p><br></p>");
    document.execCommand("defaultParagraphSeparator", false, "p");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstVersion = useRef(true);
  useEffect(() => {
    if (firstVersion.current) {
      firstVersion.current = false;
      return;
    }
    setSaveState("dirty");
    setFileDirty(true);
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(LS_DOC, JSON.stringify({ html: ed.getHTML(), title, comments, hf, page }));
        setSaveState("saved");
      } catch {
        toast("Не удалось выполнить автосохранение (переполнено хранилище)");
      }
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ed.version, title, comments, hf, page]);

  const snapshot = useCallback(() => {
    try {
      const list = JSON.parse(localStorage.getItem(LS_VER) || "[]");
      list.unshift({ t: new Date().toISOString(), html: ed.getHTML(), words: ed.stats.words });
      localStorage.setItem(LS_VER, JSON.stringify(list.slice(0, 12)));
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (fileDirty && ed.stats.words > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [fileDirty, ed.stats.words]);

  /* ---- pages measurement ---- */
  const innerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const calc = () => setPages(Math.max(1, Math.ceil((el.offsetHeight - 2) / pageDims.h)));
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageDims.h]);

  /* ---- selection context (table / image) ---- */
  useEffect(() => {
    const h = () => {
      const s = window.getSelection();
      const root = ed.ref.current;
      if (!s || !s.anchorNode || !root || !root.contains(s.anchorNode)) return;
      const el = (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : (s.anchorNode as HTMLElement)) as HTMLElement;
      setCtxKind(el.closest("td,th") ? "table" : null);
    };
    document.addEventListener("selectionchange", h);
    return () => document.removeEventListener("selectionchange", h);
  }, [ed.ref]);
  useEffect(() => {
    if ((tab === "Таблица" && ctxKind !== "table") || (tab === "Рисунок" && !selImg) || ((tab === "Конструктор SmartArt" || tab === "Формат") && !sa.el) || (tab === "Формат фигуры" && !sh.sel.length)) setTabRaw("Главная");
  }, [ctxKind, selImg, tab, sa.el, sh.sel.length]);

  /** mousedown on the white sheet outside the contenteditable (margins, free space below the text) → nearest valid caret position */
  const onSheetMouseDown = (e: React.MouseEvent) => {
    const root = ed.ref.current;
    if (!root || mode === "view" || !isFreeSheetClick(root, e)) return;
    e.preventDefault();
    setMini(null); setMenu(null);
    if (sa.el) sa.select(null);
    setSelBox(null);
    root.querySelectorAll("img.sel").forEach((i) => i.classList.remove("sel"));
    setSelImg(null);
    placeCaretFromPoint(root, e.clientX, e.clientY);
  };

  const onEditorClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    setMini(null);
    const saEl = t.closest<HTMLElement>(".smartart");
    if (saEl) {
      sa.select(saEl, (t.closest("[data-nid]") as HTMLElement | null)?.getAttribute("data-nid") ?? null, e.ctrlKey || e.shiftKey || e.metaKey);
      if (tab !== "Конструктор SmartArt" && tab !== "Формат") setTabRaw("Конструктор SmartArt");
    } else if (sa.el) sa.select(null);
    setSelBox(t.closest<HTMLElement>(".textbox"));
    ed.ref.current?.querySelectorAll("img.sel").forEach((i) => i.classList.remove("sel"));
    if (t.tagName === "IMG") {
      t.classList.add("sel");
      setSelImg(t as HTMLImageElement);
      setCtxKind("image");
      setTabRaw("Рисунок");
    } else {
      setSelImg(null);
    }
    const a = t.closest("a") as HTMLAnchorElement | null;
    if (a && (e.ctrlKey || e.metaKey) && a.href) window.open(a.href, "_blank");
    const cm = t.closest(".cm") as HTMLElement | null;
    if (cm) {
      setView((v) => ({ ...v, comments: true }));
      setActiveComment(cm.dataset.cid || null);
    }
  };

  /* ---- tracking / mode ---- */
  const setTracking = (b: boolean) => {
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
      const id = "c" + Date.now();
      const sel = window.getSelection();
      if (!sel) return;
      ed.restore();
      try {
        const range = sel.getRangeAt(0);
        const span = document.createElement("span");
        span.className = "cm";
        span.dataset.cid = id;
        span.appendChild(range.extractContents());
        range.insertNode(span);
      } catch {
        ed.insertHTML(`<span class="cm" data-cid="${id}">${esc(quote)}</span>`);
      }
      setComments((l) => [...l, { id, text: r.t, quote, author: "Пользователь", time: new Date().toLocaleString("ru-RU", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }), replies: [] }]);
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
    setComments((l) => (id === "all" ? [] : l.filter((c) => c.id !== id)));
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

  /* ---- zoom ---- */
  const canvasRef = useRef<HTMLDivElement>(null);
  const fitWidth = () => {
    const w = (canvasRef.current?.clientWidth ?? 1000) - 48;
    setZoom(Math.max(10, Math.min(400, Math.floor((w / pageDims.w) * 100))));
  };

  /* ---- files ---- */
  const exportHtml = () => {
    const root = ed.ref.current!.cloneNode(true) as HTMLElement;
    root.querySelectorAll("[contenteditable]").forEach((n) => n.removeAttribute("contenteditable"));
    root.querySelectorAll("img.sel").forEach((n) => n.classList.remove("sel"));
    return root.innerHTML;
  };
  const wrapDoc = (body: string) => {
    const m = page.margins;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:${page.size} ${page.landscape ? "landscape" : "portrait"};margin:${m.t}cm ${m.r}cm ${m.b}cm ${m.l}cm}body{font-family:Aptos,Calibri,Arial,sans-serif;font-size:12pt}table{border-collapse:collapse}td,th{border:1px solid #000;padding:4px 8px}</style></head><body>${body}</body></html>`;
  };
  const download = (blob: Blob, name: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const saveDocx = async () => {
    try {
      const m = page.margins;
      const clone = ed.ref.current!.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("[contenteditable]:not(.smartart)").forEach((n) => n.removeAttribute("contenteditable"));
      clone.querySelectorAll("img.sel").forEach((n) => n.classList.remove("sel"));
      const plain = (h: string) => { const d = document.createElement("div"); d.innerHTML = h; return (d.textContent ?? "").trim(); };
      const [pw, ph] = PAGE_CM[page.size];
      const { blob, smartarts, native, stats } = await buildDocx(clone, { wrapDoc, title, header: plain(hf.header), footer: plain(hf.footer), pageTwips: [Math.round(pw * 567), Math.round(ph * 567)], orientation: page.landscape ? "landscape" : "portrait", margins: { top: Math.round(m.t * 567), right: Math.round(m.r * 567), bottom: Math.round(m.b * 567), left: Math.round(m.l * 567) } });
      const fname = title.replace(/\.docx$/i, "") + ".docx";
      if (isDesktop()) { const where = await desktopSave(fname, new Uint8Array(await blob.arrayBuffer())); if (!where) return; } else download(blob, fname);
      // ONE honest message: a success toast must never cover a loss warning
      const loss = !native ? "Нативный экспорт WordprocessingML не удался — использован резервный HTML-экспорт (форматирование ограничено)" : stats?.unsupported ? `элементов без точного аналога в Word (упрощены): ${stats.unsupported}` : "";
      setFileDirty(false);
      snapshot();
      const extra = [stats?.shapes ? `фигур: ${stats.shapes}` : "", stats?.equations ? `формул OMML: ${stats.equations}` : "", smartarts ? `SmartArt: ${smartarts}` : ""].filter(Boolean).join(", ");
      toast(loss ? `Сохранено ${fname} С ПОТЕРЯМИ: ${loss}` : `Документ сохранён: ${fname}${extra ? " (" + extra + ")" : ""}`);
      return;
      setFileDirty(false);
      snapshot();
      toast("Документ сохранён: " + title + ".docx");
    } catch (e) {
      download(new Blob([wrapDoc(exportHtml())], { type: "application/msword" }), title + ".doc");
      toast("DOCX-экспорт недоступен (" + String(e) + "), сохранено как .doc");
    }
  };
  const saveHtml = () => download(new Blob([wrapDoc(exportHtml())], { type: "text/html" }), title + ".html");
  const saveTxt = () => download(new Blob([ed.getText()], { type: "text/plain" }), title + ".txt");
  const openFile = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".docx,.html,.htm,.txt,.md";
    const load = async (f: File) => {
      try {
        let html = "";
        if (/\.docx$/i.test(f.name)) {
          const r = await readDocx(await f.arrayBuffer());
          html = r.html;
          if (r.page) setPage({ landscape: r.page.landscape, ...(r.page.margins ? { margins: { t: +r.page.margins.t.toFixed(2), r: +r.page.margins.r.toFixed(2), b: +r.page.margins.b.toFixed(2), l: +r.page.margins.l.toFixed(2) } } : {}) });
          if (r.header || r.footer) setHFState({ header: r.header ? esc(r.header) : "", footer: r.footer ? esc(r.footer) : "" });
          if (r.native && r.unsupported) toast(`Открыто; объектов без поддержки (формулы, надписи, сноски и т. п.): ${r.unsupported}`);
          else if (r.warnings) toast(`Открыто с предупреждениями: ${r.warnings} (часть форматирования может быть утрачена)`);
          else if (r.smartarts) toast(`Открыт файл; SmartArt импортирован как редактируемые объекты: ${r.smartarts}`);
        } else if (/\.html?$/i.test(f.name)) {
          const d = new DOMParser().parseFromString(await f.text(), "text/html");
          d.querySelectorAll("script,iframe[src^='javascript']").forEach((n) => n.remove());
          html = d.body.innerHTML;
        } else html = (await f.text()).split(/\r?\n/).map((l) => `<p>${l ? esc(l) : "<br>"}</p>`).join("");
        ed.setHTML(html);
        setTitle(f.name.replace(/\.[^.]+$/, ""));
        setComments([]);
        setFileDirty(false);
        ed.bump();
        toast("Открыт файл " + f.name);
      } catch (e) {
        toast("Не удалось открыть файл: " + String(e));
      }
    };
    if (isDesktop()) { desktopOpen(toast).then((f) => f && load(f)).catch((e) => toast("Не удалось открыть файл: " + String(e))); return; }
    i.onchange = () => { const f = i.files?.[0]; if (f) void load(f); };
    i.click();
  };
  const newDoc = () => {
    if (fileDirty && ed.stats.words > 0 && !window.confirm("Документ содержит несохранённые изменения. Создать новый документ?")) return;
    snapshot();
    ed.setHTML("<p><br></p>");
    setComments([]);
    setHFState({ header: "", footer: "" });
    setTitle("Document 1");
    setFileDirty(false);
    ed.bump();
  };
  const printDoc = () => setTimeout(() => window.print(), 50);

  /* ---- find pane ---- */
  const openFind = (rep = false) => {
    setLeftPane("find");
    setReplaceMode(rep);
    setTimeout(() => document.getElementById("find-input")?.focus(), 30);
  };

  /* ---- keyboard ---- */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.ctrlKey && !e.shiftKey && !e.altKey) {
        if (k === "s") { e.preventDefault(); saveDocx(); }
        else if (k === "o") { e.preventDefault(); openFile(); }
        else if (k === "p") { e.preventDefault(); printDoc(); }
        else if (k === "f") { e.preventDefault(); openFind(false); }
        else if (k === "h") { e.preventDefault(); openFind(true); }
        else if (k === "d" && ed.ref.current?.contains(document.activeElement)) { e.preventDefault(); fontDialog(ctx); }
        else if (k === "k") { e.preventDefault(); ed.ref.current?.contains(document.activeElement) && ask("Гиперссылка", [{ key: "t", label: "Текст", value: window.getSelection()?.toString() }, { key: "u", label: "Адрес", value: "https://" }]).then((r) => r?.u && ed.insertHTML(`<a href="${esc(r.u)}">${esc(r.t || r.u)}</a>`)); }
        else if (k === "enter") { e.preventDefault(); ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><p><br></p>'); }
      }
      const inField = !!(document.activeElement as HTMLElement | null)?.closest("input,textarea,select");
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
        if ((e.key === "Delete" || e.key === "Backspace") && !askState) { e.preventDefault(); if (sa.selNode) sa.remove(); else sa.deleteObject(); }
        if (e.ctrlKey && !e.altKey && (k === "z" || k === "я") && !e.shiftKey) { e.preventDefault(); ed.undo(); }
        if (e.ctrlKey && !e.altKey && (k === "y" || k === "н" || ((k === "z" || k === "я") && e.shiftKey))) { e.preventDefault(); ed.redo(); }
      }
      if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === "=" || e.code === "Equal")) { e.preventDefault(); if (!askState) openEquation(null); }
      if (e.key === "Escape") { setMini(null); }
      if (e.altKey && (k === "q" || k === "й" || k === "ы")) { e.preventDefault(); document.getElementById("cmd-search")?.focus(); }
      if (e.key === "Escape" && view.immersive) toggleView("immersive");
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
      setZoom((z) => Math.max(10, Math.min(400, z + (e.deltaY < 0 ? 10 : -10))));
    };
    el.addEventListener("wheel", w, { passive: false });
    return () => el.removeEventListener("wheel", w);
  }, []);

  const ctx: AppCtx = {
    ed, page, setPage, pageDims, view, toggleView, toast, ask, info, tracking, setTracking, markup, setMarkup,
    comments, addComment, deleteComment, stepComment, zoom, setZoom, fitWidth, dict, openFind, ctxKind, selImg,
    spell, setSpell, hf, setHF, mode, setTab, sa, openMenu, commentAct, sh, openEquation,
  };
  function commentAct(id: string, act: "delete" | "resolve" | "reply" | "goto") {
    if (act === "delete") deleteComment(id);
    else if (act === "goto") gotoComment(id);
    else if (act === "resolve") setComments((l) => l.map((x) => (x.id === id ? { ...x, resolved: !x.resolved } : x)));
    else ask("Ответ", [{ key: "t", label: "Ваш ответ", type: "textarea" }], "Ответить").then((r) => r?.t && setComments((l) => l.map((x) => (x.id === id ? { ...x, replies: [...x.replies, { text: r.t, time: "" }] } : x))));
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
  const cmdRes = cmdQ ? commands.filter(([n]) => n.toLowerCase().includes(cmdQ.toLowerCase())).slice(0, 8) : commands.slice(0, 8);

  /* ---- page overlays ---- */
  const m = page.margins;
  const zoomF = zoom / 100;
  const fillPage = (html: string, k: number) => html.replace(/(<span[^>]*data-field="page"[^>]*>)[^<]*(<\/span>)/g, `$1${k + 1}$2`);
  const headings = Array.from(ed.ref.current?.querySelectorAll<HTMLElement>("h1,h2,h3") ?? []);
  void ed.version;

  const pageNum = Math.min(pages, Math.max(1, Math.floor((canvasRef.current?.scrollTop ?? 0) / (pageDims.h * zoomF)) + 1));
  const [, force] = useState(0);

  const tabsToShow = [...TABS, ...(ctxKind === "table" ? ["Таблица"] : []), ...(selImg ? ["Рисунок"] : []), ...(sa.el ? ["Конструктор SmartArt", "Формат"] : []), ...(sh.sel.length ? ["Формат фигуры"] : [])];
  const dictLabel: Record<DictState, string> = { ready: "Готово", listening: "Слушаю…", processing: "Обработка…", paused: "Пауза", error: "Ошибка" };
  const langLabel = { "ru-RU": "Русский", "de-DE": "Deutsch", "en-US": "English" }[dict.lang];

  return (
    <div className="app" onContextMenu={(e) => { const t = e.target as HTMLElement; if (t.closest("input,textarea,select")) return; e.preventDefault(); if (t.closest(".ctx-menu,.mini-tb")) return; showCtx(e.clientX, e.clientY, t, e.nativeEvent); }} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("input,select,textarea,[contenteditable='true']")) e.preventDefault(); }}>
      {/* ===== title bar ===== */}
      <header className="topbar no-print">
        <Pop trigger={({ toggle }) => (
          <button className="waffle" onClick={toggle} title="Приложения Microsoft 365"><Icon name="waffle" size={20} color="#424242" /></button>
        )}>
          {(close) => (
            <div className="waffle-pop">
              <div className="waffle-search"><Icon name="search" size={14} color="#616161" /><span>Поиск приложений Microsoft 365</span></div>
              <div className="waffle-grid">
                {APPS.map(([n, c, g]) => (
                  <button key={n} className="waffle-app" onClick={() => { n === "Word" ? newDoc() : toast(n + " недоступно в офлайн-версии"); close(); }}>
                    <span className="app-tile" style={{ background: c }}>{g}</span><span>{n}</span>
                  </button>
                ))}
                <button className="waffle-app" onClick={() => { toast("Другие приложения недоступны"); close(); }}><span className="app-tile outline"><Icon name="addins" size={26} color="#555" /></span><span>Другие<br />приложения</span></button>
              </div>
              <div className="waffle-sep" />
              <div className="waffle-grid">
                {[["Документ", "#185abd"], ["Книга", "#107c41"], ["Презентация", "#d24726"], ["Опрос", "#0f8a7c"]].map(([n, c]) => (
                  <button key={n} className="waffle-app" onClick={() => { n === "Документ" ? newDoc() : toast(n + " недоступно в офлайн-версии"); close(); }}>
                    <span className="doc-tile"><span className="doc-sheet" style={{ background: c + "33" }} /><span className="doc-badge" style={{ background: c }} /></span><span>{n}</span>
                  </button>
                ))}
                <button className="waffle-app" onClick={close}><span className="app-tile outline"><Icon name="plus" size={26} color="#555" /></span><span>Создать еще</span></button>
              </div>
            </div>
          )}
        </Pop>
        <span className="word-logo"><svg width="20" height="20" viewBox="0 0 20 20"><rect x="1" y="1" width="18" height="18" rx="3" fill="#185abd" /><rect x="1" y="1" width="18" height="18" rx="3" fill="url(#g)" opacity=".35" /><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#41a5ee" /><stop offset="1" stopColor="#103f91" /></linearGradient></defs><text x="10" y="14.5" fontSize="11" fontWeight="700" fill="#fff" textAnchor="middle" fontFamily="Segoe UI, Arial">W</text></svg></span>
        <button className="doc-title" onClick={() => ask("Переименовать", [{ key: "n", label: "Имя документа", value: title }]).then((r) => r?.n && setTitle(r.n))} title="Переименовать">{title}</button>
        <span className="save-ic" title={saveState === "saved" ? "Автоматически сохранено локально" : "Сохранение…"}><Icon name="cloudOk" size={18} color={saveState === "saved" ? "#2f8f4d" : "#999"} /></span>
        <div className="cmd-search-wrap">
          <div className="cmd-search">
            <Icon name="search" size={15} color="#616161" />
            <input id="cmd-search" placeholder="Поиск инструментов, справки и другого (ALT + Ы)" value={cmdQ} onChange={(e) => setCmdQ(e.target.value)} onFocus={() => setCmdOpen(true)} onBlur={() => setTimeout(() => setCmdOpen(false), 150)} />
          </div>
          {cmdOpen && (
            <div className="cmd-list">
              {cmdRes.length ? cmdRes.map(([n, f]) => <button key={n} className="menu-item" onMouseDown={(e) => { e.preventDefault(); f(); setCmdQ(""); setCmdOpen(false); }}><span className="mi-label">{n}</span></button>) : <div className="menu-head">Ничего не найдено</div>}
            </div>
          )}
        </div>
        <div className="flex-1" />
        <button className="top-link" onClick={() => toast("Подписка Microsoft 365 не требуется для AuraWord")}><Icon name="diamond" size={16} />Покупка Microsoft 365</button>
        <Pop align="right" trigger={({ toggle }) => <button className="top-icon" onClick={toggle} title="Параметры"><Icon name="settings" size={20} color="#424242" /></button>}>
          {(close) => (
            <div style={{ width: 280 }}>
              <div className="menu-head">Параметры</div>
              <MenuItem label="Проверка орфографии при вводе" checked={spell} onClick={() => setSpell(!spell)} />
              <MenuItem label="Знаки форматирования" checked={view.marks} onClick={() => toggleView("marks")} />
              <MenuItem label="Линейка" checked={view.ruler} onClick={() => toggleView("ruler")} />
              <MenuSep />
              <MenuItem icon="trash" label="Очистить локальные данные (автосохранение и версии)" onClick={() => { localStorage.removeItem(LS_DOC); localStorage.removeItem(LS_VER); toast("Локальные данные удалены"); close(); }} />
            </div>
          )}
        </Pop>
        <button className="avatar" onClick={() => toast("Локальный пользователь")} title="Учётная запись">1M</button>
      </header>

      {/* ===== tabs ===== */}
      <nav className="tabs no-print">
        <div className="tabs-l">
          {tabsToShow.map((t) =>
            t === "Файл" ? (
              <Pop key={t} trigger={({ toggle, open }) => <button className={"tab" + (open ? " hover" : "")} onClick={toggle}>{t}</button>}>
                {(close) => (
                  <FileMenu
                    close={close} saved={saveState === "saved"} newDoc={newDoc} openFile={openFile} saveDocx={saveDocx} saveHtml={saveHtml} saveTxt={saveTxt} print={printDoc}
                    rename={() => ask("Переименовать", [{ key: "n", label: "Имя документа", value: title }]).then((r) => r?.n && setTitle(r.n))}
                    versions={() => setVersionsOpen(true)} stats={() => statsInfo(ctx)} toast={toast}
                    del={() => { if (window.confirm("Удалить содержимое документа?")) { snapshot(); ed.setHTML("<p><br></p>"); setComments([]); ed.bump(); } }}
                    copyText={() => { navigator.clipboard?.writeText(ed.getText()).then(() => toast("Текст скопирован")); }}
                    mail={() => { window.location.href = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(ed.getText().slice(0, 1500))}`; }}
                  />
                )}
              </Pop>
            ) : (
              <button key={t} className={"tab" + (tab === t ? " active" : "") + (t === "Таблица" || t === "Рисунок" || t === "Конструктор SmartArt" || t === "Формат" || t === "Формат фигуры" ? " ctx" : "")} onClick={() => setTab(t)}>{t}</button>
            )
          )}
        </div>
        <div className="tabs-r">
          <button className={"pill" + (view.comments ? " on" : "")} onClick={() => toggleView("comments")}><Icon name="comment" size={14} color="#242424" />Примечания</button>
          <button className="pill" onClick={() => toast("Совместная встреча недоступна в офлайн-версии")}><Icon name="present" size={14} color="#242424" />Встреча</button>
          <Pop align="right" trigger={({ toggle }) => <button className="pill" onClick={toggle}><Icon name={mode === "view" ? "immersive" : "pencil"} size={14} color="#242424" />{{ edit: "Редактирование", review: "Рецензирование", view: "Просмотр" }[mode]}<Icon name="chevD" size={10} /></button>}>
            {(close) => (
              <div style={{ width: 290 }}>
                <MenuItem icon="pencil" label={<span><b>Редактирование</b><br /><span className="text-[11px] text-[#616161]">Редактирование, форматирование документа</span></span>} checked={false} onClick={() => { applyMode("edit"); close(); }} />
                <MenuItem icon="track" label={<span><b>Рецензирование</b><br /><span className="text-[11px] text-[#616161]">Предложение правок (исправления вкл.)</span></span>} onClick={() => { applyMode("review"); close(); }} />
                <MenuItem icon="immersive" label={<span><b>Просмотр</b><br /><span className="text-[11px] text-[#616161]">Только чтение</span></span>} onClick={() => { applyMode("view"); close(); }} />
              </div>
            )}
          </Pop>
          <Pop align="right" trigger={({ toggle }) => <button className="pill primary" onClick={toggle}><Icon name="share" size={14} color="#fff" />Поделиться<Icon name="chevD" size={10} color="#fff" /></button>}>
            {(close) => (
              <div style={{ width: 250 }}>
                <MenuItem icon="exportDoc" label="Скачать как DOCX" onClick={() => { saveDocx(); close(); }} />
                <MenuItem icon="exportDoc" label="Скачать как HTML" onClick={() => { saveHtml(); close(); }} />
                <MenuItem icon="copy" label="Скопировать текст" onClick={() => { navigator.clipboard?.writeText(ed.getText()); toast("Текст скопирован"); close(); }} />
                <MenuItem icon="print" label="Печать / PDF" onClick={() => { printDoc(); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </nav>

      {/* ===== ribbon ===== */}
      {!collapsed && (
        <section className="ribbon no-print" role="toolbar">
          <div className="ribbon-body">{tab !== "Файл" && <Ribbon tab={tab} c={ctx} />}</div>
          <button className="ribbon-collapse" onClick={() => setCollapsed(true)} title="Свернуть ленту"><Icon name="chevD" size={12} /></button>
        </section>
      )}
      {collapsed && <button className="ribbon-expand no-print" onClick={() => setCollapsed(false)} title="Развернуть ленту"><Icon name="chevU" size={12} /></button>}

      {/* ===== body ===== */}
      <div className="body">
        {leftPane && (
          <aside className="pane pane-left no-print">
            <div className="pane-head"><b>{leftPane === "nav" ? "Навигация" : "Поиск и замена"}</b><button className="x" onClick={() => setLeftPane(null)}><Icon name="close" size={14} /></button></div>
            {leftPane === "nav" ? (
              <div className="pane-body">
                {headings.length ? headings.map((h, i) => (
                  <button key={i} className="nav-item" style={{ paddingLeft: 8 + (Number(h.tagName[1]) - 1) * 14 }} onClick={() => h.scrollIntoView({ block: "start", behavior: "smooth" })}>{h.textContent || "(пустой заголовок)"}</button>
                )) : <p className="text-[12px] text-[#616161] p-2">Заголовки появятся здесь. Примените стиль «Заголовок 1–3» на вкладке «Главная».</p>}
              </div>
            ) : (
              <FindPane ed={ed} replaceMode={replaceMode} setReplaceMode={setReplaceMode} toast={toast} />
            )}
          </aside>
        )}
        <button className="nav-toggle no-print" onClick={() => setLeftPane(leftPane === "nav" ? null : "nav")} title="Навигация по документу"><Icon name="sidebarLeft" size={18} color="#242424" /></button>

        <div className="canvas" ref={canvasRef} onScroll={() => { force((n) => n + 1); setMini(null); }}>
          {view.ruler && <Ruler c={ctx} width={pageDims.w * zoomF} />}
          <div className="page-outer" style={{ width: pageDims.w * zoomF, height: pages * pageDims.h * zoomF }}>
            <div className="page-scale" style={{ width: pageDims.w, transform: `scale(${zoomF})` }}>
              <div className={"page" + (page.borders ? " bordered" : "")} style={{ width: pageDims.w, minHeight: pages * pageDims.h, background: page.color }} onMouseDown={onSheetMouseDown}>
                <div ref={innerRef} className="page-inner" style={{ padding: `${m.t * CM}px ${m.r * CM}px ${m.b * CM}px ${m.l * CM}px` }}>
                  <div
                    ref={ed.ref}
                    className={`editor ${page.lineNumbers ? "ln" : ""} ${view.marks ? "marks" : ""} mk-${markup}`}
                    style={{ columnCount: page.columns, columnGap: "1cm" }}
                    contentEditable={mode !== "view"}
                    suppressContentEditableWarning
                    spellCheck={spell}
                    onClick={onEditorClick}
                    onDoubleClick={(e) => { const mt = (e.target as HTMLElement).closest<HTMLElement>(".aw-math"); if (mt) { e.preventDefault(); openEquation(mt); return; } const g = (e.target as HTMLElement).closest("[data-nid]"); if (g && sa.el) window.dispatchEvent(new CustomEvent("sa-edit", { detail: g.getAttribute("data-nid") })); }}
                    onMouseDown={() => { setMini(null); setMenu(null); }}
                    onMouseUp={(e) => { if (e.button !== 0) return; setTimeout(() => { const s = window.getSelection(); const r = ed.ref.current; if (s && r && !s.isCollapsed && s.rangeCount && r.contains(s.anchorNode) && s.toString().trim() && !(s.anchorNode as HTMLElement).closest?.(".smartart")) { const b = s.getRangeAt(0).getBoundingClientRect(); setMini({ x: b.left, y: Math.max(64, b.top - 70) }); } }, 15); }}
                    onKeyUp={() => undefined}
                    data-placeholder={ed.empty ? "Начните вводить текст…" : ""}
                    lang="ru"
                  />
                </div>
                {Array.from({ length: pages }, (_, k) => (
                  <div key={k}>
                    {k > 0 && <div className="page-sep no-print" style={{ top: k * pageDims.h }}><span>Страница {k + 1}</span></div>}
                    {(hf.header || view.headers) && (
                      <div className={"hf hf-h" + (view.headers ? " show" : "")} style={{ top: k * pageDims.h + 40, left: m.l * CM, right: m.r * CM }}>
                        {k === 0 && view.headers ? (
                          <div className="hf-edit" data-ph="Верхний колонтитул" contentEditable suppressContentEditableWarning onBlur={(e) => setHF({ header: e.currentTarget.innerHTML })} dangerouslySetInnerHTML={{ __html: hf.header }} />
                        ) : (
                          <div dangerouslySetInnerHTML={{ __html: fillPage(hf.header, k) }} />
                        )}
                      </div>
                    )}
                    {(hf.footer || view.headers) && (
                      <div className={"hf hf-f" + (view.headers ? " show" : "")} style={{ top: (k + 1) * pageDims.h - 40 - 28, left: m.l * CM, right: m.r * CM }}>
                        {k === 0 && view.headers ? (
                          <div className="hf-edit" data-ph="Нижний колонтитул" contentEditable suppressContentEditableWarning onBlur={(e) => setHF({ footer: e.currentTarget.innerHTML })} dangerouslySetInnerHTML={{ __html: hf.footer }} />
                        ) : (
                          <div dangerouslySetInnerHTML={{ __html: fillPage(hf.footer, k) }} />
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {view.comments && (
          <aside className="pane pane-right no-print">
            <div className="pane-head"><b>Примечания</b><button className="x" onClick={() => toggleView("comments")}><Icon name="close" size={14} /></button></div>
            <div className="pane-body">
              {!comments.length && <p className="text-[12px] text-[#616161] p-2">Нет примечаний. Выделите текст и нажмите «Создать примечание».</p>}
              {comments.map((c) => (
                <div key={c.id} className={"cm-card" + (activeComment === c.id ? " active" : "") + (c.resolved ? " resolved" : "")} onClick={() => gotoComment(c.id)}>
                  <div className="cm-head"><span className="cm-av">1M</span><div><b>{c.author}</b><div className="cm-time">{c.time}</div></div></div>
                  <div className="cm-quote">«{c.quote}»</div>
                  <div className="cm-text">{c.text}</div>
                  {c.replies.map((r, i) => <div key={i} className="cm-reply"><b>Вы:</b> {r.text}</div>)}
                  <div className="cm-actions">
                    <button onClick={(e) => { e.stopPropagation(); ask("Ответ", [{ key: "t", label: "Ваш ответ", type: "textarea" }], "Ответить").then((r) => r?.t && setComments((l) => l.map((x) => (x.id === c.id ? { ...x, replies: [...x.replies, { text: r.t, time: "" }] } : x)))); }}>Ответить</button>
                    <button onClick={(e) => { e.stopPropagation(); setComments((l) => l.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x))); }}>{c.resolved ? "Открыть" : "Решить"}</button>
                    <button onClick={(e) => { e.stopPropagation(); deleteComment(c.id); }}>Удалить</button>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      {/* ===== status bar ===== */}
      <footer className="statusbar no-print">
        <div className="sb-left">
          <span>Страница {pageNum} из {pages}</span>
          <span>Число слов: {ed.stats.words}</span>
          <span>{langLabel}</span>
          <span>Предложения Редактора: отображено</span>
        </div>
        <div className="flex-1" />
        <div className="sb-right">
          <span className="sb-view" role="img" aria-label="Режим просмотра: разметка страницы" title="Режим просмотра: разметка страницы (другие режимы недоступны)"><Icon name="page" size={16} color="#242424" /></span>
          <button className="sb-btn" onClick={() => setZoom(Math.max(10, zoom - 10))} title="Уменьшить"><Icon name="minus" size={18} color="#424242" /></button>
          <input type="range" className="sb-slider" min={10} max={400} value={zoom} onChange={(e) => setZoom(+e.target.value)} style={{ ["--p" as string]: `${((zoom - 10) / 390) * 100}%` }} />
          <button className="sb-btn" onClick={() => setZoom(Math.min(400, zoom + 10))} title="Увеличить"><Icon name="plus" size={18} color="#424242" /></button>
          <button className="sb-zoom" onClick={() => setZoom(100)} title="Масштаб 100%">{zoom}%</button>
          <button className="sb-fit" onClick={fitWidth}><Icon name="fitWidth" size={16} color="#424242" />По ширине</button>
          <button className="sb-feedback" onClick={() => ask("Отзыв", [{ key: "t", label: "Ваш отзыв (будет сохранён только на этом устройстве)", type: "textarea" }], "Сохранить").then((r) => r?.t && toast(saveFeedbackLocally(r.t)))}>Отправить отзыв в корпорацию Майкрософт</button>
        </div>
      </footer>

      {/* ===== dictation pill ===== */}
      {dict.state !== "ready" && (
        <div className={"dict-pill no-print " + dict.state}>
          <span className={"mic-dot" + (dict.state === "listening" ? " pulse" : "")}><Icon name="mic" size={16} color="#fff" /></span>
          <div className="dict-txt">
            <b>{dictLabel[dict.state]}</b> · {langLabel}
            <div className="dict-int">{dict.state === "error" ? dict.error : dict.interim || (dict.state === "listening" ? "Говорите…" : "")}</div>
          </div>
          {dict.state !== "error" && <button onClick={dict.pause}>{dict.state === "paused" ? "Продолжить" : "Пауза"}</button>}
          <button onClick={dict.toggle}>{dict.state === "error" ? "Закрыть" : "Стоп"}</button>
        </div>
      )}

      <CtxMenuHost c={ctx} menu={menu} close={closeMenu} />
      {mini && !menu && <div className="ctx-layer no-print"><MiniToolbar c={ctx} x={mini.x} y={mini.y} /></div>}
      <SADialog c={ctx} />
      <TextPane c={ctx} />
      <SAOverlays c={ctx} />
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
      {view.immersive && <Immersive html={ed.getHTML()} close={() => toggleView("immersive")} />}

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
                        <span className="clr-row"><input type="color" value={askState.values[f.key] || "#000000"} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.value } })} /><button type="button" className="btn" onClick={() => setAskState({ ...askState, values: { ...askState.values, [f.key]: "" } })}>Нет</button><span className="clr-v">{askState.values[f.key] || "не задан"}</span></span>
                      ) : (
                        <span className={f.unit ? "inp-unit" : "inp-plain"}><input autoFocus={i === 0} type={f.type === "number" ? "number" : "text"} step={f.step ?? "any"} value={askState.values[f.key]} onChange={(e) => setAskState({ ...askState, values: { ...askState.values, [f.key]: e.target.value } })} />{f.unit && <em>{f.unit}</em>}</span>
                      )}
                    </>
                  )}
                </label>
              ))}
            </div>
            <div className="modal-f">
              <button type="button" className="btn" onClick={() => { askState.resolve(null); setAskState(null); }}>Отмена</button>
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
            <div className="modal-f"><button className="btn primary" onClick={() => setInfoState(null)}>Закрыть</button></div>
          </div>
        </div>
      )}
      {versionsOpen && (
        <div className="modal-back" onMouseDown={(e) => e.stopPropagation()}>
          <div className="modal" style={{ width: 460 }}>
            <div className="modal-h">Журнал версий</div>
            <div className="modal-b" style={{ maxHeight: 320, overflowY: "auto" }}>
              {(() => {
                const list: { t: string; html: string; words: number }[] = JSON.parse(localStorage.getItem(LS_VER) || "[]");
                if (!list.length) return <p className="text-[13px] text-[#616161]">Версий пока нет. Версия создаётся при каждом сохранении в DOCX и при создании нового документа.</p>;
                return list.map((v, i) => (
                  <div key={i} className="ver-row"><span>{new Date(v.t).toLocaleString("ru-RU")} · слов: {v.words}</span><button className="btn" onClick={() => { snapshot(); ed.setHTML(v.html); ed.bump(); setVersionsOpen(false); toast("Версия восстановлена"); }}>Восстановить</button></div>
                ));
              })()}
            </div>
            <div className="modal-f"><button className="btn primary" onClick={() => setVersionsOpen(false)}>Закрыть</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- sub components ---------------- */
function FileMenu(p: {
  close: () => void; saved: boolean; newDoc: () => void; openFile: () => void; saveDocx: () => void; saveHtml: () => void; saveTxt: () => void; print: () => void;
  rename: () => void; versions: () => void; stats: () => void; del: () => void; copyText: () => void; mail: () => void; toast: (m: string) => void;
}) {
  const go = (f: () => void) => () => { p.close(); f(); };
  const Sub = ({ children }: { children: ReactNode }) => <div className="menu-pop submenu" style={{ width: 250 }}>{children}</div>;
  return (
    <div style={{ width: 260 }} className="file-menu">
      <div className="file-auto"><Icon name="cloudOk" size={16} /><span>{p.saved ? "Автоматически сохранено локально" : "Сохранение…"}</span></div>
      <div className="has-sub"><MenuItem icon="newDoc" label="Создать" chevron onClick={go(p.newDoc)} /><Sub><MenuItem icon="page" label="Пустой документ" onClick={go(p.newDoc)} /></Sub></div>
      <div className="has-sub"><MenuItem icon="open" label="Открыть" chevron onClick={go(p.openFile)} /><Sub><MenuItem icon="open" label="Открыть файл (.docx, .html, .txt)…" hint="Ctrl+O" onClick={go(p.openFile)} /></Sub></div>
      <MenuSep />
      <div className="has-sub"><MenuItem icon="share" label="Общий доступ" chevron /><Sub><MenuItem icon="copy" label="Скопировать текст" onClick={go(p.copyText)} /><MenuItem icon="markRead" label="Отправить по почте" onClick={go(p.mail)} /></Sub></div>
      <div className="has-sub"><MenuItem icon="copyDoc" label="Создать копию" chevron /><Sub><MenuItem icon="save" label="Скачать копию (.docx)" hint="Ctrl+S" onClick={go(p.saveDocx)} /><MenuItem icon="save" label="Скачать копию (.html)" onClick={go(p.saveHtml)} /></Sub></div>
      <div className="has-sub"><MenuItem icon="exportDoc" label="Экспорт" chevron /><Sub><MenuItem icon="save" label="Документ Word (.docx)" onClick={go(p.saveDocx)} /><MenuItem icon="print" label="PDF (через печать)" onClick={go(p.print)} /><MenuItem icon="save" label="Веб-страница (.html)" onClick={go(p.saveHtml)} /><MenuItem icon="save" label="Простой текст (.txt)" onClick={go(p.saveTxt)} /></Sub></div>
      <MenuItem icon="print" label="Печать" hint="Ctrl+P" onClick={go(p.print)} />
      <MenuSep />
      <MenuItem icon="rename" label="Переименовать" onClick={go(p.rename)} />
      <MenuItem icon="move" label="Переместить файл" onClick={go(() => p.toast("Перемещение недоступно: файлы хранятся локально"))} />
      <MenuItem icon="history" label="Журнал версий" onClick={go(p.versions)} />
      <MenuItem icon="trash" label="Удалить" danger onClick={go(p.del)} />
      <div className="has-sub"><MenuItem icon="info" label="Сведения" chevron /><Sub><MenuItem icon="stats" label="Статистика документа" onClick={go(p.stats)} /></Sub></div>
    </div>
  );
}

function FindPane({ ed, replaceMode, setReplaceMode, toast }: { ed: ReturnType<typeof useEditor>; replaceMode: boolean; setReplaceMode: (b: boolean) => void; toast: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [r, setR] = useState("");
  const [cs, setCs] = useState(false);
  const count = useMemo(() => ed.countMatches(q, cs), [q, cs, ed.version]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pane-body p-3 text-[13px]">
      <input id="find-input" className="inp" placeholder="Найти в документе" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ed.findNext(q, cs, e.shiftKey)} />
      <div className="flex items-center gap-2 my-2">
        <button className="btn btn-icon" title="Предыдущее совпадение" aria-label="Предыдущее совпадение" onClick={() => ed.findNext(q, cs, true)}><Icon name="chevU" size={16} /></button>
        <button className="btn btn-icon" title="Следующее совпадение" aria-label="Следующее совпадение" onClick={() => ed.findNext(q, cs)}><Icon name="chevD" size={16} /></button>
        <span className="text-[#616161]">{q ? `Найдено: ${count}` : ""}</span>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={cs} onChange={(e) => setCs(e.target.checked)} />Учитывать регистр</label>
      <label className="flex items-center gap-2 mt-1"><input type="checkbox" checked={replaceMode} onChange={(e) => setReplaceMode(e.target.checked)} />Заменить</label>
      {replaceMode && (
        <div className="mt-2">
          <input className="inp" placeholder="Заменить на" value={r} onChange={(e) => setR(e.target.value)} />
          <div className="flex gap-2 mt-2">
            <button className="btn" onClick={() => ed.replaceOne(q, r, cs)}>Заменить</button>
            <button className="btn" onClick={() => toast(`Заменено: ${ed.replaceAll(q, r, cs)}`)}>Заменить все</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Immersive({ html, close }: { html: string; close: () => void }) {
  const [size, setSize] = useState(22);
  const [speaking, setSpeaking] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const speak = () => {
    const s = window.speechSynthesis;
    if (!s) return;
    if (speaking) { s.cancel(); setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(ref.current?.innerText || "");
    u.lang = "ru-RU";
    u.onend = () => setSpeaking(false);
    s.speak(u);
    setSpeaking(true);
  };
  return (
    <div className="immersive" onMouseDown={(e) => e.stopPropagation()}>
      <div className="imm-bar">
        <button className="btn" onClick={speak}>{speaking ? "■ Остановить" : "▶ Читать вслух"}</button>
        <button className="btn" onClick={() => setSize((s) => Math.max(14, s - 2))}>A−</button>
        <button className="btn" onClick={() => setSize((s) => Math.min(44, s + 2))}>A+</button>
        <div className="flex-1" />
        <button className="btn primary" onClick={close}>Закрыть средство чтения</button>
      </div>
      <div className="imm-body"><div ref={ref} className="imm-text editor" style={{ fontSize: size }} dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}
