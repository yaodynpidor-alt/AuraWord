import { createContext, useContext } from 'react';
import type { Editor } from '@/engine/editor';
import type { Layout } from '@/engine/layout';
import type { RenderOpts, TrackView } from '@/engine/render';
import type { Match } from '@/engine/doc';

export type TabId = 'file' | 'home' | 'insert' | 'layout' | 'refs' | 'review' | 'view' | 'help' | 'smartart';

export interface FindState { open: boolean; replace: boolean; q: string; r: string; mc: boolean; whole: boolean; idx: number }

export interface UIState {
  tab: TabId;
  ribbonOpen: boolean;
  zoom: number;
  marks: boolean;
  ruler: boolean;
  nav: boolean;
  navTab: 'headings' | 'pages' | 'results';
  comments: boolean;
  dictation: boolean;
  listening: boolean;
  view: 'print' | 'read';
  trackView: TrackView;
  mode: 'edit' | 'suggest' | 'view';
  showHF: boolean;
  dialog: { name: string; data?: unknown } | null;
  find: FindState;
  activeComment: string | null;
  toast: string | null;
  lang: string;
}

export const initialUI: UIState = {
  tab: 'home', ribbonOpen: true, zoom: 100, marks: false, ruler: false, nav: false, navTab: 'headings', comments: false,
  dictation: false, listening: false, view: 'print', trackView: 'all', mode: 'edit', showHF: true, dialog: null,
  find: { open: false, replace: false, q: '', r: '', mc: false, whole: false, idx: 0 },
  activeComment: null, toast: null, lang: 'ru-RU',
};

export interface Actions {
  newDoc(): void;
  open(): void;
  save(): void;
  saveAs(kind?: 'docx' | 'txt' | 'html'): void;
  print(): void;
  close(): void;
  pickImage(): void;
  scrollToPid(pid: string, off?: number): void;
  pages(): Map<string, number>;
  copy(): void;
  cut(): void;
  paste(): void;
  toggleDictation(): void;
  focusDoc(): void;
  toast(msg: string): void;
  saveAndThen(next: () => void): Promise<void>;
  applyRecovery(r: import('./files').Recovery): void;
  discardRecovery(): void;
}

export interface Ctx {
  ed: Editor;
  ui: UIState;
  set: (p: Partial<UIState>) => void;
  layout: Layout;
  ro: RenderOpts;
  act: Actions;
  matches: Match[];
  curPage: { current: number };
  bump: () => void;
  dialog: (name: string, data?: unknown) => void;
}

export const AppCtx = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppCtx);
