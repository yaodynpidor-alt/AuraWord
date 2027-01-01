/* Document session: what a "current file" is, how its state is serialized for AutoRecover,
 * per-document isolated version history, and the Recent list with pinning & folder info. */
import type { DocProps } from "./docProps";

export interface DocSnapshot {
  v: 1;
  html: string;
  title: string;
  comments: unknown[];
  hf: { header: string; footer: string; firstHeader?: string; firstFooter?: string; evenHeader?: string; evenFooter?: string };
  page: unknown;
  props: DocProps;
  /** path of the original file on disk (desktop) — kept so that "Save" after recovery still targets it */
  path: string | null;
  /** serialized unknown DOCX package summary/entries so AutoRecover preserves kept package data */
  keptData?: { lost: string[]; entries: Record<string, string>; rels?: Record<string, string>; cts?: Record<string, string> } | null;
}

export const newId = (): string => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : Math.random().toString(16).slice(2) + Date.now().toString(16)).slice(0, 32);

/** cheap content signature (djb2 over the serialized state) used to decide "is the document different from what is on disk" */
export function signature(parts: unknown[]): string {
  let h = 5381, n = 0;
  for (const p of parts) {
    const s = typeof p === "string" ? p : JSON.stringify(p);
    n += s.length;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    h = ((h << 5) + h + 31) | 0;
  }
  return n + ":" + (h >>> 0).toString(36);
}

export function parseSnapshot(payload: string): DocSnapshot {
  const o = JSON.parse(payload);
  if (!o || o.v !== 1 || typeof o.html !== "string") throw new Error("Неверный формат копии восстановления");
  return o as DocSnapshot;
}

/* ---- Per-document isolated Version History ---- */
const LS_VER_PREFIX = "auraword.ver.";
const MAX_VERSIONS_PER_DOC = 12;

export interface VersionEntry {
  t: string;
  words: number;
  title: string;
  docKey: string;
  snap: DocSnapshot;
}

export function historyKeyFor(docId: string, path: string | null): string {
  if (path && path.trim()) {
    return LS_VER_PREFIX + "path." + signature([path.toLowerCase()]);
  }
  return LS_VER_PREFIX + "id." + (docId || "untitled");
}

function readStorage(store: Pick<Storage, "getItem">, key: string): VersionEntry[] {
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((e) => e && typeof e.t === "string" && e.snap && typeof e.snap.html === "string");
  } catch {
    return [];
  }
}

export const versionStore = {
  list(docKey: string, store: Pick<Storage, "getItem"> = localStorage): VersionEntry[] {
    return readStorage(store, docKey);
  },
  push(docKey: string, snap: DocSnapshot, words: number, store: Pick<Storage, "getItem" | "setItem"> = localStorage): VersionEntry[] {
    const list = readStorage(store, docKey);
    const entry: VersionEntry = { t: new Date().toISOString(), words, title: snap.title, docKey, snap };
    const next = [entry, ...list].slice(0, MAX_VERSIONS_PER_DOC);
    try { store.setItem(docKey, JSON.stringify(next)); } catch { /* quota errors must not block saving */ }
    return next;
  },
  clear(docKey: string, store: Pick<Storage, "removeItem"> = localStorage): void {
    try { store.removeItem(docKey); } catch { /* ignore */ }
  },
  clearAll(store: Pick<Storage, "length" | "key" | "removeItem"> = localStorage): void {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && (k.startsWith(LS_VER_PREFIX) || k === "auraword.versions")) keys.push(k);
    }
    keys.forEach((k) => store.removeItem(k));
  },
};

/* ---- Recent documents ---- */
const LS_RECENT = "auraword.recent";
export interface RecentEntry { path: string; name: string; at: number; pinned?: boolean; folder?: string; size?: number }
const folderOf = (p: string) => {
  const m = /^(.*)[\\/][^\\/]+$/.exec(p);
  return m ? m[1] : "";
};
const sortRecents = (l: RecentEntry[]) =>
  [...l].sort((a, b) => (a.pinned ? 1 : 0) !== (b.pinned ? 1 : 0) ? (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) : b.at - a.at);

export const recents = {
  list(): RecentEntry[] {
    try {
      const l = JSON.parse(localStorage.getItem(LS_RECENT) || "[]");
      return Array.isArray(l) ? sortRecents(l.filter((e) => e && typeof e.path === "string")) : [];
    } catch { return []; }
  },
  add(path: string, size?: number) {
    const existing = recents.list().find((e) => e.path.toLowerCase() === path.toLowerCase());
    const name = path.split(/[\\/]/).pop() ?? path;
    const l = recents.list().filter((e) => e.path.toLowerCase() !== path.toLowerCase());
    l.unshift({ path, name, at: Date.now(), pinned: existing?.pinned ?? false, folder: folderOf(path), size: size ?? existing?.size });
    const pinned = l.filter((e) => e.pinned);
    const unpinned = l.filter((e) => !e.pinned).slice(0, Math.max(0, 25 - pinned.length));
    try { localStorage.setItem(LS_RECENT, JSON.stringify([...pinned, ...unpinned])); } catch { /* ignore */ }
  },
  togglePin(path: string) {
    const l = recents.list().map((e) => (e.path === path ? { ...e, pinned: !e.pinned } : e));
    try { localStorage.setItem(LS_RECENT, JSON.stringify(sortRecents(l))); } catch { /* ignore */ }
  },
  remove(path: string) {
    try { localStorage.setItem(LS_RECENT, JSON.stringify(recents.list().filter((e) => e.path !== path))); } catch { /* ignore */ }
  },
  clearUnpinned() {
    try { localStorage.setItem(LS_RECENT, JSON.stringify(recents.list().filter((e) => e.pinned))); } catch { /* ignore */ }
  },
  clear() { localStorage.removeItem(LS_RECENT); },
};

/* ---- browser Save (File System Access API, Chromium): lets Ctrl+S write to the same file like the desktop app ---- */
export interface FsHandle { name: string; getFile(): Promise<File>; createWritable(): Promise<{ write(d: Blob | Uint8Array): Promise<void>; close(): Promise<void> }> }
type W = { showSaveFilePicker?: (o: unknown) => Promise<FsHandle>; showOpenFilePicker?: (o: unknown) => Promise<FsHandle[]> };
const isCrossOriginFrame = (): boolean => {
  try {
    return window.self !== window.top && window.top!.location.origin !== window.location.origin;
  } catch {
    return true;
  }
};
export const hasFsAccess = () =>
  typeof window !== "undefined" &&
  typeof (window as unknown as W).showSaveFilePicker === "function" &&
  !isCrossOriginFrame();
export const pickSaveHandle = (name: string) => (window as unknown as W).showSaveFilePicker!({ suggestedName: name, types: [{ description: "Документ Word", accept: { "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"] } }] });
export const pickOpenHandle = async () => (await (window as unknown as W).showOpenFilePicker!({ multiple: false, types: [{ description: "Документы", accept: { "application/octet-stream": [".docx", ".docm", ".dotx", ".dotm", ".doc", ".wps", ".wpt", ".rtf", ".odt", ".ott", ".html", ".htm", ".txt", ".md", ".pdf"] } }] }))[0];
