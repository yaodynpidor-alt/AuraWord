import type { Doc, Para, Table } from './types';
import { effectivePara, px, styleOf } from './styles';
import { newPara, plen } from './doc';
import { type RenderOpts, paraHTML, tableHTML } from './render';

/* Pagination engine.
 *  - paragraphs are measured once in an off-screen DOM node (line starts + line tops);
 *  - measurements are cached per (paragraph object, width, track view, style sheet),
 *    so after an edit only the changed paragraph is re-measured;
 *  - the page loop then splits paragraphs between pages / columns line by line
 *    (widow & orphan control, keep-with-next, repeated table header rows). */

export interface Meas { h: number; starts: number[]; tops: number[] }
export interface TMeas { rowH: number[]; h: number }

export interface Frag {
  kind: 'p' | 't';
  para?: Para;
  table?: Table;
  from: number;
  to: number;
  first: boolean;
  last: boolean;
  h: number;
  r0: number;
  r1: number;
  header: boolean;
}

export interface Page { cols: Frag[][] }

export interface Layout {
  pages: Page[];
  pageOf: Map<string, number>;
  starts: Map<string, number[]>;
  pw: number;
  ph: number;
  mt: number;
  mb: number;
  ml: number;
  mr: number;
  colW: number;
  gap: number;
  cols: number;
  contentH: number;
  ms: number;
  measured: number;
}

let host: HTMLDivElement | null = null;
function measurer(width: number): HTMLDivElement {
  if (!host) {
    host = document.createElement('div');
    host.className = 'doc-measure';
    host.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none;';
    document.body.appendChild(host);
  }
  host.style.width = width + 'px';
  return host;
}

const stylesIds = new WeakMap<object, number>();
let styleSeq = 0;
const styleVer = (doc: Doc) => {
  let v = stylesIds.get(doc.styles);
  if (v === undefined) { v = ++styleSeq; stylesIds.set(doc.styles, v); }
  return v;
};

const pcache = new WeakMap<Para, Map<string, Meas>>();
const tcache = new WeakMap<Table, Map<string, TMeas>>();
let measuredCount = 0;

export function measurePara(doc: Doc, p: Para, width: number, o: RenderOpts): Meas {
  const key = `${Math.round(width * 10)}|${o.track}|${styleVer(doc)}|${p.runs.some((r) => r.f.fn) ? [...o.notes.values()].join() : ''}`;
  let m = pcache.get(p);
  if (!m) { m = new Map(); pcache.set(p, m); }
  const hit = m.get(key);
  if (hit) return hit;
  measuredCount++;
  const el = measurer(width);
  el.innerHTML = paraHTML(doc, p, o, 0, plen(p), true, true, false);
  const div = el.firstElementChild as HTMLElement;
  const base = div.getBoundingClientRect().top;
  const total = div.getBoundingClientRect().height;
  interface L { start: number; min: number; max: number }
  const lines: L[] = [];
  const piece = (off: number, top: number, bot: number) => {
    const cur = lines[lines.length - 1];
    const c = (top + bot) / 2;
    if (!cur || c >= cur.max - 1) lines.push({ start: off, min: top - base, max: bot - base });
    else { cur.min = Math.min(cur.min, top - base); cur.max = Math.max(cur.max, bot - base); }
  };
  const range = document.createRange();
  div.querySelectorAll<HTMLElement>('[data-s]').forEach((s) => {
    const off = Number(s.dataset.s);
    if (s.classList.contains('eop')) return;
    if (s.dataset.atom) {
      const r = s.getBoundingClientRect();
      piece(off, r.top, r.bottom);
      return;
    }
    const tn = s.firstChild;
    if (!tn || tn.nodeType !== 3) return;
    range.selectNodeContents(s);
    const rects = range.getClientRects();
    if (rects.length === 1) { piece(off, rects[0].top, rects[0].bottom); return; }
    const len = (tn as Text).length;
    piece(off, rects[0].top, rects[0].bottom);
    let cur = 0;
    for (let li = 1; li < rects.length; li++) {
      const L = lines[lines.length - 1];
      let lo = cur + 1, hi = len - 1, ans = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        range.setStart(tn, mid);
        range.setEnd(tn, mid + 1);
        const rr = range.getClientRects();
        if (rr.length && (rr[0].top + rr[0].bottom) / 2 - base >= L.max - 1) { ans = mid; hi = mid - 1; } else lo = mid + 1;
      }
      if (ans < 0) break;
      piece(off + ans, rects[li].top, rects[li].bottom);
      cur = ans;
    }
  });
  if (!lines.length) lines.push({ start: 0, min: 0, max: total });
  const starts = lines.map((l) => l.start);
  starts[0] = 0;
  const tops = lines.map((l, i) => {
    if (i === 0) return 0;
    return (lines[i - 1].max + l.min) / 2;
  });
  for (let i = 1; i < tops.length; i++) if (tops[i] <= tops[i - 1]) tops[i] = tops[i - 1] + 1;
  const res = { h: total, starts, tops };
  m.set(key, res);
  el.innerHTML = '';
  return res;
}

export function measureTable(doc: Doc, t: Table, width: number, o: RenderOpts): TMeas {
  const key = `${Math.round(width * 10)}|${o.track}|${styleVer(doc)}`;
  let m = tcache.get(t);
  if (!m) { m = new Map(); tcache.set(t, m); }
  const hit = m.get(key);
  if (hit) return hit;
  measuredCount++;
  const el = measurer(width);
  el.innerHTML = tableHTML(doc, t, o, width);
  const rowH = [...el.querySelectorAll('tr')].map((tr) => tr.getBoundingClientRect().height);
  const res = { rowH, h: rowH.reduce((s, h) => s + h, 0) };
  m.set(key, res);
  el.innerHTML = '';
  return res;
}

const noteParas = new Map<string, Para>();
function notesBlocks(doc: Doc, nums: Map<string, string>): Para[] {
  if (!nums.size) return [];
  const out: Para[] = [];
  const mk = (id: string, text: string, style: string, runs: Para['runs']) => {
    const k = id + '|' + text + '|' + style;
    let p = noteParas.get(k);
    if (!p) { p = newPara({ id, style, runs }); noteParas.set(k, p); if (noteParas.size > 2000) noteParas.clear(); }
    return p;
  };
  for (const kind of ['fn', 'en'] as const) {
    const list = doc.notes.filter((n) => n.kind === kind && nums.has(n.id)).sort((a, b) => Number(nums.get(a.id)) - Number(nums.get(b.id)));
    if (!list.length) continue;
    out.push(mk(`note:h:${kind}`, kind, 'TOCHeading', [{ text: kind === 'fn' ? 'Сноски' : 'Концевые сноски', f: {} }]));
    for (const n of list) {
      out.push(mk(`note:${n.id}`, `${nums.get(n.id)} ${n.text}`, 'NoteText', [{ text: `${nums.get(n.id)} `, f: { sup: true } }, { text: n.text, f: {} }]));
    }
  }
  return out;
}

export function computeLayout(doc: Doc, o: RenderOpts, opts: { showNotes?: boolean; continuous?: boolean } = {}): Layout {
  const showNotes = opts.showNotes ?? true;
  const continuous = !!opts.continuous;
  const t0 = performance.now();
  measuredCount = 0;
  const pg = doc.page;
  const pw = px(pg.w), ph = px(pg.h);
  const mt = px(pg.mt), mb = px(pg.mb), ml = px(pg.ml), mr = px(pg.mr);
  const cols = Math.max(1, Math.min(4, pg.cols));
  const gap = 48;
  const cw = Math.max(50, pw - ml - mr);
  const colW = (cw - gap * (cols - 1)) / cols;
  const H = continuous ? 1e9 : Math.max(50, ph - mt - mb);

  const pages: Page[] = [];
  let ci = 0, y = 0;
  const newPage = () => { pages.push({ cols: Array.from({ length: cols }, () => []) }); ci = 0; y = 0; };
  const newCol = () => { ci++; y = 0; if (ci >= cols) newPage(); };
  newPage();

  const pageOf = new Map<string, number>();
  const starts = new Map<string, number[]>();
  const blocks = [...doc.blocks, ...(showNotes ? notesBlocks(doc, o.notes) : [])];

  const firstChunk = (b: (typeof blocks)[number]): number => {
    if (b.t === 'tbl') return measureTable(doc, b, colW, o).rowH[0] ?? 0;
    const e = effectivePara(doc, b);
    const m = measurePara(doc, b, colW, o);
    const k = Math.min(2, m.starts.length);
    return px(e.before) + (k >= m.starts.length ? m.h : m.tops[k]);
  };

  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    if (b.t === 'p') {
      const e = effectivePara(doc, b);
      const before = px(e.before), after = px(e.after);
      if (!continuous && b.breakBefore && !(ci === 0 && y === 0)) newPage();
      const m = measurePara(doc, b, colW, o);
      if (!b.id.startsWith('note:')) starts.set(b.id, m.starts);
      const n = m.starts.length;
      const lineTop = (i: number) => (i < n ? m.tops[i] : m.h);
      const len = plen(b);
      const keep = styleOf(doc, b.style).keepNext && bi + 1 < blocks.length;
      if (keep && y > 0) {
        const need = before + m.h + firstChunk(blocks[bi + 1]);
        if (need > H - y) newCol();
      }
      let s = 0;
      while (s < n) {
        const first = s === 0;
        const top = first ? before : 0;
        const avail = H - y;
        const rem = n - s;
        let k = 0;
        while (k < rem && top + lineTop(s + k + 1) - lineTop(s) <= avail + 0.5) k++;
        if (k < rem) {
          if (rem - k === 1) k -= 1; // widow control
          if (first && k < 2) k = 0; // orphan control
          if (!first && k < 1) k = 0;
        }
        if (k <= 0) {
          if (y > 0) { newCol(); continue; }
          k = 1;
        }
        const end = s + k >= n;
        const h = top + lineTop(s + k) - lineTop(s) + (end ? after : 0);
        if (first) pageOf.set(b.id, pages.length);
        pages[pages.length - 1].cols[ci].push({
          kind: 'p', para: b, from: m.starts[s], to: end ? len : m.starts[s + k], first, last: end, h, r0: 0, r1: 0, header: false,
        });
        y += h;
        s += k;
        if (!end) newCol();
      }
    } else {
      const tm = measureTable(doc, b, colW, o);
      const hasHead = !!b.rows[0]?.header;
      let r = 0;
      pageOf.set(b.rows[0]?.cells[0]?.paras[0]?.id ?? b.id, pages.length);
      while (r < b.rows.length) {
        const head = hasHead && r > 0 ? tm.rowH[0] : 0;
        let sum = head;
        let r1 = r;
        while (r1 < b.rows.length && sum + tm.rowH[r1] <= H - y + 0.5) { sum += tm.rowH[r1]; r1++; }
        if (r1 === r) {
          if (y > 0) { newCol(); continue; }
          sum = head + tm.rowH[r];
          r1 = r + 1;
        }
        pages[pages.length - 1].cols[ci].push({ kind: 't', table: b, from: 0, to: 0, first: r === 0, last: r1 >= b.rows.length, h: sum, r0: r, r1, header: head > 0 });
        y += sum;
        r = r1;
        if (r < b.rows.length) newCol();
      }
    }
  }
  const usedH = continuous ? mt + mb + y : ph;
  return {
    pages, pageOf, starts, pw, ph: usedH, mt, mb, ml, mr, colW, gap, cols, contentH: continuous ? y : H,
    ms: performance.now() - t0, measured: measuredCount,
  };
}

export function colHTML(doc: Doc, frags: Frag[], o: RenderOpts, colW: number): string {
  let html = '';
  for (const f of frags) {
    if (f.kind === 'p') {
      const p = f.para!;
      html += paraHTML(doc, p, o, f.from, f.to, f.first, f.last, true, o.numbering.get(p.id));
    } else {
      html += tableHTML(doc, f.table!, o, colW, f.r0, f.r1, f.header);
    }
  }
  return html;
}
