import { useEffect, useRef, useState } from 'react';
import { getState, setState, toast, updateSettings, useStore } from '../app/store';
import { cmdState, registry, runCommand, searchCommands } from '../app/commands';
import * as E from '../app/editor';
import * as O from '../app/ops';
import { ed } from '../app/editor';
import { readSec } from '../model/domModel';
import { Btn, Icon, Menu, MenuHost, Popup, useTip } from './kit';
import type { MI } from './kit';
import { switchDocTo } from '../app/docBridge';
import { esc } from '../model/types';

// ================= Title bar =================
const QAT_ALL: { id: string; icon: string }[] = [{ id: 'new', icon: 'new' }, { id: 'open', icon: 'open' }, { id: 'save', icon: 'save' }, { id: 'undo', icon: 'undo' }, { id: 'redo', icon: 'redo' }, { id: 'print', icon: 'print' }];
function QatBtn({ id, icon }: { id: string; icon: string }) {
  useStore((s) => `${s.canUndo}${s.canRedo}${s.doc.dirty}`); const c = registry[id]; const st = cmdState(id); const tip = useTip(c.title, c.desc, c.key);
  return <button className="qbtn" aria-label={c.title} disabled={!st.enabled} {...tip} onMouseDown={(e) => { e.preventDefault(); tip.onMouseDown(); }} onClick={() => runCommand(id)}><Icon n={icon} /></button>;
}
export function TitleBar() {
  const doc = useStore((s) => s.doc); const docs = useStore((s) => s.docs); const qat = useStore((s) => s.settings.qat); const author = useStore((s) => s.settings.author); const cp = useStore((s) => s.commentsPane); const dark = useStore((s) => s.settings.theme);
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0); const [open, setOpen] = useState<DOMRect | null>(null); const [menu, setMenu] = useState<DOMRect | null>(null); const [dm, setDm] = useState<DOMRect | null>(null); const inp = useRef<HTMLInputElement>(null);
  const res = searchCommands(q);
  const status = doc.saving ? 'Сохранение…' : doc.error ? 'Ошибка сохранения' : doc.dirty ? 'Не сохранено' : doc.savedAt ? 'Сохранено' : doc.handle || doc.origParts ? 'Открыт' : 'Новый документ';
  const run = (id: string) => { setQ(''); setOpen(null); runCommand(id); };
  const ok = !doc.dirty && !!doc.savedAt && !doc.error;
  return <div className="titlebar" role="banner">
    <svg width="24" height="24" viewBox="0 0 24 24" aria-label="AuraWord" style={{ margin: '0 6px 0 4px', flex: 'none' }}><rect x="2" y="3" width="20" height="18" rx="3" fill="#185ABD" /><path d="M6 8l2.2 8 2.3-6 2.3 6L15 8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /><rect x="16.5" y="8" width="3" height="1.6" rx=".8" fill="#9CC3FF" /><rect x="16.5" y="12" width="3" height="1.6" rx=".8" fill="#9CC3FF" /></svg>
    {QAT_ALL.filter((q2) => qat.includes(q2.id)).map((q2) => <QatBtn key={q2.id} {...q2} />)}
    <button className="qbtn" aria-label="Customize Quick Access Toolbar" title="Customize Quick Access Toolbar" onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}><Icon n="down" size={12} /></button>
    {menu ? <MenuHost anchor={menu} onClose={() => setMenu(null)} items={[{ head: 'Customize Quick Access Toolbar' }, ...QAT_ALL.map((x): MI => ({ label: registry[x.id].title, icon: x.icon, checked: qat.includes(x.id), run: () => updateSettings({ qat: qat.includes(x.id) ? qat.filter((y) => y !== x.id) : QAT_ALL.map((z) => z.id).filter((z) => z === x.id || qat.includes(z)) }) })), { sep: true }, { label: 'More Commands…', cmd: 'customizeQat' }]} /> : null}
    <button className="sbtn" style={{ marginLeft: 12, height: 28, fontSize: 13 }} aria-label="Открытые документы" onClick={(e) => setDm(e.currentTarget.getBoundingClientRect())}>
      <b style={{ fontWeight: 600, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.name}{doc.dirty ? ' *' : ''}</b><span style={{ color: ok ? 'var(--success)' : doc.error ? 'var(--error)' : 'var(--text2)', marginLeft: 6 }}>— {status}</span>{docs.length ? <Icon n="down" size={12} /> : null}</button>
    {dm ? <MenuHost anchor={dm} onClose={() => setDm(null)} items={[{ label: doc.name + ' (текущий)', disabled: true }, ...docs.map((d): MI => ({ label: d.meta.name + (d.meta.dirty ? ' *' : ''), run: () => switchDocTo(d.meta.id) })), { sep: true }, { label: 'New', cmd: 'new' }, { label: 'Open…', cmd: 'open' }]} /> : null}
    <span style={{ flex: 1 }} />
    <div className="tsearch" style={{ position: 'relative' }} role="search"><Icon n="search" size={15} />
      <input ref={inp} aria-label="Search commands" placeholder="Поиск команд (Alt+Q)" value={q} onChange={(e) => { setQ(e.target.value); setSel(0); setOpen(inp.current!.getBoundingClientRect()); }} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => Math.min(res.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => Math.max(0, x - 1)); } if (e.key === 'Enter' && res[sel]) run(res[sel].id); if (e.key === 'Escape') { setQ(''); setOpen(null); ed.root?.focus(); } }} />
      {open && q ? <Popup anchor={open} onClose={() => setOpen(null)} width={440}>{res.length ? res.map((c, i) => { const st = cmdState(c.id); return <button key={c.id} className={'mi' + (i === sel ? ' on' : '')} style={{ height: 'auto', padding: '5px 8px', alignItems: 'flex-start' }} disabled={!st.enabled && c.status === 'unsupported'} onClick={() => run(c.id)}><span className="ic" style={{ marginTop: 2 }}><Icon n="search" size={14} /></span><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>{c.title}{c.status === 'unsupported' ? ' (недоступно)' : ''}</b><span style={{ color: 'var(--text2)', fontSize: 11.5 }}>{c.cat} — {c.desc}</span></span>{c.key ? <span className="sc">{c.key}</span> : null}</button>; }) : <div className="mhead">Ничего не найдено</div>}</Popup> : null}</div>
    <span style={{ flex: 1 }} />
    <button className={'pillbtn'} style={cp ? { background: 'var(--selected)' } : undefined} onClick={() => runCommand('showComments')} aria-label="Comments"><Icon n="cmts" size={15} />Comments</button>
    <button className="pillbtn" onClick={() => runCommand('share')} aria-label="Share"><Icon n="share" size={15} />Share</button>
    <button className="qbtn" aria-label="Переключить тему" title="Светлая/тёмная тема" onClick={() => runCommand('toggleTheme')}><Icon n={dark === 'dark' ? 'sun' : 'moon'} /></button>
    <button className="qbtn" style={{ width: 32, height: 32, borderRadius: 16, background: 'var(--accent)', color: '#fff', fontSize: 12, fontWeight: 600 }} aria-label={`Профиль: ${author}`} title={author} onClick={() => runCommand('account')}>{(author || 'A').slice(0, 2).toUpperCase()}</button>
  </div>;
}

// ================= Status bar =================
export function StatusBar() {
  const st = useStore((s) => s.stats); const z = useStore((s) => s.zoom); const view = useStore((s) => s.view); const lang = useStore((s) => s.fmt.lang); const track = useStore((s) => s.track); const sp = useStore((s) => s.tick);
  const a11y = (() => { void sp; const imgs = Array.from(ed.root?.querySelectorAll<HTMLElement>('.imgbox img') || []).filter((i) => !i.getAttribute('alt')); return imgs.length; })();
  return <div className="statusbar" role="status">
    <button className="sbtn" onClick={() => runCommand('goto')} aria-label="Страница">Страница {st.page} из {st.pages}</button>
    <button className="sbtn" onClick={() => runCommand('wordCount')}>{st.selWords ? `${st.selWords} из ${st.words} слов` : `${st.words} слов`}</button>
    <button className="sbtn" onClick={() => runCommand('setLanguage')}><Icon n="lang" size={13} />{lang}</button>
    <button className="sbtn" onClick={() => runCommand('spelling')} title="Проверка орфографии (словарь браузера)"><Icon n="spell" size={13} />{ed.root?.spellcheck ? 'Орфография: вкл' : 'Орфография: выкл'}</button>
    <button className="sbtn" onClick={() => setState({ dialog: { id: 'accessibility' } })}><Icon n="alt" size={13} />{a11y ? `Доступность: проверьте (${a11y})` : 'Доступность: всё в порядке'}</button>
    {track ? <span className="sbtn" style={{ color: 'var(--accent)' }}><Icon n="track" size={13} />Исправления: вкл</span> : null}
    <span style={{ flex: 1 }} />
    <button className={'sbtn' + (view === 'read' ? ' on' : '')} aria-label="Read Mode" title="Read Mode" onClick={() => runCommand('viewRead')}><Icon n="readmode" size={14} /></button>
    <button className={'sbtn' + (view === 'print' ? ' on' : '')} aria-label="Print Layout" title="Print Layout" onClick={() => runCommand('viewPrint')}><Icon n="printlayout" size={14} /></button>
    <button className={'sbtn' + (view === 'web' ? ' on' : '')} aria-label="Web Layout" title="Web Layout" onClick={() => runCommand('viewWeb')}><Icon n="web" size={14} /></button>
    <button className="sbtn" aria-label="Zoom Out" onClick={() => runCommand('zoomOut')}><Icon n="minus" size={14} /></button>
    <input type="range" min={10} max={300} value={z} aria-label="Zoom" onChange={(e) => runCommand('zoom', +e.target.value)} style={{ width: 120 }} />
    <button className="sbtn" aria-label="Zoom In" onClick={() => runCommand('zoomIn')}><Icon n="plus" size={14} /></button>
    <button className="sbtn" style={{ width: 46, justifyContent: 'center' }} onClick={() => runCommand('zoomDialog')} aria-label="Zoom percentage">{z}%</button>
  </div>;
}

// ================= Rulers =================
const CM = 96 / 2.54;
export function Ruler() {
  const z = useStore((s) => s.zoom) / 100; const fmt = useStore((s) => s.fmt); useStore((s) => s.tick); const [, f] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const sc = document.getElementById('scroller'); const h = () => f((x) => x + 1); sc?.addEventListener('scroll', h); window.addEventListener('resize', h); return () => { sc?.removeEventListener('scroll', h); window.removeEventListener('resize', h); }; }, []);
  const sec = E.currentSec(); const p = sec ? readSec(sec) : null; const r = E.ed.root?.getBoundingClientRect(); const sheet = sec?.querySelector<HTMLElement>('.sheet'); const sr = sheet?.getBoundingClientRect(); const br = box.current?.getBoundingClientRect();
  if (!p) return <div className="ruler-h" ref={box} />;
  const x0 = sr && br ? sr.left - br.left : (r ? r.left : 0);
  const ticks: React.ReactElement[] = []; const cmCount = Math.floor(p.w / CM);
  for (let i = 0; i <= cmCount * 2; i++) { const x = (i * CM) / 2; const major = i % 2 === 0; ticks.push(<div key={i} style={{ position: 'absolute', left: x0 + x * z, bottom: 3, width: 1, height: major ? 7 : 4, background: '#888' }}>{major && i ? <span style={{ position: 'absolute', top: -13, left: -4, fontSize: 9, color: 'var(--text2)' }}>{i / 2}</span> : null}</div>); }
  const drag = (kind: 'first' | 'hang' | 'right', e: React.PointerEvent) => {
    e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); E.pushUndo(); const startX = e.clientX; const f0 = { left: fmt.left, first: fmt.first, right: fmt.right };
    const mv = (ev: PointerEvent) => { const d = (ev.clientX - startX) / z; const bl = E.selectedBlocks(); bl.forEach((b) => { if (kind === 'first') b.style.textIndent = Math.round(Math.max(-f0.left, f0.first + d)) + 'px'; else if (kind === 'hang') { const nl = Math.max(0, Math.round(f0.left + d)); b.style.marginLeft = nl + 'px'; b.style.textIndent = f0.first - (nl - f0.left) + 'px'; } else b.style.marginRight = Math.max(0, Math.round(f0.right - d)) + 'px'; }); E.scheduleFmt(); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); E.commit(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const L = p.ml + fmt.left, FI = p.ml + fmt.left + fmt.first, R = p.w - p.mr - fmt.right;
  const mk = (x: number, top: boolean, kind: 'first' | 'hang' | 'right', label: string) => <div role="slider" aria-label={label} tabIndex={0} onPointerDown={(e) => drag(kind, e)} title={label} style={{ position: 'absolute', left: x0 + x * z - 5, top: top ? 1 : 11, width: 10, height: 10, cursor: 'ew-resize', clipPath: top ? 'polygon(0 0,100% 0,50% 100%)' : 'polygon(50% 0,100% 100%,0 100%)', background: 'var(--accent)' }} />;
  return <div className="ruler-h" ref={box} aria-label="Horizontal ruler">
    <div style={{ position: 'absolute', left: x0, top: 4, width: p.w * z, height: 16, background: 'var(--page)', border: '1px solid var(--divider)' }} />
    <div style={{ position: 'absolute', left: x0, top: 4, width: p.ml * z, height: 16, background: '#C9CDD4' }} /><div style={{ position: 'absolute', left: x0 + (p.w - p.mr) * z, top: 4, width: p.mr * z, height: 16, background: '#C9CDD4' }} />
    {ticks}{mk(FI, true, 'first', 'First Line Indent')}{mk(L, false, 'hang', 'Left / Hanging Indent')}{mk(R, false, 'right', 'Right Indent')}
  </div>;
}
export function VRuler() {
  const z = useStore((s) => s.zoom) / 100; useStore((s) => s.tick); const [, f] = useState(0); const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const sc = document.getElementById('scroller'); const h = () => f((x) => x + 1); sc?.addEventListener('scroll', h); return () => sc?.removeEventListener('scroll', h); }, []);
  const sec = E.currentSec(); const p = sec ? readSec(sec) : null; const sheet = E.ed.layout?.pages[getState().stats.page - 1]?.el; const sr = sheet?.getBoundingClientRect(); const br = box.current?.getBoundingClientRect();
  const y0 = sr && br ? sr.top - br.top : 0; const ticks: React.ReactElement[] = [];
  if (p) for (let i = 0; i <= Math.floor(p.h / CM) * 2; i++) { const y = (i * CM) / 2; const major = i % 2 === 0; ticks.push(<div key={i} style={{ position: 'absolute', top: y0 + y * z, right: 2, height: 1, width: major ? 7 : 4, background: '#888' }}>{major && i ? <span style={{ position: 'absolute', right: 9, top: -6, fontSize: 9, color: 'var(--text2)' }}>{i / 2}</span> : null}</div>); }
  return <div className="ruler-v" ref={box} aria-label="Vertical ruler">{p ? <><div style={{ position: 'absolute', left: 3, right: 3, top: y0, height: p.h * z, background: 'var(--page)' }} /><div style={{ position: 'absolute', left: 3, right: 3, top: y0, height: p.mt * z, background: '#C9CDD4' }} /><div style={{ position: 'absolute', left: 3, right: 3, top: y0 + (p.h - p.mb) * z, height: p.mb * z, background: '#C9CDD4' }} />{ticks}</> : null}</div>;
}

// ================= Panels =================
function Pane({ title, width, onClose, children, right }: { title: string; width: number; onClose: () => void; children: React.ReactNode; right?: boolean }) {
  return <aside className={'pane' + (right ? ' right' : '')} style={{ width }} aria-label={title}><div className="pane-head"><span>{title}</span><button className="qbtn" aria-label="Закрыть панель" onClick={onClose}><Icon n="x" /></button></div>{children}</aside>;
}
function goHeading(el: HTMLElement) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); E.setCaret(el, 0); ed.root?.focus({ preventScroll: true }); }
function moveHeading(el: HTMLElement, level: number, dir: -1 | 1) {
  E.tx(() => {
    const sec = el.parentElement!; const sib = Array.from(sec.children).filter((c) => !c.matches('.sheets,.hf-src,.pgbreak')) as HTMLElement[];
    const range = (h: HTMLElement) => { const i = sib.indexOf(h); const out = [h]; for (let k = i + 1; k < sib.length; k++) { const l = O.headingLevel(sib[k]); if (l && l <= O.headingLevel(h)) break; out.push(sib[k]); } return out; };
    const mine = range(el); const i = sib.indexOf(el);
    if (dir < 0) { let k = i - 1; while (k >= 0 && !(O.headingLevel(sib[k]) && O.headingLevel(sib[k]) <= level)) k--; if (k < 0 || O.headingLevel(sib[k]) !== level) { toast('Выше нет заголовка того же уровня', 'info'); return; } const prev = sib[k]; mine.forEach((m) => prev.before(m)); }
    else { const last = mine[mine.length - 1]; const nx = sib[sib.indexOf(last) + 1]; if (!nx || O.headingLevel(nx) !== level) { toast('Ниже нет заголовка того же уровня', 'info'); return; } const nr = range(nx); const after = nr[nr.length - 1]; mine.reverse().forEach((m) => after.after(m)); }
  });
}
function NavPane() {
  const tab = useStore((s) => s.navTab); const find = useStore((s) => s.find); useStore((s) => s.tick); const pages = ed.layout?.pages || [];
    const hl = O.headings(); const [selH, setSelH] = useState<HTMLElement | null>(null);
  const setQ = (q: string) => { setState({ find: { ...getState().find, q, idx: -1 } }); setTimeout(() => { if (q) O.refreshFind(); else O.clearFind(); }, 0); };
  const hits = tab === 'results' && find.q ? O.findAll() : [];
  return <Pane title="Navigation" width={310} onClose={() => { O.clearFind(); setState({ navPane: false }); }}>
    <div style={{ padding: 8 }}><div className="tsearch" style={{ width: '100%', borderRadius: 4, height: 30 }}><Icon n="search" size={14} /><input id="nav-search" aria-label="Search document" placeholder="Search document" value={find.q} onChange={(e) => { setQ(e.target.value); setState({ navTab: 'results' }); }} onKeyDown={(e) => { if (e.key === 'Enter') O.findStep(e.shiftKey ? -1 : 1); }} /><button className="qbtn" style={{ width: 22, height: 22 }} aria-label="Previous" onClick={() => O.findStep(-1)}><Icon n="up" size={12} /></button><button className="qbtn" style={{ width: 22, height: 22 }} aria-label="Next" onClick={() => O.findStep(1)}><Icon n="down" size={12} /></button></div>
      <div style={{ display: 'flex', gap: 10, marginTop: 6, fontSize: 11.5 }}><label><input type="checkbox" checked={find.matchCase} onChange={(e) => { setState({ find: { ...find, matchCase: e.target.checked } }); setTimeout(() => O.refreshFind(), 0); }} /> Aa</label><label><input type="checkbox" checked={find.whole} onChange={(e) => { setState({ find: { ...find, whole: e.target.checked } }); setTimeout(() => O.refreshFind(), 0); }} /> Слово целиком</label><span style={{ marginLeft: 'auto', color: 'var(--text2)' }}>{find.q ? `${find.count} совп.` : ''}</span></div></div>
    <div className="dlg-tabs" style={{ padding: '0 8px', margin: 0 }}>{(['headings', 'pages', 'results'] as const).map((t) => <button key={t} className={'dlg-tab' + (tab === t ? ' on' : '')} onClick={() => setState({ navTab: t })}>{{ headings: 'Headings', pages: 'Pages', results: 'Results' }[t]}</button>)}</div>
    <div style={{ flex: 1, overflow: 'auto', padding: 6 }}>
      {tab === 'headings' ? (hl.length ? hl.map((h, i) => <div key={i} className={'mi' + (selH === h.el ? ' on' : '')} style={{ paddingLeft: 8 + (h.level - 1) * 14, height: 30 }} onClick={() => { setSelH(h.el); goHeading(h.el); }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{h.text}</span>{selH === h.el ? <><button className="qbtn" style={{ width: 22, height: 22 }} aria-label="Move up" onClick={(e) => { e.stopPropagation(); moveHeading(h.el, h.level, -1); }}><Icon n="up" size={12} /></button><button className="qbtn" style={{ width: 22, height: 22 }} aria-label="Move down" onClick={(e) => { e.stopPropagation(); moveHeading(h.el, h.level, 1); }}><Icon n="down" size={12} /></button></> : null}</div>) : <div style={{ color: 'var(--text2)', padding: 12 }}>Заголовки не найдены. Примените стили «Heading 1–9» — они появятся здесь.</div>)
        : tab === 'pages' ? <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: 6 }}>{pages.map((p, i) => <button key={i} onClick={() => E.scrollToPage(i)} style={{ border: '1px solid var(--divider)', background: '#fff', color: '#333', aspectRatio: '0.707', padding: 6, fontSize: 9, textAlign: 'left', overflow: 'hidden', position: 'relative' }}><span style={{ display: 'block', height: '100%', overflow: 'hidden', lineHeight: 1.3 }}>{(p.sec.textContent || '').slice(i * 120, i * 120 + 260)}</span><b style={{ position: 'absolute', bottom: 2, right: 6, fontSize: 11, color: 'var(--accent)' }}>{p.label}</b></button>)}</div>
        : hits.length ? hits.slice(0, 200).map((r, i) => { const t = r.startContainer.textContent || ''; const a = Math.max(0, r.startOffset - 25); return <button key={i} className={'mi' + (find.idx === i ? ' on' : '')} style={{ height: 'auto', padding: '6px 8px', display: 'block', whiteSpace: 'normal' }} onClick={() => { const s = getSelection()!; s.removeAllRanges(); s.addRange(r.cloneRange()); (r.startContainer.parentElement as HTMLElement).scrollIntoView({ block: 'center' }); setState({ find: { ...getState().find, idx: i } }); }}>{t.slice(a, r.startOffset)}<mark>{r.toString()}</mark>{t.slice(r.endOffset, r.endOffset + 30)}</button>; }) : <div style={{ color: 'var(--text2)', padding: 12 }}>{find.q ? 'Совпадений не найдено' : 'Введите текст для поиска'}</div>}
    </div></Pane>;
}
function CommentsPane() {
  useStore((s) => s.tick); const all = useStore((s) => s.comments); const author = useStore((s) => s.settings.author); const [txt, setTxt] = useState(''); const [reply, setReply] = useState<Record<string, string>>({}); const [act, setAct] = useState('');
  const list = O.visibleComments(); const tops = list.filter((c) => !c.parent); void all;
  return <Pane right title="Comments" width={340} onClose={() => setState({ commentsPane: false })}>
    <div style={{ padding: 8, borderBottom: '1px solid var(--divider)' }}><textarea id="new-comment-text" className="inp" style={{ width: '100%', minHeight: 60, padding: 6 }} placeholder={`Комментарий к выделенному фрагменту (${author})`} value={txt} onChange={(e) => setTxt(e.target.value)} /><button className="btn primary" style={{ marginTop: 6 }} disabled={!txt.trim()} onClick={() => { if (O.addComment(txt.trim())) setTxt(''); }}>Добавить</button></div>
    <div style={{ flex: 1, overflow: 'auto' }}>{tops.length ? tops.map((c) => <div key={c.id} className={'cmt-card' + (act === c.id ? ' active' : '') + (c.resolved ? ' res' : '')} onClick={() => { setAct(c.id); O.selectComment(c.id); }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{c.author}</b><span style={{ color: 'var(--text2)', fontSize: 11 }}>{new Date(c.date).toLocaleString()}</span></div>
      <div style={{ margin: '4px 0', whiteSpace: 'pre-wrap' }}>{c.text}</div>{c.resolved ? <div style={{ color: 'var(--success)', fontSize: 11 }}>Решено</div> : null}
      {list.filter((r) => r.parent === c.id).map((r) => <div key={r.id} style={{ borderTop: '1px solid var(--divider)', paddingTop: 4, marginTop: 4 }}><b>{r.author}</b> <span style={{ color: 'var(--text2)', fontSize: 11 }}>{new Date(r.date).toLocaleString()}</span><div style={{ whiteSpace: 'pre-wrap' }}>{r.text}</div></div>)}
      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}><input className="inp" style={{ flex: 1 }} placeholder="Ответить…" value={reply[c.id] || ''} onClick={(e) => e.stopPropagation()} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && reply[c.id]?.trim()) { O.addComment(reply[c.id].trim(), c.id); setReply({ ...reply, [c.id]: '' }); } }} /><button className="btn" style={{ padding: '0 8px' }} onClick={(e) => { e.stopPropagation(); O.resolveComment(c.id, !c.resolved); }}>{c.resolved ? 'Reopen' : 'Resolve'}</button><button className="qbtn" aria-label="Delete comment" onClick={(e) => { e.stopPropagation(); O.deleteComment(c.id); }}><Icon n="trash" /></button></div>
    </div>) : <div style={{ color: 'var(--text2)', padding: 16 }}>В документе нет комментариев. Выделите текст, введите комментарий и нажмите «Добавить».</div>}</div></Pane>;
}
function NotesPane() {
  useStore((s) => s.tick); const notes = Array.from(ed.root?.querySelectorAll<HTMLElement>(':scope > .note-src') || []);
  return <Pane right title="Notes" width={320} onClose={() => setState({ notesPane: false })}><div style={{ flex: 1, overflow: 'auto', padding: 8 }}>{notes.length ? notes.map((n) => { const ref = Array.from(ed.root!.querySelectorAll<HTMLElement>('.fnref')).find((r) => r.dataset.fn === n.dataset.fn && !r.closest('.note-src')); return <div key={n.dataset.fn} style={{ marginBottom: 10 }}><button className="sbtn" onClick={() => ref?.scrollIntoView({ block: 'center', behavior: 'smooth' })}><b>{n.dataset.kind === 'en' ? 'Концевая сноска' : 'Сноска'} {ref?.textContent}</b></button>
    <div data-note-edit={n.dataset.fn} contentEditable suppressContentEditableWarning className="inp" style={{ minHeight: 40, padding: 6, display: 'block', height: 'auto', fontSize: '10pt' }} dangerouslySetInnerHTML={{ __html: n.innerHTML }} onFocus={() => E.pushUndo('note' + n.dataset.fn)} onInput={(e) => { n.innerHTML = (e.target as HTMLElement).innerHTML; E.markDirty(); }} /></div>; }) : <div style={{ color: 'var(--text2)' }}>Сносок нет. Используйте References → Insert Footnote.</div>}</div></Pane>;
}
function SelectionPane() {
  useStore((s) => s.tick); const objs = Array.from(ed.root?.querySelectorAll<HTMLElement>('.obj') || []).filter((o) => !o.closest('.hf-src,.sheets'));
  return <Pane right title="Selection Pane" width={300} onClose={() => setState({ selPane: false })}><div style={{ padding: 8, overflow: 'auto' }}>{objs.length ? objs.map((o, i) => <div key={i} className={'mi' + (ed.selObj === o ? ' on' : '')} onClick={() => { E.selectObject(o); o.scrollIntoView({ block: 'center' }); }}><span className="ic"><Icon n={o.dataset.obj === 'image' ? 'image' : o.dataset.obj === 'chart' ? 'chart' : o.dataset.obj === 'eq' ? 'eq' : 'shapes'} /></span>{o.dataset.obj} {i + 1}{o.querySelector('img')?.getAttribute('alt') ? ` — ${o.querySelector('img')!.getAttribute('alt')}` : ''}<button className="qbtn" style={{ marginLeft: 'auto', width: 22, height: 22 }} aria-label="Удалить объект" onClick={(e) => { e.stopPropagation(); E.tx(() => { o.remove(); E.selectObject(null); }); }}><Icon n="trash" size={13} /></button></div>) : <div style={{ color: 'var(--text2)' }}>Графических объектов нет.</div>}</div></Pane>;
}
function ReviewPane() {
  useStore((s) => s.tick); const revs = O.revisions();
  return <Pane right title="Reviewing Pane" width={340} onClose={() => setState({ revPane: false })}><div style={{ padding: 8, overflow: 'auto' }}><div style={{ marginBottom: 6, color: 'var(--text2)' }}>Исправлений: {revs.length}</div>{revs.map((r, i) => <div key={i} className="cmt-card" style={{ margin: '6px 0' }}><div><b style={{ color: r.tagName === 'INS' ? 'var(--success)' : 'var(--error)' }}>{r.tagName === 'INS' ? 'Вставка' : 'Удаление'}</b> · {r.dataset.author} · <span style={{ color: 'var(--text2)', fontSize: 11 }}>{r.dataset.date ? new Date(r.dataset.date).toLocaleString() : ''}</span></div><div style={{ margin: '4px 0', textDecoration: r.tagName === 'DEL' ? 'line-through' : 'none' }}>{(r.textContent || '').slice(0, 120)}</div><div style={{ display: 'flex', gap: 6 }}><button className="btn" style={{ height: 24, padding: '0 8px' }} onClick={() => { E.tx(() => O.resolveRev(r, true)); }}>Accept</button><button className="btn" style={{ height: 24, padding: '0 8px' }} onClick={() => { E.tx(() => O.resolveRev(r, false)); }}>Reject</button><button className="btn" style={{ height: 24, padding: '0 8px' }} onClick={() => r.scrollIntoView({ block: 'center' })}>Go to</button></div></div>)}</div></Pane>;
}
export function LeftPanes() { const nav = useStore((s) => s.navPane); return nav ? <NavPane /> : null; }
export function RightPanes() { const s = useStore((x) => x); return <>{s.commentsPane ? <CommentsPane /> : null}{s.notesPane ? <NotesPane /> : null}{s.selPane ? <SelectionPane /> : null}{s.revPane ? <ReviewPane /> : null}</>; }

// ================= Object overlay & ink =================
export function ObjectOverlay() {
  const sel = useStore((s) => s.selObj); const z = useStore((s) => s.zoom) / 100; const [r, setR] = useState<DOMRect | null>(null);
  useEffect(() => { if (!sel) { setR(null); return; } let raf = 0; const loop = () => { const el = ed.selObj; if (el && el.isConnected) { const nr = el.getBoundingClientRect(); setR((p) => (p && p.left === nr.left && p.top === nr.top && p.width === nr.width && p.height === nr.height ? p : nr)); } raf = requestAnimationFrame(loop); }; loop(); return () => cancelAnimationFrame(raf); }, [sel]);
  if (!sel || !r || !ed.selObj || sel === 'ink' || sel === 'eq') return null;
  const el = ed.selObj;
  const start = (corner: string, e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); E.pushUndo(); const sx = e.clientX, sy = e.clientY; const w0 = +(el.dataset.w || 100), h0 = +(el.dataset.h || 100); const ratio = w0 / h0;
    const mv = (ev: PointerEvent) => { const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z; let w = w0, h = h0; if (corner.includes('e')) w = w0 + dx; if (corner.includes('w')) w = w0 - dx; if (corner.includes('s')) h = h0 + dy; if (corner.includes('n')) h = h0 - dy; if (corner.length === 2 && (el.dataset.obj === 'image' || ev.shiftKey)) h = w / ratio; w = Math.max(12, Math.round(w)); h = Math.max(12, Math.round(h)); el.dataset.w = String(w); el.dataset.h = String(h); if (el.dataset.obj === 'image') { import('../model/objects').then((m) => m.relayoutImage(el)); } else import('../model/objects').then((m) => m.refreshObject(el)); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); E.commit(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const rot = (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); E.pushUndo(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const mv = (ev: PointerEvent) => { let a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90; if (a < 0) a += 360; if (ev.shiftKey) a = Math.round(a / 15) * 15; el.dataset.rot = String(Math.round(a)); el.style.transform = `rotate(${Math.round(a)}deg)`; }; const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); E.commit(); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); };
  const hs = [['nw', 0, 0], ['n', 0.5, 0], ['ne', 1, 0], ['e', 1, 0.5], ['se', 1, 1], ['s', 0.5, 1], ['sw', 0, 1], ['w', 0, 0.5]] as const;
  return <div style={{ position: 'fixed', left: r.left, top: r.top, width: r.width, height: r.height, pointerEvents: 'none', zIndex: 50 }}>
    {hs.map(([c, x, y]) => <div key={c} onPointerDown={(e) => start(c, e)} style={{ position: 'absolute', left: x * r.width - 5, top: y * r.height - 5, width: 10, height: 10, background: '#fff', border: '1.5px solid #185ABD', borderRadius: 5, pointerEvents: 'auto', cursor: c + '-resize' }} />)}
    <div onPointerDown={rot} title="Rotate" style={{ position: 'absolute', left: r.width / 2 - 6, top: -26, width: 12, height: 12, borderRadius: 6, background: '#185ABD', pointerEvents: 'auto', cursor: 'grab' }} /><div style={{ position: 'absolute', left: r.width / 2, top: -14, width: 1, height: 14, background: '#185ABD' }} />
  </div>;
}
export function InkLayer({ wrap }: { wrap: React.RefObject<HTMLDivElement | null> }) {
  const tool = useStore((s) => s.drawTool); const color = useStore((s) => s.penColor); const size = useStore((s) => s.penSize); const view = useStore((s) => s.view); const z = useStore((s) => s.zoom) / 100; const [pts, setPts] = useState<[number, number][]>([]); const drawing = useRef(false);
  if (tool === 'select' || view !== 'print') return null;
  const rel = (e: React.PointerEvent): [number, number] => { const b = wrap.current!.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const down = (e: React.PointerEvent) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drawing.current = true; if (tool === 'eraser') { erase(e); return; } setPts([rel(e)]); };
  const erase = (e: React.PointerEvent) => { const els = document.elementsFromPoint(e.clientX, e.clientY).filter((x) => (x as HTMLElement).dataset?.obj === 'ink' || (x as HTMLElement).closest?.('[data-obj="ink"]')); if (els.length) E.tx(() => els.forEach((x) => ((x as HTMLElement).closest('[data-obj="ink"]') as HTMLElement)?.remove())); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; if (tool === 'eraser') { erase(e); return; } setPts((p) => [...p, rel(e)]); };
  const up = (e: React.PointerEvent) => {
    drawing.current = false; if (tool === 'eraser' || pts.length < 2) { setPts([]); return; }
    const wb = wrap.current!.getBoundingClientRect(); const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const pad = size + 2; const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad, maxX = Math.max(...xs) + pad, maxY = Math.max(...ys) + pad;
    const cx = wb.left + (minX + maxX) / 2, cy = wb.top + (minY + maxY) / 2; (e.target as HTMLElement).style.pointerEvents = 'none'; const under = document.elementsFromPoint(cx, cy).find((x) => x.closest('.sec')); (e.target as HTMLElement).style.pointerEvents = ''; const sec = (under?.closest('.sec') as HTMLElement) || E.currentSec(); if (!sec) { setPts([]); return; }
    const sb = sec.getBoundingClientRect(); const w = Math.round((maxX - minX) / z), h = Math.round((maxY - minY) / z); const d = pts.map((p, i) => `${i ? 'L' : 'M'}${Math.round((p[0] - minX) / z)},${Math.round((p[1] - minY) / z)}`).join(' ');
    const left = Math.round(wb.left + minX - sb.left) / z, top = Math.round(wb.top + minY - sb.top) / z;
    E.tx(() => { const o = document.createElement('span'); o.className = 'obj'; o.dataset.obj = 'ink'; o.dataset.w = String(w); o.dataset.h = String(h); o.dataset.path = d; o.dataset.color = color; o.dataset.sw = String(tool === 'marker' ? size * 4 : size); o.dataset.opacity = tool === 'marker' ? '0.4' : '1'; o.contentEditable = 'false'; o.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;z-index:4`; sec.appendChild(o); import('../model/objects').then((m) => { m.refreshObject(o); }); });
    setPts([]);
  };
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
  return <div className="ink-layer" style={{ cursor: tool === 'eraser' ? 'crosshair' : 'crosshair' }} onPointerDown={down} onPointerMove={move} onPointerUp={up}><svg width="100%" height="100%" style={{ pointerEvents: 'none' }}><path d={path} fill="none" stroke={color} strokeWidth={(tool === 'marker' ? size * 4 : size) * z} opacity={tool === 'marker' ? 0.4 : 1} strokeLinecap="round" strokeLinejoin="round" /></svg></div>;
}

// ================= Context menu =================
export function ContextMenu() {
  const m = useStore((s) => s.menu); const fmt = useStore((s) => s.fmt); const obj = useStore((s) => s.selObj); if (!m || m.id !== 'context') return null;
  const close = () => setState({ menu: null });
  const items: MI[] = [{ cmd: 'cut', icon: 'cut' }, { cmd: 'copy', icon: 'copy' }, { cmd: 'paste', icon: 'paste' }, { cmd: 'pasteText', label: 'Paste as Plain Text' }, { sep: true }, { cmd: 'fontDialog', label: 'Font…' }, { cmd: 'paraDialog', label: 'Paragraph…' }, { cmd: 'bullets', label: 'Bullets' }, { cmd: 'numbering', label: 'Numbering' }, { label: 'Styles', sub: ['Normal', 'Heading1', 'Heading2', 'Heading3', 'Title', 'Quote'].map((id): MI => ({ label: getState().styles.find((s) => s.id === id)?.name || id, cmd: 'applyStyle', arg: id })) }, { sep: true }, { cmd: 'link', label: 'Link…' }, { cmd: 'newComment', label: 'New Comment' }, { cmd: 'insertFootnote' }];
  if (fmt.inTable) items.push({ sep: true }, { label: 'Table', sub: [{ cmd: 'tblRowAbove' }, { cmd: 'tblRowBelow' }, { cmd: 'tblColLeft' }, { cmd: 'tblColRight' }, { cmd: 'tblDeleteRow' }, { cmd: 'tblDeleteCol' }, { cmd: 'tblMerge' }, { cmd: 'tblSplit' }, { cmd: 'tblProps', label: 'Table Properties…' }] });
  if (obj) items.push({ sep: true }, { cmd: 'wrapText', label: 'Wrap Text', sub: [{ cmd: 'wrapText', arg: 'inline', label: 'In Line with Text' }, { cmd: 'wrapText', arg: 'square-l', label: 'Square (left)' }, { cmd: 'wrapText', arg: 'square-r', label: 'Square (right)' }, { cmd: 'wrapText', arg: 'tb', label: 'Top and Bottom' }] }, { cmd: 'imgLayout', label: 'Layout Options…' }, { cmd: 'imgAlt', label: 'Edit Alt Text…' });
  return <MenuHost anchor={new DOMRect(m.x, m.y, 0, 0)} onClose={close} items={items} />;
}
export { Btn, Menu, esc };
