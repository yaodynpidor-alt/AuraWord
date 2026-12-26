import type { Doc } from '@/engine/types';

/* File access: File System Access API when present (atomic write through a swap file),
 * plain <input type=file> / download otherwise. Crash recovery lives in IndexedDB. */

type FsHandle = { name: string; getFile(): Promise<File>; createWritable(): Promise<{ write(d: BlobPart): Promise<void>; close(): Promise<void> }> };
type W = typeof window & {
  showOpenFilePicker?: (o: unknown) => Promise<FsHandle[]>;
  showSaveFilePicker?: (o: unknown) => Promise<FsHandle>;
};

export interface Picked { name: string; data: ArrayBuffer; handle: FsHandle | null }

const OPEN_TYPES = [{ description: 'Документы Word и текст', accept: { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'text/plain': ['.txt'], 'text/html': ['.html', '.htm'] } }];

export async function pickFile(): Promise<Picked | null> {
  const w = window as W;
  if (w.showOpenFilePicker) {
    try {
      const [h] = await w.showOpenFilePicker({ types: OPEN_TYPES, multiple: false });
      const f = await h.getFile();
      return { name: f.name, data: await f.arrayBuffer(), handle: h };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      // fall through to input (e.g. cross-origin iframe)
    }
  }
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.docx,.txt,.html,.htm';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      resolve(f ? { name: f.name, data: await f.arrayBuffer(), handle: null } : null);
    };
    inp.oncancel = () => resolve(null);
    inp.click();
  });
}

export function pickImages(multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.multiple = multiple;
    inp.onchange = () => resolve([...(inp.files ?? [])]);
    inp.oncancel = () => resolve([]);
    inp.click();
  });
}

export function download(name: string, data: BlobPart, mime: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
}

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Saves bytes. Returns the handle (if any) and the file name actually used; null when cancelled. */
export async function saveBytes(
  bytes: Uint8Array | string, name: string, mime: string, ext: string, handle: unknown, forceDialog: boolean,
): Promise<{ name: string; handle: unknown } | null> {
  const w = window as W;
  if (w.showSaveFilePicker) {
    try {
      let h = (forceDialog ? null : handle) as FsHandle | null;
      if (!h) h = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: ext.toUpperCase(), accept: { [mime]: ['.' + ext] } }] });
      const wr = await h.createWritable();
      await wr.write(bytes as BlobPart);
      await wr.close(); // the browser commits the swap file atomically on close
      return { name: h.name, handle: h };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      if ((e as Error).name !== 'SecurityError' && (e as Error).name !== 'NotAllowedError') throw e;
    }
  }
  download(name, bytes as BlobPart, mime);
  return { name, handle: null };
}

/* ---- crash recovery (IndexedDB) ---- */

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('auraword', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export interface Recovery { doc: Doc; name: string; time: number }

export async function recoveryPut(v: Recovery): Promise<void> {
  try {
    const d = await db();
    await new Promise<void>((res, rej) => {
      const tx = d.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, 'recovery');
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    d.close();
  } catch { /* storage may be unavailable (private mode) */ }
}

export async function recoveryGet(): Promise<Recovery | null> {
  try {
    const d = await db();
    const v = await new Promise<Recovery | null>((res) => {
      const r = d.transaction('kv').objectStore('kv').get('recovery');
      r.onsuccess = () => res((r.result as Recovery) ?? null);
      r.onerror = () => res(null);
    });
    d.close();
    return v;
  } catch { return null; }
}

export async function recoveryClear(): Promise<void> {
  try {
    const d = await db();
    await new Promise<void>((res) => {
      const tx = d.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete('recovery');
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
    d.close();
  } catch { /* ignore */ }
}

export function readAsDataURL(f: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });
}

export function imageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res({ w: i.naturalWidth || 300, h: i.naturalHeight || 200 });
    i.onerror = () => res({ w: 300, h: 200 });
    i.src = src;
  });
}

import type { Editor } from '@/engine/editor';

export async function insertImageFiles(ed: Editor, files: File[], maxW: number) {
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    const src = await readAsDataURL(f);
    const s = await imageSize(src);
    const k = Math.min(1, maxW / s.w);
    ed.insertImage({ src, w: Math.round(s.w * k), h: Math.round(s.h * k), alt: f.name });
  }
}
