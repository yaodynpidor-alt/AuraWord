/* Section 11: Zoom Dialog & Searchable Help / Diagnostics Modal. */
import { useEffect, useState } from "react";
import { Icon } from "../icons";
import type { AppCtx } from "../types";

export function ZoomModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [val, setVal] = useState(c.zoom);
  const [mode, setMode] = useState<"custom" | "width" | "page">("custom");

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const apply = () => {
    if (mode === "width") c.fitWidth();
    else if (mode === "page") {
      const ch = window.innerHeight - 230;
      c.setZoom(Math.max(25, Math.min(200, Math.round((ch / Math.max(1, c.pageDims.h)) * 100))));
    } else c.setZoom(Math.max(10, Math.min(400, val || 100)));
    onClose();
  };

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="aw-rich-modal" style={{ width: 380 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Масштаб</span>
          <button className="x" onClick={onClose}><Icon name="close" size={14} /></button>
        </div>
        <div className="modal-body flex flex-col gap-2 text-[12.5px]">
          <div className="aw-fieldset flex flex-col gap-2">
            <div className="aw-fieldset-title">Увеличить / Уменьшить</div>
            {([200, 150, 100, 75, 50] as const).map((z) => (
              <label key={z} className="flex items-center gap-2"><input type="radio" checked={mode === "custom" && val === z} onChange={() => { setMode("custom"); setVal(z); }} /> {z}%</label>
            ))}
            <label className="flex items-center gap-2"><input type="radio" checked={mode === "width"} onChange={() => setMode("width")} /> По ширине страницы</label>
            <label className="flex items-center gap-2"><input type="radio" checked={mode === "page"} onChange={() => setMode("page")} /> Страница целиком</label>
          </div>
          <label className="flex items-center gap-2">
            <span>Произвольный (%):</span>
            <input className="aw-inp" type="number" min={10} max={400} value={val} onChange={(e) => { setMode("custom"); setVal(+e.target.value || 100); }} style={{ width: 80 }} />
          </label>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Отмена</button>
          <button className="btn primary" onClick={apply}>ОК</button>
        </div>
      </div>
    </div>
  );
}

const HELP_TOPICS: { cat: string; title: string; keys?: string; body: string }[] = [
  { cat: "Начало работы", title: "Форматирование текста", keys: "Ctrl+B / I / U", body: "Используйте группу «Шрифт» на вкладке «Главная» или мини-панель при выделении текста." },
  { cat: "Начало работы", title: "Отмена и повтор", keys: "Ctrl+Z / Ctrl+Y", body: "Поддерживается до 100+ шагов истории; настройку можно изменить в «Файл → Параметры → Дополнительно»." },
  { cat: "Навигация", title: "Поиск команды (Tell Me)", keys: "Alt+Q", body: "Фокусирует строку поиска в верхней панели для мгновенного запуска любой команды AuraWord." },
  { cat: "Навигация", title: "Подсказки клавиш (KeyTips)", keys: "Alt", body: "Нажмите Alt, чтобы показать буквенные метки вкладок ленты и переключиться с клавиатуры." },
  { cat: "Навигация", title: "Переход по документу", keys: "Ctrl+G", body: "Откройте окно «Переход» или используйте панель «Навигация» с вкладками Заголовки, Страницы и Результаты." },
  { cat: "Рецензирование", title: "Сравнение и объединение версий", body: "Вкладка «Рецензирование → Сравнить» выполняет пословное сравнение с подсветкой вставок и удалений." },
  { cat: "Рецензирование", title: "Защита и блокировка исправлений", body: "Используйте «Ограничить редактирование» (только чтение, примечания, формы, исправления) и «Заблокировать отслеживание» паролем." },
  { cat: "Рассылки", title: "Слияние (Mail Merge)", body: "Импортируйте CSV/TSV список получателей, вставьте поля «Блок адреса», «Строка приветствия», поля слияния и правила IF/THEN/ELSE, затем нажмите «Завершить и объединить»." },
  { cat: "Разработчик", title: "Элементы управления и XML", body: "Вставляйте поля текста, даты, списки, флажки и повторяющиеся разделы. Включайте «Режим конструктора» и связывайте поля через «Сопоставление XML»." },
  { cat: "Дизайн", title: "Темы и наборы стилей", body: "Вкладка «Конструктор» позволяет менять темы, цветовые палитры, пары шрифтов, эффекты, подложку и художественные рамки страниц." },
  { cat: "Файлы", title: "Сохранение и экспорт", keys: "Ctrl+S / F12", body: "Поддерживаются DOCX (OOXML), PDF, ODT, RTF, DOC, HTML, TXT и зашифрованный формат .awenc." },
  { cat: "Таблицы и объекты", title: "Линейка и табуляция", body: "Клик по горизонтальной линейке добавляет маркер табуляции. Перетащите его вниз за пределы линейки, чтобы удалить." },
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const hits = HELP_TOPICS.filter((t) => !needle || t.title.toLowerCase().includes(needle) || t.body.toLowerCase().includes(needle) || t.cat.toLowerCase().includes(needle));

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="aw-rich-modal" style={{ width: 640, maxWidth: "96vw", maxHeight: "84vh" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>Справка AuraWord</span>
          <button className="x" onClick={onClose}><Icon name="close" size={14} /></button>
        </div>
        <div className="modal-body" style={{ overflowY: "auto", gap: 10 }}>
          <input className="aw-inp" autoFocus placeholder="Поиск по справке и командам…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-col gap-2">
            {hits.map((t, i) => (
              <div key={i} className="cm-card" style={{ margin: 0 }}>
                <div className="flex items-center justify-between">
                  <b>{t.title}</b>
                  <span className="text-[11px] text-[#616161]">{t.keys ? <kbd>{t.keys}</kbd> : t.cat}</span>
                </div>
                <div className="text-[12px] text-[#424242] mt-1">{t.body}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
