import { getState, setState, toast } from './store';
import type { DocMeta } from './store';
import { ed, cleanHtml, loadHtml, resetHistory, relayout, setStyleSheet, setCaret, selRange, documentRevision } from './editor';
import { parseDocument, modelToHtml, secAttrs, readSec } from '../model/domModel';
import { writeDocx } from '../docx/write';
import { readDocx } from '../docx/read';
import type { DocModel, Inline } from '../model/types';
import { defaultProps, defaultSection, esc } from '../model/types';
import { defaultStyles } from '../model/styles';
import { objectInner } from '../model/objects';

// ---------- IndexedDB ----------
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => { const r = indexedDB.open('auraword', 2); r.onupgradeneeded = () => { const d = r.result; for (const s of ['recovery', 'library', 'versions', 'blocks']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function idbPut(store: string, value: any): Promise<void> {
  const db = await idb();
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const close = () => { if (!settled) { settled = true; db.close(); } };
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => { close(); resolve(); };
      tx.onerror = () => { const error = tx.error || new Error('IndexedDB write failed'); close(); reject(error); };
      tx.onabort = () => { const error = tx.error || new Error('IndexedDB write aborted'); close(); reject(error); };
    } catch (error) { close(); reject(error); }
  });
}
async function idbAll<T = any>(store: string): Promise<T[]> {
  const db = await idb();
  return new Promise<T[]>((resolve, reject) => {
    let result: T[] = [];
    let settled = false;
    const close = () => { if (!settled) { settled = true; db.close(); } };
    try {
      const tx = db.transaction(store, 'readonly');
      const request = tx.objectStore(store).getAll();
      request.onsuccess = () => { result = request.result as T[]; };
      tx.oncomplete = () => { close(); resolve(result); };
      tx.onerror = () => { const error = tx.error || new Error('IndexedDB read failed'); close(); reject(error); };
      tx.onabort = () => { const error = tx.error || new Error('IndexedDB read aborted'); close(); reject(error); };
    } catch (error) { close(); reject(error); }
  });
}
async function idbDel(store: string, id: any): Promise<void> {
  const db = await idb();
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const close = () => { if (!settled) { settled = true; db.close(); } };
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => { close(); resolve(); };
      tx.onerror = () => { const error = tx.error || new Error('IndexedDB delete failed'); close(); reject(error); };
      tx.onabort = () => { const error = tx.error || new Error('IndexedDB delete aborted'); close(); reject(error); };
    } catch (error) { close(); reject(error); }
  });
}
export { idbPut, idbAll, idbDel };

// ---------- model <-> editor ----------
export function currentModel(): DocModel {
  const s = getState(); const m = parseDocument(ed.root!, { styles: s.styles, comments: s.comments, props: s.props, trackRevisions: s.track });
  m.origParts = s.doc.origParts; return m;
}
export function applyModel(m: DocModel, meta: Partial<DocMeta>) {
  const html = modelToHtml(m);
  setState({ styles: m.styles, comments: m.comments, props: m.props, track: m.trackRevisions, doc: { ...getState().doc, ...meta, dirty: false, origParts: m.origParts, unsupported: m.unsupported } });
  setStyleSheet(m.styles); loadHtml(html); resetHistory(); setTimeout(relayout, 30); setTimeout(relayout, 400);
}
async function rasterize(o: Extract<Inline, { k: 'obj' }>): Promise<Uint8Array | null> {
  try {
    let svg = objectInner(o.type, o.data, o.w, o.h); if (!svg) return null;
    if (!svg.startsWith('<svg')) svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${o.w || 300}" height="${o.h || 80}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml">${svg}</div></foreignObject></svg>`;
    const w = o.w || 300, h = o.h || 80; const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await new Promise((r, j) => { img.onload = r; img.onerror = j; });
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png')); if (!blob) return null; return new Uint8Array(await blob.arrayBuffer());
  } catch { return null; }
}
export async function buildDocx(): Promise<Uint8Array> { return writeDocx(currentModel(), { rasterize }); }

// ---------- documents ----------
let docCounter = 1;
const emptyHtml = () => `<div class="sec" ${secAttrs(defaultSection())}><p data-style="Normal"><br></p></div>`;
export function saveCurrentSnapshot() { const s = getState(); return { html: cleanHtml(), comments: s.comments, props: s.props, styles: s.styles, track: s.track }; }
function persistRecoverySnapshot(meta: DocMeta, snapshot: ReturnType<typeof saveCurrentSnapshot>) {
  if (!meta.dirty) return;
  void idbPut('recovery', { id: meta.id, name: meta.name, time: Date.now(), ...snapshot }).then(() => {
    // If Save completed while the recovery write was pending, don't leave a stale recovery prompt.
    const state = getState();
    const active = state.doc.id === meta.id ? state.doc : state.docs.find((entry) => entry.meta.id === meta.id)?.meta;
    if (!active || !active.dirty) void idbDel('recovery', meta.id).catch(() => {});
  }).catch((e: any) => {
    const state = getState();
    const active = state.doc.id === meta.id ? state.doc : state.docs.find((entry) => entry.meta.id === meta.id)?.meta;
    if (active?.dirty) toast(`Не удалось сохранить копию «${meta.name}»: ${e?.message || 'хранилище недоступно'}`, 'err');
  });
}
export function loadSnapshot(sn: any, meta: DocMeta) { setState({ comments: sn.comments, props: sn.props, styles: sn.styles, track: sn.track, doc: meta }); setStyleSheet(sn.styles); loadHtml(sn.html); resetHistory(); }
export function openInNewTab(model: DocModel | null, name: string, handle?: any, html?: string) {
  const s = getState(); const currentSnapshot = saveCurrentSnapshot(); const cur = { meta: s.doc, snap: currentSnapshot };
  persistRecoverySnapshot(s.doc, currentSnapshot);
  const docs = [...s.docs.filter((d) => d.meta.id !== s.doc.id), cur];
  const meta: DocMeta = { id: 'd' + ++docCounter + Date.now().toString(36), name, handle, dirty: false };
  setState({ docs });
  if (model) applyModel(model, meta); else { setState({ comments: [], props: { ...defaultProps(), author: s.settings.author }, styles: defaultStyles(), track: false, doc: meta }); setStyleSheet(defaultStyles()); loadHtml(html || emptyHtml()); resetHistory(); setTimeout(relayout, 30); }
  ed.root?.focus();
}
export function newDocument(html?: string, name?: string) { openInNewTab(null, name || `Документ${docCounter + 1}`, undefined, html); }
export function switchDoc(id: string) {
  const s = getState(); if (id === s.doc.id) return; const target = s.docs.find((d) => d.meta.id === id); if (!target) return;
  const currentSnapshot = saveCurrentSnapshot(); const cur = { meta: s.doc, snap: currentSnapshot }; persistRecoverySnapshot(s.doc, currentSnapshot); setState({ docs: [...s.docs.filter((d) => d.meta.id !== id && d.meta.id !== s.doc.id), cur] });
  loadSnapshot(target.snap, target.meta); setTimeout(relayout, 30);
}
export function requestClose() { const s = getState(); if (s.doc.saving) { toast('Сохранение ещё выполняется. Закройте документ после его завершения.', 'info'); return; } if (s.doc.dirty) setState({ dialog: { id: 'confirmclose' } }); else closeDoc(); }
export function closeDoc() {
  const s = getState(); idbDel('recovery', s.doc.id).catch(() => {});
  const others = s.docs.filter((d) => d.meta.id !== s.doc.id);
  if (others.length) { const next = others[others.length - 1]; setState({ docs: others.slice(0, -1) }); loadSnapshot(next.snap, next.meta); setTimeout(relayout, 30); }
  else { const meta: DocMeta = { id: 'd' + ++docCounter, name: `Документ${docCounter}`, dirty: false }; setState({ docs: [], comments: [], props: { ...defaultProps(), author: s.settings.author }, styles: defaultStyles(), track: false, doc: meta }); setStyleSheet(defaultStyles()); loadHtml(emptyHtml()); resetHistory(); setTimeout(relayout, 30); }
}
// ---------- open ----------
const pickerTypes = [{ description: 'Документы Word и текст', accept: { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'text/plain': ['.txt'], 'text/html': ['.html', '.htm'] } }];
export async function openFile() {
  try {
    if ((window as any).showOpenFilePicker) { const [h] = await (window as any).showOpenFilePicker({ types: pickerTypes }); const f: File = await h.getFile(); await openBlob(f, h); return; }
  } catch (e: any) { if (e?.name === 'AbortError') return; toast('Не удалось открыть файл: ' + e.message, 'err'); return; }
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.docx,.txt,.html,.htm'; i.onchange = () => { if (i.files?.[0]) openBlob(i.files[0]); }; i.click();
}
export async function openBlob(f: File, handle?: any) {
  const name = f.name; const ext = name.split('.').pop()!.toLowerCase();
  try {
    if (ext === 'docx') { const buf = await f.arrayBuffer(); const m = await readDocx(buf); m.props.title = m.props.title || ''; openInNewTab(m, name, handle); const un = m.unsupported; toast(un.length ? `Открыт «${name}». Не поддерживаются: ${un.slice(0, 5).join(', ')}${un.length > 5 ? '…' : ''}` : `Открыт «${name}»`, un.length ? 'info' : 'ok'); }
    else if (ext === 'txt') { const t = await f.text(); openInNewTab(null, name, handle, `<div class="sec" ${secAttrs(defaultSection())}>${t.replace(/\r/g, '').split('\n').map((l) => `<p data-style="Normal">${l ? esc(l) : '<br>'}</p>`).join('')}</div>`); toast(`Открыт «${name}»`, 'ok'); }
    else if (ext === 'html' || ext === 'htm') { const { sanitizeHtml } = await import('./editor'); openInNewTab(null, name, handle, `<div class="sec" ${secAttrs(defaultSection())}>${sanitizeHtml(await f.text(), 'source')}</div>`); toast(`Открыт «${name}»`, 'ok'); }
    else toast(`Формат .${ext} не поддерживается. Поддерживаются DOCX, TXT, HTML.`, 'err');
  } catch (e: any) { toast(`Не удалось открыть «${name}»: ${e.message || e}`, 'err'); }
}
export async function openLibrary(id: string) { const all = await idbAll('library'); const it = all.find((x) => x.id === id); if (!it) { toast('Документ не найден в локальной библиотеке', 'err'); return; } try { const m = await readDocx(it.bytes); openInNewTab(m, it.name); } catch (e: any) { toast('Ошибка чтения: ' + e.message, 'err'); } }
// ---------- save ----------
const MIMEDOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const savingDocs = new Set<string>();
export async function saveDoc(asNew = false, format?: string): Promise<boolean> {
  // Capture identity and revision before any asynchronous work. A user may continue editing
  // or switch documents while rasterization / the native file picker / disk I/O is pending.
  const started = getState();
  const target = { ...started.doc };
  const docId = target.id;
  if (savingDocs.has(docId)) {
    toast(`Документ «${target.name}» уже сохраняется. Дождитесь завершения текущей операции.`, 'info');
    return false;
  }
  const revisionAtStart = documentRevision(docId);
  const snapshotAtStart = saveCurrentSnapshot();
  // JavaScript executes this block synchronously, so reserving the document after
  // the snapshot capture still prevents a second save from starting concurrently.
  savingDocs.add(docId);
  setState((current) => current.doc.id === docId
    ? { doc: { ...current.doc, saving: true, error: undefined } }
    : {});

  try {
    const fmt = format || (target.name.toLowerCase().endsWith('.txt') && !asNew ? 'txt' : 'docx');
    let bytes: Uint8Array | string;
    let mime = MIMEDOCX;
    let ext = 'docx';
    if (fmt === 'docx') bytes = await buildDocx();
    else if (fmt === 'txt') { bytes = exportText(); mime = 'text/plain'; ext = 'txt'; }
    else { bytes = exportHtml(); mime = 'text/html'; ext = 'html'; }

    const base = target.name.replace(/\.[^.]+$/, '');
    let name = `${base}.${ext}`;
    const blob = new Blob([bytes as BlobPart], { type: mime });
    let handle = asNew || ext !== (target.name.split('.').pop() || '') ? undefined : target.handle;
    let how: 'file' | 'download' = 'download';

    if (typeof (window as any).showSaveFilePicker === 'function') {
      try {
        if (!handle) {
          handle = await (window as any).showSaveFilePicker({
            suggestedName: name,
            types: [{ description: ext.toUpperCase(), accept: { [mime]: ['.' + ext] } }],
          });
        }
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        name = handle.name || name;
        how = 'file';
      } catch (e: any) {
        if (e?.name === 'AbortError') {
          updateSaveMeta(docId, { saving: false });
          return false;
        }
        throw e;
      }
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    if (fmt === 'docx') {
      try {
        await idbPut('library', { id: name, name, time: Date.now(), bytes });
        await idbPut('versions', { id: Date.now(), doc: name, time: Date.now(), html: snapshotAtStart.html, comments: snapshotAtStart.comments });
      } catch {
        // The user-visible document save already succeeded. Library/version history is optional.
      }
    }

    const stillCurrent = documentRevision(docId) === revisionAtStart;
    const metaPatch: Partial<DocMeta> = {
      name,
      handle: how === 'file' ? handle : undefined,
      dirty: !stillCurrent,
      savedAt: Date.now(),
      saving: false,
      error: undefined,
      lastFormat: ext,
    };
    updateSaveMeta(docId, metaPatch);

    if (stillCurrent) {
      await idbDel('recovery', docId).catch(() => {});
    } else {
      // Preserve the newer in-memory revision for crash recovery rather than deleting it
      // just because an older snapshot finished writing to disk.
      const latest = getSnapshotForDoc(docId);
      if (latest) {
        await idbPut('recovery', { id: docId, name, time: Date.now(), ...latest }).catch(() => {});
      }
    }

    toast(stillCurrent
      ? (how === 'file' ? `Сохранено: ${name}` : `Файл «${name}» передан браузеру для скачивания`)
      : `Снимок «${name}» сохранён, но после начала сохранения появились новые изменения. Сохраните документ ещё раз.`,
    stillCurrent ? 'ok' : 'info');
    return true;
  } catch (e: any) {
    const message = e?.message || String(e);
    updateSaveMeta(docId, { saving: false, error: message });
    toast(`Ошибка сохранения: ${message}`, 'err');
    return false;
  } finally {
    savingDocs.delete(docId);
  }
}

function updateSaveMeta(docId: string, patch: Partial<DocMeta>) {
  const s = getState();
  if (s.doc.id === docId) {
    setState({ doc: { ...s.doc, ...patch } });
    return;
  }
  const index = s.docs.findIndex((entry) => entry.meta.id === docId);
  if (index >= 0) {
    const docs = s.docs.slice();
    docs[index] = { ...docs[index], meta: { ...docs[index].meta, ...patch } };
    setState({ docs });
  }
}

function getSnapshotForDoc(docId: string) {
  const s = getState();
  if (s.doc.id === docId) return saveCurrentSnapshot();
  return s.docs.find((entry) => entry.meta.id === docId)?.snap || null;
}

export function exportText(): string { const out: string[] = []; ed.root!.querySelectorAll<HTMLElement>('.sec p,.sec li').forEach((p) => { if (p.closest('.hf-src,.note-src,.sheets,del.rev')) return; out.push((p.textContent || '').replace(/\u200b/g, '')); }); return out.join('\r\n'); }
export function exportHtml(): string { const t = document.createElement('div'); t.innerHTML = cleanHtml(); t.querySelectorAll('.hf-src,.note-src').forEach((x) => x.remove()); return `<!DOCTYPE html><html lang="${getState().props.lang}"><head><meta charset="utf-8"><title>${esc(getState().props.title || getState().doc.name)}</title><style>body{font:11pt Calibri,Carlito,Arial;max-width:800px;margin:2em auto}table{border-collapse:collapse}td{border:1px solid #000;padding:2px 6px}${document.getElementById('aw-styles')?.textContent?.replace(/\.sec /g, '') || ''}</style></head><body>${t.innerHTML}</body></html>`; }
export async function exportAs(kind: 'txt' | 'html' | 'docx') { await saveDoc(true, kind); }
export function download(name: string, data: BlobPart, mime: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

// ---------- recovery / autosave ----------
let autoTimer = 0;
let autosaveRunning = false;
let lastAutosaveErrorAt = 0;
export function stopAutosave() {
  if (autoTimer) window.clearInterval(autoTimer);
  autoTimer = 0;
}
export function startAutosave() {
  stopAutosave();
  autoTimer = window.setInterval(async () => {
    const started = getState();
    if (!started.doc.dirty || !ed.root || autosaveRunning) return;
    autosaveRunning = true;
    const docId = started.doc.id;
    const name = started.doc.name;
    const revision = documentRevision(docId);
    const snapshot = saveCurrentSnapshot();
    try {
      await idbPut('recovery', { id: docId, name, time: Date.now(), ...snapshot });
      // Reconcile after the transaction: a regular Save or closing the document may
      // have completed while this IndexedDB write was pending.
      const state = getState();
      const currentMeta = state.doc.id === docId
        ? state.doc
        : state.docs.find((entry) => entry.meta.id === docId)?.meta;
      if (!currentMeta?.dirty) {
        await idbDel('recovery', docId).catch(() => {});
      } else if (documentRevision(docId) !== revision) {
        // An edit may have landed while IndexedDB was committing the first snapshot.
        // Write the newest snapshot immediately instead of waiting for the next interval.
        const latest = getSnapshotForDoc(docId);
        if (latest) await idbPut('recovery', { id: docId, name: currentMeta.name, time: Date.now(), ...latest });
      }
    } catch (e: any) {
      const now = Date.now();
      if (now - lastAutosaveErrorAt > 60_000) {
        lastAutosaveErrorAt = now;
        toast(`Не удалось создать копию автовосстановления: ${e?.message || 'хранилище недоступно'}`, 'err');
      }
    } finally {
      autosaveRunning = false;
    }
  }, Math.max(3, getState().settings.autosaveSec) * 1000);
}
export async function recoverableDocs() { try { return await idbAll('recovery'); } catch { return []; } }
export function recoverDoc(r: any) { openInNewTab(null, r.name + ' (восстановлено)', undefined, r.html); setState({ comments: r.comments || [], props: r.props || getState().props, styles: r.styles || getState().styles, doc: { ...getState().doc, dirty: true } }); setStyleSheet(getState().styles); idbDel('recovery', r.id).catch(() => {}); }
export async function listVersions() { try { return (await idbAll('versions')).filter((v) => v.doc === getState().doc.name).sort((a, b) => b.time - a.time); } catch { return []; } }
export function restoreVersion(v: any) { openInNewTab(null, getState().doc.name.replace(/(\.docx)?$/, ' (версия ' + new Date(v.time).toLocaleString() + ')'), undefined, v.html); setState({ comments: v.comments || [] }); }
export async function recentFiles() { try { return (await idbAll('library')).sort((a, b) => b.time - a.time).slice(0, getState().settings.recentMax); } catch { return []; } }
export async function togglePin(id: string) { const all = await idbAll('library'); const it = all.find((x) => x.id === id); if (it) { it.pinned = !it.pinned; await idbPut('library', it); } }

// ---------- print / pdf ----------
export function buildSheets(forPreview = false): HTMLElement {
  const wrap = document.createElement('div'); wrap.id = forPreview ? 'preview-root' : 'print-root'; const z = getState().zoom / 100; const gap = getState().settings.pageGap; let css = '';
  const pages = ed.layout?.pages || [];
  pages.forEach((pg, n) => {
    const sec = pg.sec; const p = readSec(sec); const cw = p.w - p.ml - p.mr, ch = p.h - p.mt - p.mb; const stride = ch + p.mb + gap + p.mt;
    const sh = document.createElement('div'); sh.className = 'psheet'; sh.style.cssText = `width:${p.w}px;height:${p.h}px;${p.bg ? `background:${p.bg};` : ''}page:pg${n}`; css += `@page pg${n}{size:${p.w}px ${p.h}px;margin:0}\n`;
    const src = pg.el; if (src) src.querySelectorAll('.hf,.wm').forEach((h) => { const c = h.cloneNode(true) as HTMLElement; c.removeAttribute('contenteditable'); c.classList.remove('editing'); sh.appendChild(c); });
    const clip = document.createElement('div'); clip.style.cssText = `position:absolute;left:${p.ml}px;top:${p.mt}px;width:${cw}px;height:${ch}px;overflow:hidden`; sh.appendChild(clip);
    const sr = sec.getBoundingClientRect(); const y0 = sr.top + p.mt * z; const top = pg.k * stride;
    Array.from(sec.children).forEach((c) => { const el = c as HTMLElement; if (el.matches('.sheets,.hf-src,.pgbreak')) return; const r = el.getBoundingClientRect(); const y = (r.top - y0) / z, h = r.height / z; if (y + h <= top || y >= top + ch + 1) return; const cl = el.cloneNode(true) as HTMLElement; cl.removeAttribute('data-pg'); cl.style.setProperty('--pgm', '0px'); cl.style.position = 'absolute'; cl.style.top = y - top + 'px'; cl.style.margin = '0 0 0 ' + (parseFloat(getComputedStyle(el).marginLeft) || 0) / z + 'px'; cl.style.width = el.tagName === 'TABLE' ? el.style.width : (cw - (parseFloat(getComputedStyle(el).marginLeft) || 0) / z) + 'px'; clip.appendChild(cl); });
    wrap.appendChild(sh);
  });
  const st = document.createElement('style'); st.textContent = css; wrap.prepend(st); return wrap;
}
export function printDoc() {
  if (!ed.root) return; relayout(); const root = buildSheets(); document.body.appendChild(root); document.body.classList.add('printing');
  const done = () => { root.remove(); document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done); setTimeout(() => { try { window.print(); } catch (e: any) { toast('Системная печать недоступна: ' + e.message, 'err'); done(); } }, 80);
}
// ---------- mail merge ----------
export function parseCsv(text: string): { fields: string[]; rows: Record<string, string>[] } {
  const source = text.replace(/^\uFEFF/, '');
  if (!source.trim()) throw new Error('CSV-файл пуст');

  // Detect the delimiter from the first logical record, ignoring separators inside quotes.
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"') {
      if (quoted && source[i + 1] === '"') { i++; continue; }
      quoted = !quoted;
    } else if (!quoted && (c === '\n' || c === '\r')) break;
    else if (!quoted && c in counts) counts[c]++;
  }
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];

  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let closedQuote = false;
  let line = 1;
  let rowLine = 1;
  const pushField = () => { row.push(field); field = ''; closedQuote = false; };
  const pushRow = () => {
    pushField();
    if (row.some((cell) => cell.trim() !== '')) records.push(row);
    row = [];
    rowLine = line;
  };

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (inQuotes) {
      if (c === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; closedQuote = true; }
      } else if (c === '\r') {
        if (source[i + 1] === '\n') i++;
        field += '\n';
        line++;
      } else {
        field += c;
        if (c === '\n') line++;
      }
      continue;
    }

    if (closedQuote) {
      if (c === delim) { pushField(); continue; }
      if (c === '\r' || c === '\n') {
        if (c === '\r' && source[i + 1] === '\n') i++;
        line++;
        pushRow();
        continue;
      }
      if (/\s/.test(c)) continue;
      throw new Error(`Некорректный CSV: неожиданный символ после кавычки (строка ${line})`);
    }

    if (c === '"') {
      if (field.trim() !== '') throw new Error(`Некорректный CSV: кавычка внутри некавыченного поля (строка ${line})`);
      field = '';
      inQuotes = true;
    } else if (c === delim) {
      pushField();
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && source[i + 1] === '\n') i++;
      line++;
      pushRow();
    } else {
      field += c;
    }
  }

  if (inQuotes) throw new Error(`Некорректный CSV: незакрытая кавычка (строка ${rowLine})`);
  if (field.length || row.length || closedQuote) pushRow();

  if (records.length < 2) throw new Error('CSV должен содержать строку заголовков и хотя бы одну запись');
  const fields = records[0].map((cell) => cell.trim());
  const normalized = fields.map((name) => name.toLocaleLowerCase());
  if (fields.some((name) => !name) || new Set(normalized).size !== fields.length) {
    throw new Error('Заголовки CSV должны быть непустыми и уникальными (без учёта регистра)');
  }

  const rows = records.slice(1).map((cells, i) => {
    if (cells.length !== fields.length) {
      throw new Error(`Некорректный CSV: в строке ${i + 2} ожидалось ${fields.length} полей, получено ${cells.length}`);
    }
    return Object.fromEntries(fields.map((key, index) => [key, cells[index]]));
  });
  return { fields, rows };
}

export function mergeFieldNames(): string[] { return Array.from(ed.root!.querySelectorAll<HTMLElement>('.fld[data-instr^="MERGEFIELD"]')).map((f) => f.dataset.instr!.replace(/^MERGEFIELD\s+/, '').trim()); }
export function checkMerge(): string[] { const m = getState().merge; const errs: string[] = []; if (!m) return ['Не выбран источник получателей (Select Recipients)']; mergeFieldNames().forEach((n) => { if (!m.fields.includes(n)) errs.push(`Поле «${n}» отсутствует в источнике данных`); }); if (!mergeFieldNames().length) errs.push('В документе нет полей слияния'); return errs; }
export function previewMerge(on: boolean, idx = 0) {
  const m = getState().merge; if (!m) return; ed.root!.querySelectorAll<HTMLElement>('.fld[data-instr^="MERGEFIELD"]').forEach((f) => { const n = f.dataset.instr!.replace(/^MERGEFIELD\s+/, '').trim(); if (on) { if (!f.dataset.orig) f.dataset.orig = f.textContent || ''; f.textContent = m.rows[idx]?.[n] ?? `«${n}»`; } else if (f.dataset.orig) { f.textContent = f.dataset.orig; delete f.dataset.orig; } });
  setState({ merge: { ...m, preview: on, idx } });
}
export function finishMerge(): boolean {
  const errs = checkMerge(); const m = getState().merge; if (errs.length || !m) { toast(errs[0] || 'Нет данных', 'err'); return false; }
  previewMerge(false); const src = document.createElement('div'); src.innerHTML = cleanHtml(); const secs = Array.from(src.querySelectorAll(':scope > .sec'));
  let out = ''; let n = 0; m.rows.forEach((row, ri) => { secs.forEach((s) => { const c = s.cloneNode(true) as HTMLElement; c.setAttribute('data-sid', `m${ri}_${n++}`); c.querySelectorAll<HTMLElement>('.fld[data-instr^="MERGEFIELD"]').forEach((f) => { const k = f.dataset.instr!.replace(/^MERGEFIELD\s+/, '').trim(); f.replaceWith(document.createTextNode(row[k] ?? '')); }); out += c.outerHTML; }); });
  newDocument(out, 'Результат слияния'); toast(`Слияние завершено: создано записей — ${m.rows.length}`, 'ok'); return true;
}
export { setCaret, selRange };
