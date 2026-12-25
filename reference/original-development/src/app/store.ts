import { useSyncExternalStore } from 'react';
import type { CommentData, DocProps, StyleDef } from '../model/types';
import { defaultProps } from '../model/types';
import { defaultStyles } from '../model/styles';

export interface FmtState {
  b: 0 | 1 | 2; i: 0 | 1 | 2; u: 0 | 1 | 2; strike: 0 | 1 | 2; sub: 0 | 1 | 2; sup: 0 | 1 | 2;
  font: string; size: string; color: string; hl: string; align: string; style: string; list: '' | 'ul' | 'ol';
  inTable: boolean; obj: string; inHF: boolean; collapsed: boolean; lang: string;
  left: number; right: number; first: number; before: number; after: number; line: string; hasSel: boolean;
}
export const emptyFmt = (): FmtState => ({ b: 0, i: 0, u: 0, strike: 0, sub: 0, sup: 0, font: 'Calibri', size: '11', color: '#000000', hl: '', align: 'left', style: 'Normal', list: '', inTable: false, obj: '', inHF: false, collapsed: true, lang: 'ru-RU', left: 0, right: 0, first: 0, before: 0, after: 8, line: '1.08', hasSel: false });

export interface Settings {
  theme: 'light' | 'dark' | 'system'; autosaveSec: number; defaultFormat: string; author: string; initials: string; spell: boolean; autocorrect: boolean; showRuler: boolean;
  qat: string[]; hiddenTabs: string[]; developer: boolean; lang: string; ribbonCollapsed: boolean; recentFonts: string[]; recentColors: string[]; pageGap: number; animate: boolean; uiScale: number; macroSecurity: string; startup: string; backup: boolean; pasteDefault: string; showMarks: boolean; hyphenate: boolean; qatBelow: boolean; recentMax: number;
}
export const defaultSettings = (): Settings => ({ theme: 'light', autosaveSec: 10, defaultFormat: 'docx', author: 'Автор', initials: 'А', spell: true, autocorrect: true, showRuler: true, qat: ['save', 'undo', 'redo'], hiddenTabs: [], developer: false, lang: 'ru-RU', ribbonCollapsed: false, recentFonts: [], recentColors: [], pageGap: 20, animate: true, uiScale: 100, macroSecurity: 'disabled', startup: 'blank', backup: false, pasteDefault: 'source', showMarks: false, hyphenate: false, qatBelow: false, recentMax: 20 });

export interface DocMeta { id: string; name: string; handle?: any; dirty: boolean; savedAt?: number; error?: string; saving?: boolean; origParts?: any; unsupported?: string[]; lastFormat?: string }
export interface AppState {
  tab: string; fmt: FmtState; zoom: number; zoomMode: 'pct' | 'page' | 'width' | 'multi'; view: 'print' | 'read' | 'web' | 'outline' | 'draft';
  navPane: boolean; navTab: 'headings' | 'pages' | 'results'; commentsPane: boolean; notesPane: boolean; selPane: boolean; revPane: boolean;
  dialog: { id: string; props?: any } | null; backstage: string | null; menu: null | { id: string; x: number; y: number; items: any[] };
  doc: DocMeta; docs: { meta: DocMeta; snap?: any }[];
  styles: StyleDef[]; comments: CommentData[]; props: DocProps; settings: Settings;
  track: boolean; showMarkup: boolean; reviewDisplay: 'all' | 'simple' | 'none' | 'original'; protect: 'none' | 'readonly' | 'comments' | 'tracked'; protectPwd?: string;
  hfMode: boolean; hfSec: string; ruler: boolean; grid: boolean; marks: boolean; focus: boolean; sideBySide: boolean; pageMove: 'vertical' | 'side';
  stats: { pages: number; page: number; words: number; chars: number; charsNoSp: number; paras: number; lines: number; selWords: number };
  toast: { msg: string; kind: 'ok' | 'err' | 'info'; id: number } | null;
  painter: null | 'once' | 'multi'; drawTool: string; penColor: string; penSize: number;
  find: { q: string; rep: string; matchCase: boolean; whole: boolean; regex: boolean; count: number; idx: number };
  canUndo: boolean; canRedo: boolean; selObj: string; tick: number; tooltip: null | { x: number; y: number; title: string; desc?: string; key?: string };
  merge: { fields: string[]; rows: Record<string, string>[]; preview: boolean; idx: number } | null; sources: any[]; citeStyle: string; macros: { name: string; code: string }[]; versions: { id: number; time: number; label: string }[];
  customQat: string[]; chartSel: boolean; lang: string; editorFocused: boolean;
}
const initial = (): AppState => ({
  tab: 'home', fmt: emptyFmt(), zoom: 100, zoomMode: 'pct', view: 'print', navPane: false, navTab: 'headings', commentsPane: false, notesPane: false, selPane: false, revPane: false,
  dialog: null, backstage: null, menu: null, doc: { id: 'd1', name: 'Документ1', dirty: false }, docs: [], styles: defaultStyles(), comments: [], props: defaultProps(), settings: defaultSettings(),
  track: false, showMarkup: true, reviewDisplay: 'all', protect: 'none', hfMode: false, hfSec: '', ruler: true, grid: false, marks: false, focus: false, sideBySide: false, pageMove: 'vertical',
  stats: { pages: 1, page: 1, words: 0, chars: 0, charsNoSp: 0, paras: 0, lines: 0, selWords: 0 }, toast: null, painter: null, drawTool: 'select', penColor: '#C00000', penSize: 2,
  find: { q: '', rep: '', matchCase: false, whole: false, regex: false, count: 0, idx: -1 }, canUndo: false, canRedo: false, selObj: '', tick: 0, tooltip: null, merge: null, sources: [], citeStyle: 'APA', macros: [], versions: [], customQat: [], chartSel: false, lang: 'ru-RU', editorFocused: false,
});
let state: AppState = initial();
const subs = new Set<() => void>();
export const getState = () => state;
export function setState(p: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const patch = typeof p === 'function' ? p(state) : p;
  state = { ...state, ...patch }; subs.forEach((f) => f());
}
export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => sel(state));
}
let toastId = 0;
export function toast(msg: string, kind: 'ok' | 'err' | 'info' = 'info') {
  const id = ++toastId; setState({ toast: { msg, kind, id } });
  setTimeout(() => { if (state.toast?.id === id) setState({ toast: null }); }, kind === 'err' ? 7000 : 3000);
}
const SKEY = 'aur:settings'.replace(' ', '');
export function loadSettings() { try { const s = localStorage.getItem(SKEY); if (s) setState({ settings: { ...defaultSettings(), ...JSON.parse(s) } }); } catch { /* ignore */ } }
export function updateSettings(p: Partial<Settings>) { const s = { ...state.settings, ...p }; setState({ settings: s }); try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { toast('Не удалось сохранить настройки: хранилище недоступно', 'err'); } }
