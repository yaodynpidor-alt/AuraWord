import { useCallback, useEffect, useRef, useState } from "react";
import { sanitizeExternal, sanitizeInternal } from "./sanitize";
import { embedExternalImages } from "./images";
import { loadPastePrefs, savePastePrefs, transformPasteHtml, type PasteMode, type PastePrefs } from "./paste";
import { tryAutoCorrectOnKey } from "./autocorrect";
import { matchSymbolShortcut } from "./fonts";
import { applySemanticStyleToBlock, getStyleById, matchStyleShortcut } from "./stylesStore";
import { readSA, writeSA } from "./smartart/dom";
import { renderShape } from "./shapes/model";
import { guessFormat, mathMLDoc, parseMath, type MathFormat } from "./math/math";

export interface PasteOptionsState {
  mode: PasteMode;
  internal: boolean;
  top: number;
  left: number;
  data: { html?: string; text?: string; image?: string };
}

export interface ClipItem {
  id: string;
  text: string;
  html: string;
  time: string;
  pinned?: boolean;
}

export interface Fmt {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  sub: boolean;
  sup: boolean;
  ul: boolean;
  ol: boolean;
  align: "left" | "center" | "right" | "justify";
  font: string;
  size: number;
  style: string;
  rtl: boolean;
  /** line height of the current paragraph as a multiple of the font size (Word «Междустрочный интервал» check mark) */
  lineH: number;
}
export interface BlockInfo {
  left: number;
  right: number;
  before: number;
  after: number;
}
export interface Stats {
  words: number;
  chars: number;
  charsNoSpace: number;
  paras: number;
}

export const FONTS: { label: string; stack: string }[] = [
  { label: "Aptos (основной текст)", stack: 'Aptos, Calibri, "Segoe UI", Arial, sans-serif' },
  { label: "Aptos Display (заголовки)", stack: '"Aptos Display", Aptos, Calibri, "Segoe UI", sans-serif' },
  { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  { label: "Calibri", stack: 'Calibri, Carlito, "Segoe UI", sans-serif' },
  { label: "Cambria", stack: "Cambria, Georgia, serif" },
  { label: "Comic Sans MS", stack: '"Comic Sans MS", cursive' },
  { label: "Consolas", stack: "Consolas, Menlo, monospace" },
  { label: "Courier New", stack: '"Courier New", monospace' },
  { label: "Georgia", stack: "Georgia, serif" },
  { label: "Segoe UI", stack: '"Segoe UI", Tahoma, sans-serif' },
  { label: "Tahoma", stack: "Tahoma, Geneva, sans-serif" },
  { label: "Times New Roman", stack: '"Times New Roman", Times, serif' },
  { label: "Trebuchet MS", stack: '"Trebuchet MS", sans-serif' },
  { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
];
export const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

export interface StyleDef { id: string; label: string; tag: string; sub: string; css: Record<string, string>; list?: "ul" | "ol"; group: "base" | "head" | "emph" | "text" | "list" }
const DISPLAY = '"Aptos Display", Aptos, Calibri, "Segoe UI", sans-serif';
const BLUE = "#0f4761";
const mk = (id: string, label: string, tag: string, group: StyleDef["group"], css: Record<string, string> = {}, list?: "ul" | "ol"): StyleDef => {
  const fam = (css.fontFamily || "Aptos").split(",")[0].replace(/["']/g, "").trim();
  const size = css.fontSize ? css.fontSize.replace("pt", "") : tag === "h1" ? "20" : tag === "h2" ? "16" : tag === "h3" ? "14" : "12";
  return { id, label, tag, group, css, list, sub: `${fam}, ${size}` };
};
const head = (n: number, size: number, extra: Record<string, string> = {}) => ({ fontFamily: DISPLAY, fontSize: size + "pt", fontWeight: "400", color: BLUE, marginTop: n === 1 ? "18pt" : "8pt", marginBottom: "4pt", lineHeight: "1.08", ...extra });
/** Every style is stored as real inline CSS on the block (plus data-style), so it survives DOCX export and re-opening. */
export const STYLES: StyleDef[] = [
  mk("normal", "Обычный", "p", "base"),
  mk("nospace", "Без интервала", "p", "base", { marginBottom: "0pt", lineHeight: "1" }),
  mk("h1", "Заголовок 1", "h1", "head", head(1, 20)),
  mk("h2", "Заголовок 2", "h2", "head", head(2, 16)),
  mk("h3", "Заголовок 3", "h3", "head", head(3, 14, { color: "#0f4761" })),
  mk("h4", "Заголовок 4", "h4", "head", head(4, 12, { fontStyle: "italic" })),
  mk("h5", "Заголовок 5", "h5", "head", head(5, 12)),
  mk("h6", "Заголовок 6", "h6", "head", head(6, 12, { fontStyle: "italic", color: "#595959", fontFamily: "Aptos, Calibri, sans-serif" })),
  mk("h7", "Заголовок 7", "p", "head", head(7, 12, { color: "#595959", fontFamily: "Aptos, Calibri, sans-serif" })),
  mk("h8", "Заголовок 8", "p", "head", head(8, 12, { fontStyle: "italic", color: "#272727", fontFamily: "Aptos, Calibri, sans-serif" })),
  mk("h9", "Заголовок 9", "p", "head", head(9, 12, { color: "#272727", fontFamily: "Aptos, Calibri, sans-serif" })),
  mk("title", "Название", "p", "head", { fontFamily: DISPLAY, fontSize: "28pt", letterSpacing: "-0.5pt", lineHeight: "1", marginBottom: "4pt" }),
  mk("subtitle", "Подзаголовок", "p", "head", { fontSize: "14pt", color: "#595959", letterSpacing: "0.75pt" }),
  mk("emphasis", "Выделение", "p", "emph", { fontStyle: "italic" }),
  mk("strong", "Сильное выделение", "p", "emph", { fontWeight: "700" }),
  mk("subtle", "Слабое выделение", "p", "emph", { fontStyle: "italic", color: "#404040" }),
  mk("intense", "Интенсивное выделение", "p", "emph", { fontStyle: "italic", color: BLUE }),
  mk("subref", "Слабая ссылка", "p", "emph", { fontVariant: "small-caps", color: "#5a5a5a" }),
  mk("intref", "Сильная ссылка", "p", "emph", { fontVariant: "small-caps", fontWeight: "700", color: BLUE, letterSpacing: "0.25pt" }),
  mk("booktitle", "Название книги", "p", "emph", { fontStyle: "italic", fontWeight: "700", letterSpacing: "0.25pt" }),
  mk("quote", "Цитата", "p", "text", { fontStyle: "italic", textAlign: "center", color: "#404040", marginTop: "10pt", marginBottom: "8pt", marginLeft: "43pt", marginRight: "43pt" }),
  mk("intquote", "Интенсивная цитата", "p", "text", { fontStyle: "italic", textAlign: "center", color: BLUE, marginTop: "18pt", marginBottom: "18pt", marginLeft: "43pt", marginRight: "43pt", borderTop: "1pt solid " + BLUE, borderBottom: "1pt solid " + BLUE, paddingTop: "8pt", paddingBottom: "8pt" }),
  mk("caption", "Подпись", "p", "text", { fontSize: "9pt", fontStyle: "italic", color: "#0e2841", marginBottom: "10pt", lineHeight: "1" }),
  mk("body", "Основной текст", "p", "text", { marginBottom: "6pt" }),
  mk("indent1", "Красная строка", "p", "text", { textIndent: "18pt", textAlign: "justify" }),
  mk("blocktext", "Текст блока", "p", "text", { marginLeft: "36pt", marginRight: "36pt", textAlign: "justify" }),
  mk("code", "Код", "p", "text", { fontFamily: 'Consolas, "Courier New", monospace', fontSize: "10pt", backgroundColor: "#f3f3f3", marginBottom: "0pt", lineHeight: "1.2", whiteSpace: "pre-wrap" }),
  mk("listpar", "Абзац списка", "p", "list", { marginLeft: "36pt" }),
  mk("list1", "Список", "p", "list", { marginLeft: "18pt", textIndent: "-18pt", marginBottom: "0pt" }),
  mk("list2", "Список 2", "p", "list", { marginLeft: "36pt", textIndent: "-18pt", marginBottom: "0pt" }),
  mk("bullet", "Маркированный список", "p", "list", { marginBottom: "0pt" }, "ul"),
  mk("number", "Нумерованный список", "p", "list", { marginBottom: "0pt" }, "ol"),
];
export const STYLE_GROUPS: { id: StyleDef["group"]; label: string }[] = [
  { id: "base", label: "Основные" }, { id: "head", label: "Заголовки" }, { id: "emph", label: "Выделение" }, { id: "text", label: "Текст" }, { id: "list", label: "Списки" },
];
const STYLE_CSS_KEYS = (() => { const k = new Set<string>(); STYLES.forEach((s) => Object.keys(s.css).forEach((x) => k.add(x))); return [...k]; })();
/** inline preview of a style (gallery cards / list), capped so that big styles fit a card */
export const stylePreview = (s: StyleDef, maxPx = 20): Record<string, string | number> => {
  const c = s.css; const px = c.fontSize ? Math.min(maxPx, parseFloat(c.fontSize) * 1.333) : s.tag === "h1" ? 19 : s.tag === "h2" ? 16 : s.tag === "h3" ? 14 : 15;
  const o: Record<string, string | number> = { fontSize: Math.min(px, maxPx) };
  (["fontFamily", "fontWeight", "fontStyle", "color", "letterSpacing", "fontVariant"] as const).forEach((k) => { if (c[k]) o[k] = c[k]; });
  if (s.id === "intense") o.color = BLUE;
  return o;
};

/** what AuraWord itself last copied (plain-text twin + internal HTML) */
let internalClip: { text: string; html: string } | null = null;
const BLOCK_SEL = "p,h1,h2,h3,h4,h5,h6,li,blockquote,td,th";
const PX_CM = 37.7953;

const firstFamily = (ff: string) => ff.split(",")[0].replace(/["']/g, "").trim();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function useEditor(toast: (m: string) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const tracking = useRef(false);
  const painter = useRef<null | Record<string, string>>(null);
  const painterModeRef = useRef<"off" | "once" | "sticky">("off");
  const [painterOn, setPainterOn] = useState(false);
  const [painterSticky, setPainterSticky] = useState(false);
  const [clipboardItems, setClipboardItems] = useState<ClipItem[]>([]);
  const lastActionRef = useRef<null | { kind: "exec"; cmd: string; val?: string } | { kind: "style"; id: string }>(null);
  const [pastePrefs, setPastePrefsState] = useState<PastePrefs>(() => loadPastePrefs());
  const pastePrefsRef = useRef<PastePrefs>(pastePrefs);
  pastePrefsRef.current = pastePrefs;
  const [pasteOptions, setPasteOptions] = useState<PasteOptionsState | null>(null);
  const lastPasteBeforeRef = useRef<string | null>(null);
  const pasteGuardUntilRef = useRef<number>(0);
  const setPastePrefs = useCallback((next: Partial<PastePrefs>) => {
    setPastePrefsState((prev) => {
      const merged = { ...prev, ...next };
      savePastePrefs(merged);
      pastePrefsRef.current = merged;
      return merged;
    });
  }, []);
  const dismissPasteOptions = useCallback(() => {
    pasteGuardUntilRef.current = 0;
    setPasteOptions(null);
    lastPasteBeforeRef.current = null;
  }, []);
  const [fmt, setFmt] = useState<Fmt>({ bold: false, italic: false, underline: false, strike: false, sub: false, sup: false, ul: false, ol: false, align: "left", font: "Aptos (основной текст)", size: 12, style: "normal", rtl: false, lineH: 1.08 });
  const [block, setBlock] = useState<BlockInfo>({ left: 0, right: 0, before: 0, after: 8 });
  const [hist, setHist] = useState({ undo: false, redo: false });
  const [hasSel, setHasSel] = useState(false);
  const [stats, setStats] = useState<Stats>({ words: 0, chars: 0, charsNoSpace: 0, paras: 1 });
  const [version, setVersion] = useState(0); // bumps on any change (autosave/dirty)
  const [empty, setEmpty] = useState(true);

  const inEd = (n: Node | null) => !!(n && ref.current && ref.current.contains(n));

  /* ================= UNIFIED HISTORY =================
   * One snapshot stack for EVERY change of the document: typing, execCommand, direct DOM edits (paragraph/table/picture/SmartArt operations that
   * the browser's native undo cannot see). A logical operation = one snapshot = one Ctrl+Z step. Native undo is never used (beforeinput
   * historyUndo/historyRedo are intercepted), so Ribbon, context menu, Mini Toolbar, dialogs and hot keys share one behaviour.
   * Typing is grouped by pauses (400 ms); every other command is flushed + recorded immediately. */
  interface Snap { html: string; sel: { s: number[]; so: number; e: number[]; eo: number } | null; label?: string }
  const H = useRef({ stack: [] as Snap[], idx: -1, timer: 0 as number, size: 0, batch: 0, nextLabel: "" });
  const [histLabels, setHistLabels] = useState<{ idx: number; label: string }[]>([]);
  const norm = (html: string) => html.replace(/ class="([^"]*)"/g, (_m, c: string) => { const t = c.split(/\s+/).filter((x) => x && x !== "sel" && x !== "is-sel" && x !== "ed"); return t.length ? ` class="${t.join(" ")}"` : ""; });
  const pathOf = (n: Node | null): number[] | null => {
    const root = ref.current; const p: number[] = [];
    while (n && n !== root) { const par: ParentNode | null = n.parentNode; if (!par) return null; p.unshift(Array.prototype.indexOf.call(par.childNodes, n)); n = par as Node; }
    return n === root ? p : null;
  };
  const nodeAt = (p: number[]): Node | null => p.reduce<Node | null>((n, i) => n?.childNodes[i] ?? null, ref.current);
  const captureSel = (): Snap["sel"] => {
    const sel = window.getSelection();
    const r = sel && sel.rangeCount && inEd(sel.anchorNode) ? sel.getRangeAt(0) : saved.current && inEd(saved.current.startContainer) ? saved.current : null;
    if (!r) return null;
    const s = pathOf(r.startContainer), e = pathOf(r.endContainer);
    return s && e ? { s, so: r.startOffset, e, eo: r.endOffset } : null;
  };
  const publish = () => {
    const h = H.current;
    setHist({ undo: h.idx > 0, redo: h.idx < h.stack.length - 1 });
    const list: { idx: number; label: string }[] = [];
    for (let i = h.idx; i >= Math.max(1, h.idx - 14); i--) {
      list.push({ idx: i, label: h.stack[i]?.label || "Правка текста" });
    }
    setHistLabels(list);
  };
  const record = useCallback((label?: string) => {
    const root = ref.current; if (!root) return;
    const h = H.current;
    if (h.batch) return; // inside batch(): the whole group is recorded once at the end
    if (h.timer) { window.clearTimeout(h.timer); h.timer = 0; }
    const html = norm(root.innerHTML);
    if (h.idx >= 0 && h.stack[h.idx].html === html) { h.stack[h.idx].sel = captureSel(); return; }
    h.stack.length = h.idx + 1;
    const finalLabel = label || h.nextLabel || "Ввод текста";
    h.nextLabel = "";
    h.stack.push({ html, sel: captureSel(), label: finalLabel }); h.idx++;
    h.size += html.length;
    while (h.stack.length > 200 || (h.size > 80e6 && h.stack.length > 2)) { h.size -= h.stack[0].html.length; h.stack.shift(); h.idx--; }
    publish();
  }, []);
  /** typing: record after a pause so one burst of characters is one Undo step */
  const recordSoon = useCallback(() => {
    const h = H.current;
    if (h.timer) window.clearTimeout(h.timer);
    h.timer = window.setTimeout(() => { h.timer = 0; record(); }, 400);
  }, [record]);
  const touch = useCallback(() => { record(); setVersion((v) => v + 1); }, [record]);
  const goto = useCallback((i: number) => {
    const root = ref.current; const h = H.current; const sn = h.stack[i];
    if (!root || !sn) return;
    h.idx = i;
    const sas = Array.from(root.querySelectorAll(".smartart"));
    const detail = { saIdx: sas.findIndex((e) => e.classList.contains("sel")), nid: root.querySelector(".sa-shp.sel")?.getAttribute("data-nid") ?? null };
    root.innerHTML = sn.html;
    root.focus({ preventScroll: true });
    if (sn.sel) {
      const a = nodeAt(sn.sel.s), b = nodeAt(sn.sel.e);
      if (a && b) { try { const r = document.createRange(); r.setStart(a, Math.min(sn.sel.so, a.nodeType === 3 ? (a as Text).length : a.childNodes.length)); r.setEnd(b, Math.min(sn.sel.eo, b.nodeType === 3 ? (b as Text).length : b.childNodes.length)); const sl = window.getSelection(); sl?.removeAllRanges(); sl?.addRange(r); saved.current = r.cloneRange(); } catch { /* ignore */ } }
    }
    root.dispatchEvent(new CustomEvent("aw-restored", { detail }));
    publish(); computeStats(); refresh(); setVersion((v) => v + 1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** run several editor commands as ONE logical operation (one Undo step) */
  const batch = useCallback((fn: () => void) => {
    record();
    H.current.batch++;
    try { fn(); } finally { H.current.batch--; }
    touch();
  }, [record, touch]);
  const undo = useCallback(() => { dismissPasteOptions(); record(); const h = H.current; if (h.idx > 0) goto(h.idx - 1); }, [record, goto, dismissPasteOptions]);
  const redo = useCallback(() => { dismissPasteOptions(); record(); const h = H.current; if (h.idx < h.stack.length - 1) goto(h.idx + 1); }, [record, goto, dismissPasteOptions]);
  const undoTo = useCallback((idx: number) => { dismissPasteOptions(); record(); const h = H.current; if (idx >= 0 && idx < h.stack.length) goto(idx); }, [record, goto, dismissPasteOptions]);

  const computeStats = useCallback(() => {
    const root = ref.current;
    if (!root) return;
    const text = root.innerText.replace(/\u200b/g, "");
    const t = text.trim();
    const words = t ? t.split(/\s+/).length : 0;
    setStats({ words, chars: text.replace(/\n/g, "").length, charsNoSpace: text.replace(/\s/g, "").length, paras: root.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li").length || 1 });
    setEmpty(!t && !root.querySelector("img,table,iframe,.pgbrk,.textbox,.aw-shape,.aw-math"));
  }, []);

  const refresh = useCallback(() => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root || !sel || !sel.rangeCount || !inEd(sel.anchorNode)) return;
    saved.current = sel.getRangeAt(0).cloneRange();
    setHasSel(!sel.isCollapsed);
    const q = (c: string) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    const node = sel.anchorNode!;
    const el = (node.nodeType === 3 ? node.parentElement : (node as HTMLElement)) as HTMLElement;
    const cs = getComputedStyle(el);
    const blk = (el.closest(BLOCK_SEL) as HTMLElement) || el;
    const bcs = getComputedStyle(blk);
    const ta = bcs.textAlign;
    const fam = firstFamily(cs.fontFamily);
    const f = FONTS.find((x) => firstFamily(x.stack).toLowerCase() === fam.toLowerCase());
    const tag = blk.tagName.toLowerCase();
    const ds = blk.getAttribute("data-style");
    const style = ds || (/^h[1-6]$/.test(tag) ? tag : blk.style.marginBottom === "0px" ? "nospace" : "normal");
    setFmt({
      bold: q("bold"),
      italic: q("italic"),
      underline: q("underline"),
      strike: q("strikeThrough"),
      sub: q("subscript"),
      sup: q("superscript"),
      ul: q("insertUnorderedList"),
      ol: q("insertOrderedList"),
      align: ta === "center" ? "center" : ta === "right" || ta === "end" ? "right" : ta === "justify" ? "justify" : "left",
      font: f ? f.label : fam,
      size: Math.round(parseFloat(cs.fontSize) * 0.75 * 10) / 10,
      style,
      rtl: bcs.direction === "rtl",
      lineH: Math.round((parseFloat(bcs.lineHeight) / parseFloat(bcs.fontSize)) * 100) / 100 || 1.08,
    });
    setBlock({
      left: Math.round((parseFloat(bcs.marginLeft) / PX_CM) * 100) / 100 || 0,
      right: Math.round((parseFloat(bcs.marginRight) / PX_CM) * 100) / 100 || 0,
      before: Math.round(parseFloat(bcs.marginTop) * 0.75) || 0,
      after: Math.round(parseFloat(bcs.marginBottom) * 0.75) || 0,
    });
  }, []);

  const restore = useCallback(() => {
    const sel = window.getSelection();
    if (!sel) return;
    if (sel.rangeCount && inEd(sel.anchorNode)) return;
    if (saved.current && inEd(saved.current.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    } else if (ref.current) {
      const r = document.createRange();
      r.selectNodeContents(ref.current);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }, []);

  /** replace transient size markers produced by execCommand('fontSize') */
  const fixSizes = useCallback((pt?: number) => {
    const root = ref.current;
    if (!root) return;
    const size = pt ?? Number((root as HTMLElement).dataset.pendingSize || 0);
    if (!size) return;
    // Chrome puts the transient marker on <font size=7>, but REUSES an existing <b>/<i>/<u>/<span> if the selection is exactly that element
    root.querySelectorAll<HTMLElement>('font[size="7"], [style*="xxx-large"]').forEach((n) => {
      if (n.tagName !== "FONT") { n.style.fontSize = size + "pt"; return; }
      const span = document.createElement("span");
      span.style.fontSize = size + "pt";
      while (n.firstChild) span.appendChild(n.firstChild);
      n.replaceWith(span);
    });
    // inner spans with explicit size override outer
    root.querySelectorAll<HTMLElement>("span[style*='font-size'] span[style*='font-size']").forEach((inner) => {
      const outer = inner.parentElement as HTMLElement;
      if (outer.childNodes.length === 1) outer.style.fontSize = "";
    });
  }, []);

  /** focus the editor WITHOUT losing the selection saved before a dialog/menu took focus (focus() alone would reset the caret to the start) */
  const focusKeepSel = useCallback(() => {
    const root = ref.current;
    if (!root) return;
    const keep = saved.current && inEd(saved.current.startContainer) && !(window.getSelection()?.rangeCount && inEd(window.getSelection()!.anchorNode)) ? saved.current.cloneRange() : null;
    root.focus({ preventScroll: true });
    if (keep) { const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(keep); } else restore();
  }, [restore]);

  const exec = useCallback(
    (cmd: string, val?: string) => {
      const root = ref.current;
      if (!root || root.getAttribute("contenteditable") === "false") return;
      if (cmd === "undo") return undo();
      if (cmd === "redo") return redo();
      if (cmd !== "insertHTML" && cmd !== "insertText") dismissPasteOptions();
      H.current.nextLabel =
        cmd === "bold" ? "Полужирный" :
        cmd === "italic" ? "Курсив" :
        cmd === "underline" ? "Подчёркивание" :
        cmd === "strikeThrough" ? "Зачёркивание" :
        cmd === "foreColor" ? "Цвет текста" :
        cmd === "hiliteColor" ? "Цвет выделения" :
        cmd === "fontName" ? "Шрифт" :
        cmd === "fontSize" ? "Размер шрифта" :
        cmd === "insertUnorderedList" ? "Маркированный список" :
        cmd === "insertOrderedList" ? "Нумерованный список" :
        cmd.startsWith("justify") ? "Выравнивание" :
        cmd === "insertHTML" ? "Вставка" : cmd;
      if (cmd !== "insertHTML" && cmd !== "insertText") {
        lastActionRef.current = { kind: "exec", cmd, val };
      }
      focusKeepSel();
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(cmd, false, val);
      refresh();
      computeStats();
      touch();
    },
    [restore, refresh, computeStats, undo, redo, touch, focusKeepSel, dismissPasteOptions]
  );

  const repeatLastAction = useCallback(() => {
    const la = lastActionRef.current;
    if (!la) { toast("Нет действия для повтора (F4)"); return; }
    if (la.kind === "exec") exec(la.cmd, la.val);
  }, [exec, toast]);

  const insertHTML = useCallback((html: string) => exec("insertHTML", html), [exec]);

  const setFont = (stack: string) => exec("fontName", stack);
  const setSize = (pt: number) => {
    const root = ref.current;
    if (!root) return;
    root.dataset.pendingSize = String(pt);
    exec("fontSize", "7");
    fixSizes(pt);
    refresh();
  };
  const bumpSize = (dir: 1 | -1) => {
    const cur = fmt.size;
    const next = dir > 0 ? SIZES.find((s) => s > cur) ?? cur + 2 : [...SIZES].reverse().find((s) => s < cur) ?? Math.max(1, cur - 1);
    setSize(next);
  };

  const selectedBlocks = useCallback((): HTMLElement[] => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root) return [];
    restore();
    if (!sel || !sel.rangeCount) return [];
    const range = sel.getRangeAt(0);
    const all = Array.from(root.querySelectorAll<HTMLElement>(BLOCK_SEL)).filter((el) => range.intersectsNode(el));
    return all.filter((el) => !el.querySelector(BLOCK_SEL));
  }, [restore]);

  /** Paragraph-level edits are applied to the block elements in place. KNOWN LIMITATION (docs/AURAWORD_FORMATTING_AUDIT.md): such DOM-attribute changes are not
   *  recorded by the browser's native undo stack (execCommand("insertHTML") over a whole <p> merges neighbouring paragraphs — tried and rejected). */
  const applyBlock = useCallback(
    (fn: (el: HTMLElement) => void) => {
      const bl = selectedBlocks();
      if (!bl.length) {
        toast("Установите курсор в абзац");
        return;
      }
      bl.forEach(fn);
      refresh();
      touch();
    },
    [selectedBlocks, refresh, toast]
  );

  /** Character-level formatting that execCommand cannot express (underline styles/colour, caps, spacing, baseline shift, hidden text, text effects…).
   *  `fn` styles one <span> that is wrapped around every text run inside the selection; the result is inserted with insertHTML so Undo/Redo keep working
   *  and all other formatting inside the selection is preserved. Returns false when nothing is selected. */
  const applyInline = (fn: (span: HTMLElement) => void): boolean => {
    const root = ref.current;
    if (!root || root.getAttribute("contenteditable") === "false") return false;
    focusKeepSel();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) { toast("Выделите текст, к которому нужно применить форматирование"); return false; }
    const range = sel.getRangeAt(0).cloneRange();
    // every text node that intersects the selection is wrapped IN PLACE (split at the range boundaries) — ancestors (<b>, size, colour …) stay intact
    const scope = range.commonAncestorContainer;
    const texts: Text[] = [];
    if (scope.nodeType === 3) texts.push(scope as Text);
    else { const tw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT); while (tw.nextNode()) { const t = tw.currentNode as Text; if (range.intersectsNode(t)) texts.push(t); } }
    const spans: HTMLElement[] = [];
    texts.forEach((t) => {
      if (!t.data || t.parentElement?.closest(".smartart, svg, [contenteditable='false']")) return;
      const start = t === range.startContainer ? range.startOffset : 0;
      const end = t === range.endContainer ? range.endOffset : t.length;
      if (start >= end) return;
      let node = t;
      if (end < node.length) node.splitText(end);
      if (start > 0) node = node.splitText(start);
      const sp = document.createElement("span");
      fn(sp);
      node.replaceWith(sp);
      sp.appendChild(node);
      spans.push(sp);
    });
    if (!spans.length) return false;
    const rg = document.createRange();
    rg.setStartBefore(spans[0]); rg.setEndAfter(spans[spans.length - 1]);
    sel.removeAllRanges(); sel.addRange(rg);
    refresh(); computeStats(); touch();
    return true;
  };

  /** Paragraph styles are applied by editing the DOM directly (retag / enter or leave a list) — execCommand('formatBlock') produces nested <p><ul> garbage and merges paragraphs. */
  const applyStyle = (id: string) => {
    const st = STYLES.find((s) => s.id === id);
    const root = ref.current;
    if (!st || !root) return;
    const blocks = selectedBlocks();
    if (!blocks.length) { toast("Установите курсор в абзац"); return; }
    const done: HTMLElement[] = [];
    const retag = (el: HTMLElement, tag: string): HTMLElement => {
      if (el.tagName.toLowerCase() === tag) return el;
      const n = document.createElement(tag);
      Array.from(el.attributes).forEach((a) => n.setAttribute(a.name, a.value));
      while (el.firstChild) n.appendChild(el.firstChild);
      el.replaceWith(n);
      return n;
    };
    const leaveList = (li: HTMLElement): HTMLElement => {
      const list = li.parentElement as HTMLElement;
      const p = document.createElement("p");
      while (li.firstChild) p.appendChild(li.firstChild);
      const after = Array.from(list.children).slice(Array.from(list.children).indexOf(li) + 1);
      if (after.length) { const tail = list.cloneNode(false) as HTMLElement; after.forEach((x) => tail.appendChild(x)); list.after(tail); }
      li.remove();
      list.after(p);
      if (!list.children.length) list.remove();
      return p;
    };
    const toList = (el: HTMLElement, type: "ul" | "ol"): HTMLElement => {
      if (el.tagName === "LI") {
        const list = el.parentElement as HTMLElement;
        if (list.tagName.toLowerCase() === type) return el;
        const n = document.createElement(type); // switch list kind for this item
        const sibs = Array.from(list.children), i = sibs.indexOf(el), tail = sibs.slice(i + 1);
        list.after(n); n.appendChild(el);
        if (tail.length) { const t = list.cloneNode(false) as HTMLElement; tail.forEach((x) => t.appendChild(x)); n.after(t); }
        if (!list.children.length) list.remove();
        const pv = n.previousElementSibling;
        if (pv && pv.tagName.toLowerCase() === type) { while (n.firstChild) pv.appendChild(n.firstChild); n.remove(); }
        return el;
      }
      const li = document.createElement("li");
      Array.from(el.attributes).filter((a) => a.name === "style").forEach((a) => li.setAttribute(a.name, a.value));
      while (el.firstChild) li.appendChild(el.firstChild);
      const prev = el.previousElementSibling;
      if (prev && prev.tagName.toLowerCase() === type) { prev.appendChild(li); el.remove(); }
      else { const list = document.createElement(type); list.appendChild(li); el.replaceWith(list); }
      const l = li.parentElement!, nx = l.nextElementSibling;
      if (nx && nx.tagName.toLowerCase() === type) { while (nx.firstChild) l.appendChild(nx.firstChild); nx.remove(); }
      return li;
    };
    blocks.forEach((b0) => {
      let el: HTMLElement = b0;
      const inTable = !!el.closest("td,th");
      if (st.list) { if (!inTable) el = toList(el, st.list); }
      else if (!inTable) { if (el.tagName === "LI") el = leaveList(el); el = retag(el, st.tag); }
      const prev = STYLES.find((s) => s.id === el.getAttribute("data-style"));
      const reset = prev ? Object.keys(prev.css) : STYLE_CSS_KEYS.filter((k) => !["textAlign", "marginLeft", "marginRight"].includes(k));
      reset.forEach((k) => ((el.style as unknown as Record<string, string>)[k] = ""));
      el.removeAttribute("data-style");
      if (id !== "normal") el.setAttribute("data-style", id);
      Object.entries(st.css).forEach(([k, v]) => ((el.style as unknown as Record<string, string>)[k] = v));
      if (!el.getAttribute("style")) el.removeAttribute("style");
      done.push(el);
    });
    // restore a selection over the restyled blocks
    const sel = window.getSelection();
    if (sel && done.length) {
      const r = document.createRange();
      r.setStart(done[0], 0);
      r.setEnd(done[done.length - 1], done[done.length - 1].childNodes.length);
      sel.removeAllRanges(); sel.addRange(r);
      saved.current = r.cloneRange();
    }
    root.focus({ preventScroll: true });
    refresh();
    computeStats();
    touch();
  };

  /* ---------- clipboard ---------- */
  const cut = () => {
    exec("cut");
  };
  const copy = () => {
    exec("copy");
    toast("Скопировано");
  };
  /** One paste pipeline for Ctrl+V, the ribbon and the context menu.
   *  keep  = keep source formatting   merge = keep structure, drop colours/fonts/sizes   text = plain text only
   *  HTML that was copied inside AuraWord (SmartArt, shapes, equations …) is recognised by its plain-text twin and re-inserted with the internal allowlist;
   *  everything else is sanitized with the strict external allowlist BEFORE it reaches the DOM. */
  const computePasteAnchor = () => {
    const root = ref.current;
    const isZero = (r: DOMRect | undefined) => !r || (r.top === 0 && r.bottom === 0 && r.left === 0 && r.right === 0);
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const range = sel.getRangeAt(0);
      const rects = range.getClientRects();
      const lastRect = rects.length ? rects[rects.length - 1] : undefined;
      if (lastRect && !isZero(lastRect)) {
        return { top: Math.max(8, lastRect.bottom + 6), left: Math.max(8, lastRect.right + 4) };
      }
      const br = range.getBoundingClientRect();
      if (!isZero(br)) {
        return { top: Math.max(8, br.bottom + 6), left: Math.max(8, br.right + 4) };
      }
      // Fallback for collapsed multi-line / empty-block carets where browsers report (0,0,0,0).
      let node: Node | null = range.endContainer;
      if (node.nodeType === 1 && range.endOffset > 0) {
        const el = node as Element;
        node = el.childNodes[Math.min(el.childNodes.length - 1, range.endOffset - 1)] ?? el;
      }
      while (node && node !== root) {
        const el = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement;
        if (el) {
          const er = el.getBoundingClientRect();
          if (!isZero(er)) {
            return { top: Math.max(8, er.bottom + 6), left: Math.max(8, Math.min(er.right, er.left + 120) + 4) };
          }
        }
        node = node.parentNode;
      }
    }
    if (root) {
      const rr = root.getBoundingClientRect();
      if (!isZero(rr)) return { top: Math.max(8, Math.min(window.innerHeight - 80, rr.top + 48)), left: Math.max(8, rr.left + 24) };
    }
    return { top: 120, left: 120 };
  };
  const executePasteInsert = (d: { html?: string; text?: string; image?: string }, mode: PasteMode, internal: boolean) => {
    if (d.image && !d.html && !(d.text ?? "").trim()) { exec("insertHTML", `<img src="${d.image}" alt="">`); return; }
    const text = d.text ?? "";
    if (mode === "text" || !d.html) { if (text) exec("insertText", text); return; }
    const base = internal ? sanitizeInternal(internalClip?.html ?? d.html) : sanitizeExternal(d.html);
    const html = transformPasteHtml(base, mode, { keepBulletsAndNumbers: pastePrefsRef.current.keepBulletsAndNumbers, internal });
    if (!html.replace(/<[^>]*>|\s|&nbsp;/g, "") && !/<img|<table|<hr/.test(html)) { if (text) exec("insertText", text); return; }
    exec("insertHTML", html);
    if (/<img[^>]+src="(https?:|blob:)/i.test(html) && ref.current) void embedExternalImages(ref.current).then((r) => { if (r.embedded) touch(); if (r.failed.length) toast(`Не удалось загрузить изображений: ${r.failed.length}`); });
  };
  const pasteData = (d: { html?: string; text?: string; image?: string }, mode?: PasteMode) => {
    const text = d.text ?? "";
    const internal = !!(internalClip && d.html && internalClip.text === text);
    const effectiveMode: PasteMode = mode ?? (internal ? pastePrefsRef.current.withinDoc : pastePrefsRef.current.fromOtherApps);
    const beforeHtml = ref.current ? ref.current.innerHTML : null;
    pasteGuardUntilRef.current = performance.now() + 400;
    executePasteInsert(d, effectiveMode, internal);
    if (pastePrefsRef.current.showPasteOptionsButton && (d.html || d.text || d.image)) {
      lastPasteBeforeRef.current = beforeHtml;
      const pos = computePasteAnchor();
      setPasteOptions({ mode: effectiveMode, internal, top: pos.top, left: pos.left, data: d });
      requestAnimationFrame(() => {
        const nextPos = computePasteAnchor();
        setPasteOptions((prev) => (prev ? { ...prev, top: nextPos.top, left: nextPos.left } : null));
      });
    } else {
      dismissPasteOptions();
    }
  };
  const applyPasteMode = (mode: PasteMode) => {
    if (!pasteOptions || !ref.current || lastPasteBeforeRef.current === null) return;
    pasteGuardUntilRef.current = performance.now() + 400;
    ref.current.innerHTML = lastPasteBeforeRef.current;
    restore();
    executePasteInsert(pasteOptions.data, mode, pasteOptions.internal);
    const pos = computePasteAnchor();
    setPasteOptions((prev) => (prev ? { ...prev, mode, top: pos.top, left: pos.left } : null));
    requestAnimationFrame(() => {
      const nextPos = computePasteAnchor();
      setPasteOptions((prev) => (prev ? { ...prev, top: nextPos.top, left: nextPos.left } : null));
    });
    touch();
  };
  const paste = async (m?: boolean | PasteMode) => {
    const mode: PasteMode | undefined = m === undefined ? undefined : m === true ? "text" : m === false ? "keep" : m;
    try {
      let html = "", text = "", image = "";
      if (navigator.clipboard.read) {
        for (const it of await navigator.clipboard.read()) {
          if (it.types.includes("text/html")) html = await (await it.getType("text/html")).text();
          if (it.types.includes("text/plain")) text = await (await it.getType("text/plain")).text();
          const im = it.types.find((t) => /^image\/(png|jpeg|gif|webp|bmp)$/.test(t));
          if (im) image = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(fr.error); (async () => fr.readAsDataURL(await it.getType(im)))(); });
        }
      } else text = await navigator.clipboard.readText();
      if (!html && !text && !image) { toast("Буфер обмена пуст"); return; }
      pasteData({ html, text, image }, mode);
    } catch {
      try { const t = await navigator.clipboard.readText(); if (t) { pasteData({ text: t }, "text"); return; } } catch { /* fall through */ }
      toast("Нет доступа к буферу обмена. Используйте Ctrl+V");
    }
  };
  const addClip = useCallback((text: string, html: string) => {
    if (!text.trim() && !html.trim()) return;
    const item: ClipItem = {
      id: "c-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      text,
      html,
      time: new Date().toLocaleTimeString((typeof document !== "undefined" ? document.documentElement.lang : "") || undefined, { hour: "2-digit", minute: "2-digit" }),
    };
    setClipboardItems((prev) => {
      if (prev[0] && prev[0].text === text && prev[0].html === html) return prev;
      const pinned = prev.filter((x) => x.pinned);
      const rest = prev.filter((x) => !x.pinned).slice(0, 18);
      return [item, ...pinned, ...rest];
    });
  }, []);
  const togglePinClip = useCallback((id: string) => {
    setClipboardItems((prev) => prev.map((it) => (it.id === id ? { ...it, pinned: !it.pinned } : it)));
  }, []);
  const removeClip = useCallback((id: string) => {
    setClipboardItems((prev) => prev.filter((it) => it.id !== id));
  }, []);
  const clearClips = useCallback(() => {
    setClipboardItems((prev) => prev.filter((it) => it.pinned));
  }, []);

  const stopPainter = useCallback(() => {
    painter.current = null;
    painterModeRef.current = "off";
    setPainterOn(false);
    setPainterSticky(false);
  }, []);
  const startPainter = (sticky = false) => {
    if (painterModeRef.current !== "off" && !sticky) { stopPainter(); return; }
    restore();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const node = sel.anchorNode!;
    const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement;
    const cs = getComputedStyle(el);
    painter.current = {
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      textDecorationLine: cs.textDecorationLine,
      textDecorationStyle: cs.textDecorationStyle,
      textDecorationColor: cs.textDecorationColor,
      color: cs.color,
      backgroundColor: cs.backgroundColor === "rgba(0, 0, 0, 0)" ? "" : cs.backgroundColor,
      letterSpacing: cs.letterSpacing === "normal" ? "" : cs.letterSpacing,
      textTransform: cs.textTransform === "none" ? "" : cs.textTransform,
    };
    painterModeRef.current = sticky ? "sticky" : "once";
    setPainterOn(true);
    setPainterSticky(sticky);
    toast(sticky ? "Формат по образцу (липкий режим, Esc — выход)" : "Выделите текст, к которому нужно применить формат");
  };
  const applyPainter = () => {
    if (!painter.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const p = painter.current;
    batch(() => {
      const ok = applyInline((sp) => {
        sp.style.fontFamily = p.fontFamily;
        sp.style.fontSize = p.fontSize;
        sp.style.fontWeight = p.fontWeight;
        sp.style.fontStyle = p.fontStyle;
        sp.style.textDecorationLine = p.textDecorationLine === "none" ? "" : p.textDecorationLine;
        if (p.textDecorationLine !== "none") {
          sp.style.textDecorationStyle = p.textDecorationStyle;
          sp.style.textDecorationColor = p.textDecorationColor;
        }
        sp.style.color = p.color;
        if (p.backgroundColor) sp.style.backgroundColor = p.backgroundColor;
        if (p.letterSpacing) sp.style.letterSpacing = p.letterSpacing;
        if (p.textTransform) sp.style.textTransform = p.textTransform;
      });
      if (!ok) {
        const r = sel.getRangeAt(0);
        if (r.commonAncestorContainer.nodeType === 1 && (r.commonAncestorContainer as Element).closest?.(".smartart,svg,[contenteditable='false']")) return;
      }
    });
    if (painterModeRef.current !== "sticky") stopPainter();
    refresh();
  };

  const selectSimilarFormatting = useCallback(() => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root || !sel || !sel.rangeCount) return;
    const node = sel.anchorNode!;
    const el = (node.nodeType === 3 ? node.parentElement : node) as HTMLElement;
    const cs = getComputedStyle(el);
    const sig = `${cs.fontFamily}|${cs.fontSize}|${cs.fontWeight}|${cs.color}`;
    const blocks = Array.from(root.querySelectorAll<HTMLElement>("p,h1,h2,h3,h4,h5,h6,li"));
    const matching = blocks.filter((b) => {
      const bcs = getComputedStyle(b);
      return `${bcs.fontFamily}|${bcs.fontSize}|${bcs.fontWeight}|${bcs.color}` === sig;
    });
    if (!matching.length) { toast("Похожих фрагментов не найдено"); return; }
    const r = document.createRange();
    r.setStartBefore(matching[0]);
    r.setEndAfter(matching[matching.length - 1]);
    sel.removeAllRanges();
    sel.addRange(r);
    toast(`Выделено блоков с похожим форматом: ${matching.length}`);
  }, [toast]);

  const selectAllObjects = useCallback(() => {
    const root = ref.current;
    if (!root) return;
    const objs = Array.from(root.querySelectorAll<HTMLElement>(".aw-shape, .smartart, img"));
    if (!objs.length) { toast("Объектов в документе нет"); return; }
    objs.forEach((o) => o.classList.add("sel"));
    toast(`Выделено объектов: ${objs.length}`);
  }, [toast]);

  const changeCase = (mode: "sentence" | "lower" | "upper" | "title" | "toggle") => {
    restore();
    const sel = window.getSelection();
    const t = sel?.toString();
    if (!t) {
      toast("Выделите текст");
      return;
    }
    let r = t;
    if (mode === "lower") r = t.toLowerCase();
    if (mode === "upper") r = t.toUpperCase();
    if (mode === "sentence") r = t.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    if (mode === "title") r = t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    if (mode === "toggle") r = [...t].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join("");
    exec("insertText", r);
  };

  const clearFormat = () => {
    batch(() => {
      exec("removeFormat");
      const bl = selectedBlocks();
      bl.forEach((el) => {
        // Keep structural paragraph properties (alignment, RTL direction, indents, borders) unless set by a named style.
        const keepAlign = el.style.textAlign;
        const keepDir = el.style.direction;
        const keepMl = el.style.marginLeft;
        const keepMr = el.style.marginRight;
        const keepTi = el.style.textIndent;
        el.removeAttribute("data-style");
        el.style.fontFamily = "";
        el.style.fontSize = "";
        el.style.fontWeight = "";
        el.style.fontStyle = "";
        el.style.color = "";
        el.style.backgroundColor = "";
        el.style.textDecoration = "";
        el.style.letterSpacing = "";
        el.style.textTransform = "";
        el.style.fontVariant = "";
        el.style.lineHeight = "";
        el.style.marginTop = "";
        el.style.marginBottom = "";
        if (keepAlign) el.style.textAlign = keepAlign;
        if (keepDir) el.style.direction = keepDir;
        if (keepMl) el.style.marginLeft = keepMl;
        if (keepMr) el.style.marginRight = keepMr;
        if (keepTi) el.style.textIndent = keepTi;
        if (!el.getAttribute("style")) el.removeAttribute("style");
      });
    });
  };

  /* ---------- find / replace ---------- */
  const SEARCH_SKIP = ".smartart, svg, [contenteditable='false'], .pgbrk, .colbrk, .secbrk, script, style";
  const collectSearchRuns = (root: HTMLElement): { nodes: Text[]; starts: number[]; text: string }[] => {
    const groups: { nodes: Text[]; starts: number[]; text: string }[] = [];
    const map = new Map<Element, Text[]>();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p || p.closest(SEARCH_SKIP)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    while (walker.nextNode()) {
      const t = walker.currentNode as Text;
      const blk = t.parentElement?.closest(BLOCK_SEL) ?? root;
      let arr = map.get(blk);
      if (!arr) { arr = []; map.set(blk, arr); }
      arr.push(t);
    }
    map.forEach((nodes) => {
      const starts: number[] = [];
      let text = "";
      for (const n of nodes) {
        starts.push(text.length);
        text += n.nodeValue ?? "";
      }
      if (text) groups.push({ nodes, starts, text });
    });
    return groups;
  };
  const rangeFromOffset = (g: { nodes: Text[]; starts: number[] }, sOff: number, eOff: number): Range | null => {
    const locate = (off: number): [Text, number] | null => {
      for (let i = 0; i < g.nodes.length; i++) {
        const st = g.starts[i];
        const len = (g.nodes[i].nodeValue ?? "").length;
        if (off <= st + len) return [g.nodes[i], Math.max(0, off - st)];
      }
      const last = g.nodes[g.nodes.length - 1];
      return last ? [last, (last.nodeValue ?? "").length] : null;
    };
    const a = locate(sOff), b = locate(eOff);
    if (!a || !b) return null;
    const r = document.createRange();
    r.setStart(a[0], a[1]);
    r.setEnd(b[0], b[1]);
    return r;
  };
  const findAllRanges = (root: HTMLElement, q: string, cs: boolean): Range[] => {
    if (!q) return [];
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), cs ? "g" : "gi");
    const out: Range[] = [];
    for (const g of collectSearchRuns(root)) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(g.text))) {
        const r = rangeFromOffset(g, m.index, m.index + m[0].length);
        if (r) out.push(r);
        if (m[0].length === 0) re.lastIndex++;
      }
    }
    return out;
  };
  const countMatches = (q: string, cs: boolean) => {
    const root = ref.current;
    if (!root || !q) return 0;
    return findAllRanges(root, q, cs).length;
  };
  const findNext = (q: string, cs: boolean, back = false) => {
    const root = ref.current;
    if (!root || !q) return false;
    const ranges = findAllRanges(root, q, cs);
    if (!ranges.length) return false;
    const sel = window.getSelection();
    const cur = sel && sel.rangeCount && inEd(sel.anchorNode) ? sel.getRangeAt(0) : null;
    let pick: Range | undefined;
    if (!cur) {
      pick = back ? ranges[ranges.length - 1] : ranges[0];
    } else if (back) {
      pick = [...ranges].reverse().find((r) => r.compareBoundaryPoints(Range.START_TO_START, cur) < 0) ?? ranges[ranges.length - 1];
    } else {
      pick = ranges.find((r) => r.compareBoundaryPoints(Range.START_TO_END, cur) > 0) ?? ranges[0];
    }
    if (!pick) return false;
    root.focus({ preventScroll: true });
    sel?.removeAllRanges();
    sel?.addRange(pick);
    saved.current = pick.cloneRange();
    const anchorEl = pick.startContainer.nodeType === 3 ? pick.startContainer.parentElement : (pick.startContainer as HTMLElement);
    anchorEl?.scrollIntoView({ block: "center", behavior: "smooth" });
    refresh();
    return true;
  };
  const replaceOne = (q: string, rep: string, cs: boolean) => {
    const sel = window.getSelection();
    const cur = sel?.toString() ?? "";
    if (cur && (cs ? cur === q : cur.toLowerCase() === q.toLowerCase())) exec("insertText", rep);
    return findNext(q, cs);
  };
  const replaceAll = (q: string, rep: string, cs: boolean) => {
    const root = ref.current;
    if (!root || !q) return 0;
    const ranges = findAllRanges(root, q, cs);
    if (!ranges.length) return 0;
    batch(() => {
      // Replace from back to front so earlier DOM offsets remain valid.
      for (let i = ranges.length - 1; i >= 0; i--) {
        const r = ranges[i];
        r.deleteContents();
        r.insertNode(document.createTextNode(rep));
      }
      computeStats();
    });
    return ranges.length;
  };

  /* ---------- track changes ---------- */
  /** REV-01: a NEW revision is stamped when the edit happens (not when the file is saved); imported ones keep their own data-rev-* */
  const tcStamp = () => {
    let author = "Автор";
    try { const o = JSON.parse(localStorage.getItem("auraword.options.v1") || "null"); if (o?.general?.userName) author = String(o.general.userName); } catch { /* ignore */ }
    const safe = author.replace(/"/g, "&quot;");
    return ` data-rev-author="${safe}" data-rev-date="${new Date().toISOString().replace(/\.\d+Z$/, "Z")}"`;
  };
  const setTracking = (on: boolean) => {
    tracking.current = on;
  };
  const changes = () => Array.from(ref.current?.querySelectorAll<HTMLElement>("ins.tc, del.tc, span.tc-fmt") ?? []);
  const nearestChange = (dir: 1 | -1): HTMLElement | null => {
    const list = changes();
    if (!list.length) return null;
    const sel = window.getSelection();
    const anchor = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (!anchor) return list[0];
    if (dir > 0) return list.find((el) => anchor.comparePoint(el, 0) > 0 || (anchor.comparePoint(el, 0) === 0 && false)) ?? list[0];
    return [...list].reverse().find((el) => anchor.comparePoint(el, 0) < 0) ?? list[list.length - 1];
  };
  const goChange = (dir: 1 | -1) => {
    const el = nearestChange(dir);
    if (!el) {
      toast("В документе нет исправлений");
      return;
    }
    const r = document.createRange();
    r.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
    el.scrollIntoView({ block: "center" });
    refresh();
  };
  const resolveChange = (el: HTMLElement, accept: boolean) => {
    const isIns = el.tagName === "INS";
    if ((isIns && accept) || (!isIns && !accept)) {
      const p = el.parentNode!;
      while (el.firstChild) p.insertBefore(el.firstChild, el);
      p.removeChild(el);
    } else el.remove();
  };
  const resolve = (accept: boolean, all: boolean) => {
    const list = all ? changes() : (() => { const s = window.getSelection(); const a = s?.anchorNode; const e = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("ins.tc, del.tc, span.tc-fmt")) as HTMLElement | null; const n = e ?? nearestChange(1); return n ? [n] : []; })();
    if (!list.length) {
      toast("В документе нет исправлений");
      return;
    }
    // a tracked FORMATTING change (w:rPrChange): accepting keeps the new look; reverting would need the old rPr → mapped back to CSS, which is not implemented
    const fmt = list.filter((el) => el.classList.contains("tc-fmt"));
    list.filter((el) => !el.classList.contains("tc-fmt")).forEach((el) => resolveChange(el, accept));
    if (accept) fmt.forEach((el) => { const p = el.parentNode!; while (el.firstChild) p.insertBefore(el.firstChild, el); p.removeChild(el); });
    else if (fmt.length) toast("Отклонение изменений форматирования пока не поддерживается — они сохранены в документе без изменений");
    computeStats();
    touch();
    toast(all ? (accept ? "Все изменения приняты" : "Все изменения отклонены") : accept ? "Изменение принято" : "Изменение отклонено");
  };

  /* ---------- events ---------- */
  useEffect(() => {
    const onSel = () => refresh();
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, [refresh]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const onBefore = (ev: Event) => {
      const e = ev as InputEvent;
      if (e.inputType === "historyUndo") { e.preventDefault(); undo(); return; }
      if (e.inputType === "historyRedo") { e.preventDefault(); redo(); return; }
      if (!tracking.current) return;
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const inNode = (n: Node | null, tag: string) => !!((n && (n.nodeType === 3 ? n.parentElement : (n as HTMLElement))?.closest(tag)) || null);
      const t = e.inputType;
      if (t === "insertText" && e.data) {
        if (!sel.isCollapsed) {
          const txt = sel.toString();
          e.preventDefault();
          document.execCommand("insertHTML", false, `<del class="tc"${tcStamp()}>${esc(txt)}</del><ins class="tc"${tcStamp()}>${esc(e.data)}</ins>`);
        } else if (!inNode(sel.anchorNode, "ins.tc")) {
          e.preventDefault();
          document.execCommand("insertHTML", false, `<ins class="tc"${tcStamp()}>${esc(e.data)}</ins>`);
        }
      } else if (t === "insertFromPaste" || t === "insertFromDrop") {
        const txt = e.dataTransfer?.getData("text/plain") ?? e.data ?? "";
        if (txt) {
          const prev = !sel.isCollapsed ? sel.toString() : "";
          e.preventDefault();
          const delHtml = prev ? `<del class="tc"${tcStamp()}>${esc(prev)}</del>` : "";
          document.execCommand("insertHTML", false, `${delHtml}<ins class="tc"${tcStamp()}>${esc(txt).replace(/\r?\n/g, "<br>")}</ins>`);
        }
      } else if (t === "insertParagraph" || t === "insertLineBreak") {
        if (!sel.isCollapsed) {
          const prev = sel.toString();
          e.preventDefault();
          document.execCommand("insertHTML", false, `<del class="tc"${tcStamp()}>${esc(prev)}</del><br><ins class="tc"${tcStamp()}>\u200b</ins>`);
        }
      } else if (t === "deleteContentBackward" || t === "deleteContentForward" || t === "deleteByCut") {
        const back = t !== "deleteContentForward";
        if (sel.isCollapsed) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (sel as any).modify("extend", back ? "backward" : "forward", "character");
        }
        if (sel.isCollapsed) return;
        e.preventDefault();
        const r = sel.getRangeAt(0);
        if (inNode(r.startContainer, "del.tc")) {
          back ? sel.collapseToStart() : sel.collapseToEnd();
          return;
        }
        if (inNode(r.startContainer, "ins.tc") && inNode(r.endContainer, "ins.tc")) {
          document.execCommand("delete");
          return;
        }
        const txt = sel.toString();
        document.execCommand("insertHTML", false, `<del class="tc" data-tc-new="1"${tcStamp()}>${esc(txt)}</del>`);
        const created = root.querySelector<HTMLElement>('del.tc[data-tc-new="1"]');
        if (created) {
          created.removeAttribute("data-tc-new");
          if (back) {
            const rr = document.createRange();
            rr.setStartBefore(created);
            rr.collapse(true);
            sel.removeAllRanges();
            sel.addRange(rr);
          }
        }
      }
    };
    const onInput = () => {
      if (performance.now() > pasteGuardUntilRef.current) dismissPasteOptions();
      fixSizes();
      computeStats();
      refresh();
      recordSoon();
      setVersion((v) => v + 1);
    };
    const flush = (e: Event) => { if (e.type === "pointerdown" || (e as KeyboardEvent).ctrlKey || (e as KeyboardEvent).metaKey) { if (H.current.timer) record(); } };
    document.addEventListener("pointerdown", flush, true);
    document.addEventListener("keydown", flush, true);
    const VOID_OBJ = ".pgbrk,.colbrk,.secbrk,.toc,.aw-math,.eq,.smartart,.aw-shape,.wordart,iframe,img";
    const placeCaretIn = (el: HTMLElement, toEnd = false) => {
      const sl = window.getSelection();
      if (!sl) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(!toEnd);
      sl.removeAllRanges();
      sl.addRange(r);
      saved.current = r.cloneRange();
    };
    const isVoidObj = (n: Node | null): n is HTMLElement =>
      !!(n && n.nodeType === 1 && (n as HTMLElement).matches?.(VOID_OBJ));
    const adjacentVoid = (back: boolean): HTMLElement | null => {
      const sl = window.getSelection();
      if (!sl || !sl.rangeCount || !sl.isCollapsed) return null;
      const r = sl.getRangeAt(0);
      const sc = r.startContainer, so = r.startOffset;
      if (sc.nodeType === 1) {
        const el = sc as HTMLElement;
        const cand = back ? el.childNodes[so - 1] : el.childNodes[so];
        if (isVoidObj(cand)) return cand;
      } else if (sc.nodeType === 3) {
        const txt = sc as Text;
        const atEdge = back ? so === 0 : so === txt.length;
        if (atEdge) {
          let sib: Node | null = back ? txt.previousSibling : txt.nextSibling;
          while (sib && sib.nodeType === 3 && !(sib.textContent || "").replace(/\u200b/g, "")) sib = back ? sib.previousSibling : sib.nextSibling;
          if (isVoidObj(sib)) return sib;
        }
      }
      // Also check previous/next block sibling if caret is at the very start/end of a paragraph or empty block
      const blk = (sc.nodeType === 3 ? sc.parentElement : (sc as HTMLElement))?.closest("p,div,li,h1,h2,h3,h4,h5,h6") as HTMLElement | null;
      if (blk && blk !== root && root.contains(blk) && !blk.closest("td,th")) {
        const checkR = document.createRange();
        checkR.selectNodeContents(blk);
        if (back) checkR.setEnd(sc, so);
        else checkR.setStart(sc, so);
        const sideText = checkR.toString().replace(/\u200b/g, "").trim();
        const hasChildObj = !!checkR.cloneContents().querySelector?.(VOID_OBJ);
        if (!sideText && !hasChildObj) {
          const sib = back ? blk.previousElementSibling : blk.nextElementSibling;
          if (isVoidObj(sib) && (sib.matches(".pgbrk,.colbrk,.secbrk,.toc,.smartart,.wordart,.aw-shape,iframe") || (sib.tagName === "P" && sib.querySelector("iframe")))) return sib;
          if (sib && sib.tagName === "P" && sib.children.length === 1 && isVoidObj(sib.firstElementChild) && sib.firstElementChild.matches("iframe,.aw-math,.eq,img")) {
            return sib.firstElementChild as HTMLElement;
          }
        }
      }
      return null;
    };
    // Native undo is never used (its stack knows nothing about direct DOM edits) → hot keys are handled here, layout independent (Ctrl+Я / Ctrl+Н)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const sl = window.getSelection();
        const a = sl?.anchorNode;
        const cell = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("td,th")) as HTMLTableCellElement | null;
        if (cell && root.contains(cell)) {
          e.preventDefault();
          const table = cell.closest("table") as HTMLTableElement;
          const cells = Array.from(table.querySelectorAll<HTMLTableCellElement>("td,th"));
          const i = cells.indexOf(cell);
          if (e.shiftKey) {
            if (i > 0) placeCaretIn(cells[i - 1], true);
          } else if (i < cells.length - 1) {
            placeCaretIn(cells[i + 1], false);
          } else {
            const lastRow = table.rows[table.rows.length - 1];
            const cols = Array.from(lastRow.cells).reduce((s, c) => s + (c.colSpan || 1), 0);
            const tr = document.createElement("tr");
            for (let k = 0; k < cols; k++) {
              const td = document.createElement("td");
              td.innerHTML = "<br>";
              const src = lastRow.cells[Math.min(k, Math.max(0, lastRow.cells.length - 1))];
              if (src && src.tagName !== "TH") {
                for (const prop of ["borderTop", "borderBottom", "borderLeft", "borderRight", "padding", "verticalAlign", "backgroundColor"] as const) {
                  if (src.style[prop]) td.style[prop] = src.style[prop];
                }
              }
              tr.appendChild(td);
            }
            (table.tBodies[0] ?? table).appendChild(tr);
            placeCaretIn(tr.cells[0], false);
            touch();
          }
          refresh();
          return;
        }
      }
      if ((e.key === "Backspace" || e.key === "Delete") && !e.ctrlKey && !e.altKey && !e.metaKey && root.getAttribute("contenteditable") !== "false") {
        const target = adjacentVoid(e.key === "Backspace");
        if (target) {
          e.preventDefault();
          dismissPasteOptions();
          const wrapP = target.parentElement?.tagName === "P" && target.parentElement !== root && target.parentElement.children.length === 1 && !target.parentElement.textContent?.replace(/\u200b/g, "").trim() ? target.parentElement : null;
          const fallback = (wrapP ?? target).nextElementSibling as HTMLElement | null ?? (wrapP ?? target).previousElementSibling as HTMLElement | null;
          (wrapP ?? target).remove();
          if (!root.innerHTML.trim()) root.innerHTML = "<p><br></p>";
          if (fallback && root.contains(fallback) && !fallback.matches(".pgbrk,.colbrk,.secbrk,.toc,.smartart,.aw-shape")) {
            placeCaretIn(fallback, e.key === "Backspace");
          } else if (root.firstElementChild) {
            placeCaretIn(root.firstElementChild as HTMLElement, false);
          }
          computeStats();
          refresh();
          touch();
          return;
        }
      }
      if (root.getAttribute("contenteditable") !== "false") {
        // Custom user symbol shortcut (from SymbolModal)
        const symChar = matchSymbolShortcut(e);
        if (symChar) {
          e.preventDefault();
          document.execCommand("insertText", false, symChar);
          computeStats();
          refresh();
          touch();
          return;
        }
        // Custom style shortcut (from StyleEditorModal)
        const stMatch = matchStyleShortcut(e);
        if (stMatch) {
          e.preventDefault();
          applyBlock((el) => { applySemanticStyleToBlock(el, stMatch, root); });
          touch();
          return;
        }
        // AutoCorrect & AutoFormat As You Type
        if (tryAutoCorrectOnKey(e, root)) {
          computeStats();
          refresh();
          touch();
          return;
        }
        // Next Paragraph Style on Enter
        if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
          const sl = window.getSelection();
          const a = sl?.anchorNode;
          const blk = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("p,h1,h2,h3,h4,h5,h6")) as HTMLElement | null;
          const sid = blk?.getAttribute("data-style");
          const curSt = sid ? getStyleById(sid) : undefined;
          if (blk && root.contains(blk) && curSt?.nextStyle && curSt.nextStyle !== curSt.id) {
            const nextSt = getStyleById(curSt.nextStyle);
            if (nextSt) {
              window.setTimeout(() => {
                const s2 = window.getSelection();
                const a2 = s2?.anchorNode;
                const newBlk = (a2 && (a2.nodeType === 3 ? a2.parentElement : (a2 as HTMLElement))?.closest("p,h1,h2,h3,h4,h5,h6")) as HTMLElement | null;
                if (newBlk && newBlk !== blk && root.contains(newBlk)) {
                  applySemanticStyleToBlock(newBlk, nextSt, root);
                  refresh();
                  touch();
                }
              }, 0);
            }
          }
        }
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase(), code = e.code;
      if (code === "KeyZ" || k === "z" || k === "я") { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) redo(); else undo(); }
      else if (code === "KeyY" || k === "y" || k === "н") { e.preventDefault(); e.stopPropagation(); redo(); }
    };
    root.addEventListener("keydown", onKey);
    const onCopy = () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const d = document.createElement("div");
      d.appendChild(sel.getRangeAt(0).cloneContents());
      const txt = sel.toString();
      internalClip = { text: txt, html: d.innerHTML };
      addClip(txt, d.innerHTML);
    };
    let plainNext = false; // Ctrl+Shift+V = paste as plain text
    const onKeyV = (e: KeyboardEvent) => { plainNext = (e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "KeyV"; };
    root.addEventListener("keydown", onKeyV, true);
    const onPasteEv = (e: ClipboardEvent) => {
      if (root.getAttribute("contenteditable") === "false") return;
      e.preventDefault();
      const dt = e.clipboardData;
      if (!dt) return;
      const img = Array.from(dt.files).find((f) => /^image\/(png|jpeg|gif|webp|bmp)$/.test(f.type));
      const go = (image = "") => {
        const usePlain = plainNext;
        plainNext = false;
        pasteData({ html: dt.getData("text/html"), text: dt.getData("text/plain"), image }, usePlain ? "text" : undefined);
      };
      if (img && !dt.getData("text/html")) { const fr = new FileReader(); fr.onload = () => go(String(fr.result)); fr.readAsDataURL(img); } else go();
    };
    root.addEventListener("copy", onCopy);
    root.addEventListener("cut", onCopy);
    root.addEventListener("paste", onPasteEv);
    const onUp = () => {
      if (painter.current) applyPainter();
    };
    root.addEventListener("beforeinput", onBefore);
    root.addEventListener("input", onInput);
    root.addEventListener("mouseup", onUp);
    return () => {
      root.removeEventListener("beforeinput", onBefore);
      root.removeEventListener("input", onInput);
      root.removeEventListener("mouseup", onUp);
      root.removeEventListener("keydown", onKeyV, true);
      root.removeEventListener("copy", onCopy);
      root.removeEventListener("cut", onCopy);
      root.removeEventListener("paste", onPasteEv);
      root.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", flush, true);
      document.removeEventListener("keydown", flush, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** replace the whole document. HTML is sanitized (internal allowlist) first; `fresh` starts a new Undo history (open / new document: no state leaks between documents) */
  const setHTML = (html: string, fresh = false) => {
    const root = ref.current;
    if (!root) return;
    const clean = html && html.trim() ? sanitizeInternal(html) : "";
    root.innerHTML = clean.trim() ? clean : "<p><br></p>";
    root.querySelectorAll<HTMLElement>(".smartart[data-sa]").forEach((el) => {
      const m = readSA(el);
      if (m) writeSA(el, m, false);
    });
    root.querySelectorAll<HTMLElement>(".aw-shape").forEach((el) => {
      if (!el.parentElement?.closest(".aw-group")) renderShape(el);
    });
    root.querySelectorAll<HTMLElement>(".aw-math[data-src]").forEach((el) => {
      if (el.hasAttribute("data-omml") && el.querySelector("math")) return;
      const src = el.getAttribute("data-src") || "";
      if (!src) return;
      const rawFmt = el.getAttribute("data-fmt");
      const fmt: MathFormat = rawFmt === "latex" || rawFmt === "linear" ? rawFmt : guessFormat(src);
      el.innerHTML = mathMLDoc(parseMath(src, fmt), el.getAttribute("data-display") === "1");
    });
    if (fresh) { dismissPasteOptions(); const h = H.current; if (h.timer) window.clearTimeout(h.timer); h.timer = 0; h.stack = []; h.idx = -1; h.size = 0; saved.current = null; }
    computeStats();
    refresh();
    record(); // the loaded document is the base state of the history
  };
  const getHTML = () => (ref.current?.innerHTML ?? "").replace(/class="([^"]*aw-shape[^"]*)"/g, (_m, c: string) => `class="${c.split(/\s+/).filter((x) => x !== "sel" && x !== "ed").join(" ")}"`);
  const getText = () => ref.current?.innerText ?? "";

  return {
    ref,
    fmt,
    block,
    hist,
    histLabels,
    hasSel,
    stats,
    version,
    empty,
    painterOn,
    painterSticky,
    clipboardItems,
    addClip,
    togglePinClip,
    removeClip,
    clearClips,
    exec,
    repeatLastAction,
    insertHTML,
    setFont,
    setSize,
    bumpSize,
    applyBlock,
    applyInline,
    selectedBlocks,
    applyStyle,
    cut,
    copy,
    paste,
    pasteOptions,
    pastePrefs,
    setPastePrefs,
    applyPasteMode,
    dismissPasteOptions,
    startPainter,
    stopPainter,
    selectSimilarFormatting,
    selectAllObjects,
    changeCase,
    clearFormat,
    countMatches,
    findNext,
    replaceOne,
    replaceAll,
    setTracking,
    goChange,
    resolve,
    setHTML,
    getHTML,
    getText,
    computeStats,
    refresh,
    restore,
    bump: touch,
    batch,
    undo,
    redo,
    undoTo,
  };
}
export type Ed = ReturnType<typeof useEditor>;
export { esc };
