import type { Run, RunFmt } from '@/engine/types';
import { IMG_CHAR } from '@/engine/types';
import type { Frag } from '@/engine/doc';
import { cleanFmt, normRuns } from '@/engine/doc';
import { esc } from '@/engine/render';

export function fragToHtml(frag: Frag): string {
  return frag.paras
    .map((p) => {
      const inner = p.runs
        .map((r) => {
          if (r.f.img) return `<img src="${r.f.img.src}" width="${r.f.img.w}" height="${r.f.img.h}">`;
          let s = esc(r.text);
          if (r.f.b) s = `<b>${s}</b>`;
          if (r.f.i) s = `<i>${s}</i>`;
          if (r.f.u) s = `<u>${s}</u>`;
          if (r.f.s) s = `<s>${s}</s>`;
          if (r.f.link) s = `<a href="${esc(r.f.link)}">${s}</a>`;
          const css = [r.f.color && `color:${r.f.color}`, r.f.size && `font-size:${r.f.size}pt`, r.f.font && `font-family:'${r.f.font}'`, r.f.hl && `background:${r.f.hl}`].filter(Boolean).join(';');
          return css ? `<span style="${css}">${s}</span>` : s;
        })
        .join('');
      const tag = p.style === 'Heading1' ? 'h1' : p.style === 'Heading2' ? 'h2' : p.style === 'Heading3' ? 'h3' : 'p';
      return `<${tag}${p.align ? ` style="text-align:${p.align}"` : ''}>${inner}</${tag}>`;
    })
    .join('');
}

export function fragToText(frag: Frag): string {
  return frag.paras.map((p) => p.runs.map((r) => (r.f.img ? '' : r.text)).join('')).join('\n');
}

const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TR', 'BLOCKQUOTE', 'PRE', 'UL', 'OL', 'TABLE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER']);

function cssFmt(el: HTMLElement, f: RunFmt): RunFmt {
  const s = el.style;
  const n: RunFmt = { ...f };
  const fw = s.fontWeight;
  if (fw === 'bold' || Number(fw) >= 600) n.b = true;
  if (s.fontStyle === 'italic') n.i = true;
  const td = s.textDecorationLine || s.textDecoration;
  if (td?.includes('underline')) n.u = true;
  if (td?.includes('line-through')) n.s = true;
  if (s.color && !/^(windowtext|black|rgb\(0, 0, 0\))$/i.test(s.color)) n.color = rgb(s.color);
  if (s.fontSize && /pt$/.test(s.fontSize)) n.size = parseFloat(s.fontSize);
  else if (s.fontSize && /px$/.test(s.fontSize)) n.size = Math.round((parseFloat(s.fontSize) * 72) / 96 * 2) / 2;
  if (s.fontFamily) n.font = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
  const bg = s.backgroundColor;
  if (bg && bg !== 'transparent' && !/rgba?\(255, 255, 255/.test(bg)) n.hl = rgb(bg);
  return n;
}

function rgb(c: string): string {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
  if (!m) return c;
  return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('');
}

/** Converts pasted HTML (browser / Word / web pages) to paragraphs with inline formatting. */
export function htmlToFrag(html: string): Frag {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style,script,meta,title,head').forEach((n) => n.remove());
  const paras: Frag['paras'] = [];
  let cur: { style?: string; runs: Run[]; list?: { type: 'bullet' | 'number'; level: number }; align?: 'left' | 'center' | 'right' | 'justify' } | null = null;
  const start = (style?: string, list?: { type: 'bullet' | 'number'; level: number }, align?: typeof cur extends null ? never : 'left') => {
    cur = { style, runs: [], list, align };
    paras.push(cur);
  };
  const end = () => { cur = null; };
  const walk = (n: Node, f: RunFmt, ctx: { style?: string; list?: { type: 'bullet' | 'number'; level: number } }) => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? '').replace(/[\r\n\t ]+/g, ' ');
      if (!t.trim() && !cur) return;
      if (!cur) start(ctx.style, ctx.list);
      cur!.runs.push({ text: t, f });
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName;
    let nf = cssFmt(el, f);
    if (tag === 'B' || tag === 'STRONG') nf.b = true;
    if (tag === 'I' || tag === 'EM') nf.i = true;
    if (tag === 'U') nf.u = true;
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') nf.s = true;
    if (tag === 'SUB') nf.sub = true;
    if (tag === 'SUP') nf.sup = true;
    if (tag === 'A' && el.getAttribute('href')) nf.link = el.getAttribute('href')!;
    if (tag === 'BR') { if (!cur) start(ctx.style, ctx.list); else end(); return; }
    if (tag === 'IMG') {
      const src = el.getAttribute('src') ?? '';
      if (src.startsWith('data:image')) {
        if (!cur) start(ctx.style, ctx.list);
        cur!.runs.push({ text: IMG_CHAR, f: { ...nf, img: { src, w: Number(el.getAttribute('width')) || 300, h: Number(el.getAttribute('height')) || 200 } } });
      }
      return;
    }
    const heading = /^H([1-3])$/.exec(tag);
    let c2 = ctx;
    if (heading) c2 = { ...ctx, style: 'Heading' + heading[1] };
    if (tag === 'UL' || tag === 'OL') c2 = { ...ctx, list: { type: tag === 'UL' ? 'bullet' : 'number', level: ctx.list ? ctx.list.level + 1 : 0 } };
    const blk = BLOCK.has(tag);
    if (blk) end();
    if (heading) nf = { ...nf };
    if (tag === 'TD' || tag === 'TH') { end(); }
    el.childNodes.forEach((c) => walk(c, nf, c2));
    if (blk || tag === 'TD' || tag === 'TH') end();
  };
  walk(doc.body, {}, {});
  const out = paras
    .map((p) => ({ ...p, runs: normRuns(p.runs.map((r) => ({ text: r.text, f: cleanFmt(r.f) }))) }))
    .filter((p, i, a) => p.runs.some((r) => r.text.trim() || r.f.img) || (i > 0 && i < a.length - 1));
  // trim leading/trailing spaces of paragraphs created from inline whitespace
  for (const p of out) {
    const first = p.runs[0], last = p.runs[p.runs.length - 1];
    if (first && !first.f.img) first.text = first.text.replace(/^ +/, '');
    if (last && !last.f.img) last.text = last.text.replace(/ +$/, '');
  }
  return { paras: out.length ? out : [{ runs: [{ text: '', f: {} }] }] };
}
