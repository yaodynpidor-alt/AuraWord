import type { Doc, Para, PageSetup, StyleDef, RunFmt } from './types';

export const DEFAULT_FONT = 'Aptos';
export const DEFAULT_SIZE = 12;

export const FONT_STACKS: Record<string, string> = {
  Aptos: "Aptos, Calibri, 'Segoe UI', Arial, sans-serif",
  'Aptos Display': "'Aptos Display', Aptos, Calibri, 'Segoe UI', Arial, sans-serif",
  Calibri: "Calibri, Carlito, 'Segoe UI', Arial, sans-serif",
  Cambria: "Cambria, Caladea, Georgia, serif",
  'Times New Roman': "'Times New Roman', Times, serif",
  Arial: 'Arial, Helvetica, sans-serif',
  Georgia: 'Georgia, serif',
  Verdana: 'Verdana, Geneva, sans-serif',
  Tahoma: 'Tahoma, Geneva, sans-serif',
  'Segoe UI': "'Segoe UI', system-ui, sans-serif",
  'Trebuchet MS': "'Trebuchet MS', sans-serif",
  'Courier New': "'Courier New', Courier, monospace",
  Consolas: "Consolas, 'Courier New', monospace",
  'Comic Sans MS': "'Comic Sans MS', cursive",
  'Cambria Math': "'Cambria Math', Cambria, 'STIX Two Math', serif",
};

export const FONT_LIST = [
  'Aptos',
  'Aptos Display',
  'Arial',
  'Calibri',
  'Cambria',
  'Comic Sans MS',
  'Consolas',
  'Courier New',
  'Georgia',
  'Segoe UI',
  'Tahoma',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
];

export const FONT_SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];

export function fontStack(name: string | undefined): string {
  if (!name) return FONT_STACKS[DEFAULT_FONT];
  return FONT_STACKS[name] ?? `'${name}', ${FONT_STACKS[DEFAULT_FONT]}`;
}

const HEAD = '#0F4761';

export const DEFAULT_STYLES: Record<string, StyleDef> = {
  Normal: { name: 'Обычный', font: DEFAULT_FONT, size: DEFAULT_SIZE, before: 0, after: 8, line: 1.08 },
  NoSpacing: { name: 'Без интервала', before: 0, after: 0, line: 1 },
  Heading1: { name: 'Заголовок 1', font: 'Aptos Display', size: 20, color: HEAD, before: 18, after: 4, line: 1.08, outline: 1, keepNext: true },
  Heading2: { name: 'Заголовок 2', font: 'Aptos Display', size: 16, color: HEAD, before: 8, after: 4, line: 1.08, outline: 2, keepNext: true },
  Heading3: { name: 'Заголовок 3', font: 'Aptos', size: 14, color: HEAD, before: 8, after: 4, line: 1.08, outline: 3, keepNext: true },
  Heading4: { name: 'Заголовок 4', font: 'Aptos', size: 12, color: HEAD, i: true, before: 4, after: 2, line: 1.08, outline: 4, keepNext: true },
  Title: { name: 'Название', font: 'Aptos Display', size: 28, before: 0, after: 4, line: 1, color: '#000000' },
  Subtitle: { name: 'Подзаголовок', size: 14, color: '#595959', before: 0, after: 8, line: 1.08 },
  Quote: { name: 'Цитата', i: true, color: '#404040', align: 'center', before: 10, after: 8, indL: 43 },
  ListParagraph: { name: 'Абзац списка', before: 0, after: 8, line: 1.08, indL: 36 },
  TOCHeading: { name: 'Заголовок оглавления', font: 'Aptos Display', size: 16, color: HEAD, before: 12, after: 4 },
  TOC1: { name: 'Оглавление 1', before: 0, after: 4 },
  TOC2: { name: 'Оглавление 2', before: 0, after: 4, indL: 14 },
  TOC3: { name: 'Оглавление 3', before: 0, after: 4, indL: 28 },
  Bibliography: { name: 'Список литературы', before: 0, after: 6, indL: 36, indFirst: -36 },
  NoteText: { name: 'Текст сноски', size: 10, before: 0, after: 2, line: 1 },
};

export const GALLERY_STYLES = ['Normal', 'NoSpacing', 'Heading1', 'Heading2', 'Heading3', 'Title', 'Subtitle', 'Quote', 'ListParagraph'];

export function styleOf(doc: Doc, id: string): StyleDef {
  return doc.styles[id] ?? doc.styles.Normal ?? DEFAULT_STYLES.Normal;
}

export interface Effective {
  font: string;
  size: number;
  color: string;
  b: boolean;
  i: boolean;
  u: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  before: number;
  after: number;
  line: number;
  indL: number;
  indR: number;
  first: number;
}

export function effectivePara(doc: Doc, p: Para): Effective {
  const n = doc.styles.Normal ?? DEFAULT_STYLES.Normal;
  const s = styleOf(doc, p.style);
  const list = p.list ? 36 * (p.list.level + 1) : 0;
  const indL = p.ind?.l ?? (p.list ? list : s.indL ?? 0);
  const first = p.ind?.first ?? (p.list ? -18 : s.indFirst ?? 0);
  return {
    font: s.font ?? n.font ?? DEFAULT_FONT,
    size: s.size ?? n.size ?? DEFAULT_SIZE,
    color: s.color ?? n.color ?? '#000000',
    b: s.b ?? false,
    i: s.i ?? false,
    u: s.u ?? false,
    align: p.align ?? s.align ?? 'left',
    before: p.sp?.before ?? s.before ?? 0,
    after: p.sp?.after ?? s.after ?? 0,
    line: p.sp?.line ?? s.line ?? 1,
    indL,
    indR: p.ind?.r ?? 0,
    first,
  };
}

/** Effective run formatting (style + direct) used by toolbar state. */
export function effectiveRun(doc: Doc, p: Para, f: RunFmt) {
  const e = effectivePara(doc, p);
  return {
    font: f.font ?? e.font,
    size: f.size ?? e.size,
    color: f.color ?? e.color,
    b: f.b ?? e.b,
    i: f.i ?? e.i,
    u: f.u ?? e.u,
  };
}

export const PAGE_SIZES: Record<string, { name: string; w: number; h: number }> = {
  A4: { name: 'A4', w: 595.3, h: 841.9 },
  A3: { name: 'A3', w: 841.9, h: 1190.55 },
  A5: { name: 'A5', w: 419.5, h: 595.3 },
  Letter: { name: 'Letter', w: 612, h: 792 },
  Legal: { name: 'Legal', w: 612, h: 1008 },
};

export const CM = 28.3465;

export function defaultPage(): PageSetup {
  return { w: 595.3, h: 841.9, mt: 72, mb: 72, ml: 72, mr: 72, cols: 1, bg: '#ffffff', border: false };
}

export const px = (pt: number) => (pt * 96) / 72;
