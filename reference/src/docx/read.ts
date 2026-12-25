import JSZip from 'jszip';
import type { Block, Cell, CommentData, DocModel, Inline, NoteData, Paragraph, ParaProps, Row, RunProps, Section, SectionProps, StyleDef, Table, Wrap } from '../model/types';
import { defaultProps, defaultSection, tw2px } from '../model/types';
import { defaultStyles } from '../model/styles';
import { ommlToLatex } from '../model/math';

const ln = (e: Element) => e.localName;
const kids = (e: Element | null | undefined, name?: string) => (e ? Array.from(e.children).filter((c) => !name || ln(c) === name) : []);
const kid = (e: Element | null | undefined, name: string) => kids(e, name)[0] as Element | undefined;
const wa = (e: Element | null | undefined, name: string) => (e ? e.getAttribute('w:' + name) ?? e.getAttribute(name) : null);
const on = (e: Element | undefined) => !!e && !['0', 'false', 'off'].includes(wa(e, 'val') || '1');
const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
const emuPx = (n: string | null) => (n ? +n / 9525 : 0);
const color = (c: string | null) => (c && c !== 'auto' && /^[0-9a-f]{6}$/i.test(c) ? '#' + c.toUpperCase() : undefined);
const NUMFMT: Record<string, string> = { decimal: 'decimal', lowerLetter: 'lowerLetter', upperLetter: 'upperLetter', lowerRoman: 'lowerRoman', upperRoman: 'upperRoman', bullet: 'bullet' };

function readRpr(r: Element | undefined): RunProps {
  const rp: RunProps = {}; if (!r) return rp;
  for (const c of kids(r)) {
    switch (ln(c)) {
      case 'rStyle': rp.cstyle = wa(c, 'val') || undefined; break;
      case 'rFonts': rp.font = wa(c, 'ascii') || wa(c, 'hAnsi') || undefined; break;
      case 'b': rp.b = on(c); break; case 'i': rp.i = on(c); break;
      case 'caps': rp.caps = on(c); break; case 'smallCaps': rp.smallCaps = on(c); break;
      case 'strike': case 'dstrike': rp.strike = on(c); break;
      case 'color': { const v = color(wa(c, 'val')); if (v) rp.color = v; break; }
      case 'sz': rp.size = +(wa(c, 'val') || 22) / 2; break;
      case 'u': { const v = wa(c, 'val'); if (v && v !== 'none') rp.u = v.startsWith('dash') ? 'dash' : v.startsWith('dotted') ? 'dotted' : v.startsWith('wave') ? 'wave' : v === 'double' ? 'double' : 'single'; break; }
      case 'shd': { const v = color(wa(c, 'fill')); if (v) rp.hl = v; break; }
      case 'highlight': { const m: Record<string, string> = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000' }; const v = m[wa(c, 'val') || '']; if (v) rp.hl = v; break; }
      case 'vertAlign': { const v = wa(c, 'val'); if (v === 'subscript') rp.sub = true; if (v === 'superscript') rp.sup = true; break; }
    }
  }
  return rp;
}
function readPpr(p: Element | undefined): { pp: ParaProps; style?: string; num?: { numId: number; lvl: number }; sect?: Element; outline?: number } {
  const pp: ParaProps = {}; const out: ReturnType<typeof readPpr> = { pp }; if (!p) return out;
  for (const c of kids(p)) {
    switch (ln(c)) {
      case 'pStyle': out.style = wa(c, 'val') || undefined; break;
      case 'jc': { const v = wa(c, 'val'); pp.align = v === 'both' || v === 'distribute' ? 'justify' : v === 'center' ? 'center' : v === 'right' || v === 'end' ? 'right' : 'left'; break; }
      case 'ind': { const l = wa(c, 'left') ?? wa(c, 'start'), r = wa(c, 'right') ?? wa(c, 'end'), f = wa(c, 'firstLine'), h = wa(c, 'hanging'); if (l) pp.left = tw2px(+l); if (r) pp.right = tw2px(+r); if (h) pp.first = -tw2px(+h); else if (f) pp.first = tw2px(+f); break; }
      case 'spacing': { const b = wa(c, 'before'), a = wa(c, 'after'), l = wa(c, 'line'), rule = wa(c, 'lineRule'); if (b) pp.before = +b / 20; if (a) pp.after = +a / 20; if (l) { if (rule === 'exact' || rule === 'atLeast') { pp.line = +l / 20; pp.lineRule = rule; } else { pp.line = +l / 240; pp.lineRule = 'auto'; } } break; }
      case 'shd': { const v = color(wa(c, 'fill')); if (v) pp.shade = v; break; }
      case 'keepNext': pp.keepNext = on(c); break; case 'keepLines': pp.keepLines = on(c); break; case 'pageBreakBefore': pp.pageBreakBefore = on(c); break;
      case 'numPr': out.num = { numId: +(wa(kid(c, 'numId'), 'val') || 0), lvl: +(wa(kid(c, 'ilvl'), 'val') || 0) }; break;
      case 'outlineLvl': out.outline = +(wa(c, 'val') || 0); break;
      case 'sectPr': out.sect = c; break;
    }
  }
  return out;
}
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };

interface Frame { instr: string; phase: 'instr' | 'result'; result: Inline[]; block: boolean; rp: RunProps }
class Reader {
  zip!: JSZip; rels = new Map<string, { type: string; target: string; ext: boolean }>();
  media = new Map<string, string>(); unsupported = new Set<string>();
  numFmt = new Map<number, Map<number, { fmt: string; text: string }>>();
  replies = new Set<string>();
  frames: Frame[] = []; bfCur: { instr: string; kind: string; paras: Paragraph[] } | null = null; bfClosed: { instr: string; kind: string; paras: Paragraph[] } | null = null;
  note(n: string) { this.unsupported.add(n); }

  async load(data: ArrayBuffer | Uint8Array): Promise<DocModel> {
    this.zip = await JSZip.loadAsync(data);
    const doc = await this.text('word/document.xml'); if (!doc) throw new Error('Не найден word/document.xml: файл не является корректным DOCX');
    await this.loadRels('word/_rels/document.xml.rels');
    const stylesDoc = await this.text('word/styles.xml');
    const styles = stylesDoc ? this.readStyles(xml(stylesDoc)) : defaultStyles();
    const numDoc = await this.text('word/numbering.xml'); if (numDoc) this.readNumbering(xml(numDoc));
    const settings = await this.text('word/settings.xml'); const sx = settings ? xml(settings) : null;
    const evenOdd = !!sx?.getElementsByTagNameNS('*', 'evenAndOddHeaders').length; const track = !!sx?.getElementsByTagNameNS('*', 'trackRevisions').length;
    for (const [id, r] of this.rels) if (r.type.endsWith('/image')) { const f = this.zip.file('word/' + r.target); if (f) { const ext = r.target.split('.').pop()!.toLowerCase(); this.media.set(id, `data:${MIME[ext] || 'application/octet-stream'};base64,` + (await f.async('base64'))); } }
    // comments
    const comments: CommentData[] = [];
    const cdoc = await this.text('word/comments.xml');
    if (cdoc) {
      const ext = await this.text('word/commentsExtended.xml'); const paraOf = new Map<string, string>(); const exInfo = new Map<string, { parent?: string; done: boolean }>();
      if (ext) for (const e of Array.from(xml(ext).getElementsByTagNameNS('*', 'commentEx'))) exInfo.set(e.getAttribute('w15:paraId') || '', { parent: e.getAttribute('w15:paraIdParent') || undefined, done: e.getAttribute('w15:done') === '1' });
      const cx = xml(cdoc);
      for (const c of Array.from(cx.getElementsByTagNameNS('*', 'comment'))) {
        const ps = kids(c, 'p'); const pid = ps.length ? ps[ps.length - 1].getAttribute('w14:paraId') || '' : ''; paraOf.set(pid, 'c' + wa(c, 'id'));
        comments.push({ id: 'c' + wa(c, 'id'), author: wa(c, 'author') || 'Author', date: wa(c, 'date') || '', initials: wa(c, 'initials') || undefined, text: ps.map((p) => Array.from(p.getElementsByTagNameNS('*', 't')).map((t) => t.textContent).join('')).join('\n'), resolved: false });
        (comments[comments.length - 1] as any)._pid = pid;
      }
      for (const c of comments) { const info = exInfo.get((c as any)._pid); if (info) { c.resolved = info.done; if (info.parent && paraOf.get(info.parent)) { c.parent = paraOf.get(info.parent); this.replies.add(c.id); } } delete (c as any)._pid; }
    }
    const notes: NoteData[] = [];
    for (const [file, kind, tag] of [['word/footnotes.xml', 'fn', 'footnote'], ['word/endnotes.xml', 'en', 'endnote']] as const) {
      const t = await this.text(file); if (!t) continue;
      for (const n of Array.from(xml(t).getElementsByTagNameNS('*', tag))) {
        const type = wa(n, 'type'); if (type === 'separator' || type === 'continuationSeparator') continue;
        const blocks = this.blocks(n, styles); notes.push({ id: `${kind}${wa(n, 'id')}`, kind, blocks });
      }
    }
    const hf: Record<string, Block[]> = {}; const hfByRid = new Map<string, Block[]>();
    for (const [id, r] of this.rels) if (/\/(header|footer)$/.test(r.type)) { const t = await this.text('word/' + r.target); if (t) hfByRid.set(id, this.blocks(xml(t).documentElement, styles)); }
    void hf;
    const body = kid(xml(doc).documentElement, 'body')!;
    const sections: Section[] = []; let cur: Block[] = []; let prevHf: Record<string, Block[]> = {};
    const finish = (sp: Element | undefined, idx: number) => {
      const props = this.sectProps(sp, `s${idx + 1}`, evenOdd); const h: Record<string, Block[]> = { ...prevHf };
      for (const ref of kids(sp).filter((e) => /^(header|footer)Reference$/.test(ln(e)))) { const b = hfByRid.get(wa(ref, 'id') || '') || hfByRid.get(ref.getAttribute('r:id') || ''); if (b) h[`${ln(ref).replace('Reference', '')}-${wa(ref, 'type') || 'default'}`] = b; }
      prevHf = h; sections.push({ props, hf: { ...h }, blocks: cur.length ? cur : [{ k: 'p', style: 'Normal', pp: {}, inlines: [] }] }); cur = [];
    };
    const bg = kid(xml(doc).documentElement, 'background');
    for (const el of kids(body)) {
      if (ln(el) === 'sectPr') continue;
      const before = cur.length; const sect = this.blockInto(el, styles, cur);
      void before;
      if (sect) finish(sect, sections.length);
    }
    finish(kid(body, 'sectPr'), sections.length);
    if (bg && color(wa(bg, 'color'))) sections[0].props.bg = color(wa(bg, 'color'));
    // doc props
    const props = defaultProps(); const core = await this.text('docProps/core.xml');
    if (core) { const c = xml(core); const g = (n: string) => c.getElementsByTagNameNS('*', n)[0]?.textContent || ''; props.title = g('title'); props.author = g('creator') || props.author; props.keywords = g('keywords'); props.subject = g('subject'); props.description = g('description'); props.created = g('created') || props.created; props.lang = g('language') || props.lang; }
    const origParts: Record<string, Uint8Array> = {};
    for (const p of ['word/theme/theme1.xml', 'word/fontTable.xml', 'word/webSettings.xml']) { const f = this.zip.file(p); if (f) origParts[p] = await f.async('uint8array'); }
    const merged = comments;
    return { sections, styles, comments: merged, notes, props, trackRevisions: track, unsupported: Array.from(this.unsupported), origParts };
  }
  async text(p: string) { const f = this.zip.file(p); return f ? f.async('string') : null; }
  async loadRels(p: string) {
    const t = await this.text(p); if (!t) return;
    for (const r of Array.from(xml(t).getElementsByTagNameNS('*', 'Relationship'))) this.rels.set(r.getAttribute('Id') || '', { type: r.getAttribute('Type') || '', target: r.getAttribute('Target') || '', ext: r.getAttribute('TargetMode') === 'External' });
  }
  readStyles(d: Document): StyleDef[] {
    const base = defaultStyles(); const out: StyleDef[] = [];
    const dd = kid(d.documentElement, 'docDefaults');
    const defRp = readRpr(kid(kid(kid(dd, 'rPrDefault'), 'rPr') ? kid(dd, 'rPrDefault') : undefined, 'rPr')); const defPp = readPpr(kid(kid(dd, 'pPrDefault'), 'pPr')).pp;
    for (const s of kids(d.documentElement, 'style')) {
      const type = wa(s, 'type'); if (type !== 'paragraph' && type !== 'character') continue;
      const id = wa(s, 'styleId') || ''; const pr = readPpr(kid(s, 'pPr'));
      out.push({ id, name: wa(kid(s, 'name'), 'val') || id, type, basedOn: wa(kid(s, 'basedOn'), 'val') || undefined, next: wa(kid(s, 'next'), 'val') || undefined, qf: !!kid(s, 'qFormat'), rp: readRpr(kid(s, 'rPr')), pp: pr.pp, outline: pr.outline });
    }
    const normal = out.find((s) => s.id === 'Normal' || (wa(kid(out.length ? undefined : undefined, 'x') as any, 'x') && false));
    const defN = base.find((s) => s.id === 'Normal')!;
    const nrm = normal || { id: 'Normal', name: 'Normal', type: 'paragraph' as const, rp: {}, pp: {}, qf: true };
    nrm.rp = { font: defRp.font || defN.rp.font, size: defRp.size || defN.rp.size, ...nrm.rp }; nrm.pp = { ...defPp, ...nrm.pp };
    if (!normal) out.unshift(nrm);
    // make sure built-in structural styles exist
    for (const b of base) if (!out.some((s) => s.id === b.id)) out.push(b);
    return out;
  }
  readNumbering(d: Document) {
    const abs = new Map<string, Map<number, { fmt: string; text: string }>>();
    for (const a of kids(d.documentElement, 'abstractNum')) { const lv = new Map<number, { fmt: string; text: string }>(); for (const l of kids(a, 'lvl')) { const fmt = NUMFMT[wa(kid(l, 'numFmt'), 'val') || 'decimal'] || 'decimal'; lv.set(+(wa(l, 'ilvl') || 0), { fmt, text: wa(kid(l, 'lvlText'), 'val') || '•' }); } abs.set(wa(a, 'abstractNumId') || '', lv); }
    for (const n of kids(d.documentElement, 'num')) { const m = abs.get(wa(kid(n, 'abstractNumId'), 'val') || ''); if (m) this.numFmt.set(+(wa(n, 'numId') || 0), m); }
  }
  sectProps(sp: Element | undefined, id: string, evenOdd: boolean): SectionProps {
    const p = defaultSection(id); if (!sp) return p;
    const sz = kid(sp, 'pgSz'), mar = kid(sp, 'pgMar'), cols = kid(sp, 'cols'), pn = kid(sp, 'pgNumType');
    if (sz) { p.w = tw2px(+(wa(sz, 'w') || 11906)); p.h = tw2px(+(wa(sz, 'h') || 16838)); p.orient = wa(sz, 'orient') === 'landscape' ? 'landscape' : 'portrait'; }
    if (mar) { p.mt = tw2px(+(wa(mar, 'top') || 1440)); p.mb = tw2px(+(wa(mar, 'bottom') || 1440)); p.ml = tw2px(+(wa(mar, 'left') || 1440)); p.mr = tw2px(+(wa(mar, 'right') || 1440)); }
    if (cols) { p.cols = +(wa(cols, 'num') || 1); p.colGap = tw2px(+(wa(cols, 'space') || 720)); }
    if (pn) { p.pgStart = +(wa(pn, 'start') || 0); p.pgFmt = wa(pn, 'fmt') || 'decimal'; }
    p.titlePg = !!kid(sp, 'titlePg'); p.evenOdd = evenOdd; p.lnNum = !!kid(sp, 'lnNumType'); p.brk = wa(kid(sp, 'type'), 'val') || 'nextPage';
    return p;
  }
  blocks(container: Element, styles: StyleDef[]): Block[] {
    const out: Block[] = []; this.bfCur = null; this.bfClosed = null;
    for (const el of kids(container)) this.blockInto(el, styles, out);
    return out;
  }
  // returns sectPr if paragraph ends a section
  blockInto(el: Element, styles: StyleDef[], out: Block[]): Element | undefined {
    const n = ln(el);
    if (n === 'p') {
      const { p, sect } = this.paragraph(el, styles); out.push(p);
      const bf = this.bfCur || this.bfClosed;
      if (bf) { bf.paras.push(p); if (this.bfClosed) { const n2 = bf.paras.length; bf.paras.forEach((q, k) => { (q as any).bf = { instr: bf.instr, kind: bf.kind, pos: n2 === 1 ? 'only' : k === 0 ? 'first' : k === n2 - 1 ? 'last' : 'mid' }; }); this.bfClosed = null; } }
      return sect;
    }
    if (n === 'tbl') { out.push(this.table(el, styles)); return undefined; }
    if (n === 'sdt') { const c = kid(el, 'sdtContent'); let sect: Element | undefined; if (c) for (const k of kids(c)) sect = this.blockInto(k, styles, out) || sect; return sect; }
    if (['bookmarkStart', 'bookmarkEnd', 'sectPr', 'proofErr', 'permStart', 'permEnd'].includes(n)) return undefined;
    this.note('w:' + n); return undefined;
  }
  table(t: Element, styles: StyleDef[]): Table {
    const widths = kids(kid(t, 'tblGrid'), 'gridCol').map((g) => tw2px(+(wa(g, 'w') || 1440)));
    const pr = kid(t, 'tblPr'); const look = kid(pr, 'tblLook'); const rows: Row[] = []; const origin: (Cell | undefined)[] = [];
    const tb = kid(pr, 'tblBorders'); const style = wa(kid(pr, 'tblStyle'), 'val') || '';
    let borders = style === 'TableGrid' ? 'all|1|#000000' : 'none';
    if (tb) { const has = (n: string) => { const e = kid(tb, n); return !!e && !['nil', 'none'].includes(wa(e, 'val') || ''); }; const e = kid(tb, 'top') || kid(tb, 'insideH'); const w = e ? Math.max(1, Math.round(+(wa(e, 'sz') || 6) / 6)) : 1; const c = color(wa(e, 'color')) || '#000000'; borders = has('insideH') && has('insideV') ? `all|${w}|${c}` : has('top') || has('left') ? `box|${w}|${c}` : has('insideH') || has('insideV') ? `inside|${w}|${c}` : 'none'; }
    for (const tr of kids(t, 'tr')) {
      const pr2 = kid(tr, 'trPr'); const cells: Cell[] = []; let col = 0;
      for (const tc of kids(tr, 'tc')) {
        const tp = kid(tc, 'tcPr'); const span = +(wa(kid(tp, 'gridSpan'), 'val') || 1); const vm = kid(tp, 'vMerge');
        if (vm && wa(vm, 'val') !== 'restart') { const o = origin[col]; if (o) o.rowSpan++; col += span; continue; }
        const bl = this.blocks(tc, styles);
        const cell: Cell = { blocks: bl.length ? bl : [{ k: 'p', style: 'Normal', pp: {}, inlines: [] }], colSpan: span, rowSpan: 1, shade: color(wa(kid(tp, 'shd'), 'fill')), valign: ({ center: 'middle', bottom: 'bottom', top: 'top' } as Record<string, string>)[wa(kid(tp, 'vAlign'), 'val') || ''] };
        for (let k = 0; k < span; k++) origin[col + k] = cell;
        cells.push(cell); col += span;
      }
      const h = kid(pr2, 'trHeight'); rows.push({ cells, height: h ? tw2px(+(wa(h, 'val') || 0)) : undefined, header: !!kid(pr2, 'tblHeader') });
    }
    const ncols = Math.max(widths.length, ...rows.map((r) => r.cells.reduce((a, c) => a + c.colSpan, 0)));
    while (widths.length < ncols) widths.push(100);
    return { k: 'tbl', rows, widths, style: 'grid', borders, header: look ? wa(look, 'firstRow') === '1' : false, bandRows: look ? wa(look, 'noHBand') === '0' : false, firstCol: look ? wa(look, 'firstColumn') === '1' : false, align: wa(kid(pr, 'jc'), 'val') || undefined };
  }
  paragraph(p: Element, styles: StyleDef[]): { p: Paragraph; sect?: Element } {
    const pr = readPpr(kid(p, 'pPr')); const inlines: Inline[] = [];
    const lst = pr.num && pr.num.numId ? (() => { const f = this.numFmt.get(pr.num!.numId)?.get(pr.num!.lvl); return { numId: pr.num!.numId, lvl: pr.num!.lvl, fmt: f?.fmt || 'decimal', text: f?.text || '•' }; })() : undefined;
    this.runs(p, {}, inlines, false, styles);
    const par: Paragraph = { k: 'p', style: pr.style && styles.some((s) => s.id === pr.style) ? pr.style : 'Normal', pp: pr.pp, inlines };
    if (lst && lst.fmt !== 'none') par.list = lst;
    return { p: par, sect: pr.sect };
  }
  emit(out: Inline[], i: Inline) {
    const f = this.frames[this.frames.length - 1];
    if (f && !f.block) { if (f.phase === 'result') f.result.push(i); return; }
    if (f && f.block && f.phase === 'instr') return;
    out.push(i);
  }
  endFrame(out: Inline[]) {
    const f = this.frames.pop(); if (!f) return;
    if (f.block) { this.bfClosed = this.bfCur; this.bfCur = null; return; }
    const instr = f.instr.trim(); const word = instr.split(/\s+/)[0].toUpperCase();
    let inl: Inline[];
    if (word === 'HYPERLINK') { const href = (instr.match(/"([^"]+)"/) || [])[1]; const an = instr.match(/\\l\s+"([^"]+)"/); inl = [{ k: 'link', href: an ? undefined : href, anchor: an ? an[1] : undefined, children: f.result }]; }
    else if (['PAGE', 'NUMPAGES', 'DATE', 'TIME', 'PAGEREF', 'REF', 'SEQ', 'FILENAME', 'AUTHOR', 'TITLE', 'SECTIONPAGES', 'SECTION', 'NUMWORDS'].includes(word)) inl = [{ k: 'field', instr, result: f.result.map((x) => (x.k === 't' ? x.text : '')).join(''), rp: (f.result.find((x) => x.k === 't') as any)?.rp || {} }];
    else inl = f.result;
    const parent = this.frames[this.frames.length - 1];
    for (const i of inl) { if (parent && !parent.block) { if (parent.phase === 'result') parent.result.push(i); } else out.push(i); }
  }
  runs(container: Element, rp: RunProps, out: Inline[], del: boolean, styles: StyleDef[]) {
    for (const c of kids(container)) {
      const n = ln(c);
      switch (n) {
        case 'pPr': case 'proofErr': case 'rPr': case 'permStart': case 'permEnd': case 'lastRenderedPageBreak': break;
        case 'r': this.run(c, del, out, styles); break;
        case 'hyperlink': {
          const inner: Inline[] = []; this.runs(c, rp, inner, del, styles);
          const rid = c.getAttribute('r:id'); const anchor = wa(c, 'anchor');
          const ch = inner.map((i) => (i.k === 't' ? { ...i, rp: { ...i.rp, cstyle: 'Hyperlink' } } : i));
          this.emit(out, rid ? { k: 'link', href: this.rels.get(rid)?.target || '', children: ch } : { k: 'link', anchor: anchor || '', children: ch });
          break;
        }
        case 'fldSimple': { const inner: Inline[] = []; this.runs(c, rp, inner, del, styles); this.emit(out, { k: 'field', instr: (wa(c, 'instr') || '').trim(), result: inner.map((x) => (x.k === 't' ? x.text : '')).join(''), rp: {} }); break; }
        case 'bookmarkStart': this.emit(out, { k: 'bmS', name: wa(c, 'name') || '', id: +(wa(c, 'id') || 0) }); break;
        case 'bookmarkEnd': this.emit(out, { k: 'bmE', id: +(wa(c, 'id') || 0) }); break;
        case 'commentRangeStart': { const id = 'c' + wa(c, 'id'); if (!this.replies.has(id)) this.emit(out, { k: 'cmtS', id }); break; }
        case 'commentRangeEnd': { const id = 'c' + wa(c, 'id'); if (!this.replies.has(id)) this.emit(out, { k: 'cmtE', id }); break; }
        case 'ins': case 'del': { const inner: Inline[] = []; this.runs(c, rp, inner, n === 'del', styles); this.emit(out, { k: 'rev', kind: n, rev: { id: +(wa(c, 'id') || 0), author: wa(c, 'author') || 'Author', date: wa(c, 'date') || '' }, children: inner }); break; }
        case 'smartTag': case 'sdtContent': case 'customXml': this.runs(c, rp, out, del, styles); break;
        case 'sdt': { const sc = kid(c, 'sdtContent'); if (sc) this.runs(sc, rp, out, del, styles); break; }
        case 'oMath': this.emit(out, { k: 'eq', latex: ommlToLatex(c) }); break;
        case 'oMathPara': for (const m of kids(c, 'oMath')) this.emit(out, { k: 'eq', latex: ommlToLatex(m) }); break;
        case 'AlternateContent': { const ch = kid(c, 'Choice') || kid(c, 'Fallback'); if (ch) { const fake = c.ownerDocument.createElementNS(null, 'r'); fake.appendChild(ch.cloneNode(true)); this.run(ch, del, out, styles, true); void fake; } break; }
        default: this.note('w:' + n);
      }
    }
  }
  run(r: Element, del: boolean, out: Inline[], styles: StyleDef[], alt = false) {
    const rp = readRpr(kid(r, 'rPr')); void styles;
    for (const c of kids(r)) {
      const n = ln(c);
      switch (n) {
        case 'rPr': break;
        case 't': case 'delText': { const t = c.textContent || ''; if (t) this.emit(out, { k: 't', text: t, rp }); break; }
        case 'tab': this.emit(out, { k: 't', text: '\t', rp }); break;
        case 'br': this.emit(out, { k: 'br', type: wa(c, 'type') === 'page' ? 'page' : 'line', rp }); break;
        case 'noBreakHyphen': this.emit(out, { k: 't', text: '-', rp }); break;
        case 'sym': { const ch = parseInt(wa(c, 'char') || '0', 16); if (ch) this.emit(out, { k: 't', text: String.fromCharCode(ch & 0xfff ? ch : ch), rp }); break; }
        case 'fldChar': {
          const t = wa(c, 'fldCharType');
          if (t === 'begin') this.frames.push({ instr: '', phase: 'instr', result: [], block: false, rp });
          else if (t === 'separate') { const f = this.frames[this.frames.length - 1]; if (f) { f.phase = 'result'; const w = f.instr.trim().split(/\s+/)[0].toUpperCase(); if (['TOC', 'BIBLIOGRAPHY', 'INDEX', 'TOF', 'TOA'].includes(w)) { f.block = true; this.bfCur = { instr: f.instr.trim(), kind: w.toLowerCase(), paras: [] }; } } }
          else if (t === 'end') this.endFrame(out);
          break;
        }
        case 'instrText': { const f = this.frames[this.frames.length - 1]; if (f && f.phase === 'instr') f.instr += c.textContent || ''; break; }
        case 'footnoteReference': this.emit(out, { k: 'fn', id: 'fn' + wa(c, 'id'), kind: 'fn' }); break;
        case 'endnoteReference': this.emit(out, { k: 'fn', id: 'en' + wa(c, 'id'), kind: 'en' }); break;
        case 'commentReference': case 'annotationRef': case 'footnoteRef': case 'endnoteRef': case 'separator': case 'continuationSeparator': case 'lastRenderedPageBreak': break;
        case 'drawing': this.drawing(c, rp, out); break;
        case 'AlternateContent': { const ch = kid(c, 'Choice') || kid(c, 'Fallback'); if (ch) this.run(ch, del, out, styles, true); break; }
        case 'pict': case 'object': this.note('w:' + n + ' (VML/OLE)'); this.emit(out, { k: 't', text: '[unsupported object]', rp }); break;
        default: if (alt) { /* choice children */ } this.note('w:' + n);
      }
    }
  }
  drawing(d: Element, rp: RunProps, out: Inline[]) {
    const host = kid(d, 'inline') || kid(d, 'anchor'); if (!host) return;
    const anchored = ln(host) === 'anchor';
    const ext = kid(host, 'extent'); const w = emuPx(ext?.getAttribute('cx') ?? null), h = emuPx(ext?.getAttribute('cy') ?? null);
    const docPr = kid(host, 'docPr'); const descr = docPr?.getAttribute('descr') || '';
    let wrap: Wrap = 'inline';
    if (anchored) {
      const behind = host.getAttribute('behindDoc') === '1'; const al = kid(kid(host, 'positionH'), 'align')?.textContent;
      if (kid(host, 'wrapSquare') || kid(host, 'wrapTight') || kid(host, 'wrapThrough')) wrap = al === 'right' ? 'square-r' : 'square-l'; else if (kid(host, 'wrapTopAndBottom')) wrap = 'tb'; else wrap = behind ? 'behind' : 'front';
    }
    if (descr.startsWith('AURAOBJ:')) { try { const o = JSON.parse(descr.slice(8)); this.emit(out, { k: 'obj', type: o.type, data: o.data, w: o.w || w, h: o.h || h, rp }); return; } catch { /* fallthrough */ } }
    const gd = kid(kid(host, 'graphic'), 'graphicData'); const uri = gd?.getAttribute('uri') || '';
    const blip = gd?.getElementsByTagNameNS('*', 'blip')[0];
    if (blip) {
      const rid = blip.getAttribute('r:embed') || ''; const src = this.media.get(rid);
      const sr = gd!.getElementsByTagNameNS('*', 'srcRect')[0]; const g = (k: string) => +(sr?.getAttribute(k) || 0) / 100000;
      const xf = gd!.getElementsByTagNameNS('*', 'xfrm')[0];
      this.emit(out, { k: 'img', src: src || '', w: w || 100, h: h || 100, alt: descr, wrap, rot: xf ? +(xf.getAttribute('rot') || 0) / 60000 : 0, crop: [g('t'), g('r'), g('b'), g('l')], rp });
      return;
    }
    if (uri.includes('wordprocessingShape')) {
      const sp = gd!.getElementsByTagNameNS('*', 'spPr')[0]; const prst = sp?.getElementsByTagNameNS('*', 'prstGeom')[0]?.getAttribute('prst') || 'rect';
      const inv: Record<string, string> = { rect: 'rect', roundRect: 'round', ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon', star5: 'star', line: 'line', straightConnector1: 'arrow', rightArrow: 'rarrow', wedgeRectCallout: 'callout' };
      const fillC = kids(sp, 'solidFill')[0]?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val'); const ln2 = kid(sp, 'ln'); const stC = ln2?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
      const text = Array.from(gd!.getElementsByTagNameNS('*', 'p')).map((p) => Array.from(p.getElementsByTagNameNS('*', 't')).map((t) => t.textContent).join('')).join('\n');
      if (!inv[prst]) this.note(`shape:${prst}`);
      this.emit(out, { k: 'obj', type: 'shape', data: { shape: inv[prst] || 'rect', fill: fillC ? '#' + fillC : 'none', stroke: stC ? '#' + stC : 'none', sw: '1.5', text }, w, h, rp });
      return;
    }
    this.note(uri.includes('chart') ? 'drawing:chart (DrawingML chart not rendered)' : uri.includes('diagram') ? 'drawing:SmartArt (not rendered)' : 'drawing:' + uri);
    this.emit(out, { k: 't', text: '[unsupported drawing]', rp });
  }
}
export async function readDocx(data: ArrayBuffer | Uint8Array): Promise<DocModel> { return new Reader().load(data); }
