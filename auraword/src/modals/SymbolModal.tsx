import { useEffect, useMemo, useState } from "react";
import type { AppCtx } from "../types";
import {
  getAllFonts,
  loadLocalFonts,
  loadRecentSymbols,
  loadSymbolShortcuts,
  pushRecentSymbol,
  saveSymbolShortcuts,
  type FontEntry,
  type SymbolShortcut,
} from "../fonts";
import { Icon } from "../icons";

interface Subset {
  id: string;
  label: string;
  start: number;
  end: number;
}

const SUBSETS: Subset[] = [
  { id: "latin", label: "Основная латиница", start: 0x0021, end: 0x007e },
  { id: "latin1", label: "Доп. латиница и знаки", start: 0x00a1, end: 0x00ff },
  { id: "cyrillic", label: "Кириллица", start: 0x0400, end: 0x045f },
  { id: "greek", label: "Греческие и коптские", start: 0x0391, end: 0x03c9 },
  { id: "punct", label: "Общая пунктуация", start: 0x2010, end: 0x205e },
  { id: "super", label: "Надстрочные и подстрочные", start: 0x2070, end: 0x209c },
  { id: "currency", label: "Знаки валют", start: 0x20a0, end: 0x20cf },
  { id: "letterlike", label: "Буквоподобные символы", start: 0x2100, end: 0x214f },
  { id: "arrows", label: "Стрелки", start: 0x2190, end: 0x21ff },
  { id: "math", label: "Математические операторы", start: 0x2200, end: 0x22ff },
  { id: "tech", label: "Технические символы", start: 0x2300, end: 0x237f },
  { id: "box", label: "Псевдографика и рамки", start: 0x2500, end: 0x257f },
  { id: "geom", label: "Геометрические фигуры", start: 0x25a0, end: 0x25ff },
  { id: "misc", label: "Разные символы", start: 0x2600, end: 0x26ff },
  { id: "dingbats", label: "Дингбаты", start: 0x2700, end: 0x27bf },
];

const SPECIAL_CHARS: { char: string; name: string; code: string }[] = [
  { char: "\u2014", name: "Длинное тире", code: "U+2014" },
  { char: "\u2013", name: "Короткое тире", code: "U+2013" },
  { char: "\u00a0", name: "Неразрывный пробел", code: "U+00A0" },
  { char: "\u00ab", name: "Левая ёлочка", code: "U+00AB" },
  { char: "\u00bb", name: "Правая ёлочка", code: "U+00BB" },
  { char: "\u201e", name: "Нижние кавычки", code: "U+201E" },
  { char: "\u201c", name: "Верхние кавычки", code: "U+201C" },
  { char: "\u2026", name: "Многоточие", code: "U+2026" },
  { char: "\u00a9", name: "Авторское право", code: "U+00A9" },
  { char: "\u00ae", name: "Товарный знак (R)", code: "U+00AE" },
  { char: "\u2122", name: "Торговая марка (TM)", code: "U+2122" },
  { char: "\u00a7", name: "Знак параграфа", code: "U+00A7" },
  { char: "\u00b6", name: "Знак абзаца", code: "U+00B6" },
  { char: "\u2116", name: "Знак номера", code: "U+2116" },
  { char: "\u20bd", name: "Российский рубль", code: "U+20BD" },
  { char: "\u20ac", name: "Евро", code: "U+20AC" },
  { char: "\u00b0", name: "Градус", code: "U+00B0" },
  { char: "\u00b1", name: "Плюс-минус", code: "U+00B1" },
  { char: "\u00d7", name: "Умножение", code: "U+00D7" },
  { char: "\u00f7", name: "Деление", code: "U+00F7" },
];

const SKIN_TONES = [
  { id: "", label: "Обычный", mod: "" },
  { id: "light", label: "Светлый", mod: "\u{1F3FB}" },
  { id: "medlight", label: "Светло-средний", mod: "\u{1F3FC}" },
  { id: "med", label: "Средний", mod: "\u{1F3FD}" },
  { id: "meddark", label: "Средне-тёмный", mod: "\u{1F3FE}" },
  { id: "dark", label: "Тёмный", mod: "\u{1F3FF}" },
];

const EMOJI_CATS: { id: string; label: string; tone?: boolean; items: string[] }[] = [
  { id: "smileys", label: "Эмоции", items: ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😋", "😛", "🤔", "🤨", "😐", "😑", "😶", "🙄", "😏", "😴", "😮", "😲", "😳", "🥺", "😢", "😭", "😤", "😠", "🤯", "🥳", "😎", "🤓", "🧐", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔"] },
  { id: "gestures", label: "Жесты", tone: true, items: ["👍", "👎", "👏", "🙌", "👐", "🤝", "🙏", "✌️", "🤞", "🤟", "🤘", "👌", "🤌", "🤏", "👈", "👉", "👆", "👇", "☝️", "✋", "🤚", "🖐️", "👋", "💪", "✍️", "💅"] },
  { id: "work", label: "Офис и документы", items: ["📄", "📃", "📑", "📊", "📈", "📉", "📋", "📌", "📍", "📎", "🖊️", "✏️", "📝", "📁", "📂", "🗂️", "📅", "📆", "⏰", "⏱️", "💡", "🔍", "🔒", "🔓", "🔑", "⚙️", "🛠️", "💻", "🖥️", "📱", "✉️", "📞", "🎯", "🏆", "🥇", "🚀"] },
  { id: "symbols", label: "Знаки", items: ["✅", "✔️", "❌", "❎", "⚠️", "🚫", "❓", "❗", "‼️", "⁉️", "ℹ️", "⭐", "🌟", "✨", "🔥", "⚡", "💯", "🔔", "🔕", "▶️", "⏸️", "⏹️", "⏩", "⏪", "🔄", "➕", "➖", "✖️", "➗", "➡️", "⬅️", "⬆️", "⬇️", "↗️", "↘️", "🔵", "🟢", "🟡", "🔴", "🟣", "🟠"] },
  { id: "nature", label: "Природа и еда", items: ["☀️", "🌤️", "⛅", "🌧️", "❄️", "🌈", "🌍", "🌱", "🌿", "🍀", "🌲", "🌸", "🌹", "🌻", "🍎", "🍊", "🍋", "🍇", "☕", "🍵", "🥐", "🍕", "🍰", "🎉", "🎊", "🎈", "🎁", "🎵", "🎶", "🎨", "🎬", "📚"] },
];

export function SymbolModal({ ctx, initialTab = "symbols", onClose }: { ctx: AppCtx; initialTab?: "symbols" | "emoji"; onClose: () => void }) {
  const { ed } = ctx;
  const [tab, setTab] = useState<"symbols" | "special" | "emoji">(initialTab);
  const [subsetId, setSubsetId] = useState("punct");
  const [fontName, setFontName] = useState("(обычный текст)");
  const [localFonts, setLocalFonts] = useState<FontEntry[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string>("—");
  const [codeInput, setCodeInput] = useState("2014");
  const [codeBase, setCodeBase] = useState<"hex" | "dec">("hex");
  const [recent, setRecent] = useState<string[]>(() => loadRecentSymbols());
  const [shortcuts, setShortcuts] = useState<SymbolShortcut[]>(() => loadSymbolShortcuts());
  const [comboDraft, setComboDraft] = useState("");
  const [emojiCat, setEmojiCat] = useState("smileys");
  const [skinMod, setSkinMod] = useState("");

  useEffect(() => {
    loadLocalFonts().then(setLocalFonts);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const allFonts = useMemo(() => getAllFonts(localFonts), [localFonts]);
  const selectedFontStack = useMemo(() => {
    if (fontName === "(обычный текст)") return undefined;
    return allFonts.find((f) => f.label === fontName)?.stack ?? fontName;
  }, [allFonts, fontName]);

  const subsetChars = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: string[] = [];
    if (q) {
      // Search across all subsets by exact char or hex code
      for (const s of SUBSETS) {
        for (let cp = s.start; cp <= s.end; cp++) {
          const ch = String.fromCodePoint(cp);
          const hex = cp.toString(16).padStart(4, "0");
          if (ch === search || hex.includes(q.replace(/^u\+|^0x/, ""))) list.push(ch);
        }
      }
      return list.slice(0, 400);
    }
    const sub = SUBSETS.find((s) => s.id === subsetId) || SUBSETS[0];
    for (let cp = sub.start; cp <= sub.end; cp++) {
      const ch = String.fromCodePoint(cp);
      if (cp === 0x00ad || cp === 0x200b) continue;
      list.push(ch);
    }
    return list;
  }, [subsetId, search]);

  const selectChar = (ch: string) => {
    setSelected(ch);
    const cp = ch.codePointAt(0) ?? 0;
    setCodeInput(codeBase === "hex" ? cp.toString(16).toUpperCase().padStart(4, "0") : String(cp));
    const existing = shortcuts.find((s) => s.char === ch);
    setComboDraft(existing?.combo || "");
  };

  const insertChar = (ch: string) => {
    if (!ch) return;
    ed.restore();
    if (selectedFontStack) {
      const esc = ch.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      ed.insertHTML(`<span style="font-family:${selectedFontStack.replace(/"/g, "'")}">${esc}</span>`);
    } else {
      ed.exec("insertText", ch);
    }
    ed.bump();
    setRecent(pushRecentSymbol(ch));
  };

  const insertFromCode = () => {
    const cleaned = codeInput.trim().replace(/^u\+|^0x/i, "");
    const cp = parseInt(cleaned, codeBase === "hex" ? 16 : 10);
    const isXmlLegal =
      cp === 0x9 || cp === 0xa || cp === 0xd ||
      (cp >= 0x20 && cp <= 0xd7ff) ||
      (cp >= 0xe000 && cp <= 0xfffd) ||
      (cp >= 0x10000 && cp <= 0x10ffff);
    if (!Number.isFinite(cp) || !isXmlLegal) {
      ctx.toast("Недопустимый код символа (управляющие коды XML 1.0, суррогаты и не-символы запрещены)");
      return;
    }
    const ch = String.fromCodePoint(cp);
    selectChar(ch);
    insertChar(ch);
  };

  const assignShortcut = () => {
    const combo = comboDraft.trim();
    if (!selected) return;
    if (!combo) {
      const next = shortcuts.filter((s) => s.char !== selected);
      setShortcuts(next);
      saveSymbolShortcuts(next);
      ctx.toast("Сочетание клавиш удалено");
      return;
    }
    const next = [...shortcuts.filter((s) => s.char !== selected && s.combo.toLowerCase() !== combo.toLowerCase()), { combo, char: selected }];
    setShortcuts(next);
    saveSymbolShortcuts(next);
    ctx.toast(`Назначено сочетание ${combo} для «${selected}»`);
  };

  const cpSelected = selected.codePointAt(0) ?? 0;
  const activeEmojiCat = EMOJI_CATS.find((c) => c.id === emojiCat) || EMOJI_CATS[0];
  const filteredEmojis = useMemo(() => {
    if (!search.trim()) return activeEmojiCat.items;
    return EMOJI_CATS.flatMap((c) => c.items).filter((e) => e.includes(search.trim()));
  }, [activeEmojiCat, search]);

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 620 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Символы и эмодзи</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="aw-mtabs">
          <button className={tab === "symbols" ? "is-active" : ""} onClick={() => setTab("symbols")}>Символы (Unicode)</button>
          <button className={tab === "special" ? "is-active" : ""} onClick={() => setTab("special")}>Специальные знаки</button>
          <button className={tab === "emoji" ? "is-active" : ""} onClick={() => setTab("emoji")}>Эмодзи</button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          {tab === "symbols" && (
            <>
              <div className="grid grid-cols-12 gap-2 items-end">
                <label className="col-span-5 flex flex-col gap-1">
                  <span className="aw-lbl">Шрифт:</span>
                  <select className="aw-inp" value={fontName} onChange={(e) => setFontName(e.target.value)}>
                    <option value="(обычный текст)">(обычный текст)</option>
                    {allFonts.map((f) => <option key={f.family} value={f.label}>{f.label}</option>)}
                  </select>
                </label>
                <label className="col-span-4 flex flex-col gap-1">
                  <span className="aw-lbl">Набор:</span>
                  <select className="aw-inp" value={subsetId} onChange={(e) => { setSubsetId(e.target.value); setSearch(""); }}>
                    {SUBSETS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </label>
                <label className="col-span-3 flex flex-col gap-1">
                  <span className="aw-lbl">Поиск / код:</span>
                  <input className="aw-inp" placeholder="Напр. 2192" value={search} onChange={(e) => setSearch(e.target.value)} />
                </label>
              </div>

              <div className="aw-sym-grid" style={{ fontFamily: selectedFontStack }}>
                {subsetChars.map((ch, i) => (
                  <button
                    key={`${ch}-${i}`}
                    type="button"
                    className={"aw-sym-cell" + (selected === ch ? " is-sel" : "")}
                    title={`U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`}
                    onClick={() => selectChar(ch)}
                    onDoubleClick={() => { selectChar(ch); insertChar(ch); }}
                  >
                    {ch}
                  </button>
                ))}
              </div>

              <div>
                <div className="aw-lbl mb-1">Недавно использованные:</div>
                <div className="flex flex-wrap gap-1">
                  {recent.map((ch, i) => (
                    <button key={`${ch}-${i}`} type="button" className="aw-sym-recent" onClick={() => { selectChar(ch); insertChar(ch); }} title={ch}>{ch}</button>
                  ))}
                </div>
              </div>

              <div className="aw-fieldset grid gap-2 items-center" style={{ gridTemplateColumns: "64px minmax(0, 1fr) minmax(0, 1.25fr)" }}>
                <div className="flex flex-col items-center min-w-0">
                  <div className="text-[28px] leading-none py-1" style={{ fontFamily: selectedFontStack }}>{selected}</div>
                  <div className="text-[10px] text-[#616161]">U+{cpSelected.toString(16).toUpperCase().padStart(4, "0")}</div>
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="aw-lbl">Код знака:</span>
                  <div className="flex gap-1 min-w-0">
                    <input className="aw-inp flex-1 min-w-0" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") insertFromCode(); }} />
                    <select className="aw-inp w-16 flex-none" value={codeBase} onChange={(e) => {
                      const b = e.target.value as "hex" | "dec";
                      setCodeBase(b);
                      setCodeInput(b === "hex" ? cpSelected.toString(16).toUpperCase().padStart(4, "0") : String(cpSelected));
                    }}>
                      <option value="hex">HEX</option>
                      <option value="dec">DEC</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="aw-lbl">Сочетание клавиш:</span>
                  <div className="flex gap-1 min-w-0">
                    <input
                      className="aw-inp flex-1 min-w-0"
                      placeholder="Нажмите клавиши..."
                      value={comboDraft}
                      onChange={(e) => setComboDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;
                        e.preventDefault();
                        const p: string[] = [];
                        if (e.ctrlKey || e.metaKey) p.push("Ctrl");
                        if (e.altKey) p.push("Alt");
                        if (e.shiftKey) p.push("Shift");
                        p.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
                        setComboDraft(p.join("+"));
                      }}
                    />
                    <button className="btn flex-none px-2.5" onClick={assignShortcut}>Назн.</button>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === "special" && (
            <div className="flex flex-col gap-1" style={{ maxHeight: 330, overflow: "auto" }}>
              {SPECIAL_CHARS.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className="flex items-center justify-between px-3 py-1.5 rounded border border-transparent hover:border-[#d1d1d1] hover:bg-[#f5f5f5] text-[12px]"
                  onClick={() => insertChar(item.char)}
                >
                  <span className="flex items-center gap-3">
                    <span className="w-7 h-7 flex items-center justify-center rounded bg-[#f0f0f0] text-[16px] font-medium">{item.char === "\u00a0" ? "°" : item.char}</span>
                    <span>{item.name}</span>
                  </span>
                  <span className="text-[#616161] font-mono text-[11px]">{item.code}</span>
                </button>
              ))}
            </div>
          )}

          {tab === "emoji" && (
            <>
              <div className="flex items-center gap-2">
                <div className="flex gap-1 flex-wrap flex-1">
                  {EMOJI_CATS.map((c) => (
                    <button key={c.id} type="button" className={"aw-chip" + (emojiCat === c.id ? " is-active" : "")} onClick={() => setEmojiCat(c.id)}>{c.label}</button>
                  ))}
                </div>
                {activeEmojiCat.tone && (
                  <div className="flex gap-1">
                    {SKIN_TONES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={"aw-sym-recent" + (skinMod === t.mod ? " is-sel" : "")}
                        title={t.label}
                        onClick={() => setSkinMod(t.mod)}
                      >
                        {"✋" + t.mod}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="aw-sym-grid" style={{ gridTemplateColumns: "repeat(10, 1fr)", maxHeight: 280 }}>
                {filteredEmojis.map((em, i) => {
                  const val = activeEmojiCat.tone ? em + skinMod : em;
                  return (
                    <button key={`${em}-${i}`} type="button" className="aw-sym-cell text-[22px]" onClick={() => insertChar(val)}>
                      {val}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Закрыть</button>
          {tab === "symbols" && <button className="btn primary" onClick={insertFromCode}>Вставить</button>}
        </div>
      </div>
    </div>
  );
}
