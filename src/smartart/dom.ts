import { clone, defaultModel, type SAModel } from "./model";
import { renderModel } from "./render";
import { sampleNodes, layoutById } from "./layouts";

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const WRAPS = ["inline", "center", "left", "right", "topbottom", "behind", "front"] as const;
/** HTML of the editable SmartArt object as stored in the document */
export function saHTML(m: SAModel): string {
  return `<div class="smartart" contenteditable="false" data-sa="${escAttr(JSON.stringify(m))}" data-wrap="${m.wrap}" style="width:${m.w}px;height:${m.h}px">${renderModel(m)}</div>`;
}
export function readSA(el: HTMLElement): SAModel | null {
  try { const m = JSON.parse(el.getAttribute("data-sa") || "null") as SAModel | null; return m && m.v === 1 ? m : null; } catch { return null; }
}
const hist = new WeakMap<HTMLElement, { past: string[]; future: string[] }>();
export function writeSA(el: HTMLElement, m: SAModel, record = true) {
  if (record) { const h = hist.get(el) ?? { past: [], future: [] }; const cur = el.getAttribute("data-sa"); if (cur) { h.past.push(cur); if (h.past.length > 60) h.past.shift(); } h.future = []; hist.set(el, h); }
  el.setAttribute("data-sa", JSON.stringify(m));
  el.setAttribute("data-wrap", m.wrap);
  el.style.width = m.w + "px"; el.style.height = m.h + "px";
  el.style.transform = m.rot ? `rotate(${m.rot}deg)` : "";
  el.innerHTML = renderModel(m);
}
export function undoSA(el: HTMLElement, redo = false): boolean {
  const h = hist.get(el); if (!h) return false;
  const src = redo ? h.future : h.past, dst = redo ? h.past : h.future;
  const prev = src.pop(); if (!prev) return false;
  const cur = el.getAttribute("data-sa"); if (cur) dst.push(cur);
  const m = JSON.parse(prev) as SAModel;
  writeSA(el, m, false);
  return true;
}
export const canUndoSA = (el: HTMLElement | null, redo = false) => !!el && !!(redo ? hist.get(el)?.future.length : hist.get(el)?.past.length);
export function newSA(layoutId: string, colors = "accent1_2", style = "simple"): SAModel {
  const l = layoutById(layoutId);
  return defaultModel(layoutId, sampleNodes(l), colors, style);
}
export const cloneModel = clone;
