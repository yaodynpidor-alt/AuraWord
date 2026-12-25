"use client";
import { FileText, Redo2, Save, Search, Undo2 } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BLOCK_SEL, blocksInRange, cleanHtml, currentRange, deletionRange, elementOf, findRanges, fixFontSizes, getOffsets,
  layoutPages, mapTextInRange, normalizeEditor, renumberFootnotes, sanitizeHtml, setHighlights, setOffsets, stripGaps, textStats, wrapSelection,
} from "@/lib/dom";
import { buildChartHtml, buildDiagramHtml, type ChartData, type ChartType, type DiagramKind } from "@/lib/chart";
import type { DocxMeta } from "@/lib/docxAugment";
import { useSettings, type Settings } from "@/lib/settings";
import {
  buildTableHtml, deleteCol, deleteRow, equalizeCols, equalizeRows, insertCol, insertRow, mergeCells, restyleTable,
  setBorders, sortTable, splitCell, type Cell,
} from "@/lib/tables";
import { CM, DEFAULT_PAGE, GAP, SIZES, THEMES, pageDims, type CommentItem, type DocState, type PageSettings } from "@/lib/types";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
import { Backstage } from "./Backstage";
import { Dialogs, FindPanel, type DialogState } from "./Dialogs";
import { Ribbon, ribbonTabs } from "./Ribbon";
import { Ruler } from "./Ruler";
import { Btn } from "./ui";

export type Fmt = {
  bold: boolean; italic: boolean; underline: boolean; strike: boolean; sub: boolean; sup: boolean;
  ul: boolean; ol: boolean; left: boolean; center: boolean; right: boolean; justify: boolean;
  font: string; size: number; style: string; painter: "off" | "once" | "multi";
};
export type Command = {
  id: string; label: string; desc: string; shortcut?: string; group: string;
  run: () => void; active?: () => boolean; enabled?: () => boolean;
};
export type Toast = { msg: string; kind: "info" | "error" | "ok" } | null;
export type DocListItem = { id: number; title: string; pinned: number; updatedAt: string };
type Snap = { html: string; sel: [number, number] | null; page: string };

const EMPTY_FMT: Fmt = {
  bold: false, italic: false, underline: false, strike: false, sub: false, sup: false, ul: false, ol: false,
  left: true, center: false, right: false, justify: false, font: "Calibri", size: 11, style: "normal", painter: "off",
};

export const STYLE_DEFS: { id: string; name: string; tag: string; cls: string }[] = [
  { id: "normal", name: "Обычный", tag: "p", cls: "" },
  { id: "nospace", name: "Без интервала", tag: "p", cls: "nospace" },
  { id: "title", name: "Название", tag: "p", cls: "title" },
  { id: "subtitle", name: "Подзаголовок", tag: "p", cls: "subtitle" },
  { id: "h1", name: "Заголовок 1", tag: "h1", cls: "" },
  { id: "h2", name: "Заголовок 2", tag: "h2", cls: "" },
  { id: "h3", name: "Заголовок 3", tag: "h3", cls: "" },
  { id: "h4", name: "Заголовок 4", tag: "h4", cls: "" },
  { id: "h5", name: "Заголовок 5", tag: "h5", cls: "" },
  { id: "h6", name: "Заголовок 6", tag: "h6", cls: "" },
  { id: "quote", name: "Цитата", tag: "blockquote", cls: "" },
  { id: "intense", name: "Выделенная цитата", tag: "blockquote", cls: "intense" },
  { id: "caption", name: "Название объекта", tag: "p", cls: "caption" },
];

const blankDoc = (): DocState => ({ id: null, title: "Документ1", page: { ...DEFAULT_PAGE, margins: { ...DEFAULT_PAGE.margins } }, language: "ru-RU", comments: [] });

export type App = ReturnType<typeof useAppInternal>;

function useAppInternal() {
  const { settings, setSettings, loaded } = useSettings();
  const edRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [doc, setDocState] = useState<DocState>(blankDoc);
  const docRef = useRef(doc);
  const [dirty, setDirty] = useState(false);
  const revRef = useRef(0);
  const savedRev = useRef(0);
  const [saveMsg, setSaveMsg] = useState<{ kind: "saved" | "saving" | "error" | "new"; text: string }>({ kind: "new", text: "Не сохранён" });
  const [fmt, setFmt] = useState<Fmt>(EMPTY_FMT);
  const [zoom, setZoomState] = useState(1);
  const zoomRef = useRef(1);
  const [layout, setLayout] = useState({ pages: 1, stride: 1123 + GAP, contentH: 900 });
  const [curPage, setCurPage] = useState(1);
  const [stats, setStats] = useState({ words: 0, chars: 0, charsWithSpaces: 0, paragraphs: 0 });
  const [tab, setTab] = useState("home");
  const [backstage, setBackstage] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toast, setToastState] = useState<Toast>(null);
  const [tableEl, setTableEl] = useState<HTMLTableElement | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [navTab, setNavTab] = useState<"headings" | "pages" | "results">("headings");
  const [showComments, setShowComments] = useState(false);
  const [showFind, setShowFind] = useState(false);
  const [headings, setHeadings] = useState<{ level: number; text: string; idx: number }[]>([]);
  const [liveCids, setLiveCids] = useState<number[]>([]);
  const [activeCid, setActiveCid] = useState<number | null>(null);
  const [find, setFindState] = useState({ q: "", r: "", matchCase: false, whole: false, count: 0, cur: 0 });
  const findRef = useRef(find);
  const [indents, setIndents] = useState({ left: 0, first: 0, right: 0 });
  const [docs, setDocs] = useState<DocListItem[]>([]);
  const [painterState, setPainterState] = useState<"off" | "once" | "multi">("off");
  const painter = useRef<Record<string, unknown> | null>(null);

  const hist = useRef<{ stack: Snap[]; idx: number }>({ stack: [], idx: -1 });
  const commitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const layoutTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savedRange = useRef<Range | null>(null);
  const pendingSize = useRef<number | null>(null);
  const composing = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  docRef.current = doc;

  const toastMsg = useCallback((msg: string, kind: "info" | "error" | "ok" = "info") => {
    setToastState({ msg, kind });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState(null), kind === "error" ? 7000 : 3500);
  }, []);

  const updateDoc = useCallback((patch: Partial<DocState>) => {
    docRef.current = { ...docRef.current, ...patch };
    setDocState(docRef.current);
  }, []);

  /* ---------- layout / stats ---------- */
  const runLayout = useCallback(() => {
    const ed = edRef.current;
    if (!ed || composing.current) return;
    const p = docRef.current.page;
    if (settingsRef.current.viewMode === "web") {
      stripGaps(ed);
      ed.style.minHeight = "";
      const res = { pages: 1, stride: pageDims(p).h + GAP, contentH: pageDims(p).h };
      setLayout((prev) => (prev.pages === 1 ? prev : res));
      return;
    }
    const res = layoutPages(ed, p, zoomRef.current);
    const total = res.pages * res.stride - GAP;
    ed.style.minHeight = Math.max(total, pageDims(p).h) + "px";
    setLayout((prev) => (prev.pages === res.pages && prev.stride === res.stride && prev.contentH === res.contentH ? prev : res));
  }, []);
  const scheduleLayout = useCallback((ms = 120) => {
    clearTimeout(layoutTimer.current);
    layoutTimer.current = setTimeout(runLayout, ms);
  }, [runLayout]);

  const refreshInfo = useCallback(() => {
    const ed = edRef.current;
    if (!ed) return;
    const s = textStats(ed.textContent ?? "");
    setStats({ ...s, paragraphs: ed.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,blockquote").length });
    const hs: { level: number; text: string; idx: number }[] = [];
    ed.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((h, idx) => {
      if (h.textContent?.trim()) hs.push({ level: Number(h.tagName[1]), text: h.textContent.trim(), idx });
    });
    setHeadings(hs);
    setLiveCids(Array.from(ed.querySelectorAll<HTMLElement>("span.aw-comment")).map((e) => Number(e.dataset.cid)));
  }, []);

  /* ---------- history ---------- */
  const markDirty = useCallback(() => {
    revRef.current++;
    setDirty(true);
    setSaveMsg((m) => (m.kind === "new" ? m : { kind: "new", text: docRef.current.id ? "Есть несохранённые изменения" : "Не сохранён" }));
  }, []);

  const writeRecovery = useCallback(() => {
    clearTimeout(recTimer.current);
    recTimer.current = setTimeout(() => {
      const ed = edRef.current;
      if (!ed) return;
      const d = docRef.current;
      try {
        localStorage.setItem("auraword.recovery", JSON.stringify({ doc: d, html: cleanHtml(ed), ts: Date.now() }));
      } catch {
        /* quota exceeded: recovery unavailable */
      }
    }, 800);
  }, []);

  const pushState = useCallback((initial = false) => {
    const ed = edRef.current;
    if (!ed) return;
    clearTimeout(commitTimer.current);
    commitTimer.current = undefined;
    normalizeEditor(ed);
    const html = cleanHtml(ed);
    const page = JSON.stringify(docRef.current.page);
    const h = hist.current;
    const top = h.stack[h.idx];
    if (top && top.html === html && top.page === page) return;
    h.stack.splice(h.idx + 1);
    h.stack.push({ html, sel: getOffsets(ed), page });
    if (h.stack.length > 300) h.stack.shift();
    h.idx = h.stack.length - 1;
    if (!initial) {
      markDirty();
      writeRecovery();
    }
    refreshInfo();
    scheduleLayout();
    if (findRef.current.q) scheduleFind();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = useCallback(() => {
    if (commitTimer.current) pushState();
  }, [pushState]);

  const restoreSnap = useCallback((s: Snap) => {
    const ed = edRef.current;
    if (!ed) return;
    ed.innerHTML = s.html;
    updateDoc({ page: JSON.parse(s.page) as PageSettings });
    ed.focus({ preventScroll: true });
    setOffsets(ed, s.sel);
    markDirty();
    refreshInfo();
    scheduleLayout(30);
    writeRecovery();
  }, [markDirty, refreshInfo, scheduleLayout, updateDoc, writeRecovery]);

  const undo = useCallback(() => {
    flush();
    const h = hist.current;
    if (h.idx > 0) {
      h.idx--;
      restoreSnap(h.stack[h.idx]);
    }
  }, [flush, restoreSnap]);
  const redo = useCallback(() => {
    flush();
    const h = hist.current;
    if (h.idx < h.stack.length - 1) {
      h.idx++;
      restoreSnap(h.stack[h.idx]);
    }
  }, [flush, restoreSnap]);

  const schedulePush = useCallback(() => {
    clearTimeout(commitTimer.current);
    commitTimer.current = setTimeout(() => pushState(), 400);
  }, [pushState]);

  /* ---------- selection helpers ---------- */
  const focusEditor = useCallback(() => {
    const ed = edRef.current;
    if (!ed) return;
    if (!currentRange(ed) && savedRange.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(savedRange.current);
    }
    ed.focus({ preventScroll: true });
  }, []);

  const exec = useCallback((cmd: string, val?: string, css = false) => {
    focusEditor();
    flush();
    document.execCommand("styleWithCSS", false, css ? "true" : "false");
    document.execCommand(cmd, false, val);
    schedulePush();
  }, [focusEditor, flush, schedulePush]);

  const edit = useCallback((fn: () => string | void) => {
    const ed = edRef.current;
    if (!ed) return;
    focusEditor();
    flush();
    stripGaps(ed);
    const err = fn();
    if (typeof err === "string") toastMsg(err, "error");
    pushState();
  }, [flush, focusEditor, pushState, toastMsg]);

  const getBlocks = useCallback((): HTMLElement[] => {
    const ed = edRef.current;
    const r = currentRange(ed) ?? savedRange.current;
    if (!ed || !r) return [];
    return blocksInRange(ed, r);
  }, []);

  const editBlocks = useCallback((fn: (b: HTMLElement) => void) => {
    edit(() => {
      const bs = getBlocks();
      if (!bs.length) return "Поставьте курсор в абзац";
      bs.forEach(fn);
    });
  }, [edit, getBlocks]);

  /* ---------- format state ---------- */
  const updateFmt = useCallback(() => {
    const ed = edRef.current;
    const r = currentRange(ed);
    if (!ed || !r) return;
    savedRange.current = r.cloneRange();
    const q = (c: string) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    const el = elementOf(r.startContainer);
    let font = "";
    try {
      font = document.queryCommandValue("fontName").split(",")[0].replace(/["']/g, "").trim();
    } catch {
      /* ignore */
    }
    let size = docRef.current.page.fontSize;
    if (el) size = Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.75 * 2) / 2;
    const blk = el?.closest(BLOCK_SEL);
    let style = "normal";
    if (blk) {
      const cls = Array.from(blk.classList);
      const def = STYLE_DEFS.find((s) => s.tag === blk.tagName.toLowerCase() && (s.cls ? cls.includes(s.cls) : true) && (s.cls || !cls.some((c) => ["title", "subtitle", "nospace", "caption", "intense"].includes(c))));
      if (def) style = def.id;
      const bq = blk.closest("li,p,blockquote,h1,h2,h3,h4,h5,h6") as HTMLElement | null;
      const cs = bq ? getComputedStyle(bq) : null;
      if (cs) setIndents({ left: parseFloat(cs.marginLeft) || 0, first: parseFloat(cs.textIndent) || 0, right: parseFloat(cs.marginRight) || 0 });
    }
    setFmt((f) => ({
      ...f, bold: q("bold"), italic: q("italic"), underline: q("underline"), strike: q("strikeThrough"), sub: q("subscript"), sup: q("superscript"),
      ul: q("insertUnorderedList"), ol: q("insertOrderedList"), left: q("justifyLeft"), center: q("justifyCenter"), right: q("justifyRight"), justify: q("justifyFull"),
      font: font || docRef.current.page.fontFamily, size, style,
    }));
    const t = el?.closest("table") as HTMLTableElement | null;
    setTableEl(t && ed.contains(t) ? t : null);
    const z = zoomRef.current;
    const rect = (r.collapsed && el ? el : r).getBoundingClientRect();
    const edRect = ed.getBoundingClientRect();
    const { stride } = layoutRef.current;
    setCurPage(Math.max(1, Math.floor((rect.top - edRect.top) / z / stride) + 1));
    const cm = el?.closest<HTMLElement>("span.aw-comment");
    if (cm) setActiveCid(Number(cm.dataset.cid));
  }, []);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  /* ---------- find ---------- */
  const doFindRef = useRef<() => Range[]>(() => []);
  const computeMatches = useCallback(() => {
    const ed = edRef.current;
    const f = findRef.current;
    if (!ed || !f.q) {
      setHighlights("aw-find", []);
      setHighlights("aw-find-cur", []);
      return [];
    }
    const ranges = findRanges(ed, f.q, f.matchCase, f.whole);
    setHighlights("aw-find", ranges);
    return ranges;
  }, []);
  doFindRef.current = computeMatches;
  const findTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function scheduleFind() {
    clearTimeout(findTimer.current);
    findTimer.current = setTimeout(() => {
      const m = computeMatches();
      setFindState((s) => ({ ...s, count: m.length }));
    }, 150);
  }
  const setFind = useCallback((patch: Partial<typeof find>) => {
    findRef.current = { ...findRef.current, ...patch };
    setFindState(findRef.current);
    if ("q" in patch || "matchCase" in patch || "whole" in patch) {
      const m = computeMatches();
      findRef.current = { ...findRef.current, count: m.length, cur: 0 };
      setFindState(findRef.current);
    }
  }, [computeMatches]);

  const scrollToRange = useCallback((r: Range) => {
    const sc = scrollRef.current;
    if (!sc) return;
    const rect = r.getBoundingClientRect();
    const sr = sc.getBoundingClientRect();
    if (rect.top < sr.top + 60 || rect.bottom > sr.bottom - 40) sc.scrollTop += rect.top - sr.top - sr.height / 3;
  }, []);

  const findStep = useCallback((dir: 1 | -1) => {
    const ed = edRef.current;
    if (!ed) return;
    const f = findRef.current;
    if (!f.q) {
      toastMsg("Введите текст для поиска");
      return;
    }
    const ms = computeMatches();
    if (!ms.length) {
      setFindState((s) => ({ ...s, count: 0, cur: 0 }));
      toastMsg("Совпадений не найдено");
      return;
    }
    const sel = window.getSelection();
    const base = currentRange(ed) ?? savedRange.current;
    let idx = -1;
    if (base) {
      if (dir === 1) idx = ms.findIndex((m) => m.compareBoundaryPoints(Range.START_TO_START, base) > 0 || (m.compareBoundaryPoints(Range.START_TO_START, base) === 0 && !base.collapsed && false));
      else {
        for (let i = ms.length - 1; i >= 0; i--) if (ms[i].compareBoundaryPoints(Range.START_TO_START, base) < 0) { idx = i; break; }
        if (idx === -1) idx = ms.length - 1;
      }
      if (dir === 1 && idx === -1) idx = 0;
    } else idx = 0;
    const m = ms[idx];
    sel?.removeAllRanges();
    sel?.addRange(m);
    savedRange.current = m.cloneRange();
    setHighlights("aw-find-cur", [m]);
    scrollToRange(m);
    setFindState((s) => ({ ...s, count: ms.length, cur: idx + 1 }));
  }, [computeMatches, scrollToRange, toastMsg]);

  const replaceOne = useCallback(() => {
    const ed = edRef.current;
    const f = findRef.current;
    if (!ed || !f.q) return;
    const cur = currentRange(ed) ?? savedRange.current;
    const selText = cur?.toString() ?? "";
    const same = f.matchCase ? selText === f.q : selText.toLowerCase() === f.q.toLowerCase();
    if (same && cur) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(cur);
      ed.focus({ preventScroll: true });
      flush();
      document.execCommand("insertText", false, f.r);
      pushState();
    }
    findStep(1);
  }, [findStep, flush, pushState]);

  const replaceAll = useCallback(() => {
    const ed = edRef.current;
    const f = findRef.current;
    if (!ed || !f.q) return toastMsg("Введите текст для поиска");
    flush();
    const ms = computeMatches();
    if (!ms.length) return toastMsg("Совпадений не найдено");
    ed.focus({ preventScroll: true });
    const sel = window.getSelection();
    for (let i = ms.length - 1; i >= 0; i--) {
      sel?.removeAllRanges();
      sel?.addRange(ms[i]);
      document.execCommand("insertText", false, f.r);
    }
    pushState();
    toastMsg(`Выполнено замен: ${ms.length}`, "ok");
  }, [computeMatches, flush, pushState, toastMsg]);

  /* ---------- zoom ---------- */
  const setZoom = useCallback((z: number) => {
    const v = Math.min(5, Math.max(0.1, Math.round(z * 100) / 100));
    zoomRef.current = v;
    setZoomState(v);
    scheduleLayout(20);
  }, [scheduleLayout]);
  const fitWidth = useCallback(() => {
    const sc = scrollRef.current;
    if (sc) setZoom((sc.clientWidth - 48) / pageDims(docRef.current.page).w);
  }, [setZoom]);
  const fitPage = useCallback(() => {
    const sc = scrollRef.current;
    if (sc) {
      const d = pageDims(docRef.current.page);
      setZoom(Math.min((sc.clientHeight - 60) / d.h, (sc.clientWidth - 48) / d.w));
    }
  }, [setZoom]);

  /* ---------- load / new / save ---------- */
  const loadDoc = useCallback((d: DocState, html: string, asDirty = false) => {
    const ed = edRef.current;
    if (!ed) return;
    docRef.current = d;
    setDocState(d);
    ed.innerHTML = sanitizeHtml(html || "<p><br></p>");
    if (!ed.firstChild) ed.innerHTML = "<p><br></p>";
    hist.current = { stack: [], idx: -1 };
    pushState(true);
    revRef.current = 0;
    savedRev.current = 0;
    setDirty(false);
    if (asDirty) markDirty();
    setSaveMsg(d.id ? { kind: "saved", text: "Сохранён" } : { kind: "new", text: "Не сохранён" });
    setImgEl(null);
    setTableEl(null);
    setFind("q" in findRef.current ? {} : {});
    scheduleLayout(10);
    if (d.id) localStorage.setItem("auraword.lastDoc", String(d.id));
    else localStorage.removeItem("auraword.lastDoc");
  }, [markDirty, pushState, scheduleLayout, setFind]);

  const refreshDocs = useCallback(async () => {
    try {
      const r = await fetch("/api/documents");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setDocs(await r.json());
    } catch (e) {
      toastMsg("Не удалось получить список документов: " + (e as Error).message, "error");
    }
  }, [toastMsg]);

  const saveDoc = useCallback(async (opts: { title?: string; asCopy?: boolean; silent?: boolean; snapshot?: boolean } = {}): Promise<boolean> => {
    const ed = edRef.current;
    if (!ed) return false;
    flush();
    const d = docRef.current;
    const title = (opts.title ?? d.title).trim() || "Документ1";
    const html = cleanHtml(ed);
    const rev = revRef.current;
    setSaveMsg({ kind: "saving", text: "Сохранение…" });
    try {
      let id = d.id;
      const payload = { title, html, page: d.page, comments: d.comments, language: d.language };
      if (id == null || opts.asCopy) {
        const r = await fetch("/api/documents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
        id = j.id as number;
      } else {
        const r = await fetch(`/api/documents/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, snapshot: opts.snapshot }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      }
      updateDoc({ id, title });
      localStorage.setItem("auraword.lastDoc", String(id));
      if (revRef.current === rev) {
        savedRev.current = rev;
        setDirty(false);
        localStorage.removeItem("auraword.recovery");
      }
      const t = new Date().toLocaleTimeString();
      setSaveMsg({ kind: "saved", text: `Сохранён ${t}` });
      if (!opts.silent) toastMsg(`Документ «${title}» сохранён`, "ok");
      return true;
    } catch (e) {
      const msg = (e as Error).message;
      setSaveMsg({ kind: "error", text: "Ошибка сохранения" });
      toastMsg("Не удалось сохранить документ: " + msg, "error");
      return false;
    }
  }, [flush, toastMsg, updateDoc]);

  const save = useCallback(async () => {
    if (docRef.current.id == null) setDialog({ name: "saveas" });
    else await saveDoc({ snapshot: true });
  }, [saveDoc]);

  const guard = useCallback((next: () => void) => {
    flush();
    if (revRef.current !== savedRev.current) setDialog({ name: "unsaved", next });
    else next();
  }, [flush]);

  const newDocument = useCallback(() => guard(() => {
    localStorage.removeItem("auraword.recovery");
    loadDoc(blankDoc(), "<p><br></p>");
    setBackstage(null);
    edRef.current?.focus();
  }), [guard, loadDoc]);

  const openById = useCallback((id: number) => guard(async () => {
    try {
      const r = await fetch(`/api/documents/${id}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      localStorage.removeItem("auraword.recovery");
      loadDoc({ id: j.id, title: j.title, page: { ...DEFAULT_PAGE, ...(j.page ?? {}), margins: { ...DEFAULT_PAGE.margins, ...(j.page?.margins ?? {}) } }, language: j.language, comments: j.comments ?? [] }, j.html);
      setBackstage(null);
    } catch (e) {
      toastMsg("Не удалось открыть документ: " + (e as Error).message, "error");
    }
  }), [guard, loadDoc, toastMsg]);

  const importDocx = useCallback((file: File) => guard(async () => {
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/import/docx", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      const page = { ...blankDoc().page, ...(j.page ?? {}), margins: { ...DEFAULT_PAGE.margins, ...(j.page?.margins ?? {}) } };
      let html = j.html as string;
      const notes = (Array.isArray(j.notes) ? j.notes : []) as { id: number; kind: string; text: string }[];
      const buildSection = (kind: string) => {
        const list = notes.filter((n) => n.kind === kind);
        if (!list.length) return "";
        const anchor = kind === "footnote" ? "fn" : "en";
        return `<section class="aw-footnotes" data-kind="${kind}"><hr>${list
          .map((n, i) => `<p class="aw-fn-entry" data-fn="${n.id}" data-kind="${kind}" id="${anchor}-${i + 1}"><sup>${i + 1}</sup> ${n.text.split(/\n+/).filter(Boolean).map(esc).join("<br>") || "…"}</p>`)
          .join("")}</section>`;
      };
      html += buildSection("footnote") + buildSection("endnote");
      loadDoc({ ...blankDoc(), title: j.title, page, comments: Array.isArray(j.comments) ? j.comments : [] }, html, true);
      setBackstage(null);
      toastMsg(`Импортирован «${file.name}»` + (j.warnings?.length ? `. Предупреждений импорта: ${j.warnings.length}` : ""), j.warnings?.length ? "info" : "ok");
    } catch (e) {
      toastMsg("Ошибка импорта DOCX: " + (e as Error).message, "error");
    }
  }), [guard, loadDoc, toastMsg]);

  const exportHtmlForDocx = useCallback((): { html: string; meta: DocxMeta } => {
    const ed = edRef.current!;
    const c = document.createElement("div");
    c.innerHTML = cleanHtml(ed);
    const meta: DocxMeta = {};
    const st: Record<string, string> = {
      title: "font-size:28pt;margin:0;", subtitle: "font-size:11pt;color:#5a5a5a;", caption: "font-size:9pt;font-style:italic;color:#44546a;", nospace: "margin:0;",
      "aw-h7": "font-size:11pt;font-weight:bold;", "aw-h8": "font-size:11pt;font-weight:bold;font-style:italic;", "aw-h9": "font-size:11pt;",
    };
    c.querySelectorAll<HTMLElement>("p").forEach((p) => {
      for (const k of Object.keys(st)) if (p.classList.contains(k)) p.setAttribute("style", st[k] + (p.getAttribute("style") ?? ""));
    });
    c.querySelectorAll<HTMLElement>("blockquote").forEach((b) => b.setAttribute("style", "font-style:italic;margin-left:40px;margin-right:40px;" + (b.getAttribute("style") ?? "")));
    // Equations: fractions -> (num)/(den), script spans -> real sup/sub.
    c.querySelectorAll<HTMLElement>("span.aw-equation").forEach((eq) => {
      eq.querySelectorAll<HTMLElement>(".eq-frac").forEach((f) => {
        const num = f.querySelector(".eq-num")?.textContent ?? "";
        const den = f.querySelector(".eq-den")?.textContent ?? "";
        f.replaceWith(document.createTextNode(`(${num})/(${den})`));
      });
      eq.querySelectorAll<HTMLElement>("span.eq-sup").forEach((s) => {
        const sup = document.createElement("sup");
        sup.append(...Array.from(s.childNodes));
        s.replaceWith(sup);
      });
      eq.querySelectorAll<HTMLElement>("span.eq-sub").forEach((s) => {
        const sub = document.createElement("sub");
        sub.append(...Array.from(s.childNodes));
        s.replaceWith(sub);
      });
    });
    // Charts: DOCX cannot hold our inline SVG editably — emit the data table.
    c.querySelectorAll<HTMLElement>("div.aw-chart").forEach((ch) => {
      let tableHtml = "";
      try {
        const data = JSON.parse(decodeURIComponent(ch.dataset.chart ?? "")) as ChartData;
        const rows = data.labels.map((l, i) => `<tr><td>${esc(l)}</td><td>${data.values[i] ?? ""}</td></tr>`).join("");
        tableHtml = `<table border="1"><tbody>${rows}</tbody></table>`;
      } catch {
        tableHtml = "";
      }
      if (tableHtml) {
        const wrap = document.createElement("div");
        wrap.innerHTML = tableHtml;
        ch.replaceWith(...Array.from(wrap.childNodes));
      } else ch.remove();
    });
    // TOC field tokens around the cached entries.
    const toc = c.querySelector("[data-toc]");
    if (toc) {
      toc.removeAttribute("contenteditable");
      const paras = Array.from(toc.querySelectorAll("p"));
      const first = paras[0];
      const last = paras[paras.length - 1];
      if (first) first.insertBefore(document.createTextNode("§TOC§"), first.firstChild);
      if (last) last.appendChild(document.createTextNode("§/TOC§"));
      meta.toc = true;
    }
    // Footnotes/endnotes: markers become tokens, entries leave the body.
    const notes: NonNullable<DocxMeta["notes"]> = [];
    c.querySelectorAll<HTMLElement>("section.aw-footnotes p.aw-fn-entry").forEach((entry) => {
      const id = Number(entry.dataset.fn) || 0;
      const kind = entry.dataset.kind === "endnote" ? "endnote" : "footnote";
      const clone = entry.cloneNode(true) as HTMLElement;
      clone.querySelectorAll("sup").forEach((s) => s.remove());
      clone.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
      notes.push({ id, kind, text: (clone.textContent ?? "").trim() });
    });
    if (notes.length) {
      meta.notes = notes;
      c.querySelectorAll<HTMLElement>("sup.aw-fn[data-fn]").forEach((marker) => {
        const id = Number(marker.dataset.fn) || 0;
        const tok = marker.dataset.kind === "endnote" ? `§EN${id}§` : `§FN${id}§`;
        marker.replaceWith(document.createTextNode(tok));
      });
      c.querySelectorAll("section.aw-footnotes").forEach((s) => s.remove());
    }
    // Comments: token-wrapped anchors + structured metadata.
    const comments: NonNullable<DocxMeta["comments"]> = [];
    c.querySelectorAll<HTMLElement>("span.aw-comment[data-cid]").forEach((span) => {
      const cid = Number(span.dataset.cid) || 0;
      const found = docRef.current.comments.find((x) => x.id === cid);
      if (found) comments.push({ id: cid, author: found.author, date: found.date, text: found.text, replies: found.replies });
      span.insertBefore(document.createTextNode(`§CM${cid}§`), span.firstChild);
      span.appendChild(document.createTextNode(`§/CM${cid}§`));
    });
    if (comments.length) meta.comments = comments;
    // Tracked revisions: token-wrapped insertions/deletions.
    const revisions: NonNullable<DocxMeta["revisions"]> = [];
    let revSeq = 0;
    c.querySelectorAll("ins.aw-ins, del.aw-del, ins[data-author], del[data-author]").forEach((el) => {
      const seq = ++revSeq;
      revisions.push({
        id: seq,
        kind: el.tagName === "DEL" ? "del" : "ins",
        author: el.getAttribute("data-author") ?? undefined,
        date: el.getAttribute("data-date") || undefined,
      });
      const upper = el.tagName === "DEL" ? "DEL" : "INS";
      el.insertBefore(document.createTextNode(`§${upper}${seq}§`), el.firstChild);
      el.appendChild(document.createTextNode(`§/${upper}${seq}§`));
    });
    if (revisions.length) meta.revisions = revisions;
    meta.trackChanges = !!docRef.current.page.trackChanges || revisions.length > 0;
    c.querySelectorAll<HTMLElement>("img").forEach((img) => {
      const w = img.style.width || (img.getAttribute("width") ? img.getAttribute("width") + "px" : "");
      if (w) img.setAttribute("width", String(parseInt(w)));
      if (img.style.height && img.style.height !== "auto") img.setAttribute("height", String(parseInt(img.style.height)));
    });
    return { html: c.innerHTML, meta };
  }, []);

  const exportDocx = useCallback(async () => {
    flush();
    const d = docRef.current;
    try {
      const { html, meta } = exportHtmlForDocx();
      const r = await fetch("/api/export/docx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: d.title, html, page: d.page, meta }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
      const warnHeader = r.headers.get("X-AuraWord-Warnings");
      if (warnHeader) {
        try { toastMsg(decodeURIComponent(warnHeader), "info"); } catch { /* ignore */ }
      }
      const blob = await r.blob();
      if (blob.size < 100) throw new Error("Получен пустой файл");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${d.title}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toastMsg(`Файл ${d.title}.docx создан (${Math.round(blob.size / 1024)} КБ)`, "ok");
    } catch (e) {
      toastMsg("Ошибка экспорта DOCX: " + (e as Error).message, "error");
    }
  }, [exportHtmlForDocx, flush, toastMsg]);

  const exportHtmlFile = useCallback(() => {
    flush();
    const d = docRef.current;
    const html = `<!DOCTYPE html><html lang="${d.language}"><head><meta charset="utf-8"><title>${d.title.replace(/</g, "&lt;")}</title></head><body>${cleanHtml(edRef.current!)}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    a.download = `${d.title}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, [flush]);

  const exportTxt = useCallback(() => {
    const d = docRef.current;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([edRef.current!.innerText], { type: "text/plain;charset=utf-8" }));
    a.download = `${d.title}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, []);

  const print = useCallback(() => {
    flush();
    stripGaps(edRef.current!);
    runLayout();
    setBackstage(null);
    setTimeout(() => window.print(), 100);
  }, [flush, runLayout]);

  /* ---------- clipboard ---------- */
  const pasteWith = useCallback(async (mode: "keep" | "merge" | "text") => {
    const ed = edRef.current;
    if (!ed) return;
    focusEditor();
    try {
      let html = "";
      let text = "";
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          if (it.types.includes("text/html")) html = await (await it.getType("text/html")).text();
          if (it.types.includes("text/plain")) text = await (await it.getType("text/plain")).text();
        }
      } else text = await navigator.clipboard.readText();
      flush();
      if (mode !== "text" && html) document.execCommand("insertHTML", false, sanitizeHtml(html, { merge: mode === "merge" }));
      else if (text) document.execCommand("insertText", false, text);
      else toastMsg("Буфер обмена пуст или содержит неподдерживаемый формат", "error");
      schedulePush();
    } catch (e) {
      toastMsg("Браузер не разрешил чтение буфера обмена (" + (e as Error).message + "). Используйте Ctrl+V.", "error");
    }
  }, [flush, focusEditor, schedulePush, toastMsg]);

  /* ---------- formatting actions ---------- */
  const act = useMemo(() => {
    const A = {
      setFont: (name: string) => {
        exec("fontName", name, true);
        setSettings((s) => ({ recentFonts: [name, ...s.recentFonts.filter((f) => f !== name)].slice(0, 5) }));
      },
      setSize: (pt: number) => {
        if (!(pt > 0 && pt < 1639)) return toastMsg("Размер шрифта должен быть от 1 до 1638 пт", "error");
        focusEditor();
        flush();
        const sel = window.getSelection();
        pendingSize.current = pt;
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand("fontSize", false, "7");
        fixFontSizes(edRef.current!, pt);
        if (sel && !sel.isCollapsed) pendingSize.current = null;
        schedulePush();
        setFmt((f) => ({ ...f, size: pt }));
      },
      stepSize: (dir: 1 | -1) => {
        const cur = fmtRef.current.size;
        const next = dir > 0 ? SIZES.find((s) => s > cur) ?? cur + 10 : [...SIZES].reverse().find((s) => s < cur) ?? Math.max(1, cur - 1);
        A.setSize(next);
      },
      color: (c: string | null) => {
        if (!c) return;
        exec("foreColor", c, true);
        setSettings((s) => ({ recentColors: [c, ...s.recentColors.filter((x) => x !== c)].slice(0, 10) }));
      },
      highlight: (c: string | null) => exec("hiliteColor", c ?? "transparent", true),
      clearFormat: () => {
        edit(() => {
          document.execCommand("removeFormat");
          getBlocks().forEach((b) => {
            b.removeAttribute("style");
            b.removeAttribute("class");
            b.querySelectorAll("[style]").forEach((x) => x.removeAttribute("style"));
          });
          getBlocks().forEach((b) => {
            if (/^H[1-6]$|^BLOCKQUOTE$/.test(b.tagName)) A.applyStyle("normal", true);
          });
        });
      },
      applyStyle: (id: string, noEdit = false) => {
        const def = STYLE_DEFS.find((s) => s.id === id);
        if (!def) return;
        const run = () => {
          const ed = edRef.current!;
          const blocks = getBlocks().filter((b) => !b.matches("td,th,li") || true);
          document.execCommand("formatBlock", false, def.tag);
          const bs = blocksInRange(ed, currentRange(ed) ?? savedRange.current ?? document.createRange());
          (bs.length ? bs : blocks).forEach((b) => {
            b.removeAttribute("class");
            if (def.cls) b.classList.add(def.cls);
          });
        };
        if (noEdit) run();
        else edit(run);
      },
      underlineStyle: (style: string) => {
        edit(() => {
          document.execCommand("styleWithCSS", false, "false");
          if (!document.queryCommandState("underline")) document.execCommand("underline");
          const r = currentRange(edRef.current);
          if (!r) return;
          edRef.current!.querySelectorAll<HTMLElement>("u").forEach((u) => {
            if (r.intersectsNode(u)) u.style.textDecorationStyle = style;
          });
        });
      },
      textEffect: (css: string) => {
        edit(() => {
          if (!css) {
            document.execCommand("removeFormat");
            return;
          }
          if (!wrapSelection(css)) return "Выделите текст, к которому применить эффект";
        });
      },
      changeCase: (mode: string) => {
        edit(() => {
          const r = currentRange(edRef.current);
          if (!r || r.collapsed) return "Выделите текст для смены регистра";
          const fns: Record<string, (s: string) => string> = {
            upper: (s) => s.toUpperCase(),
            lower: (s) => s.toLowerCase(),
            title: (s) => s.toLowerCase().replace(/(^|[\s\-"«(])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()),
            sentence: (s) => s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()),
            toggle: (s) => Array.from(s).map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(""),
          };
          mapTextInRange(r, fns[mode]);
        });
      },
      listType: (type: string) => {
        edit(() => {
          const r = currentRange(edRef.current) ?? savedRange.current;
          let list = elementOf(r?.startContainer ?? null)?.closest("ul,ol") as HTMLElement | null;
          if (!list) {
            document.execCommand(type === "disc" || type === "circle" || type === "square" ? "insertUnorderedList" : "insertOrderedList");
            list = elementOf(currentRange(edRef.current)?.startContainer ?? null)?.closest("ul,ol") as HTMLElement | null;
          }
          if (list) list.style.listStyleType = type;
        });
      },
      align: (a: "Left" | "Center" | "Right" | "Full") => exec("justify" + a),
      lineSpacing: (v: number) => editBlocks((b) => (b.style.lineHeight = String(v))),
      spacing: (before: number | null, after: number | null) =>
        editBlocks((b) => {
          if (before != null) b.style.marginTop = before + "pt";
          if (after != null) b.style.marginBottom = after + "pt";
        }),
      indentBy: (leftPt: number) =>
        editBlocks((b) => {
          const cur = parseFloat(b.style.marginLeft) || 0;
          b.style.marginLeft = Math.max(0, cur + leftPt * (96 / 72)) + "px";
        }),
      paragraph: (p: { left?: number; right?: number; first?: number; before?: number; after?: number; line?: number; align?: string; lineRule?: string }) =>
        editBlocks((b) => {
          if (p.left != null) b.style.marginLeft = p.left * CM + "px";
          if (p.right != null) b.style.marginRight = p.right * CM + "px";
          if (p.first != null) b.style.textIndent = p.first * CM + "px";
          if (p.before != null) b.style.marginTop = p.before + "pt";
          if (p.after != null) b.style.marginBottom = p.after + "pt";
          if (p.line != null) b.style.lineHeight = p.lineRule === "exact" ? p.line + "pt" : String(p.line);
          if (p.align) b.style.textAlign = p.align;
        }),
      shade: (c: string | null) => editBlocks((b) => {
        const cells = b.closest("td,th") as HTMLElement | null;
        void cells;
        b.style.backgroundColor = c ?? "";
      }),
      border: (mode: string, color = "#000000", width = 1) =>
        editBlocks((b) => {
          const l = `${width}px solid ${color}`;
          if (mode === "none") b.style.border = "none";
          else if (mode === "all" || mode === "outside") b.style.border = l;
          else if (mode === "inside") return;
          else b.style[("border" + mode[0].toUpperCase() + mode.slice(1)) as "borderTop"] = l;
          if (mode !== "none") b.style.padding = "2px 4px";
        }),
      setIndentFromRuler: (v: { left?: number; first?: number; right?: number }) => {
        editBlocks((b) => {
          if (v.left != null) b.style.marginLeft = v.left + "px";
          if (v.first != null) b.style.textIndent = v.first + "px";
          if (v.right != null) b.style.marginRight = v.right + "px";
        });
      },
      html: (h: string) => {
        focusEditor();
        flush();
        document.execCommand("insertHTML", false, h);
        schedulePush();
      },
      text: (t: string) => {
        focusEditor();
        flush();
        document.execCommand("insertText", false, t);
        schedulePush();
      },
      block: (h: string) => {
        edit(() => {
          const ed = edRef.current!;
          const r = currentRange(ed) ?? savedRange.current;
          let top: Node | null = r ? r.endContainer : null;
          while (top && top.parentNode !== ed) top = top.parentNode;
          const tpl = document.createElement("template");
          tpl.innerHTML = h;
          const frag = tpl.content;
          const kids = Array.from(frag.children) as HTMLElement[];
          const first = kids[0];
          const lastP = [...kids].reverse().find((k) => k.tagName === "P");
          if (top && top.parentNode === ed) {
            const el = top as HTMLElement;
            const empty = el.nodeType === 1 && /^(P|DIV)$/.test(el.tagName) && !el.textContent?.trim() && !el.querySelector("img,table,hr") && !el.classList.contains("page-break");
            ed.insertBefore(frag, empty ? el : el.nextSibling);
            if (empty) el.remove();
          } else ed.appendChild(frag);
          const target = first?.tagName === "TABLE" ? first.querySelector("td,th") : lastP ?? first;
          if (target) {
            const rg = document.createRange();
            rg.setStart(target, 0);
            rg.collapse(true);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(rg);
          }
        });
      },
      table: (r: number, c: number) => A.block(buildTableHtml(r, c)),
      pageBreak: () => A.block('<div class="page-break" contenteditable="false"></div><p><br></p>'),
      blankPage: () => A.block('<div class="page-break" contenteditable="false"></div><p><br></p><div class="page-break" contenteditable="false"></div><p><br></p>'),
      picture: (file: File) => {
        if (!/^image\/(png|jpe?g|gif|bmp|webp|svg\+xml)$/.test(file.type)) return toastMsg("Неподдерживаемый формат изображения: " + (file.type || file.name), "error");
        const fr = new FileReader();
        fr.onerror = () => toastMsg("Не удалось прочитать файл изображения", "error");
        fr.onload = () => {
          const src = String(fr.result);
          const img = new Image();
          img.onload = () => {
            const maxW = (pageDims(docRef.current.page).w - (docRef.current.page.margins.left + docRef.current.page.margins.right) * CM) * 0.98;
            const w = Math.min(img.naturalWidth, maxW);
            A.html(`<img src="${src}" alt="${file.name.replace(/"/g, "")}" style="width:${Math.round(w)}px;height:${Math.round((w * img.naturalHeight) / img.naturalWidth)}px">`);
          };
          img.onerror = () => toastMsg("Файл не является корректным изображением", "error");
          img.src = src;
        };
        fr.readAsDataURL(file);
      },
      link: (url: string, text: string) => {
        focusEditor();
        flush();
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && !text) document.execCommand("createLink", false, url);
        else document.execCommand("insertHTML", false, `<a href="${url.replace(/"/g, "&quot;")}">${(text || url).replace(/</g, "&lt;")}</a>`);
        schedulePush();
      },
      bookmark: (name: string) => A.html(`<a id="bm-${name.replace(/\W/g, "_")}" data-bookmark="${name.replace(/"/g, "")}"></a>`),
      comment: (text: string) => {
        const ed = edRef.current!;
        focusEditor();
        const r = currentRange(ed);
        if (!r || r.collapsed) return toastMsg("Выделите фрагмент текста для комментария", "error");
        flush();
        const id = Math.max(0, ...docRef.current.comments.map((c) => c.id)) + 1;
        const quote = r.toString().slice(0, 80);
        const div = document.createElement("div");
        div.appendChild(r.cloneContents());
        document.execCommand("insertHTML", false, `<span class="aw-comment" data-cid="${id}">${div.innerHTML}</span>`);
        updateDoc({ comments: [...docRef.current.comments, { id, author: settingsRef.current.author, text, date: new Date().toISOString(), resolved: false, quote, replies: [] }] });
        setShowComments(true);
        setActiveCid(id);
        pushState();
        markDirty();
      },
      toc: () => {
        const ed = edRef.current!;
        flush();
        stripGaps(ed);
        runLayout();
        const html = A.buildToc();
        const existing = ed.querySelector("[data-toc]");
        if (existing) {
          existing.innerHTML = html;
          pushState();
        } else A.block(`<div data-toc="1" contenteditable="false" style="margin-bottom:8pt">${html}</div><p><br></p>`);
        scheduleLayout(20);
      },
      buildToc: () => {
        const ed = edRef.current!;
        const edRect = ed.getBoundingClientRect();
        const z = zoomRef.current;
        const { stride } = layoutRef.current;
        let n = 0;
        let h = `<p style="font-size:16pt;color:#2f5496;margin:0 0 6pt">Оглавление</p>`;
        ed.querySelectorAll<HTMLElement>("h1,h2,h3").forEach((x) => {
          if (x.closest("[data-toc]") || !x.textContent?.trim()) return;
          if (!x.id) x.id = "aw-h-" + ++n + "-" + Math.random().toString(36).slice(2, 6);
          const pg = Math.max(1, Math.floor((x.getBoundingClientRect().top - edRect.top) / z / stride) + 1);
          const lvl = Number(x.tagName[1]) - 1;
          h += `<p style="display:flex;margin:0 0 3pt ${lvl * 18}px"><a href="#${x.id}" style="color:inherit;text-decoration:none">${x.textContent.replace(/</g, "&lt;")}</a><span style="flex:1;border-bottom:1px dotted #888;margin:0 4px 4px"></span><span>${pg}</span></p>`;
        });
        if (n === 0 && !ed.querySelector("h1,h2,h3")) h += `<p style="color:#888">Заголовки не найдены. Примените стили «Заголовок 1–3».</p>`;
        return h;
      },
      goToHeading: (idx: number) => {
        const ed = edRef.current!;
        const h = ed.querySelectorAll("h1,h2,h3,h4,h5,h6")[idx] as HTMLElement | undefined;
        if (!h) return;
        const r = document.createRange();
        r.selectNodeContents(h);
        r.collapse(true);
        const sel = window.getSelection();
        ed.focus({ preventScroll: true });
        sel?.removeAllRanges();
        sel?.addRange(r);
        const sc = scrollRef.current!;
        sc.scrollTop += h.getBoundingClientRect().top - sc.getBoundingClientRect().top - 80;
      },
      goToPage: (n: number) => {
        const sc = scrollRef.current;
        if (sc) sc.scrollTop = (n - 1) * layoutRef.current.stride * zoomRef.current;
      },
      moveHeading: (idx: number, dir: -1 | 1) => {
        edit(() => {
          const ed = edRef.current!;
          const hs = Array.from(ed.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6"));
          const h = hs[idx];
          if (!h) return;
          const lvl = Number(h.tagName[1]);
          const section = (el: HTMLElement) => {
            const out = [el];
            let n = el.nextElementSibling as HTMLElement | null;
            while (n && !(/^H[1-6]$/.test(n.tagName) && Number(n.tagName[1]) <= Number(el.tagName[1]))) {
              out.push(n);
              n = n.nextElementSibling as HTMLElement | null;
            }
            return out;
          };
          const mine = section(h);
          if (dir === -1) {
            let p = h.previousElementSibling as HTMLElement | null;
            while (p && !(/^H[1-6]$/.test(p.tagName) && Number(p.tagName[1]) <= lvl)) p = p.previousElementSibling as HTMLElement | null;
            if (!p) return "Раздел уже первый";
            mine.forEach((m) => ed.insertBefore(m, p));
          } else {
            const next = mine[mine.length - 1].nextElementSibling as HTMLElement | null;
            if (!next) return "Раздел уже последний";
            const ns = section(next);
            const after = ns[ns.length - 1].nextElementSibling;
            mine.forEach((m) => ed.insertBefore(m, after));
          }
        });
      },
      /* track changes */
      toggleTrack: () => {
        const on = !docRef.current.page.trackChanges;
        updateDoc({ page: { ...docRef.current.page, trackChanges: on } });
        pushState(true);
        toastMsg(on ? "Запись исправлений включена: ввод и удаления будут помечаться" : "Запись исправлений выключена", "info");
      },
      resolveChange: (accept: boolean, scope: "cursor" | "all") => {
        edit(() => {
          const ed = edRef.current!;
          const applyTo = (el: Element) => {
            const isIns = el.tagName === "INS";
            const keep = isIns === accept;
            if (keep) el.replaceWith(...Array.from(el.childNodes));
            else el.remove();
          };
          const isRev = (el: Element) => el.matches("ins.aw-ins, del.aw-del, ins[data-author], del[data-author]");
          if (scope === "all") {
            const all = Array.from(ed.querySelectorAll("ins,del")).filter(isRev);
            if (!all.length) return "В документе нет исправлений для обработки";
            [...all].reverse().forEach((el) => { if (ed.contains(el)) applyTo(el); });
            toastMsg(accept ? `Принято исправлений: ${all.length}` : `Отклонено исправлений: ${all.length}`, "ok");
            return;
          }
          const r = currentRange(ed) ?? savedRange.current;
          const el = elementOf(r?.startContainer ?? null)?.closest("ins,del");
          if (!el || !isRev(el)) return "Поставьте курсор внутрь исправления (подчёркнутой вставки или зачёркнутого удаления)";
          applyTo(el);
        });
      },
      /* footnotes / endnotes */
      footnote: (kind: "footnote" | "endnote") => {
        edit(() => {
          const ed = edRef.current!;
          const ids = Array.from(ed.querySelectorAll<HTMLElement>("sup.aw-fn[data-fn]")).map((e) => Number(e.dataset.fn) || 0);
          const entries = Array.from(ed.querySelectorAll<HTMLElement>("p.aw-fn-entry[data-fn]")).map((e) => Number(e.dataset.fn) || 0);
          const id = Math.max(0, ...ids, ...entries) + 1;
          let sec = ed.querySelector<HTMLElement>(`section.aw-footnotes[data-kind="${kind}"]`);
          if (!sec) {
            sec = document.createElement("section");
            sec.className = "aw-footnotes";
            sec.dataset.kind = kind;
            sec.innerHTML = "<hr>";
            ed.appendChild(sec);
          }
          const entry = document.createElement("p");
          entry.className = "aw-fn-entry";
          entry.dataset.fn = String(id);
          entry.dataset.kind = kind;
          entry.innerHTML = `<sup>•</sup> Текст ${kind === "footnote" ? "сноски" : "концевой сноски"}`;
          sec.appendChild(entry);
          document.execCommand("insertHTML", false, `<sup class="aw-fn" data-fn="${id}" data-kind="${kind}"><a href="#${kind === "footnote" ? "fn" : "en"}-0">0</a></sup>&nbsp;`);
          renumberFootnotes(ed);
          const rg = document.createRange();
          rg.selectNodeContents(entry);
          rg.collapse(false);
          const s = window.getSelection();
          s?.removeAllRanges();
          s?.addRange(rg);
          savedRange.current = rg.cloneRange();
          ed.appendChild(sec);
          renumberFootnotes(ed);
        });
      },
      /* charts / diagrams / equations */
      chart: (data: ChartData, type: ChartType, caption?: string) => A.block(buildChartHtml(data, type, caption)),
      diagram: (kind: DiagramKind) => {
        const defaults: Record<DiagramKind, string[]> = {
          process: ["Шаг 1", "Шаг 2", "Шаг 3"],
          org: ["Руководитель", "Отдел 1", "Отдел 2", "Отдел 3"],
          cycle: ["Этап 1", "Этап 2", "Этап 3"],
        };
        A.block(buildDiagramHtml(kind, defaults[kind]));
        toastMsg("Схема вставлена — тексты блоков можно редактировать прямо в документе", "info");
      },
      equation: (innerHtml: string) => A.html(`<span class="aw-equation">${innerHtml}</span>`),
      /* tables */
      withCell: (fn: (t: HTMLTableElement, cell: Cell) => string | void) => {
        edit(() => {
          const r = currentRange(edRef.current) ?? savedRange.current;
          const cell = elementOf(r?.startContainer ?? null)?.closest("td,th") as Cell | null;
          const t = cell?.closest("table") as HTMLTableElement | null;
          if (!cell || !t) return "Поставьте курсор в ячейку таблицы";
          return fn(t, cell);
        });
      },
      selCells: (t: HTMLTableElement): Cell[] => {
        const r = currentRange(edRef.current) ?? savedRange.current;
        if (!r) return [];
        return Array.from(t.querySelectorAll<Cell>("td,th")).filter((c) => r.intersectsNode(c));
      },
      tableOp: (op: string, arg?: string) => {
        A.withCell((t, cell) => {
          const cells = A.selCells(t);
          switch (op) {
            case "rowAbove": return insertRow(t, cell, true), undefined;
            case "rowBelow": return insertRow(t, cell, false), undefined;
            case "colLeft": return insertCol(t, cell, true), undefined;
            case "colRight": return insertCol(t, cell, false), undefined;
            case "delRow": return deleteRow(t, cell), undefined;
            case "delCol": return deleteCol(t, cell), undefined;
            case "delTable": return t.remove(), undefined;
            case "merge": return mergeCells(t, cells.length ? cells : [cell]) ?? undefined;
            case "split": return splitCell(t, cell) ?? undefined;
            case "sortAsc": return sortTable(t, cell.cellIndex, true), undefined;
            case "sortDesc": return sortTable(t, cell.cellIndex, false), undefined;
            case "eqCols": return equalizeCols(t), undefined;
            case "eqRows": return equalizeRows(t), undefined;
            case "autofitWin": t.style.width = "100%"; t.style.tableLayout = "auto"; return;
            case "autofitContent": t.style.width = "auto"; t.querySelectorAll<Cell>("td,th").forEach((c) => (c.style.width = "")); return;
            case "fixed": t.style.tableLayout = "fixed"; return;
            case "valign": return (cells.length ? cells : [cell]).forEach((c) => (c.style.verticalAlign = arg ?? "top")), undefined;
            case "halign": return (cells.length ? cells : [cell]).forEach((c) => (c.style.textAlign = arg ?? "left")), undefined;
            case "rowHeight": return (cells.length ? cells : [cell]).forEach((c) => ((c.parentElement as HTMLElement).style.height = (parseFloat(arg ?? "0") * CM) + "px")), (cells.length ? cells : [cell]).forEach((c) => (c.style.height = parseFloat(arg ?? "0") * CM + "px")), undefined;
            case "colWidth": return (cells.length ? cells : [cell]).forEach((c) => (c.style.width = parseFloat(arg ?? "0") * CM + "px")), undefined;
            case "tableAlign": t.style.marginLeft = arg === "center" || arg === "right" ? "auto" : "0"; t.style.marginRight = arg === "center" ? "auto" : arg === "right" ? "0" : "auto"; if (t.style.width === "100%") t.style.width = "80%"; return;
            case "shade": return (cells.length ? cells : [cell]).forEach((c) => { if (arg) { c.style.backgroundColor = arg; c.setAttribute("data-shade", "1"); } else { c.removeAttribute("data-shade"); c.style.backgroundColor = ""; } }), restyleTable(t), undefined;
            case "borders": return setBorders(t, cells, arg ?? "all", t.dataset.bc || "#000000", t.dataset.bw || "1"), undefined;
            case "padding": return (cells.length ? cells : [cell]).forEach((c) => (c.style.padding = arg + "px")), undefined;
            case "style": t.dataset.ts = arg ?? "grid"; restyleTable(t); return;
            case "penColor": t.dataset.bc = arg ?? "#000000"; if (t.dataset.ts !== "custom") restyleTable(t); else setBorders(t, [], "all", arg ?? "#000", t.dataset.bw || "1"); return;
            case "penWidth": t.dataset.bw = arg ?? "1"; if (t.dataset.ts !== "custom") restyleTable(t); else setBorders(t, [], "all", t.dataset.bc || "#000", arg ?? "1"); return;
            case "hdr": case "band": case "fcol": t.dataset[op] = t.dataset[op] === "1" ? "0" : "1"; restyleTable(t); return;
          }
        });
      },
      selectTable: (what: "table" | "row" | "cell" | "col") => {
        const ed = edRef.current!;
        const r = currentRange(ed) ?? savedRange.current;
        const cell = elementOf(r?.startContainer ?? null)?.closest("td,th") as Cell | null;
        const t = cell?.closest("table");
        if (!cell || !t) return toastMsg("Поставьте курсор в ячейку таблицы", "error");
        focusEditor();
        const rg = document.createRange();
        if (what === "table") rg.selectNode(t);
        else if (what === "row") rg.selectNode(cell.parentElement!);
        else if (what === "cell") rg.selectNodeContents(cell);
        else {
          const c = cell.cellIndex;
          const rows = Array.from(t.rows);
          rg.setStart(rows[0].cells[Math.min(c, rows[0].cells.length - 1)], 0);
          const last = rows[rows.length - 1].cells[Math.min(c, rows[rows.length - 1].cells.length - 1)];
          rg.setEnd(last, last.childNodes.length);
        }
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(rg);
      },
      /* images */
      img: (fn: (i: HTMLImageElement) => void) => {
        const i = imgRefState.current;
        if (!i) return;
        edit(() => fn(i));
      },
      pageSettings: (patch: Partial<PageSettings>) => {
        flush();
        updateDoc({ page: { ...docRef.current.page, ...patch } });
        pushState();
        scheduleLayout(10);
      },
    };
    return A;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exec, edit, getBlocks, editBlocks, focusEditor, flush, schedulePush, pushState, setSettings, toastMsg]);

  const fmtRef = useRef(fmt);
  fmtRef.current = fmt;
  const imgRefState = useRef<HTMLImageElement | null>(null);
  imgRefState.current = imgEl;

  /* ---------- format painter ---------- */
  const startPainter = useCallback((mode: "once" | "multi") => {
    const f = fmtRef.current;
    painter.current = { ...f, color: (() => { const el = elementOf(currentRange(edRef.current)?.startContainer ?? null); return el ? getComputedStyle(el).color : ""; })() };
    setPainterState(mode);
  }, []);
  const stopPainter = useCallback(() => {
    painter.current = null;
    setPainterState("off");
  }, []);
  const applyPainter = useCallback(() => {
    const p = painter.current as (Fmt & { color: string }) | null;
    const ed = edRef.current;
    if (!p || !ed) return;
    const r = currentRange(ed);
    if (!r || r.collapsed) return;
    flush();
    document.execCommand("removeFormat");
    document.execCommand("styleWithCSS", false, "false");
    if (p.bold) document.execCommand("bold");
    if (p.italic) document.execCommand("italic");
    if (p.underline) document.execCommand("underline");
    if (p.strike) document.execCommand("strikeThrough");
    if (p.sub) document.execCommand("subscript");
    if (p.sup) document.execCommand("superscript");
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand("fontName", false, p.font);
    if (p.color) document.execCommand("foreColor", false, p.color);
    document.execCommand("fontSize", false, "7");
    fixFontSizes(ed, p.size);
    pushState();
    if (painterModeRef.current === "once") stopPainter();
  }, [flush, pushState, stopPainter]);
  const painterModeRef = useRef<"off" | "once" | "multi">("off");
  painterModeRef.current = painterState;

  /* ---------- commands registry ---------- */
  const commands = useMemo<Record<string, Command>>(() => {
    const defs: Command[] = [];
    const add = (id: string, label: string, desc: string, group: string, run: () => void, extra: Partial<Command> = {}) => defs.push({ id, label, desc, group, run, ...extra });
    const F = () => fmtRef.current;
    add("new", "Создать", "Создать пустой документ", "Файл", () => newDocument(), { shortcut: "Ctrl+N" });
    add("open", "Открыть", "Открыть документ из хранилища или DOCX", "Файл", () => { refreshDocs(); setBackstage("open"); }, { shortcut: "Ctrl+O" });
    add("save", "Сохранить", "Сохранить документ в базе данных", "Файл", () => void save(), { shortcut: "Ctrl+S" });
    add("saveas", "Сохранить как", "Сохранить копию под новым именем", "Файл", () => setDialog({ name: "saveas" }), { shortcut: "Ctrl+Shift+S" });
    add("print", "Печать", "Печать документа", "Файл", () => print(), { shortcut: "Ctrl+P" });
    add("exportDocx", "Экспорт в DOCX", "Скачать документ в формате .docx", "Файл", () => void exportDocx());
    add("exportPdf", "Экспорт в PDF", "Сохранить как PDF через системную печать", "Файл", () => print());
    add("undo", "Отменить", "Отменить последнее действие", "Правка", () => undo(), { shortcut: "Ctrl+Z", enabled: () => hist.current.idx > 0 });
    add("redo", "Повторить", "Вернуть отменённое действие", "Правка", () => redo(), { shortcut: "Ctrl+Y", enabled: () => hist.current.idx < hist.current.stack.length - 1 });
    add("selectAll", "Выделить всё", "Выделить весь документ", "Правка", () => exec("selectAll"), { shortcut: "Ctrl+A" });
    add("cut", "Вырезать", "Вырезать выделенное в буфер обмена", "Буфер обмена", () => exec("cut"), { shortcut: "Ctrl+X" });
    add("copy", "Копировать", "Копировать выделенное", "Буфер обмена", () => exec("copy"), { shortcut: "Ctrl+C" });
    add("paste", "Вставить", "Вставить из буфера обмена", "Буфер обмена", () => void pasteWith(settingsRef.current.pasteDefault), { shortcut: "Ctrl+V" });
    add("pasteText", "Вставить только текст", "Вставка без форматирования", "Буфер обмена", () => void pasteWith("text"), { shortcut: "Ctrl+Shift+V" });
    add("bold", "Полужирный", "Сделать текст полужирным", "Шрифт", () => exec("bold"), { shortcut: "Ctrl+B", active: () => F().bold });
    add("italic", "Курсив", "Сделать текст курсивным", "Шрифт", () => exec("italic"), { shortcut: "Ctrl+I", active: () => F().italic });
    add("underline", "Подчёркнутый", "Подчеркнуть текст", "Шрифт", () => exec("underline"), { shortcut: "Ctrl+U", active: () => F().underline });
    add("strike", "Зачёркнутый", "Зачеркнуть текст", "Шрифт", () => exec("strikeThrough"), { active: () => F().strike });
    add("sub", "Подстрочный", "Подстрочный знак", "Шрифт", () => exec("subscript"), { shortcut: "Ctrl+=", active: () => F().sub });
    add("sup", "Надстрочный", "Надстрочный знак", "Шрифт", () => exec("superscript"), { shortcut: "Ctrl+Shift+=", active: () => F().sup });
    add("grow", "Увеличить размер шрифта", "Увеличить размер шрифта", "Шрифт", () => act.stepSize(1), { shortcut: "Ctrl+>" });
    add("shrink", "Уменьшить размер шрифта", "Уменьшить размер шрифта", "Шрифт", () => act.stepSize(-1), { shortcut: "Ctrl+<" });
    add("clear", "Очистить всё форматирование", "Удалить форматирование выделенного", "Шрифт", () => act.clearFormat());
    add("alignL", "По левому краю", "Выровнять по левому краю", "Абзац", () => act.align("Left"), { shortcut: "Ctrl+L", active: () => F().left });
    add("alignC", "По центру", "Выровнять по центру", "Абзац", () => act.align("Center"), { shortcut: "Ctrl+E", active: () => F().center });
    add("alignR", "По правому краю", "Выровнять по правому краю", "Абзац", () => act.align("Right"), { shortcut: "Ctrl+R", active: () => F().right });
    add("alignJ", "По ширине", "Выровнять по ширине", "Абзац", () => act.align("Full"), { shortcut: "Ctrl+J", active: () => F().justify });
    add("ul", "Маркеры", "Маркированный список", "Абзац", () => exec("insertUnorderedList"), { active: () => F().ul });
    add("ol", "Нумерация", "Нумерованный список", "Абзац", () => exec("insertOrderedList"), { active: () => F().ol });
    add("indent", "Увеличить отступ", "Увеличить отступ", "Абзац", () => exec("indent", undefined, true));
    add("outdent", "Уменьшить отступ", "Уменьшить отступ", "Абзац", () => exec("outdent", undefined, true));
    add("marks", "Отобразить все знаки", "Показать знаки абзаца и форматирования", "Абзац", () => setSettings((s) => ({ showMarks: !s.showMarks })), { shortcut: "Ctrl+*", active: () => settingsRef.current.showMarks });
    add("find", "Найти", "Найти текст в документе", "Редактирование", () => { setShowFind(false); setSettings({ showNav: true }); setNavTab("results"); setTimeout(() => document.getElementById("aw-nav-search")?.focus(), 30); }, { shortcut: "Ctrl+F" });
    add("replace", "Заменить", "Найти и заменить текст", "Редактирование", () => setShowFind(true), { shortcut: "Ctrl+H" });
    add("wordCount", "Статистика", "Число слов, знаков, абзацев и страниц", "Рецензирование", () => setDialog({ name: "wordcount" }));
    add("fontDialog", "Шрифт…", "Диалог «Шрифт»", "Шрифт", () => setDialog({ name: "font" }), { shortcut: "Ctrl+D" });
    add("paraDialog", "Абзац…", "Диалог «Абзац»", "Абзац", () => setDialog({ name: "paragraph" }));
    add("pageSetup", "Параметры страницы…", "Поля, размер бумаги и ориентация", "Макет", () => setDialog({ name: "pagesetup" }));
    add("zoomDialog", "Масштаб…", "Диалог масштаба", "Вид", () => setDialog({ name: "zoom" }));
    add("options", "Параметры", "Параметры AuraWord", "Файл", () => setDialog({ name: "options" }));
    add("shortcuts", "Сочетания клавиш", "Список горячих клавиш", "Справка", () => setDialog({ name: "shortcuts" }));
    add("about", "О программе AuraWord", "Версия и ограничения", "Справка", () => setDialog({ name: "about" }));
    add("toc", "Оглавление", "Вставить или обновить оглавление", "Ссылки", () => act.toc());
    add("pageBreak", "Разрыв страницы", "Вставить разрыв страницы", "Вставка", () => act.pageBreak(), { shortcut: "Ctrl+Enter" });
    add("table", "Таблица", "Вставить таблицу 3×3", "Вставка", () => act.table(3, 3));
    add("link", "Ссылка", "Вставить гиперссылку", "Вставка", () => setDialog({ name: "link" }), { shortcut: "Ctrl+K" });
    add("comment", "Создать примечание", "Добавить комментарий к выделенному тексту", "Рецензирование", () => setDialog({ name: "comment" }));
    add("navPane", "Область навигации", "Показать или скрыть область навигации", "Вид", () => setSettings((s) => ({ showNav: !s.showNav })), { active: () => settingsRef.current.showNav });
    add("ruler", "Линейка", "Показать или скрыть линейку", "Вид", () => setSettings((s) => ({ showRuler: !s.showRuler })), { active: () => settingsRef.current.showRuler });
    add("darkMode", "Тёмная тема", "Переключить тему интерфейса", "Вид", () => setSettings((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })));
    add("zoomIn", "Увеличить масштаб", "Увеличить масштаб", "Вид", () => setZoom(zoomRef.current + 0.1));
    add("zoomOut", "Уменьшить масштаб", "Уменьшить масштаб", "Вид", () => setZoom(zoomRef.current - 0.1));
    add("zoom100", "100%", "Масштаб 100%", "Вид", () => setZoom(1));
    add("formatPainter", "Формат по образцу", "Скопировать форматирование и применить к другому тексту", "Буфер обмена", () => (painterModeRef.current === "off" ? startPainter("once") : stopPainter()), { active: () => painterModeRef.current !== "off" });
    return Object.fromEntries(defs.map((d) => [d.id, d]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [act, exec, newDocument, print, redo, undo, save, exportDocx, pasteWith, refreshDocs, setSettings, setZoom, startPainter, stopPainter]);

  const commandsRef = useRef(commands);
  commandsRef.current = commands;

  return {
    settings, setSettings, loaded, edRef, scrollRef, doc, updateDoc, dirty, saveMsg, fmt, zoom, setZoom, fitWidth, fitPage, layout, curPage, stats,
    tab, setTab, backstage, setBackstage, dialog, setDialog, toast, toastMsg, tableEl, imgEl, setImgEl, navTab, setNavTab, showComments, setShowComments,
    showFind, setShowFind, headings, liveCids, activeCid, setActiveCid, find, setFind, indents, docs, refreshDocs, painterState, startPainter, stopPainter, applyPainter,
    commands, commandsRef, act, exec, edit, flush, pushState, schedulePush, undo, redo, save, saveDoc, newDocument, openById, importDocx, exportDocx, exportHtmlFile, exportTxt,
    print, pasteWith, findStep, replaceOne, replaceAll, loadDoc, guard, updateFmt, scheduleLayout, runLayout, markDirty, composing, pendingSize, savedRange, focusEditor, hist,
    savedRev, revRef, scrollToRange, refreshInfo, computeMatches,
  };
}

const KEYMAP: Record<string, string> = {
  "ctrl+s": "save", "ctrl+shift+s": "saveas", "ctrl+o": "open", "ctrl+p": "print", "ctrl+f": "find", "ctrl+h": "replace",
  "ctrl+b": "bold", "ctrl+i": "italic", "ctrl+u": "underline", "ctrl+l": "alignL", "ctrl+e": "alignC", "ctrl+r": "alignR", "ctrl+j": "alignJ",
  "ctrl+=": "sub", "ctrl+shift++": "sup", "ctrl+shift+=": "sup", "ctrl+z": "undo", "ctrl+y": "redo", "ctrl+shift+z": "redo", "ctrl+shift+v": "pasteText",
  "ctrl+k": "link", "ctrl+d": "fontDialog", "ctrl+enter": "pageBreak", "ctrl+shift+>": "grow", "ctrl+shift+<": "shrink", "ctrl+n": "new", "ctrl+shift+8": "marks",
  "ctrl+shift+e": "toggleTrack",
};

export default function AuraWord() {
  const app = useAppInternal();
  const { settings, edRef, doc, zoom, layout } = app;
  const appRef = useRef(app);
  appRef.current = app;
  const [sysDark, setSysDark] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSysDark(mq.matches);
    const h = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  const dark = settings.theme === "dark" || (settings.theme === "system" && sysDark);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  /* startup */
  const started = useRef(false);
  useEffect(() => {
    if (!app.loaded || started.current || !edRef.current) return;
    started.current = true;
    document.execCommand("defaultParagraphSeparator", false, "p");
    app.setZoom(settings.defaultZoom / 100);
    (async () => {
      try {
        const rec = localStorage.getItem("auraword.recovery");
        if (rec) {
          const j = JSON.parse(rec) as { doc: DocState; html: string; ts: number };
          app.loadDoc({ ...blankDoc(), ...j.doc, page: { ...DEFAULT_PAGE, ...j.doc.page } }, j.html, true);
          app.toastMsg(`Восстановлен несохранённый документ «${j.doc.title}» (${new Date(j.ts).toLocaleString()})`, "info");
          return;
        }
      } catch {
        localStorage.removeItem("auraword.recovery");
      }
      const last = localStorage.getItem("auraword.lastDoc");
      if (last) {
        try {
          const r = await fetch(`/api/documents/${last}`);
          if (r.ok) {
            const j = await r.json();
            app.loadDoc({ id: j.id, title: j.title, page: { ...DEFAULT_PAGE, ...(j.page ?? {}), margins: { ...DEFAULT_PAGE.margins, ...(j.page?.margins ?? {}) } }, language: j.language, comments: j.comments ?? [] }, j.html);
            return;
          }
        } catch {
          /* fall through to blank */
        }
      }
      app.loadDoc(blankDoc(), "<p><br></p>");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.loaded]);

  /* global events */
  useEffect(() => {
    const onSel = () => requestAnimationFrame(() => appRef.current.updateFmt());
    const onKey = (e: KeyboardEvent) => {
      const a = appRef.current;
      if (e.key === "Escape" && a.painterState !== "off") a.stopPainter();
      if (e.key === "Escape" && a.showFind && !document.querySelector(".aw-dialog-back")) a.setShowFind(false);
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      let k = e.key.toLowerCase();
      if (k === "+" || (k === "=" && e.shiftKey)) k = e.shiftKey ? "+" : "=";
      const combo = "ctrl+" + (e.shiftKey ? "shift+" : "") + k;
      const id = KEYMAP[combo] ?? (k === "z" && e.shiftKey ? "redo" : undefined);
      if (!id) return;
      const t = e.target as HTMLElement;
      if (id !== "new" && id !== "save" && id !== "saveas" && id !== "open" && id !== "print" && id !== "find" && id !== "replace" && id !== "undo" && id !== "redo" && t.closest("input,textarea,select,.aw-dialog")) return;
      if ((id === "undo" || id === "redo") && t.closest("input,textarea,select,.aw-dialog")) return;
      if (id === "new") return; // browsers reserve Ctrl+N
      e.preventDefault();
      a.commandsRef.current[id]?.run();
    };
    const onBefore = (e: BeforeUnloadEvent) => {
      const a = appRef.current;
      if (a.revRef.current !== a.savedRev.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey && appRef.current.scrollRef.current?.contains(e.target as Node)) {
        e.preventDefault();
        appRef.current.setZoom(zoomRefGlobal.current * (e.deltaY < 0 ? 1.1 : 0.9));
      }
    };
    document.addEventListener("selectionchange", onSel);
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onBefore);
    window.addEventListener("wheel", onWheel, { passive: false });
    const onResize = () => appRef.current.scheduleLayout(200);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("selectionchange", onSel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onBefore);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  const zoomRefGlobal = useRef(zoom);
  zoomRefGlobal.current = zoom;

  /* autosave */
  useEffect(() => {
    if (!settings.autosaveSec) return;
    const t = setInterval(() => {
      const a = appRef.current;
      if (a.doc.id != null && a.revRef.current !== a.savedRev.current) void a.saveDoc({ silent: true });
    }, Math.max(5, settings.autosaveSec) * 1000);
    return () => clearInterval(t);
  }, [settings.autosaveSec]);

  /* print page rule */
  useEffect(() => {
    const p = doc.page;
    const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
    const m = p.margins;
    const css = `@page { size: ${p.size === "Letter" ? "letter" : p.size === "Legal" ? "legal" : p.size} ${p.orientation}; margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm;` +
      (p.header ? ` @top-center { content: "${esc(p.header)}"; font-size: 10pt; color: #666; }` : "") +
      (p.footer || p.pageNumbers ? ` @bottom-center { content: "${esc(p.footer)}${p.footer && p.pageNumbers ? "   " : ""}"${p.pageNumbers ? " counter(page)" : ""}; font-size: 10pt; color: #666; }` : "") + " }";
    let el = document.getElementById("aw-print-style");
    if (!el) {
      el = document.createElement("style");
      el.id = "aw-print-style";
      document.head.appendChild(el);
    }
    el.textContent = css;
  }, [doc.page]);

  /* page title */
  useEffect(() => {
    document.title = `${doc.title}${app.dirty ? " •" : ""} — AuraWord`;
  }, [doc.title, app.dirty]);

  const dims = pageDims(doc.page);
  const m = doc.page.margins;
  const totalH = Math.max(layout.pages * layout.stride - GAP, dims.h);
  const isWeb = settings.viewMode === "web";
  const showRulerNow = settings.showRuler && settings.viewMode !== "read";

  /* editor events */
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const a = appRef.current;
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey) {
      const r = currentRange(edRef.current);
      const el = elementOf(r?.startContainer ?? null);
      const cell = el?.closest("td,th") as HTMLTableCellElement | null;
      const li = el?.closest("li");
      e.preventDefault();
      if (cell) {
        const cells = Array.from((cell.closest("table") as HTMLTableElement).querySelectorAll<HTMLTableCellElement>("td,th"));
        const i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
        if (i >= cells.length) a.act.tableOp("rowBelow");
        else if (i >= 0) {
          const rg = document.createRange();
          rg.selectNodeContents(cells[i]);
          rg.collapse(true);
          const s = window.getSelection();
          s?.removeAllRanges();
          s?.addRange(rg);
        }
      } else if (li) a.exec(e.shiftKey ? "outdent" : "indent");
      else a.act.text("\u2003");
      return;
    }
    if (e.key === "Escape" && a.painterState !== "off") a.stopPainter();
  };

  const onBeforeInput = (e: React.FormEvent<HTMLDivElement>) => {
    const ie = e.nativeEvent as InputEvent;
    const t = ie.inputType;
    if (t === "historyUndo") {
      e.preventDefault();
      app.undo();
      return;
    }
    if (t === "historyRedo") {
      e.preventDefault();
      app.redo();
      return;
    }
    // Track Changes: typing becomes <ins>, deletions become <del>.
    if (!app.doc.page.trackChanges) return;
    const ed = edRef.current;
    const sel = window.getSelection();
    if (!ed || !sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (!ed.contains(range.startContainer)) return;
    const author = app.settings.author;
    const isRevEl = (el: Element | null) => !!el?.closest("ins.aw-ins, del.aw-del, ins[data-author], del[data-author]");
    const wrapDeleted = (r: Range) => {
      const del = document.createElement("del");
      del.className = "aw-del";
      del.dataset.author = author;
      del.dataset.date = new Date().toISOString();
      del.appendChild(r.cloneContents());
      r.deleteContents();
      r.insertNode(del);
      return del;
    };
    if (t === "insertText" && ie.data != null) {
      const anchorEl = elementOf(range.startContainer);
      if (isRevEl(anchorEl)) return; // already inside a tracked insertion/deletion
      e.preventDefault();
      app.flush();
      const caret = range.cloneRange();
      if (!caret.collapsed) {
        const del = wrapDeleted(caret.cloneRange());
        caret.setStartAfter(del);
        caret.collapse(true);
      }
      sel.removeAllRanges();
      sel.addRange(caret);
      const text = ie.data.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      document.execCommand("insertHTML", false, `<ins class="aw-ins" data-author="${esc(author)}" data-date="${new Date().toISOString()}">${text}</ins>`);
      app.schedulePush();
      return;
    }
    if (t.startsWith("delete")) {
      const inDel = Array.from(ed.querySelectorAll("del")).some((d) => d.hasAttribute("data-author") && range.intersectsNode(d));
      if (inDel) return; // deleting already-deleted text is a real deletion
      const target = deletionRange(ed, range, t);
      if (!target || target.collapsed) return;
      e.preventDefault();
      app.flush();
      const del = wrapDeleted(target);
      const caret = document.createRange();
      caret.setStartAfter(del);
      caret.collapse(true);
      sel.removeAllRanges();
      sel.addRange(caret);
      app.schedulePush();
    }
  };

  const onInput = () => {
    const ed = edRef.current!;
    if (app.pendingSize.current != null) {
      fixFontSizesLocal(ed, app.pendingSize.current);
    }
    if (!ed.firstChild || ed.innerHTML === "<br>") ed.innerHTML = "<p><br></p>";
    app.schedulePush();
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const mode = settings.pasteDefault;
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    e.preventDefault();
    app.flush();
    if (mode !== "text" && html) document.execCommand("insertHTML", false, sanitizeHtml(html, { merge: mode === "merge" }));
    else if (text) document.execCommand("insertText", false, text);
    else if (e.clipboardData.files.length && e.clipboardData.files[0].type.startsWith("image/")) app.act.picture(e.clipboardData.files[0]);
    else app.toastMsg("Формат буфера обмена не поддерживается", "error");
    app.schedulePush();
  };

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (t.tagName === "IMG") {
      app.setImgEl(t as HTMLImageElement);
      (t as HTMLImageElement).classList.add("aw-selected");
      app.setTab("pictureFormat");
    } else if (app.imgEl) {
      app.imgEl.classList.remove("aw-selected");
      app.setImgEl(null);
      if (app.tab === "pictureFormat") app.setTab("home");
    }
    const cm = t.closest<HTMLElement>("span.aw-comment");
    if (cm) {
      app.setActiveCid(Number(cm.dataset.cid));
      app.setShowComments(true);
    }
    const fnLink = t.closest("sup.aw-fn a");
    if (fnLink) {
      e.preventDefault();
      const href = fnLink.getAttribute("href") ?? "";
      if (href.startsWith("#")) document.getElementById(href.slice(1))?.scrollIntoView({ block: "center" });
      return;
    }
    const a = t.closest("a");
    if (a && (e.ctrlKey || e.metaKey)) {
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("#")) document.getElementById(href.slice(1))?.scrollIntoView({ block: "start" });
      else window.open(href, "_blank", "noopener");
    }
  };
  const onMouseUp = () => {
    if (app.painterState !== "off") app.applyPainter();
  };

  /* tabs */
  const hidden = settings.hiddenTabs;
  const contextTabs: { id: string; label: string; group: string }[] = [];
  if (app.tableEl) contextTabs.push({ id: "tableDesign", label: "Конструктор таблиц", group: "Работа с таблицами" }, { id: "tableLayout", label: "Макет таблицы", group: "Работа с таблицами" });
  if (app.imgEl) contextTabs.push({ id: "pictureFormat", label: "Формат рисунка", group: "Работа с рисунками" });
  const tabs = ribbonTabs.filter((t) => !hidden.includes(t.id));
  const activeTab = [...tabs, ...contextTabs].some((t) => t.id === app.tab) ? app.tab : "home";

  const qatCmds = settings.qat.map((id) => app.commands[id]).filter(Boolean);
  const [q, setQ] = useState("");
  const [qOpen, setQOpen] = useState(false);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return Object.values(app.commands).filter((c) => c.label.toLowerCase().includes(s) || c.desc.toLowerCase().includes(s)).slice(0, 8);
  }, [q, app.commands]);

  const statusIcon = app.saveMsg.kind === "error" ? "var(--error)" : app.dirty ? "var(--warning)" : "var(--success)";


  return (
    <div className="aw-app" data-testid="aw-app">
      <div className="aw-title">
        <FileText size={22} color="var(--accent)" aria-hidden />
        {!settings.qatBelow && <QAT app={app} />}
        <span className="doc" title={doc.title}>{doc.title}</span>
        <span className="status" style={{ color: statusIcon }} role="status">— {app.saveMsg.text}</span>
        <div className="aw-search">
          <Search size={14} aria-hidden />
          <input
            placeholder="Поиск команд (Alt+Q)"
            aria-label="Поиск команд"
            value={q}
            onChange={(e) => { setQ(e.target.value); setQOpen(true); }}
            onFocus={() => setQOpen(true)}
            onBlur={() => setTimeout(() => setQOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) { results[0].run(); setQ(""); setQOpen(false); }
              if (e.key === "Escape") { setQ(""); (e.target as HTMLElement).blur(); }
            }}
          />
          {qOpen && q && (
            <div className="aw-menu" style={{ position: "absolute", top: 32, left: 0, width: "100%", zIndex: 950 }}>
              {results.length === 0 && <div className="aw-menu-label">Команды не найдены</div>}
              {results.map((c) => (
                <button key={c.id} className="aw-mi" onMouseDown={(e) => e.preventDefault()} onClick={() => { c.run(); setQ(""); setQOpen(false); }}>
                  <span>
                    {c.label}
                    <br />
                    <small style={{ color: "var(--text2)" }}>{c.desc}</small>
                  </span>
                  {c.shortcut && <span className="sc">{c.shortcut}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="aw-pbtn" onClick={() => app.setShowComments(!app.showComments)} aria-pressed={app.showComments}>Примечания</button>
      </div>

      <div className="aw-tabs" role="tablist" onMouseDown={(e) => e.preventDefault()}>
        <button className="aw-tab file" onClick={() => { app.refreshDocs(); app.setBackstage("home"); }}>Файл</button>
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={activeTab === t.id} className={`aw-tab ${activeTab === t.id ? "sel" : ""}`} onClick={() => { app.setTab(t.id); if (settings.collapsedRibbon) app.setSettings({ collapsedRibbon: false }); }} onDoubleClick={() => app.setSettings({ collapsedRibbon: !settings.collapsedRibbon })}>{t.label}</button>
        ))}
        {contextTabs.length > 0 && <span className="aw-ctx-label">{contextTabs[0].group}</span>}
        {contextTabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={activeTab === t.id} className={`aw-tab ctx ${activeTab === t.id ? "sel" : ""}`} onClick={() => app.setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      <Ribbon app={app} tab={activeTab} />
      {settings.qatBelow && <div style={{ background: "var(--ribbon)", borderBottom: "1px solid var(--line)", padding: "0 8px", display: "flex" }}><QAT app={app} /></div>}

      <div className="aw-work">
        {settings.showNav && <NavPane app={app} />}
        <div className="aw-center">
          <div className="aw-scroll" ref={app.scrollRef} style={{ paddingTop: settings.showRuler ? 0 : 16 }}>
            {settings.showRuler && <Ruler app={app} />}
            <div className="aw-sheet-wrap" style={{ width: dims.w * zoom, height: totalH * zoom, marginTop: settings.showRuler ? 16 : 0 }}>
              <div className="aw-sheet" style={{ width: dims.w, transform: `scale(${zoom})`, background: doc.page.background }}>
                <div
                  ref={edRef}
                  className={`aw-editor ${settings.showMarks ? "marks" : ""} ${doc.page.hyphenation ? "hyph" : ""} ${isWeb ? "view-web" : ""} ${settings.viewMode === "outline" ? "view-outline" : ""} ${settings.viewMode === "read" ? "view-read" : ""}`}
                  contentEditable={settings.viewMode !== "read"}
                  suppressContentEditableWarning
                  spellCheck={settings.spellcheck}
                  lang={doc.language}
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Документ"
                  onKeyDown={onKeyDown}
                  onBeforeInput={onBeforeInput}
                  onInput={onInput}
                  onPaste={onPaste}
                  onMouseDown={onMouseDown}
                  onMouseUp={onMouseUp}
                  onCompositionStart={() => (app.composing.current = true)}
                  onCompositionEnd={() => { app.composing.current = false; app.schedulePush(); }}
                  style={{
                    width: isWeb ? "100%" : dims.w,
                    minHeight: isWeb ? undefined : dims.h,
                    padding: isWeb ? "36px 52px" : `${m.top * CM}px ${m.right * CM}px ${m.bottom * CM}px ${m.left * CM}px`,
                    fontFamily: `"${doc.page.fontFamily}", Carlito, Calibri, "Segoe UI", Arial, sans-serif`,
                    fontSize: doc.page.fontSize + "pt",
                    columnCount: !isWeb && doc.page.columns > 1 ? doc.page.columns : undefined,
                    columnGap: doc.page.columns > 1 ? "1cm" : undefined,
                    boxShadow: !isWeb && doc.page.pageBorder ? "inset 0 0 0 1px #000, inset 0 0 0 4px #fff, inset 0 0 0 5px #000" : undefined,
                    background: isWeb ? "var(--ribbon)" : "transparent",
                    ...({ "--aw-h1": THEMES[doc.page.theme ?? "office"]?.heading ?? "#2f5496" } as React.CSSProperties),
                  }}
                />
                {!isWeb && (<div className="aw-overlay" aria-hidden>
                  {Array.from({ length: layout.pages }).map((_, k) => (
                    <div key={k}>
                      {doc.page.header && <div className="hf" style={{ top: k * layout.stride + (m.top * CM) / 2 - 8 }}>{doc.page.header}</div>}
                      {(doc.page.footer || doc.page.pageNumbers) && (
                        <div className="hf" style={{ top: k * layout.stride + dims.h - (m.bottom * CM) / 2 - 8 }}>
                          {doc.page.footer}{doc.page.footer && doc.page.pageNumbers ? "  " : ""}{doc.page.pageNumbers ? k + 1 : ""}
                        </div>
                      )}
                      {doc.page.watermark && <div className="wm" style={{ top: k * layout.stride + dims.h / 2 - 50 }}>{doc.page.watermark}</div>}
                    </div>
                  ))}
                </div>)}
              </div>
            </div>
          </div>
        </div>
        {app.showComments && <CommentsPane app={app} />}
      </div>

      <StatusBar app={app} />
      {app.backstage && <Backstage app={app} />}
      <Dialogs app={app} />
      {app.showFind && <FindPanel app={app} />}
      {app.toast && <div className={`aw-toast ${app.toast.kind}`} role="alert">{app.toast.msg}</div>}
      <input id="aw-img-input" type="file" accept="image/png,image/jpeg,image/gif,image/bmp,image/webp,image/svg+xml" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) app.act.picture(f); e.target.value = ""; }} />
      <input id="aw-docx-input" type="file" accept=".docx" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) app.importDocx(f); e.target.value = ""; }} />
    </div>
  );
}

function fixFontSizesLocal(ed: HTMLElement, pt: number) {
  fixFontSizes(ed, pt);
}

function QAT({ app }: { app: App }) {
  const { settings } = app;
  const icons: Record<string, typeof Save> = { save: Save, undo: Undo2, redo: Redo2 };
  return (
    <div style={{ display: "flex", gap: 2 }} role="toolbar" aria-label="Панель быстрого доступа" onMouseDown={(e) => e.preventDefault()}>
      {settings.qat.map((id) => {
        const c = app.commands[id];
        if (!c) return null;
        const I = icons[id];
        return (
          <button key={id} className="aw-btn" aria-label={c.label} title={`${c.label}${c.shortcut ? " (" + c.shortcut + ")" : ""}`} disabled={c.enabled ? !c.enabled() : false} onClick={() => c.run()}>
            {I ? <I size={16} /> : <span style={{ fontSize: 11 }}>{c.label.slice(0, 8)}</span>}
          </button>
        );
      })}
    </div>
  );
}

function NavPane({ app }: { app: App }) {
  const { navTab, setNavTab, headings, find, layout } = app;
  const [res, setRes] = useState<{ text: string; r: Range }[]>([]);
  useEffect(() => {
    const ed = app.edRef.current;
    if (!ed || !find.q) return setRes([]);
    const ms = findRanges(ed, find.q, find.matchCase, find.whole);
    setRes(ms.slice(0, 200).map((r) => {
      const n = r.startContainer.textContent ?? "";
      return { text: n.slice(Math.max(0, r.startOffset - 20), r.endOffset + 30), r };
    }));
  }, [find.q, find.matchCase, find.whole, find.count, app.edRef]);
  return (
    <aside className="aw-pane" aria-label="Область навигации">
      <h3>Навигация <button className="aw-btn" aria-label="Закрыть область навигации" onClick={() => app.setSettings({ showNav: false })}>✕</button></h3>
      <div style={{ padding: "0 12px 8px" }}>
        <input id="aw-nav-search" className="aw-field" style={{ width: "100%" }} placeholder="Поиск в документе" aria-label="Поиск в документе" value={find.q}
          onChange={(e) => { app.setFind({ q: e.target.value }); setNavTab("results"); }}
          onKeyDown={(e) => { if (e.key === "Enter") app.findStep(e.shiftKey ? -1 : 1); }} />
        <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
          {(["headings", "pages", "results"] as const).map((t) => (
            <button key={t} className={`aw-btn ${navTab === t ? "active" : ""}`} onClick={() => setNavTab(t)}>{t === "headings" ? "Заголовки" : t === "pages" ? "Страницы" : `Результаты${find.q ? ` (${find.count})` : ""}`}</button>
          ))}
        </div>
      </div>
      <div className="scroll">
        {navTab === "headings" && (headings.length === 0 ? <p style={{ color: "var(--text2)" }}>В документе нет заголовков. Примените стиль «Заголовок 1–6», чтобы они появились здесь.</p> : headings.map((h) => (
          <div key={h.idx} className="aw-heading-item" style={{ paddingLeft: 6 + (h.level - 1) * 14, display: "flex", gap: 4 }}>
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis" }} onClick={() => app.act.goToHeading(h.idx)}>{h.text}</span>
            <button className="aw-btn" style={{ height: 20, minWidth: 20 }} aria-label={`Переместить раздел «${h.text}» вверх`} onClick={() => app.act.moveHeading(h.idx, -1)}>↑</button>
            <button className="aw-btn" style={{ height: 20, minWidth: 20 }} aria-label={`Переместить раздел «${h.text}» вниз`} onClick={() => app.act.moveHeading(h.idx, 1)}>↓</button>
          </div>
        )))}
        {navTab === "pages" && Array.from({ length: layout.pages }).map((_, i) => (
          <div key={i} className={`aw-heading-item`} style={app.curPage === i + 1 ? { background: "var(--selected)" } : undefined} onClick={() => app.act.goToPage(i + 1)}>Страница {i + 1}</div>
        ))}
        {navTab === "results" && (!find.q ? <p style={{ color: "var(--text2)" }}>Введите текст для поиска.</p> : res.length === 0 ? <p>Совпадений не найдено.</p> : res.map((x, i) => (
          <div key={i} className="aw-heading-item" onClick={() => { const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(x.r); app.savedRange.current = x.r.cloneRange(); app.scrollToRange(x.r); app.edRef.current?.focus({ preventScroll: true }); }}>…{x.text}…</div>
        )))}
      </div>
    </aside>
  );
}

function CommentsPane({ app }: { app: App }) {
  const { doc, liveCids, activeCid } = app;
  const [reply, setReply] = useState<Record<number, string>>({});
  const list = doc.comments.filter((c) => liveCids.includes(c.id));
  const setC = (id: number, fn: (c: CommentItem) => CommentItem | null) => {
    app.updateDoc({ comments: doc.comments.flatMap((c) => (c.id === id ? (fn(c) ? [fn(c) as CommentItem] : []) : [c])) });
    app.markDirty();
  };
  const goto = (id: number) => {
    app.setActiveCid(id);
    const el = app.edRef.current?.querySelector<HTMLElement>(`span.aw-comment[data-cid="${id}"]`);
    if (el) {
      const r = document.createRange();
      r.selectNodeContents(el);
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
      app.savedRange.current = r.cloneRange();
      app.scrollToRange(r);
    }
  };
  useEffect(() => {
    app.edRef.current?.querySelectorAll<HTMLElement>("span.aw-comment").forEach((s) => {
      const c = doc.comments.find((x) => x.id === Number(s.dataset.cid));
      s.classList.toggle("active", Number(s.dataset.cid) === activeCid);
      s.classList.toggle("resolved", !!c?.resolved);
    });
  });
  return (
    <aside className="aw-pane right" aria-label="Примечания">
      <h3>Примечания <span><button className="aw-pbtn" onClick={() => app.setDialog({ name: "comment" })}>Создать</button> <button className="aw-btn" aria-label="Закрыть" onClick={() => app.setShowComments(false)}>✕</button></span></h3>
      <div className="scroll">
        {list.length === 0 && <p style={{ color: "var(--text2)" }}>Нет примечаний. Выделите текст и нажмите «Создать».</p>}
        {list.map((c) => (
          <div key={c.id} className={`aw-card ${activeCid === c.id ? "sel" : ""} ${c.resolved ? "resolved" : ""}`} onClick={() => goto(c.id)}>
            <b>{c.author}</b> <small style={{ color: "var(--text2)" }}>{new Date(c.date).toLocaleString()}</small>
            <div style={{ color: "var(--text2)", fontStyle: "italic", margin: "2px 0" }}>«{c.quote}»</div>
            <div style={{ whiteSpace: "pre-wrap" }}>{c.text}</div>
            {c.replies.map((r, i) => (
              <div key={i} style={{ marginTop: 6, paddingLeft: 8, borderLeft: "2px solid var(--line)" }}><b>{r.author}</b> <small style={{ color: "var(--text2)" }}>{new Date(r.date).toLocaleString()}</small><div>{r.text}</div></div>
            ))}
            {!c.resolved && (
              <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                <input className="aw-field" style={{ flex: 1 }} placeholder="Ответить" aria-label="Ответить" value={reply[c.id] ?? ""} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter" && reply[c.id]?.trim()) { setC(c.id, (x) => ({ ...x, replies: [...x.replies, { author: app.settings.author, text: reply[c.id].trim(), date: new Date().toISOString() }] })); setReply({ ...reply, [c.id]: "" }); } }} />
              </div>
            )}
            <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
              <button className="aw-pbtn" onClick={(e) => { e.stopPropagation(); setC(c.id, (x) => ({ ...x, resolved: !x.resolved })); }}>{c.resolved ? "Открыть снова" : "Решить"}</button>
              <button className="aw-pbtn" onClick={(e) => {
                e.stopPropagation();
                app.edit(() => {
                  const el = app.edRef.current?.querySelector<HTMLElement>(`span.aw-comment[data-cid="${c.id}"]`);
                  if (el) el.replaceWith(...Array.from(el.childNodes));
                });
                setC(c.id, () => null);
              }}>Удалить</button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function StatusBar({ app }: { app: App }) {
  const { zoom, stats, doc, layout } = app;
  return (
    <div className="aw-status" role="status">
      <button className="stat" onClick={() => app.setSettings({ showNav: true })} title="Область навигации">Страница {Math.min(app.curPage, layout.pages)} из {layout.pages}</button>
      <button className="stat" onClick={() => app.setDialog({ name: "wordcount" })} title="Статистика">Слов: {stats.words}</button>
      <button className="stat" onClick={() => app.setDialog({ name: "language" })} title="Язык">{doc.language}</button>
      <span style={{ color: "var(--text2)" }}>{app.dirty ? "Есть несохранённые изменения" : "Все изменения сохранены"}</span>
      <span style={{ flex: 1 }} />
      <button className="aw-btn" aria-label="Режим просмотра" aria-pressed="true" title="Режим просмотра (вкладка «Вид»)" style={{ fontSize: 11 }} onClick={() => app.setTab("view")}>{app.settings.viewMode === "read" ? "Чтение" : app.settings.viewMode === "web" ? "Веб" : app.settings.viewMode === "outline" ? "Структура" : "Разметка"}</button>
      {app.doc.page.trackChanges && <span style={{ color: "var(--error)", fontWeight: 600 }} title="Идёт запись исправлений (Track Changes)">Исправления: запись</span>}
      <button className="aw-btn" aria-label="Уменьшить масштаб" onClick={() => app.setZoom(zoom - 0.1)}>−</button>
      <input type="range" min={10} max={300} value={Math.round(zoom * 100)} aria-label="Масштаб" onChange={(e) => app.setZoom(Number(e.target.value) / 100)} />
      <button className="aw-btn" aria-label="Увеличить масштаб" onClick={() => app.setZoom(zoom + 0.1)}>+</button>
      <button className="stat" style={{ width: 48 }} onClick={() => app.setDialog({ name: "zoom" })}>{Math.round(zoom * 100)}%</button>
    </div>
  );
}
