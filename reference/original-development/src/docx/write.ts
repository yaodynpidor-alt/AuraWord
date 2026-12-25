import JSZip from 'jszip';
import type { Block, CommentData, DocModel, Inline, Paragraph, ParaProps, RunProps, Section, SectionProps, StyleDef, Table } from '../model/types';
import { esc, px2tw } from '../model/types';
import { parseLatex, toOMML } from '../model/math';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"';
const EMU = 9525;
const hex = (c?: string) => (c || '').replace('#', '').toUpperCase();

export function walkInlines(list: Inline[], fn: (i: Inline) => void) { for (const i of list) { fn(i); if (i.k === 'link' || i.k === 'rev') walkInlines(i.children, fn); } }
export function walkBlocks(blocks: Block[], fn: (b: Paragraph) => void) { for (const b of blocks) { if (b.k === 'p') fn(b); else b.rows.forEach((r) => r.cells.forEach((c) => walkBlocks(c.blocks, fn))); } }
export function walkModel(m: DocModel, fn: (i: Inline) => void) {
  const f = (b: Block[]) => walkBlocks(b, (p) => walkInlines(p.inlines, fn));
  m.sections.forEach((s) => { f(s.blocks); Object.values(s.hf).forEach(f); }); m.notes.forEach((n) => f(n.blocks));
}
export function rPr(rp: RunProps, extra = ''): string {
  let s = '';
  if (rp.cstyle) s += `<w:rStyle w:val="${rp.cstyle}"/>`;
  if (rp.font) s += `<w:rFonts w:ascii="${esc(rp.font)}" w:hAnsi="${esc(rp.font)}" w:cs="${esc(rp.font)}"/>`;
  if (rp.b !== undefined) s += `<w:b w:val="${rp.b ? 1 : 0}"/>`;
  if (rp.i !== undefined) s += `<w:i w:val="${rp.i ? 1 : 0}"/>`;
  if (rp.caps) s += '<w:caps/>'; if (rp.smallCaps) s += '<w:smallCaps/>';
  if (rp.strike) s += '<w:strike/>';
  if (rp.color) s += `<w:color w:val="${hex(rp.color)}"/>`;
  if (rp.size) s += `<w:sz w:val="${Math.round(rp.size * 2)}"/><w:szCs w:val="${Math.round(rp.size * 2)}"/>`;
  if (rp.u) s += `<w:u w:val="${rp.u}"/>`;
  if (rp.hl) s += `<w:shd w:val="clear" w:color="auto" w:fill="${hex(rp.hl)}"/>`;
  if (rp.sub) s += '<w:vertAlign w:val="subscript"/>'; if (rp.sup) s += '<w:vertAlign w:val="superscript"/>';
  s += extra;
  return s ? `<w:rPr>${s}</w:rPr>` : '';
}
function pPrInner(pp: ParaProps): string {
  let s = '';
  if (pp.keepNext) s += '<w:keepNext/>'; if (pp.keepLines) s += '<w:keepLines/>'; if (pp.pageBreakBefore) s += '<w:pageBreakBefore/>';
  return s;
}
function pPrTail(pp: ParaProps): string {
  let s = '';
  if (pp.border?.startsWith('tb:')) s += `<w:pBdr><w:top w:val="single" w:sz="4" w:space="10" w:color="${hex(pp.border.slice(3))}"/><w:bottom w:val="single" w:sz="4" w:space="10" w:color="${hex(pp.border.slice(3))}"/></w:pBdr>`;
  if (pp.shade) s += `<w:shd w:val="clear" w:color="auto" w:fill="${hex(pp.shade)}"/>`;
  const sp: string[] = [];
  if (pp.before !== undefined) sp.push(`w:before="${Math.round(pp.before * 20)}"`); if (pp.after !== undefined) sp.push(`w:after="${Math.round(pp.after * 20)}"`);
  if (pp.line !== undefined) sp.push(pp.lineRule === 'exact' || pp.lineRule === 'atLeast' ? `w:line="${Math.round(pp.line * 20)}" w:lineRule="${pp.lineRule}"` : `w:line="${Math.round(pp.line * 240)}" w:lineRule="auto"`);
  if (sp.length) s += `<w:spacing ${sp.join(' ')}/>`;
  const ind: string[] = [];
  if (pp.left !== undefined) ind.push(`w:left="${px2tw(pp.left)}"`); if (pp.right !== undefined) ind.push(`w:right="${px2tw(pp.right)}"`);
  if (pp.first !== undefined) ind.push(pp.first < 0 ? `w:hanging="${px2tw(-pp.first)}"` : `w:firstLine="${px2tw(pp.first)}"`);
  if (ind.length) s += `<w:ind ${ind.join(' ')}/>`;
  if (pp.align) s += `<w:jc w:val="${pp.align === 'justify' ? 'both' : pp.align}"/>`;
  return s;
}
const BORDER_KINDS = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'] as const;
function bordersXml(spec: string, tag = 'w:tblBorders'): string {
  const [kind, w = '1', c = '#000000'] = spec.split('|'); const sz = Math.max(2, Math.round(+w * 6));
  const on = (k: string) => kind === 'all' || (kind === 'box' && ['top', 'left', 'bottom', 'right'].includes(k)) || (kind === 'inside' && k.startsWith('inside')) || kind === k;
  return `<${tag}>` + BORDER_KINDS.map((k) => `<w:${k} w:val="${on(k) ? 'single' : 'nil'}" w:sz="${sz}" w:space="0" w:color="${hex(c)}"/>`).join('') + `</${tag}>`;
}

const GRAPHIC_PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const PRST: Record<string, string> = { rect: 'rect', round: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', pentagon: 'pentagon', hexagon: 'hexagon', star: 'star5', line: 'line', arrow: 'straightConnector1', rarrow: 'rightArrow', callout: 'wedgeRectCallout' };
class Ctx {
  rels: { id: string; type: string; target: string; ext?: boolean }[] = [];
  media = new Map<string, Uint8Array>(); mediaCount = 0; rid = 10; bm = 1; revId = 1000; docPr = 1;
  cmtIds = new Map<string, number>(); startDone = new Set<string>(); cmtEnd = new Map<string, number>();
  fnIds = new Map<string, number>(); raster = new Map<Inline, Uint8Array>();
  numbering = new Map<number, Map<number, { fmt: string; text: string }>>();
  comments: CommentData[] = []; children = new Map<string, CommentData[]>();
  addRel(type: string, target: string, ext = false) { const id = `rId${this.rid++}`; this.rels.push({ id, type, target, ext }); return id; }
  addMedia(bytes: Uint8Array, ext: string) { const name = `image${++this.mediaCount}.${ext}`; this.media.set(name, bytes); return this.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', `media/${name}`); }
}
function dataUrl(src: string): { bytes: Uint8Array; ext: string } | null {
  const m = src.match(/^data:image\/([a-z0-9+.-]+);base64,(.*)$/is); if (!m) return null;
  const bin = atob(m[2]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const e = m[1].toLowerCase(); return { bytes, ext: e === 'jpeg' ? 'jpg' : e.startsWith('svg') ? 'svg' : e };
}
function drawing(ctx: Ctx, kind: 'pic' | 'shape', o: { w: number; h: number; wrap: string; rid?: string; alt: string; crop?: number[]; rot?: number; inner?: string; name: string }): string {
  const cx = Math.round(o.w * EMU), cy = Math.round(o.h * EMU), id = ctx.docPr++;
  const rot = o.rot ? ` rot="${Math.round(o.rot * 60000)}"` : '';
  let graphic: string;
  if (kind === 'pic') {
    const [t, r, b, l] = o.crop || [0, 0, 0, 0]; const sr = t || r || b || l ? `<a:srcRect l="${Math.round(l * 100000)}" t="${Math.round(t * 100000)}" r="${Math.round(r * 100000)}" b="${Math.round(b * 100000)}"/>` : '';
    graphic = `<a:graphic><a:graphicData uri="${GRAPHIC_PIC}"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(o.name)}" descr="${esc(o.alt)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${o.rid}"/>${sr}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm${rot}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  } else graphic = `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">${o.inner}</a:graphicData></a:graphic>`;
  const docPr = `<wp:docPr id="${id}" name="${esc(o.name)}" descr="${esc(o.alt)}"/><wp:cNvGraphicFramePr/>`;
  if (o.wrap === 'inline') return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>${docPr}${graphic}</wp:inline></w:drawing></w:r>`;
  const side = o.wrap === 'square-l' ? 'left' : o.wrap === 'square-r' ? 'right' : 'center';
  const wrapEl = o.wrap.startsWith('square') ? '<wp:wrapSquare wrapText="bothSides"/>' : o.wrap === 'tb' ? '<wp:wrapTopAndBottom/>' : '<wp:wrapNone/>';
  return `<w:r><w:drawing><wp:anchor distT="45720" distB="45720" distL="114300" distR="114300" simplePos="0" relativeHeight="251658240" behindDoc="${o.wrap === 'behind' ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${side}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>${wrapEl}${docPr}${graphic}</wp:anchor></w:drawing></w:r>`;
}
function shapeXml(ctx: Ctx, i: Extract<Inline, { k: 'obj' }>): string {
  const d = i.data, prst = PRST[d.shape] || 'rect', cx = Math.round(i.w * EMU), cy = Math.round(i.h * EMU);
  const fill = d.fill && d.fill !== 'none' ? `<a:solidFill><a:srgbClr val="${hex(d.fill)}"/></a:solidFill>` : '<a:noFill/>';
  const ln = d.stroke && d.stroke !== 'none' ? `<a:ln w="${Math.round(+(d.sw || 1.5) * 12700 * 0.75)}"><a:solidFill><a:srgbClr val="${hex(d.stroke)}"/></a:solidFill>${d.shape === 'arrow' ? '<a:tailEnd type="triangle"/>' : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
  const txt = d.text ? `<wps:txbx><w:txbxContent>${d.text.split('\n').map((t) => `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="${hex(d.tcolor || '#FFFFFF')}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`).join('')}</w:txbxContent></wps:txbx>` : '';
  const inner = `<wps:wsp><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${fill}${ln}</wps:spPr>${txt}<wps:bodyPr anchor="ctr"/></wps:wsp>`;
  return drawing(ctx, 'shape', { w: i.w, h: i.h, wrap: i.data.wrap || 'inline', alt: 'AURAOBJ:' + JSON.stringify({ type: 'shape', data: d, w: i.w, h: i.h }), inner, name: 'Shape' });
}
function runText(text: string, rp: RunProps, del: boolean): string {
  const parts = text.split('\t');
  return parts.map((p, k) => (k ? `<w:r>${rPr(rp)}<w:tab/></w:r>` : '') + (p ? `<w:r>${rPr(rp)}<w:${del ? 'delText' : 't'} xml:space="preserve">${esc(p)}</w:${del ? 'delText' : 't'}></w:r>` : '')).join('');
}
function inlinesXml(ctx: Ctx, list: Inline[], del = false): string {
  let s = '';
  for (const i of list) {
    switch (i.k) {
      case 't': s += runText(i.text, i.rp, del); break;
      case 'tab': s += `<w:r>${rPr(i.rp)}<w:tab/></w:r>`; break;
      case 'br': s += `<w:r>${rPr(i.rp)}<w:br${i.type === 'page' ? ' w:type="page"' : ''}/></w:r>`; break;
      case 'link': { const inner = inlinesXml(ctx, i.children, del); if (i.anchor) s += `<w:hyperlink w:anchor="${esc(i.anchor)}" w:history="1">${inner}</w:hyperlink>`; else { const rid = ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', i.href || '', true); s += `<w:hyperlink r:id="${rid}" w:history="1">${inner}</w:hyperlink>`; } break; }
      case 'bmS': s += `<w:bookmarkStart w:id="${i.id}" w:name="${esc(i.name)}"/>`; break;
      case 'bmE': s += `<w:bookmarkEnd w:id="${i.id}"/>`; break;
      case 'cmtS': { if (!ctx.startDone.has(i.id)) { ctx.startDone.add(i.id); const ids = [i.id, ...(ctx.children.get(i.id) || []).map((c) => c.id)]; s += ids.map((x) => `<w:commentRangeStart w:id="${ctx.cmtIds.get(x)}"/>`).join(''); } break; }
      case 'cmtE': { const left = (ctx.cmtEnd.get(i.id) || 0); if (left === 1) { const ids = [i.id, ...(ctx.children.get(i.id) || []).map((c) => c.id)]; s += ids.map((x) => `<w:commentRangeEnd w:id="${ctx.cmtIds.get(x)}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${ctx.cmtIds.get(x)}"/></w:r>`).join(''); } ctx.cmtEnd.set(i.id, left - 1); break; }
      case 'rev': { const id = i.rev.id || ctx.revId++; s += `<w:${i.kind} w:id="${id}" w:author="${esc(i.rev.author)}" w:date="${esc(i.rev.date)}">${inlinesXml(ctx, i.children, i.kind === 'del')}</w:${i.kind}>`; break; }
      case 'fn': s += `<w:r><w:rPr><w:rStyle w:val="${i.kind === 'fn' ? 'FootnoteReference' : 'EndnoteReference'}"/></w:rPr><w:${i.kind === 'fn' ? 'footnote' : 'endnote'}Reference w:id="${ctx.fnIds.get(i.id) ?? 1}"/></w:r>`; break;
      case 'field': s += `<w:r>${rPr(i.rp)}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rPr(i.rp)}<w:instrText xml:space="preserve"> ${esc(i.instr)} </w:instrText></w:r><w:r>${rPr(i.rp)}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${rPr(i.rp)}<w:t>${esc(i.result)}</w:t></w:r><w:r>${rPr(i.rp)}<w:fldChar w:fldCharType="end"/></w:r>`; break;
      case 'eq': s += `<m:oMath>${toOMML(parseLatex(i.latex))}</m:oMath>`; break;
      case 'img': { const d = dataUrl(i.src); if (!d) { s += runText(`[image: ${i.alt || 'unavailable'}]`, i.rp, false); break; } const rid = ctx.addMedia(d.bytes, d.ext); s += drawing(ctx, 'pic', { w: i.w, h: i.h, wrap: i.wrap, rid, alt: i.alt, crop: i.crop, rot: i.rot, name: 'Picture' }); break; }
      case 'obj': {
        if (i.type === 'shape') { s += shapeXml(ctx, i); break; }
        const png = ctx.raster.get(i);
        if (png) { const rid = ctx.addMedia(png, 'png'); s += drawing(ctx, 'pic', { w: i.w, h: i.h, wrap: 'inline', rid, alt: 'AURAOBJ:' + JSON.stringify({ type: i.type, data: i.data, w: i.w, h: i.h }), name: i.type }); }
        else s += runText(`[${i.type}]`, i.rp, false);
        break;
      }
    }
  }
  return s;
}
function paraXml(ctx: Ctx, p: Paragraph, sect?: string, styleIds?: Set<string>): string {
  const style = styleIds && !styleIds.has(p.style) ? 'Normal' : p.style;
  let pPr = `<w:pStyle w:val="${style}"/>` + pPrInner(p.pp);
  if (p.list) pPr += `<w:numPr><w:ilvl w:val="${p.list.lvl}"/><w:numId w:val="${p.list.numId}"/></w:numPr>`;
  pPr += pPrTail(p.pp);
  if (sect) pPr += sect;
  let body = inlinesXml(ctx, p.inlines);
  const bf = (p as any).bf as { instr: string; pos: string } | undefined;
  if (bf) {
    if (bf.pos === 'first' || bf.pos === 'only') body = `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${esc(bf.instr)} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>` + body;
    if (bf.pos === 'last' || bf.pos === 'only') body += '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
  }
  return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
}
function tableXml(ctx: Ctx, t: Table, styleIds: Set<string>): string {
  const widths = t.widths.length ? t.widths : Array(Math.max(1, ...t.rows.map((r) => r.cells.reduce((a, c) => a + c.colSpan, 0)))).fill(100);
  const total = widths.reduce((a, b) => a + b, 0);
  let s = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${px2tw(total)}" w:type="dxa"/>${t.align ? `<w:jc w:val="${t.align}"/>` : ''}${bordersXml(t.borders)}<w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="${t.header ? 1 : 0}" w:lastRow="0" w:firstColumn="${t.firstCol ? 1 : 0}" w:lastColumn="0" w:noHBand="${t.bandRows ? 0 : 1}" w:noVBand="1"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${px2tw(w)}"/>`).join('')}</w:tblGrid>`;
  const cont: ({ cs: number; rem: number } | undefined)[] = [];
  const empty = '<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr></w:p>';
  const wsum = (c: number, n: number) => widths.slice(c, c + n).reduce((a, b) => a + b, 0) || 100;
  for (const r of t.rows) {
    s += `<w:tr><w:trPr>${r.height ? `<w:trHeight w:val="${px2tw(r.height)}" w:hRule="atLeast"/>` : ''}${r.header ? '<w:tblHeader/>' : ''}</w:trPr>`;
    let c = 0; const cells = [...r.cells];
    const flushCont = () => { while (cont[c] && cont[c]!.rem > 0) { const k = cont[c]!; s += `<w:tc><w:tcPr><w:tcW w:w="${px2tw(wsum(c, k.cs))}" w:type="dxa"/>${k.cs > 1 ? `<w:gridSpan w:val="${k.cs}"/>` : ''}<w:vMerge/></w:tcPr>${empty}</w:tc>`; k.rem--; c += k.cs; } };
    for (;;) {
      flushCont();
      const cell = cells.shift(); if (!cell) break;
      let tcPr = `<w:tcW w:w="${px2tw(wsum(c, cell.colSpan))}" w:type="dxa"/>`;
      if (cell.colSpan > 1) tcPr += `<w:gridSpan w:val="${cell.colSpan}"/>`;
      if (cell.rowSpan > 1) { tcPr += '<w:vMerge w:val="restart"/>'; cont[c] = { cs: cell.colSpan, rem: cell.rowSpan - 1 }; }
      if (cell.borders) tcPr += bordersXml(cell.borders, 'w:tcBorders');
      if (cell.shade) tcPr += `<w:shd w:val="clear" w:color="auto" w:fill="${hex(cell.shade)}"/>`;
      if (cell.textDir) tcPr += `<w:textDirection w:val="${cell.textDir}"/>`;
      if (cell.valign) tcPr += `<w:vAlign w:val="${cell.valign === 'middle' ? 'center' : cell.valign}"/>`;
      s += `<w:tc><w:tcPr>${tcPr}</w:tcPr>${blocksXml(ctx, cell.blocks, styleIds) || empty}</w:tc>`;
      c += cell.colSpan;
    }
    flushCont();
    s += '</w:tr>';
  }
  return s + '</w:tbl>';
}
function blocksXml(ctx: Ctx, blocks: Block[], styleIds: Set<string>, sect?: string): string {
  let s = ''; blocks.forEach((b, idx) => {
    if (b.k === 'tbl') { s += tableXml(ctx, b, styleIds); if (sect && idx === blocks.length - 1) s += `<w:p><w:pPr>${sect}</w:pPr></w:p>`; }
    else s += paraXml(ctx, b, sect && idx === blocks.length - 1 ? sect : undefined, styleIds);
  });
  if (!blocks.length && sect) s += `<w:p><w:pPr>${sect}</w:pPr></w:p>`;
  return s;
}
const numFmtId = (n: number) => n;
function numberingXml(ctx: Ctx): string {
  let abs = '', nums = '';
  const defFmt = ['decimal', 'lowerLetter', 'lowerRoman'];
  ctx.numbering.forEach((lv, numId) => {
    abs += `<w:abstractNum w:abstractNumId="${numFmtId(numId)}"><w:multiLevelType w:val="multilevel"/>`;
    for (let l = 0; l < 9; l++) {
      const o = lv.get(l); const bullet = (lv.get(0)?.fmt === 'bullet' && !o) || o?.fmt === 'bullet';
      const fmt = o ? o.fmt : bullet ? 'bullet' : defFmt[l % 3];
      const text = fmt === 'bullet' ? (o?.text || ['•', 'o', '▪'][l % 3]) : `%${l + 1}${l === 0 ? '.' : '.'}`;
      const font = fmt === 'bullet' ? (text === 'o' ? 'Courier New' : 'Arial') : '';
      abs += `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${esc(text)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (l + 1)}" w:hanging="360"/></w:pPr>${font ? `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:hint="default"/></w:rPr>` : ''}</w:lvl>`;
    }
    abs += '</w:abstractNum>'; nums += `<w:num w:numId="${numId}"><w:abstractNumId w:val="${numFmtId(numId)}"/></w:num>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${NS}>${abs}${nums}</w:numbering>`;
}
function stylesXml(styles: StyleDef[]): string {
  const normal = styles.find((s) => s.id === 'Normal');
  let s = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${esc(normal?.rp.font?.split(',')[0].replace(/"/g, '') || 'Calibri')}" w:hAnsi="${esc(normal?.rp.font?.split(',')[0].replace(/"/g, '') || 'Calibri')}" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="${Math.round((normal?.rp.size || 11) * 2)}"/><w:szCs w:val="${Math.round((normal?.rp.size || 11) * 2)}"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`;
  s += '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>';
  const fix = (rp: RunProps): RunProps => ({ ...rp, font: rp.font ? rp.font.split(',')[0].replace(/"/g, '').trim() : undefined });
  for (const st of styles) {
    if (st.id === 'Normal') continue;
    const rp = rPr(fix(st.rp)).replace('<w:rStyle w:val="undefined"/>', '');
    const pp = pPrInner(st.pp) + pPrTail(st.pp) + (st.outline !== undefined ? `<w:outlineLvl w:val="${st.outline}"/>` : '') + (st.id.startsWith('TOC') ? '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9350"/></w:tabs>' : '');
    s += `<w:style w:type="${st.type}" w:styleId="${st.id}"><w:name w:val="${esc(st.name)}"/>${st.basedOn ? `<w:basedOn w:val="${st.basedOn}"/>` : ''}${st.next ? `<w:next w:val="${st.next}"/>` : ''}${st.qf ? '<w:qFormat/>' : ''}${st.type === 'paragraph' ? `<w:pPr>${pp.replace(/(<w:tabs>.*<\/w:tabs>)(.*)/, '$2$1')}</w:pPr>` : ''}${rp}</w:style>`;
  }
  for (const [id, name, ex] of [['CommentReference', 'annotation reference', '<w:sz w:val="16"/>'], ['FootnoteReference', 'footnote reference', '<w:vertAlign w:val="superscript"/>'], ['EndnoteReference', 'endnote reference', '<w:vertAlign w:val="superscript"/>']] as const)
    if (!styles.some((x) => x.id === id)) s += `<w:style w:type="character" w:styleId="${id}"><w:name w:val="${name}"/><w:rPr>${ex}</w:rPr></w:style>`;
  s += '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:style>';
  return s + '</w:styles>';
}
const secPrXml = (p: SectionProps, refs: string) => `<w:sectPr>${refs}<w:type w:val="${p.brk}"/><w:pgSz w:w="${px2tw(p.w)}" w:h="${px2tw(p.h)}"${p.orient === 'landscape' ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${px2tw(p.mt)}" w:right="${px2tw(p.mr)}" w:bottom="${px2tw(p.mb)}" w:left="${px2tw(p.ml)}" w:header="720" w:footer="720" w:gutter="0"/><w:pgNumType w:fmt="${p.pgFmt}"${p.pgStart > 0 ? ` w:start="${p.pgStart}"` : ""}/><w:cols w:num="${p.cols}" w:space="${px2tw(p.colGap)}"/>${p.lnNum ? '<w:lnNumType w:countBy="1" w:restart="newPage"/>' : ''}${p.titlePg ? '<w:titlePg/>' : ''}</w:sectPr>`;

export interface WriteOpts { rasterize?: (i: Extract<Inline, { k: 'obj' }>) => Promise<Uint8Array | null> }
export async function writeDocx(m: DocModel, opts: WriteOpts = {}): Promise<Uint8Array> {
  const ctx = new Ctx(); const zip = new JSZip();
  const styleIds = new Set(m.styles.map((s) => s.id)); styleIds.add('Normal');
  // pre-pass: comments, notes, numbering, raster objects
  ctx.comments = m.comments; m.comments.forEach((c, i) => ctx.cmtIds.set(c.id, i)); m.comments.forEach((c) => { if (c.parent) { const a = ctx.children.get(c.parent) || []; a.push(c); ctx.children.set(c.parent, a); } });
  const rasters: Extract<Inline, { k: 'obj' }>[] = [];
  let fnN = 1, enN = 1; m.notes.forEach((n) => ctx.fnIds.set(n.id, n.kind === 'fn' ? fnN++ : enN++));
  walkModel(m, (i) => {
    if (i.k === 'cmtE') ctx.cmtEnd.set(i.id, (ctx.cmtEnd.get(i.id) || 0) + 1);
    if (i.k === 'obj' && i.type !== 'shape') rasters.push(i);
  });
  if (opts.rasterize) for (const o of rasters) { const png = await opts.rasterize(o); if (png) ctx.raster.set(o, png); }
  m.sections.forEach((s) => walkBlocks(s.blocks.concat(...Object.values(s.hf)), (p) => { if (p.list) { const mm = ctx.numbering.get(p.list.numId) || new Map(); mm.set(p.list.lvl, { fmt: p.list.fmt, text: p.list.text }); ctx.numbering.set(p.list.numId, mm); } }));
  m.notes.forEach((n) => walkBlocks(n.blocks, (p) => { if (p.list) { const mm = ctx.numbering.get(p.list.numId) || new Map(); mm.set(p.list.lvl, { fmt: p.list.fmt, text: p.list.text }); ctx.numbering.set(p.list.numId, mm); } }));

  const hfParts: { name: string; xml: string }[] = [];
  const mkHf = (s: Section, last: boolean): string => {
    let refs = '';
    for (const [key, blocks] of Object.entries(s.hf)) {
      const [kind, type] = key.split('-'); const idx = hfParts.length + 1; const name = `${kind}${idx}.xml`;
      const root = kind === 'header' ? 'w:hdr' : 'w:ftr';
      hfParts.push({ name, xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><${root} ${NS}>${blocksXml(ctx, blocks, styleIds) || '<w:p/>'}</${root}>` });
      const rid = ctx.addRel(`http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}`, name);
      refs += `<w:${kind}Reference w:type="${type}" r:id="${rid}"/>`;
    }
    void last; return refs;
  };
  let body = '';
  m.sections.forEach((s, idx) => {
    const last = idx === m.sections.length - 1; const sect = secPrXml(s.props, mkHf(s, last));
    if (last) body += blocksXml(ctx, s.blocks, styleIds) + sect; else body += blocksXml(ctx, s.blocks, styleIds, sect);
  });
  const bg = m.sections[0]?.props.bg;
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}>${bg ? `<w:background w:color="${hex(bg)}"/>` : ''}<w:body>${body}</w:body></w:document>`);
  hfParts.forEach((h) => zip.file(`word/${h.name}`, h.xml));
  // notes
  const noteXml = (kind: 'fn' | 'en') => {
    const tag = kind === 'fn' ? 'footnote' : 'endnote'; const list = m.notes.filter((n) => n.kind === kind);
    if (!list.length) return null;
    let x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag}s ${NS}><w:${tag} w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:${tag}><w:${tag} w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:${tag}>`;
    for (const n of list) {
      const blocks = n.blocks.length ? n.blocks : [{ k: 'p', style: 'FootnoteText', pp: {}, inlines: [] } as Paragraph];
      let inner = blocksXml(ctx, blocks, styleIds);
      inner = inner.replace('<w:p>', '<w:p>').replace(/(<w:pPr>.*?<\/w:pPr>)/, `$1<w:r><w:rPr><w:rStyle w:val="${kind === 'fn' ? 'FootnoteReference' : 'EndnoteReference'}"/></w:rPr><w:${tag}Ref/></w:r>`);
      x += `<w:${tag} w:id="${ctx.fnIds.get(n.id)}">${inner}</w:${tag}>`;
    }
    return x + `</w:${tag}s>`;
  };
  const fx = noteXml('fn'), ex = noteXml('en');
  if (fx) { zip.file('word/footnotes.xml', fx); ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes', 'footnotes.xml'); }
  if (ex) { zip.file('word/endnotes.xml', ex); ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes', 'endnotes.xml'); }
  // comments
  const paraIds = new Map<string, string>(); m.comments.forEach((c, i) => paraIds.set(c.id, (0x10000000 + i * 17).toString(16).toUpperCase().padStart(8, '0')));
  if (m.comments.length) {
    let cx = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments ${NS}>`; let ext = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w15:commentsEx ${NS}>`;
    for (const c of m.comments) {
      cx += `<w:comment w:id="${ctx.cmtIds.get(c.id)}" w:author="${esc(c.author)}" w:date="${esc(c.date)}" w:initials="${esc(c.initials || c.author.slice(0, 2))}"><w:p w14:paraId="${paraIds.get(c.id)}"><w:pPr><w:pStyle w:val="CommentText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r>${c.text.split('\n').map((t) => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`).join('<w:r><w:br/></w:r>')}</w:p></w:comment>`;
      ext += `<w15:commentEx w15:paraId="${paraIds.get(c.id)}"${c.parent ? ` w15:paraIdParent="${paraIds.get(c.parent)}"` : ''} w15:done="${c.resolved ? 1 : 0}"/>`;
    }
    zip.file('word/comments.xml', cx + '</w:comments>'); zip.file('word/commentsExtended.xml', ext + '</w15:commentsEx>');
    ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments', 'comments.xml');
    ctx.addRel('http://schemas.microsoft.com/office/2011/relationships/commentsExtended', 'commentsExtended.xml');
  }
  zip.file('word/styles.xml', stylesXml(m.styles));
  ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles', 'styles.xml');
  if (ctx.numbering.size) { zip.file('word/numbering.xml', numberingXml(ctx)); ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering', 'numbering.xml'); }
  zip.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${NS}>${m.trackRevisions ? '<w:trackRevisions/>' : ''}${m.sections.some((s) => s.props.evenOdd) ? '<w:evenAndOddHeaders/>' : ''}${bg ? '<w:displayBackgroundShape/>' : ''}<w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>${fx ? '<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr>' : ''}${ex ? '<w:endnotePr><w:endnote w:id="-1"/><w:endnote w:id="0"/></w:endnotePr>' : ''}<w:themeFontLang w:val="${m.props.lang}"/></w:settings>`);
  ctx.addRel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings', 'settings.xml');
  // preserved parts
  const keep: string[] = [];
  const o = m.origParts || {};
  for (const [p, rel] of [['word/theme/theme1.xml', 'theme'], ['word/fontTable.xml', 'fontTable'], ['word/webSettings.xml', 'webSettings']] as const) if (o[p]) { zip.file(p, o[p]); ctx.addRel(`http://schemas.openxmlformats.org/officeDocument/2006/relationships/${rel}`, p.slice(5)); keep.push(p); }
  ctx.media.forEach((b, n) => zip.file(`word/media/${n}`, b));
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ctx.rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${esc(r.target)}"${r.ext ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`);
  const exts = new Set(Array.from(ctx.media.keys()).map((n) => n.split('.').pop()!));
  const ct: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' };
  const ov = (p: string, t: string) => `<Override PartName="/${p}" ContentType="${t}"/>`; const W = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${Array.from(exts).map((e) => `<Default Extension="${e}" ContentType="${ct[e] || 'application/octet-stream'}"/>`).join('')}${ov('word/document.xml', W + 'document.main+xml')}${ov('word/styles.xml', W + 'styles+xml')}${ov('word/settings.xml', W + 'settings+xml')}${ctx.numbering.size ? ov('word/numbering.xml', W + 'numbering+xml') : ''}${fx ? ov('word/footnotes.xml', W + 'footnotes+xml') : ''}${ex ? ov('word/endnotes.xml', W + 'endnotes+xml') : ''}${m.comments.length ? ov('word/comments.xml', W + 'comments+xml') + ov('word/commentsExtended.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml') : ''}${hfParts.map((h) => ov(`word/${h.name}`, W + (h.name.startsWith('header') ? 'header+xml' : 'footer+xml'))).join('')}${keep.includes('word/theme/theme1.xml') ? ov('word/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml') : ''}${keep.includes('word/fontTable.xml') ? ov('word/fontTable.xml', W + 'fontTable+xml') : ''}${keep.includes('word/webSettings.xml') ? ov('word/webSettings.xml', W + 'webSettings+xml') : ''}${ov('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}${ov('docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml')}</Types>`);
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>');
  const pr = m.props; const now = new Date().toISOString();
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(pr.title)}</dc:title><dc:subject>${esc(pr.subject)}</dc:subject><dc:creator>${esc(pr.author)}</dc:creator><cp:keywords>${esc(pr.keywords)}</cp:keywords><dc:description>${esc(pr.description)}</dc:description><dc:language>${pr.lang}</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${pr.created}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>AuraWord</Application><AppVersion>1.0</AppVersion></Properties>');
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
