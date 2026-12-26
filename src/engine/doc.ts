import {
  type Block, type Cell, type Doc, type Para, type Pos, type Row, type Run, type RunFmt, type Sel, type Table, type TrackMark,
  FN_CHAR, IMG_CHAR,
} from './types';
import { DEFAULT_STYLES, defaultPage } from './styles';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);

export function newPara(p: Partial<Para> = {}): Para {
  return { t: 'p', id: uid(), style: 'Normal', runs: [{ text: '', f: {} }], ...p };
}

export function newDoc(): Doc {
  const now = Date.now();
  return {
    blocks: [newPara()],
    page: defaultPage(),
    header: { text: '', align: 'left' },
    footer: { text: '', align: 'center' },
    styles: { ...DEFAULT_STYLES },
    comments: [],
    notes: [],
    sources: [],
    props: { title: '', author: 'Пользователь', created: now, modified: now },
  };
}

/* ------------------------------------------------------------------ runs */

export const ptext = (p: Para) => p.runs.map((r) => r.text).join('');
export const plen = (p: Para) => p.runs.reduce((n, r) => n + r.text.length, 0);
export const isAtom = (r: Run) => !!(r.f.img || r.f.fn);

export function fkey(f: RunFmt): string {
  return [
    f.b ? 1 : 0, f.i ? 1 : 0, f.u ? 1 : 0, f.s ? 1 : 0, f.sub ? 1 : 0, f.sup ? 1 : 0, f.caps ? 1 : 0,
    f.font ?? '', f.size ?? '', f.color ?? '', f.hl ?? '', f.link ?? '', f.cm ?? '', f.bm ?? '',
    f.tc ? `${f.tc.k}${f.tc.a}${f.tc.d}` : '',
  ].join('|');
}

export function cleanFmt(f: RunFmt): RunFmt {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== false && v !== '') o[k] = v;
  return o as RunFmt;
}

export function normRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (r.text === '') continue;
    const last = out[out.length - 1];
    if (last && !isAtom(r) && !isAtom(last) && fkey(last.f) === fkey(r.f)) {
      out[out.length - 1] = { text: last.text + r.text, f: last.f };
    } else out.push(r);
  }
  if (!out.length) {
    const keep = runs[0]?.f ?? {};
    out.push({ text: '', f: isAtom({ text: '', f: keep }) ? {} : keep });
  }
  return out;
}

export function sliceRuns(runs: Run[], a: number, b: number): Run[] {
  const out: Run[] = [];
  let pos = 0;
  for (const r of runs) {
    const s = pos;
    const e = pos + r.text.length;
    pos = e;
    if (e <= a || s >= b) continue;
    const from = Math.max(a, s) - s;
    const to = Math.min(b, e) - s;
    out.push({ text: r.text.slice(from, to), f: r.f });
  }
  return out;
}

export function insertRuns(runs: Run[], off: number, ins: Run[]): Run[] {
  const left = sliceRuns(runs, 0, off);
  const right = sliceRuns(runs, off, Infinity);
  return normRuns([...left, ...ins, ...right]);
}

/** Formatting inherited by newly typed text at an offset. */
export function fmtAt(runs: Run[], off: number): RunFmt {
  let pos = 0;
  let found: Run | undefined;
  for (const r of runs) {
    const e = pos + r.text.length;
    if (off > pos && off <= e && r.text.length) { found = r; break; }
    pos = e;
  }
  if (!found) found = runs.find((r) => r.text.length) ?? runs[0];
  const { link, cm, tc, img, fn, bm, ...rest } = found?.f ?? {};
  void link; void cm; void tc; void img; void fn; void bm;
  return rest;
}

export function runsAt(p: Para, off: number): RunFmt {
  // formatting of the character right after offset (for toolbar state)
  let pos = 0;
  for (const r of p.runs) {
    const e = pos + r.text.length;
    if (off < e && off >= pos) return r.f;
    pos = e;
  }
  return p.runs[p.runs.length - 1]?.f ?? {};
}

export function mapRange(runs: Run[], a: number, b: number, fn: (f: RunFmt) => RunFmt): Run[] {
  const left = sliceRuns(runs, 0, a);
  const mid = sliceRuns(runs, a, b).map((r) => ({ text: r.text, f: cleanFmt(fn(r.f)) }));
  const right = sliceRuns(runs, b, Infinity);
  return normRuns([...left, ...mid, ...right]);
}

/* --------------------------------------------------------------- indexing */

export interface Loc {
  k: 'top' | 'cell';
  i: number;
  r?: number;
  c?: number;
  j?: number;
}
export interface PInfo { p: Para; loc: Loc; n: number }
export interface PIndex { order: Para[]; byId: Map<string, PInfo> }

const idxCache = new WeakMap<Doc, PIndex>();

export function indexDoc(doc: Doc): PIndex {
  const hit = idxCache.get(doc);
  if (hit) return hit;
  const order: Para[] = [];
  const byId = new Map<string, PInfo>();
  const add = (p: Para, loc: Loc) => {
    byId.set(p.id, { p, loc, n: order.length });
    order.push(p);
  };
  doc.blocks.forEach((b, i) => {
    if (b.t === 'p') add(b, { k: 'top', i });
    else b.rows.forEach((row, r) => row.cells.forEach((cell, c) => cell.paras.forEach((p, j) => add(p, { k: 'cell', i, r, c, j }))));
  });
  const ix = { order, byId };
  idxCache.set(doc, ix);
  return ix;
}

export type MapFn = (p: Para, info: PInfo) => Para | Para[] | null | undefined;

/** Structural-sharing transform of paragraphs (top level and table cells). */
export function mapParas(doc: Doc, fn: MapFn): Doc {
  const ix = indexDoc(doc);
  let changed = false;
  const blocks: Block[] = [];
  for (const b of doc.blocks) {
    if (b.t === 'p') {
      const r = fn(b, ix.byId.get(b.id)!);
      if (r === undefined) blocks.push(b);
      else {
        changed = true;
        if (r === null) continue;
        if (Array.isArray(r)) blocks.push(...r);
        else blocks.push(r);
      }
    } else {
      let tchanged = false;
      const rows = b.rows.map((row) => {
        let rchanged = false;
        const cells = row.cells.map((cell) => {
          let cchanged = false;
          const paras: Para[] = [];
          for (const p of cell.paras) {
            const r = fn(p, ix.byId.get(p.id)!);
            if (r === undefined) paras.push(p);
            else {
              cchanged = true;
              if (r === null) continue;
              if (Array.isArray(r)) paras.push(...r);
              else paras.push(r);
            }
          }
          if (!cchanged) return cell;
          rchanged = true;
          return { ...cell, paras: paras.length ? paras : [newPara()] };
        });
        if (!rchanged) return row;
        tchanged = true;
        return { ...row, cells };
      });
      if (tchanged) { changed = true; blocks.push({ ...b, rows }); } else blocks.push(b);
    }
  }
  if (!changed) return doc;
  if (!blocks.length || blocks[blocks.length - 1].t === 'tbl') blocks.push(newPara());
  return { ...doc, blocks };
}

export function updateDoc(doc: Doc, patch: Partial<Doc>): Doc {
  return { ...doc, ...patch };
}

export function findPara(doc: Doc, id: string): Para | undefined {
  return indexDoc(doc).byId.get(id)?.p;
}

export const posEq = (a: Pos, b: Pos) => a.pid === b.pid && a.off === b.off;

export function cmpPos(doc: Doc, a: Pos, b: Pos): number {
  if (a.pid === b.pid) return a.off - b.off;
  const ix = indexDoc(doc);
  return (ix.byId.get(a.pid)?.n ?? 0) - (ix.byId.get(b.pid)?.n ?? 0);
}

export function ordered(doc: Doc, sel: Sel): { a: Pos; b: Pos; collapsed: boolean } {
  const c = cmpPos(doc, sel.anchor, sel.focus);
  const collapsed = c === 0;
  return c <= 0 ? { a: sel.anchor, b: sel.focus, collapsed } : { a: sel.focus, b: sel.anchor, collapsed };
}

export function parasInRange(doc: Doc, a: Pos, b: Pos): Para[] {
  const ix = indexDoc(doc);
  const ia = ix.byId.get(a.pid);
  const ib = ix.byId.get(b.pid);
  if (!ia || !ib) return [];
  return ix.order.slice(ia.n, ib.n + 1);
}

export function clampPos(doc: Doc, pos: Pos): Pos {
  const p = findPara(doc, pos.pid);
  if (!p) {
    const first = indexDoc(doc).order[0];
    return { pid: first.id, off: 0 };
  }
  return { pid: pos.pid, off: Math.max(0, Math.min(pos.off, plen(p))) };
}

export function docStart(doc: Doc): Pos {
  return { pid: indexDoc(doc).order[0].id, off: 0 };
}
export function docEnd(doc: Doc): Pos {
  const o = indexDoc(doc).order;
  const last = o[o.length - 1];
  return { pid: last.id, off: plen(last) };
}

/* ---------------------------------------------------------------- deletion */

function markDeleted(runs: Run[], a: number, b: number, track: TrackMark): Run[] {
  const left = sliceRuns(runs, 0, a);
  const right = sliceRuns(runs, b, Infinity);
  const mid: Run[] = [];
  for (const r of sliceRuns(runs, a, b)) {
    if (r.f.tc?.k === 'del') mid.push(r);
    else if (r.f.tc?.k === 'ins' && r.f.tc.a === track.a) continue; // own insertion: really remove
    else mid.push({ text: r.text, f: { ...r.f, tc: { ...track, k: 'del' } } });
  }
  return normRuns([...left, ...mid, ...right]);
}

function cutRuns(runs: Run[], a: number, b: number, track?: TrackMark): Run[] {
  if (track) return markDeleted(runs, a, b, track);
  return normRuns([...sliceRuns(runs, 0, a), ...sliceRuns(runs, b, Infinity)]);
}

export function deleteRange(doc: Doc, a: Pos, b: Pos, track?: TrackMark): { doc: Doc; pos: Pos } {
  const ix = indexDoc(doc);
  const ia = ix.byId.get(a.pid);
  const ib = ix.byId.get(b.pid);
  if (!ia || !ib) return { doc, pos: a };
  if (a.pid === b.pid) {
    if (a.off === b.off) return { doc, pos: a };
    const d = mapParas(doc, (p) => (p.id === a.pid ? { ...p, runs: cutRuns(p.runs, a.off, b.off, track) } : undefined));
    return { doc: d, pos: track ? b : a };
  }
  const ids = new Set(ix.order.slice(ia.n, ib.n + 1).map((p) => p.id));
  if (track) {
    const d = mapParas(doc, (p) => {
      if (!ids.has(p.id)) return undefined;
      const from = p.id === a.pid ? a.off : 0;
      const to = p.id === b.pid ? b.off : plen(p);
      return { ...p, runs: markDeleted(p.runs, from, to, track) };
    });
    return { doc: d, pos: b };
  }
  const pa = ia.p;
  const pb = ib.p;
  if (ia.loc.k === 'top' && ib.loc.k === 'top') {
    const merged: Para = { ...pa, runs: normRuns([...sliceRuns(pa.runs, 0, a.off), ...sliceRuns(pb.runs, b.off, Infinity)]) };
    const blocks = doc.blocks.slice();
    blocks.splice(ia.loc.i, ib.loc.i - ia.loc.i + 1, merged);
    return { doc: { ...doc, blocks }, pos: a };
  }
  const sameCell = ia.loc.k === 'cell' && ib.loc.k === 'cell' && ia.loc.i === ib.loc.i && ia.loc.r === ib.loc.r && ia.loc.c === ib.loc.c;
  if (sameCell) {
    const merged: Para = { ...pa, runs: normRuns([...sliceRuns(pa.runs, 0, a.off), ...sliceRuns(pb.runs, b.off, Infinity)]) };
    const d = mapParas(doc, (p) => (p.id === pa.id ? merged : ids.has(p.id) ? null : undefined));
    return { doc: d, pos: a };
  }
  // range crosses table boundaries: clear text without merging containers
  const d = mapParas(doc, (p) => {
    if (!ids.has(p.id)) return undefined;
    if (p.id === a.pid) return { ...p, runs: cutRuns(p.runs, a.off, plen(p)) };
    if (p.id === b.pid) return { ...p, runs: cutRuns(p.runs, 0, b.off) };
    return { ...p, runs: [{ text: '', f: {} }] };
  });
  return { doc: d, pos: a };
}

export function selectionText(doc: Doc, sel: Sel, sep = '\n'): string {
  const { a, b, collapsed } = ordered(doc, sel);
  if (collapsed) return '';
  return parasInRange(doc, a, b)
    .map((p) => {
      const from = p.id === a.pid ? a.off : 0;
      const to = p.id === b.pid ? b.off : plen(p);
      return ptext(p).slice(from, to).split(IMG_CHAR).join('').split(FN_CHAR).join('');
    })
    .join(sep);
}

/* --------------------------------------------------------------- insertion */

export function insertText(doc: Doc, pos: Pos, text: string, f: RunFmt): { doc: Doc; pos: Pos } {
  if (!text) return { doc, pos };
  const d = mapParas(doc, (p) => (p.id === pos.pid ? { ...p, runs: insertRuns(p.runs, pos.off, [{ text, f }]) } : undefined));
  return { doc: d, pos: { pid: pos.pid, off: pos.off + text.length } };
}

export function insertAtom(doc: Doc, pos: Pos, f: RunFmt): { doc: Doc; pos: Pos } {
  const text = f.img ? IMG_CHAR : FN_CHAR;
  return insertText(doc, pos, text, f);
}

export function splitPara(doc: Doc, pos: Pos): { doc: Doc; pos: Pos } {
  const p0 = findPara(doc, pos.pid);
  if (!p0) return { doc, pos };
  const len = plen(p0);
  // Enter on an empty list item exits the list
  if (p0.list && len === 0) {
    const d = mapParas(doc, (p) => (p.id === p0.id ? { ...p, list: undefined, ind: undefined } : undefined));
    return { doc: d, pos };
  }
  const id = uid();
  const d = mapParas(doc, (p) => {
    if (p.id !== pos.pid) return undefined;
    const atEnd = pos.off >= len;
    const left: Para = { ...p, runs: normRuns(sliceRuns(p.runs, 0, pos.off)) };
    const rfmt = fmtAt(p.runs, pos.off);
    const rightRuns = atEnd ? [{ text: '', f: rfmt }] : normRuns(sliceRuns(p.runs, pos.off, Infinity));
    const heading = (doc.styles[p.style]?.outline ?? 0) > 0 || p.style === 'Title' || p.style === 'Subtitle';
    const right: Para = {
      ...p, id, runs: rightRuns, breakBefore: false, toc: false, bib: false,
      style: atEnd && heading ? 'Normal' : p.style,
      ...(atEnd && heading ? { align: undefined } : {}),
    };
    return [left, right];
  });
  return { doc: d, pos: { pid: id, off: 0 } };
}

export interface Frag { paras: { style?: string; runs: Run[]; align?: Para['align']; list?: Para['list']; ind?: Para['ind']; sp?: Para['sp'] }[] }

export function extractFragment(doc: Doc, sel: Sel): Frag {
  const { a, b, collapsed } = ordered(doc, sel);
  if (collapsed) return { paras: [] };
  return {
    paras: parasInRange(doc, a, b).map((p) => {
      const from = p.id === a.pid ? a.off : 0;
      const to = p.id === b.pid ? b.off : plen(p);
      return { style: p.style, runs: sliceRuns(p.runs, from, to), align: p.align, list: p.list, ind: p.ind, sp: p.sp };
    }),
  };
}

export function insertFragment(doc: Doc, pos: Pos, frag: Frag): { doc: Doc; pos: Pos } {
  const ps = frag.paras;
  if (!ps.length) return { doc, pos };
  if (ps.length === 1) {
    const d = mapParas(doc, (p) => (p.id === pos.pid ? { ...p, runs: insertRuns(p.runs, pos.off, ps[0].runs) } : undefined));
    const n = ps[0].runs.reduce((s, r) => s + r.text.length, 0);
    return { doc: d, pos: { pid: pos.pid, off: pos.off + n } };
  }
  const lastId = uid();
  const lastLen = ps[ps.length - 1].runs.reduce((s, r) => s + r.text.length, 0);
  const d = mapParas(doc, (p) => {
    if (p.id !== pos.pid) return undefined;
    const head = sliceRuns(p.runs, 0, pos.off);
    const tail = sliceRuns(p.runs, pos.off, Infinity);
    const out: Para[] = [];
    out.push({ ...p, runs: normRuns([...head, ...ps[0].runs]) });
    for (let i = 1; i < ps.length - 1; i++) out.push(newPara({ style: ps[i].style ?? 'Normal', runs: normRuns(ps[i].runs), align: ps[i].align, list: ps[i].list, ind: ps[i].ind, sp: ps[i].sp }));
    const lp = ps[ps.length - 1];
    out.push({ ...p, id: lastId, breakBefore: false, style: lp.style ?? p.style, align: lp.align ?? p.align, list: lp.list ?? p.list, runs: normRuns([...lp.runs, ...tail]) });
    return out;
  });
  return { doc: d, pos: { pid: lastId, off: lastLen } };
}

export function plainFrag(text: string, f: RunFmt): Frag {
  return { paras: text.replace(/\r\n?/g, '\n').split('\n').map((line) => ({ runs: [{ text: line, f }] })) };
}

/* -------------------------------------------------------------- formatting */

export function applyChar(doc: Doc, sel: Sel, fn: (f: RunFmt) => RunFmt): Doc {
  const { a, b, collapsed } = ordered(doc, sel);
  if (collapsed) return doc;
  const ids = new Set(parasInRange(doc, a, b).map((p) => p.id));
  return mapParas(doc, (p) => {
    if (!ids.has(p.id)) return undefined;
    const from = p.id === a.pid ? a.off : 0;
    const to = p.id === b.pid ? b.off : plen(p);
    if (from >= to) return undefined;
    return { ...p, runs: mapRange(p.runs, from, to, fn) };
  });
}

export function selectionAll(doc: Doc, sel: Sel, pred: (r: Run, p: Para) => boolean): boolean {
  const { a, b } = ordered(doc, sel);
  let any = false;
  for (const p of parasInRange(doc, a, b)) {
    const from = p.id === a.pid ? a.off : 0;
    const to = p.id === b.pid ? b.off : plen(p);
    for (const r of sliceRuns(p.runs, from, to)) {
      any = true;
      if (!pred(r, p)) return false;
    }
  }
  return any;
}

export function applyPara(doc: Doc, sel: Sel, fn: (p: Para) => Para): Doc {
  const { a, b } = ordered(doc, sel);
  const ids = new Set(parasInRange(doc, a, b).map((p) => p.id));
  return mapParas(doc, (p) => (ids.has(p.id) ? fn(p) : undefined));
}

export function selectedParas(doc: Doc, sel: Sel): Para[] {
  const { a, b } = ordered(doc, sel);
  return parasInRange(doc, a, b);
}

/* ------------------------------------------------------------------ tables */

export function makeTable(rows: number, cols: number): Table {
  const mk = (): Cell => ({ id: uid(), paras: [newPara({ style: 'NoSpacing' })] });
  return {
    t: 'tbl', id: uid(), borders: true,
    colW: Array.from({ length: cols }, () => 1 / cols),
    rows: Array.from({ length: rows }, () => ({ cells: Array.from({ length: cols }, mk) })),
  };
}

export function insertBlockAt(doc: Doc, pos: Pos, block: Block): { doc: Doc; pos: Pos } {
  const info = indexDoc(doc).byId.get(pos.pid);
  if (!info) return { doc, pos };
  const p = info.p;
  const blocks = doc.blocks.slice();
  let i = info.loc.i;
  if (info.loc.k === 'cell') i = info.loc.i;
  if (info.loc.k === 'top') {
    const len = plen(p);
    if (len === 0) {
      blocks.splice(i, 0, block);
    } else if (pos.off >= len) {
      blocks.splice(i + 1, 0, block);
    } else if (pos.off === 0) {
      blocks.splice(i, 0, block);
    } else {
      const left: Para = { ...p, runs: normRuns(sliceRuns(p.runs, 0, pos.off)) };
      const right: Para = { ...p, id: uid(), runs: normRuns(sliceRuns(p.runs, pos.off, Infinity)), breakBefore: false };
      blocks.splice(i, 1, left, block, right);
    }
  } else {
    blocks.splice(i + 1, 0, block);
  }
  if (blocks[blocks.length - 1].t === 'tbl') blocks.push(newPara());
  const nd = { ...doc, blocks };
  let np = pos;
  if (block.t === 'tbl') np = { pid: block.rows[0].cells[0].paras[0].id, off: 0 };
  return { doc: nd, pos: np };
}

export function insertPageBreak(doc: Doc, pos: Pos): { doc: Doc; pos: Pos } {
  const r = splitPara(doc, pos);
  const d = mapParas(r.doc, (p) => (p.id === r.pos.pid ? { ...p, breakBefore: true } : undefined));
  return { doc: d, pos: r.pos };
}

export function gridIndex(row: Row, c: number): number {
  let g = 0;
  for (let k = 0; k < c; k++) g += row.cells[k].span ?? 1;
  return g;
}

export function cellOf(doc: Doc, pid: string): { table: Table; ti: number; r: number; c: number } | null {
  const info = indexDoc(doc).byId.get(pid);
  if (!info || info.loc.k !== 'cell') return null;
  const table = doc.blocks[info.loc.i] as Table;
  return { table, ti: info.loc.i, r: info.loc.r!, c: info.loc.c! };
}

export function editTable(doc: Doc, ti: number, fn: (t: Table) => Table | null): Doc {
  const blocks = doc.blocks.slice();
  const t = blocks[ti] as Table;
  const nt = fn(t);
  if (nt === null) {
    blocks.splice(ti, 1);
    if (!blocks.length || blocks[blocks.length - 1].t === 'tbl') blocks.push(newPara());
  } else blocks[ti] = nt;
  return { ...doc, blocks };
}

export const emptyCell = (): Cell => ({ id: uid(), paras: [newPara({ style: 'NoSpacing' })] });

export function tableInsertRow(t: Table, r: number, below: boolean): Table {
  const src = t.rows[r];
  const row: Row = { cells: src.cells.map((c) => ({ ...emptyCell(), span: c.span, shade: undefined })) };
  const rows = t.rows.slice();
  rows.splice(below ? r + 1 : r, 0, row);
  return { ...t, rows };
}

export function tableDeleteRow(t: Table, r: number): Table | null {
  if (t.rows.length <= 1) return null;
  const rows = t.rows.slice();
  rows.splice(r, 1);
  return { ...t, rows };
}

export function tableInsertCol(t: Table, g: number, after: boolean): Table {
  const n = t.colW.length;
  const at = after ? g + 1 : g;
  const nw = 1 / (n + 1);
  const colW = t.colW.map((w) => w * (1 - nw));
  colW.splice(at, 0, nw);
  const rows = t.rows.map((row) => {
    const cells: Cell[] = [];
    let gi = 0;
    let inserted = false;
    for (const c of row.cells) {
      const span = c.span ?? 1;
      if (!inserted && gi === at) { cells.push(emptyCell()); inserted = true; }
      if (!inserted && at > gi && at < gi + span) { cells.push({ ...c, span: span + 1 }); inserted = true; gi += span; continue; }
      cells.push(c);
      gi += span;
    }
    if (!inserted) cells.push(emptyCell());
    return { ...row, cells };
  });
  return { ...t, colW, rows };
}

export function tableDeleteCol(t: Table, g: number): Table | null {
  if (t.colW.length <= 1) return null;
  const colW = t.colW.slice();
  const removed = colW.splice(g, 1)[0];
  const total = colW.reduce((s, w) => s + w, 0) || 1;
  const scaled = colW.map((w) => w / total);
  void removed;
  const rows = t.rows.map((row) => {
    const cells: Cell[] = [];
    let gi = 0;
    for (const c of row.cells) {
      const span = c.span ?? 1;
      if (g >= gi && g < gi + span) {
        if (span > 1) cells.push({ ...c, span: span - 1 });
      } else cells.push(c);
      gi += span;
    }
    return { ...row, cells: cells.length ? cells : [emptyCell()] };
  });
  return { ...t, colW: scaled, rows };
}

export function tableMergeRight(t: Table, r: number, c: number): Table {
  const row = t.rows[r];
  if (c >= row.cells.length - 1) return t;
  const a = row.cells[c];
  const b = row.cells[c + 1];
  const merged: Cell = { ...a, span: (a.span ?? 1) + (b.span ?? 1), paras: [...a.paras, ...b.paras.filter((p) => plen(p) > 0)] };
  const cells = row.cells.slice();
  cells.splice(c, 2, merged);
  const rows = t.rows.slice();
  rows[r] = { ...row, cells };
  return { ...t, rows };
}

export function tableSplitCell(t: Table, r: number, c: number): Table {
  const row = t.rows[r];
  const a = row.cells[c];
  const span = a.span ?? 1;
  if (span > 1) {
    const cells = row.cells.slice();
    cells.splice(c, 1, { ...a, span: 1 }, { ...emptyCell(), span: span - 1 });
    const rows = t.rows.slice();
    rows[r] = { ...row, cells };
    return { ...t, rows };
  }
  // split a normal cell: add a column and give the new half to this row only
  const g = gridIndex(row, c);
  const t2 = tableInsertCol(t, g, true);
  // tableInsertCol inserted a cell in every row; merge the new cell back for the other rows
  const rows = t2.rows.map((rw, ri) => {
    if (ri === r) return rw;
    const idx = rw.cells.findIndex((_, k) => gridIndex(rw, k) === g + 1);
    if (idx < 1) return rw;
    const prev = rw.cells[idx - 1];
    const cells = rw.cells.slice();
    cells.splice(idx - 1, 2, { ...prev, span: (prev.span ?? 1) + 1 });
    return { ...rw, cells };
  });
  return { ...t2, rows };
}

export function tableDistribute(t: Table): Table {
  return { ...t, colW: t.colW.map(() => 1 / t.colW.length) };
}

/* ------------------------------------------------------------------- search */

export interface Match { pid: string; off: number; len: number }

export function findAll(doc: Doc, query: string, matchCase = false, whole = false): Match[] {
  if (!query) return [];
  const out: Match[] = [];
  const q = matchCase ? query : query.toLowerCase();
  const isW = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_]/u.test(ch);
  for (const p of indexDoc(doc).order) {
    const raw = ptext(p);
    const text = matchCase ? raw : raw.toLowerCase();
    let i = 0;
    while ((i = text.indexOf(q, i)) !== -1) {
      if (!whole || (!isW(raw[i - 1]) && !isW(raw[i + q.length]))) out.push({ pid: p.id, off: i, len: q.length });
      i += Math.max(1, q.length);
    }
  }
  return out;
}

export interface Stats { words: number; chars: number; charsNoSpace: number; paras: number; sentences: number }

export function docStats(doc: Doc): Stats {
  let words = 0, chars = 0, charsNoSpace = 0, sentences = 0;
  const order = indexDoc(doc).order;
  for (const p of order) {
    const t = ptext(p).split(IMG_CHAR).join('').split(FN_CHAR).join('');
    const w = t.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu);
    words += w ? w.length : 0;
    chars += t.length;
    charsNoSpace += t.replace(/\s/g, '').length;
    const s = t.match(/[.!?…]+(\s|$)/g);
    sentences += s ? s.length : w ? 1 : 0;
  }
  return { words, chars, charsNoSpace, paras: order.filter((p) => plen(p) > 0).length, sentences };
}

export function docToText(doc: Doc): string {
  return indexDoc(doc).order.map((p) => ptext(p).split(IMG_CHAR).join('').split(FN_CHAR).join('')).join('\n');
}

/* ---------------------------------------------------------- word boundaries */

export function wordLeft(text: string, off: number): number {
  let i = off;
  while (i > 0 && /\s/.test(text[i - 1])) i--;
  if (i > 0 && /[\p{L}\p{N}_]/u.test(text[i - 1])) while (i > 0 && /[\p{L}\p{N}_]/u.test(text[i - 1])) i--;
  else if (i > 0) i--;
  return i;
}

export function wordRight(text: string, off: number): number {
  let i = off;
  const n = text.length;
  if (i < n && /[\p{L}\p{N}_]/u.test(text[i])) while (i < n && /[\p{L}\p{N}_]/u.test(text[i])) i++;
  else if (i < n && !/\s/.test(text[i])) i++;
  while (i < n && /\s/.test(text[i])) i++;
  return i;
}

export function wordAt(text: string, off: number): [number, number] {
  const isW = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c);
  let a = off, b = off;
  if (!isW(text[off]) && isW(text[off - 1])) { a = off - 1; b = off - 1; }
  if (isW(text[a])) {
    while (a > 0 && isW(text[a - 1])) a--;
    b = a;
    while (b < text.length && isW(text[b])) b++;
    return [a, b];
  }
  return [off, Math.min(text.length, off + 1)];
}
