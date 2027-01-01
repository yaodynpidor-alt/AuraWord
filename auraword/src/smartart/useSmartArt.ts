import { useCallback, useEffect, useRef, useState } from "react";
import { clone, countAssistants, findNode, maxDepthOf, nid, ops, eachNode, defaultModel, resetNodeFormat, outlineRows, type ArrowEnd, type ConnStyle, type FxSpec, type GeomOverride, type GradSpec, type ImgSpec, type PatternSpec, type SAModel, type SANode, type TextSpec } from "./model";
import { getFormatPainter, setFormatPainter, type FormatStylePreset } from "./presets";
import { layoutById, layoutCapabilities, sampleNodes } from "./layouts";
import { readSA, saHTML, writeSA, undoSA, canUndoSA } from "./dom";
import { renderModel, resolve } from "./render";
import type { Ed } from "../useEditor";

export type NodePatch = Partial<Pick<SANode, "fill" | "line" | "lineW" | "shape" | "img">> & {
  dash?: string | null;
  alpha?: number | null;
  lineAlpha?: number | null;
  headEnd?: ArrowEnd | null;
  tailEnd?: ArrowEnd | null;
  grad?: GradSpec | null;
  pattern?: PatternSpec | null;
  imgSpec?: ImgSpec | null;
  geom?: GeomOverride | null;
  fx?: FxSpec | null;
  tx?: TextSpec;
};

/** Controller for the selected SmartArt object. All commands mutate the model stored in the object (`data-sa`) and re-render it. */
export function useSmartArt(ed: Ed, toast: (m: string) => void) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [selNode, setSelNodeS] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const [multi, setMulti] = useState<string[]>([]); // additional shapes selected with Ctrl/Shift (Word: collective formatting)
  const [textPane, setTextPane] = useState(false);
  const [gallery, setGallery] = useState<null | "insert" | "change">(null);
  const lastText = useRef(0);
  const elRef = useRef<HTMLElement | null>(null), selRef = useRef<string | null>(null), multiRef = useRef<string[]>([]);
  const model = el && el.isConnected ? readSA(el) : null;
  const redraw = () => setTick((t) => t + 1);

  const paintSel = (e: HTMLElement | null, id: string | null, extra: string[] = []) => {
    document.querySelectorAll(".smartart.sel").forEach((n) => n !== e && n.classList.remove("sel"));
    document.querySelectorAll(".sa-shp.sel").forEach((n) => n.classList.remove("sel"));
    e?.classList.add("sel");
    if (e) [id, ...extra].forEach((i) => i && e.querySelectorAll(`.sa-shp[data-nid="${i}"]`).forEach((n) => n.classList.add("sel")));
  };
  /** additive = Ctrl/Shift+click: toggles the shape in a multi-selection inside the same diagram */
  const select = useCallback((e: HTMLElement | null, id: string | null = null, additive = false) => {
    if (additive && e && id && e === elRef.current && selRef.current) {
      const cur = [selRef.current, ...multiRef.current];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      const [p, ...rest] = next;
      selRef.current = p ?? null; multiRef.current = rest;
      setSelNodeS(p ?? null); setMulti(rest); paintSel(e, p ?? null, rest);
      return;
    }
    elRef.current = e; selRef.current = id; multiRef.current = [];
    setEl(e); setSelNodeS(id); setMulti([]); paintSel(e, id); if (!e) setTextPane(false);
  }, []);
  /** Undo/Redo rebuilds the editor DOM: re-select the same diagram and shape in the restored document so the contextual tabs / panes stay */
  useEffect(() => {
    const root = ed.ref.current;
    if (!root) return;
    const h = (ev: Event) => {
      const { saIdx, nid: id } = (ev as CustomEvent<{ saIdx: number; nid: string | null }>).detail;
      if (saIdx < 0) return;
      const e = root.querySelectorAll<HTMLElement>(".smartart")[saIdx] ?? null;
      const ok = !!(e && id && e.querySelector(`.sa-shp[data-nid="${id}"]`));
      select(e, ok ? id : null);
    };
    root.addEventListener("aw-restored", h);
    return () => root.removeEventListener("aw-restored", h);
  }, [ed.ref, select]);
  const selectNode = (id: string | null) => { selRef.current = id; multiRef.current = []; setSelNodeS(id); setMulti([]); paintSel(el, id); };

  const commit = (m: SAModel, nextSel: string | null | undefined = undefined, record = true) => {
    if (!el) return;
    writeSA(el, m, record);
    const s = nextSel === undefined ? selNode : nextSel;
    if (nextSel !== undefined) setSelNodeS(nextSel);
    paintSel(el, s ?? null, nextSel === undefined ? multi : []);
    if (nextSel !== undefined) { selRef.current = nextSel; multiRef.current = []; setMulti([]); }
    ed.bump(); ed.computeStats(); redraw();
  };
  const mutate = (fn: (m: SAModel) => void | SAModel, nextSel?: string | null, record = true) => {
    if (!model) return;
    const m = clone(model);
    const r = fn(m);
    commit(r || m, nextSel, record);
  };

  /* ---- structure ---- */
  const L = model ? layoutById(model.layout) : null;
  const addShape = (where: "after" | "before" | "above" | "below" = "after"): string | null => {
    if (!model || !L) return null;
    if (where !== "below" && where !== "above" && model.nodes.length >= L.max) { toast(`Макет «${L.name}» допускает не более ${L.max} фигур первого уровня`); return null; }
    const r = ops.addShape(model.nodes, selNode, where);
    if (r.nodes === model.nodes) {
      if (where === "above") toast("Нельзя добавить фигуру выше помощника");
      return null;
    }
    mutate((m) => { m.nodes = r.nodes; }, r.sel);
    return r.sel;
  };
  const structural = (fn: (nodes: SANode[], sel: string | null) => { nodes: SANode[]; sel: string | null }, guard?: string) => {
    if (!model) return;
    const r = fn(model.nodes, selNode);
    if (r.nodes === model.nodes && guard) { toast(guard); return; }
    mutate((m) => { m.nodes = r.nodes; }, r.sel);
  };
  const addBullet = () => {
    if (!model || !L) return;
    if (!layoutCapabilities(L).supportsBullets) { toast(`Макет «${L.name}» не поддерживает маркеры подпунктов`); return; }
    structural((n, s) => ops.addBullet(n, s), "Нельзя добавить маркер к выбранной фигуре");
  };
  /** Word: "Add Assistant" exists only in org-chart layouts and needs a selected shape */
  const addAssistant = () => {
    if (!model || !L) return;
    if (!L.asst) { toast("Помощника можно добавить только в макетах организационной диаграммы"); return; }
    if (!selNode) { toast("Выберите фигуру, к которой нужно добавить помощника"); return; }
    structural((n, s) => ops.addAssistant(n, s));
  };
  const remove = () => {
    if (!model || !L) return;
    if (!selNode) { toast("Выберите фигуру для удаления"); return; }
    if (model.nodes.length <= L.min && model.nodes.some((n) => n.id === selNode)) { toast(`Макет «${L.name}» требует не менее ${L.min} фигур`); return; }
    structural((n, s) => ops.remove(n, s));
  };
  const promote = () => structural((n, s) => ops.promote(n, s), "Элемент уже на верхнем уровне");
  const demote = () => structural((n, s) => ops.demote(n, s), "Нельзя понизить уровень: нет предыдущего элемента того же или более высокого уровня");
  const move = (d: -1 | 1) => structural((n, s) => ops.move(n, s, d), d < 0 ? "Элемент уже первый на своём уровне" : "Элемент уже последний на своём уровне");

  /* ---- text ---- */
  const setText = (id: string, text: string) => {
    if (!model) return;
    const now = Date.now(), rec = now - lastText.current > 900;
    lastText.current = now;
    mutate((m) => { const n = findNode(m.nodes, id); if (n) n.text = text; }, undefined, rec);
  };
  const outlineEdit = (rows: { node: SANode; level: number }[], sel: string | null) => mutate((m) => { m.nodes = ops.fromOutline(rows); }, sel);

  /* ---- appearance ---- */
  /** Word: a selected shape (or several) is formatted alone; with the whole graphic selected every shape is formatted */
  const targetIds = (): string[] => { if (!model) return []; if (selNode) return [selNode, ...multi]; const a: string[] = []; eachNode(model.nodes, (n) => a.push(n.id)); return a; };
  /** effective text format of the primary target, used for toggle-button state */
  const fmt = (): NonNullable<SANode["tx"]> => { const id = targetIds()[0]; const n = model && id ? findNode(model.nodes, id) : null; return n?.tx ?? {}; };
  const patchNodes = (p: NodePatch) => mutate((m) => {
    targetIds().forEach((id) => {
      const n = findNode(m.nodes, id); if (!n) return;
      const { fx, tx, alpha, lineAlpha, headEnd, tailEnd, grad, pattern, imgSpec, geom, dash, ...rest } = p;
      Object.assign(n, rest);
      if (alpha !== undefined) { if (alpha === null) delete n.alpha; else n.alpha = alpha; }
      if (lineAlpha !== undefined) { if (lineAlpha === null) delete n.lineAlpha; else n.lineAlpha = lineAlpha; }
      if (headEnd !== undefined) { if (headEnd === null || headEnd === "none") delete n.headEnd; else n.headEnd = headEnd; }
      if (tailEnd !== undefined) { if (tailEnd === null || tailEnd === "none") delete n.tailEnd; else n.tailEnd = tailEnd; }
      if (grad !== undefined) { if (grad === null) delete n.grad; else { n.grad = grad; delete n.pattern; } }
      if (pattern !== undefined) { if (pattern === null) delete n.pattern; else { n.pattern = pattern; delete n.grad; } }
      if (imgSpec !== undefined) { if (imgSpec === null) delete n.imgSpec; else n.imgSpec = { ...n.imgSpec, ...imgSpec }; }
      if (geom !== undefined) { if (geom === null) delete n.geom; else n.geom = { ...n.geom, ...geom }; }
      if (dash !== undefined) { if (dash === null) delete n.dash; else n.dash = dash; }
      // a solid colour choice replaces gradient/pattern, as in Word's single "Fill" property
      if (rest.fill !== undefined && grad === undefined) delete n.grad;
      if (rest.fill !== undefined && pattern === undefined) delete n.pattern;
      if (fx === null) delete n.fx; else if (fx) { n.fx = { ...n.fx, ...fx }; (Object.keys(n.fx) as (keyof FxSpec)[]).forEach((k) => n.fx![k] === undefined && delete n.fx![k]); if (!Object.keys(n.fx).length) delete n.fx; }
      if (tx) { n.tx = { ...n.tx, ...tx }; (Object.keys(n.tx) as (keyof TextSpec)[]).forEach((k) => n.tx![k] === undefined && delete n.tx![k]); if (!Object.keys(n.tx).length) delete n.tx; }
    });
  });
  const setConnStyle = (cs: ConnStyle | null) => mutate((m) => { if (cs === null) delete m.connStyle; else { m.connStyle = { ...m.connStyle, ...cs }; (Object.keys(m.connStyle) as (keyof ConnStyle)[]).forEach((k) => m.connStyle![k] === undefined && delete m.connStyle![k]); if (!Object.keys(m.connStyle).length) delete m.connStyle; } });
  const resetGeom = () => mutate((m) => targetIds().forEach((id) => { const n = findNode(m.nodes, id); if (n) delete n.geom; }));
  const currentStyleSnapshot = (name = "Стиль"): FormatStylePreset | null => {
    const id = targetIds()[0];
    const n = model && id ? findNode(model.nodes, id) : null;
    if (!n) return null;
    return {
      id: "snap", name,
      fill: n.fill, alpha: n.alpha, grad: n.grad, pattern: n.pattern,
      line: n.line, lineAlpha: n.lineAlpha, lineW: n.lineW, dash: n.dash,
      headEnd: n.headEnd, tailEnd: n.tailEnd, fx: n.fx, tx: n.tx,
    };
  };
  const copyFormat = () => {
    const snap = currentStyleSnapshot();
    if (!snap) { toast("Выберите фигуру для копирования формата"); return; }
    setFormatPainter(snap);
    toast("Формат скопирован — выберите объект и нажмите «Применить»");
  };
  const applyPreset = (p: FormatStylePreset) => {
    patchNodes({
      fill: p.fill,
      alpha: p.alpha ?? null,
      grad: p.grad ?? null,
      pattern: p.pattern ?? null,
      line: p.line,
      lineAlpha: p.lineAlpha ?? null,
      lineW: p.lineW,
      dash: p.dash ?? null,
      headEnd: p.headEnd ?? null,
      tailEnd: p.tailEnd ?? null,
      fx: p.fx ?? null,
      tx: p.tx,
    });
  };
  const applyFormat = () => {
    const p = getFormatPainter();
    if (!p) { toast("Нет скопированного формата"); return; }
    applyPreset(p);
    toast("Формат применён");
  };
  const clearEffects = () => mutate((m) => targetIds().forEach((id) => { const n = findNode(m.nodes, id); if (n) delete n.fx; }));
  const setColors = (id: string) => mutate((m) => { m.colors = id; });
  const setStyle = (id: string) => mutate((m) => { m.style = id; });
  const setLayout = (id: string) => {
    if (!model) return;
    const nl = layoutById(id);
    const notes: string[] = [];
    if (model.nodes.length > nl.max) notes.push(`отображает ${nl.max} из ${model.nodes.length} фигур первого уровня`);
    if (countAssistants(model.nodes) > 0 && !nl.asst) notes.push("не поддерживает помощников (показаны как обычные узлы или скрыты)");
    if (maxDepthOf(model.nodes) > nl.depth) notes.push(`поддерживает до ${nl.depth} ур. иерархии (текст сохранён)`);
    if (notes.length) toast(`Макет «${nl.name}»: ${notes.join("; ")}. Все данные сохранены.`);
    mutate((m) => { m.layout = id; delete m.warn; });
  };
  const toggleRtl = () => mutate((m) => { m.rtl = !m.rtl; });
  /** Word "Reset Graphic": discards every formatting change (colours, style, per-shape fill/line/effects/text) but keeps text, hierarchy, order, layout, size and the right-to-left direction. */
  const reset = () => mutate((m) => { m.colors = "accent1_2"; m.style = "simple"; eachNode(m.nodes, resetNodeFormat); });
  /** Word "Reset Shape": only the selected shape(s). Disabled without a selected shape. */
  const resetShape = () => { if (!selNode) { toast("Выберите фигуру, чтобы сбросить её форматирование"); return; } mutate((m) => { targetIds().forEach((id) => { const n = findNode(m.nodes, id); if (n) resetNodeFormat(n); }); }); };
  const setSize = (w: number, h: number) => mutate((m) => { m.w = Math.max(80, Math.min(1400, Math.round(w))); m.h = Math.max(60, Math.min(1400, Math.round(h))); });
  const setWrap = (w: string) => mutate((m) => { m.wrap = w; });
  const rotate = (deg: number) => mutate((m) => { m.rot = (((m.rot ?? 0) + deg) % 360 + 360) % 360; });
  const setRot = (deg: number) => mutate((m) => { m.rot = ((deg % 360) + 360) % 360; });
  const setAlt = (alt: string) => mutate((m) => { m.alt = alt; });

  /* ---- previews (hover) ---- */
  const preview = (patch: Partial<SAModel> | null) => {
    if (!el) return;
    const cur = readSA(el);
    if (!cur) return;
    el.innerHTML = renderModel(patch ? { ...cur, ...patch } : cur);
    if (!patch) paintSel(el, selNode);
  };

  /* ---- insert / remove object ---- */
  const insert = (layoutId: string) => {
    const m: SAModel = defaultModel(layoutId, sampleNodes(layoutById(layoutId)));
    const root = ed.ref.current;
    let e: HTMLElement | null = null;
    if (root) {
      const wrap = document.createElement("div");
      wrap.innerHTML = saHTML(m);
      const saEl = wrap.firstElementChild as HTMLElement | null;
      const pAfter = document.createElement("p");
      pAfter.innerHTML = "<br>";
      if (saEl) {
        const sel = window.getSelection();
        let range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
        if (!range || !root.contains(range.commonAncestorContainer)) {
          root.appendChild(saEl);
          root.appendChild(pAfter);
        } else {
          range.deleteContents();
          let node: Node | null = range.startContainer;
          let hostP: HTMLElement | null = null;
          while (node && node !== root) {
            if (node.nodeType === 1 && (node as HTMLElement).tagName === "P") { hostP = node as HTMLElement; break; }
            node = node.parentNode;
          }
          if (hostP && hostP.parentNode) {
            const parent = hostP.parentNode;
            const after = range.cloneRange();
            after.setEndAfter(hostP.lastChild ?? hostP);
            const tail = after.extractContents();
            const isEmpty = (el: HTMLElement) => !el.textContent?.replace(/\u200b/g, "").trim() && !el.querySelector("img,table,.smartart,.aw-shape");
            const ref = hostP;
            if (isEmpty(ref)) {
              parent.insertBefore(saEl, ref);
              parent.insertBefore(pAfter, ref);
              ref.remove();
            } else {
              parent.insertBefore(saEl, ref.nextSibling);
              const nextP = document.createElement("p");
              if (tail.textContent?.trim() || tail.querySelector?.("*")) {
                nextP.appendChild(tail);
                parent.insertBefore(nextP, saEl.nextSibling);
              } else {
                parent.insertBefore(pAfter, saEl.nextSibling);
              }
            }
          } else {
            const frag = document.createDocumentFragment();
            frag.appendChild(saEl);
            frag.appendChild(pAfter);
            range.insertNode(frag);
          }
        }
        e = saEl;
        ed.bump();
        ed.computeStats();
      }
    }
    if (!e) {
      ed.insertHTML(saHTML(m) + "<p><br></p>");
      e = Array.from(root?.querySelectorAll<HTMLElement>(".smartart") ?? []).find((x) => readSA(x)?.uid === m.uid) ?? null;
    }
    if (e) { select(e, null); toast(`Вставлена графика SmartArt: «${layoutById(layoutId).name}»`); }
    return e;
  };
  const deleteObject = () => { if (el) { el.remove(); select(null); ed.bump(); ed.computeStats(); } };
  const undo = (redo = false) => { if (el && undoSA(el, redo)) { paintSel(el, selNode); ed.bump(); redraw(); return true; } return false; };
  const canUndo = (redo = false) => canUndoSA(el, redo);
  /** command availability exactly follows the selected layout and shape (Word greys out inapplicable commands) */
  const can = (() => {
    if (!model || !L) return { assistant: false, add: false, addBefore: false, addAbove: false, addBelow: false, bullet: false, remove: false, promote: false, demote: false, up: false, down: false };
    const sel = selNode;
    const sameRef = (r: { nodes: SANode[] }) => r.nodes !== model.nodes;
    const rows = outlineRows(model.nodes);
    const row = sel ? rows.find((r) => r.node.id === sel) : undefined;
    const topLevelFull = model.nodes.length >= L.max;
    const caps = layoutCapabilities(L);
    return {
      add: !(topLevelFull && (!row || row.level === 1)), addBefore: !(topLevelFull && (!row || row.level === 1)),
      addAbove: !!row && !row.node.asst && !(row.level === 2 && topLevelFull), addBelow: !!row,
      assistant: caps.supportsAssistant && !!row && !row.node.asst,
      bullet: caps.supportsBullets && (!row || !row.node.asst),
      remove: !!row && !(row.level === 1 && model.nodes.length <= L.min),
      promote: !!row && sameRef(ops.promote(model.nodes, sel)),
      demote: !!row && sameRef(ops.demote(model.nodes, sel)),
      up: !!row && sameRef(ops.move(model.nodes, sel, -1)),
      down: !!row && sameRef(ops.move(model.nodes, sel, 1)),
    };
  })();
  const hiddenIds = (): Set<string> => new Set(model && L ? model.nodes.slice(L.max).flatMap((n) => { const a: string[] = []; const w = (x: SANode) => { a.push(x.id); x.children.forEach(w); }; w(n); return a; }) : []);
  const hiddenCount = hiddenIds().size;
  const legibilityWarnings = model && L ? resolve(model).legibilityWarnings : [];

  return { el, model, layout: L, selNode, multi, can, fmt, textPane, gallery, setTextPane, setGallery, select, selectNode, addShape, addBullet, addAssistant, remove, promote, demote, move, setText, outlineEdit, patchNodes, setConnStyle, resetGeom, currentStyleSnapshot, copyFormat, applyFormat, applyPreset, clearEffects, setColors, setStyle, setLayout, toggleRtl, reset, resetShape, setSize, setWrap, rotate, setRot, setAlt, preview, insert, deleteObject, undo, canUndo, hiddenIds, hiddenCount, legibilityWarnings, redraw, nid };
}
export type SA = ReturnType<typeof useSmartArt>;
