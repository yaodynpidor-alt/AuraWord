import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { tr, useUiLang, type UiLang } from "./i18n";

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
          style={{ position: "fixed", left: pos?.left ?? -9999, top: pos?.top ?? -9999, zIndex: 1600 }}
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
  const lang = useUiLang();
  const shownLabel = typeof label === "string" ? tr(lang, label) : label;
  const shownHint = hint ? tr(lang, hint) : undefined;
  return (
    <button className={"menu-item" + (danger ? " danger" : "")} disabled={disabled} onClick={onClick}>
      <span className="mi-ic">{icon ? <Icon name={icon} size={20} color={danger ? "#c4314b" : iconColor} /> : checked ? <Icon name="check" size={16} /> : null}</span>
      <span className="mi-label">{shownLabel}</span>
      {shownHint && <span className="mi-hint">{shownHint}</span>}
      {chevron && <Icon name="chevR" size={14} color="#616161" className="mi-chev" />}
    </button>
  );
}
export const MenuSep = () => <div className="menu-sep" />;

/* ---------------- Ribbon primitives ----------------
 * Button variant system (all geometry lives in index.css, section "BUTTON SYSTEM"):
 *   ribbon-large        <Big>        70px tall, 28px icon, 1–2 line label, optional chevron line
 *   ribbon-large-split  <BigSplit>   main action + chevron zone, one rounded component
 *   ribbon-icon         <Sq>         28x26 icon button (20px glyph / TextIcon)
 *   ribbon-split        <Split>      28x26 main + 18x26 chevron, shared radius, one hover frame
 *   ribbon-drop         <DropSq>     icon/text + inline chevron in one 40x26 button
 *   ribbon-row          <SmallRow>   24px row, 18px icon column, 12px label
 *   ribbon-combo        .rb-combo / .rb-select / <Spin>   24px fields
 *   dropdown-item       <MenuItem>   32px menu row
 *   dialog-action       .btn / .btn.primary
 *   pane-action         .pane-head .x, .nav-item
 *   statusbar-control   .sb-btn / .sb-view / .sb-zoom
 */
export function Group({ label, children, launcher, onLauncher, align = "center" }: { label: string; children: ReactNode; launcher?: boolean; onLauncher?: () => void; /** "center" (default): free space left by a wider label is split evenly; "start": content is pinned left */ align?: "center" | "start" }) {
  const lang = useUiLang();
  const shownLabel = tr(lang, label);
  const groupOptsLabel = tr(lang, "Параметры группы");
  return (
    <div className="rb-group" role="group" aria-label={shownLabel} data-align={align}>
      <div className="rb-group-body">{children}</div>
      <div className="rb-group-label">
        <span>{shownLabel}</span>
        {launcher && (
          <button className="rb-launcher" onClick={onLauncher} title={groupOptsLabel} aria-label={`${groupOptsLabel}: ${shownLabel}`}>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#616161" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M1.5 1.5h3.5M1.5 1.5v3.5M8.5 5v3.5H5M8.5 8.5 4.8 4.8" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

/** chevron glyph used by every dropdown affordance (≈7x3.5px) */
export const ChevIcon = ({ className }: { className?: string }) => <Icon name="chevD" size={13} sw={1} className={className} />;

/** ribbon-large */
export function Big({
  icon,
  label,
  onClick,
  active,
  disabled,
  chev,
  open,
  color,
  title,
}: {
  icon: string;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  chev?: boolean;
  open?: boolean;
  color?: string;
  minW?: number;
  title?: string;
}) {
  const lang = useUiLang();
  const shownLabel = tr(lang, label);
  const shownTitle = title ? tr(lang, title) : shownLabel.replace(/\s*\n\s*/g, " ");
  const lines = shownLabel.split("\n");
  const inline = chev && lines.length > 1; // chevron sits at the end of the last line of a 2-line label
  return (
    <button
      className={"rb-big" + (active ? " is-active" : "") + (open ? " is-open" : "")}
      disabled={disabled}
      onClick={onClick}
      title={shownTitle}
      aria-expanded={chev ? !!open : undefined}
      aria-pressed={active === undefined ? undefined : !!active}
    >
      <span className="rb-big-ic">
        <Icon name={icon} size={28} color={color} />
      </span>
      <span className="rb-big-lbl">
        {lines.map((l, i) => (
          <span key={i} className="rb-big-line">
            {l}
            {inline && i === lines.length - 1 && <ChevIcon className="inline-chev" />}
          </span>
        ))}
        {chev && !inline && (
          <span className="rb-big-line rb-big-chevline">
            <ChevIcon />
          </span>
        )}
      </span>
    </button>
  );
}

/** ribbon-large-split: top = action, bottom chevron zone = menu; one outline, one radius */
export function BigSplit({
  icon,
  label,
  title,
  onMain,
  active,
  disabled,
  color,
  menu,
  menuTitle = "Параметры",
}: {
  icon: string;
  label: string;
  title?: string;
  onMain?: () => void;
  active?: boolean;
  disabled?: boolean;
  color?: string;
  menu: (close: () => void) => ReactNode;
  menuTitle?: string;
}) {
  const lang = useUiLang();
  const shownLabel = tr(lang, label);
  const shownTitle = title ? tr(lang, title) : shownLabel.replace(/\s*\n\s*/g, " ");
  const shownMenuTitle = tr(lang, menuTitle);
  const lines = shownLabel.split("\n");
  return (
    <span className="rb-bigsplit">
      <button className={"rb-bigsplit-main" + (active ? " is-active" : "")} disabled={disabled} onClick={onMain} title={shownTitle} aria-pressed={active === undefined ? undefined : !!active}>
        <span className="rb-big-ic">
          <Icon name={icon} size={28} color={color} />
        </span>
        <span className="rb-big-lbl">
          {lines.map((l, i) => (
            <span key={i} className="rb-big-line">{l}</span>
          ))}
        </span>
      </button>
      <Pop trigger={({ toggle, open }) => (
        <button className={"rb-bigsplit-chev" + (open ? " is-open" : "")} onClick={toggle} title={shownMenuTitle} aria-label={shownMenuTitle} aria-expanded={open} disabled={disabled}>
          <ChevIcon />
        </button>
      )}>{menu}</Pop>
    </span>
  );
}

/** Authentic Word formatting glyphs localized per interface language (e.g., Ж/К/Ч in RU/UK, B/I/U in EN, F/K/U in DE, G/I/S in FR). */
export function formatGlyphs(lang: UiLang): { bold: string; italic: string; underline: string } {
  switch (lang) {
    case "ru":
    case "uk":
      return { bold: "Ж", italic: "К", underline: "Ч" };
    case "de":
      return { bold: "F", italic: "K", underline: "U" };
    case "fr":
      return { bold: "G", italic: "I", underline: "S" };
    case "es":
      return { bold: "N", italic: "K", underline: "S" };
    case "it":
      return { bold: "G", italic: "C", underline: "S" };
    case "pt":
      return { bold: "N", italic: "I", underline: "S" };
    case "tr":
      return { bold: "K", italic: "T", underline: "A" };
    default:
      return { bold: "B", italic: "I", underline: "U" };
  }
}

/** Glyphs for text-based commands, drawn in one box so that baseline, cap-height and weight are identical */
export function TextIcon({ kind }: { kind: "bold" | "italic" | "underline" | "strike" | "sub" | "sup" | "case" }) {
  const g = formatGlyphs(useUiLang());
  switch (kind) {
    case "bold": return <span className="ti ti-b" aria-hidden>{g.bold}</span>;
    case "italic": return <span className="ti ti-i" aria-hidden>{g.italic}</span>;
    case "underline": return <span className="ti ti-u" aria-hidden>{g.underline}</span>;
    case "strike": return <span className="ti ti-s" aria-hidden>abc</span>;
    case "sub": return <span className="ti" aria-hidden>x<sub>2</sub></span>;
    case "sup": return <span className="ti" aria-hidden>x<sup>2</sup></span>;
    case "case": return <span className="ti ti-case" aria-hidden>Ab</span>;
  }
}

/** ribbon-icon */
export function Sq({
  icon,
  onClick,
  active,
  disabled,
  title,
  color,
  children,
  iconSize = 20,
}: {
  icon?: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  color?: string;
  children?: ReactNode;
  w?: number;
  iconSize?: number;
}) {
  return (
    <button className={"rb-sq" + (active ? " is-active" : "")} disabled={disabled} onClick={onClick} title={tr(useUiLang(), title)} aria-label={tr(useUiLang(), title)} aria-pressed={active === undefined ? undefined : !!active}>
      {icon && <Icon name={icon} size={iconSize} color={color} />}
      {children}
    </button>
  );
}

/** ribbon-drop: single button with inline chevron (e.g. «Ab ⌄» change case) */
export function DropSq({ title, open, onClick, children }: { title: string; open?: boolean; onClick?: () => void; children: ReactNode }) {
  const shown = tr(useUiLang(), title);
  return (
    <button className={"rb-sq rb-drop" + (open ? " is-open" : "")} onClick={onClick} title={shown} aria-label={shown} aria-expanded={!!open}>
      {children}
      <ChevIcon />
    </button>
  );
}

export function Chev({ title = "Больше параметров", onClick, open }: { title?: string; onClick?: () => void; open?: boolean }) {
  const lang = useUiLang();
  const shownTitle = tr(lang, title);
  return (
    <button className={"rb-chev" + (open ? " is-open" : "")} onClick={onClick} title={shownTitle} aria-label={shownTitle} aria-expanded={!!open}>
      <ChevIcon />
    </button>
  );
}

/** ribbon-split: icon button + attached chevron dropdown trigger */
export function Split({
  icon,
  title,
  onMain,
  active,
  color,
  barColor,
  narrow,
  menu,
}: {
  icon: string;
  title: string;
  onMain?: () => void;
  active?: boolean;
  color?: string;
  barColor?: string;
  /** tighter chevron zone (14px) used by list-level / spacing splits in the Reference */
  narrow?: boolean;
  menu: (close: () => void) => ReactNode;
}) {
  const lang = useUiLang();
  const shown = tr(lang, title);
  return (
    <span className={"rb-split" + (narrow ? " narrow" : "")}>
      <button className={"rb-sq rb-split-main" + (active ? " is-active" : "")} onClick={onMain} title={shown} aria-label={shown} aria-pressed={active === undefined ? undefined : !!active}>
        <Icon name={icon} size={20} color={color} />
        {barColor && <span className="color-bar" style={{ background: barColor }} />}
      </button>
      <Pop trigger={({ toggle, open }) => <Chev title={`${shown} — ${tr(lang, "Параметры")}`} onClick={toggle} open={open} />}>{menu}</Pop>
    </span>
  );
}

/** ribbon-row */
export function SmallRow({ icon, label, onClick, disabled, color, chev, open, title }: { icon: string; label: string; onClick?: () => void; disabled?: boolean; color?: string; chev?: boolean; open?: boolean; title?: string }) {
  const lang = useUiLang();
  const shownLabel = tr(lang, label);
  const shownTitle = tr(lang, title ?? label);
  return (
    <button className={"rb-row" + (open ? " is-open" : "")} onClick={onClick} disabled={disabled} title={shownTitle} aria-expanded={chev ? !!open : undefined}>
      <span className="rb-row-ic"><Icon name={icon} size={18} color={color} /></span>
      <span className="rb-row-lbl">{shownLabel}</span>
      {chev && <ChevIcon className="rb-row-chev" />}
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
  const lang = useUiLang();
  return (
    <div className="p-2" style={{ width: 205 }}>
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
          <span className="mi-label">{tr(lang, noneLabel)}</span>
        </button>
      )}
    </div>
  );
}

export function Spin({ label, icon, value, unit, onChange, step, min = 0, max = 999 }: { label: string; icon: string; value: number; unit: string; onChange: (v: number) => void; step: number; min?: number; max?: number }) {
  const lang = useUiLang();
  const shownUnit = tr(lang, unit);
  const dec = lang === "en" ? "." : ",";
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? `${String(Math.round(value * 100) / 100).replace(".", dec)} ${shownUnit}`;
  const commit = (raw: string) => {
    const n = parseFloat(raw.replace(",", ".").replace(/[^\d.\-]/g, ""));
    if (!isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
    setText(null);
  };
  const bump = (d: number) => onChange(Math.min(max, Math.max(min, Math.round((value + d) * 100) / 100)));
  return (
    <label className="rb-spin-row">
      <Icon name={icon} size={18} color="#444" />
      <span className="rb-spin-label">{tr(lang, label)}</span>
      <span className="rb-spin">
        <input
          value={shown}
          onFocus={(e) => {
            setText(String(value).replace(".", dec));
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
          <button tabIndex={-1} aria-label={tr(lang, "Больше")} onClick={() => bump(step)}>
            <Icon name="spinUp" size={10} sw={1} />
          </button>
          <button tabIndex={-1} aria-label={tr(lang, "Меньше")} onClick={() => bump(-step)}>
            <Icon name="spinDown" size={10} sw={1} />
          </button>
        </span>
      </span>
    </label>
  );
}

/** No network back-end exists, so feedback is stored on this device only — and the message says exactly that. */
export function saveFeedbackLocally(text: string): string {
  try {
    const list = JSON.parse(localStorage.getItem("aura.feedback") || "[]");
    list.push({ t: Date.now(), text });
    localStorage.setItem("aura.feedback", JSON.stringify(list));
    return "Отзыв сохранён локально на этом устройстве (офлайн-режим)";
  } catch {
    return "Не удалось сохранить отзыв";
  }
}
