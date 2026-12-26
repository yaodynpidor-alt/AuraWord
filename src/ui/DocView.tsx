import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/app/ctx';
import { type Layout, colHTML } from '@/engine/layout';
import type { Doc, Pos, Sel, Table } from '@/engine/types';
import { findPara, gridIndex, indexDoc, ordered, plen, ptext, wordAt, wordLeft, wordRight } from '@/engine/doc';
import { type RenderOpts, esc } from '@/engine/render';
import { fragToHtml, fragToText, htmlToFrag } from '@/app/clip';
import { insertImageFiles as insertImageFilesTo } from '@/app/files';
import { ContextMenu } from './ContextMenu';

const GAP = 16;

interface PageProps { doc: Doc; layout: Layout; ro: RenderOpts; i: number; show: boolean; showHF: boolean; read: boolean }

const PageView = memo(function PageView({ doc, layout, ro, i, show, showHF, read }: PageProps) {
  const L = layout;
  const page = L.pages[i];
  const total = L.pages.length;
  const colsHtml = useMemo(
    () => (show ? page.cols.map((c) => colHTML(doc, c, ro, L.colW)) : []),
    [show, page, doc, ro, L.colW],
  );
  const hf = (t: string) => t.replace(/\{PAGE\}/g, String(i + 1)).replace(/\{NUMPAGES\}/g, String(total));
  const pg = doc.page;
  return (
    <div className="doc-page" data-page={i} style={{ width: L.pw, height: L.ph, marginBottom: GAP, background: pg.bg, borderColor: read ? 'transparent' : undefined }}>
      {show && !read && showHF && doc.header.text && (
        <div className="absolute whitespace-pre-wrap" style={{ left: L.ml, width: L.pw - L.ml - L.mr, top: 48, textAlign: doc.header.align, fontFamily: 'Aptos, Calibri, Arial, sans-serif', fontSize: '12pt', color: '#444' }}>{hf(doc.header.text)}</div>
      )}
      {show && !read && showHF && doc.footer.text && (
        <div className="absolute whitespace-pre-wrap" style={{ left: L.ml, width: L.pw - L.ml - L.mr, bottom: 48, textAlign: doc.footer.align, fontFamily: 'Aptos, Calibri, Arial, sans-serif', fontSize: '12pt', color: '#444' }}>{hf(doc.footer.text)}</div>
      )}
      {show && pg.border && !read && <div className="absolute pointer-events-none" style={{ inset: 32, border: '1px solid #000' }} />}
      {colsHtml.map((h, c) => (
        <div key={c} className="doc-col" style={{ left: L.ml + c * (L.colW + L.gap) - 1, top: L.mt - 1, width: L.colW, height: L.contentH }} dangerouslySetInnerHTML={{ __html: h }} />
      ))}
    </div>
  );
});

type CP = { node: Node; offset: number };
function caretFromPoint(x: number, y: number): CP | null {
  const d = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null; caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  if (d.caretRangeFromPoint) {
    const r = d.caretRangeFromPoint(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  }
  const p = d.caretPositionFromPoint?.(x, y);
  return p ? { node: p.offsetNode, offset: p.offset } : null;
}

export function DocView() {
  const app = useApp();
  const { ed, ui, set, layout, ro, act } = app;
  const doc = ed.doc;
  const scroller = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [vis, setVis] = useState<[number, number]>([0, 2]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const zoom = (ui.zoom / 100) * (ui.view === 'read' ? 1.15 : 1);
  const readOnly = ui.mode === 'view';
  const goal = useRef<number | null>(null);
  const needScroll = useRef<{ pid: string; off: number } | null>(null);
  const drag = useRef<{ anchor: Pos } | null>(null);
  const comp = useRef<{ start: Pos; len: number } | null>(null);
  const justEnded = useRef(false);
  const stateRef = useRef({ ed, readOnly, zoom, layout, uiZoom: ui.zoom });
  stateRef.current = { ed, readOnly, zoom, layout, uiZoom: ui.zoom };

  /* ------------------------------------------------------------ geometry */

  const spanRect = (span: HTMLElement, off: number): { x: number; top: number; h: number } | null => {
    const s = Number(span.dataset.s);
    if (span.classList.contains('eop')) {
      const r = span.getBoundingClientRect();
      const fsz = parseFloat(getComputedStyle(span.parentElement!).fontSize) || 16;
      return { x: r.left, top: r.bottom - fsz * 0.93, h: fsz * 1.17 };
    }
    if (span.dataset.atom) {
      const r = span.getBoundingClientRect();
      return { x: off > s ? r.right : r.left, top: r.top, h: r.height };
    }
    const tn = span.firstChild;
    if (!tn || tn.nodeType !== 3) return null;
    const k = Math.max(0, Math.min((tn as Text).length, off - s));
    const rg = document.createRange();
    rg.setStart(tn, k); rg.setEnd(tn, k);
    let rr = rg.getClientRects()[0];
    if (!rr || (rr.height === 0)) {
      if (k < (tn as Text).length) { rg.setEnd(tn, k + 1); rr = rg.getClientRects()[0]; if (rr) return { x: rr.left, top: rr.top, h: rr.height }; }
      if (k > 0) { rg.setStart(tn, k - 1); rg.setEnd(tn, k); rr = rg.getClientRects()[0]; if (rr) return { x: rr.right, top: rr.top, h: rr.height }; }
      const b = span.getBoundingClientRect();
      return { x: b.left, top: b.top, h: b.height };
    }
    return { x: rr.left, top: rr.top, h: rr.height };
  };

  /** Caret geometry in viewport coordinates. */
  const locate = useCallback((pid: string, off: number) => {
    const root = wrap.current;
    if (!root) return null;
    const frags = root.querySelectorAll<HTMLElement>(`.para[data-p="${pid}"]`);
    let fallback: HTMLElement | null = null;
    for (const f of frags) {
      const spans = f.querySelectorAll<HTMLElement>('[data-s]');
      for (const sp of spans) {
        const s = Number(sp.dataset.s), l = Number(sp.dataset.l);
        if (off >= s && (off < s + l || (l === 0 && off === s))) return spanRect(sp, off);
        if (s + l <= off) fallback = sp;
      }
    }
    if (fallback) return spanRect(fallback, Number(fallback.dataset.s) + Number(fallback.dataset.l));
    const first = frags[0]?.querySelector<HTMLElement>('[data-s]');
    return first ? spanRect(first, off) : null;
  }, []);

  const paraEls = () => [...wrap.current!.querySelectorAll<HTMLElement>('.para[data-p]')];

  const nearest = (x: number, y: number, dir?: 1 | -1): HTMLElement | null => {
    let best: HTMLElement | null = null, bd = Infinity;
    for (const el of paraEls()) {
      const r = el.getBoundingClientRect();
      if (dir === -1 && r.bottom > y + 1) continue;
      if (dir === 1 && r.top < y - 1) continue;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const d = dy * 4 + dx;
      if (d < bd) { bd = d; best = el; }
    }
    return best;
  };

  const posFromNode = (c: CP): Pos | null => {
    let node: Node | null = c.node;
    let off = c.offset;
    if (node.nodeType === 1) {
      const el = node as HTMLElement;
      if (el.classList?.contains('para')) {
        const spans = el.querySelectorAll<HTMLElement>('[data-s]');
        const target = spans[Math.min(off, spans.length - 1)];
        if (!target) return { pid: el.dataset.p!, off: Number(el.dataset.from) };
        const s = Number(target.dataset.s);
        return { pid: el.dataset.p!, off: off >= spans.length ? s + Number(target.dataset.l) : s };
      }
      const inner = el.closest('[data-s]');
      if (inner) { node = inner; off = off > 0 ? Number((inner as HTMLElement).dataset.l) : 0; }
    }
    const span = (node.nodeType === 3 ? node.parentElement : (node as HTMLElement))?.closest<HTMLElement>('[data-s]');
    const para = span?.closest<HTMLElement>('.para[data-p]');
    if (!span || !para) return null;
    const s = Number(span.dataset.s);
    if (span.dataset.atom) return { pid: para.dataset.p!, off: s + (off > 0 ? 1 : 0) };
    return { pid: para.dataset.p!, off: node.nodeType === 3 ? s + off : s };
  };

  const hit = useCallback((x: number, y: number, dir?: 1 | -1): Pos | null => {
    const ix = indexDoc(stateRef.current.ed.doc);
    const c = caretFromPoint(x, y);
    let p = c ? posFromNode(c) : null;
    if (p && !ix.byId.has(p.pid)) p = null;
    if (!p) {
      const el = nearest(x, y, dir);
      if (!el) return p;
      const r = el.getBoundingClientRect();
      const cx = Math.min(Math.max(x, r.left + 1), r.right - 1);
      const cy = Math.min(Math.max(y, r.top + 1), r.bottom - 1);
      const c2 = caretFromPoint(cx, cy);
      const p2 = c2 ? posFromNode(c2) : null;
      if (p2 && ix.byId.has(p2.pid)) return p2;
      if (el.dataset.p && ix.byId.has(el.dataset.p)) return { pid: el.dataset.p, off: y < r.top ? Number(el.dataset.from) : plen(ix.byId.get(el.dataset.p)!.p) };
    }
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Client rects covering [from,to) of a paragraph (all of its fragments present in the DOM). */
  const rangeRects = (pid: string, from: number, to: number, eopPad = false): { l: number; t: number; w: number; h: number }[] => {
    const out: { l: number; t: number; w: number; h: number }[] = [];
    const frags = wrap.current!.querySelectorAll<HTMLElement>(`.para[data-p="${pid}"]`);
    const rg = document.createRange();
    for (const f of frags) {
      for (const sp of f.querySelectorAll<HTMLElement>('[data-s]')) {
        const s = Number(sp.dataset.s), l = Number(sp.dataset.l);
        if (sp.classList.contains('eop')) {
          if (eopPad) { const r = spanRect(sp, s); if (r) out.push({ l: r.x, t: r.top, w: 7, h: r.h }); }
          continue;
        }
        const a = Math.max(from, s), b = Math.min(to, s + l);
        if (b <= a) continue;
        if (sp.dataset.atom) { const r = sp.getBoundingClientRect(); out.push({ l: r.left, t: r.top, w: r.width, h: r.height }); continue; }
        const tn = sp.firstChild;
        if (!tn || tn.nodeType !== 3) continue;
        rg.setStart(tn, a - s); rg.setEnd(tn, b - s);
        for (const r of rg.getClientRects()) if (r.width > 0) out.push({ l: r.left, t: r.top, w: r.width, h: r.height });
      }
    }
    return out;
  };

  /* ------------------------------------------------------------- overlay */

  const drawOverlay = useCallback(() => {
    const ov = overlay.current, root = wrap.current;
    if (!ov || !root) return;
    const wr = root.getBoundingClientRect();
    let html = '';
    const box = (cls: string, r: { l: number; t: number; w: number; h: number }) =>
      `<div class="${cls}" style="left:${(r.l - wr.left).toFixed(1)}px;top:${(r.t - wr.top).toFixed(1)}px;width:${r.w.toFixed(1)}px;height:${r.h.toFixed(1)}px"></div>`;
    // find highlights
    if (ui.find.open && app.matches.length) {
      app.matches.slice(0, 800).forEach((m, i) => {
        for (const r of rangeRects(m.pid, m.off, m.off + m.len)) html += box('findr' + (i === ui.find.idx ? ' cur' : ''), r);
      });
    }
    const sel = ed.sel;
    const { a, b, collapsed } = ordered(ed.doc, sel);
    if (!collapsed) {
      const ix = indexDoc(ed.doc);
      const na = ix.byId.get(a.pid)?.n ?? 0, nb = ix.byId.get(b.pid)?.n ?? 0;
      const seen = new Set<string>();
      for (const el of paraEls()) {
        const pid = el.dataset.p!;
        if (seen.has(pid)) continue;
        seen.add(pid);
        const n = ix.byId.get(pid)?.n;
        if (n === undefined || n < na || n > nb) continue;
        const from = pid === a.pid ? a.off : 0;
        const to = pid === b.pid ? b.off : Infinity;
        for (const r of rangeRects(pid, from, to, pid !== b.pid)) html += box('selr', r);
      }
      // picture selection handle
      if (a.pid === b.pid && b.off - a.off === 1) {
        const p = findPara(ed.doc, a.pid);
        let pos = 0, atom = false;
        for (const r of p?.runs ?? []) { if (pos === a.off && r.f.img) atom = true; pos += r.text.length; }
        if (atom) {
          const rr = rangeRects(a.pid, a.off, b.off)[0];
          if (rr) html += `<div class="imgsel" style="left:${(rr.l - wr.left).toFixed(1)}px;top:${(rr.t - wr.top).toFixed(1)}px;width:${rr.w.toFixed(1)}px;height:${rr.h.toFixed(1)}px"><i data-handle="${a.pid}:${a.off}"></i></div>`;
        }
      }
    }
    const c = locate(sel.focus.pid, sel.focus.off);
    if (c) {
      const x = c.x - wr.left, y = c.top - wr.top;
      if (collapsed) html += `<div class="caret${readOnly ? ' ro' : ''}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;height:${c.h.toFixed(1)}px"></div>`;
      const t = ta.current;
      if (t) { t.style.left = x + 'px'; t.style.top = y + 'px'; t.style.height = c.h + 'px'; }
    }
    ov.innerHTML = html;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ed, ui.find.open, ui.find.idx, app.matches, readOnly, locate]);

  const ensureVisible = useCallback(() => {
    const sc = scroller.current;
    const target = needScroll.current;
    if (!sc || !target) return;
    const c = locate(target.pid, target.off);
    if (!c) return;
    const sr = sc.getBoundingClientRect();
    const margin = 40;
    if (c.top < sr.top + margin) sc.scrollTop -= sr.top + margin - c.top;
    else if (c.top + c.h > sr.bottom - margin) sc.scrollTop += c.top + c.h - (sr.bottom - margin);
    if (c.x < sr.left + 20) sc.scrollLeft -= sr.left + 20 - c.x;
    else if (c.x > sr.right - 40) sc.scrollLeft += c.x - (sr.right - 40);
    needScroll.current = null;
  }, [locate]);

  const pageTop = useCallback((i: number) => (16 + i * (layout.ph + GAP)) * zoom, [layout.ph, zoom]);

  const scrollToPid = useCallback((pid: string, off = 0) => {
    const sc = scroller.current;
    if (!sc) return;
    if (!pid) { sc.scrollTop = pageTop(off) + 8; return; }
    const ix = indexDoc(stateRef.current.ed.doc);
    const info = ix.byId.get(pid);
    let key = pid;
    if (info?.loc.k === 'cell') { const t = stateRef.current.ed.doc.blocks[info.loc.i] as Table; key = t.rows[0].cells[0].paras[0].id; }
    const pg = layout.pageOf.get(key);
    const c = locate(pid, off);
    if (c) {
      const sr = sc.getBoundingClientRect();
      sc.scrollTop += c.top - sr.top - 80;
    } else if (pg !== undefined) {
      sc.scrollTop = pageTop(pg - 1) + 8;
      needScroll.current = { pid, off };
    }
  }, [layout, locate, pageTop]);

  useEffect(() => { act.scrollToPid = scrollToPid; });

  const calcVis = useCallback(() => {
    const sc = scroller.current;
    if (!sc) return;
    const stride = (layout.ph + GAP) * zoom;
    const n = layout.pages.length;
    const a = Math.max(0, Math.floor((sc.scrollTop - 16 * zoom) / stride) - 1);
    const b = Math.min(n - 1, Math.ceil((sc.scrollTop + sc.clientHeight) / stride) + 1);
    setVis((v) => (v[0] === a && v[1] === b ? v : [a, b]));
  }, [layout, zoom]);

  useLayoutEffect(() => { calcVis(); }, [calcVis]);
  useEffect(() => {
    const sc = scroller.current!;
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(calcVis); };
    sc.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { sc.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, [calcVis]);

  useLayoutEffect(() => {
    ensureVisible();
    drawOverlay();
  });

  /* current page for status bar */
  useEffect(() => {
    const sc = scroller.current!;
    const on = () => {
      const stride = (layout.ph + GAP) * zoom;
      const mid = sc.scrollTop + sc.clientHeight / 3;
      const p = Math.max(0, Math.min(layout.pages.length - 1, Math.floor((mid - 16 * zoom) / stride)));
      if (p !== app.curPage.current) { app.curPage.current = p; app.bump(); }
    };
    on();
    sc.addEventListener('scroll', on, { passive: true });
    return () => sc.removeEventListener('scroll', on);
  }, [layout, zoom, app]);

  /* ctrl + wheel zoom, ctrl state for links */
  useEffect(() => {
    const sc = scroller.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      set({ zoom: Math.max(25, Math.min(400, stateRef.current.uiZoom + (e.deltaY < 0 ? 10 : -10))) });
    };
    const kd = (e: KeyboardEvent) => { if (e.key === 'Control' || e.key === 'Meta') sc.classList.add('ctrl-down'); };
    const ku = (e: KeyboardEvent) => { if (e.key === 'Control' || e.key === 'Meta') sc.classList.remove('ctrl-down'); };
    sc.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { sc.removeEventListener('wheel', wheel); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, [set]);

  /* ------------------------------------------------------------ movement */

  const stepChar = (pos: Pos, dir: 1 | -1, word = false): Pos => {
    const d = ed.doc;
    const ix = indexDoc(d);
    const info = ix.byId.get(pos.pid);
    if (!info) return pos;
    const t = ptext(info.p);
    if (dir < 0) {
      if (pos.off > 0) {
        let o = word ? wordLeft(t, pos.off) : pos.off - 1;
        if (!word && o > 0 && /[\uDC00-\uDFFF]/.test(t[o])) o--;
        return { pid: pos.pid, off: o };
      }
      const prev = ix.order[info.n - 1];
      return prev ? { pid: prev.id, off: plen(prev) } : pos;
    }
    if (pos.off < t.length) {
      let o = word ? wordRight(t, pos.off) : pos.off + 1;
      if (!word && /[\uD800-\uDBFF]/.test(t[pos.off])) o++;
      return { pid: pos.pid, off: Math.min(o, t.length) };
    }
    const next = ix.order[info.n + 1];
    return next ? { pid: next.id, off: 0 } : pos;
  };

  const lineEdge = (pos: Pos, end: boolean): Pos => {
    const starts = layout.starts.get(pos.pid);
    const p = findPara(ed.doc, pos.pid);
    if (starts && p) {
      let li = 0;
      for (let i = 0; i < starts.length; i++) if (starts[i] <= pos.off) li = i;
      if (!end) return { pid: pos.pid, off: starts[li] };
      if (li + 1 < starts.length) {
        const nx = starts[li + 1];
        const t = ptext(p);
        return { pid: pos.pid, off: t[nx - 1] === ' ' ? nx - 1 : nx };
      }
      return { pid: pos.pid, off: plen(p) };
    }
    const c = locate(pos.pid, pos.off);
    if (c) {
      const el = (wrap.current!.querySelector(`.para[data-p="${pos.pid}"]`)) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        const h = hit(end ? r.right - 1 : r.left + 1, c.top + c.h / 2);
        if (h) return h;
      }
    }
    return pos;
  };

  const moveFocus = (to: Pos, extend: boolean, keepGoal = false) => {
    if (!keepGoal) goal.current = null;
    needScroll.current = to;
    ed.setSel(extend ? { anchor: ed.sel.anchor, focus: to } : { anchor: to, focus: to });
  };

  const vertical = (dir: 1 | -1, extend: boolean) => {
    const f = ed.sel.focus;
    const c = locate(f.pid, f.off);
    if (!c) return;
    if (goal.current === null) goal.current = c.x;
    const y = c.top + c.h / 2 + dir * c.h * 0.95;
    const sameLine = (p: Pos | null) => {
      if (!p) return true;
      const t = locate(p.pid, p.off);
      return !t || Math.abs(t.top - c.top) < c.h * 0.4;
    };
    let to = hit(goal.current, y);
    if (sameLine(to)) to = hit(goal.current, y, dir);
    if (sameLine(to)) {
      const o = indexDoc(ed.doc).order;
      to = dir < 0 ? { pid: o[0].id, off: 0 } : { pid: o[o.length - 1].id, off: plen(o[o.length - 1]) };
    }
    // the probe may land in paragraph spacing: re-aim at the middle of the line that was found
    const tc = to && locate(to.pid, to.off);
    if (to && tc) to = hit(goal.current, tc.top + tc.h / 2) ?? to;
    moveFocus(to!, extend, true);
  };

  /* --------------------------------------------------------------- mouse */

  const startColDrag = (e: React.MouseEvent, td: HTMLElement): boolean => {
    const tbl = td.closest<HTMLElement>('table[data-t]');
    const tr = td.parentElement as HTMLElement;
    if (!tbl) return false;
    const ti = ed.doc.blocks.findIndex((b) => b.t === 'tbl' && b.id === tbl.dataset.t);
    if (ti < 0) return false;
    const t = ed.doc.blocks[ti] as Table;
    const ri = Number(tr.dataset.r);
    const row = t.rows[ri];
    const ci = [...tr.children].indexOf(td);
    const g = gridIndex(row, ci) + (row.cells[ci].span ?? 1) - 1;
    if (g >= t.colW.length - 1) return false;
    const width = tbl.getBoundingClientRect().width;
    const startX = e.clientX;
    const start = t.colW[g];
    const move = (ev: MouseEvent) => ed.setColWidth(ti, g, start + (ev.clientX - startX) / width);
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return true;
  };

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    ta.current?.focus();
    const handle = t.closest<HTMLElement>('[data-handle]');
    if (handle) {
      e.preventDefault();
      const [pid, offS] = handle.dataset.handle!.split(':');
      const p = findPara(ed.doc, pid)!;
      let pos = 0, img = null as null | { w: number; h: number };
      for (const r of p.runs) { if (pos === Number(offS) && r.f.img) img = r.f.img; pos += r.text.length; }
      if (!img) return;
      const sx = e.clientX, ow = img.w, ratio = img.h / img.w;
      const mv = (ev: MouseEvent) => { const w = ow + (ev.clientX - sx) / zoom; ed.resizeImage(pid, Number(offS), w, w * ratio); };
      const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
      return;
    }
    const td = t.closest<HTMLElement>('td');
    if (td) {
      const r = td.getBoundingClientRect();
      if (e.clientX > r.right - 4 && !readOnly && startColDrag(e, td)) { e.preventDefault(); return; }
    }
    const link = t.closest<HTMLElement>('[data-href]');
    if (link && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const h = link.dataset.href!;
      if (h.startsWith('#')) { const pid = h.slice(1); const pos = { pid, off: 0 }; if (findPara(ed.doc, pid)) { ed.setSel({ anchor: pos, focus: pos }); scrollToPid(pid); } }
      else window.open(h, '_blank', 'noopener');
      return;
    }
    e.preventDefault();
    goal.current = null;
    const cm = t.closest<HTMLElement>('[data-cm]');
    if (cm) set({ activeComment: ed.doc.comments.find((c) => c.id === cm.dataset.cm) ? cm.dataset.cm! : null, comments: true });
    const atom = t.closest<HTMLElement>('[data-atom="img"]');
    if (atom) {
      const para = atom.closest<HTMLElement>('.para')!;
      const s = Number(atom.dataset.s);
      ed.setSel({ anchor: { pid: para.dataset.p!, off: s }, focus: { pid: para.dataset.p!, off: s + 1 } });
      if (e.detail === 2 && ed.smartAt()) set({ tab: 'smartart', dialog: { name: 'smarted' } });
      return;
    }
    const pos = hit(e.clientX, e.clientY);
    if (!pos) return;
    if (e.detail >= 3) {
      const p = findPara(ed.doc, pos.pid)!;
      ed.setSel({ anchor: { pid: pos.pid, off: 0 }, focus: { pid: pos.pid, off: plen(p) } });
      return;
    }
    if (e.detail === 2) {
      const p = findPara(ed.doc, pos.pid)!;
      const [a, b] = wordAt(ptext(p), pos.off);
      ed.setSel({ anchor: { pid: pos.pid, off: a }, focus: { pid: pos.pid, off: b } });
      return;
    }
    const anchor = e.shiftKey ? ed.sel.anchor : pos;
    ed.setSel({ anchor, focus: pos });
    drag.current = { anchor };
    const mv = (ev: MouseEvent) => {
      if (!drag.current) return;
      const sc = scroller.current!;
      const sr = sc.getBoundingClientRect();
      if (ev.clientY < sr.top + 24) sc.scrollTop -= 24; else if (ev.clientY > sr.bottom - 24) sc.scrollTop += 24;
      const p2 = hit(ev.clientX, Math.max(sr.top + 2, Math.min(sr.bottom - 2, ev.clientY)));
      if (p2) ed.setSel({ anchor: drag.current.anchor, focus: p2 });
    };
    const up = () => {
      drag.current = null;
      window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up);
      if (ed.painter && !ed.collapsed) ed.applyPainter();
    };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (drag.current) return;
    const td = (e.target as HTMLElement).closest?.('td');
    const sc = scroller.current!;
    if (td) { const r = td.getBoundingClientRect(); sc.style.cursor = e.clientX > r.right - 4 ? 'col-resize' : 'text'; } else sc.style.cursor = 'text';
  };

  /* ------------------------------------------------------------ keyboard */

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.key === 'Process') return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key;
    const sh = e.shiftKey;
    const f = ed.sel.focus;
    const ro = readOnly;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (ctrl && !e.altKey) {
      const kl = k.toLowerCase();
      const code = e.code;
      const done = (fn: () => void, edit = false) => { stop(); if (edit && ro) return; fn(); needScroll.current = ed.sel.focus; };
      if (kl === 'a' || code === 'KeyA') return done(() => ed.selectAll());
      if (code === 'KeyZ') return done(() => (sh ? ed.redo() : ed.undo()), true);
      if (code === 'KeyY') return done(() => ed.redo(), true);
      if (code === 'KeyB') return done(() => ed.toggle('b'), true);
      if (code === 'KeyI') return done(() => ed.toggle('i'), true);
      if (code === 'KeyU') return done(() => ed.toggle('u'), true);
      if (code === 'KeyE') return done(() => ed.setAlign('center'), true);
      if (code === 'KeyL' && !sh) return done(() => ed.setAlign('left'), true);
      if (code === 'KeyR') return done(() => ed.setAlign('right'), true);
      if (code === 'KeyJ') return done(() => ed.setAlign('justify'), true);
      if (code === 'KeyL' && sh) return done(() => ed.toggleList('bullet'), true);
      if (code === 'KeyK') return done(() => app.dialog('link'), true);
      if (code === 'KeyF') return done(() => set({ find: { ...ui.find, open: true, replace: false }, nav: true, navTab: 'results' }));
      if (code === 'KeyH') return done(() => set({ find: { ...ui.find, open: true, replace: true }, nav: true, navTab: 'results' }));
      if (code === 'KeyS') return done(() => act.save());
      if (code === 'KeyO') return done(() => act.open());
      if (code === 'KeyP') return done(() => act.print());
      if (code === 'KeyN') return done(() => act.newDoc());
      if (code === 'Equal' && !sh) return done(() => ed.toggle('sub'), true);
      if (code === 'Equal' && sh) return done(() => ed.toggle('sup'), true);
      if (code === 'Period' && sh) return done(() => ed.changeSize(1), true);
      if (code === 'Comma' && sh) return done(() => ed.changeSize(-1), true);
      if (code === 'BracketRight') return done(() => ed.changeSize(1), true);
      if (code === 'BracketLeft') return done(() => ed.changeSize(-1), true);
      if (code === 'Enter') return done(() => ed.insertBreak(), true);
      if (code === 'Home') return done(() => moveFocus({ pid: indexDoc(ed.doc).order[0].id, off: 0 }, sh));
      if (code === 'End') return done(() => { const o = indexDoc(ed.doc).order; moveFocus({ pid: o[o.length - 1].id, off: plen(o[o.length - 1]) }, sh); });
      if (code === 'KeyC' || code === 'KeyX' || code === 'KeyV') return; // native clipboard events
      if (code === 'Backspace') return done(() => ed.backspace(true), true);
      if (code === 'Delete') return done(() => ed.del(true), true);
      if (code === 'ArrowLeft') return done(() => moveFocus(stepChar(f, -1, true), sh));
      if (code === 'ArrowRight') return done(() => moveFocus(stepChar(f, 1, true), sh));
      return;
    }
    if (e.altKey && ctrl) return;
    switch (k) {
      case 'ArrowLeft': { stop(); const { a, collapsed } = ordered(ed.doc, ed.sel); moveFocus(!sh && !collapsed ? a : stepChar(f, -1), sh); return; }
      case 'ArrowRight': { stop(); const { b, collapsed } = ordered(ed.doc, ed.sel); moveFocus(!sh && !collapsed ? b : stepChar(f, 1), sh); return; }
      case 'ArrowUp': stop(); vertical(-1, sh); return;
      case 'ArrowDown': stop(); vertical(1, sh); return;
      case 'Home': stop(); moveFocus(lineEdge(f, false), sh); return;
      case 'End': stop(); moveFocus(lineEdge(f, true), sh); return;
      case 'PageDown': case 'PageUp': {
        stop();
        const sc = scroller.current!;
        const c = locate(f.pid, f.off);
        const gx = goal.current ?? c?.x ?? 100;
        const dy = (k === 'PageDown' ? 1 : -1) * sc.clientHeight * 0.9;
        const cy = c ? c.top - sc.getBoundingClientRect().top : 100;
        sc.scrollTop += dy;
        setTimeout(() => {
          const p = hit(gx, sc.getBoundingClientRect().top + cy, k === 'PageDown' ? 1 : -1);
          if (p) moveFocus(p, sh, true);
        }, 60);
        return;
      }
      case 'Backspace': stop(); if (!ro) { ed.backspace(); needScroll.current = ed.sel.focus; } return;
      case 'Delete': stop(); if (!ro) { ed.del(); needScroll.current = ed.sel.focus; } return;
      case 'Enter': stop(); if (!ro) { if (sh) ed.softBreak(); else ed.enter(); needScroll.current = ed.sel.focus; } return;
      case 'Tab': stop(); if (!ro) { ed.tab(sh); needScroll.current = ed.sel.focus; } return;
      case 'Escape': stop(); if (ui.find.open) set({ find: { ...ui.find, open: false } }); else ed.setSel({ anchor: ed.sel.focus, focus: ed.sel.focus }); return;
      default: break;
    }
  };

  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    if (comp.current || (e.nativeEvent as InputEvent).isComposing) return;
    const v = t.value;
    t.value = '';
    if (justEnded.current) { justEnded.current = false; return; }
    if (v && !readOnly) { goal.current = null; ed.type(v); needScroll.current = ed.sel.focus; }
  };

  const onCompStart = () => {
    if (readOnly) return;
    if (!ed.collapsed) ed.backspace();
    comp.current = { start: ed.sel.focus, len: 0 };
  };
  const onCompUpdate = (e: React.CompositionEvent) => {
    if (!comp.current || readOnly) return;
    const p = ed.compose(comp.current.start, comp.current.len, e.data);
    comp.current.len = e.data.length;
    needScroll.current = p;
  };
  const onCompEnd = (e: React.CompositionEvent<HTMLTextAreaElement>) => {
    if (comp.current && !readOnly) {
      const p = ed.compose(comp.current.start, comp.current.len, e.data);
      needScroll.current = p;
    }
    comp.current = null;
    e.currentTarget.value = '';
    justEnded.current = true;
    setTimeout(() => { justEnded.current = false; }, 30);
  };

  /* ----------------------------------------------------------- clipboard */

  const writeClip = (cd: DataTransfer) => {
    const frag = ed.getFragment();
    cd.setData('text/plain', fragToText(frag));
    cd.setData('text/html', fragToHtml(frag));
    cd.setData('application/x-auraword', JSON.stringify(frag));
  };
  const onCopy = (e: React.ClipboardEvent) => { if (ed.collapsed) return; e.preventDefault(); writeClip(e.clipboardData); };
  const onCut = (e: React.ClipboardEvent) => {
    if (ed.collapsed) return;
    e.preventDefault(); writeClip(e.clipboardData);
    if (!readOnly) ed.backspace();
  };
  const insertImageFiles = (files: File[]) => insertImageFilesTo(ed, files, layout.colW);
  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cd = e.clipboardData;
    const own = cd.getData('application/x-auraword');
    if (own) { try { ed.pasteFragment(JSON.parse(own)); needScroll.current = ed.sel.focus; return; } catch { /* fall through */ } }
    const files = [...cd.files].filter((f) => f.type.startsWith('image/'));
    if (files.length) { void insertImageFiles(files); return; }
    const html = cd.getData('text/html');
    if (html) { ed.pasteFragment(htmlToFrag(html)); needScroll.current = ed.sel.focus; return; }
    const text = cd.getData('text/plain');
    if (text) { ed.pasteText(text); needScroll.current = ed.sel.focus; }
  };

  const onDrop = (e: React.DragEvent) => {
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    e.preventDefault();
    const pos = hit(e.clientX, e.clientY);
    if (pos) ed.setSel({ anchor: pos, focus: pos });
    void insertImageFiles(files);
  };

  const read = ui.view === 'read';

  return (
    <div className="relative flex-1 min-h-0">
      <div
        ref={scroller} id="docscroll"
        className={`docscroll absolute inset-0 overflow-auto ${ui.marks ? 'marks' : ''}`}
        style={{ cursor: 'text' }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onContextMenu={(e) => { e.preventDefault(); const p = hit(e.clientX, e.clientY); if (p && ed.collapsed) ed.setSel({ anchor: p, focus: p }); setMenu({ x: e.clientX, y: e.clientY }); }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      >
        <div ref={wrap} className="relative" style={{ padding: `16px 24px 48px`, width: 'max-content', minWidth: '100%', boxSizing: 'border-box' }}>
          <div className="mx-auto" style={{ zoom, width: layout.pw }}>
            {layout.pages.map((_, i) => (
              <PageView key={i} doc={doc} layout={layout} ro={ro} i={i} show={i >= vis[0] && i <= vis[1]} showHF={ui.showHF} read={read} />
            ))}
          </div>
          <div ref={overlay} className="absolute left-0 top-0 w-full h-full pointer-events-none" />
          <textarea
            ref={ta}
            aria-label="Текст документа"
            className="absolute outline-none border-0 p-0 resize-none"
            style={{ width: 2, opacity: 0, left: 0, top: 0, overflow: 'hidden', background: 'transparent', color: 'transparent', pointerEvents: 'none' }}
            autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus
            onKeyDown={onKeyDown} onInput={onInput}
            onCompositionStart={onCompStart} onCompositionUpdate={onCompUpdate} onCompositionEnd={onCompEnd}
            onCopy={onCopy} onCut={onCut} onPaste={onPaste}
          />
        </div>
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}
    </div>
  );
}

export type { Sel };
export { esc };
