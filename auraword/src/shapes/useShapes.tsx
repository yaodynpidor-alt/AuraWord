/* Floating-object controller: selection, drawing with the mouse, move / resize / rotate, z-order, grouping, alignment, wrapping.
 * Every state change goes through ed.bump() → one logical operation = one Undo step (shared with the rest of the editor). */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Ed } from "../useEditor";
import { createShape, readShape, renderShape, writeShape, topShape, groupShapes, ungroup, clone, allShapes, bboxRot, type ShapeProps, type Wrap } from "./model";
import { isLinePrst } from "./geometry";

export interface ShapesApi {
  sel: HTMLElement[]; tool: string | null; editing: HTMLElement | null; draft: { x: number; y: number; w: number; h: number; line: boolean; x1: number; y1: number; x2: number; y2: number } | null; tick: number;
  startDraw: (prst: string, o?: { tx?: boolean }) => void; cancel: () => void; select: (els: HTMLElement[]) => void;
  patch: (p: Partial<ShapeProps>) => void; order: (k: "front" | "back" | "forward" | "backward") => void;
  group: () => void; ungroup: () => void; remove: () => void; duplicate: () => void;
  align: (k: "left" | "center" | "right" | "top" | "middle" | "bottom" | "hdist" | "vdist") => void; flip: (axis: "h" | "v") => void; rotate: (deg: number) => void; setWrap: (w: Wrap) => void;
  beginResize: (e: React.PointerEvent, hx: number, hy: number) => void; beginRotate: (e: React.PointerEvent) => void;
  zoomF: number; root: () => HTMLElement | null;
}
const FILL_KEYS: (keyof ShapeProps)[] = ["fill", "line", "lw", "dash", "head", "tail", "shadow", "d3", "opacity"];

export function useShapes(ed: Ed, zoom: number, content: () => { w: number; h: number }, onSelect: (n: number) => void): ShapesApi {
  const [sel, setSel] = useState<HTMLElement[]>([]);
  const [tool, setTool] = useState<{ prst: string; tx?: boolean } | null>(null);
  const [editing, setEditing] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<ShapesApi["draft"]>(null);
  const [tick, setTick] = useState(0);
  const zf = zoom / 100;
  const S = useRef({ sel, tool, editing, zf, content, ed, onSelect });
  S.current = { sel, tool, editing, zf, content, ed, onSelect };
  const root = useCallback(() => ed.ref.current, [ed.ref]);
  const refresh = () => setTick((t) => t + 1);

  const mark = (els: HTMLElement[]) => { root()?.querySelectorAll(".aw-shape.sel,.aw-shape.ed").forEach((e) => e.classList.remove("sel", "ed")); els.forEach((e) => e.classList.add("sel")); };
  const select = useCallback((els: HTMLElement[]) => {
    const ae = document.activeElement as HTMLElement | null;
    if (ae?.closest?.(".aw-st")) ae.blur();
    if (S.current.editing) { S.current.editing.classList.remove("ed"); renderShape(S.current.editing); }
    setEditing(null); setSel(els); mark(els); S.current.onSelect(els.length);
    if (els.length) { document.getSelection()?.removeAllRanges(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => { S.current.ed.bump(); refresh(); };
  const local = (cx: number, cy: number) => { const r = root()!.getBoundingClientRect(); return { x: (cx - r.left) / S.current.zf, y: (cy - r.top) / S.current.zf }; };

  /* ---------------- operations ---------------- */
  const patch = (p: Partial<ShapeProps>) => {
    S.current.sel.forEach((e) => {
      const g = e.classList.contains("aw-group");
      if (g) { const own: Partial<ShapeProps> = {}, kids: Partial<ShapeProps> = {}; (Object.keys(p) as (keyof ShapeProps)[]).forEach((k) => ((FILL_KEYS.includes(k) ? kids : own) as Record<string, unknown>)[k] = p[k]); writeShape(e, own); e.querySelectorAll<HTMLElement>(":scope > .aw-shape").forEach((c) => { writeShape(c, kids); renderShape(c); }); }
      else writeShape(e, p);
      renderShape(e);
    });
    commit();
  };
  const sorted = () => { const r = root(); return r ? allShapes(r).sort((a, b) => readShape(a).z - readShape(b).z) : []; };
  const order = (k: "front" | "back" | "forward" | "backward") => {
    const list = sorted(); const chosen = S.current.sel.filter((e) => list.includes(e));
    let next = list.slice();
    if (k === "front") next = [...list.filter((e) => !chosen.includes(e)), ...chosen];
    else if (k === "back") next = [...chosen, ...list.filter((e) => !chosen.includes(e))];
    else { const dir = k === "forward" ? 1 : -1; const idx = chosen.map((e) => list.indexOf(e)).sort((a, b) => dir * (b - a)); idx.forEach((i) => { const j = i + dir; if (j < 0 || j >= next.length || chosen.includes(next[j])) return; [next[i], next[j]] = [next[j], next[i]]; }); }
    next.forEach((e, i) => { writeShape(e, { z: i + 1 }); renderShape(e); });
    commit();
  };
  const doGroup = () => { const r = root(); if (!r) return; const g = groupShapes(r, S.current.sel); if (g) { select([g]); commit(); } else S.current.ed.bump(); };
  const doUngroup = () => { const out = S.current.sel.filter((e) => e.classList.contains("aw-group")).flatMap(ungroup); if (out.length) { select(out); commit(); } };
  const remove = () => {
    const cur = S.current.sel.filter((e) => e.isConnected);
    if (!cur.length) return;
    cur.forEach((e) => e.remove());
    select([]);
    S.current.ed.computeStats();
    S.current.ed.bump();
  };
  const duplicate = () => {
    const cur = S.current.sel.filter((e) => e.isConnected);
    if (!cur.length) return;
    const c = cur.map((e) => clone(e));
    select(c);
    commit();
  };
  const align = (k: Parameters<ShapesApi["align"]>[0]) => {
    const items = S.current.sel.map((e) => ({ e, p: readShape(e) })).filter((i) => ["front", "behind"].includes(i.p.wrap));
    if (!items.length) return;
    const bb = items.map((i) => ({ ...i, b: bboxRot(i.p) }));
    const page = S.current.content();
    const ref = items.length > 1 ? { x0: Math.min(...bb.map((i) => i.b.x)), y0: Math.min(...bb.map((i) => i.b.y)), x1: Math.max(...bb.map((i) => i.b.x + i.b.w)), y1: Math.max(...bb.map((i) => i.b.y + i.b.h)) } : { x0: 0, y0: 0, x1: page.w, y1: page.h };
    const mv = (i: (typeof bb)[number], dx: number, dy: number) => writeShape(i.e, { x: i.p.x + dx, y: i.p.y + dy });
    if (k === "hdist" || k === "vdist") {
      if (bb.length < 3) return;
      const h = k === "hdist"; const s = bb.slice().sort((a, b) => (h ? a.b.x - b.b.x : a.b.y - b.b.y));
      const total = h ? ref.x1 - ref.x0 : ref.y1 - ref.y0, used = s.reduce((a, i) => a + (h ? i.b.w : i.b.h), 0), gap = (total - used) / (s.length - 1);
      let pos = h ? ref.x0 : ref.y0; s.forEach((i) => { const cur = h ? i.b.x : i.b.y; mv(i, h ? pos - cur : 0, h ? 0 : pos - cur); pos += (h ? i.b.w : i.b.h) + gap; });
    } else bb.forEach((i) => {
      const { b } = i;
      if (k === "left") mv(i, ref.x0 - b.x, 0); else if (k === "right") mv(i, ref.x1 - (b.x + b.w), 0); else if (k === "center") mv(i, (ref.x0 + ref.x1) / 2 - (b.x + b.w / 2), 0);
      else if (k === "top") mv(i, 0, ref.y0 - b.y); else if (k === "bottom") mv(i, 0, ref.y1 - (b.y + b.h)); else mv(i, 0, (ref.y0 + ref.y1) / 2 - (b.y + b.h / 2));
    });
    items.forEach((i) => renderShape(i.e)); commit();
  };
  const flip = (axis: "h" | "v") => { S.current.sel.forEach((e) => { const p = readShape(e); writeShape(e, axis === "h" ? { flipH: !p.flipH } : { flipV: !p.flipV }); renderShape(e); }); commit(); };
  const rotate = (deg: number) => { S.current.sel.forEach((e) => { const p = readShape(e); writeShape(e, { rot: (((p.rot + deg) % 360) + 360) % 360 }); renderShape(e); }); commit(); };
  const setWrap = (w: Wrap) => {
    const z = S.current.zf;
    S.current.sel.forEach((e) => {
      const p = readShape(e);
      if ((w === "front" || w === "behind") && !["front", "behind"].includes(p.wrap)) { const r = root()!.getBoundingClientRect(), b = e.getBoundingClientRect(); writeShape(e, { x: (b.left - r.left) / z, y: (b.top - r.top) / z }); }
      writeShape(e, { wrap: w }); renderShape(e);
    });
    commit();
  };

  /* ---------------- pointer handling ---------------- */
  const drag = useRef<null | { kind: "move" | "resize" | "rotate" | "draw" | "free"; sx: number; sy: number; items: { e: HTMLElement; p: ShapeProps }[]; moved: boolean; hx?: number; hy?: number; pts?: number[][]; tool?: { prst: string; tx?: boolean } }>(null);
  const zfRef = zf;

  const beginResize = (ev: React.PointerEvent, hx: number, hy: number) => {
    ev.preventDefault(); ev.stopPropagation();
    drag.current = { kind: "resize", sx: ev.clientX, sy: ev.clientY, items: S.current.sel.slice(0, 1).map((e) => ({ e, p: readShape(e) })), moved: false, hx, hy };
  };
  const beginRotate = (ev: React.PointerEvent) => { ev.preventDefault(); ev.stopPropagation(); drag.current = { kind: "rotate", sx: ev.clientX, sy: ev.clientY, items: S.current.sel.slice(0, 1).map((e) => ({ e, p: readShape(e) })), moved: false }; };

  useEffect(() => {
    const down = (e: MouseEvent) => {
      const r = root(); if (!r || e.button !== 0) return;
      const t = e.target as HTMLElement;
      if (t.closest?.(".sh-ui,.ribbon,.modal-back,.ctx-layer,.menu,.pop")) return;
      const st = S.current;
      if (st.tool) {
        if (!t.closest(".canvas")) return;
        e.preventDefault(); e.stopPropagation();
        const l = local(e.clientX, e.clientY);
        drag.current = { kind: st.tool.prst === "freeform" ? "free" : "draw", sx: l.x, sy: l.y, items: [], moved: false, pts: [[l.x, l.y]], tool: st.tool };
        setDraft({ x: l.x, y: l.y, w: 0, h: 0, line: isLinePrst(st.tool.prst), x1: l.x, y1: l.y, x2: l.x, y2: l.y });
        return;
      }
      const sh = r.contains(t) ? topShape(t, r) : null;
      if (sh) {
        if (st.editing === sh && t.closest(".aw-st")) return; // caret inside the shape's text
        if (e.detail >= 2 && !sh.classList.contains("aw-group") && !isLinePrst(readShape(sh).prst)) { e.preventDefault(); enterEdit(sh); return; }
        e.preventDefault(); e.stopPropagation();
        let next = st.sel;
        if (e.shiftKey || e.ctrlKey) next = st.sel.includes(sh) ? st.sel.filter((x) => x !== sh) : [...st.sel, sh];
        else if (!st.sel.includes(sh)) next = [sh];
        if (next !== st.sel) select(next);
        else if (st.editing) { st.editing.classList.remove("ed"); renderShape(st.editing); setEditing(null); }
        (document.activeElement as HTMLElement | null)?.blur?.();
        drag.current = { kind: "move", sx: e.clientX, sy: e.clientY, items: next.map((x) => ({ e: x, p: readShape(x) })), moved: false };
        return;
      }
      if (st.sel.length || st.editing) select([]);
    };
    const move = (e: PointerEvent | MouseEvent) => {
      const d = drag.current; if (!d) return; const z = S.current.zf;
      if (d.kind === "move") {
        const dx = (e.clientX - d.sx) / z, dy = (e.clientY - d.sy) / z;
        if (!d.moved && Math.hypot(dx, dy) < 3) return;
        if (!d.moved) { d.moved = true; const rr = root()!.getBoundingClientRect(); d.items.forEach((i) => { if (!["front", "behind"].includes(i.p.wrap)) { const b = i.e.getBoundingClientRect(); const np = { x: (b.left - rr.left) / z, y: (b.top - rr.top) / z, wrap: "front" as Wrap }; writeShape(i.e, np); renderShape(i.e); i.p = readShape(i.e); } }); }
        d.items.forEach((i) => { i.e.style.left = i.p.x + dx + "px"; i.e.style.top = i.p.y + dy + "px"; });
        refresh();
      } else if (d.kind === "resize") {
        const i = d.items[0]; if (!i) return; d.moved = true;
        const a = (i.p.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
        const dx = (e.clientX - d.sx) / z, dy = (e.clientY - d.sy) / z;
        const lx = dx * c + dy * s, ly = -dx * s + dy * c; // pointer delta in the shape's own axes
        let nw = d.hx ? Math.max(4, i.p.w + d.hx * lx) : i.p.w, nh = d.hy ? Math.max(4, i.p.h + d.hy * ly) : i.p.h;
        if (e.shiftKey && d.hx && d.hy && !isLinePrst(i.p.prst)) { const k = Math.max(nw / i.p.w, nh / i.p.h); nw = i.p.w * k; nh = i.p.h * k; }
        const ox = (d.hx ?? 0) * (nw - i.p.w) / 2, oy = (d.hy ?? 0) * (nh - i.p.h) / 2;
        const cx = i.p.x + i.p.w / 2 + ox * c - oy * s, cy = i.p.y + i.p.h / 2 + ox * s + oy * c;
        if (i.e.classList.contains("aw-group")) { const kx = nw / i.p.w, ky = nh / i.p.h; i.e.querySelectorAll<HTMLElement>(":scope > .aw-shape").forEach((k) => { const o = (k as HTMLElement & { _o?: ShapeProps })._o ?? ((k as HTMLElement & { _o?: ShapeProps })._o = readShape(k)); writeShape(k, { x: o.x * kx, y: o.y * ky, w: o.w * kx, h: o.h * ky }); renderShape(k); }); }
        writeShape(i.e, { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh }); renderShape(i.e); refresh();
      } else if (d.kind === "rotate") {
        const i = d.items[0]; if (!i) return; d.moved = true;
        const b = i.e.getBoundingClientRect(); const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        let deg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90; if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        deg = ((Math.round(deg * 10) / 10) % 360 + 360) % 360; writeShape(i.e, { rot: deg }); renderShape(i.e); refresh();
      } else if (d.kind === "draw" || d.kind === "free") {
        const l = local(e.clientX, e.clientY);
        if (d.kind === "free") { d.pts!.push([l.x, l.y]); }
        d.moved = d.moved || Math.hypot(l.x - d.sx, l.y - d.sy) > 4;
        let x2 = l.x, y2 = l.y;
        if (e.shiftKey) { const w = Math.abs(l.x - d.sx), h = Math.abs(l.y - d.sy); if (isLinePrst(d.tool!.prst)) { const a = Math.atan2(h, w), sn = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); const len = Math.hypot(w, h); x2 = d.sx + Math.sign(l.x - d.sx || 1) * len * Math.cos(sn); y2 = d.sy + Math.sign(l.y - d.sy || 1) * len * Math.sin(sn); } else { const m = Math.max(w, h); x2 = d.sx + Math.sign(l.x - d.sx || 1) * m; y2 = d.sy + Math.sign(l.y - d.sy || 1) * m; } }
        setDraft({ x: Math.min(d.sx, x2), y: Math.min(d.sy, y2), w: Math.abs(x2 - d.sx), h: Math.abs(y2 - d.sy), line: isLinePrst(d.tool!.prst), x1: d.sx, y1: d.sy, x2, y2 });
      }
    };
    const up = (e: PointerEvent | MouseEvent) => {
      const d = drag.current; if (!d) return; drag.current = null; const z = S.current.zf; void zfRef;
      if (d.kind === "move") {
        if (d.moved) { const dx = (e.clientX - d.sx) / z, dy = (e.clientY - d.sy) / z; d.items.forEach((i) => { writeShape(i.e, { x: i.p.x + dx, y: i.p.y + dy }); renderShape(i.e); }); commit(); }
      } else if (d.kind === "resize" || d.kind === "rotate") { if (d.moved) commit(); d.items.forEach((i) => i.e.querySelectorAll<HTMLElement>(":scope > .aw-shape").forEach((k) => { delete (k as HTMLElement & { _o?: ShapeProps })._o; })); }
      else if (d.kind === "draw" || d.kind === "free") {
        const r = root(); const dr = S.current; const tool = d.tool!; setDraft(null); setTool(null);
        if (!r) return; void dr;
        const l = local(e.clientX, e.clientY);
        let box: Partial<ShapeProps> & { prst: string; text?: string };
        if (d.kind === "free") {
          const pts = d.pts!; if (pts.length < 3) return;
          const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(2, Math.max(...xs) - x0), h = Math.max(2, Math.max(...ys) - y0);
          const thin = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);
          box = { prst: "custom", x: x0, y: y0, w, h, fill: "none", lw: 2.25, pts: thin.map((p) => `${Math.round(p[0] - x0)},${Math.round(p[1] - y0)}`).join(" ") };
        } else if (isLinePrst(tool.prst)) {
          let x2 = l.x, y2 = l.y; if (!d.moved) { x2 = d.sx + 160; y2 = d.sy; }
          const dd = S.current; void dd;
          box = { prst: tool.prst, x: Math.min(d.sx, x2), y: Math.min(d.sy, y2), w: Math.max(1, Math.abs(x2 - d.sx)), h: Math.max(1, Math.abs(y2 - d.sy)), flipH: x2 < d.sx, flipV: y2 < d.sy };
        } else if (d.moved) {
          let x2 = l.x, y2 = l.y; if (e.shiftKey) { const m = Math.max(Math.abs(l.x - d.sx), Math.abs(l.y - d.sy)); x2 = d.sx + Math.sign(l.x - d.sx || 1) * m; y2 = d.sy + Math.sign(l.y - d.sy || 1) * m; }
          box = { prst: tool.prst, x: Math.min(d.sx, x2), y: Math.min(d.sy, y2), w: Math.max(8, Math.abs(x2 - d.sx)), h: Math.max(8, Math.abs(y2 - d.sy)) };
        } else box = { prst: tool.prst, x: d.sx - 60, y: d.sy - 40, w: 120, h: 80 };
        if (tool.tx) Object.assign(box, { fill: "none", line: "#000000", lw: 0.75, tx: true });
        box.x = Math.max(0, box.x ?? 0); box.y = Math.max(0, box.y ?? 0);
        const el = createShape(r, box);
        const anchor = Array.from(r.children).reverse().find((c) => !(c as HTMLElement).classList.contains("aw-shape") && c.getBoundingClientRect().top <= e.clientY);
        if (anchor) anchor.after(el); else r.insertBefore(el, r.firstChild);
        if (!r.lastElementChild || r.lastElementChild === el) r.appendChild(document.createElement("p")).innerHTML = "<br>";
        select([el]); commit();
        if (tool.tx) enterEdit(el);
      }
    };
    const key = (e: KeyboardEvent) => {
      const st = S.current; const a = document.activeElement as HTMLElement | null;
      if (e.key === "Escape") { if (st.tool) { setTool(null); setDraft(null); document.body.classList.remove("aw-drawing"); return; } if (st.editing) { st.editing.classList.remove("ed"); renderShape(st.editing); setEditing(null); (a as HTMLElement)?.blur?.(); return; } if (st.sel.length) select([]); return; }
      if (st.editing && (e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const tx = st.editing.querySelector<HTMLElement>(":scope > .aw-st");
        const empty = tx ? !tx.textContent?.replace(/\u200b/g, "").trim() : false;
        if (empty && st.editing.isConnected) { e.preventDefault(); e.stopPropagation(); remove(); return; }
        return;
      }
      if (!st.sel.length || st.editing || a?.closest?.("input,textarea,select,.aw-st,.modal")) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); remove(); }
      else if (e.key.startsWith("Arrow")) { e.preventDefault(); const k = e.shiftKey ? 10 : 1; const dx = e.key === "ArrowLeft" ? -k : e.key === "ArrowRight" ? k : 0, dy = e.key === "ArrowUp" ? -k : e.key === "ArrowDown" ? k : 0; st.sel.forEach((s) => { const p = readShape(s); if (["front", "behind"].includes(p.wrap)) { writeShape(s, { x: p.x + dx, y: p.y + dy }); renderShape(s); } }); commit(); }
      else if (e.ctrlKey && (e.key === "d" || e.key === "в")) { e.preventDefault(); duplicate(); }
    };
    const restored = () => { drag.current?.items.forEach((i) => i.e.querySelectorAll<HTMLElement>(":scope > .aw-shape").forEach((k) => { delete (k as HTMLElement & { _o?: ShapeProps })._o; })); drag.current = null; setSel([]); setEditing(null); S.current.onSelect(0); };
    const scroll = () => refresh();
    document.addEventListener("mousedown", down, true);
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", scroll); document.addEventListener("scroll", scroll, true);
    const r = root(); r?.addEventListener("aw-restored", restored);
    return () => {
      document.removeEventListener("mousedown", down, true);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", scroll); document.removeEventListener("scroll", scroll, true);
      r?.removeEventListener("aw-restored", restored);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function enterEdit(sh: HTMLElement) {
    S.current.editing?.classList.remove("ed");
    setSel([sh]); mark([sh]); sh.classList.add("ed"); setEditing(sh); S.current.onSelect(1);
    const t = sh.querySelector<HTMLElement>(":scope > .aw-st");
    if (t) { t.focus(); const rg = document.createRange(); rg.selectNodeContents(t); rg.collapse(false); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(rg); }
  }
  useEffect(() => { document.body.classList.toggle("aw-drawing", !!tool); }, [tool]);

  return {
    sel, tool: tool?.prst ?? null, editing, draft, tick, zoomF: zf, root,
    startDraw: (prst, o) => { select([]); setTool({ prst, tx: o?.tx }); }, cancel: () => { setTool(null); setDraft(null); }, select,
    patch, order, group: doGroup, ungroup: doUngroup, remove, duplicate, align, flip, rotate, setWrap, beginResize, beginRotate,
  };
}
