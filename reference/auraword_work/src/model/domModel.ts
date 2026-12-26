// Editor DOM (canonical schema) <-> structured document model.
import type { Block, Cell, CommentData, DocModel, DocProps, Inline, ListInfo, NoteData, Paragraph, ParaProps, RunProps, Section, SectionProps, StyleDef, Table, Wrap } from './types';
import { defaultSection, esc, pt2px, px2pt } from './types';
import { eqHtml, imageBoxHtml, objectHtml } from './objects';

export const toHex = (c: string | undefined | null): string | undefined => {
  if (!c) return undefined; c = c.trim();
  const m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (m) { if (m[4] !== undefined && +m[4] === 0) return undefined; return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); }
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return ('#' + c.slice(1).split('').map((x) => x + x).join('')).toUpperCase();
  const named: Record<string, string> = { black: '#000000', white: '#FFFFFF', red: '#FF0000', yellow: '#FFFF00', blue: '#0000FF', green: '#008000' };
  return named[c.toLowerCase()];
};
const num = (v: string | null | undefined): number | undefined => { if (!v) return undefined; const n = parseFloat(v); return isNaN(n) ? undefined : n; };
const lenPx = (v: string | null | undefined): number | undefined => { const n = num(v); if (n === undefined) return undefined; return v!.endsWith('pt') ? pt2px(n) : v!.endsWith('cm') ? n * 37.795 : v!.endsWith('in') ? n * 96 : n; };
const lenPt = (v: string | null | undefined): number | undefined => { const n = num(v); if (n === undefined) return undefined; return v!.endsWith('pt') ? n : v!.endsWith('px') ? px2pt(n) : n; };

export function secAttrs(p: SectionProps): string {
  return `data-sid="${p.id}" data-pw="${p.w}" data-ph="${p.h}" data-mt="${p.mt}" data-mb="${p.mb}" data-ml="${p.ml}" data-mr="${p.mr}" data-cols="${p.cols}" data-colgap="${p.colGap}" data-titlepg="${p.titlePg ? 1 : 0}" data-evenodd="${p.evenOdd ? 1 : 0}" data-pgstart="${p.pgStart}" data-pgfmt="${p.pgFmt}" data-orient="${p.orient}" data-lnnum="${p.lnNum ? 1 : 0}" data-brk="${p.brk}"${p.bg ? ` data-bg="${p.bg}"` : ''}`;
}
export function readSec(el: HTMLElement): SectionProps {
  const d = el.dataset, def = defaultSection(d.sid || 's1');
  return { id: d.sid || def.id, w: +(d.pw || def.w), h: +(d.ph || def.h), mt: +(d.mt ?? def.mt), mb: +(d.mb ?? def.mb), ml: +(d.ml ?? def.ml), mr: +(d.mr ?? def.mr), cols: +(d.cols || 1), colGap: +(d.colgap || 48), titlePg: d.titlepg === '1', evenOdd: d.evenodd === '1', pgStart: +(d.pgstart || 0), pgFmt: d.pgfmt || 'decimal', orient: d.orient === 'landscape' ? 'landscape' : 'portrait', lnNum: d.lnnum === '1', bg: d.bg, brk: d.brk || 'nextPage' };
}

// ---------------- DOM -> model ----------------
function elementRp(el: HTMLElement): RunProps {
  const rp: RunProps = {}; const t = el.tagName;
  if (t === 'B' || t === 'STRONG') rp.b = true;
  if (t === 'I' || t === 'EM') rp.i = true;
  if (t === 'U') rp.u = 'single';
  if (t === 'S' || t === 'STRIKE') rp.strike = true;
  if (t === 'SUB') rp.sub = true;
  if (t === 'SUP') rp.sup = true;
  if (t === 'FONT') { const c = toHex(el.getAttribute('color')); if (c) rp.color = c; const f = el.getAttribute('face'); if (f) rp.font = f; }
  const s = el.style; if (!s || !s.length) return rp;
  if (s.fontWeight) rp.b = s.fontWeight === 'bold' || +s.fontWeight >= 600;
  if (s.fontStyle) rp.i = s.fontStyle === 'italic';
  const td = (s.textDecorationLine || s.textDecoration || '') + ' ' + (s.getPropertyValue('text-decoration-line') || '');
  if (/underline/.test(td)) { const st = s.getPropertyValue('text-decoration-style') || (s.textDecoration.match(/double|dotted|dashed|wavy/) || [''])[0]; rp.u = st === 'double' ? 'double' : st === 'dotted' ? 'dotted' : st === 'dashed' ? 'dash' : st === 'wavy' ? 'wave' : 'single'; }
  if (/line-through/.test(td)) rp.strike = true;
  const col = toHex(s.color); if (col) rp.color = col;
  const bg = toHex(s.backgroundColor); if (bg) rp.hl = bg;
  if (s.fontFamily) rp.font = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
  if (s.fontSize) { const pt = lenPt(s.fontSize); if (pt) rp.size = Math.round(pt * 2) / 2; }
  if (s.verticalAlign === 'sub') rp.sub = true; if (s.verticalAlign === 'super') rp.sup = true;
  if (s.textTransform === 'uppercase') rp.caps = true;
  if (s.fontVariant === 'small-caps' || s.fontVariantCaps === 'small-caps') rp.smallCaps = true;
  if (el.dataset?.cs) rp.cstyle = el.dataset.cs;
  return rp;
}
const mergeRp = (a: RunProps, b: RunProps): RunProps => ({ ...a, ...b });
const clean = (s: string) => s.replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '');

export function parseInlines(node: Node, rp: RunProps, out: Inline[]) {
  node.childNodes.forEach((ch, idx, all) => {
    if (ch.nodeType === 3) { const t = clean(ch.textContent || ''); if (t) out.push({ k: 't', text: t, rp }); return; }
    if (ch.nodeType !== 1) return;
    const el = ch as HTMLElement, cl = el.classList;
    if (cl.contains('pgbreak') || cl.contains('sheet') || cl.contains('hf-src') || cl.contains('note-src')) return;
    if (el.tagName === 'BR') { if (idx === all.length - 1 && !(all[idx - 1] as HTMLElement | undefined)?.tagName?.match(/^BR$/)) return; out.push({ k: 'br', type: 'line', rp }); return; }
    if (cl.contains('tl')) { out.push({ k: 't', text: '\t', rp }); return; }
    if (cl.contains('pbk')) { out.push({ k: 'br', type: 'page', rp }); return; }
    if (cl.contains('fnref')) { out.push({ k: 'fn', id: el.dataset.fn || '', kind: (el.dataset.kind as 'fn' | 'en') || 'fn' }); return; }
    if (cl.contains('cmt')) { out.push({ k: 'cmtS', id: el.dataset.cid || '' }); parseInlines(el, rp, out); out.push({ k: 'cmtE', id: el.dataset.cid || '' }); return; }
    if (cl.contains('bm')) { const id = +(el.dataset.bid || 0) || Math.floor(Math.random() * 1e6); out.push({ k: 'bmS', name: el.dataset.bm || '', id }); parseInlines(el, rp, out); out.push({ k: 'bmE', id }); return; }
    if (cl.contains('fld')) { out.push({ k: 'field', instr: el.dataset.instr || '', result: clean(el.textContent || ''), rp }); return; }
    if (cl.contains('rev')) { const ch2: Inline[] = []; parseInlines(el, rp, ch2); out.push({ k: 'rev', kind: el.tagName === 'INS' ? 'ins' : 'del', rev: { id: +(el.dataset.rid || 0), author: el.dataset.author || 'Author', date: el.dataset.date || new Date().toISOString() }, children: ch2 }); return; }
    const ob = el.dataset?.obj;
    if (ob) {
      const w = +(el.dataset.w || 100), h = +(el.dataset.h || 100);
      if (ob === 'image') { const img = el.querySelector('img'); out.push({ k: 'img', src: img?.getAttribute('src') || '', w, h, alt: img?.getAttribute('alt') || '', wrap: (el.dataset.wrap as Wrap) || 'inline', rot: +(el.dataset.rot || 0), crop: (el.dataset.crop || '0,0,0,0').split(',').map(Number), border: el.dataset.border || undefined, rp }); }
      else if (ob === 'eq') out.push({ k: 'eq', latex: el.dataset.latex || '' });
      else { const data: Record<string, string> = {}; for (const [k, v] of Object.entries(el.dataset)) if (!['obj', 'w', 'h'].includes(k) && v !== undefined) data[k] = v; out.push({ k: 'obj', type: ob, data, w, h, rp }); }
      return;
    }
    if (el.tagName === 'A') { const href = el.getAttribute('href') || ''; const c2: Inline[] = []; parseInlines(el, mergeRp(rp, { cstyle: 'Hyperlink' }), c2); out.push(href.startsWith('#') ? { k: 'link', anchor: href.slice(1), children: c2 } : { k: 'link', href, children: c2 }); return; }
    if (['UL', 'OL', 'TABLE', 'P', 'DIV'].includes(el.tagName) && !cl.contains('obj')) { parseInlines(el, rp, out); return; }
    parseInlines(el, mergeRp(rp, elementRp(el)), out);
  });
}
function parsePp(el: HTMLElement): ParaProps {
  const s = el.style, pp: ParaProps = {};
  const al = s.textAlign; if (al === 'center' || al === 'right' || al === 'justify' || al === 'left') pp.align = al;
  if (s.marginLeft) pp.left = lenPx(s.marginLeft); if (s.marginRight) pp.right = lenPx(s.marginRight); if (s.textIndent) pp.first = lenPx(s.textIndent);
  if (s.marginTop) pp.before = lenPt(s.marginTop); if (s.marginBottom) pp.after = lenPt(s.marginBottom);
  if (s.lineHeight && s.lineHeight !== 'normal') { if (/pt|px/.test(s.lineHeight)) { pp.line = lenPt(s.lineHeight); pp.lineRule = el.dataset.lrule === 'atLeast' ? 'atLeast' : 'exact'; } else { pp.line = parseFloat(s.lineHeight); pp.lineRule = 'auto'; } }
  const bg = toHex(s.backgroundColor); if (bg) pp.shade = bg;
  if (el.dataset.pbd) pp.border = el.dataset.pbd;
  if (el.dataset.pbb === '1') pp.pageBreakBefore = true;
  return pp;
}
const styleOf = (el: HTMLElement) => el.dataset.style || (/^H[1-6]$/.test(el.tagName) ? 'Heading' + el.tagName[1] : el.tagName === 'BLOCKQUOTE' ? 'Quote' : 'Normal');
function para(el: HTMLElement, list?: ListInfo): Paragraph {
  const inlines: Inline[] = []; parseInlines(el, {}, inlines);
  const p: Paragraph = { k: 'p', style: styleOf(el), pp: parsePp(el), inlines };
  if (list) { p.list = list; if (p.style === 'Normal') p.style = 'ListParagraph'; }
  return p;
}
const LS: Record<string, string> = { decimal: 'decimal', 'lower-alpha': 'lowerLetter', 'upper-alpha': 'upperLetter', 'lower-roman': 'lowerRoman', 'upper-roman': 'upperRoman', disc: 'bullet', circle: 'bullet', square: 'bullet' };
const LSTEXT: Record<string, string> = { disc: '•', circle: 'o', square: '▪' };
export interface ParseCtx { numId: number }
function parseList(el: HTMLElement, lvl: number, numId: number, out: Block[]) {
  const ls = el.style.listStyleType || (el.tagName === 'OL' ? 'decimal' : lvl % 3 === 0 ? 'disc' : lvl % 3 === 1 ? 'circle' : 'square');
  for (const li of Array.from(el.children) as HTMLElement[]) {
    if (li.tagName !== 'LI') continue;
    const lst = li.style.listStyleType || ls;
    const holder = li.cloneNode(false) as HTMLElement;
    const nested: HTMLElement[] = [];
    li.childNodes.forEach((c) => { if (c.nodeType === 1 && ['UL', 'OL'].includes((c as HTMLElement).tagName)) nested.push(c as HTMLElement); else holder.appendChild(c.cloneNode(true)); });
    const hasContent = (holder.textContent || '').trim() || holder.querySelector('img,.obj,.fnref');
    if (hasContent || !nested.length) {
      const p = para(holder, { numId, lvl, fmt: LS[lst] || 'decimal', text: LSTEXT[lst] || '•' });
      if (lst === 'none') delete p.list;
      out.push(p);
    }
    nested.forEach((n) => parseList(n, lvl + 1, numId, out));
  }
}
function parseTable(t: HTMLElement): Table {
  const rows: Table['rows'] = [];
  const widths = Array.from(t.querySelectorAll(':scope > colgroup > col')).map((c) => lenPx((c as HTMLElement).style.width) || 100);
  t.querySelectorAll(':scope > tbody > tr, :scope > thead > tr, :scope > tr').forEach((tr) => {
    const tre = tr as HTMLElement; if (tre.classList.contains('pgbreak')) return;
    const cells: Cell[] = [];
    Array.from(tre.children).forEach((c) => {
      const td = c as HTMLElement; if (!/^(TD|TH)$/.test(td.tagName)) return;
      const blocks = parseBlocks(td);
      cells.push({ blocks: blocks.length ? blocks : [{ k: 'p', style: 'Normal', pp: {}, inlines: [] }], colSpan: +(td.getAttribute('colspan') || 1), rowSpan: +(td.getAttribute('rowspan') || 1), shade: toHex(td.style.backgroundColor), valign: td.style.verticalAlign || undefined, borders: td.dataset.cb || undefined, textDir: td.dataset.dir || undefined });
    });
    rows.push({ cells, height: lenPx(tre.style.height), header: tre.dataset.hdr === '1' });
  });
  return { k: 'tbl', rows, widths, style: t.dataset.tstyle || 'grid', borders: t.dataset.bd || 'all|1|#000000', header: t.dataset.header === '1', bandRows: t.dataset.band === '1', firstCol: t.dataset.firstcol === '1', align: t.dataset.talign };
}
let numCounter = 1;
export function parseBlocks(container: Element): Block[] {
  const out: Block[] = []; let stray: HTMLElement | null = null;
  const flush = () => { if (stray) { const p = para(stray); if (p.inlines.length) out.push(p); stray = null; } };
  container.childNodes.forEach((n) => {
    if (n.nodeType === 3) { if ((n.textContent || '').trim()) { stray = stray || document.createElement('p'); stray.appendChild(n.cloneNode(true)); } return; }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement, cl = el.classList;
    if (cl.contains('pgbreak') || cl.contains('sheet') || cl.contains('hf-src') || cl.contains('note-src') || cl.contains('pgsp')) return;
    const tag = el.tagName;
    if (['SPAN', 'A', 'B', 'I', 'U', 'STRONG', 'EM', 'FONT', 'SUB', 'SUP', 'INS', 'DEL', 'S', 'IMG', 'BR'].includes(tag)) { flush(); stray = document.createElement('p'); stray.appendChild(el.cloneNode(true)); flush(); return; }
    flush();
    if (tag === 'UL' || tag === 'OL') { parseList(el, 0, numCounter++, out); return; }
    if (tag === 'TABLE') { out.push(parseTable(el)); return; }
    if (tag === 'DIV' && (cl.contains('bfield') || el.querySelector(':scope > p, :scope > ul, :scope > ol, :scope > table, :scope > div'))) {
      const inner = parseBlocks(el);
      if (cl.contains('bfield')) inner.forEach((b, i) => { if (b.k === 'p') { (b as any).bf = { instr: el.dataset.instr || '', kind: el.dataset.kind || '', pos: inner.length === 1 ? 'only' : i === 0 ? 'first' : i === inner.length - 1 ? 'last' : 'mid' }; } });
      out.push(...inner); return;
    }
    out.push(para(el));
  });
  flush();
  return out;
}
export interface DomCtx { styles: StyleDef[]; comments: CommentData[]; props: DocProps; trackRevisions: boolean }
export function parseDocument(root: HTMLElement, ctx: DomCtx): DocModel {
  numCounter = 1;
  const sections: Section[] = [];
  root.querySelectorAll(':scope > .sec').forEach((s) => {
    const el = s as HTMLElement; const hf: Record<string, Block[]> = {};
    el.querySelectorAll(':scope > .hf-src').forEach((h) => { const b = parseBlocks(h); if (b.length) hf[(h as HTMLElement).dataset.hf || ''] = b; });
    sections.push({ props: readSec(el), hf, blocks: parseBlocks(el) });
  });
  const notes: NoteData[] = [];
  root.querySelectorAll(':scope > .note-src').forEach((n) => notes.push({ id: (n as HTMLElement).dataset.fn || '', kind: ((n as HTMLElement).dataset.kind as 'fn' | 'en') || 'fn', blocks: parseBlocks(n) }));
  const used = new Set<string>(); root.querySelectorAll('.cmt').forEach((c) => used.add((c as HTMLElement).dataset.cid || ''));
  return { sections, styles: ctx.styles, comments: ctx.comments.filter((c) => used.has(c.id) || (c.parent && used.has(c.parent))), notes, props: ctx.props, trackRevisions: ctx.trackRevisions, unsupported: [] };
}

// ---------------- model -> HTML ----------------
export function rpCss(rp: RunProps): string {
  const c: string[] = [];
  if (rp.b !== undefined) c.push(`font-weight:${rp.b ? 700 : 400}`);
  if (rp.i !== undefined) c.push(`font-style:${rp.i ? 'italic' : 'normal'}`);
  const dec: string[] = [];
  if (rp.u) dec.push('underline'); if (rp.strike) dec.push('line-through');
  if (dec.length) { c.push(`text-decoration-line:${dec.join(' ')}`); if (rp.u && rp.u !== 'single') c.push(`text-decoration-style:${rp.u === 'double' ? 'double' : rp.u === 'dotted' ? 'dotted' : rp.u === 'dash' ? 'dashed' : 'wavy'}`); }
  if (rp.color) c.push(`color:${rp.color}`);
  if (rp.hl) c.push(`background-color:${rp.hl}`);
  if (rp.font) c.push(`font-family:'${rp.font.replace(/'/g, '')}',Carlito,Arial,sans-serif`);
  if (rp.size) c.push(`font-size:${rp.size}pt`);
  if (rp.sub) c.push('vertical-align:sub;font-size:smaller'); if (rp.sup) c.push('vertical-align:super;font-size:smaller');
  if (rp.caps) c.push('text-transform:uppercase'); if (rp.smallCaps) c.push('font-variant:small-caps');
  return c.join(';');
}
export function inlineHtml(i: Inline): string {
  switch (i.k) {
    case 't': { const css = rpCss(i.rp); const t = esc(i.text); return css || i.rp.cstyle ? `<span${i.rp.cstyle ? ` data-cs="${i.rp.cstyle}"` : ''}${css ? ` style="${css}"` : ''}>${t}</span>` : t; }
    case 'br': return i.type === 'page' ? '<span class="pbk" contenteditable="false"></span>' : '<br>';
    case 'tab': return '<span style="display:inline-block;width:48px"></span>';
    case 'img': return imageBoxHtml({ src: i.src, w: i.w, h: i.h, alt: i.alt, wrap: i.wrap, rot: i.rot, crop: i.crop, border: i.border });
    case 'obj': return objectHtml(i.type, i.data, i.w, i.h, i.data.wrap || 'inline');
    case 'eq': return eqHtml(i.latex);
    case 'link': { const c = i.children.map(inlineHtml).join(''); return `<a href="${esc(i.anchor ? '#' + i.anchor : i.href || '')}">${c}</a>`; }
    case 'bmS': return `<span class="bm" data-bm="${esc(i.name)}" data-bid="${i.id}">`;
    case 'bmE': return '</span>';
    case 'cmtS': return `<span class="cmt" data-cid="${esc(i.id)}">`;
    case 'cmtE': return '</span>';
    case 'rev': return `<${i.kind} class="rev" data-rid="${i.rev.id}" data-author="${esc(i.rev.author)}" data-date="${esc(i.rev.date)}">${i.children.map(inlineHtml).join('')}</${i.kind}>`;
    case 'fn': return `<sup class="fnref" data-fn="${esc(i.id)}" data-kind="${i.kind}" contenteditable="false">*</sup>`;
    case 'field': return `<span class="fld" data-instr="${esc(i.instr)}" contenteditable="false">${esc(i.result)}</span>`;
  }
}
// Balanced rendering of bmS/bmE & cmtS/cmtE markers (they are flat markers in the model, may cross nodes).
function inlinesHtml(list: Inline[]): string {
  let s = ''; const open: string[] = [];
  const stack: { key: string; close: string }[] = [];
  for (const i of list) {
    if (i.k === 'bmS' || i.k === 'cmtS') { s += inlineHtml(i); stack.push({ key: i.k + (i.k === 'bmS' ? i.id : i.id), close: '</span>' }); }
    else if (i.k === 'bmE' || i.k === 'cmtE') { const key = (i.k === 'bmE' ? 'bmS' : 'cmtS') + i.id; const idx = stack.map((x) => x.key).lastIndexOf(key); if (idx >= 0) { stack.splice(idx, 1); s += '</span>'; } }
    else s += inlineHtml(i);
  }
  void open;
  while (stack.length) { stack.pop(); s += '</span>'; }
  return s;
}
export const paraStyleAttr = (pp: ParaProps) => {
  const c: string[] = [];
  if (pp.align) c.push(`text-align:${pp.align}`); if (pp.left !== undefined) c.push(`margin-left:${pp.left}px`); if (pp.right !== undefined) c.push(`margin-right:${pp.right}px`); if (pp.first !== undefined) c.push(`text-indent:${pp.first}px`);
  if (pp.before !== undefined) c.push(`margin-top:${pp.before}pt`); if (pp.after !== undefined) c.push(`margin-bottom:${pp.after}pt`);
  if (pp.line !== undefined) c.push(pp.lineRule === 'auto' || !pp.lineRule ? `line-height:${pp.line}` : `line-height:${pp.line}pt`);
  if (pp.shade) c.push(`background-color:${pp.shade}`);
  return c.length ? ` style="${c.join(';')}"` : '';
};
const paraAttrs = (p: Paragraph) => ` data-style="${p.style}"${p.pp.border ? ` data-pbd="${esc(p.pp.border)}"` : ''}${p.pp.pageBreakBefore ? ' data-pbb="1"' : ''}${data(p)}${paraStyleAttr(p.pp)}`;
const data = (_p: Paragraph) => '';
const LSR: Record<string, string> = { decimal: 'decimal', lowerLetter: 'lower-alpha', upperLetter: 'upper-alpha', lowerRoman: 'lower-roman', upperRoman: 'upper-roman' };
function tableHtml(t: Table, w: number): string {
  const widths = t.widths.length ? t.widths : [];
  const total = widths.reduce((a, b) => a + b, 0) || w;
  let s = `<table class="tbl" data-tstyle="${t.style}" data-bd="${esc(t.borders)}" data-header="${t.header ? 1 : 0}" data-band="${t.bandRows ? 1 : 0}" data-firstcol="${t.firstCol ? 1 : 0}"${t.align ? ` data-talign="${t.align}"` : ''} style="width:${total}px"><colgroup>${widths.map((x) => `<col style="width:${x}px">`).join('')}</colgroup><tbody>`;
  for (const r of t.rows) {
    s += `<tr${r.header ? ' data-hdr="1"' : ''}${r.height ? ` style="height:${r.height}px"` : ''}>`;
    for (const c of r.cells) {
      const st = [c.shade ? `background-color:${c.shade}` : '', c.valign ? `vertical-align:${c.valign}` : ''].filter(Boolean).join(';');
      s += `<td${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''}${c.rowSpan > 1 ? ` rowspan="${c.rowSpan}"` : ''}${c.borders ? ` data-cb="${esc(c.borders)}"` : ''}${c.textDir ? ` data-dir="${c.textDir}"` : ''}${st ? ` style="${st}"` : ''}>${blocksHtml(c.blocks, w)}</td>`;
    }
    s += '</tr>';
  }
  return s + '</tbody></table>';
}
export function blocksHtml(blocks: Block[], w = 600): string {
  let s = ''; const stack: { numId: number; tag: string }[] = []; let inBf: string | null = null;
  const closeLevel = () => { const t = stack.pop()!; s += `</li></${t.tag}>`; };
  const closeAll = () => { while (stack.length) closeLevel(); };
  for (const b of blocks) {
    const bf = (b as any).bf as { instr: string; kind: string; pos: string } | undefined;
    if (b.k === 'p' && b.list) {
      const L = b.list;
      if (stack.length && stack[0].numId !== L.numId) closeAll();
      while (stack.length > L.lvl + 1) closeLevel();
      if (stack.length === L.lvl + 1) s += '</li>';
      while (stack.length < L.lvl + 1) {
        const bullet = L.fmt === 'bullet'; const tag = bullet ? 'ul' : 'ol';
        const lst = bullet ? (L.text === 'o' || L.text === '○' ? 'circle' : L.text === '▪' || L.text === '■' || L.text === '' ? 'square' : 'disc') : LSR[L.fmt] || 'decimal';
        if (stack.length > 0 && stack.length < L.lvl) s += '<li style="list-style:none">';
        s += `<${tag} style="list-style-type:${lst}">`; stack.push({ numId: L.numId, tag });
        if (stack.length < L.lvl + 1) s += '<li style="list-style:none">';
      }
      s += `<li${paraAttrs(b)}>${inlinesHtml(b.inlines) || '<br>'}`;
      continue;
    }
    closeAll();
    if (bf && bf.pos !== undefined && inBf === null) { s += `<div class="bfield" data-instr="${esc(bf.instr)}" data-kind="${esc(bf.kind)}" contenteditable="false">`; inBf = 'open'; }
    if (b.k === 'tbl') s += tableHtml(b, w);
    else {
      const h = inlinesHtml(b.inlines);
      const pb = b.inlines.length === 1 && b.inlines[0].k === 'br' && b.inlines[0].type === 'page';
      s += `<p${paraAttrs(b)}${pb ? ' class="pbp"' : ''}>${h || '<br>'}</p>`;
    }
    if (bf && inBf && (bf.pos === 'last' || bf.pos === 'only')) { s += '</div>'; inBf = null; }
  }
  closeAll(); if (inBf) s += '</div>';
  return s;
}
export function sectionHtml(sec: Section): string {
  const hf = Object.entries(sec.hf).map(([k, v]) => `<div class="hf-src" data-hf="${k}" contenteditable="false" hidden>${blocksHtml(v)}</div>`).join('');
  const cw = sec.props.w - sec.props.ml - sec.props.mr;
  return `<div class="sec" ${secAttrs(sec.props)}>${hf}${blocksHtml(sec.blocks, cw) || '<p data-style="Normal"><br></p>'}</div>`;
}
export function modelToHtml(m: DocModel): string {
  const notes = m.notes.map((n) => `<div class="note-src" data-fn="${esc(n.id)}" data-kind="${n.kind}" contenteditable="false" hidden>${blocksHtml(n.blocks)}</div>`).join('');
  return m.sections.map(sectionHtml).join('') + notes;
}
