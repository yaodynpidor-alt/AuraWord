/* Section 7 References Modals:
 * - TocOptionsModal (levels, leader, page numbers, hyperlinks)
 * - CrossRefModal (REF / PAGEREF / NOTEREF)
 * - CaptionModal (SEQ figure/table/formula caption)
 * - SourceManagerModal (CRUD Source Manager + GOST/APA/MLA/Chicago/IEEE + Insert Citation/Bibliography)
 * - InsertFieldModal (48+ Word fields gallery + switches + F9 update all)
 * - IndexEntryModal (XE mark + INDEX generator)
 * - ToaModal (TA mark + TOA generator)
 * - FootnoteOptionsModal (format, start, restart, placement)
 * - BookmarksModal (list, sort, filter hidden, add, rename, go to, delete)
 */
import { useEffect, useState, type ReactNode } from "react";
import type { AppCtx } from "../types";
import { EXTENDED_FIELDS, type ExtendedFieldGroup } from "../fields";
import {
  buildIndexHtml,
  buildListOfFiguresHtml,
  buildToaHtml,
  buildTocHtml,
  CITE_STYLE_LABELS,
  DEFAULT_NOTE_OPTS,
  DEFAULT_TOC_OPTS,
  makeSourceTag,
  renumberNotes,
  SOURCE_TYPE_LABELS,
  sourceStore,
  TOA_CATEGORIES,
  updateCaptions,
  updateCitationsAndBib,
  type CaptionLabel,
  type CiteStyle,
  type NoteOptions,
  type SourceEntry,
  type SourceType,
  type TocOptions,
} from "../references";
import { Icon } from "../icons";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escA = (s: string) => esc(s).replace(/"/g, "&quot;");

function ModalFrame({ title, onClose, width = 540, footer, children }: { title: string; onClose: () => void; width?: number; footer: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal" style={{ width, maxWidth: "95vw" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-h"><span>{title}</span><button className="ib" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={14} /></button></div>
        <div className="modal-b" style={{ maxHeight: "74vh", overflowY: "auto" }}>{children}</div>
        <div className="modal-f">{footer}</div>
      </div>
    </div>
  );
}

/* ==================== 1. TocOptionsModal ==================== */
export function TocOptionsModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [opts, setOpts] = useState<TocOptions>(DEFAULT_TOC_OPTS);
  const apply = () => {
    const root = c.ed.ref.current;
    if (!root) return;
    const html = buildTocHtml(root, opts, c.pageDims.h);
    const existing = root.querySelector<HTMLElement>("[data-toc]");
    const attr = JSON.stringify(opts);
    if (existing) { existing.setAttribute("data-toc-opts", attr); existing.innerHTML = html; }
    else c.ed.insertHTML(`<div class="toc" data-toc="1" data-toc-opts="${escA(attr)}" contenteditable="false">${html}</div><p><br></p>`);
    c.ed.bump();
    onClose();
  };
  return (
    <ModalFrame title="Параметры оглавления" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={apply}>ОК</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
        <label>Заголовок: <input className="inp" value={opts.title} onChange={(e) => setOpts({ ...opts, title: e.target.value })} style={{ width: "100%" }} /></label>
        <label>Уровни заголовков (1–6): <input className="inp" type="number" min={1} max={6} value={opts.levels} onChange={(e) => setOpts({ ...opts, levels: Math.min(6, Math.max(1, +e.target.value || 3)) })} style={{ width: 64 }} /></label>
        <label>Заполнитель: <select className="sel" value={opts.leader} onChange={(e) => setOpts({ ...opts, leader: e.target.value as TocOptions["leader"] })}><option value="dots">Точки (……)</option><option value="dash">Тире (-----)</option><option value="none">Нет</option></select></label>
        <label><input type="checkbox" checked={opts.pageNumbers} onChange={(e) => setOpts({ ...opts, pageNumbers: e.target.checked })} /> Показать номера страниц</label>
        <label><input type="checkbox" checked={opts.hyperlinks} onChange={(e) => setOpts({ ...opts, hyperlinks: e.target.checked })} /> Гиперссылки вместо обычного текста</label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 2. CrossRefModal ==================== */
export function CrossRefModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [kind, setKind] = useState<"REF" | "PAGEREF" | "NOTEREF">("REF");
  const [cat, setCat] = useState<"heading" | "bookmark" | "caption" | "note">("heading");
  const [selected, setSelected] = useState("");
  const root = c.ed.ref.current;
  const targets: { id: string; label: string }[] = [];
  if (root) {
    const sel = cat === "heading" ? "h1,h2,h3,h4,h5,h6" : cat === "bookmark" ? "a[data-bm]" : cat === "caption" ? ".aw-caption" : "sup.fnref,sup.enref";
    root.querySelectorAll<HTMLElement>(sel).forEach((el, i) => {
      if (!el.id) el.id = `${cat}-${i + 1}`;
      targets.push({ id: el.id, label: (el.getAttribute("data-bm") || el.textContent || `${cat} ${i + 1}`).trim().slice(0, 80) });
    });
  }
  const insert = () => {
    const t = targets.find((x) => x.id === selected) ?? targets[0];
    if (!t) { c.toast("Цель для ссылки не найдена"); return; }
    const text = kind === "PAGEREF" ? "1" : t.label;
    c.ed.insertHTML(`<a href="#${escA(t.id)}" class="aw-xref" data-xref="${kind}" data-xref-target="${escA(t.id)}">${esc(text)}</a>&nbsp;`);
    c.ed.bump();
    onClose();
  };
  return (
    <ModalFrame title="Перекрёстная ссылка" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={insert}>Вставить</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 13, marginBottom: 10 }}>
        <label>Тип элемента: <select className="sel" style={{ width: "100%" }} value={cat} onChange={(e) => setCat(e.target.value as typeof cat)}>
          <option value="heading">Заголовок</option><option value="bookmark">Закладка</option><option value="caption">Подпись (SEQ)</option><option value="note">Сноска</option>
        </select></label>
        <label>Тип ссылки: <select className="sel" style={{ width: "100%" }} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="REF">Текст элемента (REF)</option><option value="PAGEREF">Номер страницы (PAGEREF)</option><option value="NOTEREF">Номер сноски (NOTEREF)</option>
        </select></label>
      </div>
      <div style={{ border: "1px solid #d9dee5", borderRadius: 4, maxHeight: 200, overflowY: "auto" }}>
        {targets.length === 0 ? <div style={{ padding: 10, fontSize: 12, color: "#666" }}>Нет элементов выбранного типа.</div> : targets.map((t) => (
          <button key={t.id} type="button" onClick={() => setSelected(t.id)} style={{ display: "block", width: "100%", textAlign: "left", padding: "6px 10px", border: "none", cursor: "pointer", fontSize: 12, background: (selected || targets[0]?.id) === t.id ? "#e8f0fe" : "transparent" }}>{t.label}</button>
        ))}
      </div>
    </ModalFrame>
  );
}

/* ==================== 3. CaptionModal (SEQ) ==================== */
export function CaptionModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [label, setLabel] = useState<CaptionLabel>("Рисунок");
  const [text, setText] = useState("");
  const insert = () => {
    const id = "cap-" + Math.random().toString(36).slice(2, 8);
    c.ed.insertHTML(`<p id="${id}" class="aw-caption" data-cap-label="${label}" style="font-size:10pt;color:#444;text-align:center;font-style:italic">${label} <span data-seq-num="1">1</span>${text ? " — " + esc(text) : ""}</p><p><br></p>`);
    if (c.ed.ref.current) updateCaptions(c.ed.ref.current);
    c.ed.bump();
    onClose();
  };
  const insertList = () => {
    if (!c.ed.ref.current) return;
    const html = buildListOfFiguresHtml(c.ed.ref.current, label, c.pageDims.h);
    c.ed.insertHTML(`<div class="toc" data-tof="${label}" contenteditable="false">${html}</div><p><br></p>`);
    c.ed.bump();
    onClose();
  };
  return (
    <ModalFrame title="Подпись и список иллюстраций" onClose={onClose} footer={<><button className="btn" onClick={insertList}>Вставить список</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={insert}>Вставить подпись</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
        <label>Метка: <select className="sel" value={label} onChange={(e) => setLabel(e.target.value as CaptionLabel)}><option value="Рисунок">Рисунок</option><option value="Таблица">Таблица</option><option value="Формула">Формула</option></select></label>
        <label>Текст подписи: <input className="inp" style={{ width: "100%" }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Например: Архитектура системы" /></label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 4. SourceManagerModal ==================== */
export function SourceManagerModal({ c, citeStyle, setCiteStyle, onClose }: { c: AppCtx; citeStyle: CiteStyle; setCiteStyle: (s: CiteStyle) => void; onClose: () => void }) {
  const [sources, setSources] = useState<SourceEntry[]>(() => sourceStore.list());
  const blank = (): SourceEntry => ({ id: "src_" + Date.now().toString(36), tag: "", type: "book", authors: "", title: "", year: String(new Date().getFullYear()) });
  const [draft, setDraft] = useState<SourceEntry>(blank());

  const save = () => {
    if (!draft.title.trim()) { c.toast("Укажите название источника"); return; }
    const entry = { ...draft, tag: draft.tag.trim() || makeSourceTag(draft.authors || draft.corporateAuthor || "", draft.year) };
    const next = sourceStore.upsert(entry);
    setSources(next);
    if (c.ed.ref.current) updateCitationsAndBib(c.ed.ref.current, citeStyle, next);
    setDraft(blank());
    c.ed.bump();
    c.toast("Источник сохранён");
  };

  const insertCite = (s: SourceEntry) => {
    c.ed.insertHTML(`<span class="cite" data-cite-id="${escA(s.id)}" data-cite-tag="${escA(s.tag)}" data-cite-style="${citeStyle}" contenteditable="false">[${esc(s.authors || s.title)}, ${esc(s.year)}]</span>&nbsp;`);
    if (c.ed.ref.current) updateCitationsAndBib(c.ed.ref.current, citeStyle, sources);
    c.ed.bump();
    onClose();
  };

  const insertBib = () => {
    c.ed.insertHTML(`<div class="aw-bib" data-bib="1" data-bib-style="${citeStyle}" contenteditable="false"></div><p><br></p>`);
    if (c.ed.ref.current) updateCitationsAndBib(c.ed.ref.current, citeStyle, sources);
    c.ed.bump();
    onClose();
  };

  return (
    <ModalFrame title="Диспетчер источников" onClose={onClose} width={720} footer={<><button className="btn" onClick={insertBib}>Вставить список литературы</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Закрыть</button></>}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10, fontSize: 12 }}>
        <span>Стиль цитирования:</span>
        <select className="sel" value={citeStyle} onChange={(e) => { const s = e.target.value as CiteStyle; setCiteStyle(s); if (c.ed.ref.current) { updateCitationsAndBib(c.ed.ref.current, s, sources); c.ed.bump(); } }}>
          {Object.entries(CITE_STYLE_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
        </select>
        <div style={{ flex: 1 }} />
        <button className="btn" style={{ fontSize: 11 }} onClick={() => {
          const blob = new Blob([JSON.stringify(sources, null, 2)], { type: "application/json" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "sources.json"; a.click(); URL.revokeObjectURL(a.href);
        }}>Экспорт JSON</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: 12 }}>
        <div style={{ border: "1px solid #d9dee5", borderRadius: 4, maxHeight: 320, overflowY: "auto", padding: 6 }}>
          {sources.length === 0 ? <div style={{ fontSize: 12, color: "#666", padding: 8 }}>Библиотека пуста. Добавьте источник справа.</div> : sources.map((s) => (
            <div key={s.id} style={{ padding: 6, borderBottom: "1px solid #eef0f3", fontSize: 12 }}>
              <div style={{ fontWeight: 600 }}>{s.title}</div>
              <div style={{ color: "#666" }}>{s.authors || s.corporateAuthor} · {s.year} · {SOURCE_TYPE_LABELS[s.type]}</div>
              <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                <button className="btn primary" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => insertCite(s)}>Вставить ссылку</button>
                <button className="btn" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => setDraft(s)}>Изменить</button>
                <button className="ib" onClick={() => setSources(sourceStore.remove(s.id))}><Icon name="trash" size={12} /></button>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: 12 }}>
          <label>Тип: <select className="sel" style={{ width: "100%" }} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as SourceType })}>{Object.entries(SOURCE_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Год: <input className="inp" style={{ width: "100%" }} value={draft.year} onChange={(e) => setDraft({ ...draft, year: e.target.value })} /></label>
          <label style={{ gridColumn: "1 / -1" }}>Авторы: <input className="inp" style={{ width: "100%" }} value={draft.authors} onChange={(e) => setDraft({ ...draft, authors: e.target.value })} placeholder="Иванов И. И., Петров П. П." /></label>
          <label style={{ gridColumn: "1 / -1" }}>Название: <input className="inp" style={{ width: "100%" }} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
          <label>Город: <input className="inp" style={{ width: "100%" }} value={draft.city || ""} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></label>
          <label>Издательство: <input className="inp" style={{ width: "100%" }} value={draft.publisher || ""} onChange={(e) => setDraft({ ...draft, publisher: e.target.value })} /></label>
          <label>Журнал: <input className="inp" style={{ width: "100%" }} value={draft.journal || ""} onChange={(e) => setDraft({ ...draft, journal: e.target.value })} /></label>
          <label>Страницы: <input className="inp" style={{ width: "100%" }} value={draft.pages || ""} onChange={(e) => setDraft({ ...draft, pages: e.target.value })} /></label>
          <label>DOI: <input className="inp" style={{ width: "100%" }} value={draft.doi || ""} onChange={(e) => setDraft({ ...draft, doi: e.target.value })} /></label>
          <label>ISBN: <input className="inp" style={{ width: "100%" }} value={draft.isbn || ""} onChange={(e) => setDraft({ ...draft, isbn: e.target.value })} /></label>
          <label style={{ gridColumn: "1 / -1" }}>URL: <input className="inp" style={{ width: "100%" }} value={draft.url || ""} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6, marginTop: 4 }}>
            <button className="btn primary" onClick={save}>Сохранить источник</button>
            <button className="btn" onClick={() => setDraft(blank())}>Новый</button>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ==================== 5. InsertFieldModal (48+ fields) ==================== */
export function InsertFieldModal({ c, onUpdateAll, onClose }: { c: AppCtx; onUpdateAll: () => void; onClose: () => void }) {
  const [group, setGroup] = useState<ExtendedFieldGroup | "Все">("Все");
  const [selId, setSelId] = useState(EXTENDED_FIELDS[0].id);
  const [sw, setSw] = useState("");
  const groups: (ExtendedFieldGroup | "Все")[] = ["Все", "Нумерация", "Дата и время", "Сведения о документе", "Ссылки и указатели", "Пользователь и прочее"];
  const list = group === "Все" ? EXTENDED_FIELDS : EXTENDED_FIELDS.filter((f) => f.group === group);
  const cur = EXTENDED_FIELDS.find((f) => f.id === selId) ?? list[0];

  const insert = () => {
    if (!cur) return;
    const swAttr = sw.trim() || cur.defaultSwitch || "";
    c.ed.insertHTML(`<span data-field="${escA(cur.instr.toLowerCase())}"${swAttr ? ` data-fswitch="${escA(swAttr)}"` : ""} contenteditable="false">${esc(cur.label)}</span>&nbsp;`);
    onUpdateAll();
    onClose();
  };

  return (
    <ModalFrame title={`Вставка поля (${EXTENDED_FIELDS.length} полей Word)`} onClose={onClose} width={620} footer={<><button className="btn" onClick={() => { onUpdateAll(); c.toast("Все поля обновлены (F9)"); }}>Обновить все (F9)</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={insert}>Вставить поле</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "200px 1fr", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <select className="sel" value={group} onChange={(e) => setGroup(e.target.value as typeof group)}>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <div style={{ border: "1px solid #d9dee5", borderRadius: 4, maxHeight: 260, overflowY: "auto" }}>
            {list.map((f) => (
              <button key={f.id} type="button" onClick={() => { setSelId(f.id); setSw(f.defaultSwitch || ""); }} style={{ display: "block", width: "100%", textAlign: "left", padding: "5px 8px", border: "none", cursor: "pointer", fontSize: 12, background: selId === f.id ? "#e8f0fe" : "transparent" }}>
                <strong>{f.instr}</strong> — {f.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 8 }}>
          <div><strong>{cur?.label}</strong> (<code>{cur?.instr}</code>)</div>
          <div style={{ color: "#555", fontSize: 12 }}>{cur?.desc}</div>
          <label>Ключи / параметры (например, <code>\* roman</code>, <code>\* Upper</code>, <code>\@ "dd.MM.yyyy"</code>):
            <input className="inp" style={{ width: "100%", marginTop: 4 }} value={sw} onChange={(e) => setSw(e.target.value)} />
          </label>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ==================== 6. IndexEntryModal (XE / INDEX) ==================== */
export function IndexEntryModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [main, setMain] = useState(() => window.getSelection()?.toString().trim() || "");
  const [sub, setSub] = useState("");
  const mark = () => {
    if (!main.trim()) { c.toast("Введите термин"); return; }
    c.ed.insertHTML(`<span class="aw-xe" data-xe="${escA(main.trim())}"${sub.trim() ? ` data-xe-sub="${escA(sub.trim())}"` : ""} style="border-bottom:1px dotted #185abd;font-size:0.85em;color:#185abd" title="Запись указателя: ${escA(main)}">[XE: ${esc(main.trim())}]</span>&nbsp;`);
    c.ed.bump();
    onClose();
  };
  const insertIndex = () => {
    if (!c.ed.ref.current) return;
    const html = buildIndexHtml(c.ed.ref.current, c.pageDims.h);
    c.ed.insertHTML(`<div class="toc" data-index="1" contenteditable="false">${html}</div><p><br></p>`);
    c.ed.bump();
    onClose();
  };
  return (
    <ModalFrame title="Предметный указатель (XE / INDEX)" onClose={onClose} footer={<><button className="btn" onClick={insertIndex}>Сгенерировать INDEX</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={mark}>Пометить (XE)</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
        <label>Основная запись: <input className="inp" style={{ width: "100%" }} value={main} onChange={(e) => setMain(e.target.value)} /></label>
        <label>Подзапись (необязательно): <input className="inp" style={{ width: "100%" }} value={sub} onChange={(e) => setSub(e.target.value)} /></label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 7. ToaModal (TA / TOA) ==================== */
export function ToaModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [text, setText] = useState(() => window.getSelection()?.toString().trim() || "");
  const [cat, setCat] = useState<string>(TOA_CATEGORIES[0]);
  const mark = () => {
    if (!text.trim()) return;
    c.ed.insertHTML(`<span class="aw-ta" data-ta="${escA(text.trim())}" data-ta-cat="${escA(cat)}" style="border-bottom:1px dashed #2e9c5a;color:#2e9c5a;font-size:0.85em" title="TA: ${escA(cat)}">[TA: ${esc(text.trim())}]</span>&nbsp;`);
    c.ed.bump();
    onClose();
  };
  const insertToa = () => {
    if (!c.ed.ref.current) return;
    const html = buildToaHtml(c.ed.ref.current, c.pageDims.h);
    c.ed.insertHTML(`<div class="toc" data-toa="1" contenteditable="false">${html}</div><p><br></p>`);
    c.ed.bump();
    onClose();
  };
  return (
    <ModalFrame title="Таблица ссылок (TA / TOA)" onClose={onClose} footer={<><button className="btn" onClick={insertToa}>Сгенерировать TOA</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={mark}>Пометить (TA)</button></>}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
        <label>Текст ссылки: <input className="inp" style={{ width: "100%" }} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label>Категория: <select className="sel" style={{ width: "100%" }} value={cat} onChange={(e) => setCat(e.target.value)}>{TOA_CATEGORIES.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 8. FootnoteOptionsModal ==================== */
export function FootnoteOptionsModal({ c, opts, setOpts, onClose }: { c: AppCtx; opts: NoteOptions; setOpts: (n: NoteOptions) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<NoteOptions>(opts);
  const apply = () => {
    setOpts(draft);
    if (c.ed.ref.current) renumberNotes(c.ed.ref.current, draft);
    c.ed.bump();
    c.toast("Параметры сносок применены");
    onClose();
  };
  return (
    <ModalFrame title="Параметры сносок и концевых сносок" onClose={onClose} footer={<><button className="btn" onClick={() => setDraft(DEFAULT_NOTE_OPTS)}>Сброс</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Отмена</button><button className="btn primary" onClick={apply}>Применить</button></>}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 12 }}>
        <label>Формат обычных сносок: <select className="sel" style={{ width: "100%" }} value={draft.fnFormat} onChange={(e) => setDraft({ ...draft, fnFormat: e.target.value as NoteOptions["fnFormat"] })}>
          <option value="decimal">1, 2, 3</option><option value="lowerRoman">i, ii, iii</option><option value="upperRoman">I, II, III</option><option value="lowerLetter">a, b, c</option><option value="symbols">*, †, ‡, §</option>
        </select></label>
        <label>Начать с: <input className="inp" type="number" min={1} value={draft.fnStart} onChange={(e) => setDraft({ ...draft, fnStart: Math.max(1, +e.target.value || 1) })} style={{ width: "100%" }} /></label>
        <label>Перезапуск: <select className="sel" style={{ width: "100%" }} value={draft.fnRestart} onChange={(e) => setDraft({ ...draft, fnRestart: e.target.value as NoteOptions["fnRestart"] })}><option value="continuous">Непрерывно</option><option value="eachSection">В каждом разделе</option><option value="eachPage">На каждой странице</option></select></label>
        <label>Положение: <select className="sel" style={{ width: "100%" }} value={draft.fnPlace} onChange={(e) => setDraft({ ...draft, fnPlace: e.target.value as NoteOptions["fnPlace"] })}><option value="pageBottom">Внизу страницы</option><option value="belowText">Под текстом</option></select></label>
        <label>Формат концевых сносок: <select className="sel" style={{ width: "100%" }} value={draft.enFormat} onChange={(e) => setDraft({ ...draft, enFormat: e.target.value as NoteOptions["enFormat"] })}>
          <option value="lowerRoman">i, ii, iii</option><option value="decimal">1, 2, 3</option><option value="upperRoman">I, II, III</option><option value="lowerLetter">a, b, c</option>
        </select></label>
        <label>Начать концевые с: <input className="inp" type="number" min={1} value={draft.enStart} onChange={(e) => setDraft({ ...draft, enStart: Math.max(1, +e.target.value || 1) })} style={{ width: "100%" }} /></label>
      </div>
    </ModalFrame>
  );
}

/* ==================== 9. BookmarksModal ==================== */
export function BookmarksModal({ c, onClose }: { c: AppCtx; onClose: () => void }) {
  const [name, setName] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "pos">("pos");
  const [showHidden, setShowHidden] = useState(false);
  const [, setTick] = useState(0);
  const root = c.ed.ref.current;
  const raw = Array.from(root?.querySelectorAll<HTMLElement>("a[data-bm]") ?? []).filter((el) => showHidden || !el.hasAttribute("data-bm-hidden"));
  const list = sortBy === "name" ? [...raw].sort((a, b) => (a.dataset.bm || "").localeCompare(b.dataset.bm || "", "ru")) : raw;

  const normalizeBm = (raw: string): string => {
    const cleaned = raw.trim().replace(/[^\p{L}\p{N}_]/gu, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
    if (!cleaned) return "";
    const prefixed = /^[\p{L}_]/u.test(cleaned) ? cleaned : "_" + cleaned;
    return prefixed.slice(0, 40);
  };
  const add = () => {
    const clean = normalizeBm(name);
    if (!clean) { c.toast("Введите корректное имя закладки (буквы, цифры, _)"); return; }
    const existing = new Set(Array.from(root?.querySelectorAll<HTMLElement>("a[data-bm]") ?? []).map((el) => (el.dataset.bm || "").toLowerCase()));
    if (existing.has(clean.toLowerCase())) { c.toast(`Закладка «${clean}» уже существует`); return; }
    c.ed.insertHTML(`<a data-bm="${escA(clean)}" id="bm-${escA(clean)}" class="bm">\u200b</a>`);
    setName("");
    c.ed.bump();
    setTick((t) => t + 1);
  };

  return (
    <ModalFrame title="Закладки" onClose={onClose} width={440} footer={<><button className="btn" disabled={!list.length} onClick={() => { list.forEach((b) => b.remove()); c.ed.bump(); setTick((t) => t + 1); }}>Удалить все</button><div style={{ flex: 1 }} /><button className="btn" onClick={onClose}>Закрыть</button></>}>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <input className="inp" style={{ flex: 1 }} placeholder="Имя новой закладки" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} />
        <button className="btn primary" onClick={add}>Добавить</button>
      </div>
      <div style={{ display: "flex", gap: 12, fontSize: 12, marginBottom: 8 }}>
        <label><input type="radio" checked={sortBy === "pos"} onChange={() => setSortBy("pos")} /> По положению</label>
        <label><input type="radio" checked={sortBy === "name"} onChange={() => setSortBy("name")} /> По имени</label>
        <label><input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Скрытые</label>
      </div>
      <div style={{ border: "1px solid #d9dee5", borderRadius: 4, maxHeight: 220, overflowY: "auto" }}>
        {list.length === 0 ? <div style={{ padding: 10, fontSize: 12, color: "#666" }}>Закладок пока нет.</div> : list.map((b, idx) => (
          <div key={`${b.id || b.dataset.bm || "bm"}-${idx}`} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 8px", borderBottom: "1px solid #eef0f3", fontSize: 12 }}>
            <span style={{ flex: 1 }}>{b.dataset.bm}</span>
            <button className="btn" style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => { b.scrollIntoView({ block: "center" }); onClose(); }}>Перейти</button>
            <button className="ib" aria-label={`Удалить закладку ${b.dataset.bm}`} onClick={() => { b.remove(); c.ed.bump(); setTick((t) => t + 1); }}><Icon name="trash" size={12} /></button>
          </div>
        ))}
      </div>
    </ModalFrame>
  );
}
