import { useCallback, useEffect, useRef, useState } from "react";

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

export const STYLES: { id: string; label: string; tag: string; sub: string }[] = [
  { id: "normal", label: "Обычный", tag: "p", sub: "Aptos, 12" },
  { id: "nospace", label: "Без интервала", tag: "p", sub: "Aptos, 12" },
  { id: "h1", label: "Заголовок 1", tag: "h1", sub: "Aptos Display, 20" },
  { id: "h2", label: "Заголовок 2", tag: "h2", sub: "Aptos Display, 16" },
  { id: "h3", label: "Заголовок 3", tag: "h3", sub: "Aptos Display, 14" },
  { id: "title", label: "Название", tag: "p", sub: "Aptos Display, 28" },
  { id: "subtitle", label: "Подзаголовок", tag: "p", sub: "Aptos, 14" },
  { id: "quote", label: "Цитата", tag: "p", sub: "Aptos, 12" },
  { id: "listpar", label: "Абзац списка", tag: "p", sub: "Aptos, 12" },
];

const BLOCK_SEL = "p,h1,h2,h3,h4,h5,h6,li,blockquote,td,th";
const PX_CM = 37.7953;

const firstFamily = (ff: string) => ff.split(",")[0].replace(/["']/g, "").trim();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function useEditor(toast: (m: string) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const tracking = useRef(false);
  const painter = useRef<null | Record<string, string>>(null);
  const [painterOn, setPainterOn] = useState(false);
  const [fmt, setFmt] = useState<Fmt>({ bold: false, italic: false, underline: false, strike: false, sub: false, sup: false, ul: false, ol: false, align: "left", font: "Aptos (основной текст)", size: 12, style: "normal", rtl: false });
  const [block, setBlock] = useState<BlockInfo>({ left: 0, right: 0, before: 0, after: 8 });
  const [hist, setHist] = useState({ undo: false, redo: false });
  const [hasSel, setHasSel] = useState(false);
  const [stats, setStats] = useState<Stats>({ words: 0, chars: 0, charsNoSpace: 0, paras: 1 });
  const [version, setVersion] = useState(0); // bumps on any change (autosave/dirty)
  const [empty, setEmpty] = useState(true);

  const inEd = (n: Node | null) => !!(n && ref.current && ref.current.contains(n));

  const computeStats = useCallback(() => {
    const root = ref.current;
    if (!root) return;
    const text = root.innerText.replace(/\u200b/g, "");
    const t = text.trim();
    const words = t ? t.split(/\s+/).length : 0;
    setStats({ words, chars: text.replace(/\n/g, "").length, charsNoSpace: text.replace(/\s/g, "").length, paras: root.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li").length || 1 });
    setEmpty(!t && !root.querySelector("img,table,iframe,.pgbrk,.textbox"));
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
    const style = ds || (tag === "h1" || tag === "h2" || tag === "h3" ? tag : blk.style.marginBottom === "0px" ? "nospace" : "normal");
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
    });
    setBlock({
      left: Math.round((parseFloat(bcs.marginLeft) / PX_CM) * 100) / 100 || 0,
      right: Math.round((parseFloat(bcs.marginRight) / PX_CM) * 100) / 100 || 0,
      before: Math.round(parseFloat(bcs.marginTop) * 0.75) || 0,
      after: Math.round(parseFloat(bcs.marginBottom) * 0.75) || 0,
    });
    try {
      setHist({ undo: document.queryCommandEnabled("undo"), redo: document.queryCommandEnabled("redo") });
    } catch {
      /* ignore */
    }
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
    root.querySelectorAll<HTMLElement>('font[size="7"], span[style*="xxx-large"]').forEach((n) => {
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

  const exec = useCallback(
    (cmd: string, val?: string) => {
      const root = ref.current;
      if (!root || root.getAttribute("contenteditable") === "false") return;
      root.focus({ preventScroll: true });
      restore();
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(cmd, false, val);
      refresh();
      computeStats();
      setVersion((v) => v + 1);
    },
    [restore, refresh, computeStats]
  );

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

  const applyBlock = useCallback(
    (fn: (el: HTMLElement) => void) => {
      const bl = selectedBlocks();
      if (!bl.length) {
        toast("Установите курсор в абзац");
        return;
      }
      bl.forEach(fn);
      refresh();
      setVersion((v) => v + 1);
    },
    [selectedBlocks, refresh, toast]
  );

  const applyStyle = (id: string) => {
    const st = STYLES.find((s) => s.id === id);
    if (!st) return;
    exec("formatBlock", st.tag === "p" ? "p" : st.tag);
    applyBlock((el) => {
      el.removeAttribute("data-style");
      el.style.marginTop = "";
      el.style.marginBottom = "";
      el.style.lineHeight = "";
      if (id === "nospace") {
        el.style.marginBottom = "0px";
        el.style.lineHeight = "1";
      } else if (["title", "subtitle", "quote", "listpar"].includes(id)) el.setAttribute("data-style", id);
    });
  };

  /* ---------- clipboard ---------- */
  const cut = () => {
    exec("cut");
  };
  const copy = () => {
    exec("copy");
    toast("Скопировано");
  };
  const paste = async (plain = false) => {
    try {
      const t = await navigator.clipboard.readText();
      if (plain || !t.includes("<")) exec("insertText", t);
      else exec("insertText", t);
    } catch {
      toast("Нет доступа к буферу обмена. Используйте Ctrl+V");
    }
  };
  const startPainter = () => {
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
      textDecoration: cs.textDecorationLine,
      color: cs.color,
    };
    setPainterOn(true);
    toast("Выделите текст, к которому нужно применить формат");
  };
  const applyPainter = () => {
    if (!painter.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const p = painter.current;
    const r = sel.getRangeAt(0);
    const span = document.createElement("span");
    Object.assign(span.style, { fontFamily: p.fontFamily, fontSize: p.fontSize, fontWeight: p.fontWeight, fontStyle: p.fontStyle, textDecoration: p.textDecoration === "none" ? "" : p.textDecoration, color: p.color });
    const frag = r.extractContents();
    span.appendChild(frag);
    r.insertNode(span);
    painter.current = null;
    setPainterOn(false);
    refresh();
    setVersion((v) => v + 1);
  };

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
    exec("removeFormat");
    applyBlock((el) => {
      el.removeAttribute("style");
      el.removeAttribute("data-style");
    });
  };

  /* ---------- find / replace ---------- */
  const countMatches = (q: string, cs: boolean) => {
    const root = ref.current;
    if (!root || !q) return 0;
    const text = root.innerText;
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), cs ? "g" : "gi");
    return (text.match(re) || []).length;
  };
  const findNext = (q: string, cs: boolean, back = false) => {
    if (!q) return false;
    ref.current?.focus({ preventScroll: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    let ok = w.find ? w.find(q, cs, back, true, false, false, false) : false;
    if (!ok) ok = w.find ? w.find(q, cs, back, true, false, false, false) : false;
    refresh();
    return ok;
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
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), cs ? "g" : "gi");
    let n = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    nodes.forEach((t) => {
      const v = t.nodeValue ?? "";
      const m = v.match(re);
      if (m) {
        n += m.length;
        t.nodeValue = v.replace(re, () => rep);
      }
    });
    computeStats();
    setVersion((v) => v + 1);
    return n;
  };

  /* ---------- track changes ---------- */
  const setTracking = (on: boolean) => {
    tracking.current = on;
  };
  const changes = () => Array.from(ref.current?.querySelectorAll<HTMLElement>("ins.tc, del.tc") ?? []);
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
    const list = all ? changes() : (() => { const s = window.getSelection(); const a = s?.anchorNode; const e = (a && (a.nodeType === 3 ? a.parentElement : (a as HTMLElement))?.closest("ins.tc, del.tc")) as HTMLElement | null; const n = e ?? nearestChange(1); return n ? [n] : []; })();
    if (!list.length) {
      toast("В документе нет исправлений");
      return;
    }
    list.forEach((el) => resolveChange(el, accept));
    computeStats();
    setVersion((v) => v + 1);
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
      if (!tracking.current) return;
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const inNode = (n: Node | null, tag: string) => !!((n && (n.nodeType === 3 ? n.parentElement : (n as HTMLElement))?.closest(tag)) || null);
      const t = e.inputType;
      if (t === "insertText" && e.data) {
        if (!sel.isCollapsed) {
          const txt = sel.toString();
          e.preventDefault();
          document.execCommand("insertHTML", false, `<del class="tc">${esc(txt)}</del><ins class="tc">${esc(e.data)}</ins>`);
        } else if (!inNode(sel.anchorNode, "ins.tc")) {
          e.preventDefault();
          document.execCommand("insertHTML", false, `<ins class="tc">${esc(e.data)}</ins>`);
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
        document.execCommand("insertHTML", false, `<del class="tc">${esc(txt)}</del>`);
        const del = root.querySelectorAll("del.tc");
        const last = Array.from(del).find((d) => d.textContent === txt);
        if (last && back) {
          const rr = document.createRange();
          rr.setStartBefore(last);
          rr.collapse(true);
          sel.removeAllRanges();
          sel.addRange(rr);
        }
      }
    };
    const onInput = () => {
      fixSizes();
      computeStats();
      refresh();
      setVersion((v) => v + 1);
    };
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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setHTML = (html: string) => {
    const root = ref.current;
    if (!root) return;
    root.innerHTML = html && html.trim() ? html : "<p><br></p>";
    computeStats();
    refresh();
  };
  const getHTML = () => ref.current?.innerHTML ?? "";
  const getText = () => ref.current?.innerText ?? "";

  return {
    ref,
    fmt,
    block,
    hist,
    hasSel,
    stats,
    version,
    empty,
    painterOn,
    exec,
    insertHTML,
    setFont,
    setSize,
    bumpSize,
    applyBlock,
    applyStyle,
    cut,
    copy,
    paste,
    startPainter,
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
    bump: () => setVersion((v) => v + 1),
  };
}
export type Ed = ReturnType<typeof useEditor>;
export { esc };
