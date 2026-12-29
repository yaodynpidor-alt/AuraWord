import { useEffect, useMemo, useState } from "react";
import type { AppCtx } from "./types";
import {
  applySemanticStyleToBlock,
  compareStyleDiff,
  createStyleFromElement,
  deleteStyle,
  getStyles,
  injectStyleSheet,
  renameStyle,
  resolveStyleCss,
  subscribeStyles,
  toggleStyleVisibility,
  updateStyleFromElement,
  type DocStyle,
} from "./stylesStore";
import { Icon } from "./icons";

export function StylesPane({ ctx, onClose, onEditStyle, onOpenOrganizer }: {
  ctx: AppCtx;
  onClose: () => void;
  onEditStyle: (style?: DocStyle) => void;
  onOpenOrganizer: () => void;
}) {
  const { ed } = ctx;
  const [styles, setStylesState] = useState<DocStyle[]>(() => getStyles());
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"rec" | "doc" | "all">("rec");
  const [inspector, setInspector] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    injectStyleSheet(getStyles());
    return subscribeStyles(() => setStylesState(getStyles()));
  }, []);

  const inDocIds = useMemo(() => {
    const ids = new Set<string>(["normal"]);
    const root = ed.ref.current;
    if (root) {
      root.querySelectorAll<HTMLElement>("[data-style]").forEach((el) => {
        const s = el.getAttribute("data-style");
        if (s) ids.add(s);
      });
      root.querySelectorAll<HTMLElement>("[data-cstyle]").forEach((el) => {
        const s = el.getAttribute("data-cstyle");
        if (s) ids.add(s);
      });
    }
    return ids;
  }, [ed.version, ed.ref]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...styles]
      .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name, "ru"))
      .filter((s) => {
        if (q && !s.name.toLowerCase().includes(q) && !s.id.toLowerCase().includes(q)) return false;
        if (filter === "rec") return s.visible;
        if (filter === "doc") return inDocIds.has(s.id);
        return true;
      });
  }, [styles, search, filter, inDocIds]);

  const activeEl = useMemo(() => {
    const bl = ed.selectedBlocks();
    return bl[0] || null;
  }, [ed.version, ed.fmt.style]);

  const activeDiff = useMemo(() => {
    if (!activeEl) return [];
    const sid = activeEl.getAttribute("data-style") || ed.fmt.style || "normal";
    return compareStyleDiff(sid, activeEl);
  }, [activeEl, ed.fmt.style, ed.version, styles]);

  const apply = (s: DocStyle) => {
    ed.batch(() => {
      if (s.type === "character") {
        ed.applyInline((sp) => {
          sp.setAttribute("data-cstyle", s.id);
          const resolved = resolveStyleCss(s);
          Object.entries(resolved).forEach(([k, v]) => {
            (sp.style as unknown as Record<string, string>)[k] = v;
          });
        });
      } else {
        ed.applyBlock((el) => {
          applySemanticStyleToBlock(el, s, ed.ref.current || undefined);
        });
      }
    });
    ctx.toast(`Применён стиль «${s.name}»`);
  };

  const createFromSelection = async () => {
    const el = ed.selectedBlocks()[0];
    if (!el) return ctx.toast("Установите курсор в абзац");
    const r = await ctx.ask("Создать стиль из выделенного", [
      { key: "name", label: "Имя стиля", value: "Мой стиль" },
      { key: "type", label: "Тип", type: "select", value: "paragraph", options: [{ v: "paragraph", l: "Абзац" }, { v: "linked", l: "Связанный" }, { v: "character", l: "Знак" }] },
    ]);
    if (!r || !r.name.trim()) return;
    const st = createStyleFromElement(r.name, el, (r.type as DocStyle["type"]) || "paragraph");
    if (st.type !== "character") applySemanticStyleToBlock(el, st);
    ctx.toast(`Стиль «${st.name}» создан`);
  };

  const handleRename = async (s: DocStyle) => {
    setOpenMenuId(null);
    const r = await ctx.ask("Переименовать стиль", [{ key: "name", label: "Новое имя", value: s.name }]);
    if (!r || !r.name.trim()) return;
    renameStyle(s.id, r.name);
    ctx.toast(`Переименовано в «${r.name.trim()}»`);
  };

  const handleUpdateToMatch = (s: DocStyle) => {
    setOpenMenuId(null);
    const el = ed.selectedBlocks()[0];
    if (!el) return ctx.toast("Установите курсор в абзац");
    updateStyleFromElement(s.id, el);
    ctx.toast(`Стиль «${s.name}» обновлён по выделению`);
  };

  const handleDelete = (s: DocStyle) => {
    setOpenMenuId(null);
    if (deleteStyle(s.id)) ctx.toast(`Стиль «${s.name}» удалён`);
    else ctx.toast("Нельзя удалить базовый стиль «Обычный»");
  };

  return (
    <aside className="pane styles-pane" style={{ width: 280 }}>
      <div className="pane-head">
        <span>Стили</span>
        <button className="x" onClick={onClose} title="Закрыть"><Icon name="close" size={14} /></button>
      </div>

      <div className="p-2 flex flex-col gap-2 border-b border-[#e6e6e6]">
        <input className="aw-inp" placeholder="Поиск стиля..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="flex gap-1">
          <button className={"aw-chip flex-1" + (filter === "rec" ? " is-active" : "")} onClick={() => setFilter("rec")}>Рекомендуемые</button>
          <button className={"aw-chip flex-1" + (filter === "doc" ? " is-active" : "")} onClick={() => setFilter("doc")}>В докум.</button>
          <button className={"aw-chip flex-1" + (filter === "all" ? " is-active" : "")} onClick={() => setFilter("all")}>Все</button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-1.5 flex flex-col gap-1">
        {filtered.map((s) => {
          const resolved = resolveStyleCss(s);
          const isActive = ed.fmt.style === s.id;
          const prevStyle: React.CSSProperties = {
            fontFamily: resolved.fontFamily || undefined,
            fontSize: `${Math.min(18, Math.max(10, parseFloat(resolved.fontSize || "11") * 1.1))}px`,
            fontWeight: resolved.fontWeight || undefined,
            fontStyle: resolved.fontStyle || undefined,
            color: resolved.color || "#242424",
            fontVariantCaps: (resolved.fontVariant as React.CSSProperties["fontVariantCaps"]) || undefined,
            textTransform: (resolved.textTransform as React.CSSProperties["textTransform"]) || undefined,
          };
          return (
            <div key={s.id} className={"aw-style-row" + (isActive ? " is-active" : "")}>
              <button className="aw-style-main" onClick={() => apply(s)} title={`${s.name} (${s.type === "character" ? "знак" : s.type === "linked" ? "связанный" : "абзац"})${s.shortcut ? " • " + s.shortcut : ""}`}>
                <span className="truncate" style={prevStyle}>{s.name}</span>
                <span className="text-[10px] text-[#7a7a7a] shrink-0">{s.type === "character" ? "a" : s.type === "linked" ? "¶a" : "¶"}</span>
              </button>
              <button className="aw-style-more" onClick={() => setOpenMenuId(openMenuId === s.id ? null : s.id)} title="Действия">▾</button>
              {openMenuId === s.id && (
                <div className="aw-style-dd" onMouseLeave={() => setOpenMenuId(null)}>
                  <button onClick={() => { setOpenMenuId(null); onEditStyle(s); }}>Изменить...</button>
                  <button onClick={() => handleUpdateToMatch(s)}>Обновить по выделению</button>
                  <button onClick={() => handleRename(s)}>Переименовать...</button>
                  <button onClick={() => { setOpenMenuId(null); toggleStyleVisibility(s.id); }}>
                    {s.visible ? "Скрыть из галереи" : "Показать в галерее"}
                  </button>
                  {s.id !== "normal" && <button className="text-red-700" onClick={() => handleDelete(s)}>Удалить</button>}
                </div>
              )}
            </div>
          );
        })}
        {!filtered.length && <div className="text-[12px] text-[#616161] p-3 text-center">Стили не найдены</div>}
      </div>

      {inspector && (
        <div className="border-t border-[#e0e0e0] bg-[#fafafa] p-2 text-[11px] flex flex-col gap-1" style={{ maxHeight: 170, overflow: "auto" }}>
          <div className="font-semibold text-[#242424] flex items-center justify-between">
            <span>Инспектор стилей</span>
            <button className="aw-link-btn" onClick={() => setInspector(false)}>Скрыть</button>
          </div>
          <div>Базовый стиль: <b>{styles.find((x) => x.id === ed.fmt.style)?.name || ed.fmt.style}</b></div>
          {activeDiff.length === 0 ? (
            <div className="text-[#616161]">Прямых переопределений форматирования нет.</div>
          ) : (
            <div className="flex flex-col gap-0.5 mt-1">
              <div className="text-[#616161]">Отличия от стиля (прямое форматирование):</div>
              {activeDiff.map((row) => (
                <div key={row.prop} className="px-1.5 py-0.5 rounded bg-white border border-[#e6e6e6]">
                  <b>{row.label}:</b> <span className="text-[#616161]">{row.styleVal}</span> → <span className="text-[#0f6cbd]">{row.directVal}</span>
                </div>
              ))}
              <button className="btn mt-1" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => {
                const st = styles.find((x) => x.id === ed.fmt.style);
                if (st && activeEl) { applySemanticStyleToBlock(activeEl, st); ed.refresh(); ed.bump(); ctx.toast("Прямое форматирование сброшено к стилю"); }
              }}>Сбросить к стилю</button>
            </div>
          )}
        </div>
      )}

      <div className="p-2 border-t border-[#e0e0e0] bg-[#f7f7f7] flex items-center justify-between gap-1">
        <button className="aw-tool-btn" onClick={createFromSelection} title="Создать стиль из выделенного">+ Из выд.</button>
        <button className="aw-tool-btn" onClick={() => onEditStyle(undefined)} title="Новый стиль">Новый</button>
        <button className="aw-tool-btn" onClick={() => setInspector((v) => !v)} title="Инспектор стилей">Инсп.</button>
        <button className="aw-tool-btn" onClick={onOpenOrganizer} title="Организатор стилей">Орг.</button>
      </div>
    </aside>
  );
}
