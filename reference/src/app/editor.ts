// Editor controller: history (transactions), selection, inline/paragraph formatting, track changes, clipboard, keyboard.
import { getState, setState, toast, emptyFmt } from './store';
import type { FmtState } from './store';
import { layoutDocument } from './layout';
import type { LayoutInfo } from './layout';
import { readSec, secAttrs } from '../model/domModel';
import { defaultSection } from '../model/types';
import { styleSheet } from '../model/styles';
import { refreshObject, relayoutImage } from '../model/objects';

export const ed = {
  root: null as HTMLElement | null, layout: null as LayoutInfo | null, lastRange: null as Range | null,
  undo: [] as Snap[], redo: [] as Snap[], lastPushKey: '', lastPushAt: 0, selObj: null as HTMLElement | null, onChange: () => {}, busy: false,
  paintFmt: null as null | { rp: Record<string, string>; para: Record<string, string>; style: string },
};
interface Snap { html: string; s: number; e: number; notes?: string }

// A revision counter per document prevents an asynchronous Save from marking newer edits
// (or a different document selected while the file picker was open) as saved.
const docRevisions = new Map<string, number>();
export function documentRevision(id = getState().doc.id): number { return docRevisions.get(id) || 0; }

// ---------- html / snapshots ----------
export function cleanHtml(): string {
  const root = ed.root!; const c = root.cloneNode(true) as HTMLElement;
  c.querySelectorAll('.sheets,.pgbreak').forEach((e) => e.remove());
  c.querySelectorAll('.pgsp').forEach((e) => e.remove());
  c.querySelectorAll('[data-pg]').forEach((e) => { e.removeAttribute('data-pg'); (e as HTMLElement).style.removeProperty('--pgm'); if (!e.getAttribute('style')) e.removeAttribute('style'); });
  c.querySelectorAll('.sec').forEach((s) => { (s as HTMLElement).removeAttribute('style'); });
  c.querySelectorAll('.sel-obj,.cmt-active').forEach((e) => e.classList.remove('sel-obj', 'cmt-active'));
  c.querySelectorAll('[contenteditable="true"]').forEach((e) => e.removeAttribute('contenteditable'));
  c.querySelectorAll('.pbp').forEach((e) => { if (!e.querySelector('.pbk')) e.classList.remove('pbp'); });
  return c.innerHTML.replace(/\u200b/g, '');
}
export function loadHtml(html: string) {
  const root = ed.root!; root.innerHTML = html;
  if (!root.querySelector('.sec')) root.innerHTML = `<div class="sec" ${secAttrs(defaultSection())}><p data-style="Normal"><br></p></div>`;
  ed.selObj = null; setState({ selObj: '' });
  relayoutAll(); schedule();
}
export function relayoutAll() { ed.root?.querySelectorAll<HTMLElement>('.obj[data-obj="image"]').forEach(relayoutImage); ed.root?.querySelectorAll<HTMLElement>('.obj').forEach((o) => { if (o.dataset.obj && !['image', 'eq'].includes(o.dataset.obj) && !o.firstElementChild) refreshObject(o); }); }

const SKIPTXT = '.sheets,.hf-src,.note-src,.pgsp,.obj';
function walker(): TreeWalker { return document.createTreeWalker(ed.root!, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(SKIPTXT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); }
export function posToOffset(node: Node, off: number): number {
  const pr = document.createRange(); pr.setStart(node, off); pr.collapse(true);
  const w = walker(); let sum = 0, n: Node | null;
  while ((n = w.nextNode())) { if (n === node) { sum += off; break; } if (pr.comparePoint(n, (n as Text).length) <= 0) sum += (n as Text).length; else break; }
  return sum;
}
export function offsetToPos(o: number): { node: Node; off: number } {
  const w = walker(); let n: Node | null, last: Text | null = null;
  while ((n = w.nextNode())) { const l = (n as Text).length; last = n as Text; if (o <= l) return { node: n, off: o }; o -= l; }
  return last ? { node: last, off: last.length } : { node: ed.root!, off: 0 };
}
export function snapshot(): Snap {
  const r = selRange(); let s = 0, e = 0;
  if (r) { s = posToOffset(r.startContainer, r.startOffset); e = posToOffset(r.endContainer, r.endOffset); }
  return { html: cleanHtml(), s, e };
}
export function restoreSnap(sn: Snap) {
  loadHtml(sn.html);
  const a = offsetToPos(sn.s), b = offsetToPos(sn.e);
  try { const r = document.createRange(); r.setStart(a.node, a.off); r.setEnd(b.node, b.off); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); ed.lastRange = r.cloneRange(); } catch { /* ignore */ }
  ed.root?.focus({ preventScroll: true });
}
export function pushUndo(key = '') {
  const now = Date.now();
  if (key && key === ed.lastPushKey && now - ed.lastPushAt < 1200) { ed.lastPushAt = now; return; }
  ed.lastPushKey = key; ed.lastPushAt = now;
  ed.undo.push(snapshot()); if (ed.undo.length > 150) ed.undo.shift(); ed.redo = [];
  setState({ canUndo: true, canRedo: false });
}
export function doUndo() { const s = ed.undo.pop(); if (!s) return; ed.redo.push(snapshot()); ed.lastPushKey = ''; restoreSnap(s); setState({ canUndo: ed.undo.length > 0, canRedo: true }); markDirty(); }
export function doRedo() { const s = ed.redo.pop(); if (!s) return; ed.undo.push(snapshot()); ed.lastPushKey = ''; restoreSnap(s); setState({ canUndo: true, canRedo: ed.redo.length > 0 }); markDirty(); }
export function resetHistory() { ed.undo = []; ed.redo = []; ed.lastPushKey = ''; setState({ canUndo: false, canRedo: false }); }
/** run a document transaction: one undo step. */
export function tx<T>(fn: () => T, key = ''): T | undefined {
  if (getState().protect === 'readonly') { toast('Документ защищён от редактирования (Review → Restrict Editing)', 'err'); return undefined; }
  focusEditor(); pushUndo(key);
  try { const r = fn(); commit(); return r; } catch (e) { console.error(e); toast('Ошибка операции: ' + (e as Error).message, 'err'); return undefined; }
}
export function commit() { markDirty(); schedule(); }
export function markDirty() {
  const s = getState();
  docRevisions.set(s.doc.id, documentRevision(s.doc.id) + 1);
  if (!s.doc.dirty) setState({ doc: { ...s.doc, dirty: true } });
  ed.onChange();
}

// ---------- selection ----------
export function selRange(): Range | null {
  const s = getSelection(); if (!s || !s.rangeCount) return null; const r = s.getRangeAt(0);
  return ed.root && ed.root.contains(r.commonAncestorContainer) ? r : null;
}
export function currentRange(): Range | null { return selRange() || (ed.lastRange && ed.root?.contains(ed.lastRange.commonAncestorContainer) ? ed.lastRange : null); }
export function focusEditor() {
  const r = ed.lastRange; ed.root?.focus({ preventScroll: true });
  if (!selRange() && r && ed.root?.contains(r.commonAncestorContainer)) { const s = getSelection()!; s.removeAllRanges(); s.addRange(r); }
}
export function setCaret(node: Node, off: number) { const r = document.createRange(); r.setStart(node, off); r.collapse(true); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); ed.lastRange = r.cloneRange(); }
export function selectNodeContents(n: Node) { const r = document.createRange(); r.selectNodeContents(n); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); ed.lastRange = r.cloneRange(); }
const BLOCKQ = 'p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote';
export function blockOf(n: Node | null): HTMLElement | null {
  let e: Node | null = n; while (e && e !== ed.root) { if (e.nodeType === 1) { const el = e as HTMLElement; if (el.matches(BLOCKQ) && !el.matches('td,th')) return el; if (el.matches('td,th')) { const inner = el.querySelector(':scope > p, :scope > ul, :scope > ol'); if (!inner) return el; } } e = e.parentNode; } return null;
}
export function selectedBlocks(): HTMLElement[] {
  const r = currentRange(); if (!r || !ed.root) return [];
  if (r.collapsed) { const b = blockOf(r.startContainer); return b ? [b] : []; }
  const out: HTMLElement[] = [];
  ed.root.querySelectorAll<HTMLElement>('p,li,h1,h2,h3,h4,h5,h6').forEach((el) => { if (el.closest('.hf-src,.note-src,.sheets,.bfield') && !el.closest('.note-src')) return; if (r.intersectsNode(el)) { if (r.startContainer === el && r.startOffset === el.childNodes.length) return; if (el.matches('li') && el.querySelector('li') && el.firstElementChild && false) return; out.push(el); } });
  return out.length ? out : (() => { const b = blockOf(r.startContainer); return b ? [b] : []; })();
}
export function secOf(n: Node | null): HTMLElement | null { return (n && ((n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest('.sec') as HTMLElement)) || null; }
export function currentSec(): HTMLElement | null { const r = currentRange(); return secOf(r?.startContainer || null) || (ed.root?.querySelector('.sec') as HTMLElement) || null; }
export function textNodesIn(r: Range, split = true): Text[] {
  if (split) {
    if (r.endContainer.nodeType === 3 && r.endOffset < (r.endContainer as Text).length && r.endOffset > 0) (r.endContainer as Text).splitText(r.endOffset);
    if (r.startContainer.nodeType === 3 && r.startOffset > 0 && r.startOffset < (r.startContainer as Text).length) { const same = r.startContainer === r.endContainer; const eo = r.endOffset; const n = (r.startContainer as Text).splitText(r.startOffset); r.setStart(n, 0); if (same) r.setEnd(n, eo - r.startOffset >= 0 ? n.length : n.length); }
  }
  const out: Text[] = []; const w = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode! : r.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  if (r.commonAncestorContainer.nodeType === 3) { return (r.commonAncestorContainer as Text).length ? [r.commonAncestorContainer as Text] : []; }
  let n: Node | null; while ((n = w.nextNode())) { const t = n as Text; if (!t.length || t.parentElement?.closest(SKIPTXT) || !r.intersectsNode(t)) continue; if (t === r.endContainer && r.endOffset === 0) continue; if (t === r.startContainer && r.startOffset === t.length) continue; out.push(t); }
  return out;
}

// ---------- inline formatting ----------
export function styleText(nodes: Text[], css: Record<string, string>, attrs: Record<string, string> = {}) {
  for (const t of nodes) {
    const p = t.parentElement!; let span: HTMLElement;
    if (p.tagName === 'SPAN' && p.childNodes.length === 1 && !p.className && !p.dataset.obj) span = p; else { span = document.createElement('span'); p.insertBefore(span, t); span.appendChild(t); }
    for (const [k, v] of Object.entries(css)) { if (v === '') span.style.removeProperty(k); else span.style.setProperty(k, v); }
    for (const [k, v] of Object.entries(attrs)) { if (v === '') span.removeAttribute(k); else span.setAttribute(k, v); }
  }
}
/** apply inline CSS to the current selection (or to the caret typing position). */
export function applyInline(css: Record<string, string>, attrs: Record<string, string> = {}) {
  tx(() => {
    const r = selRange() || currentRange(); if (!r) return;
    if (r.collapsed) {
      // word-level when caret is inside a word is NOT applied (Word types with new formatting): insert zero-width span
      const sp = document.createElement('span'); for (const [k, v] of Object.entries(css)) sp.style.setProperty(k, v); for (const [k, v] of Object.entries(attrs)) sp.setAttribute(k, v);
      sp.textContent = '\u200b'; r.insertNode(sp); setCaret(sp.firstChild!, 1); return;
    }
    const rr = r.cloneRange(); const nodes = textNodesIn(rr); styleText(nodes, css, attrs);
    const s = getSelection()!; s.removeAllRanges(); s.addRange(rr); ed.lastRange = rr.cloneRange();
  });
}
export function execFmt(cmd: string, val?: string) {
  tx(() => { document.execCommand('styleWithCSS', false, 'true'); document.execCommand(cmd, false, val); }, cmd === 'foreColor' ? '' : '');
}
export function toggleFmt(cmd: 'bold' | 'italic' | 'underline' | 'strikeThrough' | 'subscript' | 'superscript') {
  const f = getState().fmt; const key = { bold: 'b', italic: 'i', underline: 'u', strikeThrough: 'strike', subscript: 'sub', superscript: 'sup' }[cmd] as keyof FmtState;
  tx(() => {
    document.execCommand('styleWithCSS', false, 'true');
    if (cmd === 'underline' && f.u === 1) { document.execCommand('underline'); fixUnderline(); return; }
    // normalise mixed selections: first force "on" when mixed
    if (f[key] === 2) { const cur = document.queryCommandState(cmd); if (cur) document.execCommand(cmd); }
    document.execCommand(cmd);
    if (cmd === 'subscript' && f.sup) document.execCommand('superscript'); if (cmd === 'superscript' && f.sub) document.execCommand('subscript');
  });
}
function fixUnderline() { /* underline toggled off through execCommand removes plain underline only; styled underline spans handled below */
  const r = selRange(); if (!r) return; textNodesIn(r.cloneRange(), false).forEach((t) => { let e: HTMLElement | null = t.parentElement; while (e && e !== ed.root && !e.matches(BLOCKQ)) { if (/underline/.test(e.style.textDecorationLine || e.style.textDecoration)) { e.style.removeProperty('text-decoration-line'); e.style.removeProperty('text-decoration-style'); e.style.removeProperty('text-decoration'); } e = e.parentElement; } });
}
export function setUnderlineStyle(kind: string) {
  if (kind === 'none') { const r = selRange(); if (r) tx(() => { textNodesIn(r.cloneRange(), false).forEach((t) => { let e: HTMLElement | null = t.parentElement; while (e && !e.matches(BLOCKQ) && e !== ed.root) { e.style.removeProperty('text-decoration-line'); e.style.removeProperty('text-decoration-style'); e.style.removeProperty('text-decoration'); if (e.tagName === 'U') { e.replaceWith(...Array.from(e.childNodes)); } e = e.parentElement; } }); }); return; }
  applyInline({ 'text-decoration-line': 'underline', 'text-decoration-style': kind === 'single' ? 'solid' : kind });
}
export const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
export function setFontSize(pt: number) { if (!pt || pt < 1 || pt > 1638) { toast('Недопустимый размер шрифта', 'err'); return; } applyInline({ 'font-size': pt + 'pt' }); }
export function stepFontSize(dir: 1 | -1) { const cur = parseFloat(getState().fmt.size) || 11; const i = SIZES.findIndex((s) => (dir > 0 ? s > cur : s >= cur)); const next = dir > 0 ? (i < 0 ? cur + 10 : SIZES[i]) : i <= 0 ? (i < 0 ? SIZES[SIZES.length - 1] : Math.max(1, cur - 1)) : SIZES[i - 1]; setFontSize(next); }
export function setFont(name: string) { applyInline({ 'font-family': `'${name}', Carlito, Arial, sans-serif` }); const s = getState().settings; import('./store').then((m) => m.updateSettings({ recentFonts: [name, ...s.recentFonts.filter((x) => x !== name)].slice(0, 5) })); }
export function setColor(c: string) { applyInline({ color: c }); import('./store').then((m) => m.updateSettings({ recentColors: [c, ...getState().settings.recentColors.filter((x) => x !== c)].slice(0, 10) })); }
export function setHighlight(c: string) { applyInline({ 'background-color': c || 'transparent' }); }
export function changeCase(mode: 'upper' | 'lower' | 'title' | 'sentence' | 'toggle') {
  tx(() => { const r = selRange(); if (!r || r.collapsed) return; const rr = r.cloneRange(); const nodes = textNodesIn(rr, true); for (const t of nodes) { const v = t.data; t.data = mode === 'upper' ? v.toUpperCase() : mode === 'lower' ? v.toLowerCase() : mode === 'title' ? v.toLowerCase().replace(/(^|[\s(\-"«])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()) : mode === 'sentence' ? v.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()) : v.replace(/\p{L}/gu, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())); } const s = getSelection()!; s.removeAllRanges(); s.addRange(rr); });
}
export function clearFormatting() {
  tx(() => {
    document.execCommand('styleWithCSS', false, 'true'); document.execCommand('removeFormat');
    const r = selRange(); if (!r) return;
    textNodesIn(r.cloneRange(), false).forEach((t) => { let e = t.parentElement; while (e && !e.matches(BLOCKQ) && e !== ed.root) { if (e.tagName === 'SPAN' && !e.classList.length) { e.removeAttribute('style'); e.removeAttribute('data-cs'); } e = e.parentElement; } });
    selectedBlocks().forEach((b) => { b.removeAttribute('style'); b.dataset.style = 'Normal'; });
  });
}

// ---------- paragraph formatting ----------
export function forBlocks(fn: (b: HTMLElement) => void, key = '') { tx(() => { const bl = selectedBlocks(); bl.forEach(fn); if (!bl.length) toast('Поместите курсор в абзац', 'info'); }, key); }
export function setAlign(a: 'left' | 'center' | 'right' | 'justify') { forBlocks((b) => { b.style.textAlign = a; }); }
export function applyParaStyle(id: string) {
  forBlocks((b) => {
    b.dataset.style = id; ['text-align', 'margin-left', 'margin-right', 'text-indent', 'margin-top', 'margin-bottom', 'line-height'].forEach((p) => b.style.removeProperty(p)); if (!b.getAttribute('style')) b.removeAttribute('style');
    if (b.tagName.match(/^H[1-6]$/)) { const p = document.createElement('p'); p.dataset.style = id; p.innerHTML = b.innerHTML; b.replaceWith(p); }
  });
}
export function applyCharStyle(id: string) { applyInline({}, { 'data-cs': id === 'none' ? '' : id }); }
export function changeIndent(delta: number) {
  tx(() => {
    const bl = selectedBlocks(); const inList = bl.some((b) => b.tagName === 'LI');
    if (inList) { document.execCommand(delta > 0 ? 'indent' : 'outdent'); normalizeLists(); return; }
    bl.forEach((b) => { const cur = parseFloat(b.style.marginLeft || '0') || 0; b.style.marginLeft = Math.max(0, cur + delta * 48) + 'px'; });
  });
}
export function setSpacing(o: { before?: number; after?: number; line?: number; lineRule?: string; left?: number; right?: number; first?: number }) {
  forBlocks((b) => {
    if (o.before !== undefined) b.style.marginTop = o.before + 'pt'; if (o.after !== undefined) b.style.marginBottom = o.after + 'pt';
    if (o.line !== undefined) { b.style.lineHeight = o.lineRule === 'exact' || o.lineRule === 'atLeast' ? o.line + 'pt' : String(o.line); b.dataset.lrule = o.lineRule || 'auto'; }
    if (o.left !== undefined) b.style.marginLeft = o.left + 'px'; if (o.right !== undefined) b.style.marginRight = o.right + 'px'; if (o.first !== undefined) b.style.textIndent = o.first + 'px';
  });
}
export function setShading(c: string) {
  tx(() => {
    const sel = selectedCells();
    if (sel.length) { sel.forEach((td) => { if (c) td.style.backgroundColor = c; else td.style.removeProperty('background-color'); }); return; }
    selectedBlocks().forEach((b) => { if (c) b.style.backgroundColor = c; else b.style.removeProperty('background-color'); });
  });
}
export function setParaBorder(kind: string) {
  tx(() => { selectedBlocks().forEach((b) => { b.style.removeProperty('border'); b.style.removeProperty('border-top'); b.style.removeProperty('border-bottom'); b.style.removeProperty('border-left'); b.style.removeProperty('border-right'); if (kind === 'none') return; const bd = '1px solid #000'; if (kind === 'box' || kind === 'all') b.style.border = bd; if (kind === 'bottom') b.style.borderBottom = bd; if (kind === 'top') b.style.borderTop = bd; if (kind === 'left') b.style.borderLeft = bd; if (kind === 'right') b.style.borderRight = bd; }); });
}
export function selectedCells(): HTMLTableCellElement[] {
  const r = currentRange(); if (!r) return []; const a = (r.startContainer.nodeType === 1 ? (r.startContainer as Element) : r.startContainer.parentElement)?.closest('td,th') as HTMLTableCellElement | null; const b = (r.endContainer.nodeType === 1 ? (r.endContainer as Element) : r.endContainer.parentElement)?.closest('td,th') as HTMLTableCellElement | null;
  if (!a) return []; if (!b || a === b) return [a];
  const t = a.closest('table')!; if (b.closest('table') !== t) return [a];
  const cells = Array.from(t.querySelectorAll('td,th')) as HTMLTableCellElement[]; const i = cells.indexOf(a), j = cells.indexOf(b);
  return cells.slice(Math.min(i, j), Math.max(i, j) + 1);
}
const LTYPES = ['decimal', 'lower-alpha', 'lower-roman'], BTYPES = ['disc', 'circle', 'square'];
export function normalizeLists() {
  ed.root?.querySelectorAll<HTMLElement>('ul,ol').forEach((l) => { if (l.closest('.hf-src,.note-src,.sheets')) return; let d = 0; let p = l.parentElement; while (p && p !== ed.root) { if (p.tagName === 'UL' || p.tagName === 'OL') d++; p = p.parentElement; } if (!l.style.listStyleType) l.style.listStyleType = l.tagName === 'OL' ? LTYPES[d % 3] : BTYPES[d % 3]; l.style.margin = ''; });
}
export function setList(kind: 'ul' | 'ol', type?: string, multi?: string[]) {
  tx(() => {
    const bl = selectedBlocks(); const inList = bl.length && bl.every((b) => b.closest('li'));
    const cur = bl[0]?.closest('ul,ol') as HTMLElement | null;
    const wantTag = kind.toUpperCase();
    if (!inList) document.execCommand(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
    else if (cur && cur.tagName !== wantTag) document.execCommand(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
    else if (cur && !type && !multi) { document.execCommand(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList'); normalizeLists(); return; }
    normalizeLists();
    const r = currentRange(); if (!r) return;
    const lists = new Set<HTMLElement>(); let e: HTMLElement | null = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as HTMLElement;
    const top = e?.closest('ul,ol') as HTMLElement | null; let tp = top; while (tp?.parentElement?.closest('ul,ol')) tp = tp.parentElement.closest('ul,ol') as HTMLElement; e = tp;
    if (e) { lists.add(e); e.querySelectorAll<HTMLElement>('ul,ol').forEach((x) => lists.add(x)); }
    lists.forEach((l) => { let d = 0; let p = l.parentElement; while (p && p !== ed.root) { if (p.tagName === 'UL' || p.tagName === 'OL') d++; p = p.parentElement; } const t = multi ? multi[d % multi.length] : d === 0 ? type : undefined; if (t) l.style.listStyleType = t; });
  });
}
export function sortParagraphs(desc: boolean) {
  tx(() => { const bl = selectedBlocks(); if (bl.length < 2) { toast('Выделите несколько абзацев для сортировки', 'info'); return; } const par = bl[0].parentElement!; const ref = bl[bl.length - 1].nextSibling; const sorted = [...bl].sort((a, b) => (a.textContent || '').localeCompare(b.textContent || '', undefined, { numeric: true }) * (desc ? -1 : 1)); sorted.forEach((b) => par.insertBefore(b, ref)); });
}

// ---------- html insertion ----------
export function insertHtmlAtCaret(html: string, selectAfter = false): Node | null {
  const r = currentRange(); const root = ed.root!;
  let range = r;
  if (!range) { const last = root.querySelector('.sec:last-of-type > p:last-of-type') || root.querySelector('.sec p'); range = document.createRange(); if (last) { range.selectNodeContents(last); range.collapse(false); } else range.setStart(root, 0); }
  if (!range.collapsed) range.deleteContents();
  const tpl = document.createElement('template'); tpl.innerHTML = html; const frag = tpl.content; const last = frag.lastChild; const first = frag.firstChild;
  range.insertNode(frag);
  if (last) { const nr = document.createRange(); if (selectAfter && first) { nr.setStartBefore(first); nr.setEndAfter(last); } else { nr.setStartAfter(last); nr.collapse(true); } const s = getSelection()!; s.removeAllRanges(); s.addRange(nr); ed.lastRange = nr.cloneRange(); }
  return first;
}
export function insertBlockAfterCurrent(html: string): HTMLElement | null {
  const r = currentRange(); let b = r ? blockOf(r.startContainer) : null; const sec = currentSec()!;
  let anchor: HTMLElement | null = b; while (anchor && anchor.parentElement !== sec && anchor.parentElement) { anchor = anchor.parentElement; if (anchor.classList.contains('sec')) break; }
  const tpl = document.createElement('template'); tpl.innerHTML = html; const frag = tpl.content; const first = frag.firstElementChild as HTMLElement;
  if (anchor && anchor.parentElement === sec) {
    if (anchor.matches('p') && !anchor.textContent?.trim() && !anchor.querySelector('.obj,img') && !html.startsWith('<p')) { anchor.replaceWith(frag); }
    else anchor.after(frag);
  } else sec.appendChild(frag);
  const last = first?.parentElement?.lastElementChild; void last;
  return first;
}

// ---------- track changes ----------
export function revElement(kind: 'ins' | 'del', author?: string) { const e = revAttrs(kind); if (author) e.dataset.author = author; return e; }
function revAttrs(kind: 'ins' | 'del') {
  const s = getState(); const el = document.createElement(kind); el.className = 'rev'; el.dataset.rid = String(Date.now() % 1e9 + Math.floor(Math.random() * 1000)); el.dataset.author = s.settings.author; el.dataset.date = new Date().toISOString(); return el;
}
export function trackedDelete(r: Range) {
  const author = getState().settings.author;
  const nodes = textNodesIn(r, true);
  for (const t of nodes) {
    const ins = t.parentElement?.closest('ins.rev') as HTMLElement | null; const del = t.parentElement?.closest('del.rev');
    if (del) continue;
    if (ins && ins.dataset.author === author) { t.remove(); if (!ins.textContent) ins.remove(); continue; }
    const d = revAttrs('del'); t.parentNode!.insertBefore(d, t); d.appendChild(t);
  }
}
function handleTrackedBeforeInput(e: InputEvent): boolean {
  const s = getState(); if (!s.track || s.protect === 'comments') return false;
  const r = selRange(); if (!r || r.startContainer.parentElement?.closest('.hf,.note-src')) return false;
  const sel = getSelection()!;
  if (e.inputType === 'insertText' && e.data) {
    if (!r.collapsed) { const rr = r.cloneRange(); const endC = rr.endContainer, endO = rr.endOffset; trackedDelete(rr); const nr = document.createRange(); try { nr.setStart(endC, endO); } catch { nr.setStart(ed.root!, 0); } nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); }
    const rr = sel.getRangeAt(0); const inIns = (rr.startContainer.nodeType === 1 ? (rr.startContainer as Element) : rr.startContainer.parentElement)?.closest('ins.rev') as HTMLElement | null;
    if (inIns && inIns.dataset.author === s.settings.author) return false;
    e.preventDefault(); const ins = revAttrs('ins'); ins.textContent = e.data; rr.insertNode(ins); const nr = document.createRange(); nr.setStart(ins.firstChild!, ins.firstChild!.textContent!.length); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); return true;
  }
  if (e.inputType.startsWith('deleteContent') || e.inputType.startsWith('deleteWord') || e.inputType === 'deleteByCut') {
    e.preventDefault();
    const back = /Backward/.test(e.inputType) || e.inputType === 'deleteContentBackward'; const word = /Word/.test(e.inputType);
    if (r.collapsed) (sel as any).modify('extend', back ? 'backward' : 'forward', word ? 'word' : 'character');
    const rr = sel.getRangeAt(0).cloneRange(); const st = { c: rr.startContainer, o: rr.startOffset }, en = { c: rr.endContainer, o: rr.endOffset };
    if (rr.toString() === '' && rr.collapsed) return true;
    trackedDelete(rr);
    const nr = document.createRange(); const target = back ? st : en; try { nr.setStart(target.c, Math.min(target.o, target.c.nodeType === 3 ? (target.c as Text).length : target.c.childNodes.length)); } catch { return true; } nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); return true;
  }
  return false;
}

// ---------- events ----------
let layoutTimer = 0, fmtRaf = 0, statsTimer = 0;
export function schedule() {
  cancelAnimationFrame(layoutTimer); layoutTimer = requestAnimationFrame(() => relayout());
  scheduleFmt(); clearTimeout(statsTimer); statsTimer = window.setTimeout(updateStats, 250);
}
export function relayout() {
  if (!ed.root || ed.busy) return; ed.busy = true;
  try {
    const s = getState();
    ed.root.dataset.rev = s.reviewDisplay; ed.root.classList.toggle('no-markup', !s.showMarkup);
    ed.layout = layoutDocument(ed.root, { gap: s.settings.pageGap, zoom: s.zoom / 100, hfMode: s.hfMode, hfSec: s.hfSec, paginate: s.view === 'print' || s.view === 'read' });
    ed.root.querySelectorAll<HTMLElement>('table.tbl').forEach(applyTableLook); renumberNotes(); cleanupNotes();
    setState((st) => ({ stats: { ...st.stats, pages: ed.layout!.total }, tick: st.tick + 1 }));
  } finally { ed.busy = false; }
  updateCurrentPage();
}
export function renumberNotes() {
  let fn = 0, en = 0; const roman = (n: number) => ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'][n - 1] || String(n);
  ed.root?.querySelectorAll<HTMLElement>('.fnref').forEach((r) => { if (r.closest('.note-src,.hf-src,.sheets')) return; r.textContent = r.dataset.kind === 'en' ? roman(++en) : String(++fn); });
}
function cleanupNotes() {
  const used = new Set(Array.from(ed.root!.querySelectorAll<HTMLElement>('.fnref')).filter((r) => !r.closest('.note-src')).map((r) => r.dataset.fn));
  ed.root!.querySelectorAll<HTMLElement>(':scope > .note-src').forEach((n) => { if (!used.has(n.dataset.fn)) n.remove(); });
}
export function pageOfElement(el: Element): { num: number; label: string; idx: number } | null {
  if (!ed.layout) return null; const top = el.getBoundingClientRect().top; let best = -1;
  ed.layout.pages.forEach((p, i) => { if (p.el && p.el.getBoundingClientRect().top <= top + 2) best = i; });
  if (best < 0) best = 0; const p = ed.layout.pages[best]; return p ? { num: p.num, label: p.label, idx: best } : null;
}
export function updateCurrentPage() {
  const r = selRange(); const st = getState(); let page = st.stats.page;
  if (r) { const el = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as Element; const p = el && pageOfElement(el); if (p) page = p.idx + 1; }
  if (page !== st.stats.page) setState({ stats: { ...st.stats, page } });
}
export function countText(el: Element): { words: number; chars: number; nosp: number } {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('.sheets,.hf-src,.note-src,del.rev,.pgsp,.obj') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let words = 0, chars = 0, nosp = 0, n: Node | null; let prevSpace = true;
  while ((n = w.nextNode())) { const t = (n.nodeValue || '').replace(/[\u200b\u00a0]/g, (c) => (c === '\u00a0' ? ' ' : '')); for (let i = 0; i < t.length; i++) { const ch = t[i]; const sp = /\s/.test(ch); chars++; if (!sp) { nosp++; if (prevSpace) words++; } prevSpace = sp; } prevSpace = true; }
  return { words, chars, nosp };
}
export function updateStats() {
  if (!ed.root) return; const c = countText(ed.root); const paras = ed.root.querySelectorAll('.sec p,.sec li').length;
  const r = selRange(); let selWords = 0; if (r && !r.collapsed) { const d = document.createElement('div'); d.appendChild(r.cloneContents()); selWords = countText(d).words; }
  setState((s) => ({ stats: { ...s.stats, words: c.words, chars: c.chars, charsNoSp: c.nosp, paras, selWords } }));
}
export function scheduleFmt() { cancelAnimationFrame(fmtRaf); fmtRaf = requestAnimationFrame(refreshFmt); }
const cs = (e: Element) => getComputedStyle(e);
function decoUp(e: Element | null, what: string): boolean { while (e && e !== ed.root) { const s = cs(e); if (s.textDecorationLine.includes(what)) return true; if ((e as HTMLElement).matches?.(BLOCKQ)) break; e = e.parentElement; } return false; }
function bgUp(e: Element | null): string { while (e && e !== ed.root) { const b = cs(e).backgroundColor; if (b && b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return b; if ((e as HTMLElement).matches?.(BLOCKQ)) break; e = e.parentElement; } return ''; }
function tri(v: boolean[]): 0 | 1 | 2 { if (!v.length) return 0; const n = v.filter(Boolean).length; return n === 0 ? 0 : n === v.length ? 1 : 2; }
export function refreshFmt() {
  const r = selRange(); const st = getState();
  if (!r) { if (st.editorFocused) setState({ editorFocused: false }); return; }
  ed.lastRange = r.cloneRange();
  let els: Element[]; if (r.collapsed) els = [(r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as Element]; else { els = []; const w = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode! : r.commonAncestorContainer, NodeFilter.SHOW_TEXT); let n: Node | null, c = 0; if (r.commonAncestorContainer.nodeType === 3) els.push(r.commonAncestorContainer.parentElement!); else while ((n = w.nextNode()) && c < 400) { const t = n as Text; if (t.length && r.intersectsNode(t) && !(t === r.endContainer && r.endOffset === 0) && !(t === r.startContainer && r.startOffset === t.length) && !t.parentElement?.closest(SKIPTXT)) { els.push(t.parentElement!); c++; } } if (!els.length) els = [(r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as Element]; }
  const f: FmtState = emptyFmt();
  f.b = tri(els.map((e) => parseInt(cs(e).fontWeight) >= 600)); f.i = tri(els.map((e) => cs(e).fontStyle === 'italic'));
  f.u = tri(els.map((e) => decoUp(e, 'underline'))); f.strike = tri(els.map((e) => decoUp(e, 'line-through')));
  f.sub = tri(els.map((e) => cs(e).verticalAlign === 'sub')); f.sup = tri(els.map((e) => cs(e).verticalAlign === 'super'));
  const fonts = new Set(els.map((e) => cs(e).fontFamily.split(',')[0].replace(/["']/g, '').trim())); f.font = fonts.size === 1 ? [...fonts][0] : '';
  const sizes = new Set(els.map((e) => Math.round(parseFloat(cs(e).fontSize) * 0.75 * 2) / 2)); f.size = sizes.size === 1 ? String([...sizes][0]) : '';
  const colors = new Set(els.map((e) => cs(e).color)); f.color = colors.size === 1 ? [...colors][0] : ''; f.hl = bgUp(els[0]);
  const blk = blockOf(r.startContainer); const bEl = blk && blk.matches('td,th') ? blk : blk;
  if (bEl) { const s = cs(bEl); f.align = ({ start: 'left', end: 'right', '-webkit-center': 'center' } as Record<string, string>)[s.textAlign] || s.textAlign; f.style = bEl.dataset.style || (bEl.tagName.match(/^H(\d)/) ? 'Heading' + bEl.tagName[1] : 'Normal'); f.list = bEl.closest('ol') ? 'ol' : bEl.closest('ul') ? 'ul' : ''; f.left = parseFloat(s.marginLeft) || 0; f.right = parseFloat(s.marginRight) || 0; f.first = parseFloat(s.textIndent) || 0; f.before = Math.round(parseFloat(s.marginTop) * 0.75) || 0; f.after = Math.round(parseFloat(s.marginBottom) * 0.75) || 0; const lh = parseFloat(s.lineHeight), fs = parseFloat(s.fontSize); f.line = isNaN(lh) ? '1' : String(Math.round((lh / fs) * 100) / 100); }
  f.inTable = !!(r.startContainer.nodeType === 1 ? (r.startContainer as Element) : r.startContainer.parentElement)?.closest('td,th'); f.inHF = !!(r.startContainer.nodeType === 1 ? (r.startContainer as Element) : r.startContainer.parentElement)?.closest('.hf');
  f.obj = ed.selObj?.dataset.obj || ''; f.collapsed = r.collapsed; f.hasSel = !r.collapsed; f.lang = (r.startContainer.nodeType === 1 ? (r.startContainer as Element) : r.startContainer.parentElement)?.closest('[lang]')?.getAttribute('lang') || getState().props.lang;
  const prev = st.fmt; if (JSON.stringify(prev) !== JSON.stringify(f) || !st.editorFocused) setState({ fmt: f, editorFocused: true });
  updateCurrentPage();
}
export function selectObject(el: HTMLElement | null) {
  ed.root?.querySelectorAll('.sel-obj').forEach((e) => e.classList.remove('sel-obj'));
  ed.selObj = el; if (el) el.classList.add('sel-obj'); setState({ selObj: el?.dataset.obj || '' }); scheduleFmt();
}
function nextStyleAfterEnter() {
  const r = selRange(); if (!r) return; const b = blockOf(r.startContainer); if (!b) return; const prev = b.previousElementSibling as HTMLElement | null; if (!prev || !prev.dataset.style) return;
  const def = getState().styles.find((s) => s.id === prev.dataset.style); if (def?.next && def.next !== def.id && b.dataset.style === prev.dataset.style && !prev.matches('li')) { b.dataset.style = def.next; ['text-align', 'margin-left', 'margin-top', 'margin-bottom'].forEach((p) => b.style.removeProperty(p)); }
}
function fixFontSizes() {
  ed.root?.querySelectorAll<HTMLElement>('span[style*="xxx-large"]').forEach((s) => { s.style.fontSize = (pendingSize || 11) + 'pt'; });
}
let pendingSize = 0;
function sectionGuard(e: InputEvent): boolean {
  const r = selRange(); if (!r) return false;
  if (!/^delete/.test(e.inputType)) return false;
  const secA = secOf(r.startContainer), secB = secOf(r.endContainer);
  if (secA && secB && secA !== secB && !r.collapsed) { e.preventDefault(); pushUndo(); deleteAcrossSections(r); commit(); return true; }
  if (r.collapsed) {
    const b = blockOf(r.startContainer); const sec = secA; if (!b || !sec) return false;
    const first = Array.from(sec.children).find((c) => !c.matches('.sheets,.hf-src,.pgbreak')); const last = [...Array.from(sec.children)].reverse().find((c) => !c.matches('.sheets,.hf-src,.pgbreak'));
    const atStart = r.startOffset === 0 && (b === first || b.parentElement === first || first?.contains(b)) && isAtBlockStart(r, b); const atEnd = (b === last || last?.contains(b)) && isAtBlockEnd(r, b);
    const prevSec = sec.previousElementSibling?.matches('.sec'); const nextSec = sec.nextElementSibling?.matches('.sec');
    if (/Backward/.test(e.inputType) && atStart && prevSec && first?.contains(b)) { e.preventDefault(); toast('Это начало раздела. Чтобы объединить разделы, используйте Layout → Breaks → Remove Section Break', 'info'); return true; }
    if (/Forward/.test(e.inputType) && atEnd && nextSec) { e.preventDefault(); toast('Это конец раздела. Чтобы объединить разделы, используйте Layout → Breaks → Remove Section Break', 'info'); return true; }
  }
  return false;
}
function isAtBlockStart(r: Range, b: Element) { const pr = document.createRange(); pr.selectNodeContents(b); pr.setEnd(r.startContainer, r.startOffset); return pr.toString().replace(/\u200b/g, '') === '' && !pr.cloneContents().querySelector('.obj,img'); }
function isAtBlockEnd(r: Range, b: Element) { const pr = document.createRange(); pr.selectNodeContents(b); pr.setStart(r.endContainer, r.endOffset); return pr.toString().replace(/\u200b/g, '') === '' && !pr.cloneContents().querySelector('.obj,img'); }
export function deleteAcrossSections(r: Range) {
  const a = secOf(r.startContainer)!, b = secOf(r.endContainer)!;
  const r1 = document.createRange(); r1.setStart(r.startContainer, r.startOffset); r1.setEnd(a, a.childNodes.length); r1.deleteContents();
  const r2 = document.createRange(); const firstB = Array.from(b.children).find((c) => !c.matches('.sheets,.hf-src,.pgbreak')); r2.setStart(b, Array.from(b.childNodes).indexOf(firstB as ChildNode)); r2.setEnd(r.endContainer, r.endOffset); r2.deleteContents();
  let s: Element | null = a.nextElementSibling; while (s && s !== b) { const n = s.nextElementSibling; s.remove(); s = n; }
  [a, b].forEach((x) => { if (!Array.from(x.children).some((c) => c.matches('p,ul,ol,table,div:not(.sheets):not(.hf-src)'))) x.insertAdjacentHTML('beforeend', '<p data-style="Normal"><br></p>'); });
  const first = a.querySelector('p'); if (first) setCaret(first, 0);
}
export function selectAll() {
  const root = ed.root!; const secs = root.querySelectorAll('.sec'); if (!secs.length) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(SKIPTXT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let first: Text | null = null, last: Text | null = null, n: Node | null; while ((n = w.nextNode())) { if (!first) first = n as Text; last = n as Text; }
  const r = document.createRange(); if (first && last) { r.setStart(first, 0); r.setEnd(last, last.length); } else r.selectNodeContents(root); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); ed.lastRange = r.cloneRange();
}

// ---------- clipboard ----------
const ALLOWED = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'SUB', 'SUP', 'SPAN', 'A', 'UL', 'OL', 'LI', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'IMG', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'COLGROUP', 'COL']);
export function sanitizeHtml(html: string, mode: 'source' | 'merge'): string {
  const doc = new DOMParser().parseFromString(html.replace(/<!--(.|\n)*?-->/g, ''), 'text/html');
  const walk = (n: Element) => {
    for (const c of Array.from(n.children)) {
      if (!ALLOWED.has(c.tagName)) { if (['SCRIPT', 'STYLE', 'META', 'LINK', 'TITLE', 'HEAD', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'SVG'].includes(c.tagName)) { c.remove(); continue; } walk(c); c.replaceWith(...Array.from(c.childNodes)); continue; }
      const el = c as HTMLElement; const keepStyle: string[] = [];
      const st = el.style;
      if (mode === 'source') { ['font-weight', 'font-style', 'text-decoration-line', 'text-decoration', 'color', 'background-color', 'font-size', 'font-family', 'vertical-align', 'text-align', 'text-transform'].forEach((p) => { const v = st.getPropertyValue(p); if (v && v !== 'initial') keepStyle.push(`${p}:${v}`); }); }
      else ['font-weight', 'font-style', 'text-decoration-line', 'vertical-align', 'text-align'].forEach((p) => { const v = st.getPropertyValue(p); if (v) keepStyle.push(`${p}:${v}`); });
      const href = el.getAttribute('href'); const src = el.getAttribute('src'); const cspan = el.getAttribute('colspan'), rspan = el.getAttribute('rowspan');
      for (const a of Array.from(el.attributes)) el.removeAttribute(a.name);
      if (keepStyle.length && !(el.tagName === 'P' && false)) el.setAttribute('style', keepStyle.join(';'));
      if (el.tagName === 'A' && href && /^(https?:|mailto:|#)/i.test(href)) el.setAttribute('href', href); else if (el.tagName === 'A') { el.replaceWith(...Array.from(el.childNodes)); continue; }
      if (el.tagName === 'IMG') { if (src && /^data:image\//.test(src)) el.setAttribute('src', src); else { el.remove(); continue; } }
      if (cspan) el.setAttribute('colspan', cspan); if (rspan) el.setAttribute('rowspan', rspan);
      if (/^H[1-6]$/.test(el.tagName)) { const p = document.createElement('p'); p.dataset.style = 'Heading' + el.tagName[1]; p.innerHTML = el.innerHTML; el.replaceWith(p); continue; }
      if (el.tagName === 'DIV') { const p = document.createElement('p'); p.dataset.style = 'Normal'; p.innerHTML = el.innerHTML; el.replaceWith(p); }
      walk(el);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
export function pasteText(text: string) {
  tx(() => { const lines = text.replace(/\r/g, '').split('\n'); lines.forEach((l, i) => { if (i) document.execCommand('insertParagraph'); if (l) document.execCommand('insertText', false, l); }); });
}
export function pasteHtml(html: string, mode: 'source' | 'merge') { tx(() => { document.execCommand('insertHTML', false, sanitizeHtml(html, mode)); }); }
export async function pasteFromClipboard(mode: 'source' | 'merge' | 'text') {
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      if (mode !== 'text' && it.types.includes('text/html')) { const h = await (await it.getType('text/html')).text(); pasteHtml(h, mode); return; }
      const img = it.types.find((t) => t.startsWith('image/')); if (img && mode !== 'text') { const b = await it.getType(img); const { insertImageFile } = await import('./ops'); insertImageFile(new File([b], 'clipboard.png', { type: img })); return; }
      if (it.types.includes('text/plain')) { pasteText(await (await it.getType('text/plain')).text()); return; }
    }
  } catch {
    try { pasteText(await navigator.clipboard.readText()); } catch { toast('Браузер запретил чтение буфера обмена. Используйте Ctrl+V.', 'err'); }
  }
}
export async function copySelection(cut: boolean) {
  focusEditor(); const r = selRange(); if (!r || r.collapsed) { toast('Нечего копировать: ничего не выделено', 'info'); return; }
  const d = document.createElement('div'); d.appendChild(r.cloneContents());
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([d.innerHTML], { type: 'text/html' }), 'text/plain': new Blob([r.toString()], { type: 'text/plain' }) })]); } catch { try { document.execCommand('copy'); } catch { toast('Не удалось скопировать в буфер обмена', 'err'); return; } }
  if (cut) tx(() => { document.execCommand('delete'); });
}

// ---------- mount ----------
export function mount(root: HTMLElement) {
  ed.root = root;
  const onBefore = (e: Event) => {
    const ie = e as InputEvent; const st = getState();
    if (ed.root?.dataset.noedit === '1') { e.preventDefault(); return; }
    if (ie.inputType === 'historyUndo') { e.preventDefault(); doUndo(); return; }
    if (ie.inputType === 'historyRedo') { e.preventDefault(); doRedo(); return; }
    if (st.protect === 'readonly' || st.view === 'read') { e.preventDefault(); if (st.view === 'read') toast('Режим чтения: переключитесь на Print Layout для редактирования', 'info'); else toast('Документ защищён от редактирования', 'err'); return; }
    const hf = (ie.target as HTMLElement | null)?.closest?.('.hf'); const inHf = !!hf;
    if (!st.hfMode && inHf) { e.preventDefault(); return; }
    if (sectionGuard(ie)) return;
    pushUndo(ie.inputType === 'insertText' || ie.inputType === 'insertCompositionText' ? 'type' : /^delete(Content|Word)Backward/.test(ie.inputType) ? 'bksp' : '');
    if (!inHf) handleTrackedBeforeInput(ie);
  };
  const onInput = (e: Event) => {
    const ie = e as InputEvent; const t = e.target as HTMLElement;
    fixFontSizes();
    if (ie.inputType === 'insertParagraph') { nextStyleAfterEnter(); ed.root!.querySelectorAll('.pbp').forEach((p) => { if (!p.querySelector('.pbk')) p.classList.remove('pbp'); }); }
    const hf = t.closest?.('.hf') as HTMLElement | null;
    if (hf) { const sec = secOf(hf.closest('.sheet')?.parentElement?.parentElement as Node)!; if (sec) { let src = sec.querySelector(`:scope > .hf-src[data-hf="${hf.dataset.key}"]`); if (!src) { src = document.createElement('div'); src.className = 'hf-src'; (src as HTMLElement).dataset.hf = hf.dataset.key!; (src as HTMLElement).hidden = true; (src as HTMLElement).contentEditable = 'false'; sec.insertBefore(src, sec.querySelector('.sheets')?.nextSibling || sec.firstChild); } src.innerHTML = hf.innerHTML; } }
    markDirty(); if (!hf) schedule(); else { scheduleFmt(); relayout(); }
  };
  root.addEventListener('beforeinput', onBefore); root.addEventListener('input', onInput);
  root.addEventListener('compositionend', () => schedule());
  root.addEventListener('paste', (e) => {
    const cd = e.clipboardData; if (!cd) return; e.preventDefault();
    const st = getState(); if (st.protect === 'readonly') return;
    const files = Array.from(cd.files).filter((f) => f.type.startsWith('image/')); if (files.length) { import('./ops').then((m) => m.insertImageFile(files[0])); return; }
    const html = cd.getData('text/html'); const text = cd.getData('text/plain');
    if (html && st.settings.pasteDefault !== 'text' && !st.track) pasteHtml(html, st.settings.pasteDefault === 'merge' ? 'merge' : 'source'); else if (text) { if (st.track) { const r = selRange(); if (r && !r.collapsed) { /* replace selection tracked */ } } pasteText(text); } else toast('Формат содержимого буфера не поддерживается', 'info');
  });
  root.addEventListener('drop', () => { pushUndo(); setTimeout(() => commit(), 0); });
  root.addEventListener('keydown', onKey);
  document.addEventListener('selectionchange', () => { const r = selRange(); if (r) ed.lastRange = r.cloneRange(); scheduleFmt(); });
  root.addEventListener('mousedown', (e) => {
    const t = e.target as HTMLElement; const o = t.closest?.('.obj') as HTMLElement | null;
    if (o && !o.closest('.hf')) { selectObject(o); } else if (ed.selObj) selectObject(null);
    const st = getState(); if (st.painter && !o) setTimeout(() => applyPainter(), 0);
  });
  root.addEventListener('dblclick', (e) => {
    const t = e.target as HTMLElement; const o = t.closest?.('.obj') as HTMLElement | null;
    if (o) { const k = o.dataset.obj; if (k === 'eq') setState({ dialog: { id: 'equation', props: { edit: true } } }); else if (k === 'chart') setState({ dialog: { id: 'chartdata' } }); else if (k === 'shape') setState({ dialog: { id: 'shapetext' } }); else if (k === 'smartart') setState({ dialog: { id: 'smartart' } }); else if (k === 'wordart') setState({ dialog: { id: 'wordart' } }); else if (k === 'image') setState({ dialog: { id: 'imagelayout' } }); return; }
    const hf = t.closest?.('.hf'); if (!hf && t.closest('.sec') && !t.closest('p,li,td,th')) { const sec = secOf(t); const rect = sec?.getBoundingClientRect(); if (rect && sec) { const y = e.clientY - rect.top; const p = readSec(sec); const z = getState().zoom / 100; const inPage = (y / z) % (p.h + getState().settings.pageGap); if (inPage < p.mt || inPage > p.h - p.mb) setState({ hfMode: true, hfSec: p.id }); } }
  });
  root.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null; if (a && (e.ctrlKey || getState().view === 'read')) { const h = a.getAttribute('href') || ''; if (h.startsWith('#')) goToBookmark(h.slice(1)); else window.open(h, '_blank', 'noopener'); } });
  root.addEventListener('contextmenu', (e) => { e.preventDefault(); const st = getState(); setState({ menu: { id: 'context', x: e.clientX, y: e.clientY, items: [] }, fmt: st.fmt }); });
  root.addEventListener('focus', () => scheduleFmt());
}
export function goToBookmark(name: string) {
  const el = ed.root?.querySelector<HTMLElement>(`.bm[data-bm="${CSS.escape(name)}"]`); if (!el) { toast('Закладка не найдена: ' + name, 'err'); return false; }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' }); const r = document.createRange(); r.selectNodeContents(el); r.collapse(true); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); return true;
}
export function applyPainter() {
  const st = getState(); if (!ed.paintFmt) return; const r = selRange(); if (!r || r.collapsed) return;
  tx(() => { const rr = r.cloneRange(); styleText(textNodesIn(rr), ed.paintFmt!.rp); selectedBlocks().forEach((b) => { Object.entries(ed.paintFmt!.para).forEach(([k, v]) => b.style.setProperty(k, v)); b.dataset.style = ed.paintFmt!.style; }); });
  if (st.painter === 'once') { setState({ painter: null }); ed.paintFmt = null; document.body.classList.remove('painter'); }
}
export function startPainter(mode: 'once' | 'multi') {
  const r = selRange() || currentRange(); if (!r) return; const el = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as HTMLElement; const s = cs(el); const b = blockOf(r.startContainer);
  const rp: Record<string, string> = { 'font-family': s.fontFamily, 'font-size': s.fontSize, 'font-weight': s.fontWeight, 'font-style': s.fontStyle, color: s.color };
  if (decoUp(el, 'underline')) rp['text-decoration-line'] = 'underline'; if (decoUp(el, 'line-through')) rp['text-decoration-line'] = 'line-through';
  const hl = bgUp(el); if (hl) rp['background-color'] = hl;
  const para: Record<string, string> = {}; if (b) { ['text-align', 'margin-left', 'margin-right', 'text-indent', 'margin-top', 'margin-bottom', 'line-height'].forEach((p) => { if (b.style.getPropertyValue(p)) para[p] = b.style.getPropertyValue(p); }); }
  ed.paintFmt = { rp, para, style: b?.dataset.style || 'Normal' }; setState({ painter: mode }); document.body.classList.add('painter');
}
export function stopPainter() { ed.paintFmt = null; setState({ painter: null }); document.body.classList.remove('painter'); }

export const SHORTCUTS: Record<string, string> = {
  'ctrl+b': 'bold', 'ctrl+i': 'italic', 'ctrl+u': 'underline', 'ctrl+=': 'subscript', 'ctrl+shift+=': 'superscript', 'ctrl+shift++': 'superscript', 'ctrl+l': 'alignLeft', 'ctrl+e': 'alignCenter', 'ctrl+r': 'alignRight', 'ctrl+j': 'alignJustify',
  'ctrl+z': 'undo', 'ctrl+y': 'redo', 'ctrl+shift+z': 'redo', 'ctrl+s': 'save', 'ctrl+shift+s': 'saveAs', 'ctrl+o': 'open', 'ctrl+n': 'new', 'ctrl+p': 'print', 'ctrl+f': 'find', 'ctrl+h': 'replace', 'ctrl+a': 'selectAll', 'ctrl+k': 'link', 'ctrl+enter': 'pageBreak',
  'ctrl+shift+>': 'fontGrow', 'ctrl+shift+<': 'fontShrink', 'ctrl+]': 'fontGrow', 'ctrl+[': 'fontShrink', 'ctrl+shift+c': 'copyFormat', 'ctrl+shift+v': 'pasteFormat', 'ctrl+alt+1': 'style:Heading1', 'ctrl+alt+2': 'style:Heading2', 'ctrl+alt+3': 'style:Heading3', 'ctrl+shift+n': 'style:Normal', 'ctrl+alt+f': 'insertFootnote', 'ctrl+alt+m': 'newComment', 'ctrl+shift+e': 'toggleTrack', 'ctrl+shift+8': 'toggleMarks', 'ctrl+d': 'fontDialog', 'ctrl+shift+l': 'bullets', 'f7': 'spelling', 'ctrl+shift+w': 'underlineWords', 'ctrl+m': 'indentMore', 'ctrl+shift+m': 'indentLess', 'ctrl+1': 'line1', 'ctrl+2': 'line2', 'ctrl+5': 'line15', 'ctrl+shift+a': 'allCaps', 'ctrl+f2': 'print', 'f12': 'saveAs', 'ctrl+w': 'close', 'ctrl+0': 'zoom100', 'ctrl+g': 'goto', 'ctrl+alt+i': 'print',
};
export let runCommandRef: (id: string, arg?: any) => void = () => {};
export function bindRunner(f: (id: string, arg?: any) => void) { runCommandRef = f; }
export function comboOf(e: KeyboardEvent): string { let k = e.key; if (k === ' ') k = 'space'; const parts: string[] = []; if (e.ctrlKey || e.metaKey) parts.push('ctrl'); if (e.altKey) parts.push('alt'); if (e.shiftKey && k.length > 1) parts.push('shift'); else if (e.shiftKey) parts.push('shift'); parts.push(k.length === 1 ? k.toLowerCase() : k.toLowerCase()); return parts.join('+'); }
function onKey(e: KeyboardEvent) {
  const st = getState(); const r = selRange();
  if (e.key === 'Escape') { if (st.painter) stopPainter(); if (ed.selObj) selectObject(null); if (st.hfMode) setState({ hfMode: false }); return; }
  if (e.key === 'Tab' && r) {
    const cell = (r.startContainer.nodeType === 1 ? r.startContainer as Element : r.startContainer.parentElement)?.closest('td,th') as HTMLTableCellElement | null;
    if (cell && !cell.querySelector('li')) { e.preventDefault(); import('./ops').then((m) => m.tabInTable(cell, e.shiftKey)); return; }
    const b = blockOf(r.startContainer); if (b?.closest('li')) { e.preventDefault(); changeIndent(e.shiftKey ? -1 : 1); return; }
    if (!e.shiftKey && st.protect !== 'readonly') { e.preventDefault(); document.execCommand('insertText', false, '\t'); return; }
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.selObj && (!r || r.collapsed)) { e.preventDefault(); tx(() => { ed.selObj!.remove(); selectObject(null); }); return; }
  if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey) { /* native <br> */ }
  const combo = comboOf(e); const cmd = SHORTCUTS[combo];
  if (cmd) {
    if (cmd === 'selectAll') { e.preventDefault(); selectAll(); return; }
    if (['undo', 'redo'].includes(cmd) || /^(bold|italic|underline|subscript|superscript|align|save|open|new|print|find|replace|link|pageBreak|font|copyFormat|pasteFormat|style:|insertFootnote|newComment|toggle|bullets|indent|line|allCaps|zoom|goto|close|spelling|fontDialog)/.test(cmd)) { e.preventDefault(); runCommandRef(cmd); return; }
  }
  if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1) pendingSize = parseFloat(getState().fmt.size) || 11;
}
export function setStyleSheet(styles: import('../model/types').StyleDef[]) {
  let el = document.getElementById('aw-styles') as HTMLStyleElement | null; if (!el) { el = document.createElement('style'); el.id = 'aw-styles'; document.head.appendChild(el); }
  el.textContent = styleSheet(styles);
}
export function scrollToPage(i: number) { const p = ed.layout?.pages[i]; p?.el?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
export function setPendingSize(n: number) { pendingSize = n; }

export function applyTableLook(t: HTMLElement) {
  const [kind, w, c] = (t.dataset.bd || 'all|1|#000000').split('|'); t.style.setProperty('--b', kind === 'none' ? '0 solid transparent' : `${w || 1}px solid ${c || '#000'}`);
  t.style.setProperty('--cp', (t.dataset.cp || 7) + 'px');
}
