import { useEffect, useMemo, useState } from "react";
import type { AppCtx } from "../types";
import { CURATED_FONTS, resolveFontStack } from "../fonts";
import {
  deleteStyle,
  exportStylesJson,
  getStyles,
  importStylesJson,
  loadTemplateLibrary,
  makeUniqueStyleId,
  saveTemplateLibrary,
  setStyles,
  upsertStyle,
  type DocStyle,
  type DocStyleType,
  type StyleTemplate,
} from "../stylesStore";
import { Icon } from "../icons";

export function StyleEditorModal({
  ctx,
  editing,
  onClose,
}: {
  ctx: AppCtx;
  editing?: DocStyle;
  onClose: () => void;
}) {
  const allStyles = useMemo(() => getStyles(), []);
  const [name, setName] = useState(editing?.name || "Новый стиль");
  const [type, setType] = useState<DocStyleType>(editing?.type || "paragraph");
  const [basedOn, setBasedOn] = useState(editing?.basedOn || "normal");
  const [nextStyle, setNextStyle] = useState(editing?.nextStyle || editing?.id || "normal");
  const [priority, setPriority] = useState(String(editing?.priority ?? 40));
  const [visible, setVisible] = useState(editing?.visible ?? true);
  const [shortcut, setShortcut] = useState(editing?.shortcut || "");
  const [outlineLevel, setOutlineLevel] = useState(String(editing?.outlineLevel ?? 0));
  const [saveToTpl, setSaveToTpl] = useState(false);

  const c = editing?.css || {};
  const [fontFamily, setFontFamily] = useState(c.fontFamily ? c.fontFamily.split(",")[0].replace(/["']/g, "").trim() : "Aptos");
  const [fontSize, setFontSize] = useState(c.fontSize ? String(parseFloat(c.fontSize)) : "12");
  const [bold, setBold] = useState(c.fontWeight === "700" || c.fontWeight === "bold");
  const [italic, setItalic] = useState(c.fontStyle === "italic");
  const [color, setColor] = useState(c.color || "#242424");
  const [bg, setBg] = useState(c.backgroundColor || "");
  const [align, setAlign] = useState(c.textAlign || "left");
  const [lh, setLh] = useState(c.lineHeight || "1.15");
  const [mt, setMt] = useState(c.marginTop ? String(parseFloat(c.marginTop)) : "0");
  const [mb, setMb] = useState(c.marginBottom ? String(parseFloat(c.marginBottom)) : "6");
  const [indent, setIndent] = useState(c.textIndent ? String(parseFloat(c.textIndent)) : "0");
  const [allCaps, setAllCaps] = useState(c.textTransform === "uppercase");
  const [smallCaps, setSmallCaps] = useState(c.fontVariant === "small-caps");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return ctx.toast("Введите имя стиля");
    const id = editing?.id || makeUniqueStyleId(trimmed);
    const css: Record<string, string> = {
      fontFamily: resolveFontStack(fontFamily),
      fontSize: `${+fontSize || 12}pt`,
      fontWeight: bold ? "700" : "400",
      fontStyle: italic ? "italic" : "normal",
      color,
    };
    if (bg) css.backgroundColor = bg;
    if (type !== "character") {
      css.textAlign = align;
      css.lineHeight = lh || "1.15";
      css.marginTop = `${+mt || 0}pt`;
      css.marginBottom = `${+mb || 0}pt`;
      if (+indent) css.textIndent = `${indent}pt`;
    }
    if (allCaps) css.textTransform = "uppercase";
    if (smallCaps) css.fontVariant = "small-caps";

    const st: DocStyle = {
      id,
      name: trimmed,
      type,
      tag: editing?.tag || (type === "character" ? "span" : +outlineLevel >= 1 && +outlineLevel <= 6 ? `h${outlineLevel}` : "p"),
      basedOn: id === "normal" ? undefined : basedOn || undefined,
      nextStyle: nextStyle === id ? id : nextStyle,
      priority: Math.max(1, Math.min(999, +priority || 40)),
      visible,
      shortcut: shortcut.trim() || undefined,
      outlineLevel: +outlineLevel || 0,
      css,
      builtin: editing?.builtin,
    };
    upsertStyle(st);

    if (saveToTpl) {
      const lib = loadTemplateLibrary();
      if (lib.length) {
        const first = lib[0];
        const idx = first.styles.findIndex((x) => x.id === st.id);
        first.styles = idx >= 0 ? first.styles.map((x, i) => (i === idx ? st : x)) : [...first.styles, st];
        first.updatedAt = Date.now();
        saveTemplateLibrary(lib);
      }
    }
    ctx.toast(editing ? `Стиль «${st.name}» обновлён` : `Стиль «${st.name}» создан`);
    onClose();
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 560 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>{editing ? `Изменить стиль: ${editing.name}` : "Создание стиля"}</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="modal-body" style={{ maxHeight: "70vh", overflow: "auto", gap: 10 }}>
          <div className="aw-fieldset grid grid-cols-2 gap-2.5">
            <div className="aw-fieldset-title">Свойства</div>
            <label className="flex flex-col gap-1">
              <span className="aw-lbl">Имя:</span>
              <input className="aw-inp" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="aw-lbl">Тип:</span>
              <select className="aw-inp" value={type} onChange={(e) => setType(e.target.value as DocStyleType)}>
                <option value="paragraph">Абзаца</option>
                <option value="character">Знака</option>
                <option value="linked">Связанный (абзац и знак)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="aw-lbl">Основан на:</span>
              <select className="aw-inp" value={basedOn} disabled={editing?.id === "normal"} onChange={(e) => setBasedOn(e.target.value)}>
                <option value="">(нет)</option>
                {allStyles.filter((s) => s.id !== editing?.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="aw-lbl">Стиль следующего абзаца:</span>
              <select className="aw-inp" value={nextStyle} onChange={(e) => setNextStyle(e.target.value)}>
                {allStyles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="aw-lbl">Приоритет (сортировка):</span>
              <input type="number" className="aw-inp" min={1} max={999} value={priority} onChange={(e) => setPriority(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="aw-lbl">Сочетание клавиш:</span>
              <input
                className="aw-inp"
                placeholder="Нажмите клавиши..."
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                onKeyDown={(e) => {
                  if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;
                  e.preventDefault();
                  const p: string[] = [];
                  if (e.ctrlKey || e.metaKey) p.push("Ctrl");
                  if (e.altKey) p.push("Alt");
                  if (e.shiftKey) p.push("Shift");
                  p.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
                  setShortcut(p.join("+"));
                }}
              />
            </label>
          </div>

          <div className="aw-fieldset grid grid-cols-12 gap-2.5 items-end">
            <div className="aw-fieldset-title">Форматирование</div>
            <label className="col-span-6 flex flex-col gap-1">
              <span className="aw-lbl">Шрифт:</span>
              <select className="aw-inp" value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
                {CURATED_FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
              </select>
            </label>
            <label className="col-span-3 flex flex-col gap-1">
              <span className="aw-lbl">Размер (пт):</span>
              <input type="number" className="aw-inp" min={4} max={120} step={0.5} value={fontSize} onChange={(e) => setFontSize(e.target.value)} />
            </label>
            <label className="col-span-3 flex flex-col gap-1">
              <span className="aw-lbl">Цвет текста:</span>
              <input type="color" className="w-full h-7 border border-[#c7c7c7] rounded" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>

            <div className="col-span-12 flex items-center gap-3 flex-wrap text-[12px]">
              <label className="flex items-center gap-1"><input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} /><b>Жирный</b></label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={italic} onChange={(e) => setItalic(e.target.checked)} /><i>Курсив</i></label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={allCaps} onChange={(e) => setAllCaps(e.target.checked)} />ВСЕ ПРОПИСНЫЕ</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={smallCaps} onChange={(e) => setSmallCaps(e.target.checked)} />Малые прописные</label>
              <label className="flex items-center gap-1 ml-auto"><span className="aw-lbl">Фон:</span><input type="color" className="w-7 h-6 border border-[#c7c7c7] rounded" value={bg || "#ffffff"} onChange={(e) => setBg(e.target.value)} /><button className="aw-link-btn" onClick={() => setBg("")}>Сброс</button></label>
            </div>

            {type !== "character" && (
              <>
                <label className="col-span-4 flex flex-col gap-1">
                  <span className="aw-lbl">Выравнивание:</span>
                  <select className="aw-inp" value={align} onChange={(e) => setAlign(e.target.value)}>
                    <option value="left">По левому краю</option>
                    <option value="center">По центру</option>
                    <option value="right">По правому краю</option>
                    <option value="justify">По ширине</option>
                  </select>
                </label>
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="aw-lbl">Интервал:</span>
                  <input className="aw-inp" value={lh} onChange={(e) => setLh(e.target.value)} />
                </label>
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="aw-lbl">До (пт):</span>
                  <input type="number" className="aw-inp" value={mt} onChange={(e) => setMt(e.target.value)} />
                </label>
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="aw-lbl">После (пт):</span>
                  <input type="number" className="aw-inp" value={mb} onChange={(e) => setMb(e.target.value)} />
                </label>
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="aw-lbl">1-я стр.:</span>
                  <input type="number" className="aw-inp" value={indent} onChange={(e) => setIndent(e.target.value)} />
                </label>
                <label className="col-span-4 flex flex-col gap-1">
                  <span className="aw-lbl">Уровень структуры:</span>
                  <select className="aw-inp" value={outlineLevel} onChange={(e) => setOutlineLevel(e.target.value)}>
                    <option value="0">Основной текст</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={String(n)}>Уровень {n}</option>)}
                  </select>
                </label>
              </>
            )}
          </div>

          <div className="flex items-center gap-4 text-[12px]">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />Показывать в коллекции стилей</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={saveToTpl} onChange={(e) => setSaveToTpl(e.target.checked)} />Сохранить в шаблон (Normal.dotx)</label>
          </div>

          <div className="aw-fieldset">
            <div className="aw-fieldset-title">Образец</div>
            <div className="aw-font-preview" style={{ justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
              <span style={{
                fontFamily: resolveFontStack(fontFamily),
                fontSize: `${Math.min(28, Math.max(9, +fontSize || 12))}pt`,
                fontWeight: bold ? 700 : 400,
                fontStyle: italic ? "italic" : "normal",
                color,
                backgroundColor: bg || undefined,
                textTransform: allCaps ? "uppercase" : undefined,
                fontVariantCaps: smallCaps ? "small-caps" : undefined,
              }}>
                Абзац с применением стиля «{name || "Стиль"}»
              </span>
            </div>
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

export function StyleOrganizerModal({ ctx, onClose }: { ctx: AppCtx; onClose: () => void }) {
  const [docStyles, setDocStyles] = useState<DocStyle[]>(() => getStyles());
  const [tpls, setTpls] = useState<StyleTemplate[]>(() => loadTemplateLibrary());
  const [tplId, setTplId] = useState(() => loadTemplateLibrary()[0]?.id || "");
  const [selDoc, setSelDoc] = useState<string>("");
  const [selTpl, setSelTpl] = useState<string>("");

  const activeTpl = tpls.find((t) => t.id === tplId) || tpls[0];

  const refreshDoc = () => setDocStyles(getStyles());

  const copyToDoc = () => {
    const src = activeTpl?.styles.find((s) => s.id === selTpl);
    if (!src) return;
    upsertStyle({ ...src, css: { ...src.css } });
    refreshDoc();
    ctx.toast(`Скопирован в документ: «${src.name}»`);
  };

  const copyToTpl = () => {
    const src = docStyles.find((s) => s.id === selDoc);
    if (!src || !activeTpl) return;
    const next = tpls.map((t) => {
      if (t.id !== activeTpl.id) return t;
      const idx = t.styles.findIndex((x) => x.id === src.id);
      const styles = idx >= 0 ? t.styles.map((x, i) => (i === idx ? { ...src, css: { ...src.css } } : x)) : [...t.styles, { ...src, css: { ...src.css } }];
      return { ...t, updatedAt: Date.now(), styles };
    });
    setTpls(next);
    saveTemplateLibrary(next);
    ctx.toast(`Скопирован в шаблон «${activeTpl.name}»: «${src.name}»`);
  };

  const delDoc = () => {
    if (!selDoc) return;
    if (deleteStyle(selDoc)) {
      refreshDoc();
      setSelDoc("");
      ctx.toast("Стиль удалён из документа");
    }
  };

  const delTpl = () => {
    if (!selTpl || !activeTpl || selTpl === "normal") return;
    const next = tpls.map((t) => (t.id === activeTpl.id ? { ...t, styles: t.styles.filter((s) => s.id !== selTpl) } : t));
    setTpls(next);
    saveTemplateLibrary(next);
    setSelTpl("");
    ctx.toast("Стиль удалён из шаблона");
  };

  const createTemplate = async () => {
    const r = await ctx.ask("Новый шаблон стилей", [{ key: "name", label: "Название шаблона", value: "Мой шаблон" }]);
    if (!r || !r.name.trim()) return;
    const t: StyleTemplate = { id: "tpl-" + Date.now(), name: r.name.trim(), updatedAt: Date.now(), styles: docStyles.map((s) => ({ ...s, css: { ...s.css } })) };
    const next = [...tpls, t];
    setTpls(next);
    saveTemplateLibrary(next);
    setTplId(t.id);
    ctx.toast(`Шаблон «${t.name}» создан из текущего документа`);
  };

  const exportFile = () => {
    const blob = new Blob([exportStylesJson(docStyles)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "auraword-styles.json";
    a.click();
    URL.revokeObjectURL(a.href);
    ctx.toast("Стили экспортированы в JSON");
  };

  const importFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const list = importStylesJson(String(reader.result || ""));
      if (!list) return ctx.toast("Неверный файл стилей");
      const merged = [...docStyles];
      for (const s of list) {
        const idx = merged.findIndex((x) => x.id === s.id);
        if (idx >= 0) merged[idx] = s;
        else merged.push(s);
      }
      setStyles(merged);
      refreshDoc();
      ctx.toast(`Импортировано стилей: ${list.length}`);
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal aw-rich-modal" style={{ width: 680 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Организатор стилей</span>
          <button className="x" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={16} /></button>
        </div>

        <div className="modal-body" style={{ gap: 10 }}>
          <div className="grid grid-cols-12 gap-3 items-center">
            <div className="col-span-5 flex flex-col gap-1.5">
              <div className="aw-lbl font-semibold">В текущем документе:</div>
              <select className="aw-inp" size={11} style={{ height: 240 }} value={selDoc} onChange={(e) => setSelDoc(e.target.value)}>
                {docStyles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button className="btn" disabled={!selDoc || selDoc === "normal"} onClick={delDoc}>Удалить из документа</button>
            </div>

            <div className="col-span-2 flex flex-col gap-2">
              <button className="btn" disabled={!selDoc} onClick={copyToTpl}>Копировать →</button>
              <button className="btn" disabled={!selTpl} onClick={copyToDoc}>← Копировать</button>
            </div>

            <div className="col-span-5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-1">
                <select className="aw-inp flex-1" value={tplId} onChange={(e) => setTplId(e.target.value)}>
                  {tpls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <button className="btn" style={{ padding: "3px 8px" }} onClick={createTemplate} title="Сохранить стили документа как шаблон">+</button>
              </div>
              <select className="aw-inp" size={11} style={{ height: 240 }} value={selTpl} onChange={(e) => setSelTpl(e.target.value)}>
                {(activeTpl?.styles || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <button className="btn" disabled={!selTpl || selTpl === "normal"} onClick={delTpl}>Удалить из шаблона</button>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-[#e6e6e6]">
            <button className="btn" onClick={exportFile}>Экспорт стилей (JSON)</button>
            <label className="btn cursor-pointer">
              Импорт стилей (JSON)
              <input type="file" accept=".json" className="hidden" onChange={(e) => importFile(e.target.files?.[0] || null)} />
            </label>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
