import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getState, setState, updateSettings, useStore } from '../app/store';
import { runCommand } from '../app/commands';
import { SIZES, ed } from '../app/editor';
import { setObjSize } from '../app/ops';
import { FONT_LIST, runCss, paraCss, resolveStyle } from '../model/styles';
import { TABS } from './ribbonDef';
import type { Blk, Grp, Item } from './ribbonDef';
import { Btn, Icon, Palette, Popup, useTip } from './kit';

(window as any).__runCmd = runCommand;
const lastColor: Record<string, string> = { fontColor: '#FF0000', highlight: '#FFFF00', shading: '#D9D9D9', pageColor: '#FFF2CC', shapeFill: '#4472C4', shapeOutline: '#2F528F', imgBorder: '#000000', shapeTextColor: '#FFFFFF' };
const fontCache = new Map<string, boolean>();
export function fontAvailable(name: string): boolean {
  if (fontCache.has(name)) return fontCache.get(name)!; const c = document.createElement('canvas').getContext('2d')!; const t = 'mmmmmmmmmmlli1Wи';
  const w = (f: string) => { c.font = `72px ${f}`; return c.measureText(t).width; };
  const ok = ['monospace', 'sans-serif', 'serif'].some((b) => w(`"${name}", ${b}`) !== w(b)); fontCache.set(name, ok); return ok;
}

function FontBox() {
  const font = useStore((s) => s.fmt.font); const recent = useStore((s) => s.settings.recentFonts);
  const [open, setOpen] = useState<DOMRect | null>(null); const [q, setQ] = useState(''); const ref = useRef<HTMLInputElement>(null);
  const list = useMemo(() => { const all = FONT_LIST.filter((f) => f.toLowerCase().includes(q.toLowerCase())); return all; }, [q]);
  const apply = (n: string) => { setOpen(null); setQ(''); runCommand('fontName', n); };
  const tip = useTip('Font', 'Выбрать шрифт');
  const missing = font && !fontAvailable(font);
  return <>
    <input ref={ref} className="rinput" style={{ width: 150, fontFamily: font ? `"${font}", sans-serif` : undefined, fontStyle: missing ? 'italic' : undefined }} aria-label="Font" value={open ? q : font} placeholder={font || 'Font'} title={missing ? `Шрифт «${font}» не установлен — используется подстановка` : undefined} {...tip}
      onFocus={(e) => { setQ(''); setOpen(e.currentTarget.getBoundingClientRect()); }} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const n = q.trim(); if (n) apply(list[0] || n); } if (e.key === 'Escape') { setOpen(null); ed.root?.focus(); } }} />
    {open ? <Popup anchor={new DOMRect(open.left, open.bottom - 2, open.width, 0)} onClose={() => setOpen(null)} width={240}>
      {!q && recent.length ? <><div className="mhead">Recently Used Fonts</div>{recent.map((f) => <button key={'r' + f} className="mi" style={{ fontFamily: `"${f}"` }} onClick={() => apply(f)}>{f}</button>)}<div className="msep" /></> : null}
      <div className="mhead">{q ? 'Search results' : 'All Fonts'}</div>
      {list.map((f) => <button key={f} className={'mi' + (f === font ? ' on' : '')} style={{ fontFamily: `"${f}", sans-serif`, fontSize: 14 }} onClick={() => apply(f)}>{f}{!fontAvailable(f) ? <span className="sc">нет в системе</span> : null}</button>)}
      {!list.length && q ? <button className="mi" onClick={() => apply(q)}>Использовать «{q}»</button> : null}
    </Popup> : null}
  </>;
}
function SizeBox() {
  const size = useStore((s) => s.fmt.size); const [v, setV] = useState(size); const [open, setOpen] = useState<DOMRect | null>(null); const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => setV(size), [size]);
  const commit = (x: string) => { const n = parseFloat(x.replace(',', '.')); if (!n || n < 1 || n > 1638) { setV(size); runCommand('fontSize', 0); return; } runCommand('fontSize', n); setOpen(null); };
  return <span ref={wrap} style={{ display: 'inline-flex' }}><input className="rinput" style={{ width: 40, textAlign: 'center' }} aria-label="Font Size" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(v); } }} onBlur={() => setV(size)} onMouseDown={(e) => e.stopPropagation()} />
    <button className="rb sm" style={{ width: 16, height: 26 }} aria-label="Font Size list" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(wrap.current!.getBoundingClientRect())}><Icon n="down" size={10} /></button>
    {open ? <Popup anchor={open} onClose={() => setOpen(null)} width={70}>{SIZES.map((s) => <button key={s} className={'mi' + (String(s) === size ? ' on' : '')} onClick={() => commit(String(s))}>{s}</button>)}</Popup> : null}</span>;
}
function StylesGallery({ width }: { width: number }) {
  const styles = useStore((s) => s.styles); const cur = useStore((s) => s.fmt.style); const [off, setOff] = useState(0); const [open, setOpen] = useState<DOMRect | null>(null); const box = useRef<HTMLDivElement>(null);
  const shown = styles.filter((s) => s.qf && s.type === 'paragraph'); const per = Math.max(1, Math.floor((width - 24) / 78));
  const card = (id: string, name: string, rp: any, pp: any, onClick: () => void, on: boolean) => <button key={id} className={'gcard' + (on ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={name} aria-label={`Style ${name}`}><span className="pv" style={{ fontSize: 0 }}><span style={{ ...cssObj(runCss(rp)), ...cssObj(paraCss({ ...pp, left: 0, right: 0, before: 0, after: 0, align: undefined })), fontSize: Math.min(rp.size || 11, 16) + 'pt', lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', background: pp.shade ? undefined : undefined }}>AaBbCcDd</span></span><span className="nm">{name}</span></button>;
  return <div style={{ display: 'flex', gap: 4, alignItems: 'flex-start' }}>
    <div className="gallery" style={{ width: Math.max(150, width - 8 - 0) }} ref={box}><div className="gcards">{shown.slice(off, off + per).map((s) => { const r = resolveStyle(styles, s.id); return card(s.id, s.name, r.rp, r.pp, () => runCommand('style:' + s.id), cur === s.id); })}</div>
      <div className="gnav"><button aria-label="Previous styles" onClick={() => setOff(Math.max(0, off - 1))}><Icon n="up" size={12} /></button><button aria-label="Next styles" onClick={() => setOff(Math.min(Math.max(0, shown.length - per), off + 1))}><Icon n="down" size={12} /></button><button aria-label="More styles" onClick={() => setOpen(box.current!.getBoundingClientRect())}><Icon n="more" size={12} /></button></div></div>
    {open ? <Popup anchor={open} onClose={() => setOpen(null)} width={Math.max(360, per * 78)}><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 4 }}>{styles.filter((s) => s.type === 'paragraph').map((s) => { const r = resolveStyle(styles, s.id); return card(s.id, s.name, r.rp, r.pp, () => { setOpen(null); runCommand('style:' + s.id); }, cur === s.id); })}</div><div className="msep" /><button className="mi" onClick={() => { setOpen(null); runCommand('newStyle'); }}><span className="ic"><Icon n="plus" /></span>New Style…</button><button className="mi" onClick={() => { setOpen(null); runCommand('updateStyle'); }}>Update Style to Match Selection</button><button className="mi" onClick={() => { setOpen(null); runCommand('modifyStyle'); }}>Modify Style…</button><button className="mi" onClick={() => { setOpen(null); runCommand('clearFormat'); }}><span className="ic"><Icon n="clear" /></span>Clear All Formatting</button><button className="mi" onClick={() => { setOpen(null); runCommand('manageStyles'); }}>Manage Styles…</button></Popup> : null}
  </div>;
}
function cssObj(s: string): React.CSSProperties { const o: any = {}; s.split(';').forEach((d) => { const i = d.indexOf(':'); if (i > 0) { const k = d.slice(0, i).trim().replace(/-([a-z])/g, (_m, c) => c.toUpperCase()); o[k] = d.slice(i + 1).trim(); } }); return o; }

function NumBox({ it }: { it: Extract<Item, { t: 'num' }> }) {
  const fmt = useStore((s) => s.fmt); const tick = useStore((s) => s.tick); const selObj = useStore((s) => s.selObj); void tick;
  let raw = 0; if (it.field === 'objw') raw = +(ed.selObj?.dataset.w || 0); else if (it.field === 'objh') raw = +(ed.selObj?.dataset.h || 0); else raw = (fmt as any)[it.field] || 0;
  const val = it.conv ? Math.round(raw * it.conv * 100) / 100 : Math.round(raw);
  const [v, setV] = useState(String(val)); useEffect(() => setV(String(val)), [val, selObj]);
  const dis = (it.field.startsWith('obj') && !selObj);
  const commit = (x: string) => { const n = parseFloat(x.replace(',', '.')); if (isNaN(n) || n < (it.min ?? 0)) { setV(String(val)); return; } if (it.field === 'objw') setObjSize(Math.round(n), undefined, true); else if (it.field === 'objh') setObjSize(undefined, Math.round(n), true); else runCommand(it.cmd, n); };
  return <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, height: 28, color: 'var(--text2)' }}>{it.label}:
    <input className="rinput" type="number" step={it.step || 1} style={{ width: 62 }} aria-label={it.label} value={v} disabled={dis} onChange={(e) => setV(e.target.value)} onBlur={() => commit(v)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(v); ed.root?.focus(); } }} /><span>{it.unit}</span></label>;
}
function ColorBtn({ it }: { it: Extract<Item, { t: 'tcolor' }> }) {
  const recent = useStore((s) => s.settings.recentColors); const sel = useStore((s) => s.selObj); const [, f] = useState(0);
  const cmd = it.kind; const noneLabel = it.kind === 'highlight' ? 'No Color' : it.kind === 'fontColor' ? '' : 'No Color';
  const apply = (c: string) => { if (c) lastColor[cmd] = c; f((x) => x + 1); runCommand(cmd, c); };
  const dis = it.kind.startsWith('shape') || it.kind === 'imgBorder' ? !sel : false;
  return <Btn size={it.size === 'lg' ? 'lg' : 'sm'} icon={it.icon} label={it.size === 'lg' ? it.label : undefined} title={it.label} cmd={cmd} arg={lastColor[cmd]} disabled={dis} split swatch={it.size === 'lg' ? undefined : it.kind === 'highlight' || it.kind === 'fontColor' || it.kind === 'shading' ? lastColor[cmd] : undefined}
    menu={(close) => <Palette recent={recent} none={noneLabel} auto={it.kind === 'fontColor' ? '#000000' : undefined} close={close} onPick={apply} />} />;
}
function ItemView({ it }: { it: Item }) {
  const s = useStore((st) => st);
  switch (it.t) {
    case 'b': { const { t: _t, ...p } = it; void _t; return <Btn {...p} />; }
    case 'font': return <FontBox />; case 'size': return <SizeBox />; case 'sep': return <span className="rsep" />;
    case 'num': return <NumBox it={it} />; case 'tcolor': return <ColorBtn it={it} />;
    case 'tool': return <Btn size="lg" icon={it.icon} label={it.label} active={s.drawTool === it.tool} title={it.label} desc={`Инструмент «${it.label}»`} onDouble={undefined} cmd="drawTool" arg={it.tool} />;
    case 'pen': return <button className={'rb sm' + (s.penColor === it.color ? ' on' : '')} aria-label={`Цвет пера ${it.color}`} onMouseDown={(e) => e.preventDefault()} onClick={() => { runCommand('penColor', it.color); if (!['pen', 'marker'].includes(getState().drawTool)) runCommand('drawTool', 'pen'); }}><span style={{ width: 16, height: 16, borderRadius: 8, background: it.color, border: '1px solid #0004' }} /></button>;
    case 'chk': { const v = it.field === 'titlepg' || it.field === 'evenodd' ? ed.root?.querySelector<HTMLElement>(`.sec[data-sid="${s.hfSec}"]`)?.dataset[it.field] === '1' : (s as any)[it.field]; return <label className="rb smt" style={{ gap: 6 }}><input type="checkbox" checked={!!v} onChange={() => runCommand(it.cmd)} />{it.label}</label>; }
    case 'styles': return null; case 'zoomctl': return null;
  }
}
function BlockView({ b, w }: { b: Blk; w: number }) {
  if (Array.isArray(b)) return <div className="rcol">{b.map((row, i) => <div key={i} className="rrow">{row.map((it, j) => <ItemView key={j} it={it} />)}</div>)}</div>;
  if (b.t === 'styles') return <StylesGallery width={w} />;
  return <ItemView it={b} />;
}
function GroupBody({ g, w }: { g: Grp; w: number }) { return <div className="rg-body">{g.blocks.map((b, i) => <BlockView key={i} b={b} w={w - 12} />)}</div>; }

function useWidth() { const [w, setW] = useState(window.innerWidth); useLayoutEffect(() => { const f = () => setW(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []); return w; }
export function Ribbon() {
  const tab = useStore((s) => s.tab); const settings = useStore((s) => s.settings); const st = useStore((s) => s);
  const width = useWidth(); const [peek, setPeek] = useState(false); const [grp, setGrp] = useState<{ g: Grp; r: DOMRect } | null>(null);
  const tabs = TABS.filter((t) => (t.ctx ? t.show?.(st) : t.id === 'developer' ? settings.developer : !settings.hiddenTabs.includes(t.id)));
  const active = tabs.find((t) => t.id === tab) || tabs[0];
  useEffect(() => { if (active && active.id !== tab) setState({ tab: active.id }); }, [active, tab]);
  const collapsed = settings.ribbonCollapsed;
  const avail = width - 16;
  // adaptive layout: shrink flexible groups, then collapse from the right
  const plan = useMemo(() => {
    const gs = active.groups; const ws = gs.map((g) => g.w); const flags = gs.map(() => false);
    const total = () => ws.reduce((a, b, i) => a + (flags[i] ? 62 : b), 0);
    gs.forEach((g, i) => { if (g.min && total() > avail) ws[i] = Math.max(g.min, g.w - (total() - avail)); });
    for (let i = gs.length - 1; i >= 0 && total() > avail; i--) flags[i] = true;
    return { ws, flags };
  }, [active, avail]);
  const showContent = !collapsed || peek;
  return <>
    <div className="tabs" role="tablist" aria-label="Ribbon" onKeyDown={(e) => { const i = tabs.indexOf(active); if (e.key === 'ArrowRight') setState({ tab: tabs[(i + 1) % tabs.length].id }); if (e.key === 'ArrowLeft') setState({ tab: tabs[(i - 1 + tabs.length) % tabs.length].id }); }}>
      <button className="rtab file" onClick={() => runCommand('backstage', 'home')} aria-label="File">File</button>
      {tabs.map((t) => <button key={t.id} role="tab" aria-selected={active.id === t.id} className={'rtab' + (active.id === t.id ? ' on' : '') + (t.ctx ? ' ctx' : '')} onClick={() => { setState({ tab: t.id }); if (collapsed) setPeek(true); }} onDoubleClick={() => runCommand('ribbonCollapse')}>{t.ctx ? <span className="ctxlabel" /> : null}{t.title}</button>)}
      <span style={{ flex: 1 }} />
      <button className="qbtn" style={{ marginBottom: 4 }} aria-label={collapsed ? 'Expand the Ribbon' : 'Collapse the Ribbon'} title={collapsed ? 'Expand the Ribbon (Ctrl+F1)' : 'Collapse the Ribbon'} onClick={() => { updateSettings({ ribbonCollapsed: !collapsed }); setPeek(false); }}><Icon n={collapsed ? 'down' : 'up'} /></button>
    </div>
    {showContent ? <div className="ribbon" role="tabpanel" aria-label={active.title} style={collapsed ? { position: 'absolute', top: 80, left: 0, right: 0, zIndex: 900, boxShadow: 'var(--shadow)' } : undefined} onMouseLeave={() => collapsed && setPeek(false)}>
      {active.groups.map((g, i) => plan.flags[i]
        ? <div key={g.title} className="rg collapsed-grp" style={{ width: 62 }}><div className="rg-body" style={{ justifyContent: 'center' }}><button className="rb lg" aria-label={g.title} onClick={(e) => setGrp({ g, r: e.currentTarget.getBoundingClientRect() })}><Icon n="more" size={24} /><span className="lbl">{g.title}</span></button></div></div>
        : <div key={g.title} className="rg" style={{ minWidth: plan.ws[i] }} role="group" aria-label={g.title}><GroupBody g={g} w={plan.ws[i]} /><div className="rg-label">{g.title}</div>{g.launcher ? <button className="launcher" aria-label={`${g.title}: диалог`} title={`${g.title}…`} onClick={() => runCommand(g.launcher! === 'font' ? 'fontDialog' : g.launcher === 'paragraph' ? 'paraDialog' : g.launcher === 'pagesetup' ? 'pageDialog' : g.launcher === 'managestyles' ? 'manageStyles' : g.launcher === 'pastespecial' ? 'pasteSpecial' : g.launcher === 'imagelayout' ? 'imgLayout' : g.launcher!)}><Icon n="down" size={10} style={{ transform: 'rotate(-45deg)' }} /></button> : null}</div>)}
      {grp ? <Popup anchor={grp.r} onClose={() => setGrp(null)}><div style={{ padding: 6, display: 'flex', gap: 4, alignItems: 'flex-start' }}><GroupBody g={grp.g} w={Math.max(grp.g.w, 200)} /></div></Popup> : null}
    </div> : <div style={{ height: 1, borderTop: '1px solid var(--divider)', flex: 'none' }} />}
  </>;
}
