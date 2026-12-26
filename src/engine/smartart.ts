// AuraWord SmartArt: a structured, editable diagram object.
// The document stores `SmartArtData` (layout id, node tree as a flat list with levels, colours, style, direction).
// The vector picture (SVG) is *derived* from that data by `renderSmartArt` and regenerated on every edit / resize.

export type SmartCategory = 'list' | 'process' | 'cycle' | 'hierarchy' | 'relationship' | 'matrix' | 'pyramid' | 'picture';

export interface SmartNode {
  id: string;
  text: string;
  level: number; // 0 = top level shape, 1.. = bullet / child
  color?: string; // per-node override
  img?: string; // data URL (picture layouts)
}

export type SmartStyle = 'flat' | 'gradient' | 'outline' | 'shadow';

export interface SmartArtData {
  v: 1;
  layout: string;
  nodes: SmartNode[];
  colors: string; // key of SMART_COLORS
  style: SmartStyle;
  rtl?: boolean; // reversed direction
  title?: string; // alt text
}

export interface LayoutDef { id: string; name: string; cat: SmartCategory; desc: string; sample: string[]; }

export const SMART_CATEGORIES: [SmartCategory, string][] = [
  ['list', 'Список'], ['process', 'Процесс'], ['cycle', 'Цикл'], ['hierarchy', 'Иерархия'],
  ['relationship', 'Связь'], ['matrix', 'Матрица'], ['pyramid', 'Пирамида'], ['picture', 'Рисунок'],
];

export const LAYOUTS: LayoutDef[] = [
  { id: 'block-list', name: 'Простой блочный список', cat: 'list', desc: 'Для групп несвязанных или не требующих порядка блоков информации.', sample: ['Идея', 'План', 'Работа', 'Итог', 'Отчёт'] },
  { id: 'vbullet-list', name: 'Вертикальный список с маркерами', cat: 'list', desc: 'Заголовок слева, пункты справа. Дочерние уровни становятся маркерами.', sample: ['Цель', '\tСнизить затраты', 'Срок', '\tIV квартал', 'Бюджет'] },
  { id: 'hcolumn-list', name: 'Горизонтальный список по столбцам', cat: 'list', desc: 'Столбцы с заголовками и вложенными пунктами.', sample: ['Этап 1', '\tАнализ', '\tОпрос', 'Этап 2', '\tПроект', 'Этап 3', '\tЗапуск'] },
  { id: 'stack-list', name: 'Стек полос', cat: 'list', desc: 'Полосы убывающей ширины, расположенные друг под другом.', sample: ['Первый', 'Второй', 'Третий', 'Четвёртый'] },
  { id: 'basic-process', name: 'Простой процесс', cat: 'process', desc: 'Для показа последовательных шагов процесса.', sample: ['Старт', 'Разработка', 'Тест', 'Выпуск'] },
  { id: 'chevron-process', name: 'Шевроны', cat: 'process', desc: 'Непрерывное движение вперёд по этапам.', sample: ['Планирование', 'Исполнение', 'Контроль', 'Завершение'] },
  { id: 'vertical-process', name: 'Вертикальный процесс', cat: 'process', desc: 'Шаги сверху вниз со стрелками.', sample: ['Заявка', 'Проверка', 'Согласование', 'Исполнение'] },
  { id: 'step-up', name: 'Восходящие шаги', cat: 'process', desc: 'Лестница: каждый шаг выше предыдущего.', sample: ['Основы', 'Практика', 'Мастерство', 'Эксперт'] },
  { id: 'timeline', name: 'Временная шкала', cat: 'process', desc: 'Линия времени с подписями над и под линией.', sample: ['2022', '2023', '2024', '2025', '2026'] },
  { id: 'basic-cycle', name: 'Простой цикл', cat: 'cycle', desc: 'Повторяющийся процесс без начала и конца.', sample: ['Планируй', 'Делай', 'Проверяй', 'Улучшай'] },
  { id: 'radial-cycle', name: 'Радиальный цикл', cat: 'cycle', desc: 'Центральная идея и связанные с ней элементы по кругу.', sample: ['Клиент', 'Продукт', 'Цена', 'Сервис', 'Бренд'] },
  { id: 'block-cycle', name: 'Блочный цикл', cat: 'cycle', desc: 'Блоки на замкнутой дорожке.', sample: ['Сбор', 'Анализ', 'Решение', 'Действие', 'Обзор'] },
  { id: 'org-chart', name: 'Организационная диаграмма', cat: 'hierarchy', desc: 'Иерархия сверху вниз с линиями-соединителями.', sample: ['Директор', '\tОтдел продаж', '\t\tМенеджер А', '\t\tМенеджер Б', '\tОтдел разработки', '\t\tКоманда 1', '\t\tКоманда 2'] },
  { id: 'hierarchy-h', name: 'Горизонтальная иерархия', cat: 'hierarchy', desc: 'Дерево слева направо.', sample: ['Компания', '\tПодразделение 1', '\t\tГруппа А', '\t\tГруппа Б', '\tПодразделение 2', '\t\tГруппа В'] },
  { id: 'venn', name: 'Простая диаграмма Венна', cat: 'relationship', desc: 'Перекрывающиеся области общих идей.', sample: ['Спрос', 'Предложение', 'Цена'] },
  { id: 'target', name: 'Мишень', cat: 'relationship', desc: 'Вложенные кольца: от внешнего к ядру.', sample: ['Рынок', 'Сегмент', 'Клиент'] },
  { id: 'converge', name: 'Сходящиеся стрелки', cat: 'relationship', desc: 'Несколько элементов, ведущих к последнему результату.', sample: ['Данные', 'Люди', 'Процессы', 'Результат'] },
  { id: 'balance', name: 'Равновесие', cat: 'relationship', desc: 'Две чаши (первые два элемента) и основание (третий).', sample: ['Преимущества', 'Риски', 'Решение'] },
  { id: 'basic-matrix', name: 'Простая матрица 2×2', cat: 'matrix', desc: 'Четыре квадранта вокруг центра.', sample: ['Сила', 'Слабость', 'Возможности', 'Угрозы'] },
  { id: 'titled-matrix', name: 'Матрица с заголовком', cat: 'matrix', desc: 'Заголовок слева и четыре квадранта.', sample: ['SWOT', 'Сила', 'Слабость', 'Возможности', 'Угрозы'] },
  { id: 'basic-pyramid', name: 'Простая пирамида', cat: 'pyramid', desc: 'Первый элемент — основание пирамиды.', sample: ['Основа', 'Средний уровень', 'Верх'] },
  { id: 'inverted-pyramid', name: 'Перевёрнутая пирамида', cat: 'pyramid', desc: 'Воронка: самый широкий уровень сверху.', sample: ['Охват', 'Интерес', 'Желание', 'Покупка'] },
  { id: 'pyramid-list', name: 'Список-пирамида', cat: 'pyramid', desc: 'Пирамида слева, пояснения справа.', sample: ['Стратегия', '\tВидение', 'Тактика', '\tПланы', 'Операции', '\tЗадачи'] },
  { id: 'picture-list', name: 'Список с рисунками', cat: 'picture', desc: 'Рисунок слева и подпись справа. Рисунок задаётся для каждого элемента.', sample: ['Первый пункт', 'Второй пункт', 'Третий пункт'] },
  { id: 'picture-grid', name: 'Сетка с подписями', cat: 'picture', desc: 'Карточки: рисунок сверху, подпись снизу.', sample: ['Фото 1', 'Фото 2', 'Фото 3', 'Фото 4'] },
];

export const SMART_COLORS: Record<string, { name: string; colors: string[] }> = {
  colorful: { name: 'Разноцветный', colors: ['#156082', '#E97132', '#196B24', '#0F9ED5', '#A02B93', '#4EA72E'] },
  blue: { name: 'Синий', colors: ['#0F4C81'] },
  orange: { name: 'Оранжевый', colors: ['#C2570C'] },
  green: { name: 'Зелёный', colors: ['#2E7D32'] },
  purple: { name: 'Фиолетовый', colors: ['#6A3FA0'] },
  gray: { name: 'Серый', colors: ['#5F6368'] },
  warm: { name: 'Тёплые тона', colors: ['#B3261E', '#E97132', '#C79100', '#8C5A2B'] },
};

export const SMART_STYLES: [SmartStyle, string][] = [['flat', 'Простая заливка'], ['gradient', 'Градиент'], ['outline', 'Контур'], ['shadow', 'Тень']];

let uid = 0;
export const nid = () => `n${Date.now().toString(36)}${(uid++).toString(36)}`;

/* ------------------------------------------------------------------ data ops */

export function layoutDef(id: string): LayoutDef { return LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0]; }

export function parseOutline(lines: string[]): SmartNode[] {
  const out: SmartNode[] = [];
  for (const raw of lines) {
    const m = /^(\t*)(.*)$/.exec(raw)!;
    const level = Math.min(m[1].length, (out[out.length - 1]?.level ?? -1) + 1);
    out.push({ id: nid(), text: m[2], level });
  }
  return out;
}

export function newSmartArt(layout: string, sample?: string[]): SmartArtData {
  const def = layoutDef(layout);
  return { v: 1, layout: def.id, nodes: parseOutline(sample ?? def.sample), colors: 'colorful', style: 'flat', title: def.name };
}

/** Keep levels consistent: first node is level 0, no jump deeper than +1. */
export function fixLevels(nodes: SmartNode[]): SmartNode[] {
  let prev = -1;
  return nodes.map((n) => { const level = Math.max(0, Math.min(n.level, prev + 1)); prev = level; return level === n.level ? n : { ...n, level }; });
}

const subtreeEnd = (nodes: SmartNode[], i: number) => { let j = i + 1; while (j < nodes.length && nodes[j].level > nodes[i].level) j++; return j; };

export function addNode(d: SmartArtData, after: number, level?: number): { data: SmartArtData; index: number } {
  const nodes = d.nodes.slice();
  if (!nodes.length) { nodes.push({ id: nid(), text: 'Текст', level: 0 }); return { data: { ...d, nodes }, index: 0 }; }
  const i = Math.max(0, Math.min(after, nodes.length - 1));
  const lv = level ?? nodes[i].level;
  const at = subtreeEnd(nodes, i);
  nodes.splice(at, 0, { id: nid(), text: 'Текст', level: lv });
  return { data: { ...d, nodes: fixLevels(nodes) }, index: at };
}
export function removeNode(d: SmartArtData, i: number): SmartArtData {
  const nodes = d.nodes.slice(); nodes.splice(i, 1);
  return { ...d, nodes: fixLevels(nodes) };
}
export function setLevel(d: SmartArtData, i: number, delta: number): SmartArtData {
  const nodes = d.nodes.slice();
  const end = subtreeEnd(nodes, i);
  const maxL = i === 0 ? 0 : nodes[i - 1].level + 1;
  const nl = Math.max(0, Math.min(maxL, nodes[i].level + delta));
  const real = nl - nodes[i].level;
  if (!real) return d;
  for (let k = i; k < end; k++) nodes[k] = { ...nodes[k], level: nodes[k].level + real };
  return { ...d, nodes: fixLevels(nodes) };
}
/** Move a node (with its subtree) up or down among its siblings. */
export function moveNode(d: SmartArtData, i: number, dir: -1 | 1): { data: SmartArtData; index: number } {
  const nodes = d.nodes.slice();
  const lv = nodes[i].level, end = subtreeEnd(nodes, i);
  const block = nodes.slice(i, end);
  if (dir < 0) {
    let j = i - 1;
    while (j >= 0 && nodes[j].level > lv) j--;
    if (j < 0 || nodes[j].level < lv) return { data: d, index: i };
    nodes.splice(i, end - i); nodes.splice(j, 0, ...block);
    return { data: { ...d, nodes }, index: j };
  }
  if (end >= nodes.length || nodes[end].level < lv) return { data: d, index: i };
  const e2 = subtreeEnd(nodes, end);
  const next = nodes.slice(end, e2);
  nodes.splice(i, e2 - i, ...next, ...block);
  return { data: { ...d, nodes }, index: i + next.length };
}

/** Tree view of the flat list. */
export interface TNode { n: SmartNode; kids: TNode[]; idx: number }
export function toTree(nodes: SmartNode[]): TNode[] {
  const roots: TNode[] = [], stack: TNode[] = [];
  nodes.forEach((n, idx) => {
    const t: TNode = { n, kids: [], idx };
    while (stack.length > n.level) stack.pop();
    (stack.length ? stack[stack.length - 1].kids : roots).push(t);
    stack.push(t);
  });
  return roots;
}

/* -------------------------------------------------------------------- render */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f1 = (n: number) => Math.round(n * 10) / 10;

function hexRgb(h: string): [number, number, number] { const m = /^#?([0-9a-f]{6})$/i.exec(h); const v = m ? parseInt(m[1], 16) : 0x156082; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
const toHex = (a: number[]) => `#${a.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
function mix(h: string, w: number): string { const [r, g, b] = hexRgb(h); return toHex([r + (255 - r) * w, g + (255 - g) * w, b + (255 - b) * w]); }
function shade(h: string, k: number): string { const [r, g, b] = hexRgb(h); return toHex([r * k, g * k, b * k]); }
const lum = (h: string) => { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const textOn = (fill: string) => (lum(fill) > 0.62 ? '#1f1f1f' : '#ffffff');

interface Line { t: string; b?: boolean; sz: number }
function wrapLine(t: string, maxW: number, fs: number): string[] {
  const per = Math.max(1, Math.floor(maxW / (fs * 0.6)));
  const out: string[] = []; let cur = '';
  for (const w of t.split(/\s+/)) {
    if (!w) continue;
    let word = w;
    while (word.length > per) { if (cur) { out.push(cur); cur = ''; } out.push(word.slice(0, per)); word = word.slice(per); }
    if (!cur) cur = word; else if ((cur + ' ' + word).length <= per) cur += ' ' + word; else { out.push(cur); cur = word; }
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}

class Canvas {
  defs: string[] = []; body: string[] = []; gid = 0; minFs = 99;
  constructor(public style: SmartStyle, public cap?: number) {}
  private paint(color: string): { fill: string; stroke: string; filter: string; text: string } {
    const st = this.style;
    if (st === 'outline') return { fill: '#ffffff', stroke: color, filter: '', text: '#1f1f1f' };
    if (st === 'gradient') {
      const id = `g${this.gid++}`;
      this.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(color, 0.28)}"/><stop offset="1" stop-color="${shade(color, 0.86)}"/></linearGradient>`);
      return { fill: `url(#${id})`, stroke: shade(color, 0.8), filter: '', text: textOn(color) };
    }
    if (st === 'shadow') return { fill: color, stroke: 'none', filter: 'url(#sh)', text: textOn(color) };
    return { fill: color, stroke: 'none', filter: '', text: textOn(color) };
  }
  /** emit a shape; `geom` has a "%s" placeholder for presentation attributes. */
  shape(geom: string, color: string, extra = '') {
    const p = this.paint(color);
    this.body.push(geom.replace('%s', `fill="${p.fill}" stroke="${p.stroke}" ${p.stroke !== 'none' ? 'stroke-width="2.5"' : ''} ${p.filter ? `filter="${p.filter}"` : ''} ${extra}`));
  }
  text(x: number, y: number, w: number, h: number, items: Line[], color: string, maxFs = 26, anchor: 'middle' | 'start' = 'middle', pad = 6) {
    items = items.filter((l) => l.t !== '' || items.length === 1);
    if (!items.length) return;
    const iw = Math.max(10, w - pad * 2), ih = Math.max(8, h - pad);
    let fs = Math.min(maxFs, this.cap ?? 99), wrapped: Line[] = [];
    for (; fs >= 7; fs -= 1) {
      if (fs > 8 && items.some((l) => l.t.split(/\s+/).some((w) => w.length * f1(fs * l.sz) * 0.6 > iw))) continue; // never break inside a word unless it is the last resort
      wrapped = [];
      for (const l of items) { const sz = f1(fs * l.sz); for (const t of wrapLine(l.t, iw, sz)) wrapped.push({ t, b: l.b, sz }); }
      const total = wrapped.reduce((a, l) => a + l.sz * 1.22, 0);
      const longest = Math.max(...wrapped.map((l) => l.t.length * l.sz * 0.6));
      if (total <= ih && longest <= iw + 1) break;
    }
    this.minFs = Math.min(this.minFs, Math.max(fs, 7));
    const total = wrapped.reduce((a, l) => a + l.sz * 1.22, 0);
    let cy = y + (h - total) / 2;
    const tx = anchor === 'middle' ? x + w / 2 : x + pad;
    const out: string[] = [];
    for (const l of wrapped) { cy += l.sz * 1.22; out.push(`<text x="${f1(tx)}" y="${f1(cy - l.sz * 0.28)}" font-size="${l.sz}" ${l.b ? 'font-weight="700"' : ''} text-anchor="${anchor}">${esc(l.t)}</text>`); }
    this.body.push(`<g fill="${color}" font-family="Segoe UI, Arial, sans-serif">${out.join('')}</g>`);
  }
  rect(x: number, y: number, w: number, h: number, color: string, r = 8) {
    this.shape(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(1, w))}" height="${f1(Math.max(1, h))}" rx="${r}" %s/>`, color);
  }
  /** soft container (tinted box) used behind bullet text */
  panel(x: number, y: number, w: number, h: number, color: string) {
    this.body.push(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(1, w))}" height="${f1(Math.max(1, h))}" rx="8" fill="${mix(color, 0.88)}" stroke="${color}" stroke-width="1"/>`);
  }
  poly(pts: [number, number][], color: string) {
    this.shape(`<polygon points="${pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ')}" stroke-linejoin="round" %s/>`, color);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, extra = '') {
    this.shape(`<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" %s/>`, color, extra);
  }
  line(x1: number, y1: number, x2: number, y2: number, color = '#7f7f7f', w = 2) { this.body.push(`<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`); }
  arrow(x: number, y: number, ang: number, size: number, color: string) {
    this.body.push(`<polygon points="${-size},${f1(-size * 0.8)} ${size},0 ${-size},${f1(size * 0.8)}" fill="${color}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(ang)})"/>`);
  }
  picture(x: number, y: number, w: number, h: number, src: string | undefined, color: string) {
    if (src) {
      const id = `c${this.gid++}`;
      this.defs.push(`<clipPath id="${id}"><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="6"/></clipPath>`);
      this.body.push(`<image href="${src}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`);
      this.body.push(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="6" fill="none" stroke="${color}" stroke-width="2"/>`);
    } else {
      this.body.push(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="6" fill="${mix(color, 0.85)}" stroke="${color}" stroke-width="1.5"/>`);
      const s = Math.min(w, h) * 0.5, cx = x + w / 2, cy = y + h / 2;
      this.body.push(`<g fill="${mix(color, 0.45)}"><circle cx="${f1(cx - s * 0.22)}" cy="${f1(cy - s * 0.2)}" r="${f1(s * 0.14)}"/><polygon points="${f1(cx - s * 0.5)},${f1(cy + s * 0.4)} ${f1(cx - s * 0.1)},${f1(cy - s * 0.05)} ${f1(cx + s * 0.15)},${f1(cy + s * 0.2)} ${f1(cx + s * 0.3)},${f1(cy + s * 0.02)} ${f1(cx + s * 0.5)},${f1(cy + s * 0.4)}"/></g>`);
    }
  }
}

function colorOf(d: SmartArtData, n: SmartNode, i: number): string {
  if (n.color) return n.color;
  const sc = SMART_COLORS[d.colors] ?? SMART_COLORS.colorful;
  if (sc.colors.length > 1) return sc.colors[i % sc.colors.length];
  return mix(sc.colors[0], Math.min(0.5, i * 0.12));
}

const flat = (t: TNode, depth: number): string[] => [`${depth === 0 ? '• ' : '– '}${t.n.text}`, ...t.kids.flatMap((k) => flat(k, depth + 1))];
const bullets = (t: TNode): Line[] => t.kids.flatMap((k) => flat(k, 0)).map((s) => ({ t: s, sz: 1 }));
const lines = (t: TNode, mainSz = 1): Line[] => [{ t: t.n.text, b: t.kids.length > 0 || undefined, sz: mainSz }, ...bullets(t).map((l) => ({ ...l, sz: 0.78 }))];
function order<T>(a: T[], d: SmartArtData): T[] { return d.rtl ? a.slice().reverse() : a; }
const depthOf = (t: TNode): number => 1 + Math.max(0, ...t.kids.map(depthOf));
const leavesOf = (t: TNode): number => (t.kids.length ? t.kids.reduce((a, k) => a + leavesOf(k), 0) : 1);

/** Layout + paint. Two passes: the first finds the smallest fitted font, the second renders every shape with that same size (as Word does). */
export function renderSmartArt(d: SmartArtData, W: number, H: number): string {
  const first = build(d, W, H);
  if (NO_UNIFY.has(d.layout)) return first.svg;
  return first.minFs < 99 ? build(d, W, H, first.minFs).svg : first.svg;
}

const NO_UNIFY = new Set(['basic-pyramid', 'inverted-pyramid', 'pyramid-list', 'target', 'venn']);

function build(d: SmartArtData, W: number, H: number, cap?: number): { svg: string; minFs: number } {
  W = Math.max(40, Math.round(W)); H = Math.max(30, Math.round(H));
  const c = new Canvas(d.style, cap);
  const roots = toTree(d.nodes);
  const n = roots.length;
  const M = 10;
  const col = (t: TNode, i: number) => colorOf(d, t.n, i);
  const tcol = (fill: string) => (c.style === 'outline' ? '#1f1f1f' : textOn(fill));
  const label = (t: TNode, x: number, y: number, w: number, h: number, fill: string, maxFs = 24) => c.text(x, y, w, h, lines(t), tcol(fill), maxFs);
  const strip = (x: number, y: number, w: number, h: number, t: TNode, f: number | string) => { void f; c.text(x, y, w, h, bullets(t), '#1f1f1f', 18, 'start', 10); };

  if (n === 0) {
    c.body.push(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#8a8a8a" font-family="Segoe UI, Arial" font-size="14">[Текст]</text>`);
  } else switch (d.layout) {
    case 'block-list': {
      let best = { cols: 1, s: 0 };
      for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols); const s = Math.min((W - 2 * M) / cols / 1.6, (H - 2 * M) / rows); if (s > best.s) best = { cols, s }; }
      const cols = best.cols, rows = Math.ceil(n / cols), g = 12;
      const cw = (W - 2 * M - g * (cols - 1)) / cols, ch = (H - 2 * M - g * (rows - 1)) / rows;
      order(roots, d).forEach((t, i) => { const x = M + (i % cols) * (cw + g), y = M + Math.floor(i / cols) * (ch + g), f = col(t, i); c.rect(x, y, cw, ch, f); label(t, x, y, cw, ch, f); });
      break;
    }
    case 'vbullet-list': {
      const g = 10, rh = (H - 2 * M - g * (n - 1)) / n, lw = (W - 2 * M) * 0.36;
      order(roots, d).forEach((t, i) => {
        const y = M + i * (rh + g), f = col(t, i);
        if (!t.kids.length) { c.rect(M, y, W - 2 * M, rh, f); c.text(M, y, W - 2 * M, rh, [{ t: t.n.text, b: true, sz: 1 }], tcol(f)); return; }
        const rx = d.rtl ? W - M - lw : M, bx = d.rtl ? M : M + lw - 6;
        c.panel(bx, y + 3, W - 2 * M - lw + 6, rh - 6, f);
        strip(bx + 6, y + 3, W - 2 * M - lw - 6, rh - 6, t, f);
        c.rect(rx, y, lw, rh, f); c.text(rx, y, lw, rh, [{ t: t.n.text, b: true, sz: 1 }], tcol(f));
      });
      break;
    }
    case 'hcolumn-list': {
      const g = 12, cw = (W - 2 * M - g * (n - 1)) / n, hh = Math.min(54, H * 0.24);
      order(roots, d).forEach((t, i) => {
        const x = M + i * (cw + g), f = col(t, i);
        c.rect(x, M, cw, hh, f, 8); c.text(x, M, cw, hh, [{ t: t.n.text, b: true, sz: 1 }], tcol(f), 22);
        c.panel(x, M + hh + 6, cw, H - 2 * M - hh - 6, f); strip(x, M + hh + 6, cw, H - 2 * M - hh - 6, t, f);
      });
      break;
    }
    case 'stack-list': {
      const g = 8, rh = (H - 2 * M - g * (n - 1)) / n;
      order(roots, d).forEach((t, i) => { const w = (W - 2 * M) * (1 - 0.1 * Math.min(i, 5)), x = d.rtl ? W - M - w : M + ((W - 2 * M) - w) / 2, y = M + i * (rh + g), f = col(t, i); c.rect(x, y, w, rh, f, 10); label(t, x, y, w, rh, f); });
      break;
    }
    case 'basic-process': {
      const aw = Math.min(30, W * 0.05), bw = (W - 2 * M - aw * (n - 1)) / n, bh = Math.min(H - 2 * M, bw * 1.1, 150), y = (H - bh) / 2;
      order(roots, d).forEach((t, i) => {
        const x = M + i * (bw + aw), f = col(t, i); c.rect(x, y, bw, bh, f, 10); label(t, x, y, bw, bh, f);
        if (i < n - 1) c.arrow(x + bw + aw / 2, H / 2, d.rtl ? 180 : 0, aw * 0.32, '#8a8a8a');
      });
      break;
    }
    case 'chevron-process': {
      const ov = Math.min(26, W / (n * 4)), cw = (W - 2 * M + ov * (n - 1)) / n, ch = Math.min(H - 2 * M, 130), y = (H - ch) / 2, tip = Math.min(ch * 0.3, cw * 0.2);
      order(roots, d).forEach((t, i) => {
        const x = M + i * (cw - ov), f = col(t, i);
        const pts: [number, number][] = d.rtl
          ? [[x + cw, y], [x + tip, y], [x, y + ch / 2], [x + tip, y + ch], [x + cw, y + ch], [x + cw - tip, y + ch / 2]]
          : [[x, y], [x + cw - tip, y], [x + cw, y + ch / 2], [x + cw - tip, y + ch], [x, y + ch], [x + tip, y + ch / 2]];
        c.poly(pts, f); label(t, x + tip * 0.75, y, cw - tip * 1.5, ch, f, 22);
      });
      break;
    }
    case 'vertical-process': {
      const aw = Math.min(22, H * 0.07), bh = (H - 2 * M - aw * (n - 1)) / n, bw = Math.min(W - 2 * M, 420), x = (W - bw) / 2;
      order(roots, d).forEach((t, i) => {
        const y = M + i * (bh + aw), f = col(t, i); c.rect(x, y, bw, bh, f, 10); label(t, x, y, bw, bh, f);
        if (i < n - 1) c.arrow(W / 2, y + bh + aw / 2, 90, aw * 0.36, '#8a8a8a');
      });
      break;
    }
    case 'step-up': {
      const g = 8, bw = (W - 2 * M - g * (n - 1)) / n, step = n > 1 ? ((H - 2 * M) * 0.7) / (n - 1) : 0, minH = (H - 2 * M) * 0.3;
      order(roots, d).forEach((t, i) => {
        const h = Math.min(H - 2 * M, minH + step * i), x = M + i * (bw + g), y = H - M - h, f = col(t, i);
        c.rect(x, y, bw, h, f, 6); label(t, x, y, bw, h, f);
      });
      break;
    }
    case 'timeline': {
      const y0 = H / 2; c.line(M, y0, W - M - 6, y0, '#8a8a8a', 4); c.arrow(W - M, y0, 0, 9, '#8a8a8a');
      const sp = (W - 2 * M - 30) / n, bw = Math.min(sp * 1.6, 170), bh = Math.min(H / 2 - 30, 70);
      order(roots, d).forEach((t, i) => {
        const cx = M + 15 + sp * (i + 0.5), f = col(t, i), up = i % 2 === 0;
        c.ellipse(cx, y0, 9, 9, f); c.line(cx, up ? y0 - 9 : y0 + 9, cx, up ? y0 - 22 : y0 + 22, f, 2);
        const by = up ? y0 - 22 - bh : y0 + 22, bx = Math.max(M, Math.min(W - M - bw, cx - bw / 2));
        c.rect(bx, by, bw, bh, f, 8); label(t, bx, by, bw, bh, f, 20);
      });
      break;
    }
    case 'basic-cycle': case 'block-cycle': {
      const cx = W / 2, cy = H / 2, bw = Math.min(W * 0.26, 150), bh = Math.min(H * 0.22, 70);
      const rx = W / 2 - M - bw / 2, ry = H / 2 - M - bh / 2, sg = d.rtl ? -1 : 1;
      if (d.layout === 'block-cycle') c.body.push(`<ellipse cx="${cx}" cy="${cy}" rx="${f1(rx)}" ry="${f1(ry)}" fill="none" stroke="#bdbdbd" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>`);
      const pos = roots.map((_, i) => { const a = -Math.PI / 2 + sg * (2 * Math.PI * i) / n; return { a, x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }; });
      if (d.layout === 'basic-cycle' && n > 1) pos.forEach((p, i) => {
        const da = (sg * 2 * Math.PI) / n, am = p.a + da / 2;
        const tang = Math.atan2(sg * ry * Math.cos(am), -sg * rx * Math.sin(am)) * 180 / Math.PI;
        c.arrow(cx + rx * Math.cos(am), cy + ry * Math.sin(am), tang, 10, '#8a8a8a'); void i;
      });
      roots.forEach((t, i) => {
        const p = pos[i], f = col(t, i);
        if (d.layout === 'basic-cycle') { c.ellipse(p.x, p.y, bw / 2, bh / 2, f); label(t, p.x - bw / 2 + 8, p.y - bh / 2, bw - 16, bh, f, 20); }
        else { c.rect(p.x - bw / 2, p.y - bh / 2, bw, bh, f, 10); label(t, p.x - bw / 2, p.y - bh / 2, bw, bh, f, 20); }
      });
      break;
    }
    case 'radial-cycle': {
      const cx = W / 2, cy = H / 2, rest = roots.slice(1), m = Math.max(1, rest.length), sg = d.rtl ? -1 : 1;
      const cr = Math.min(W, H) * 0.17, bw = Math.min(W * 0.24, 140), bh = Math.min(H * 0.2, 64);
      const rx = W / 2 - M - bw / 2, ry = H / 2 - M - bh / 2;
      const at = (i: number) => { const a = -Math.PI / 2 + sg * (2 * Math.PI * i) / m; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; };
      rest.forEach((_, i) => { const [x, y] = at(i); c.line(cx, cy, x, y, '#a6a6a6', 3); });
      rest.forEach((t, i) => { const [x, y] = at(i), f = col(t, i + 1); c.ellipse(x, y, bw / 2, bh / 2, f); label(t, x - bw / 2 + 8, y - bh / 2, bw - 16, bh, f, 20); });
      const f0 = col(roots[0], 0); c.ellipse(cx, cy, cr * 1.2, cr, f0); label(roots[0], cx - cr * 1.05, cy - cr * 0.85, cr * 2.1, cr * 1.7, f0, 22);
      break;
    }
    case 'org-chart': {
      const levels = Math.max(...roots.map(depthOf)), total = roots.reduce((a, r) => a + leavesOf(r), 0);
      const gx = 12, gy = Math.min(34, H * 0.12);
      const bw = Math.min(150, (W - 2 * M - gx * (total - 1)) / total), bh = Math.min(64, (H - 2 * M - gy * (levels - 1)) / levels);
      const slot = (W - 2 * M) / total, oy = (H - 2 * M - (levels * bh + (levels - 1) * gy)) / 2;
      let leaf = 0, k = 0;
      const place = (t: TNode, lv: number): { x: number; y: number } => {
        const y = M + oy + lv * (bh + gy), f = col(t, k++);
        let cx: number, kids: { x: number; y: number }[] = [];
        if (!t.kids.length) { cx = M + slot * (leaf + 0.5); leaf++; } else { kids = order(t.kids, d).map((kk) => place(kk, lv + 1)); cx = (kids[0].x + kids[kids.length - 1].x) / 2; }
        if (kids.length) { const my = y + bh + gy / 2; c.line(cx, y + bh, cx, my, '#8a8a8a'); c.line(kids[0].x, my, kids[kids.length - 1].x, my, '#8a8a8a'); kids.forEach((q) => c.line(q.x, my, q.x, q.y, '#8a8a8a')); }
        c.rect(cx - bw / 2, y, bw, bh, f, 6); c.text(cx - bw / 2, y, bw, bh, [{ t: t.n.text, sz: 1 }], tcol(f), 18);
        return { x: cx, y };
      };
      order(roots, d).forEach((r) => place(r, 0));
      break;
    }
    case 'hierarchy-h': {
      const levels = Math.max(...roots.map(depthOf)), total = roots.reduce((a, r) => a + leavesOf(r), 0);
      const gx = Math.min(36, W * 0.07), bw = (W - 2 * M - gx * (levels - 1)) / levels, slot = (H - 2 * M) / total, bh = Math.min(48, slot * 0.8);
      let leaf = 0, k = 0;
      const place = (t: TNode, lv: number): { x: number; y: number } => {
        const x = d.rtl ? W - M - bw - lv * (bw + gx) : M + lv * (bw + gx), f = col(t, k++);
        let cy: number, kids: { x: number; y: number }[] = [];
        if (!t.kids.length) { cy = M + slot * (leaf + 0.5); leaf++; } else { kids = t.kids.map((kk) => place(kk, lv + 1)); cy = (kids[0].y + kids[kids.length - 1].y) / 2; }
        if (kids.length) { const mx = d.rtl ? x - gx / 2 : x + bw + gx / 2; c.line(d.rtl ? x : x + bw, cy, mx, cy, '#8a8a8a'); c.line(mx, kids[0].y, mx, kids[kids.length - 1].y, '#8a8a8a'); kids.forEach((q) => c.line(mx, q.y, d.rtl ? q.x + bw : q.x, q.y, '#8a8a8a')); }
        c.rect(x, cy - bh / 2, bw, bh, f, 6); c.text(x, cy - bh / 2, bw, bh, [{ t: t.n.text, sz: 1 }], tcol(f), 18);
        return { x, y: cy };
      };
      roots.forEach((r) => place(r, 0));
      break;
    }
    case 'venn': {
      const rr = Math.max(10, Math.min(H / 2 - M, (W - 2 * M) / (2 + 1.2 * Math.max(0, n - 1)))), st = rr * 1.2, tot = 2 * rr + st * (n - 1), x0 = (W - tot) / 2 + rr, cy = H / 2;
      const list = order(roots, d);
      list.forEach((t, i) => c.ellipse(x0 + i * st, cy, rr, rr, col(t, i), 'fill-opacity=".62"'));
      list.forEach((t, i) => { const half = n > 1 ? Math.max(st * 0.9, rr * 1.0) : rr * 1.4, cx = x0 + i * st + (n > 1 ? (i === 0 ? -st * 0.12 : i === n - 1 ? st * 0.12 : 0) : 0); c.text(cx - half / 2, cy - rr * 0.5, half, rr, lines(t), '#1f1f1f', 20); });
      break;
    }
    case 'target': {
      const R = Math.min(W / 2, H / 2) - M, cx = W / 2, cy = H / 2;
      for (let i = 0; i < n; i++) c.ellipse(cx, cy, R * (1 - i / n), R * (1 - i / n), col(roots[i], i));
      for (let i = 0; i < n; i++) {
        const rad = R * (1 - i / n), f = col(roots[i], i), inner = R * (1 - (i + 1) / n);
        if (i === n - 1) c.text(cx - rad * 0.8, cy - rad * 0.5, rad * 1.6, rad, lines(roots[i]), tcol(f), 20);
        else c.text(cx - rad * 0.7, cy - rad + 2, rad * 1.4, rad - inner - 4, [{ t: roots[i].n.text, b: true, sz: 1 }], tcol(f), 18);
      }
      break;
    }
    case 'converge': {
      const g = 10, m = Math.max(1, n - 1), bh = Math.min(64, (H - 2 * M - g * (m - 1)) / m), bw = Math.min(W * 0.32, 170), top = (H - (m * bh + (m - 1) * g)) / 2;
      const rw = Math.min(W * 0.3, 160), rh = Math.min(H * 0.5, 120), rx0 = d.rtl ? M : W - M - rw, ry0 = (H - rh) / 2;
      if (n === 1) { const f = col(roots[0], 0); c.rect(M, M, W - 2 * M, H - 2 * M, f, 12); label(roots[0], M, M, W - 2 * M, H - 2 * M, f); break; }
      roots.slice(0, m).forEach((t, i) => {
        const x = d.rtl ? W - M - bw : M, y = top + i * (bh + g), f = col(t, i); c.rect(x, y, bw, bh, f, 8); label(t, x, y, bw, bh, f, 20);
        c.line(d.rtl ? x : x + bw, y + bh / 2, d.rtl ? rx0 + rw + 12 : rx0 - 12, H / 2, '#8a8a8a', 2.5);
      });
      const f = col(roots[n - 1], n - 1); c.arrow(d.rtl ? rx0 + rw + 8 : rx0 - 8, H / 2, d.rtl ? 180 : 0, 9, '#8a8a8a'); c.rect(rx0, ry0, rw, rh, f, 12); label(roots[n - 1], rx0, ry0, rw, rh, f, 22);
      break;
    }
    case 'balance': {
      const by = H * 0.18, pw = Math.min(W * 0.4, 230), ph = H * 0.34, base = roots[2];
      c.line(W / 2 - pw * 0.65, by, W / 2 + pw * 0.65, by, '#6b6b6b', 5);
      if (base) { const f = col(base, 2); c.poly([[W / 2 - 14, by], [W / 2 + 14, by], [W / 2 + 40, H - M - 26], [W / 2 - 40, H - M - 26]], f); c.rect(W / 2 - 80, H - M - 26, 160, 26, f, 6); c.text(W / 2 - 80, H - M - 26, 160, 26, [{ t: base.n.text, b: true, sz: 1 }], tcol(f), 14); }
      [roots[0], roots[1]].forEach((t, i) => {
        if (!t) return; const cx = i === 0 ? W / 2 - pw * 0.65 : W / 2 + pw * 0.65, f = col(t, i);
        c.line(cx, by, cx, by + 20, '#6b6b6b', 3); c.poly([[cx - pw / 2, by + 20], [cx + pw / 2, by + 20], [cx + pw * 0.4, by + 20 + ph], [cx - pw * 0.4, by + 20 + ph]], f); c.text(cx - pw * 0.4, by + 20, pw * 0.8, ph, lines(t), tcol(f), 20);
      });
      break;
    }
    case 'basic-matrix': case 'titled-matrix': {
      const titled = d.layout === 'titled-matrix' && n > 1, tw = titled ? Math.min(W * 0.22, 130) : 0, g = 8;
      const gx0 = M + (titled ? tw + g : 0), cw = (W - gx0 - M - g) / 2, ch = (H - 2 * M - g) / 2;
      const cells = titled ? roots.slice(1, 5) : roots.slice(0, 4);
      if (titled) { const f = col(roots[0], 0); c.rect(M, M, tw, H - 2 * M, f, 10); label(roots[0], M, M, tw, H - 2 * M, f, 22); }
      cells.forEach((t, i) => { const x = gx0 + (i % 2) * (cw + g), y = M + Math.floor(i / 2) * (ch + g), f = col(t, i + (titled ? 1 : 0)); c.rect(x, y, cw, ch, f, 10); label(t, x, y, cw, ch, f); });
      if (!titled) c.body.push(`<circle cx="${W / 2}" cy="${H / 2}" r="${f1(Math.min(cw, ch) * 0.16)}" fill="#fff" stroke="#bdbdbd" stroke-width="2"/>`);
      break;
    }
    case 'basic-pyramid': case 'inverted-pyramid': case 'pyramid-list': {
      const list = d.layout === 'pyramid-list', inv = d.layout === 'inverted-pyramid';
      const pw = list ? W * 0.46 : W - 2 * M, hh = H - 2 * M, lh = hh / n, g = 3, cx = M + pw / 2;
      const wAt = (yy: number) => (inv ? pw * (1 - (yy - M) / hh) : pw * ((yy - M) / hh));
      for (let i = 0; i < n; i++) {
        const t = roots[i], lvl = inv ? i : n - 1 - i, y1 = M + lvl * lh + g / 2, y2 = M + (lvl + 1) * lh - g / 2, f = col(t, i);
        const wt = wAt(y1), wb = wAt(y2);
        c.poly([[cx - wt / 2, y1], [cx + wt / 2, y1], [cx + wb / 2, y2], [cx - wb / 2, y2]], f);
        const tw = Math.max(Math.min(wt, wb) + Math.abs(wb - wt) * 0.3, (wt + wb) * 0.36);
        if (list) {
          c.text(cx - tw / 2, y1, tw, y2 - y1, [{ t: t.n.text, sz: 1 }], tcol(f), 16);
          const bx = M + pw + 16, bw = W - M - bx;
          c.line(cx + Math.max(wt, wb) / 2 + 4, (y1 + y2) / 2, bx, (y1 + y2) / 2, f, 2);
          c.panel(bx, y1 + 2, bw, y2 - y1 - 4, f);
          c.text(bx, y1 + 2, bw, y2 - y1 - 4, t.kids.length ? bullets(t) : [{ t: t.n.text, sz: 1 }], '#1f1f1f', 16, 'start', 10);
        } else c.text(cx - tw / 2, y1, tw, y2 - y1, lines(t), tcol(f), 20);
      }
      break;
    }
    case 'picture-list': {
      const g = 10, rh = (H - 2 * M - g * (n - 1)) / n, ps = Math.min(rh, W * 0.3);
      order(roots, d).forEach((t, i) => {
        const y = M + i * (rh + g), f = col(t, i), bx = d.rtl ? M : M + ps + 8, bw = W - 2 * M - ps - 8, px = d.rtl ? W - M - ps : M;
        c.picture(px, y + (rh - ps) / 2, ps, ps, t.n.img, f);
        c.rect(bx, y + rh * 0.12, bw, rh * 0.76, f, 10); label(t, bx, y + rh * 0.12, bw, rh * 0.76, f, 22);
      });
      break;
    }
    case 'picture-grid': {
      let best = { cols: 1, s: 0 };
      for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols); const s = Math.min((W - 2 * M) / cols, ((H - 2 * M) / rows) * 0.8); if (s > best.s) best = { cols, s }; }
      const cols = best.cols, rows = Math.ceil(n / cols), g = 12, cw = (W - 2 * M - g * (cols - 1)) / cols, ch = (H - 2 * M - g * (rows - 1)) / rows, th = Math.min(34, ch * 0.28);
      order(roots, d).forEach((t, i) => { const x = M + (i % cols) * (cw + g), y = M + Math.floor(i / cols) * (ch + g), f = col(t, i); c.picture(x, y, cw, ch - th - 4, t.n.img, f); c.rect(x, y + ch - th, cw, th, f, 6); c.text(x, y + ch - th, cw, th, [{ t: t.n.text, sz: 1 }], tcol(f), 16); });
      break;
    }
    default:
      c.body.push(`<text x="10" y="20" font-size="12">Неизвестный макет ${esc(d.layout)}</text>`);
  }
  const defs = `<defs><filter id="sh" x="-10%" y="-10%" width="125%" height="135%"><feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity=".35"/></filter>${c.defs.join('')}</defs>`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs}${c.body.join('')}</svg>`, minFs: c.minFs };
}

export function smartDataUrl(d: SmartArtData, w: number, h: number): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderSmartArt(d, w, h));
}

/* --------------------------------------------------------------- persistence */

export function serializeSmart(d: SmartArtData): string { return JSON.stringify(d); }
export function parseSmart(s: string): SmartArtData | null {
  try {
    const o = JSON.parse(s) as SmartArtData;
    if (!o || o.v !== 1 || !Array.isArray(o.nodes) || typeof o.layout !== 'string') return null;
    o.nodes = fixLevels(o.nodes.map((n) => ({ ...n, id: n.id || nid(), text: String(n.text ?? ''), level: Number(n.level) || 0 })));
    if (!SMART_COLORS[o.colors]) o.colors = 'colorful';
    return o;
  } catch { return null; }
}
