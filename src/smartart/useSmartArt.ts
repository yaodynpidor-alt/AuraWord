import { useCallback, useRef, useState } from "react";
import { clone, findNode, nid, ops, eachNode, defaultModel, type FxSpec, type SAModel, type SANode, type TextSpec } from "./model";
import { layoutById, sampleNodes } from "./layouts";
import { readSA, saHTML, writeSA, undoSA, canUndoSA } from "./dom";
import { renderModel } from "./render";
import type { Ed } from "../useEditor";

export type NodePatch = Partial<Pick<SANode, "fill" | "line" | "lineW" | "dash" | "shape" | "img">> & { fx?: FxSpec | null; tx?: TextSpec };

/** Controller for the selected SmartArt object. All commands mutate the model stored in the object (`data-sa`) and re-render it. */
export function useSmartArt(ed: Ed, toast: (m: string) => void) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [selNode, setSelNodeS] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const [textPane, setTextPane] = useState(false);
  const [gallery, setGallery] = useState<null | "insert" | "change">(null);
  const lastText = useRef(0);
  const model = el && el.isConnected ? readSA(el) : null;
  const redraw = () => setTick((t) => t + 1);

  const paintSel = (e: HTMLElement | null, id: string | null) => {
    document.querySelectorAll(".smartart.sel").forEach((n) => n !== e && n.classList.remove("sel"));
    document.querySelectorAll(".sa-shp.sel").forEach((n) => n.classList.remove("sel"));
    e?.classList.add("sel");
    if (e && id) e.querySelectorAll(`.sa-shp[data-nid="${id}"]`).forEach((n) => n.classList.add("sel"));
  };
  const select = useCallback((e: HTMLElement | null, id: string | null = null) => { setEl(e); setSelNodeS(id); paintSel(e, id); if (!e) setTextPane(false); }, []);
  const selectNode = (id: string | null) => { setSelNodeS(id); paintSel(el, id); };

  const commit = (m: SAModel, nextSel: string | null | undefined = undefined, record = true) => {
    if (!el) return;
    writeSA(el, m, record);
    const s = nextSel === undefined ? selNode : nextSel;
    if (nextSel !== undefined) setSelNodeS(nextSel);
    paintSel(el, s ?? null);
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
  const addShape = (where: "after" | "before" | "above" | "below" = "after") => {
    if (!model || !L) return;
    if (where !== "below" && where !== "above" && model.nodes.length >= L.max) { toast(`Макет «${L.name}» допускает не более ${L.max} фигур первого уровня`); return; }
    const r = ops.addShape(model.nodes, selNode, where);
    mutate((m) => { m.nodes = r.nodes; }, r.sel);
  };
  const structural = (fn: (nodes: SANode[], sel: string | null) => { nodes: SANode[]; sel: string | null }, guard?: string) => {
    if (!model) return;
    const r = fn(model.nodes, selNode);
    if (r.nodes === model.nodes && guard) { toast(guard); return; }
    mutate((m) => { m.nodes = r.nodes; }, r.sel);
  };
  const addBullet = () => structural((n, s) => ops.addBullet(n, s));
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
  const targetIds = (): string[] => { if (!model) return []; if (selNode) return [selNode]; const a: string[] = []; eachNode(model.nodes, (n) => a.push(n.id)); return a; };
  const patchNodes = (p: NodePatch) => mutate((m) => {
    targetIds().forEach((id) => {
      const n = findNode(m.nodes, id); if (!n) return;
      const { fx, tx, ...rest } = p;
      Object.assign(n, rest);
      if (fx === null) delete n.fx; else if (fx) n.fx = { ...n.fx, ...fx };
      if (tx) n.tx = { ...n.tx, ...tx };
    });
  });
  const clearEffects = () => mutate((m) => targetIds().forEach((id) => { const n = findNode(m.nodes, id); if (n) delete n.fx; }));
  const setColors = (id: string) => mutate((m) => { m.colors = id; });
  const setStyle = (id: string) => mutate((m) => { m.style = id; });
  const setLayout = (id: string) => {
    if (!model) return;
    const nl = layoutById(id);
    if (model.nodes.length > nl.max) toast(`Макет «${nl.name}» отображает ${nl.max} фигур; остальной текст сохранён и виден в области текста (помечен ✕)`);
    mutate((m) => { m.layout = id; delete m.warn; });
  };
  const toggleRtl = () => mutate((m) => { m.rtl = !m.rtl; });
  const reset = () => mutate((m) => { m.colors = "accent1_2"; m.style = "simple"; m.rtl = false; eachNode(m.nodes, (n) => { delete n.fill; delete n.line; delete n.lineW; delete n.dash; delete n.fx; delete n.tx; delete n.shape; }); });
  const resetShape = () => mutate((m) => { targetIds().forEach((id) => { const n = findNode(m.nodes, id); if (n) { delete n.fill; delete n.line; delete n.lineW; delete n.dash; delete n.fx; delete n.tx; delete n.shape; } }); });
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
    ed.insertHTML(saHTML(m) + "<p><br></p>");
    const root = ed.ref.current;
    const e = Array.from(root?.querySelectorAll<HTMLElement>(".smartart") ?? []).find((x) => readSA(x)?.uid === m.uid) ?? null;
    if (e) { select(e, null); toast(`Вставлена графика SmartArt: «${layoutById(layoutId).name}»`); }
    return e;
  };
  const deleteObject = () => { if (el) { el.remove(); select(null); ed.bump(); ed.computeStats(); } };
  const undo = (redo = false) => { if (el && undoSA(el, redo)) { paintSel(el, selNode); ed.bump(); redraw(); return true; } return false; };
  const canUndo = (redo = false) => canUndoSA(el, redo);
  const hiddenIds = (): Set<string> => new Set(model && L ? model.nodes.slice(L.max).flatMap((n) => { const a: string[] = []; const w = (x: SANode) => { a.push(x.id); x.children.forEach(w); }; w(n); return a; }) : []);

  return { el, model, layout: L, selNode, textPane, gallery, setTextPane, setGallery, select, selectNode, addShape, addBullet, remove, promote, demote, move, setText, outlineEdit, patchNodes, clearEffects, setColors, setStyle, setLayout, toggleRtl, reset, resetShape, setSize, setWrap, rotate, setRot, setAlt, preview, insert, deleteObject, undo, canUndo, hiddenIds, redraw, nid };
}
export type SA = ReturnType<typeof useSmartArt>;
