/* Section 12: Design Theme Editor Modal (Theme Colors, Theme Fonts, Theme Effects, Save Custom Theme). */
import { useEffect, useState } from "react";
import { Icon } from "../icons";
import { COLOR_THEMES, CURATED_FONTS, loadThemeFonts } from "../fonts";
import { BUILTIN_THEMES, THEME_EFFECTS, designStore, type FullTheme } from "../designThemes";
import type { AppCtx } from "../types";

export function ThemeEditorModal({ c, initialTab = "colors", onClose }: { c: AppCtx; initialTab?: "colors" | "fonts" | "effects"; onClose: () => void }) {
  const [tab, setTab] = useState<"colors" | "fonts" | "effects">(initialTab);
  const current = designStore.allThemes().find((t) => t.id === c.activeThemeId) || BUILTIN_THEMES[0];
  const baseCt = COLOR_THEMES.find((x) => x.id === current.colorThemeId) || COLOR_THEMES[0];
  const [name, setName] = useState("Моя тема");
  const [colors, setColors] = useState<[string, string, string, string, string, string, string, string, string, string]>(() => [...(current.customColors || baseCt.colors)]);
  const [fonts, setFonts] = useState(() => loadThemeFonts());
  const [effectId, setEffectId] = useState(current.effectId);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const saveAndApply = () => {
    const id = `custom_${Date.now().toString(36)}`;
    const theme: FullTheme = {
      id,
      name: name.trim() || "Моя тема",
      colorThemeId: current.colorThemeId,
      customColors: colors,
      fonts,
      effectId,
      custom: true,
    };
    designStore.saveCustomTheme(theme);
    c.applyTheme(id);
    c.toast(`Тема «${theme.name}» сохранена и применена`);
    onClose();
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="aw-rich-modal" style={{ width: 560, maxWidth: "96vw" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Настроить тему документа</span>
          <button className="x" onClick={onClose}><Icon name="close" size={14} /></button>
        </div>
        <div className="aw-mtabs">
          <button className={tab === "colors" ? "is-active" : ""} onClick={() => setTab("colors")}>Цвета</button>
          <button className={tab === "fonts" ? "is-active" : ""} onClick={() => setTab("fonts")}>Шрифты</button>
          <button className={tab === "effects" ? "is-active" : ""} onClick={() => setTab("effects")}>Эффекты</button>
        </div>
        <div className="modal-body" style={{ gap: 10 }}>
          {tab === "colors" && (
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              {baseCt.names.map((lbl, i) => (
                <label key={i} className="flex items-center justify-between gap-2 p-1 rounded" style={{ border: "1px solid var(--line)" }}>
                  <span>{lbl}</span>
                  <input type="color" value={colors[i]} onChange={(e) => { const n = [...colors] as typeof colors; n[i] = e.target.value; setColors(n); }} style={{ width: 32, height: 24, border: 0, padding: 0 }} />
                </label>
              ))}
            </div>
          )}
          {tab === "fonts" && (
            <div className="flex flex-col gap-3 text-[12.5px]">
              <label className="flex flex-col gap-1">
                <span className="aw-lbl">Шрифт заголовков</span>
                <select className="aw-inp" value={fonts.heading} onChange={(e) => setFonts({ ...fonts, heading: e.target.value })}>
                  {CURATED_FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="aw-lbl">Шрифт основного текста</span>
                <select className="aw-inp" value={fonts.body} onChange={(e) => setFonts({ ...fonts, body: e.target.value })}>
                  {CURATED_FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
                </select>
              </label>
              <div className="aw-font-preview flex-col gap-1" style={{ alignItems: "flex-start" }}>
                <div style={{ fontFamily: fonts.heading, fontSize: 18, fontWeight: 600 }}>Заголовок документа ({fonts.heading})</div>
                <div style={{ fontFamily: fonts.body, fontSize: 13 }}>Пример основного абзаца текста ({fonts.body}).</div>
              </div>
            </div>
          )}
          {tab === "effects" && (
            <div className="flex flex-col gap-2 text-[12.5px]">
              {THEME_EFFECTS.map((ef) => (
                <label key={ef.id} className="cm-card flex items-center gap-2" style={{ margin: 0, cursor: "pointer" }}>
                  <input type="radio" checked={effectId === ef.id} onChange={() => setEffectId(ef.id)} />
                  <span><b>{ef.name}</b> — скругление {ef.radiusPx}px</span>
                </label>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2 text-[12.5px] pt-2" style={{ borderTop: "1px solid var(--line)" }}>
            <span>Имя темы:</span>
            <input className="aw-inp" style={{ flex: 1 }} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={saveAndApply}>Сохранить и применить</button>
        </div>
      </div>
    </div>
  );
}
