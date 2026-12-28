import type { Ed } from "./useEditor";
import type { SA } from "./smartart/useSmartArt";
import type { ShapesApi } from "./shapes/useShapes";
import type { ReactNode } from "react";

export type MenuEntry =
  | { sep: true }
  | { label: ReactNode; icon?: string; hint?: string; onClick?: () => void; disabled?: boolean; checked?: boolean; danger?: boolean; ref?: boolean; sub?: MenuEntry[]; header?: boolean; swatches?: { color: string; title: string; onPick: () => void }[] };

export type PageSize = "A4" | "A3" | "A5" | "Letter" | "Legal";
export interface PageSettings {
  size: PageSize;
  landscape: boolean;
  margins: { t: number; r: number; b: number; l: number }; // cm
  columns: 1 | 2 | 3;
  color: string;
  borders: boolean;
  lineNumbers: boolean;
}
export const PAGE_CM: Record<PageSize, [number, number]> = {
  A4: [21, 29.7],
  A3: [29.7, 42],
  A5: [14.8, 21],
  Letter: [21.59, 27.94],
  Legal: [21.59, 35.56],
};
export const CM = 37.7953;

export interface ViewState {
  ruler: boolean;
  nav: boolean;
  headers: boolean;
  footnotes: boolean;
  marks: boolean;
  comments: boolean;
  immersive: boolean;
}
export interface Comment {
  id: string;
  text: string;
  quote: string;
  author: string;
  time: string;
  resolved?: boolean;
  /** ISO 8601 timestamp (written to w:date); `time` is the localized display string */
  iso?: string;
  replies: { text: string; time: string; author?: string; iso?: string }[];
}
export interface Field {
  key: string;
  label: string;
  value?: string;
  type?: "text" | "number" | "textarea" | "select" | "check" | "color" | "group";
  options?: { v: string; l: string }[];
  /** on a "group" field: lay the dialog out in two columns from here on */
  cols?: 2;
  /** span both columns of a two-column dialog */
  wide?: boolean;
  /** unit shown right of a number input */
  unit?: string;
  step?: number;
}
export type DictState = "ready" | "listening" | "processing" | "paused" | "error";
export interface Dictation {
  state: DictState;
  lang: "ru-RU" | "de-DE" | "en-US";
  setLang: (l: "ru-RU" | "de-DE" | "en-US") => void;
  toggle: () => void;
  pause: () => void;
  interim: string;
  error: string;
}
export interface AppCtx {
  insertField: (kind: import("./fields").FieldKind) => void;
  ed: Ed;
  page: PageSettings;
  setPage: (p: Partial<PageSettings>) => void;
  pageDims: { w: number; h: number };
  view: ViewState;
  toggleView: (k: keyof ViewState) => void;
  toast: (m: string) => void;
  ask: (title: string, fields: Field[], ok?: string) => Promise<Record<string, string> | null>;
  info: (title: string, body: React.ReactNode) => void;
  tracking: boolean;
  setTracking: (b: boolean) => void;
  markup: string;
  setMarkup: (m: string) => void;
  comments: Comment[];
  addComment: () => void;
  deleteComment: (id: string | "all") => void;
  stepComment: (d: 1 | -1) => void;
  zoom: number;
  setZoom: (z: number) => void;
  fitWidth: () => void;
  dict: Dictation;
  openFind: (replace?: boolean) => void;
  ctxKind: "table" | "image" | null;
  selImg: HTMLImageElement | null;
  spell: boolean;
  setSpell: (b: boolean) => void;
  hf: { header: string; footer: string };
  setHF: (h: Partial<{ header: string; footer: string }>) => void;
  mode: "edit" | "review" | "view";
  setTab: (t: string) => void;
  sa: SA;
  commentAct: (id: string, act: "delete" | "resolve" | "reply" | "goto") => void;
  openMenu: (x: number, y: number, items: MenuEntry[], mini?: boolean) => void;
  sh: ShapesApi;
  /** open the equation editor (new equation at the caret, or edit an existing .aw-math element) */
  openEquation: (el?: HTMLElement | null) => void;
}
