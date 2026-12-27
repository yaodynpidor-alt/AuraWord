import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { Big, BigSplit, Chev, ChevIcon, ColorGrid, DropSq, Group, MenuItem, MenuSep, Pop, saveFeedbackLocally, Sep, SmallRow, Spin, Split, Sq, TextIcon } from "./ui";
import { FONTS, SIZES, STYLES, STYLE_GROUPS, stylePreview } from "./useEditor";
import { esc } from "./useEditor";
import { SADesign, SAFormat } from "./smartart/ui";
import { WORDART } from "./smartart/model";
import { CM, PAGE_CM, type AppCtx, type PageSize } from "./types";

/* ============ helpers ============ */
export const tableHTML = (r: number, c: number) =>
  `<table class="wt"><tbody>${Array.from({ length: r }, () => `<tr>${Array.from({ length: c }, () => "<td><br></td>").join("")}</tr>`).join("")}</tbody></table><p><br></p>`;

export function currentCell(): HTMLTableCellElement | null {
  const s = window.getSelection();
  const n = s?.anchorNode;
  const el = n ? (n.nodeType === 3 ? n.parentElement : (n as HTMLElement)) : null;
  return (el?.closest("td,th") as HTMLTableCellElement) ?? null;
}

export function tableOp(c: AppCtx, op: string) {
  c.ed.restore();
  const cell = currentCell();
  if (!cell) return c.toast("Поставьте курсор в ячейку таблицы");
  const row = cell.parentElement as HTMLTableRowElement;
  const table = cell.closest("table") as HTMLTableElement;
  const idx = cell.cellIndex;
  const mkRow = () => {
    const r = document.createElement("tr");
    Array.from(row.cells).forEach(() => {
      const td = document.createElement("td");
      td.innerHTML = "<br>";
      r.appendChild(td);
    });
    return r;
  };
  switch (op) {
    case "rowAbove":
      row.before(mkRow());
      break;
    case "rowBelow":
      row.after(mkRow());
      break;
    case "colLeft":
    case "colRight":
      Array.from(table.rows).forEach((r) => {
        const td = document.createElement("td");
        td.innerHTML = "<br>";
        const ref = r.cells[idx];
        if (ref) op === "colLeft" ? ref.before(td) : ref.after(td);
        else r.appendChild(td);
      });
      break;
    case "delRow":
      if (table.rows.length <= 1) table.remove();
      else row.remove();
      break;
    case "delCol":
      if (row.cells.length <= 1) table.remove();
      else Array.from(table.rows).forEach((r) => r.cells[idx]?.remove());
      break;
    case "delTable":
      table.remove();
      break;
    case "merge": {
      const next = cell.nextElementSibling as HTMLTableCellElement | null;
      if (!next) return c.toast("Справа нет ячейки для объединения");
      cell.colSpan = (cell.colSpan || 1) + (next.colSpan || 1);
      if (next.textContent?.trim()) cell.innerHTML += " " + next.innerHTML;
      next.remove();
      break;
    }
    case "split": {
      if ((cell.colSpan || 1) > 1) {
        const td = document.createElement("td");
        td.innerHTML = "<br>";
        cell.colSpan -= 1;
        cell.after(td);
      } else c.toast("Ячейка уже не объединена");
      break;
    }
    case "header":
      row.querySelectorAll("td").forEach((td) => {
        const th = document.createElement("th");
        th.innerHTML = td.innerHTML;
        td.replaceWith(th);
      });
      break;
    case "grid":
      table.className = "wt";
      break;
    case "none":
      table.className = "wt none";
      break;
    case "banded":
      table.className = "wt banded";
      break;
    case "modern":
      table.className = "wt modern";
      break;
  }
  c.ed.computeStats();
  c.ed.bump();
}

export function addNote(c: AppCtx, kind: "fn" | "en") {
  c.ask(kind === "fn" ? "Сноска" : "Концевая сноска", [{ key: "t", label: "Текст сноски", type: "textarea" }], "Вставить").then((r) => {
    if (!r) return;
    const root = c.ed.ref.current!;
    const refs = root.querySelectorAll(`sup.${kind}ref`).length + 1;
    const mark = kind === "fn" ? String(refs) : ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"][refs - 1] ?? String(refs);
    c.ed.insertHTML(`<sup class="${kind}ref" data-n="${refs}">${mark}</sup>`);
    let area = root.querySelector<HTMLElement>(`.${kind}-area`);
    if (!area) {
      area = document.createElement("div");
      area.className = `${kind}-area`;
      area.innerHTML = kind === "en" ? '<p class="note-head">Концевые сноски</p>' : "<hr>";
      root.appendChild(area);
    }
    const p = document.createElement("p");
    p.className = "note-item";
    p.innerHTML = `<sup>${mark}</sup> ${esc(r.t || "")}`;
    area.appendChild(p);
    c.ed.computeStats();
    c.ed.bump();
  });
}

function buildToc(c: AppCtx) {
  const root = c.ed.ref.current!;
  const hs = Array.from(root.querySelectorAll<HTMLElement>("h1,h2,h3"));
  if (!hs.length) return null;
  const ph = c.pageDims.h;
  const rows = hs
    .map((h, i) => {
      h.id = h.id || "h-" + i + "-" + Math.random().toString(36).slice(2, 6);
      const lvl = Number(h.tagName[1]);
      const page = Math.floor(h.offsetTop / ph) + 1;
      return `<p class="toc-${lvl}"><a href="#${h.id}">${esc(h.textContent || "")}</a><span class="toc-dots"></span><span class="toc-pg">${page}</span></p>`;
    })
    .join("");
  return `<div class="toc" contenteditable="false" data-toc="1"><p class="toc-title">Оглавление</p>${rows}</div>`;
}

export function insertToc(c: AppCtx) {
  const html = buildToc(c);
  if (!html) return c.toast("Добавьте заголовки (стили «Заголовок 1–3»), чтобы построить оглавление");
  const root = c.ed.ref.current!;
  root.querySelector("[data-toc]")?.remove();
  c.ed.insertHTML(html + "<p><br></p>");
}
function updateToc(c: AppCtx) {
  const root = c.ed.ref.current!;
  const old = root.querySelector("[data-toc]");
  if (!old) return;
  const html = buildToc(c);
  if (html) {
    old.outerHTML = html;
    c.ed.bump();
    c.toast("Оглавление обновлено");
  } else c.toast("В документе нет заголовков");
}

const SYMBOLS = "© ® ™ § ¶ † ‡ • … ‰ ° ± × ÷ ≠ ≈ ≤ ≥ ∞ √ ∑ ∏ ∫ ∂ ∆ π Ω α β γ δ λ μ σ φ ← → ↑ ↓ ↔ ⇒ ⇔ € £ ¥ ¢ № ½ ¼ ¾ ² ³ « » „ “ ” — –".split(" ");
const EMOJIS = "😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😍 😘 😎 🤔 😐 😢 😭 😡 👍 👎 👏 🙏 💪 🎉 🔥 ⭐ ❤️ ✅ ❌ ⚠️ 💡 📌 📎 📅 📧 ☀️ 🌧️ 🚀".split(" ");
const EQUATIONS: [string, string][] = [
  ["Теорема Пифагора", "a² + b² = c²"],
  ["Квадратное уравнение", "x = (−b ± √(b² − 4ac)) / 2a"],
  ["Площадь круга", "A = πr²"],
  ["Формула Эйлера", "e^(iπ) + 1 = 0"],
  ["Бином Ньютона", "(x + a)ⁿ = Σ C(n,k) xᵏ aⁿ⁻ᵏ"],
  ["Сумма ряда", "Σ(i=1..n) i = n(n+1)/2"],
  ["Интеграл", "∫ f(x) dx = F(x) + C"],
];

/* ============ small combos ============ */
function FontCombo({ c }: { c: AppCtx }) {
  const { ed } = c;
  return (
    <Pop menuClass="menu-scroll" trigger={({ toggle, open }) => (
      <button className="rb-combo" style={{ width: 125 }} onClick={toggle} title="Шрифт" aria-expanded={open} aria-haspopup="listbox">
        <span className="rb-combo-txt">{ed.fmt.font.replace("основной текст", "основно...")}</span>
        <span className="rb-combo-chev"><ChevIcon /></span>
      </button>
    )}>
      {(close) => (
        <div style={{ width: 230, maxHeight: 320, overflowY: "auto" }}>
          {FONTS.map((f) => (
            <button key={f.label} className="menu-item" onClick={() => { ed.setFont(f.stack); close(); }}>
              <span className="mi-ic">{ed.fmt.font === f.label && <Icon name="check" size={14} />}</span>
              <span className="mi-label" style={{ fontFamily: f.stack, fontSize: 14 }}>{f.label}</span>
            </button>
          ))}
        </div>
      )}
    </Pop>
  );
}
/** one long horizontal row of standard sizes (no scrolling): every size is its own button */
function SizeStrip({ cur, onPick }: { cur: number; onPick: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { (ref.current?.querySelector(".size-opt.sel") as HTMLElement | null)?.focus({ preventScroll: true }); }, []);
  const move = (e: React.KeyboardEvent, d: number) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>(".size-opt") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, i + d))]?.focus();
  };
  return (
    <div className="size-strip" ref={ref} role="listbox" aria-label="Размеры шрифта" onKeyDown={(e) => { if (e.key === "ArrowRight") move(e, 1); else if (e.key === "ArrowLeft") move(e, -1); }}>
      {SIZES.map((v) => (
        <button key={v} role="option" aria-selected={cur === v} className={"size-opt" + (cur === v ? " sel" : "")} onClick={() => onPick(v)} title={String(v).replace(".", ",") + " пт"}>
          {String(v).replace(".", ",")}
        </button>
      ))}
    </div>
  );
}
function SizeCombo({ c }: { c: AppCtx }) {
  const { ed } = c;
  const [txt, setTxt] = useState<string | null>(null);
  return (
    <span className="rb-combo" style={{ width: 56, padding: 0, marginRight: 3 }}>
      <input
        className="rb-size-input"
        value={txt ?? String(ed.fmt.size).replace(".", ",")}
        onFocus={(e) => { setTxt(e.target.value); e.target.select(); }}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={() => setTxt(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const n = parseFloat((txt ?? "").replace(",", "."));
            if (n > 0 && n < 1639) ed.setSize(n);
            setTxt(null);
            (e.target as HTMLInputElement).blur();
            ed.ref.current?.focus();
          }
        }}
        title="Размер шрифта"
      />
      <Pop trigger={({ toggle }) => (
        <button className="rb-combo-chev" onClick={toggle} title="Размеры шрифта" aria-label="Размеры шрифта"><ChevIcon /></button>
      )}>
        {(close) => (
          <SizeStrip cur={ed.fmt.size} onPick={(v) => { ed.setSize(v); close(); }} />
        )}
      </Pop>
    </span>
  );
}

/* ============ HOME ============ */
function Home({ c }: { c: AppCtx }) {
  const { ed } = c;
  const f = ed.fmt;
  const noSel = !ed.hasSel;
  const ro = c.mode === "view";
  return (
    <>
      <Group label="Отменить">
        <div className="rb-stack">
          <Sq icon="undo" iconSize={16} title="Отменить (Ctrl+Z)" disabled={!ed.hist.undo || ro} onClick={() => ed.exec("undo")} />
          <Sq icon="redo" iconSize={16} title="Повторить (Ctrl+Y)" disabled={!ed.hist.redo || ro} onClick={() => ed.exec("redo")} />
        </div>
      </Group>
      <Group label="Буфер обмена">
        <BigSplit icon="paste" label="Вставить" title="Вставить (Ctrl+V)" menuTitle="Параметры вставки" disabled={ro} onMain={() => ed.paste()}
          menu={(close) => (
            <div style={{ width: 240 }}>
              <MenuItem icon="paste" label="Вставить" hint="Ctrl+V" onClick={() => { ed.paste(); close(); }} />
              <MenuItem icon="list" label="Вставить только текст" onClick={() => { ed.paste(true); close(); }} />
            </div>
          )} />
        <div className="rb-col">
          <SmallRow icon="cut" label="Вырезать" disabled={noSel || ro} onClick={ed.cut} />
          <SmallRow icon="copy" label="Копировать" disabled={noSel} onClick={ed.copy} />
          <SmallRow icon="painter" label="Форматирование по образцу" onClick={ed.startPainter} disabled={ro} />
        </div>
      </Group>
      <Group label="Шрифт">
        <div className="rb-2rows">
          <div className="rb-line">
            <FontCombo c={c} />
            <SizeCombo c={c} />
            <Sq icon="grow" title="Увеличить размер шрифта (Ctrl+>)" onClick={() => ed.bumpSize(1)} />
            <Sq icon="shrink" title="Уменьшить размер шрифта (Ctrl+<)" onClick={() => ed.bumpSize(-1)} />
            <Sq icon="clear" title="Очистить все форматирование" onClick={ed.clearFormat} />
          </div>
          <div className="rb-line">
            <Sq title="Полужирный (Ctrl+B)" active={f.bold} onClick={() => ed.exec("bold")}><TextIcon kind="bold" /></Sq>
            <Sq title="Курсив (Ctrl+I)" active={f.italic} onClick={() => ed.exec("italic")}><TextIcon kind="italic" /></Sq>
            <Sq title="Подчеркнутый (Ctrl+U)" active={f.underline} onClick={() => ed.exec("underline")}><TextIcon kind="underline" /></Sq>
            <Sq title="Зачеркнутый" active={f.strike} onClick={() => ed.exec("strikeThrough")}><TextIcon kind="strike" /></Sq>
            <Sq title="Подстрочный (Ctrl+=)" active={f.sub} onClick={() => ed.exec("subscript")}><TextIcon kind="sub" /></Sq>
            <Sq title="Надстрочный (Ctrl+Shift++)" active={f.sup} onClick={() => ed.exec("superscript")}><TextIcon kind="sup" /></Sq>
            <span className="rb-split2">
              <Pop trigger={({ toggle, open }) => (
                <DropSq title="Изменить регистр" open={open} onClick={toggle}><TextIcon kind="case" /></DropSq>
              )}>
                {(close) => (
                  <div style={{ width: 230 }}>
                    {([["sentence", "Как в предложениях."], ["lower", "все строчные"], ["upper", "ВСЕ ПРОПИСНЫЕ"], ["title", "Начинать С Прописных"], ["toggle", "иЗМЕНИТЬ рЕГИСТР"]] as const).map(([m, l]) => (
                      <MenuItem key={m} label={l} onClick={() => { ed.changeCase(m); close(); }} />
                    ))}
                  </div>
                )}
              </Pop>
            </span>
            <Split icon="highlight" title="Цвет выделения текста" barColor="#ffff00" onMain={() => ed.exec("hiliteColor", "#ffff00")}
              menu={(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => ed.exec("hiliteColor", col ?? "transparent")} />} />
            <Split icon="fontColor" title="Цвет шрифта" barColor="#ff0000" color="#222" onMain={() => ed.exec("foreColor", "#ff0000")}
              menu={(close) => <ColorGrid noneLabel="Авто" close={close} onPick={(col) => ed.exec("foreColor", col ?? "#000000")} />} />
          </div>
        </div>
      </Group>
      <Group label="Абзац" launcher onLauncher={() => openParagraphDialog(c)}>
        <div className="rb-2rows">
          <div className="rb-line">
            <Split icon="bullets" title="Маркеры" active={f.ul} onMain={() => ed.exec("insertUnorderedList")}
              menu={(close) => (<div style={{ width: 190 }}>
                {[["disc", "●  Круглый"], ["circle", "○  Окружность"], ["square", "■  Квадрат"]].map(([t, l]) => (
                  <MenuItem key={t} label={l} onClick={() => { ed.exec("insertUnorderedList"); ed.applyBlock((el) => { (el.closest("ul") as HTMLElement | null)?.style.setProperty("list-style-type", t); }); close(); }} />
                ))}
                <MenuSep /><MenuItem label="Нет" onClick={() => { if (f.ul) ed.exec("insertUnorderedList"); close(); }} />
              </div>)} />
            <Split icon="numbering" title="Нумерация" active={f.ol} onMain={() => ed.exec("insertOrderedList")}
              menu={(close) => (<div style={{ width: 210 }}>
                {[["decimal", "1. 2. 3."], ["lower-alpha", "a) b) c)"], ["upper-alpha", "A. B. C."], ["lower-roman", "i. ii. iii."], ["upper-roman", "I. II. III."]].map(([t, l]) => (
                  <MenuItem key={t} label={l} onClick={() => { ed.exec("insertOrderedList"); ed.applyBlock((el) => { (el.closest("ol") as HTMLElement | null)?.style.setProperty("list-style-type", t); }); close(); }} />
                ))}
                <MenuSep /><MenuItem label="Нет" onClick={() => { if (f.ol) ed.exec("insertOrderedList"); close(); }} />
              </div>)} />
            <Split icon="multilevel" title="Многоуровневый список" narrow onMain={() => ed.exec("insertOrderedList")}
              menu={(close) => (<div style={{ width: 230 }}>
                <MenuItem label="Увеличить уровень (Tab)" onClick={() => { ed.exec("indent"); close(); }} />
                <MenuItem label="Уменьшить уровень (Shift+Tab)" onClick={() => { ed.exec("outdent"); close(); }} />
              </div>)} />
            <Sq icon="sort" title="Сортировка" onClick={() => sortParagraphs(c)} />
            <Sq icon="outdent" title="Уменьшить отступ" onClick={() => ed.exec("outdent")} />
            <Sq icon="indent" title="Увеличить отступ" onClick={() => ed.exec("indent")} />
            <Sq icon="ltr" title="Слева направо" active={!f.rtl} onClick={() => ed.applyBlock((el) => { el.dir = "ltr"; })} />
            <Sq icon="rtl" title="Справа налево" active={f.rtl} onClick={() => ed.applyBlock((el) => { el.dir = "rtl"; })} />
            <Sq icon="pilcrow" title="Показать/скрыть знаки форматирования (Ctrl+Shift+8)" active={c.view.marks} onClick={() => c.toggleView("marks")} />
          </div>
          <div className="rb-line">
            <Sq icon="alignLeft" title="По левому краю (Ctrl+L)" active={f.align === "left"} onClick={() => ed.exec("justifyLeft")} />
            <Sq icon="alignCenter" title="По центру (Ctrl+E)" active={f.align === "center"} onClick={() => ed.exec("justifyCenter")} />
            <Sq icon="alignRight" title="По правому краю (Ctrl+R)" active={f.align === "right"} onClick={() => ed.exec("justifyRight")} />
            <Sq icon="justify" title="По ширине (Ctrl+J)" active={f.align === "justify"} onClick={() => ed.exec("justifyFull")} />
            <Split icon="lineSpacing" title="Междустрочный интервал" narrow
              menu={(close) => (<div style={{ width: 170 }}>
                {[1, 1.15, 1.5, 2, 2.5, 3].map((v) => (
                  <MenuItem key={v} label={String(v).replace(".", ",")} onClick={() => { ed.applyBlock((el) => { el.style.lineHeight = String(v); }); close(); }} />
                ))}
              </div>)} />
            <Split icon="paraSpacing" title="Интервал между абзацами" narrow
              menu={(close) => (<div style={{ width: 260 }}>
                <MenuItem label="Добавить интервал перед абзацем" onClick={() => { ed.applyBlock((el) => { el.style.marginTop = "12pt"; }); close(); }} />
                <MenuItem label="Добавить интервал после абзаца" onClick={() => { ed.applyBlock((el) => { el.style.marginBottom = "12pt"; }); close(); }} />
                <MenuItem label="Удалить интервал перед абзацем" onClick={() => { ed.applyBlock((el) => { el.style.marginTop = "0"; }); close(); }} />
                <MenuItem label="Удалить интервал после абзаца" onClick={() => { ed.applyBlock((el) => { el.style.marginBottom = "0"; }); close(); }} />
              </div>)} />
            <Split icon="borders" title="Границы"
              menu={(close) => (<div style={{ width: 200 }}>
                {[["borderBottom", "Нижняя граница"], ["borderTop", "Верхняя граница"], ["borderLeft", "Левая граница"], ["borderRight", "Правая граница"], ["border", "Все границы"], ["none", "Нет границы"]].map(([k, l]) => (
                  <MenuItem key={k} label={l} onClick={() => { ed.applyBlock((el) => { if (k === "none") { el.style.border = "none"; } else { (el.style as unknown as Record<string, string>)[k] = "1px solid #000"; } }); close(); }} />
                ))}
              </div>)} />
            <Split icon="shading" title="Заливка" barColor="#ffffff"
              menu={(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => ed.applyBlock((el) => { el.style.backgroundColor = col ?? ""; })} />} />
          </div>
        </div>
      </Group>
      <Group label="Стили">
        <div className="rb-styles">
          {STYLES.slice(0, 3).map((s) => (
            <button key={s.id} className={"style-card" + (f.style === s.id ? " sel" : "")} onClick={() => ed.applyStyle(s.id)} title={s.label}>
              <span className="sc-t" style={stylePreview(s)}>{s.label}</span>
              <span className="sc-s">{s.sub}</span>
            </button>
          ))}
          <Pop align="right" menuClass="styles-menu" trigger={({ toggle }) => (
            <button className="style-more" onClick={toggle} title="Больше"><ChevIcon /></button>
          )}>
            {(close) => (
              <div className="styles-gallery">
                {STYLE_GROUPS.map((g) => (
                  <div key={g.id}>
                    <div className="sg-title">{g.label}</div>
                    <div className="sg-grid">
                      {STYLES.filter((x) => x.group === g.id).map((st) => (
                        <button key={st.id} className={"style-card sg-card" + (f.style === st.id ? " sel" : "")} onClick={() => { ed.applyStyle(st.id); close(); }} title={st.label}>
                          <span className="sc-t" style={stylePreview(st, 16)}>{st.label}</span>
                          <span className="sc-s">{st.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <MenuSep />
                <MenuItem icon="clear" label="Очистить формат выделенного фрагмента" onClick={() => { ed.clearFormat(); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </Group>
      <Group label="Редактирование">
        <div className="rb-col">
          <SmallRow icon="find" label="Найти" onClick={() => c.openFind(false)} />
          <SmallRow icon="replace" label="Заменить" onClick={() => c.openFind(true)} />
          <Pop trigger={({ toggle, open }) => <SmallRow open={open} icon="select" label="Выделить" chev onClick={toggle} />}>
            {(close) => (
              <div style={{ width: 190 }}>
                <MenuItem label="Выделить все" hint="Ctrl+A" onClick={() => { ed.exec("selectAll"); close(); }} />
              </div>
            )}
          </Pop>
        </div>
      </Group>
      <Group label="Голос">
        <BigSplit icon="mic" label="Диктовать" title="Диктовать" menuTitle="Параметры диктовки" active={c.dict.state === "listening"} onMain={c.dict.toggle}
          menu={(close) => (
            <div style={{ width: 250 }}>
              <div className="menu-head">Состояние: {({ ready: "Готово", listening: "Слушаю…", processing: "Обработка…", paused: "Пауза", error: "Ошибка" } as const)[c.dict.state]}</div>
              <MenuItem icon="mic" label={c.dict.state === "listening" ? "Остановить" : "Начать диктовку"} onClick={() => { c.dict.toggle(); close(); }} />
              <MenuItem icon="minus" label={c.dict.state === "paused" ? "Продолжить" : "Пауза"} disabled={c.dict.state !== "listening" && c.dict.state !== "paused"} onClick={() => { c.dict.pause(); close(); }} />
              <MenuSep />
              <div className="menu-head">Язык диктовки</div>
              {([["ru-RU", "Русский"], ["de-DE", "Deutsch"], ["en-US", "English"]] as const).map(([k, l]) => (
                <MenuItem key={k} label={l} checked={c.dict.lang === k} onClick={() => { c.dict.setLang(k); close(); }} />
              ))}
            </div>
          )} />
      </Group>
      <Group label="Проверка правописания">
        <Big icon="editor" label="Редактор" onClick={() => statsInfo(c)} />
      </Group>
      <Group label="Надстройки">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="addins" label="Надстройки" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 240 }}>
              <MenuItem icon="addins" label="Получить надстройки" onClick={() => { c.toast("Магазин надстроек недоступен в офлайн-версии"); close(); }} />
              <MenuItem icon="settings" label="Мои надстройки" onClick={() => { c.toast("Установленных надстроек нет"); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
    </>
  );
}

function sortParagraphs(c: AppCtx) {
  const ed = c.ed;
  ed.restore();
  const s = window.getSelection();
  if (!s || s.isCollapsed) return c.toast("Выделите несколько абзацев для сортировки");
  const lines = s.toString().split(/\n+/).filter(Boolean);
  const asc = lines.join("\u0000") <= [...lines].sort((a, b) => a.localeCompare(b, "ru")).join("\u0000") ? false : true;
  const sorted = [...lines].sort((a, b) => (asc ? a.localeCompare(b, "ru") : b.localeCompare(a, "ru")));
  ed.insertHTML(sorted.map((l) => `<p>${esc(l)}</p>`).join(""));
}

export function openParagraphDialog(c: AppCtx) {
  const el = c.ed.selectedBlocks()[0];
  const cm = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.round((n / 37.7953) * 100) / 100 : 0; };
  const cs = el ? getComputedStyle(el) : null, st = el?.style;
  const ti = cs ? cm(cs.textIndent) : 0;
  const lh = st?.lineHeight || "", rule = el?.getAttribute("data-lh-rule");
  let lineMode = "single", lineVal = "1";
  if (/^[\d.]+$/.test(lh)) { lineVal = lh; lineMode = lh === "1" ? "single" : lh === "1.5" ? "1.5" : lh === "2" ? "double" : "multiple"; }
  else if (lh.endsWith("pt") || lh.endsWith("px")) { lineMode = rule === "atLeast" ? "atLeast" : "exact"; lineVal = String(Math.round(lh.endsWith("px") ? (parseFloat(lh) * 3) / 4 : parseFloat(lh))); }
  const border = st?.border && !/none|^0/.test(st.border) ? "box" : st?.borderBottom && !/none|^0/.test(st.borderBottom) ? "bottom" : "none";
  const b = c.ed.block;
  c.ask("Абзац", [
    { key: "g1", label: "Общие", type: "group" },
    { key: "align", label: "Выравнивание", type: "select", value: c.ed.fmt.align || "left", options: [{ v: "left", l: "По левому краю" }, { v: "center", l: "По центру" }, { v: "right", l: "По правому краю" }, { v: "justify", l: "По ширине" }] },
    { key: "dir", label: "Направление текста", type: "select", value: st?.direction === "rtl" || el?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", options: [{ v: "ltr", l: "Слева направо" }, { v: "rtl", l: "Справа налево" }] },
    { key: "g2", label: "Отступ", type: "group" },
    { key: "left", label: "Слева (см)", value: String(b.left), type: "number" },
    { key: "right", label: "Справа (см)", value: String(b.right), type: "number" },
    { key: "special", label: "Первая строка", type: "select", value: ti > 0 ? "first" : ti < 0 ? "hanging" : "none", options: [{ v: "none", l: "(нет)" }, { v: "first", l: "Отступ" }, { v: "hanging", l: "Выступ" }] },
    { key: "by", label: "на (см)", value: String(Math.abs(ti) || 1.25), type: "number" },
    { key: "g3", label: "Интервал", type: "group" },
    { key: "before", label: "Перед (пт)", value: String(b.before), type: "number" },
    { key: "after", label: "После (пт)", value: String(b.after), type: "number" },
    { key: "lmode", label: "Междустрочный", type: "select", value: lineMode, options: [{ v: "single", l: "Одинарный" }, { v: "1.5", l: "1,5 строки" }, { v: "double", l: "Двойной" }, { v: "atLeast", l: "Минимум" }, { v: "exact", l: "Точно" }, { v: "multiple", l: "Множитель" }] },
    { key: "lval", label: "Значение (множитель или пт для «Минимум/Точно»)", value: lineVal, type: "number" },
    { key: "g4", label: "Положение на странице", type: "group" },
    { key: "widow", label: "Запрет висячих строк", type: "check", value: el?.getAttribute("data-widow") === "0" ? "" : "1" },
    { key: "kn", label: "Не отрывать от следующего", type: "check", value: st?.breakAfter === "avoid" || st?.pageBreakAfter === "avoid" ? "1" : "" },
    { key: "kl", label: "Не разрывать абзац", type: "check", value: st?.breakInside === "avoid" || st?.pageBreakInside === "avoid" ? "1" : "" },
    { key: "pb", label: "С новой страницы", type: "check", value: st?.breakBefore === "page" || st?.pageBreakBefore === "always" ? "1" : "" },
    { key: "g5", label: "Границы и заливка", type: "group" },
    { key: "bd", label: "Граница", type: "select", value: border, options: [{ v: "none", l: "Нет" }, { v: "box", l: "Рамка" }, { v: "bottom", l: "Снизу" }] },
    { key: "bdc", label: "Цвет границы", type: "color", value: "#000000" },
    { key: "shd", label: "Заливка (пусто — нет)", type: "color", value: st?.backgroundColor ? "#" + (st.backgroundColor.match(/\d+/g) ?? []).slice(0, 3).map((n) => (+n).toString(16).padStart(2, "0")).join("") : "" },
  ]).then((r) => {
    if (!r) return;
    c.ed.applyBlock((e) => {
      e.style.textAlign = r.align;
      if (r.dir === "rtl") { e.style.direction = "rtl"; e.setAttribute("dir", "rtl"); } else { e.style.direction = ""; e.removeAttribute("dir"); }
      e.style.marginLeft = (+r.left || 0) + "cm";
      e.style.marginRight = (+r.right || 0) + "cm";
      const by = Math.abs(+r.by || 0);
      e.style.textIndent = r.special === "first" ? by + "cm" : r.special === "hanging" ? -by + "cm" : "0cm";
      e.style.marginTop = (+r.before || 0) + "pt";
      e.style.marginBottom = (+r.after || 0) + "pt";
      const v = +r.lval || 1;
      e.removeAttribute("data-lh-rule");
      if (r.lmode === "single") e.style.lineHeight = "1";
      else if (r.lmode === "1.5") e.style.lineHeight = "1.5";
      else if (r.lmode === "double") e.style.lineHeight = "2";
      else if (r.lmode === "multiple") e.style.lineHeight = String(v);
      else { e.style.lineHeight = v + "pt"; if (r.lmode === "atLeast") e.setAttribute("data-lh-rule", "atLeast"); }
      if (r.widow) e.removeAttribute("data-widow"); else e.setAttribute("data-widow", "0");
      e.style.breakAfter = r.kn ? "avoid" : ""; e.style.breakInside = r.kl ? "avoid" : ""; e.style.breakBefore = r.pb ? "page" : "";
      e.style.border = ""; e.style.borderBottom = "";
      if (r.bd === "box") { e.style.border = `1px solid ${r.bdc}`; e.style.padding = "4px"; } else if (r.bd === "bottom") e.style.borderBottom = `1px solid ${r.bdc}`;
      e.style.backgroundColor = r.shd || "";
    });
  });
}

/* ============ INSERT ============ */
function TablePicker({ c, close }: { c: AppCtx; close: () => void }) {
  const [h, setH] = useState<[number, number]>([0, 0]);
  return (
    <div className="p-2" style={{ width: 232 }}>
      <div className="text-[12px] mb-1 h-4">{h[0] ? `${h[1]} × ${h[0]}` : "Вставка таблицы"}</div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: "repeat(10, 18px)" }} onMouseLeave={() => setH([0, 0])}>
        {Array.from({ length: 80 }, (_, i) => {
          const r = Math.floor(i / 10) + 1, col = (i % 10) + 1;
          const on = r <= h[0] && col <= h[1];
          return <button key={i} className={"tp-cell" + (on ? " on" : "")} onMouseEnter={() => setH([r, col])} onClick={() => { c.ed.insertHTML(tableHTML(r, col)); close(); }} />;
        })}
      </div>
      <MenuSep />
      <MenuItem icon="table" label="Вставить таблицу…" onClick={() => {
        close();
        c.ask("Вставка таблицы", [{ key: "c", label: "Число столбцов", value: "5", type: "number" }, { key: "r", label: "Число строк", value: "2", type: "number" }], "ОК").then((v) => v && c.ed.insertHTML(tableHTML(Math.max(1, +v.r || 1), Math.max(1, +v.c || 1))));
      }} />
    </div>
  );
}

function pickFile(accept: string, cb: (f: File) => void) {
  const i = document.createElement("input");
  i.type = "file";
  i.accept = accept;
  i.onchange = () => i.files?.[0] && cb(i.files[0]);
  i.click();
}

function Insert({ c }: { c: AppCtx }) {
  const { ed } = c;
  const insertImageFile = (f: File) => {
    const r = new FileReader();
    r.onload = () => ed.insertHTML(`<img src="${r.result}" alt="${esc(f.name)}" style="max-width:100%">`);
    r.readAsDataURL(f);
  };
  const pageBreak = () => ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><p><br></p>');
  return (
    <>
      <Group label="Страницы"><Big icon="pageBreak" label={"Разрыв\nстраницы"} onClick={pageBreak} /></Group>
      <Group label="Таблицы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="table" label="Таблица" chev onClick={toggle} />}>{(close) => <TablePicker c={c} close={close} />}</Pop>
      </Group>
      <Group label="Иллюстрации">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="picture" label="Рисунки" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              <MenuItem icon="picture" label="Это устройство…" onClick={() => { close(); pickFile("image/*", insertImageFile); }} />
              <MenuItem icon="link" label="По URL-адресу…" onClick={() => { close(); c.ask("Рисунок по URL", [{ key: "u", label: "Адрес изображения" }]).then((r) => r?.u && ed.insertHTML(`<img src="${esc(r.u)}" style="max-width:100%">`)); }} />
            </div>
          )}
        </Pop>
        <Big icon="smartart" label="SmartArt" onClick={() => c.sa.setGallery("insert")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="shapes" label="Фигуры" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              {([["rect", "Прямоугольник"], ["round", "Скруглённый прямоугольник"], ["ellipse", "Овал"], ["diamond", "Ромб"], ["triangle", "Треугольник"], ["hexagon", "Шестиугольник"]] as const).map(([k, n]) => (
                <MenuItem key={k} icon="shapes" label={n} onClick={() => { close(); ed.insertHTML(`<div class="textbox" data-shape="${k}"><p>Текст</p></div><p><br></p>`); }} />
              ))}
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="wordart" label="WordArt" chev onClick={toggle} />}>
          {(close) => (
            <div className="wa-grid" style={{ width: 236 }}>
              {WORDART.map((w) => (
                <button key={w.id} className="wa-cell" title={w.name} aria-label={w.name} style={{ color: Array.isArray(w.fill) ? w.fill[0] : w.fill, WebkitTextStroke: w.stroke ? `0.6px ${w.stroke}` : undefined, fontWeight: w.bold ? 700 : 400, fontStyle: w.italic ? "italic" : undefined, textShadow: w.shadow ? "1px 1px 2px #0006" : w.glow ? `0 0 4px ${w.glow}` : undefined }}
                  onClick={() => { close(); const f = Array.isArray(w.fill) ? `background:linear-gradient(90deg,${w.fill.join(",")});-webkit-background-clip:text;background-clip:text;color:transparent;` : `color:${w.fill};`; ed.insertHTML(`<div class="textbox wordart" data-shape="rect" style="${f}${w.stroke ? `-webkit-text-stroke:${w.sw ?? 0.8}px ${w.stroke};` : ""}${w.shadow ? "text-shadow:2px 3px 3px #0006;" : ""}${w.bold ? "font-weight:700;" : ""}${w.italic ? "font-style:italic;" : ""}"><p>Текст WordArt</p></div><p><br></p>`); }}>A</button>
              ))}
            </div>
          )}
        </Pop>
        <Big icon="object" label="Объект" onClick={() => ed.insertHTML('<div class="textbox" data-shape="rect"><p>Текстовое поле</p></div><p><br></p>')} />
      </Group>
      <Group label="Ссылки">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="link" label="Ссылка" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 220 }}>
              <MenuItem icon="link" label="Вставить ссылку…" hint="Ctrl+K" onClick={() => { close(); c.ask("Гиперссылка", [{ key: "t", label: "Отображаемый текст", value: window.getSelection()?.toString() || "" }, { key: "u", label: "Адрес", value: "https://" }]).then((r) => r?.u && ed.insertHTML(`<a href="${esc(r.u)}">${esc(r.t || r.u)}</a>`)); }} />
              <MenuItem icon="close" label="Удалить ссылку" onClick={() => { ed.exec("unlink"); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Оглавление"><Big icon="toc" label="Оглавление" onClick={() => insertToc(c)} /></Group>
      <Group label="Закладки">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="bookmark" label="Закладки" chev onClick={toggle} />}>
          {(close) => {
            const bms = Array.from(ed.ref.current?.querySelectorAll<HTMLElement>("a[data-bm]") ?? []);
            return (
              <div style={{ width: 220 }}>
                <MenuItem icon="plus" label="Добавить закладку…" onClick={() => { close(); c.ask("Закладка", [{ key: "n", label: "Имя закладки" }]).then((r) => r?.n && ed.insertHTML(`<a data-bm="${esc(r.n)}" id="bm-${esc(r.n)}" class="bm">\u200b</a>`)); }} />
                {bms.length > 0 && <MenuSep />}
                {bms.map((b) => <MenuItem key={b.id} icon="bookmark" label={b.dataset.bm} onClick={() => { b.scrollIntoView({ block: "center" }); close(); }} />)}
              </div>
            );
          }}
        </Pop>
      </Group>
      <Group label="Носитель"><Big icon="video" label={"Видео из\nИнтернета"} onClick={() => c.ask("Видео из Интернета", [{ key: "u", label: "Ссылка YouTube / Vimeo" }]).then((r) => {
        if (!r?.u) return;
        const m = r.u.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/);
        ed.insertHTML(m ? `<p><iframe width="480" height="270" src="https://www.youtube.com/embed/${m[1]}" frameborder="0" allowfullscreen></iframe></p>` : `<p><a href="${esc(r.u)}">${esc(r.u)}</a></p>`);
      })} /></Group>
      <Group label="Примечания"><Big icon="commentPlus" label={"Создать\nпримечание"} onClick={c.addComment} /></Group>
      <Group label="Колонтитулы">
        <Big icon="header" label="Колонтитулы" active={c.view.headers} onClick={() => c.toggleView("headers")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="pageNum" label={"Номера\nстраниц"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              <MenuItem label="Вверху страницы" chevron onClick={() => { c.setHF({ header: '<p style="text-align:right"><span data-field="page">1</span></p>' }); close(); }} />
              <MenuItem label="Внизу страницы" chevron onClick={() => { c.setHF({ footer: '<p style="text-align:center"><span data-field="page">1</span></p>' }); close(); }} />
              <MenuItem label="Удалить номера страниц" onClick={() => { c.setHF({ header: "", footer: "" }); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Символы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="equation" label="Уравнение" onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 300 }}>
              {EQUATIONS.map(([n, e]) => (
                <MenuItem key={n} label={<span><b>{n}</b><br /><span style={{ fontFamily: "Cambria Math, serif" }}>{e}</span></span>} onClick={() => { ed.insertHTML(`<span class="eq">${esc(e)}</span>&nbsp;`); close(); }} />
              ))}
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="symbol" label="Символ" chev onClick={toggle} />}>
          {(close) => (
            <div className="p-2 grid gap-[2px]" style={{ gridTemplateColumns: "repeat(10, 26px)" }}>
              {SYMBOLS.map((s, i) => <button key={i} className="sym-cell" onClick={() => { ed.exec("insertText", s); close(); }}>{s}</button>)}
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Эмодзи">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="emoji" label="Эмодзи" chev onClick={toggle} />}>
          {(close) => (
            <div className="p-2 grid gap-[2px]" style={{ gridTemplateColumns: "repeat(8, 30px)" }}>
              {EMOJIS.map((s, i) => <button key={i} className="sym-cell" style={{ fontSize: 18 }} onClick={() => { ed.exec("insertText", s); close(); }}>{s}</button>)}
            </div>
          )}
        </Pop>
      </Group>
    </>
  );
}

/* ============ LAYOUT ============ */
function Layout({ c }: { c: AppCtx }) {
  const { ed, page } = c;
  const mg = (t: number, r: number, b: number, l: number) => c.setPage({ margins: { t, r, b, l } });
  const presets: [string, string, [number, number, number, number]][] = [
    ["Обычные", "Верхнее 2,54 см · Нижнее 2,54 см · Левое 2,54 см · Правое 2,54 см", [2.54, 2.54, 2.54, 2.54]],
    ["Узкие", "Верхнее 1,27 см · Нижнее 1,27 см · Левое 1,27 см · Правое 1,27 см", [1.27, 1.27, 1.27, 1.27]],
    ["Средние", "Верхнее 2,54 см · Нижнее 2,54 см · Левое 1,91 см · Правое 1,91 см", [2.54, 1.91, 2.54, 1.91]],
    ["Широкие", "Верхнее 2,54 см · Нижнее 2,54 см · Левое 5,08 см · Правое 5,08 см", [2.54, 5.08, 2.54, 5.08]],
  ];
  return (
    <>
      <Group label="Параметры страницы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="margins" label="Поля" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 360 }}>
              {presets.map(([n, d, v]) => (
                <MenuItem key={n} icon="margins" label={<span><b>{n}</b><br /><span className="text-[11px] text-[#616161]">{d}</span></span>} onClick={() => { mg(...v); close(); }} />
              ))}
              <MenuSep />
              <MenuItem icon="settings" label="Настраиваемые поля…" onClick={() => { close(); c.ask("Параметры страницы — поля", [
                { key: "t", label: "Верхнее (см)", value: String(page.margins.t), type: "number" }, { key: "b", label: "Нижнее (см)", value: String(page.margins.b), type: "number" },
                { key: "l", label: "Левое (см)", value: String(page.margins.l), type: "number" }, { key: "r", label: "Правое (см)", value: String(page.margins.r), type: "number" }]).then((r) => r && mg(+r.t, +r.r, +r.b, +r.l)); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="orientation" label="Ориентация" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 170 }}>
              <MenuItem label="Книжная" checked={!page.landscape} onClick={() => { c.setPage({ landscape: false }); close(); }} />
              <MenuItem label="Альбомная" checked={page.landscape} onClick={() => { c.setPage({ landscape: true }); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="size" label="Размер" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 240 }}>
              {(Object.keys(PAGE_CM) as PageSize[]).map((k) => (
                <MenuItem key={k} label={<span><b>{k}</b> <span className="text-[11px] text-[#616161]">{PAGE_CM[k][0]} × {PAGE_CM[k][1]} см</span></span>} checked={page.size === k} onClick={() => { c.setPage({ size: k }); close(); }} />
              ))}
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="columns" label="Столбцы" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 170 }}>
              {([1, 2, 3] as const).map((n) => <MenuItem key={n} label={["Один", "Два", "Три"][n - 1]} checked={page.columns === n} onClick={() => { c.setPage({ columns: n }); close(); }} />)}
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="breaks" label="Разрывы" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 240 }}>
              <MenuItem icon="pageBreak" label="Страница" onClick={() => { ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв страницы</span></div><p><br></p>'); close(); }} />
              <MenuItem icon="columns" label="Столбец" onClick={() => { ed.insertHTML('<div class="colbrk" contenteditable="false" style="break-after:column"><span>Разрыв столбца</span></div><p><br></p>'); close(); }} />
              <MenuItem icon="breaks" label="Разрыв раздела (со следующей страницы)" onClick={() => { ed.insertHTML('<div class="pgbrk" contenteditable="false"><span>Разрыв раздела (со следующей страницы)</span></div><p><br></p>'); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="lineNumbers" label={"Нумерация\nстрок"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 200 }}>
              <MenuItem label="Нет" checked={!page.lineNumbers} onClick={() => { c.setPage({ lineNumbers: false }); close(); }} />
              <MenuItem label="Непрерывная" checked={page.lineNumbers} onClick={() => { c.setPage({ lineNumbers: true }); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Абзац" launcher onLauncher={() => openParagraphDialog(c)}>
        <div className="rb-spins">
          <div>
            <div className="rb-spin-head">Отступ</div>
            <Spin label="Слева:" icon="indentL" unit="см" value={ed.block.left} step={0.25} onChange={(v) => ed.applyBlock((el) => { el.style.marginLeft = v + "cm"; })} />
            <Spin label="Справа:" icon="indentR" unit="см" value={ed.block.right} step={0.25} onChange={(v) => ed.applyBlock((el) => { el.style.marginRight = v + "cm"; })} />
          </div>
          <div>
            <div className="rb-spin-head">Интервал</div>
            <Spin label="Перед:" icon="spaceBefore" unit="пт" value={ed.block.before} step={6} onChange={(v) => ed.applyBlock((el) => { el.style.marginTop = v + "pt"; })} />
            <Spin label="После:" icon="spaceAfter" unit="пт" value={ed.block.after} step={6} onChange={(v) => ed.applyBlock((el) => { el.style.marginBottom = v + "pt"; })} />
          </div>
        </div>
      </Group>
      <Group label="Фон страницы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="pageBorders" label={"Границы\nстраницы"} chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 190 }}>
              <MenuItem label="Нет" checked={!page.borders} onClick={() => { c.setPage({ borders: false }); close(); }} />
              <MenuItem label="Рамка" checked={page.borders} onClick={() => { c.setPage({ borders: true }); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="pageColor" label={"Цвет\nстраницы"} chev onClick={toggle} />}>
          {(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => c.setPage({ color: col ?? "#ffffff" })} />}
        </Pop>
      </Group>
    </>
  );
}

/* ============ REFERENCES ============ */
function References({ c }: { c: AppCtx }) {
  const { ed } = c;
  const hasToc = !!ed.ref.current?.querySelector("[data-toc]");
  const hasFn = !!ed.ref.current?.querySelector(".fn-area");
  const hasEn = !!ed.ref.current?.querySelector(".en-area");
  void ed.version;
  return (
    <>
      <Group label="Оглавление">
        <Big icon="toc" label={"Вставить\nоглавление"} onClick={() => insertToc(c)} />
        <div className="rb-col">
          <SmallRow icon="refresh" label="Обновить оглавление" disabled={!hasToc} onClick={() => updateToc(c)} />
          <SmallRow icon="trash" label="Удалить оглавление" disabled={!hasToc} onClick={() => { ed.ref.current?.querySelector("[data-toc]")?.remove(); ed.bump(); }} />
        </div>
      </Group>
      <Group label="Сноски">
        <Big icon="footnote" label={"Вставить\nсноску"} onClick={() => addNote(c, "fn")} />
        <div className="rb-col">
          <SmallRow icon="endnote" label="Вставить концевую сноску" onClick={() => addNote(c, "en")} />
          <SmallRow icon="showFn" label="Показывать сноски" disabled={!hasFn} onClick={() => ed.ref.current?.querySelector(".fn-area")?.scrollIntoView({ block: "center" })} />
          <SmallRow icon="showEn" label="Показывать концевые сноски" disabled={!hasEn} onClick={() => ed.ref.current?.querySelector(".en-area")?.scrollIntoView({ block: "center" })} />
        </div>
      </Group>
      <Group label="Ссылка и список литературы">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="cite" label="Ссылки" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 280 }}>
              <MenuItem icon="plus" label="Вставить ссылку на источник…" onClick={() => { close(); c.ask("Источник", [{ key: "a", label: "Автор" }, { key: "t", label: "Название" }, { key: "y", label: "Год", type: "number" }]).then((r) => {
                if (!r?.a) return;
                ed.insertHTML(`<span class="cite" data-src="${esc(r.a + "|" + r.t + "|" + r.y)}">(${esc(r.a)}, ${esc(r.y)})</span>&nbsp;`);
              }); }} />
              <MenuItem icon="list" label="Вставить список литературы" onClick={() => {
                const items = Array.from(ed.ref.current?.querySelectorAll<HTMLElement>(".cite") ?? []).map((e) => (e.dataset.src || "").split("|"));
                if (!items.length) { c.toast("Сначала вставьте ссылки на источники"); close(); return; }
                const uniq = Array.from(new Set(items.map((i) => `${i[0]}. ${i[1]} (${i[2]})`))).sort((a, b) => a.localeCompare(b, "ru"));
                ed.insertHTML(`<p class="toc-title">Список литературы</p>${uniq.map((u) => `<p>${esc(u)}</p>`).join("")}`);
                close();
              }} />
            </div>
          )}
        </Pop>
      </Group>
    </>
  );
}

/* ============ REVIEW ============ */
export function statsInfo(c: AppCtx) {
  const s = c.ed.stats;
  const text = c.ed.getText();
  const sentences = (text.match(/[.!?…]+(\s|$)/g) || []).length || (s.words ? 1 : 0);
  c.info("Статистика", (
    <table className="stats-tbl"><tbody>
      <tr><td>Страниц</td><td>{Math.max(1, Math.ceil((c.ed.ref.current?.scrollHeight ?? 0) / c.pageDims.h))}</td></tr>
      <tr><td>Слов</td><td>{s.words}</td></tr>
      <tr><td>Знаков (без пробелов)</td><td>{s.charsNoSpace}</td></tr>
      <tr><td>Знаков (с пробелами)</td><td>{s.chars}</td></tr>
      <tr><td>Абзацев</td><td>{s.paras}</td></tr>
      <tr><td>Предложений</td><td>{sentences}</td></tr>
    </tbody></table>
  ));
}
function Review({ c }: { c: AppCtx }) {
  const { ed } = c;
  const hasCm = c.comments.length > 0;
  void ed.version;
  const nChanges = ed.ref.current?.querySelectorAll("ins.tc, del.tc").length ?? 0;
  const nUnread = ed.ref.current?.querySelectorAll("ins.tc:not([data-read]), del.tc:not([data-read])").length ?? 0;
  return (
    <>
      <Group label="Проверка правописания">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="editor" label="Редактор" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 280 }}>
              <MenuItem label="Проверка орфографии при вводе" checked={c.spell} onClick={() => { c.setSpell(!c.spell); close(); }} />
              <MenuItem label="Показать статистику" onClick={() => { statsInfo(c); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="spell" label="Правописание" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 280 }}>
              <MenuItem label={c.spell ? "Отключить проверку орфографии" : "Включить проверку орфографии"} onClick={() => { c.setSpell(!c.spell); c.toast(c.spell ? "Проверка орфографии выключена" : "Проверка орфографии включена"); close(); }} />
            </div>
          )}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="stats" label="Статистика" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 240 }}>
              <MenuItem icon="stats" label="Показать статистику документа" onClick={() => { statsInfo(c); close(); }} />
              <MenuItem icon="readability" label="Проверка читаемости" onClick={() => { close(); document.querySelector<HTMLButtonElement>('.rb-big[title^="Проверка"]')?.click(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Специальные возможности">
        <Big icon="readability" label={"Проверка\nчитаемости"} onClick={() => {
          const t = ed.getText(); const w = ed.stats.words; const sn = Math.max(1, (t.match(/[.!?…]+(\s|$)/g) || []).length);
          const avg = (w / sn).toFixed(1);
          c.info("Проверка читаемости", <div><p>Среднее число слов в предложении: <b>{avg}</b></p><p>Оценка: <b>{+avg <= 14 ? "легко читается" : +avg <= 22 ? "средняя сложность" : "сложно для чтения"}</b></p><p>Изображения без альтернативного текста: <b>{Array.from(ed.ref.current?.querySelectorAll("img") ?? []).filter((i) => !i.alt).length}</b></p></div>);
        }} />
      </Group>
      <Group label="Перевод">
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="translate" label="Перевод" chev onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 260 }}>
              <MenuItem label="Перевести выделенный фрагмент" onClick={() => { c.toast("Для перевода необходима онлайн-служба (недоступна в офлайн-режиме)"); close(); }} />
              <MenuItem label="Перевести документ" onClick={() => { c.toast("Для перевода необходима онлайн-служба (недоступна в офлайн-режиме)"); close(); }} />
            </div>
          )}
        </Pop>
      </Group>
      <Group label="Примечания">
        <Big icon="commentPlus" label={"Создать\nпримечание"} onClick={c.addComment} />
        <Big icon="comment" label="Предыдущее" disabled={!hasCm} onClick={() => c.stepComment(-1)} />
        <Big icon="comment" label="Следующее" disabled={!hasCm} onClick={() => c.stepComment(1)} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="commentDel" label="Удалить" chev disabled={!hasCm} onClick={toggle} />}>
          {(close) => (
            <div style={{ width: 230 }}>
              <MenuItem label="Удалить последнее" onClick={() => { c.deleteComment(c.comments[c.comments.length - 1].id); close(); }} />
              <MenuItem label="Удалить все примечания" onClick={() => { c.deleteComment("all"); close(); }} />
            </div>
          )}
        </Pop>
        <Big icon="comment" label={"Показать\nпримечания"} active={c.view.comments} onClick={() => c.toggleView("comments")} />
      </Group>
      <Group label="Разметка">
        <Big icon="filter" label="Фильтр" chev disabled />
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="track" size={16} /><span>Режим исправлений:</span></div>
          <select className="rb-select" value={c.markup} onChange={(e) => c.setMarkup(e.target.value)} style={{ width: 120 }}>
            <option value="all">Все исправления</option>
            <option value="simple">Простая разметка</option>
            <option value="none">Без исправлений</option>
            <option value="orig">Исходный документ</option>
          </select>
        </div>
      </Group>
      <Group label="Отслеживание">
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="track" size={16} /><span>Отслеживать изменения:</span></div>
          <select className="rb-select" value={c.tracking ? "on" : "off"} onChange={(e) => c.setTracking(e.target.value === "on")} style={{ width: 120 }}>
            <option value="off">Отключено</option>
            <option value="on">Включено</option>
          </select>
        </div>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="accept" label="Принять" chev onClick={toggle} />}>
          {(close) => (<div style={{ width: 230 }}>
            <MenuItem label="Принять и перейти к следующему" onClick={() => { ed.resolve(true, false); ed.goChange(1); close(); }} />
            <MenuItem label="Принять это изменение" onClick={() => { ed.resolve(true, false); close(); }} />
            <MenuItem label="Принять все изменения" disabled={!nChanges} onClick={() => { ed.resolve(true, true); close(); }} />
          </div>)}
        </Pop>
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="reject" label="Отклонить" chev onClick={toggle} />}>
          {(close) => (<div style={{ width: 230 }}>
            <MenuItem label="Отклонить и перейти к следующему" onClick={() => { ed.resolve(false, false); ed.goChange(1); close(); }} />
            <MenuItem label="Отклонить это изменение" onClick={() => { ed.resolve(false, false); close(); }} />
            <MenuItem label="Отклонить все изменения" disabled={!nChanges} onClick={() => { ed.resolve(false, true); close(); }} />
          </div>)}
        </Pop>
        <Big icon="back" label="Назад" onClick={() => ed.goChange(-1)} />
        <Big icon="next" label="Далее" onClick={() => ed.goChange(1)} />
      </Group>
      <Group label="Изменения">
        <Big icon="markRead" label={"Пометить все как\nпрочтенные"} disabled={!nUnread} onClick={() => { const els = ed.ref.current?.querySelectorAll("ins.tc:not([data-read]), del.tc:not([data-read])") ?? []; els.forEach((e) => e.setAttribute("data-read", "1")); ed.bump(); c.toast(`Помечено как прочтённые: ${els.length}`); }} />
      </Group>
    </>
  );
}

/* ============ VIEW ============ */
function View({ c }: { c: AppCtx }) {
  const zooms = [50, 75, 90, 100, 125, 150, 200];
  const sel = zooms.includes(c.zoom) ? c.zoom : "custom";
  const hasFn = !!c.ed.ref.current?.querySelector(".fn-area");
  const hasEn = !!c.ed.ref.current?.querySelector(".en-area");
  return (
    <>
      <Group label="Представления документа">
        <Big icon="singlePage" label={"Отдельные\nстраницы"} active />
        <Big icon="immersive" label={"Иммерсивное средство\nчтения"} color="#2a7cd6" onClick={() => c.toggleView("immersive")} />
      </Group>
      <Group label="Масштаб">
        <div className="rb-fields">
          <div className="rb-selrow"><Icon name="zoomSearch" size={16} /><span>Масштаб:</span></div>
          <select className="rb-select" style={{ width: 70 }} value={sel} onChange={(e) => c.setZoom(+e.target.value)}>
            {sel === "custom" && <option value="custom">{c.zoom}%</option>}
            {zooms.map((z) => <option key={z} value={z}>{z}%</option>)}
          </select>
        </div>
        <Big icon="zoom100" label="100%" onClick={() => c.setZoom(100)} />
      </Group>
      <Group label="Показать">
        <Big icon="ruler" label="Линейка" active={c.view.ruler} onClick={() => c.toggleView("ruler")} />
        <Big icon="navigation" label="Навигация" active={c.view.nav} onClick={() => c.toggleView("nav")} />
        <Big icon="header" label="Колонтитулы" active={c.view.headers} onClick={() => c.toggleView("headers")} />
        <Big icon="footnote" label="Сноски" disabled={!hasFn} onClick={() => c.ed.ref.current?.querySelector(".fn-area")?.scrollIntoView({ block: "center" })} />
        <Big icon="endnote" label={"Концевые\nсноски"} disabled={!hasEn} onClick={() => c.ed.ref.current?.querySelector(".en-area")?.scrollIntoView({ block: "center" })} />
      </Group>
    </>
  );
}

/* ============ HELP ============ */
function Help({ c }: { c: AppCtx }) {
  return (
    <Group label="Справка">
      <Big icon="help" label="Справка" onClick={() => c.info("Справка и сочетания клавиш", (
        <table className="stats-tbl"><tbody>
          {[["Ctrl+B / I / U", "Полужирный / курсив / подчёркнутый"], ["Ctrl+Z / Y", "Отменить / повторить"], ["Ctrl+F / H", "Найти / заменить"], ["Ctrl+S", "Сохранить в .docx"], ["Ctrl+O", "Открыть файл"], ["Ctrl+P", "Печать / PDF"], ["Ctrl+Enter", "Разрыв страницы"], ["Ctrl+K", "Гиперссылка"], ["Ctrl+A", "Выделить все"], ["Ctrl+колесо", "Масштаб"]].map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}
        </tbody></table>
      ))} />
      <Big icon="support" label={"Обратиться в службу\nподдержки"} onClick={() => c.toast("Служба поддержки недоступна в офлайн-версии")} />
      <Big icon="feedback" label={"Отзывы и\nпредложения"} onClick={() => c.ask("Отзыв", [{ key: "t", label: "Ваш отзыв (будет сохранён только на этом устройстве)", type: "textarea" }], "Сохранить").then((r) => r?.t && c.toast(saveFeedbackLocally(r.t)))} />
      <Big icon="access" label={"Специальные\nвозможности"} onClick={() => c.info("Специальные возможности", <p>Полная навигация с клавиатуры, горячие клавиши Word, иммерсивное средство чтения с озвучиванием, масштабирование и проверка читаемости (Рецензирование → Проверка читаемости).</p>)} />
      <Big icon="whatsNew" label={"Новые\nвозможности"} onClick={() => c.info("Новые возможности", <ul className="list-disc pl-5"><li>Диктовка на русском, немецком и английском</li><li>Открытие и сохранение .docx</li><li>Отслеживание изменений и примечания</li><li>Таблицы, сноски, оглавление, колонтитулы</li></ul>)} />
    </Group>
  );
}

/* ============ CONTEXT: TABLE / IMAGE ============ */
function TableTab({ c }: { c: AppCtx }) {
  const op = (o: string) => () => tableOp(c, o);
  return (
    <>
      <Group label="Строки и столбцы">
        <div className="rb-col"><SmallRow icon="plus" label="Вставить строку выше" onClick={op("rowAbove")} /><SmallRow icon="plus" label="Вставить строку ниже" onClick={op("rowBelow")} /><SmallRow icon="trash" label="Удалить строку" onClick={op("delRow")} /></div>
        <div className="rb-col"><SmallRow icon="plus" label="Вставить столбец слева" onClick={op("colLeft")} /><SmallRow icon="plus" label="Вставить столбец справа" onClick={op("colRight")} /><SmallRow icon="trash" label="Удалить столбец" onClick={op("delCol")} /></div>
        <Big icon="trash" label={"Удалить\nтаблицу"} onClick={op("delTable")} />
      </Group>
      <Group label="Объединение">
        <div className="rb-col"><SmallRow icon="table" label="Объединить с правой ячейкой" onClick={op("merge")} /><SmallRow icon="table" label="Разделить ячейку" onClick={op("split")} /><SmallRow icon="toc" label="Строка заголовка" onClick={op("header")} /></div>
      </Group>
      <Group label="Стили таблиц">
        <Big icon="tableStyle" label="Сетка" onClick={op("grid")} />
        <Big icon="tableStyle" label={"Без\nграниц"} onClick={op("none")} />
        <Big icon="tableStyle" label="Полосы" onClick={op("banded")} />
        <Big icon="tableStyle" label="Современная" onClick={op("modern")} />
        <Pop trigger={({ toggle, open }) => <Big open={open} icon="fill" label={"Заливка\nячейки"} chev onClick={toggle} />}>
          {(close) => <ColorGrid noneLabel="Нет цвета" close={close} onPick={(col) => { c.ed.restore(); const cell = currentCell(); if (cell) cell.style.backgroundColor = col ?? ""; c.ed.bump(); }} />}
        </Pop>
      </Group>
    </>
  );
}
function ImageTab({ c }: { c: AppCtx }) {
  const img = c.selImg;
  const set = (fn: (i: HTMLImageElement) => void) => { if (img) { fn(img); c.ed.bump(); } };
  const maxW = c.pageDims.w - (c.page.margins.l + c.page.margins.r) * CM;
  return (
    <>
      <Group label="Размер">
        {[25, 50, 75, 100].map((p) => <Big key={p} icon="picture" label={p + "%"} onClick={() => set((i) => { i.style.width = Math.round((maxW * p) / 100) + "px"; i.style.height = "auto"; i.style.maxWidth = "100%"; })} />)}
      </Group>
      <Group label="Положение">
        <Big icon="alignLeft" label={"Слева\n(обтекание)"} onClick={() => set((i) => { i.style.float = "left"; i.style.margin = "4px 12px 4px 0"; i.style.display = ""; })} />
        <Big icon="alignCenter" label="По центру" onClick={() => set((i) => { i.style.float = "none"; i.style.display = "block"; i.style.margin = "4px auto"; })} />
        <Big icon="alignRight" label={"Справа\n(обтекание)"} onClick={() => set((i) => { i.style.float = "right"; i.style.margin = "4px 0 4px 12px"; i.style.display = ""; })} />
        <Big icon="justify" label={"В тексте"} onClick={() => set((i) => { i.style.float = "none"; i.style.display = "inline"; i.style.margin = ""; })} />
      </Group>
      <Group label="Формат">
        <Big icon="borders" label="Граница" onClick={() => set((i) => { i.style.border = i.style.border ? "" : "2px solid #1f5fbf"; })} />
        <Big icon="orientation" label="Повернуть" onClick={() => set((i) => { const m = /rotate\((-?\d+)deg\)/.exec(i.style.transform); i.style.transform = `rotate(${((m ? +m[1] : 0) + 90) % 360}deg)`; })} />
        <Big icon="info" label={"Замещающий\nтекст"} onClick={() => c.ask("Замещающий текст", [{ key: "a", label: "Описание", value: img?.alt }]).then((r) => r && set((i) => { i.alt = r.a; }))} />
        <Big icon="trash" label="Удалить" onClick={() => { img?.remove(); c.ed.computeStats(); c.ed.bump(); }} />
      </Group>
    </>
  );
}

export const TABS = ["Файл", "Главная", "Вставка", "Макет", "Ссылки", "Рецензирование", "Вид", "Справка"];

export function Ribbon({ tab, c }: { tab: string; c: AppCtx }): ReactNode {
  switch (tab) {
    case "Главная": return <Home c={c} />;
    case "Вставка": return <Insert c={c} />;
    case "Макет": return <Layout c={c} />;
    case "Ссылки": return <References c={c} />;
    case "Рецензирование": return <Review c={c} />;
    case "Вид": return <View c={c} />;
    case "Справка": return <Help c={c} />;
    case "Таблица": return <TableTab c={c} />;
    case "Рисунок": return <ImageTab c={c} />;
    case "Конструктор SmartArt": return <SADesign c={c} />;
    case "Формат": return <SAFormat c={c} />;
    default: return <Home c={c} />;
  }
}
export { Chev, Sep };
