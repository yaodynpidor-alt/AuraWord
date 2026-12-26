import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as L from 'lucide-react';
import { setState, useStore } from '../app/store';
import { registry, cmdState, runCommand } from '../app/commands';
import { THEME_COLORS, STD_COLORS } from '../model/styles';

const ICONS: Record<string, L.LucideIcon> = {
  save: L.Save, undo: L.Undo2, redo: L.Redo2, new: L.FilePlus, open: L.FolderOpen, print: L.Printer, down: L.ChevronDown, up: L.ChevronUp, left: L.ChevronLeft, right: L.ChevronRight, check: L.Check, x: L.X, search: L.Search, more: L.MoreHorizontal,
  paste: L.ClipboardPaste, cut: L.Scissors, copy: L.Copy, painter: L.Paintbrush, bold: L.Bold, italic: L.Italic, underline: L.Underline, strike: L.Strikethrough, sub: L.Subscript, sup: L.Superscript, effects: L.Sparkles, highlight: L.Highlighter, color: L.Baseline, case: L.CaseSensitive, grow: L.AArrowUp, shrink: L.AArrowDown, clear: L.Eraser, type: L.Type,
  ul: L.List, ol: L.ListOrdered, multi: L.ListTree, indentMore: L.IndentIncrease, indentLess: L.IndentDecrease, sort: L.ArrowDownAZ, pilcrow: L.Pilcrow, alignL: L.AlignLeft, alignC: L.AlignCenter, alignR: L.AlignRight, alignJ: L.AlignJustify, spacing: L.ArrowUpDown, shading: L.PaintBucket, borders: L.Grid2x2, replace: L.Replace, select: L.MousePointer2,
  cover: L.FilePlus2, blank: L.File, pagebreak: L.SeparatorHorizontal, table: L.Table, drawtable: L.PenLine, convert: L.Table2, image: L.Image, shapes: L.Shapes, icons: L.Smile, smartart: L.Network, chart: L.BarChart3, screenshot: L.Monitor, link: L.Link, bookmark: L.Bookmark, xref: L.Link2, comment: L.MessageSquarePlus, header: L.PanelTop, footer: L.PanelBottom, pagenum: L.Hash,
  textbox: L.TextCursorInput, wordart: L.WandSparkles, dropcap: L.CaseUpper, date: L.Calendar, signature: L.PenTool, quick: L.Puzzle, field: L.Braces, eq: L.Sigma, symbol: L.Omega, object: L.Box, online: L.Globe,
  pen: L.Pen, lasso: L.Lasso, eraser: L.Eraser, ruler: L.Ruler, ink: L.PenTool, inkshape: L.Shapes, theme: L.Palette, colors: L.Droplets, fonts: L.Type, paraspace: L.MoveVertical, docfmt: L.FileCog, watermark: L.Stamp, pagecolor: L.PaintBucket, pageborder: L.Frame,
  margins: L.Maximize, orient: L.RotateCw, size: L.FileText, columns: L.Columns3, breaks: L.SeparatorHorizontal, linenum: L.ListOrdered, hyphen: L.Languages, position: L.Move, wrap: L.WrapText, front: L.BringToFront, back: L.SendToBack, selpane: L.Layers, align: L.AlignHorizontalJustifyCenter, group: L.Group, ungroup: L.Ungroup, rotate: L.RotateCw,
  toc: L.TableOfContents, refresh: L.RefreshCw, addtext: L.ListPlus, footnote: L.Asterisk, endnote: L.BookmarkCheck, nextfn: L.ChevronsRight, shownotes: L.StickyNote, cite: L.Quote, source: L.BookPlus, sources: L.Library, bib: L.BookOpen, caption: L.Captions, tof: L.ListOrdered, mark: L.BookMarked, index: L.BookA, authorities: L.Scale,
  envelope: L.Mail, labels: L.Tag, merge: L.Combine, recipients: L.Users, editrec: L.UserCog, address: L.ContactRound, greeting: L.HandHeart, mfield: L.TextSelect, rules: L.GitBranch, match: L.ArrowLeftRight, preview: L.Eye, findrec: L.UserSearch, errors: L.SearchCheck, finish: L.Send,
  spell: L.SpellCheck, grammar: L.CheckCheck, thes: L.BookA, count: L.Hash, read: L.Volume2, translate: L.Languages, lang: L.Languages, delcmt: L.Trash2, track: L.GitCompare, markup: L.Eye, revpane: L.PanelLeft, accept: L.Check, reject: L.X, compare: L.GitCompare, protect: L.Lock, shield: L.ShieldCheck,
  readmode: L.BookOpen, printlayout: L.LayoutTemplate, web: L.Globe, outlineview: L.ListTree, draft: L.FileText, focus: L.Focus, immersive: L.Glasses, vertical: L.MoveVertical, side: L.MoveHorizontal, navpane: L.PanelLeft, grid: L.Grid3x3, zoomin: L.ZoomIn, zoomout: L.ZoomOut, zoom: L.Search, page1: L.RectangleVertical, pagesmulti: L.Columns2, pagewidth: L.MoveHorizontal,
  newwin: L.AppWindow, arrange: L.LayoutGrid, split: L.Columns2, side2: L.Columns2, sync: L.ArrowDownUp, switch: L.Repeat, macros: L.Terminal, play: L.Play, record: L.Circle, stop: L.Square, help: L.CircleHelp, keyboard: L.Keyboard, info: L.Info, feedback: L.MessageCircle, support: L.Headset, training: L.GraduationCap,
  trow: L.Rows3, tcol: L.Columns3, merge2: L.Merge, split2: L.Split, trash: L.Trash2, rowup: L.BetweenHorizontalStart, rowdown: L.BetweenHorizontalEnd, colleft: L.BetweenVerticalStart, colright: L.BetweenVerticalEnd, autofit: L.Maximize2, dist: L.AlignVerticalSpaceAround, tformula: L.FunctionSquare, tprops: L.Settings, headrow: L.PanelTop, band: L.Rows4,
  crop: L.Crop, reset: L.RotateCcw, bg: L.ImageOff, correct: L.SunMedium, artistic: L.Wand2, transp: L.Blend, compress: L.Minimize2, change: L.ImagePlus, pstyle: L.Frame, effectsb: L.Sparkles, alt: L.Accessibility,
  fill: L.PaintBucket, outline: L.Square, edit: L.Pencil, addtextshape: L.Type, textfill: L.Baseline, plus: L.Plus, minus: L.Minus, promote: L.ArrowLeft, demote: L.ArrowRight, up2: L.ArrowUp, down2: L.ArrowDown, rtl: L.ArrowLeftRight, data: L.Database, switchrc: L.ArrowLeftRight, layout: L.LayoutTemplate, title: L.Heading, legend: L.ListChecks,
  download: L.Download, home: L.Home, file: L.File, account: L.UserCircle, options: L.Settings, exit: L.LogOut, share: L.Share2, export: L.FileOutput, cloud: L.Cloud, history: L.History, pin: L.Pin, doc: L.FileText, template: L.LayoutTemplate, folder: L.Folder, user: L.User, moon: L.Moon, sun: L.Sun, close: L.XCircle, check2: L.CheckSquare, alert: L.AlertTriangle, key: L.KeyRound, dev: L.Code2, controls: L.ToggleLeft, xml: L.FileCode, quickparts: L.Puzzle, cmts: L.MessageSquare, dot: L.Dot, number: L.Hash,
};
export function Icon({ n, size = 16, className = '', style }: { n: string; size?: number; className?: string; style?: React.CSSProperties }) {
  const C = ICONS[n] || L.Circle; return <C size={size} strokeWidth={1.6} className={className} style={style} aria-hidden />;
}

// ---------- tooltip ----------
export function useTip(title: string, desc?: string, key?: string, status?: string) {
  const t = useRef<number>(0);
  return {
    onMouseEnter: (e: React.MouseEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); clearTimeout(t.current); t.current = window.setTimeout(() => setState({ tooltip: { x: r.left, y: r.bottom + 6, title, desc, key: key ? key + (status ? '\n' + status : '') : status } }), 500); },
    onMouseLeave: () => { clearTimeout(t.current); setState({ tooltip: null }); }, onMouseDown: () => { clearTimeout(t.current); setState({ tooltip: null }); },
  };
}
export function Tooltip() {
  const tip = useStore((s) => s.tooltip); if (!tip) return null;
  const [k, st] = (tip.key || '').split('\n');
  return <div className="tip" style={{ left: Math.min(tip.x, window.innerWidth - 290), top: Math.min(tip.y, window.innerHeight - 100) }}><b>{tip.title}{k ? <span className="k"> ({k})</span> : null}</b>{tip.desc && tip.desc !== tip.title ? <div className="d">{tip.desc}</div> : null}{st ? <div className="st">{st}</div> : null}</div>;
}

// ---------- popup ----------
export function Popup({ anchor, onClose, children, align = 'left', width }: { anchor: DOMRect; onClose: () => void; children: ReactNode; align?: 'left' | 'right'; width?: number }) {
  const ref = useRef<HTMLDivElement>(null); const [pos, setPos] = useState({ x: anchor.left, y: anchor.bottom + 2 });
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const w = el.offsetWidth, h = el.offsetHeight; let x = align === 'right' ? anchor.right - w : anchor.left; let y = anchor.bottom + 2; if (x + w > window.innerWidth - 8) x = window.innerWidth - w - 8; if (x < 4) x = 4; if (y + h > window.innerHeight - 8) y = Math.max(8, anchor.top - h - 2); setPos({ x, y }); }, [anchor, align]);
  useEffect(() => { const d = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); }; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; setTimeout(() => document.addEventListener('mousedown', d), 0); document.addEventListener('keydown', k, true); window.addEventListener('blur', onClose); return () => { document.removeEventListener('mousedown', d); document.removeEventListener('keydown', k, true); window.removeEventListener('blur', onClose); }; }, [onClose]);
  return <div ref={ref} className="popup" style={{ left: pos.x, top: pos.y, width }} role="menu" onMouseDown={(e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault(); }}>{children}</div>;
}
export interface MI { label?: string; cmd?: string; arg?: any; icon?: string; sub?: MI[]; sep?: boolean; head?: string; render?: (close: () => void) => ReactNode; checked?: boolean; disabled?: boolean; keyHint?: string; run?: () => void }
export function Menu({ items, close }: { items: MI[]; close: () => void }) {
  const [sub, setSub] = useState<{ i: number; r: DOMRect } | null>(null);
  return <>{items.map((m, i) => {
    if (m.sep) return <div key={i} className="msep" />; if (m.head) return <div key={i} className="mhead">{m.head}</div>; if (m.render) return <div key={i}>{m.render(close)}</div>;
    const st = m.cmd ? cmdState(m.cmd, m.arg) : { enabled: true, active: 0 as const }; const dis = m.disabled || !st.enabled; const c = m.cmd ? registry[m.cmd] : undefined;
    return <button key={i} className={'mi' + (st.active === 1 || m.checked ? ' on' : '')} disabled={dis} role="menuitem" onMouseEnter={(e) => setSub(m.sub ? { i, r: (e.currentTarget as HTMLElement).getBoundingClientRect() } : null)} onClick={() => { if (m.sub) return; close(); if (m.run) m.run(); else if (m.cmd) setTimeout(() => runCommand(m.cmd!, m.arg), 0); }} title={c?.status === 'unsupported' ? c.reason : undefined}>
      <span className="ic">{m.icon ? <Icon n={m.icon} /> : m.checked ? <Icon n="check" /> : null}</span><span>{m.label || c?.title}</span>{m.sub ? <span className="sc"><Icon n="right" size={12} /></span> : m.keyHint || c?.key ? <span className="sc">{m.keyHint || c?.key}</span> : null}
      {m.sub && sub?.i === i ? <Popup anchor={new DOMRect(sub.r.right - 6, sub.r.top - 6, 0, 0)} onClose={() => setSub(null)}><Menu items={m.sub} close={close} /></Popup> : null}
    </button>;
  })}</>;
}
export function MenuHost({ anchor, items, onClose, align }: { anchor: DOMRect; items: MI[]; onClose: () => void; align?: 'left' | 'right' }) { return <Popup anchor={anchor} onClose={onClose} align={align}><Menu items={items} close={onClose} /></Popup>; }

export function Palette({ onPick, recent = [], none = 'No Color', noneVal = '', auto, close, more = true }: { onPick: (c: string) => void; recent?: string[]; none?: string; noneVal?: string; auto?: string; close: () => void; more?: boolean }) {
  const pick = (c: string) => { close(); onPick(c); };
  return <div className="palette">
    {auto ? <button className="mi" onClick={() => pick(auto)}><span className="ic"><span style={{ width: 14, height: 14, background: auto, border: '1px solid #888' }} /></span>Automatic</button> : null}
    {none ? <button className="mi" onClick={() => pick(noneVal)}><span className="ic"><Icon n="x" /></span>{none}</button> : null}
    <div className="mhead">Theme Colors</div>
    <div className="pgrid">{THEME_COLORS.flatMap((row, r) => row.map((c, i) => <button key={r + '-' + i} className="pcell" style={{ background: c }} title={c} onClick={() => pick(c)} />))}</div>
    <div className="mhead">Standard Colors</div>
    <div className="pgrid">{STD_COLORS.map((c) => <button key={c} className="pcell" style={{ background: c }} title={c} onClick={() => pick(c)} />)}</div>
    {recent.length ? <><div className="mhead">Recent Colors</div><div className="pgrid">{recent.slice(0, 10).map((c) => <button key={c} className="pcell" style={{ background: c }} title={c} onClick={() => pick(c)} />)}</div></> : null}
    {more ? <label className="mi" style={{ marginTop: 4 }}><span className="ic"><Icon n="theme" /></span>More Colors…<input type="color" style={{ position: 'absolute', opacity: 0, inset: 0, width: '100%', height: '100%' }} onChange={(e) => pick(e.target.value.toUpperCase())} /></label> : null}
  </div>;
}

// ---------- button with optional menu ----------
export interface BtnProps { icon?: string; label?: string; size?: 'sm' | 'smt' | 'md' | 'lg'; cmd?: string; arg?: any; menu?: MI[] | ((close: () => void) => ReactNode); split?: boolean; swatch?: string; title?: string; desc?: string; wide?: boolean; onDouble?: () => void; active?: boolean; disabled?: boolean; aria?: string; popupWidth?: number }
export function Btn(p: BtnProps) {
  const [open, setOpen] = useState<DOMRect | null>(null); const ref = useRef<HTMLButtonElement>(null); const wrap = useRef<HTMLSpanElement>(null);
  useStore((s) => s.tick + (s.fmt as any).b + s.canUndo + s.canRedo + ((s.fmt.hasSel ? 1 : 0) as number) + s.track + s.hfMode + (s.painter ? 1 : 0) + s.selObj + s.fmt.align + s.fmt.list + s.fmt.style + s.fmt.inTable + s.protect + s.view + s.zoom + (s.merge?.preview ? 1 : 0));
  useStore((s) => `${s.fmt.i}${s.fmt.u}${s.fmt.strike}${s.fmt.sub}${s.fmt.sup}${s.navPane}${s.ruler}${s.grid}${s.marks}${s.commentsPane}${s.notesPane}${s.revPane}${s.selPane}${s.focus}${s.showMarkup}${s.settings.hyphenate}${s.settings.ribbonCollapsed}${s.editorFocused}`);
  const st = p.cmd ? cmdState(p.cmd, p.arg) : { enabled: true, active: 0 as 0 | 1 | 2, cmd: undefined };
  const c = p.cmd ? registry[p.cmd] : undefined; const dis = p.disabled || !st.enabled; const title = p.title || c?.title || p.label || ''; const desc = p.desc || c?.desc;
  const tip = useTip(title, desc, c?.key, c?.status === 'unsupported' ? 'Недоступно: ' + c.reason : c?.status === 'partial' ? 'Частично реализовано' : undefined);
  const cls = 'rb ' + (p.size || 'sm') + (p.wide ? ' wide' : '') + (p.active || st.active === 1 ? ' on' : st.active === 2 ? ' mixed' : '') + (dis ? ' dis' : '') + (open ? ' open' : '');
  const content = <>{p.icon ? <Icon n={p.icon} size={p.size === 'lg' ? 28 : 16} /> : null}{p.label ? <span className={p.size === 'lg' || p.size === 'md' ? 'lbl' : ''}>{p.label}</span> : null}{p.swatch ? <span className="swatch" style={{ background: p.swatch }} /> : null}</>;
  const doOpen = () => { const r = (wrap.current || ref.current)!.getBoundingClientRect(); setOpen(r); };
  const run = () => { if (dis) return; if (p.menu && !p.split) { doOpen(); return; } if (p.cmd) runCommand(p.cmd, p.arg); };
  const menuNode = open && p.menu ? <Popup anchor={open} onClose={() => setOpen(null)} width={p.popupWidth}>{typeof p.menu === 'function' ? p.menu(() => setOpen(null)) : <Menu items={p.menu} close={() => setOpen(null)} />}</Popup> : null;
  const dbl = p.onDouble ? { onDoubleClick: () => !dis && p.onDouble!() } : {};
  if (p.menu && p.split) return <span ref={wrap} className={'split' + (p.size === 'lg' ? ' v' : '')}><button ref={ref} className={cls} {...tip} {...dbl} aria-label={p.aria || title} aria-pressed={st.active === 1} disabled={dis} onClick={run} onMouseDown={(e) => { e.preventDefault(); tip.onMouseDown(); }}>{content}</button><button className={'rb arrow' + (open ? ' open' : '') + (dis ? ' dis' : '')} aria-label={`${title}: меню`} disabled={dis} onClick={doOpen} onMouseDown={(e) => e.preventDefault()}><Icon n="down" size={10} /></button>{menuNode}</span>;
  return <>{<button ref={ref} className={cls} {...tip} {...dbl} aria-label={p.aria || title} aria-pressed={p.cmd ? st.active === 1 : undefined} disabled={dis} onClick={run} onMouseDown={(e) => { e.preventDefault(); tip.onMouseDown(); }}>{content}{p.menu && !p.split && p.size !== 'sm' ? <Icon n="down" size={10} /> : null}</button>}{menuNode}</>;
}

// ---------- dialog frame ----------
export function Dialog({ title, width = 520, height, onClose, onOk, okLabel = 'OK', apply, children, hideCancel, extraFoot, okDisabled }: { title: string; width?: number; height?: number; onClose: () => void; onOk?: () => void | boolean | Promise<void | boolean>; okLabel?: string; apply?: () => void; children: ReactNode; hideCancel?: boolean; extraFoot?: ReactNode; okDisabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; const prev = document.activeElement as HTMLElement | null; (el?.querySelector('input,select,textarea,button.primary') as HTMLElement | null)?.focus(); return () => { prev?.focus?.(); }; }, []);
  const ok = async () => { if (onOk) { const r = await onOk(); if (r === false) return; } onClose(); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    else if (e.key === 'Enter' && !(e.target as HTMLElement).matches('textarea,button') && !e.ctrlKey) { e.preventDefault(); if (!okDisabled) ok(); }
    else if (e.key === 'Tab') { const f = Array.from(ref.current!.querySelectorAll<HTMLElement>('input,select,textarea,button')).filter((x) => !x.hasAttribute('disabled') && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement as HTMLElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  };
  return <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div ref={ref} className="dialog" role="dialog" aria-modal="true" aria-label={title} style={{ width, height }} onKeyDown={key}>
    <div className="dlg-title"><span>{title}</span><button className="qbtn" aria-label="Закрыть" onClick={onClose}><Icon n="x" /></button></div>
    <div className="dlg-body">{children}</div>
    <div className="dlg-foot">{extraFoot}<span style={{ flex: 1 }} />{apply ? <button className="btn" onClick={apply}>Apply</button> : null}{onOk ? <button className="btn primary" disabled={okDisabled} onClick={ok}>{okLabel}</button> : null}{hideCancel ? null : <button className="btn" onClick={onClose}>{onOk ? 'Cancel' : 'Close'}</button>}</div>
  </div></div>;
}
export function Row({ label, children }: { label: string; children: ReactNode }) { return <div className="fld-row"><label>{label}</label>{children}</div>; }
export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) { return <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>; }
export function Tabs({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) { return <div className="dlg-tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={'dlg-tab' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>{l}</button>)}</div>; }
