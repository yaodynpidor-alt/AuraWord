import type { ParaProps, RunProps, StyleDef } from './types';

const F = 'Calibri, Carlito, "Segoe UI", Arial, sans-serif';
const H = '"Calibri Light", Carlito, Calibri, "Segoe UI", Arial, sans-serif';

function S(id: string, name: string, o: Partial<StyleDef>): StyleDef {
  return { id, name, type: 'paragraph', rp: {}, pp: {}, builtin: true, qf: true, ...o };
}
export function defaultStyles(): StyleDef[] {
  const heading = (n: number, size: number, color: string, extra: RunProps = {}): StyleDef =>
    S(`Heading${n}`, `Heading ${n}`, { basedOn: 'Normal', next: 'Normal', outline: n - 1, rp: { font: H, size, color, ...extra }, pp: { before: n === 1 ? 12 : 2, after: 0, keepNext: true, keepLines: true } });
  return [
    S('Normal', 'Normal', { rp: { font: F, size: 11 }, pp: { after: 8, line: 1.08, lineRule: 'auto' } }),
    S('NoSpacing', 'No Spacing', { basedOn: 'Normal', pp: { after: 0, line: 1, lineRule: 'auto' } }),
    S('Title', 'Title', { basedOn: 'Normal', next: 'Normal', rp: { font: H, size: 28 }, pp: { after: 0, line: 1, lineRule: 'auto' } }),
    S('Subtitle', 'Subtitle', { basedOn: 'Normal', next: 'Normal', rp: { color: '#595959', size: 14 }, pp: {} }),
    heading(1, 16, '#2F5496'), heading(2, 13, '#2F5496'), heading(3, 12, '#1F3763'),
    heading(4, 11, '#2F5496', { i: true }), heading(5, 11, '#2F5496'), heading(6, 11, '#1F3763'),
    heading(7, 11, '#1F3763', { i: true }), heading(8, 10.5, '#272727', {}), heading(9, 10.5, '#272727', { i: true }),
    S('Quote', 'Quote', { basedOn: 'Normal', next: 'Normal', rp: { i: true, color: '#404040' }, pp: { align: 'center', before: 10, after: 8, left: 58, right: 58 } }),
    S('IntenseQuote', 'Intense Quote', { basedOn: 'Normal', next: 'Normal', rp: { i: true, color: '#2F5496' }, pp: { align: 'center', before: 18, after: 18, left: 58, right: 58, border: 'tb:#2F5496' } }),
    S('Caption', 'Caption', { basedOn: 'Normal', next: 'Normal', rp: { i: true, color: '#44546A', size: 9 }, pp: { after: 10, line: 1, lineRule: 'auto' } }),
    S('ListParagraph', 'List Paragraph', { basedOn: 'Normal', pp: { left: 48 }, qf: false }),
    S('TOCHeading', 'TOC Heading', { basedOn: 'Heading1', next: 'Normal', qf: false }),
    S('TOC1', 'toc 1', { basedOn: 'Normal', qf: false, pp: { after: 5 } }),
    S('TOC2', 'toc 2', { basedOn: 'Normal', qf: false, pp: { after: 5, left: 20 } }),
    S('TOC3', 'toc 3', { basedOn: 'Normal', qf: false, pp: { after: 5, left: 40 } }),
    S('Header', 'header', { basedOn: 'Normal', qf: false, pp: { after: 0, line: 1, lineRule: 'auto' } }),
    S('Footer', 'footer', { basedOn: 'Normal', qf: false, pp: { after: 0, line: 1, lineRule: 'auto' } }),
    S('Bibliography', 'Bibliography', { basedOn: 'Normal', qf: false }),
    S('FootnoteText', 'footnote text', { basedOn: 'Normal', qf: false, rp: { size: 10 }, pp: { after: 0, line: 1, lineRule: 'auto' } }),
    S('CommentText', 'annotation text', { basedOn: 'Normal', qf: false, rp: { size: 10 }, pp: { after: 0 } }),
    { id: 'Hyperlink', name: 'Hyperlink', type: 'character', rp: { color: '#0563C1', u: 'single' }, pp: {}, builtin: true, qf: false },
    { id: 'Strong', name: 'Strong', type: 'character', rp: { b: true }, pp: {}, builtin: true, qf: true },
    { id: 'Emphasis', name: 'Emphasis', type: 'character', rp: { i: true }, pp: {}, builtin: true, qf: true },
    { id: 'SubtleEmphasis', name: 'Subtle Emphasis', type: 'character', rp: { i: true, color: '#404040' }, pp: {}, builtin: true, qf: false },
  ];
}

export function resolveStyle(styles: StyleDef[], id: string): { rp: RunProps; pp: ParaProps } {
  const chain: StyleDef[] = [];
  let cur = styles.find((s) => s.id === id);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) { seen.add(cur.id); chain.unshift(cur); cur = cur.basedOn ? styles.find((s) => s.id === cur!.basedOn) : undefined; }
  const rp: RunProps = {}; const pp: ParaProps = {};
  for (const s of chain) { Object.assign(rp, s.rp); Object.assign(pp, s.pp); }
  return { rp, pp };
}

export function runCss(rp: RunProps): string {
  const c: string[] = [];
  if (rp.font) c.push(`font-family:${rp.font.includes(',') ? rp.font : `"${rp.font}", Carlito, Arial, sans-serif`}`);
  if (rp.size) c.push(`font-size:${rp.size}pt`);
  if (rp.b !== undefined) c.push(`font-weight:${rp.b ? 700 : 400}`);
  if (rp.i !== undefined) c.push(`font-style:${rp.i ? 'italic' : 'normal'}`);
  if (rp.color) c.push(`color:${rp.color}`);
  if (rp.u) c.push(`text-decoration:underline`);
  return c.join(';');
}
export function paraCss(pp: ParaProps): string {
  const c: string[] = [];
  if (pp.align) c.push(`text-align:${pp.align}`);
  if (pp.left !== undefined) c.push(`margin-left:${pp.left}px`);
  if (pp.right !== undefined) c.push(`margin-right:${pp.right}px`);
  if (pp.first !== undefined) c.push(`text-indent:${pp.first}px`);
  if (pp.before !== undefined) c.push(`margin-top:${pp.before}pt`);
  if (pp.after !== undefined) c.push(`margin-bottom:${pp.after}pt`);
  if (pp.line !== undefined) c.push(pp.lineRule === 'exact' || pp.lineRule === 'atLeast' ? `line-height:${pp.line}pt` : `line-height:${pp.line}`);
  if (pp.shade) c.push(`background:${pp.shade}`);
  if (pp.border?.startsWith('tb:')) c.push(`border-top:1px solid ${pp.border.slice(3)};border-bottom:1px solid ${pp.border.slice(3)};padding:10px 0`);
  return c.join(';');
}
export function styleSheet(styles: StyleDef[]): string {
  let css = '';
  for (const s of styles) {
    const { rp, pp } = resolveStyle(styles, s.id);
    if (s.type === 'paragraph') css += `.sec [data-style="${s.id}"]{${runCss(rp)};${paraCss(pp)}}\n.sec li[data-style="${s.id}"]{margin-left:0}\n`;
    else css += `.sec [data-cs="${s.id}"]{${runCss(rp)}}\n`;
  }
  return css;
}
export const FONT_LIST = ['Calibri', 'Cambria', 'Arial', 'Arial Black', 'Verdana', 'Tahoma', 'Segoe UI', 'Times New Roman', 'Georgia', 'Garamond', 'Courier New', 'Consolas', 'Comic Sans MS', 'Impact', 'Trebuchet MS', 'Palatino Linotype', 'Book Antiqua', 'Century Gothic', 'Lucida Console', 'Candara', 'Constantia', 'Corbel', 'Franklin Gothic Medium', 'Symbol'];
export const THEME_COLORS = [
  ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'],
  ['#F2F2F2', '#7F7F7F', '#D0CECE', '#D6DCE5', '#D9E2F3', '#FBE5D6', '#EDEDED', '#FFF2CC', '#DEEBF7', '#E2EFD9'],
  ['#D9D9D9', '#595959', '#AEABAB', '#ADB9CA', '#B4C7E7', '#F8CBAD', '#DBDBDB', '#FFE699', '#BDD7EE', '#C5E0B3'],
  ['#BFBFBF', '#404040', '#757070', '#8497B0', '#8FAADC', '#F4B183', '#C9C9C9', '#FFD966', '#9DC3E6', '#A9D18E'],
  ['#A6A6A6', '#262626', '#3A3838', '#333F4F', '#2F5496', '#C55A11', '#7B7B7B', '#BF9000', '#2E75B6', '#548235'],
];
export const STD_COLORS = ['#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0'];
export const HIGHLIGHTS = ['#FFFF00', '#00FF00', '#00FFFF', '#FF00FF', '#0000FF', '#FF0000', '#000080', '#008080', '#008000', '#800080', '#800000', '#808000', '#808080', '#C0C0C0', '#000000'];
export const THEMES: Record<string, { name: string; colors: string[]; heading: string; body: string }> = {
  office: { name: 'Office', colors: ['#44546A', '#4472C4', '#ED7D31', '#A5A5A5'], heading: 'Calibri Light', body: 'Calibri' },
  facet: { name: 'Facet', colors: ['#90C226', '#54A021', '#E6B91E', '#E76618'], heading: 'Trebuchet MS', body: 'Trebuchet MS' },
  ion: { name: 'Ion', colors: ['#B01513', '#EA6312', '#E6B729', '#6AAC90'], heading: 'Century Gothic', body: 'Century Gothic' },
  retrospect: { name: 'Retrospect', colors: ['#E48312', '#BD582C', '#865640', '#9B8357'], heading: 'Calibri Light', body: 'Calibri' },
  slate: { name: 'Slate', colors: ['#212745', '#B31166', '#E33D6F', '#E45F3C'], heading: 'Georgia', body: 'Garamond' },
  serif: { name: 'Classic', colors: ['#1F3864', '#7F6000', '#833C0B', '#375623'], heading: 'Cambria', body: 'Times New Roman' },
};
