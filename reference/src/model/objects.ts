import { esc } from './types';
import { latexToMathML } from './math';

export const CHART_COLORS = ['#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47', '#264478', '#9E480E'];
export interface ChartData { ctype: string; title: string; legend: boolean; cats: string[]; series: { name: string; values: number[] }[] }
export function parseChart(d: Record<string, string>): ChartData {
  let cats: string[] = [], series: ChartData['series'] = [];
  try { cats = JSON.parse(d.cats || '[]'); series = JSON.parse(d.series || '[]'); } catch { /* ignore */ }
  return { ctype: d.ctype || 'column', title: d.title || '', legend: d.legend !== '0', cats, series };
}
export function chartToData(c: ChartData): Record<string, string> {
  return { ctype: c.ctype, title: c.title, legend: c.legend ? '1' : '0', cats: JSON.stringify(c.cats), series: JSON.stringify(c.series) };
}
export const defaultChart = (ctype: string): ChartData => ({ ctype, title: 'Chart Title', legend: true, cats: ['Category 1', 'Category 2', 'Category 3', 'Category 4'], series: [{ name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5] }, { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8] }, { name: 'Series 3', values: [2, 2, 3, 5] }] });

export function chartSvg(c: ChartData, w: number, h: number): string {
  const top = c.title ? 34 : 12, bot = c.legend ? 40 : 14, left = 42, right = 14;
  const pw = w - left - right, ph = h - top - bot;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Calibri, Carlito, Arial" font-size="11"><rect width="${w}" height="${h}" fill="#fff"/>`;
  if (c.title) s += `<text x="${w / 2}" y="22" text-anchor="middle" font-size="16" fill="#595959">${esc(c.title)}</text>`;
  const all = c.series.flatMap((x) => x.values);
  const isPie = c.ctype === 'pie' || c.ctype === 'doughnut';
  if (isPie) {
    const vals = c.series[0]?.values || [], tot = vals.reduce((a, b) => a + Math.abs(b), 0) || 1;
    const cx = w / 2, cy = top + ph / 2, r = Math.min(pw, ph) / 2 - 4; let a0 = -Math.PI / 2;
    vals.forEach((v, i) => {
      const a1 = a0 + (Math.abs(v) / tot) * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rr: number, a: number) => `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
      const ir = c.ctype === 'doughnut' ? r * 0.55 : 0;
      const d = vals.length === 1 ? '' : ir ? `M${p(r, a0)} A${r},${r} 0 ${large} 1 ${p(r, a1)} L${p(ir, a1)} A${ir},${ir} 0 ${large} 0 ${p(ir, a0)}Z` : `M${cx},${cy} L${p(r, a0)} A${r},${r} 0 ${large} 1 ${p(r, a1)}Z`;
      s += vals.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${CHART_COLORS[0]}"/>` : `<path d="${d}" fill="${CHART_COLORS[i % 8]}" stroke="#fff"/>`;
      a0 = a1;
    });
    if (c.legend) c.cats.forEach((n, i) => { const x = 10 + i * (w / Math.max(1, c.cats.length)); s += `<rect x="${x}" y="${h - 24}" width="10" height="10" fill="${CHART_COLORS[i % 8]}"/><text x="${x + 14}" y="${h - 15}" fill="#595959">${esc(n)}</text>`; });
    return s + '</svg>';
  }
  const max = Math.max(1, ...all), min = Math.min(0, ...all), rng = max - min || 1;
  const nice = Math.ceil(max / 5) * 5 > max && max > 5 ? Math.ceil(max / 5) * 5 : Math.ceil(max);
  const hi = Math.max(nice, max), horiz = c.ctype === 'bar';
  const y = (v: number) => top + ph - ((v - min) / (hi - min || rng)) * ph;
  for (let i = 0; i <= 5; i++) { const v = min + ((hi - min) * i) / 5; const yy = y(v); s += `<line x1="${left}" x2="${left + pw}" y1="${yy}" y2="${yy}" stroke="#D9D9D9"/>`; if (!horiz) s += `<text x="${left - 6}" y="${yy + 4}" text-anchor="end" fill="#595959">${+v.toFixed(1)}</text>`; }
  const n = Math.max(c.cats.length, 1);
  if (c.ctype === 'scatter') {
    c.series.forEach((se, si) => se.values.forEach((v, i) => { s += `<circle cx="${left + ((i + 0.5) / n) * pw}" cy="${y(v)}" r="4" fill="${CHART_COLORS[si % 8]}"/>`; }));
  } else if (c.ctype === 'line' || c.ctype === 'area') {
    c.series.forEach((se, si) => {
      const pts = se.values.map((v, i) => `${left + ((i + 0.5) / n) * pw},${y(v)}`);
      if (c.ctype === 'area') s += `<polygon points="${left + 0.5 / n * pw},${y(0)} ${pts.join(' ')} ${left + ((se.values.length - 0.5) / n) * pw},${y(0)}" fill="${CHART_COLORS[si % 8]}" fill-opacity=".7"/>`;
      else s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${CHART_COLORS[si % 8]}" stroke-width="2.5"/>` + se.values.map((v, i) => `<circle cx="${left + ((i + 0.5) / n) * pw}" cy="${y(v)}" r="3.5" fill="${CHART_COLORS[si % 8]}"/>`).join('');
    });
  } else if (horiz) {
    const bh = ph / n, sh = (bh * 0.7) / Math.max(1, c.series.length);
    c.series.forEach((se, si) => se.values.forEach((v, i) => { s += `<rect x="${left}" y="${top + i * bh + bh * 0.15 + si * sh}" width="${Math.max(0, (v / hi) * pw)}" height="${sh}" fill="${CHART_COLORS[si % 8]}"/>`; }));
    c.cats.forEach((cat, i) => { s += `<text x="${left - 4}" y="${top + i * bh + bh / 2 + 4}" text-anchor="end" fill="#595959">${esc(cat.slice(0, 8))}</text>`; });
    return s + legend(c, w, h) + '</svg>';
  } else {
    const gw = pw / n, bw = (gw * 0.7) / Math.max(1, c.series.length);
    c.series.forEach((se, si) => se.values.forEach((v, i) => { s += `<rect x="${left + i * gw + gw * 0.15 + si * bw}" y="${Math.min(y(v), y(0))}" width="${bw}" height="${Math.abs(y(v) - y(0))}" fill="${CHART_COLORS[si % 8]}"/>`; }));
  }
  c.cats.forEach((cat, i) => { s += `<text x="${left + ((i + 0.5) / n) * pw}" y="${top + ph + 16}" text-anchor="middle" fill="#595959">${esc(cat.slice(0, 12))}</text>`; });
  return s + legend(c, w, h) + '</svg>';
}
function legend(c: ChartData, w: number, h: number): string {
  if (!c.legend) return '';
  let s = ''; const step = Math.min(110, (w - 20) / Math.max(1, c.series.length)); const x0 = (w - step * c.series.length) / 2;
  c.series.forEach((se, i) => { s += `<rect x="${x0 + i * step}" y="${h - 18}" width="10" height="10" fill="${CHART_COLORS[i % 8]}"/><text x="${x0 + i * step + 14}" y="${h - 9}" fill="#595959">${esc(se.name)}</text>`; });
  return s;
}

export const SHAPES: { id: string; name: string }[] = [
  { id: 'rect', name: 'Rectangle' }, { id: 'round', name: 'Rounded Rectangle' }, { id: 'ellipse', name: 'Oval' }, { id: 'triangle', name: 'Isosceles Triangle' }, { id: 'diamond', name: 'Diamond' },
  { id: 'pentagon', name: 'Pentagon' }, { id: 'hexagon', name: 'Hexagon' }, { id: 'star', name: 'Star: 5 Points' }, { id: 'line', name: 'Line' }, { id: 'arrow', name: 'Arrow' }, { id: 'rarrow', name: 'Arrow: Right' }, { id: 'callout', name: 'Speech Bubble' },
];
export function shapeSvg(d: Record<string, string>, w: number, h: number): string {
  const fill = d.fill === 'none' ? 'none' : d.fill || '#4472C4', stroke = d.stroke === 'none' ? 'none' : d.stroke || '#2F528F', sw = +(d.sw || 1.5);
  const pts = (arr: number[][]) => arr.map(([x, y]) => `${x * w},${y * h}`).join(' ');
  const a = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"`;
  let body = '';
  switch (d.shape) {
    case 'round': body = `<rect x="${sw}" y="${sw}" width="${w - 2 * sw}" height="${h - 2 * sw}" rx="${Math.min(w, h) * 0.16}" ${a}/>`; break;
    case 'ellipse': body = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - sw}" ry="${h / 2 - sw}" ${a}/>`; break;
    case 'triangle': body = `<polygon points="${pts([[0.5, 0.02], [0.98, 0.98], [0.02, 0.98]])}" ${a}/>`; break;
    case 'diamond': body = `<polygon points="${pts([[0.5, 0.02], [0.98, 0.5], [0.5, 0.98], [0.02, 0.5]])}" ${a}/>`; break;
    case 'pentagon': body = `<polygon points="${pts([[0.5, 0.02], [0.98, 0.38], [0.8, 0.98], [0.2, 0.98], [0.02, 0.38]])}" ${a}/>`; break;
    case 'hexagon': body = `<polygon points="${pts([[0.25, 0.04], [0.75, 0.04], [0.98, 0.5], [0.75, 0.96], [0.25, 0.96], [0.02, 0.5]])}" ${a}/>`; break;
    case 'star': body = `<polygon points="${pts([[0.5, 0.02], [0.62, 0.38], [0.98, 0.38], [0.69, 0.6], [0.8, 0.96], [0.5, 0.74], [0.2, 0.96], [0.31, 0.6], [0.02, 0.38], [0.38, 0.38]])}" ${a}/>`; break;
    case 'line': body = `<line x1="2" y1="${h - 2}" x2="${w - 2}" y2="2" stroke="${stroke === 'none' ? '#000' : stroke}" stroke-width="${sw}"/>`; break;
    case 'arrow': body = `<defs><marker id="ah" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="${stroke}"/></marker></defs><line x1="2" y1="${h / 2}" x2="${w - 4}" y2="${h / 2}" stroke="${stroke}" stroke-width="${Math.max(sw, 2)}" marker-end="url(#ah)"/>`; break;
    case 'rarrow': body = `<polygon points="${pts([[0, 0.3], [0.6, 0.3], [0.6, 0.05], [1, 0.5], [0.6, 0.95], [0.6, 0.7], [0, 0.7]])}" ${a}/>`; break;
    case 'callout': body = `<path d="M${w * 0.08},${h * 0.05} H${w * 0.92} V${h * 0.7} H${w * 0.4} L${w * 0.2} ${h * 0.97} L${w * 0.25} ${h * 0.7} H${w * 0.08}Z" ${a}/>`; break;
    default: body = `<rect x="${sw}" y="${sw}" width="${w - 2 * sw}" height="${h - 2 * sw}" ${a}/>`;
  }
  const txt = (d.text || '').split('\n').map((t, i, arr) => `<text x="${w / 2}" y="${h / 2 + (i - (arr.length - 1) / 2) * 17 + 5}" text-anchor="middle" font-family="Calibri, Carlito, Arial" font-size="${d.tsize || 14}" fill="${d.tcolor || (d.fill === 'none' ? '#000' : '#fff')}">${esc(t)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}${txt}</svg>`;
}
export const WORDART_STYLES = [
  { fill: '#4472C4', stroke: '#2F528F', shadow: '2px 2px 3px rgba(0,0,0,.35)' },
  { fill: '#ED7D31', stroke: '#9E480E', shadow: '2px 2px 0 rgba(0,0,0,.2)' },
  { fill: '#FFFFFF', stroke: '#2F5496', shadow: '0 0 6px #5B9BD5' },
  { fill: '#70AD47', stroke: '#375623', shadow: '3px 3px 0 #C5E0B3' },
  { fill: '#7030A0', stroke: '#3B1556', shadow: '2px 3px 4px rgba(0,0,0,.4)' },
];
export function wordartHtml(d: Record<string, string>): string {
  const st = WORDART_STYLES[+(d.wstyle || 0) % WORDART_STYLES.length];
  return `<span style="font:700 ${d.size || 40}px 'Calibri','Carlito',sans-serif;color:${st.fill};-webkit-text-stroke:1px ${st.stroke};text-shadow:${st.shadow};white-space:pre">${esc(d.text || 'WordArt')}</span>`;
}
export interface SmartItem { t: string; l: number }
export function smartHtml(d: Record<string, string>, w: number, h: number): string {
  let items: SmartItem[] = []; try { items = JSON.parse(d.items || '[]'); } catch { /* ignore */ }
  const col = CHART_COLORS[+(d.sacolor || 0) % 8] === undefined ? '#4472C4' : CHART_COLORS[+(d.sacolor || 0) % 8];
  const top = items.filter((i) => i.l === 0);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Calibri, Carlito, Arial" font-size="13">`;
  const box = (x: number, y: number, bw: number, bh: number, t: string, c = col) => `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6" fill="${c}"/><text x="${x + bw / 2}" y="${y + bh / 2 + 5}" text-anchor="middle" fill="#fff">${esc(t.slice(0, Math.floor(bw / 7)))}</text>`;
  const layout = d.layout || 'list';
  if (layout === 'process') {
    const n = Math.max(1, items.length), bw = (w - 20 * (n - 1) - 20) / n;
    items.forEach((it, i) => { s += box(10 + i * (bw + 20), h / 2 - 30, bw, 60, it.t); if (i < n - 1) s += `<path d="M${10 + i * (bw + 20) + bw + 3},${h / 2} h14 m-5,-5 l5,5 l-5,5" stroke="#7F7F7F" fill="none" stroke-width="2"/>`; });
  } else if (layout === 'cycle') {
    const n = Math.max(1, items.length), r = Math.min(w, h) / 2 - 34;
    items.forEach((it, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; s += box(w / 2 + r * Math.cos(a) - 45, h / 2 + r * Math.sin(a) - 18, 90, 36, it.t); });
  } else if (layout === 'hierarchy') {
    const root = top[0]; const kidsL = items.filter((i) => i.l > 0); const n = Math.max(1, kidsL.length);
    if (root) s += box(w / 2 - 70, 10, 140, 40, root.t);
    const bw = (w - 20 - 12 * (n - 1)) / n;
    kidsL.forEach((it, i) => { const x = 10 + i * (bw + 12); s += `<path d="M${w / 2},50 V70 H${x + bw / 2} V90" stroke="#7F7F7F" fill="none"/>` + box(x, 90, bw, 40, it.t, CHART_COLORS[1]); });
  } else {
    const n = Math.max(1, items.length), bh = Math.min(48, (h - 8 * (n + 1)) / n);
    items.forEach((it, i) => { s += box(10 + it.l * 28, 8 + i * (bh + 8), w - 20 - it.l * 28, bh, it.t, it.l ? CHART_COLORS[1] : col); });
  }
  return s + '</svg>';
}

export function imageBoxHtml(o: { src: string; w: number; h: number; alt: string; wrap: string; rot: number; crop: number[]; border?: string; filter?: string }): string {
  const [t, r, b, l] = o.crop.length === 4 ? o.crop : [0, 0, 0, 0];
  const fw = 1 - l - r || 1, fh = 1 - t - b || 1;
  const W = o.w / fw, H = o.h / fh;
  const float = o.wrap === 'square-l' ? 'float:left;margin:4px 12px 4px 0;' : o.wrap === 'square-r' ? 'float:right;margin:4px 0 4px 12px;' : o.wrap === 'tb' ? 'display:block;margin:6px auto;' : o.wrap === 'behind' ? 'position:relative;z-index:-1;' : o.wrap === 'front' ? 'position:relative;z-index:5;' : '';
  const tr = o.rot ? `transform:rotate(${o.rot}deg);` : '';
  return `<span class="obj imgbox" data-obj="image" data-wrap="${o.wrap}" data-rot="${o.rot}" data-crop="${[t, r, b, l].join(',')}" data-w="${o.w}" data-h="${o.h}" data-border="${esc(o.border || '')}" data-filter="${esc(o.filter || '')}" contenteditable="false" style="width:${o.w}px;height:${o.h}px;${float}${tr}${o.border ? `outline:${o.border};` : ''}"><img src="${o.src}" alt="${esc(o.alt)}" draggable="false" style="width:${W}px;height:${H}px;margin-left:${-l * W}px;margin-top:${-t * H}px;${o.filter ? `filter:${o.filter};` : ''}"/></span>`;
}
export function relayoutImage(box: HTMLElement) {
  const img = box.querySelector('img'); if (!img) return;
  const w = parseFloat(box.dataset.w || '100'), h = parseFloat(box.dataset.h || '100');
  const [t, r, b, l] = (box.dataset.crop || '0,0,0,0').split(',').map(Number);
  const W = w / (1 - l - r || 1), H = h / (1 - t - b || 1);
  const wrap = box.dataset.wrap || 'inline';
  box.style.width = w + 'px'; box.style.height = h + 'px';
  box.style.cssText = box.style.cssText.replace(/(float|margin|display|position|z-index|transform|outline)\s*:[^;]*;?/g, '');
  const st = box.style;
  if (wrap === 'square-l') { st.float = 'left'; st.margin = '4px 12px 4px 0'; } else if (wrap === 'square-r') { st.float = 'right'; st.margin = '4px 0 4px 12px'; } else if (wrap === 'tb') { st.display = 'block'; st.margin = '6px auto'; } else if (wrap === 'behind') { st.position = 'relative'; st.zIndex = '-1'; } else if (wrap === 'front') { st.position = 'relative'; st.zIndex = '5'; }
  const rot = parseFloat(box.dataset.rot || '0'); if (rot) st.transform = `rotate(${rot}deg)`;
  if (box.dataset.border) st.outline = box.dataset.border;
  img.style.cssText = `width:${W}px;height:${H}px;margin-left:${-l * W}px;margin-top:${-t * H}px;${box.dataset.filter ? `filter:${box.dataset.filter};` : ''}`;
}
export function objectInner(type: string, d: Record<string, string>, w: number, h: number): string {
  if (type === 'chart') return chartSvg(parseChart(d), w, h);
  if (type === 'shape') return shapeSvg(d, w, h);
  if (type === 'smartart') return smartHtml(d, w, h);
  if (type === 'wordart') return wordartHtml(d);
  if (type === 'ink') return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${esc(d.path || '')}" fill="none" stroke="${d.color || '#C00000'}" stroke-width="${d.sw || 2}" stroke-linecap="round" stroke-linejoin="round" opacity="${d.opacity || 1}"/></svg>`;
  return '';
}
export function objectHtml(type: string, d: Record<string, string>, w: number, h: number, wrap = 'inline'): string {
  const attrs = Object.entries(d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  const fl = wrap === 'square-l' ? 'float:left;margin:4px 12px 4px 0;' : wrap === 'square-r' ? 'float:right;margin:4px 0 4px 12px;' : '';
  const size = type === 'wordart' ? '' : `width:${w}px;height:${h}px;`;
  return `<span class="obj" data-obj="${type}" data-w="${w}" data-h="${h}" ${attrs} contenteditable="false" style="${size}${fl}">${objectInner(type, d, w, h)}</span>`;
}
export function refreshObject(el: HTMLElement) {
  const type = el.dataset.obj || ''; if (type === 'image' || type === 'eq') return;
  const w = parseFloat(el.dataset.w || '100'), h = parseFloat(el.dataset.h || '100');
  const d: Record<string, string> = {};
  for (const [k, v] of Object.entries(el.dataset)) if (!['obj', 'w', 'h'].includes(k) && v !== undefined) d[k] = v;
  el.innerHTML = objectInner(type, d, w, h);
  if (type !== 'wordart') { el.style.width = w + 'px'; el.style.height = h + 'px'; }
}
export const eqHtml = (latex: string) => `<span class="obj eq" data-obj="eq" data-latex="${esc(latex)}" contenteditable="false">${latexToMathML(latex)}</span>`;
