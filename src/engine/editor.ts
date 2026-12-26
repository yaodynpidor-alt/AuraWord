import {
  type Doc, type Para, type Pos, type RunFmt, type Sel, type Table, type PageSetup, type ImageData, type Align,
  type TrackMark,
} from './types';
import {
  type Frag, type Match, applyChar, applyPara, cellOf, cleanFmt, clampPos, deleteRange, docEnd, docStart, editTable, extractFragment,
  findAll, findPara, fmtAt, indexDoc, insertAtom, insertBlockAt, insertFragment, insertPageBreak, insertText, makeTable, mapParas,
  newPara, normRuns, ordered, parasInRange, plainFrag, plen, ptext, runsAt, selectedParas, selectionAll, sliceRuns, splitPara, uid,
  tableDeleteCol, tableDeleteRow, tableDistribute, tableInsertCol, tableInsertRow, tableMergeRight, tableSplitCell, wordLeft, wordRight,
  gridIndex,
} from './doc';
import { smartDataUrl, type SmartArtData } from './smartart';
import { DEFAULT_SIZE, FONT_SIZES, effectivePara, effectiveRun } from './styles';

export interface Snap { doc: Doc; sel: Sel }

function resized(im: ImageData, w: number, h: number): ImageData {
  const nw = Math.max(8, Math.round(w)), nh = Math.max(8, Math.round(h));
  return im.smart ? { ...im, w: nw, h: nh, src: smartDataUrl(im.smart, nw, nh) } : { ...im, w: nw, h: nh };
}

export class Editor {
  doc: Doc;
  sel: Sel;
  typing: RunFmt | null = null;
  past: Snap[] = [];
  future: Snap[] = [];
  version = 0;
  savedDoc: Doc;
  tracking = false;
  author = 'Пользователь';
  fileName = 'Document 1';
  fileHandle: unknown = null;
  painter: { f: RunFmt; p: Partial<Para> } | null = null;
  private lastGroup: string | null = null;
  private lastTime = 0;
  private listeners = new Set<() => void>();

  constructor(doc: Doc) {
    this.doc = doc;
    this.savedDoc = doc;
    this.sel = { anchor: docStart(doc), focus: docStart(doc) };
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getVersion = () => this.version;
  private emit() { this.version++; this.listeners.forEach((l) => l()); }

  get dirty() { return this.doc !== this.savedDoc; }
  markSaved() { this.savedDoc = this.doc; this.emit(); }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get track(): TrackMark | undefined { return this.tracking ? { k: 'ins', a: this.author, d: Date.now() } : undefined; }

  load(doc: Doc, name: string, handle: unknown = null) {
    this.doc = doc; this.savedDoc = doc; this.past = []; this.future = []; this.typing = null;
    this.sel = { anchor: docStart(doc), focus: docStart(doc) };
    this.fileName = name; this.fileHandle = handle; this.lastGroup = null;
    this.emit();
  }

  commit(doc: Doc, sel: Sel, group?: string) {
    if (doc === this.doc) { this.setSel(sel); return; }
    const now = Date.now();
    const joined = group && group === this.lastGroup && now - this.lastTime < 1500 && this.past.length;
    if (!joined) {
      this.past.push({ doc: this.doc, sel: this.sel });
      if (this.past.length > 300) this.past.shift();
    }
    this.lastGroup = group ?? null;
    this.lastTime = now;
    this.future = [];
    this.doc = { ...doc, props: { ...doc.props, modified: now } };
    this.sel = sel;
    this.typing = null;
    this.emit();
  }

  setSel(sel: Sel, keepTyping = false) {
    this.sel = sel;
    if (!keepTyping) this.typing = null;
    this.lastGroup = null;
    this.emit();
  }

  undo() {
    const s = this.past.pop();
    if (!s) return;
    this.future.push({ doc: this.doc, sel: this.sel });
    this.doc = s.doc; this.sel = this.fix(s.sel, s.doc); this.typing = null; this.lastGroup = null;
    this.emit();
  }
  redo() {
    const s = this.future.pop();
    if (!s) return;
    this.past.push({ doc: this.doc, sel: this.sel });
    this.doc = s.doc; this.sel = this.fix(s.sel, s.doc); this.typing = null; this.lastGroup = null;
    this.emit();
  }
  private fix(sel: Sel, doc: Doc): Sel { return { anchor: clampPos(doc, sel.anchor), focus: clampPos(doc, sel.focus) }; }

  get collapsed() { return ordered(this.doc, this.sel).collapsed; }
  caret(pos: Pos): Sel { return { anchor: pos, focus: pos }; }

  /* ----------------------------------------------------------- text input */

  /** Removes the current selection; returns the document and caret. */
  private clearSel(): { doc: Doc; pos: Pos } {
    const { a, b, collapsed } = ordered(this.doc, this.sel);
    if (collapsed) return { doc: this.doc, pos: this.sel.focus };
    return deleteRange(this.doc, a, b, this.track);
  }

  type(text: string, group = 'type') {
    if (!text) return;
    const { doc, pos } = this.clearSel();
    const p = findPara(doc, pos.pid);
    if (!p) return;
    const base = this.typing ?? fmtAt(p.runs, pos.off);
    const f: RunFmt = { ...base, ...(this.track ? { tc: this.track } : {}) };
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    let d = doc, ps = pos;
    lines.forEach((line, i) => {
      if (i > 0) { const r = splitPara(d, ps); d = r.doc; ps = r.pos; }
      const r = insertText(d, ps, line, f);
      d = r.doc; ps = r.pos;
    });
    this.commit(d, this.caret(ps), group);
    if (this.typing) this.typing = base;
  }

  enter() {
    const { doc, pos } = this.clearSel();
    const r = splitPara(doc, pos);
    this.commit(r.doc, this.caret(r.pos), 'enter');
  }

  softBreak() {
    const { doc, pos } = this.clearSel();
    const p = findPara(doc, pos.pid);
    if (!p) return;
    const r = insertText(doc, pos, '\n', this.typing ?? fmtAt(p.runs, pos.off));
    this.commit(r.doc, this.caret(r.pos), 'type');
  }

  backspace(word = false) {
    const { a, b, collapsed } = ordered(this.doc, this.sel);
    if (!collapsed) { const r = deleteRange(this.doc, a, b, this.track); this.commit(r.doc, this.caret(r.pos), 'del'); return; }
    const pos = this.sel.focus;
    const p = findPara(this.doc, pos.pid)!;
    if (pos.off > 0) {
      const t = ptext(p);
      let from = word ? wordLeft(t, pos.off) : pos.off - 1;
      if (!word && from > 0 && /[\uDC00-\uDFFF]/.test(t[from])) from--;
      const r = deleteRange(this.doc, { pid: pos.pid, off: from }, pos, this.track);
      this.commit(r.doc, this.caret(this.track ? { pid: pos.pid, off: from } : r.pos), 'del');
      return;
    }
    if (p.list) { this.commit(mapParas(this.doc, (x) => (x.id === p.id ? { ...x, list: undefined, ind: undefined } : undefined)), this.sel); return; }
    if (p.ind?.l || p.ind?.first) { this.commit(mapParas(this.doc, (x) => (x.id === p.id ? { ...x, ind: undefined } : undefined)), this.sel); return; }
    const ix = indexDoc(this.doc);
    const info = ix.byId.get(pos.pid)!;
    if (info.n === 0) return;
    const prev = ix.order[info.n - 1];
    const pinfo = ix.byId.get(prev.id)!;
    const mergeable = info.loc.k === 'top' ? pinfo.loc.k === 'top' : pinfo.loc.k === 'cell' && pinfo.loc.i === info.loc.i && pinfo.loc.r === info.loc.r && pinfo.loc.c === info.loc.c;
    if (!mergeable) return;
    const r = deleteRange(this.doc, { pid: prev.id, off: plen(prev) }, { pid: p.id, off: 0 });
    this.commit(r.doc, this.caret(r.pos), 'del');
  }

  del(word = false) {
    const { a, b, collapsed } = ordered(this.doc, this.sel);
    if (!collapsed) { const r = deleteRange(this.doc, a, b, this.track); this.commit(r.doc, this.caret(r.pos), 'del'); return; }
    const pos = this.sel.focus;
    const p = findPara(this.doc, pos.pid)!;
    const len = plen(p);
    if (pos.off < len) {
      const t = ptext(p);
      let to = word ? wordRight(t, pos.off) : pos.off + 1;
      if (!word && /[\uD800-\uDBFF]/.test(t[pos.off])) to++;
      const r = deleteRange(this.doc, pos, { pid: pos.pid, off: to }, this.track);
      this.commit(r.doc, this.caret(this.track ? { pid: pos.pid, off: to } : r.pos), 'del');
      return;
    }
    const ix = indexDoc(this.doc);
    const info = ix.byId.get(pos.pid)!;
    const next = ix.order[info.n + 1];
    if (!next) return;
    const ninfo = ix.byId.get(next.id)!;
    const mergeable = info.loc.k === 'top' ? ninfo.loc.k === 'top' : ninfo.loc.k === 'cell' && ninfo.loc.i === info.loc.i && ninfo.loc.r === info.loc.r && ninfo.loc.c === info.loc.c;
    if (!mergeable) return;
    const r = deleteRange(this.doc, pos, { pid: next.id, off: 0 });
    this.commit(r.doc, this.caret(r.pos), 'del');
  }

  tab(shift: boolean) {
    const pos = this.sel.focus;
    const cell = cellOf(this.doc, pos.pid);
    if (cell) {
      const { table, ti, r, c } = cell;
      let rr = r, cc = c + (shift ? -1 : 1);
      if (cc >= table.rows[r].cells.length) { rr++; cc = 0; }
      if (cc < 0) { rr--; cc = rr >= 0 ? table.rows[rr].cells.length - 1 : 0; }
      if (rr < 0) return;
      if (rr >= table.rows.length) {
        const d = editTable(this.doc, ti, (t) => tableInsertRow(t, t.rows.length - 1, true));
        const nt = d.blocks[ti] as Table;
        this.commit(d, this.caret({ pid: nt.rows[rr].cells[0].paras[0].id, off: 0 }));
        return;
      }
      this.setSel(this.caret({ pid: table.rows[rr].cells[cc].paras[0].id, off: 0 }));
      return;
    }
    const p = findPara(this.doc, pos.pid)!;
    if (p.list && plen(p) === 0 || (p.list && pos.off === 0)) { this.indent(shift ? -1 : 1); return; }
    if (!shift) this.type('\t');
  }

  /* ------------------------------------------------------------ char format */

  private mutateChar(fn: (f: RunFmt) => RunFmt) {
    if (this.collapsed) {
      const p = findPara(this.doc, this.sel.focus.pid)!;
      this.typing = cleanFmt(fn(this.typing ?? fmtAt(p.runs, this.sel.focus.off)));
      this.emit();
      return;
    }
    this.commit(applyChar(this.doc, this.sel, fn), this.sel);
  }

  setFmt(patch: Partial<RunFmt>) { this.mutateChar((f) => ({ ...f, ...patch })); }

  toggle(k: 'b' | 'i' | 'u' | 's' | 'sub' | 'sup' | 'caps') {
    let on: boolean;
    if (this.collapsed) {
      const p = findPara(this.doc, this.sel.focus.pid)!;
      const f = this.typing ?? fmtAt(p.runs, this.sel.focus.off);
      on = !!f[k];
    } else {
      on = selectionAll(this.doc, this.sel, (r, p) => {
        if (k === 'b' || k === 'i' || k === 'u') return !!effectiveRun(this.doc, p, r.f)[k];
        return !!r.f[k];
      });
    }
    this.mutateChar((f) => {
      const n = { ...f, [k]: on ? (k === 'b' || k === 'i' || k === 'u' ? false : undefined) : true };
      if (!on && k === 'sub') n.sup = undefined;
      if (!on && k === 'sup') n.sub = undefined;
      if (on && (k === 'b' || k === 'i' || k === 'u')) {
        // style may supply the attribute (e.g. headings): explicit false is not modelled, drop the direct flag
        return { ...f, [k]: undefined };
      }
      return n;
    });
  }

  clearFormatting() {
    if (this.collapsed) { this.typing = {}; this.emit(); return; }
    let d = applyChar(this.doc, this.sel, (f) => ({ link: f.link, cm: f.cm, tc: f.tc, img: f.img, fn: f.fn, bm: f.bm }));
    d = applyPara(d, this.sel, (p) => ({ ...p, style: 'Normal', align: undefined, ind: undefined, sp: undefined, list: undefined, shade: undefined, border: undefined }));
    this.commit(d, this.sel);
  }

  changeSize(dir: 1 | -1) {
    const cur = this.formatState().size;
    let next = cur;
    if (dir > 0) next = FONT_SIZES.find((s) => s > cur) ?? cur + 10;
    else next = [...FONT_SIZES].reverse().find((s) => s < cur) ?? Math.max(1, cur - 1);
    this.setFmt({ size: next });
  }

  changeCase(mode: 'upper' | 'lower' | 'title' | 'sentence') {
    if (this.collapsed) return;
    const { a, b } = ordered(this.doc, this.sel);
    const ids = new Set(parasInRange(this.doc, a, b).map((p) => p.id));
    const conv = (s: string) => {
      if (mode === 'upper') return s.toUpperCase();
      if (mode === 'lower') return s.toLowerCase();
      if (mode === 'title') return s.toLowerCase().replace(/(^|[\s(«"])(\p{L})/gu, (_m, x, y) => x + y.toUpperCase());
      return s.toLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (_m, x, y) => x + y.toUpperCase());
    };
    const d = mapParas(this.doc, (p) => {
      if (!ids.has(p.id)) return undefined;
      const from = p.id === a.pid ? a.off : 0;
      const to = p.id === b.pid ? b.off : plen(p);
      let pos = 0;
      const runs = p.runs.map((r) => {
        const s = pos; pos += r.text.length;
        if (r.f.img || r.f.fn) return r;
        const x = Math.max(from, s) - s, y = Math.min(to, pos) - s;
        if (y <= x) return r;
        return { text: r.text.slice(0, x) + conv(r.text.slice(x, y)) + r.text.slice(y), f: r.f };
      });
      return { ...p, runs };
    });
    this.commit(d, this.sel);
  }

  formatState() {
    const { a, collapsed } = ordered(this.doc, this.sel);
    const p = findPara(this.doc, this.sel.focus.pid) ?? indexDoc(this.doc).order[0];
    const pa = findPara(this.doc, a.pid) ?? p;
    const f = collapsed ? this.typing ?? fmtAt(p.runs, this.sel.focus.off) : runsAt(pa, a.off);
    const eff = effectiveRun(this.doc, p, f);
    const e = effectivePara(this.doc, p);
    return {
      ...eff, s: !!f.s, sub: !!f.sub, sup: !!f.sup, hl: f.hl, link: f.link,
      align: e.align as Align, style: p.style, list: p.list, size: eff.size ?? DEFAULT_SIZE,
      before: e.before, after: e.after, line: e.line, indL: e.indL, indR: e.indR, para: p,
    };
  }

  copyFormat() {
    const p = findPara(this.doc, this.sel.focus.pid)!;
    this.painter = { f: this.typing ?? fmtAt(p.runs, this.sel.focus.off), p: { style: p.style, align: p.align, sp: p.sp } };
    this.emit();
  }
  applyPainter() {
    if (!this.painter || this.collapsed) return;
    const { f, p } = this.painter;
    let d = applyChar(this.doc, this.sel, (x) => ({ ...x, font: f.font, size: f.size, color: f.color, b: f.b, i: f.i, u: f.u, s: f.s, hl: f.hl }));
    d = applyPara(d, this.sel, (x) => ({ ...x, ...p }));
    this.painter = null;
    this.commit(d, this.sel);
  }

  /* ------------------------------------------------------------ para format */

  setStyle(id: string) {
    const d = applyPara(this.doc, this.sel, (p) => ({ ...p, style: id, align: undefined, ind: undefined, sp: undefined }));
    const { a, b } = ordered(d, this.sel);
    const ids = new Set(parasInRange(d, a, b).map((p) => p.id));
    const d2 = mapParas(d, (p) => (ids.has(p.id) ? { ...p, runs: normRuns(p.runs.map((r) => (r.f.img || r.f.fn ? r : { text: r.text, f: cleanFmt({ ...r.f, font: undefined, size: undefined, color: undefined, b: undefined, i: undefined, u: undefined }) }))) } : undefined));
    this.commit(d2, this.sel);
  }

  setAlign(align: Align) { this.commit(applyPara(this.doc, this.sel, (p) => ({ ...p, align })), this.sel); }

  toggleList(type: 'bullet' | 'number') {
    const ps = selectedParas(this.doc, this.sel);
    const all = ps.every((p) => p.list?.type === type);
    this.commit(applyPara(this.doc, this.sel, (p) => (all ? { ...p, list: undefined, ind: undefined } : { ...p, list: { type, level: p.list?.level ?? 0 }, ind: undefined })), this.sel);
  }

  indent(dir: 1 | -1) {
    this.commit(applyPara(this.doc, this.sel, (p) => {
      if (p.list) return { ...p, list: { ...p.list, level: Math.max(0, Math.min(8, p.list.level + dir)) }, ind: undefined };
      const cur = p.ind?.l ?? effectivePara(this.doc, p).indL;
      return { ...p, ind: { ...p.ind, l: Math.max(0, cur + dir * 36) } };
    }), this.sel);
  }

  paraDialog(v: { align: Align; l: number; r: number; first: number; before: number; after: number; line: number }) {
    this.commit(applyPara(this.doc, this.sel, (p) => ({
      ...p, align: v.align, ind: { l: v.l, r: v.r, first: v.first }, sp: { before: v.before, after: v.after, line: v.line },
    })), this.sel);
  }

  setIndent(side: 'l' | 'r', pt: number) { this.commit(applyPara(this.doc, this.sel, (p) => ({ ...p, ind: { ...p.ind, [side]: Math.max(0, pt) } })), this.sel); }
  setSpacing(patch: { before?: number; after?: number; line?: number }) { this.commit(applyPara(this.doc, this.sel, (p) => ({ ...p, sp: { ...p.sp, ...patch } })), this.sel); }
  toggleBorder() {
    const all = selectedParas(this.doc, this.sel).every((p) => p.border);
    this.commit(applyPara(this.doc, this.sel, (p) => ({ ...p, border: all ? undefined : true })), this.sel);
  }
  setShade(shade: string | undefined) { this.commit(applyPara(this.doc, this.sel, (p) => ({ ...p, shade })), this.sel); }

  /* ---------------------------------------------------------------- insert */

  private insertAtSel(fn: (doc: Doc, pos: Pos) => { doc: Doc; pos: Pos }) {
    const { doc, pos } = this.clearSel();
    const r = fn(doc, pos);
    this.commit(r.doc, this.caret(r.pos));
  }

  insertImage(img: ImageData) {
    this.insertAtSel((d, p) => insertAtom(d, p, { img, ...(this.track ? { tc: this.track } : {}) }));
  }
  insertTable(rows: number, cols: number) { this.insertAtSel((d, p) => insertBlockAt(d, p, makeTable(rows, cols))); }
  insertBreak() { this.insertAtSel((d, p) => insertPageBreak(d, p)); }
  insertSymbol(text: string) { this.type(text, 'sym'); }

  insertLink(url: string, text?: string) {
    const { a, b, collapsed } = ordered(this.doc, this.sel);
    if (!collapsed && !text) { this.commit(applyChar(this.doc, this.sel, (f) => ({ ...f, link: url })), this.sel); void a; void b; return; }
    const label = text || url;
    const { doc, pos } = this.clearSel();
    const p = findPara(doc, pos.pid)!;
    const r = insertText(doc, pos, label, { ...fmtAt(p.runs, pos.off), link: url });
    this.commit(r.doc, this.caret(r.pos));
  }
  removeLink() { this.commit(applyChar(this.doc, this.sel, (f) => ({ ...f, link: undefined })), this.sel); }

  insertNote(kind: 'fn' | 'en', text: string) {
    const id = uid();
    const { doc, pos } = this.clearSel();
    const r = insertAtom(doc, pos, { fn: id });
    const d = { ...r.doc, notes: [...r.doc.notes, { id, kind, text }] };
    this.commit(d, this.caret(r.pos));
  }
  editNote(id: string, text: string) { this.commit({ ...this.doc, notes: this.doc.notes.map((n) => (n.id === id ? { ...n, text } : n)) }, this.sel); }

  addBookmark(name: string) {
    if (this.collapsed) return false;
    this.commit(applyChar(this.doc, this.sel, (f) => ({ ...f, bm: name })), this.sel);
    return true;
  }

  insertToc(pages: Map<string, number>) {
    const d0 = this.removeTocFrom(this.doc);
    const heads = indexDoc(d0).order.filter((p) => (d0.styles[p.style]?.outline ?? 0) >= 1 && (d0.styles[p.style]?.outline ?? 0) <= 3 && plen(p) > 0);
    const paras: Para[] = [newPara({ style: 'TOCHeading', toc: true, runs: [{ text: 'Оглавление', f: {} }] })];
    for (const h of heads) {
      const lv = d0.styles[h.style].outline!;
      const title = ptext(h).replace(/\s+/g, '\u00A0');
      paras.push(newPara({ style: 'TOC' + lv, toc: true, runs: [{ text: title, f: { link: '#' + h.id } }, { text: ' ' + (pages.get(h.id) ?? 1), f: {} }] }));
    }
    if (!heads.length) paras.push(newPara({ style: 'TOC1', toc: true, runs: [{ text: 'Нет заголовков. Примените стиль «Заголовок 1» к тексту.', f: { i: true } }] }));
    const info = indexDoc(d0).byId.get(clampPos(d0, this.sel.focus).pid)!;
    const blocks = d0.blocks.slice();
    const at = info.loc.k === 'top' ? info.loc.i : info.loc.i + 1;
    const cur = info.loc.k === 'top' ? (info.p.runs.some((r) => r.text) ? at + 1 : at) : at;
    blocks.splice(cur, 0, ...paras);
    this.commit({ ...d0, blocks }, this.sel);
  }
  private removeTocFrom(d: Doc): Doc { return { ...d, blocks: d.blocks.filter((b) => !(b.t === 'p' && (b.toc || b.bib))) }; }
  get hasToc() { return this.doc.blocks.some((b) => b.t === 'p' && b.toc); }
  updateToc(pages: Map<string, number>) {
    if (!this.hasToc) return;
    const idx = this.doc.blocks.findIndex((b) => b.t === 'p' && b.toc);
    const sel = this.sel;
    const blocks = this.doc.blocks.filter((b) => !(b.t === 'p' && b.toc));
    const keepDoc = { ...this.doc, blocks: blocks.length ? blocks : [newPara()] };
    const heads = indexDoc(keepDoc).order.filter((p) => (keepDoc.styles[p.style]?.outline ?? 0) >= 1 && (keepDoc.styles[p.style]?.outline ?? 0) <= 3 && plen(p) > 0);
    const paras: Para[] = [newPara({ style: 'TOCHeading', toc: true, runs: [{ text: 'Оглавление', f: {} }] })];
    for (const h of heads) {
      const lv = keepDoc.styles[h.style].outline!;
      paras.push(newPara({ style: 'TOC' + lv, toc: true, runs: [{ text: ptext(h).replace(/\s+/g, '\u00A0'), f: { link: '#' + h.id } }, { text: ' ' + (pages.get(h.id) ?? 1), f: {} }] }));
    }
    const nb = keepDoc.blocks.slice();
    nb.splice(Math.min(idx, nb.length), 0, ...paras);
    this.commit({ ...keepDoc, blocks: nb }, { anchor: clampPos({ ...keepDoc, blocks: nb }, sel.anchor), focus: clampPos({ ...keepDoc, blocks: nb }, sel.focus) });
  }
  removeToc() {
    if (!this.hasToc) return;
    const blocks = this.doc.blocks.filter((b) => !(b.t === 'p' && b.toc));
    const d = { ...this.doc, blocks: blocks.length ? blocks : [newPara()] };
    this.commit(d, { anchor: clampPos(d, this.sel.anchor), focus: clampPos(d, this.sel.focus) });
  }

  /* -------------------------------------------------------------- comments */

  addComment(text: string): boolean {
    let { a, b } = ordered(this.doc, this.sel);
    const p = findPara(this.doc, a.pid)!;
    if (a.pid !== b.pid) b = { pid: a.pid, off: plen(p) };
    if (a.off === b.off) {
      const t = ptext(p);
      let s = a.off, e = a.off;
      while (s > 0 && /\S/.test(t[s - 1])) s--;
      while (e < t.length && /\S/.test(t[e])) e++;
      if (s === e) return false;
      a = { pid: a.pid, off: s }; b = { pid: a.pid, off: e };
    }
    const id = uid();
    const d = mapParas(this.doc, (x) => (x.id === a.pid ? { ...x, runs: normRuns([...sliceRuns(x.runs, 0, a.off), ...sliceRuns(x.runs, a.off, b.off).map((r) => ({ text: r.text, f: { ...r.f, cm: id } })), ...sliceRuns(x.runs, b.off, Infinity)]) } : undefined));
    this.commit({ ...d, comments: [...d.comments, { id, author: this.author, text, date: Date.now(), replies: [] }] }, this.sel);
    return true;
  }
  updateComment(id: string, patch: Partial<Doc['comments'][number]>) {
    this.commit({ ...this.doc, comments: this.doc.comments.map((c) => (c.id === id ? { ...c, ...patch } : c)) }, this.sel);
  }
  deleteComment(id: string) {
    const d = mapParas(this.doc, (p) => (p.runs.some((r) => r.f.cm === id) ? { ...p, runs: normRuns(p.runs.map((r) => (r.f.cm === id ? { text: r.text, f: { ...r.f, cm: undefined } } : r))) } : undefined));
    this.commit({ ...d, comments: d.comments.filter((c) => c.id !== id) }, this.sel);
  }
  commentPos(id: string): Pos | null {
    for (const p of indexDoc(this.doc).order) {
      let pos = 0;
      for (const r of p.runs) { if (r.f.cm === id) return { pid: p.id, off: pos }; pos += r.text.length; }
    }
    return null;
  }

  /* --------------------------------------------------------- track changes */

  changes(): { pid: string; off: number; len: number; k: 'ins' | 'del'; author: string }[] {
    const out: { pid: string; off: number; len: number; k: 'ins' | 'del'; author: string }[] = [];
    for (const p of indexDoc(this.doc).order) {
      let pos = 0;
      for (const r of p.runs) {
        if (r.f.tc) out.push({ pid: p.id, off: pos, len: r.text.length, k: r.f.tc.k, author: r.f.tc.a });
        pos += r.text.length;
      }
    }
    return out;
  }

  resolveChanges(accept: boolean, all: boolean) {
    const { a, b, collapsed } = ordered(this.doc, this.sel);
    const ids = new Set(all ? indexDoc(this.doc).order.map((p) => p.id) : parasInRange(this.doc, a, b).map((p) => p.id));
    const d = mapParas(this.doc, (p) => {
      if (!ids.has(p.id) || !p.runs.some((r) => r.f.tc)) return undefined;
      const from = all ? 0 : p.id === a.pid ? a.off : 0;
      const to = all ? Infinity : p.id === b.pid ? b.off : Infinity;
      let pos = 0;
      const out = p.runs.flatMap((r) => {
        const s = pos; pos += r.text.length;
        if (!r.f.tc) return [r];
        const inRange = all || collapsed ? (all || (s <= from && from <= pos)) : s < to && pos > from;
        if (!inRange) return [r];
        const keep = (r.f.tc.k === 'ins') === accept;
        return keep ? [{ text: r.text, f: { ...r.f, tc: undefined } }] : [];
      });
      return { ...p, runs: normRuns(out) };
    });
    this.commit(d, { anchor: clampPos(d, this.sel.anchor), focus: clampPos(d, this.sel.focus) });
  }

  /* -------------------------------------------------------------- find/replace */

  find(q: string, mc: boolean, whole: boolean): Match[] { return findAll(this.doc, q, mc, whole); }
  replaceMatch(m: Match, text: string) {
    const r = deleteRange(this.doc, { pid: m.pid, off: m.off }, { pid: m.pid, off: m.off + m.len });
    const p = findPara(r.doc, m.pid)!;
    const r2 = insertText(r.doc, r.pos, text, fmtAt(p.runs, m.off + 1));
    this.commit(r2.doc, this.caret(r2.pos));
  }
  replaceAll(q: string, text: string, mc: boolean, whole: boolean): number {
    const ms = findAll(this.doc, q, mc, whole);
    let d = this.doc;
    for (const m of ms.slice().reverse()) {
      const r = deleteRange(d, { pid: m.pid, off: m.off }, { pid: m.pid, off: m.off + m.len });
      const p = findPara(r.doc, m.pid)!;
      d = insertText(r.doc, r.pos, text, fmtAt(p.runs, m.off + 1)).doc;
    }
    if (ms.length) this.commit(d, { anchor: clampPos(d, this.sel.anchor), focus: clampPos(d, this.sel.focus) });
    return ms.length;
  }

  /* ----------------------------------------------------------------- tables */

  tableCtx() { return cellOf(this.doc, this.sel.focus.pid); }

  tableOp(op: 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'delRow' | 'delCol' | 'delTable' | 'merge' | 'split' | 'distribute' | 'header' | 'borders' | 'shade', arg?: string) {
    const c = this.tableCtx();
    if (!c) return;
    const { ti, r, c: ci } = c;
    const g = gridIndex(c.table.rows[r], ci);
    let d: Doc;
    switch (op) {
      case 'rowAbove': d = editTable(this.doc, ti, (t) => tableInsertRow(t, r, false)); break;
      case 'rowBelow': d = editTable(this.doc, ti, (t) => tableInsertRow(t, r, true)); break;
      case 'colLeft': d = editTable(this.doc, ti, (t) => tableInsertCol(t, g, false)); break;
      case 'colRight': d = editTable(this.doc, ti, (t) => tableInsertCol(t, g, true)); break;
      case 'delRow': d = editTable(this.doc, ti, (t) => tableDeleteRow(t, r)); break;
      case 'delCol': d = editTable(this.doc, ti, (t) => tableDeleteCol(t, g)); break;
      case 'delTable': d = editTable(this.doc, ti, () => null); break;
      case 'merge': d = editTable(this.doc, ti, (t) => tableMergeRight(t, r, ci)); break;
      case 'split': d = editTable(this.doc, ti, (t) => tableSplitCell(t, r, ci)); break;
      case 'distribute': d = editTable(this.doc, ti, tableDistribute); break;
      case 'header': d = editTable(this.doc, ti, (t) => ({ ...t, rows: t.rows.map((row, k) => (k === 0 ? { ...row, header: !row.header } : row)) })); break;
      case 'borders': d = editTable(this.doc, ti, (t) => ({ ...t, borders: !t.borders })); break;
      default: d = editTable(this.doc, ti, (t) => ({ ...t, rows: t.rows.map((row, k) => (k !== r ? row : { ...row, cells: row.cells.map((cell, j) => (j === ci ? { ...cell, shade: arg } : cell)) })) })); break;
    }
    const sel = { anchor: clampPos(d, this.sel.anchor), focus: clampPos(d, this.sel.focus) };
    this.commit(d, sel);
  }

  setColWidth(ti: number, col: number, frac: number) {
    const d = editTable(this.doc, ti, (t) => {
      const w = t.colW.slice();
      const next = col + 1;
      if (next >= w.length) return t;
      const total = w[col] + w[next];
      const nw = Math.max(0.04, Math.min(total - 0.04, frac));
      w[col] = nw; w[next] = total - nw;
      return { ...t, colW: w };
    });
    this.commit(d, this.sel, 'colw');
  }

  resizeImage(pid: string, off: number, w: number, h: number) {
    const d = mapParas(this.doc, (p) => {
      if (p.id !== pid) return undefined;
      let pos = 0;
      return { ...p, runs: p.runs.map((r) => { const s = pos; pos += r.text.length; return s === off && r.f.img ? { text: r.text, f: { ...r.f, img: resized(r.f.img, w, h) } } : r; }) };
    });
    this.commit(d, this.sel, 'imgsize');
  }

  /** The SmartArt atom currently selected (exactly one object selected), if any. */
  smartAt(): { pid: string; off: number; w: number; h: number; data: SmartArtData } | null {
    const { anchor: a, focus: b } = this.sel;
    if (a.pid !== b.pid || Math.abs(a.off - b.off) !== 1) return null;
    const p = findPara(this.doc, a.pid); if (!p) return null;
    const off = Math.min(a.off, b.off);
    let pos = 0;
    for (const r of p.runs) { if (pos === off && r.f.img?.smart) return { pid: a.pid, off, w: r.f.img.w, h: r.f.img.h, data: r.f.img.smart }; pos += r.text.length; }
    return null;
  }

  /** Replace the SmartArt model of the atom at (pid, off); the vector picture is regenerated. */
  setSmart(pid: string, off: number, data: SmartArtData, size?: { w: number; h: number }) {
    const d = mapParas(this.doc, (p) => {
      if (p.id !== pid) return undefined;
      let pos = 0;
      return { ...p, runs: p.runs.map((r) => { const s = pos; pos += r.text.length; if (s !== off || !r.f.img?.smart) return r; const w = size?.w ?? r.f.img.w, h = size?.h ?? r.f.img.h; return { text: r.text, f: { ...r.f, img: { ...r.f.img, w, h, smart: data, src: smartDataUrl(data, w, h), alt: data.title ?? r.f.img.alt } } }; }) };
    });
    this.commit(d, this.sel);
  }

  /** IME composition: replace the previous composition text with the new one. */
  compose(start: Pos, prevLen: number, text: string): Pos {
    let d = this.doc;
    if (prevLen > 0) d = deleteRange(d, start, { pid: start.pid, off: start.off + prevLen }).doc;
    const p = findPara(d, start.pid)!;
    const base = this.typing ?? fmtAt(p.runs, start.off);
    const r = insertText(d, start, text, { ...base, ...(this.track ? { tc: this.track } : {}) });
    this.commit(r.doc, this.caret(r.pos), 'ime');
    return r.pos;
  }

  /* ---------------------------------------------------------- doc level */

  setPage(patch: Partial<PageSetup>) { this.commit({ ...this.doc, page: { ...this.doc.page, ...patch } }, this.sel); }
  setHeader(text: string, align: Align) { this.commit({ ...this.doc, header: { text, align } }, this.sel); }
  setFooter(text: string, align: Align) { this.commit({ ...this.doc, footer: { text, align } }, this.sel); }
  setProps(patch: Partial<Doc['props']>) { this.commit({ ...this.doc, props: { ...this.doc.props, ...patch } }, this.sel); }
  addSource(s: Doc['sources'][number]) { this.commit({ ...this.doc, sources: [...this.doc.sources, s] }, this.sel); }

  insertBibliography() {
    if (!this.doc.sources.length) return false;
    const paras: Para[] = [newPara({ style: 'TOCHeading', bib: true, runs: [{ text: 'Список литературы', f: {} }] })];
    for (const s of [...this.doc.sources].sort((a, b) => a.author.localeCompare(b.author)))
      paras.push(newPara({ style: 'Bibliography', bib: true, runs: [{ text: `${s.author}. ${s.title}. ${s.publisher ? s.publisher + ', ' : ''}${s.year}.`, f: {} }] }));
    const blocks = this.doc.blocks.filter((b) => !(b.t === 'p' && b.bib));
    blocks.push(...paras);
    this.commit({ ...this.doc, blocks }, this.sel);
    return true;
  }

  selectAll() { this.setSel({ anchor: docStart(this.doc), focus: docEnd(this.doc) }); }

  getFragment(): Frag { return extractFragment(this.doc, this.sel); }

  pasteFragment(frag: Frag) {
    const { doc, pos } = this.clearSel();
    const withTrack = this.track ? { paras: frag.paras.map((p) => ({ ...p, runs: p.runs.map((r) => ({ text: r.text, f: { ...r.f, tc: this.track } })) })) } : frag;
    const r = insertFragment(doc, pos, withTrack);
    this.commit(r.doc, this.caret(r.pos));
  }

  pasteText(text: string) {
    const p = findPara(this.doc, this.sel.focus.pid)!;
    this.pasteFragment(plainFrag(text, this.typing ?? fmtAt(p.runs, this.sel.focus.off)));
  }
}

