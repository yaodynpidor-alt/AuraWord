"use client";
import { ChevronDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Fragment, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type TipInfo = { name: string; desc?: string; shortcut?: string };

function useTip(tip?: TipInfo) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = (e: React.MouseEvent) => {
    if (!tip) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPos({ x: Math.min(r.left, window.innerWidth - 300), y: r.bottom + 6 }), 550);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setPos(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const node =
    pos && tip
      ? createPortal(
          <div className="aw-tip" style={{ left: pos.x, top: pos.y }} role="tooltip">
            <b>
              {tip.name}
              {tip.shortcut ? ` (${tip.shortcut})` : ""}
            </b>
            {tip.desc && <span>{tip.desc}</span>}
          </div>,
          document.body,
        )
      : null;
  return { show, hide, node };
}

export function Popover({
  anchor,
  onClose,
  children,
}: {
  anchor: DOMRect;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ left: anchor.left, top: anchor.bottom + 2, visibility: "hidden" });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = anchor.left;
    let top = anchor.bottom + 2;
    if (left + w > window.innerWidth - 6) left = Math.max(6, window.innerWidth - w - 6);
    if (top + h > window.innerHeight - 6) top = Math.max(6, anchor.top - h - 2);
    setStyle({ left, top });
  }, [anchor]);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("mousedown", down, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("mousedown", down, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);
  return createPortal(
    <div ref={ref} className="aw-menu" style={style} role="menu">
      {children}
    </div>,
    document.body,
  );
}

type BtnProps = {
  icon?: LucideIcon;
  label?: string;
  large?: boolean;
  active?: boolean;
  disabled?: boolean;
  tip?: TipInfo;
  onClick?: () => void;
  onDoubleClick?: () => void;
  menu?: (close: () => void) => ReactNode;
  split?: boolean;
  width?: number;
  iconColor?: string;
  ariaLabel?: string;
};

export function Btn({ icon: Icon, label, large, active, disabled, tip, onClick, onDoubleClick, menu, split, iconColor, ariaLabel }: BtnProps) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const t = useTip(tip);
  const close = useCallback(() => setAnchor(null), []);
  const openMenu = (e: React.MouseEvent) => {
    t.hide();
    const root = (e.currentTarget.closest(".aw-split") ?? e.currentTarget) as HTMLElement;
    setAnchor(anchor ? null : root.getBoundingClientRect());
  };
  const name = ariaLabel ?? tip?.name ?? label;
  const iconEl = Icon ? <Icon size={large ? 24 : 16} strokeWidth={1.6} color={iconColor} aria-hidden /> : null;
  const pop = anchor && menu ? (
    <Popover anchor={anchor} onClose={close}>
      {menu(close)}
    </Popover>
  ) : null;
  if (menu && split) {
    return (
      <span className={`aw-split ${large ? "large" : ""}`}>
        <button
          className={`aw-btn main ${active ? "active" : ""}`}
          disabled={disabled}
          onClick={onClick}
          onDoubleClick={onDoubleClick}
          onMouseEnter={t.show}
          onMouseLeave={t.hide}
          aria-label={name}
          aria-pressed={active}
        >
          {iconEl}
        </button>
        <button className={`aw-btn arrow ${anchor ? "pressed" : ""}`} disabled={disabled} onClick={openMenu} aria-label={`${name}: меню`} aria-haspopup="menu" aria-expanded={!!anchor}>
          {large && label ? <span>{label}</span> : null}
          <ChevronDown size={10} aria-hidden />
        </button>
        {t.node}
        {pop}
      </span>
    );
  }
  return (
    <>
      <button
        className={`aw-btn ${large ? "large" : ""} ${active ? "active" : ""} ${anchor ? "pressed" : ""} ${!large && label ? "labelled" : ""}`}
        disabled={disabled}
        onClick={menu ? openMenu : onClick}
        onDoubleClick={onDoubleClick}
        onMouseEnter={t.show}
        onMouseLeave={t.hide}
        aria-label={name}
        aria-pressed={active}
        aria-haspopup={menu ? "menu" : undefined}
        aria-expanded={menu ? !!anchor : undefined}
      >
        {iconEl}
        {label && <span>{label}</span>}
        {menu && <ChevronDown size={10} aria-hidden />}
      </button>
      {t.node}
      {pop}
    </>
  );
}

export function MenuItem({
  icon: Icon,
  label,
  shortcut,
  onClick,
  disabled,
  checked,
  close,
  note,
}: {
  icon?: LucideIcon;
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  checked?: boolean;
  close?: () => void;
  note?: string;
}) {
  return (
    <button
      className={`aw-mi ${checked ? "checked" : ""}`}
      disabled={disabled}
      role="menuitem"
      title={note}
      onClick={() => {
        close?.();
        onClick();
      }}
    >
      {Icon ? <Icon size={16} strokeWidth={1.6} /> : <span style={{ width: 16 }} />}
      <span>{label}</span>
      {shortcut && <span className="sc">{shortcut}</span>}
    </button>
  );
}

export const MenuSep = () => <div className="aw-menu-sep" role="separator" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => <div className="aw-menu-label">{children}</div>;

export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="aw-group" role="group" aria-label={label}>
      <div className="aw-group-body">{children}</div>
      <div className="aw-group-label">{label}</div>
    </div>
  );
}
export const Col = ({ children }: { children: ReactNode }) => <div className="aw-col">{children}</div>;
export const Row = ({ children }: { children: ReactNode }) => <div className="aw-row">{children}</div>;
export const Sep = () => <div className="aw-sep" />;

const THEME = ["#ffffff", "#000000", "#e7e6e6", "#44546a", "#4472c4", "#ed7d31", "#a5a5a5", "#ffc000", "#5b9bd5", "#70ad47"];
const SHADES = [
  ["#f2f2f2", "#7f7f7f", "#d0cece", "#d6dce5", "#d9e2f3", "#fbe5d6", "#ededed", "#fff2cc", "#deeaf6", "#e2f0d9"],
  ["#d9d9d9", "#595959", "#aeaaaa", "#adb9ca", "#b4c7e7", "#f8cbad", "#dbdbdb", "#ffe599", "#bdd7ee", "#c5e0b4"],
  ["#bfbfbf", "#404040", "#757171", "#8497b0", "#8faadc", "#f4b183", "#c9c9c9", "#ffd966", "#9dc3e6", "#a9d18e"],
  ["#a6a6a6", "#262626", "#3b3838", "#333f50", "#2f5496", "#c55a11", "#7b7b7b", "#bf9000", "#2e75b6", "#538135"],
];
const STANDARD = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];

export function ColorMenu({
  onPick,
  recent = [],
  noneLabel,
  close,
}: {
  onPick: (c: string | null) => void;
  recent?: string[];
  noneLabel?: string;
  close: () => void;
}) {
  const pick = (c: string | null) => {
    onPick(c);
    close();
  };
  const sw = (c: string) => <button key={c} className="aw-swatch" style={{ background: c }} title={c} aria-label={c} onClick={() => pick(c)} />;
  return (
    <div style={{ width: 218 }}>
      {noneLabel && <MenuItem label={noneLabel} onClick={() => onPick(null)} close={close} />}
      <MenuLabel>Цвета темы</MenuLabel>
      <div className="aw-swatches">
        {THEME.map(sw)}
        {SHADES.flat().map(sw)}
      </div>
      <MenuLabel>Стандартные цвета</MenuLabel>
      <div className="aw-swatches">{STANDARD.map(sw)}</div>
      {recent.length > 0 && (
        <>
          <MenuLabel>Последние цвета</MenuLabel>
          <div className="aw-swatches">{recent.slice(0, 10).map(sw)}</div>
        </>
      )}
      <MenuSep />
      <label className="aw-mi" style={{ cursor: "pointer" }}>
        <span style={{ width: 16 }} />
        <span>Другие цвета…</span>
        <input type="color" style={{ marginLeft: "auto" }} onChange={(e) => pick(e.target.value)} aria-label="Другие цвета" />
      </label>
    </div>
  );
}

export function Dialog({
  title,
  width = 520,
  onClose,
  onOk,
  okLabel = "OK",
  cancelLabel = "Отмена",
  children,
  extra,
  hideCancel,
}: {
  title: string;
  width?: number;
  onClose: () => void;
  onOk?: () => void;
  okLabel?: string;
  cancelLabel?: string;
  children: ReactNode;
  extra?: ReactNode;
  hideCancel?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button.primary")?.focus();
    return () => {
      if (prev && !prev.isContentEditable) prev.focus?.();
    };
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    } else if (e.key === "Enter" && onOk && (e.target as HTMLElement).tagName !== "TEXTAREA" && (e.target as HTMLElement).tagName !== "BUTTON") {
      e.preventDefault();
      onOk();
    } else if (e.key === "Tab" && ref.current) {
      const f = Array.from(ref.current.querySelectorAll<HTMLElement>("input,select,textarea,button:not(:disabled)")).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  return createPortal(
    <div className="aw-dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="aw-dialog" style={{ width }} role="dialog" aria-modal="true" aria-label={title} onKeyDown={onKey} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <span>{title}</span>
          <button className="aw-btn" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </header>
        <div className="body">{children}</div>
        <footer>
          {extra}
          <span style={{ flex: 1 }} />
          {onOk && (
            <button className="aw-pbtn primary" onClick={onOk}>
              {okLabel}
            </button>
          )}
          {!hideCancel && (
            <button className="aw-pbtn" onClick={onClose}>
              {onOk ? cancelLabel : "Закрыть"}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}

export function Joined({ items }: { items: ReactNode[] }) {
  return (
    <>
      {items.map((x, i) => (
        <Fragment key={i}>{x}</Fragment>
      ))}
    </>
  );
}
