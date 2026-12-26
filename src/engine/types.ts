// AuraWord document model. All structures are immutable: every edit produces new objects
// for the touched paragraphs only, so layout caches keyed by object identity stay valid.

export type Align = 'left' | 'center' | 'right' | 'justify';

export interface TrackMark {
  k: 'ins' | 'del';
  a: string; // author
  d: number; // timestamp
}

import type { SmartArtData } from './smartart';

export interface ImageData {
  src: string; // data URL (for SmartArt: derived SVG)
  smart?: SmartArtData; // structured SmartArt model; when present `src` is regenerated from it
  w: number; // css px
  h: number;
  alt?: string;
}

export interface RunFmt {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  sub?: boolean;
  sup?: boolean;
  caps?: boolean;
  font?: string;
  size?: number; // pt
  color?: string;
  hl?: string; // highlight color
  link?: string; // hyperlink target
  cm?: string; // comment id
  bm?: string; // bookmark name (anchor)
  tc?: TrackMark;
  img?: ImageData; // atom: inline picture (text is U+FFFC)
  fn?: string; // atom: footnote / endnote reference (text is U+2060)
}

export interface Run {
  text: string;
  f: RunFmt;
}

export const IMG_CHAR = '\uFFFC';
export const FN_CHAR = '\u2060';

export interface ParaIndent {
  l?: number; // pt
  r?: number;
  first?: number; // pt, negative = hanging
}

export interface ParaSpacing {
  before?: number; // pt
  after?: number;
  line?: number; // multiplier
}

export interface ListInfo {
  type: 'bullet' | 'number';
  level: number;
}

export interface Para {
  t: 'p';
  id: string;
  style: string;
  runs: Run[];
  align?: Align;
  ind?: ParaIndent;
  sp?: ParaSpacing;
  list?: ListInfo;
  breakBefore?: boolean;
  border?: boolean;
  shade?: string;
  toc?: boolean; // generated table-of-contents entry
  bib?: boolean; // generated bibliography entry
  rtl?: boolean;
}

export interface Cell {
  id: string;
  paras: Para[];
  shade?: string;
  span?: number; // colspan
}

export interface Row {
  cells: Cell[];
  header?: boolean;
}

export interface Table {
  t: 'tbl';
  id: string;
  rows: Row[];
  colW: number[]; // fractions summing to 1
  borders: boolean;
  align?: Align;
}

export type Block = Para | Table;

export interface StyleDef {
  name: string;
  font?: string;
  size?: number;
  color?: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  align?: Align;
  before?: number;
  after?: number;
  line?: number;
  indL?: number;
  indFirst?: number;
  outline?: number; // heading level 1..9
  keepNext?: boolean;
  border?: boolean;
}

export interface PageSetup {
  w: number; // pt
  h: number;
  mt: number;
  mb: number;
  ml: number;
  mr: number;
  cols: number;
  bg: string;
  border: boolean;
}

export interface HeaderFooter {
  text: string; // may contain {PAGE} and {NUMPAGES}
  align: Align;
}

export interface CommentReply {
  author: string;
  text: string;
  date: number;
}

export interface Comment {
  id: string;
  author: string;
  text: string;
  date: number;
  resolved?: boolean;
  replies: CommentReply[];
}

export interface Note {
  id: string;
  kind: 'fn' | 'en';
  text: string;
}

export interface Source {
  id: string;
  author: string;
  title: string;
  year: string;
  publisher: string;
}

export interface DocProps {
  title: string;
  author: string;
  created: number;
  modified: number;
}

export interface Doc {
  blocks: Block[];
  page: PageSetup;
  header: HeaderFooter;
  footer: HeaderFooter;
  styles: Record<string, StyleDef>;
  comments: Comment[];
  notes: Note[];
  sources: Source[];
  props: DocProps;
}

export interface Pos {
  pid: string;
  off: number;
}

export interface Sel {
  anchor: Pos;
  focus: Pos;
}
