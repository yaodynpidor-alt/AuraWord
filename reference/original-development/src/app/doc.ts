import { getState, setState, toast } from './store';
import type { DocMeta } from './store';
import { ed, cleanHtml, loadHtml, resetHistory, relayout, setStyleSheet, setCaret, selRange } from './editor';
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
async function idbPut(store: string, v: any) { const d = await idb(); return new Promise<void>((res, rej) => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).put(v); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function idbAll<T = any>(store: string): Promise<T[]> { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result as T[]); q.onerror = () => rej(q.error); }); }
async function idbDel(store: string, id: any) { const d = await idb(); return new Promise<void>((res, rej) => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).delete(id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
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
export function loadSnapshot(sn: any, meta: DocMeta) { setState({ comments: sn.comments, props: sn.props, styles: sn.styles, track: sn.track, doc: meta }); setStyleSheet(sn.styles); loadHtml(sn.html); resetHistory(); }
export function openInNewTab(model: DocModel | null, name: string, handle?: any, html?: string) {
  const s = getState(); const cur = { meta: s.doc, snap: saveCurrentSnapshot() };
  const docs = [...s.docs.filter((d) => d.meta.id !== s.doc.id), cur];
  const meta: DocMeta = { id: 'd' + ++docCounter + Date.now().toString(36), name, handle, dirty: false };
  setState({ docs });
  if (model) applyModel(model, meta); else { setState({ comments: [], props: { ...defaultProps(), author: s.settings.author }, styles: defaultStyles(), track: false, doc: meta }); setStyleSheet(defaultStyles()); loadHtml(html || emptyHtml()); resetHistory(); setTimeout(relayout, 30); }
  ed.root?.focus();
}
export function newDocument(html?: string, name?: string) { openInNewTab(null, name || `Документ${docCounter + 1}`, undefined, html); }
export function switchDoc(id: string) {
  const s = getState(); if (id === s.doc.id) return; const target = s.docs.find((d) => d.meta.id === id); if (!target) return;
  const cur = { meta: s.doc, snap: saveCurrentSnapshot() }; setState({ docs: [...s.docs.filter((d) => d.meta.id !== id && d.meta.id !== s.doc.id), cur] });
  loadSnapshot(target.snap, target.meta); setTimeout(relayout, 30);
}
export function requestClose() { const s = getState(); if (s.doc.dirty) setState({ dialog: { id: 'confirmclose' } }); else closeDoc(); }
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
export async function saveDoc(asNew = false, format?: string): Promise<boolean> {
  const s = getState(); setState({ doc: { ...s.doc, saving: true, error: undefined } });
  try {
    const fmt = format || (s.doc.name.toLowerCase().endsWith('.txt') && !asNew ? 'txt' : 'docx'); let bytes: Uint8Array | string; let mime = MIMEDOCX; let ext = 'docx';
    if (fmt === 'docx') bytes = await buildDocx(); else if (fmt === 'txt') { bytes = exportText(); mime = 'text/plain'; ext = 'txt'; } else { bytes = exportHtml(); mime = 'text/html'; ext = 'html'; }
    const base = s.doc.name.replace(/\.[^.]+$/, ''); let name = `${base}.${ext}`;
    const blob = new Blob([bytes as BlobPart], { type: mime }); let handle = asNew || ext !== (s.doc.name.split('.').pop() || '') ? undefined : s.doc.handle; let how = '';
    if ((window as any).showSaveFilePicker && (handle || true)) {
      try {
        if (!handle) handle = await (window as any).showSaveFilePicker({ suggestedName: name, types: [{ description: ext.toUpperCase(), accept: { [mime]: ['.' + ext] } }] });
        const w = await handle.createWritable(); await w.write(blob); await w.close(); name = handle.name; how = 'file';
      } catch (e: any) { if (e?.name === 'AbortError') { setState({ doc: { ...getState().doc, saving: false } }); return false; } throw e; }
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); how = 'download'; }
    if (fmt === 'docx') { try { await idbPut('library', { id: name, name, time: Date.now(), bytes }); await idbPut('versions', { id: Date.now(), doc: name, time: Date.now(), html: cleanHtml(), comments: getState().comments }); } catch { /* library optional */ } }
    await idbDel('recovery', s.doc.id).catch(() => {});
    setState({ doc: { ...getState().doc, name, handle: how === 'file' ? handle : undefined, dirty: false, savedAt: Date.now(), saving: false, lastFormat: ext } });
    toast(how === 'file' ? `Сохранено: ${name}` : `Файл «${name}» передан браузеру для скачивания`, 'ok'); return true;
  } catch (e: any) { setState({ doc: { ...getState().doc, saving: false, error: e.message || String(e) } }); toast(`Ошибка сохранения: ${e.message || e}`, 'err'); return false; }
}
export function exportText(): string { const out: string[] = []; ed.root!.querySelectorAll<HTMLElement>('.sec p,.sec li').forEach((p) => { if (p.closest('.hf-src,.note-src,.sheets,del.rev')) return; out.push((p.textContent || '').replace(/\u200b/g, '')); }); return out.join('\r\n'); }
export function exportHtml(): string { const t = document.createElement('div'); t.innerHTML = cleanHtml(); t.querySelectorAll('.hf-src,.note-src').forEach((x) => x.remove()); return `<!DOCTYPE html><html lang="${getState().props.lang}"><head><meta charset="utf-8"><title>${esc(getState().props.title || getState().doc.name)}</title><style>body{font:11pt Calibri,Carlito,Arial;max-width:800px;margin:2em auto}table{border-collapse:collapse}td{border:1px solid #000;padding:2px 6px}${document.getElementById('aw-styles')?.textContent?.replace(/\.sec /g, '') || ''}</style></head><body>${t.innerHTML}</body></html>`; }
export async function exportAs(kind: 'txt' | 'html' | 'docx') { await saveDoc(true, kind); }
export function download(name: string, data: BlobPart, mime: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

// ---------- recovery / autosave ----------
let autoTimer = 0;
export function startAutosave() {
  clearInterval(autoTimer);
  autoTimer = window.setInterval(async () => { const s = getState(); if (!s.doc.dirty || !ed.root) return; try { await idbPut('recovery', { id: s.doc.id, name: s.doc.name, time: Date.now(), ...saveCurrentSnapshot() }); } catch { /* quota */ } }, Math.max(3, getState().settings.autosaveSec) * 1000);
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
  const rows: string[][] = []; let cur: string[] = [], f = '', q = false; const delim = text.split('\n')[0].includes(';') ? ';' : text.split('\n')[0].includes('\t') ? '\t' : ',';
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === delim) { cur.push(f); f = ''; } else if (c === '\n') { cur.push(f.replace(/\r$/, '')); rows.push(cur); cur = []; f = ''; } else f += c; }
  if (f || cur.length) { cur.push(f.replace(/\r$/, '')); rows.push(cur); }
  const clean = rows.filter((r) => r.some((x) => x.trim())); if (clean.length < 2) throw new Error('CSV должен содержать строку заголовков и хотя бы одну запись');
  const fields = clean[0].map((x) => x.trim()); if (new Set(fields).size !== fields.length || fields.some((x) => !x)) throw new Error('Заголовки CSV должны быть непустыми и уникальными');
  return { fields, rows: clean.slice(1).map((r) => Object.fromEntries(fields.map((k, i) => [k, r[i] ?? '']))) };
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
