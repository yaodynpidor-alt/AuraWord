import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";

/* ---------------- Popover / dropdown ---------------- */
export function Pop({
  trigger,
  children,
  className = "",
  menuClass = "",
  align = "left",
}: {
  trigger: (p: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  className?: string;
  menuClass?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    const m = menu.current?.getBoundingClientRect();
    const mw = m?.width ?? 200;
    const mh = m?.height ?? 200;
    let left = align === "right" ? r.right - mw : r.left;
    left = Math.max(4, Math.min(left, window.innerWidth - mw - 4));
    let top = r.bottom + 2;
    if (top + mh > window.innerHeight - 4) top = Math.max(4, r.top - mh - 2);
    setPos({ left, top });
  }, [open, align]);

  return (
    <span ref={wrap} className={"inline-flex " + className}>
      {trigger({
        open,
        toggle: () => {
          setPos(null);
          setOpen((o) => !o);
        },
      })}
      {open && (
        <div
          ref={menu}
          className={"menu-pop " + menuClass}
          style={{ position: "fixed", left: pos?.left ?? -9999, top: pos?.top ?? -9999, zIndex: 1000 }}
          onClick={(e) => e.stopPropagation()}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </span>
  );
}

export function MenuItem({
  icon,
  label,
  onClick,
  chevron,
  danger,
  checked,
  disabled,
  iconColor,
  hint,
}: {
  icon?: string;
  label: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  iconColor?: string;
  hint?: string;
}) {
  return (
    <button className={"menu-item" + (danger ? " danger" : "")} disabled={disabled} onClick={onClick}>
      <span className="mi-ic">{icon ? <Icon name={icon} size={18} color={danger ? "#c4314b" : iconColor} /> : checked ? <Icon name="check" size={14} /> : null}</span>
      <span className="mi-label">{label}</span>
      {hint && <span className="mi-hint">{hint}</span>}
      {chevron && <Icon name="chevR" size={12} color="#616161" />}
    </button>
  );
}
export const MenuSep = () => <div className="menu-sep" />;

/* ---------------- Ribbon primitives ---------------- */
export function Group({ label, children, launcher, onLauncher }: { label: string; children: ReactNode; launcher?: boolean; onLauncher?: () => void }) {
  return (
    <div className="rb-group">
      <div className="rb-group-body">{children}</div>
      <div className="rb-group-label">
        {label}
        {launcher && (
          <button className="rb-launcher" onClick={onLauncher} title="Параметры группы">
            <svg width="9" height="9" viewBox="0 0 9 9" fill="none" stroke="#616161" strokeWidth="1">
              <path d="M1 1h4M1 1v4M8 4v4H4M8 8 4.500 4.500" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

export function Big({
  icon,
  label,
  onClick,
  active,
  disabled,
  chev,
  color,
  minW,
  title,
}: {
  icon: string;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  chev?: boolean;
  color?: string;
  minW?: number;
  title?: string;
}) {
  const lines = label.split("\n");
  const inline = chev && lines.length > 1;
  return (
    <button
      className={"rb-big" + (active ? " is-active" : "")}
      disabled={disabled}
      onClick={onClick}
      title={title ?? label.replace("\n", " ")}
      style={minW ? { minWidth: minW } : undefined}
    >
      <span className="rb-big-ic">
        <Icon name={icon} size={24} color={color} sw={1.1} />
      </span>
      <span className="rb-big-lbl">
        {lines.map((l, i) => (
          <span key={i} className="block">
            {l}
            {inline && i === lines.length - 1 && <Icon name="chevD" size={9} sw={1.4} className="inline-chev" />}
          </span>
        ))}
        {chev && !inline && <Icon name="chevD" size={9} sw={1.4} className="below-chev" />}
      </span>
    </button>
  );
}

export function Sq({
  icon,
  onClick,
  active,
  disabled,
  title,
  color,
  children,
  w,
}: {
  icon?: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  color?: string;
  children?: ReactNode;
  w?: number;
}) {
  return (
    <button className={"rb-sq" + (active ? " is-active" : "")} disabled={disabled} onClick={onClick} title={title} style={w ? { width: w } : undefined}>
      {icon && <Icon name={icon} size={18} color={color} />}
      {children}
    </button>
  );
}

export function Chev({ title = "Больше параметров", onClick, open }: { title?: string; onClick?: () => void; open?: boolean }) {
  return (
    <button className={"rb-chev" + (open ? " is-open" : "")} onClick={onClick} title={title}>
      <Icon name="chevD" size={9} sw={1.4} />
    </button>
  );
}

/** icon button + attached chevron dropdown trigger */
export function Split({
  icon,
  title,
  onMain,
  active,
  color,
  barColor,
  menu,
}: {
  icon: string;
  title: string;
  onMain?: () => void;
  active?: boolean;
  color?: string;
  barColor?: string;
  menu: (close: () => void) => ReactNode;
}) {
  return (
    <span className="rb-split">
      <button className={"rb-sq" + (active ? " is-active" : "")} onClick={onMain} title={title}>
        <span className="relative inline-flex flex-col items-center">
          <Icon name={icon} size={18} color={color} />
          {barColor && <span className="color-bar" style={{ background: barColor }} />}
        </span>
      </button>
      <Pop trigger={({ toggle, open }) => <Chev title={title} onClick={toggle} open={open} />}>{menu}</Pop>
    </span>
  );
}

export function SmallRow({ icon, label, onClick, disabled, color, chev, title }: { icon: string; label: string; onClick?: () => void; disabled?: boolean; color?: string; chev?: boolean; title?: string }) {
  return (
    <button className="rb-row" onClick={onClick} disabled={disabled} title={title ?? label}>
      <Icon name={icon} size={16} color={color} />
      <span>{label}</span>
      {chev && <Icon name="chevD" size={8} sw={1.4} />}
    </button>
  );
}

export function Sep() {
  return <span className="rb-vsep" />;
}

export const PALETTE = [
  ["#000000", "#7f7f7f", "#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"],
  ["#ffffff", "#d9d9d9", "#f4cccc", "#fce5cd", "#fff2cc", "#d9ead3", "#d0e0e3", "#cfe2f3", "#d9d2e9", "#ead1dc", "#bfbfbf", "#595959"],
];

export function ColorGrid({ onPick, noneLabel, close }: { onPick: (c: string | null) => void; noneLabel?: string; close: () => void }) {
  return (
    <div className="p-2" style={{ width: 188 }}>
      <div className="grid grid-cols-12 gap-[3px]">
        {PALETTE.flat().map((c) => (
          <button
            key={c}
            className="color-cell"
            style={{ background: c }}
            title={c}
            onClick={() => {
              onPick(c);
              close();
            }}
          />
        ))}
      </div>
      {noneLabel && (
        <button
          className="menu-item mt-1"
          onClick={() => {
            onPick(null);
            close();
          }}
        >
          <span className="mi-label">{noneLabel}</span>
        </button>
      )}
    </div>
  );
}

export function Spin({ label, icon, value, unit, onChange, step, min = 0, max = 999 }: { label: string; icon: string; value: number; unit: string; onChange: (v: number) => void; step: number; min?: number; max?: number }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? `${String(Math.round(value * 100) / 100).replace(".", ",")} ${unit}`;
  const commit = (raw: string) => {
    const n = parseFloat(raw.replace(",", ".").replace(/[^\d.\-]/g, ""));
    if (!isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
    setText(null);
  };
  const bump = (d: number) => onChange(Math.min(max, Math.max(min, Math.round((value + d) * 100) / 100)));
  return (
    <label className="rb-spin-row">
      <Icon name={icon} size={16} color="#444" />
      <span className="rb-spin-label">{label}</span>
      <span className="rb-spin">
        <input
          value={shown}
          onFocus={(e) => {
            setText(String(value).replace(".", ","));
            e.target.select();
          }}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "ArrowUp") bump(step);
            if (e.key === "ArrowDown") bump(-step);
          }}
        />
        <span className="rb-spin-btns">
          <button tabIndex={-1} onClick={() => bump(step)}>
            <Icon name="spinUp" size={8} sw={1.4} />
          </button>
          <button tabIndex={-1} onClick={() => bump(-step)}>
            <Icon name="spinDown" size={8} sw={1.4} />
          </button>
        </span>
      </span>
    </label>
  );
}
