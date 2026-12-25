"use client";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDownAZ, ArrowDownZA, BookMarked, Bold, BookOpen, ChevronLeft, ChevronRight,
  ChevronsDown, ClipboardPaste, Columns2, Copy, CalendarClock, FilePlus, FileText, Highlighter, Image as ImageIcon, IndentDecrease, IndentIncrease,
  Info, Italic, Keyboard, Languages, Link as LinkIcon, List, ListOrdered, ListTree, MessageSquarePlus, MousePointer2, Paintbrush, PaintBucket,
  Pilcrow, Printer, Replace, Ruler as RulerIcon, Scissors, Search, Shapes, Square, Strikethrough, Subscript, Superscript, Table as TableIcon, Trash2,
  Type, Underline, Omega, RemoveFormatting, Palette, PanelTop, PanelBottom, Hash, SeparatorHorizontal, Droplet, Moon, ZoomIn, Maximize, Sparkles,
  Merge, Split, ListChecks, Rows3, Columns3, ArrowUpToLine, ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, RotateCw, RotateCcw, SpellCheck,
  ChevronUp, MessageSquareOff, CaseSensitive, Heading, ListMinus, BarChart3, Sigma, Network, Mail, Check, X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { FONTS, LANGUAGES, PAGE_SIZES, SIZES, THEMES, type PageSettings } from "@/lib/types";
import { TABLE_STYLES } from "@/lib/tables";
import { STYLE_DEFS, type App } from "./AuraWord";
import { Btn, Col, ColorMenu, Group, MenuItem, MenuLabel, MenuSep, Popover, Row, Sep } from "./ui";

export const ribbonTabs = [
  { id: "home", label: "Главная" },
  { id: "insert", label: "Вставка" },
  { id: "design", label: "Конструктор" },
  { id: "layout", label: "Макет" },
  { id: "references", label: "Ссылки" },
  { id: "review", label: "Рецензирование" },
  { id: "view", label: "Вид" },
  { id: "help", label: "Справка" },
];

function CB({ app, id, icon, large, label, menu, split, iconColor }: { app: App; id: string; icon?: Parameters<typeof Btn>[0]["icon"]; large?: boolean; label?: string; menu?: Parameters<typeof Btn>[0]["menu"]; split?: boolean; iconColor?: string }) {
  const c = app.commands[id];
  return (
    <Btn icon={icon} large={large} label={label} active={c.active?.()} disabled={c.enabled ? !c.enabled() : false} tip={{ name: c.label, desc: c.desc, shortcut: c.shortcut }} onClick={c.run} menu={menu} split={split} iconColor={iconColor} />
  );
}

function Combo({ value, options, width, onPick, label, render, filterable }: { value: string; options: string[]; width: number; onPick: (v: string) => void; label: string; render?: (o: string) => React.ReactNode; filterable?: boolean }) {
  const [text, setText] = useState(value);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  useEffect(() => setText(value), [value]);
  void filterable;
  return (
    <span style={{ display: "inline-flex", position: "relative" }} onMouseDown={(e) => e.stopPropagation()}>
      <input
        className="aw-field"
        style={{ width, borderRight: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
        value={text}
        aria-label={label}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); onPick(text); }
          if (e.key === "Escape") { e.preventDefault(); setText(value); (e.target as HTMLElement).blur(); }
        }}
        onFocus={(e) => e.target.select()}
      />
      <button className="aw-btn" style={{ height: 26, minWidth: 16, padding: 0, border: "1px solid var(--line)", borderRadius: "0 3px 3px 0" }} aria-label={`${label}: список`} aria-haspopup="listbox" onMouseDown={(e) => { e.preventDefault(); setAnchor(anchor ? null : (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect()); }}>▾</button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)}>
          <div style={{ maxHeight: 320, overflow: "auto", minWidth: width + 16 }}>
            {options.map((o) => (
              <button key={o} className={`aw-mi ${o === value ? "checked" : ""}`} onClick={() => { setAnchor(null); onPick(o); }}>{render ? render(o) : o}</button>
            ))}
          </div>
        </Popover>
      )}
    </span>
  );
}

function Num({ value, onCommit, step = 0.1, width = 56, label, min = 0, max = 1000 }: { value: number; onCommit: (v: number) => void; step?: number; width?: number; label: string; min?: number; max?: number }) {
  const [t, setT] = useState(String(value));
  useEffect(() => setT(String(value)), [value]);
  const commit = () => {
    const v = parseFloat(t.replace(",", "."));
    if (isNaN(v) || v < min || v > max) { setT(String(value)); return; }
    if (v !== value) onCommit(v);
  };
  return <input className="aw-field" type="number" step={step} min={min} max={max} style={{ width }} value={t} aria-label={label} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />;
}

function StyleGallery({ app }: { app: App }) {
  const [off, setOff] = useState(0);
  const vis = STYLE_DEFS.slice(off, off + 6);
  const prev = (s: (typeof STYLE_DEFS)[number], size = 1) => {
    const base: React.CSSProperties = { fontFamily: "Calibri, Carlito, sans-serif", fontSize: 14 * size, whiteSpace: "nowrap", overflow: "hidden" };
    const m: Record<string, React.CSSProperties> = {
      normal: { fontSize: 13 * size }, nospace: { fontSize: 13 * size }, title: { fontSize: 22 * size }, subtitle: { color: "#5a5a5a", letterSpacing: 1 },
      h1: { fontSize: 17 * size, color: "#2f5496" }, h2: { fontSize: 15 * size, color: "#2f5496" }, h3: { color: "#1f3763" }, h4: { fontStyle: "italic", color: "#2f5496" }, h5: { color: "#2f5496" }, h6: { color: "#1f3763" },
      quote: { fontStyle: "italic", color: "#404040" }, intense: { fontStyle: "italic", color: "#2f5496" }, caption: { fontSize: 11 * size, fontStyle: "italic", color: "#44546a" },
    };
    return { ...base, ...m[s.id] };
  };
  const Card = ({ s, close }: { s: (typeof STYLE_DEFS)[number]; close?: () => void }) => (
    <button className={`aw-style ${app.fmt.style === s.id ? "active" : ""}`} aria-label={`Стиль ${s.name}`} aria-pressed={app.fmt.style === s.id} onClick={() => { close?.(); app.act.applyStyle(s.id); }}>
      <span style={prev(s)}>АаБбВв</span>
      <span className="nm">{s.name}</span>
    </button>
  );
  return (
    <div className="aw-gallery" role="listbox" aria-label="Галерея стилей">
      {vis.map((s) => <Card key={s.id} s={s} />)}
      <div className="aw-col" style={{ gap: 0 }}>
        <Btn icon={ChevronUp} ariaLabel="Предыдущие стили" tip={{ name: "Предыдущие стили" }} disabled={off === 0} onClick={() => setOff(Math.max(0, off - 1))} />
        <Btn icon={ChevronsDown} ariaLabel="Следующие стили" tip={{ name: "Следующие стили" }} disabled={off + 6 >= STYLE_DEFS.length} onClick={() => setOff(Math.min(STYLE_DEFS.length - 6, off + 1))} />
        <Btn icon={ChevronsDown} ariaLabel="Все стили" tip={{ name: "Все стили", desc: "Развернуть галерею стилей" }} menu={(close) => (
          <div style={{ width: 340 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 6 }}>{STYLE_DEFS.map((s) => <Card key={s.id} s={s} close={close} />)}</div>
            <MenuSep />
            <MenuItem label="Очистить формат" icon={RemoveFormatting} close={close} onClick={() => app.act.clearFormat()} />
          </div>
        )} />
      </div>
    </div>
  );
}

const colorIcon = (c: string) => c;

function Home({ app }: { app: App }) {
  const { fmt, settings, act } = app;
  const [fontColor, setFontColor] = useState("#ff0000");
  const [hl, setHl] = useState("#ffff00");
  const lineMenu = (close: () => void) => (
    <>
      {[1, 1.15, 1.5, 2, 2.5, 3].map((v) => <MenuItem key={v} label={String(v)} close={close} onClick={() => act.lineSpacing(v)} />)}
      <MenuSep />
      <MenuItem label="Другие междустрочные интервалы…" close={close} onClick={() => app.setDialog({ name: "paragraph" })} />
      <MenuItem label="Добавить интервал перед абзацем (12 пт)" close={close} onClick={() => act.spacing(12, null)} />
      <MenuItem label="Удалить интервал перед абзацем" close={close} onClick={() => act.spacing(0, null)} />
      <MenuItem label="Добавить интервал после абзаца (10 пт)" close={close} onClick={() => act.spacing(null, 10)} />
      <MenuItem label="Удалить интервал после абзаца" close={close} onClick={() => act.spacing(null, 0)} />
    </>
  );
  const listMenu = (kinds: [string, string][]) => (close: () => void) => (
    <>
      <MenuLabel>Библиотека</MenuLabel>
      {kinds.map(([t, n]) => <MenuItem key={t} label={n} close={close} onClick={() => act.listType(t)} />)}
    </>
  );
  return (
    <>
      <Group label="Буфер обмена">
        <Btn large icon={ClipboardPaste} label="Вставить" split tip={{ name: "Вставить", desc: "Вставить содержимое буфера обмена", shortcut: "Ctrl+V" }} onClick={app.commands.paste.run} menu={(close) => (
          <>
            <MenuItem label="Сохранить исходное форматирование" close={close} onClick={() => void app.pasteWith("keep")} />
            <MenuItem label="Объединить форматирование" close={close} onClick={() => void app.pasteWith("merge")} />
            <MenuItem label="Сохранить только текст" shortcut="Ctrl+Shift+V" close={close} onClick={() => void app.pasteWith("text")} />
          </>
        )} />
        <Col>
          <CB app={app} id="cut" icon={Scissors} />
          <CB app={app} id="copy" icon={Copy} />
          <Btn icon={Paintbrush} active={app.painterState !== "off"} tip={{ name: "Формат по образцу", desc: "Один щелчок — однократное применение, двойной — многократное. Esc — выход." }} onClick={app.commands.formatPainter.run} onDoubleClick={() => app.startPainter("multi")} />
        </Col>
      </Group>

      <Group label="Шрифт">
        <Col>
          <Row>
            <Combo label="Шрифт" value={fmt.font} width={132} options={[...new Set([...settings.recentFonts, ...FONTS])]} onPick={act.setFont} render={(o) => <span style={{ fontFamily: `"${o}", sans-serif` }}>{o}</span>} />
            <Combo label="Размер шрифта" value={String(fmt.size)} width={38} options={SIZES.map(String)} onPick={(v) => act.setSize(parseFloat(v.replace(",", ".")))} />
            <CB app={app} id="grow" icon={Type} />
            <CB app={app} id="shrink" icon={CaseSensitive} />
            <Btn icon={CaseSensitive} ariaLabel="Регистр" tip={{ name: "Регистр", desc: "Сменить регистр выделенного текста" }} menu={(close) => (
              <>
                {[["sentence", "Как в предложениях."], ["lower", "все строчные"], ["upper", "ВСЕ ПРОПИСНЫЕ"], ["title", "Начинать С Прописных"], ["toggle", "иЗМЕНИТЬ РЕГИСТР"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.changeCase(k)} />)}
              </>
            )} />
            <CB app={app} id="clear" icon={RemoveFormatting} />
          </Row>
          <Row>
            <CB app={app} id="bold" icon={Bold} />
            <CB app={app} id="italic" icon={Italic} />
            <Btn icon={Underline} split active={fmt.underline} tip={{ name: "Подчёркнутый", desc: "Подчеркнуть текст", shortcut: "Ctrl+U" }} onClick={app.commands.underline.run} menu={(close) => (
              <>
                {[["solid", "Одинарное"], ["double", "Двойное"], ["dotted", "Точечное"], ["dashed", "Пунктирное"], ["wavy", "Волнистое"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.underlineStyle(k)} />)}
              </>
            )} />
            <CB app={app} id="strike" icon={Strikethrough} />
            <CB app={app} id="sub" icon={Subscript} />
            <CB app={app} id="sup" icon={Superscript} />
            <Btn icon={Sparkles} ariaLabel="Текстовые эффекты" tip={{ name: "Текстовые эффекты", desc: "Тень, контур, капитель" }} menu={(close) => (
              <>
                <MenuItem label="Тень" close={close} onClick={() => act.textEffect("text-shadow:2px 2px 3px rgba(0,0,0,.45)")} />
                <MenuItem label="Контур" close={close} onClick={() => act.textEffect("-webkit-text-stroke:1px #2f5496;color:transparent")} />
                <MenuItem label="Свечение" close={close} onClick={() => act.textEffect("text-shadow:0 0 6px #5b9bd5,0 0 10px #5b9bd5")} />
                <MenuItem label="Малые прописные" close={close} onClick={() => act.textEffect("font-variant:small-caps")} />
                <MenuItem label="Все прописные" close={close} onClick={() => act.textEffect("text-transform:uppercase")} />
                <MenuSep />
                <MenuItem label="Удалить эффекты" close={close} onClick={() => act.textEffect("")} />
              </>
            )} />
            <Btn icon={Highlighter} split iconColor={hl} tip={{ name: "Цвет выделения текста", desc: "Выделить текст цветом" }} onClick={() => act.highlight(hl)} menu={(close) => <ColorMenu close={close} noneLabel="Нет цвета" recent={settings.recentColors} onPick={(c) => { if (c) setHl(c); act.highlight(c); }} />} />
            <Btn icon={Type} split iconColor={colorIcon(fontColor)} tip={{ name: "Цвет шрифта", desc: "Изменить цвет текста" }} onClick={() => act.color(fontColor)} menu={(close) => <ColorMenu close={close} recent={settings.recentColors} onPick={(c) => { if (c) setFontColor(c); act.color(c); }} />} />
          </Row>
        </Col>
      </Group>

      <Group label="Абзац">
        <Col>
          <Row>
            <Btn icon={List} split active={fmt.ul} tip={{ name: "Маркеры", desc: "Маркированный список" }} onClick={app.commands.ul.run} menu={listMenu([["disc", "● Круг"], ["circle", "○ Окружность"], ["square", "■ Квадрат"]])} />
            <Btn icon={ListOrdered} split active={fmt.ol} tip={{ name: "Нумерация", desc: "Нумерованный список" }} onClick={app.commands.ol.run} menu={listMenu([["decimal", "1. 2. 3."], ["lower-alpha", "a. b. c."], ["upper-alpha", "A. B. C."], ["lower-roman", "i. ii. iii."], ["upper-roman", "I. II. III."], ["decimal-leading-zero", "01. 02. 03."]])} />
            <Btn icon={ListTree} tip={{ name: "Многоуровневый список", desc: "Список с вложенными уровнями (Tab / Shift+Tab)" }} menu={(close) => (
              <>
                <MenuItem label="Нумерованный многоуровневый" close={close} onClick={() => app.exec("insertOrderedList")} />
                <MenuItem label="Маркированный многоуровневый" close={close} onClick={() => app.exec("insertUnorderedList")} />
                <MenuSep />
                <MenuItem label="Понизить уровень (Tab)" icon={IndentIncrease} close={close} onClick={() => app.exec("indent", undefined, true)} />
                <MenuItem label="Повысить уровень (Shift+Tab)" icon={IndentDecrease} close={close} onClick={() => app.exec("outdent", undefined, true)} />
              </>
            )} />
            <CB app={app} id="outdent" icon={IndentDecrease} />
            <CB app={app} id="indent" icon={IndentIncrease} />
            <Btn icon={ArrowDownAZ} tip={{ name: "Сортировка", desc: "Сортировать выделенные абзацы по алфавиту" }} onClick={() => app.edit(() => {
              const r = app.savedRange.current;
              const ed = app.edRef.current!;
              const bs = r ? Array.from(ed.querySelectorAll<HTMLElement>("p,li,h1,h2,h3,h4,h5,h6")).filter((b) => r.intersectsNode(b)) : [];
              if (bs.length < 2) return "Выделите несколько абзацев для сортировки";
              const parent = bs[0].parentElement;
              if (!bs.every((b) => b.parentElement === parent)) return "Абзацы должны находиться в одном контейнере";
              const after = bs[bs.length - 1].nextSibling;
              bs.sort((a, b) => (a.textContent ?? "").localeCompare(b.textContent ?? "", undefined, { numeric: true })).forEach((b) => parent!.insertBefore(b, after));
            })} />
            <CB app={app} id="marks" icon={Pilcrow} />
          </Row>
          <Row>
            <CB app={app} id="alignL" icon={AlignLeft} />
            <CB app={app} id="alignC" icon={AlignCenter} />
            <CB app={app} id="alignR" icon={AlignRight} />
            <CB app={app} id="alignJ" icon={AlignJustify} />
            <Btn icon={ListMinus} tip={{ name: "Междустрочный интервал", desc: "Интервалы между строками и абзацами" }} menu={lineMenu} />
            <Btn icon={PaintBucket} split tip={{ name: "Заливка", desc: "Цвет фона абзаца" }} onClick={() => act.shade("#fff2cc")} menu={(close) => <ColorMenu close={close} noneLabel="Нет цвета" recent={settings.recentColors} onPick={act.shade} />} />
            <Btn icon={Square} tip={{ name: "Границы", desc: "Границы абзаца" }} menu={(close) => (
              <>
                {[["bottom", "Нижняя граница"], ["top", "Верхняя граница"], ["left", "Левая граница"], ["right", "Правая граница"], ["none", "Нет границы"], ["all", "Все границы"], ["outside", "Внешние границы"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.border(k)} />)}
                <MenuSep />
                <MenuItem label="Границы и заливка…" close={close} onClick={() => app.setDialog({ name: "paragraph" })} />
              </>
            )} />
          </Row>
        </Col>
      </Group>

      <Group label="Стили">
        <StyleGallery app={app} />
      </Group>

      <Group label="Редактирование">
        <Col>
          <CB app={app} id="find" icon={Search} label="Найти" />
          <CB app={app} id="replace" icon={Replace} label="Заменить" />
          <Btn icon={MousePointer2} label="Выделить" tip={{ name: "Выделить" }} menu={(close) => <MenuItem label="Выделить всё" shortcut="Ctrl+A" close={close} onClick={() => app.exec("selectAll")} />} />
        </Col>
      </Group>
    </>
  );
}

function PageMenus({ app }: { app: App }) {
  const p = app.doc.page;
  const set = app.act.pageSettings;
  const presets: [string, PageSettings["margins"]][] = [
    ["Обычные", { top: 2.54, bottom: 2.54, left: 2.54, right: 2.54 }],
    ["Узкие", { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 }],
    ["Умеренные", { top: 2.54, bottom: 2.54, left: 1.91, right: 1.91 }],
    ["Широкие", { top: 2.54, bottom: 2.54, left: 5.08, right: 5.08 }],
    ["ГОСТ (левое 3 см)", { top: 2, bottom: 2, left: 3, right: 1.5 }],
  ];
  return (
    <>
      <Btn large icon={Square} label="Поля" tip={{ name: "Поля", desc: "Задать размеры полей страницы" }} menu={(close) => (
        <>
          {presets.map(([n, m]) => <MenuItem key={n} label={`${n}: В ${m.top} Н ${m.bottom} Л ${m.left} П ${m.right} см`} close={close} checked={JSON.stringify(m) === JSON.stringify(p.margins)} onClick={() => set({ margins: m })} />)}
          <MenuSep />
          <MenuItem label="Настраиваемые поля…" close={close} onClick={() => app.setDialog({ name: "pagesetup" })} />
        </>
      )} />
      <Btn large icon={RotateCw} label="Ориентация" tip={{ name: "Ориентация", desc: "Книжная или альбомная" }} menu={(close) => (
        <>
          <MenuItem label="Книжная" checked={p.orientation === "portrait"} close={close} onClick={() => set({ orientation: "portrait" })} />
          <MenuItem label="Альбомная" checked={p.orientation === "landscape"} close={close} onClick={() => set({ orientation: "landscape" })} />
        </>
      )} />
      <Btn large icon={FileText} label="Размер" tip={{ name: "Размер", desc: "Размер бумаги" }} menu={(close) => (
        <>
          {(Object.keys(PAGE_SIZES) as PageSettings["size"][]).map((k) => <MenuItem key={k} label={PAGE_SIZES[k].label} checked={p.size === k} close={close} onClick={() => set({ size: k })} />)}
        </>
      )} />
      <Btn large icon={Columns2} label="Колонки" tip={{ name: "Колонки", desc: "Разбить текст на колонки. При нескольких колонках автоматическая разбивка по страницам приблизительная." }} menu={(close) => (
        <>
          {[1, 2, 3].map((n) => <MenuItem key={n} label={n === 1 ? "Одна" : n === 2 ? "Две" : "Три"} checked={p.columns === n} close={close} onClick={() => set({ columns: n })} />)}
        </>
      )} />
    </>
  );
}

function Insert({ app }: { app: App }) {
  const { act } = app;
  const [hover, setHover] = useState({ r: 0, c: 0 });
  const shapes: [string, string][] = [
    ["Линия", '<hr style="border:0;border-top:2px solid #4472c4;margin:8px 0"><p><br></p>'],
    ["Прямоугольник", '<div style="border:2px solid #4472c4;background:#dae3f3;padding:12px;margin:6px 0">Текст в фигуре</div><p><br></p>'],
    ["Выноска", '<div style="border:2px solid #ed7d31;background:#fbe5d6;padding:12px;margin:6px 0;border-radius:14px">Текст выноски</div><p><br></p>'],
  ];
  const symbols = ["—", "–", "…", "©", "®", "™", "§", "¶", "°", "±", "×", "÷", "«", "»", "€", "£", "¥", "№", "\u00a0"];
  return (
    <>
      <Group label="Страницы">
        <Btn large icon={FilePlus} label="Пустая стр." tip={{ name: "Пустая страница", desc: "Вставить пустую страницу" }} onClick={act.blankPage} />
        <Btn large icon={SeparatorHorizontal} label="Разрыв" tip={{ name: "Разрыв страницы", desc: "Начать следующую страницу", shortcut: "Ctrl+Enter" }} onClick={act.pageBreak} />
      </Group>
      <Group label="Таблицы">
        <Btn large icon={TableIcon} label="Таблица" tip={{ name: "Таблица", desc: "Вставить таблицу" }} menu={(close) => (
          <div style={{ padding: 6 }}>
            <MenuLabel>{hover.r ? `${hover.c} × ${hover.r}` : "Вставка таблицы"}</MenuLabel>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 18px)", gap: 2 }} onMouseLeave={() => setHover({ r: 0, c: 0 })}>
              {Array.from({ length: 80 }).map((_, i) => {
                const r = Math.floor(i / 10) + 1, c = (i % 10) + 1;
                return <button key={i} aria-label={`${r} строк, ${c} столбцов`} onMouseEnter={() => setHover({ r, c })} onClick={() => { close(); act.table(r, c); }} style={{ width: 18, height: 18, border: "1px solid " + (r <= hover.r && c <= hover.c ? "var(--accent)" : "var(--line)"), background: r <= hover.r && c <= hover.c ? "var(--pressed)" : "transparent", padding: 0, cursor: "pointer" }} />;
              })}
            </div>
            <MenuSep />
            <MenuItem label="Вставить таблицу…" close={close} onClick={() => app.setDialog({ name: "inserttable" })} />
          </div>
        )} />
      </Group>
      <Group label="Иллюстрации">
        <Btn large icon={ImageIcon} label="Рисунок" tip={{ name: "Рисунки", desc: "Вставить рисунок из файла (PNG, JPEG, GIF, BMP, WebP, SVG)" }} onClick={() => document.getElementById("aw-img-input")?.click()} />
        <Btn large icon={Shapes} label="Фигуры" tip={{ name: "Фигуры", desc: "Вставить линию или текстовую фигуру" }} menu={(close) => <>{shapes.map(([n, h]) => <MenuItem key={n} label={n} close={close} onClick={() => act.block(h)} />)}</>} />
        <Col>
          <CB app={app} id="chart" icon={BarChart3} label="Диаграмма" />
          <CB app={app} id="equation" icon={Sigma} label="Уравнение" />
          <Btn icon={Network} label="SmartArt" tip={{ name: "SmartArt", desc: "Вставить блок-схему, организационную или циклическую диаграмму; тексты блоков редактируются в документе" }} menu={(close) => (
            <>
              <MenuItem label="Процесс (блоки со стрелками)" close={close} onClick={() => act.diagram("process")} />
              <MenuItem label="Организационная схема" close={close} onClick={() => act.diagram("org")} />
              <MenuItem label="Цикл" close={close} onClick={() => act.diagram("cycle")} />
            </>
          )} />
        </Col>
      </Group>
      <Group label="Ссылки">
        <Btn large icon={LinkIcon} label="Ссылка" tip={{ name: "Ссылка", desc: "Вставить гиперссылку", shortcut: "Ctrl+K" }} onClick={app.commands.link.run} />
        <Btn large icon={BookMarked} label="Закладка" tip={{ name: "Закладка", desc: "Вставить закладку" }} onClick={() => app.setDialog({ name: "bookmark" })} />
      </Group>
      <Group label="Примечания">
        <CB app={app} id="comment" icon={MessageSquarePlus} large label="Примечание" />
      </Group>
      <Group label="Колонтитулы">
        <Btn large icon={PanelTop} label="Верхний" tip={{ name: "Верхний колонтитул", desc: "Текст вверху каждой страницы" }} onClick={() => app.setDialog({ name: "headerfooter" })} />
        <Btn large icon={PanelBottom} label="Нижний" tip={{ name: "Нижний колонтитул", desc: "Текст внизу каждой страницы" }} onClick={() => app.setDialog({ name: "headerfooter" })} />
        <Btn large icon={Hash} label="№ страницы" active={app.doc.page.pageNumbers} tip={{ name: "Номер страницы", desc: "Показать или скрыть номера страниц внизу" }} onClick={() => act.pageSettings({ pageNumbers: !app.doc.page.pageNumbers })} />
      </Group>
      <Group label="Текст">
        <Btn large icon={CalendarClock} label="Дата и время" tip={{ name: "Дата и время", desc: "Вставить текущую дату и время" }} onClick={() => act.text(new Date().toLocaleString(app.doc.language))} />
        <Btn large icon={Heading} label="Буквица" tip={{ name: "Буквица", desc: "Крупная первая буква абзаца" }} menu={(close) => (
          <>
            <MenuItem label="Нет" close={close} onClick={() => app.edit(() => { const b = app.act.selCells; void b; document.querySelectorAll(".dropcap").forEach((x) => x.classList.remove("dropcap")); })} />
            <MenuItem label="В тексте" close={close} onClick={() => app.edit(() => { const r = app.savedRange.current; const ed = app.edRef.current!; const p = Array.from(ed.querySelectorAll("p")).find((x) => r?.intersectsNode(x)); if (p) p.classList.add("dropcap"); else return "Поставьте курсор в абзац"; })} />
          </>
        )} />
      </Group>
      <Group label="Символы">
        <Btn large icon={Omega} label="Символ" tip={{ name: "Символ", desc: "Вставить символ или специальный знак" }} menu={(close) => (
          <div style={{ width: 200 }}>
            <MenuLabel>Специальные символы</MenuLabel>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 2, padding: "2px 6px" }}>
              {symbols.map((s) => <button key={s} className="aw-btn" style={{ width: 28 }} aria-label={`Символ ${s === "\u00a0" ? "неразрывный пробел" : s}`} onClick={() => { close(); act.text(s); }}>{s === "\u00a0" ? "␣" : s}</button>)}
            </div>
            <MenuSep />
            <MenuItem label="Другие символы…" close={close} onClick={() => app.setDialog({ name: "symbol" })} />
          </div>
        )} />
      </Group>
    </>
  );
}

function Design({ app }: { app: App }) {
  const { act, doc } = app;
  const p = doc.page;
  const presets: [string, number, number][] = [["По умолчанию (1,08 / 8 пт)", 1.08, 8], ["Без интервалов", 1, 0], ["Компактный (1,0 / 4 пт)", 1, 4], ["Свободный (1,5 / 10 пт)", 1.5, 10], ["Двойной (2,0 / 0 пт)", 2, 0]];
  return (
    <>
      <Group label="Темы документа">
        <Btn large icon={Palette} label="Тема" tip={{ name: "Тема документа", desc: "Пресет шрифта по умолчанию и цвета заголовков для всего документа" }} menu={(close) => (
          <>
            {Object.entries(THEMES).map(([id, t]) => (
              <MenuItem key={id} label={`${t.label}: ${t.fontFamily}, ${t.fontSize} пт`} checked={(p.theme ?? "office") === id} close={close} onClick={() => act.pageSettings({ theme: id, fontFamily: t.fontFamily, fontSize: t.fontSize })} />
            ))}
          </>
        )} />
      </Group>
      <Group label="Форматирование документа">
        <Btn large icon={Type} label="Шрифты" tip={{ name: "Шрифты документа", desc: "Шрифт по умолчанию для всего документа" }} menu={(close) => <div style={{ maxHeight: 320, overflow: "auto" }}>{FONTS.map((f) => <MenuItem key={f} label={f} checked={p.fontFamily === f} close={close} onClick={() => act.pageSettings({ fontFamily: f })} />)}</div>} />
        <Btn large icon={ListMinus} label="Интервал" tip={{ name: "Интервал между абзацами", desc: "Применить ко всем абзацам документа" }} menu={(close) => (
          <>
            {presets.map(([n, l, a]) => <MenuItem key={n} label={n} close={close} onClick={() => app.edit(() => { app.edRef.current!.querySelectorAll<HTMLElement>("p:not(.title):not(.subtitle)").forEach((b) => { if (!b.closest("td,th,[data-toc]")) { b.style.lineHeight = String(l); b.style.marginBottom = a + "pt"; b.style.marginTop = ""; } }); })} />)}
          </>
        )} />
      </Group>
      <Group label="Фон страницы">
        <Btn large icon={Droplet} label="Подложка" tip={{ name: "Подложка", desc: "Текст на фоне страниц" }} onClick={() => app.setDialog({ name: "watermark" })} />
        <Btn large icon={Palette} label="Цвет страницы" tip={{ name: "Цвет страницы", desc: "Фон страницы" }} menu={(close) => <ColorMenu close={close} noneLabel="Нет цвета" recent={app.settings.recentColors} onPick={(c) => act.pageSettings({ background: c ?? "#ffffff" })} />} />
        <Btn large icon={Square} label="Границы стр." active={p.pageBorder} tip={{ name: "Границы страниц", desc: "Рамка вокруг страницы" }} onClick={() => act.pageSettings({ pageBorder: !p.pageBorder })} />
      </Group>
    </>
  );
}

function Layout({ app }: { app: App }) {
  const { act, indents, doc } = app;
  const px2cm = (v: number) => Math.round((v / 37.795) * 100) / 100;
  return (
    <>
      <Group label="Параметры страницы">
        <PageMenus app={app} />
        <Col>
          <Btn icon={SeparatorHorizontal} label="Разрывы" tip={{ name: "Разрывы", desc: "Разрыв страницы" }} menu={(close) => <MenuItem label="Страница" close={close} onClick={act.pageBreak} />} />
          <Btn icon={SpellCheck} label="Переносы" active={doc.page.hyphenation} tip={{ name: "Расстановка переносов", desc: "Автоматические переносы слов (CSS hyphens, зависит от языка документа)" }} onClick={() => act.pageSettings({ hyphenation: !doc.page.hyphenation })} />
          <Btn icon={Square} label="Все параметры" tip={{ name: "Параметры страницы" }} onClick={() => app.setDialog({ name: "pagesetup" })} />
        </Col>
      </Group>
      <Group label="Абзац">
        <Col>
          <Row><span style={{ width: 70 }}>Отступ слева</span><Num label="Отступ слева, см" value={px2cm(indents.left)} onCommit={(v) => act.paragraph({ left: v })} /></Row>
          <Row><span style={{ width: 70 }}>Справа</span><Num label="Отступ справа, см" value={px2cm(indents.right)} onCommit={(v) => act.paragraph({ right: v })} /></Row>
        </Col>
        <Col>
          <Row><span style={{ width: 60 }}>Перед, пт</span><Num label="Интервал перед, пт" step={1} value={0} onCommit={(v) => act.paragraph({ before: v })} /></Row>
          <Row><span style={{ width: 60 }}>После, пт</span><Num label="Интервал после, пт" step={1} value={8} onCommit={(v) => act.paragraph({ after: v })} /></Row>
        </Col>
      </Group>
    </>
  );
}

function References({ app }: { app: App }) {
  return (
    <>
      <Group label="Оглавление">
        <Btn large icon={ListChecks} label="Оглавление" tip={{ name: "Оглавление", desc: "Вставляет оглавление по стилям «Заголовок 1–3» или обновляет существующее" }} onClick={app.act.toc} />
        <Btn large icon={Replace} label="Обновить" disabled={!app.edRef.current?.querySelector("[data-toc]")} tip={{ name: "Обновить таблицу", desc: "Пересчитать заголовки и номера страниц" }} onClick={app.act.toc} />
      </Group>
      <Group label="Сноски">
        <CB app={app} id="footnote" icon={Superscript} large label="Сноска" />
        <CB app={app} id="endnote" icon={Subscript} large label="Концевая сноска" />
      </Group>
      <Group label="Ссылки">
        <CB app={app} id="crossref" icon={LinkIcon} large label="Перекрёстная ссылка" />
      </Group>
      <Group label="Название">
        <Btn large icon={Hash} label="Название" tip={{ name: "Вставить название", desc: "Подпись с автоматической нумерацией" }} menu={(close) => (
          <>
            {["Рисунок", "Таблица"].map((k) => <MenuItem key={k} label={k} close={close} onClick={() => { const n = Array.from(app.edRef.current!.querySelectorAll("p.caption")).filter((c) => c.textContent?.startsWith(k)).length + 1; app.act.html(`<p class="caption">${k} ${n}</p>`); }} />)}
          </>
        )} />
      </Group>
    </>
  );
}

function Review({ app }: { app: App }) {
  const c = app.doc.comments.filter((x) => app.liveCids.includes(x.id));
  const step = (d: 1 | -1) => {
    if (!c.length) return app.toastMsg("В документе нет примечаний");
    const i = c.findIndex((x) => x.id === app.activeCid);
    const next = c[(i + d + c.length) % c.length];
    app.setShowComments(true);
    app.setActiveCid(next.id);
    const el = app.edRef.current?.querySelector<HTMLElement>(`span.aw-comment[data-cid="${next.id}"]`);
    el?.scrollIntoView({ block: "center" });
  };
  return (
    <>
      <Group label="Правописание">
        <Btn large icon={SpellCheck} label="Орфография" active={app.settings.spellcheck} tip={{ name: "Проверка орфографии", desc: "Включает или отключает подчёркивание ошибок (проверка выполняется словарём браузера)" }} onClick={() => app.setSettings({ spellcheck: !app.settings.spellcheck })} />
        <CB app={app} id="wordCount" icon={BookOpen} large label="Статистика" />
      </Group>
      <Group label="Язык">
        <Btn large icon={Languages} label="Язык" tip={{ name: "Язык проверки", desc: "Язык документа" }} onClick={() => app.setDialog({ name: "language" })} />
      </Group>
      <Group label="Примечания">
        <CB app={app} id="comment" icon={MessageSquarePlus} large label="Создать" />
        <Btn large icon={Trash2} label="Удалить" disabled={app.activeCid == null || !c.some((x) => x.id === app.activeCid)} tip={{ name: "Удалить примечание" }} onClick={() => { const id = app.activeCid; app.edit(() => { const el = app.edRef.current?.querySelector<HTMLElement>(`span.aw-comment[data-cid="${id}"]`); if (el) el.replaceWith(...Array.from(el.childNodes)); }); app.updateDoc({ comments: app.doc.comments.filter((x) => x.id !== id) }); app.markDirty(); }} />
        <Col>
          <Btn icon={ChevronLeft} label="Назад" tip={{ name: "Предыдущее примечание" }} onClick={() => step(-1)} />
          <Btn icon={ChevronRight} label="Далее" tip={{ name: "Следующее примечание" }} onClick={() => step(1)} />
          <Btn icon={MessageSquareOff} label="Область" active={app.showComments} tip={{ name: "Показать примечания" }} onClick={() => app.setShowComments(!app.showComments)} />
        </Col>
      </Group>
      <Group label="Запись исправлений">
        <Btn large icon={Pilcrow} label="Исправления" active={app.doc.page.trackChanges} tip={{ name: "Исправления", desc: "Записывать вставки и удаления как исправления (Track Changes). Ctrl+Shift+E", shortcut: "Ctrl+Shift+E" }} onClick={app.commands.toggleTrack.run} />
        <Col>
          <Btn icon={Check} label="Принять" tip={{ name: "Принять исправление", desc: "Применить исправление под курсором" }} onClick={app.commands.acceptChange.run} />
          <Btn icon={X} label="Отклонить" tip={{ name: "Отклонить исправление", desc: "Отменить исправление под курсором" }} onClick={app.commands.rejectChange.run} />
        </Col>
        <Col>
          <Btn label="Принять все" tip={{ name: "Принять все исправления" }} onClick={app.commands.acceptAllChanges.run} />
          <Btn label="Отклонить все" tip={{ name: "Отклонить все исправления" }} onClick={app.commands.rejectAllChanges.run} />
        </Col>
      </Group>
    </>
  );
}

function Mailings({ app }: { app: App }) {
  return (
    <>
      <Group label="Слияние">
        <CB app={app} id="mailmerge" icon={Mail} large label="Слияние почты" />
        <Col>
          <Btn icon={Mail} label="Поля слияния" tip={{ name: "Поля слияния", desc: "Шаблон: вставьте {{Поле}} в текст документа, данные — CSV (заголовки + строки). Для каждой строки создаётся отдельный документ." }} onClick={() => app.setDialog({ name: "mailmerge" })} />
        </Col>
      </Group>
    </>
  );
}

function View({ app }: { app: App }) {
  const { settings, setSettings } = app;
  const mode = settings.viewMode;
  const setMode = (m: typeof mode) => {
    setSettings({ viewMode: m });
    if (m === "read") setTimeout(() => app.fitWidth(), 60);
    if (m === "web" || m === "print") setTimeout(() => app.scheduleLayout(30), 30);
  };
  return (
    <>
      <Group label="Режимы">
        <Btn large icon={FileText} label="Разметка" active={mode === "print"} tip={{ name: "Разметка страницы", desc: "Страницы с полями и колонтитулами" }} onClick={() => setMode("print")} />
        <Btn large icon={BookOpen} label="Чтение" active={mode === "read"} tip={{ name: "Режим чтения", desc: "Документ только для просмотра, без линейки" }} onClick={() => setMode("read")} />
        <Btn large icon={Columns3} label="Веб" active={mode === "web"} tip={{ name: "Веб-разметка", desc: "Непрерывный поток без разбивки на страницы" }} onClick={() => setMode("web")} />
        <Btn large icon={ListTree} label="Структура" active={mode === "outline"} tip={{ name: "Структура", desc: "Показаны только заголовки; основной текст скрыт (в печати и экспорте не затрагивается)" }} onClick={() => setMode("outline")} />
      </Group>
      <Group label="Показать">
        <Col>
          <CB app={app} id="ruler" icon={RulerIcon} label="Линейка" />
          <CB app={app} id="navPane" icon={PanelTop} label="Область навигации" />
          <CB app={app} id="marks" icon={Pilcrow} label="Знаки абзаца" />
        </Col>
      </Group>
      <Group label="Масштаб">
        <CB app={app} id="zoomDialog" icon={ZoomIn} large label="Масштаб" />
        <CB app={app} id="zoom100" icon={Search} large label="100%" />
        <Btn large icon={Maximize} label="Страница" tip={{ name: "Одна страница" }} onClick={app.fitPage} />
        <Btn large icon={Columns3} label="По ширине" tip={{ name: "По ширине страницы" }} onClick={app.fitWidth} />
      </Group>
      <Group label="Тема">
        <Btn large icon={Moon} label="Оформление" tip={{ name: "Тема интерфейса", desc: "Светлая, тёмная или системная. Документ остаётся белым." }} menu={(close) => (
          <>
            {(["light", "dark", "system"] as const).map((t) => <MenuItem key={t} label={t === "light" ? "Светлая" : t === "dark" ? "Тёмная" : "Системная"} checked={settings.theme === t} close={close} onClick={() => setSettings({ theme: t })} />)}
          </>
        )} />
      </Group>
    </>
  );
}

function Help({ app }: { app: App }) {
  return (
    <>
      <Group label="Справка">
        <CB app={app} id="shortcuts" icon={Keyboard} large label="Сочетания клавиш" />
        <CB app={app} id="about" icon={Info} large label="О программе" />
      </Group>
    </>
  );
}

function TableDesign({ app }: { app: App }) {
  const t = app.tableEl;
  const { act, settings } = app;
  const chk = (k: "hdr" | "band" | "fcol", label: string) => (
    <label className="aw-chk"><input type="checkbox" checked={t?.dataset[k] === "1"} onChange={() => act.tableOp(k)} />{label}</label>
  );
  return (
    <>
      <Group label="Стили таблиц">
        <Btn large icon={TableIcon} label="Стиль" tip={{ name: "Стили таблиц" }} menu={(close) => <>{Object.entries(TABLE_STYLES).map(([k, n]) => <MenuItem key={k} label={n} checked={t?.dataset.ts === k} close={close} onClick={() => act.tableOp("style", k)} />)}</>} />
      </Group>
      <Group label="Параметры стилей">
        <Col>{chk("hdr", "Строка заголовка")}{chk("band", "Чередующиеся строки")}{chk("fcol", "Первый столбец")}</Col>
      </Group>
      <Group label="Оформление">
        <Btn large icon={PaintBucket} label="Заливка" tip={{ name: "Заливка ячеек" }} menu={(close) => <ColorMenu close={close} noneLabel="Нет цвета" recent={settings.recentColors} onPick={(c) => act.tableOp("shade", c ?? "")} />} />
        <Btn large icon={Square} label="Границы" tip={{ name: "Границы" }} menu={(close) => <>{[["all", "Все границы"], ["outside", "Внешние границы"], ["inside", "Внутренние границы"], ["top", "Верхняя граница"], ["bottom", "Нижняя граница"], ["left", "Левая граница"], ["right", "Правая граница"], ["none", "Нет границы"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.tableOp("borders", k)} />)}</>} />
        <Col>
          <Btn icon={Palette} label="Цвет пера" tip={{ name: "Цвет пера" }} menu={(close) => <ColorMenu close={close} onPick={(c) => c && act.tableOp("penColor", c)} />} />
          <Btn label={`Толщина: ${t?.dataset.bw ?? 1} px`} tip={{ name: "Толщина пера" }} menu={(close) => <>{[0.5, 1, 2, 3, 4].map((w) => <MenuItem key={w} label={`${w} px`} close={close} onClick={() => act.tableOp("penWidth", String(w))} />)}</>} />
        </Col>
      </Group>
    </>
  );
}

function TableLayout({ app }: { app: App }) {
  const { act } = app;
  return (
    <>
      <Group label="Таблица">
        <Btn large icon={MousePointer2} label="Выделить" tip={{ name: "Выделить" }} menu={(close) => <>{[["cell", "Выделить ячейку"], ["col", "Выделить столбец"], ["row", "Выделить строку"], ["table", "Выделить таблицу"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.selectTable(k as "cell")} />)}</>} />
      </Group>
      <Group label="Строки и столбцы">
        <Btn large icon={Trash2} label="Удалить" tip={{ name: "Удалить" }} menu={(close) => <>{[["delCol", "Удалить столбцы"], ["delRow", "Удалить строки"], ["delTable", "Удалить таблицу"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.tableOp(k)} />)}</>} />
        <Col>
          <Btn icon={ArrowUpToLine} label="Вставить сверху" tip={{ name: "Вставить строку сверху" }} onClick={() => act.tableOp("rowAbove")} />
          <Btn icon={ArrowDownToLine} label="Вставить снизу" tip={{ name: "Вставить строку снизу" }} onClick={() => act.tableOp("rowBelow")} />
        </Col>
        <Col>
          <Btn icon={ArrowLeftToLine} label="Вставить слева" tip={{ name: "Вставить столбец слева" }} onClick={() => act.tableOp("colLeft")} />
          <Btn icon={ArrowRightToLine} label="Вставить справа" tip={{ name: "Вставить столбец справа" }} onClick={() => act.tableOp("colRight")} />
        </Col>
      </Group>
      <Group label="Объединение">
        <Btn large icon={Merge} label="Объединить" tip={{ name: "Объединить ячейки", desc: "Выделите несколько ячеек или поставьте курсор — объединится с правой" }} onClick={() => act.tableOp("merge")} />
        <Btn large icon={Split} label="Разделить" tip={{ name: "Разделить ячейки", desc: "Разделяет ранее объединённую ячейку" }} onClick={() => act.tableOp("split")} />
      </Group>
      <Group label="Размер ячейки">
        <Col>
          <Row><span style={{ width: 52 }}>Высота</span><Num label="Высота строки, см" value={0.6} step={0.1} onCommit={(v) => act.tableOp("rowHeight", String(v))} /></Row>
          <Row><span style={{ width: 52 }}>Ширина</span><Num label="Ширина столбца, см" value={3} step={0.1} onCommit={(v) => act.tableOp("colWidth", String(v))} /></Row>
        </Col>
        <Col>
          <Btn icon={Rows3} label="Выровнять высоту" tip={{ name: "Выровнять высоту строк" }} onClick={() => act.tableOp("eqRows")} />
          <Btn icon={Columns3} label="Выровнять ширину" tip={{ name: "Выровнять ширину столбцов" }} onClick={() => act.tableOp("eqCols")} />
          <Btn label="Автоподбор" tip={{ name: "Автоподбор" }} menu={(close) => <><MenuItem label="По содержимому" close={close} onClick={() => act.tableOp("autofitContent")} /><MenuItem label="По ширине окна" close={close} onClick={() => act.tableOp("autofitWin")} /><MenuItem label="Фиксированная ширина" close={close} onClick={() => act.tableOp("fixed")} /></>} />
        </Col>
      </Group>
      <Group label="Выравнивание">
        <Col>
          <Row>
            <Btn icon={AlignLeft} ariaLabel="Текст по левому краю ячейки" tip={{ name: "По левому краю" }} onClick={() => act.tableOp("halign", "left")} />
            <Btn icon={AlignCenter} ariaLabel="Текст по центру ячейки" tip={{ name: "По центру" }} onClick={() => act.tableOp("halign", "center")} />
            <Btn icon={AlignRight} ariaLabel="Текст по правому краю ячейки" tip={{ name: "По правому краю" }} onClick={() => act.tableOp("halign", "right")} />
          </Row>
          <Row>
            <Btn label="Верх" tip={{ name: "Выровнять по верху" }} onClick={() => act.tableOp("valign", "top")} />
            <Btn label="Центр" tip={{ name: "Выровнять по центру по вертикали" }} onClick={() => act.tableOp("valign", "middle")} />
            <Btn label="Низ" tip={{ name: "Выровнять по низу" }} onClick={() => act.tableOp("valign", "bottom")} />
          </Row>
        </Col>
        <Btn large icon={Square} label="Поля ячеек" tip={{ name: "Поля ячеек" }} menu={(close) => <>{[2, 4, 7, 10].map((n) => <MenuItem key={n} label={`${n} px`} close={close} onClick={() => act.tableOp("padding", String(n))} />)}</>} />
        <Btn large icon={AlignCenter} label="Таблица" tip={{ name: "Выравнивание таблицы" }} menu={(close) => <>{[["left", "По левому краю"], ["center", "По центру"], ["right", "По правому краю"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => act.tableOp("tableAlign", k)} />)}</>} />
      </Group>
      <Group label="Данные">
        <Col>
          <Btn icon={ArrowDownAZ} label="Сортировка А→Я" tip={{ name: "Сортировка по возрастанию", desc: "По столбцу текущей ячейки (строка заголовка не сортируется)" }} onClick={() => act.tableOp("sortAsc")} />
          <Btn icon={ArrowDownZA} label="Сортировка Я→А" tip={{ name: "Сортировка по убыванию" }} onClick={() => act.tableOp("sortDesc")} />
        </Col>
      </Group>
    </>
  );
}

function PictureFormat({ app }: { app: App }) {
  const img = app.imgEl;
  const [lock, setLock] = useState(true);
  const cm = (v: number) => Math.round((v / 37.795) * 100) / 100;
  const w = img ? img.getBoundingClientRect().width / app.zoom : 0;
  const h = img ? img.getBoundingClientRect().height / app.zoom : 0;
  const rot = (d: number) => app.act.img((i) => { const m = /rotate\((-?\d+)deg\)/.exec(i.style.transform); const cur = m ? Number(m[1]) : 0; i.style.transform = d === 0 ? "" : `rotate(${(cur + d) % 360}deg)`; });
  const wrap = (mode: string) => app.act.img((i) => {
    i.style.float = ""; i.style.display = ""; i.style.margin = "";
    if (mode === "left") { i.style.float = "left"; i.style.margin = "0 12px 8px 0"; }
    if (mode === "right") { i.style.float = "right"; i.style.margin = "0 0 8px 12px"; }
    if (mode === "center") { i.style.display = "block"; i.style.margin = "8px auto"; }
  });
  return (
    <>
      <Group label="Размер">
        <Col>
          <Row><span style={{ width: 52 }}>Высота</span><Num key={"h" + h} label="Высота рисунка, см" value={cm(h)} min={0.2} onCommit={(v) => app.act.img((i) => { const ratio = i.naturalWidth / i.naturalHeight; i.style.height = v * 37.795 + "px"; if (lock) i.style.width = v * 37.795 * ratio + "px"; })} /></Row>
          <Row><span style={{ width: 52 }}>Ширина</span><Num key={"w" + w} label="Ширина рисунка, см" value={cm(w)} min={0.2} onCommit={(v) => app.act.img((i) => { const ratio = i.naturalWidth / i.naturalHeight; i.style.width = v * 37.795 + "px"; if (lock) i.style.height = (v * 37.795) / ratio + "px"; })} /></Row>
        </Col>
        <Col>
          <label className="aw-chk"><input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />Сохранять пропорции</label>
          <Btn label="Исходный размер" tip={{ name: "Сбросить размер" }} onClick={() => app.act.img((i) => { i.style.width = i.naturalWidth + "px"; i.style.height = i.naturalHeight + "px"; })} />
        </Col>
      </Group>
      <Group label="Упорядочение">
        <Btn large icon={ImageIcon} label="Обтекание" tip={{ name: "Обтекание текстом", desc: "В тексте / слева / справа / по центру" }} menu={(close) => <>{[["inline", "В тексте"], ["left", "Квадрат, слева"], ["right", "Квадрат, справа"], ["center", "Сверху и снизу (по центру)"]].map(([k, n]) => <MenuItem key={k} label={n} close={close} onClick={() => wrap(k)} />)}</>} />
        <Btn large icon={RotateCw} label="Повернуть" tip={{ name: "Повернуть" }} menu={(close) => <><MenuItem icon={RotateCw} label="Повернуть вправо на 90°" close={close} onClick={() => rot(90)} /><MenuItem icon={RotateCcw} label="Повернуть влево на 90°" close={close} onClick={() => rot(-90)} /><MenuItem label="Сбросить поворот" close={close} onClick={() => rot(0)} /></>} />
      </Group>
      <Group label="Специальные возможности">
        <Col>
          <span>Замещающий текст</span>
          <input className="aw-field" style={{ width: 200 }} aria-label="Замещающий текст" defaultValue={img?.alt ?? ""} key={img?.src.slice(-20)} onBlur={(e) => app.act.img((i) => (i.alt = e.target.value))} />
        </Col>
        <Btn large icon={Trash2} label="Удалить" tip={{ name: "Удалить рисунок" }} onClick={() => { app.act.img((i) => i.remove()); app.setImgEl(null); app.setTab("home"); }} />
      </Group>
    </>
  );
}

export function Ribbon({ app, tab }: { app: App; tab: string }) {
  return (
    <div className={`aw-ribbon ${app.settings.collapsedRibbon ? "collapsed" : ""}`} role="tabpanel" aria-label={tab} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("input,select,textarea,label")) e.preventDefault(); }}>
      {tab === "home" && <Home app={app} />}
      {tab === "insert" && <Insert app={app} />}
      {tab === "design" && <Design app={app} />}
      {tab === "layout" && <Layout app={app} />}
      {tab === "references" && <References app={app} />}
      {tab === "review" && <Review app={app} />}
      {tab === "mailings" && <Mailings app={app} />}
      {tab === "view" && <View app={app} />}
      {tab === "help" && <Help app={app} />}
      {tab === "tableDesign" && <TableDesign app={app} />}
      {tab === "tableLayout" && <TableLayout app={app} />}
      {tab === "pictureFormat" && <PictureFormat app={app} />}
      <Sep />
    </div>
  );
}

export { LANGUAGES };
