// AuraWord document model. DOM (editor) <-> Model <-> DOCX.
export interface RunProps {
  b?: boolean; i?: boolean; u?: string; strike?: boolean; sub?: boolean; sup?: boolean;
  color?: string; hl?: string; font?: string; size?: number; caps?: boolean; smallCaps?: boolean; cstyle?: string;
}
export interface RevInfo { id: number; author: string; date: string }
export type Wrap = 'inline' | 'square-l' | 'square-r' | 'tb' | 'behind' | 'front';
export type Inline =
  | { k: 't'; text: string; rp: RunProps }
  | { k: 'br'; type: 'line' | 'page'; rp: RunProps }
  | { k: 'tab'; rp: RunProps }
  | { k: 'img'; src: string; w: number; h: number; alt: string; wrap: Wrap; rot: number; crop: number[]; border?: string; rp: RunProps }
  | { k: 'obj'; type: string; data: Record<string, string>; w: number; h: number; rp: RunProps }
  | { k: 'eq'; latex: string }
  | { k: 'link'; href?: string; anchor?: string; children: Inline[] }
  | { k: 'bmS'; name: string; id: number }
  | { k: 'bmE'; id: number }
  | { k: 'cmtS'; id: string }
  | { k: 'cmtE'; id: string }
  | { k: 'rev'; kind: 'ins' | 'del'; rev: RevInfo; children: Inline[] }
  | { k: 'fn'; id: string; kind: 'fn' | 'en' }
  | { k: 'field'; instr: string; result: string; rp: RunProps };

export interface ParaProps {
  align?: 'left' | 'center' | 'right' | 'justify';
  left?: number; right?: number; first?: number; // px (first: negative = hanging)
  before?: number; after?: number; // pt
  line?: number; lineRule?: 'auto' | 'exact' | 'atLeast'; // auto: multiplier ; else pt
  shade?: string; border?: string; keepNext?: boolean; keepLines?: boolean; pageBreakBefore?: boolean;
}
export interface ListInfo { numId: number; lvl: number; fmt: string; text: string }
export interface Paragraph { k: 'p'; style: string; pp: ParaProps; list?: ListInfo; inlines: Inline[] }
export interface Cell { blocks: Block[]; colSpan: number; rowSpan: number; vMergeCont?: boolean; shade?: string; valign?: string; width?: number; borders?: string; textDir?: string }
export interface Row { cells: Cell[]; height?: number; header?: boolean }
export interface Table { k: 'tbl'; rows: Row[]; widths: number[]; style: string; borders: string; header: boolean; bandRows: boolean; firstCol: boolean; align?: string }
export type Block = Paragraph | Table;

export interface SectionProps {
  id: string; w: number; h: number; mt: number; mb: number; ml: number; mr: number; cols: number; colGap: number;
  titlePg: boolean; evenOdd: boolean; pgStart: number; pgFmt: string; orient: 'portrait' | 'landscape'; lnNum: boolean;
  bg?: string; brk: string;
}
export interface Section { props: SectionProps; hf: Record<string, Block[]>; blocks: Block[] }

export interface StyleDef {
  id: string; name: string; type: 'paragraph' | 'character'; basedOn?: string; next?: string; builtin?: boolean; qf?: boolean;
  rp: RunProps; pp: ParaProps; outline?: number;
}
export interface CommentData { id: string; author: string; date: string; text: string; resolved: boolean; parent?: string; initials?: string }
export interface NoteData { id: string; kind: 'fn' | 'en'; blocks: Block[] }
export interface DocProps { title: string; author: string; subject: string; keywords: string; description: string; lang: string; created: string; modified: string }
export interface DocModel {
  sections: Section[]; styles: StyleDef[]; comments: CommentData[]; notes: NoteData[]; props: DocProps;
  trackRevisions: boolean; unsupported: string[]; origParts?: Record<string, Uint8Array>; theme?: string;
}

export const px2pt = (px: number) => (px * 3) / 4;
export const pt2px = (pt: number) => (pt * 4) / 3;
export const px2tw = (px: number) => Math.round(px * 15);
export const tw2px = (tw: number) => tw / 15;
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');

export function defaultSection(id = 's1'): SectionProps {
  // pgStart 0 = continue numbering from previous section
  return { id, w: 794, h: 1123, mt: 96, mb: 96, ml: 96, mr: 96, cols: 1, colGap: 48, titlePg: false, evenOdd: false, pgStart: 0, pgFmt: 'decimal', orient: 'portrait', lnNum: false, brk: 'nextPage' };
}
export function defaultProps(): DocProps {
  const n = new Date().toISOString();
  return { title: '', author: 'Автор', subject: '', keywords: '', description: '', lang: 'ru-RU', created: n, modified: n };
}
