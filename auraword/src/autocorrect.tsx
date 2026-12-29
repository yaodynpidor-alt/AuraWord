import { useEffect, useState } from "react";
import type { AppCtx } from "./types";
import { Icon } from "./icons";

export interface AutoCorrectRule {
  from: string;
  to: string;
}

export interface AutoCorrectPrefs {
  enabled: boolean;
  smartQuotes: boolean;
  quoteStyle: "ru" | "en";
  autoLists: boolean;
  autoBorders: boolean;
  autoLinks: boolean;
  symbols: boolean;
  rules: AutoCorrectRule[];
}

const KEY = "aura.autocorrect";

export const DEFAULT_SYMBOL_RULES: AutoCorrectRule[] = [
  { from: "--", to: "—" },
  { from: "...", to: "…" },
  { from: "(c)", to: "©" },
  { from: "(C)", to: "©" },
  { from: "(r)", to: "®" },
  { from: "(R)", to: "®" },
  { from: "(tm)", to: "™" },
  { from: "(TM)", to: "™" },
  { from: "->", to: "→" },
  { from: "<-", to: "←" },
  { from: "=>", to: "⇒" },
  { from: "!=", to: "≠" },
  { from: "<=", to: "≤" },
  { from: ">=", to: "≥" },
  { from: "+-", to: "±" },
];

export const DEFAULT_AC_PREFS: AutoCorrectPrefs = {
  enabled: true,
  smartQuotes: true,
  quoteStyle: "ru",
  autoLists: true,
  autoBorders: true,
  autoLinks: true,
  symbols: true,
  rules: [],
};

export function loadAutoCorrectPrefs(): AutoCorrectPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw && typeof raw === "object") return { ...DEFAULT_AC_PREFS, ...raw, rules: Array.isArray(raw.rules) ? raw.rules : [] };
  } catch { /* ignore */ }
  return { ...DEFAULT_AC_PREFS };
}

export function saveAutoCorrectPrefs(prefs: AutoCorrectPrefs) {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

/** Handles smart quotes, symbol replacements, auto lists, auto borders, and URL→hyperlink while typing inside the editor. */
export function tryAutoCorrectOnKey(e: KeyboardEvent, root: HTMLElement): boolean {
  const prefs = loadAutoCorrectPrefs();
  if (!prefs.enabled) return false;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.startContainer)) return false;

  // 1) Smart quotes when typing straight quote `"`
  if (prefs.smartQuotes && e.key === '"') {
    let prevChar = "";
    if (r.startContainer.nodeType === 3 && r.startOffset > 0) {
      prevChar = (r.startContainer as Text).data[r.startOffset - 1];
    }
    const isOpen = !prevChar || /[\s(\[{—–]/.test(prevChar);
    const ch = prefs.quoteStyle === "ru" ? (isOpen ? "«" : "»") : (isOpen ? "“" : "”");
    e.preventDefault();
    document.execCommand("insertText", false, ch);
    return true;
  }

  // 2) Auto borders on Enter (`---`, `===`, `___`)
  if (prefs.autoBorders && e.key === "Enter") {
    const blk = (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : (r.startContainer as HTMLElement))?.closest("p,div") as HTMLElement | null;
    if (blk && root.contains(blk) && !blk.closest("td,th")) {
      const txt = (blk.textContent || "").trim();
      if (/^[-=_*]{3,}$/.test(txt)) {
        e.preventDefault();
        const ch = txt[0];
        blk.textContent = "";
        blk.style.borderBottom = ch === "=" ? "2.25pt double #333" : ch === "_" ? "1.5pt solid #333" : ch === "*" ? "1.5pt dotted #555" : "0.75pt solid #666";
        blk.style.paddingBottom = "2pt";
        blk.style.marginBottom = "6pt";
        const p = document.createElement("p");
        p.innerHTML = "<br>";
        blk.after(p);
        const nr = document.createRange();
        nr.setStart(p, 0);
        nr.collapse(true);
        sel.removeAllRanges();
        sel.addRange(nr);
        return true;
      }
    }
  }

  // 3) On Space: auto-list (`- `, `* `, `1. `), symbol/user autocorrect, and URL auto-hyperlink
  if (e.key === " " && r.startContainer.nodeType === 3) {
    const txtNode = r.startContainer as Text;
    const before = txtNode.data.slice(0, r.startOffset);
    const blk = txtNode.parentElement?.closest("p,div") as HTMLElement | null;

    if (prefs.autoLists && blk && root.contains(blk) && !blk.closest("li,td,th")) {
      const trimmed = (blk.textContent || "").slice(0, r.startOffset).trim();
      if (trimmed === "-" || trimmed === "*" || trimmed === "•") {
        e.preventDefault();
        txtNode.data = txtNode.data.slice(r.startOffset);
        document.execCommand("insertUnorderedList");
        return true;
      }
      if (/^\d+[.)]$/.test(trimmed)) {
        e.preventDefault();
        const startNum = parseInt(trimmed, 10) || 1;
        txtNode.data = txtNode.data.slice(r.startOffset);
        document.execCommand("insertOrderedList");
        const ol = window.getSelection()?.anchorNode?.parentElement?.closest("ol") as HTMLOListElement | null;
        if (ol && startNum > 1) ol.start = startNum;
        return true;
      }
    }

    // Symbol + custom rules matching trailing token before Space
    const rules = [...prefs.rules, ...(prefs.symbols ? DEFAULT_SYMBOL_RULES : [])];
    for (const rule of rules) {
      if (!rule.from) continue;
      if (before.endsWith(rule.from)) {
        const start = r.startOffset - rule.from.length;
        const prev = start > 0 ? before[start - 1] : " ";
        // Avoid replacing inside words for alphabetic rules
        if (/^[a-zа-я0-9]/i.test(rule.from) && /[a-zа-я0-9]/i.test(prev)) continue;
        const replRange = document.createRange();
        replRange.setStart(txtNode, start);
        replRange.setEnd(txtNode, r.startOffset);
        sel.removeAllRanges();
        sel.addRange(replRange);
        e.preventDefault();
        document.execCommand("insertText", false, rule.to + " ");
        return true;
      }
    }

    // URL → hyperlink
    if (prefs.autoLinks && !txtNode.parentElement?.closest("a")) {
      const m = before.match(/(https?:\/\/[^\s]+|www\.[^\s]+)$/i);
      if (m) {
        const url = m[1];
        const href = url.startsWith("http") ? url : "https://" + url;
        const start = r.startOffset - url.length;
        const replRange = document.createRange();
        replRange.setStart(txtNode, start);
        replRange.setEnd(txtNode, r.startOffset);
        sel.removeAllRanges();
        sel.addRange(replRange);
        e.preventDefault();
        const esc = url.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        document.execCommand("insertHTML", false, `<a href="${href.replace(/"/g, "&quot;")}">${esc}</a>&nbsp;`);
        return true;
      }
    }
  }

  return false;
}

export function AutoCorrectModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [prefs, setPrefs] = useState<AutoCorrectPrefs>(() => loadAutoCorrectPrefs());
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const up = <K extends keyof AutoCorrectPrefs>(k: K, v: AutoCorrectPrefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));

  const addRule = () => {
    if (!from.trim() || !to) return;
    setPrefs((p) => ({
      ...p,
      rules: [...p.rules.filter((r) => r.from !== from.trim()), { from: from.trim(), to }],
    }));
    setFrom("");
    setTo("");
  };

  const save = () => {
    saveAutoCorrectPrefs(prefs);
    ctx.toast("Параметры автозамены и автоформата сохранены");
    onClose();
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 540 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Автозамена и автоформат при вводе</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="modal-body" style={{ gap: 10, maxHeight: "68vh", overflow: "auto" }}>
          <label className="flex items-center gap-2 text-[12px] font-medium">
            <input type="checkbox" checked={prefs.enabled} onChange={(e) => up("enabled", e.target.checked)} />
            Включить автозамену при вводе текста
          </label>

          <div className="aw-fieldset flex flex-col gap-2 text-[12px]">
            <div className="aw-fieldset-title">Автоформат при вводе</div>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={prefs.smartQuotes} onChange={(e) => up("smartQuotes", e.target.checked)} />
                Заменять прямые кавычки на парные
              </label>
              <select className="aw-inp w-36" value={prefs.quoteStyle} onChange={(e) => up("quoteStyle", e.target.value as "ru" | "en")}>
                <option value="ru">«Ёлочки» (RU)</option>
                <option value="en">“Лапки” (EN)</option>
              </select>
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.autoLists} onChange={(e) => up("autoLists", e.target.checked)} />Автоматические списки (- , * , 1. )</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.autoBorders} onChange={(e) => up("autoBorders", e.target.checked)} />Автоматические линии границ (---, ===, ___ + Enter)</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.autoLinks} onChange={(e) => up("autoLinks", e.target.checked)} />Преобразовывать интернет-адреса в гиперссылки</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={prefs.symbols} onChange={(e) => up("symbols", e.target.checked)} />Замена символов (-- → —, ... → …, (c) → ©, -&gt; → →)</label>
          </div>

          <div className="aw-fieldset flex flex-col gap-2 text-[12px]">
            <div className="aw-fieldset-title">Пользовательские правила замены</div>
            <div className="flex gap-2">
              <input className="aw-inp flex-1" placeholder="Заменять (напр. д-р)" value={from} onChange={(e) => setFrom(e.target.value)} />
              <span className="self-center text-[#616161]">→</span>
              <input className="aw-inp flex-1" placeholder="На (напр. доктор)" value={to} onChange={(e) => setTo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addRule(); }} />
              <button className="btn" onClick={addRule}>Добавить</button>
            </div>
            {prefs.rules.length === 0 ? (
              <div className="text-[11px] text-[#616161]">Пользовательских правил пока нет.</div>
            ) : (
              <div className="flex flex-col gap-1 max-h-36 overflow-auto">
                {prefs.rules.map((r) => (
                  <div key={r.from} className="flex items-center justify-between px-2 py-1 rounded bg-[#f7f7f7] border border-[#e6e6e6]">
                    <span><b>{r.from}</b> → {r.to}</span>
                    <button className="aw-link-btn text-red-700" onClick={() => up("rules", prefs.rules.filter((x) => x.from !== r.from))}>Удалить</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={save}>ОК</button>
        </div>
      </div>
    </div>
  );
}
