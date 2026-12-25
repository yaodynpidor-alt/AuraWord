// Pagination + page sheets (Print Layout). Content flows in a single editable surface; the engine measures
// laid-out blocks and inserts page-break spacers (margins / table spacer rows / float spacers inside split paragraphs).
import { readSec } from '../model/domModel';
import type { SectionProps } from '../model/types';

export interface PageInfo { sec: HTMLElement; k: number; num: number; label: string; total: number; el: HTMLElement | null }
export interface LayoutInfo { pages: PageInfo[]; total: number; secPages: number[] }

const SKIP = (e: Element) => e.classList.contains('sheets') || e.classList.contains('hf-src') || e.classList.contains('pgbreak');
export function numLabel(n: number, fmt: string): string {
  const roman = (x: number) => { const m: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]; let r = ''; for (const [v, s] of m) while (x >= v) { r += s; x -= v; } return r; };
  const letter = (x: number) => { let r = ''; while (x > 0) { r = String.fromCharCode(97 + ((x - 1) % 26)) + r; x = Math.floor((x - 1) / 26); } return r; };
  switch (fmt) { case 'lowerRoman': return roman(n); case 'upperRoman': return roman(n).toUpperCase(); case 'lowerLetter': return letter(n); case 'upperLetter': return letter(n).toUpperCase(); default: return String(n); }
}
export function clearSpacers(sec: HTMLElement) {
  sec.querySelectorAll('.pgbreak').forEach((e) => e.remove());
  sec.querySelectorAll('.pgsp').forEach((e) => { const p = e.parentNode as HTMLElement; e.remove(); p.normalize(); });
  sec.querySelectorAll('[data-pg]').forEach((e) => { e.removeAttribute('data-pg'); (e as HTMLElement).style.removeProperty('--pgm'); if (!e.getAttribute('style')) e.removeAttribute('style'); });
}
interface Unit { el: HTMLElement; kind: 'p' | 'li' | 'tr'; top: number; bottom: number; prevBottom: number; lh: number; force: boolean }
function collectUnits(sec: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walkChildren = (parent: Element) => {
    for (const c of Array.from(parent.children) as HTMLElement[]) {
      if (SKIP(c)) continue;
      if (c.tagName === 'TABLE') { c.querySelectorAll(':scope > tbody > tr').forEach((r) => out.push(r as HTMLElement)); }
      else if (c.tagName === 'UL' || c.tagName === 'OL') c.querySelectorAll(':scope > li').forEach((l) => out.push(l as HTMLElement));
      else if (c.classList.contains('bfield')) walkChildren(c);
      else out.push(c);
    }
  };
  walkChildren(sec);
  return out;
}
function textNodes(el: Element): Text[] {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue && n.nodeValue.length && !n.parentElement?.closest('.obj,.pgsp') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const r: Text[] = []; let n: Node | null; while ((n = w.nextNode())) r.push(n as Text); return r;
}
const rng = document.createRange();
function charRect(t: Text, i: number): DOMRect | null {
  for (let k = i; k < Math.min(t.length, i + 4); k++) { rng.setStart(t, k); rng.setEnd(t, k + 1); const rs = rng.getClientRects(); if (rs.length) return rs[0]; }
  return null;
}
/** find the line start (node, offset) of first line whose bottom exceeds yView (viewport coords). */
function findLine(el: HTMLElement, yView: number): { node: Text; off: number; top: number; bottom: number } | null {
  const nodes = textNodes(el); if (!nodes.length) return null;
  const lastRect = (n: Text) => charRect(n, Math.max(0, n.length - 1)) || charRect(n, 0);
  let lo = 0, hi = nodes.length - 1, ni = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; const r = lastRect(nodes[mid]); if (r && r.bottom > yView) { ni = mid; hi = mid - 1; } else lo = mid + 1; }
  if (ni < 0) return null;
  const n = nodes[ni]; let a = 0, b = n.length - 1, ci = n.length - 1;
  while (a <= b) { const mid = (a + b) >> 1; const r = charRect(n, mid); if (r && r.bottom > yView) { ci = mid; b = mid - 1; } else a = mid + 1; }
  const rc = charRect(n, ci); if (!rc) return null; const T = rc.top;
  let ns = ni; while (ns > 0) { const r = lastRect(nodes[ns - 1]); if (r && r.top >= T - 2) ns--; else break; }
  const node = nodes[ns]; a = 0; b = ns === ni ? ci : node.length - 1; let off = b;
  while (a <= b) { const mid = (a + b) >> 1; const r = charRect(node, mid); if (r && r.top >= T - 2) { off = mid; b = mid - 1; } else a = mid + 1; }
  const r0 = charRect(node, off) || rc;
  return { node, off, top: r0.top, bottom: r0.bottom };
}

interface Op { type: 'margin' | 'row' | 'float'; el: HTMLElement; v: number; node?: Text; off?: number; cols?: number }
function planSection(sec: HTMLElement, p: SectionProps, gap: number, z: number): { ops: Op[]; pages: number } {
  const contentH = p.h - p.mt - p.mb, gapTotal = p.mb + gap + p.mt, stride = contentH + gapTotal;
  const sr = sec.getBoundingClientRect(); const y0 = sr.top + p.mt * z;
  const nat = (v: number) => (v - y0) / z; // viewport -> content coords
  const els = collectUnits(sec);
  const units: Unit[] = [];
  const memo = new Map<Element, DOMRect>(); const R = (e: Element) => { let r = memo.get(e); if (!r) { r = e.getBoundingClientRect(); memo.set(e, r); } return r; };
  for (const el of els) {
    const r = R(el); const prev = el.previousElementSibling as HTMLElement | null; let pb: number;
    let ps = prev; while (ps && SKIP(ps)) ps = ps.previousElementSibling as HTMLElement | null;
    pb = ps ? nat(R(ps).bottom) : el.parentElement === sec ? 0 : nat(R(el.parentElement!).top);
    const cs = el.tagName === 'TR' ? null : getComputedStyle(el); const lh = cs ? parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25 : 20;
    units.push({ el, kind: el.tagName === 'TR' ? 'tr' : el.tagName === 'LI' ? 'li' : 'p', top: nat(r.top), bottom: nat(r.bottom), prevBottom: pb, lh: lh || 20, force: el.dataset.pbb === '1' });
  }
  const ops: Op[] = []; let shift = 0; let forceNext = false; let lastBottom = 0;
  const pageStart = (k: number) => k * stride, pageEnd = (k: number) => k * stride + contentH;
  const keepNext = (e: HTMLElement) => /^(Heading\d|Title|Subtitle|Caption)$/.test(e.dataset.style || '') && e.tagName !== 'TR';
  for (let ui = 0; ui < units.length; ui++) {
    const u = units[ui]; const effTop = u.top + shift; const effBot = u.bottom + shift;
    let k = Math.max(0, Math.floor((effTop + 0.5) / stride));
    let target: number | null = null;
    const moveNext = () => pageStart(k + 1);
    if ((forceNext || u.force) && effTop > pageStart(k) + 1) target = moveNext();
    else if (effTop >= pageEnd(k) - 1) target = moveNext();
    else if (effBot > pageEnd(k) + 0.5) {
      const h = u.bottom - u.top; const lines = Math.round(h / u.lh);
      if ((u.kind === 'p' || u.kind === 'li') && lines >= 4 && !u.el.querySelector('.obj,table')) {
        let curShift = shift, kk = k, first = true, ok = true;
        while (u.bottom + curShift > pageEnd(kk) + 0.5 && ok) {
          const yNat = pageEnd(kk) - curShift; const L0 = Math.round((yNat - u.top) / u.lh);
          let L = Math.max(L0, 0); const done = first ? 0 : 0; void done;
          if (first && L < 2) { ok = false; break; }
          if (lines - L < 2) L = lines - 2; if (first && L < 2) { ok = false; break; }
          const yView = y0 + (u.top + L * u.lh + u.lh * 0.5) * z;
          const f = findLine(u.el, yView); if (!f) { ok = false; break; }
          const lineTop = nat(f.top) - Math.max(0, (u.lh - (f.bottom - f.top) / z) / 2);
          const F = pageStart(kk + 1) - (lineTop + curShift);
          if (F <= 0 || F > stride) { ok = false; break; }
          ops.push({ type: 'float', el: u.el, v: F, node: f.node, off: f.off }); curShift += F; kk++; first = false;
        }
        if (ok && !first) { shift = curShift; lastBottom = u.bottom + shift; forceNext = !!u.el.querySelector('.pbk'); continue; }
        // roll back any float ops for this unit and move whole
        while (ops.length && ops[ops.length - 1].el === u.el && ops[ops.length - 1].type === 'float') ops.pop();
        target = moveNext();
      } else target = moveNext();
    } else if (keepNext(u.el) && ui + 1 < units.length) {
      const nx = units[ui + 1]; const need = Math.min(nx.bottom - nx.top, nx.lh * 2.2); if (effBot + need + 8 > pageEnd(k) + 0.5) target = moveNext();
    }
    if (target !== null) {
      const d = target - effTop;
      if (u.kind === 'tr') ops.push({ type: 'row', el: u.el, v: d, cols: (u.el.closest('table') as HTMLTableElement)?.rows[0]?.cells.length || 1 });
      else ops.push({ type: 'margin', el: u.el, v: target - (u.prevBottom + shift) });
      shift += d;
    }
    lastBottom = u.bottom + shift; forceNext = !!u.el.querySelector('.pbk');
    if (u.el.classList.contains('pbp') || u.el.querySelector('.pbk')) forceNext = true;
  }
  const total = Math.max(1, Math.floor(Math.max(0, lastBottom - 1) / stride) + 1 + (forceNext && units.length ? 1 : 0));
  return { ops, pages: units.length ? total : 1 };
}
function applyOps(ops: Op[]) {
  for (let i = ops.length - 1; i >= 0; i--) {
    const o = ops[i];
    if (o.type === 'margin') { o.el.setAttribute('data-pg', '1'); o.el.style.setProperty('--pgm', Math.max(0, o.v) + 'px'); }
    else if (o.type === 'row') { const tr = document.createElement('tr'); tr.className = 'pgbreak'; tr.contentEditable = 'false'; const td = document.createElement('td'); td.colSpan = o.cols || 1; td.style.cssText = `height:${o.v}px;padding:0;border:0;background:transparent`; tr.appendChild(td); o.el.parentNode!.insertBefore(tr, o.el); }
    else if (o.type === 'float' && o.node && o.node.parentNode) { const sp = document.createElement('span'); sp.className = 'pgsp'; sp.contentEditable = 'false'; sp.style.cssText = `float:left;clear:left;width:100%;height:${o.v}px;pointer-events:none`; const n2 = o.off! > 0 ? o.node.splitText(o.off!) : o.node; n2.parentNode!.insertBefore(sp, n2); }
  }
}
function hfKey(p: SectionProps, kind: 'header' | 'footer', k: number, num: number): string { if (p.titlePg && k === 0) return `${kind}-first`; if (p.evenOdd && num % 2 === 0) return `${kind}-even`; return `${kind}-default`; }
export function fillFields(host: Element, vars: { PAGE: string; NUMPAGES: string; SECTIONPAGES: string }) {
  host.querySelectorAll('.fld').forEach((f) => {
    const w = ((f as HTMLElement).dataset.instr || '').trim().split(/\s+/)[0].toUpperCase();
    if (w === 'PAGE') f.textContent = vars.PAGE; else if (w === 'NUMPAGES') f.textContent = vars.NUMPAGES; else if (w === 'SECTIONPAGES') f.textContent = vars.SECTIONPAGES;
    else if (w === 'DATE') f.textContent = new Date().toLocaleDateString(); else if (w === 'TIME') f.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });
}
export interface PaginateOpts { gap: number; zoom: number; hfMode: boolean; hfSec: string; paginate: boolean }
export function layoutDocument(root: HTMLElement, o: PaginateOpts): LayoutInfo {
  const z = o.zoom; const secs = Array.from(root.querySelectorAll<HTMLElement>(':scope > .sec'));
  const counts: number[] = [];
  secs.forEach((sec) => {
    const p = readSec(sec);
    sec.style.width = p.w + 'px'; sec.style.padding = `${p.mt}px ${p.mr}px ${p.mb}px ${p.ml}px`; sec.style.marginBottom = o.gap + 'px';
    sec.style.columnCount = p.cols > 1 ? String(p.cols) : ''; sec.style.columnGap = p.cols > 1 ? p.colGap + 'px' : '';
    sec.style.minHeight = '';
  });
  secs.forEach((sec) => {
    const p = readSec(sec); clearSpacers(sec);
    if (!o.paginate || p.cols > 1) { const h = sec.scrollHeight - p.mt - p.mb; counts.push(Math.max(1, Math.ceil(h / (p.h - p.mt - p.mb)))); return; }
    const { ops, pages } = planSection(sec, p, o.gap, z); applyOps(ops); counts.push(pages);
  });
  const pages: PageInfo[] = []; let running = 0; const total = counts.reduce((a, b) => a + b, 0);
  secs.forEach((sec, si) => {
    const p = readSec(sec); const n = counts[si]; const base = p.pgStart > 0 ? p.pgStart - 1 : running;
    sec.style.minHeight = n * (p.h + o.gap) - o.gap + 'px';
    let box = sec.querySelector(':scope > .sheets') as HTMLElement | null;
    if (!box) { box = document.createElement('div'); box.className = 'sheets'; box.contentEditable = 'false'; sec.prepend(box); }
    while (box.children.length > n) box.lastElementChild!.remove();
    for (let k = 0; k < n; k++) {
      let sh = box.children[k] as HTMLElement | undefined;
      if (!sh) { sh = document.createElement('div'); sh.className = 'sheet'; box.appendChild(sh); }
      const num = base + k + 1; const label = numLabel(num, p.pgFmt);
      sh.style.cssText = `top:${k * (p.h + o.gap)}px;width:${p.w}px;height:${p.h}px;${p.bg ? `background:${p.bg};` : ''}`;
      sh.dataset.k = String(k); sh.dataset.sid = p.id;
      const wm = sec.dataset.wm; const pb = sec.dataset.pb;
      sh.style.outline = ''; if (pb) { const [c, w] = pb.split('|'); sh.style.boxShadow = `inset 0 0 0 ${w || 1}px ${c || '#000'}, 0 1px 4px rgba(0,0,0,.25)`; } else sh.style.boxShadow = '';
      let html = '';
      for (const kind of ['header', 'footer'] as const) {
        const key = hfKey(p, kind, k, num);
        const src = sec.querySelector(`:scope > .hf-src[data-hf="${key}"]`);
        const editing = o.hfMode && o.hfSec === p.id;
        const pos = kind === 'header' ? `top:${Math.max(12, p.mt / 2 - 8)}px` : `bottom:${Math.max(12, p.mb / 2 - 8)}px`;
        html += `<div class="hf ${kind}${editing ? ' editing' : ''}" data-key="${key}" data-k="${k}" ${editing ? 'contenteditable="true"' : 'contenteditable="false"'} style="left:${p.ml}px;width:${p.w - p.ml - p.mr}px;${pos}">${src ? src.innerHTML : ''}</div>`;
      }
      if (wm) html += `<div class="wm">${wm.replace(/</g, '&lt;')}</div>`;
      if (sh.dataset.sig !== html + o.hfMode + o.hfSec) {
        const focused = sh.querySelector('.hf:focus'); if (!focused) { sh.innerHTML = html; sh.dataset.sig = html + o.hfMode + o.hfSec; }
      }
      sh.querySelectorAll<HTMLElement>('.hf').forEach((h) => fillFields(h, { PAGE: label, NUMPAGES: String(total), SECTIONPAGES: String(n) }));
      pages.push({ sec, k, num, label, total, el: sh });
    }
    running = base + n;
  });
  return { pages, total, secPages: counts };
}
