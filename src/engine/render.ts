import { type Doc, type Para, type Run, type Table, type Align } from './types';
import { effectivePara, fontStack } from './styles';
import { indexDoc, plen } from './doc';

export type TrackView = 'all' | 'simple' | 'none' | 'original';

export interface RenderOpts {
  track: TrackView;
  notes: Map<string, string>;
  numbering: Map<string, string>;
  activeComment?: string | null;
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const roman = (n: number) => {
  const m: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, r] of m) while (n >= v) { s += r; n -= v; }
  return s;
};
const latin = (n: number) => {
  let s = '';
  while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); }
  return s;
};

export function computeNumbering(doc: Doc): Map<string, string> {
  const out = new Map<string, string>();
  const counters: number[] = [];
  const bullets = ['•', 'o', '▪'];
  for (const p of indexDoc(doc).order) {
    if (!p.list) { counters.length = 0; continue; }
    const lv = p.list.level;
    if (p.list.type === 'bullet') { out.set(p.id, bullets[lv % 3]); continue; }
    counters.length = lv + 1;
    for (let i = 0; i <= lv; i++) counters[i] = counters[i] ?? 0;
    counters[lv] = (counters[lv] || 0) + 1;
    const n = counters[lv];
    out.set(p.id, (lv % 3 === 0 ? String(n) : lv % 3 === 1 ? latin(n) : roman(n)) + '.');
  }
  return out;
}

export function computeNoteNums(doc: Doc): Map<string, string> {
  const out = new Map<string, string>();
  let f = 0, e = 0;
  for (const p of indexDoc(doc).order)
    for (const r of p.runs)
      if (r.f.fn && !out.has(r.f.fn)) {
        const n = doc.notes.find((x) => x.id === r.f.fn);
        if (n?.kind === 'en') out.set(r.f.fn, roman(++e));
        else out.set(r.f.fn, String(++f));
      }
  return out;
}

function runCss(r: Run, o: RenderOpts): string {
  const f = r.f;
  const c: string[] = [];
  if (f.font) c.push(`font-family:${fontStack(f.font)}`);
  if (f.size) c.push(`font-size:${f.sup || f.sub ? f.size * 0.65 : f.size}pt`);
  else if (f.sup || f.sub) c.push('font-size:0.65em');
  if (f.b) c.push('font-weight:700');
  if (f.i) c.push('font-style:italic');
  const dec: string[] = [];
  if (f.u) dec.push('underline');
  if (f.s) dec.push('line-through');
  if (f.link) { c.push('color:#0563C1'); if (!dec.includes('underline')) dec.push('underline'); }
  if (f.color && !f.link) c.push(`color:${f.color}`);
  if (f.hl) c.push(`background:${f.hl}`);
  if (f.sup) c.push('vertical-align:super; line-height:0');
  if (f.sub) c.push('vertical-align:sub; line-height:0');
  if (f.caps) c.push('text-transform:uppercase');
  if (f.tc && o.track === 'all') {
    c.push('color:#C43E1C');
    dec.push(f.tc.k === 'ins' ? 'underline' : 'line-through');
  }
  if (dec.length) c.push(`text-decoration:${dec.join(' ')}`);
  return c.join(';');
}

function hidden(r: Run, o: RenderOpts): boolean {
  const k = r.f.tc?.k;
  if (!k) return false;
  if (k === 'del' && (o.track === 'simple' || o.track === 'none')) return true;
  if (k === 'ins' && o.track === 'original') return true;
  return false;
}

export function paraHTML(
  doc: Doc, p: Para, o: RenderOpts,
  from = 0, to = plen(p), first = true, last = true, spacing = false, marker?: string, extraAttr = '',
): string {
  const e = effectivePara(doc, p);
  const st: string[] = [
    `font-family:${fontStack(e.font)}`, `font-size:${e.size}pt`, `color:${e.color}`,
    `line-height:${e.line}`, `text-align:${e.align}`,
    `padding-left:${e.indL}pt`, `padding-right:${e.indR}pt`, `text-indent:${first ? e.first : 0}pt`,
  ];
  if (e.b) st.push('font-weight:700');
  if (e.i) st.push('font-style:italic');
  if (e.u) st.push('text-decoration:underline');
  if (spacing) {
    if (first) st.push(`padding-top:${e.before}pt`);
    if (last) st.push(`padding-bottom:${e.after}pt`);
  }
  if (!last && e.align === 'justify') st.push('text-align-last:justify');
  if (p.shade) st.push(`background:${p.shade}`);
  if (p.border) st.push('border:0.75pt solid #000;box-sizing:border-box');
  let html = '';
  let pos = 0;
  for (const r of p.runs) {
    const s = pos;
    const en = pos + r.text.length;
    pos = en;
    if (en <= from || s >= to) continue;
    if (hidden(r, o)) continue;
    const a = Math.max(from, s);
    const b = Math.min(to, en);
    if (b <= a) continue;
    const attrs: string[] = [`data-s="${a}"`];
    let cls = '';
    if (r.f.cm) {
      cls += ' cm' + (o.activeComment === r.f.cm ? ' cm-on' : '');
      attrs.push(`data-cm="${r.f.cm}"`);
    }
    if (r.f.link) { cls += ' lnk'; attrs.push(`data-href="${esc(r.f.link)}"`); }
    if (r.f.img) {
      const im = r.f.img;
      html += `<span ${attrs.join(' ')} data-l="1" data-atom="img" class="atom${cls}"><img draggable="false" alt="${esc(im.alt ?? '')}" src="${im.src}" style="width:${im.w}px;height:${im.h}px"></span>`;
      continue;
    }
    if (r.f.fn) {
      html += `<span ${attrs.join(' ')} data-l="1" data-atom="fn" class="atom fnref${cls}" data-n="${o.notes.get(r.f.fn) ?? '?'}"></span>`;
      continue;
    }
    const text = r.text.slice(a - s, b - s);
    const css = runCss(r, o);
    html += `<span ${attrs.join(' ')} data-l="${text.length}"${cls ? ` class="${cls.trim()}"` : ''}${css ? ` style="${css}"` : ''}>${esc(text)}</span>`;
  }
  if (last) html += `<span class="eop" data-s="${plen(p)}" data-l="0"></span>`;
  const mk = marker && first ? `<span class="mk" style="left:${e.indL + e.first}pt;${spacing ? `top:${e.before}pt;` : ''}">${esc(marker)}</span>` : '';
  const align: Align = e.align;
  return `<div class="para" data-p="${p.id}" data-from="${from}" data-a="${align}" style="${st.join(';')}"${extraAttr}>${mk}${html}</div>`;
}

export function tableHTML(doc: Doc, t: Table, o: RenderOpts, widthPx: number, r0 = 0, r1 = t.rows.length, repeatHeader = false): string {
  const rows: number[] = [];
  if (repeatHeader && r0 > 0 && t.rows[0]?.header) rows.push(0);
  for (let r = r0; r < r1; r++) rows.push(r);
  const cols = t.colW.map((w) => `<col style="width:${(w * 100).toFixed(3)}%">`).join('');
  const bd = t.borders ? 'border:1px solid #000;' : 'border:1px dashed #d4d4d4;';
  let html = `<table class="tbl" data-t="${t.id}" style="width:${widthPx}px"><colgroup>${cols}</colgroup><tbody>`;
  for (const ri of rows) {
    const row = t.rows[ri];
    html += `<tr data-r="${ri}">`;
    for (const cell of row.cells) {
      const sh = cell.shade ? `background:${cell.shade};` : '';
      html += `<td${cell.span && cell.span > 1 ? ` colspan="${cell.span}"` : ''} style="${bd}${sh}">`;
      for (const p of cell.paras) html += paraHTML(doc, p, o, 0, plen(p), true, true, true, o.numbering.get(p.id));
      html += '</td>';
    }
    html += '</tr>';
  }
  return html + '</tbody></table>';
}

export function htmlExport(doc: Doc): string {
  const o: RenderOpts = { track: 'none', notes: computeNoteNums(doc), numbering: computeNumbering(doc) };
  const body = doc.blocks
    .map((b) => {
      if (b.t === 'tbl') return tableHTML(doc, b, o, 600);
      return paraHTML(doc, b, o, 0, plen(b), true, true, true, o.numbering.get(b.id));
    })
    .join('\n');
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(doc.props.title || 'Document')}</title><style>body{max-width:800px;margin:32px auto}.para{position:relative;white-space:pre-wrap}.mk{position:absolute}.tbl{border-collapse:collapse;table-layout:fixed}.eop{display:none}.atom img{vertical-align:bottom}</style></head><body>\n${body}\n</body></html>`;
}
