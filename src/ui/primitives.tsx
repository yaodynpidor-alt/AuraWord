import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDownRegular, DismissRegular } from '@fluentui/react-icons';
import { cn } from '@/utils/cn';

/** Floating popup anchored to an element; closes on outside click / Escape. */
export function Popup({ anchor, onClose, children, align = 'left', className }: {
  anchor: HTMLElement | null; onClose: () => void; children: ReactNode; align?: 'left' | 'right'; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor || !ref.current) return;
    const r = anchor.getBoundingClientRect();
    const w = ref.current.offsetWidth, h = ref.current.offsetHeight;
    let left = align === 'right' ? r.right - w : r.left;
    left = Math.max(4, Math.min(left, window.innerWidth - w - 4));
    let top = r.bottom + 2;
    if (top + h > window.innerHeight - 4) top = Math.max(4, r.top - h - 2);
    setPos({ left, top });
  }, [anchor, align, children]);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !anchor?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', down, true);
    document.addEventListener('keydown', key);
    window.addEventListener('blur', onClose);
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key); window.removeEventListener('blur', onClose); };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={ref} className={cn('menu fixed', className)} style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }} onMouseDown={(e) => e.preventDefault()}>
      {children}
    </div>,
    document.body,
  );
}

export function useAnchor() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  return { el, setEl, open, setOpen };
}

export interface BtnProps {
  icon?: ReactNode;
  label?: string;
  title?: string;
  on?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  menu?: (close: () => void) => ReactNode;
  /** if set, the button itself is the dropdown trigger (no separate action) */
  chevron?: boolean;
}

/** Ribbon button (big / small / icon-only) with optional dropdown. */
export function RB({ kind, icon, label, title, on, disabled, onClick, className, menu, chevron }: BtnProps & { kind: 'big' | 'sm' | 'ic' }) {
  const a = useAnchor();
  const trigger = !!menu && !onClick;
  const cls = kind === 'big' ? 'rb-big' : kind === 'sm' ? 'rb-sm' : 'rb-ic';
  const main = (
    <button
      ref={trigger ? a.setEl : undefined}
      type="button" disabled={disabled} title={title ?? label}
      className={cn('rb-btn', cls, on && 'on', className)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => { if (trigger) a.setOpen(!a.open); else onClick?.(); }}
    >
      {icon}
      {label && <span>{label}</span>}
      {kind === 'big' && trigger && chevron !== false && <ChevronDownRegular className="chev" />}
      {kind !== 'big' && trigger && chevron !== false && label && <ChevronDownRegular style={{ width: 12, height: 12 }} />}
    </button>
  );
  if (!menu) return main;
  if (trigger) {
    return (<>{main}{a.open && <Popup anchor={a.el} onClose={() => a.setOpen(false)}>{menu(() => a.setOpen(false))}</Popup>}</>);
  }
  return (
    <span className="inline-flex items-center">
      {main}
      <button ref={a.setEl} type="button" disabled={disabled} className={cn('rb-btn rb-chev')} onMouseDown={(e) => e.preventDefault()} onClick={() => a.setOpen(!a.open)} title={title ?? label}>
        <ChevronDownRegular />
      </button>
      {a.open && <Popup anchor={a.el} onClose={() => a.setOpen(false)}>{menu(() => a.setOpen(false))}</Popup>}
    </span>
  );
}

export function Group({ label, children, launcher }: { label: string; children: ReactNode; launcher?: () => void }) {
  return (
    <div className="rb-group">
      <div className="rb-group-body">{children}</div>
      <div className="rb-group-label relative">
        {label}
        {launcher && (
          <button className="absolute right-0 top-0 h-4 w-4 text-[10px] leading-none text-[#616161] hover:bg-[#ebebeb] rounded-sm" onClick={launcher} title="Параметры">⌟</button>
        )}
      </div>
    </div>
  );
}

export function MenuItem({ icon, children, onClick, disabled, checked, hint }: { icon?: ReactNode; children: ReactNode; onClick?: () => void; disabled?: boolean; checked?: boolean; hint?: string }) {
  return (
    <button type="button" className="menu-item" disabled={disabled} onClick={onClick}>
      {icon ?? <span style={{ width: 18 }} className="text-center text-[13px]">{checked ? '✓' : ''}</span>}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-[11px] text-[#808080]">{hint}</span>}
    </button>
  );
}
export const Sep = () => <div className="menu-sep" />;

export function Dialog({ title, onClose, children, footer, width = 420 }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="dlg-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg" style={{ width }} role="dialog" aria-label={title}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-[18px] font-semibold">{title}</h2>
          <button className="rb-btn rb-ic" onClick={onClose} aria-label="Закрыть"><DismissRegular /></button>
        </div>
        <div className="px-5 py-2 overflow-auto thin text-[13px] leading-5 flex-1">{children}</div>
        <div className="flex justify-end gap-2 px-5 py-4">{footer ?? <button className="btn btn-p" onClick={onClose}>Закрыть</button>}</div>
      </div>
    </div>,
    document.body,
  );
}

export function ColorGrid({ colors, onPick, none }: { colors: string[]; onPick: (c: string | undefined) => void; none?: string }) {
  // Word-like layout: [automatic / none] · theme colours (first 20) · standard colours (rest) · "More colours…"
  const theme = colors.length > 30 ? colors.slice(0, 20) : colors;
  const std = colors.length > 30 ? colors.slice(20) : [];
  const sw = (c: string) => (
    <button key={c} title={c} onClick={() => onPick(c)} className="h-[18px] w-[18px] rounded-[3px] border border-black/15 hover:outline hover:outline-2 hover:outline-[#185abd] hover:z-10" style={{ background: c }} />
  );
  return (
    <div className="p-1" style={{ width: 232 }}>
      {none && <MenuItem onClick={() => onPick(undefined)} icon={<span className="inline-block w-[18px] h-[18px] rounded-[3px] border border-black/25 bg-[linear-gradient(135deg,#fff_45%,#d13438_46%,#d13438_54%,#fff_55%)]" />}>{none}</MenuItem>}
      <div className="px-2 pt-1 pb-0.5 text-[11px] text-[#616161]">{std.length ? 'Цвета темы' : 'Цвета'}</div>
      <div className="grid grid-cols-10 gap-[4px] px-2 pb-1">{theme.map(sw)}</div>
      {std.length > 0 && (<><div className="px-2 pt-1 pb-0.5 text-[11px] text-[#616161]">Стандартные цвета</div><div className="grid grid-cols-10 gap-[4px] px-2 pb-1">{std.map(sw)}</div></>)}
      <div className="menu-sep" />
      <label className="menu-item cursor-default relative">
        <span className="inline-block w-[18px] h-[18px] rounded-full border border-black/20 bg-[conic-gradient(#ed1c24,#fff200,#22b14c,#00a2e8,#a349a4,#ed1c24)]" />Другие цвета…
        <input type="color" className="absolute inset-0 opacity-0 w-full h-full cursor-default" onChange={(e) => onPick(e.target.value.toUpperCase())} />
      </label>
    </div>
  );
}

export const PALETTE = [
  '#000000', '#7F7F7F', '#880015', '#ED1C24', '#FF7F27', '#FFF200', '#22B14C', '#00A2E8', '#3F48CC', '#A349A4',
  '#FFFFFF', '#C3C3C3', '#B97A57', '#FFAEC9', '#FFC90E', '#EFE4B0', '#B5E61D', '#99D9EA', '#7092BE', '#C8BFE7',
  '#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050', '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0',
  '#0F4761', '#185ABD', '#1F3864', '#2F5496', '#548235', '#BF8F00', '#C55A11', '#833C0B', '#404040', '#D9D9D9',
];

export const HL_PALETTE = ['#FFFF00', '#00FF00', '#00FFFF', '#FF00FF', '#0000FF', '#FF0000', '#000080', '#008080', '#008000', '#800080', '#800000', '#808000', '#808080', '#C0C0C0', '#000000'];
